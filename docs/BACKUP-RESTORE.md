# Backup and Restore

## Overview
AbedonFill provides encrypted backup and restore for the vault. A backup is a
portable JSON file that can be restored on the same or another device with the
master passphrase. It contains profiles **and** the job-application tracker.

Plaintext JSON import/export (Profiles → Profile JSON, Applications → Import /
Export) is a separate transfer feature, not a backup: those files are not
encrypted and must be handled as sensitive material.

## How Backup Works
- Backups use the existing vault salt for key derivation, so restore with the
  correct passphrase succeeds.
- Export creates a `BackupManifest` containing the schema version, KDF
  parameters, the wrapped data key (present for backups made with a backup
  passphrase), every still-encrypted profile record, and every still-encrypted
  tracker row.
- Tracker rows are copied exactly as stored (`{ id, payload, iv }`): the
  application JSON is never decrypted into the backup file.
- The backup is a self-contained JSON document saved locally.

## Format Versions
| Version | Contents | Compatibility |
|:--|:--|:--|
| `schemaVersion: 1` | Profiles only | Restores unchanged; the tracker is left untouched |
| `schemaVersion: 2` | Profiles + optional `applications[]` | Current format. A v1-only build rejects it with `IncompatibleSchemaError` |

New fields are additive. `applications` is optional, so an older backup file
without tracker data restores without errors. `summary.totalApplications` is
display metadata only.

## Implementation
`src/core/backup/export.ts` implements `exportBackup` / `restoreBackup` /
`saveBackupFile`; the Options → Backup & restore screen calls them through the
service worker. Documents are metadata-only in this path (their encrypted
contents stay in the vault record, as before).

## Creating a Backup
1. Unlock the vault.
2. Open Options → Backup & restore.
3. Enter a backup passphrase. The UI requires it for new exports: it protects
   the file and makes it restorable on another device even when the vault's
   data key is not the direct PBKDF2 output (Convenience Mode).
4. Click “Download encrypted backup” and store the file safely.

## Restoring from Backup
1. Enter the passphrase used when the backup was created.
2. Choose the backup file, review the confirmation, and restore.
3. The backup is validated and fully decrypted first; profiles and tracker
   rows are then re-encrypted under the current vault key and written in one
   transaction.
4. Existing records are kept. Restored profiles get their original id when
   it is free, otherwise a fresh id; tracker profile references are remapped
   to the restored profile. Existing tracker rows are never overwritten.

## Error Conditions

### Wrong Passphrase
- Restoration fails with `WrongPassphraseError` (or `CorruptedDataError` when
  a record cannot be authenticated) and nothing is written.

### Incompatible Schema Version
- A backup newer than schema version 2 fails with `IncompatibleSchemaError`
  and a message naming the version.

### Corrupted or Tampered Data
- AES-GCM authentication failure aborts the restore with `CorruptedDataError`.
- Verify the file before restoring.

### Missing or Incomplete Data
- A malformed manifest, profile record or tracker row fails with
  `InvalidBackupError`.

## Best Practices
- Use a long, unique backup passphrase. The UI currently only requires a non-empty value, and there is no confirmation field.
- Store backup files in a secure location (password manager or encrypted drive).
- Create a backup after significant vault changes.
- Test a restore occasionally.
- Never share backup files or their passphrase.
- If the master passphrase is lost, recovery may not be possible (see the
  recovery-share flow).

## Technical Details
- `exportBackup(repository, masterPassword)` reads raw encrypted records from
  IndexedDB; it never calls the decrypting `list()` for the payload.
- `restoreBackup(manifest, masterPassword, repository)` validates the manifest,
  resolves the data key (wrapped-data-key path, direct PBKDF2, or same-vault
  fallback), decrypts everything, and calls
  `ProfilesRepository.restoreBackupData()` for one atomic write across the
  `profiles` and `applications` stores.
- KDF parameters (iterations, salt, …) are stored in the manifest. PBKDF2 is
  the only working KDF in this build.
- Profile and tracker payloads are encrypted with AES-GCM under the
  vault-derived key.
