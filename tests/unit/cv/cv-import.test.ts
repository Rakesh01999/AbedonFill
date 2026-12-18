import { describe, expect, it } from 'vitest';
import {
  extractFieldsFromText,
  mapExtractedToProfile,
  normalizeCvDate,
  suggestedProfileLabel,
} from '@/core/cv-import';

const CV_TEXT = `MD. SAMPLE APPLICANT
Email: sample.applicant@example.com | Mobile: 01700000000
Present Address: House 12, Road 4, Uttara, Dhaka 1230 | Permanent Address: Village: Samplepur, District: Khulna, Post Code: 9100
Date of Birth: 01/02/1996 | Gender: Male | Nationality: Bangladeshi | Blood Group: B+

PROFESSIONAL SUMMARY
Detail-oriented software engineer with five years of experience building local-first web applications.

WORK EXPERIENCE
Software Engineer at Example Technologies (Jan 2020 - Dec 2022)
- Built offline-first browser extensions and internal tooling.
- Improved automated test coverage.

EDUCATION
SSC Board: Dhaka Year: 2012 GPA: 5.00 Roll: 100001 Group: Science
HSC Board: Dhaka Year: 2014 GPA: 4.80 Roll: 200001 Group: Science
Bachelor of Science from Example University, 2018 CGPA 3.50 in Computer Science

SKILLS
TypeScript, React, Node.js, SQLite, Offline-first design

NID No: 19961234567890123`;

describe('CV import field extraction', () => {
  it('normalizes common date formats', () => {
    expect(normalizeCvDate('01/02/1996')).toBe('1996-02-01');
    expect(normalizeCvDate('20 December 1994')).toBe('1994-12-20');
    expect(normalizeCvDate('December 20, 1994')).toBe('1994-12-20');
    expect(normalizeCvDate('not a date')).toBeNull();
  });

  it('extracts personal, identity and address fields from text', () => {
    const fields = extractFieldsFromText(CV_TEXT);
    expect(fields.fullName).toContain('SAMPLE APPLICANT');
    expect(fields.email).toBe('sample.applicant@example.com');
    expect(fields.mobile).toBe('01700000000');
    expect(fields.mobileConfirm).toBe('01700000000');
    expect(fields.dateOfBirth).toBe('1996-02-01');
    expect(fields.gender).toBe('Male');
    expect(fields.nidNo).toBe('19961234567890123');
    expect(fields.presentAddress).toBeTruthy();
    expect(fields.permanentDistrict).toBe('Khulna');
    expect(fields.permanentPostcode).toBe('9100');
  });

  it('maps extracted values onto the existing profile schema', () => {
    const fields = extractFieldsFromText(CV_TEXT);
    const { data, detectedFields } = mapExtractedToProfile(fields, CV_TEXT);
    expect(data.personal?.fullName).toContain('SAMPLE APPLICANT');
    expect(data.personal?.email).toBe('sample.applicant@example.com');
    expect(data.identity?.dateOfBirth).toBe('1996-02-01');
    expect(data.address?.presentAddress?.line1).toBeTruthy();
    expect(data.address?.permanentAddress?.postcode).toBe('9100');
    expect(data.education?.length).toBeGreaterThan(0);
    expect(data.skills).toContain('TypeScript');
    expect(data.experience?.length).toBeGreaterThan(0);
    expect(data.customFields?.professionalSummary).toContain('software engineer');
    expect(detectedFields).toContain('email');
    expect(detectedFields).toContain('skills');
  });

  it('does not invent education rows when the CV has none', () => {
    const text = 'Sample Person\nEmail: sample.person@example.com';
    const fields = extractFieldsFromText(text);
    const { data, detectedFields } = mapExtractedToProfile(fields, text);
    expect(data.education).toEqual([]);
    expect(detectedFields).not.toContain('ssc');
    expect(detectedFields).not.toContain('graduation');
  });

  it('suggests a profile label from the extracted name', () => {
    const fields = extractFieldsFromText(CV_TEXT);
    const { data } = mapExtractedToProfile(fields, CV_TEXT);
    expect(suggestedProfileLabel(data, 'cv.pdf')).toContain('SAMPLE APPLICANT');
  });
});
