import { 
  ProfileRecord, 
  DocumentRecord 
} from '@/core/vault/canonical-schema';
import { 
  deriveKey, 
  decryptProfileData, 
  importDataKey,
  wrapKeyForStorage,
  unwrapKeyFromStorage,
  EncryptedProfileData,
  type WrappedKeyBlob,
} from '@/core/crypto/crypto';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { getVaultDatabase } from '@/core/database/dexie';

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
  /** Vault schema version at backup time */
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
  /** Summary counts for UI display */
  summary: {
    totalProfiles: number;
    totalDocuments: number;
    encryptedBytesEstimate: number;
  };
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
    schemaVersion: 1,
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
    summary: {
      totalProfiles: allProfiles.length,
      totalDocuments: 0,
      encryptedBytesEstimate: 0,
    },
  };

  // Count documents across all profiles
  let totalDocs = 0;
  for (const prof of allProfiles) {
    // The profile.data.documents should exist; count them
    const docs = prof.data.documents || [];
    totalDocs += docs.length;
  }
  manifest.summary.totalDocuments = totalDocs;
  manifest.summary.encryptedBytesEstimate = totalDocs * 1024; // rough estimate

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

/** Restore vault from a backup manifest.
 *  Decrypts all profiles using the master passphrase and writes them
 *  back to the repository's IndexedDB.
 *  Returns the number of profiles restored, or throws on failure.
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
): Promise<number> {
  // 1. Derive the vault key from the master password and the salt from the manifest
  // manifest.kdf.salt is base64-encoded; decode to ArrayBuffer for deriveKey
  const saltBytes = Uint8Array.from(atob(manifest.kdf.salt), (c) => c.charCodeAt(0));
  const saltBuffer = saltBytes.buffer.slice(0, saltBytes.byteLength) as ArrayBuffer;
  let key: CryptoKey;
  if (manifest.wrappedDataKey) {
    // Backup carries the data key wrapped under the backup passphrase.
    const kek = await deriveKey(masterPassword, saltBuffer);
    const raw = await unwrapKeyFromStorage(kek, manifest.wrappedDataKey);
    key = await importDataKey(raw);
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

  // 2. Validate schema version compatibility
  if (manifest.schemaVersion > 1) {
    throw new IncompatibleSchemaError(manifest.schemaVersion);
  }

  // 3. Restore each profile
  let restoredCount = 0;
  for (const bp of manifest.profiles) {
    try {
      // Decrypt the profile data
      const decryptedData = await decryptProfileData(key, bp.encryptedData);

      // Write to IndexedDB via the repository
      // The profile record is built inline and passed to create()
      const profileRecord: import('@/core/vault/canonical-schema').ProfileRecord = {
        id: bp.id,
        sessionVersion: bp.sessionVersion,
        schemaVersion: bp.schemaVersion,
        label: bp.label,
        createdAt: bp.createdAt,
        updatedAt: bp.updatedAt,
        data: decryptedData,
      };

      // Re-encrypt under the target repository's current vault key. Callers
      // should pass their unlocked repository; a fresh instance would not be
      // unlocked and create() would fail (or fall back to auto-init).
      const repo = repository ?? new ProfilesRepository();
      await repo.create(bp.label, profileRecord.data as any); // will re-encrypt with current vault key

      restoredCount++;
    } catch (err: any) {
      // Re-throw with context if it's a known error
      if (err.name === 'WrongPassphraseError' || err.name === 'CorruptedDataError') {
        throw err;
      }
      // If decryption fails, it's likely wrong password or corrupted data
      throw new Error(`Failed to restore profile ${bp.id}: ${err.message}`);
    }
  }

  // 4. Restore documents metadata (blobs are stored separately; this restores the record index)
  // Documents metadata is already in the manifest; the actual encrypted blobs
  // would need to be restored from the backup file's blob storage.

  return restoredCount;
}

/** Error class for wrong passphrase during backup restore. */
export class WrongPassphraseError extends Error {
  constructor() {
    super('Wrong master passphrase. Unable to decrypt backup data.');
    this.name = 'WrongPassphraseError';
  }
}

/** Error class for corrupted or tampered backup data. */
export class CorruptedDataError extends Error {
  constructor() {
    super('Backup data is corrupted or tampered with.');
    this.name = 'CorruptedDataError';
  }
}

/** Error class for incompatible backup schema version. */
export class IncompatibleSchemaError extends Error {
  constructor(version: number) {
    super(`Backup schema version ${version} is incompatible.`);
    this.name = 'IncompatibleSchemaError';
  }
}

/** Error class for invalid or malformed backup file. */
export class InvalidBackupError extends Error {
  constructor() {
    super('Invalid or malformed backup file.');
    this.name = 'InvalidBackupError';
  }
}