# Security Policy

## Last Updated: December 2026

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
- Vault key derived via PBKDF2 with 100,000 iterations and SHA-256
- Per-vault salt stored in IndexedDB ensures unique key per installation
- AES-GCM provides authenticated encryption for profile data

### 2. Backup/Restore Security
- Backup manifests use the existing vault salt for key derivation
- Restore with incorrect passphrase results in WrongPassphraseError
- Backup schema version validation prevents incompatible restores (v1 and v2 accepted; newer rejected)
- Corrupted data detection throws CorruptedDataError
- Backup schema v2 adds tracker rows as AES-GCM ciphertext only; restore validates and decrypts the whole file before one atomic write, so a failure changes nothing

### 2b. Tracker and JSON Transfer
- Job-application records (company, contacts, notes, linked profile id) are encrypted with the vault key; only the opaque record id is plaintext at rest
- Plaintext JSON export/import is explicitly user-initiated, warned about in the UI, and never automatic
- Imports are size/depth limited, field-whitelisted, schema-versioned, preview-before-write, duplicate-aware and never overwrite existing records
- Imported values are rendered as text by React; job URLs are only turned into links when they are http(s)

### 3. Recovery Key Flow
- Recovery key material generates 3 CSPRNG shares
- Shares are zeroized from memory after user stores them securely
- Share combination assumes user remembers original passphrase
- Per PRD §9.4: if master passphrase is lost, data may be unrecoverable

### 4. Code Integrity
- No native code execution; all crypto via browser Web Crypto API
- No external cryptographic libraries bundled
- Source available under open-source license
- Regular security reviews of cryptographic implementation

## Report Security Issues
If you discover a security vulnerability in AbedonFill, please report it to the project maintainers. Do not disclose security issues publicly until they have been addressed.

## Known Limitations
- JSDOM/happy-dom sandbox does not fully replicate browser Web Crypto API
- IndexedDB operations in Vitest unit tests may timeout (workaround: use Playwright E2E tests)
- Recovery key flow assumes user remembers original passphrase