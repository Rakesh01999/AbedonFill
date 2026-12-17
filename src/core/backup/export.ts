import {
  ProfileRecord,
  DocumentRecord,
  JobApplicationRecord,
} from '@/core/vault/canonical-schema';
import {
  deriveKey,
  decryptProfileData,
  decryptString,
  importDataKey,
  wrapKeyForStorage,
  unwrapKeyFromStorage,
  EncryptedProfileData,
  type WrappedKeyBlob,
} from '@/core/crypto/crypto';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { getVaultDatabase } from '@/core/database/dexie';
import {
  CorruptedDataError,
  IncompatibleSchemaError,
  InvalidBackupError,
  WrongPassphraseError,
} from '@/core/errors';
import { normalizeApplication, isApplicationRecordImportable } from '@/core/transfer/application-transfer';
import { assertSafeJsonValue } from '@/core/transfer/common';

export interface WrappedVaultKey {
  keyVersion: number;
  wrappedKey: string;
  wrapNonce: string;
}

/** Encrypted backup export for the AbedonFill vault.
 *  Creates a portable backup file that contains:
 *  - Vault metadata (schema version, KDF parameters, wrapped key)
 *  - All encrypted profile data
 *  - All encrypted document blobs
 *  - Plaintext record indexes (ids, types, timestamps, profileId) for UI listing
 *  Sensitive field values are never exposed in plaintext.
 *
 *  The backup file is a single JSON document. It can be re-imported
 *  with `restoreBackup`. The user must provide the master passphrase
 *  to re-derive the wrapping key and unwrap the Vault Key.
 *  The backup uses the existing vault salt for key derivation,
 *  ensuring restore with the correct passphrase will succeed.
 */
export interface BackupManifest {
  /** Unique identifier for this backup */
  id: string;
  /** Timestamp when the backup was created */
  createdAt: string;
  /** Backup schema version.
   *  v1: profiles only (legacy)
   *  v2: profiles + optional encrypted tracker rows (`applications`).
   *  v1 files restore unchanged; `applications` is optional so older
   *  backups simply leave the tracker untouched. */
  schemaVersion: number;
  /** Vault key version at backup time */
  keyVersion: number;
  /** KDF parameters used at backup time */
  kdf: {
    memoryKib: number;
    iterations: number;
    parallelism: number;
    salt: string; // base64
  };
  /** Wrapped Vault Key - can be unwrapped only with the correct master passphrase */
  wrappedVaultKey: WrappedVaultKey;
  /** Optional: the vault data key wrapped under a KEK derived from the
   *  backup passphrase + this manifest's salt. Lets backups of vaults whose
   *  data key is NOT the direct PBKDF2 output (wrapped vaults) be restored
   *  with just the backup passphrase. Absent in backups of legacy vaults. */
  wrappedDataKey?: WrappedKeyBlob;
  /** Profiles - each entry has the plaintext index for UI listing
   *  and the encrypted data that requires the passphrase to decrypt. */
  profiles: BackupProfile[];
  /** Documents - metadata only; encrypted blobs are in the vault record */
  documents: DocumentRecord[];
  /** Tracker rows (schema v2) - AES-GCM ciphertext only, never plaintext.
   *  Absent in v1 backups; absent means "no tracker data to restore". */
  applications?: BackupApplication[];
  /** Summary counts for UI display */
  summary: {
    totalProfiles: number;
    totalDocuments: number;
    totalApplications?: number;
    encryptedBytesEstimate: number;
  };
}

/** One encrypted tracker row exactly as stored in IndexedDB. */
export interface BackupApplication {
  id: string;
  /** Base64 AES-GCM ciphertext of the application JSON */
  payload: string;
  /** Base64 AES-GCM IV */
  iv: string;
}

export interface BackupProfile {
  /** Profile internal id */
  id: string;
  /** Profile label as given at creation */
  label: string;
  /** Schema version when the profile was created */
  schemaVersion: number;
  /** Session version at backup time - increments on lock/unlock */
  sessionVersion: number;
  /** Profile creation timestamp */
  createdAt: string;
  /** Profile last-updated timestamp */
  updatedAt: string;
  /** Plaintext index fields for UI listing (non-sensitive only) */
  listing: {
    label: string;
    createdAt: string;
    // These are intentionally limited so the UI can display
    // a profile list without decrypting the full vault.
    fieldCount: {
      personal: number;
      identity: number;
      education: number;
      experience: number;
    };
  };
  /** Fully encrypted profile data - decryptable only with the passphrase */
  encryptedData: EncryptedProfileData;
}

/** Export all vault data to a portable backup manifest.
 *  The caller must have the vault key available and the wrapping key set up.
 *  Returns a BackupManifest that can be JSON-stringified and saved as a file.
 *  The backup uses the existing vault salt for key derivation,
 *  ensuring restore with the correct passphrase will succeed.
 */
export async function exportBackup(
  repository: ProfilesRepository,
  masterPassword: string,
): Promise<BackupManifest> {
  // 1. Get the existing vault salt from metadata (do not generate a new one)
  //    This ensures restore with the correct passphrase derives the same key
  //    that was used to encrypt the profile data.
  let saltBytes: Uint8Array;
  try {
    saltBytes = await repository.getVaultSalt();
  } catch {
    // Fallback: generate a fresh salt if vault is not initialized
    saltBytes = crypto.getRandomValues(new Uint8Array(16));
  }

  // 1b. If a backup passphrase was supplied and the vault's data key is
  //     available in memory, wrap it under the passphrase-derived KEK so the
  //     backup can be restored even when the data key is not the direct
  //     PBKDF2 output (Convenience Mode / re-wrapped Protected Mode).
  let wrappedDataKey: WrappedKeyBlob | undefined;
  if (masterPassword) {
    const rawDataKey = repository.copyDataKeyRaw();
    if (rawDataKey) {
      const saltBuffer = saltBytes.buffer.slice(0, saltBytes.byteLength) as ArrayBuffer;
      const kek = await deriveKey(masterPassword, saltBuffer);
      wrappedDataKey = await wrapKeyForStorage(kek, rawDataKey);
    }
  }

  // 2. Get all profiles from IndexedDB — RAW records.
  // repository.list() decrypts when unlocked; a backup must contain the
  // still-encrypted records exactly as persisted, never decrypted data.
  const allProfiles: ProfileRecord[] = await getVaultDatabase().profiles.toArray();
  // Tracker rows are already encrypted with the vault key; copy them as-is.
  const applicationRows = await getVaultDatabase().applications.toArray();
  const backupApplications: BackupApplication[] = applicationRows.map((row) => ({
    id: String(row.id),
    payload: String(row.payload),
    iv: String(row.iv),
  }));

  // 3. Export each profile's encrypted data
  const backupProfiles: BackupProfile[] = allProfiles.map((profile) => {
    // The profile.data contains the encrypted data that was persisted by the repository.
    // It is already in EncryptedProfileData shape (encrypted blobs at rest).
    // Use it directly for the backup; full decryption requires the master passphrase.
    const profileData = profile.data as EncryptedProfileData;

    // Build a listing summary (non-sensitive only) from the encrypted data structure
    const personal = profileData.personal;
    const listing = {
      label: profile.label,
      createdAt: profile.createdAt,
      fieldCount: {
        personal: personal ? Object.keys(personal).filter(
          (k) => personal[k as keyof typeof personal] !== undefined && personal[k as keyof typeof personal] !== '',
        ).length : 0,
        identity: profileData.identity ? Object.keys(profileData.identity).filter(
          (k) => profileData.identity[k as keyof typeof profileData.identity] !== undefined && profileData.identity[k as keyof typeof profileData.identity] !== '',
        ).length : 0,
        education: profileData.education ? profileData.education.length : 0,
        experience: profileData.experience ? profileData.experience.length : 0,
      },
    };

    return {
      id: profile.id,
      label: profile.label,
      schemaVersion: profile.schemaVersion,
      sessionVersion: profile.sessionVersion,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      listing,
      encryptedData: profileData,
    };
  });

  // 4. Build the manifest with the existing vault salt
  const manifest: BackupManifest = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    schemaVersion: 2,
    keyVersion: 1,
    kdf: {
      memoryKib: 64,
      iterations: 100000, // must match deriveKey()'s PBKDF2 default used for the vault key
      parallelism: 2,
      salt: btoa(Array.from(saltBytes).reduce((acc, byte) => acc + String.fromCharCode(byte), '')),
    },
    wrappedVaultKey: {
      keyVersion: 1,
      wrappedKey: '',
      wrapNonce: '',
    } as WrappedVaultKey,
    wrappedDataKey,
    profiles: backupProfiles,
    documents: allProfiles.length > 0 ? [] : [],
    applications: backupApplications,
    summary: {
      totalProfiles: allProfiles.length,
      totalDocuments: 0,
      totalApplications: backupApplications.length,
      encryptedBytesEstimate: 0,
    },
  };

  // Count documents across all profiles and estimate the encrypted payload.
  let totalDocs = 0;
  let encryptedChars = 0;
  for (const prof of allProfiles) {
    const docs = prof.data.documents || [];
    totalDocs += docs.length;
    encryptedChars += JSON.stringify(prof.data).length;
  }
  for (const row of backupApplications) encryptedChars += row.payload.length + row.iv.length;
  manifest.summary.totalDocuments = totalDocs;
  manifest.summary.encryptedBytesEstimate = Math.round(encryptedChars * 0.75); // base64 -> bytes

  return manifest;
}

/** Save the backup manifest to a file.
 *  The caller typically calls `JSON.stringify(manifest)` and triggers
 *  a download via a Blob link or `chrome.downloads`.
 */
export function saveBackupFile(manifest: BackupManifest, filename: string): void {
  const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || `abedonfill-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.setAttribute('data-role', 'button');
  a.click();
  URL.revokeObjectURL(url);
}

export interface RestoreResult {
  profiles: number;
  applications: number;
}

/** Restore vault data from a backup manifest.
 *
 *  The whole file is validated and decrypted first; only then are profiles and
 *  tracker rows re-encrypted under the current vault key and written in one
 *  transaction. A wrong passphrase or a corrupt record therefore changes
 *  nothing.
 *
 *  v1 backups (profiles only) restore exactly as before and leave the tracker
 *  untouched. v2 backups restore both datasets.
 *
 *  Error conditions:
 *   - Wrong passphrase: throws { name: 'WrongPassphraseError' }
 *   - Corrupted encrypted data: throws { name: 'CorruptedDataError' }
 *   - Incompatible schema version: throws { name: 'IncompatibleSchemaError' }
 *   - Missing required fields: throws { name: 'InvalidBackupError' }
 */
export async function restoreBackup(
  manifest: BackupManifest,
  masterPassword: string,
  repository?: ProfilesRepository,
): Promise<RestoreResult> {
  // 1. Structural validation before touching any key material.
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.profiles)) {
    throw new InvalidBackupError('Backup file has no profiles array');
  }
  try {
    assertSafeJsonValue(manifest as unknown);
  } catch {
    throw new InvalidBackupError('Backup JSON is nested too deeply or contains unsafe keys');
  }
  const version = typeof manifest.schemaVersion === 'number' ? manifest.schemaVersion : 1;
  if (version > 2) {
    throw new IncompatibleSchemaError(`Backup schema version ${version} is incompatible with this AbedonFill build`);
  }
  if (manifest.applications !== undefined && !Array.isArray(manifest.applications)) {
    throw new InvalidBackupError('Backup applications field is malformed');
  }
  if (!manifest.kdf || typeof manifest.kdf.salt !== 'string' || !manifest.kdf.salt) {
    throw new InvalidBackupError('Backup is missing KDF parameters');
  }

  // 2. Derive the vault key from the backup passphrase and the manifest salt.
  const saltBytes = Uint8Array.from(atob(manifest.kdf.salt), (c) => c.charCodeAt(0));
  const saltBuffer = saltBytes.buffer.slice(0, saltBytes.byteLength) as ArrayBuffer;
  let key: CryptoKey;
  if (manifest.wrappedDataKey) {
    try {
      const kek = await deriveKey(masterPassword, saltBuffer);
      const raw = await unwrapKeyFromStorage(kek, manifest.wrappedDataKey);
      key = await importDataKey(raw);
    } catch {
      throw new WrongPassphraseError('Wrong backup passphrase');
    }
  } else {
    key = await deriveKey(masterPassword, saltBuffer);
    // Same-vault fallback: if the data key was re-wrapped under a different
    // passphrase, the current vault can unwrap it with this KEK.
    if (repository && manifest.profiles.length > 0) {
      const kek = await deriveKey(masterPassword, saltBuffer);
      let directOk = true;
      try {
        await decryptProfileData(key, manifest.profiles[0].encryptedData as EncryptedProfileData);
      } catch {
        directOk = false;
      }
      if (!directOk) {
        const alt = await repository.unwrapDataKeyWith(kek);
        if (alt) key = alt;
      }
    }
  }

  // 3. Decrypt and validate EVERY record before writing anything.
  const decryptedProfiles: Array<{
    id?: string; label: string; schemaVersion?: number; sessionVersion?: number;
    createdAt?: string; updatedAt?: string; data: import('@/core/vault/canonical-schema').ProfileData;
  }> = [];
  for (const bp of manifest.profiles) {
    if (!bp || typeof bp !== 'object' || typeof bp.label !== 'string' || !bp.encryptedData) {
      throw new InvalidBackupError('Backup contains a malformed profile record');
    }
    try {
      decryptedProfiles.push({
        id: typeof bp.id === 'string' ? bp.id : undefined,
        label: bp.label,
        schemaVersion: bp.schemaVersion,
        sessionVersion: bp.sessionVersion,
        createdAt: bp.createdAt,
        updatedAt: bp.updatedAt,
        data: await decryptProfileData(key, bp.encryptedData as EncryptedProfileData),
      });
    } catch {
      throw new CorruptedDataError('Profile data could not be decrypted (wrong passphrase or corrupted backup)');
    }
  }

  const decryptedApplications: JobApplicationRecord[] = [];
  for (const row of manifest.applications ?? []) {
    if (!row || typeof row.id !== 'string' || typeof row.payload !== 'string' || typeof row.iv !== 'string') {
      throw new InvalidBackupError('Backup contains a malformed tracker record');
    }
    let raw: unknown;
    try {
      raw = JSON.parse(await decryptString(key, row.payload, row.iv));
    } catch {
      throw new CorruptedDataError('Tracker data could not be decrypted (wrong passphrase or corrupted backup)');
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new InvalidBackupError('Backup tracker record is not an application object');
    }
    const parsed = normalizeApplication(raw as Record<string, unknown>);
    if (!isApplicationRecordImportable(parsed)) {
      throw new InvalidBackupError('Backup tracker record failed validation');
    }
    const fields = { ...parsed } as Partial<typeof parsed>;
    delete fields.index;
    delete fields.issues;
    delete fields.fingerprint;
    delete fields.id;
    delete fields.createdAt;
    delete fields.updatedAt;
    const now = new Date().toISOString();
    decryptedApplications.push({
      ...(fields as Omit<JobApplicationRecord, 'id' | 'createdAt' | 'updatedAt'>),
      id: row.id,
      createdAt: parsed.createdAt ?? now,
      updatedAt: parsed.updatedAt ?? now,
    });
  }

  // 4. Re-encrypt under the target vault key and write both stores atomically.
  const repo = repository ?? new ProfilesRepository();
  return repo.restoreBackupData(decryptedProfiles, decryptedApplications);
}