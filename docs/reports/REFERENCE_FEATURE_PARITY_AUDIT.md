# AbedonFill — Reference Feature Parity Audit

**Audit date:** 2026-12-18
**Primary repository (inspected / writable):** `E:\work\AbedonFill`
**Reference repository (read-only, never modified):** `E:\tmp\AbedonFill`
**Method:** direct source inspection of every Reference page, handler, service, repository and HTML surface, compared with the Primary implementation. README/marketing claims were not treated as evidence; the code was.

> The Reference repository is an earlier, flat, vanilla-TypeScript build. The Primary is a React/Vite MV3 extension with an encrypted IndexedDB vault. They are different architectures, so parity is judged by capability, not by file names.

---

## 1. Summary

**Features inspected:** 79
**Primary status counts** (after the navigation fixes made in Part 2 of this task):

| Status | Count |
|:--|--:|
| Complete | 46 |
| Partial | 9 |
| Missing | 21 |
| UI-only / Not functional | 2 |
| Not applicable | 1 |

The largest Reference-only capabilities are **Phone SMS Sync** (a complete local-gateway + Android companion stack), **CV/PDF OCR import**, the **demo/simulator dashboard**, and several smaller popup/profile conveniences. The Primary is substantially ahead on encryption, vault security, backup/restore, tracker JSON transfer, import previews, localization and side-panel UX.

Three navigation rows (page persistence, popup destinations, Options shortcuts) were **Partial/Missing at audit start and were fixed in this session**; they are marked Complete below with a note.

---

## 2. Reference architecture (as inspected)

- **Surfaces:** `popup.html`, `profiles.html`, `applications.html`, `sms-sync.html`, `mobile-sms-bridge.html`, plus `index.html` (a developer “simulated extension dashboard”) and `demo-form.html` (a Teletalk mock form).
- **Background:** `background.ts` is a message router over `chrome.storage.local`; keys `profiles`, `applications`, `activeProfileId`.
- **Storage:** plaintext `chrome.storage.local` (confirmed by `docs/ARCHITECTURE_AND_WORKFLOW.md:19,50`). No vault, no encryption, no key management.
- **Content script:** `content-script.ts` is a universal field matcher with Teletalk-specific education/table handling, special-field logic, select retry and a `MutationObserver`.
- **SMS stack:** `server.ts` (Express, port 3000, binds `0.0.0.0`), `sms-sync.ts`, `mobile-sms-bridge.ts`, and a native Android app under `android-sms-gateway/` (Java, SMS + USSD accessibility service). Optional MacroDroid/Termux alternatives are documented.
- **Dependencies:** Express + `qrcode` only; vendored PDF.js and Tesseract for CV OCR.
- **Tests:** none in the Reference project (only `node_modules` package tests).

---

## 3. Feature-by-feature comparison

### 3.1 Vault and security

| Feature | Reference status | Primary status | Gap | Priority |
|:--|:--|:--|:--|:--|
| V-01 Encrypted vault at rest | Missing | Complete | Primary-only: Dexie/IndexedDB vault with AES-GCM. Reference stores profiles in plaintext `chrome.storage.local`. | Keep |
| V-02 Master-passphrase KDF | Missing | Partial | PBKDF2-SHA-256 100k works; `argon2id` is selectable in types but throws (no WebCrypto Argon2id). Reference has no vault at all. | Medium |
| V-03 Convenience / Protected security modes | Missing | Complete | Primary-only: device-wrapped key vs passphrase-wrapped key. | Keep |
| V-04 Inactivity auto-lock | Missing | Complete | Primary-only; requires both Vault Security and Auto-Lock settings. | Keep |
| V-05 Recovery shares | Missing | UI-only / Not functional | Options can generate/display shares, but `recoverWithShares()` only validates that shares are non-empty and derives the key from the passphrase; shares are never persisted or used. No recovery UI exists. | High |
| V-06 Key rotation | Missing | Partial | Protected Mode re-wraps the same data key (safe); the legacy direct-PBKDF2 path re-encrypts records sequentially without a transaction. | Medium |
| V-07 Lock / unlock | Missing | Complete | Verified in Chromium in Protected Mode (wrong passphrase rejected, correct passphrase unlocks). | Keep |

### 3.2 Profiles and documents

| Feature | Reference status | Primary status | Gap | Priority |
|:--|:--|:--|:--|:--|
| P-01 Profile CRUD | Complete | Complete | Both support create/read/update/delete. | Keep |
| P-02 Multiple profiles | Complete | Complete | Both. | Keep |
| P-03 Profile search | Complete | Complete | Both. | Keep |
| P-04 Copy profile | Complete | Complete | Both. | Keep |
| P-05 Delete with confirmation | Complete | Complete | Reference uses its own modal; Primary uses `ConfirmDialog`. | Keep |
| P-06 Custom fields | Complete | Complete | Both. | Keep |
| P-07 “Same as present address” | Complete | Complete | Both. | Keep |
| P-08 Full profile form | Complete | Complete | Primary has the larger nested canonical field set. | Keep |
| P-09 Sample profile / sample JSON | Complete | Missing | Reference has “Load Sample Profile” and “Show Sample JSON” (`profiles.ts:1167-1199`). Primary has no sample data. | Low |
| P-10 Single-profile JSON export | Complete | Complete | Both; Primary exports a versioned v2 envelope. | Keep |
| P-11 Bulk profile JSON export | Complete | Complete | Reference exports plaintext `{app, version, exportedAt, count, profiles}`; Primary exports the v2 envelope. | Keep |
| P-12 Profile JSON import | Complete | Complete | Reference imports and **overwrites by id**; Primary previews and never overwrites. Primary is safer. | Keep |
| P-13 Import preview / duplicate strategy | Missing | Complete | Primary-only (`ImportPanel`, `skip`/`copy`). | Keep |
| P-14 CV/PDF OCR import | Complete | UI-only / Not functional | Reference extracts PDF text via vendored PDF.js and falls back to Tesseract OCR (`profiles.ts:1977-2095`, `lib/`). Primary has only `localization/cv-import.ts`, a skeleton not wired into any UI. | High |
| P-15 BD districts / education reference data | Complete | Partial | Reference uses `bd-districts-data.ts` and `bd-education-reference-data.ts` in its forms. Primary has `localization/bd-reference-data.ts` but it is imported nowhere. | Medium |
| P-16 Encrypted document add / list / delete | Missing | Complete | Primary-only: `addDocument`, `deleteDocumentByIndex`, Documents page. Reference only reads a CV for OCR. | Keep |
| P-17 Document view / download | Missing | Missing | Primary stores encrypted document contents but exposes no decrypt/view/download action; Reference has no document vault. | High |
| P-18 Active profile selection | Complete | Complete | Both (popup selector); Primary also persists it in `chrome.storage.local`. | Keep |
| P-19 Popup Graduation/Masters section filters | Complete | Missing | Reference popup checkboxes filter which sections are autofilled (`popup.ts:24-25,103-118,133-138`). Primary popup has only profile search/selection. | Low |
| P-20 Popup delete active profile | Complete | Missing | Reference can delete the active profile from the popup with an inline confirmation; Primary only deletes from Options → Profiles. | Low |
| P-21 Popup per-field fill toast | Complete | Missing | Reference shows filled field labels/values in a toast (`popup.ts:407-469`). Primary shows summary counts only. | Low |

### 3.3 Autofill engine

| Feature | Reference status | Primary status | Gap | Priority |
|:--|:--|:--|:--|:--|
| A-01 Universal field detection / matching | Complete | Complete | Different engines (label/alias dictionary + fill plan vs description-based matcher). | Keep |
| A-02 Teletalk adapter / mapping | Complete | Partial | Primary’s adapter rewrites `alias`, but `fill-plan.ts` resolves values by `canonical`, so the enhancement does not change what is written; the static exact map is unused. Reference’s Teletalk-specific logic is wired into its content script. | Medium |
| A-03 Dynamic dropdowns / repeated sections | Complete | Partial | Reference retries selects with a `MutationObserver` (`content-script.ts:989-1049`). Primary has `handleDynamicDropdowns()`/`handleRepeatedSections()` but the content script never calls them. | Medium |
| A-04 Education / table-context field detection | Complete | Partial | Reference detects education level and field type from row/column headers and nearby table context (`content-script.ts:332-612`). Primary matching is label-based only. | Medium |
| A-05 Radio / select / checkbox writing | Complete | Complete | Primary `writer.ts` handles radios, selects and checkboxes; Reference has equivalents. | Keep |
| A-06 File-upload autofill | Missing | Missing | Neither fills file inputs (browser-restricted); Primary’s writer also has no file branch. | Low |
| A-07 Mutation-observer retry for late DOM | Complete | Missing | Reference retries select options after dynamic updates; Primary inspects once per click. | Medium |
| A-08 Review before fill | Missing | Complete | Primary popup shows a review list with counts before writing. | Keep |
| A-09 Per-field approval of sensitive entries | Missing | Complete | Primary popup checkboxes flip `Needs review` entries to `Confirmed` for that fill only. | Keep |
| A-10 Never auto-submit | Complete | Complete | Both only write field values; no submit call in either engine. | Keep |
| A-11 Hard skip CAPTCHA / OTP / payment | Partial | Partial | Reference has special-field handling but no dedicated hard-skip list; Primary’s `confidence.ts` contains hard-skip patterns but the live path does not use it. Sensitive canonicals are held for review. | Medium |
| A-12 Adapter registry / supported-site metadata | Complete | Complete | Reference has Teletalk mapping; Primary has `registry.ts` with one Teletalk adapter and a sites UI. | Keep |
| A-13 Demo form / simulator dashboard | Complete | Missing | Reference ships `demo-form.html` and the `index.html` simulator; Primary has no demo harness. | Low |

### 3.4 Job application tracker

| Feature | Reference status | Primary status | Gap | Priority |
|:--|:--|:--|:--|:--|
| T-01 Tracker CRUD | Complete | Complete | Both. Primary verified in Chromium in an earlier session. | Keep |
| T-02 Application statuses | Complete | Complete | Reference: planned/applied/admit_card/exam/result/rejected. Primary: 9-status model with aliases. | Keep |
| T-03 Search / filter / sort | Partial | Complete | Reference only sorts by deadline; Primary has search, status filter, status pills and four sorts. | Keep |
| T-04 Details and profile link | Complete | Complete | Both link a tracker record to a profile by id. | Keep |
| T-05 Tracker field model | Complete | Partial | Reference models `userId`, `feeStatus`, `password`, `orgCode`, `jobPost`, `title`; Primary’s `JobApplicationRecord` does not, and JSON import silently drops those fields. Primary adds many other fields. | Medium |
| T-06 Tracker JSON import/export | Missing | Complete | Primary-only, versioned envelopes with preview/duplicates. | Keep |
| T-07 Tracker ↔ SMS page link | Complete | Missing | Reference links each application to the fee-SMS workflow; Primary has no SMS feature. | Low (blocked by S) |
| T-08 Encrypted tracker at rest | Missing | Complete | Primary stores `{id, payload, iv}` AES-GCM rows; Reference stores plaintext objects. | Keep |

### 3.5 Phone SMS Sync

| Feature | Reference status | Primary status | Gap | Priority |
|:--|:--|:--|:--|:--|
| S-01 Phone SMS Sync overall | Complete | Missing | Full Reference subsystem; absent from Primary. | Medium |
| S-02 Local gateway server | Complete | Missing | Express server, port 3000, `0.0.0.0`. | Medium |
| S-03 Android companion app | Complete | Missing | Native Java app plus MacroDroid/Termux guides. | Medium |
| S-04 QR pairing | Complete | Missing | Server renders a QR of the phone bridge URL with a pairing token. | Medium |
| S-05 Send SMS to 16222 | Complete | Missing | Extension queues a job; phone sends from the Teletalk SIM. | Medium |
| S-06 Receive / parse 16222 replies | Complete | Missing | Phone receiver posts replies back; server parses PIN/userId/password. | Medium |
| S-07 Full phone-inbox sync | Complete | Missing | `/api/sms/sync-inbox` posts arbitrary SMS messages from the phone. | Medium |
| S-08 USSD balance check | Complete | Missing | Accessibility service reads USSD response; server parses balance. | Low |
| S-09 SMS composer / live-feed UI | Complete | Missing | Dedicated `sms-sync.html` page. | Medium |
| S-10 MacroDroid / Termux alternatives | Complete | Missing | Documented in `android-sms-gateway/README.md`. | Low |
| S-11 Popup SMS entry point | Complete | Missing | Reference popup has a “Phone SMS” button. | Low |
| S-12 SMS security / consent hardening | Partial | Not applicable | Reference has consent and local-only intent, but also broad permissions and weak transport security. Primary has no feature to harden. | High (if implemented) |

### 3.6 Backup, import/export

| Feature | Reference status | Primary status | Gap | Priority |
|:--|:--|:--|:--|:--|
| B-01 Encrypted full backup | Missing | Complete | Reference only has a plaintext “Backup All Profiles” JSON. | Keep |
| B-02 Restore into fresh/existing vault | Missing | Complete | Primary-only; verified in Chromium in an earlier session. | Keep |
| B-03 v1 backup compatibility | Not applicable | Complete | Primary restores v1 profile-only backups and leaves the tracker untouched. | Keep |
| B-04 Plaintext transfer warnings | Partial | Complete | Primary warns and confirms before plaintext export/import; Reference exports silently. | Keep |

### 3.7 UI, navigation and localization

| Feature | Reference status | Primary status | Gap | Priority |
|:--|:--|:--|:--|:--|
| U-01 React Options SPA | Missing | Complete | Primary-only. | Keep |
| U-02 Side panel | Missing | Complete | Primary-only. | Keep |
| U-03 English/Bangla localization catalog | Partial | Complete | Reference has inline bilingual strings; Primary has a 600-entry en/bn catalog. | Keep |
| U-04 Responsive layouts | Complete | Complete | Both have media queries (Reference CSS files; Primary verified at 390/820/1280 px). | Keep |
| U-05 Page persistence after reload | Complete | Complete | Reference uses separate HTML pages (URL is the state). Primary was resetting to Overview; **fixed in this session** with hash routing + last-page storage. | Done |
| U-06 Popup direct destinations | Complete | Complete | Reference opens profiles/applications/SMS pages directly. Primary previously always opened Overview; **fixed in this session** (`#profiles`, `#profiles/new`, `#applications`). | Done |
| U-07 Options shortcut destinations | Complete | Complete | Reference dashboard tabs go directly to their pages. Primary’s Overview Edit/Export shortcuts were corrected; the Convenience-Mode lock button was removed because the worker intentionally never locks in that mode. | Done |
| U-08 Demo / simulator dashboard | Complete | Missing | Reference `index.html` + `demo-form.html` provide a live simulation of popup, content form and pages. Primary has no such harness. | Low |

### 3.8 Architecture, build and tests

| Feature | Reference status | Primary status | Gap | Priority |
|:--|:--|:--|:--|:--|
| X-01 Background message router | Complete | Complete | Both route messages through a service worker. | Keep |
| X-02 Service worker as sole vault owner | Not applicable | Complete | Reference has no vault; Primary keeps the only `ProfilesRepository` in the worker. | Keep |
| X-03 Minimal permissions | Partial | Complete | Reference requests `tabs`, `unlimitedStorage` and broad `https://*/*`; Primary uses `activeTab` + optional host permissions. | Keep |
| X-04 No network calls | Partial | Complete | Reference runs a local HTTP gateway; Primary has no network calls. | Keep |
| X-05 Automated tests | Missing | Partial | Primary has a Vitest/Playwright suite, but it is red (36 failed / 1 614 passed at last run; vault tests time out on the IndexedDB mock, alias-dictionary assertions fail, and the Vitest exclude override collects `node_modules` tests). | High |
| X-06 Build / typecheck | Complete | Complete | Both build; Primary `tsc --noEmit` and `npm run build` pass. | Keep |

---

## 4. Details for every incomplete Primary feature

- **V-02 KDF:** `deriveKey()` accepts an `argon2id` algorithm but passes `{name:'Argon2id'}` to WebCrypto, which does not exist; only PBKDF2 is usable. 100k iterations is also below current PBKDF2 guidance. File: `src/core/crypto/crypto.ts`.
- **V-05 Recovery shares:** `generateRecoveryKeyMaterial()` produces three random shares, but `recoverWithShares()` ignores them and unlocks from the passphrase alone. Shares are not stored, and the UI only regenerates/displays them. Files: `crypto.ts:60-94`, `profiles.ts:1439-1468`, `options/main.tsx` recovery card.
- **V-06 Rotation:** the Protected-Mode branch re-wraps the data key in one metadata write; the legacy branch loops over profiles and tracker rows without a Dexie transaction. File: `profiles.ts:1294-1347`.
- **P-09 Sample data:** Reference `profiles.ts:1167-1199` loads a sample profile and renders sample JSON. Primary has no equivalent.
- **P-14 CV/OCR import:** Reference uses vendored `lib/pdfjs` and `lib/tesseract` with `extractCvData()` and fills the profile form. Primary’s `localization/cv-import.ts` defines types/validators and a skeleton `importCvPdf()` returning empty results; no UI imports it.
- **P-15 BD reference data:** `localization/bd-reference-data.ts` exists but is not imported anywhere; the address fields are free text.
- **P-17 Document view/download:** Documents can be added, listed and deleted, but nothing decrypts `encryptedBlob` for the user. `addDocument()` encrypts content with the vault key; no read/decrypt API is exposed. File: `profiles.ts:739-769`, `options/main.tsx` Documents page.
- **P-19/P-20/P-21 Popup extras:** Reference popup has Graduation/Masters fill filters, active-profile deletion and a filled-field toast; Primary popup has none of these.
- **A-02 Teletalk adapter:** `teletalk.adapter.ts` rewrites `candidate.alias`; `fill-plan.ts` looks up values by `candidate.canonical`, so the rewrite has no effect on written values. `teletalk-mapping.ts` is unimported.
- **A-03 Dynamic dropdowns:** `inspector.ts` exports `handleDynamicDropdowns()` and `handleRepeatedSections()`, but `content-script.ts` only calls `inspectPage()` and `writeFillPlan()`.
- **A-04 Table context:** Reference resolves education level and field type from table row/column headers; Primary’s `FieldDescriptor` is label/name/id/placeholder based.
- **A-06 File upload:** Neither implementation fills file inputs; browsers restrict programmatic file selection.
- **A-07 Retry:** Reference `observeSelectsAndRetry()` watches option mutations; Primary has no retry after inspection.
- **A-11 Hard skips:** `matching/confidence.ts` has password/CAPTCHA/OTP/payment skip patterns but is not used by the fill-plan path; sensitive canonicals are held as `Needs review` instead.
- **A-13 Demo harness:** Reference `demo-form.html` + `index.html`; Primary has no demo page.
- **T-05 Tracker fields:** Reference models `userId`, `feeStatus`, `password`, `orgCode`, `jobPost`, `title`; Primary’s whitelist does not, so importing a Reference tracker export drops them silently.
- **T-07 Tracker ↔ SMS:** Reference applications page links to `sms-sync.html`; Primary has no SMS page.
- **S-01…S-12 SMS:** see the dedicated section below.
- **U-08 Demo dashboard:** Reference-only developer simulation; not a production surface.
- **X-05 Tests:** the Primary suite exists but is not green; the failures are pre-existing and documented in `docs/reports/POST_IMPLEMENTATION_AUDIT.md`.

---

## 5. Phone SMS Sync — deep dive

### 5.1 What it does

The Reference subsystem is an **optional local SMS relay for Teletalk (16222) job-application fees and replies**. It lets the desktop extension compose the fee SMS, have it sent from the user’s own phone SIM, and read back the PIN / user ID / password that Teletalk returns. It is not a general SMS reader in its intended UX, although the implementation also exposes full-inbox sync.

### 5.2 Components and communication

1. **Local gateway server** (`server.ts`): Express on port 3000, bound to `0.0.0.0`, with CORS `*`. It stores state in plaintext `sms-bridge-data.json` (paired device, pairing token, pending jobs, messages, USSD commands, balance).
2. **Desktop extension page** (`sms-sync.html` + `sms-sync.ts`): polls the gateway every 5 s, shows a live feed, composes SMS, shows a pairing QR, and tracks outgoing jobs. It talks to `http://localhost:3000` (or a user-configured gateway URL) with `fetch`.
3. **Phone bridge page** (`mobile-sms-bridge.html` + `.ts`): served by the gateway; the phone opens it via the QR URL, registers with the pairing token, polls pending jobs every 2.5 s, reports sent jobs, forwards incoming SMS, and can trigger USSD balance checks.
4. **Native Android companion** (`android-sms-gateway/`, Java): a foreground service sends SMS via `SmsManager`, a broadcast receiver captures incoming SMS and posts them back, and an accessibility service reads/dismisses USSD dialogs. MacroDroid and Termux scripts are documented alternatives.

### 5.3 Data flow and direction

- **Outgoing SMS:** extension → `POST /api/sms/send` → gateway queue → phone `GET /api/sms/pending` → phone SIM sends to 16222 → phone `POST /api/sms/report-sent` → gateway state → extension polls.
- **Incoming replies:** phone SMS receiver → `POST /api/sms/incoming` → gateway parses Teletalk fields → extension live feed.
- **Full inbox sync:** phone → `POST /api/sms/sync-inbox` → gateway stores every submitted message (deduplicated by sender/body).
- **USSD balance:** extension → `POST /api/sms/check-balance` → gateway command queue → phone accessibility service reads the USSD result → `POST /api/sms/ussd-response` → gateway parses balance → extension polls.
- **Pairing/heartbeat:** phone → `/api/sms/pair` with token, then `/api/sms/heartbeat` with battery/status.

### 5.4 Permissions and consent

The Android manifest requests `SEND_SMS`, `RECEIVE_SMS`, `READ_SMS`, `CALL_PHONE`, phone state/number, `INTERNET`, foreground-service, notifications, boot, battery-optimization and `WRITE_SECURE_SETTINGS`, plus an accessibility service for USSD. Pairing is explicit (user scans a QR / enters a code), but the phone app and the gateway have broad SMS access.

### 5.5 Security and privacy assessment

The Reference feature is functional, but its security model should **not** be copied as-is:

- The gateway listens on `0.0.0.0` with `Access-Control-Allow-Origin: *` and **no authentication on most endpoints** (`/api/sms/send`, `/api/sms/state`, `/api/sms/pending`, `/api/sms/sync-inbox`, …). Anyone on the same LAN who can reach port 3000 can read messages or queue SMS jobs.
- Pairing tokens and synthetic IDs are generated with `Math.random()`, not a CSPRNG.
- Transport is cleartext HTTP; SMS contents, PINs and passwords are stored in plaintext `sms-bridge-data.json`.
- The phone-side stack requests very broad permissions, including full `READ_SMS` and an accessibility service that can read screen content.
- Full-inbox sync can upload unrelated personal SMS to the desktop gateway if the user triggers it.

### 5.6 Does the same feature exist in Primary?

No. The Primary has no SMS page, no local gateway, no Android companion, no pairing, no SMS parsing and no fee-payment workflow. The nearest Primary features are the encrypted tracker (which can store application metadata) and the profile/tracker JSON transfer.

### 5.7 What safe implementation would require

This is a multi-repository product effort, not a small extension patch:

1. A **separate companion app or gateway** (Android or desktop) with a narrow purpose: send one user-composed SMS to 16222 and return only 16222 replies.
2. **Pairing with a CSPRNG token**, per-device authorization, request authentication on every endpoint, and token rotation/unpair.
3. **TLS or a strictly scoped localhost/loopback design**; no `0.0.0.0` + wildcard CORS.
4. **Minimal SMS permissions**: `SEND_SMS` and a receiver filtered to 16222; no full-inbox sync by default, no `READ_SMS` unless the user explicitly imports a conversation.
5. **Encrypted gateway state** (or no persistence beyond a short-lived queue), with PINs/passwords treated as secrets.
6. Explicit consent screens, clear “messages stay on your devices” language, and a documented threat model.
7. UI in the Primary extension only after the companion contract is stable; otherwise document it as an external companion feature.

Until those exist, the correct Primary state is **Missing**, not a UI-only imitation.

---

## 6. Primary-only features (do not remove)

These have no Reference equivalent and are product strengths: encrypted vault and tracker at rest; Convenience/Protected modes; auto-lock; backup/restore v2 including the tracker; v1 backup compatibility; versioned profile/tracker JSON transfer with preview and duplicate strategies; per-field review/approval; side panel; React Options app; complete en/bn catalog; minimal/optional permissions; no network calls.

---

## 7. Recommended priorities and dependencies

1. **P0 — security/data integrity:** make the test baseline green (X-05); document view/download or stop storing inaccessible documents (P-17); recovery-share reality or removal (V-05); KDF hardening (V-02).
2. **P1 — reference capability:** CV/PDF OCR import (P-14, requires vendored PDF.js/Tesseract or an offline alternative); Teletalk adapter correctness (A-02); dynamic dropdown retry (A-03); table-context detection (A-04).
3. **P2 — optional ecosystem:** Phone SMS Sync (S-01…S-12) only after a separate, permission-minimal companion app/gateway design; tracker ↔ SMS link (T-07) depends on it.
4. **P3 — polish:** sample data (P-09), popup filters/delete/toast (P-19…P-21), demo harness (A-13/U-08), tracker legacy fields (T-05).

---

## 8. Audit limitations

- The Reference repository was inspected statically; its SMS gateway and Android app were not built or executed during this audit. The workflow assessment is based on the Express routes, bridge page code, Android manifest/Java sources and documentation.
- Phone SMS Sync is a cross-device system; its real-world behavior depends on an Android device, a SIM and the local network, none of which were exercised here.
- The Primary browser checks for navigation were performed in Playwright’s Chromium with the unpacked `dist/` build; Google Chrome 159 no longer honors `--load-extension`.
- The Reference repository was not modified in any way.

---

## Current status (added 2026-12-18, documentation audit)

This is a dated parity snapshot and its status counts are historical. It was
written before the 2026-12-18 feature-completion pass, which implemented the
then-missing SMS Sync stack (gateway, Android companion, Native Messaging
Companion) and CV/PDF/OCR import. See
[FEATURE_COMPLETION_IMPLEMENTATION.md](FEATURE_COMPLETION_IMPLEMENTATION.md),
[NATIVE_MESSAGING_COMPANION.md](NATIVE_MESSAGING_COMPANION.md) and the
reconciled tracker in [../TASKS.md](../TASKS.md). Real-device SMS verification
and macOS/Linux companion hosts remain open.
