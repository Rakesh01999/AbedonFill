/**
 * Synthetic sample profiles for testing the UI and the autofill mapping.
 *
 * Every value here is fictional (example.com addresses, repeated-zero phone
 * numbers, invented institutions). Sample profiles are always labelled with
 * SAMPLE_LABEL_PREFIX and carry SAMPLE_MARKER_KEY in their encrypted
 * customFields, so they can be identified and removed without touching real
 * user profiles.
 */

import type { ProfileData } from '@/core/vault/canonical-schema';

export const SAMPLE_MARKER_KEY = '__abedonfillSample';
export const SAMPLE_MARKER_VALUE = 'v1';
export const SAMPLE_LABEL_PREFIX = '[Sample] ';

export interface SampleProfile {
  /** Stable synthetic id, stored in customFields.sampleId for de-duplication. */
  id: string;
  label: string;
  data: ProfileData;
}

const base = (): Pick<ProfileData, 'documents' | 'customFields'> => ({
  documents: [],
  customFields: {},
});

const softwareEngineer: SampleProfile = {
  id: 'software-engineer',
  label: 'Software Engineer',
  data: {
    ...base(),
    personal: {
      fullName: 'Sample Applicant',
      nameBn: 'নমুনা আবেদনকারী',
      email: 'sample.applicant@example.com',
      phone: '01700000000',
      mobileConfirm: '01700000000',
      fatherName: 'Sample Father',
      motherName: 'Sample Mother',
      fatherOccupation: 'Service',
    },
    identity: {
      dateOfBirth: '1996-01-01',
      gender: 'Male',
      nationality: 'Bangladeshi',
      religion: 'Islam',
      maritalStatus: 'Single',
      bloodGroup: 'B+',
      nidType: 'NID',
      nid: '1996000000000',
    },
    address: {
      presentAddress: {
        line1: 'House 1, Road 2, Sample Area',
        division: 'Dhaka',
        district: 'Dhaka',
        upazila: 'Sample Upazila',
        post: 'Sample Post',
        postcode: '1200',
      },
      permanentAddress: {
        line1: 'Village Samplepur, Post Office Sample Bazar',
        division: 'Khulna',
        district: 'Khulna',
        upazila: 'Sample Sadar',
        post: 'Sample Bazar',
        postcode: '9100',
      },
    },
    education: [
      {
        level: 'SSC', exam: 'SSC', result: '5.00', resultType: 'GPA', year: '2012',
        roll: '100001', registration: '1000000001', group: 'Science', board: 'Dhaka',
        institute: 'Sample High School',
      },
      {
        level: 'HSC', exam: 'HSC', result: '4.80', resultType: 'GPA', year: '2014',
        roll: '200001', registration: '2000000001', group: 'Science', board: 'Dhaka',
        institute: 'Sample College',
      },
      {
        level: 'Graduation', exam: 'B.Sc in Computer Science', title: 'Bachelor',
        result: '3.50', resultType: 'CGPA', year: '2018', institute: 'Example University',
        organization: 'Example University', subject: 'Computer Science', duration: '4',
      },
    ],
    experience: [
      {
        title: 'Software Engineer',
        company: 'Example Technologies',
        from: '2020',
        to: '2022',
        responsibilities: 'Built offline-first browser extensions and internal tooling.\nWrote automated tests.',
      },
    ],
    skills: ['TypeScript', 'React', 'Node.js', 'SQLite', 'Offline-first design'],
    customFields: {
      professionalSummary: 'Detail-oriented software engineer with experience building local-first web applications.',
      experienceComputer: 'Yes',
    },
  },
};

const accountant: SampleProfile = {
  id: 'accountant',
  label: 'Accountant (fresh graduate)',
  data: {
    ...base(),
    personal: {
      fullName: 'Sample Graduate',
      nameBn: 'নমুনা স্নাতক',
      email: 'sample.graduate@example.com',
      phone: '01900000000',
      mobileConfirm: '01900000000',
      fatherName: 'Sample Guardian',
      motherName: 'Sample Guardian Two',
      fatherOccupation: 'Business',
    },
    identity: {
      dateOfBirth: '2000-06-15',
      gender: 'Female',
      nationality: 'Bangladeshi',
      religion: 'Islam',
      maritalStatus: 'Single',
      bloodGroup: 'O+',
      nidType: 'NID',
      nid: '2000000000000',
    },
    address: {
      presentAddress: {
        line1: 'Flat 3A, Sample Tower',
        division: 'Chattogram',
        district: 'Chattogram',
        upazila: 'Sample Kotwali',
        post: 'Sample City',
        postcode: '4000',
      },
      permanentAddress: {
        line1: 'Village Examplepara',
        division: 'Rajshahi',
        district: 'Rajshahi',
        upazila: 'Sample Sadar',
        post: 'Sample Town',
        postcode: '6000',
      },
    },
    education: [
      {
        level: 'SSC', exam: 'SSC', result: '4.90', resultType: 'GPA', year: '2016',
        roll: '300001', group: 'Commerce', board: 'Chattogram', institute: 'Sample Girls High School',
      },
      {
        level: 'HSC', exam: 'HSC', result: '4.70', resultType: 'GPA', year: '2018',
        roll: '400001', group: 'Commerce', board: 'Chattogram', institute: 'Sample College',
      },
      {
        level: 'Graduation', exam: 'BBA in Accounting', title: 'Bachelor',
        result: '3.70', resultType: 'CGPA', year: '2023', institute: 'Example University',
        organization: 'Example University', subject: 'Accounting', duration: '4',
      },
    ],
    experience: [],
    skills: ['Accounting', 'Excel', 'QuickBooks', 'Data entry'],
    customFields: {
      professionalSummary: 'Accounting graduate looking for a first role in a local company.',
    },
  },
};

export const SAMPLE_PROFILES: SampleProfile[] = [softwareEngineer, accountant].map((sample) => ({
  ...sample,
  data: {
    ...sample.data,
    customFields: {
      ...sample.data.customFields,
      [SAMPLE_MARKER_KEY]: SAMPLE_MARKER_VALUE,
      sampleId: sample.id,
    },
  },
}));

/** True when a decrypted profile was created from the sample set. */
export function isSampleProfileData(data: Partial<ProfileData> | undefined): boolean {
  return data?.customFields?.[SAMPLE_MARKER_KEY] === SAMPLE_MARKER_VALUE;
}
