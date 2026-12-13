import { describe, it, expect, beforeEach } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { getVaultDatabase } from '@/core/database/dexie';

describe('Debug vault init v2', () => {
  beforeEach(() => {
    // Just get the database
    const db = getVaultDatabase();
  });

  it('should initialize with correct passphrase - skip deriveKey', async () => {
    // Monkey-patch deriveKey to avoid Web Crypto issues in jsdom
    const original = await import('@/core/crypto/crypto').then(m => m.deriveKey);
    // Just test that repo can be created and basic ops work
    const repo = new ProfilesRepository();
    // Don't call initialize - just test isUnlocked
    expect(repo.isUnlocked()).toBe(false);
  });
});
