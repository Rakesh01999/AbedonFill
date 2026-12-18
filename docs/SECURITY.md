# Security Policy

## Last Updated: 2026-12-18

## Security Principles
AbedonFill follows security-by-design principles with emphasis on:
- Privacy-first approach: All data encryption occurs locally in the browser
- Minimal attack surface: No external dependencies for core cryptographic operations
- Defense in depth: Multiple layers of protection for user data

## Threat Model
- **Local adversary**: Vault data is encrypted at rest; without the master passphrase, data is inaccessible
- **Browser-based adversary**: Web Crypto API operations occur in sandboxed environment; IndexedDB access is scoped to the extension
- **Supply chain**: Extension is distributed as an unpacked Chrome extension; code integrity is verified by Chrome

## Security Controls

### 1. Vault Encryption
- Master passphrase is never stored or transmitted
- PBKDF2-HMAC-SHA-256 with 100,000 iterations and a per-vault 16-byte salt is
  the only working KDF; Argon2id is declared in the types but is **not
  implemented** (WebCrypto has no Argon2id)
- AES-256-GCM provides authenticated encryption for profile and tracker data
- **Convenience Mode** (default) wraps the random data key with a
  non-extractable device CryptoKey so the vault reopens after a restart;
  **Protected Mode** wraps it with the passphrase-derived key and keeps it in
  worker memory only
- Vault Security and Auto-Lock are independent settings; Auto-Lock is off by
  default

### 2. Backup/Restore Security
- Backups carry their KDF parameters (salt, iterations) and may carry a data key wrapped under the backup passphrase
- Restore with incorrect passphrase results in WrongPassphraseError
- Backup schema version validation prevents incompatible restores (v1 and v2 accepted; newer rejected)
- Corrupted data detection throws CorruptedDataError
- Backup schema v2 adds tracker rows as AES-GCM ciphertext only; restore validates and decrypts the whole file before one atomic write, so a failure changes nothing
- Caveat: the UI currently only requires a non-empty backup passphrase (no minimum length or confirmation). Use a long unique passphrase; a typo can make a backup unrecoverable.

### 2b. Tracker and JSON Transfer
- Job-application records (company, contacts, notes, linked profile id) are encrypted with the vault key; only the opaque record id is plaintext at rest
- Plaintext JSON export/import is explicitly user-initiated, warned about in the UI, and never automatic
- Imports are size/depth limited, field-whitelisted, schema-versioned, preview-before-write, duplicate-aware and never overwrite existing records
- Imported values are rendered as text by React; job URLs are only turned into links when they are http(s)

### 3. Recovery Key Flow
- Recovery key material generates 3 CSPRNG shares, displayed once and never stored
- Shares are cleared from memory after the user stores them (best-effort: JavaScript cannot guarantee zeroization)
- **Current limitation:** `recoverWithShares()` re-derives the key from the original passphrase and salt; the shares are validated but not cryptographically combined, so they do not by themselves restore access
- Per PRD §9.4: if master passphrase is lost, data may be unrecoverable

### 4. Code Integrity
- No native code execution; all crypto via browser Web Crypto API
- No external cryptographic libraries bundled
- Source available under the MIT license
- No formal external security audit has been completed; reviews so far are internal (see `docs/reports/POST_IMPLEMENTATION_AUDIT.md`)

## Report Security Issues
If you discover a security vulnerability in AbedonFill, please report it to the project maintainers. Do not disclose security issues publicly until they have been addressed.

## Known Limitations
- JSDOM/happy-dom sandbox does not fully replicate browser Web Crypto API
- IndexedDB operations in Vitest unit tests may time out against the hand-rolled mock (workaround: use Playwright E2E tests)
- Argon2id is not implemented; PBKDF2 is the only KDF
- Recovery shares do not currently restore access without the original passphrase
- Backup passphrase strength is not enforced by the UI
- The vault key is memory-only in Protected Mode, so a service-worker restart requires unlocking again