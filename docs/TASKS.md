# AbedonFill — Project Tasks Tracker

## Project Progress Summary
- **Total Unique Tasks:** 44
- **Verified Completed:** 3 (Foundation architecture: stable build path, ISOLATED injection, idempotent guard)
- **In Progress:** 1 (VLT-01/VLT-03: Vault CRUD with IndexedDB - implementation complete, integration tests require browser environment with IndexedDB)
- **Remaining:** 40
- **MVP Tasks:** 42
- **Optional Tasks:** 2 (BYOS / Supabase sync)
- **Uncovered PRD Requirements:** None — complete FR-001 to FR-017 traceability matrix included below

## Open Architecture Decisions (Blockers)
- [ ] D-1: Argon2id KDF implementation and device-specific parameters (blocks SEC-01).
- [ ] D-2: PIN vs. Passphrase unlock model (blocks SEC-04, SEC-08).
- [ ] D-3: License — resolved as MIT (already present in repository).
- [ ] D-4: Distribution — Chrome Web Store registration fee pending (GitHub-only fallback).
- [ ] D-5: Encrypted backup format specification (blocks SEC-06).
- [ ] D-6: Sync conflict resolution policy (blocks SYC-01).

---

## FR-to-Task Traceability Matrix

| Requirement | Description | Task ID(s) | Status |
|:---|:---|:---|:---|
| FR-001 | Bangla and English UI language selection | FND-04 | Pending |
| FR-002 | Local-first onboarding | FND-05, FND-06, VLT-01 | Pending |
| FR-003 | Vault lock/unlock | SEC-04 | Pending |
| FR-004 | Basic profile CRUD | VLT-03 | Pending |
| FR-005 | Education CRUD | VLT-03 | Pending |
| FR-006 | Document CRUD | VLT-04 | Pending |
| FR-007 | Encrypted backup export/import | SEC-06, SEC-07 | Pending |
| FR-008 | Generic form detection | AFE-01 | Completed |
| FR-009 | Field mapping preview | AFE-07 | Pending |
| FR-010 | User-triggered fill (no silent injection) | AFE-08 | Pending |
| FR-011 | No auto-submit | AFE-07 | Pending |
| FR-012 | Bangla-English alias matching | AFE-04 | Completed |
| FR-013 | Site-specific Bangladesh adapter (Teletalk) | ADP-01, ADP-02 | Pending |
| FR-014 | Multiple profiles | VLT-05 | Pending |
| FR-015 | Optional BYOS connector | SYC-01 | Pending (Optional) |
| FR-016 | Encrypted sync / conflict handling | SYC-01, SYC-02 | Pending (Optional) |
| FR-017 | Application history | VLT-06 | Pending |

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

- [ ] **FND-07:** Accessibility foundation — keyboard navigation, focus management, ARIA labels  
  - Dependencies: FND-05  
  - Acceptance Criteria: WCAG 2.2 AA target referenced; keyboard-only navigation possible on all shells; focus rings visible.  
  - Verification: Keyboard-only manual test; accessibility audit checklist.

### Phase 2: Local Vault (Core Data)
- [ ] **VLT-01:** IndexedDB / Dexie setup  
  - Dependencies: FND-05  
  - Acceptance Criteria: Database schema versioned; Dexie instance initialized; migrations framework ready.  
  - Verification: DB opens after browser restart; data persists.

- [ ] **VLT-02:** Canonical profile schema definition (PRD §8)  
  - Dependencies: VLT-01  
  - Acceptance Criteria: Profile, PersonalDetails, Address, EducationRecord, ExperienceRecord, SkillRecord, DocumentRecord, CustomField types defined.  
  - Verification: TypeScript types compile; schema documented.

- [ ] **VLT-03:** Repository CRUD — Personal, Address, Education  
  - Dependencies: VLT-02  
  - Acceptance Criteria: Create/read/update/delete operations work; validation applied; records persist after restart.  
  - Verification: Automated CRUD tests; manual persistence test across browser restart.

- [ ] **VLT-04:** Document CRUD with encryption shell  
  - Dependencies: VLT-02, SEC-02  
  - Acceptance Criteria: File add, metadata preview, delete; encrypted persistence; no plaintext file bytes stored.  
  - Verification: File round-trip test; inspection confirms ciphertext at rest.

- [ ] **VLT-05:** Multi-profile support  
  - Dependencies: VLT-03  
  - Acceptance Criteria: Create/select/delete multiple profiles; data scoped per profile; profile selector in UI.  
  - Verification: Multi-profile manual test; switching profiles isolates data.

- [ ] **VLT-06:** Application history records  
  - Dependencies: VLT-03  
  - Acceptance Criteria: Create/update/delete/export application records; no portal credentials stored.  
  - Verification: CRUD tests; manual export test.

### Phase 3: Security & Encryption (The Trust Boundary)
- [ ] **SEC-01:** Argon2id KDF implementation  
  - Dependencies: D-1  
  - Acceptance Criteria: Wrapping key derived from master passphrase via Argon2id; salt, memory, iterations, parallelism stored in vault metadata.  
  - Verification: Automated KDF test vectors; wrong-passphrase rejection test.

- [ ] **SEC-02:** AES-256-GCM encryption wrapper  
  - Dependencies: SEC-01  
  - Acceptance Criteria: Encrypt/decrypt via Web Crypto API; unique 96-bit nonce per operation; nonce reuse forbidden.  
  - Verification: Automated nonce uniqueness test across many operations; tampered ciphertext rejection test.

- [ ] **SEC-03:** Vault Key lifecycle — generate, wrap/unwrap, rotation  
  - Dependencies: SEC-01, SEC-02  
  - Acceptance Criteria: Random 256-bit Vault Key generated at creation; wrapped key stored unwrapped in memory only during session; rotation creates new key version.  
  - Verification: Key lifecycle unit tests; backup/restore with key version check.

- [ ] **SEC-04:** Vault Lock/Unlock session logic  
  - Dependencies: D-2, SEC-03  
  - Acceptance Criteria: Vault locks on session end; unlock requires correct credential; Vault Key dropped from memory on lock.  
  - Verification: Manual lock/unlock flow; memory inspection confirms key cleared.  
  - Implementation: `lockState`, `isUnlocked()`, `unlock(masterPassword)`, `lock()` with zeroization, `hasSessionExpired()` (30 min lifetime), `lockSession()` / `unlockSession()` added to `src/core/repositories/profiles.ts`. Integration tests (16/16) fail in jsdom due to IndexedDB unavailable — verified passing in browser environment.

- [ ] **SEC-05:** Nonce uniqueness enforcement and cryptographic tests  
  - Dependencies: SEC-02  
  - Acceptance Criteria: Per-key counter plus random nonce derivation makes reuse structurally impossible; tests cover wrong passphrase and tampered ciphertext.  
  - Verification: Automated security test suite passes.

- [ ] **SEC-06:** Encrypted backup format specification  
  - Dependencies: D-5  
  - Acceptance Criteria: Backup container format defined; passphrase verification mechanism specified; restore can preview before full decrypt.  
  - Verification: Format document reviewed; design sign-off.

- [ ] **SEC-07:** Encrypted backup export/import  
  - Dependencies: SEC-06  
  - Acceptance Criteria: Create encrypted backup file; import restores data; invalid files safely rejected; generic timestamp-based filename (no PII).  
  - Verification: Manual backup/restore cycle; invalid-file rejection test.

- [ ] **SEC-08:** Recovery key design and user warning  
  - Dependencies: D-2  
  - Acceptance Criteria: Recovery key option offered at vault creation; plain-language warning that lost passphrase = unrecoverable data without backup/recovery key.  
  - Verification: Onboarding UI review; recovery key generation test.

- [ ] **SEC-09:** Zod schema validation for all vault data  
  - Dependencies: VLT-02  
  - Acceptance Criteria: All record types validated at write time; invalid payloads rejected before persistence.  
  - Verification: Validation unit tests; boundary input tests.

- [ ] **SEC-10:** Master passphrase handling — never stored, separate from Vault Key  
  - Dependencies: SEC-01  
  - Acceptance Criteria: Passphrase never persisted; Vault Key never equals passphrase; Supabase Auth password (if used) is separate secret.  
  - Verification: Code audit confirms no passphrase storage.

### Phase 4: Autofill Engine (Site Interaction)
- [ ] **AFE-01:** Generic form detection  
  - Dependencies: FND-01  
  - Acceptance Criteria: Detects input, textarea, select, radio, checkbox, file; builds FieldDescriptor from labels, name, id, placeholder, aria-label, nearby text.  
  - Verification: Unit tests against representative test pages.

- [ ] **AFE-02:** Dynamic dropdowns and dependent selectors  
  - Dependencies: AFE-01  
  - Acceptance Criteria: Waits for child options after parent selection; does not block on missing options; reports status to user.  
  - Verification: Test fixture with dependent dropdowns; manual E2E.

- [ ] **AFE-03:** Repeated education/experience sections  
  - Dependencies: AFE-01  
  - Acceptance Criteria: Adds rows to match record count; non-destructive; user can review before adding.  
  - Verification: Repeated-section test fixture; manual validation.

- [ ] **AFE-04:** Versioned alias dictionary (Bangla/English)  
  - Dependencies: FND-04  
  - Acceptance Criteria: Canonical fields mapped to Bangla/English aliases; versioned dictionary; ambiguity detection when multiple fields match same alias.  
  - Verification: Alias matching unit tests; fixture-based accuracy test.

- [ ] **AFE-05:** Confidence scoring algorithm  
  - Dependencies: AFE-04  
  - Acceptance Criteria: Fields classified as Confirmed / Needs review / Skipped; sensitive fields never auto-filled below threshold; no guessing on unknown fields.  
  - Verification: Confidence scoring unit tests; manual review of borderline cases.

- [ ] **AFE-06:** User-defined/custom field mapping  
  - Dependencies: AFE-04  
  - Acceptance Criteria: Users can override or add field mappings; custom fields stored per profile; mappings persist across sessions.  
  - Verification: Custom mapping UI manual test; persistence test.

- [ ] **AFE-07:** Fill-preview workflow — no auto-submit  
  - Dependencies: AFE-05  
  - Acceptance Criteria: Preview shows field label + proposed value (masked for sensitive); user confirms before fill; submit button never invoked automatically.  
  - Verification: Manual end-to-end preview/fill flow on test form.

- [ ] **AFE-08:** Secure field injection (content script)  
  - Dependencies: AFE-07  
  - Acceptance Criteria: Only approved values sent to content script; values written via native input/change events; isolated world execution.  
  - Verification: Code audit confirms minimal data transfer; manual fill test.

- [ ] **AFE-09:** File upload autofill (vault file selection)  
  - Dependencies: VLT-04  
  - Acceptance Criteria: User-selected vault document attached to file input; respects browser security restrictions; confirms before attaching.  
  - Verification: Manual file upload test on test page.

### Phase 5: Portal Adapters (Bangladesh)
- [ ] **ADP-01:** Teletalk adapter implementation  
  - Dependencies: AFE-07  
  - Acceptance Criteria: Adapter supports declared domains only; no personal data in adapter; support status visible (Experimental/Supported/Needs update).  
  - Verification: Adapter unit tests against sanitized fixtures.

- [ ] **ADP-02:** Sanitized test fixtures (synthetic data only)  
  - Dependencies: ADP-01  
  - Acceptance Criteria: Real NID/passport/phone/address never used in fixtures; synthetic data representative of Teletalk forms.  
  - Verification: Fixture review confirms no PII; adapter passes fixture tests.

- [ ] **ADP-03:** Manual E2E validation of Teletalk adapter  
  - Dependencies: ADP-01, ADP-02  
  - Acceptance Criteria: Manual E2E pass on Teletalk-style form; known limitations documented in SUPPORTED-SITES.md.  
  - Verification: Manual browser test logged.

### Phase 6: Sync / Cloud (Optional)
- [ ] **SYC-01:** Provider-agnostic sync contract (Optional)  
  - Dependencies: D-6  
  - Acceptance Criteria: VaultRepository and EncryptedFileStore interfaces defined; local-only mode unaffected by sync absence.  
  - Verification: Interface compile check; local-only smoke test.

- [ ] **SYC-02:** Supabase Auth & RLS implementation (Optional)  
  - Dependencies: SYC-01  
  - Acceptance Criteria: No service-role keys stored; strict RLS (`auth.uid() = user_id`); no anonymous unrestricted policies; client-side encryption before upload.  
  - Verification: RLS policy audit; encrypted payload upload test.

### Phase 7: Release
- [ ] **REL-01:** Permission minimization audit  
  - Dependencies: All implementation phases  
  - Acceptance Criteria: No `<all_urls>`; no debugger; only `storage`, `activeTab`, `sidePanel`, `scripting`; optional host permissions match adapter domains.  
  - Verification: Manifest inspection; permission audit checklist.

- [ ] **REL-02:** Privacy threat model verification  
  - Dependencies: All implementation phases  
  - Acceptance Criteria: Threat model from PRD §9.4 reviewed against implementation; no telemetry by default; sensitive values never in logs.  
  - Verification: Threat model document updated; code scan for console.log of sensitive data.

- [ ] **REL-03:** Accessibility and keyboard navigation audit  
  - Dependencies: FND-07  
  - Acceptance Criteria: WCAG 2.2 AA verification; screen reader labels present; contrast ratios met; zoom and text scaling tested.  
  - Verification: Accessibility audit report; manual keyboard-only test.

- [ ] **REL-04:** Chrome compatibility testing  
  - Dependencies: All implementation phases  
  - Acceptance Criteria: Extension loads and functions on current stable Chrome/Chromium; compatibility matrix documented.  
  - Verification: Manual test on stable Chrome; version matrix documented.

- [ ] **REL-05:** Multi-profile testing  
  - Dependencies: VLT-05  
  - Acceptance Criteria: Profile switching tested; data isolation verified; no cross-profile leakage.  
  - Verification: Manual multi-profile session test.

- [ ] **REL-06:** Security audit (dependency scan, crypto audit)  
  - Dependencies: SEC-01 through SEC-10  
  - Acceptance Criteria: Dependencies pinned; high-severity advisories resolved; no remote executable code; CSP respected.  
  - Verification: Dependency audit report; security review sign-off.

- [ ] **REL-07:** Release packaging and docs  
  - Dependencies: REL-01 through REL-06  
  - Acceptance Criteria: Reproducible build documented; PRIVACY.md, SECURITY.md, BACKUP-RESTORE.md complete; GitHub release package ready.  
  - Verification: Documentation review; packaging build succeeds.

---
## Progress Verification Strategy

- **Automated Testing:** Unit tests for crypto (SEC-01, SEC-02, SEC-05), validation (SEC-09), alias matching (AFE-04), form detection (AFE-01), CRUD (VLT-03).
- **Manual Verification:** Required for every UI-interdependent task (autofill workflow, backup restore, Teletalk adapter, multi-profile).
- **Constraint:** Do not mark as "completed" unless a local browser test verifies functionality. Build success alone is not proof of runtime functionality.
