import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { getVaultDatabase } from '@/core/database/dexie';

describe('Debug vault init', () => {
  beforeEach(async () => {
    const db = getVaultDatabase();
    await db.profiles.clear();
    await db.vault.clear();
  });

  it('should create vault with passphrase and unlock', async () => {
    const repo = new ProfilesRepository();
    await repo.createVault('test-password', 'test-password');
    await repo.unlockVault('test-password');
    expect(repo.isUnlocked()).toBe(true);
  });

  it('should fail to unlock with wrong passphrase', async () => {
    const repo = new ProfilesRepository();
    await repo.createVault('test-password', 'test-password');
    await repo.lock();
    await expect(repo.unlockVault('wrong-password')).rejects.toThrow();
  });
