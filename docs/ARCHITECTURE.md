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
│        └── send vault/profile/autofill actions to the service worker
│                     │  via shared/autofill-client.ts (worker owns the vault)
└─────────────────────┼───────────────────────────┘
                      ▼
┌──────────── background/service-worker.ts ───────┐
│ onMessage: INJECT_AND_INSPECT                  │
│            GET_FILL_PLAN                       │
│            EXECUTE_FILL_APPROVED               │
│ static imports: matcher, registry, fill-plan, │
│                 ProfilesRepository             │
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
        chrome.storage.local: non-sensitive settings (language, vault security toggles)
```

Contexts and trust boundaries:

- **Extension pages** (popup/options/sidepanel) run privileged extension code, but since the foundation alignment they access vault/profile data only through the service worker (`shared/autofill-client.ts`) and never instantiate `ProfilesRepository` themselves.
- **Service worker** is the only context that can inject scripts (`scripting` + `activeTab`) and message tabs. It dynamically imports the matching/fill-plan modules per request.
- **Content script** runs in an `ISOLATED` world with an injection guard (`window.__ABEDON_READY__`). It has no vault/IndexedDB access; it only receives field descriptors/values over `chrome.tabs.sendMessage` and writes to the page DOM.
- **Page context** never receives extension code or vault data; the writer dispatches ordinary `input`/`change` events.

Manifest (`manifest.json`, MV3): permissions `storage`, `activeTab`, `sidePanel`, `scripting`, `alarms`, `nativeMessaging`; `host_permissions: []` with `optional_host_permissions: [http://*/*, https://*/*, file:///*]` requested at Autofill click; no `content_scripts` (injection is programmatic via the separately built `assets/content.js`); icons `icons/icon16.png|icon48.png|icon128.png` (supplied artwork); background `service_worker` points at the TS source for CRXJS to transform at build time.

## 2. Data flow

### Profile data
1. UI (through the service worker) or a repository caller in the worker gets a `ProfilesRepository` and calls `initialize(passphrase)` / `unlockVault(passphrase)`.
2. CRUD encrypts before write and decrypts after read inside `ProfilesRepository` (`crypto.ts`); IndexedDB therefore stores ciphertext for personal/identity/address fields and education/experience records.
3. `skills` and `customFields` are stored **unencrypted**; document entries store caller-supplied encrypted blobs plus plaintext `name`/`type` metadata.

### Autofill flow (as implemented in the service worker + content script)
1. `INJECT_AND_INSPECT {tabId}` → service worker injects `assets/content.js`, then sends `INSPECT_PAGE` to the tab.
2. Content script runs `inspectPage()` and returns `FieldDescriptor[]` (id, label, name, domId, placeholder, type, required/disabled/readonly, select/radio/checkbox options).
3. `GET_FILL_PLAN {fieldDescriptors, profile, domain}` → `matchAllFields()` (composite label/name/id/placeholder/autocomplete/type signals) → optional adapter `enhanceMatchCandidate()` → `generateFillPlan()` → `{status:'fill-plan-generated', fillPlan, action, detectedCount, matchedCount, unmatchedCount}` where `action` is `auto-fill | preview | skip` from `determineFillAction()`.
4. `EXECUTE_FILL_APPROVED {tabId, fillPlan, confirmedIds, profileId?}` → service worker loads the current profile **from its own repository instance**, enriches `Confirmed` entries with profile values by canonical key, and forwards `EXECUTE_FILL_APPROVED` to the tab.
5. Content script `writeFillPlan()` writes only `Confirmed` entries (see §3 classification), counting `Needs review`/`Skipped` without writing them. It retries dependent dropdowns whose options load asynchronously and verifies the selected value. No form submission occurs anywhere.
6. The popup turns the same run into a typed report (`shared/autofill-result.ts`): plan statuses plus writer failures/frame errors. The results drawer shows counts and grouped field outcomes (labels/statuses only, never values); it never triggers a second autofill.
7. Conditional sections are handled by at most two bounded follow-up passes inside the same click: new fields are re-inspected and planned, and the page's own “Add more” control is used to materialize extra education/experience blocks from the profile's records. Already-handled field signatures are never re-run.

Current state of this flow (foundation alignment, verified end-to-end in Chrome):
- Popup and side panel drive the flow via `src/shared/autofill-client.ts` (`inspectTab` → `executeAutofill`); the service worker owns the single vault instance, so unlocking in any page unlocks the worker. In Protected Mode the key is memory-only and an MV3 worker restart re-locks the vault; in Convenience Mode (default) it is re-unwrapped from the device key after a restart.
- `dist/assets/content.js` is produced by a second Vite build (`vite.content.config.ts`, IIFE) because CRXJS drops non-manifest Rollup inputs; injection still requires host access — the optional host permission requested at Autofill click, or an `activeTab` grant.
- `handleGetFillPlan` now builds entries per field and attaches each entry's own descriptor; profile values are resolved inside the worker by `profileId` (nested profile data is flattened to canonical keys there).

## 3. Inspection → matching → classification → writing

- **Inspection** (`detection/inspector.ts`): collects inputs, textareas, selects, radios, checkboxes, file inputs and contenteditable fields across the document and open shadow roots; skips hidden/disabled/aria-hidden controls using computed visibility; labels resolved via `label[for]`, wrapping label (excluding the control's own option text), `aria-labelledby`, `aria-label`, `fieldset/legend`, a preceding `<label>`, or preceding text; same-name radios consolidated into one field; descriptors carry tag, autocomplete, maxLength, order and frame id. `inspectPage()` remembers the collected elements so the writer can re-locate a field even without id/name. `handleDynamicDropdowns()`/`handleRepeatedSections()` remain available but are not invoked by the content script.
- **Matching** (`matching/matcher.ts` + `alias-dictionary.ts`): punctuation-tolerant normalization; signals from label, autocomplete, placeholder, name, id and option text with per-source weights; exact alias → strong, whole-phrase and token-overlap → weaker; type/context adjustments (email/tel/date inputs, gender radio groups, address sub-fields, generic words such as "name"/"title"). Returns one best candidate plus alternatives; never plans two values for one field.
- **Classification** (`engine/fill-plan.ts` + `field-policy.ts`): hard skips for password/CAPTCHA/OTP/payment/file/hidden/disabled/read-only; option and date validation; sensitive canonicals (`nid, passport, dateofbirth, fullname, namebn, nameen, firstname, lastname, gender, nationality, fathername, mothername, spousename, birthregno`) → `Needs review` with `mask: true`; non-sensitive `>= 0.8` → `Confirmed`; `>= 0.6` → `Needs review`; else `Skipped`. (`matching/confidence.ts` remains a duplicate older classifier and is unused by the live path.)
- **Writing** (`content/writer.ts`): only `Confirmed`; re-locates elements through the inspector (shadow-DOM safe); refuses to overwrite a non-empty value; uses native prototype setters for input/textarea/select; dispatches `input` + `change` and blurs; clicks matching radios/checkboxes; normalizes dates; supports contenteditable; returns per-field failure reasons. It never logs values and never submits.

## 4. Vault, encryption, and storage

**Storage.** IndexedDB database `AbedonFillVault` (Dexie v2) with stores `profiles`, `vault`, `education`, `experience`, `documents`, `applications` (keyed by `id`). Education/experience/documents live embedded in the profile record, and their dedicated stores are unused. `applications` holds tracker rows as `{ id, payload, iv }` - only the opaque id is plaintext; `payload` is AES-GCM ciphertext of the full application JSON. `vault` holds a single `metadata` record: salt, `sessionVersion`, `keyVersion`, and an AES-GCM `verifier` blob (plus optional device/password wraps for the security mode).

**Encryption (implemented).**
- Key: `deriveKey()` — PBKDF2/SHA-256, 100 000 iterations, per-vault 16-byte random salt, AES-GCM 256-bit key, non-extractable.
- Records: `encryptProfileData()` encrypts personal/identity/address field sets and each education/experience record field-wise as `"<base64 ciphertext>|<base64 iv>"` (12-byte random IV per value via `encryptString`). Documents pass through as pre-encrypted blobs.
- Plaintext at rest: `skills`, `customFields`, document `name`/`type`, profile label/timestamps/versions.
- Wrong-passphrase detection: the stored verifier (`encryptString(key, 'AbedonFill-Vault-Verifier-V1')`) is decrypted on unlock; failure → `WrongPassphraseError`, key cleared, state `locked`. Legacy vaults without a verifier fall back to attempting `list()` and structural corruption checks (`CorruptedDataError`). Salt read-back normalizes `ArrayBuffer` / `Uint8Array` / base64 forms.
- Lock/unlock: `lock()` clears `vaultKey`, sets `locked`, increments `sessionVersion`. **Vault Security** and **Auto-Lock** are independent settings (Options → Vault & security): `vaultSecurityEnabled` (manual Lock/Unlock workflow, default off) and `autoLockEnabled` (inactivity auto-lock, default OFF) with `autoLockMinutes` (5/10/15/30, default 10). Only when BOTH are enabled does the worker arm a deadline, kept in `chrome.storage.session` (never keys), with a `chrome.alarms` alarm, throttled `VAULT_ACTIVITY` reports from pages, and lock-state broadcasts via session storage for popup/options/side-panel sync. `enforceAutoLock()` is the single authority: if either setting is off it returns without locking and purges any stale deadline/alarm (also at worker startup). Locks are deferred while a vault operation is in flight. With Auto-Lock off, the vault stays unlocked until manual lock or worker/browser restart (the key is memory-only). Settings persist in `chrome.storage.local`; toggling either never bypasses passphrase verification or changes the lock state. (`SESSION_LIFETIME_MS`/`hasSessionExpired()` in the repository remain unused legacy.)
- **Security modes:** Convenience Mode (default, `vaultSecurityEnabled=false`) unwraps the vault data key with a non-extractable device CryptoKey stored in IndexedDB, so no Master Password is needed after worker/browser restarts; Protected Mode (true) keeps the PBKDF2 passphrase wrap and in-memory-only key. Mode changes re-wrap the SAME data key (no data re-encryption) and backups can carry the data key wrapped under a backup passphrase.
- Key state lives **only in the service worker** (single `ProfilesRepository` instance) since the foundation alignment: pages unlock/lock through worker messages (`VAULT_UNLOCK`/`VAULT_LOCK`) and never instantiate the repository. An MV3 worker restart loses the in-memory key: Protected Mode re-locks the vault, Convenience Mode re-unwraps it from the device key. No key material is persisted to `chrome.storage` (session or otherwise).
- Recovery: `crypto.ts` generates recovery shares and zeroization helpers; `ProfilesRepository` exposes `generateAndStoreRecoveryKey`, `regenerateRecoveryKey`, `recoverWithShares`, `rotateKey` (re-encrypts all profiles under a new key). The options-page Recovery tab generates new shares through the worker (`RECOVERY_REGENERATE`) and displays them once; shares are not stored.
- Argon2id: `KdfAlgorithm` includes `'argon2id'` and `deriveKey` branches to `{name: 'Argon2id', …}`, but WebCrypto has no Argon2id — selecting it throws. Treat PBKDF2 as the only working KDF.

**Remaining placeholder (security-phase item):** `ProfilesRepository.create()` still falls back to `initialize('default-password')` when called without an unlocked key. The UI no longer relies on it (all pages unlock through the service worker first), but several unit tests use the fallback to create profiles — remove it together with a test refactor, not before.

## 5. Backup / restore

Two distinct mechanisms exist:

1. **Encrypted backup file** (`core/backup/export.ts`, wired via Options → Backup & restore through the worker; export reads raw still-encrypted records from IndexedDB, never decrypted `list()` output): `exportBackup(repository, masterPassword)` reads the existing vault salt and every raw profile and tracker row, producing a `BackupManifest` {`schemaVersion: 2`, `kdf`, optional `wrappedDataKey`, `profiles[]` with `EncryptedProfileData`, optional `applications[]` as `{id,payload,iv}`, summary counts}. v1 backups (profiles only) remain restorable. `restoreBackup(manifest, passphrase, repository)` rejects versions newer than 2 (`IncompatibleSchemaError`), validates and decrypts the whole file first, then calls `ProfilesRepository.restoreBackupData()` to re-encrypt both datasets under the current vault key and write them in one Dexie transaction. Restored profile ids are preserved when free; tracker profile references are remapped. Document blobs are metadata-only in this path.
2. **Plaintext JSON export/import** (`ProfilesRepository.exportProfileJson(s)` / `importProfilesJson`, and the tracker equivalents): versioned transfer envelopes (schema v2) with `app`/`kind` markers. Imports are previewed, duplicate-aware, never overwrite, and are written atomically. These files are decrypted PII — the UI warns before every export and import.

Error taxonomy lives in `core/errors.ts` (`WrongPassphraseError`, `CorruptedDataError`, `IncompatibleSchemaError`, `InvalidBackupError`, `BackupError`, `RestoreError`); `backup/export.ts` now imports the shared classes instead of duplicating them.

No remote network communication exists in `src/`: there is no cloud sync, telemetry, or server. The only `fetch()` calls are in `shared/sms-gateway-client.ts` against the user's own local SMS gateway, and the companion host is reached through `chrome.runtime.connectNative` (`shared/companion-client.ts`). `chrome.storage.local` stores only non-sensitive preferences: the i18n `language` key, the vault-security settings (`vaultSecurityEnabled`, `autoLockEnabled`, `autoLockMinutes`), the selected profile id, the last options page, the SMS gateway URL and saved field-mapping overrides. `chrome.storage.session` holds only lock timers/broadcast state during a browser session.

## 6. UI/UX architecture

- **Dialogs:** data-entry forms stay inline in their page sections (profile create/edit, document add). The options app uses one shared `Modal` + `ConfirmDialog` pair only for confirmations (focus trap, top-most-only Escape/Tab via a modal stack, scroll lock, focus return, backdrop click, `aria-modal`/`role=dialog`): profile/document deletion, backup restore, disabling Vault Security, recovery-share regeneration, removal of filled repeatable entries, and discarding unsaved form edits when switching profile targets. Backdrop clicks never discard an open form. Popup and side panel keep inline flows (they are compact single-purpose surfaces).
- **Entry points:** popup (`action.default_popup`), options page (`options_page`), side panel (`side_panel.default_path`) — all React 19 `createRoot` apps mounted on `#root`.
- **Styling:** no CSS framework is actually applied. Popup/options HTML files embed a hand-written `<style>` block defining CSS custom properties (light `:root` and `[data-theme="dark"]` variants: `--abg #ffffff/#0f172a`, `--afg #1F2937/#f8fafc`, `--aprimary #166534/#22C55E` (Forest Green primary `#166534`, hover `#14532D`, border `#E5E7EB`, system font stack — aligned with the reference design system), `--acard`, `--aborder`, `--adestructive`, options-only `--asuccess`) plus "fallback Tailwind-like" utility classes and BEM-ish component classes (`popup__header`, `vault-status`, …). Side panel now has its own `<style>` block with the same tokens. `tailwind.config.cjs` and the `tailwindcss`/`postcss` devDependencies are vestigial (v4 installed, v3-style config, nothing imports CSS).
- **Typography:** `font-family: 'Inter', system-ui, -apple-system, sans-serif` is referenced but Inter is never loaded — system fonts render in practice.
- **Components:** each surface is a single component in its `main.tsx` with local render-helper functions. Options has a sidebar app (Overview, Profiles, Applications, Documents, Vault & security, Backup & restore, Autofill & sites, SMS Sync, Language, Privacy & about) plus shared `Modal`, `ConfirmDialog` and `ImportPanel` helpers and the `sms-sync.tsx` page component. No shared component library.
- **Tracker & JSON transfer:** Applications is a compact table (search, status filter, sort, status counts, details modal, optional profile link, job-URL link guarded to http/https) with an inline import panel. Profiles and Applications both support individual/bulk export (confirmed, warned, branded filename) and import preview (ready/duplicate/invalid per record, skip-or-copy strategy, explicit confirm, result report). No record is overwritten and no import starts merely because a file was selected.
- **Localization:** `localization/i18n.ts` is the single catalog (`en`/`bn`) wired into popup, options, and side panel via a reactive `useLanguage()` hook; the preference persists in `chrome.storage.local` and syncs live across surfaces via `chrome.storage.onChanged`. All user-facing strings go through `translate()`/`translatef()`. BD reference data (`bd-reference-data.ts`) remains unwired; CV import now lives in `core/cv-import.ts` and is wired into Profiles.
- **Layout constraints:** popup is a fixed 320px column; the options app uses a 228px sidebar layout (max content width 1040px, collapsible profile form sections, two-column form grids) that collapses to a top scrollable nav ≤860px and single-column forms ≤640px (verified at 1280/820/390px with no horizontal overflow). The Profiles page is a two-column list/editor layout (list panel `position: sticky`, top 24px, while the editor scrolls) that stacks to one column ≤1200px where sticky is reset; profile-card actions use a fixed 3-column grid so they never wrap.; side panel is fluid width. Dark mode is defined via `[data-theme]` custom properties, but nothing sets `data-theme` today.

## 7. Adapters

`BaseAdapter` (`adapters/adapter.ts`) declares support status, domains, capability flags, `enhanceMatchCandidate`, and `injectFillValue`. `registry.ts` maps domains (exact then suffix match) and currently registers exactly one adapter: `TeletalkAdapter` (`teletalk.gov.bd`, `www.teletalk.gov.bd`, `teletalk.com.bd`, status `supported`, v1.1.0). Its `enhanceMatchCandidate` receives the field descriptor and resolves real Teletalk form names through `TELETALK_EXACT_FIELD_MAP` (including indexed `job[n][…]` rows and Yes/No gates for NID/birth registration/passport) directly to canonical fields; `normalizeFillValue` maps GPA/CGPA result types to the correct scale.

Adding an adapter: implement `BaseAdapter`, register its domains in `registry.ts::initializeAdapters`, and (for the service-worker path) ensure `GET_FILL_PLAN` receives the page domain.

## 8. Implemented vs. planned/missing (summary)

Implemented and working at module level: IndexedDB vault (v2) with PBKDF2/AES-GCM encryption, verifier-based unlock, profile/education/experience/document repositories, encrypted job-application tracker, versioned JSON transfer with preview/duplicate handling/atomic writes, key rotation, recovery-share primitives, encrypted backup export/restore (schema v2, profiles + tracker), page inspection, alias matching, fill-plan classification, DOM writer, Teletalk adapter enhancement.

Missing or placeholder: BD reference data is not wired into the forms; Argon2id; Tailwind/design-system pipeline (hand-written CSS with the aligned Forest Green tokens); `handleDynamicDropdowns`/`handleRepeatedSections` invocation; `confidence.ts` is a duplicate unused classifier.

The SMS Sync page talks to the user's own local gateway through the Native Messaging Companion Host (`companion/host`) by default; a developer-only manual mode can reach `companion/sms-gateway` directly. The Android companion is a separate project and not part of the extension bundle. Pairing, authentication and retention rules are documented in `docs/reports/FEATURE_COMPLETION_IMPLEMENTATION.md` and `docs/reports/NATIVE_MESSAGING_COMPANION.md`.

No external network calls, analytics, or remote code exist in the current build. The only network traffic is to the user's own local SMS gateway when that optional companion feature is used.
