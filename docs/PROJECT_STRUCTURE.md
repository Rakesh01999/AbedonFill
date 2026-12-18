# AbedonFill — Project Structure (as-built)

Verified against the working tree on 2026-12-16. This describes what exists in
code today, not the design intent in `docs/PRD.md` (requirements).

## Directory tree

```
AbedonFill/
├── manifest.json                  # MV3 manifest (source; CRXJS rewrites it into dist/)
├── package.json / package-lock.json
├── vite.config.ts                 # Vite + @crxjs/vite-plugin + vite-tsconfig-paths
├── vite.content.config.ts         # second build target: dist/assets/content.js (IIFE)
├── tsconfig.json                  # strict TS, noEmit, "@/*" -> "src/*"
├── vitest.config.ts / vitest.setup.ts
├── playwright.config.ts
├── tailwind.config.cjs            # v3-style config; see "Known mismatches"
├── public/icons/                  # icon16/48/128.png (supplied artwork) + README; copied to dist/icons/
├── public/vendor/                 # Local-only third-party runtimes: pdfjs/, tesseract/, qrcode/
├── companion/                     # Separate companion projects (not part of the extension build)
│   ├── sms-gateway/               # Dependency-free Node gateway (server.mjs, gateway.mjs, sms-parser.mjs, test/)
│   ├── host/                      # Native Messaging Companion Host (Windows launcher, Node host, installer)
│   └── android-sms/               # Android Studio companion app (Java, Gradle)
├── LICENSE                        # MIT — do not modify
├── AGENTS.md                      # local-only dev instructions (gitignored)
├── dist/                          # GENERATED build output (gitignored; see DEVELOPMENT_WORKFLOW.md)
│   ├── manifest.json              # CRXJS-transformed (service_worker -> service-worker-loader.js)
│   ├── service-worker-loader.js
│   ├── assets/*.js                # hashed bundles (popup, options, service worker, shared chunks)
│   └── src/{popup,options,sidepanel}/index.html
├── docs/
│   ├── PROJECT_STRUCTURE.md       # this file
│   ├── ARCHITECTURE.md            # as-built architecture (replaces the earlier "Proposed" draft)
│   ├── DEVELOPMENT_WORKFLOW.md
│   ├── PRD.md / TASKS.md / SECURITY.md / BACKUP-RESTORE.md / SUPPORTED-SITES.md
│   ├── PRIVACY.md                 # Privacy Policy — do not modify casually
│   └── AbedonFill_Detailed_Requirements_BN.docx
├── src/
│   ├── background/service-worker.ts
│   ├── content/content-script.ts, writer.ts
│   ├── popup/index.html, main.tsx, autofill-results.tsx
│   ├── options/index.html, main.tsx, sms-sync.tsx, application-filters.ts
│   ├── sidepanel/index.html, main.tsx
│   ├── autofill/
│   │   ├── detection/inspector.ts
│   │   ├── matching/alias-dictionary.ts, matcher.ts, confidence.ts
│   │   ├── engine/fill-plan.ts
│   │   └── adapters/adapter.ts, registry.ts, teletalk/{teletalk.adapter.ts, teletalk-mapping.ts}
│   ├── core/
│   │   ├── crypto/crypto.ts
│   │   ├── database/dexie.ts
│   │   ├── vault/canonical-schema.ts
│   │   ├── repositories/profiles.ts, education.ts, experience.ts, documents.ts
│   │   ├── backup/export.ts
│   │   ├── transfer/common.ts, profile-transfer.ts, application-transfer.ts, report.ts
│   │   ├── cv-import.ts
│   │   ├── sample-data.ts
│   │   └── errors.ts
│   ├── localization/i18n.ts, bd-reference-data.ts
│   └── shared/autofill-client.ts, sms-gateway-client.ts, companion-client.ts, autofill-result.ts
├── tests/
│   ├── fixtures/autofill-form.html  # local generic form for the extension e2e test
│   ├── unit/...                   # Vitest (happy-dom)
│   └── e2e/...                    # Playwright (excluded from Vitest)
└── node_modules/                  # gitignored dependencies (~198 MB; not documented file-by-file)
```

## Root files

| File | Responsibility |
|---|---|
| `manifest.json` | MV3 definition: popup/options/side-panel entry points, background service worker (TS source path, transformed by CRXJS at build), permissions `storage, activeTab, sidePanel, scripting, alarms, nativeMessaging`, `host_permissions: []`, optional `http://*/*` + `https://*/*` + `file:///*` host access requested on demand, and an extension-pages CSP with `wasm-unsafe-eval` for the local OCR fallback. Icons and no declarative `content_scripts` / `web_accessible_resources`. |
| `vite.config.ts` | CRXJS plugin fed with `manifest.json`; `vite-tsconfig-paths` resolves `@/*`; build output `dist/` (`emptyOutDir: true`); Rollup inputs are popup + options entries (side panel and service worker come from the manifest via CRXJS). Also contains an SCSS `additionalData` pointing at `src/index.css`, which does not exist (inert — no SCSS is imported). |
| `tsconfig.json` | `strict`, `noEmit: true`, `jsx: react-jsx`, path alias `@/* -> src/*`, includes only `src/**`. |
| `package.json` | Scripts: `dev`, `build` (`tsc && vite build && vite build --config vite.content.config.ts`), `preview`, `test` (`vitest run`), `test:gateway` (SMS gateway companion tests). No `typecheck` or Playwright script. |
| `tailwind.config.cjs` | Legacy v3-style Tailwind config. Tailwind v4 is installed, but no PostCSS config, no `@tailwind` directives, and no CSS imports exist — styling is hand-written inline CSS in the HTML files (see ARCHITECTURE.md §6). Treat as vestigial. |
| `vitest.config.ts` / `vitest.setup.ts` | Unit-test environment `happy-dom`, setup file fakes IndexedDB (hand-rolled mock) and `chrome.*`; excludes `tests/e2e/**` and `companion/**` (the explicit `exclude` list replaces Vitest's defaults, so `node_modules` spec files are collected and fail — see Tests); configures its own `@` alias to `/src`. |
| `playwright.config.ts` | `testDir: tests/e2e`, single Chromium/Desktop Chrome project, `baseURL http://localhost`. |
| `.gitignore` | Excludes `node_modules/`, `dist/`, test outputs, local AI-tool state (`.kilo/`, `.puku-cli/`), and `AGENTS.md` itself. |

## `src/` responsibilities

### Extension contexts
- `background/service-worker.ts` — MV3 service worker and sole owner of the `ProfilesRepository` (vault) instance. Handles autofill messages (`INJECT_AND_INSPECT`, `GET_FILL_PLAN`, `EXECUTE_FILL_APPROVED`) plus a vault API (`VAULT_STATE/UNLOCK/LOCK`, `LIST/GET/CREATE/UPDATE/DELETE_PROFILE`, `ROTATE_KEY`, `EXPORT/RESTORE_BACKUP`, `RECOVERY_REGENERATE`, document actions, profile JSON transfer, and tracker `LIST/CREATE/UPDATE/DELETE_APPLICATION` + tracker JSON transfer) following the reference project's background-as-store pattern; injects the content script via `chrome.scripting.executeScript({ files: ['assets/content.js'], world: 'ISOLATED' })`. All imports are static — Vite's dynamic-import preload helper references `window` and breaks in a service worker (verified).
- `shared/autofill-client.ts` — Extension-page client used by popup/options/sidepanel: vault/profile calls to the service worker, optional host-permission request (`ensureHostPermissionForUrl`, call from a click handler), and the inspect→plan→execute autofill round-trip.
- `content/content-script.ts` — Page-side listener (guarded by `window.__ABEDON_READY__` against double injection). `INSPECT_PAGE` → `inspectPage()`; `EXECUTE_FILL` / `EXECUTE_FILL_APPROVED` → `writeFillPlan()`. Never touches the vault.
- `content/writer.ts` — Writes values to DOM fields (lookup by `domId`, then `name`, then label/placeholder, then `id`); skips hidden/disabled/read-only fields, refuses to overwrite a non-empty existing value, sets the `value` attribute and dispatches bubbling `input`/`change` events. Only `Confirmed` plan entries are written; `Needs review` and `Skipped` are counted and skipped. Never submits forms. Selects are set by matching option value/label, radios by group+value, checkboxes by checked state, and text inputs/textareas via the native value setter (setAttribute alone no-ops on several of these).

### UI entry points (React 19, `createRoot`)
- `popup/main.tsx` + `index.html` — Toolbar popup built around **one-click autofill**: passphrase lock card when locked (real typed value; first entry creates the vault), profile search/select persisted in `chrome.storage.local`, one primary **Autofill this page** button that inspects, matches and fills every confident eligible field, then a concise filled/skipped/failed banner. No mapping, review list, approval checkboxes or second fill step. Also Manage profiles / Open side panel nav and the application-tracker shortcuts. 320px fixed body width, Forest Green tokens, inline SVG icons. All copy resolves through `localization/i18n.ts`.
- `options/main.tsx` + `index.html` — Full-page settings app with sidebar navigation (collapses to a top menu ≤860px): Overview (vault/profile/backup status cards, quick actions, how-it-works steps), Profiles (searchable list with edit/copy/confirm-delete; complete form with reference-derived field coverage, collapsible `<details>` sections, two-column grid collapsing at 640px; versioned JSON export/import with preview), Applications (encrypted job tracker: create/edit/status/search/filter/sort/details/delete, optional profile link, follow-up/contact fields, individual and bulk JSON import/export), Documents (attach encrypted files ≤2 MB, list/delete), Vault & security (lock, passphrase rotation, recovery shares), Backup & restore (encrypted full backup including tracker), Autofill & sites (live adapter data via `SUPPORTED_SITES`), Language (persisted en/bn preference, live re-render), Privacy & about. Same lock gate as the popup when locked. All data flows through the service-worker vault API.
- `sidepanel/main.tsx` + `index.html` — Functional side panel: profile select, Inspect page (field list), Fill confirmed fields, status/error lines. Requires the vault to be unlocked (via popup/options) since the key lives in the service worker.

### Autofill engine (`src/autofill/`)
- `detection/inspector.ts` — `inspectPage()` walks `input, textarea, select`, skipping hidden/disabled; resolves labels (`label[for]`, wrapping `<label>`, `aria-label`, `aria-labelledby`, preceding text node, `fieldset/legend`); consolidates same-name radio groups; captures checkboxes, file inputs, and select options; emits `FieldDescriptor[]` with a stable base64 id derived from tag/name/id/placeholder. Also exports `handleDynamicDropdowns()` and `handleRepeatedSections()` helpers that are **not called** by the content script. Radio-group descriptors prefer the fieldset legend as their label; checkbox/file inputs are emitted only by their dedicated loops (no duplicates).
- `matching/alias-dictionary.ts` — Versioned (`1.0.0`) English/Bangla label → canonical-field dictionary; `normalizeLabel()` (NFC, whitespace-collapse, lowercase, strip quotes).
- `matching/matcher.ts` — `matchField()`/`matchAllFields()`; builds weighted signals from label, autocomplete, placeholder, name, id, option text and input type, then ranks candidates (exact alias match boosts confidence; multiple close canonicals set `ambiguous: true`).
- `matching/confidence.ts` — Alternative classifier (`classifyCandidate`) with sensitive-field and hard-skip (password/captcha/otp/payment/login/verify) logic. **Currently unused** — the service worker uses `fill-plan.ts`'s own classifier instead.
- `engine/fill-plan.ts` — `generateFillPlan()` maps candidates to `FillPlanEntry[]` (`Confirmed` / `Needs review` / `Skipped`, plus a `mask` flag for sensitive values) using its own thresholds; `determineFillAction()` returns `auto-fill`, `preview`, or `skip`. Canonical field set here is a subset (personal/address/education/experience basics) handled by internal `getLabel`/`getValue` switches.
- `adapters/adapter.ts` — `BaseAdapter` interface (support status, domains, capabilities, `enhanceMatchCandidate`, `injectFillValue`).
- `adapters/registry.ts` — Domain → adapter map (exact, then suffix match); registers only `TeletalkAdapter` for `teletalk.gov.bd` / `www.teletalk.gov.bd`.
- `adapters/teletalk/teletalk.adapter.ts` — Declares `supported`, capabilities `{repeatedSections, dependentDropdowns, customDatePicker: true; fileUpload, captchaOtp: false}`; `enhanceMatchCandidate` swaps in Teletalk form aliases (e.g. `ssc_exam`, `other_exp[0][value]`); `injectFillValue` writes by domId/name/aria-label — currently **not called** by the writer.
- `adapters/teletalk/teletalk-mapping.ts` — Static `TELETALK_EXACT_FIELD_MAP` (Teletalk `name` attribute → canonical field), select gates, plus `resolveTeletalkFieldKey()`; consumed by `teletalk.adapter.ts`. `isTeletalkHostname()` exists but only returns true for localhost/`run.app` hosts — do not use it for production domain checks.

### Core / vault (`src/core/`)
- `vault/canonical-schema.ts` — Canonical types: `ProfileRecord` (id, sessionVersion, schemaVersion, label, timestamps, `data`), `ProfileData` (personal, identity, address, education[], experience[], skills, documents[], customFields), `DocumentRecord` (base64 `encryptedBlob`/`iv`/`salt`), `EncryptionMetadata`, and the tracker model (`ApplicationStatus`, `APPLICATION_STATUSES`, `JobApplicationRecord`, `ApplicationExportEnvelope`).
- `crypto/crypto.ts` — WebCrypto primitives: `deriveKey()` (PBKDF2 default, 100 000 iterations, SHA-256, AES-GCM-256; an `argon2id` option exists in types/params but passes the literal name `'Argon2id'` to `crypto.subtle`, which browsers do not support — treat as unimplemented), `encryptString`/`decryptString` (AES-GCM, random 12-byte IV, base64 `encryptedBlob` + `iv`), per-field-set and per-record encrypt/decrypt for profiles, recovery-share generation/zeroization.
- `database/dexie.ts` — Dexie DB `AbedonFillVault`, version 2, stores `profiles, vault, education, experience, documents, applications` (all keyed by `id`, no indexes). `isValidProfile()` is a hand-written runtime shape check (comment notes no Zod). The `education`/`experience`/`documents` stores exist but records are actually embedded inside the profile record; `applications` holds encrypted tracker rows `{id, payload, iv}`.
- `repositories/profiles.ts` (the largest module) — `ProfilesRepository`: vault lifecycle (`initialize`/`unlock`/`unlockVault`/`createVault`, verifier blob, salt normalization, `lock`), profile CRUD, document CRUD, encrypted tracker CRUD (`list/create/update/deleteApplication`), JSON transfer (`exportProfileJson(s)`, `importProfilesJson`, tracker equivalents with preview/duplicate strategies), atomic `restoreBackupData()`, `rotateKey`, and recovery-key APIs. Vault key and lock state stay **in memory in the service worker**. **Known placeholder defect:** `create()` falls back to `initialize('default-password')` when no key is set (only unit tests rely on it).
- `repositories/education.ts` / `experience.ts` / `documents.ts` — Index-based CRUD that loads the parent profile via `ProfilesRepository`, mutates the embedded array, and writes it back (re-encrypting through `update()`). Documents are stored as pre-encrypted blobs supplied by the caller.
- `backup/export.ts` — Encrypted backup file format: `exportBackup()` builds a JSON `BackupManifest` (schemaVersion 2: KDF salt, per-profile `EncryptedProfileData`, optional encrypted tracker rows); `saveBackupFile()` downloads it via a Blob link; `restoreBackup()` validates the version (1–2), decrypts and validates the whole file, then restores both datasets atomically through `ProfilesRepository.restoreBackupData()`. v1 profile-only backups remain compatible. Wired to Options → Backup & restore via the worker.
- `errors.ts` — `WrongPassphraseError`, `CorruptedDataError`, `IncompatibleSchemaError`, `InvalidBackupError`, `BackupError`, `RestoreError`. `backup/export.ts` imports these shared classes (no duplicates).
- `transfer/` — versioned plaintext JSON transfer format (shared constants/limits, profile envelope, application envelope, import report shapes). Parsing is size/depth limited, whitelists fields, rejects prototype-polluting keys, maps legacy/reference shapes, and reports per-record issues. Used by the repository (worker) and the options preview UI.

### Localization (`src/localization/`) — wired into popup, options, and side panel
- `i18n.ts` — complete `en`/`bn` catalog (600+ keys covering every surface, including placeholders, tracker statuses, import/export and validation messages), `translate()`/`translatef()`, reactive `useLanguage()` hook, language persisted via `chrome.storage.local` (`language` key) and synced live across surfaces with `chrome.storage.onChanged`.
- `bd-reference-data.ts` — Static BD divisions/districts/upazilas/postcodes, education boards, degree/result types. Not imported anywhere.
- `cv-import.ts` (in `core/`) — fully local CV import: PDF.js text extraction, on-demand Tesseract OCR fallback for scanned PDFs, and regex/section mapping onto the canonical profile schema (`Partial<ProfileData>`). The user reviews everything in the normal profile form; nothing is written to the vault by the importer.

## Tests

- `tests/unit/autofill/…` — inspector, writer, fill-plan, alias dictionary (+integration), generic matching, confidence integration, Teletalk adapter, repeated records, AFE integration, autofill result.
- `tests/unit/crypto/…`, `tests/unit/vault/…` (integration, regression, init, IndexedDB mock, and several `debug*` files), `tests/unit/options/…`, `tests/unit/transfer/…`, `tests/unit/cv/…`, `tests/unit/sample/…` (see the tree).
- `tests/e2e/…` — Playwright browser tests (four specs): `vault-browser.test.ts` (WebCrypto in Chromium), `teletalk-adapter.test.ts`, `backup-restore-browser.test.ts` (persistent context), `autofill-workflow.test.ts`.
- Current test health (2026-12-18): `npm test` collects 30 files (21 pass / 9 fail) and 276 tests (244 / 32). The vault suites (`vault-integration`, `vault-regression`, `vault-state-sync`, `vault-init-test`, `vault-debug`) time out against the hand-rolled IndexedDB mock in `vitest.setup.ts`; `debug-test.test.ts` is truncated; and Vitest also collects failing spec files from `node_modules` because the config's `exclude` list overrides the defaults. See DEVELOPMENT_WORKFLOW.md and `docs/reports/DOCUMENTATION_AUDIT.md`.

## Runtime assets

Icons: `public/icons/icon16.png`, `icon48.png`, `icon128.png` are supplied artwork at the correct sizes. `public/vendor/` holds the local-only PDF.js, Tesseract and QR runtimes. HTML entry points carry all CSS inline in `<style>` blocks using the Forest Green token palette and the system font stack.
