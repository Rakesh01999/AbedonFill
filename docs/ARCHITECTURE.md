# AbedonFill — Architecture (as-built)

Verified against source code and configuration on 2026-12-16. This document
describes the implementation that exists. The earlier draft of this file was a
*proposal*; where proposal and code disagree, the code (and the "Known gaps"
notes below) describes reality. `docs/PRD.md` remains the requirements intent.

## 1. System shape (Chrome Manifest V3)

```
┌──────────── extension pages (React) ────────────┐
│ popup/main.tsx   options/main.tsx   sidepanel   │
│        │                 │              │       │
│        └── directly instantiate ProfilesRepository (own Dexie/IndexedDB access)
│                     │  (no chrome.runtime.sendMessage callers exist in the UI today)
└─────────────────────┼───────────────────────────┘
                      ▼
┌──────────── background/service-worker.ts ───────┐
│ onMessage: INJECT_AND_INSPECT                  │
│            GET_FILL_PLAN                       │
│            EXECUTE_FILL_APPROVED               │
│ dynamic imports: matcher, registry, fill-plan, │
│                  ProfilesRepository            │
└──────┬──────────────────────────────▲───────────┘
       │ scripting.executeScript     │ tabs.sendMessage
       │ files:['assets/content.js'] │ (INSPECT_PAGE / EXECUTE_FILL_APPROVED)
       ▼                             │
┌──────────── content/content-script.ts (ISOLATED world) ─────────┐
│ INSPECT_PAGE          -> detection/inspector.inspectPage()      │
│ EXECUTE_FILL(_APPROVED) -> content/writer.writeFillPlan()        │
└──────────────────────────────────────────────────────────────────┘
                      │
                      ▼  (state)
        IndexedDB "AbedonFillVault" via Dexie (core/database/dexie.ts)
        chrome.storage.local: only the i18n "language" key (i18n.ts, currently unused by UI)
```

Contexts and trust boundaries:

- **Extension pages** (popup/options/sidepanel) run privileged extension code and talk to IndexedDB directly — there is no background-mediated storage API.
- **Service worker** is the only context that can inject scripts (`scripting` + `activeTab`) and message tabs. It dynamically imports the matching/fill-plan modules per request.
- **Content script** runs in an `ISOLATED` world with an injection guard (`window.__ABEDON_READY__`). It has no vault/IndexedDB access; it only receives field descriptors/values over `chrome.tabs.sendMessage` and writes to the page DOM.
- **Page context** never receives extension code or vault data; the writer dispatches ordinary `input`/`change` events.

Manifest (`manifest.json`, MV3): permissions `storage`, `activeTab`, `sidePanel`, `scripting`; `host_permissions: []`; no `content_scripts` (injection is programmatic); no icons; background `service_worker` points at the TS source for CRXJS to transform at build time.

## 2. Data flow

### Profile data
1. UI (or a repository caller) instantiates `ProfilesRepository` and calls `initialize(passphrase)` / `unlockVault(passphrase)`.
2. CRUD encrypts before write and decrypts after read inside `ProfilesRepository` (`crypto.ts`); IndexedDB therefore stores ciphertext for personal/identity/address fields and education/experience records.
3. `skills` and `customFields` are stored **unencrypted**; document entries store caller-supplied encrypted blobs plus plaintext `name`/`type` metadata.

### Autofill flow (as implemented in the service worker + content script)
1. `INJECT_AND_INSPECT {tabId}` → service worker injects `assets/content.js`, then sends `INSPECT_PAGE` to the tab.
2. Content script runs `inspectPage()` and returns `FieldDescriptor[]` (id, label, name, domId, placeholder, type, required/disabled/readonly, select/radio/checkbox options).
3. `GET_FILL_PLAN {fieldDescriptors, profile, domain}` → `matchAllFields()` (alias dictionary, label-based) → optional adapter `enhanceMatchCandidate()` → `generateFillPlan()` → `{status:'fill-plan-generated', fillPlan, action}` where `action` is `auto-fill | preview | skip` from `determineFillAction()`.
4. `EXECUTE_FILL_APPROVED {tabId, fillPlan, confirmedIds, profileId?}` → service worker loads the current profile **from its own repository instance**, enriches `Confirmed` entries with profile values by canonical key, and forwards `EXECUTE_FILL_APPROVED` to the tab.
5. Content script `writeFillPlan()` writes only `Confirmed` entries (see §3 classification), counting `Needs review`/`Skipped` without writing them. No form submission occurs anywhere.

**Known gaps in this flow (verified):**
- No UI sends `INJECT_AND_INSPECT`, `GET_FILL_PLAN`, or `EXECUTE_FILL_APPROVED`; the side-panel "Inspect Page" button has no handler. The pipeline is currently reachable only by sending runtime messages manually.
- The existing `dist/` build contains **no `assets/content.js`**, and neither the manifest nor `vite.config.ts` Rollup inputs reference `content-script.ts`. `handleInjectAndInspect` will therefore fail at injection until the content script is added as a CRXJS content-script entry and rebuilt.
- `handleGetFillPlan` collapses all fields' candidates into a single `MatchResult` keyed by the **first** field's descriptor (`matchResults[0]`) before calling `generateFillPlan` — per-field descriptor association is lost in the plan path. Fix before relying on multi-field plans.
- The service worker's `ProfilesRepository` instance has its own in-memory key/lock state (see §4); unlocking in the popup/options page does **not** unlock the service worker's instance.

## 3. Inspection → matching → classification → writing

- **Inspection** (`detection/inspector.ts`): hidden/disabled fields skipped; labels resolved via `label[for]`, wrapping label, `aria-label`, `aria-labelledby`, preceding text, `fieldset/legend`; same-name radios consolidated into one field; stable id = base64 of `tag|name|id|placeholder`. Exported `handleDynamicDropdowns()` (triggers parent `<select>` changes and re-inspects, max 3 iterations) and `handleRepeatedSections()` (marks education/experience fields with an `add-row` option) exist but are not invoked by the content script.
- **Matching** (`matching/matcher.ts` + `alias-dictionary.ts`): NFC-normalized, lowercased, quote-stripped label lookup; exact alias hit → confidence `1.0`, other alias hit → `0.8`; multiple canonicals → `ambiguous`. Only the label participates today.
- **Classification** (`engine/fill-plan.ts`): confidence `< 0.4` → `Skipped`; sensitive canonicals (`nid, passport, dateofbirth, fullname, namebn, nameen, gender, nationality`) → `Needs review` with `mask: true`; non-sensitive `>= 0.8` → `Confirmed`; `>= 0.6` → `Needs review`; else `Skipped`. (`matching/confidence.ts` implements a similar classifier with additional hard-skip patterns for password/captcha/otp/payment/login/verify, but it is unused — do not assume those hard skips apply in the live path.)
- **Writing** (`content/writer.ts`): only `Confirmed`; skips hidden/disabled/read-only; refuses to overwrite an existing non-empty value; sets the `value` attribute and dispatches bubbling `input` + `change`. Limitations: uses `setAttribute('value', …)` rather than the property setter (some frameworks need the native setter), select/radio/checkbox/file semantics are not specially handled, and the Teletalk adapter's `injectFillValue` (property-based) is not used by the writer.

## 4. Vault, encryption, and storage

**Storage.** IndexedDB database `AbedonFillVault` (Dexie v1) with stores `profiles`, `vault`, `education`, `experience`, `documents` (keyed by `id`). Only `profiles` and `vault` are exercised by the repositories; education/experience/documents live embedded in the profile record, and their dedicated stores are unused. `vault` store holds a single `metadata` record: salt, `sessionVersion`, `keyVersion`, and an AES-GCM `verifier` blob.

**Encryption (implemented).**
- Key: `deriveKey()` — PBKDF2/SHA-256, 100 000 iterations, per-vault 16-byte random salt, AES-GCM 256-bit key, non-extractable.
- Records: `encryptProfileData()` encrypts personal/identity/address field sets and each education/experience record field-wise as `"<base64 ciphertext>|<base64 iv>"` (12-byte random IV per value via `encryptString`). Documents pass through as pre-encrypted blobs.
- Plaintext at rest: `skills`, `customFields`, document `name`/`type`, profile label/timestamps/versions.
- Wrong-passphrase detection: the stored verifier (`encryptString(key, 'AbedonFill-Vault-Verifier-V1')`) is decrypted on unlock; failure → `WrongPassphraseError`, key cleared, state `locked`. Legacy vaults without a verifier fall back to attempting `list()` and structural corruption checks (`CorruptedDataError`). Salt read-back normalizes `ArrayBuffer` / `Uint8Array` / base64 forms.
- Lock/unlock: `lock()` clears `vaultKey`, sets `locked`, increments `sessionVersion`. `SESSION_LIFETIME_MS` (30 min) exists with `hasSessionExpired()`; no timer enforces auto-lock today.
- Key state is **per JavaScript context**: popup, options, side panel, and service worker each hold their own `vaultKey`/`lockState`. There is no cross-context unlock sharing (no `chrome.storage.session` usage).
- Recovery: `crypto.ts` generates recovery shares and zeroization helpers; `ProfilesRepository` exposes `generateAndStoreRecoveryKey`, `regenerateRecoveryKey`, `recoverWithShares`, `rotateKey` (re-encrypts all profiles under a new key). The options-page recovery UI is a placeholder (hard-coded phrase text, dead buttons).
- Argon2id: `KdfAlgorithm` includes `'argon2id'` and `deriveKey` branches to `{name: 'Argon2id', …}`, but WebCrypto has no Argon2id — selecting it throws. `hash-wasm` is in `package.json` but never imported. Treat PBKDF2 as the only working KDF.

**Placeholder defects that must not be mistaken for design:** popup and options auto-create a vault with passphrase `'password1'` on mount; popup's Unlock button submits the literal `'test'`; `ProfilesRepository.create()` falls back to `initialize('default-password')`. Until these are replaced by real user-passphrase entry, vault protection in the shipped UI is effectively nil regardless of the crypto above.

## 5. Backup / restore

Two distinct mechanisms exist:

1. **Encrypted backup file** (`core/backup/export.ts`, not yet wired to UI): `exportBackup(repository, masterPassword)` — reads the existing vault salt (generating a fresh one only if the vault is uninitialized) and lists profiles — → JSON `BackupManifest` {`schemaVersion: 1`, `kdf: {salt (base64), iterations, algorithm}`, `profiles[]` with `EncryptedProfileData`, summary counts}. `saveBackupFile()` downloads `abedonfill-backup-<YYYY-MM-DD>.json`. `restoreBackup(manifest, passphrase)` rejects `schemaVersion > 1` (`IncompatibleSchemaError`), derives the key from manifest salt, decrypts each profile, and re-creates it via the repository (re-encrypted under the current vault key). Document blobs are metadata-only in this path (see the module's own caveat comment).
2. **Plaintext JSON export/import** (`ProfilesRepository.exportProfileJson` / `importProfileJson`): exports a decrypted, flattened profile as JSON (including NID/DOB); import validates required fields and re-encrypts through `create()`. This is convenient and dangerous — handle with care, and prefer mechanism 1 for backups.

Error taxonomy lives in `core/errors.ts` (`WrongPassphraseError`, `CorruptedDataError`, `IncompatibleSchemaError`, `InvalidBackupError`, `BackupError`, `RestoreError`); `backup/export.ts` duplicates the first four — consolidate before extending.

No network communication exists in `src/` (no `fetch`/XHR/WebSocket/URLs). There is no cloud sync, telemetry, or server. `chrome.storage.local` is used only by the (unused) i18n module for the `language` preference.

## 6. UI/UX architecture

- **Entry points:** popup (`action.default_popup`), options page (`options_page`), side panel (`side_panel.default_path`) — all React 19 `createRoot` apps mounted on `#root`.
- **Styling:** no CSS framework is actually applied. Popup/options HTML files embed a hand-written `<style>` block defining CSS custom properties (light `:root` and `[data-theme="dark"]` variants: `--abg #ffffff/#0f172a`, `--afg #1e293b/#f8fafc`, `--aprimary #1d4ed8/#3b82f6`, `--acard`, `--aborder`, `--adestructive`, options-only `--asuccess`) plus "fallback Tailwind-like" utility classes and BEM-ish component classes (`popup__header`, `vault-status`, …). Side panel uses inline styles. `tailwind.config.cjs` and the `tailwindcss`/`postcss` devDependencies are vestigial (v4 installed, v3-style config, nothing imports CSS).
- **Typography:** `font-family: 'Inter', system-ui, -apple-system, sans-serif` is referenced but Inter is never loaded — system fonts render in practice.
- **Components:** each page is a single component in its `main.tsx` with local render-helper functions (options: `renderGeneralTab/VaultTab/BackupTab/RecoveryTab`, but only General is reachable — no tab-switch UI exists). No shared component library (the earlier `src/design-system`, `src/shared`, `src/providers` folders were empty and have been removed).
- **Localization:** `localization/i18n.ts` catalog (`en`/`bn`, `chrome.storage.local` persistence) exists but is imported by nothing; UI copy is hard-coded English. `sidepanel/index.html` is `lang="bn"` while its content is English. BD reference data (`bd-reference-data.ts`) and the CV-import skeleton (`cv-import.ts`) are likewise unwired.
- **Layout constraints:** popup is a narrow centered card (max-width 400px container); options page max-width 860px with a two-column form grid collapsing at 640px; side panel fixed 320px width. Dark mode is defined via `[data-theme]` custom properties, but nothing sets `data-theme` today.

## 7. Adapters

`BaseAdapter` (`adapters/adapter.ts`) declares support status, domains, capability flags, `enhanceMatchCandidate`, and `injectFillValue`. `registry.ts` maps domains (exact then suffix match) and currently registers exactly one adapter: `TeletalkAdapter` (`teletalk.gov.bd`, `www.teletalk.gov.bd`, status `supported`, v1.0.0). Its `enhanceMatchCandidate` rewrites canonicals to Teletalk form-name aliases (`fullName→full_name`, `sscExam→ssc_exam`, `experienceComputer→other_exp[0][value]`, …) — note this replaces the matched `alias` but does not change `canonical`, and `fill-plan.ts`'s value lookup keys off `canonical`, so adapter enhancement currently has no effect on which profile value is written. The richer static `TELETALK_EXACT_FIELD_MAP` in `teletalk-mapping.ts` is unused. `docs/SUPPORTED-SITES.md` lists alias mappings (e.g. `exam_type`, `mobile_number`) that do **not** match the adapter code — trust the code.

Adding an adapter: implement `BaseAdapter`, register its domains in `registry.ts::initializeAdapters`, and (for the service-worker path) ensure `GET_FILL_PLAN` receives the page domain.

## 8. Implemented vs. planned/missing (summary)

Implemented and working at module level: IndexedDB vault with PBKDF2/AES-GCM encryption, verifier-based unlock, profile/education/experience/document repositories, key rotation, recovery-share primitives, encrypted backup export/restore logic, page inspection, alias matching, fill-plan classification, DOM writer, Teletalk adapter enhancement.

Missing or placeholder: UI→background wiring for autofill; content-script build entry (`assets/content.js`); real passphrase entry (hard-coded placeholders); cross-context vault unlock; options tabs/backup/recovery UI; side-panel functionality; i18n/BD-data/CV-import integration; Argon2id; design-system/Tailwind pipeline; extension icons; auto-lock timer; `handleDynamicDropdowns`/`handleRepeatedSections` invocation; `confidence.ts` hard-skip integration.

No external network calls, analytics, or remote code exist in the current build.
