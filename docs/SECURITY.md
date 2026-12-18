# AbedonFill — Security

Last reviewed: **2026-12-18**. This document states what the code actually
does and what remains unresolved. It deliberately does not claim audits,
algorithms or recovery capabilities that are not implemented.

> **v0.1.0 is a controlled beta, not a security certification.** Known
> limitations remain (see §9). Do not store highly sensitive personal
> information, and keep a verified encrypted backup of anything you enter.

## 1. Threat model

AbedonFill handles highly sensitive applicant data (identity numbers, date of
birth, contact details, addresses, education/experience, documents, job
applications). Its security goal is confidentiality and integrity on a
single-user device, with no server-side trust.

| Threat | Mitigation | Residual risk |
|---|---|---|
| Local attacker reading disk/IndexedDB | AES-256-GCM encryption at rest; key only in worker memory or wrapped by a device/passphrase key | Convenience Mode allows reopening without a passphrase on the same machine |
| Malicious web page | Content script runs in the isolated world; page never receives extension code or vault data; writer dispatches ordinary events | A compromised content script could message the worker (see F-09) |
| XSS/bug in extension UI | React text rendering; no remote code; strict CSP | Extension pages can request decrypted data by design |
| Malicious/compromised backup or JSON file | Version checks, size/depth limits, field whitelisting, prototype-pollution rejection, full decrypt/validate before atomic write | A user-chosen weak backup passphrase is offline-brute-forceable |
| Network attacker | No remote network calls; SMS gateway is local/LAN only | Gateway uses HTTP on the LAN (design limitation) |
| Supply chain | No remote code, pinned lockfile, vendored runtimes | Third-party vendor assets are not independently audited |
| Lost passphrase | Backups, recovery-share UI | Recovery shares do not currently restore access (F-04) |

Non-goals: multi-user access control, protection against an attacker who
already controls the unlocked browser profile or the OS account, and server
side storage.

## 2. Assets and trust boundaries

Assets: vault data key, master passphrase, decrypted profile/tracker data,
documents, backup files, SMS pairing/device/control tokens, SMS message bodies.

Trust boundaries:
- **Service worker** (trusted): owns the vault key and repository.
- **Extension pages** (trusted): can request decrypted data.
- **Content script** (semi-trusted, isolated world): receives approved values
  only; no vault access.
- **Web page** (untrusted): only sees DOM events.
- **Native Messaging host** (separate process): fixed command allowlist; holds
  the gateway control token.
- **Local SMS gateway / phone** (LAN): token-authenticated HTTP.

## 3. Encryption and key lifecycle

- PBKDF2-HMAC-SHA-256, 100,000 iterations, per-vault 16-byte salt → AES-256-GCM
  key. This is the **only working KDF**. Argon2id is declared in the types but
  WebCrypto has no Argon2id; selecting it throws (F-05).
- Record encryption: AES-GCM with a random 96-bit IV per value; stored as
  `"<base64 ciphertext>|<base64 iv>"`.
- Unlock verification: an AES-GCM verifier blob; failure → `WrongPassphraseError`,
  key cleared, state locked. Legacy vaults without a verifier fall back to
  reading a record and structural corruption checks.
- Key lifecycle: random data key created with the vault; `rotateKey()`
  re-encrypts all profiles under a new key and increments the key version;
  `lock()` drops the key reference and zeroes the raw key buffer (best effort in
  JavaScript).
- **Convenience Mode** (default): data key wrapped by a non-extractable device
  CryptoKey in IndexedDB → reopens after a restart without a prompt.
- **Protected Mode**: data key wrapped by the passphrase-derived key, memory
  only → worker restart re-locks.
- Mode changes re-wrap the same data key; no data re-encryption.

## 4. Auto-Lock

`vaultSecurityEnabled` (manual Lock/Unlock) and `autoLockEnabled` (inactivity)
are independent and both default to **off**. Only when both are on does the
worker arm a `chrome.alarms` deadline (5/10/15/30 min) stored as timestamps in
`chrome.storage.session`; pages report activity, and lock state is broadcast.
`enforceAutoLock()` is the single authority and purges stale state when either
setting is off. In Convenience Mode an explicit lock is skipped so the vault
stays available. Browser expiry behaviour has not been verified end-to-end
(F-06).

## 5. Backup security

- Encrypted backup schema v2 carries profiles and tracker rows as ciphertext,
  with KDF salt and an optional data key wrapped under the backup passphrase.
- Restore validates the manifest, rejects versions newer than 2, decrypts and
  validates every record, re-encrypts under the current vault key and writes
  both stores in one Dexie transaction.
- v1 profile-only backups remain restorable.
- Documents are metadata-only in backups.
- Plaintext JSON transfer is a separate, explicitly warned feature; imports
  are previewed, duplicate-aware and never overwrite.

## 6. Sensitive-field policy

Hard skips: password, CAPTCHA, OTP, payment, file, hidden, disabled,
read-only. Sensitive canonicals (NID, passport, date of birth, names, gender,
nationality, parent/spouse names, birth registration) are classified
`Needs review`, never auto-`Confirmed` by the fill planner. The popup's
one-click policy then promotes `Needs review` entries with confidence ≥ 0.8,
including sensitive ones (F-08). Values are never displayed in the results
drawer, and no form is ever submitted.

## 7. Host permissions and injection

No `<all_urls>` and no declarative content scripts. Optional http/https/file
host access is requested at the Autofill click; `file://` additionally requires
Chrome's per-extension file-access toggle. `activeTab` can also grant access.
Injection uses `chrome.scripting.executeScript` with the local
`assets/content.js` bundle.

## 8. SMS gateway and Native Messaging

- Native host registered for the exact extension origin (`allowed_origins`, no
  wildcard), fixed command allowlist, 1 MB message cap, single-instance PID
  lock, no background process after Chrome disconnects.
- The control token is generated with `crypto.randomBytes`, passed to the
  gateway over stdin, held in host memory, never sent to the extension or
  written to disk.
- Pairing tokens are 256-bit, five-minute, single-use. Device tokens are stored
  hashed (SHA-256, mode 0600) in `~/.abedonfill-sms`.
- CORS is restricted to extension/same origin; the gateway binds loopback by
  default and only exposes the LAN when the user explicitly enables it.
- SMS bodies stay in memory (50-message cap, 15-minute retention) and are
  dropped on save/discard.
- The gateway uses HTTP on the LAN because the phone cannot trust a
  self-signed certificate without extra setup; use only on a trusted network.
- The Android companion is a separate, unbuilt project here; its real-device
  behaviour is unverified.

## 9. Findings

Severity reflects realistic impact in this single-user, local-first design.
This is an internal review, **not** a formal external audit.

| ID | Severity | Finding | Evidence | Release blocker |
|---|---|---|---|---|
| F-01 | High | `ProfilesRepository.create()` falls back to `initialize('default-password')` when no key is set | Code; only unit tests rely on it, the UI unlocks first | Yes (latent) |
| F-02 | High | Backup passphrase accepts any non-empty string, no confirmation; a typo can make a backup unrecoverable | Options calls `exportBackupJson` after a non-empty check | Yes |
| F-03 | High | `restoreBackup` uses the manifest salt but ignores `manifest.kdf.iterations` (calls `deriveKey` with defaults) | `src/core/backup/export.ts` | Yes (compatibility) |
| F-04 | High | Recovery shares are not cryptographically meaningful: `recoverWithShares` re-derives from the original passphrase and never combines the shares | `src/core/repositories/profiles.ts` | Yes (misleading security feature) |
| F-05 | Medium | Argon2id is declared but throws (no WebCrypto support); PBKDF2 only | `src/core/crypto/crypto.ts` | No (document it or remove the option) |
| F-06 | Medium | Auto-Lock/session behaviour is unverified; dead session scaffolding was removed, but browser expiry needs a test | No automated coverage; vault suites time out | No, but verify before launch |
| F-07 | Medium | Vault/backup/transfer automated coverage is effectively absent (IndexedDB mock timeouts, third-party specs collected) | `npm test` 32 failed / 244 passed | Yes for regression confidence |
| F-08 | Medium | Policy discrepancy: the popup one-click approves sensitive `Needs review` fields at confidence ≥ 0.8, although the field policy and project rule say sensitive fields require explicit review | `src/popup/main.tsx` | Decision needed |
| F-09 | Low | The worker message router does not validate the sender; any extension context (including the content script) can call the vault API. The page cannot reach the isolated world, so this is defense-in-depth | `chrome.runtime.onMessage` handler | No |
| F-10 | Low | `nativeMessaging` is a broad permission and `wasm-unsafe-eval` is enabled for local OCR | `manifest.json` | No (feature-justified) |
| F-11 | Low | Backup excludes document contents (metadata only) | Backup path | No (document as limitation) |
| F-12 | Info | No remote code, telemetry or cloud sync; only local SMS gateway traffic | Source inspection | — |

Previously reported items that remain open are tracked in `docs/TASKS.md`
(P0/P1). The dated internal audit that produced many of these findings was
removed during documentation consolidation; its still-relevant conclusions are
preserved here and in `TASKS.md`.

## 10. Release security requirements

Before a public launch:

1. F-01: remove the default-password fallback with a test refactor.
2. F-02/F-03: enforce a strong backup passphrase with confirmation; honour the
   manifest KDF parameters.
3. F-04: either make recovery shares restore access or remove/relabel the
   recovery UI.
4. F-05: implement Argon2id properly or remove it from the option surface.
5. F-07: repair the vault test infrastructure so regression coverage exists.
6. F-08: decide and document the one-click policy for sensitive fields.
7. F-06: verify Auto-Lock expiry in a real browser.
8. Complete a dependency audit and a documented privacy threat-model review.

## 11. Reporting

Report vulnerabilities privately to the project maintainers. Do not disclose
publicly until they have been addressed. `LICENSE` is MIT; `docs/PRIVACY.md` is
the user-facing privacy policy and is kept unchanged.
