import { describe, it, expect } from 'vitest';
import {
  buildProfileTransferEnvelope,
  parseProfileTransfer,
} from '@/core/transfer/profile-transfer';
import {
  buildApplicationTransferEnvelope,
  parseApplicationTransfer,
} from '@/core/transfer/application-transfer';
import { TransferError } from '@/core/transfer/common';
import { restoreBackup } from '@/core/backup/export';
import { IncompatibleSchemaError, InvalidBackupError, WrongPassphraseError } from '@/core/errors';
import type { JobApplicationRecord } from '@/core/vault/canonical-schema';

const profile = {
  id: 'profile-1',
  label: 'Main profile',
  createdAt: '2026-01-02T03:04:05.000Z',
  updatedAt: '2026-01-03T03:04:05.000Z',
  schemaVersion: 1,
  data: {
    personal: { fullName: 'Rahim Uddin', email: 'rahim@example.com', phone: '01712345678' },
    identity: { nid: '1234567890', gender: 'Male' },
    address: { presentAddress: { division: 'Dhaka', district: 'Dhaka' }, permanentAddress: {} },
    education: [
      { level: 'SSC' as const, exam: 'SSC', result: 'GPA 5.00', year: '2010', institute: 'Dhaka School' },
      { level: 'Graduation' as const, exam: 'BSc', subject: 'CSE', institute: 'DU' },
    ],
    experience: [{ title: 'Engineer', company: 'BRAC', from: '2020', to: '2024' }],
    skills: ['TypeScript', 'React'],
    documents: [{ name: 'NID', type: 'NID' as const, encryptedBlob: '', iv: '', salt: '' }],
    customFields: { experienceComputer: 'Yes' },
  },
};

const application: JobApplicationRecord = {
  id: 'app-1',
  profileId: 'profile-1',
  company: 'BRAC',
  role: 'Software Engineer',
  location: 'Dhaka',
  employmentType: 'Full-time',
  department: 'Engineering',
  source: 'BDJobs',
  appliedThrough: 'Company portal',
  url: 'https://example.com/jobs/1',
  status: 'interview',
  appliedAt: '2026-02-01',
  deadline: '2026-02-15',
  interviewAt: '2026-02-20',
  followUpAt: '2026-02-25',
  salary: 'BDT 50000',
  contactPerson: 'HR',
  contactEmail: 'hr@example.com',
  contactPhone: '01700000000',
  notes: 'Bring certificates',
  createdAt: '2026-02-01T00:00:00.000Z',
  updatedAt: '2026-02-02T00:00:00.000Z',
};

describe('profile JSON transfer', () => {
  it('round-trips every supported profile field', () => {
    const text = JSON.stringify(buildProfileTransferEnvelope([profile]));
    const parsed = parseProfileTransfer(text);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.records).toHaveLength(1);
    const record = parsed.records[0];
    expect(record.label).toBe('Main profile');
    expect(record.data.personal.fullName).toBe('Rahim Uddin');
    expect(record.data.identity.nid).toBe('1234567890');
    expect(record.data.education).toHaveLength(2);
    expect(record.data.education[0].level).toBe('SSC');
    expect(record.data.experience[0].company).toBe('BRAC');
    expect(record.data.skills).toEqual(['TypeScript', 'React']);
    expect(record.data.customFields.experienceComputer).toBe('Yes');
    // Document contents are deliberately not part of a plaintext transfer.
    expect(record.data.documents).toEqual([]);
    expect(record.issues.some((i) => i.code === 'documents-omitted' && i.severity === 'warning')).toBe(true);
  });

  it('accepts the legacy single-profile object', () => {
    const legacy = { id: 'old', label: 'Old', data: { personal: { fullName: 'Old Name' }, skills: ['a'] } };
    const parsed = parseProfileTransfer(JSON.stringify(legacy));
    expect(parsed.records[0].label).toBe('Old');
    expect(parsed.records[0].data.personal.fullName).toBe('Old Name');
  });

  it('maps a flat reference-project profile into canonical sections', () => {
    const flat = { name: 'Flat Profile', fullName: 'Flat Name', email: 'f@example.com', mobile: '018', district: 'Sylhet' };
    const parsed = parseProfileTransfer(JSON.stringify(flat));
    expect(parsed.records[0].label).toBe('Flat Profile');
    expect(parsed.records[0].data.personal.fullName).toBe('Flat Name');
    expect(parsed.records[0].data.address.presentAddress.district).toBe('Sylhet');
  });

  it('rejects an unsupported future schema version', () => {
    try {
      parseProfileTransfer(JSON.stringify({ schemaVersion: 99, profiles: [] }));
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as TransferError).code).toBe('unsupported-version');
    }
  });

  it('rejects prototype-polluting JSON', () => {
    expect(() => parseProfileTransfer('{"__proto__":{"polluted":true}}')).toThrow(TransferError);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejects malformed JSON', () => {
    expect(() => parseProfileTransfer('{not json')).toThrow(TransferError);
  });
});

describe('application JSON transfer', () => {
  it('round-trips all tracker fields and timestamps', () => {
    const parsed = parseApplicationTransfer(JSON.stringify(buildApplicationTransferEnvelope([application])));
    const record = parsed.records[0];
    expect(record.company).toBe('BRAC');
    expect(record.status).toBe('interview');
    expect(record.profileId).toBe('profile-1');
    expect(record.followUpAt).toBe('2026-02-25');
    expect(record.contactEmail).toBe('hr@example.com');
    expect(record.createdAt).toBe('2026-02-01T00:00:00.000Z');
  });

  it('maps legacy/reference status values and drops invalid dates with a warning', () => {
    const parsed = parseApplicationTransfer(JSON.stringify([
      { organization: 'Old Co', position: 'Clerk', status: 'planned', deadline: 'not-a-date' },
    ]));
    const record = parsed.records[0];
    expect(record.company).toBe('Old Co');
    expect(record.role).toBe('Clerk');
    expect(record.status).toBe('interested');
    expect(record.deadline).toBeUndefined();
    expect(record.issues.some((i) => i.code === 'invalid-date')).toBe(true);
  });

  it('marks a record without company or role as invalid', () => {
    const parsed = parseApplicationTransfer(JSON.stringify([{ notes: 'nothing useful' }]));
    expect(parsed.records[0].issues.some((i) => i.code === 'missing-required')).toBe(true);
  });

  it('rejects an unsupported envelope version', () => {
    expect(() => parseApplicationTransfer(JSON.stringify({ schemaVersion: 3, applications: [] })))
      .toThrow(TransferError);
  });
});

describe('encrypted backup restore validation', () => {
  const base = {
    id: 'b',
    createdAt: '2026-01-01T00:00:00.000Z',
    keyVersion: 1,
    kdf: { memoryKib: 64, iterations: 100000, parallelism: 2, salt: btoa('0123456789abcdef') },
    wrappedVaultKey: { keyVersion: 1, wrappedKey: '', wrapNonce: '' },
    profiles: [],
    documents: [],
    summary: { totalProfiles: 0, totalDocuments: 0, encryptedBytesEstimate: 0 },
  };

  it('rejects a backup made by a newer schema version', async () => {
    await expect(restoreBackup({ ...base, schemaVersion: 3 } as any, 'passphrase'))
      .rejects.toBeInstanceOf(IncompatibleSchemaError);
  });

  it('rejects a malformed backup', async () => {
    await expect(restoreBackup({ schemaVersion: 2 } as any, 'passphrase'))
      .rejects.toBeInstanceOf(InvalidBackupError);
  });

  it('rejects a wrong backup passphrase before writing anything', async () => {
    const manifest = {
      ...base,
      schemaVersion: 2,
      wrappedDataKey: { encryptedBlob: 'AAAA', iv: 'AAAA' },
    };
    await expect(restoreBackup(manifest as any, 'wrong-passphrase'))
      .rejects.toBeInstanceOf(WrongPassphraseError);
  });
});
