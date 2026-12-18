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

/** Finds the option that best represents the profile value. */
export function findMatchingOption(
  value: string,
  options: ReadonlyArray<{ value: string; label: string }>,
): { value: string; label: string } | null {
  const wanted = normalizeOptionText(value);
  if (!wanted) return null;
  const exact = options.find((option) => option.value === value || option.label === value);
  if (exact) return exact;
  const normalized = options.find(
    (option) => normalizeOptionText(option.value) === wanted || normalizeOptionText(option.label) === wanted,
  );
  if (normalized) return normalized;
  return (
    options.find((option) => {
      const label = normalizeOptionText(option.label);
      const optionValue = normalizeOptionText(option.value);
      return (
        (label.length >= 3 && (label.includes(wanted) || wanted.includes(label))) ||
        (optionValue.length >= 3 && (optionValue.includes(wanted) || wanted.includes(optionValue)))
      );
    }) || null
  );
}

/** Normalizes a date to the YYYY-MM-DD value used by <input type="date">. */
export function normalizeDateForInput(raw: string): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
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
