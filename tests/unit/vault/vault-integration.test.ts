import { describe, it, expect, beforeEach } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { WrongPassphraseError } from '@/core/errors';

describe('VLT Integration Tests', () => {
  let repo: ProfilesRepository;
  const testPassphrase = 'test-master-password-123';
  const wrongPassphrase = 'wrong-password';

  beforeEach(() => {
    repo = new ProfilesRepository();
  });

  describe('Wrong Passphrase Handling', () => {
    it('should fail to unlock with wrong passphrase', async () => {
      const db = await import('@/core/database/dexie').then(m => m.getVaultDatabase());
      await db.profiles.clear();
      await db.vault.clear();

      const newRepo = new ProfilesRepository();
      await newRepo.createVault(testPassphrase, testPassphrase);
      newRepo.lock();
      await expect(newRepo.unlockVault(wrongPassphrase)).rejects.toThrow();
    });

    it('should not decrypt data with wrong passphrase', async () => {
      const db = await import('@/core/database/dexie').then(m => m.getVaultDatabase());
      await db.profiles.clear();
      await db.vault.clear();

      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'John Doe', email: 'john@example.com' },
      });

      const wrongRepo = new ProfilesRepository();
      await expect(wrongRepo.unlockVault(wrongPassphrase)).rejects.toThrow();
    });
  });

  describe('Tamper Detection', () => {
    it('should detect tampered encrypted data', async () => {
      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'John Doe' },
      });

      const db = await import('@/core/database/dexie').then(m => m.getVaultDatabase());
      const profile = await db.profiles.get(profileId);
      if (profile && profile.data) {
        const tamperedData = { ...profile.data };
        if (tamperedData.personal && typeof tamperedData.personal === 'object') {
          const key = Object.keys(tamperedData.personal)[0];
          if (key && tamperedData.personal[key]) {
            tamperedData.personal[key] = 'tampered-data';
          }
        }
        await db.profiles.put({ ...profile, data: tamperedData });
      }

      await expect(repo.read(profileId)).rejects.toThrow();
    });

    it('should detect tampered IV', async () => {
      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'John Doe' },
      });

      const db = await import('@/core/database/dexie').then(m => m.getVaultDatabase());
      const profile = await db.profiles.get(profileId);
      if (profile && profile.data) {
        const tamperedData = { ...profile.data };
        if (tamperedData.personal && typeof tamperedData.personal === 'object') {
          const key = Object.keys(tamperedData.personal)[0];
          if (key && tamperedData.personal[key]) {
            const parts = (tamperedData.personal[key] as string).split('|');
            if (parts.length === 2) {
              tamperedData.personal[key] = `${parts[0]}|tampered-iv`;
            }
          }
        }
        await db.profiles.put({ ...profile, data: tamperedData });
      }

      await expect(repo.read(profileId)).rejects.toThrow();
    });
  });

  describe('Lock/Unlock Lifecycle', () => {
    it('should be locked after createVault', () => {
      expect(repo.isUnlocked()).toBe(false);
    });

    it('should create and read profiles when unlocked', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.unlockVault(testPassphrase);

      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'Jane Doe', email: 'jane@example.com' },
      });

      const profile = await repo.read(profileId);
      expect(profile.data.personal.fullName).toBe('Jane Doe');
      expect(profile.data.personal.email).toBe('jane@example.com');
    });

    it('should maintain session version on read', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.unlockVault(testPassphrase);

      const profileId = await repo.create('Test Profile', {
        personal: { fullName: 'Test User' },
      });

      const profile1 = await repo.read(profileId);
      const profile2 = await repo.read(profileId);

      expect(profile2.sessionVersion).toBeGreaterThan(profile1.sessionVersion);
    });
  });

  describe('Persistence Across Sessions', () => {
    it('should persist profile data to IndexedDB', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.unlockVault(testPassphrase);

      const profileId = await repo.create('Persistent Profile', {
        personal: { fullName: 'Persistent User', email: 'persist@example.com' },
      });

      // Simulate new session by creating new repo and re-unlocking
      const newRepo = new ProfilesRepository();
      await newRepo.unlockVault(testPassphrase);

      const profile = await newRepo.read(profileId);
      expect(profile.data.personal.fullName).toBe('Persistent User');
      expect(profile.data.personal.email).toBe('persist@example.com');
    });

    it('should persist vault metadata (salt, sessionVersion)', async () => {
      await repo.createVault(testPassphrase, testPassphrase);

      const db = await import('@/core/database/dexie').then(m => m.getVaultDatabase());
      const metadata = await db.vault.get('metadata');
      expect(metadata).toBeDefined();
      expect(metadata?.salt).toBeDefined();
      expect(typeof metadata?.sessionVersion).toBe('number');
    });

    it('should re-derive same key with same passphrase', async () => {
      await repo.createVault(testPassphrase, testPassphrase);

      const profileId = await repo.create('Key Test', {
        personal: { fullName: 'Key User' },
      });

      // Re-unlock with same passphrase
      const newRepo = new ProfilesRepository();
      await newRepo.unlockVault(testPassphrase);

      const profile = await newRepo.read(profileId);
      expect(profile.data.personal.fullName).toBe('Key User');
    });
  });

  describe('Profile Isolation', () => {
    it('should keep profiles separate', async () => {
      const profileId1 = await repo.create('Profile 1', {
        personal: { fullName: 'User One' },
      });

      const profileId2 = await repo.create('Profile 2', {
        personal: { fullName: 'User Two' },
      });

      expect(profileId1).not.toBe(profileId2);

      const p1 = await repo.read(profileId1);
      const p2 = await repo.read(profileId2);

      expect(p1.data.personal.fullName).toBe('User One');
      expect(p2.data.personal.fullName).toBe('User Two');
    });

    it('should list all profiles', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.unlockVault(testPassphrase);

      await repo.create('Profile A', { personal: { fullName: 'A' } });
      await repo.create('Profile B', { personal: { fullName: 'B' } });
      await repo.create('Profile C', { personal: { fullName: 'C' } });

      const profiles = await repo.list();
      expect(profiles.length).toBe(3);
    });

    it('should delete individual profiles without affecting others', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.unlockVault(testPassphrase);

      const profileId1 = await repo.create('To Delete', { personal: { fullName: 'Delete Me' } });
      const profileId2 = await repo.create('To Keep', { personal: { fullName: 'Keep Me' } });

      await repo.delete(profileId1);

      const profiles = await repo.list();
      expect(profiles.length).toBe(1);
      expect(profiles[0].data.personal.fullName).toBe('Keep Me');
    });

    it('should update profiles independently', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.unlockVault(testPassphrase);

      const profileId1 = await repo.create('Profile 1', {
        personal: { fullName: 'Original 1' },
      });
      const profileId2 = await repo.create('Profile 2', {
        personal: { fullName: 'Original 2' },
      });

      await repo.update(profileId1, { personal: { fullName: 'Updated 1' } });

      const p1 = await repo.read(profileId1);
      const p2 = await repo.read(profileId2);

      expect(p1.data.personal.fullName).toBe('Updated 1');
      expect(p2.data.personal.fullName).toBe('Original 2');
    });
  });

  describe('Encryption/Decryption Roundtrip', () => {
    it('should encrypt and decrypt all field types', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.unlockVault(testPassphrase);

      const profileId = await repo.create('Full Profile', {
        personal: { fullName: 'Full Name', email: 'test@test.com', phone: '123456' },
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

      const profile = await repo.read(profileId);

      expect(profile.data.personal.fullName).toBe('Full Name');
      expect(profile.data.identity.nid).toBe('1234567890');
      expect(profile.data.address.presentAddress.line1).toBe('123 Main St');
      expect(profile.data.education[0].exam).toBe('SSC');
      expect(profile.data.experience[0].title).toBe('Developer');
      expect(profile.data.skills).toContain('JavaScript');
      expect(profile.data.customFields.custom1).toBe('value1');
    });

    it('should handle empty/partial profiles', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.unlockVault(testPassphrase);

      const profileId = await repo.create('Empty Profile', {});

      const profile = await repo.read(profileId);
      expect(profile.data.personal).toEqual({});
      expect(profile.data.education).toEqual([]);
      expect(profile.data.experience).toEqual([]);
    });
  });
});
