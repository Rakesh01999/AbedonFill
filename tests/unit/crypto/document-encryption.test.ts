import { describe, it, expect } from 'vitest';
import {
  base64ToBytes,
  bytesToBase64,
  decryptString,
  deriveKey,
  encryptString,
} from '@/core/crypto/crypto';

/** Regression: binary -> base64 used to spread the whole buffer into
 *  String.fromCharCode(...), which overflows the call stack for a
 *  document-sized payload (the Documents "Add document" failure). */
describe('large binary document encryption', () => {
  it('base64-encodes a document-sized byte array in bounded chunks', () => {
    const bytes = new Uint8Array(2_700_000);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 256;

    const encoded = bytesToBase64(bytes);
    const decoded = new Uint8Array(base64ToBytes(encoded));

    expect(encoded.length).toBeGreaterThan(bytes.length);
    expect(decoded.length).toBe(bytes.length);
    expect(decoded[0]).toBe(bytes[0]);
    expect(decoded[123_456]).toBe(bytes[123_456]);
    expect(decoded[decoded.length - 1]).toBe(bytes[bytes.length - 1]);
  });

  it('encrypts and decrypts a 2 MB document payload (base64-sized)', async () => {
    // 2 MB file -> ~2.67 MB base64 string, which is what encryptString receives.
    const plaintext = 'A'.repeat(2_670_000);
    const key = await deriveKey('document-test-passphrase', new Uint8Array(16).buffer);

    const { encryptedBlob, iv } = await encryptString(key, plaintext);
    expect(encryptedBlob.length).toBeGreaterThan(plaintext.length);

    const decrypted = await decryptString(key, encryptedBlob, iv);
    expect(decrypted.length).toBe(plaintext.length);
    expect(decrypted).toBe(plaintext);
  }, 30_000);
});
