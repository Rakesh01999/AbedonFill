import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { WrongPassphraseError } from '@/core/errors';

describe('Vault Regression Tests', () => {
  let repo: ProfilesRepository;
  const testPassphrase = 'test-master-password-123';
  const wrongPassphrase = 'wrong-password';

  beforeEach(() => {
    repo = new ProfilesRepository();
  });

  describe('Empty Vault: Wrong Passphrase', () => {
    it('should fail to unlock with wrong passphrase', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      repo.lock();
      const newRepo = new ProfilesRepository();
      await expect(newRepo.unlockVault(wrongPassphrase)).rejects.toThrow(WrongPassphraseError);
    });

    it('should fail with WrongPassphraseError on unlocked vault', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await expect(repo.unlockVault(wrongPassphrase)).rejects.toThrow(WrongPassphraseError);
    });
  });

  describe('Empty Vault: Correct Passphrase', () => {
    it('should succeed with correct passphrase on initialized vault', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      const newRepo = new ProfilesRepository();
      await newRepo.unlockVault(testPassphrase);
      expect(newRepo.isUnlocked()).toBe(true);
    });

    it('should create vault verifier on creation and verify on unlock', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      repo.lock();
      const repo2 = new ProfilesRepository();
      await repo2.unlockVault(testPassphrase);
      expect(repo2.isUnlocked()).toBe(true);
    });
  });

  describe('Correct Passphrase with Existing Data', () => {
    it('should preserve existing profile data across re-unlock', async () => {
      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'Jane Doe', email: 'jane@example.com' },
      });

      repo.lock();

      const newRepo = new ProfilesRepository();
      await newRepo.unlockVault(testPassphrase);

      const profile = await newRepo.read(profileId);
      expect(profile.data.personal.fullName).toBe('Jane Doe');
      expect(profile.data.personal.email).toBe('jane@example.com');
    });

    it('should preserve data when vault has profiles and re-unlock with correct passphrase', async () => {
      const profileId = await repo.create('Full Profile', {
        personal: { fullName: 'Test User', email: 'test@test.com' },
        identity: { nid: '1234567890', dateOfBirth: '1990-01-01', gender: 'Male', nationality: 'Bangladeshi' },
        address: {
          presentAddress: { line1: '123 Main St', district: 'Dhaka', division: 'Dhaka' },
          permanentAddress: { line1: '456 Village Rd', district: 'Chittagong', division: 'Chittagong' },
        },
        education: [{ exam: 'SSC', result: 'GPA 5.00', year: '2010', organization: 'School' }],
        experience: [{ title: 'Developer', company: 'Tech Corp', from: '2020', to: '2023' }],
        skills: ['JavaScript', 'TypeScript'],
        customFields: { custom1: 'value1' },
      });

      repo.lock();

      const newRepo = new ProfilesRepository();
      await newRepo.unlockVault(testPassphrase);

      const profile = await newRepo.read(profileId);
      expect(profile.data.personal.fullName).toBe('Test User');
      expect(profile.data.identity.nid).toBe('1234567890');
      expect(profile.data.address.presentAddress.line1).toBe('123 Main St');
      expect(profile.data.education[0].exam).toBe('SSC');
      expect(profile.data.experience[0].title).toBe('Developer');
      expect(profile.data.skills).toContain('JavaScript');
      expect(profile.data.customFields.custom1).toBe('value1');
    });
  });

  describe('Wrong Passphrase with Existing Data', () => {
    it('should throw WrongPassphraseError (not CorruptedDataError) with wrong passphrase and existing profiles', async () => {
      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'Test User', email: 'test@test.com' },
      });

      repo.lock();

      const wrongRepo = new ProfilesRepository();
      await expect(wrongRepo.unlockVault(wrongPassphrase)).rejects.toThrow(WrongPassphraseError);
    });

    it('should not throw CorruptedDataError when wrong passphrase is provided with existing data', async () => {
      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'Test User', email: 'test@test.com' },
      });

      repo.lock();

      const wrongRepo = new ProfilesRepository();
      try {
        await wrongRepo.unlockVault(wrongPassphrase);
        fail('Should have thrown WrongPassphraseError');
      } catch (e: any) {
        expect(e.name).toBe('WrongPassphraseError');
        expect(e).not.toBeInstanceOf(CorruptedDataError);
      }
    });
  });
});
