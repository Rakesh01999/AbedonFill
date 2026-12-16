# Backup and Restore

## Overview
AbedonFill provides backup and restore functionality for your encrypted vault data. Backups are portable JSON files that can be re-imported to restore your vault on the same or another device (with the master passphrase).

## How Backup Works
- Backups use the existing vault salt for key derivation, ensuring restore with the correct passphrase succeeds
- Export creates a BackupManifest containing: schema version, key version, KDF parameters, wrapped vault key, and all encrypted profile data
- The backup file is a self-contained JSON document that can be saved locally

## Implementation Status
The encrypted backup/restore logic is implemented in `src/core/backup/export.ts` (`exportBackup` / `restoreBackup` / `saveBackupFile`). As of this writing, no UI calls it yet — the options page Backup tab is a placeholder — so the steps below describe the intended user flow once wired. Separately, `ProfilesRepository.exportProfileJson()` exports a **decrypted plaintext** JSON profile; treats that as sensitive material, not as a backup file.

## Creating a Backup
1. unlock your vault with your master passphrase
2. Navigate to the backup section in the extension
3. Click "Export Backup" to generate a portable backup file
4. Save the backup file to a secure location

## Restoring from Backup
1. Have your backup file ready
2. Provide the master passphrase used to create the original backup
3. The vault key is re-derived from the passphrase and the backup's KDF salt
4. All profile data is decrypted and restored to the vault

## Error Conditions

### Wrong Passphrase
- If the master passphrase doesn't match, restoration fails with `WrongPassphraseError`
- All encrypted data remains inaccessible
- This is expected behavior - the backup is designed to only work with the correct passphrase

### Incompatible Schema Version
- If the backup was created with a different schema version (>1), restoration fails with `IncompatibleSchemaError`
- The current implementation supports schema version 1 only
- Future schema versions may be supported in updates

### Corrupted or Tampered Data
- If the backup data is corrupted or has been tampered with, restoration fails with `CorruptedDataError`
- Verify backup file integrity before restoring

### Missing or Incomplete Data
- If the backup manifest is malformed or missing required fields, restoration fails with `InvalidBackupError`

## Best Practices
- Store backup files in a secure location (encrypted storage, password manager, or physical copy)
- Create backups after significant vault changes (new profiles, important updates)
- Test restore process periodically to ensure backups are valid
- Do not share backup files with untrusted parties - they contain encrypted vault data
- If you lose your master passphrase, recovery may not be possible per the recovery key flow

## Technical Details
- Backups are generated using `exportBackup(repository, masterPassword)`
- Restores are performed using `restoreBackup(manifest, masterPassword)`
- The KDF parameters (memory, iterations, parallelism, salt) are stored in the backup manifest
- Profile data is encrypted at rest using AES-GCM with the vault-derived key