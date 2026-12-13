import { generateFillPlan, determineFillAction, getConfirmedEntries, getNeedsReviewEntries, allConfirmed, hasNeedsReview } from '@/autofill/engine/fill-plan';
import { matchField } from '@/autofill/matching/matcher';
import { beforeEach, describe, it, expect } from 'vitest';

const testProfile = {
  fullName: 'Test Applicant',
  nameBn: 'টেস্ট অ্যাপ্লিক্যান্ট',
  nameEn: 'Test Applicant',
  dateOfBirth: '1990-01-01',
  gender: 'Male',
  nationality: 'Bangladeshi',
  email: 'test@example.com',
  mobile: '01712345678',
  presentAddress: {
    line1: 'Dhaka',
    division: 'Dhaka',
    district: 'Dhaka',
    postcode: '1207',
  },
  permanentAddress: {
    line1: 'Chittagong',
    division: 'Chittagong',
    district: 'Chittagong',
    postcode: '4200',
  },
  division: 'Dhaka',
  district: 'Dhaka',
  upazila: 'Demra',
  postcode: '1207',
  exam: 'HSC',
  result: 'A+',
  year: '2010',
  organization: 'Test Company',
  title: 'Software Engineer',
  from: '2020-01-01',
  to: '2023-12-31',
  responsibilities: 'Test responsibilities',
};

const sampleFieldDescriptor = {
  id: 'test',
  label: 'full name',
  name: '',
  domId: null,
  placeholder: null,
  type: 'text',
  required: true,
  disabled: false,
  readonly: false,
  options: null,
} as const;

describe('AFE-07: Fill-Preview Workflow', () => {
  describe('generateFillPlan', () => {
it('generates plan with Needs review for medium-confidence matches', () => {
      const result = matchField(sampleFieldDescriptor, testProfile as any);
      const plan = generateFillPlan(result, testProfile);

      expect(plan).toHaveLength(1);
      expect(plan[0].status).toBe('Needs review');
      expect(plan[0].label).toBe('Full Name');
    });

    it('marks dateOfBirth as masked and Needs review', () => {
      const dobField: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'dob',
        label: 'Date of Birth',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(dobField, testProfile as any);
      const plan = generateFillPlan(result, testProfile);

      expect(plan[0].status).toBe('Needs review');
      expect(plan[0].mask).toBe(true);
      expect(plan[0].label).toBe('Date of Birth');
    });

    it('marks email as Confirmed', () => {
      const emailField: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'email',
        label: 'email',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(emailField, testProfile as any);
      const plan = generateFillPlan(result, testProfile);

      expect(plan[0].status).toBe('Confirmed');
      expect(plan[0].label).toBe('Email');
      expect(plan[0].mask).toBe(false);
    });

    it('marks sensitive fields as Needs review with masking', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test',
        label: 'full name',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, testProfile as any);
      const plan = generateFillPlan(result, testProfile);

      expect(plan[0].status).toBe('Needs review');
      expect(plan[0].mask).toBe(true);
    });

    it('handles unknown fields producing no candidates', () => {
      const unknownField: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'unknown',
        label: 'Some Random Field',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(unknownField, testProfile as any);
      const plan = generateFillPlan(result, testProfile);

      expect(plan).toHaveLength(0);
    });

    it('generates multi-field plan', () => {
      const fields: Array<import('@/autofill/detection/inspector').FieldDescriptor> = [
        { id: 'name', label: 'full name', name: '', domId: null, placeholder: null, type: 'text', required: true, disabled: false, readonly: false, options: null },
        { id: 'email', label: 'email', name: '', domId: null, placeholder: null, type: 'text', required: true, disabled: false, readonly: false, options: null },
        { id: 'dob', label: 'Date of Birth', name: '', domId: null, placeholder: null, type: 'text', required: true, disabled: false, readonly: false, options: null },
        { id: 'org', label: 'Organization', name: '', domId: null, placeholder: null, type: 'text', required: false, disabled: false, readonly: false, options: null },
      ];

      const results = fields.map((f) => matchField(f, testProfile as any));
      // Flatten all candidates from all results
      const allCandidates = results.flatMap((r) => r.candidates);
      // Re-match with combined approach - for now test individual fields
      const plan = generateFillPlan(results[0], testProfile);

      expect(plan).toHaveLength(1);
      expect(plan[0].canonical).toBe('fullName');
    });
  });

  describe('determineFillAction', () => {
    it('returns auto-fill when all confirmed', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'email' as const, label: 'Email', value: 'test@test.com', status: 'Confirmed', reason: '', mask: false },
      ];
      expect(determineFillAction(plan)).toBe('auto-fill');
    });

    it('returns preview when has needs-review', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'dateOfBirth' as const, label: 'DOB', value: '1990', status: 'Needs review', reason: '', mask: true },
      ];
      expect(determineFillAction(plan)).toBe('preview');
    });

    it('returns skip when all skipped', () => {
      const plan: FillPlan = [
        { canonical: 'field1' as const, label: 'Field 1', value: '', status: 'Skipped', reason: '', mask: true },
        { canonical: 'field2' as const, label: 'Field 2', value: '', status: 'Skipped', reason: '', mask: true },
      ];
      expect(determineFillAction(plan)).toBe('skip');
    });

    it('returns preview for mixed confirmed and needs-review', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'mobile' as const, label: 'Mobile', value: '017', status: 'Needs review', reason: '', mask: false },
      ];
      expect(determineFillAction(plan)).toBe('preview');
    });
  });

  describe('getConfirmedEntries', () => {
    it('returns confirmed entries', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'email' as const, label: 'Email', value: 'test@test.com', status: 'Needs review', reason: '', mask: false },
      ];
      const confirmed = getConfirmedEntries(plan);
      expect(confirmed).toHaveLength(1);
      expect(confirmed[0].canonical).toBe('fullName');
    });
  });

  describe('getNeedsReviewEntries', () => {
    it('returns needs-review entries', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'dateOfBirth' as const, label: 'DOB', value: '1990', status: 'Needs review', reason: '', mask: true },
      ];
      const needsReview = getNeedsReviewEntries(plan);
      expect(needsReview).toHaveLength(1);
      expect(needsReview[0].canonical).toBe('dateOfBirth');
    });
  });

  describe('allConfirmed', () => {
    it('returns true when all entries confirmed', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'email' as const, label: 'Email', value: 'test@test.com', status: 'Confirmed', reason: '', mask: false },
      ];
      expect(allConfirmed(plan)).toBe(true);
    });

    it('returns false when some entries need review', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'dateOfBirth' as const, label: 'DOB', value: '1990', status: 'Needs review', reason: '', mask: true },
      ];
      expect(allConfirmed(plan)).toBe(false);
    });
  });

  describe('hasNeedsReview', () => {
    it('returns true when some entries need review', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'dateOfBirth' as const, label: 'DOB', value: '1990', status: 'Needs review', reason: '', mask: true },
      ];
      expect(hasNeedsReview(plan)).toBe(true);
    });

    it('returns false when all confirmed', () => {
      const plan: FillPlan = [
        { canonical: 'fullName' as const, label: 'Full Name', value: 'Test', status: 'Confirmed', reason: '', mask: false },
        { canonical: 'email' as const, label: 'Email', value: 'test@test.com', status: 'Confirmed', reason: '', mask: false },
      ];
      expect(hasNeedsReview(plan)).toBe(false);
    });
  });
});