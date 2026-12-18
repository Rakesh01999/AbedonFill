# AbedonFill — Post-Implementation Audit Report

**Audit date:** 2026-12-17
**Primary repository (inspected, not modified):** `E:\work\AbedonFill`
**Reference repository (read-only):** `E:\tmp\AbedonFill`
**Auditor role:** Senior Software Engineer / Architect / Security Engineer / QA Engineer
**Method:** source inspection, documentation cross-check, type-check, production build, unit tests, Playwright e2e suite, and independent Playwright/Chromium runs of the unpacked extension against disposable browser profiles.

> No project source or configuration file was changed during this audit. The only file created is this report. The requested production build regenerated the gitignored `dist/` output, and the e2e run's generated `test-results/` directory was removed afterwards. The reference repository was only read.

---

## 1. Executive summary

The implementation is substantial and, for the audited workflows, largely real rather than decorative: the tracker, profile/tracker JSON transfer, and encrypted backup/restore all work end-to-end in a real Chromium with an unpacked build of the extension. I independently created a profile and a tracker entry, exported both plaintext JSON formats, exported an encrypted backup, restored that backup into a **fresh** browser profile, restored a synthetic **v1** backup, switched the vault to **Protected Mode**, locked/unlocked it with wrong and correct passphrases, switched the UI to **Bangla**, and checked 390/820/1280 px layouts. All of those checks passed, with two exceptions noted below.

The implementation is **not release-ready**:

- The automated test baseline is red: `npm test` reports **36 failed tests in 8 project test files** (plus 5 `node_modules` test files wrongly collected by the Vitest config), and `npx playwright test` reports **1 failed / 6 passed**. Most vault failures are timeouts against the hand-written IndexedDB mock, which means the vault/backup/transfer paths have **no effective automated integration coverage**. My browser checks partially compensate but are not a regression suite.
- A latent hardcoded fallback (`initialize('default-password')`) still exists in `ProfilesRepository.create()`.
- Backup export accepts a one-character passphrase and does not ask for confirmation; a typo can produce a permanently unrecoverable backup, and a weak passphrase makes the wrapped data key brute-forceable offline.
- Restore ignores the KDF parameters stored in the backup manifest, so an older backup produced with different PBKDF2 iterations would fail despite the manifest carrying the values.

**Overall completion assessment:** the tracker, JSON transfer and backup/restore features are implemented and demonstrably functional in the happy path, with several medium-severity compatibility, integrity and UX defects. Security fundamentals (encryption at rest, worker-owned key, no secrets in backups) held up under inspection and testing. Quality gates (tests) are the main blocker.

---

## 2. Actual repository architecture and feature inventory

### 2.1 Stack and layout (verified)

| Area | Reality |
|:--|:--|
| Platform | Chrome MV3 extension, `manifest.json` (`manifest_version: 3`), permissions `storage, activeTab, sidePanel, scripting, alarms`; `host_permissions: []`; optional `http/https` host permissions; programmatic content-script injection. |
| UI | React 19 + `react-dom/client`, built by Vite 6 + `@crxjs/vite-plugin`; three surfaces: popup, options page, side panel. No component library; hand-written inline CSS in each `index.html`. |
| Language/build | TypeScript 5.7, `tsc` (noEmit) then two Vite builds (`vite.config.ts` for the app, `vite.content.config.ts` for the IIFE content script). |
| Storage | IndexedDB database `AbedonFillVault` via Dexie 4, schema v2: `profiles, vault, education, experience, documents, applications`. `chrome.storage.local` holds only non-sensitive preferences (`language`, security toggles, `activeProfileId`); `chrome.storage.session` holds auto-lock timestamps and lock broadcasts. |
| Crypto | WebCrypto only: PBKDF2-HMAC-SHA-256 (100 000 iterations, per-vault 16-byte salt) → AES-256-GCM non-extractable key. Convenience Mode wraps a random data key with a non-extractable device key stored in IndexedDB; Protected Mode wraps it with a passphrase-derived KEK. |
| Trust boundary | `src/background/service-worker.ts` owns the single `ProfilesRepository` instance; popup/options/side panel call it through `src/shared/autofill-client.ts`. Content script is vault-free and only writes approved fill-plan entries. |
| Network | None. `fetch`/XHR/WebSocket/beacon/URLs are absent from `src/` (grep). |

### 2.2 Feature inventory

| Feature | Status | Evidence |
|:--|:--|:--|
| Encrypted profile vault, CRUD, multi-profile | Implemented | `core/repositories/profiles.ts`; browser run created/edited/listed a profile. |
| Convenience Mode / Protected Mode | Implemented | `service-worker.ts` (`ensureVaultReady`, `VAULT_ENABLE_PROTECTION`); browser run enabled protection, locked, rejected a wrong passphrase, unlocked with the right one. |
| Auto-lock (independent setting) | Implemented | `enforceAutoLock`, `touchActivity`, `purgeAutoLockState`; not exercised in real time during the audit. |
| Job application tracker | Implemented | `applications` store + repository CRUD + `options/main.tsx` Applications page; browser run created, listed and exported one entry. |
| Profile JSON export/import | Implemented | `transfer/profile-transfer.ts`, repository methods, `ImportPanel`; browser run exported one profile. |
| Tracker JSON export/import | Implemented | `transfer/application-transfer.ts`; browser run exported one tracker entry and preview detected it as a duplicate. |
| Encrypted backup v2 (profiles + tracker) | Implemented | `backup/export.ts`; browser run exported and restored into a fresh vault. |
| v1 backup compatibility | Implemented | Code accepts `schemaVersion <= 2`, optional `applications`; browser run restored a synthetic v1 manifest and left the tracker untouched. |
| Teletalk adapter / matcher / fill plan / DOM writer | Implemented (with known limits) | `src/autofill/**`, `src/content/**`; not re-verified on a live Teletalk form in this audit. |
| Bangla/English i18n | Implemented | `localization/i18n.ts` (600 catalog entries; all `translate()` keys used by popup/options/sidepanel resolve); Bangla nav verified in browser. |
| Documents vault | Partial | Add/list/delete works, but there is no view/download/decrypt path for stored document contents. |
| CV/OCR import | Not wired | `localization/cv-import.ts` is a skeleton; the reference project had a working PDF/Tesseract import. |
| SMS gateway / mobile bridge / QR pairing | Absent | Present in the reference project; not part of the primary `src/`. |

---

## 3. Input placeholder audit

### 3.1 Method

I enumerated every `<input>`, `<select>` and `<textarea>` rendered by `src/options/main.tsx`, `src/popup/main.tsx` and `src/sidepanel/main.tsx`, matched each `placeholder={translate('…')}` to the catalog in `src/localization/i18n.ts`, and checked the English/Bangla pairs programmatically. The reference catalog has **600 entries**, every `translate()`/`translatef()` key used by the three surfaces exists, no duplicate keys exist, no entry has an empty Bangla string, and every `{0}`/`{1}` token matches between `en` and `bn`.

### 3.2 Text-entry fields

| Surface / field | Placeholder key | Assessment |
|:--|:--|:--|
| Profile label | `pr.fLabelPh` | Specific. |
| Full name, Bangla name, English name | `pr.fFullNamePh`, `pr.fNameBnPh`, `pr.fNameEnPh` | Specific. |
| Father/mother name (EN/BN), father occupation | `pr.fFatherPh`, `pr.fFatherBnPh`, `pr.fMotherPh`, `pr.fMotherBnPh`, `pr.fFatherOccPh` | Specific; the Bangla examples repeat across father/mother, which is acceptable because the labels disambiguate. |
| Nationality, religion, spouse | `pr.fNationalityPh`, `pr.fReligionPh`, `pr.fSpousePh` | Specific. |
| NID, birth registration, passport | `pr.fNidNoPh`, `pr.fBirthRegPh`, `pr.fPassportPh` | Specific; NID/birth-registration use numeric input mode. |
| Mobile | `pr.fMobilePh` | Specific (`tel` input). |
| Confirm mobile | `pr.fMobileConfirmPh` | **Duplicated** verbatim with the mobile field. The label says "Confirm mobile number", so it is understandable, but a "re-enter" cue would be clearer. |
| Email | `pr.fEmailPh` | Specific (`email` input). |
| Quota, quota details, dependency status | `pr.fQuotaPh`, `pr.fQuotaDetailsPh`, `pr.fDepStatusPh` | Specific. |
| Address (present/permanent): care of, line, division, district, upazila, post, postcode | `pr.addr*Ph` | All present. **Division and District both show "e.g. Dhaka"**, which is ambiguous for the district field. Postcode is a plain text input (no numeric input mode). |
| SSC/HSC exam | `pr.eduExamSchoolPh` | **Same "e.g. SSC" placeholder for both SSC and HSC**; misleading on the HSC form. |
| SSC/HSC roll, group, other group, board, other board, registration | `pr.eduRollPh`, `pr.eduGroupPh`, `pr.eduGroupOtherPh`, `pr.eduBoardPh`, `pr.eduBoardOtherPh`, `pr.eduRegistrationPh` | Specific; roll uses numeric input mode. |
| Graduation/Masters exam, institute, subject, duration | `pr.eduExamVarsityPh`, `pr.eduInstitutePh`, `pr.eduSubjectPh`, `pr.eduDurationPh` | Specific. |
| Education result | `pr.eduResultSchoolPh` / `pr.eduResultVarsityPh` | Correctly varies by level. |
| Education year | `pr.eduYearPh` | Specific. |
| Extra education: course, institute, result, year | `pr.eduCoursePh`, `pr.eduInstitutePh`, `pr.eduResultVarsityPh`, `pr.eduYearPh` | Specific. |
| Experience: title, company, from, to, responsibilities, reference | `pr.exp*Ph` | Specific. |
| Skills entry | `pr.skillsPh` | Specific, but the input has **no label** (placeholder only). |
| Custom field key/value | `pr.customKeyPh`, `pr.customValPh` | Specific, but **no labels** (placeholder only). |
| Profile search | `pr.searchPlaceholder` + `aria-label={pr.searchAria}` | Specific and accessible. |
| Document name | `doc.namePh` | Specific. |
| Vault passphrase (gate/popup) | `popup.passphrasePlaceholder` | Specific; `type=password` with a show/hide toggle. |
| New/confirm passphrase (Protected Mode, rotation) | `sec.newPassPh`, `sec.confirmPassPh` | Specific; password type. |
| Backup passphrase | `bak.passPh` | **Misleading on export**: "Passphrase used when the backup was created" is shown while the user is *creating* a new backup passphrase. The same field is reused for restore, and `bak.passHint` repeats the past-tense wording. No confirmation field and no visibility toggle. |
| Tracker search | `app.searchPlaceholder` + `aria-label` | Specific and accessible. |
| Tracker: company, role, location, department, salary, source, applied through, URL, contact person/email/phone/other, notes | `app.*Ph` | Specific. URL uses `type=url` + url input mode; email `type=email`; phone `type=tel`. Bangla phone example mixes Bangla digits with Latin `X` placeholders. |
| Import JSON textarea | `transfer.pastePh` | Specific. |

### 3.3 Controls without placeholders

- Native `date` inputs (date of birth, applied/deadline/interview/follow-up): no placeholder, native date UI. Acceptable.
- All `<select>` controls: no `placeholder` attribute; `SelectField` always renders the generic option **"Select…"** (`pr.selectPh`) as the empty option. This is generic across gender, marital status, blood group, NID type, result type, education level, document type, profile pickers, tracker status/profile, filters and sort. Functional, but not field-specific.
- File inputs (document upload, JSON import, backup restore): native control, no placeholder. Acceptable.
- Checkboxes/radios: labels present.

### 3.4 Labels, accessibility, input types, validation

- Labels: the shared `Field` wraps the control inside a `<label>`, so most controls are programmatically associated. Search inputs and the status/sort selects have explicit `aria-label`s; icon-only buttons (eye, close, chip remove, custom-row delete) have `aria-label`s.
- **Accessibility gaps:** custom-field key/value inputs and the skills input rely on placeholders as their only accessible name. The tracker editor has no visible required indicator even though company *or* role is mandatory.
- Input types are mostly appropriate (`tel`, `email`, `url`, `date`, `password`, `search`; numeric input modes for NID, birth registration and roll). Postcode is plain text.
- **Validation gaps:** the profile save checks only label/full-name presence and mobile/confirm equality (and only when both are non-empty). Email/phone/postcode formats are not checked (HTML constraint validation never runs because there is no native form submit). The tracker save checks only company/role; URL, email, phone and date ordering are not validated. `maxLength` is a `TextField` prop but is never passed anywhere, so manual input is unbounded.

---

## 4. Job Application Tracker audit

| Requirement | Verdict | Evidence |
|:--|:--|:--|
| Creation | **Verified in Chrome** | Options → Applications → "Log application" modal; row `Acme Audit Co · QA Engineer · Dhaka · Audit Profile · Interview · 2027-01-15` appeared and "Application saved." was shown. |
| Editing | Implemented (code inspection) | `startEditApp` → `updateApplication`; same modal. Not separately exercised in the browser run. |
| Deletion | Implemented (code inspection + confirm dialog) | `ConfirmDialog` at `options/main.tsx:2746-2754`; `handleDeleteApp` calls `deleteApplication`. |
| Statuses | Implemented | `ApplicationStatus` union with 9 values (`interested, preparing, applied, assessment, interview, offer, rejected, withdrawn, saved`) in `canonical-schema.ts:166-181`; the UI select and filter use the same list. |
| Status transitions | **Not enforced** | Any status can be set to any other; there is no state machine, transition validation or audit trail. This may be acceptable for a personal tracker, but it is not "transition handling". |
| Search | Verified (code) / browser-verified table | Client-side search over company, role, location, source, department, notes and contact fields (`options/main.tsx:2168-2177`). |
| Filtering | Implemented | Status filter plus clickable status-count pills. |
| Sorting | Implemented | Recently updated (default), applied desc, deadline asc, company asc, with empty values last (`options/main.tsx:2178-2191`). |
| Details view | Implemented | Read-only modal with every record field (`options/main.tsx:2694-2743`). |
| Job posting link | Implemented, guarded | Only rendered as `<a>` when `isSafeHttpUrl()` is true; otherwise shown as text (`options/main.tsx:2727`). |
| Follow-up information | Implemented | `followUpAt`, `interviewAt`, deadlines, plus overdue highlighting for follow-up in the table. Deadline overdue is not highlighted in the table. |
| Notes | Implemented | Free text, encrypted with the record, rendered as text (`white-space: pre-wrap`). |
| Profile linking via stable IDs | Implemented | `profileId` stored in the encrypted record; the picker uses profile IDs; export preserved `profileId: 48ec57fa-…`; restored row resolved the profile label. Deleting a profile leaves a dangling ID; the UI then shows "Linked profile no longer exists". |
| Persistence after reload | **Verified indirectly in Chrome** | Data survived a Protected Mode lock/unlock cycle and a full backup round trip into a fresh profile; IndexedDB is the store. |
| Convenience Mode | Verified in Chrome | Fresh profile auto-unlocked; tracker CRUD/export worked with no passphrase prompt. |
| Protected Mode | Verified in Chrome | Enabled protection, locked, wrong passphrase showed "Incorrect master passphrase", correct passphrase unlocked, and the tracker row was still listed and readable. |
| Empty states | Implemented | "No applications yet" card with a create button; "No applications match this search." for an empty result. |
| Responsive behavior | Verified in Chrome | No horizontal overflow at 390, 820 or 1280 px; the table is wrapped in `overflow-x:auto` and hides a column at ≤640 px. |
| Localization | Catalog-complete; partially browser-verified | All `app.*` keys have Bangla entries; Bangla navigation was verified in the browser. The tracker table itself was not re-read in Bangla field-by-field. |
| Individual export | Implemented | "Export one" in the details modal (`options/main.tsx:2704-2706`). Bulk export verified in browser. |
| Individual import | Supported through the same import panel (single-record envelope or bare object) | `extractApplicationRecords()` falls back to `[parsed]`. No dedicated per-record import button. |

**Tracker-specific observations**

- The popup "Track this page" action creates an entry with `company = hostname`, `role = tab title`, `status = applied`, today's date, and no duplicate check; repeated clicks create duplicates.
- The tracker table renders `translate('app.role')` in the company cell when `company` is empty, which reads as a field label rather than a missing value.
- Importing tracker JSON preserves an unknown `profileId` without warning; the broken link is only visible later in the details view.

---

## 5. Profile JSON import/export audit

| Requirement | Verdict | Evidence |
|:--|:--|:--|
| Individual export | **Verified in Chrome** | "Export selected" produced `{app:"AbedonFill", kind:"profiles", schemaVersion:2, exportedAt, profiles:[…]}` with one record. |
| Bulk export | Implemented | "Export all" → `exportProfilesJson()` → one envelope with every profile (`profiles.ts:838-846`). |
| Schema/version metadata | Implemented | Envelope `app`/`kind`/`schemaVersion`/`exportedAt`; per-record `schemaVersion`, `createdAt`, `updatedAt`, `id`. Parser accepts v1 legacy shapes (bare object, array, `{profiles}`) and rejects versions newer than 2 (`common.ts:164-171`). |
| Duplicate handling | Implemented | Preview marks `duplicate-id` and `duplicate-content` (label + full name + email + phone fingerprint); strategies `skip` and `copy` (`profiles.ts:850-965`). |
| Conflict handling | No overwrite | `copy` assigns a fresh UUID on ID conflict; `skip` leaves existing records alone. There is no merge/replace strategy. |
| Validation and preview | Implemented | Size (8 MB), depth (20), record count (1000), prototype-pollution keys, field whitelists, per-record issues; preview performs no writes (`previewProfilesJson`). |
| Existing data preservation | Implemented | New IDs only; writes in one Dexie transaction after encryption. |
| Round-trip compatibility | **Partial** | Export carries documents as metadata with empty `encryptedBlob/iv/salt`; import deliberately sets `documents: []` and emits a `documents-omitted` warning (`profile-transfer.ts:206-209, 289-296`). `sessionVersion` is not carried (import defaults to 1). Everything else in the canonical whitelist round-trips and is covered by `tests/unit/transfer/transfer-json.test.ts`. |
| Legacy/reference shape | **Partial / defective** | `coerceLegacyFlat()` maps `name/fullName/email/mobile/nidNo/dob` and a few address keys, but the reference project's exported profiles use `presentDistrict`, `presentUpazila`, `presentPost`, `presentPostcode`, `presentCareOf`, `presentAddress`, flat `sscExam`/`hscExam`/… and `experienceComputer` fields (`E:\tmp\AbedonFill\types\models.d.ts:21-99`, `profiles.ts:1018-1046`). Of those, only the generic `district`-style keys are read, so most reference address and all flat education fields are silently lost. |
| UI warnings | Implemented | Export requires a confirmation dialog with a plaintext-PII warning; import shows a warning banner. Strings are localized in both languages. |

---

## 6. Tracker JSON import/export audit

| Requirement | Verdict | Evidence |
|:--|:--|:--|
| Individual export | Implemented (code) | `exportApplicationJson(id)` (`profiles.ts:1056-1060`), "Export one" in the detail modal. |
| Bulk export | **Verified in Chrome** | Produced `{app:"AbedonFill", kind:"applications", schemaVersion:2, exportedAt, applications:[…]}` with all fields, `status:"interview"`, `followUpAt:"2027-01-15"`, `profileId` preserved. |
| Schema/version metadata | Implemented | Same envelope pattern; legacy bare array and v1 envelope accepted (`application-transfer.ts:175-198`). |
| Duplicate/conflict handling | **Verified in Chrome (preview)** | Re-importing the exported file showed "1 record(s): 0 ready, 1 duplicate(s), 0 invalid." and the import button was disabled under the default skip strategy. |
| Invalid JSON | Implemented | `parseTransferJson` throws a `TransferError` with code `invalid-json`; unit test covers malformed JSON for profiles (same parser for apps). |
| Unsupported schema | Implemented | `schemaVersion: 3` is rejected (`tests/unit/transfer/transfer-json.test.ts:144-147`). |
| Missing linked profile | **Not handled** | `normalizeApplication()` keeps `profileId` and `importApplicationsJson()` writes it without checking that the profile exists; the preview emits no issue (`application-transfer.ts:72-88, 102-159`; `profiles.ts:1068-1181`). |
| Existing data preservation | Implemented | Never `put`s over an existing ID: an ID conflict or missing ID gets a new UUID; content duplicates are skipped or copied under a new ID (`profiles.ts:1126-1150`). Writes are one transaction after encryption. |
| Round-trip compatibility | Good for this build | All modeled fields (company, role, all contacts, notes, status, four dates, `profileId`, `id`, timestamps) survive; status aliases map legacy names. |
| Reference-project compatibility | **Partial** | The reference tracker model has `organization, position, profileId, url, deadline, status, userId, feeStatus, password, notes` (`E:\tmp\AbedonFill\types\models.d.ts:102-117`). `organization`/`position` are mapped, and statuses (`planned, admit_card, exam, result`) are aliased. `userId`, `feeStatus` and `password` are **silently dropped** by the whitelist. |

---

## 7. Full backup & restore compatibility audit

### 7.1 What is included

- **Profiles:** yes. Every raw `profiles` row is copied as `encryptedData` (personal/identity/address/education/experience encrypted; skills/customFields plaintext by design; document blobs preserved inside the record).
- **Tracker:** yes, in schema v2. Every `applications` row is copied exactly as `{id, payload, iv}`; the application JSON is never decrypted into the backup (`backup/export.ts:169-175`).
- **Documents:** the manifest's `documents` array is always empty (`documents: allProfiles.length > 0 ? [] : []`), but encrypted document blobs ride inside each profile's `encryptedData`. `summary.totalDocuments` counts them.
- **Settings:** no (language, security mode, auto-lock, active profile are not backed up).

### 7.2 Encrypted backup behavior (verified)

Browser export of a backup with one profile and one application:

- `schemaVersion: 2`, `profiles: 1`, `applications: 1`, `wrappedDataKey: true`.
- The backup text contained **no** plaintext company (`Acme Audit Co` → `false`), **no** plaintext note (`Secret audit note 42` → `false`) and **no** backup passphrase (`audit-backup-pass` → `false`).
- The tracker row's keys were exactly `id,payload,iv`.

The manifest itself is not encrypted: profile labels, IDs, timestamps, KDF salt, and the wrapped key blobs are visible. This is consistent with the documented design, but it should be stated plainly to users (the UI currently just says the file is protected by the passphrase).

### 7.3 Restore behavior (verified)

- **Fresh vault:** restored `1 profile` and `1 application` from the backup into a brand-new browser profile; the tracker row reappeared with its company/role/status/follow-up and the linked profile label. This exercises the `wrappedDataKey` path.
- **Existing vault (v1-style backup):** after the first restore, a synthetic `schemaVersion: 1` backup without `applications` produced "Restored 1 profile(s)" and the tracker still had exactly 1 row; profile count went from 1 to 2. Existing records were kept and the restored copy got a fresh ID (no overwrite).
- **Unsupported version:** `schemaVersion: 99` produced "Backup schema version 99 is incompatible with this AbedonFill build".
- **Wrong passphrase / corruption:** covered by `tests/unit/transfer/transfer-json.test.ts:150-181` (WrongPassphraseError for a bogus wrapped key; IncompatibleSchemaError; InvalidBackupError). The whole file is decrypted and validated before the single write transaction.

### 7.4 Compatibility findings

1. **KDF parameters are stored but ignored on restore (Medium).** `exportBackup` writes `kdf.iterations = 100000`, `memoryKib`, `parallelism` (`backup/export.ts:219-223`), and `docs/BACKUP-RESTORE.md` says they are stored so restore can use them. `restoreBackup` calls `deriveKey(masterPassword, saltBuffer)` with no `kdfParams` at three places (`backup/export.ts:324, 331, 335`), so a backup made with a different iteration count cannot be restored even though the manifest records it.
2. **`wrappedVaultKey` is a placeholder** (`keyVersion: 1`, empty `wrappedKey`/`wrapNonce`, `backup/export.ts:225-229`) and `keyVersion` is hardcoded to 1 rather than the vault's actual version. Restore ignores both, so no current failure, but the format is misleading for any other consumer.
3. **Document blobs are restored as-is, not re-encrypted under the target key (Medium).** `decryptProfileData` preserves `documents` (`crypto.ts:320-324`) and `encryptProfileData` copies them unchanged (`crypto.ts:284-288`). In a cross-vault restore the profile fields are re-encrypted under the target key, but each document's `encryptedBlob` remains encrypted under the source vault key and can never be decrypted by the target vault. There is also no UI to decrypt/download documents at all.
4. **Restore UI on failure (Medium).** If restore throws, `handleRestoreConfirmed` sets the error but never clears `pendingRestore`, so the confirmation modal stays open; the error banner is rendered in the page behind the modal overlay. This was observed in the browser run (the overlay intercepted all clicks after the schema-99 failure).
5. **Fresh-vault passphrase semantics.** If the vault is locked and no metadata exists, `RESTORE_BACKUP` calls `repo.initialize(passphrase)`, making the backup passphrase the new vault's master passphrase. In the default Convenience Mode the worker auto-creates a vault first, so this path rarely runs. If an existing locked vault is present and the backup passphrase differs from the vault passphrase, `repo.initialize(passphrase)` throws before restore. This behavior is not explained in the UI.

---

## 8. Security and data integrity audit

### 8.1 Storage and encryption architecture

- Profile sensitive fields are encrypted per value as `"<base64 ciphertext>|<base64 iv>"`; tracker rows are `{id, payload, iv}` with the full application JSON as AES-GCM ciphertext. Only opaque IDs and non-sensitive metadata are plaintext at rest (verified in `dexie.ts`, `profiles.ts`, `crypto.ts`).
- The vault key is held **only in the service worker's memory**. `chrome.storage.local/session` contain only preferences, timestamps and lock broadcasts (grep of all `chrome.storage` calls). Convenience Mode additionally stores a non-extractable device `CryptoKey` and the wrapped data key in IndexedDB — by design, but it means a local attacker who can run code in the browser profile can open the vault without a passphrase.
- No network calls exist in `src/`, so no vault data can leave the extension except through the user-initiated file downloads.

### 8.2 Verified protections

- Backup and JSON exports contain no passphrases or raw keys (backup text checks above; `wrappedDataKey` is AES-GCM ciphertext of the key, not raw).
- Imported JSON is size/depth-limited, prototype-pollution-checked, field-whitelisted and never evaluated as code (`transfer/common.ts:67-119`).
- Imports never overwrite existing records; writes are transactional (`profiles.ts:943-956, 1161-1172, 1261-1264`).
- Tracker job URLs become links only for `http(s)` (`isSafeHttpUrl`); every other value is rendered as React text.
- Backup restore validates schema, decrypts everything first, then writes profiles and applications in one Dexie transaction.

### 8.3 Security findings

| Severity | Finding | Evidence |
|:--|:--|:--|
| High (latent) | `ProfilesRepository.create()` falls back to `initialize('default-password')` if no key is present. The UI always checks `isUnlocked()` in the worker first, so it is not reachable today, but any future caller could create a vault protected by a known password. | `profiles.ts:608-616` |
| High | Backup passphrase has no minimum length and no confirmation. Export accepts any non-empty string; the wrapped data key is protected only by that passphrase (PBKDF2 100k). A typo makes the backup unrecoverable; a weak passphrase is brute-forceable offline. | `options/main.tsx:1135-1152`; `service-worker.ts:532-536`; `backup/export.ts:156-163`; browser export accepted `audit-backup-pass` without confirmation |
| Medium | Recovery shares have no cryptographic role. They are random 16-byte values, never stored, and `recoverWithShares()` validates only that they are non-empty before deriving the key from the passphrase alone. The UI honestly says the original passphrase is still needed, but the shares cannot serve even as a second factor. | `crypto.ts:60-94`; `profiles.ts:1439-1468`; `i18n.ts:480` |
| Medium | Filled PII values are logged with `console.debug` in production. | `content/writer.ts:177-180` |
| Medium | PBKDF2 at 100 000 iterations is below current OWASP guidance for PBKDF2-HMAC-SHA-256, and the Argon2id branch calls a non-existent WebCrypto algorithm (it throws). | `crypto.ts:104-135` |
| Medium | Legacy key rotation is not atomic: profiles and tracker rows are re-encrypted and written one by one, and the metadata verifier is updated last. A failure mid-way can leave records under different keys. The Protected Mode re-wrap path only updates metadata. | `profiles.ts:1294-1347` |
| Medium | `education.ts`, `experience.ts` and `documents.ts` each instantiate `new ProfilesRepository()` at module scope. They are currently unimported, but importing them would create additional locked vault instances and break the "worker is the sole key owner" invariant. | `core/repositories/education.ts:4`, `experience.ts:4`, `documents.ts:4` |
| Low | `recoverWithShares` only accepts `ArrayBuffer` salts; a `Uint8Array` salt (the normal creation format) makes recovery throw. | `profiles.ts:1460-1465` |
| Low | Unlimited unlock attempts; no throttling. | `VAULT_UNLOCK` handler |

---

## 9. Reference repository comparison

The reference repository (`E:\tmp\AbedonFill`) is an earlier, flat, vanilla TypeScript implementation: separate HTML pages (`profiles.html`, `applications.html`, `popup.html`, `sms-sync.html`, `mobile-sms-bridge.html`), a background message router, plaintext `chrome.storage.local`, a bundled OCR/PDF stack and an optional Android SMS gateway. It has no vault, no encryption, no React, no i18n catalog and no backup/restore.

| Aspect | Reference | Primary now | Assessment |
|:--|:--|:--|:--|
| Storage | `chrome.storage.local` plaintext | Dexie/IndexedDB vault, AES-GCM | Major security improvement. |
| Key authority | None (no vault) | Service worker owns the single repository | Independently architected; the "background-as-store" pattern is explicitly acknowledged in `autofill-client.ts`. |
| Profiles | Flat object, one page, document/CV import | Nested canonical schema, React editor, encrypted documents | Huge expansion. |
| Tracker | Organization/position/profile/url/deadline/status/userId/feeStatus/password/notes, table sorted by deadline | 21-field encrypted model, search/filter/sort/details/status pills/import/export | Expanded; **userId/feeStatus/password fields regressed** (not modeled). |
| Tracker import/export | None | Versioned envelopes, preview, duplicates, atomic writes | Independently implemented. |
| Profile JSON transfer | Naive import that overwrites by ID; plaintext export | Versioned, validated, previewed, never overwrites | Improved, but **reference-shape mapping is incomplete**. |
| Backup | None (plaintext "backup all profiles" JSON download) | Encrypted v2 backup including tracker; v1 compatible | Independently implemented. |
| CV/OCR import | Working PDF/Tesseract pipeline | Skeleton only (`cv-import.ts`, not wired) | **Regression vs reference.** |
| SMS gateway / QR / mobile bridge / local server | Working optional stack | Absent | **Not ported.** Likely out of PRD scope, but a real capability gap vs the reference. |
| Teletalk mapping | Static exact map + content script | Adapter + alias dictionary; exact map still unused | Partially adapted; adapter enhancement currently does not change the written value because `fill-plan.ts` keys off `canonical`, not `alias`. |
| UI | Multi-page vanilla HTML | React sidebar app + popup + side panel | Independently implemented. |

What appears adapted from the reference: the field inventory behind the profile editor, the Teletalk field names/aliases, the background-as-store messaging pattern, the applications-page concept, and the JSON export/import concept. What is clearly independent: the encrypted vault, crypto modes, verifier, backup format, transfer envelope/validation, tracker encryption, i18n and React surfaces.

---

## 10. Exact files and functions inspected

**Core**
- `src/core/repositories/profiles.ts` — `initialize`, `createConvenienceVault`, `initializeConvenience`, `enableConvenienceMode`, `enablePasswordProtection`, `create`, `read`, `update`, `delete`, `addDocument`, `exportProfileJson(s)`, `previewProfilesJson`, `importProfilesJson`, `importProfileJson`, `listApplications`, `create/update/deleteApplication`, `exportApplicationJson`, `exportApplicationsJson`, `previewApplicationsJson`, `importApplicationsJson`, `restoreBackupData`, `rotateKey`, `recoverWithShares`.
- `src/core/backup/export.ts` — `BackupManifest`, `exportBackup`, `saveBackupFile`, `restoreBackup`.
- `src/core/transfer/common.ts` — `parseTransferJson`, `assertSafeJsonValue`, `readTransferSchemaVersion`, `normalizeDateLike`, `isSafeHttpUrl`, `contentFingerprint`.
- `src/core/transfer/profile-transfer.ts` — `coerceLegacyFlat`, `normalizeProfileData`, `parseProfileTransfer`, `buildProfileTransferEnvelope`.
- `src/core/transfer/application-transfer.ts` — `STATUS_ALIASES`, `normalizeApplication`, `parseApplicationTransfer`, `buildApplicationTransferEnvelope`.
- `src/core/transfer/report.ts`.
- `src/core/crypto/crypto.ts` — `deriveKey`, `encryptString`/`decryptString`, `encryptProfileData`/`decryptProfileData`, `generateRecoveryKeyMaterial`, `zeroizeRecoveryMaterial`.
- `src/core/database/dexie.ts` — schema v2 and stores.
- `src/core/vault/canonical-schema.ts` — `JobApplicationRecord`, `ApplicationStatus`, `APPLICATION_STATUSES`.
- `src/core/errors.ts`.

**Background / client**
- `src/background/service-worker.ts` — `handleVaultAction` (all vault, tracker and transfer actions), `ensureVaultReady`, `enforceAutoLock`, `touchActivity`, `handleGetFillPlan`, `handleExecuteFillApproved`, `enhanceFillPlanWithProfile`, `flattenProfile`.
- `src/shared/autofill-client.ts` — every message wrapper, including the tracker and transfer APIs.

**UI / localization / content**
- `src/options/main.tsx` (2 777 lines) — `ImportPanel`, tracker handlers, import/export handlers, backup handlers, profile editor, lock gate, all page renderers.
- `src/popup/main.tsx`, `src/sidepanel/main.tsx`.
- `src/localization/i18n.ts`, `src/options/index.html`, `src/popup/index.html`, `src/sidepanel/index.html`.
- `src/content/content-script.ts`, `src/content/writer.ts`.
- `src/autofill/adapters/teletalk/teletalk.adapter.ts` (for the failing e2e test).

**Configuration / tests**
- `manifest.json`, `vite.config.ts`, `vite.content.config.ts`, `tsconfig.json`, `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`.
- `tests/unit/transfer/transfer-json.test.ts`, `tests/e2e/backup-restore-browser.test.ts`, `tests/e2e/vault-browser.test.ts`, `tests/e2e/teletalk-adapter.test.ts`, `tests/unit/options/vault-ui.test.ts`.

**Reference (read-only)**
- `E:\tmp\AbedonFill\applications.ts`, `background.ts`, `profiles.ts`, `popup.ts` (partial), `types/models.d.ts`, `manifest.json`, `README.md`.

---

## 11. Build and automated test results

| Check | Command | Result |
|:--|:--|:--|
| Type check | `npx tsc --noEmit` | **Pass** (exit 0, no output). Note: `tsconfig.json` only includes `src/**`, so tests are not type-checked. |
| Production build | `npm run build` | **Pass**. `tsc` + Vite app build (57 modules) + content build. `dist/assets/content.js` = 7.27 kB; service worker chunk 169.22 kB; i18n chunk 319.54 kB. |
| Unit tests | `npm test` | **Fail**: Test Files **13 failed | 147 passed (160)**; Tests **36 failed | 1607 passed (1643)**, 90 s. |
| E2E tests | `npx playwright test` | **Fail**: **1 failed, 6 passed** (8.6 s). |

### 11.1 Unit failure breakdown

Project test files with failures (8):

- `tests/unit/options/vault-state-sync.test.ts` — 6 failures (test timeouts).
- `tests/unit/vault/vault-debug.test.ts` — 1 failure (hook timeout).
- `tests/unit/vault/vault-init-test.test.ts` — 2 failures (test timeouts).
- `tests/unit/vault/vault-integration.test.ts` — 15 failures (test timeouts).
- `tests/unit/vault/vault-regression.test.ts` — 8 failures (test timeouts).
- `tests/unit/vault/debug-test.test.ts` — file-level transform error (`Unexpected end of file`, line 25).
- `tests/unit/autofill/matching/alias-dictionary.test.ts` — 2 assertion failures (duplicate normalized aliases; canonical-field coverage).
- `tests/unit/autofill/matching/alias-dictionary.integration.test.ts` — 2 assertion failures (same two).

Additionally, 5 files under `node_modules` were collected and failed: `fraction.js/tests/fraction.test.js` (`describe is not defined`), two `zod` tests (missing dev-only imports), and two Playwright template specs. This is caused by `vitest.config.ts` setting `exclude: ['**/tests/e2e/**']`, which **replaces** Vitest's default excludes (including `node_modules`) instead of extending them.

Representative error: `Error: Test timed out in 5000ms` in every vault integration/regression test. The failures come from the hand-written IndexedDB mock in `vitest.setup.ts` not satisfying Dexie's transaction/cursor expectations, not from an assertion about vault behavior. Regardless of cause, these tests currently provide no signal.

`tests/unit/options/vault-ui.test.ts` "passes" but contains no assertions and imports `Options` which is not exported by `options/main.tsx`; it is not a meaningful test.

### 11.2 E2E failure

`tests/e2e/teletalk-adapter.test.ts:7` → "Teletalk adapter E2E: enhanceMatchCandidate bilingual mapping" fails at line 22:

```
Expected: "exam_type"
Received: undefined
```

`TeletalkAdapter.enhanceMatchCandidate()` has mappings such as `sscExam → ssc_exam`, but no `exam → exam_type`. Either the test or the adapter is stale. Most other e2e tests are smoke tests: `backup-restore-browser.test.ts` asserts nothing about backup/restore (it only derives a key and checks that `indexedDB` exists), and the Teletalk "injectFillValue" test re-implements DOM writes in `page.evaluate` instead of calling the adapter.

---

## 12. Actual browser verification results

Because Google Chrome 159 ignores `--load-extension` (removed for branded Chrome), the unpacked extension was loaded into Playwright's bundled Chromium (headed) with `--disable-extensions-except=dist --load-extension=dist`. All runs used disposable user-data directories; no real user profile or data was touched.

| # | Check | Result |
|:--|:--|:--|
| 1 | Extension loads; options page renders | **Pass** — extension id obtained from the service worker; title "AbedonFill — Settings"; sidebar and Overview rendered. |
| 2 | Fresh vault opens automatically (Convenience Mode) | **Pass** — "Vault unlocked" without a passphrase prompt. |
| 3 | Create profile through the UI | **Pass** — "Profile “Audit Profile” created…" |
| 4 | Export selected profile as JSON | **Pass** — `AbedonFill profiles v2`, 1 record, documents `[]`. |
| 5 | Create tracker entry through the UI | **Pass** — row with company, role, location, linked profile, status "Interview", follow-up date. |
| 5a | Tracker edit/search/filter/sort/details/delete | Not re-run in the browser; covered by code inspection. |
| 6 | Export all tracker entries as JSON | **Pass** — `AbedonFill applications v2`, 1 record, status/followUp/profileId preserved. |
| 7 | Re-import the same tracker JSON (preview only) | **Pass** — 1 duplicate, 0 ready, 0 invalid; import disabled under "skip". |
| 8 | Export encrypted backup | **Pass** — schema 2, 1 profile, 1 application, wrapped data key present; no plaintext company/note/passphrase. |
| 9 | Restore backup into a **fresh** profile | **Pass** — "Restored 1 profile(s) and 1 application(s)"; tracker row and profile link displayed; profile list shows "Audit Profile". |
| 10 | Restore a synthetic **v1** backup into the existing vault | **Pass** — "Restored 1 profile(s)"; tracker stayed at 1 row; profiles went 1 → 2 (no overwrite). |
| 11 | Restore a `schemaVersion: 99` backup | **Pass (rejected)** — "Backup schema version 99 is incompatible with this AbedonFill build". The confirmation modal stayed open afterwards (finding M-3). |
| 12 | Enable Protected Mode | **Pass** — "Protected Mode enabled…". |
| 13 | Lock, wrong passphrase, correct passphrase | **Pass** — lock gate shown; "Incorrect master passphrase"; unlock succeeded with the right passphrase. |
| 14 | Tracker still readable in Protected Mode | **Pass** — 1 row with all fields. |
| 15 | Bangla UI | **Pass** — nav rendered `সারসংক্ষেপ প্রোফাইল আবেদনসমূহ নথিপত্র ভল্ট ও নিরাপত্তা ব্যাকআপ ও পুনরুদ্ধার অটোফিল ও সাইট ভাষা গোপনীয়তা ও সম্পর্কে`. |
| 16 | Responsive widths | **Pass** — horizontal overflow 0 at 390, 820 and 1280 px; mobile nav toggle visible at 390 px. |
| 17 | Autofill on a live job form / popup review-approve flow | Not verified in this audit (no live target form); the code path was inspected. |

---

## 13. Missing, incomplete or defective functionality

1. **Automated test baseline is red and the vault/backup/transfer integration tests do not run meaningfully** (timeouts; `node_modules` tests collected; e2e shallow).
2. **Recovery shares are decorative** — they are neither stored nor used in key derivation; `recoverWithShares` ignores them.
3. **CV/OCR import** from the reference project is not wired (skeleton only).
4. **SMS gateway / mobile bridge / QR pairing / local server** from the reference project are absent.
5. **Reference tracker fields `userId`, `feeStatus`, `password`** are not modeled and are silently dropped on import.
6. **Reference profile shape import is incomplete** (flat address/education fields lost).
7. **Documents cannot be viewed or downloaded**, and document blobs restored into another vault are not re-encrypted under the target key.
8. **Backup KDF metadata is ignored on restore**; `wrappedVaultKey` is an empty placeholder.
9. **Backup passphrase has no strength requirement or confirmation**.
10. **Restore failure leaves the confirmation modal open**, hiding the error behind the overlay.
11. **No tracker status-transition rules**, no deadline/applied date ordering validation, no URL/email/phone validation on save.
12. **Missing linked profile is not flagged on tracker import**.
13. **Convenience-mode "Lock vault" on the Overview page only locks the UI**, not the worker vault.
14. **Manual form inputs have no length limits**; import truncation is silent and one truncation warning is unreachable.
15. **`ProfilesRepository.create()` still contains the `'default-password'` fallback.**
16. **Teletalk e2e test failure** and an adapter enhancement that does not affect the written value (alias vs canonical).
17. **Documentation drift**: `ARCHITECTURE.md` §8 says the needs-review approval UI is missing (the popup now has per-field approval checkboxes); the manifest's `alarms` permission is not listed; `BACKUP-RESTORE.md` describes documents as metadata-only and KDF parameters as used.

---

## 14. Prioritized findings

### Critical

None found. I found no path that exposes a passphrase or raw key, stores vault plaintext in `chrome.storage`, sends data over the network, or silently deletes user data in a normal flow.

### High

- **H-1 — Red/ineffective test suite.** `npm test`: 36 failed / 1607 passed; 8 project files fail (vault/options timeouts, a transform error, alias-dictionary assertions), plus 5 `node_modules` files collected because `exclude` replaces Vitest defaults; `npx playwright test`: 1 failed / 6 passed. Evidence: §11. Impact: no trustworthy regression signal for the vault, encryption, backup or transfer paths.
- **H-2 — Latent hardcoded vault password.** `ProfilesRepository.create()` calls `initialize('default-password')` when no key is present (`profiles.ts:608-616`). Not reachable through the current UI, but a future caller would create a vault openable with a known password.
- **H-3 — Backup passphrase has no minimum length and no confirmation.** `handleExport` checks only for a non-empty string (`options/main.tsx:1135-1152`); the backup's wrapped data key is protected solely by that passphrase. A typo yields an unrecoverable backup; a weak passphrase permits offline brute force.

### Medium

- **M-1 — Restore ignores stored KDF parameters** (`backup/export.ts:219-223` written; `324, 331, 335` derive with defaults). Older backups with different iterations cannot restore.
- **M-2 — Document integrity across vaults.** Document ciphertext is copied unchanged while profile fields are re-encrypted (`crypto.ts:284-288, 320-324`); cross-vault restores leave documents undecryptable. No document view/download exists.
- **M-3 — Restore failure modal.** `pendingRestore` is not cleared on error (`options/main.tsx:1168-1187`), so the modal stays open over the error banner; observed in the browser run.
- **M-4 — Incomplete reference-profile mapping.** `coerceLegacyFlat` (`profile-transfer.ts:142-189`) does not map `present*` address fields, flat SSC/HSC/Graduation/Masters fields, or `experienceComputer/Satlipi` from the reference export (`E:\tmp\AbedonFill\profiles.ts:1018-1046`, `types/models.d.ts:21-99`).
- **M-5 — Tracker import silently drops legacy fields and keeps dangling profile links.** `userId/feeStatus/password` are not in the whitelist (`application-transfer.ts:72-88`); `profileId` is never checked against existing profiles (`profiles.ts:1108-1181`).
- **M-6 — Recovery shares have no cryptographic effect.** `crypto.ts:60-94` generates random shares; `profiles.ts:1439-1468` ignores them.
- **M-7 — PII in console.** Filled values are logged with `console.debug` (`content/writer.ts:177-180`).
- **M-8 — Convenience-mode lock is UI-only on Overview.** The button at `options/main.tsx:1569` calls `handleLock` (859-866), which sets local `unlocked=false`; the worker returns `{skipped:true}` because `VAULT_LOCK` is a no-op in Convenience Mode (`service-worker.ts:321-329`). The page shows a lock gate while the vault remains unlocked.
- **M-9 — Non-atomic legacy key rotation.** Sequential re-encryption writes in `profiles.ts:1294-1347`; a mid-way failure can mix keys.
- **M-10 — Silent truncation and no input length limits.** `asString` slices to the cap (`common.ts:122-127`); the customFields truncation warning (`profile-transfer.ts:299-300`) can never fire because values are already capped at 5 000 < 20 000; `TextField.maxLength` is never passed.
- **M-11 — KDF strength.** PBKDF2 100 000 iterations is below current guidance; Argon2id throws (`crypto.ts:104-135`).
- **M-12 — Latent multiple vault instances.** `education.ts`, `experience.ts`, `documents.ts` each create a `ProfilesRepository` at module scope (currently unimported).
- **M-13 — Backup format/doc inaccuracies.** Empty `wrappedVaultKey`, hardcoded `keyVersion`, Argon2-only KDF fields, always-empty `documents` array; docs claim documents are metadata-only and KDF parameters are used.

### Low

- **L-1 — Misleading or duplicated placeholders:** backup passphrase on export ("used when the backup was created"), SSC placeholder reused for HSC, division/district both "Dhaka", mobile/confirm identical.
- **L-2 — Generic "Select…"** for every select.
- **L-3 — Hardcoded English "ON"/"OFF"** in the Auto-Lock tag (`options/main.tsx:2092`).
- **L-4 — Placeholder-only labels** for skills and custom key/value inputs (accessibility).
- **L-5 — No `inputMode` on postcode; no show/hide on backup passphrase.**
- **L-6 — Company cell falls back to the "Job title / role" label** (`options/main.tsx:2296`).
- **L-7 — Deadline overdue is not highlighted** in the tracker table (only follow-up is).
- **L-8 — `confirmedIds` is computed and forwarded but never used** by the content script (`content-script.ts:48-64`).
- **L-9 — Documentation drift:** `ARCHITECTURE.md` §8 needs-review UI claim; missing `alarms` permission; `BACKUP-RESTORE.md` document/KDF descriptions.
- **L-10 — Shallow e2e tests:** the backup test asserts nothing about backup/restore; the Teletalk injection test re-implements the logic; `vault-ui.test.ts` has no assertions.
- **L-11 — Popup "Track this page" has no duplicate guard.**
- **L-12 — Bangla phone placeholder mixes Bangla digits with Latin `X`.**
- **L-13 — `saveBackupFile()` is unused**; the options page re-implements the download.

---

## 15. Final completion assessment

| Area | Assessment |
|:--|:--|
| Job application tracker | **Functionally complete for the core workflow** (CRUD, encryption, search/filter/sort, details, profile link, JSON transfer, backup inclusion, both vault modes). Missing transition rules and deadline validation; dangling profile links are only surfaced after the fact. |
| Profile JSON import/export | **Implemented and safe for this build's own format.** Round-trip is lossy for documents by design. Legacy/reference-shape import is incomplete despite claiming reference support. |
| Tracker JSON import/export | **Implemented and safe for this build's own format.** Reference-project fields are dropped; missing profile links are not flagged. |
| Full backup/restore | **Works end-to-end and does not overwrite existing data.** v1 compatibility verified. KDF-parameter compatibility and cross-vault document re-encryption are not correct. |
| Input placeholders / i18n | **Strong overall**: every used key exists in both languages, most placeholders are field-specific, and labels/aria attributes are mostly correct. A handful of reused/misleading placeholders and two unlabeled inputs remain. |
| Security & data integrity | **Core architecture holds** (AES-GCM at rest, worker-owned key, no secrets in storage or backups, safe import parsing, atomic restore). Latent default-password fallback, non-functional recovery shares, weak backup-passphrase policy and KDF hardening remain. |
| QA | **Not green.** Type-check and production build pass; unit and e2e suites fail. Independent browser checks passed for the audited happy paths, but they are not a substitute for a working regression suite. |

**Net assessment:** the feature work is real and largely correct in the happy path, and the security architecture is fundamentally sound. The project is **not release-ready** because the automated test baseline is red (H-1), the backup-passphrase and default-password issues (H-2, H-3) are unresolved, and several medium-severity compatibility and integrity defects (M-1, M-2, M-4, M-5, M-8, M-9) affect exactly the data-portability features this implementation phase added. Fixing the Vitest exclude configuration and the IndexedDB mock, deciding whether recovery shares are a real feature or should be removed from the UI, and strengthening the backup-passphrase flow would move the project substantially toward a defensible release.

---

## Current status (added 2026-12-18, documentation audit)

Historical snapshot (2026-12-17). Its central conclusions still hold unless a
later report says otherwise: the automated baseline is red, the
`initialize('default-password')` fallback exists, recovery shares are not
cryptographically meaningful, and backup passphrase policy is weak. The
2026-12-18 run recorded in [DOCUMENTATION_AUDIT.md](DOCUMENTATION_AUDIT.md)
shows 32 failing tests (down from 36) with the same root causes. No source
change was made during the documentation audits, so findings not explicitly
re-verified should be treated as open; [../TASKS.md](../TASKS.md) tracks them.
