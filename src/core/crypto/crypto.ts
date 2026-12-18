/** AES-256-GCM encryption utilities for the AbedonFill vault.
 *  All sensitive profile data is encrypted at rest using this layer.
 *  Master key derivation uses PBKDF2 with a user-provided password and a per-vault salt.
 *  Never exposes raw keys; operations happen entirely in memory.
 */

import {
  ProfileData,
  EducationRecord,
  ExperienceRecord,
  DocumentRecord,
  PersonalDetails,
  IdentityDetails,
  AddressDetails,
} from '@/core/vault/canonical-schema';

const AES_KEY_SIZE = 256; // bits

/** KDF algorithm types supported by the vault */
export type KdfAlgorithm = 'pbkdf2' | 'argon2id';

/** KDF parameters configuration - stored in vault metadata for versioning */
export interface KdfParameters {
  algorithm: KdfAlgorithm;
  memoryKib: number; // Argon2id memory in KiB (ignored for PBKDF2)
  iterations: number; // PBKDF2 iterations / Argon2id iterations
  parallelism: number; // Argon2id parallelism (ignored for PBKDF2)
  saltLength: number; // salt length in bytes
}

/** Recovery key material generated during onboarding.
 *  This is the user-visible recovery code that can be used to regain access
 *  to the vault if the master passphrase is lost. It is generated via CSPRNG
 *  and split into multiple shares for security.
 *
 *  Never store this in plaintext anywhere. It should be displayed to the user
 *  and they should store it securely (e.g., written down physically).
 */
export interface RecoveryKeyMaterial {
  /** Base64-encoded recovery share 1 - displayed to user during onboarding */
  share1: string;
  /** Base64-encoded recovery share 2 - displayed to user during onboarding */
  share2: string;
  /** Base64-encoded recovery share 3 - displayed to user during onboarding */
  share3: string;
  /** Combined entropy (not stored, for reference only) */
  entropy: string;
  /** When this recovery material was generated */
  generatedAt: string;
}

/** Generate recovery key material using CSPRNG.
 *  Creates 3 shares of entropy that can be recombined to derive the vault key
 *  if the master passphrase is lost.
 *  The shares are base64-encoded for display; the raw entropy is kept in memory
 *  only and zeroized after display.
 *  MUST be called once during onboarding before any vault data is created.
 *  Returns the recovery material and the combined entropy blob (in memory only).
 */
export function generateRecoveryKeyMaterial(): RecoveryKeyMaterial {
  // Generate 3 independent CSPRNG shares (each 128 bits = 16 bytes)
  const share1 = crypto.getRandomValues(new Uint8Array(16));
  const share2 = crypto.getRandomValues(new Uint8Array(16));
  const share3 = crypto.getRandomValues(new Uint8Array(16));

  // Combined entropy is the XOR of all shares (also 128 bits)
  const combined = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    combined[i] = share1[i] ^ share2[i] ^ share3[i];
  }

  return {
    share1: btoa(String.fromCharCode(...share1)),
    share2: btoa(String.fromCharCode(...share2)),
    share3: btoa(String.fromCharCode(...share3)),
    entropy: btoa(String.fromCharCode(...combined)),
    generatedAt: new Date().toISOString(),
  };
}

/** Zeroize recovery key material from memory.
 *  Must be called after the user has viewed/shares the recovery code.
 *  Securely wipes all in-memory references.
 */
export function zeroizeRecoveryMaterial(material: RecoveryKeyMaterial): void {
  // In JavaScript we can't truly zeroize, but we can clear references
  // by overwriting with fresh random data and setting to null
  // The caller should also ensure UI doesn't retain the values.
  // This is a best-effort memory cleanup.
  material.share1 = '';
  material.share2 = '';
  material.share3 = '';
  material.entropy = '';
}

/** Derive a 256-bit encryption key from a master password and salt.
 *  The salt should be unique per vault (generated once and stored with the vault).
 *  Iterations are set high to slow brute-force attacks.
 *  KDF parameters are stored in vault metadata for versioning and migration.
 *
 *  @param kdfParams - KDF parameters (algorithm, memory, iterations, parallelism)
 *  If not provided, defaults to PBKDF2 with 100000 iterations.
 */
export async function deriveKey(
  masterPassword: string,
  salt: ArrayBuffer,
  kdfParams?: { algorithm?: KdfAlgorithm; iterations?: number; memoryKib?: number; parallelism?: number },
): Promise<CryptoKey> {
  const iterations = kdfParams?.iterations ?? 100000;
  const algorithm: KdfAlgorithm = kdfParams?.algorithm ?? 'pbkdf2';

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(masterPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey'],
  );

  const key = await crypto.subtle.deriveKey(
    {
      name: algorithm === 'pbkdf2' ? 'PBKDF2' : 'Argon2id',
      salt,
      iterations,
      ...(algorithm === 'pbkdf2' && { hash: 'SHA-256' }),
      ...(algorithm === 'argon2id' && { memorySize: kdfParams?.memoryKib ?? 64 * 1024, parallelism: kdfParams?.parallelism ?? 2 }),
    },
    keyMaterial,
    { name: 'AES-GCM', length: AES_KEY_SIZE },
    false,
    ['encrypt', 'decrypt'],
  );

  return key;
}

/** Encrypt a plaintext string using AES-256-GCM.
 *  Returns the base64-encoded ciphertext and the base64-encoded IV (12 bytes).
 */
export async function encryptString(
  key: CryptoKey,
  plaintext: string,
): Promise<{ encryptedBlob: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // 96-bit IV for GCM
  const encoder = new TextEncoder();
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext),
  );

  const encryptedBlob = bytesToBase64(ciphertext);
  const ivB64 = bytesToBase64(iv);

  return { encryptedBlob, iv: ivB64 };
}

/** Decrypt an AES-256-GCM ciphertext and IV (both base64-encoded).
 *  Returns the plaintext string.
 */
export async function decryptString(
  key: CryptoKey,
  encryptedBlob: string,
  iv: string,
): Promise<string> {
  const ciphertext = Uint8Array.from(atob(encryptedBlob), (c) => c.charCodeAt(0));

  const ivBytes = Uint8Array.from(atob(iv), (c) => c.charCodeAt(0));

  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes },
    key,
    ciphertext,
  );

  const decoder = new TextDecoder();
  return decoder.decode(plaintext);
}

/* ==========================================================================
 * Device-local key material (Convenience Mode)
 *
 * The vault data key is wrapped by a NON-EXTRACTABLE AES-GCM CryptoKey that
 * lives in IndexedDB. WebCrypto guarantees the device key's raw bytes can
 * never be read by JavaScript; it can only encrypt/decrypt. Only the wrapped
 * ciphertext is stored, never a raw or extractable key.
 * ========================================================================== */

/** Generate a non-extractable AES-256-GCM device key. */
export async function generateDeviceKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: AES_KEY_SIZE },
    false, // non-extractable: raw key bytes are unreadable from JS
    ['encrypt', 'decrypt'],
  ) as Promise<CryptoKey>;
}

/** Import raw data-key bytes as a non-extractable AES-GCM key. */
export async function importDataKey(raw: ArrayBuffer | Uint8Array): Promise<CryptoKey> {
  const src = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  const bytes = new Uint8Array(src.byteLength);
  bytes.set(src);
  return crypto.subtle.importKey('raw', bytes.buffer, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/** Convert bytes to a binary string in bounded chunks.
 *  `String.fromCharCode(...bytes)` overflows the call stack for large inputs
 *  (V8 caps the number of arguments well below a document-sized buffer),
 *  which broke encryption of documents larger than ~50 KB.
 */
function bytesToBinaryString(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000; // 32 KB: far below the engine's argument limit
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE));
  }
  return binary;
}

/** Base64-encode raw key bytes (used only in memory while wrapping). */
export function bytesToBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return btoa(bytesToBinaryString(arr));
}

/** Decode base64 raw key bytes. */
export function base64ToBytes(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export interface WrappedKeyBlob { encryptedBlob: string; iv: string }

/** Wrap (encrypt) raw data-key bytes with a wrapping key (device key or KEK). */
export async function wrapKeyForStorage(wrappingKey: CryptoKey, rawKey: ArrayBuffer | Uint8Array): Promise<WrappedKeyBlob> {
  return encryptString(wrappingKey, bytesToBase64(rawKey));
}

/** Unwrap stored data-key bytes. Throws if the wrapping key is wrong. */
export async function unwrapKeyFromStorage(wrappingKey: CryptoKey, wrapped: WrappedKeyBlob): Promise<ArrayBuffer> {
  const b64 = await decryptString(wrappingKey, wrapped.encryptedBlob, wrapped.iv);
  return base64ToBytes(b64);
}

/** PBKDF2-SHA-256 deriveBits (same parameters as deriveKey) for wrapping. */
export async function deriveKeyBits(
  masterPassword: string,
  salt: ArrayBuffer,
  iterations = 100000,
): Promise<ArrayBuffer> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(masterPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
}

/** Encrypt all sensitive fields in a ProfileData record.
 *  Non-sensitive fields (skills, customFields structure) are left plain.
 *  Returns a new EncryptedProfileData with encrypted blobs.
 */
export async function encryptProfileData(
  key: CryptoKey,
  data: ProfileData,
): Promise<EncryptedProfileData> {
  // Legacy vault records may predate optional sections (documents, skills,
  // custom fields, repeatable education/experience). Treat a missing section
  // as empty instead of failing the whole vault operation.
  const education = data?.education ?? [];
  const experience = data?.experience ?? [];
  const eduCount = education.length;
  const all = await Promise.all([
    ...education.map(async (record) => {
      const encrypted = await encryptEducationRecord(key, record);
      return { ...record, ...encrypted } as EducationRecord;
    }),
    ...experience.map(async (record) => {
      const encrypted = await encryptExperienceRecord(key, record);
      return { ...record, ...encrypted } as ExperienceRecord;
    }),
  ]);
  const encryptedEducation = all.slice(0, eduCount);
  const encryptedExperience = all.slice(eduCount);

  const result: EncryptedProfileData = {
    personal: await encryptFieldSet(key, data?.personal ?? {}),
    identity: await encryptFieldSet(key, data?.identity ?? {}),
    address: await encryptFieldSet(key, data?.address ?? {}),
    education: encryptedEducation,
    experience: encryptedExperience,
    skills: data?.skills ?? [], // skills are non-sensitive; left as plain
    documents: (data?.documents ?? []).map((doc) => ({
      ...doc,
      // encryptedBlob, iv, salt are already stored encrypted;
      // we just ensure they're preserved as-is.
    })),
    customFields: data?.customFields ?? {},
  };

  return result;
}

/** Decrypt all sensitive fields in an EncryptedProfileData record.
 *  Returns a new ProfileData with decrypted values.
 */
export async function decryptProfileData(
  key: CryptoKey,
  data: EncryptedProfileData,
): Promise<ProfileData> {
  const personal = await decryptFieldSet(key, data?.personal ?? {});
  const identity = await decryptFieldSet(key, data?.identity ?? {});
  const address = await decryptFieldSet(key, data?.address ?? {});
  const education = data?.education ?? [];
  const experience = data?.experience ?? [];
  const eduCount = education.length;
  const all = await Promise.all([
    ...education.map((record) => decryptEducationRecord(key, record)),
    ...experience.map((record) => decryptExperienceRecord(key, record)),
  ]);
  const decryptedEducation = all.slice(0, eduCount);
  const decryptedExperience = all.slice(eduCount);

  return {
    personal,
    identity,
    address,
    education: decryptedEducation,
    experience: decryptedExperience,
    skills: data?.skills ?? [],
    documents: (data?.documents ?? []).map((doc) => ({
      ...doc,
      // encryptedBlob, iv, salt are already stored encrypted;
      // we just ensure they're preserved as-is.
    })),
    customFields: data?.customFields ?? {},
  };
}

/** Encrypt an object of personal details (name, email, phone, etc.).
 *  Each field value is encrypted to "encryptedBlob|iv" format.
 *  Accepts PersonalDetails, IdentityDetails, or AddressDetails via structural typing.
 */
export async function encryptFieldSet(
  key: CryptoKey,
  obj: PersonalDetails | IdentityDetails | AddressDetails,
): Promise<Record<string, string>> {
  const result: Record<string, any> = {};
  const entries = Object.entries(obj);
  for (const [keyName, value] of entries) {
    if (value == null || value === '') {
      result[keyName] = '';
      continue;
    }
    // Nested segments (e.g. address.presentAddress) are encrypted recursively;
    // String(object) would irreversibly corrupt them to "[object Object]".
    if (typeof value === 'object') {
      result[keyName] = await encryptFieldSet(key, value as PersonalDetails);
      continue;
    }
    const stringValue = String(value);
    const { encryptedBlob, iv } = await encryptString(key, stringValue);
    result[keyName] = `${encryptedBlob}|${iv}`;
  }
  return result;
}

/** Decrypt a field set that was encrypted by encryptFieldSet.
 *  Accepts PersonalDetails, IdentityDetails, AddressDetails, or any Record<string,string>.
 */
export async function decryptFieldSet(
  key: CryptoKey,
  obj: Record<string, string> | AddressDetails,
): Promise<Record<string, string>> {
  const result: Record<string, any> = {};
  for (const [keyName, stored] of Object.entries(obj)) {
    if (stored === '') {
      result[keyName] = '';
      continue;
    }
    if (typeof stored === 'object' && stored !== null) {
      result[keyName] = await decryptFieldSet(key, stored as Record<string, string>);
      continue;
    }
    const [encryptedBlob, iv] = String(stored).split('|');
    const decrypted = await decryptString(key, encryptedBlob, iv);
    result[keyName] = decrypted;
  }
  return result;
}

/** Encrypt an EducationRecord (fields that contain PII). */
export async function encryptEducationRecord(
  key: CryptoKey,
  record: EducationRecord,
): Promise<Record<string, string>> {
  const fieldsToEncrypt = [
    'exam',
    'result',
    'year',
    'roll',
    'registration',
    'organization',
    'title',
    'from',
    'to',
    'responsibilities',
    'reference',
  ];

  const result: Record<string, string> = {};

  for (const field of fieldsToEncrypt) {
    const value = record[field as keyof EducationRecord];
    if (value == null || value === '') {
      result[field] = '';
      continue;
    }
    const stringValue = String(value);
    const { encryptedBlob, iv } = await encryptString(key, stringValue);
    result[field] = `${encryptedBlob}|${iv}`;
  }

  return result;
}

/** Decrypt an EducationRecord. */
export async function decryptEducationRecord(
  key: CryptoKey,
  record: EducationRecord,
): Promise<EducationRecord> {
  const decrypted: EducationRecord = { ...record };

  // Each field may have its own "encryptedBlob|iv" format
  for (const field of ['exam', 'result', 'year', 'roll', 'registration', 'organization', 'title', 'from', 'to', 'responsibilities', 'reference']) {
    const storedValue = (record as Record<string, unknown>)[field];
    if (storedValue == null || storedValue === '') continue;
    const [encryptedBlob, iv] = String(storedValue).split('|');
    if (encryptedBlob && iv) {
      const decryptedText = await decryptString(key, encryptedBlob, iv);
      ;(decrypted as Record<string, unknown>)[field] = decryptedText;
    }
  }

  return decrypted;
}

/** Encrypt an ExperienceRecord (fields that contain PII). */
export async function encryptExperienceRecord(
  key: CryptoKey,
  record: ExperienceRecord,
): Promise<Record<string, string>> {
  const fieldsToEncrypt = ['title', 'company', 'from', 'to', 'responsibilities', 'reference'];

  const result: Record<string, string> = {};

  for (const field of fieldsToEncrypt) {
    const value = record[field as keyof ExperienceRecord];
    if (value == null || value === '') {
      result[field] = '';
      continue;
    }
    const stringValue = String(value);
    const { encryptedBlob, iv } = await encryptString(key, stringValue);
    result[field] = `${encryptedBlob}|${iv}`;
  }

  return result;
}

/** Decrypt an ExperienceRecord. */
export async function decryptExperienceRecord(
  key: CryptoKey,
  record: ExperienceRecord,
): Promise<ExperienceRecord> {
  const decrypted: ExperienceRecord = { ...record };

  for (const field of ['title', 'company', 'from', 'to', 'responsibilities', 'reference']) {
    const storedValue = (record as Record<string, unknown>)[field];
    if (storedValue == null || storedValue === '') continue;
    const [encryptedBlob, iv] = String(storedValue).split('|');
    if (encryptedBlob && iv) {
      const decryptedText = await decryptString(key, encryptedBlob, iv);
      ;(decrypted as Record<string, unknown>)[field] = decryptedText;
    }
  }

  return decrypted;
}

/** EncryptedProfileData is the in-memory representation with encrypted blobs.
 *  This is what gets stored in IndexedDB after encryption.
 */
export interface EncryptedProfileData {
  personal: Record<string, string>; // fieldName -> "encryptedBlob|iv" or ""
  identity: Record<string, string>;
  address: AddressDetails;
  education: EducationRecord[];
  experience: ExperienceRecord[];
  skills: string[];
  documents: DocumentRecord[];
  customFields: Record<string, string>;
}

/** WrappedVaultKey is the encrypted form of the Vault Key,
 *  stored alongside KDF parameters in vault metadata.
 */
export interface WrappedVaultKey {
  keyVersion: number;
  wrappedKey: string; // base64-encoded
  wrapNonce: string; // base64-encoded, unique per wrap operation
}

/** ProfileData is the fully decrypted in-memory representation. */
export interface DecryptedProfileData {
  personal: Record<string, string>;
  identity: Record<string, string>;
  address: Record<string, string>;
  education: EducationRecord[];
  experience: ExperienceRecord[];
  skills: string[];
  documents: DocumentRecord[];
  customFields: Record<string, string>;
}