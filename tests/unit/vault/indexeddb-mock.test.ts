import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getVaultDatabase } from '@/core/database/dexie';

describe('IndexedDB mock test', () => {
  beforeEach(() => {
    // Just check if getVaultDatabase works
    const db = getVaultDatabase();
    expect(db).toBeDefined();
  });

  it('database instance creation', () => {
    const db = getVaultDatabase();
    expect(db).toBeDefined();
  });
});
