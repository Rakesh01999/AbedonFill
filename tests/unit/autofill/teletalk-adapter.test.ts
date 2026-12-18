import { describe, expect, it } from 'vitest';
import { TeletalkAdapter } from '@/autofill/adapters/teletalk/teletalk.adapter';
import { normalizeValueForField } from '@/autofill/engine/fill-plan';
import type { FieldDescriptor } from '@/autofill/detection/inspector';

const field = (overrides: Partial<FieldDescriptor>): FieldDescriptor => ({
  id: 'test',
  label: '',
  name: null,
  domId: null,
  placeholder: null,
  type: 'text',
  required: false,
  disabled: false,
  readonly: false,
  options: null,
  ...overrides,
});

const candidate = { canonical: '', alias: '', confidence: 0, source: 'unknown' as const };

describe('Teletalk adapter', () => {
  const adapter = new TeletalkAdapter();

  it('maps exact Teletalk names even without a generic match', () => {
    const result = adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'present_district', type: 'select' }));
    expect(result.canonical).toBe('presentDistrict');
    expect(result.confidence).toBeGreaterThanOrEqual(0.98);
  });

  it('maps NID/BReg/Passport gates to boolean fields', () => {
    expect(adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'nid', type: 'select' })).canonical).toBe('hasNid');
    expect(adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'breg', type: 'select' })).canonical).toBe('hasBirthRegNo');
    expect(adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'passport', type: 'select' })).canonical).toBe('hasPassport');
  });

  it('maps indexed job rows to repeated experience fields', () => {
    expect(adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'job[1][organization]' })).canonical).toBe('organization');
    expect(adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'job[1][job_start_date]', type: 'date' })).canonical).toBe('from');
    expect(adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'job[1][job_end_date]', type: 'date' })).canonical).toBe('to');
    expect(adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'job[1][designation]' })).canonical).toBe('title');
    expect(adapter.enhanceMatchCandidate(candidate, {}, field({ name: 'job[1][currently_working]', type: 'checkbox' })).canonical).toBe('currentlyWorking');
  });

  it('normalizes SSC/HSC GPA to the out-of-5 scale', () => {
    const descriptor = field({
      name: 'ssc_result_type',
      type: 'select',
      options: [
        { value: '4', label: 'GPA(out of 4)' },
        { value: '5', label: 'GPA(out of 5)' },
      ],
    });
    expect(adapter.normalizeFillValue?.(descriptor, 'sscResultType', 'GPA')).toBe('5');
  });

  it('normalizes graduation CGPA to the out-of-4 scale', () => {
    const descriptor = field({
      name: 'gra_result_type',
      type: 'select',
      options: [
        { value: '4', label: 'CGPA(out of 4)' },
        { value: '5', label: 'CGPA(out of 5)' },
      ],
    });
    expect(adapter.normalizeFillValue?.(descriptor, 'graResultType', 'CGPA')).toBe('4');
  });
});

describe('fill value normalization', () => {
  it('converts +880 mobile numbers for 11-digit Bangladeshi inputs', () => {
    expect(normalizeValueForField('+8801700000000', field({ type: 'tel', maxLength: 11 }))).toBe('01700000000');
  });

  it('keeps international format when the field is long enough', () => {
    expect(normalizeValueForField('+8801700000000', field({ type: 'tel', maxLength: 20 }))).toBe('+8801700000000');
  });

  it('maps a general quota to the Not Applicable option', () => {
    const descriptor = field({
      label: 'Quota',
      type: 'select',
      options: [
        { value: '1', label: 'Child of Freedom Fighter' },
        { value: '8', label: 'Not Applicable' },
      ],
    });
    expect(normalizeValueForField('General', descriptor)).toBe('8');
  });

  it('maps a non-departmental status to Not Applicable', () => {
    const descriptor = field({
      label: 'Departmental Status',
      type: 'select',
      options: [
        { value: '1', label: 'Govt. Employee' },
        { value: '5', label: 'Not Applicable' },
      ],
    });
    expect(normalizeValueForField('No', descriptor)).toBe('5');
  });
});
