# AbedonFill — Project Tasks Tracker

Last reconciled: **2026-12-18** (documentation audit, phase 2).
Evidence base: current `src/`, `manifest.json`, `package.json`, the test run
recorded in `docs/reports/DOCUMENTATION_AUDIT.md`, and the implementation
reports under `docs/reports/`. Old reports were treated as leads, not proof:
each status below is backed by code and/or a named test/verification artifact.

## Status legend

| Status | Meaning |
|:--|:--|
| ✅ Completed and verified | Implemented and backed by tests or a recorded browser run. |
| 🟡 Implemented, verification pending | Code exists, but acceptance evidence is missing or only partial. |
| 🔵 In progress | Partially delivered, actively being finished. |
| ⚪ Planned | Not started; prioritized below. |
| ⏸ Deferred | Consciously postponed (optional or superseded). |
| ⛔ Blocked | Cannot proceed in this environment (hardware/SDK/external dependency). |

## Summary

82 unique tracked task items plus 6 architecture decisions (the historical
`AFE-09` id was reused for two different tasks; the old file-upload one is
labelled `AFE-09 (legacy)` below).

| Status | Tasks | Decisions |
|:--|--:|--:|
| ✅ Completed and verified | 55 | 3 |
| 🟡 Implemented, verification pending | 6 | 0 |
| 🔵 In progress | 1 | 0 |
| ⚪ Planned | 14 | 1 |
| ⏸ Deferred | 4 | 1 |
| ⛔ Blocked | 2 | 1 |

The headline "MVP complete" claim from earlier versions of this file was not
accurate. The product surface is largely implemented, but the automated vault
signal is red and several security/release items remain open.

## Prioritized remaining roadmap

Priorities: **P0** security, data integrity, critical reliability, release
blockers · **P1** core product correctness/compatibility · **P2** integrations
and platform support · **P3** optional improvements.

### P0

| Task | Why |
|:--|:--|
| TST-02 | Fix the hand-rolled IndexedDB mock (e.g. migrate to `fake-indexeddb`). The vault suites mostly time out, so vault/backup/transfer have no effective automated integration coverage. |
| TST-03 | Add `**/node_modules/**` to the Vitest `exclude` list; third-party spec files currently fail the run. |
| TST-04 | Remove or complete the truncated `tests/unit/vault/debug-test.test.ts`; retire the ad-hoc `debug*` suites once real vault tests run. |
| SEC-11 | Remove `ProfilesRepository.create()`'s `initialize('default-password')` fallback (requires refactoring the unit tests that rely on it). |
| SEC-12 | Backups accept a one-character passphrase with no confirmation; add a minimum length + confirmation, and verify restore honours the manifest's KDF parameters. |
| REL-07 | Distribution: Chrome Web Store registration (D-4) is pending; GitHub-only install is the fallback. |

### P1

| Task | Why |
|:--|:--|
| SEC-01 | Argon2id is declared but not implemented (WebCrypto has no Argon2id). Implement it properly or remove the option. |
| SEC-04 | Browser-verify Auto-Lock/session-expiry behaviour and delete the unused `SESSION_LIFETIME_MS`/`hasSessionExpired()` legacy code. |
| SEC-05 | Nonce strategy is random 96-bit IVs per operation (no per-key counter); cryptographic test coverage is limited by the test environment. |
| SEC-08 / SEC-13 | Recovery shares are generated and shown, but `recoverWithShares()` only re-derives the key from the original passphrase; the shares are not cryptographically combined. Make them meaningful or relabel the flow as advisory. |
| REL-02 | Privacy threat model has not been verified against the implementation in a tracked document. |
| REL-06 | No formal dependency/crypto audit sign-off; the 2026-12-17 post-implementation audit left open items. |
| CV-02 | OCR accuracy on real low-quality scans is a manual check. |
| SMS-02 | Gateway flow is tested, but the real phone round-trip is not (SMS-04). |

### P2

| Task | Why |
|:--|:--|
| SMS-03 / SMS-04 | Android app was never built or run (no SDK/device); real-device acceptance is required. |
| NM-04 | macOS/Linux Native Messaging hosts and installers. |
| FND-07 / REL-03 | WCAG 2.2 AA / keyboard accessibility audit (modal focus management exists; no audit). |
| VLT-04 | Document attach/delete works in the worker + Options UI, but there is no e2e for the flow. |
| ARC-02 | BD reference data (`localization/bd-reference-data.ts`) is not wired into address forms. |

### P3

| Task | Why |
|:--|:--|
| SYC-01 / SYC-02 | Optional BYOS/cloud sync; deferred by design (local-only mode is functional). |
| ARC-01 | Remove the unused duplicate classifier `matching/confidence.ts`. |
| SEC-09 | Zod validation was dropped; runtime shape checks are hand-written. Revisit only if validation debt grows. |
| AFE-09 (legacy) | File-upload autofill of vault documents; file inputs are currently hard-skipped. |

Blocked: SMS-03/SMS-04 (hardware/SDK), REL-07/D-4 (external registration).

---

## FR-to-Task Traceability Matrix

| Requirement | Description | Task ID(s) | Status |
|:---|:---|:---|:---|
| FR-001 | Bangla and English UI language selection | FND-04 | ✅ Completed |
| FR-002 | Local-first onboarding | FND-05, FND-06, VLT-01 | ✅ Completed |
| FR-003 | Vault lock/unlock | SEC-04 | 🟡 Implemented; auto-lock browser verification pending |
| FR-004 | Basic profile CRUD | VLT-03 | ✅ Completed |
| FR-005 | Education CRUD | VLT-03 | ✅ Completed |
| FR-006 | Document CRUD | VLT-04 | 🟡 Implemented; e2e pending |
| FR-007 | Encrypted backup export/import | SEC-06, SEC-07 | ✅ Completed |
| FR-008 | Generic form detection | AFE-01 | ✅ Completed |
| FR-009 | Field mapping preview | AFE-07, AFE-17 | ✅ Completed (Side Panel mapping; popup uses one-click) |
| FR-010 | User-triggered fill (no silent injection) | AFE-08 | ✅ Completed |
| FR-011 | No auto-submit | AFE-07, AFE-11 | ✅ Completed |
| FR-012 | Bangla-English alias matching | AFE-04 | ✅ Completed |
| FR-013 | Site-specific adapter (Teletalk) | ADP-01, ADP-02, NDR-01 | ✅ Completed |
| FR-014 | Multiple profiles | VLT-05 | ✅ Completed |
| FR-015 | Optional BYOS connector | SYC-01 | ⏸ Deferred (optional) |
| FR-016 | Encrypted sync / conflict handling | SYC-01, SYC-02 | ⏸ Deferred (optional) |
| FR-017 | Application history | VLT-06 | ✅ Completed |

---

## Detailed task checklist

Each item keeps its historical ID. Evidence is shortened; the linked report in
`docs/reports/` has the full run details.

### Phase 1: Foundation

- ✅ **FND-01:** Stable build architecture (app build + `vite.content.config.ts` IIFE content build → `dist/assets/content.js`). Verified by build docs and `DEVELOPMENT_WORKFLOW.md` §3.
- ✅ **FND-02:** Content-script injection via `chrome.scripting.executeScript` (`files: ['assets/content.js']`, `world: 'ISOLATED'`).
- ✅ **FND-03:** Idempotent injection guard (`window.__ABEDON_READY__`, one message listener).
- ✅ **FND-04:** i18n catalogs (`localization/i18n.ts`, complete en/bn, reactive `useLanguage()`); language switch verified in Options.
- ✅ **FND-05:** UI framework. Done differently than the original task text: React 19 + `createRoot`; styling is hand-written inline CSS. Tailwind/PostCSS/autoprefixer are installed but not wired up, and Shadcn was never added. `tailwind.config.cjs` is vestigial.
- ✅ **FND-06:** Popup / Options / Side panel shells render and navigate.
- ⚪ **FND-07:** Accessibility foundation. Partial only: the options `Modal`/`ConfirmDialog` implement focus trap, Escape/Tab stacking and focus return. No keyboard-only or WCAG audit has been done (see REL-03).

### Phase 2: Local Vault

- ✅ **VLT-01:** IndexedDB/Dexie setup. `AbedonFillVault`, v2 (`profiles, vault, education, experience, documents, applications`).
- ✅ **VLT-02:** Canonical profile schema (`src/core/vault/canonical-schema.ts`).
- ✅ **VLT-03:** Repository CRUD for personal/address/education and the rest of the profile. Browser-verified in the post-implementation audit; the automated vault suites are currently red (TST-02).
- 🟡 **VLT-04:** Document CRUD. Add/list/delete through the worker and Options → Documents; encrypted blobs at rest. No committed e2e for attach/delete.
- ✅ **VLT-05:** Multi-profile support (create/select/delete, isolation).
- ✅ **VLT-06:** Application tracker (encrypted `applications` store, CRUD, filters, JSON transfer, backup v2).

### Phase 3: Security & Encryption

- ⚪ **SEC-01:** Argon2id KDF. **Not implemented.** `deriveKey` passes `{ name: 'Argon2id' }` to WebCrypto, which throws; `hash-wasm` was removed. PBKDF2-SHA-256 (100 000 iterations) is the only working KDF. The previous tracker marked this complete; that was wrong (D-1 reopened).
- ✅ **SEC-02:** AES-256-GCM wrapper (`encryptString`/`decryptString`, random 96-bit IV).
- ✅ **SEC-03:** Vault key lifecycle / rotation (`rotateKey` re-encrypts).
- 🟡 **SEC-04:** Lock/unlock. Implemented with independent **Vault Security** and **Auto-Lock** settings (both default off); auto-lock deadline in `chrome.storage.session` + `chrome.alarms`. Browser verification of auto-lock expiry is still pending. `SESSION_LIFETIME_MS`/`hasSessionExpired()` is unused legacy.
- 🟡 **SEC-05:** Nonce uniqueness / crypto tests. Per-operation random IVs exist; the proposed per-key counter does not. Unit coverage is limited by the test environment.
- ✅ **SEC-06:** Encrypted backup format (schema v2, KDF metadata, optional wrapped data key).
- ✅ **SEC-07:** Backup export/import wired through Options → Backup & restore; browser-verified for v1/v2 restore in the post-implementation audit. Residual hardening is SEC-12.
- 🟡 **SEC-08:** Recovery key design. Three CSPRNG shares are generated and displayed once; they are not stored. **However** `recoverWithShares()` ignores the shares and re-derives the key from the passphrase + salt, so recovery still requires the original passphrase (SEC-13).
- ⏸ **SEC-09:** Zod schema validation. Zod was removed; `dexie.ts::isValidProfile` is a hand-written shape check. Revisit only if validation debt grows.
- ✅ **SEC-10:** Master passphrase never stored; separate from the vault/data key.
- ⚪ **SEC-11:** Remove the `initialize('default-password')` fallback in `ProfilesRepository.create()` (P0).
- ⚪ **SEC-12:** Backup passphrase minimum length + confirmation; verify manifest KDF parameters are honoured (P0).
- ⚪ **SEC-13:** Make recovery shares cryptographically meaningful, or relabel the flow as advisory (P1).

### Phase 4: Autofill Engine

- ✅ **AFE-01:** Generic form detection (`inspector.ts`, 20 tests).
- ✅ **AFE-02:** Dynamic dropdowns / dependent selectors. Writer retries bounded 5×400 ms and verifies the selected value; live District→Upazila and Institute→Subject verification (NDR-02).
- ✅ **AFE-03:** Repeated education/experience sections. Bounded follow-up passes and repeated-record expansion (NDR-03, AFE-16).
- ✅ **AFE-04:** Versioned Bangla/English alias dictionary (tests now pass).
- ✅ **AFE-05:** Confidence scoring / fill-plan classification.
- ✅ **AFE-06:** User-defined field mapping (Side Panel stores per-domain overrides in `chrome.storage.local`; worker loads them).
- ✅ **AFE-07:** Fill-preview workflow. Superseded by the one-click flow (AFE-14): the popup no longer has a mapping/approval/second-fill step. No auto-submit remains the invariant.
- ✅ **AFE-08:** Secure field injection from the isolated content script; only `Confirmed` entries are written.
- ⏸ **AFE-09 (legacy):** File-upload autofill of vault documents. Not implemented; file inputs are hard-skipped. The same ID was later reused for generic detection (below).
- ✅ **AFE-09:** Generic field detection across shadow roots, visibility, labels, autocomplete and frames.
- ✅ **AFE-10:** Composite-signal matching, one best candidate per field.
- ✅ **AFE-11:** Reliable DOM writing (native setters, selects/radios/checkboxes/contenteditable/date, no overwrite, failure reasons).
- ✅ **AFE-12:** Popup Autofill action.
- ✅ **AFE-13:** Side Panel matched-field review.
- ✅ **AFE-14:** One-click popup autofill (single primary action).
- ✅ **AFE-15:** Local `file://` HTML support (optional host permission + guidance).
- ✅ **AFE-16:** Repeated record indexing.
- ✅ **AFE-17:** Unknown-field mapping + custom-field fallback.
- ✅ **AFE-18:** Results drawer.
- ✅ **AFE-19:** Typed `AutofillReport`.
- ✅ **AFE-20:** Results-tracking validation.

### Phase 5: Portal Adapters

- ✅ **ADP-01:** Teletalk adapter (v1.1.0; domains `teletalk.gov.bd`, `www.teletalk.gov.bd`, `teletalk.com.bd`).
- ✅ **ADP-02:** Sanitized fixtures, synthetic data only.
- ✅ **ADP-03:** Manual E2E validation. Done via the live NDR run (NDR-04); `SUPPORTED-SITES.md` was reconciled.
- ✅ **NDR-01:** Exact Teletalk field-map integration.
- ✅ **NDR-02:** Dependent-dropdown wait/retry + selected-value verification.
- ✅ **NDR-03:** Bounded conditional passes + repeated sections.
- ✅ **NDR-04:** Live NDR Assistant Programmer run (76 filled / 3 skipped / 0 failed; no submission).

### Phase 6: Sync / Cloud (optional)

- ⏸ **SYC-01:** Provider-agnostic sync contract. Deferred; local-only mode is functional.
- ⏸ **SYC-02:** Supabase Auth & RLS. Deferred; no sync dependencies are installed.

### Phase 7: Release

- ✅ **REL-01:** Permission minimization. Scope updated: `storage, activeTab, sidePanel, scripting, alarms, nativeMessaging`; `host_permissions: []`; optional http/https/file. Each extra permission has a feature owner.
- ⚪ **REL-02:** Privacy threat model verification (P1).
- ⚪ **REL-03:** Accessibility / keyboard audit (P2).
- ✅ **REL-04:** Chrome compatibility testing (loaded unpacked extension in Chromium).
- ✅ **REL-05:** Multi-profile isolation testing.
- ⚪ **REL-06:** Formal security audit sign-off (P1). The 2026-12-17 post-implementation audit found open issues; no dependency-audit evidence is recorded.
- 🔵 **REL-07:** Release packaging and docs. Build/packaging documented; Chrome Web Store distribution is still pending (D-4).

### Feature completion pass (2026-12-18)

- ✅ **CV-01:** Local CV/PDF import with on-demand OCR fallback and review in the profile form.
- 🟡 **CV-02:** Browser verification with generated text/scanned PDFs. Text path 6 fields, OCR path 2 fields; OCR accuracy on real low-quality scans still needs a manual check.
- ✅ **SMS-01:** Local SMS gateway (pairing, auth, CORS, loopback default, minimal retention). `node --test` 12/12.
- 🟡 **SMS-02:** Options → SMS Sync page (pairing QR, device status, send, reply review, save/discard, dev simulator). UI and gateway verified; real phone round-trip is SMS-04.
- ⛔ **SMS-03:** Android companion app. Source exists, but it was never built or run here (no Android SDK/device; Gradle build unverified).
- ⛔ **SMS-04:** Real Android device pairing + SMS round-trip (requires hardware).
- ✅ **SMP-01:** Marked sample profiles with explicit load/remove; dev simulator gated.
- ✅ **NM-01:** Native Messaging Companion Host (Windows).
- ✅ **NM-02:** One-click SMS Sync UI (Connect/Start/Stop/Refresh/Disconnect/LAN/crash recovery).
- ✅ **NM-03:** Companion installer + Windows packaging (verified with Node removed from PATH).
- ⚪ **NM-04:** macOS/Linux hosts and installers (P2).
- ✅ **TRK-01:** Tracker active filters + true Clear filters.
- ✅ **TST-01:** Real-page autofill harness + committed e2e.
- ✅ **PERF-01:** Package/runtime optimization (dist 21.68 MB → 8.49 MB; ZIP 10.73 MB → 4.46 MB; lazy OCR).

### Test infrastructure (new follow-ups)

- ⚪ **TST-02:** Replace/fix the IndexedDB mock so vault suites run (P0).
- ⚪ **TST-03:** Exclude `node_modules` in the Vitest config (P0).
- ⚪ **TST-04:** Fix or remove the truncated `debug-test.test.ts`; retire debug suites (P0).

### Architecture / code-quality follow-ups (new)

- ⚪ **ARC-01:** Remove the unused duplicate classifier `matching/confidence.ts` (P3).
- ⚪ **ARC-02:** Wire BD reference data into address forms (P2).

---

## Open Architecture Decisions

- ⚪ **D-1: Argon2id KDF** — **reopened.** Not implemented; PBKDF2 is the only working KDF (SEC-01).
- ✅ **D-2: PIN vs. passphrase unlock** — resolved: passphrase unlock with Convenience Mode (device-wrapped key) or Protected Mode (passphrase-wrapped key). Auto-lock is a separate optional setting; browser verification pending (SEC-04).
- ✅ **D-3: License** — MIT (`LICENSE`).
- ⛔ **D-4: Distribution** — Chrome Web Store registration fee pending; GitHub-only install is the fallback.
- ✅ **D-5: Encrypted backup format** — resolved: schema v2, documented in `docs/BACKUP-RESTORE.md`.
- ⏸ **D-6: Sync conflict resolution** — deferred with the optional sync work.

## Progress Verification Strategy

- Automated: unit tests for crypto, alias matching, detection, fill-plan, transfer, CV import, gateway.
- Manual/browser: every UI-interdependent flow (autofill, backup restore, Teletalk, multi-profile, auto-lock, SMS hardware).
- Rule: a task is not ✅ unless a local browser test or a committed automated test verifies it. Build success alone is not proof of runtime behaviour.
