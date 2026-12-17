import { describe, it, expect, afterEach } from 'vitest';
import { deriveKey, encryptProfileData, decryptProfileData } from '@/core/crypto/crypto';
import { exportProfilesJson } from '@/shared/autofill-client';
import { buildProfileTransferEnvelope, parseProfileTransfer } from '@/core/transfer/profile-transfer';
import type { ProfileData } from '@/core/vault/canonical-schema';

const fullProfile = (): ProfileData => ({
  personal: { fullName: 'Rahim Uddin', email: 'rahim@example.com' },
  identity: { nid: '1234567890' },
  address: { presentAddress: { district: 'Dhaka' }, permanentAddress: {} },
  education: [{ level: 'SSC', exam: 'SSC', result: 'GPA 5.00' }],
  experience: [{ title: 'Engineer', company: 'BRAC' }],
  skills: ['TypeScript'],
  documents: [],
  customFields: { experienceComputer: 'Yes' },
});

describe('profile export resilience', () => {
  it('decrypts a legacy record that lacks optional sections', async () => {
    const key = await deriveKey('legacy-test-pass', new Uint8Array(16).buffer);
    const encrypted = await encryptProfileData(key, fullProfile());
    // Simulate a record written before documents/skills/custom fields or
    // repeatable education/experience existed.
    delete (encrypted as any).documents;
    delete (encrypted as any).education;
    delete (encrypted as any).experience;
    delete (encrypted as any).skills;
    delete (encrypted as any).customFields;

    const decrypted = await decryptProfileData(key, encrypted);
    expect(decrypted.personal.fullName).toBe('Rahim Uddin');
    expect(decrypted.documents).toEqual([]);
    expect(decrypted.education).toEqual([]);
    expect(decrypted.experience).toEqual([]);
    expect(decrypted.skills).toEqual([]);
    expect(decrypted.customFields).toEqual({});
  });

  it('encrypts a legacy profile object that lacks optional sections', async () => {
    const key = await deriveKey('legacy-test-pass', new Uint8Array(16).buffer);
    const encrypted = await encryptProfileData(key, {
      personal: { fullName: 'Only A Name' },
    } as unknown as ProfileData);
    expect(encrypted.education).toEqual([]);
    expect(encrypted.experience).toEqual([]);
    expect(encrypted.documents).toEqual([]);
    expect(encrypted.skills).toEqual([]);
    expect(encrypted.customFields).toEqual({});
  });

  it('produces a valid empty envelope for an empty profile list', () => {
    const parsed = parseProfileTransfer(JSON.stringify(buildProfileTransferEnvelope([])));
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.records).toEqual([]);
  });
});

describe('profile export error reporting', () => {
  const originalChrome = (globalThis as any).chrome;

  afterEach(() => {
    (globalThis as any).chrome = originalChrome;
  });

  it('gives an actionable message when the worker returns no response', async () => {
    (globalThis as any).chrome = {
      runtime: { sendMessage: async () => undefined },
    };
    await expect(exportProfilesJson()).rejects.toThrow(
      /EXPORT_PROFILES_JSON failed: no response from the background service worker/,
    );
  });

  it('passes through a structured worker error', async () => {
    (globalThis as any).chrome = {
      runtime: { sendMessage: async () => ({ status: 'error', message: 'Vault is locked' }) },
    };
    await expect(exportProfilesJson()).rejects.toThrow('Vault is locked');
  });
});
