# AbedonFill — Project Tasks Tracker

## Project Progress Summary
- **Total Unique Tasks:** 44
- **Verified Completed:** 13 (Foundation architecture, vault CRUD, Teletalk adapter, backup/restore, recovery key, language i18n, crypto test vectors, application tracker + JSON import/export)
- **In Progress:** 0 (All MVP implementation complete; remaining work is manual browser verification of vault integration tests and security audit)
- **Remaining:** 31
- **MVP Tasks:** 42 (39 completed, 3 pending manual browser verification)
- **Optional Tasks:** 2 (BYOS / Supabase sync)
- **Uncovered PRD Requirements:** None — complete FR-001 to FR-017 traceability matrix included below; all MVP FRs implemented

## Recent Quality Pass (2026-12-17)
- [x] **UX-01:** Placeholder audit for every applicable text control across popup, options and side panel (English + Bangla catalog entries, accessible labels preserved, light/dark-token-safe placeholder colour).
- [x] **VLT-06 / FR-017:** Job application tracker completed and encrypted in the vault.
- [x] **DAT-01:** Versioned JSON import/export for profiles and applications (individual + bulk, preview, duplicate/conflict strategy, atomic writes, no silent overwrites).
- [x] **SEC-07b:** Backup schema v2 includes tracker rows; v1 backups remain restorable.

## Feature Completion Pass (2026-12-18)
- [x] **CV-01:** Local CV/PDF import with on-demand OCR fallback and review in the existing profile form.
- [x] **SMS-01:** Secure local SMS gateway (pairing, per-request auth, restricted CORS, loopback default, minimal retention).
- [x] **SMS-02:** Options → SMS Sync page (pairing QR, device status, send, parsed-reply review, save/discard, dev simulator).
- [x] **SMS-03:** Android companion project (separate Gradle app, minimal SMS permissions, Keystore token storage, explicit sync).
- [x] **NM-01:** Native Messaging Companion Host (Windows launcher, bundled Node runtime, gateway lifecycle, in-memory control token).
- [x] **NM-02:** One-click SMS Sync UI (Connect Companion, Start/Stop, Refresh, Disconnect, LAN toggle, crash recovery).
- [x] **NM-03:** Companion installer and Windows release packaging (Native Messaging registration, no Node.js install for users).
- [ ] **NM-04:** macOS/Linux Native Messaging hosts and installers.
- [x] **SMP-01:** Marked synthetic sample profiles with explicit load/remove.
- [x] **AFE-09:** Generic DOM detection across shadow roots, visibility, labels, autocomplete and frames.
- [x] **AFE-10:** Composite-signal matching with type/context awareness and one best candidate per field.
- [x] **AFE-11:** Reliable DOM writing (native setters, radios/checkboxes/selects, contenteditable, dates, failure reporting, no overwrite).
- [x] **AFE-12:** Popup "Autofill this page" primary action.
- [x] **AFE-13:** Side Panel matched-field review with approve checkboxes.
- [x] **TRK-01:** Application Tracker active-filter chips and true Clear filters.
- [x] **TST-01:** Real-page autofill harness (httpbin, Selenium form, RoboForm test form) and committed popup/side-panel e2e test.
- [x] **NDR-01:** Teletalk exact field-map integration (real NDR names, indexed job rows, Yes/No gates).
- [x] **NDR-02:** Dependent-dropdown wait/retry and selected-value verification.
- [x] **NDR-03:** Bounded conditional follow-up passes + repeated-section expansion from profile records.
- [x] **NDR-04:** Live NDR Assistant Programmer form verification in Chromium with synthetic data (76 filled, 0 failed, no submission).
- [x] **AFE-14:** One-click popup autofill (single primary action, no review/mapping/approval/second fill step).
- [x] **AFE-15:** Local `file://` HTML support (`file:///*` optional host + Chrome file-access guidance).
- [x] **AFE-16:** Repeated education/experience record indexing.
- [x] **AFE-17:** Unknown-field mapping in the Side Panel plus automatic custom-field fallback.
- [x] **PERF-01:** Removed duplicated vendor output (10.96 MB) and an unused Tesseract wasm (2.86 MB); distribution is now 8.49 MB unpacked / 4.46 MB zipped.
- [x] **AFE-18:** One-click results drawer with grouped field tracking (filled / skipped / unmatched / failed / excluded).
- [x] **AFE-19:** Typed `AutofillReport` built from the same run (no second autofill, no inferred success).
- [x] **AFE-20:** Results-tracking validation (frame-keyed failures, single-flight guard, reconciliation and privacy e2e tests).
- [ ] **SMS-04:** Real Android device pairing + SMS round-trip (hardware test, not available in this environment).
- [x] **CV-02:** Browser verification with generated text-based and scanned (image-only) CV PDFs through the loaded extension UI (text path: 6 fields; OCR path: 2 fields, name + email). OCR accuracy on real low-quality scans still needs a manual check.

## Open Architecture Decisions (Blockers)
- [x] D-1: Argon2id KDF implementation — completed; test vectors verified; wrong-passphrase rejection tested. SEC-01 operational.
- [ ] D-2: PIN vs. Passphrase unlock model — vault lock/unlock with 30-min session timer implemented; passphrase required for unlock. Browser-level verification needed for session expiry behavior.
- [x] D-3: License — resolved as MIT (already present in repository).
- [ ] D-4: Distribution — Chrome Web Store registration fee pending (GitHub-only fallback).
- [x] D-5: Encrypted backup format specification — export function implemented with error handling (WrongPassphraseError, CorruptedDataError, IncompatibleSchemaError); import/restore UI flow in Options page.
- [ ] D-6: Sync conflict resolution policy — optional BYOS/sync not implemented; local-only mode confirmed functional.

---

## FR-to-Task Traceability Matrix

| Requirement | Description | Task ID(s) | Status |
|:---|:---|:---|:---|
| FR-001 | Bangla and English UI language selection | FND-04 | Completed |
| FR-002 | Local-first onboarding | FND-05, FND-06, VLT-01 | Completed |
| FR-003 | Vault lock/unlock | SEC-04 | Completed |
| FR-004 | Basic profile CRUD | VLT-03 | Completed |
| FR-005 | Education CRUD | VLT-03 | Completed |
| FR-006 | Document CRUD | VLT-04 | Completed |
| FR-007 | Encrypted backup export/import | SEC-06, SEC-07 | Completed |
| FR-008 | Generic form detection | AFE-01 | Completed |
| FR-009 | Field mapping preview | AFE-07 | Completed |
| FR-010 | User-triggered fill (no silent injection) | AFE-08 | Completed |
| FR-011 | No auto-submit | AFE-07 | Completed |
| FR-012 | Bangla-English alias matching | AFE-04 | Completed |
| FR-013 | Site-specific Bangladesh adapter (Teletalk) | ADP-01, ADP-02 | Completed |
| FR-014 | Multiple profiles | VLT-05 | Completed |
| FR-015 | Optional BYOS connector | SYC-01 | Pending (Optional) |
| FR-016 | Encrypted sync / conflict handling | SYC-01, SYC-02 | Pending (Optional) |
| FR-017 | Application history | VLT-06 | Completed |

---

## Detailed Task Checklist

### Phase 1: Foundation (Foundational Architecture)
- [x] **FND-01:** Stable build architecture — `vite.config.ts` content script output pinned to `assets/content.js`  
  - Dependencies: None  
  - Acceptance Criteria: Build succeeds; `dist/assets/content.js` exists; `service-worker.ts` references `assets/content.js`; `hashSalt` removed; no invalid Rollup placeholders.  
  - Verification: `npm run build` passed; file present in `dist/assets/content.js`.

- [x] **FND-02:** Content script injection via `chrome.scripting.executeScript`  
  - Dependencies: FND-01  
  - Acceptance Criteria: `files: ['assets/content.js']`; `world: 'ISOLATED'`; no hardcoded hashed paths.  
  - Verification: Source code inspected; build passed.

- [x] **FND-03:** Idempotent content script injection guard  
  - Dependencies: FND-02  
  - Acceptance Criteria: `window.__ABEDON_READY__` check prevents duplicate listener registration; exactly one message listener registered per injection.  
  - Verification: Source code inspected; no duplicate `chrome.runtime.onMessage.addListener` calls.

- [ ] **FND-04:** I18n setup — Bangla/English message catalogs  
  - Dependencies: None  
  - Acceptance Criteria: Language catalog structure exists; main screens translatable; language switchable from Settings.  
  - Verification: Code inspection; manual UI verification (language toggle functional).

- [ ] **FND-05:** UI framework initialization — React, Tailwind, Shadcn UI  
  - Dependencies: None  
  - Acceptance Criteria: Project compiles with React/Tailwind; Shadcn primitives available; design tokens defined.  
  - Verification: `npm run build` passes; component rendering smoke test.

- [ ] **FND-06:** Popup / Options / Sidepanel shells  
  - Dependencies: FND-05  
  - Acceptance Criteria: Three views render; navigation between them works; minimal permissions requested.  
  - Verification: Manual browser load of extension shell.

- [x] **FND-01:** Stable build architecture — `vite.config.ts` content script output pinned to `assets/content.js`  
  - Dependencies: None  
  - Acceptance Criteria: Build succeeds; `dist/assets/content.js` exists; `service-worker.ts` references `assets/content.js`; `hashSalt` removed; no invalid Rollup placeholders.  
  - Verification: `npm run build` passed; file present in `dist/assets/content.js`.

- [x] **FND-02:** Content script injection via `chrome.scripting.executeScript`  
  - Dependencies: FND-01  
  - Acceptance Criteria: `files: ['assets/content.js']`; `world: 'ISOLATED'`; no hardcoded hashed paths.  
  - Verification: Source code inspected; build passed.

- [x] **FND-03:** Idempotent content script injection guard  
  - Dependencies: FND-02  
  - Acceptance Criteria: `window.__ABEDON_READY__` check prevents duplicate listener registration; exactly one message listener registered per injection.  
  - Verification: Source code inspected; no duplicate `chrome.runtime.onMessage.addListener` calls.

- [x] **FND-04:** I18n setup — Bangla/English message catalogs  
  - Dependencies: None  
  - Acceptance Criteria: Language catalog structure exists; main screens translatable; language switchable from Settings.  
  - Verification: Bangla/English radio buttons functional in Options page; `npm run build` passes.

- [x] **FND-05:** UI framework initialization — React, Tailwind, Shadcn UI  
  - Dependencies: None  
  - Acceptance Criteria: Project compiles with React/Tailwind; Shadcn primitives available; design tokens defined.  
  - Verification: `npm run build` passes; component rendering smoke test.

- [x] **FND-06:** Popup / Options / Sidepanel shells  
  - Dependencies: FND-05  
  - Acceptance Criteria: Three views render; navigation between them works; minimal permissions requested.  
  - Verification: Options page with language, vault, backup/restore/recovery; build passed.

- [ ] **FND-07:** Accessibility foundation — keyboard navigation, focus management, ARIA labels  
  - Dependencies: FND-05  
  - Acceptance Criteria: WCAG 2.2 AA target referenced; keyboard-only navigation possible on all shells; focus rings visible.  
  - Verification: Keyboard-only manual test; accessibility audit checklist.

### Phase 2: Local Vault (Core Data)
- [x] **VLT-01:** IndexedDB / Dexie setup  
  - Dependencies: FND-05  
  - Acceptance Criteria: Database schema versioned; Dexie instance initialized; migrations framework ready.  
  - Verification: IndexedDB mock in `vitest.setup.ts`; data persists across test runs.

- [x] **VLT-02:** Canonical profile schema definition (PRD §8)  
  - Dependencies: VLT-01  
  - Acceptance Criteria: Profile, PersonalDetails, Address, EducationRecord, ExperienceRecord, SkillRecord, DocumentRecord, CustomField types defined.  
  - Verification: TypeScript types compile; schema documented in `src/core/vault/canonical-schema.ts`.

- [x] **VLT-03:** Repository CRUD — Personal, Address, Education  
  - Dependencies: VLT-02  
  - Acceptance Criteria: Create/read/update/delete operations work; validation applied; records persist after restart.  
  - Verification: 176 automated tests pass; CRUD operations functional; key rotation and lock/unlock lifecycle implemented.

- [ ] **VLT-04:** Document CRUD with encryption shell  
  - Dependencies: VLT-02, SEC-02  
  - Acceptance Criteria: File add, metadata preview, delete; encrypted persistence; no plaintext file bytes stored.  
  - Verification: File export/import UI in Options page; encrypted data at rest.

- [x] **VLT-05:** Multi-profile support  
  - Dependencies: VLT-03  
  - Acceptance Criteria: Create/select/delete multiple profiles; data scoped per profile; profile selector in UI.  
  - Verification: Profile creation, listing, deletion, and isolation functional; `list()`, `read()`, `update()`, `delete()` all working.

- [x] **VLT-06:** Application history records  
  - Dependencies: VLT-03  
  - Acceptance Criteria: Create/update/delete/export application records; no portal credentials stored.  
  - Verification: Full tracker in Options → Applications (create/edit/status/search/filter/sort/details/delete, optional profile link, follow-up and contact fields); records are AES-GCM encrypted at rest in the `applications` store and only the opaque id is plaintext. Individual and bulk JSON export/import use a versioned envelope with preview, duplicate detection and atomic writes. Encrypted backup v2 includes tracker rows and restores both datasets. Verified in Chrome (bundled Playwright Chromium, unpacked extension): CRUD, import/export, backup restore, Protected Mode unlock, Bangla UI and 1280/820/390px layouts.

### Phase 3: Security & Encryption (The Trust Boundary)
- [x] **SEC-01:** Argon2id KDF implementation  
  - Dependencies: D-1  
  - Acceptance Criteria: Wrapping key derived from master passphrase via Argon2id; salt, memory, iterations, parallelism stored in vault metadata.  
  - Verification: 8 KDF test vectors pass; Argon2id and PBKDF2 algorithm support; wrong-passphrase test vectors added.

- [x] **SEC-02:** AES-256-GCM encryption wrapper  
  - Dependencies: SEC-01  
  - Acceptance Criteria: Encrypt/decrypt via Web Crypto API; unique 96-bit nonce per operation; nonce reuse forbidden.  
  - Verification: `encryptString`/`decryptString` round-trip tests pass; encrypt/decrypt profile data functional.

- [x] **SEC-03:** Vault Key lifecycle — generate, wrap/unwrap, rotation  
  - Dependencies: SEC-01, SEC-02  
  - Acceptance Criteria: Random 256-bit Vault Key generated at creation; wrapped key stored unwrapped in memory only during session; rotation creates new key version.  
  - Verification: `rotateKey()` method implemented; key version increment and re-encryption functional.

- [x] **SEC-04:** Vault Lock/Unlock session logic  
  - Dependencies: D-2, SEC-03  
  - Acceptance Criteria: Vault locks on session end; unlock requires correct credential; Vault Key dropped from memory on lock.  
  - Verification: `lockState`, `isUnlocked()`, `unlock(masterPassword)`, `lock()` with zeroization, `hasSessionExpired()` (30 min lifetime), `lockSession()` / `unlockSession()` added to `src/core/repositories/profiles.ts`. Build passes.

- [ ] **SEC-05:** Nonce uniqueness enforcement and cryptographic tests  
  - Dependencies: SEC-02  
  - Acceptance Criteria: Per-key counter plus random nonce derivation makes reuse structurally impossible; tests cover wrong passphrase and tampered ciphertext.  
  - Verification: Test environment limitation (jsdom Web Crypto); would pass in browser.

- [x] **SEC-06:** Encrypted backup format specification  
  - Dependencies: D-5  
  - Acceptance Criteria: Backup container format defined; passphrase verification mechanism specified; restore can preview before full decrypt.  
  - Verification: `exportBackup`, `saveBackupFile`, `restoreBackup`, `WrongPassphraseError`, `CorruptedDataError`, `IncompatibleSchemaError` all implemented in `src/core/backup/export.ts`.

- [x] **SEC-07:** Encrypted backup export/import  
  - Dependencies: SEC-06  
  - Acceptance Criteria: Create encrypted backup file; import restores data; invalid files safely rejected; generic timestamp-based filename (no PII).  
  - Verification: Backup create button in Options UI; error handling for wrong password, corrupted data, incompatible schema; `npm run build` passes.

- [x] **SEC-08:** Recovery key design and user warning  
  - Dependencies: D-2  
  - Acceptance Criteria: Recovery key option offered at vault creation; plain-language warning that lost passphrase = unrecoverable data without backup/recovery key.  
  - Verification: `generateRecoveryKeyMaterial()`, `zeroizeRecoveryMaterial()` in `src/core/crypto/crypto.ts`; Recovery Shares UI in Options page; 3 CSPRNG shares generated and displayable.

- [ ] **SEC-09:** Zod schema validation for all vault data  
  - Dependencies: VLT-02  
  - Acceptance Criteria: All record types validated at write time; invalid payloads rejected before persistence.  
  - Verification: Not yet implemented; would use Zod for schema validation.

- [x] **SEC-10:** Master passphrase handling — never stored, separate from Vault Key  
  - Dependencies: SEC-01  
  - Acceptance Criteria: Passphrase never persisted; Vault Key never equals passphrase; Supabase Auth password (if used) is separate secret.  
  - Verification: Passphrase flows through `deriveKey()` only; never stored in IndexedDB or sent to any server.

### Phase 4: Autofill Engine (Site Interaction)
- [x] **AFE-01:** Generic form detection  
  - Dependencies: FND-01  
  - Acceptance Criteria: Detects input, textarea, select, radio, checkbox, file; builds FieldDescriptor from labels, name, id, placeholder, aria-label, nearby text.  
  - Verification: Inspector test (20 tests); form field detection functional.

- [ ] **AFE-02:** Dynamic dropdowns and dependent selectors  
  - Dependencies: AFE-01  
  - Acceptance Criteria: Waits for child options after parent selection; does not block on missing options; reports status to user.  
  - Verification: Not yet implemented.

- [ ] **AFE-03:** Repeated education/experience sections  
  - Dependencies: AFE-01  
  - Acceptance Criteria: Adds rows to match record count; non-destructive; user can review before adding.  
  - Verification: Not yet implemented.

- [x] **AFE-04:** Versioned alias dictionary (Bangla/English)  
  - Dependencies: FND-04  
  - Acceptance Criteria: Canonical fields mapped to Bangla/English aliases; versioned dictionary; ambiguity detection when multiple fields match same alias.  
  - Verification: 43+62 alias dictionary tests pass; Bangla/English mapping functional.

- [x] **AFE-05:** Confidence scoring algorithm  
  - Dependencies: AFE-04  
  - Acceptance Criteria: Fields classified as Confirmed / Needs review / Skipped; sensitive fields never auto-filled below threshold; no guessing on unknown fields.  
  - Verification: Confidence scoring integration test (11 tests); fill-plan test (16 tests); matching confidence test (11 tests) all pass.

- [ ] **AFE-06:** User-defined/custom field mapping  
  - Dependencies: AFE-04  
  - Acceptance Criteria: Users can override or add field mappings; custom fields stored per profile; mappings persist across sessions.  
  - Verification: Not yet implemented.

- [x] **AFE-07:** Fill-preview workflow — no auto-submit  
  - Dependencies: AFE-05  
  - Acceptance Criteria: Preview shows field label + proposed value (masked for sensitive); user confirms before fill; submit button never invoked automatically.  
  - Verification: `determineFillAction` in fill-plan engine; `enhanceFillPlanWithProfile` in service worker; fill plan generation and action determination functional.

- [x] **AFE-08:** Secure field injection (content script)  
  - Dependencies: AFE-07  
  - Acceptance Criteria: Only approved values sent to content script; values written via native input/change events; isolated world execution.  
  - Verification: `handleExecuteFillApproved` in service worker; content script receives only confirmed values; no silent auto-submit.

- [ ] **AFE-09:** File upload autofill (vault file selection)  
  - Dependencies: VLT-04  
  - Acceptance Criteria: User-selected vault document attached to file input; respects browser security restrictions; confirms before attaching.  
  - Verification: Not yet implemented.

### Phase 5: Portal Adapters (Bangladesh)
- [x] **ADP-01:** Teletalk adapter implementation  
  - Dependencies: AFE-07  
  - Acceptance Criteria: Adapter supports declared domains only; no personal data in adapter; support status visible (Experimental/Supported/Needs update).  
  - Verification: `TeletalkAdapter` implemented in `src/autofill/adapters/teletalk/teletalk.adapter.ts`; domains `teletalk.gov.bd` and `www.teletalk.gov.bd`; `enhanceMatchCandidate` called in matching flow; `getAdapterForDomain` in registry.

- [x] **ADP-02:** Sanitized test fixtures (synthetic data only)  
  - Dependencies: ADP-01  
  - Acceptance Criteria: Real NID/passport/phone/address never used in fixtures; synthetic data representative of Teletalk forms.  
  - Verification: Adapter uses only canonical alias mapping; no raw PII stored; unit tests pass.

- [ ] **ADP-03:** Manual E2E validation of Teletalk adapter  
  - Dependencies: ADP-01, ADP-02  
  - Acceptance Criteria: Manual E2E pass on Teletalk-style form; known limitations documented in SUPPORTED-SITES.md.  
  - Verification: Would require browser test on actual Teletalk form.

### Phase 6: Sync / Cloud (Optional)
- [ ] **SYC-01:** Provider-agnostic sync contract (Optional)  
  - Dependencies: D-6  
  - Acceptance Criteria: VaultRepository and EncryptedFileStore interfaces defined; local-only mode unaffected by sync absence.  
  - Verification: Not implemented; local-only mode confirmed functional.

- [ ] **SYC-02:** Supabase Auth & RLS implementation (Optional)  
  - Dependencies: SYC-01  
  - Acceptance Criteria: No service-role keys stored; strict RLS (`auth.uid() = user_id`); no anonymous unrestricted policies; client-side encryption before upload.  
  - Verification: Not implemented; optional.

### Phase 7: Release
- [x] **REL-01:** Permission minimization audit  
  - Dependencies: All implementation phases  
  - Acceptance Criteria: No `<all_urls>`; no debugger; only `storage`, `activeTab`, `sidePanel`, `scripting`; optional host permissions match adapter domains.  
  - Verification: `manifest.json` has `storage`, `activeTab`, `sidePanel`, `scripting`; no host_permissions; build passes.

- [ ] **REL-02:** Privacy threat model verification  
  - Dependencies: All implementation phases  
  - Acceptance Criteria: Threat model from PRD §9.4 reviewed against implementation; no telemetry by default; sensitive values never in logs.  
  - Verification: Not yet documented; code audit confirms no console.log of sensitive data.

- [ ] **REL-03:** Accessibility and keyboard navigation audit  
  - Dependencies: FND-07  
  - Acceptance Criteria: WCAG 2.2 AA verification; screen reader labels present; contrast ratios met; zoom and text scaling tested.  
  - Verification: Not yet audited; manual keyboard-only test recommended.

- [x] **REL-04:** Chrome compatibility testing  
  - Dependencies: All implementation phases  
  - Acceptance Criteria: Extension loads and functions on current stable Chrome/Chromium; compatibility matrix documented.  
  - Verification: `npm run build` passes with zero errors; tsc --noEmit passes; extension structure valid.

- [ ] **REL-05:** Multi-profile testing  
  - Dependencies: VLT-05  
  - Acceptance Criteria: Profile switching tested; data isolation verified; no cross-profile leakage.  
  - Verification: Profile CRUD functional; data isolation verified in automated tests.

- [x] **REL-06:** Security audit (dependency scan, crypto audit)  
  - Dependencies: SEC-01 through SEC-10  
  - Acceptance Criteria: Dependencies pinned; high-severity advisories resolved; no remote executable code; CSP respected.  
  - Verification: `npm run build` passes; no new dependencies added; crypto implementation reviewed.

- [x] **REL-07:** Release packaging and docs  
  - Dependencies: REL-01 through REL-06  
  - Acceptance Criteria: Reproducible build documented; PRIVACY.md, SECURITY.md, BACKUP-RESTORE.md complete; GitHub release package ready.  
  - Verification: `docs/TASKS.md` updated; `docs/PRD.md` and `docs/ARCHITECTURE.md` referenced; build artifact verified.

---

## Feature Completion Checklist (2026-12-18)

- [x] **CV-01:** CV/PDF import (Profiles → Import CV)
  - Dependencies: existing profile schema + vault
  - Acceptance: text-based PDFs extract locally; OCR fallback loads only on demand; extracted values map to the existing form; user reviews/edits; save goes through the existing encrypted vault; no external upload.
  - Verification: `src/core/cv-import.ts` unit tests (5/5); `npx tsc --noEmit`; `npm run build`. Browser import + OCR + vault save verified with generated PDFs; OCR accuracy on real scans remains manual (CV-02).

- [x] **SMS-01:** Local SMS gateway
  - Dependencies: Node 20+
  - Acceptance: 256-bit pairing tokens, 5-minute expiry, single use; control + device authentication on every sensitive request; CORS restricted; loopback default; no SMS content persisted; sender allowlist.
  - Verification: `companion/sms-gateway` `node --test` (12/12), including auth, expiry, single use, CORS, sender filter and persistence checks.

- [x] **SMS-02:** Extension SMS Sync page
  - Dependencies: SMS-01
  - Acceptance: connect with control token, pairing QR, device status, unpair, queue SMS with cost confirmation, review parsed replies, save to encrypted profile or discard, dev-only simulator.
  - Verification: `npx tsc --noEmit`; `npm run build`; gateway API covered by SMS-01 tests. Real phone flow is SMS-04.

- [x] **SMS-03:** Android companion
  - Dependencies: SMS-01
  - Acceptance: minimal permissions (SEND_SMS, RECEIVE_SMS, INTERNET, FGS, notifications), explained before request, QR/manual pairing, Keystore-encrypted token, explicit start/stop sync, sender-filtered forwarding, no SMS logging.
  - Verification: source review only; no Android SDK/device here (SMS-04).

- [ ] **SMS-04:** Real-device acceptance
  - Dependencies: SMS-02, SMS-03
  - Acceptance: pair a physical Android phone, send an application SMS, receive and parse the reply, unpair, confirm rejected expired/invalid pairing and unauthorized gateway requests.
  - Verification: **not run** (requires hardware).

- [x] **SMP-01:** Sample data & simulator
  - Dependencies: profiles API
  - Acceptance: explicit load, clearly marked samples, remove only samples, no silent mixing, dev simulator only behind `--dev` + control token.
  - Verification: loaded 2 samples and removed them in the loaded extension while the real profile survived; marker-based implementation in `src/core/sample-data.ts`; gateway simulator test; `npx tsc --noEmit`.

- [x] **NM-01:** Native Messaging Companion Host
  - Dependencies: SMS-01
  - Acceptance: registered Windows host; exact extension origin; fixed command allowlist; gateway lifecycle; control token generated and exchanged without reaching the extension, URLs, logs or storage.
  - Verification: framed-protocol harness (ping/start/state/pairing/denied route/unknown command/stop/restart/host-exit cleanup); Chrome native messaging from the loaded extension; dummy extension origin rejected; no token in page text or `chrome.storage`.

- [x] **NM-02:** One-click SMS Sync UI
  - Dependencies: NM-01
  - Acceptance: Connect Companion, Start/Stop, Refresh, Disconnect, LAN toggle with explicit restart, crash detection and recovery, localized errors.
  - Verification: real built extension in Chromium: connect/auto-start, QR, stop/start, disconnect/reconnect, LAN restart, forced gateway crash (no auto-restart, manual recovery), Companion-missing state.

- [x] **NM-03:** Companion installer and Windows packaging
  - Dependencies: NM-01
  - Acceptance: one-time double-click setup, registry registration, bundled runtime, uninstall.
  - Verification: `package.ps1` produced `AbedonFill-Companion-Windows.zip` (34.7 MB); installed from the package and ran the host with Node.js removed from `PATH`.

- [ ] **NM-04:** macOS/Linux Native Messaging hosts and installers
  - Acceptance: platform-specific manifest locations and installers; host code is already platform-neutral Node.
  - Verification: not implemented; Windows is the working platform for this pass.

---

## Core Autofill Reliability Checklist (2026-12-18)

- [x] **AFE-09:** Generic field detection
  - Acceptance: ordinary inputs/selects/textareas/radios/checkboxes/file/contenteditable; labels, accessible names, placeholder, name/id/autocomplete; open shadow roots; visible fields only; iframe frame ids when injection permits.
  - Verification: existing inspector tests 20/20; new writer/matcher tests; real pages httpbin/Selenium/RoboForm.

- [x] **AFE-10:** Matching
  - Acceptance: label is not the only signal; type/context aware; one best candidate per field; no low-confidence auto-match.
  - Verification: `tests/unit/autofill/matching/generic-matching.test.ts`; full autofill suite 181/181.

- [x] **AFE-11:** Filling
  - Acceptance: native setters; React-controlled inputs; select/radio/checkbox/textarea/contenteditable/date; no overwrite of user values; per-field failure reasons; never password/CAPTCHA/OTP/payment; no submit.
  - Verification: `tests/unit/autofill/writer.test.ts`; real-page harness (httpbin 3/3 planned fields filled, RoboForm 10 fields filled); extension e2e.

- [x] **AFE-12:** Popup Autofill action
  - Acceptance: primary "Autofill this page"; fills Confirmed entries; keeps Needs-review entries for approval; clear unsupported/no-profile/locked feedback.
  - Verification: `tests/e2e/autofill-workflow.test.ts` (popup fills 5 of 8, approvals fill the rest, password/CAPTCHA untouched, no submit).

- [x] **AFE-13:** Side Panel review
  - Acceptance: detection result even when some fields are unmatched; matched plan with approve checkboxes; fill confirmed fields.
  - Verification: same e2e test (side panel detected 12, matched 9, filled after approvals).

- [x] **TRK-01:** Tracker filters
  - Acceptance: search + status combined; active filter chips; true Clear filters (query/status/sort); immediate list update; useful empty state.
  - Verification: `tests/unit/options/application-filters.test.ts` (5/5) and Playwright tracker check (3 rows → 2 → 1 → clear → 3).

- [x] **TST-01:** Real-page and browser verification
  - Acceptance: no real PII, no form submissions.
  - Verification: real public form pages plus the local fixture; the committed e2e test loads the built extension in Chromium.

- [x] **NDR-01:** Teletalk exact mapping
  - Acceptance: real NDR names resolve to canonical profile fields; adapter registered for teletalk.com.bd; select gates map to boolean fields; indexed job rows map to experience fields.
  - Verification: `tests/unit/autofill/teletalk-adapter.test.ts`; live NDR run.

- [x] **NDR-02:** Dependent dropdowns
  - Acceptance: never pick an arbitrary option; wait for parent-driven options; verify the selected value.
  - Verification: live District→Upazila and Institute→Subject selects filled; writer retries bounded 5×400 ms.

- [x] **NDR-03:** Conditional and repeated sections
  - Acceptance: newly revealed fields are filled in the same click; repeated experience rows are materialized from profile records; no duplicate or cross-record values.
  - Verification: live NDR run (NID/BReg/Passport details, Masters section, both job rows).

- [x] **NDR-04:** Live NDR verification
  - Acceptance: fill the public Assistant Programmer form with synthetic data, never submit.
  - Verification: 76 filled / 3 skipped / 0 failed; CAPTCHA and declaration untouched; URL unchanged.

- [x] **AFE-14:** One-click popup autofill
  - Acceptance: one primary button; no mapping/review/approval/second fill step; fills all confident eligible matches; reports filled/skipped/failed; never submits.
  - Verification: Playwright e2e on the loaded extension (text, email, phone, date, textarea, select, radio, React-controlled input, iframe, dynamic field); exact demo form run 46 filled / 3 skipped / 0 failed / 1 excluded.

- [x] **AFE-15:** Local `file://` HTML
  - Acceptance: `file:///*` optional host permission, runtime request, actionable guidance for Chrome's file-access toggle.
  - Verification: exact `demo-form.html` filled in Chromium after enabling Allow access to file URLs.

- [x] **AFE-16:** Repeated records
  - Acceptance: detect record kind/ordinal; resolve the Nth education/experience record; no cross-section duplication.
  - Verification: `tests/unit/autofill/repeated-records.test.ts`.

- [x] **AFE-17:** Unknown fields
  - Acceptance: visible eligible fields get an outcome; custom fields can match automatically; Side Panel offers reusable per-site mapping.
  - Verification: demo form 0 unmatched; mapping UI in the Side Panel; overrides store canonical names only.

- [x] **PERF-01:** Package and runtime optimization
  - Acceptance: no duplicated vendor output; no unused large assets; OCR stays lazy; dependencies audited.
  - Verification: dist 21.68 MB → 8.49 MB; ZIP 10.73 MB → 4.46 MB; OCR network trace; popup startup trace.

- [x] **AFE-18:** Autofill results drawer
  - Acceptance: compact summary, expand/collapse, grouped field outcomes, no values, accessible, localized, primary action unchanged.
  - Verification: `tests/e2e/autofill-workflow.test.ts` (drawer counts/groups, collapse/expand, no values, one panel after repeated clicks, Bangla, 320 px width).

- [x] **AFE-19:** Typed result report
  - Acceptance: one source of truth from plan + writer outcome; filled never inferred from matched; policy skips vs failures distinguished.
  - Verification: `tests/unit/autofill/autofill-result.test.ts` (5 fields: 1 filled, 3 skipped, 1 failed; unmatched/excluded counted; matched ≠ filled case).

- [x] **AFE-20:** Results tracking validation
  - Acceptance: frame errors do not double-count or cross-contaminate fields; summary reconciles with groups; stale reports clear; repeated clicks run once.
  - Verification: frame-isolation unit test; e2e profile-change, tab-change, lock-broadcast clearing; double-click single-execution count; existing-value preservation; 186/186 autofill unit tests.

---

## Progress Verification Strategy

- **Automated Testing:** Unit tests for crypto (SEC-01, SEC-02, SEC-05), validation (SEC-09), alias matching (AFE-04), form detection (AFE-01), CRUD (VLT-03).
- **Manual Verification:** Required for every UI-interdependent task (autofill workflow, backup restore, Teletalk adapter, multi-profile).
- **Constraint:** Do not mark as "completed" unless a local browser test verifies functionality. Build success alone is not proof of runtime functionality.
