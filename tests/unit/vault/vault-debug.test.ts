import { describe, it, expect, beforeEach } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { getVaultDatabase } from '@/core/database/dexie';

describe('Vault debug clear', () => {
  beforeEach(async () => {
    const db = getVaultDatabase();
    console.log('About to clear profiles...');
    await db.profiles.clear();
    console.log('Profiles cleared');
    console.log('About to clear vault...');
    await db.vault.clear();
    console.log('Vault cleared');
  });

  it('should pass', async () => {
    expect(true).toBe(true);
  });
});
