import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { getVaultDatabase } from '@/core/database/dexie';

describe('Debug vault init', () => {
  beforeEach(async () => {
    const db = getVaultDatabase();
    await db.profiles.clear();
    await db.vault.clear();
  });

  it('should initialize with correct passphrase - simple', async () => {
    const repo = new ProfilesRepository();
    await repo.initialize('test-password');
    expect(repo.isUnlocked()).toBe(true);
  });

  it('should create and read profile', async () => {
    const repo = new ProfilesRepository();
    await repo.initialize('test-password');
    const id = await repo.create('Test', { personal: { fullName: 'Test' } });
    const profile = await repo.read(id);
    expect(profile.data.personal.fullName).toBe('Test');
  });
});
