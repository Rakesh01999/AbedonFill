import { describe, it, expect, beforeEach } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';

describe('Vault init test', () => {
  beforeEach(() => {
    // Repository starts in locked state; DB setup handled per-test
  });

  it('should create repository with locked state', () => {
    const repo = new ProfilesRepository();
    expect(repo.isUnlocked()).toBe(false);
    expect(repo.getLockState()).toBe('locked');
  });

  it('createVault validates empty passphrase throws error', async () => {
    const repo = new ProfilesRepository();
    await expect(repo.createVault('', '')).rejects.toThrow('Passphrase is required');
  });

  it('createVault validates minimum 12 characters', async () => {
    const repo = new ProfilesRepository();
    await expect(repo.createVault('short', 'short')).rejects.toThrow('Passphrase must be at least 12 characters long');
  });

  it('createVault validates passphrases must match', async () => {
    const repo = new ProfilesRepository();
    await expect(repo.createVault('test-password', 'different')).rejects.toThrow('Passphrases do not match');
  });

  it('createVault succeeds with valid passphrases 12+ chars', async () => {
    const repo = new ProfilesRepository();
    await repo.createVault('test-password-123', 'test-password-123');
    expect(repo.isUnlocked()).toBe(true);
    expect(repo.getLockState()).toBe('unlocked');
  });

  it('wrong passphrase fails to unlock after lock', async () => {
    const repo = new ProfilesRepository();
    await repo.createVault('test-password-123', 'test-password-123');
    repo.lock();
    await expect(repo.unlockVault('wrong-passphrase')).rejects.toThrow();
  });
});
