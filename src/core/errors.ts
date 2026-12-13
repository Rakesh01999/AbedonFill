/** Error classes for vault and backup operations.
 *  All errors extend base Error class for consistent handling.
 *  Per PRD requirements for error handling in backup/restore and recovery flows.
 */

/** Thrown when an incorrect master passphrase is provided. */
export class WrongPassphraseError extends Error {
  constructor(message = 'Wrong master passphrase') {
    super(message);
    this.name = 'WrongPassphraseError';
  }
}

/** Thrown when backup data is corrupted or tampered with. */
export class CorruptedDataError extends Error {
  constructor(message = 'Backup data is corrupted or tampered with') {
    super(message);
    this.name = 'CorruptedDataError';
  }
}

/** Thrown when backup schema version is incompatible. */
export class IncompatibleSchemaError extends Error {
  constructor(message = 'Backup schema version is incompatible') {
    super(message);
    this.name = 'IncompatibleSchemaError';
  }
}

/** Thrown when a backup file is invalid or not a valid backup. */
export class InvalidBackupError extends Error {
  constructor(message = 'Invalid backup file') {
    super(message);
    this.name = 'InvalidBackupError';
  }
}

/** Thrown when backup operation fails for an unexpected reason. */
export class BackupError extends Error {
  constructor(message = 'Backup operation failed') {
    super(message);
    this.name = 'BackupError';
  }
}

/** Thrown when restore operation fails for an unexpected reason. */
export class RestoreError extends Error {
  constructor(message = 'Restore operation failed') {
    super(message);
    this.name = 'RestoreError';
  }
}