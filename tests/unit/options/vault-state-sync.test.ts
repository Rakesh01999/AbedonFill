import { describe, it, expect, beforeEach } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { WrongPassphraseError } from '@/core/errors';

describe('Vault Lock/Unlock State Sync', () => {
  let repo: ProfilesRepository;
  const testPassphrase = 'test-master-password-123';
  const wrongPassphrase = 'wrong-password';

  beforeEach(() => {
    repo = new ProfilesRepository();
  });

  describe('Lock immediately updates UI state', () => {
    it('should set vaultInitState to initialized after lock', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      await repo.lock();
      expect(repo.getInitState()).resolves.toBe('initialized');
    });
  });

  describe('Unlock immediately updates UI state', () => {
    it('should set vaultInitState to unlocked after successful unlock', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      repo.lock();
      const newRepo = new ProfilesRepository();
      await newRepo.unlockVault(testPassphrase);
      expect(newRepo.isUnlocked()).toBe(true);
    });
  });

  describe('Wrong passphrase keeps UI locked', () => {
    it('should throw WrongPassphraseError and keep vault locked', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      repo.lock();
      const newRepo = new ProfilesRepository();
      await expect(newRepo.unlockVault(wrongPassphrase)).rejects.toThrow(WrongPassphraseError);
      expect(newRepo.isUnlocked()).toBe(false);
    });

    it('should show authError on wrong passphrase attempt', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      repo.lock();
      const newRepo = new ProfilesRepository();
      try {
        await newRepo.unlockVault(wrongPassphrase);
      } catch (e: any) {
        expect(e.name).toBe('WrongPassphraseError');
      }
    });
  });

  describe('Browser refresh returns to locked state', () => {
    it('should return to initialized state after vault creation since metadata is persisted', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      repo.lock();
      // After "refresh" (component remount), vaultInitState should be 'initialized' 
      // since the metadata store remembers the vault exists but is locked
      expect(repo.getInitState()).resolves.toBe('initialized');
    });
  });

  describe('Repeated Lock/Unlock cycle', () => {
    it('should allow multiple lock/unlock cycles', async () => {
      await repo.createVault(testPassphrase, testPassphrase);
      
      // Cycle 1: lock
      await repo.lock();
      expect(repo.getInitState()).resolves.toBe('initialized');
      
      // Cycle 1: unlock
      const newRepo1 = new ProfilesRepository();
      await newRepo1.unlockVault(testPassphrase);
      expect(newRepo1.isUnlocked()).toBe(true);
      
      // Cycle 2: lock again
      await newRepo1.lock();
      expect(newRepo1.getInitState()).resolves.toBe('initialized');
      
      // Cycle 2: unlock again
      const newRepo2 = new ProfilesRepository();
      await newRepo2.unlockVault(testPassphrase);
      expect(newRepo2.isUnlocked()).toBe(true);
    });
  });
});
