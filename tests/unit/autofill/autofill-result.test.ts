import { describe, expect, it } from 'vitest';
import { buildAutofillReport } from '@/shared/autofill-result';

const descriptor = (id: string, label: string, frameId = 0) => ({
  id, label, type: 'text', frameId, name: null, placeholder: null,
});

describe('buildAutofillReport', () => {
  it('distinguishes filled, skipped, failed, unmatched and excluded fields', () => {
    const plan = [
      { status: 'Confirmed', canonical: 'email', label: 'Email', descriptor: descriptor('a', 'Email') },
      { status: 'Confirmed', canonical: 'mobile', label: 'Mobile', descriptor: descriptor('b', 'Phone') },
      { status: 'Needs review', canonical: 'fullName', label: 'Full Name', reasonCode: 'medium-confidence', descriptor: descriptor('c', 'Name') },
      { status: 'Skipped', canonical: 'spouseName', label: 'Spouse Name', reasonCode: 'no-profile-value', descriptor: descriptor('d', 'Spouse') },
      { status: 'Confirmed', canonical: 'district', label: 'District', descriptor: descriptor('e', 'District', 2) },
    ];
    const metadata = {
      detectedCount: 7,
      matchedCount: 5,
      unmatchedCount: 1,
      excludedCount: 1,
      unmatchedFields: [descriptor('u', 'Unknown widget')],
      excludedFields: [{ label: 'Password', type: 'password', reason: 'unsupported' }],
    };
    const execution = {
      filled: 1,
      failed: 1,
      failures: [{ id: 'b', reason: 'already-filled' }],
      frameErrors: [{ frameId: 2, message: 'frame gone' }],
    };

    const report = buildAutofillReport(plan, metadata, execution);
    expect(report.detected).toBe(7);
    expect(report.matched).toBe(5);
    expect(report.filled).toBe(1);
    expect(report.skipped).toBe(3);
    expect(report.failed).toBe(1);
    expect(report.unmatched).toBe(1);
    expect(report.excluded).toBe(1);
    expect(report.filled + report.skipped + report.failed).toBe(report.matched);
    expect(report.matched + report.unmatched + report.excluded).toBe(report.detected);

    const byLabel = Object.fromEntries(report.fields.map((field) => [field.label, field]));
    expect(byLabel.Email.status).toBe('filled');
    expect(byLabel.Phone.status).toBe('skipped');
    expect(byLabel.Phone.reasonCode).toBe('already-filled');
    expect(byLabel.Name.status).toBe('skipped');
    expect(byLabel.Spouse.status).toBe('skipped');
    expect(byLabel.District.status).toBe('failed');
    expect(byLabel.District.reasonCode).toBe('frame-error');
    expect(byLabel['Unknown widget'].status).toBe('unmatched');
    expect(byLabel.Password.status).toBe('excluded');
  });

  it('never derives filled from the matched count', () => {
    const plan = [
      { status: 'Needs review', canonical: 'fullName', label: 'Full Name', descriptor: descriptor('x', 'Name') },
    ];
    const report = buildAutofillReport(plan, { detectedCount: 1, matchedCount: 1 }, {});
    expect(report.matched).toBe(1);
    expect(report.filled).toBe(0);
    expect(report.skipped).toBe(1);
  });

  it('keys failures by frame so duplicate field ids do not cross-contaminate', () => {
    const plan = [
      { status: 'Confirmed', canonical: 'email', label: 'Email', descriptor: descriptor('dup', 'Email', 0) },
      { status: 'Confirmed', canonical: 'mobile', label: 'Phone', descriptor: descriptor('dup', 'Phone', 1) },
      { status: 'Confirmed', canonical: 'district', label: 'District', descriptor: descriptor('dup', 'District', 2) },
    ];
    const execution = {
      failures: [
        { id: 'dup', reason: 'invalid-value', frameId: 1 },
        { id: 'dup', reason: 'write-error', frameId: 2 },
      ],
      // Frame 2 also errored: the explicit field failure must win, not double-count.
      frameErrors: [{ frameId: 2, message: 'frame gone' }],
    };
    const report = buildAutofillReport(plan, { detectedCount: 3, matchedCount: 3 }, execution);
    const byLabel = Object.fromEntries(report.fields.map((field) => [field.label, field]));
    expect(byLabel.Email.status).toBe('filled');
    expect(byLabel.Phone.status).toBe('failed');
    expect(byLabel.Phone.reasonCode).toBe('invalid-value');
    expect(byLabel.District.status).toBe('failed');
    expect(byLabel.District.reasonCode).toBe('write-error');
    expect(report.filled).toBe(1);
    expect(report.failed).toBe(2);
    expect(report.matched).toBe(3);
  });
});
