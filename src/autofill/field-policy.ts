/**
 * Shared field policies used by matching and fill-plan generation.
 * Keeping them in one place prevents the matcher and the writer from
 * disagreeing about what is safe to fill.
 */

import type { FieldDescriptor } from '@/autofill/detection/inspector';

/** Fields whose values must always be reviewed by the user before filling. */
export const SENSITIVE_CANONICALS = new Set([
  'fullname',
  'namebn',
  'nameen',
  'firstname',
  'lastname',
  'dateofbirth',
  'gender',
  'nationality',
  'nid',
  'passport',
  'birthregno',
  'fathername',
  'mothername',
  'spousename',
]);

export function isSensitiveCanonical(canonical: string): boolean {
  return SENSITIVE_CANONICALS.has(canonical.toLowerCase());
}

const HARD_SKIP_TEXT =
  /(captcha|recaptcha|hcaptcha|turnstile|one[-\s]?time\s*(?:password|code)|otp|verification\s*code|security\s*code|cvv|cvc|card\s*(?:number|holder)|credit\s*card|debit\s*card|expiry\s*date|password|passcode)/i;

const HARD_SKIP_TYPES = new Set(['password', 'file', 'hidden', 'submit', 'button', 'reset', 'image']);

/**
 * True when a field must never be autofilled: passwords, CAPTCHA, OTP,
 * payment data, file uploads, hidden/disabled/read-only controls.
 */
export function isHardSkipField(field: FieldDescriptor): boolean {
  if (HARD_SKIP_TYPES.has((field.type || '').toLowerCase())) return true;
  if (field.disabled || field.readonly) return true;
  const haystack = [field.label, field.name, field.placeholder, field.autocomplete]
    .filter(Boolean)
    .join(' ');
  if (HARD_SKIP_TEXT.test(haystack)) return true;
  // Legal/consent checkboxes are not profile data and must never be checked
  // automatically on the user's behalf.
  if (field.type === 'checkbox' && /(agree|terms|consent|declare|certif|true and correct)/i.test(haystack)) {
    return true;
  }
  return false;
}

/** Fields that can never accept a text value from a fill plan. */
export function isWritableFieldType(type: string): boolean {
  return !['file', 'hidden', 'submit', 'button', 'reset', 'image', 'password'].includes(type);
}

export function normalizeOptionText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09FF]+/g, ' ')
    .trim();
}

function compactOptionText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u0980-\u09FF]+/g, '');
}

function weightedTokenSimilarity(a: string, b: string): number {
  const aTokens = a.split(/\s+/).filter(Boolean);
  const bTokens = b.split(/\s+/).filter(Boolean);
  if (!aTokens.length || !bTokens.length) return 0;
  const bSet = new Map(bTokens.map((token) => [token, token.length]));
  let shared = 0;
  for (const token of aTokens) shared += bSet.get(token) || 0;
  const aWeight = aTokens.reduce((sum, token) => sum + token.length, 0);
  const bWeight = bTokens.reduce((sum, token) => sum + token.length, 0);
  return shared / Math.sqrt(aWeight * bWeight || 1);
}

/**
 * Finds the option that best represents the profile value.
 * Never falls back to the first option: a weak match returns null.
 */
export function findMatchingOption(
  value: string,
  options: ReadonlyArray<{ value: string; label: string }>,
): { value: string; label: string } | null {
  const wanted = normalizeOptionText(value);
  const wantedCompact = compactOptionText(value);
  if (!wanted && !wantedCompact) return null;

  let best: { option: { value: string; label: string }; score: number } | null = null;
  for (const option of options) {
    const label = normalizeOptionText(option.label);
    const optionValue = normalizeOptionText(option.value);
    const labelCompact = compactOptionText(option.label);
    const valueCompact = compactOptionText(option.value);
    let score = 0;

    if (option.value === value || option.label === value) score = 100;
    else if (optionValue === wanted || label === wanted) score = 90;
    else if (wantedCompact && (valueCompact === wantedCompact || labelCompact === wantedCompact)) score = 85;
    else {
      const longest = Math.max(label.length, wanted.length) || 1;
      const shortest = Math.min(label.length, wanted.length);
      if (label && wanted && (label.includes(wanted) || wanted.includes(label))) {
        score = 70 + 10 * (shortest / longest);
      } else if (wantedCompact && labelCompact && (labelCompact.includes(wantedCompact) || wantedCompact.includes(labelCompact))) {
        score = 65 + 10 * (Math.min(labelCompact.length, wantedCompact.length) / Math.max(labelCompact.length, wantedCompact.length));
      } else {
        const tokenScore = Math.max(weightedTokenSimilarity(wanted, label), weightedTokenSimilarity(wanted, optionValue));
        score = tokenScore * 50;
      }
    }

    if (score > (best?.score || 0)) best = { option, score };
  }
  return best && best.score >= 30 ? best.option : null;
}

/** Normalizes a date to the YYYY-MM-DD value used by <input type="date">. */
export function normalizeDateForInput(raw: string): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (/^\d{4}-\d{2}$/.test(value)) return `${value}-01`;
  let match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) {
    const [, day, month, year] = match;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  const months: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  match = value.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,})[\s,-]+(\d{4})$/);
  if (match) {
    const month = months[match[2].slice(0, 3).toLowerCase()];
    if (month) return `${match[3]}-${month}-${match[1].padStart(2, '0')}`;
  }
  match = value.match(/^([A-Za-z]{3,})\s+(\d{1,2}),?\s+(\d{4})$/);
  if (match) {
    const month = months[match[1].slice(0, 3).toLowerCase()];
    if (month) return `${match[3]}-${month}-${match[2].padStart(2, '0')}`;
  }
  return null;
}
