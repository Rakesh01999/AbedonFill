import { MatchResult } from '@/autofill/matching/matcher';

const SENSITIVE_FIELDS = new Set([
  'dateofbirth',
  'fullname',
  'namebn',
  'nameen',
  'nid',
  'passport',
  'gender',
  'nationality',
]);

const HIGH_CONFIDENCE_THRESHOLD = 0.8;

type CanonicalField =
  | 'fullName'
  | 'nameBn'
  | 'nameEn'
  | 'dateOfBirth'
  | 'gender'
  | 'nationality'
  | 'email'
  | 'mobile'
  | 'presentAddress'
  | 'permanentAddress'
  | 'division'
  | 'district'
  | 'upazila'
  | 'postcode'
  | 'exam'
  | 'result'
  | 'year'
  | 'roll'
  | 'registration'
  | 'organization'
  | 'title'
  | 'from'
  | 'to'
  | 'responsibilities'
  | 'reference';

interface AddressSegment {
  line1?: string;
  division?: string;
  district?: string;
  upazila?: string;
  postcode?: string;
}

interface ProfileData {
  fullName?: string;
  nameBn?: string;
  nameEn?: string;
  dateOfBirth?: string;
  gender?: string;
  nationality?: string;
  email?: string;
  mobile?: string;
  presentAddress?: AddressSegment;
  permanentAddress?: AddressSegment;
  division?: string;
  district?: string;
  upazila?: string;
  postcode?: string;
  exam?: string;
  result?: string;
  year?: string;
  roll?: string;
  registration?: string;
  organization?: string;
  title?: string;
  from?: string;
  to?: string;
  responsibilities?: string;
  reference?: string;
}

export interface FillPlanEntry {
  canonical: CanonicalField;
  label: string;
  value: string;
  status: 'Confirmed' | 'Needs review' | 'Skipped';
  reason: string;
  mask: boolean;
}

export type FillPlan = ReadonlyArray<FillPlanEntry>;

function isSensitiveField(canonical: string): boolean {
  return SENSITIVE_FIELDS.has(canonical.toLowerCase());
}

function classifyStatus(
  confidence: number,
  canonical: string,
): { status: 'Confirmed' | 'Needs review' | 'Skipped'; reason: string; mask: boolean } {
  const isSensitive = isSensitiveField(canonical);

  if (confidence < 0.4) {
    return { status: 'Skipped', reason: 'Low confidence - field not filled', mask: true };
  }

  if (isSensitive) {
    if (confidence >= 0.6) {
      return {
        status: 'Needs review',
        reason: 'Sensitive field - requires user approval',
        mask: true,
      };
    }
    return {
      status: 'Needs review',
      reason: 'Sensitive field - low confidence',
      mask: true,
    };
  }

  if (confidence >= HIGH_CONFIDENCE_THRESHOLD) {
    return {
      status: 'Confirmed',
      reason: 'High-confidence match',
      mask: false,
    };
  }

  if (confidence >= 0.6) {
    return {
      status: 'Needs review',
      reason: 'Medium confidence - review required',
      mask: false,
    };
  }

  return { status: 'Skipped', reason: 'Low confidence - field not filled', mask: false };
}

function getLabel(
  canonical: CanonicalField,
  profile: ProfileData,
): string {
  switch (canonical) {
    case 'fullName':
      return 'Full Name';
    case 'nameBn':
      return 'Name (Bangla)';
    case 'nameEn':
      return 'Name (English)';
    case 'dateOfBirth':
      return 'Date of Birth';
    case 'gender':
      return 'Gender';
    case 'nationality':
      return 'Nationality';
    case 'email':
      return 'Email';
    case 'mobile':
      return 'Mobile';
    case 'presentAddress': {
      const addr = profile.presentAddress || {};
      return [
        addr.line1,
        addr.division,
        addr.district,
        addr.upazila,
        addr.postcode,
      ]
        .filter((p): p is string => typeof p === 'string')
        .join(' - ');
    }
    case 'permanentAddress': {
      const addr = profile.permanentAddress || {};
      return [
        addr.line1,
        addr.division,
        addr.district,
        addr.upazila,
        addr.postcode,
      ]
        .filter((p): p is string => typeof p === 'string')
        .join(' - ');
    }
    case 'division':
      return 'Division';
    case 'district':
      return 'District';
    case 'upazila':
      return 'Upazila';
    case 'postcode':
      return 'Postcode';
    case 'exam':
      return 'Exam';
    case 'result':
      return 'Result';
    case 'year':
      return 'Passing Year';
    case 'organization':
      return 'Organization';
    case 'title':
      return 'Title';
    case 'from':
      return 'From';
    case 'to':
      return 'To';
    case 'responsibilities':
      return 'Responsibilities';
    case 'reference':
      return 'Reference';
    default:
      return String(canonical);
    }
  }

function getValue(
  canonical: CanonicalField,
  profile: ProfileData,
): string {
  switch (canonical) {
    case 'fullName':
      return profile.fullName || '';
    case 'nameBn':
      return profile.nameBn || '';
    case 'nameEn':
      return profile.nameEn || '';
    case 'dateOfBirth':
      return profile.dateOfBirth || '';
    case 'gender':
      return profile.gender || '';
    case 'nationality':
      return profile.nationality || '';
    case 'email':
      return profile.email || '';
    case 'mobile':
      return profile.mobile || '';
    case 'presentAddress': {
      const addr = profile.presentAddress || {};
      return [
        addr.line1,
        addr.division,
        addr.district,
        addr.upazila,
        addr.postcode,
      ]
        .filter((p): p is string => typeof p === 'string')
        .join(', ');
    }
    case 'permanentAddress': {
      const addr = profile.permanentAddress || {};
      return [
        addr.line1,
        addr.division,
        addr.district,
        addr.upazila,
        addr.postcode,
      ]
        .filter((p): p is string => typeof p === 'string')
        .join(', ');
    }
    case 'division':
      return profile.division || '';
    case 'district':
      return profile.district || '';
    case 'upazila':
      return profile.upazila || '';
    case 'postcode':
      return profile.postcode || '';
    case 'exam':
      return profile.exam || '';
    case 'result':
      return profile.result || '';
    case 'year':
      return profile.year || '';
    case 'organization':
      return profile.organization || '';
    case 'title':
      return profile.title || '';
    case 'from':
      return profile.from || '';
    case 'to':
      return profile.to || '';
    case 'responsibilities':
      return profile.responsibilities || '';
    case 'reference':
      return profile.reference || '';
    default:
      return String(profile[canonical] || '');
  }
}

/** Generate a fill plan from a match result and profile data */
export function generateFillPlan(
  result: MatchResult,
  profile: ProfileData,
): FillPlan {
  const plan: FillPlanEntry[] = [];

  for (const candidate of result.candidates) {
    const classification = classifyStatus(candidate.confidence, candidate.canonical);
    const canonical = candidate.canonical as CanonicalField;
    const label = getLabel(canonical, profile);
    const value = getValue(canonical, profile);

    plan.push({
      canonical,
      label,
      value,
      status: classification.status,
      reason: classification.reason,
      mask: classification.mask,
    });
  }

  return plan as FillPlan;
}

export function determineFillAction(plan: FillPlan): 'auto-fill' | 'preview' | 'skip' {
  const confirmed = plan.filter((entry) => entry.status === 'Confirmed');
  const skipped = plan.filter((entry) => entry.status === 'Skipped');

  if (skipped.length === plan.length) return 'skip';

  if (confirmed.length === plan.length) return 'auto-fill';

  return 'preview';
}

/** Get entries that require user confirmation (Needs review) */
export function getNeedsReviewEntries(plan: FillPlan): ReadonlyArray<FillPlanEntry> {
  return plan.filter((entry) => entry.status === 'Needs review');
}

/** Get entries that can be auto-filled (Confirmed) */
export function getConfirmedEntries(plan: FillPlan): ReadonlyArray<FillPlanEntry> {
  return plan.filter((entry) => entry.status === 'Confirmed');
}

/** Check if all fields are confirmed (no review needed) */
export function allConfirmed(plan: FillPlan): boolean {
  return plan.every((entry) => entry.status === 'Confirmed');
}

/** Check if there are any fields needing review */
export function hasNeedsReview(plan: FillPlan): boolean {
  return plan.some((entry) => entry.status === 'Needs review');
}