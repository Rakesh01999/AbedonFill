/**
 * Shared primitives for the plaintext JSON transfer formats (profiles and the
 * job-application tracker).
 *
 * Imported JSON is untrusted input: every value is size-limited, type-checked
 * and copied through an explicit whitelist before it reaches the vault. The
 * helpers here never evaluate JSON as code and never copy prototype keys.
 */

/** Product marker written into every export envelope. */
export const TRANSFER_APP = 'AbedonFill';

/** Current transfer schema version (v1 = legacy exports, v2 = current). */
export const TRANSFER_SCHEMA_VERSION = 2;

/** Oldest schema version this build can still read. */
export const MIN_TRANSFER_SCHEMA = 1;

/** Hard cap on a selected JSON file (a full profile with many records). */
export const MAX_TRANSFER_JSON_BYTES = 8 * 1024 * 1024;

/** Hard cap on records per import so a hostile file cannot exhaust memory. */
export const MAX_TRANSFER_RECORDS = 1000;

export const MAX_SHORT_STRING = 500;
export const MAX_STRING = 5000;
export const MAX_NOTES = 20000;
export const MAX_ARRAY_ITEMS = 250;
export const MAX_CUSTOM_FIELDS = 250;
export const MAX_JSON_DEPTH = 20;

export type TransferIssueCode =
  | 'invalid-json'
  | 'too-large'
  | 'unsupported-version'
  | 'too-many-records'
  | 'not-an-object'
  | 'missing-required'
  | 'invalid-field'
  | 'invalid-status'
  | 'invalid-date'
  | 'duplicate-id'
  | 'duplicate-content'
  | 'documents-omitted';

export interface TransferIssue {
  code: TransferIssueCode;
  /** English fallback detail; the UI can translate by code when it knows it. */
  detail?: string;
  /** Field or record index the issue refers to. */
  field?: string;
  /** Warnings do not block the record; errors do. Defaults to 'error'. */
  severity?: 'error' | 'warning';
}

/** Error carrying a stable code so pages can localize the message. */
export class TransferError extends Error {
  readonly code: TransferIssueCode;

  constructor(code: TransferIssueCode, message: string) {
    super(message);
    this.name = 'TransferError';
    this.code = code;
  }
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Reject values that are too deep or too wide before any recursive walk. */
export function assertSafeJsonValue(value: unknown, depth = 0): void {
  if (depth > MAX_JSON_DEPTH) {
    throw new TransferError('invalid-json', 'JSON is nested too deeply');
  }
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > MAX_TRANSFER_RECORDS * MAX_ARRAY_ITEMS) {
      throw new TransferError('invalid-json', 'JSON array is too large');
    }
    for (const item of value) assertSafeJsonValue(item, depth + 1);
    return;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length > 10000) throw new TransferError('invalid-json', 'JSON object has too many keys');
    for (const key of keys) {
      if (key === '__proto__' || key === 'prototype' || key === 'constructor') {
        throw new TransferError('invalid-json', 'JSON contains an unsafe key');
      }
      assertSafeJsonValue(value[key], depth + 1);
    }
    return;
  }
  throw new TransferError('invalid-json', 'JSON contains a non-data value');
}

/** Size-limited, structure-checked JSON.parse for untrusted files. */
export function parseTransferJson(text: string): unknown {
  if (typeof text !== 'string' || !text.trim()) {
    throw new TransferError('invalid-json', 'File is empty');
  }
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > MAX_TRANSFER_JSON_BYTES) {
    throw new TransferError('too-large', `File exceeds ${Math.round(MAX_TRANSFER_JSON_BYTES / 1024 / 1024)} MB`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new TransferError('invalid-json', 'File is not valid JSON');
  }
  assertSafeJsonValue(parsed);
  return parsed;
}

/** Trimmed string with a hard length cap; non-strings become undefined. */
export function asString(value: unknown, maxLength = MAX_STRING): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLength);
}

/** Always returns a string (used for required text fields). */
export function asText(value: unknown, maxLength = MAX_STRING): string {
  return asString(value, maxLength) ?? '';
}

export function asStringArray(value: unknown, maxItems = MAX_ARRAY_ITEMS, maxLength = MAX_SHORT_STRING): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value.slice(0, maxItems)) {
    const s = asString(item, maxLength);
    if (s) out.push(s);
  }
  return out;
}

export function asRecordOfStrings(
  value: unknown,
  maxEntries = MAX_CUSTOM_FIELDS,
): Record<string, string> {
  if (!isPlainObject(value)) return {};
  const out: Record<string, string> = {};
  let count = 0;
  for (const [key, raw] of Object.entries(value)) {
    if (count >= maxEntries) break;
    if (key === '__proto__' || key === 'prototype' || key === 'constructor') continue;
    const cleanKey = key.trim().slice(0, MAX_SHORT_STRING);
    const cleanValue = asString(raw, MAX_STRING);
    if (!cleanKey || cleanValue === undefined) continue;
    out[cleanKey] = cleanValue;
    count++;
  }
  return out;
}

/** Read a schema version, defaulting legacy files to v1 and rejecting future ones. */
export function readTransferSchemaVersion(value: unknown): number {
  const raw = typeof value === 'number' ? value : Number(value);
  const version = Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : MIN_TRANSFER_SCHEMA;
  if (version > TRANSFER_SCHEMA_VERSION) {
    throw new TransferError('unsupported-version', `Schema version ${version} is newer than this AbedonFill build supports`);
  }
  return version;
}

/** Accept `YYYY-MM-DD` or an ISO datetime; anything else is dropped. */
export function normalizeDateLike(value: unknown): string | undefined {
  const s = asString(value, 40);
  if (!s) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(s)) {
    return undefined;
  }
  const time = Date.parse(s.length === 10 ? `${s}T00:00:00` : s);
  if (Number.isNaN(time)) return undefined;
  return s;
}

/** True for http(s) URLs only (used before rendering a link or storing one). */
export function isSafeHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Content identity used to stop the same record being imported twice. */
export function contentFingerprint(parts: Array<string | undefined>): string {
  return parts.map((p) => String(p ?? '').trim().toLowerCase()).join('|');
}

/** Keep only digits/letters for safe, PII-free file names. */
export function safeFileSlug(value: string, fallback = 'record'): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || fallback;
}
