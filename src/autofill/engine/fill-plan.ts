import { MatchResult } from '@/autofill/matching/matcher';
import {
  findMatchingOption,
  isHardSkipField,
  isSensitiveCanonical,
  normalizeDateForInput,
} from '@/autofill/field-policy';
import type { FieldDescriptor } from '@/autofill/detection/inspector';

export { findMatchingOption, normalizeDateForInput };

const HIGH_CONFIDENCE_THRESHOLD = 0.8;

export type CanonicalField = string;

export interface FillPlanEntry {
  canonical: CanonicalField;
  label: string;
  value: string;
  status: 'Confirmed' | 'Needs review' | 'Skipped';
  reason: string;
  reasonCode: string;
  mask: boolean;
  confidence: number;
}

export type FillPlan = ReadonlyArray<FillPlanEntry>;

interface AddressSegment {
  line1?: string;
  division?: string;
  district?: string;
  upazila?: string;
  postcode?: string;
  post?: string;
  careOf?: string;
}

interface ProfileData {
  [key: string]: unknown;
  presentAddress?: AddressSegment;
  permanentAddress?: AddressSegment;
  educationRecords?: unknown[];
  experienceRecords?: unknown[];
}

function joinAddress(address: AddressSegment | undefined): string {
  if (!address) return '';
  return [address.line1, address.division, address.district, address.upazila, address.post, address.postcode]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(', ');
}

function genericValue(canonical: string, profile: ProfileData): string {
  const raw = profile[canonical];
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number') return String(raw);
  if (raw && typeof raw === 'object') {
    const address = raw as AddressSegment;
    if ('line1' in address || 'district' in address || 'division' in address) return joinAddress(address);
    return Object.values(raw as Record<string, unknown>).filter((v): v is string => typeof v === 'string').join(', ');
  }
  return '';
}

export function getValue(
  canonical: CanonicalField,
  profile: ProfileData,
  recordIndex?: number,
  recordKind?: 'education' | 'experience',
): string {
  if (typeof recordIndex === 'number') {
    const records =
      recordKind === 'experience'
        ? profile.experienceRecords
        : recordKind === 'education'
          ? profile.educationRecords
          : null;
    if (Array.isArray(records)) {
      const record = records[recordIndex];
      if (record && typeof record === 'object') {
        const row = record as Record<string, unknown>;
        const stringOf = (value: unknown) => (typeof value === 'string' ? value : '');
        if (canonical === 'currentlyWorking') {
          return /present|current|now/i.test(stringOf(row.to)) ? 'Yes' : 'No';
        }
        if (canonical === 'organization') return stringOf(row.company) || stringOf(row.institute) || stringOf(row.organization);
        if (canonical === 'title') return stringOf(row.title) || stringOf(row.exam);
        if (canonical === 'exam') return stringOf(row.exam) || stringOf(row.title);
        if (canonical === 'result') return stringOf(row.result);
        const direct = stringOf(row[canonical]);
        if (direct) return direct;
      }
    }
  }

  const fullName = typeof profile.fullName === 'string' ? profile.fullName.trim() : '';
  switch (canonical) {
    case 'firstName': {
      if (fullName) return fullName.split(/\s+/)[0];
      return genericValue(canonical, profile);
    }
    case 'lastName': {
      if (fullName) {
        const parts = fullName.split(/\s+/);
        return parts.length > 1 ? parts.slice(1).join(' ') : '';
      }
      return genericValue(canonical, profile);
    }
    case 'presentAddress':
      return joinAddress(profile.presentAddress) || genericValue(canonical, profile);
    case 'permanentAddress':
      return joinAddress(profile.permanentAddress) || genericValue(canonical, profile);
    case 'mobile':
      return String(profile.mobile || profile.phone || '');
    default:
      return genericValue(canonical, profile);
  }
}

const LABELS: Record<string, string> = {
  fullName: 'Full Name',
  firstName: 'First Name',
  lastName: 'Last Name',
  nameBn: 'Name (Bangla)',
  nameEn: 'Name (English)',
  dateOfBirth: 'Date of Birth',
  gender: 'Gender',
  nationality: 'Nationality',
  email: 'Email',
  mobile: 'Mobile number',
  presentAddress: 'Present address',
  permanentAddress: 'Permanent address',
  division: 'Division',
  district: 'District',
  upazila: 'Upazila',
  postcode: 'Postcode',
  professionalSummary: 'Professional summary',
};

export function getLabel(canonical: CanonicalField): string {
  if (LABELS[canonical]) return LABELS[canonical];
  return canonical
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

/** Applies field-specific normalization before comparing/writing a value. */
export function normalizeValueForField(value: string, field: FieldDescriptor): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  switch (field.type) {
    case 'date':
      return normalizeDateForInput(trimmed) || trimmed;
    case 'tel': {
      const digits = trimmed.replace(/[^\d+]/g, '');
      // Bangladeshi forms often cap the input at 11 digits and want the
      // local 01XXXXXXXXX form even when the profile stores +880…
      if (field.maxLength && field.maxLength <= 11) {
        if (digits.startsWith('+880')) return `0${digits.slice(4)}`;
        if (digits.startsWith('880')) return `0${digits.slice(3)}`;
      }
      return digits;
    }
    case 'email':
      return trimmed.replace(/\s+/g, '');
    case 'select': {
      const options = (field.options || []).filter(
        (option): option is { value: string; label: string } => !!option && typeof option === 'object',
      );
      const label = (field.label || '').toLowerCase();
      let effective = trimmed;
      // Teletalk (and similar government forms) encode "none" as an explicit
      // "Not Applicable" option instead of a Yes/No value.
      if (/quota/.test(label) && /^(general|none|n\/?a|not applicable)$/i.test(trimmed)) {
        effective = options.find((option) => /not applicable/i.test(option.label))?.label || effective;
      }
      if (/departmental/.test(label) && /^(no|none|not applicable)$/i.test(trimmed)) {
        effective = options.find((option) => /not applicable/i.test(option.label))?.label || effective;
      }
      const match = findMatchingOption(effective, options);
      return match ? match.value : trimmed;
    }
    default:
      return trimmed.replace(/\s+/g, ' ');
  }
}

function classifyStatus(
  confidence: number,
  canonical: CanonicalField,
  field: FieldDescriptor,
  value: string,
): { status: 'Confirmed' | 'Needs review' | 'Skipped'; reason: string; reasonCode: string; mask: boolean } {
  if (isHardSkipField(field)) {
    return { status: 'Skipped', reason: 'Unsupported sensitive field', reasonCode: 'unsupported', mask: true };
  }
  if (field.maxLength && value.length > field.maxLength) {
    return { status: 'Skipped', reason: 'Value is longer than the field allows', reasonCode: 'value-too-long', mask: false };
  }
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { status: 'Skipped', reason: 'Not a valid email address', reasonCode: 'invalid-email', mask: false };
  }
  if (field.type === 'date' && !normalizeDateForInput(value)) {
    return { status: 'Skipped', reason: 'Date could not be normalized', reasonCode: 'invalid-date', mask: false };
  }
  if (field.type === 'select' && Array.isArray(field.options) && field.options.length > 0) {
    const options = field.options.filter(
      (option): option is { value: string; label: string } => !!option && typeof option === 'object',
    );
    if (options.length && !findMatchingOption(value, options)) {
      // Dependent dropdowns (District -> Upazila, Exam -> Group) are empty
      // until their parent is written. Keep a confident field pending so the
      // writer can retry after the parent change instead of skipping it.
      if (confidence >= HIGH_CONFIDENCE_THRESHOLD) {
        return {
          status: 'Confirmed',
          reason: 'Option may load after a parent field',
          reasonCode: 'pending-option',
          mask: false,
        };
      }
      return { status: 'Skipped', reason: 'No matching option in this dropdown', reasonCode: 'no-matching-option', mask: false };
    }
  }

  const sensitive = isSensitiveCanonical(canonical);
  if (sensitive) {
    return {
      status: confidence >= 0.4 ? 'Needs review' : 'Skipped',
      reason: 'Sensitive field - requires user approval',
      reasonCode: confidence >= 0.4 ? 'sensitive-review' : 'low-confidence',
      mask: true,
    };
  }
  if (confidence >= HIGH_CONFIDENCE_THRESHOLD) {
    return { status: 'Confirmed', reason: 'High-confidence match', reasonCode: 'high-confidence', mask: false };
  }
  if (confidence >= 0.6) {
    return { status: 'Needs review', reason: 'Medium confidence - review required', reasonCode: 'medium-confidence', mask: false };
  }
  return { status: 'Skipped', reason: 'Low confidence - field not filled', reasonCode: 'low-confidence', mask: false };
}

/** Generate a fill plan from a match result and profile data. */
export function generateFillPlan(result: MatchResult, profile: ProfileData): FillPlan {
  const plan: FillPlanEntry[] = [];
  const field = result.fieldDescriptor;

  for (const candidate of result.candidates) {
    const canonical = candidate.canonical;
    const rawValue = getValue(canonical, profile, field.recordIndex, field.recordKind);
    if (!rawValue.trim()) continue;
    const value = normalizeValueForField(rawValue, field);
    if (!value) continue;
    const classification = classifyStatus(candidate.confidence, canonical, field, value);
    plan.push({
      canonical,
      label: getLabel(canonical),
      value,
      status: classification.status,
      reason: classification.reason,
      reasonCode: classification.reasonCode,
      mask: classification.mask,
      confidence: candidate.confidence,
    });
  }

  return plan;
}

export function determineFillAction(plan: FillPlan): 'auto-fill' | 'preview' | 'skip' {
  const confirmed = plan.filter((entry) => entry.status === 'Confirmed');
  const skipped = plan.filter((entry) => entry.status === 'Skipped');

  if (plan.length === 0 || skipped.length === plan.length) return 'skip';
  if (confirmed.length === plan.length) return 'auto-fill';
  return 'preview';
}

/** Entries that require user confirmation (Needs review). */
export function getNeedsReviewEntries(plan: FillPlan): ReadonlyArray<FillPlanEntry> {
  return plan.filter((entry) => entry.status === 'Needs review');
}

/** Entries that can be auto-filled (Confirmed). */
export function getConfirmedEntries(plan: FillPlan): ReadonlyArray<FillPlanEntry> {
  return plan.filter((entry) => entry.status === 'Confirmed');
}

export function allConfirmed(plan: FillPlan): boolean {
  return plan.length > 0 && plan.every((entry) => entry.status === 'Confirmed');
}

export function hasNeedsReview(plan: FillPlan): boolean {
  return plan.some((entry) => entry.status === 'Needs review');
}
