/**
 * Versioned JSON transfer format for the job-application tracker.
 *
 * Envelope (schema v2):
 * {
 *   "app": "AbedonFill",
 *   "kind": "applications",
 *   "schemaVersion": 2,
 *   "exportedAt": "2026-12-17T...",
 *   "applications": [ { "id", "company", "role", "status", ... } ]
 * }
 *
 * Legacy inputs still accepted: a bare array of applications or the v1
 * `{schemaVersion:1, exportedAt, applications}` envelope.
 */
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type ApplicationExportEnvelope,
  type JobApplicationRecord,
} from '@/core/vault/canonical-schema';
import {
  TRANSFER_APP,
  TRANSFER_SCHEMA_VERSION,
  MAX_TRANSFER_RECORDS,
  MAX_SHORT_STRING,
  MAX_NOTES,
  asString,
  contentFingerprint,
  isPlainObject,
  normalizeDateLike,
  parseTransferJson,
  readTransferSchemaVersion,
  type TransferIssue,
} from './common';

export const APPLICATION_TRANSFER_KIND = 'applications';

export interface ParsedApplicationRecord extends Omit<JobApplicationRecord, 'id' | 'createdAt' | 'updatedAt'> {
  index: number;
  id?: string;
  createdAt?: string;
  updatedAt?: string;
  issues: TransferIssue[];
  fingerprint: string;
}

export interface ParsedApplicationTransfer {
  schemaVersion: number;
  exportedAt?: string;
  records: ParsedApplicationRecord[];
  issues: TransferIssue[];
}

/** Reference-project and legacy status names mapped to this build's model. */
const STATUS_ALIASES: Record<string, ApplicationStatus> = {
  planned: 'interested',
  saved: 'saved',
  interested: 'interested',
  preparing: 'preparing',
  applied: 'applied',
  assessment: 'assessment',
  admit_card: 'assessment',
  exam: 'assessment',
  interview: 'interview',
  result: 'interview',
  offer: 'offer',
  rejected: 'rejected',
  withdrawn: 'withdrawn',
};

const TEXT_FIELDS: Array<[keyof JobApplicationRecord, number]> = [
  ['profileId', 128],
  ['company', MAX_SHORT_STRING],
  ['role', MAX_SHORT_STRING],
  ['location', MAX_SHORT_STRING],
  ['employmentType', 80],
  ['department', MAX_SHORT_STRING],
  ['source', MAX_SHORT_STRING],
  ['appliedThrough', MAX_SHORT_STRING],
  ['url', 2048],
  ['salary', MAX_SHORT_STRING],
  ['contact', MAX_SHORT_STRING],
  ['contactPerson', MAX_SHORT_STRING],
  ['contactEmail', 320],
  ['contactPhone', 60],
  ['notes', MAX_NOTES],
];

const DATE_FIELDS: Array<keyof JobApplicationRecord> = ['appliedAt', 'deadline', 'interviewAt', 'followUpAt'];

function normalizeStatus(raw: unknown, issues: TransferIssue[]): ApplicationStatus {
  if (raw === undefined || raw === null || raw === '') return 'interested';
  const key = String(raw).trim().toLowerCase();
  const mapped = STATUS_ALIASES[key];
  if (mapped) return mapped;
  issues.push({ code: 'invalid-status', field: 'status', detail: `Unknown status “${key}” was saved as “saved”`, severity: 'warning' });
  return 'saved';
}

/** Whitelist and normalize one untrusted application object. */
export function normalizeApplication(raw: Record<string, unknown>, index = 0): ParsedApplicationRecord {
  const issues: TransferIssue[] = [];
  const out: Record<string, unknown> = {};
  for (const [field, max] of TEXT_FIELDS) {
    const value = asString(raw[field], max);
    if (value !== undefined) out[field] = value;
  }
  // Reference-project names.
  if (!out.company && raw.organization !== undefined) out.company = asString(raw.organization, MAX_SHORT_STRING);
  if (!out.role && raw.position !== undefined) out.role = asString(raw.position, MAX_SHORT_STRING);

  for (const field of DATE_FIELDS) {
    const rawValue = raw[field];
    if (rawValue === undefined || rawValue === '') continue;
    const normalized = normalizeDateLike(rawValue);
    if (normalized) {
      out[field] = normalized;
    } else {
      issues.push({ code: 'invalid-date', field: String(field), detail: `“${String(rawValue).slice(0, 40)}” is not a valid date and was dropped`, severity: 'warning' });
    }
  }

  const status = normalizeStatus(raw.status, issues);
  const company = String(out.company ?? '');
  const role = String(out.role ?? '');
  if (!company && !role) {
    issues.push({ code: 'missing-required', field: 'company', detail: 'Company or job title is required' });
  }

  const record = {
    index,
    id: asString(raw.id, 128),
    profileId: out.profileId as string | undefined,
    company,
    role,
    location: out.location as string | undefined,
    employmentType: out.employmentType as string | undefined,
    department: out.department as string | undefined,
    source: out.source as string | undefined,
    appliedThrough: out.appliedThrough as string | undefined,
    url: out.url as string | undefined,
    status,
    appliedAt: out.appliedAt as string | undefined,
    deadline: out.deadline as string | undefined,
    interviewAt: out.interviewAt as string | undefined,
    followUpAt: out.followUpAt as string | undefined,
    salary: out.salary as string | undefined,
    contact: out.contact as string | undefined,
    contactPerson: out.contactPerson as string | undefined,
    contactEmail: out.contactEmail as string | undefined,
    contactPhone: out.contactPhone as string | undefined,
    notes: out.notes as string | undefined,
    createdAt: normalizeDateLike(raw.createdAt),
    updatedAt: normalizeDateLike(raw.updatedAt),
    issues,
    fingerprint: contentFingerprint([company, role, out.appliedAt as string | undefined]),
  };
  return record;
}

export function buildApplicationTransferEnvelope(
  applications: JobApplicationRecord[],
  exportedAt = new Date().toISOString(),
): ApplicationExportEnvelope {
  return {
    app: TRANSFER_APP,
    kind: APPLICATION_TRANSFER_KIND,
    schemaVersion: TRANSFER_SCHEMA_VERSION,
    exportedAt,
    applications,
  };
}

function extractApplicationRecords(parsed: unknown): {
  records: unknown[];
  schemaVersion: number;
  exportedAt?: string;
  issues: TransferIssue[];
} {
  const issues: TransferIssue[] = [];
  if (Array.isArray(parsed)) return { records: parsed, schemaVersion: 1, issues };
  if (!isPlainObject(parsed)) {
    return {
      records: [],
      schemaVersion: 1,
      issues: [{ code: 'not-an-object', detail: 'Expected an application object or an array of applications' }],
    };
  }
  const schemaVersion = readTransferSchemaVersion(parsed.schemaVersion);
  const exportedAt = normalizeDateLike(parsed.exportedAt);
  if (parsed.kind !== undefined && parsed.kind !== APPLICATION_TRANSFER_KIND) {
    issues.push({ code: 'invalid-field', field: 'kind', detail: 'File does not contain applications' });
  }
  if (Array.isArray(parsed.applications)) return { records: parsed.applications, schemaVersion, exportedAt, issues };
  if (Array.isArray(parsed.items)) return { records: parsed.items, schemaVersion, exportedAt, issues };
  return { records: [parsed], schemaVersion, exportedAt, issues };
}

/** Parse and validate a tracker transfer file without writing anything. */
export function parseApplicationTransfer(text: string): ParsedApplicationTransfer {
  const parsed = parseTransferJson(text);
  const { records, schemaVersion, exportedAt, issues } = extractApplicationRecords(parsed);
  if (records.length > MAX_TRANSFER_RECORDS) {
    issues.push({ code: 'too-many-records', detail: `At most ${MAX_TRANSFER_RECORDS} applications can be imported at once` });
  }
  const out: ParsedApplicationRecord[] = [];
  records.slice(0, MAX_TRANSFER_RECORDS).forEach((raw, index) => {
    if (!isPlainObject(raw)) {
      out.push({
        ...normalizeApplication({}, index),
        issues: [{ code: 'not-an-object', detail: 'Record is not an object' }],
      });
      return;
    }
    out.push(normalizeApplication(raw, index));
  });
  return { schemaVersion, exportedAt, records: out, issues };
}

export function isApplicationRecordImportable(record: ParsedApplicationRecord): boolean {
  return !record.issues.some((issue) => (issue.severity ?? 'error') === 'error');
}

/** Re-export so callers can validate a status without importing the schema too. */
export { APPLICATION_STATUSES };
