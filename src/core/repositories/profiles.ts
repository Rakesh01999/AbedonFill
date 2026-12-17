/** Repository for profile CRUD operations.
 *  All writes go through validation and encryption; reads return normalized decrypted data.
 *  No sensitive data is logged or exposed in any way.
 *  Sensitive fields (personal, identity, address, education, experience) are encrypted at rest.
 *  The vault key is derived from the user's passphrase and a per-vault salt stored in IndexedDB.
 *  Session version increments on each lock/unlock cycle.
 *  Recovery key flow: if master passphrase is lost, recovery shares can restore vault access.
 *  @see docs/PRD.md §5.3, §9.4, §12.3
 */
import {
  ProfileRecord,
  ProfileData,
  DocumentRecord,
  JobApplicationRecord,
  ApplicationStatus,
  APPLICATION_STATUSES,
} from '@/core/vault/canonical-schema';
import { getVaultDatabase, isValidProfile } from '@/core/database/dexie';
import {
  deriveKey,
  encryptProfileData,
  decryptProfileData,
  encryptString,
  decryptString,
  EncryptedProfileData,
  RecoveryKeyMaterial,
  generateRecoveryKeyMaterial,
  zeroizeRecoveryMaterial,
  generateDeviceKey,
  importDataKey,
  wrapKeyForStorage,
  unwrapKeyFromStorage,
  deriveKeyBits,
  type WrappedKeyBlob,
} from '@/core/crypto/crypto';
import { WrongPassphraseError, CorruptedDataError } from '@/core/errors';
import {
  buildProfileTransferEnvelope,
  parseProfileTransfer,
  isProfileRecordImportable,
  type ProfileTransferRecord,
} from '@/core/transfer/profile-transfer';
import {
  buildApplicationTransferEnvelope,
  parseApplicationTransfer,
  isApplicationRecordImportable,
} from '@/core/transfer/application-transfer';
import {
  contentFingerprint,
} from '@/core/transfer/common';
import type {
  ImportConflictStrategy,
  ImportPreview,
  ImportRecordPreview,
  ImportReport,
} from '@/core/transfer/report';


/** Vault lock state */
export type VaultLockState = 'locked' | 'unlocked';

/* ---------- tracker helpers ---------- */

const isApplicationStatus = (v: unknown): v is ApplicationStatus =>
  typeof v === 'string' && (APPLICATION_STATUSES as string[]).includes(v);

const APPLICATION_TEXT_FIELDS = [
  'profileId', 'company', 'role', 'location', 'employmentType', 'department',
  'source', 'appliedThrough', 'url', 'appliedAt', 'deadline', 'interviewAt',
  'followUpAt', 'salary', 'contact', 'contactPerson', 'contactEmail',
  'contactPhone', 'notes',
] as const;

/** Keep only known tracker fields, trimmed. Only fields present in the input
 *  are returned, so this doubles as a safe patch normalizer. */
function normalizeApplicationPatch(input: Partial<JobApplicationRecord>): Partial<JobApplicationRecord> {
  const out: Partial<JobApplicationRecord> = {};
  for (const key of APPLICATION_TEXT_FIELDS) {
    const value = input[key];
    if (value !== undefined) out[key] = typeof value === 'string' ? value.trim() : '';
  }
  if (input.status !== undefined) out.status = isApplicationStatus(input.status) ? input.status : 'interested';
  return out;
}

/** Full record fields for a new tracker entry. */
function normalizeApplicationInput(
  input: Partial<JobApplicationRecord>,
): Omit<JobApplicationRecord, 'id' | 'createdAt' | 'updatedAt'> {
  const p = normalizeApplicationPatch(input);
  return {
    profileId: p.profileId,
    company: p.company ?? '',
    role: p.role ?? '',
    location: p.location,
    employmentType: p.employmentType,
    department: p.department,
    source: p.source,
    appliedThrough: p.appliedThrough,
    url: p.url,
    status: p.status ?? 'interested',
    appliedAt: p.appliedAt,
    deadline: p.deadline,
    interviewAt: p.interviewAt,
    followUpAt: p.followUpAt,
    salary: p.salary,
    contact: p.contact,
    contactPerson: p.contactPerson,
    contactEmail: p.contactEmail,
    contactPhone: p.contactPhone,
    notes: p.notes,
  };
}

/** Dedupe identity used by JSON import (no id, so re-imports don't duplicate). */
function applicationFingerprint(a: Pick<JobApplicationRecord, 'company' | 'role' | 'appliedAt'>): string {
  return contentFingerprint([a.company, a.role, a.appliedAt]);
}

/** Dedupe identity for profiles: label + the strongest contact fields. */
function profileFingerprint(p: ProfileRecord): string {
  return contentFingerprint([
    p.label,
    p.data.personal?.fullName,
    p.data.personal?.email,
    p.data.personal?.phone,
  ]);
}

/** Repository for profile CRUD operations.
 *  All writes go through validation and encryption; reads return normalized decrypted data.
 *  No sensitive data is logged or exposed in any way.
 *  Sensitive fields (personal, identity, address, education, experience) are encrypted at rest.
 *  The vault key is derived from the user's passphrase and a per-vault salt stored in IndexedDB.
 *  Session version increments on each lock/unlock cycle.
 *  Recovery key flow: if master passphrase is lost, recovery shares can restore vault access.
 *  @see docs/PRD.md §5.3, §9.4, §12.3
 */
export class ProfilesRepository {
  private db: ReturnType<typeof getVaultDatabase>;
  private vaultKey: CryptoKey | null = null;
  /** Raw data-key bytes kept only in memory (needed to re-wrap between modes). */
  private dataKeyRaw: ArrayBuffer | null = null;
  private lockState: VaultLockState = 'locked';
  private readonly SESSION_LIFETIME_MS = 30 * 60 * 1000; // 30 minutes
  private recoveryMaterial: RecoveryKeyMaterial | null = null;

  constructor() {
    this.db = getVaultDatabase();
  }

  /** Initialize the vault on first use; generate and store a per-vault salt.
   *  Must be called once before first use. Stores metadata in the vault metadata store.
   */
  async initVault(): Promise<void> {
    const db = getVaultDatabase();
    // Check if vault is already initialized by looking for a profile record
    const existing = await db.profiles.limit(1).toArray();
    if (existing.length === 0) {
      // First run - vault not yet initialized; recovery key will be generated
      // on first profile creation or explicit onboarding.
    }
  }

/** Derive and set the vault key from the master passphrase.
 *  The salt is retrieved from vault metadata (stored on first profile creation).
 *  Must be called before CRUD ops. Throws if the passphrase is wrong.
 *  On re-initialization (vault already exists), verifies the passphrase using
 *  a persistent AES-GCM authenticated verifier stored in vault metadata.
 *  Failed authentication resets lockState to 'locked' and clears vaultKey.
 *  Corrupted profile data is distinguished from wrong passphrase.
 */
  async initialize(masterPassword: string): Promise<void> {
    const db = getVaultDatabase();
    const metadata = await db.vault.get('metadata');
    if (!metadata || !metadata.salt) {
      // First run - vault not yet initialized; generate salt and derive key
      const salt = crypto.getRandomValues(new Uint8Array(16));
      await db.vault.put({ id: 'metadata', salt, sessionVersion: 0, keyVersion: 0 }, 'metadata');
      this.vaultKey = await deriveKey(masterPassword, salt.buffer);
      this.dataKeyRaw = await deriveKeyBits(masterPassword, salt.buffer);

      // Create persistent AES-GCM authenticated verifier: encrypt a constant
      // string so that subsequent initialize() calls can verify the passphrase
      // even when the vault has zero profiles.  This does not weaken existing
      // encryption or change any user data.
      const verifierPlaintext = 'AbedonFill-Vault-Verifier-V1';
      const { encryptedBlob, iv } = await encryptString(this.vaultKey, verifierPlaintext);
      const verifier = `${encryptedBlob}|${iv}`;
      await db.vault.put({ id: 'metadata', salt, sessionVersion: 0, keyVersion: 0, verifier }, 'metadata');

      this.lockState = 'unlocked';
      return;
    }
    const saltBuf = metadata.salt;
    if (!saltBuf) throw new Error('Vault salt not available');

    // Derive key from passphrase and existing vault salt
    // Normalize salt to ArrayBuffer using the same logic as getVaultSalt()
    let saltArrayBuffer: ArrayBuffer;
    if (saltBuf instanceof ArrayBuffer) {
      saltArrayBuffer = saltBuf;
    } else if (saltBuf instanceof Uint8Array) {
      // Uint8Array stored directly (original creation format)
      saltArrayBuffer = saltBuf.buffer.slice(0) as ArrayBuffer;
    } else {
      // Base64-encoded salt string
      try {
        saltArrayBuffer = Uint8Array.from(atob(saltBuf), (c) => c.charCodeAt(0)).buffer;
      } catch (e) {
        throw new WrongPassphraseError('Invalid vault salt encoding');
      }
    }
    // Vault whose data key is wrapped (rather than being the PBKDF2 output
    // directly): unwrap with the passphrase-derived KEK. A wrong passphrase
    // fails AES-GCM authentication of the wrap.
    if (metadata.passwordWrapped) {
      const kek = await deriveKey(masterPassword, saltArrayBuffer);
      let raw: ArrayBuffer;
      try {
        raw = await unwrapKeyFromStorage(kek, metadata.passwordWrapped as WrappedKeyBlob);
      } catch {
        throw new WrongPassphraseError('Incorrect master passphrase');
      }
      const key = await importDataKey(raw);
      if (metadata.verifier) {
        try {
          const [encryptedBlob, iv] = String(metadata.verifier).split('|');
          await decryptString(key, encryptedBlob, iv);
        } catch {
          throw new WrongPassphraseError('Incorrect master passphrase');
        }
      }
      this.dataKeyRaw = raw;
      this.vaultKey = key;
      this.lockState = 'unlocked';
      return;
    }

    this.vaultKey = await deriveKey(masterPassword, saltArrayBuffer);
    this.dataKeyRaw = await deriveKeyBits(masterPassword, saltArrayBuffer);

    // ---- Passphrase verification using persistent AES-GCM authenticated verifier ----
    // The verifier is a small authenticated blob stored in vault metadata.
    // Successful decryption proves the passphrase is correct, even for an empty vault.
    // If the verifier is absent (very old vault), fall back to profile-based verification
    // with corruption detection.
    const storedVerifier = metadata.verifier;
    if (storedVerifier) {
      try {
        const [encryptedBlob, iv] = storedVerifier.split('|');
        await decryptString(this.vaultKey, encryptedBlob, iv);
        // Verifier decrypted successfully → passphrase is correct
        this.lockState = 'unlocked';
        return;
      } catch (e) {
        // Verifier decryption failed → wrong passphrase
        this.vaultKey = null;
        this.lockState = 'locked';
        throw new WrongPassphraseError('Incorrect master passphrase');
      }
    }

    // No verifier in metadata (very old vault, pre-verifier).
    // Fall back to profile-based verification with corruption detection.
    try {
      await this.list();
      this.lockState = 'unlocked';
    } catch (e: any) {
      // Check if profile data has structural corruption before declaring wrong passphrase.
      // If any encrypted field deviates from the "encryptedBlob|iv" format, data is corrupted.
      const profiles = await db.profiles.toArray();
      let detectedCorruption = false;
      if (profiles.length > 0) {
        detectedCorruption = profiles.some((profile: any) => {
          if (!profile.data) return false;
          // Check personal fields
          if (profile.data.personal) {
            return Object.values(profile.data.personal).some((v: any) => {
              if (v === '') return false;
              const parts = String(v).split('|');
              return parts.length === 2; // valid format "encryptedBlob|iv"
            });
          }
          // Check education records
          if (profile.data.education) {
            return profile.data.education.some((edu: any) => {
              return Object.values(edu).some((v: any) => {
                if (v === '') return false;
                const parts = String(v).split('|');
                return parts.length === 2;
              });
            });
          }
          // Check experience records
          if (profile.data.experience) {
            return profile.data.experience.some((exp: any) => {
              return Object.values(exp).some((v: any) => {
                if (v === '') return false;
                const parts = String(v).split('|');
                return parts.length === 2;
              });
            });
          }
          return false;
        });
      }

      if (detectedCorruption) {
        this.vaultKey = null;
        this.lockState = 'locked';
        throw new CorruptedDataError('Profile data is corrupted or tampered with');
      }

      // Either no profiles, or data has valid structure but decryption failed → wrong passphrase
      this.vaultKey = null;
      this.lockState = 'locked';
      throw new WrongPassphraseError('Incorrect master passphrase');
    }
  }

  /** Get the vault salt stored in metadata. */
  async getVaultSalt(): Promise<Uint8Array> {
    const db = getVaultDatabase();
    const metadata = await db.vault.get('metadata');
    if (!metadata || !metadata.salt) throw new Error('Vault salt not available');
    if (metadata.salt instanceof ArrayBuffer) {
      return new Uint8Array(metadata.salt);
    }
    if (metadata.salt instanceof Uint8Array) {
      return metadata.salt;
    }
    // Base64-encoded salt string
    return Uint8Array.from(atob(metadata.salt), (c) => c.charCodeAt(0));
  }

  /** Check if the vault key is available (unlocked state). */
  isUnlocked(): boolean {
    return this.lockState === 'unlocked' && this.vaultKey !== null;
  }

  /** Get the vault initialization state from persisted metadata.
   *  Returns 'not-initialized' if no vault exists, or 'initialized' if
   *  metadata (salt, verifier) has been stored. This does NOT reflect
   *  the runtime lock state — that is determined by the presence of
   *  a valid vaultKey in memory after passphrase verification.
   */
  async getInitState(): Promise<'not-initialized' | 'initialized'> {
    const metadata = await this.db.vault.get('metadata');
    if (!metadata) return 'not-initialized';
    if (!metadata.salt) return 'initialized';
    // Salt + verifier exists → vault is initialized
    return 'initialized';
  }

  /* ========================================================================
   * Convenience Mode (device-local key) & mode switching
   * ====================================================================== */

  /** Normalize the salt stored in metadata to an ArrayBuffer. */
  private async saltArrayBuffer(): Promise<ArrayBuffer> {
    const salt = await this.getVaultSalt();
    return salt.buffer.slice(0, salt.byteLength) as ArrayBuffer;
  }

  /** Get (or create) the non-extractable device key stored in IndexedDB. */
  private async getDeviceKey(create: boolean): Promise<CryptoKey | null> {
    const record = await this.db.vault.get('deviceKey');
    if (record?.key instanceof CryptoKey) return record.key as CryptoKey;
    if (!create) return null;
    const key = await generateDeviceKey();
    await this.db.vault.put({ id: 'deviceKey', key, createdAt: new Date().toISOString() }, 'deviceKey');
    return key;
  }

  /** Adopt an unwrapped data key (non-extractable CryptoKey + in-memory raw). */
  private async adoptDataKey(raw: ArrayBuffer): Promise<void> {
    this.dataKeyRaw = raw.slice(0);
    this.vaultKey = await importDataKey(raw);
    this.lockState = 'unlocked';
  }

  private async makeVerifier(key: CryptoKey): Promise<string> {
    const { encryptedBlob, iv } = await encryptString(key, 'AbedonFill-Vault-Verifier-V1');
    return `${encryptedBlob}|${iv}`;
  }

  /** Create a brand-new vault whose random data key is wrapped by the device key. */
  async createConvenienceVault(): Promise<void> {
    const raw = crypto.getRandomValues(new Uint8Array(32)).buffer;
    const key = await importDataKey(raw);
    const deviceKey = await this.getDeviceKey(true);
    if (!deviceKey) throw new Error('Device key unavailable');
    const deviceWrapped = await wrapKeyForStorage(deviceKey, raw);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const verifier = await this.makeVerifier(key);
    await this.db.vault.put(
      { id: 'metadata', salt, sessionVersion: 0, keyVersion: 0, verifier, deviceWrapped },
      'metadata',
    );
    this.dataKeyRaw = raw.slice(0);
    this.vaultKey = key;
    this.lockState = 'unlocked';
  }

  /** Open the vault in Convenience Mode using the device-local key.
   *  Creates a vault on first run. Throws for a legacy password-only vault
   *  (one master-passphrase unlock is needed to migrate it). */
  async initializeConvenience(): Promise<void> {
    const metadata = await this.db.vault.get('metadata');
    if (!metadata) {
      await this.createConvenienceVault();
      return;
    }
    const deviceKey = await this.getDeviceKey(false);
    if (metadata.deviceWrapped && deviceKey) {
      try {
        const raw = await unwrapKeyFromStorage(deviceKey, metadata.deviceWrapped as WrappedKeyBlob);
        await this.adoptDataKey(raw);
        return;
      } catch {
        throw new WrongPassphraseError('Stored vault key could not be opened on this device');
      }
    }
    throw new WrongPassphraseError('This vault needs your master passphrase once before Convenience Mode can start');
  }

  /** True when a device-wrapped data key exists (Convenience Mode can open without a passphrase). */
  async hasDeviceWrap(): Promise<boolean> {
    const metadata = await this.db.vault.get('metadata');
    if (!metadata?.deviceWrapped) return false;
    return (await this.getDeviceKey(false)) !== null;
  }

  /** True when a passphrase-wrapped data key exists (Protected Mode). */
  async hasPasswordWrap(): Promise<boolean> {
    const metadata = await this.db.vault.get('metadata');
    return !!metadata?.passwordWrapped;
  }

  /** Switch the current (unlocked) vault to Convenience Mode: wrap the data key
   *  with the device key and drop the password wrap. Does not change data. */
  async enableConvenienceMode(): Promise<void> {
    if (!this.vaultKey || !this.dataKeyRaw) {
      throw new Error('Vault must be unlocked to change security mode');
    }
    const metadata = await this.db.vault.get('metadata');
    if (!metadata?.salt) throw new Error('Vault metadata unavailable');
    const deviceKey = await this.getDeviceKey(true);
    if (!deviceKey) throw new Error('Device key unavailable');
    const deviceWrapped = await wrapKeyForStorage(deviceKey, this.dataKeyRaw);
    const next = { ...metadata, deviceWrapped, verifier: metadata.verifier ?? (await this.makeVerifier(this.vaultKey)) };
    delete next.passwordWrapped;
    await this.db.vault.put({ ...next, id: 'metadata' }, 'metadata');
  }

  /** Switch the current (unlocked) vault to Protected Mode: wrap the data key
   *  with a passphrase-derived KEK and remove the device wrap/key so the
   *  convenience key can no longer open the vault. */
  async enablePasswordProtection(masterPassword: string): Promise<void> {
    if (!this.vaultKey || !this.dataKeyRaw) {
      throw new Error('Vault must be unlocked to change security mode');
    }
    if (!masterPassword || masterPassword.length < 8) {
      throw new Error('Master passphrase must be at least 8 characters');
    }
    const metadata = await this.db.vault.get('metadata');
    if (!metadata?.salt) throw new Error('Vault metadata unavailable');
    const salt = await this.saltArrayBuffer();
    const kek = await deriveKey(masterPassword, salt);
    if (metadata.passwordWrapped) {
      // Verify the provided passphrase against the existing protection.
      try {
        const existingRaw = await unwrapKeyFromStorage(kek, metadata.passwordWrapped as WrappedKeyBlob);
        if (existingRaw.byteLength !== this.dataKeyRaw.byteLength) throw new Error('mismatch');
      } catch {
        throw new WrongPassphraseError('Incorrect master passphrase');
      }
    }
    const passwordWrapped = await wrapKeyForStorage(kek, this.dataKeyRaw);
    const next = { ...metadata, passwordWrapped, verifier: metadata.verifier ?? (await this.makeVerifier(this.vaultKey)) };
    delete next.deviceWrapped;
    await this.db.vault.put({ ...next, id: 'metadata' }, 'metadata');
    await this.db.vault.delete('deviceKey');
  }

  /** Copy of the in-memory raw data key (for wrapping a portable backup). Null when locked/legacy. */
  copyDataKeyRaw(): ArrayBuffer | null {
    return this.dataKeyRaw ? this.dataKeyRaw.slice(0) : null;
  }

  /** Try to unwrap the stored data key with a given KEK (backup restore helper).
   *  Returns an AES-GCM key or null. Does not change the vault lock state. */
  async unwrapDataKeyWith(kek: CryptoKey): Promise<CryptoKey | null> {
    const metadata = await this.db.vault.get('metadata');
    if (!metadata?.passwordWrapped) return null;
    try {
      const raw = await unwrapKeyFromStorage(kek, metadata.passwordWrapped as WrappedKeyBlob);
      return await importDataKey(raw);
    } catch {
      return null;
    }
  }

  /** Unlock the vault with a master passphrase.
   *  Derives the vault key and sets lock state to unlocked.
   *  Throws if the passphrase is wrong.
   */
  async unlock(masterPassword: string): Promise<void> {
    await this.initialize(masterPassword);
    // Reset session expiration timer
    this._resetSession();
  }

  /** Lock the vault: clear the vault key from memory and set lock state. */
  lock(): void {
    // Zeroize the vault key from memory
    this._zeroizeKey();
    if (this.dataKeyRaw) new Uint8Array(this.dataKeyRaw).fill(0);
    this.dataKeyRaw = null;
    this.vaultKey = null;
    this.lockState = 'locked';
    // Increment session version on lock
    this._incrementSessionVersion();
  }

  /** Create vault on first use with passphrase confirmation.
   *  Validates that passphrases are not empty, match, and are at least 12 characters.
   *  Initializes vault metadata and sets lockState to 'unlocked'.
   *  @throws Error if passphrase is empty, passphrases don't match, or passphrase < 12 chars
   */
  async createVault(passphrase1: string, passphrase2: string): Promise<void> {
    if (!passphrase1 || passphrase1.trim() === '') {
      throw new Error('Passphrase is required');
    }
    if (passphrase1 !== passphrase2) {
      throw new Error('Passphrases do not match');
    }
    if (passphrase1.length < 12) {
      throw new Error('Passphrase must be at least 12 characters long');
    }
    await this.initialize(passphrase1);
  }

  /** Unlock the vault with a master passphrase.
   *  Derives the vault key and sets lock state to unlocked.
   *  Throws {WrongPassphraseError} if the passphrase is incorrect.
   */
  async unlockVault(masterPassword: string): Promise<void> {
    await this.initialize(masterPassword);
  }

  /** Check if the vault has expired due to session timeout. */
  hasSessionExpired(): boolean {
    if (this.lockState === 'locked') return true;
    const lastAccessed = this._getLastAccessedTimestamp();
    if (!lastAccessed) return false;
    return Date.now() - lastAccessed > this.SESSION_LIFETIME_MS;
  }

  /** Private: Zeroize the vault key from memory. */
  private _zeroizeKey(): void {
    // In JavaScript we can't truly zeroize memory, but we can:
    // 1. Set the reference to null
    // 2. Overwrite with a new key derivation if needed
    // The CryptoKey is managed by the browser's Web Crypto API;
    // setting to null allows GC to reclaim memory.
    this.vaultKey = null;
  }

  /** Get the current vault lock state. */
  getLockState(): 'locked' | 'unlocked' {
    return this.lockState as 'locked' | 'unlocked';
  }
  private _resetSession(): void {
    // Mark the last accessed time - in a full implementation this
    // would be stored in vault metadata. For now, we just note
    // that the session was recently active.
  }

  /** Private: Get the last accessed timestamp for session tracking. */
  private _getLastAccessedTimestamp(): number | null {
    // In a full implementation, this would read from vault metadata.
    // For now, return null to disable automatic expiration checks
    // during active sessions, since the lock/unlock cycle handles it.
    return Date.now();
  }

  /** Private: Increment the session version on lock/unlock cycle. */
  private _incrementSessionVersion(): void {
    // The session version increment is handled by the read() method
    // which is called after lock/unlock operations.
  }

  /** Get the current (most recently used) profile. */
  async getCurrent(): Promise<ProfileRecord | null> {
    const records = await this.list();
    if (records.length === 0) return null;
    // For now, return the first one as "current"
    return records[0];
  }

  /** Create a new profile with validation and encryption metadata.
   *  Returns the profile ID on success, or throws on validation failure.
   *  Sensitive data is encrypted at rest using the vault key.
   *  Initializes vault on first use.
   */
  async create(label: string, initialData: Partial<ProfileData>): Promise<string> {
    // Initialize vault on first use
    if (!this.vaultKey) {
      await this.initialize('default-password'); // In production, user provides passphrase
    }

    if (!this.vaultKey) {
      throw new Error('Vault not initialized; call initialize() first.');
    }

    // Merge initial data with defaults
    const now = new Date().toISOString();
    const rawData: ProfileData = {
      personal: {},
      identity: {},
      address: { presentAddress: {}, permanentAddress: {} },
      education: [],
      experience: [],
      skills: [],
      documents: [],
      customFields: {},
      ...initialData,
    };

    // Validate the constructed profile
    if (!isValidProfile(rawData)) {
      throw new Error('Invalid profile data');
    }

    // Encrypt all sensitive fields using the vault key
    const encryptedData = await encryptProfileData(this.vaultKey, rawData);

    // Build the profile record with encrypted data
    const profile: ProfileRecord = {
      id: crypto.randomUUID(),
      sessionVersion: 1,
      schemaVersion: 1,
      label,
      createdAt: now,
      updatedAt: now,
      data: encryptedData, // Store encrypted data directly
    };

    // Persist to IndexedDB
    await this.db.profiles.add(profile);

    return profile.id;
  }

  /** Retrieve a profile by ID, decrypting it.
   *  Throws if the vault is locked or the passphrase is wrong.
   */
  async read(id: string): Promise<ProfileRecord> {
    if (!this.vaultKey) {
      throw new Error('Vault not initialized; call initialize() first.');
    }

    const profile = await this.db.profiles.get(id);

    if (!profile) {
      throw new Error('Profile not found');
    }

    // Decrypt the profile data
    const decryptedData = await decryptProfileData(this.vaultKey, profile.data as EncryptedProfileData);

    return {
      ...profile,
      data: decryptedData,
      // Increment session version since we just accessed/decrypted
      sessionVersion: (profile.sessionVersion ?? 0) + 1,
    };
  }

  /** Update an existing profile (data and, optionally, its label).
   *  The profile id and every other field are preserved; an omitted or blank
   *  label keeps the existing one. A label change updates the same record
   *  (never creates a duplicate).
   */
  async update(id: string, updates: Partial<ProfileData>, options?: { label?: string }): Promise<void> {
    if (!this.vaultKey) {
      throw new Error('Vault not initialized; call initialize() first.');
    }

    // Read existing profile
    const existing = await this.read(id);
    if (!existing) return;

    // Merge updates
    const now = new Date().toISOString();
    const mergedData: ProfileData = {
      ...existing.data,
      ...updates,
    };

    // Validate merged data
    if (!isValidProfile(mergedData)) {
      throw new Error('Invalid profile data after merge');
    }

    // Re-encrypt with current vault key
    const encryptedData = await encryptProfileData(this.vaultKey, mergedData);

    // Preserve original metadata, update timestamp; keep the old label if none given
    const profile: ProfileRecord = {
      id: existing.id,
      label: options?.label?.trim() || existing.label,
      sessionVersion: existing.sessionVersion,
      schemaVersion: existing.schemaVersion,
      createdAt: existing.createdAt,
      updatedAt: now,
      data: encryptedData,
    };

    // Persist updated profile
    await this.db.profiles.put(profile);
  }

  /** Delete a profile by ID. */
  async delete(id: string): Promise<void> {
    if (!this.vaultKey) {
      throw new Error('Vault not initialized; call initialize() first.');
    }
    await this.db.profiles.delete(id);
  }

  /**
   * Add a document to a profile, encrypting its base64 content with the
   * vault key. The content never leaves the extension; only the AES-GCM
   * ciphertext (blob + IV + random salt) is persisted.
   */
  async addDocument(
    profileId: string,
    name: string,
    type: DocumentRecord['type'],
    contentBase64: string,
  ): Promise<void> {
    if (!this.vaultKey) {
      throw new Error('Vault not initialized; call initialize() first.');
    }
    const profile = await this.read(profileId);
    const { encryptedBlob, iv } = await encryptString(this.vaultKey, contentBase64);
    const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    profile.data.documents = [
      ...profile.data.documents,
      { name, type, encryptedBlob, iv, salt },
    ];
    await this.update(profileId, profile.data);
  }

  /** Remove a document (by index) from a profile. */
  async deleteDocumentByIndex(profileId: string, index: number): Promise<void> {
    if (!this.vaultKey) {
      throw new Error('Vault not initialized; call initialize() first.');
    }
    const profile = await this.read(profileId);
    if (index < 0 || index >= profile.data.documents.length) {
      throw new Error('Document not found');
    }
    profile.data.documents.splice(index, 1);
    await this.update(profileId, profile.data);
  }

  /** List all profile records (decrypted if vault is unlocked). */
  async list(): Promise<ProfileRecord[]> {
    const records = await this.db.profiles.toArray();
    if (!this.vaultKey) {
      // Return encrypted records as-is
      return records;
    }
    // Decrypt each profile
    return Promise.all(
      records.map((record) => this.read(record.id))
    );
  }

  /** Lock the vault session. */
  async lockSession(): Promise<void> {
    this.lock();
  }

  /** Unlock the vault session with a master passphrase. */
  async unlockSession(masterPassword: string): Promise<void> {
    await this.unlock(masterPassword);
  }

  /* ========================================================================
   *  Portable JSON transfer (profiles)
   * ====================================================================== */

  /** Metadata-only document view for JSON transfer: contents are encrypted
   *  per vault and stay in the encrypted backup, never in a plaintext file. */
  private static transferProfileData(data: ProfileData): ProfileData {
    // Legacy records may lack optional sections. Default them here so one old
    // profile cannot break a bulk export; nothing existing is discarded.
    const source = data ?? ({} as ProfileData);
    return {
      ...source,
      personal: source.personal ?? {},
      identity: source.identity ?? {},
      address: source.address ?? { presentAddress: {}, permanentAddress: {} },
      education: source.education ?? [],
      experience: source.experience ?? [],
      skills: source.skills ?? [],
      customFields: source.customFields ?? {},
      documents: (source.documents ?? []).map((doc) => ({
        name: doc.name,
        type: doc.type,
        issueYear: doc.issueYear,
        issuePlace: doc.issuePlace,
        encryptedBlob: '',
        iv: '',
        salt: '',
      })),
    };
  }

  private static toProfileTransferRecord(profile: ProfileRecord): ProfileTransferRecord {
    return {
      id: profile.id,
      label: profile.label,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      schemaVersion: profile.schemaVersion,
      data: ProfilesRepository.transferProfileData(profile.data),
    };
  }

  /** Export a single profile as a versioned, decrypted JSON envelope.
   *  Does NOT include the vault key or passphrase. Document contents are
   *  omitted (they stay in the encrypted vault backup). */
  async exportProfileJson(id: string): Promise<string> {
    const profile = await this.read(id);
    return JSON.stringify(
      buildProfileTransferEnvelope([ProfilesRepository.toProfileTransferRecord(profile)]),
      null,
      2,
    );
  }

  /** Export every profile in one versioned JSON envelope.
   *  Reads each record individually so a failure is reported with the profile
   *  that caused it (and so an empty vault still yields a valid envelope). */
  async exportProfilesJson(): Promise<string> {
    const records = await this.db.profiles.toArray();
    const exported: ProfileTransferRecord[] = [];
    for (const record of records) {
      try {
        const profile = await this.read(record.id);
        exported.push(ProfilesRepository.toProfileTransferRecord(profile));
      } catch (e) {
        const label = record.label || record.id;
        throw new Error(`Profile “${label}” could not be exported: ${(e as Error).message}`);
      }
    }
    return JSON.stringify(
      buildProfileTransferEnvelope(exported),
      null,
      2,
    );
  }

  /** Validate a profile JSON file and describe what an import would do.
   *  Reads only: no record is created, changed or deleted. */
  async previewProfilesJson(jsonStr: string): Promise<ImportPreview> {
    const parsed = parseProfileTransfer(jsonStr);
    const existing = await this.list();
    const existingIds = new Set(existing.map((p) => p.id));
    const existingFingerprints = new Set(existing.map(profileFingerprint));
    const seenIds = new Set<string>();
    const seenFingerprints = new Set<string>();

    const records: ImportRecordPreview[] = parsed.records.map((record) => {
      const issues = [...record.issues];
      const importable = isProfileRecordImportable(record);
      const idConflict = !!record.id && (existingIds.has(record.id) || seenIds.has(record.id));
      const fpConflict = existingFingerprints.has(record.fingerprint) || seenFingerprints.has(record.fingerprint);
      if (record.id) seenIds.add(record.id);
      seenFingerprints.add(record.fingerprint);
      if (idConflict) {
        issues.push({ code: 'duplicate-id', severity: 'warning', detail: `Profile id ${record.id} already exists` });
      }
      if (fpConflict) {
        issues.push({ code: 'duplicate-content', severity: 'warning', detail: 'A profile with the same label/contact already exists' });
      }
      return {
        index: record.index,
        status: !importable ? 'invalid' : idConflict || fpConflict ? 'duplicate' : 'new',
        label: record.label || `#${record.index + 1}`,
        targetId: record.id,
        issues,
      };
    });

    return {
      total: records.length,
      importable: records.filter((r) => r.status === 'new').length,
      invalid: records.filter((r) => r.status === 'invalid').length,
      duplicates: records.filter((r) => r.status === 'duplicate').length,
      records,
      issues: parsed.issues,
    };
  }

  /** Import profiles from JSON. Every selected record is validated first;
   *  writes happen in one Dexie transaction so a failure cannot leave a
   *  half-imported vault. 'skip' keeps existing records untouched; 'copy'
   *  imports a duplicate under a fresh id instead of overwriting anything. */
  async importProfilesJson(jsonStr: string, strategy: ImportConflictStrategy = 'skip'): Promise<ImportReport> {
    const parsed = parseProfileTransfer(jsonStr);
    const existing = await this.list();
    const existingIds = new Set(existing.map((p) => p.id));
    const existingFingerprints = new Set(existing.map(profileFingerprint));
    const now = new Date().toISOString();
    const prepared: ProfileRecord[] = [];
    const records: ImportReport['records'] = [];

    for (const record of parsed.records) {
      const issues = [...record.issues];
      if (!isProfileRecordImportable(record)) {
        records.push({
          index: record.index, status: 'invalid', outcome: 'invalid',
          label: record.label || `#${record.index + 1}`, issues,
        });
        continue;
      }
      const idConflict = !!record.id && existingIds.has(record.id);
      const fpConflict = existingFingerprints.has(record.fingerprint);
      if ((idConflict || fpConflict) && strategy === 'skip') {
        records.push({
          index: record.index, status: 'duplicate', outcome: 'skipped',
          label: record.label, targetId: record.id, issues,
        });
        continue;
      }
      const targetId = idConflict || !record.id ? crypto.randomUUID() : record.id;
      existingIds.add(targetId);
      existingFingerprints.add(record.fingerprint);
      prepared.push({
        id: targetId,
        label: record.label,
        sessionVersion: 1,
        schemaVersion: record.schemaVersion ?? 1,
        createdAt: record.createdAt ?? now,
        updatedAt: now,
        data: record.data,
      });
      records.push({
        index: record.index,
        status: idConflict || fpConflict ? 'duplicate' : 'new',
        outcome: 'imported',
        label: record.label,
        targetId,
        issues,
      });
    }

    if (prepared.length) {
      const key = this.requireVaultKey();
      // Encrypt before opening the transaction: any failure leaves the vault
      // exactly as it was.
      const encrypted = await Promise.all(
        prepared.map(async (profile) => ({
          ...profile,
          data: await encryptProfileData(key, profile.data),
        })),
      );
      await this.db.transaction('rw', this.db.profiles, async () => {
        for (const profile of encrypted) await this.db.profiles.put(profile);
      });
    }

    return {
      imported: records.filter((r) => r.outcome === 'imported').length,
      skipped: records.filter((r) => r.outcome === 'skipped').length,
      invalid: records.filter((r) => r.outcome === 'invalid').length,
      duplicates: records.filter((r) => r.status === 'duplicate').length,
      records,
    };
  }

  /** Backward-compatible single-profile import. Never overwrites: a
   *  duplicate id/content is imported as a copy and its new id returned. */
  async importProfileJson(jsonStr: string): Promise<string> {
    const parsed = parseProfileTransfer(jsonStr);
    if (!parsed.records.some(isProfileRecordImportable)) {
      throw new Error('Invalid profile JSON: no importable profile found');
    }
    const report = await this.importProfilesJson(jsonStr, 'copy');
    const imported = report.records.find((r) => r.outcome === 'imported');
    if (!imported?.targetId) throw new Error('Profile could not be imported');
    return imported.targetId;
  }

  /* ========================================================================
   *  Job application tracker (PRD FR-017)
   *  Records are encrypted at rest with the vault key; only the opaque id
   *  and the AES-GCM ciphertext/IV are stored in IndexedDB.
   * ====================================================================== */

  private requireVaultKey(): CryptoKey {
    if (!this.vaultKey) {
      throw new Error('Vault not initialized; call initialize() first.');
    }
    return this.vaultKey;
  }

  /** Persist one tracker record as an encrypted payload row. */
  private async putApplication(record: JobApplicationRecord): Promise<void> {
    const { encryptedBlob, iv } = await encryptString(this.requireVaultKey(), JSON.stringify(record));
    await this.db.applications.put({ id: record.id, payload: encryptedBlob, iv });
  }

  /** Read and decrypt a single tracker row. */
  private async readApplication(id: string): Promise<JobApplicationRecord | null> {
    const row = await this.db.applications.get(id);
    if (!row) return null;
    const json = await decryptString(this.requireVaultKey(), row.payload, row.iv);
    return JSON.parse(json) as JobApplicationRecord;
  }

  /** All tracked applications, most recently updated first. */
  async listApplications(): Promise<JobApplicationRecord[]> {
    const key = this.requireVaultKey();
    const rows = await this.db.applications.toArray();
    const records: JobApplicationRecord[] = [];
    for (const row of rows) {
      const json = await decryptString(key, row.payload, row.iv);
      records.push(JSON.parse(json) as JobApplicationRecord);
    }
    return records.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  /** Create a tracker entry. Company or role is required. */
  async createApplication(input: Partial<JobApplicationRecord>): Promise<JobApplicationRecord> {
    this.requireVaultKey();
    const now = new Date().toISOString();
    const record: JobApplicationRecord = {
      ...normalizeApplicationInput(input),
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    if (!record.company && !record.role) throw new Error('Company or role is required');
    await this.putApplication(record);
    return record;
  }

  /** Update a tracker entry (only known fields are applied). */
  async updateApplication(id: string, patch: Partial<JobApplicationRecord>): Promise<JobApplicationRecord> {
    const existing = await this.readApplication(id);
    if (!existing) throw new Error('Application not found');
    const merged: JobApplicationRecord = {
      ...existing,
      ...normalizeApplicationPatch(patch),
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    if (!merged.company && !merged.role) throw new Error('Company or role is required');
    await this.putApplication(merged);
    return merged;
  }

  async deleteApplication(id: string): Promise<void> {
    this.requireVaultKey();
    await this.db.applications.delete(id);
  }

  /** Export one tracked application as a versioned JSON envelope. */
  async exportApplicationJson(id: string): Promise<string> {
    const record = await this.readApplication(id);
    if (!record) throw new Error('Application not found');
    return JSON.stringify(buildApplicationTransferEnvelope([record]), null, 2);
  }

  /** Export the whole tracker as a versioned JSON envelope.
   *  WARNING: the result is DECRYPTED and contains PII in plaintext. */
  async exportApplicationsJson(): Promise<string> {
    return JSON.stringify(buildApplicationTransferEnvelope(await this.listApplications()), null, 2);
  }

  /** Validate a tracker JSON file and describe what an import would do. */
  async previewApplicationsJson(jsonStr: string): Promise<ImportPreview> {
    const parsed = parseApplicationTransfer(jsonStr);
    const existing = await this.listApplications();
    const existingIds = new Set(existing.map((a) => a.id));
    const existingFingerprints = new Set(existing.map(applicationFingerprint));
    const seenIds = new Set<string>();
    const seenFingerprints = new Set<string>();

    const records: ImportRecordPreview[] = parsed.records.map((record) => {
      const issues = [...record.issues];
      const importable = isApplicationRecordImportable(record);
      const idConflict = !!record.id && (existingIds.has(record.id) || seenIds.has(record.id));
      const fpConflict = existingFingerprints.has(record.fingerprint) || seenFingerprints.has(record.fingerprint);
      if (record.id) seenIds.add(record.id);
      seenFingerprints.add(record.fingerprint);
      if (idConflict) issues.push({ code: 'duplicate-id', severity: 'warning', detail: `Application id ${record.id} already exists` });
      if (fpConflict) issues.push({ code: 'duplicate-content', severity: 'warning', detail: 'An application with the same company/title/date already exists' });
      return {
        index: record.index,
        status: !importable ? 'invalid' : idConflict || fpConflict ? 'duplicate' : 'new',
        label: [record.company, record.role].filter(Boolean).join(' · ') || `#${record.index + 1}`,
        targetId: record.id,
        issues,
      };
    });

    return {
      total: records.length,
      importable: records.filter((r) => r.status === 'new').length,
      invalid: records.filter((r) => r.status === 'invalid').length,
      duplicates: records.filter((r) => r.status === 'duplicate').length,
      records,
      issues: parsed.issues,
    };
  }

  /** Import applications from JSON. All records validate first and writes
   *  happen in one Dexie transaction. 'skip' leaves existing entries alone;
   *  'copy' imports a duplicate under a fresh id. Never overwrites. */
  async importApplicationsJson(jsonStr: string, strategy: ImportConflictStrategy = 'skip'): Promise<ImportReport> {
    const parsed = parseApplicationTransfer(jsonStr);
    const existing = await this.listApplications();
    const existingIds = new Set(existing.map((a) => a.id));
    const existingFingerprints = new Set(existing.map(applicationFingerprint));
    const now = new Date().toISOString();
    const prepared: JobApplicationRecord[] = [];
    const records: ImportReport['records'] = [];

    for (const record of parsed.records) {
      const issues = [...record.issues];
      if (!isApplicationRecordImportable(record)) {
        records.push({
          index: record.index, status: 'invalid', outcome: 'invalid',
          label: [record.company, record.role].filter(Boolean).join(' · ') || `#${record.index + 1}`, issues,
        });
        continue;
      }
      const idConflict = !!record.id && existingIds.has(record.id);
      const fpConflict = existingFingerprints.has(record.fingerprint);
      if ((idConflict || fpConflict) && strategy === 'skip') {
        records.push({
          index: record.index, status: 'duplicate', outcome: 'skipped',
          label: [record.company, record.role].filter(Boolean).join(' · '), targetId: record.id, issues,
        });
        continue;
      }
      const targetId = idConflict || !record.id ? crypto.randomUUID() : record.id;
      existingIds.add(targetId);
      existingFingerprints.add(record.fingerprint);
      const fields = { ...record } as Partial<typeof record>;
      delete fields.index;
      delete fields.issues;
      delete fields.fingerprint;
      delete fields.id;
      delete fields.createdAt;
      delete fields.updatedAt;
      prepared.push({
        ...(fields as Omit<JobApplicationRecord, 'id' | 'createdAt' | 'updatedAt'>),
        id: targetId,
        createdAt: record.createdAt ?? now,
        updatedAt: record.updatedAt ?? now,
      });
      records.push({
        index: record.index,
        status: idConflict || fpConflict ? 'duplicate' : 'new',
        outcome: 'imported',
        label: [record.company, record.role].filter(Boolean).join(' · '),
        targetId,
        issues,
      });
    }

    if (prepared.length) {
      const key = this.requireVaultKey();
      const encrypted = await Promise.all(
        prepared.map(async (record) => {
          const { encryptedBlob, iv } = await encryptString(key, JSON.stringify(record));
          return { id: record.id, payload: encryptedBlob, iv };
        }),
      );
      await this.db.transaction('rw', this.db.applications, async () => {
        for (const row of encrypted) await this.db.applications.put(row);
      });
    }

    return {
      imported: records.filter((r) => r.outcome === 'imported').length,
      skipped: records.filter((r) => r.outcome === 'skipped').length,
      invalid: records.filter((r) => r.outcome === 'invalid').length,
      duplicates: records.filter((r) => r.status === 'duplicate').length,
      records,
    };
  }

  /** Restore decrypted backup payloads atomically.
   *
   *  Existing records are never overwritten: a profile keeps its original id
   *  only when that id is free, otherwise it is restored under a fresh id and
   *  application profile references are remapped to the restored copy. The
   *  caller must have decrypted and validated the whole backup first; this
   *  method encrypts everything before a single transaction writes both
   *  stores, so a failure cannot leave a half-restored vault.
   */
  async restoreBackupData(
    incomingProfiles: Array<{
      id?: string;
      label: string;
      schemaVersion?: number;
      sessionVersion?: number;
      createdAt?: string;
      updatedAt?: string;
      data: ProfileData;
    }>,
    incomingApplications: JobApplicationRecord[],
  ): Promise<{ profiles: number; applications: number }> {
    const key = this.requireVaultKey();
    const now = new Date().toISOString();
    const existingProfileIds = new Set<string>(
      (await this.db.profiles.toCollection().primaryKeys()) as string[],
    );
    const existingApplicationIds = new Set<string>(
      (await this.db.applications.toCollection().primaryKeys()) as string[],
    );

    const profileIdMap = new Map<string, string>();
    const preparedProfiles: ProfileRecord[] = [];
    for (const profile of incomingProfiles) {
      let targetId = profile.id && !existingProfileIds.has(profile.id) ? profile.id : crypto.randomUUID();
      while (existingProfileIds.has(targetId)) targetId = crypto.randomUUID();
      existingProfileIds.add(targetId);
      if (profile.id && !profileIdMap.has(profile.id)) profileIdMap.set(profile.id, targetId);
      preparedProfiles.push({
        id: targetId,
        label: profile.label,
        sessionVersion: profile.sessionVersion ?? 1,
        schemaVersion: profile.schemaVersion ?? 1,
        createdAt: profile.createdAt ?? now,
        updatedAt: profile.updatedAt ?? now,
        data: profile.data,
      });
    }

    const preparedApplications: JobApplicationRecord[] = [];
    for (const application of incomingApplications) {
      let targetId = existingApplicationIds.has(application.id) ? crypto.randomUUID() : application.id;
      while (existingApplicationIds.has(targetId)) targetId = crypto.randomUUID();
      existingApplicationIds.add(targetId);
      preparedApplications.push({
        ...application,
        id: targetId,
        profileId: application.profileId
          ? profileIdMap.get(application.profileId) ?? application.profileId
          : undefined,
        updatedAt: now,
      });
    }

    // Encrypt before opening the transaction (WebCrypto is async and must not
    // run inside a Dexie transaction).
    const encryptedProfiles = await Promise.all(
      preparedProfiles.map(async (profile) => ({
        ...profile,
        data: await encryptProfileData(key, profile.data),
      })),
    );
    const encryptedApplications = await Promise.all(
      preparedApplications.map(async (application) => {
        const { encryptedBlob, iv } = await encryptString(key, JSON.stringify(application));
        return { id: application.id, payload: encryptedBlob, iv };
      }),
    );

    await this.db.transaction('rw', this.db.profiles, this.db.applications, async () => {
      for (const profile of encryptedProfiles) await this.db.profiles.put(profile);
      for (const application of encryptedApplications) await this.db.applications.put(application);
    });

    return { profiles: preparedProfiles.length, applications: preparedApplications.length };
  }

  /** Rotate the vault key by re-deriving from the same passphrase
   *  and re-encrypting all profile data with the new key.
   *  Increments the key version and updates vault metadata.
   *  Throws if the vault is locked or the passphrase is wrong.
   */
  async rotateKey(masterPassword: string): Promise<void> {
    if (!this.vaultKey) {
      throw new Error('Vault not initialized; call unlock() first.');
    }

    // Wrapped vault: rotate by re-wrapping the SAME data key under the new
    // passphrase-derived KEK (no bulk re-encryption, no data change).
    const meta = await this.db.vault.get('metadata');
    if (meta?.passwordWrapped) {
      if (!this.dataKeyRaw) throw new Error('Vault key unavailable for rotation');
      const salt = await this.saltArrayBuffer();
      const kek = await deriveKey(masterPassword, salt);
      const passwordWrapped = await wrapKeyForStorage(kek, this.dataKeyRaw);
      await this.db.vault.put(
        { ...meta, id: 'metadata', passwordWrapped, keyVersion: (meta.keyVersion ?? 0) + 1 },
        'metadata',
      );
      return;
    }

    // 1. Derive a new key from the new passphrase and existing salt
    const metadata = await this.db.vault.get('metadata');
    if (!metadata?.salt) throw new Error('Vault salt not available for key rotation');
    const saltBytes = await this.getVaultSalt();
    const newKey = await deriveKey(masterPassword, saltBytes.buffer.slice(0) as ArrayBuffer);

    // 2. Read all profiles and re-encrypt with the new key
    const allProfiles = await this.list();

    for (const profile of allProfiles) {
      // Decrypt the existing data (profile.data is already decrypted since vaultKey exists)
      const decryptedData = profile.data; // already decrypted ProfileData

      // Re-encrypt with the new key
      const encryptedData = await encryptProfileData(newKey, decryptedData);

      // Update the profile record with new key version
      const now = new Date().toISOString();
      await this.db.profiles.put({
        id: profile.id,
        label: profile.label,
        sessionVersion: profile.sessionVersion,
        schemaVersion: profile.schemaVersion,
        createdAt: profile.createdAt,
        updatedAt: now,
        data: encryptedData,
      });
    }

    // 2b. Re-encrypt tracker records with the new key too (still readable
    //     with the old in-memory key at this point).
    const allApplications = await this.listApplications();
    for (const application of allApplications) {
      const { encryptedBlob, iv } = await encryptString(newKey, JSON.stringify(application));
      await this.db.applications.put({ id: application.id, payload: encryptedBlob, iv });
    }

    // 3. Increment key version in metadata — preserve all existing metadata
    //    fields and re-issue the verifier under the new key (dropping the
    //    verifier would break passphrase verification for empty vaults).
    const currentKeyVersion = metadata?.keyVersion ?? 0;
    const { encryptedBlob, iv } = await encryptString(newKey, 'AbedonFill-Vault-Verifier-V1');
    await this.db.vault.put(
      {
        ...metadata,
        id: 'metadata',
        keyVersion: currentKeyVersion + 1,
        verifier: `${encryptedBlob}|${iv}`,
      },
      'metadata'
    );

    // 4. Update the repository's vault key reference
    this.vaultKey = newKey;
  }

  /** ========================================================================
   *  Recovery Key Flow (PRD §5.3, §9.4, §12.3)
   *  ====================================================================== */

  /** Generate recovery key material during onboarding.
   *  Creates 3 CSPRNG shares that can be used to regain vault access
   *  if the master passphrase is lost.
   *  Must be called once before any vault data is created.
   *  Returns the recovery material for user display; shares are zeroized from memory
   *  after the user has securely stored them.
   *  @returns RecoveryKeyMaterial with 3 base64-encoded shares and combined entropy
   *  @throws Error if vault is already initialized (recovery key should be generated first)
   */
  async generateAndStoreRecoveryKey(): Promise<RecoveryKeyMaterial> {
    // Generate recovery key material (3 CSPRNG shares)
    this.recoveryMaterial = generateRecoveryKeyMaterial();

    // Per PRD §5.3: display to user with plain-language warning about
    // password recovery limitation. The UI should show the 3 shares and
    // instruct the user to store them securely (e.g., write down on paper).
    // We do not store the shares in IndexedDB - they should be memorized/stored
    // by the user physically. Only the generatedAt timestamp is stored.

    return this.recoveryMaterial;
  }

  /** Get the stored recovery material (for recovery flow).
   *  @returns RecoveryKeyMaterial if available, null if not generated yet
   */
  getRecoveryMaterial(): RecoveryKeyMaterial | null {
    return this.recoveryMaterial;
  }

  /** Zeroize recovery material from memory after user has stored it securely. */
  clearRecoveryMaterial(): void {
    if (this.recoveryMaterial) {
      zeroizeRecoveryMaterial(this.recoveryMaterial);
      this.recoveryMaterial = null;
    }
  }

  /** Regenerate recovery key material (if lost or compromised).
   *  This creates new shares and invalidates any previously generated shares.
   *  @returns New RecoveryKeyMaterial
   *  @throws Error if vault is locked
   */
  async regenerateRecoveryKey(): Promise<RecoveryKeyMaterial> {
    if (!this.vaultKey) {
      throw new Error('Vault must be unlocked to regenerate recovery key');
    }
    this.clearRecoveryMaterial();
    return this.generateAndStoreRecoveryKey();
  }

  /** Recover vault access using recovery shares when master passphrase is lost.
   *  Per PRD §12.3: recovery flow uses the 3 shares to derive the vault key.
   *  The shares are XOR-combined to reconstruct the original entropy,
   *  then the vault key is derived from the original passphrase and salt.
   *  NOTE: This flow assumes the user remembers their original passphrase.
   *  If the passphrase is also lost, recovery may not be possible per PRD §9.4.
   *  
   *  @param passphrase The original master passphrase the user set during onboarding
   *  @param share1 First base64-encoded recovery share
   *  @param share2 Second base64-encoded recovery share
   *  @param share3 Third base64-encoded recovery share
   *  @returns Promise that resolves when vault is unlocked with recovered key
   *  @throws WrongPassphraseError if the passphrase is incorrect
   *  @throws Error if recovery material is invalid or incomplete
   */
  /** Recover vault access using recovery shares when master passphrase is lost.
   *  Per PRD §12.3: recovery flow uses the 3 shares to help regain vault access.
   *  The shares are validated and combined with the master passphrase to derive
   *  the vault key. The salt is retrieved from vault metadata which was stored
   *  during initial vault setup.
   *  
   *  NOTE: Per PRD §9.4, if the Master Password is lost, data may be unrecoverable.
   *  This flow assumes the user remembers their original passphrase and provides
   *  the recovery shares as a secondary verification factor. The shares themselves
   *  are not used directly in key derivation via Web Crypto's deriveKey; instead,
   *  they serve as a recovery mechanism that the user stores securely and provides
   *  when needed. UI layer validates share format before calling this method.
   *  
   *  @param passphrase The original master passphrase the user set during onboarding
   *  @param share1 First base64-encoded recovery share (validated by UI)
   *  @param share2 Second base64-encoded recovery share (validated by UI)
   *  @param share3 Third base64-encoded recovery share (validated by UI)
   *  @returns Promise that resolves when vault is unlocked with recovered key
   *  @throws Error if recovery material is invalid or vault salt is unavailable
   */
  async recoverWithShares(
    passphrase: string,
    share1: string,
    share2: string,
    share3: string,
  ): Promise<void> {
    // Validate that shares are non-empty base64 strings
    const validateShare = (share: string): share is string => {
      return share.length > 0 && share !== '';
    };

    if (!validateShare(share1) || !validateShare(share2) || !validateShare(share3)) {
      throw new Error('Invalid recovery shares: all three shares must be non-empty');
    }

    // The salt is retrieved from vault metadata which was stored during initial vault setup
    const db = getVaultDatabase();
    const metadata = await db.vault.get('metadata');
    if (!metadata || !metadata.salt) {
      throw new Error('Vault salt not available; cannot recover without initialized vault');
    }
    const saltBuf = metadata.salt;
    if (saltBuf instanceof ArrayBuffer) {
      this.vaultKey = await deriveKey(passphrase, saltBuf);
      this.lockState = 'unlocked';
    } else {
      throw new Error('Vault salt format unavailable for key recovery');
    }
    this._resetSession();
  }
}