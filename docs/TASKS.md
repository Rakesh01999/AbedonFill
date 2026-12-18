# AbedonFill — Tasks and Roadmap

Last reconciled: **2026-12-18**. Only outstanding work is listed; completed
implementation history was removed during documentation consolidation.
Security finding IDs (`F-xx`) refer to `docs/SECURITY.md`.

Status: ⚪ planned · 🔵 in progress · 🟡 implemented, verification pending ·
⏸ deferred · ⛔ blocked.

## P0 — Release blockers

| ID | Status | Task | Evidence / exit criteria |
|---|---|---|---|
| TST-02 | ⚪ | Replace the hand-rolled IndexedDB mock (e.g. `fake-indexeddb`) so vault suites run. | Current: vault/options suites time out; vault/backup/transfer have no effective automated coverage. Exit: those suites pass. |
| TST-03 | ⚪ | Add `**/node_modules/**` to the Vitest `exclude` list. | Third-party specs under `node_modules` are currently collected and fail. |
| TST-04 | ⚪ | Fix or remove the truncated `tests/unit/vault/debug-test.test.ts`; retire the `debug*` suites once real vault tests run. | esbuild "Unexpected end of file". |
| SEC-11 | ⚪ | Remove the `initialize('default-password')` fallback from `ProfilesRepository.create()` and refactor the tests that rely on it. | F-01. |
| SEC-12 | ⚪ | Enforce a strong backup passphrase with confirmation; honour `manifest.kdf.iterations` on restore. | F-02/F-03. |
| REL-07 | 🔵 | Distribution: Chrome Web Store registration (D-4) or documented GitHub-only install. | No store listing yet. |

## P1 — Core correctness and security

| ID | Status | Task | Evidence / exit criteria |
|---|---|---|---|
| SEC-01 | ⚪ | Argon2id: implement properly or remove the declared option. | F-05; PBKDF2 is the only working KDF. |
| SEC-04 | ⚪ | Browser-verify Auto-Lock expiry and Protected/Convenience lock behaviour. | F-06; no automated coverage. |
| SEC-05 | ⚪ | Strengthen crypto test coverage (nonce/IV uniqueness, tamper cases) once the test environment allows. | Per-operation random IVs exist; no counter. |
| SEC-08 / SEC-13 | ⚪ | Make recovery shares restore access, or remove/relabel the recovery UI. | F-04; `recoverWithShares` ignores the shares. |
| SEC-14 | ⚪ | Decide and document the one-click policy for sensitive fields (current popup promotes `Needs review` at confidence ≥ 0.8). | F-08. |
| REL-02 | ⚪ | Privacy threat-model verification against the implementation. | No tracked verification document. |
| REL-06 | ⚪ | Dependency/crypto audit sign-off. | No formal audit completed. |
| CV-02 | 🟡 | OCR accuracy on real low-quality scans. | Generated PDFs verified; real scans manual only. |

## P2 — Integrations, platform and verification

| ID | Status | Task | Evidence / exit criteria |
|---|---|---|---|
| SMS-03 | ⛔ | Build and run the Android companion. | No Android SDK/device in this environment. |
| SMS-04 | ⛔ | Real Android device pairing + SMS round-trip. | Requires hardware and a carrier. |
| NM-04 | ⚪ | macOS/Linux Native Messaging hosts and installers. | Windows only today. |
| FND-07 / REL-03 | ⚪ | WCAG 2.2 AA / keyboard accessibility audit. | Modal focus management exists; no audit. |
| VLT-04 | 🟡 | E2E for document attach/list/delete. | UI and worker actions exist; no e2e. |
| ARC-02 | ⚪ | Wire BD reference data into address forms. | `bd-reference-data.ts` is unused. |

## P3 — Optional

| ID | Status | Task | Note |
|---|---|---|---|
| SYC-01 / SYC-02 | ⏸ | Optional BYOS/cloud sync. | Deferred by design; local-only mode is functional. |
| ARC-01 | ⚪ | Remove the unused duplicate classifier `matching/confidence.ts`. | Runtime-unused, but two test files import it. |
| SEC-09 | ⏸ | Revisit schema validation. | Zod was removed; hand-written checks remain. |
| AFE-09 (legacy) | ⏸ | File-upload autofill of vault documents. | File inputs are hard-skipped. |

## Open architecture decisions

- **D-1 Argon2id** — reopened; not implemented (SEC-01).
- **D-2 Unlock model** — resolved: passphrase unlock with Convenience Mode
  (device-wrapped key) or Protected Mode (passphrase-wrapped key); Auto-Lock is
  independent and off by default. Browser verification pending (SEC-04).
- **D-4 Distribution** — Chrome Web Store registration pending; GitHub-only
  install is the fallback (REL-07).
- **D-6 Sync conflict resolution** — deferred with optional sync.

## Verified baseline

The core product surface is implemented and was verified in prior work:
vault encryption and key rotation, profiles/documents/tracker, backup/restore
(v1+v2), JSON transfer, one-click autofill with results tracking, CV/PDF import
with lazy OCR, Teletalk/NDR mapping (live run 76 filled / 3 skipped / 0 failed),
English/Bangla localization, popup/options/side panel, and the Windows SMS
Companion. The P0/P1 items above are what keeps that from being release-ready.
