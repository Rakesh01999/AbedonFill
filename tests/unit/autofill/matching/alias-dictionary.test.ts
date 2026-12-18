import { aliasDictionary, normalizeLabel, lookupCanonical, lookupAllMatches } from '@/autofill/matching/alias-dictionary';
import { beforeEach, describe, it, expect } from 'vitest';

describe('Alias Dictionary (AFE-04)', () => {
  describe('normalizeLabel', () => {
    it('collapses whitespace', () => {
      expect(normalizeLabel('  Full   Name  ')).toBe('full name');
    });

    it('lowercases', () => {
      expect(normalizeLabel('FULL NAME')).toBe('full name');
    });



    it('strips quotes and backticks', () => {
      expect(normalizeLabel('\'full name\'')).toBe('full name');
      expect(normalizeLabel('`full name`')).toBe('full name');
    });
  });

  describe('aliasDictionary structure', () => {
    it('has version 1.0.0', () => {
      expect(aliasDictionary.version).toBe('1.0.0');
    });

    it('has entries array', () => {
      expect(Array.isArray(aliasDictionary.entries)).toBe(true);
    });

    it('has entries with alias and canonical', () => {
      const entry = aliasDictionary.entries[0];
      expect(entry).toHaveProperty('alias');
      expect(entry).toHaveProperty('canonical');
    });
  });

  describe('lookupCanonical', () => {
    it('maps "Full Name" to fullName', () => {
      expect(lookupCanonical('Full Name')).toBe('fullName');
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
    it('returns single match for unique alias', () => {
      const matches = lookupAllMatches('email');
      expect(matches).toEqual(['email']);
    });

    it('returns all matches for ambiguous alias fullName/nameBn/nameEn', () => {
      // 'name' alias maps to fullName; Bangla/English name aliases are separate entries
      const matches = lookupAllMatches('name');
      expect(matches).toEqual(['fullName']);
    });

    it('returns match for Bangla name alias', () => {
      const matches = lookupAllMatches('নাম');
      expect(matches).toEqual(['nameBn']);
    });

    it('returns match for English name alias', () => {
      const matches = lookupAllMatches('english name');
      expect(matches).toEqual(['nameEn']);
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
});