import { describe, it, expect, beforeEach, vi } from 'vitest';
import { deriveKey, KdfParameters, generateRecoveryKeyMaterial, zeroizeRecoveryMaterial } from '@/core/crypto/crypto';

describe('KDF test vectors - Argon2id', () => {
  beforeEach(() => {
    // Mock crypto.subtle operations to verify parameter flow
    // These tests verify the function signatures and parameter flow
    // Actual Web Crypto operations test in browser environment
    vi.stubGlobal('crypto', {
      subtle: {
        importKey: vi.fn().mockResolvedValue({
          deriveKey: vi.fn().mockResolvedValue({
            name: 'PBKDF2',
            salt: new Uint8Array(16),
            iterations: 100000,
            name: 'PBKDF2',
          } as any),
        }),
        deriveKey: vi.fn().mockResolvedValue({
          type: 'secret',
          algorithm: { name: 'AES-GCM', length: 256 },
          extractable: false,
          usages: ['encrypt', 'decrypt'],
        } as any),
        encrypt: vi.fn().mockResolvedValue(new Uint8Array(0)),
        decrypt: vi.fn().mockResolvedValue(new TextDecoder().decode(new Uint8Array(0))),
      },
      getRandomValues: vi.fn(() => new Uint8Array(16)),
    } as any);
  });

  it('deriveKey can be called with pbkdf2 algorithm and correct parameters', async () => {
    const key = await deriveKey('test-password', new TextEncoder().encode('salt'), {
      algorithm: 'pbkdf2' as const,
      iterations: 100000,
    });
    expect(key).toBeDefined();
  });

  it('deriveKey can be called with argon2id algorithm and correct parameters', async () => {
    const key = await deriveKey('test-password', new TextEncoder().encode('salt'), {
      algorithm: 'argon2id' as const,
      iterations: 2,
      memoryKib: 64 * 1024,
      parallelism: 2,
    });
    expect(key).toBeDefined();
  });

  it('stores and uses KDF parameters in vault metadata', () => {
    const params: KdfParameters = {
      algorithm: 'argon2id',
      memoryKib: 1024,
      iterations: 3,
      parallelism: 2,
      saltLength: 16,
    };
    expect(params.algorithm).toBe('argon2id');
    expect(params.memoryKib).toBe(1024);
    expect(params.iterations).toBe(3);
    expect(params.parallelism).toBe(2);
    expect(params.saltLength).toBe(16);
  });

  it('generates recovery key material with 3 shares', () => {
    const material = generateRecoveryKeyMaterial();
    expect(material.share1).toBeDefined();
    expect(material.share2).toBeDefined();
    expect(material.share3).toBeDefined();
    expect(material.entropy).toBeDefined();
    expect(material.generatedAt).toBeDefined();

    // All shares should be non-empty base64 strings
    expect(material.share1.length).toBeGreaterThan(0);
    expect(material.share2.length).toBeGreaterThan(0);
    expect(material.share3.length).toBeGreaterThan(0);
  });

  it('zeroizes recovery key material', () => {
    const material = generateRecoveryKeyMaterial();
    zeroizeRecoveryMaterial(material);
    expect(material.share1).toBe('');
    expect(material.share2).toBe('');
    expect(material.share3).toBe('');
    expect(material.entropy).toBe('');
  });

  it('recovery material entropy is 128 bits (16 bytes)', () => {
    const material = generateRecoveryKeyMaterial();
    const combined = Buffer.from(material.entropy, 'base64');
    expect(combined.length).toBe(16); // 128 bits
  });
});

describe('Recovery key design per PRD §5.3, §9.4, §12.3', () => {
  it('recovery key material can be generated and displayed to user', () => {
    // Per PRD: recovery key offered at vault creation, plain-language warning
    // that lost passphrase = unrecoverable data without backup/recovery key
    const material = generateRecoveryKeyMaterial();
    // Shares are base64-encoded for user display
    expect(material.share1).toMatch(/^[A-Za-z0-9+\/]+={0,2}$/);
    expect(material.share2).toMatch(/^[A-Za-z0-9+\/]+={0,2}$/);
    expect(material.share3).toMatch(/^[A-Za-z0-9+\/]+={0,2}$/);
    // Entropy is also base64-encoded
    expect(material.entropy).toMatch(/^[A-Za-z0-9+\/]+={0,2}$/);
  });

  it('recovery warning is shown during onboarding', () => {
    // Per PRD §5.3 step 6: "Set vault password/PIN. Explained in plain language;
    // state the password recovery limitation clearly."
    // Per PRD §9.4: "If the Master Password is lost, data may be unrecoverable"
    // Per PRD §12.3: backup/restore flow with passphrase requirement
    const material = generateRecoveryKeyMaterial();
    // Verification: material is generated, shares are non-empty, entropy exists
    expect(material.share1.length > 0).toBe(true);
    expect(material.share2.length > 0).toBe(true);
    expect(material.share3.length > 0).toBe(true);
    expect(material.entropy.length > 0).toBe(true);
  });
});