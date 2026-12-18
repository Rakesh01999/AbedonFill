import { aliasDictionary, normalizeLabel } from './alias-dictionary';
import { isHardSkipField } from '@/autofill/field-policy';
import type { FieldDescriptor } from '@/autofill/detection/inspector';

export type MatchSource =
  | 'label'
  | 'name'
  | 'id'
  | 'placeholder'
  | 'autocomplete'
  | 'title'
  | 'option'
  | 'type'
  | 'custom'
  | 'user'
  | 'unknown';

export interface MatchCandidate {
  canonical: string;
  alias: string;
  confidence: number;
  source: MatchSource;
}

export interface MatchResult {
  fieldDescriptor: FieldDescriptor;
  /** Best candidate for this field (at most one). */
  candidates: ReadonlyArray<MatchCandidate>;
  /** Other plausible mappings, kept for transparency in the UI. */
  alternatives: ReadonlyArray<MatchCandidate>;
  ambiguous: boolean;
}

interface Signal {
  text: string;
  source: MatchSource;
  weight: number;
}

/** Turns attribute names like `ctl00$txtFirstName` into readable words. */
export function humanizeFieldName(raw: string): string {
  let text = raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  // Split letter/digit boundaries so "04fullname" becomes "04 fullname"
  // before the numeric prefix is dropped.
  text = text.replace(/([A-Za-z])(\d)/g, '$1 $2').replace(/(\d)([A-Za-z])/g, '$1 $2');
  text = text.replace(/[_\-.:$[\]{}#]+/g, ' ');
  text = text.replace(/\b(ctl\d+|maincontent|contentplaceholder|field|input|txt|ddl|rb|chk|control|form)\b/gi, ' ');
  text = text.replace(/\b\d+\b/g, ' ');
  // Common legacy abbreviations.
  text = text
    .replace(/\badr\b/gi, 'address')
    .replace(/\b(phon|phn)\b/gi, 'phone')
    .replace(/\bfrst\b/gi, 'first')
    .replace(/\bmiddl\b/gi, 'middle')
    .replace(/\blst\b/gi, 'last');
  return text.replace(/\s+/g, ' ').trim();
}

const AUTOCOMPLETE_SIGNALS: Record<string, string> = {
  name: 'full name',
  'given-name': 'first name',
  'additional-name': 'middle name',
  'family-name': 'last name',
  email: 'email',
  tel: 'phone',
  'tel-national': 'phone',
  bday: 'date of birth',
  'bday-day': 'date of birth',
  'bday-month': 'date of birth',
  'bday-year': 'date of birth',
  'street-address': 'address',
  'address-line1': 'address',
  'address-line2': 'address',
  'address-level1': 'division',
  'address-level2': 'district',
  'address-level3': 'upazila',
  'postal-code': 'postcode',
  'country-name': 'country',
  organization: 'organization',
  'organization-title': 'title',
  sex: 'gender',
  url: 'website',
};

function optionText(field: FieldDescriptor): string {
  if (!Array.isArray(field.options)) return '';
  return field.options
    .map((option) => (option && typeof option === 'object' ? option.label || option.value : String(option)))
    .join(' ');
}

function collectSignals(field: FieldDescriptor): Signal[] {
  const signals: Signal[] = [];
  if (field.label) signals.push({ text: field.label, source: 'label', weight: 1 });
  if (field.autocomplete) {
    const token = field.autocomplete.toLowerCase().trim();
    const mapped = AUTOCOMPLETE_SIGNALS[token] || humanizeFieldName(token);
    if (mapped) signals.push({ text: mapped, source: 'autocomplete', weight: 1 });
  }
  if (field.placeholder) signals.push({ text: field.placeholder, source: 'placeholder', weight: 0.8 });
  if (field.name) {
    const humanized = humanizeFieldName(field.name);
    if (humanized) signals.push({ text: humanized, source: 'name', weight: 0.85 });
  }
  if (field.domId) {
    const humanized = humanizeFieldName(field.domId);
    if (humanized) signals.push({ text: humanized, source: 'id', weight: 0.7 });
  }
  if (field.type === 'select' || field.type === 'radio') {
    const options = optionText(field);
    if (options) signals.push({ text: options, source: 'option', weight: 0.35 });
  }
  return signals;
}

const GENERIC_TOKENS = new Set([
  'name', 'id', 'no', 'number', 'date', 'year', 'from', 'to', 'title', 'result', 'group', 'code',
]);

/**
 * Scores how well a dictionary alias matches one signal.
 * Exact matches win; whole-phrase containment and token overlap are weaker.
 */
export function scoreAliasMatch(signal: string, alias: string): number {
  const s = normalizeLabel(signal);
  const a = normalizeLabel(alias);
  if (!s || !a || a.length < 2) return 0;

  if (s === a) {
    // Bare generic words are weaker than specific aliases.
    return ['name', 'title'].includes(a) ? 0.85 : 1;
  }

  const aliasTokens = a.split(/\s+/).filter(Boolean);
  const signalTokens = new Set(s.split(/\s+/).filter(Boolean));
  const genericAlias = aliasTokens.length === 1 && GENERIC_TOKENS.has(a);
  const genericSignal = signalTokens.size === 1 && GENERIC_TOKENS.has(s);

  const phraseInSignal = new RegExp(`(^|\\s)${escapeRegExp(a)}(\\s|$)`).test(s);
  // "mobile" is part of "mobile phone", but a bare generic word like "name"
  // must not be treated as part of "father name" / "last name".
  const signalInAlias =
    !genericSignal &&
    s.length >= 4 &&
    new RegExp(`(^|\\s)${escapeRegExp(s)}(\\s|$)`).test(a);
  if (phraseInSignal || signalInAlias) {
    const ratio = Math.min(s.length, a.length) / Math.max(s.length, a.length);
    const genericPenalty = genericAlias && a.length <= 4 ? 0.8 : 1;
    return (0.72 + 0.18 * ratio) * genericPenalty;
  }

  const overlap = aliasTokens.filter((token) => signalTokens.has(token)).length;
  if (overlap > 0 && !genericSignal) {
    const jaccard = overlap / (signalTokens.size + aliasTokens.length - overlap);
    if (jaccard >= 0.5) return 0.5 + 0.3 * jaccard;
  }
  return 0;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Type/context adjustments that prevent obvious mismatches. */
function adjustConfidence(candidate: MatchCandidate, field: FieldDescriptor): number {
  let value = candidate.confidence;
  const type = (field.type || '').toLowerCase();
  const autocomplete = (field.autocomplete || '').toLowerCase();
  const label = normalizeLabel(field.label);

  if (type === 'email' || autocomplete === 'email') {
    value += candidate.canonical === 'email' ? 0.25 : -0.35;
  }
  if (type === 'tel') {
    value += ['mobile', 'alternatePhone'].includes(candidate.canonical) ? 0.2 : -0.15;
  }
  if (type === 'date' || /bday|birth/.test(autocomplete)) {
    value += candidate.canonical === 'dateOfBirth' ? 0.25 : -0.3;
  }
  if (type === 'url') value = 0;
  if (type === 'checkbox') value -= 0.25;
  if (type === 'radio' || type === 'select') {
    const options = optionText(field).toLowerCase();
    if (/male|female|other/.test(options) && candidate.canonical === 'gender') value += 0.35;
  }
  if (/birth/.test(label) && candidate.canonical === 'dateOfBirth') value += 0.2;
  if (/father|mother|spouse|guardian/.test(label) && /name/.test(candidate.canonical.toLowerCase())) value += 0.15;

  // A generic "address" signal must not win over a more specific sub-field
  // such as city/state/zip when the same row contains both.
  const combined = `${label} ${humanizeFieldName(field.name || '')}`;
  if (['presentAddress', 'permanentAddress'].includes(candidate.canonical) && /(city|state|zip|postal|country|phone|email)/.test(combined)) {
    value -= 0.25;
  }
  if (candidate.canonical === 'district' && /city/.test(combined)) value += 0.1;
  if (candidate.canonical === 'division' && /state/.test(combined)) value += 0.1;

  return Math.max(0, Math.min(1, value));
}

function hasHonorificOptions(field: FieldDescriptor): boolean {
  if (!Array.isArray(field.options)) return false;
  return field.options.some((option) => {
    const text = option && typeof option === 'object' ? option.label || option.value : String(option);
    return /^(mr|mrs|ms|miss|dr|prof)\.?$/i.test((text || '').trim());
  });
}

const BANGLA_VARIANTS: Record<string, string> = {
  fullName: 'nameBn',
  name: 'nameBn',
  fatherName: 'fatherBn',
  motherName: 'motherBn',
};

/** Prefer Bangla profile variants when the row itself is Bangla-labelled. */
function applyLanguageContext(candidates: MatchCandidate[], field: FieldDescriptor): MatchCandidate[] {
  const text = normalizeLabel(
    [field.label, field.name, field.domId, field.placeholder].filter(Boolean).join(' '),
  );
  const bangla = /bangla|bengali|বাংলা|বাংলায়|[\u0980-\u09FF]/.test(text);
  if (!bangla) return candidates;
  return candidates.map((candidate) => {
    const variant = BANGLA_VARIANTS[candidate.canonical];
    return variant
      ? { ...candidate, canonical: variant, confidence: Math.max(candidate.confidence, 0.85) }
      : candidate;
  });
}

function typeHintCandidates(field: FieldDescriptor): MatchCandidate[] {
  const hints: MatchCandidate[] = [];
  if (field.type === 'email') {
    hints.push({ canonical: 'email', alias: '<input type="email">', confidence: 0.75, source: 'type' });
  }
  if (field.type === 'tel') {
    hints.push({ canonical: 'mobile', alias: '<input type="tel">', confidence: 0.7, source: 'type' });
  }
  if (field.type === 'date') {
    hints.push({ canonical: 'dateOfBirth', alias: '<input type="date">', confidence: 0.6, source: 'type' });
  }
  return hints;
}

const ADDRESS_SUBFIELDS: Array<[RegExp, string]> = [
  [/care\s*of|guardian/, 'CareOf'],
  [/village|town|road|house|street|\bline\b|para\b|area\b/, 'Line'],
  [/district|zilla/, 'District'],
  [/upazila|thana|p\.?\s*s\.?/, 'Upazila'],
  [/post\s*office/, 'Post'],
  [/post\s*code|postcode|\bzip\b/, 'Postcode'],
  [/division/, 'Division'],
];

/**
 * Address blocks repeat the same sub-labels under "Present" and "Permanent".
 * A flat alias such as "District" would always resolve to the present address,
 * so the surrounding name/label context decides which segment is meant.
 */
function addressContextCandidates(field: FieldDescriptor): MatchCandidate[] {
  if (['checkbox', 'radio', 'file', 'password', 'hidden', 'submit', 'button'].includes(field.type)) return [];
  const text = normalizeLabel([field.label, field.name, field.domId, field.placeholder].filter(Boolean).join(' '));
  if (!text) return [];
  if (/email|e-mail|web\s*address|url|\bip\b|phone|mobile/.test(text)) return [];
  const addressLike = /address|village|town|road|house|care of|district|upazila|thana|post|zip|division|present|permanent/.test(text);
  if (!addressLike) return [];

  const prefix = /permanent/.test(text) ? 'permanent' : 'present';
  const explicitSegment = /present|permanent/.test(text);
  const found = ADDRESS_SUBFIELDS.find(([pattern]) => pattern.test(text));
  if (found) {
    // Without an explicit Present/Permanent marker, keep the neutral canonical
    // (e.g. "Division" -> division instead of presentDivision).
    const generic: Record<string, string> = {
      CareOf: 'careOf', Line: 'presentLine', District: 'district', Upazila: 'upazila',
      Post: 'post', Postcode: 'postcode', Division: 'division',
    };
    const canonical = explicitSegment ? `${prefix}${found[1]}` : generic[found[1]] || `${prefix}${found[1]}`;
    return [{ canonical, alias: found[1], confidence: 0.97, source: 'label' }];
  }
  if (/address/.test(text)) {
    return [{ canonical: `${prefix}Address`, alias: 'address', confidence: 0.8, source: 'label' }];
  }
  return [];
}

export function matchField(field: FieldDescriptor): MatchResult {
  const empty: MatchResult = {
    fieldDescriptor: field,
    candidates: [],
    alternatives: [],
    ambiguous: false,
  };
  if (isHardSkipField(field) || hasHonorificOptions(field)) return empty;

  const best = new Map<string, MatchCandidate>();
  for (const signal of collectSignals(field)) {
    for (const entry of aliasDictionary.entries) {
      const score = scoreAliasMatch(signal.text, entry.alias);
      if (score <= 0) continue;
      const confidence = Math.min(1, signal.weight * score);
      const existing = best.get(entry.canonical);
      if (!existing || confidence > existing.confidence) {
        best.set(entry.canonical, {
          canonical: entry.canonical,
          alias: entry.alias,
          confidence,
          source: signal.source,
        });
      }
    }
  }

  const baseCandidates = Array.from(best.values())
    .map((candidate) => ({ ...candidate, confidence: adjustConfidence(candidate, field) }))
    .filter((candidate) => candidate.confidence >= 0.35);

  // A Bangla-labelled row should prefer the Bangla profile variant
  // (fatherBn/nameBn/...) over its English counterpart.
  const localized = applyLanguageContext(baseCandidates, field);

  // Type hints only fill gaps; a real label/name match always wins.
  for (const hint of typeHintCandidates(field)) {
    if (!localized.some((candidate) => candidate.canonical === hint.canonical)) {
      localized.push({ ...hint, confidence: adjustConfidence(hint, field) });
    }
  }

  // Context-aware address mapping outranks the flat "District"/"Post code"
  // aliases because it knows whether the row belongs to Present or Permanent.
  const addressHints = addressContextCandidates(field);
  if (addressHints.length > 0) {
    const hinted = new Set(addressHints.map((hint) => hint.canonical));
    const genericAddress = new Set([
      'careOf', 'post', 'postcode', 'district', 'upazila', 'division',
      'presentAddress', 'permanentAddress',
    ]);
    for (let i = localized.length - 1; i >= 0; i--) {
      if (genericAddress.has(localized[i].canonical) && !hinted.has(localized[i].canonical)) {
        localized.splice(i, 1);
      }
    }
    for (const hint of addressHints) {
      const existing = localized.findIndex((candidate) => candidate.canonical === hint.canonical);
      if (existing >= 0) localized[existing] = hint;
      else localized.push(hint);
    }
  }

  // De-duplicate after language mapping and sort by confidence.
  const unique = new Map<string, MatchCandidate>();
  for (const candidate of localized) {
    const existing = unique.get(candidate.canonical);
    if (!existing || candidate.confidence > existing.confidence) unique.set(candidate.canonical, candidate);
  }
  const ranked = Array.from(unique.values()).sort((a, b) => b.confidence - a.confidence);

  if (ranked.length === 0) return empty;
  const [top, ...rest] = ranked;
  return {
    fieldDescriptor: field,
    candidates: [top],
    alternatives: rest.slice(0, 4),
    ambiguous: rest.some((candidate) => top.confidence - candidate.confidence < 0.1),
  };
}

export function matchAllFields(
  descriptors: ReadonlyArray<FieldDescriptor>,
): ReadonlyArray<MatchResult> {
  return descriptors.map((descriptor) => matchField(descriptor));
}
