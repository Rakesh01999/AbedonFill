import { describe, it, expect, beforeEach } from 'vitest';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { getVaultDatabase } from '@/core/database/dexie';

describe('Vault init test', () => {
  beforeEach(() => {
    const db = getVaultDatabase();
    // Clear before each test
    db.profiles.clear();
    db.vault.clear();
  });

  it('should initialize with passphrase', async () => {
    // Mock deriveKey to avoid Web Crypto issues in jsdom
    const originalDeriveKey = await import('@/core/crypto/crypto').then(m => m.deriveKey);
    
    // Temporarily override deriveKey
    // @ts-expect-error - we're monkey-patching for testing
    global.crypto = {
      subtle: {
        importKey: async () => ({
          deriveKey: async () => new Promise(resolve => resolve({ 
            name: 'AES-GCM', 
            hash: { name: 'SHA-256' } 
          } as any)),
          deriveBits: async () => new Promise(resolve => resolve(new Uint8Array(0))),
        }),
        encrypt: async () => new Promise(resolve => resolve(new Uint8Array(0))),
        decrypt: async () => new Promise(resolve => resolve(new Uint8Array(0))),
      },
      getRandomValues: () => new Uint8Array(16),
    } as any;

    const repo = new ProfilesRepository();
    await repo.initialize('test-master-password-123');
    expect(repo.isUnlocked()).toBe(true);
  });
});
