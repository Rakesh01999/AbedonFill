import { matchField, matchAllFields, type MatchCandidate } from '@/autofill/matching/matcher';
import { aliasDictionary, normalizeLabel, lookupCanonical, lookupAllMatches } from '@/autofill/matching/alias-dictionary';
import { beforeEach, describe, it, expect } from 'vitest';

describe('AFE-04: Integration - Alias Dictionary Mapping', () => {
  describe('lookupCanonical with dictionary entries', () => {
    it('maps "full name" to fullName', () => {
      expect(lookupCanonical('full name')).toBe('fullName');
    });

    it('maps "full_name" to fullName', () => {
      expect(lookupCanonical('full_name')).toBe('fullName');
    });

    it('maps "name" to fullName', () => {
      expect(lookupCanonical('name')).toBe('fullName');
    });

    it('maps "নাম" to nameBn', () => {
      expect(lookupCanonical('নাম')).toBe('nameBn');
    });

    it('maps "mobile" to mobile', () => {
      expect(lookupCanonical('mobile')).toBe('mobile');
    });

    it('maps "মোবাইল" to mobile', () => {
      expect(lookupCanonical('মোবাইল')).toBe('mobile');
    });

    it('maps "email" to email', () => {
      expect(lookupCanonical('email')).toBe('email');
    });

    it('maps "ইমেইল" to email', () => {
      expect(lookupCanonical('ইমেইল')).toBe('email');
    });

    it('maps "dob" to dateOfBirth', () => {
      expect(lookupCanonical('dob')).toBe('dateOfBirth');
    });

    it('maps "জন্ম তারিখ" to dateOfBirth', () => {
      expect(lookupCanonical('জন্ম তারিখ')).toBe('dateOfBirth');
    });

    it('maps "gender" to gender', () => {
      expect(lookupCanonical('gender')).toBe('gender');
    });

    it('maps "division" to division', () => {
      expect(lookupCanonical('division')).toBe('division');
    });

    it('maps "জেলা" to district', () => {
      expect(lookupCanonical('জেলা')).toBe('district');
    });

    it('maps "upazila" to upazila', () => {
      expect(lookupCanonical('upazila')).toBe('upazila');
    });

    it('maps "postcode" to postcode', () => {
      expect(lookupCanonical('postcode')).toBe('postcode');
    });

    it('maps "পোস্টাল কোড" to postcode', () => {
      expect(lookupCanonical('পোস্টাল কোড')).toBe('postcode');
    });

    it('maps "present address" to presentAddress', () => {
      expect(lookupCanonical('present address')).toBe('presentAddress');
    });

    it('maps "বর্তমান ঠিকানা" to presentAddress', () => {
      expect(lookupCanonical('বর্তমান ঠিকানা')).toBe('presentAddress');
    });

    it('maps "permanent address" to permanentAddress', () => {
      expect(lookupCanonical('permanent address')).toBe('permanentAddress');
    });

    it('maps "স্থায়ী ঠিকানা" to permanentAddress', () => {
      expect(lookupCanonical('স্থায়ী ঠিকানা')).toBe('permanentAddress');
    });

    it('maps "exam" to exam', () => {
      expect(lookupCanonical('exam')).toBe('exam');
    });

    it('maps "result" to result', () => {
      expect(lookupCanonical('result')).toBe('result');
    });

    it('maps "year" to year', () => {
      expect(lookupCanonical('year')).toBe('year');
    });

    it('maps "organization" to organization', () => {
      expect(lookupCanonical('organization')).toBe('organization');
    });

    it('maps "title" to title', () => {
      expect(lookupCanonical('title')).toBe('title');
    });

    it('maps "responsibilities" to responsibilities', () => {
      expect(lookupCanonical('responsibilities')).toBe('responsibilities');
    });

    it('maps "reference" to reference', () => {
      expect(lookupCanonical('reference')).toBe('reference');
    });

    it('maps "skill" to name', () => {
      expect(lookupCanonical('skill')).toBe('name');
    });

    it('maps "category" to category', () => {
      expect(lookupCanonical('category')).toBe('category');
    });
  });

  describe('lookupAllMatches', () => {
    it('returns single match for unique alias "email"', () => {
      const matches = lookupAllMatches('email');
      expect(matches).toEqual(['email']);
    });

    it('returns single match for unique alias "mobile"', () => {
      const matches = lookupAllMatches('mobile');
      expect(matches).toEqual(['mobile']);
    });

    it('returns match for Bangla name alias "নাম"', () => {
      const matches = lookupAllMatches('নাম');
      expect(matches).toEqual(['nameBn']);
    });

    it('returns match for English name alias "english name"', () => {
      const matches = lookupAllMatches('english name');
      expect(matches).toEqual(['nameEn']);
    });

    it('returns match for "name" alias to fullName', () => {
      const matches = lookupAllMatches('name');
      expect(matches).toEqual(['fullName']);
    });
  });

  describe('no collisions / accidental mappings', () => {
    it('no two entries have the same normalized alias', () => {
      const normalizedAliases = new Set<string>();
      for (const entry of aliasDictionary.entries) {
        const normalized = normalizeLabel(entry.alias);
        expect(normalizedAliases.has(normalized)).toBe(false);
        normalizedAliases.add(normalized);
      }
    });

    it('canonical fields are unique per normalized alias', () => {
      const aliasToCanonical = new Map<string, string>();
      for (const entry of aliasDictionary.entries) {
        const normalized = normalizeLabel(entry.alias);
        const existing = aliasToCanonical.get(normalized);
        if (existing) {
          expect(existing).toBe(entry.canonical);
        }
        aliasToCanonical.set(normalized, entry.canonical);
      }
    });
  });

  describe('coverage: all entries map to known canonical fields', () => {
    const canonicalFields = new Set<string>(
      aliasDictionary.entries.map((e) => e.canonical)
    );

    it('every entry maps to a canonical field', () => {
      for (const entry of aliasDictionary.entries) {
        expect(entry.canonical).toBeDefined();
        expect(typeof entry.canonical).toBe('string');
        expect(entry.canonical.length).toBeGreaterThan(0);
      }
    });

    it('canonical fields match expected profile schema', () => {
      const expectedFields = new Set([
        'alternatePhone', 'birthRegNo', 'bloodGroup', 'careOf', 'category', 'country',
        'dateOfBirth', 'district', 'division', 'email', 'exam', 'experienceComputer',
        'experienceSatlipi', 'fatherBn', 'fatherName', 'firstName', 'from', 'fullName',
        'gender', 'graExam', 'graInstitute', 'graResult', 'graYear', 'hscBoard', 'hscExam',
        'hscGroup', 'hscResult', 'hscRoll', 'hscYear', 'languages', 'lastName',
        'maritalStatus', 'masExam', 'masInstitute', 'masResult', 'masYear', 'mobile',
        'mobileConfirm', 'motherBn', 'motherName', 'name', 'nameBn', 'nameEn',
        'nationality', 'nid', 'organization', 'passport', 'permanentAddress', 'post',
        'postcode', 'presentAddress', 'professionalSummary', 'quota', 'reference',
        'registration', 'religion', 'responsibilities', 'result', 'roll', 'skills',
        'spouseName', 'sscBoard', 'sscExam', 'sscGroup', 'sscResult', 'sscRoll',
        'sscYear', 'title', 'to', 'upazila', 'year',
      ]);
      for (const field of canonicalFields) {
        expect(expectedFields.has(field)).toBe(true);
      }
    });
  });

  describe('matchField integration', () => {
    const sampleProfile = {
      fullName: 'Test Applicant',
      nameBn: 'টেস্ট অ্যাপ্লিক্যান্ট',
      nameEn: 'Test Applicant',
      dateOfBirth: '1990-01-01',
      gender: 'Male',
      nationality: 'Bangladeshi',
      email: 'test@example.com',
      mobile: '01712345678',
      alternatePhone: '01987654321',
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

    it('maps "full name" to fullName with high confidence', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test1',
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

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('fullName');
      expect(result.candidates[0].confidence).toBe(1.0);
      expect(result.ambiguous).toBe(false);
    });

    it('maps "name" to fullName', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test2',
        label: 'name',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('fullName');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "নাম" to nameBn', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test3',
        label: 'নাম',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('nameBn');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "mobile" to mobile', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test4',
        label: 'mobile',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('mobile');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "মোবাইল" to mobile', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test5',
        label: 'মোবাইল',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('mobile');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "email" to email', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test6',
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

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('email');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "ইমেইল" to email', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test7',
        label: 'ইমেইল',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('email');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "dob" to dateOfBirth', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test8',
        label: 'dob',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('dateOfBirth');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "জন্ম তারিখ" to dateOfBirth', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test9',
        label: 'জন্ম তারিখ',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('dateOfBirth');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "gender" to gender', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test10',
        label: 'gender',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('gender');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "division" to division', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test11',
        label: 'division',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('division');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "present address" to presentAddress', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test12',
        label: 'present address',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('presentAddress');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "vertoman thanikana" to presentAddress (Bangla)', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test13',
        label: 'বর্তমান ঠিকানা',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('presentAddress');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "permanent address" to permanentAddress', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test14',
        label: 'permanent address',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('permanentAddress');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "স্থায়ী ঠিকানা" to permanentAddress (Bangla)', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test15',
        label: 'স্থায়ী ঠিকানা',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('permanentAddress');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "exam" to exam', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test16',
        label: 'exam',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('exam');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "result" to result', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test17',
        label: 'result',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('result');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "organization" to organization', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test18',
        label: 'organization',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('organization');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "title" to title', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test19',
        label: 'title',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('title');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "responsibilities" to responsibilities', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test20',
        label: 'responsibilities',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('responsibilities');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "reference" to reference', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test21',
        label: 'reference',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('reference');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "skill" to name', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test22',
        label: 'skill',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('name');
      expect(result.ambiguous).toBe(false);
    });

    it('maps "category" to category', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test23',
        label: 'category',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: false,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('category');
      expect(result.ambiguous).toBe(false);
    });

    it('returns empty candidates for unknown label', () => {
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test24',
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

      const result = matchField(field, sampleProfile as any);

      expect(result.candidates).toHaveLength(0);
      expect(result.ambiguous).toBe(false);
    });

    it('marks ambiguous "name" label correctly', () => {
      // "name" alias maps only to fullName, so it should NOT be ambiguous
      // The ambiguity test in the unit tests expects lookupAllMatches('name') = ['fullName']
      const field: import('@/autofill/detection/inspector').FieldDescriptor = {
        id: 'test25',
        label: 'name',
        name: '',
        domId: null,
        placeholder: null,
        type: 'text',
        required: true,
        disabled: false,
        readonly: false,
        options: null,
      };

      const result = matchField(field, sampleProfile as any);

      // 'name' normalizes to 'name' which only matches 'fullName' entry
      // So it should have 1 candidate, not be ambiguous
      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].canonical).toBe('fullName');
      expect(result.ambiguous).toBe(false);
    });
  });
});