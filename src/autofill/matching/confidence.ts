import { MatchCandidate } from './matcher';

const SENSITIVE_FIELDS = new Set([
  'nid',
  'passport',
  'dateofbirth',
  'fullname',
  'namebn',
  'nameen',
  'gender',
  'nationality',
]);

const HIGH_CONFIDENCE_THRESHOLD = 0.8;
const SENSITIVE_CONFIDENCE_THRESHOLD = 0.6;

export interface Classification {
  canonical: string;
  confidence: number;
  status: 'Confirmed' | 'Needs review' | 'Skipped';
  reason?: string;
}

export function classifyCandidate(
  candidate: MatchCandidate,
): Classification {
  const baseConfidence = candidate.confidence;

  let status: 'Confirmed' | 'Needs review' | 'Skipped' = 'Needs review';
  let reason: string | undefined;

  // Check if this is a sensitive field
  const isSensitive = SENSITIVE_FIELDS.has(candidate.canonical.toLowerCase());

  // Determine status based on confidence and sensitivity
  if (isSensitive) {
    status = 'Needs review';
    reason = 'Sensitive field - requires user approval';
  } else if (baseConfidence >= HIGH_CONFIDENCE_THRESHOLD) {
    status = 'Confirmed';
    reason = 'High-confidence match';
  } else if (baseConfidence >= SENSITIVE_CONFIDENCE_THRESHOLD) {
    status = 'Needs review';
    reason = 'Medium confidence - review required';
  } else {
    status = 'Skipped';
    reason = 'Low confidence - field not filled';
  }

  // Hard skips: never auto-fill these without explicit user action
  const hardSkipPatterns = ['password', 'captcha', 'otp', 'payment', 'login', 'verify'];
  if (hardSkipPatterns.some((p) => candidate.canonical.toLowerCase().includes(p))) {
    status = 'Skipped';
    reason = 'Hard skip - ' + (reason || 'field excluded');
  }

  return {
    canonical: candidate.canonical,
    confidence: baseConfidence,
    status,
    reason,
  };
}

export function classifyAllCandidates(
  candidates: ReadonlyArray<MatchCandidate>,
): Classification[] {
  return candidates.map((c) => classifyCandidate(c));
}