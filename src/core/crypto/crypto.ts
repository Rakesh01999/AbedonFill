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

/** Derive a 256-bit encryption key from a master password and salt.
 *  The salt should be unique per vault (generated once and stored with the vault).
 *  Iterations are set high to slow brute-force attacks.
 */
export async function deriveKey(
  masterPassword: string,
  salt: ArrayBuffer,
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(masterPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey'],
  );

  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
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

  const encryptedBlob = btoa(
    String.fromCharCode(...new Uint8Array(ciphertext)),
  );
  const ivB64 = btoa(String.fromCharCode(...iv));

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

/** Encrypt all sensitive fields in a ProfileData record.
 *  Non-sensitive fields (skills, customFields structure) are left plain.
 *  Returns a new EncryptedProfileData with encrypted blobs.
 */
export async function encryptProfileData(
  key: CryptoKey,
  data: ProfileData,
): Promise<EncryptedProfileData> {
  const results = (await Promise.all([
    ...data.education.map(async (record) => {
      const encrypted = await encryptEducationRecord(key, record);
      return { ...record, ...encrypted } as EducationRecord;
    }),
    ...data.experience.map(async (record) => {
      const encrypted = await encryptExperienceRecord(key, record);
      return { ...record, ...encrypted } as ExperienceRecord;
    }),
  ])) as [EducationRecord[], ExperienceRecord[]];

  const [encryptedEducation, encryptedExperience] = results;

  const result: EncryptedProfileData = {
    personal: await encryptFieldSet(key, data.personal),
    identity: await encryptFieldSet(key, data.identity),
    address: await encryptFieldSet(key, data.address),
    education: encryptedEducation,
    experience: encryptedExperience,
    skills: data.skills, // skills are non-sensitive; left as plain
    documents: data.documents.map((doc) => ({
      ...doc,
      // encryptedBlob, iv, salt are already stored encrypted;
      // we just ensure they're preserved as-is.
    })),
    customFields: data.customFields,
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
  const personal = await decryptFieldSet(key, data.personal);
  const identity = await decryptFieldSet(key, data.identity);
  const address = await decryptFieldSet(key, data.address);
  const results = (await Promise.all([
    ...data.education.map((record) => decryptEducationRecord(key, record)),
    ...data.experience.map((record) => decryptExperienceRecord(key, record)),
  ])) as [EducationRecord[], ExperienceRecord[]];

  const [decryptedEducation, decryptedExperience] = results;

  return {
    personal,
    identity,
    address,
    education: decryptedEducation,
    experience: decryptedExperience,
    skills: data.skills,
    documents: data.documents.map((doc) => ({
      ...doc,
      // encryptedBlob, iv, salt are already stored encrypted;
      // we just ensure they're preserved as-is.
    })),
    customFields: data.customFields,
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
  const result: Record<string, string> = {};
  const entries = Object.entries(obj);
  for (const [keyName, value] of entries) {
    if (value == null || value === '') {
      result[keyName] = '';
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
  const result: Record<string, string> = {};
  for (const [keyName, stored] of Object.entries(obj)) {
    if (stored === '') {
      result[keyName] = '';
      continue;
    }
    const [encryptedBlob, iv] = stored.split('|');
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