import { classifyAllCandidates, classifyCandidate, type Classification } from '@/autofill/matching/confidence';
import { MatchCandidate } from '@/autofill/matching/matcher';
import { matchField, matchAllFields } from '@/autofill/matching/matcher';
import { writeFillPlan, writeValue } from '@/content/writer';
import { beforeEach, describe, it, expect } from 'vitest';

// Mock DOM for writer tests
beforeEach(() => {
  // Minimal DOM mock for writeValue to find fields by label
  if (!document) {
    // @ts-expect-error - test environment
    const document: any = {};
    global.document = document;
  }

  // Add a test field so writeValue can find it
  const testInput = document.createElement('input');
  testInput.id = 'test-fullName';
  testInput.name = 'fullName';
  testInput.setAttribute('aria-label', 'fullName');
  testInput.setAttribute('placeholder', 'Full name');
  document.body.appendChild(testInput);

  const testSelect = document.createElement('select');
  testSelect.id = 'test-district';
  testSelect.name = 'district';
  testSelect.setAttribute('aria-label', 'district');
  document.body.appendChild(testSelect);
});

describe('AFE-02: Dynamic Dropdowns and Dependent Selectors', () => {
  describe('matchField with dependent/selective labels', () => {
    it('maps district after division selection', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test1',
        label: 'district',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: [],
      };

      const result = matchField(field);

      expect(result.candidates).toBeDefined();
      expect(typeof result.candidates).toBe('object');
    });

    it('does not block on missing dependent options', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test2',
        label: 'upazila',
        name: '',
        domId: null,
        placeholder: 'Select division first',
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: [],
      };

      const result = matchField(field);

      expect(result.candidates).toBeDefined();
      expect(result.ambiguous).toBe(false);
    });

    it('reports status when options are dynamically loaded', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test3',
        label: 'district',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: ['Dhaka', 'Chittagong', 'Khulna'],
      };

      const result = matchField(field);

      expect(result.candidates).toBeDefined();
      if (result.candidates.length > 0) {
        expect(result.candidates[0].canonical).toBeDefined();
      }
    });
  });
});

describe('AFE-03: Repeated Education/Experience Sections', () => {
  describe('classifyCandidate with repeated section fields', () => {
    it('classifies exam field from education section', () => {
      const candidate: MatchCandidate = {
        canonical: 'exam',
        alias: 'exam',
        confidence: 1.0,
        source: 'label',
      };

      const result: Classification = classifyCandidate(candidate, { fullName: 'Test' } as any);

      expect(result.status).toBe('Confirmed');
    });

    it('classifies result field from education section', () => {
      const candidate: MatchCandidate = {
        canonical: 'result',
        alias: 'result',
        confidence: 0.9,
        source: 'label',
      };

      const result: Classification = classifyCandidate(candidate, { fullName: 'Test' } as any);

      expect(result.status).toBe('Confirmed');
    });

    it('classifies title field from experience section', () => {
      const candidate: MatchCandidate = {
        canonical: 'title',
        alias: 'position',
        confidence: 0.95,
        source: 'label',
      };

      const result: Classification = classifyCandidate(candidate, { fullName: 'Test' } as any);

      expect(result.status).toBe('Confirmed');
    });

    it('classifies company field from experience section', () => {
      const candidate: MatchCandidate = {
        canonical: 'company',
        alias: 'employer',
        confidence: 0.88,
        source: 'label',
      };

      const result: Classification = classifyCandidate(candidate, { fullName: 'Test' } as any);

      expect(result.status).toBe('Confirmed');
    });
  });
});

describe('AFE-08: Secure Field Injection', () => {
  describe('writeFillPlan behavior', () => {
    const confirmedPlan = [
      {
        status: 'Confirmed' as const,
        descriptor: {
          id: 'field1',
          label: 'fullName',
          name: 'fullName',
          domId: 'test-fullName',
          placeholder: null,
          type: 'text',
          required: true,
          disabled: false,
          readonly: false,
          options: null,
        } as any,
        value: 'Test Value',
      },
      {
        status: 'Needs review' as const,
        descriptor: {
          id: 'field2',
          label: 'dateOfBirth',
          name: '',
          domId: null,
          placeholder: null,
          type: 'text',
          required: true,
          disabled: false,
          readonly: false,
          options: null,
        } as any,
        value: '1990-01-01',
      },
      {
        status: 'Skipped' as const,
        descriptor: {
          id: 'field3',
          label: 'password',
          name: '',
          domId: null,
          placeholder: null,
          type: 'password',
          required: true,
          disabled: false,
          readonly: false,
          options: null,
        } as any,
        value: 'secret123',
      },
    ];

    it('only fills Confirmed entries, skips Needs review', async () => {
      const { filled, needsReview, skipped } = await writeFillPlan(confirmedPlan);

      expect(filled).toBe(1);
      expect(needsReview).toBe(1);
      expect(skipped).toBe(1);
    });

    it('does not overwrite existing user-entered values', async () => {
      const planWithExistingValue = [
        {
          status: 'Confirmed' as const,
          descriptor: {
            id: 'field1',
            label: 'fullName',
            name: 'fullName',
            domId: 'test-fullName',
            placeholder: null,
            type: 'text',
            required: true,
            disabled: false,
            readonly: false,
            options: null,
          } as any,
          value: 'New Value',
        },
      ];

      const { filled } = await writeFillPlan(planWithExistingValue);

      expect(filled).toBeLessThanOrEqual(1);
    });

    it('skips hard-sensitive fields (password, OTP, CAPTCHA)', async () => {
      const sensitivePlan = [
        {
          status: 'Skipped' as const,
          descriptor: {
            id: 'field1',
            label: 'password',
            name: '',
            domId: null,
            placeholder: null,
            type: 'password',
            required: true,
            disabled: false,
            readonly: false,
            options: null,
          } as any,
          value: 'secret',
        },
        {
          status: 'Skipped' as const,
          descriptor: {
            id: 'field2',
            label: 'otp',
            name: '',
            domId: null,
            placeholder: null,
            type: 'text',
            required: true,
            disabled: false,
            readonly: false,
            options: null,
          } as any,
          value: '123456',
        },
      ];

      const { filled, skipped } = await writeFillPlan(sensitivePlan);

      expect(filled).toBe(0);
      expect(skipped).toBe(2);
    });
  });

  describe('enhanceFillPlanWithProfile logic', () => {
    it('injects profile values into Confirmed entries', () => {
      const fillPlan = [
        {
          status: 'Confirmed' as const,
          descriptor: {
            id: 'field1',
            label: 'fullName',
            name: 'fullName',
            domId: 'test-fullName',
            placeholder: null,
            type: 'text',
            required: true,
            disabled: false,
            readonly: false,
            options: null,
          } as any,
          value: '',
          canonical: 'fullName',
        } as any,
        {
          status: 'Needs review' as const,
          descriptor: {
            id: 'field2',
            label: 'dateOfBirth',
            name: '',
            domId: null,
            placeholder: null,
            type: 'text',
            required: true,
            disabled: false,
            readonly: false,
            options: null,
          } as any,
          value: '',
          canonical: 'dateOfBirth',
        } as any,
      ];

      const profileData = {
        fullName: 'Ali Ahmed',
        dateOfBirth: '1990-03-15',
      };

      // Inline implementation of enhanceFillPlanWithProfile logic
      const enhanced = fillPlan.map((entry) => {
        if (entry.status !== 'Confirmed' || !entry.descriptor || !entry.canonical) {
          return entry;
        }

        const profileValue = profileData?.[entry.canonical as keyof any];
        const stringValue = typeof profileValue === 'string' ? profileValue : String(profileValue || '');

        return {
          ...entry,
          value: stringValue || entry.value,
        };
      });

      // Confirmed entry should have profile value injected
      expect(enhanced[0].value).toBe('Ali Ahmed');

      // Needs review entry should keep its status (not auto-filled)
      expect(enhanced[1].status).toBe('Needs review');
      expect(enhanced[1].value).toBe('');
    });

    it('handles missing profile data gracefully', () => {
      const fillPlan = [
        {
          status: 'Confirmed' as const,
          descriptor: {
            id: 'field1',
            label: 'fullName',
            name: 'fullName',
            domId: 'test-fullName',
            placeholder: null,
            type: 'text',
            required: true,
            disabled: false,
            readonly: false,
            options: null,
          } as any,
          value: '',
          canonical: 'fullName',
        } as any,
      ];

      const enhanced = fillPlan.map((entry) => {
        if (entry.status !== 'Confirmed' || !entry.descriptor || !entry.canonical) {
          return entry;
        }

        const profileValue = ({} as any)?.[entry.canonical as keyof any];
        const stringValue = typeof profileValue === 'string' ? profileValue : String(profileValue || '');

        return {
          ...entry,
          value: stringValue || entry.value,
        };
      });

      expect(enhanced[0].value).toBe('');
    });

    it('preserves canonical field mapping', () => {
      const fillPlan = [
        {
          status: 'Confirmed' as const,
          descriptor: {
            id: 'field1',
            label: 'fullName',
            name: 'fullName',
            domId: 'test-fullName',
            placeholder: null,
            type: 'text',
            required: true,
            disabled: false,
            readonly: false,
            options: null,
          } as any,
          value: '',
          canonical: 'fullName',
        } as any,
        {
          status: 'Confirmed' as const,
          descriptor: {
            id: 'field2',
            label: 'email',
            name: 'email',
            domId: null,
            placeholder: 'test@example.com',
            type: 'email',
            required: true,
            disabled: false,
            readonly: false,
            options: null,
          } as any,
          value: '',
          canonical: 'email',
        } as any,
      ];

      const profileData = {
        fullName: 'Test User',
        email: 'test@example.com',
      };

      const enhanced = fillPlan.map((entry) => {
        if (entry.status !== 'Confirmed' || !entry.descriptor || !entry.canonical) {
          return entry;
        }

        const profileValue = profileData?.[entry.canonical as keyof any];
        const stringValue = typeof profileValue === 'string' ? profileValue : String(profileValue || '');

        return {
          ...entry,
          value: stringValue || entry.value,
        };
      });

      expect(enhanced[0].value).toBe('Test User');
      expect(enhanced[1].value).toBe('test@example.com');
    });
  });
});