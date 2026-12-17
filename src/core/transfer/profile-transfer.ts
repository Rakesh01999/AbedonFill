/**
 * Versioned JSON transfer format for profiles.
 *
 * Envelope (schema v2):
 * {
 *   "app": "AbedonFill",
 *   "kind": "profiles",
 *   "schemaVersion": 2,
 *   "exportedAt": "2026-12-17T...",
 *   "profiles": [ { "id", "label", "createdAt", "updatedAt", "schemaVersion", "data": {...} } ]
 * }
 *
 * Legacy inputs still accepted: a bare profile object (the old v1 export), a
 * bare array of profiles, or `{ "profiles": [...] }` without the envelope.
 */
import type {
  ProfileData,
  EducationRecord,
  ExperienceRecord,
} from '@/core/vault/canonical-schema';
import {
  TRANSFER_APP,
  TRANSFER_SCHEMA_VERSION,
  MAX_TRANSFER_RECORDS,
  MAX_SHORT_STRING,
  MAX_STRING,
  MAX_NOTES,
  MAX_ARRAY_ITEMS,
  asString,
  asStringArray,
  asRecordOfStrings,
  contentFingerprint,
  isPlainObject,
  normalizeDateLike,
  parseTransferJson,
  readTransferSchemaVersion,
  type TransferIssue,
} from './common';

export const PROFILE_TRANSFER_KIND = 'profiles';

/** One profile inside a transfer envelope. */
export interface ProfileTransferRecord {
  /** Stable record id; preserved on import when it does not conflict. */
  id?: string;
  label: string;
  createdAt?: string;
  updatedAt?: string;
  schemaVersion?: number;
  data: ProfileData;
}

export interface ProfileTransferEnvelope {
  app: typeof TRANSFER_APP;
  kind: typeof PROFILE_TRANSFER_KIND;
  schemaVersion: number;
  exportedAt: string;
  profiles: ProfileTransferRecord[];
}

/** A parsed record plus its validation state (never written as-is). */
export interface ParsedProfileRecord extends ProfileTransferRecord {
  index: number;
  issues: TransferIssue[];
  /** Content identity for duplicate detection. */
  fingerprint: string;
}

export interface ParsedProfileTransfer {
  schemaVersion: number;
  exportedAt?: string;
  records: ParsedProfileRecord[];
  issues: TransferIssue[];
}

const PERSONAL_FIELDS = [
  'fullName', 'nameBn', 'nameEn', 'email', 'phone', 'mobileConfirm',
  'fatherName', 'fatherBn', 'motherName', 'motherBn', 'fatherOccupation',
] as const;

const IDENTITY_FIELDS = [
  'nid', 'nidType', 'birthRegNo', 'passportNo', 'dateOfBirth', 'gender',
  'nationality', 'religion', 'maritalStatus', 'spouseName', 'bloodGroup',
  'quota', 'quotaDetails', 'depStatus',
] as const;

const ADDRESS_FIELDS = ['line1', 'division', 'district', 'upazila', 'postcode', 'careOf', 'post'] as const;

const EDUCATION_FIELDS = [
  'exam', 'result', 'resultType', 'year', 'roll', 'registration', 'group',
  'groupOther', 'board', 'boardOther', 'institute', 'subject', 'duration',
  'organization', 'title', 'from', 'to', 'responsibilities', 'reference',
] as const;

const EXPERIENCE_FIELDS = ['title', 'company', 'from', 'to', 'responsibilities', 'reference'] as const;

const EDUCATION_LEVELS = ['SSC', 'HSC', 'Graduation', 'Masters', 'Other'];

function normalizeFieldSet(raw: unknown, fields: readonly string[], max = MAX_STRING): Record<string, string> {
  if (!isPlainObject(raw)) return {};
  const out: Record<string, string> = {};
  for (const field of fields) {
    const value = asString(raw[field], max);
    if (value !== undefined) out[field] = value;
  }
  return out;
}

function normalizeAddress(raw: unknown): ProfileData['address'] {
  if (!isPlainObject(raw)) return { presentAddress: {}, permanentAddress: {} };
  return {
    presentAddress: normalizeFieldSet(raw.presentAddress, ADDRESS_FIELDS),
    permanentAddress: normalizeFieldSet(raw.permanentAddress, ADDRESS_FIELDS),
  };
}

function normalizeEducation(raw: unknown): EducationRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: EducationRecord[] = [];
  for (const item of raw.slice(0, MAX_ARRAY_ITEMS)) {
    if (!isPlainObject(item)) continue;
    const record: EducationRecord = normalizeFieldSet(item, EDUCATION_FIELDS) as EducationRecord;
    const level = asString(item.level, 40);
    if (level && EDUCATION_LEVELS.includes(level)) record.level = level as EducationRecord['level'];
    if (Object.values(record).some(Boolean)) out.push(record);
  }
  return out;
}

function normalizeExperience(raw: unknown): ExperienceRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: ExperienceRecord[] = [];
  for (const item of raw.slice(0, MAX_ARRAY_ITEMS)) {
    if (!isPlainObject(item)) continue;
    const record: ExperienceRecord = normalizeFieldSet(item, EXPERIENCE_FIELDS) as ExperienceRecord;
    if (Object.values(record).some(Boolean)) out.push(record);
  }
  return out;
}

/** Map a legacy flat profile (reference-project shape) into canonical data. */
function coerceLegacyFlat(raw: Record<string, unknown>): Record<string, unknown> {
  const presentAddress: Record<string, unknown> = {};
  for (const key of ['line1', 'division', 'district', 'upazila', 'postcode', 'careOf', 'post']) {
    if (raw[key] !== undefined) presentAddress[key] = raw[key];
  }
  if (raw.address !== undefined) presentAddress.line1 = raw.address;
  if (raw.postOffice !== undefined) presentAddress.post = raw.postOffice;

  const education = Array.isArray(raw.education) ? raw.education : [];
  const experience = Array.isArray(raw.experience) ? raw.experience : [];

  return {
    personal: {
      fullName: raw.fullName ?? raw.name,
      nameBn: raw.nameBn,
      nameEn: raw.nameEn,
      email: raw.email,
      phone: raw.phone ?? raw.mobile,
      mobileConfirm: raw.mobileConfirm,
      fatherName: raw.fatherName,
      fatherBn: raw.fatherBn,
      motherName: raw.motherName,
      motherBn: raw.motherBn,
      fatherOccupation: raw.fatherOccupation,
    },
    identity: {
      nid: raw.nid ?? raw.nidNo,
      nidType: raw.nidType,
      birthRegNo: raw.birthRegNo,
      passportNo: raw.passportNo,
      dateOfBirth: raw.dateOfBirth ?? raw.dob,
      gender: raw.gender,
      nationality: raw.nationality,
      religion: raw.religion,
      maritalStatus: raw.maritalStatus,
      spouseName: raw.spouseName,
      bloodGroup: raw.bloodGroup,
      quota: raw.quota,
      quotaDetails: raw.quotaDetails,
      depStatus: raw.depStatus,
    },
    address: { presentAddress, permanentAddress: {} },
    education,
    experience,
    skills: Array.isArray(raw.skills) ? raw.skills : typeof raw.skills === 'string' ? raw.skills.split(',') : [],
    customFields: raw.customFields,
  };
}

/** Whitelist and normalize ProfileData from untrusted JSON. */
export function normalizeProfileData(raw: unknown): ProfileData {
  let source: Record<string, unknown> = isPlainObject(raw) ? raw : {};
  const nestedKeys = ['personal', 'identity', 'address', 'education', 'experience', 'skills', 'customFields', 'documents'];
  if (!nestedKeys.some((key) => source[key] !== undefined)) {
    source = coerceLegacyFlat(source);
  }

  return {
    personal: normalizeFieldSet(source.personal, PERSONAL_FIELDS),
    identity: normalizeFieldSet(source.identity, IDENTITY_FIELDS),
    address: normalizeAddress(source.address),
    education: normalizeEducation(source.education),
    experience: normalizeExperience(source.experience),
    skills: asStringArray(source.skills, MAX_ARRAY_ITEMS, MAX_SHORT_STRING),
    // Document contents are encrypted per vault and cannot be carried in a
    // plaintext transfer safely; imports drop them and report a warning.
    documents: [],
    customFields: asRecordOfStrings(source.customFields),
  };
}

function countSourceDocuments(raw: unknown): number {
  if (!isPlainObject(raw)) return 0;
  const docs = raw.documents;
  return Array.isArray(docs) ? docs.length : 0;
}

/** Build a profile transfer envelope from decrypted repository records. */
export function buildProfileTransferEnvelope(
  records: ProfileTransferRecord[],
  exportedAt = new Date().toISOString(),
): ProfileTransferEnvelope {
  return {
    app: TRANSFER_APP,
    kind: PROFILE_TRANSFER_KIND,
    schemaVersion: TRANSFER_SCHEMA_VERSION,
    exportedAt,
    profiles: records,
  };
}

function extractProfileRecords(parsed: unknown): { records: unknown[]; schemaVersion: number; exportedAt?: string; issues: TransferIssue[] } {
  const issues: TransferIssue[] = [];
  if (Array.isArray(parsed)) {
    return { records: parsed, schemaVersion: 1, issues };
  }
  if (!isPlainObject(parsed)) {
    return { records: [], schemaVersion: 1, issues: [{ code: 'not-an-object', detail: 'Expected a profile object or an array of profiles' }] };
  }
  const schemaVersion = readTransferSchemaVersion(parsed.schemaVersion);
  const exportedAt = normalizeDateLike(parsed.exportedAt);
  if (parsed.kind !== undefined && parsed.kind !== PROFILE_TRANSFER_KIND) {
    issues.push({ code: 'invalid-field', field: 'kind', detail: 'File does not contain profiles' });
  }
  if (Array.isArray(parsed.profiles)) {
    return { records: parsed.profiles, schemaVersion, exportedAt, issues };
  }
  if (Array.isArray(parsed.items)) {
    return { records: parsed.items, schemaVersion, exportedAt, issues };
  }
  // Single legacy profile object (has data or canonical sections).
  return { records: [parsed], schemaVersion, exportedAt, issues };
}

/** Parse and validate a profile transfer file without writing anything. */
export function parseProfileTransfer(text: string): ParsedProfileTransfer {
  const parsed = parseTransferJson(text);
  const { records, schemaVersion, exportedAt, issues } = extractProfileRecords(parsed);
  if (records.length > MAX_TRANSFER_RECORDS) {
    issues.push({ code: 'too-many-records', detail: `At most ${MAX_TRANSFER_RECORDS} profiles can be imported at once` });
  }

  const out: ParsedProfileRecord[] = [];
  records.slice(0, MAX_TRANSFER_RECORDS).forEach((raw, index) => {
    const recordIssues: TransferIssue[] = [];
    if (!isPlainObject(raw)) {
      out.push({
        index, label: '', data: normalizeProfileData({}), issues: [
          { code: 'not-an-object', detail: 'Record is not an object' },
        ], fingerprint: `invalid|${index}`,
      });
      return;
    }

    const sourceData = raw.data !== undefined ? raw.data : raw;
    const data = normalizeProfileData(sourceData);
    const sourcePersonal = isPlainObject(sourceData) && isPlainObject(sourceData.personal) ? sourceData.personal : {};
    const label =
      asString(raw.label, MAX_SHORT_STRING) ||
      asString(raw.name, MAX_SHORT_STRING) ||
      asString(sourcePersonal.fullName, MAX_SHORT_STRING) ||
      data.personal.fullName ||
      '';
    if (!label) {
      recordIssues.push({ code: 'missing-required', field: 'label', detail: 'Profile label (or full name) is required' });
    }

    const omittedDocs = countSourceDocuments(sourceData);
    if (omittedDocs > 0) {
      recordIssues.push({
        code: 'documents-omitted',
        severity: 'warning',
        detail: `${omittedDocs} document(s) are not included in JSON transfer; documents stay in the encrypted backup`,
      });
    }

    // Notes/custom values can be long but are still capped.
    for (const value of Object.values(data.customFields)) {
      if (value.length > MAX_NOTES) recordIssues.push({ code: 'invalid-field', field: 'customFields', detail: 'A custom field was truncated' });
    }

    out.push({
      index,
      id: asString(raw.id, 128),
      label,
      createdAt: normalizeDateLike(raw.createdAt),
      updatedAt: normalizeDateLike(raw.updatedAt),
      schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : undefined,
      data,
      issues: recordIssues,
      fingerprint: contentFingerprint([label, data.personal.fullName, data.personal.email, data.personal.phone]),
    });
  });

  return { schemaVersion, exportedAt, records: out, issues };
}

/** True when a parsed record has no blocking issue. */
export function isProfileRecordImportable(record: ParsedProfileRecord): boolean {
  return !record.issues.some((issue) => (issue.severity ?? 'error') === 'error');
}
