/** Shared preview/result shapes for JSON imports (profiles and applications). */
import type { TransferIssue } from './common';

export type ImportConflictStrategy = 'skip' | 'copy';

export type ImportRecordStatus = 'new' | 'duplicate' | 'invalid';

export interface ImportRecordPreview {
  index: number;
  status: ImportRecordStatus;
  /** Human-readable label shown in the preview (never a full sensitive value). */
  label: string;
  /** Id that would be used if imported (may be a freshly generated copy id). */
  targetId?: string;
  issues: TransferIssue[];
}

export interface ImportPreview {
  total: number;
  importable: number;
  invalid: number;
  duplicates: number;
  records: ImportRecordPreview[];
  issues: TransferIssue[];
}

export type ImportRecordOutcome = 'imported' | 'skipped' | 'invalid';

export interface ImportRecordResult extends ImportRecordPreview {
  outcome: ImportRecordOutcome;
}

export interface ImportReport {
  imported: number;
  skipped: number;
  invalid: number;
  duplicates: number;
  records: ImportRecordResult[];
}
