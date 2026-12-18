/**
 * Typed Autofill result used by the popup tracking UI.
 *
 * Built once from the existing pipeline outputs (fill plan, inspection
 * metadata and writer outcome) so the UI never re-runs autofill and never
 * derives success from the matched count alone. Only labels and statuses are
 * kept here - no applicant values.
 */

export type AutofillFieldStatus = 'filled' | 'skipped' | 'unmatched' | 'failed' | 'excluded';

export interface AutofillFieldResult {
  id: string;
  /** Label of the control on the page (or a type fallback). */
  label: string;
  fieldType: string;
  status: AutofillFieldStatus;
  /** Profile field key the control was matched to. */
  canonical?: string;
  /** Human-readable profile field label from the fill plan. */
  profileField?: string;
  reasonCode?: string;
  reason?: string;
  frameId?: number;
}

export interface AutofillReport {
  detected: number;
  matched: number;
  filled: number;
  skipped: number;
  failed: number;
  unmatched: number;
  excluded: number;
  fields: AutofillFieldResult[];
  completedAt: number;
}

export interface PlanMetadataLike {
  detectedCount?: number;
  matchedCount?: number;
  unmatchedCount?: number;
  excludedCount?: number;
  unmatchedFields?: any[];
  excludedFields?: Array<{ label: string; type: string; reason?: string }>;
}

export interface FillExecutionLike {
  filled?: number;
  failed?: number;
  failures?: Array<{ id: string; reason: string; frameId?: number }>;
  frameErrors?: Array<{ frameId: number; message: string }>;
}

export interface FillPlanEntryLike {
  status: string;
  canonical?: string;
  label?: string;
  reason?: string;
  reasonCode?: string;
  descriptor?: {
    id?: string;
    label?: string;
    name?: string | null;
    placeholder?: string | null;
    type?: string;
    frameId?: number;
  };
}

/** Writer failures that are policy decisions, not errors. */
const POLICY_SKIP_REASONS = new Set([
  'already-filled',
  'no-matching-option',
  'no-matching-radio',
  'unsupported-field',
  'disabled',
  'readonly',
  'unsupported-element',
  'empty-value',
]);

function fieldLabel(descriptor: FillPlanEntryLike['descriptor'] | undefined, fallback?: string): string {
  if (!descriptor) return fallback || 'Field';
  return (
    descriptor.label ||
    descriptor.placeholder ||
    descriptor.name ||
    descriptor.type ||
    fallback ||
    'Field'
  );
}

/**
 * Combines plan + metadata + writer outcome into one per-field report.
 * Filled is derived from actual write outcomes, never from the matched count.
 */
export function buildAutofillReport(
  plan: ReadonlyArray<FillPlanEntryLike>,
  metadata: PlanMetadataLike,
  execution: FillExecutionLike,
): AutofillReport {
  const failureKey = (frameId: number | undefined, id: string) => `${frameId ?? 0}:${id}`;
  const failureById = new Map(
    (execution.failures || []).map((failure) => [failureKey(failure.frameId, failure.id), failure]),
  );
  const failedFrames = new Set((execution.frameErrors || []).map((error) => error.frameId));
  const fields: AutofillFieldResult[] = [];

  for (const entry of plan) {
    const descriptor = entry.descriptor;
    const base: Omit<AutofillFieldResult, 'status'> = {
      id: descriptor?.id || entry.canonical || 'field',
      label: fieldLabel(descriptor, entry.label),
      fieldType: descriptor?.type || 'text',
      canonical: entry.canonical,
      profileField: entry.label,
      frameId: descriptor?.frameId,
    };

    if (entry.status === 'Confirmed') {
      const failure = descriptor?.id
        ? failureById.get(failureKey(descriptor.frameId, descriptor.id))
        : undefined;
      if (failure) {
        const policySkip = POLICY_SKIP_REASONS.has(failure.reason);
        fields.push({
          ...base,
          status: policySkip ? 'skipped' : 'failed',
          reasonCode: failure.reason,
        });
      } else if (descriptor?.frameId !== undefined && failedFrames.has(descriptor.frameId)) {
        fields.push({ ...base, status: 'failed', reasonCode: 'frame-error' });
      } else {
        fields.push({ ...base, status: 'filled' });
      }
      continue;
    }

    fields.push({
      ...base,
      status: 'skipped',
      reasonCode: entry.reasonCode || (entry.status === 'Needs review' ? 'review' : 'skipped'),
      reason: entry.reason,
    });
  }

  for (const field of metadata.unmatchedFields || []) {
    fields.push({
      id: field.id || 'unmatched',
      label: fieldLabel(field),
      fieldType: field.type || 'text',
      status: 'unmatched',
      reasonCode: 'unmatched',
      frameId: field.frameId,
    });
  }

  for (const field of metadata.excludedFields || []) {
    fields.push({
      id: `excluded:${field.label}:${field.type}`,
      label: field.label || field.type,
      fieldType: field.type || 'text',
      status: 'excluded',
      reasonCode: field.reason || 'unsupported',
    });
  }

  const count = (status: AutofillFieldStatus) => fields.filter((field) => field.status === status).length;
  const unmatched = count('unmatched');
  const excluded = count('excluded');

  return {
    // Every detected field is represented exactly once in `fields`, so this
    // reconciles the summary with the detailed groups by construction.
    detected: fields.length,
    // One plan entry per matched field after the service worker's fallback.
    matched: plan.length,
    filled: count('filled'),
    skipped: count('skipped'),
    failed: count('failed'),
    unmatched,
    excluded,
    fields,
    completedAt: Date.now(),
  };
}

/** Combines reports from the one-click pass and its bounded dynamic passes. */
export function mergeAutofillReports(reports: ReadonlyArray<AutofillReport>): AutofillReport {
  const fields = reports.flatMap((report) => report.fields);
  const count = (status: AutofillFieldStatus) => fields.filter((field) => field.status === status).length;
  const filled = count('filled');
  const skipped = count('skipped');
  const failed = count('failed');
  return {
    detected: fields.length,
    matched: filled + skipped + failed,
    filled,
    skipped,
    failed,
    unmatched: count('unmatched'),
    excluded: count('excluded'),
    fields,
    completedAt: Date.now(),
  };
}
