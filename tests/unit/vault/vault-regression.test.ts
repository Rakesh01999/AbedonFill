import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { getVaultDatabase } from '@/core/database/dexie';

describe('Vault Regression Tests', () => {
  let repo: ProfilesRepository;
  const testPassphrase = 'test-master-password-123';
  const wrongPassphrase = 'wrong-password';

  beforeEach(async () => {
    const db = getVaultDatabase();
    await db.profiles.clear();
    await db.vault.clear();
    repo = new ProfilesRepository();
  });

  describe('Empty Vault: Wrong Passphrase', () => {
    it('should fail to initialize with wrong passphrase on empty vault', async () => {
      const newRepo = new ProfilesRepository();
      await expect(newRepo.initialize(wrongPassphrase)).rejects.toThrow(WrongPassphraseError);
    });

    it('should fail with WrongPassphraseError (not just any error) on empty vault', async () => {
      const newRepo = new ProfilesRepository();
      try {
        await newRepo.initialize(wrongPassphrase);
        fail('Should have thrown');
      } catch (e: any) {
        expect(e).toBeInstanceOf(WrongPassphraseError);
        expect(e.name).toBe('WrongPassphraseError');
      }
    });
  });

  describe('Empty Vault: Correct Passphrase', () => {
    it('should succeed with correct passphrase on empty vault', async () => {
      const newRepo = new ProfilesRepository();
      await newRepo.initialize(testPassphrase);
      expect(newRepo.isUnlocked()).toBe(true);
    });

    it('should create vault verifier on first init and verify on second init', async () => {
      const repo1 = new ProfilesRepository();
      await repo1.initialize(testPassphrase);

      const db = getVaultDatabase();
      const metadata = await db.vault.get('metadata');
      expect(metadata?.verifier).toBeDefined();

      const repo2 = new ProfilesRepository();
      await repo2.initialize(testPassphrase);
      expect(repo2.isUnlocked()).toBe(true);
    });
  });

  describe('Correct Passphrase with Existing Data', () => {
    it('should preserve existing profile data across re-initialization', async () => {
      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'Jane Doe', email: 'jane@example.com' },
      });

      const db = getVaultDatabase();
      await db.vault.clear();

      const newRepo = new ProfilesRepository();
      await newRepo.initialize(testPassphrase);

      const profile = await newRepo.read(profileId);
      expect(profile.data.personal.fullName).toBe('Jane Doe');
      expect(profile.data.personal.email).toBe('jane@example.com');
    });

    it('should preserve data when vault has profiles and re-init with correct passphrase', async () => {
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

      const db = getVaultDatabase();
      await db.vault.clear();

      const newRepo = new ProfilesRepository();
      await newRepo.initialize(testPassphrase);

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

      const db = getVaultDatabase();
      await db.vault.clear();

      const wrongRepo = new ProfilesRepository();
      await expect(wrongRepo.initialize(wrongPassphrase)).rejects.toThrow(WrongPassphraseError);
    });

    it('should not throw CorruptedDataError when wrong passphrase is provided with existing data', async () => {
      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'Test User', email: 'test@test.com' },
      });

      const db = getVaultDatabase();
      await db.vault.clear();

      const wrongRepo = new ProfilesRepository();
      try {
        await wrongRepo.initialize(wrongPassphrase);
        fail('Should have thrown WrongPassphraseError');
      } catch (e: any) {
        expect(e.name).toBe('WrongPassphraseError');
        expect(e).not.toBeInstanceOf(CorruptedDataError);
      }
    });
  });

  describe('Corrupted Data Detection', () => {
    it('should throw CorruptedDataError when profile data is structurally corrupted', async () => {
      const profileId = await repo.create('Corruption Test', {
        personal: { fullName: 'Test User', email: 'test@test.com' },
      });

      const db = getVaultDatabase();

      // Tamper with the encrypted data in the database
      const profile = await db.profiles.get(profileId);
      if (profile && profile.data && profile.data.personal) {
        const tamperedData = { ...profile.data };
        const key = Object.keys(tamperedData.personal)[0];
        if (key && tamperedData.personal[key]) {
          tamperedData.personal[key] = 'corrupted- data'; // invalid format (no | iv)
        }
        await db.profiles.put({ ...profile, data: tamperedData });
      }

      const newRepo = new ProfilesRepository();
      await newRepo.initialize(testPassphrase);

      try {
        await newRepo.read(profileId);
        fail('Should have thrown');
      } catch (e: any) {
        expect(e.name).toBe('CorruptedDataError');
        expect(e.message).toContain('corrupted or tampered');
      }
    });

    it('should NOT throw CorruptedDataError when wrong passphrase is provided (correct behavior)', async () => {
      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'Test User', email: 'test@test.com' },
      });

      const db = getVaultDatabase();
      await db.vault.clear();

      const wrongRepo = new ProfilesRepository();
      try {
        await wrongRepo.initialize(wrongPassphrase);
        fail('Should have thrown');
      } catch (e: any) {
        // Wrong passphrase should throw WrongPassphraseError, NOT CorruptedDataError
        expect(e.name).toBe('WrongPassphraseError');
      }
    });
  });
});
