import { classifyCandidate, classifyAllCandidates } from '@/autofill/matching/confidence';
import { MatchCandidate } from '@/autofill/matching/matcher';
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

describe('AFE-05: Confidence Scoring', () => {
  describe('classifyCandidate', () => {
    it('classifies high-confidence non-sensitive field as Confirmed', () => {
      const candidate: MatchCandidate = { canonical: 'organization', alias: 'company', confidence: 1.0, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Confirmed');
      expect(result.confidence).toBe(1.0);
      expect(result.reason).toBe('High-confidence match');
    });

    it('classifies medium-confidence non-sensitive field as Needs review', () => {
      const candidate: MatchCandidate = { canonical: 'email', alias: 'email', confidence: 0.75, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Needs review');
      expect(result.confidence).toBe(0.75);
    });

    it('classifies low-confidence field as Skipped', () => {
      const candidate: MatchCandidate = { canonical: 'organization', alias: 'random alias', confidence: 0.2, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Skipped');
      expect(result.confidence).toBe(0.2);
    });

    it('classifies sensitive field (dateOfBirth) as Needs review even with medium confidence', () => {
      const candidate: MatchCandidate = { canonical: 'dateOfBirth', alias: 'dob', confidence: 0.7, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Needs review');
      expect(result.reason).toContain('Sensitive');
    });

    it('classifies sensitive field (fullName) as Needs review', () => {
      const candidate: MatchCandidate = { canonical: 'fullName', alias: 'name', confidence: 0.9, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Needs review');
      expect(result.reason).toContain('Sensitive');
    });

    it('hard-skips password-like canonical fields', () => {
      const candidate: MatchCandidate = { canonical: 'password', alias: 'pass', confidence: 0.95, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Skipped');
      expect(result.reason).toContain('Hard skip');
    });

    it('hard-skips captcha-like canonical fields', () => {
      const candidate: MatchCandidate = { canonical: 'captcha', alias: 'cap', confidence: 1.0, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Skipped');
      expect(result.reason).toContain('Hard skip');
    });

    it('classifies division as Confirmed with medium confidence', () => {
      const candidate: MatchCandidate = { canonical: 'division', alias: 'division', confidence: 0.85, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Confirmed');
    });

    it('classifies result as Confirmed with medium confidence', () => {
      const candidate: MatchCandidate = { canonical: 'result', alias: 'result', confidence: 0.82, source: 'label' };
      const result = classifyCandidate(candidate, testProfile as any);

      expect(result.status).toBe('Confirmed');
    });
  });

  describe('classifyAllCandidates', () => {
    it('classifies multiple candidates correctly', () => {
      const candidates: MatchCandidate[] = [
        { canonical: 'organization', alias: 'company', confidence: 1.0, source: 'label' },
        { canonical: 'email', alias: 'email', confidence: 0.75, source: 'label' },
        { canonical: 'dateOfBirth', alias: 'dob', confidence: 0.65, source: 'label' },
        { canonical: 'title', alias: 'random', confidence: 0.3, source: 'label' },
      ];

      const result = classifyAllCandidates(candidates, testProfile as any);

      expect(result[0].status).toBe('Confirmed');
      expect(result[1].status).toBe('Needs review');
      expect(result[2].status).toBe('Needs review');
      expect(result[3].status).toBe('Skipped');
    });

    it('handles empty candidates array', () => {
      const result = classifyAllCandidates([], testProfile as any);

      expect(result).toHaveLength(0);
    });
  });
});