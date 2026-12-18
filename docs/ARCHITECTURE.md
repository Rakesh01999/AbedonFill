# AbedonFill — Architecture (as built)

Last verified against the code: **2026-12-18**. This document describes the
implementation, not the requirements intent (that is `docs/PRD.md`).

## 1. System context

AbedonFill is a Chrome Manifest V3 extension. It runs entirely on the user's
machine: a React UI (popup, options, side panel), one background service worker
that owns the encrypted vault, and a content script that touches the page. An
optional Windows Native Messaging host connects the extension to a local SMS
gateway and an Android companion.

```mermaid
flowchart LR
  subgraph Chrome extension
    P[Popup]
    O[Options]
    S[Side panel]
    SW[Service worker<br/>vault owner]
    CS[Content script<br/>isolated world]
  end
  subgraph Machine
    DB[(IndexedDB<br/>AbedonFillVault)]
    SL[(chrome.storage.local<br/>preferences)]
    NM[Native Messaging host<br/>Windows]
    GW[Local SMS gateway<br/>127.0.0.1]
  end
  PH[Android companion]
  WEB[Job application page]

  P --> SW
  O --> SW
  S --> SW
  SW <--> DB
  SW <--> SL
  SW -->|scripting.executeScript| CS
  SW <-->|tabs.sendMessage| CS
  CS <-->|DOM read/write| WEB
  O <-->|connectNative| NM
  NM -->|spawn, control token via stdin| GW
  PH <-->|HTTP + device token| GW
```

No remote server, telemetry or cloud sync exists. The only network traffic is
the optional local SMS gateway traffic (gateway ↔ phone on the user's LAN; the
extension ↔ gateway over loopback/LAN).

## 2. Extension components

| Component | Path | Responsibility |
|---|---|---|
| Service worker | `src/background/service-worker.ts` | Sole owner of the `ProfilesRepository` instance. Routers autofill messages (`INJECT_AND_INSPECT`, `GET_FILL_PLAN`, `EXECUTE_FILL_APPROVED`) and the vault/profile API. Owns Auto-Lock authority. Injects the content script. Uses **static imports only** (Vite's dynamic-import preload helper references `window`, which does not exist in a worker). |
| Popup | `src/popup/main.tsx`, `autofill-results.tsx` | Lock card, profile selection, one-click Autofill, follow-up passes, results drawer. |
| Options | `src/options/main.tsx`, `sms-sync.tsx`, `application-filters.ts` | Sidebar app: Overview, Profiles, Applications, Documents, Vault & security, Backup & restore, Autofill & sites, SMS Sync, Language, Privacy & about. |
| Side panel | `src/sidepanel/main.tsx` | Inspect page, review matched fields, fill confirmed fields, per-site mapping overrides. |
| Content script | `src/content/content-script.ts`, `writer.ts` | Page-side listener (double-injection guard `window.__ABEDON_READY__`). Inspects, expands repeated sections and writes approved values. Never sees the vault. |
| Page client | `src/shared/autofill-client.ts` | Typed message client used by popup/options/side panel; host-permission request helper. |
| Autofill engine | `src/autofill/**` | Inspector, matcher, fill planner, field policy, adapters, mapping overrides. |
| Core | `src/core/**` | Vault repository, crypto, Dexie schema, backup, JSON transfer, CV import, sample data, errors. |
| Localization | `src/localization/i18n.ts` | Complete English/Bangla catalog, reactive `useLanguage()`. |

## 3. Data ownership and trust boundaries

- **Service worker** owns the vault key and the only `ProfilesRepository`
  instance. Extension pages never instantiate it; they call it through
  `shared/autofill-client.ts` messages.
- **Extension pages** are privileged contexts. They can ask for decrypted
  profile data (by design) and render it.
- **Content script** runs in Chrome's `ISOLATED` world. It receives field
  descriptors and approved fill-plan entries (including values) over
  `chrome.tabs.sendMessage`, and writes them to the DOM with native setters. It
  has no vault access.
- **Page context** never receives extension code or vault data. The writer
  dispatches ordinary `input`/`change` events and never submits a form.
- **Native companion host** is a separate OS process with its own trust
  boundary (see §9).

## 4. Storage architecture

IndexedDB database `AbedonFillVault` (Dexie, **schema v2**):

| Store | Contents |
|---|---|
| `profiles` | `ProfileRecord` rows; personal/identity/address fields and each education/experience record are encrypted as `"<base64 ciphertext>\|<base64 iv>"`. `skills`, `customFields`, label, timestamps and versions are plaintext. Documents are embedded with encrypted blobs and plaintext `name`/`type`. |
| `vault` | Single `metadata` record: salt, `sessionVersion`, key version, AES-GCM verifier, optional device/password wraps. |
| `applications` | Tracker rows `{ id, payload, iv }`; only the opaque id is plaintext. |
| `education`, `experience`, `documents` | Declared stores kept for schema compatibility; records actually live embedded in the profile. |

`chrome.storage.local` (non-sensitive preferences only): `language`,
`vaultSecurityEnabled`, `autoLockEnabled`, `autoLockMinutes`, active profile id,
last options page, SMS gateway URL, saved field-mapping overrides.
`chrome.storage.session`: Auto-Lock deadline/timestamps and lock-state
broadcast. **No key or passphrase is ever stored.**

## 5. Vault lifecycle

```mermaid
flowchart TD
  START[Service worker starts] --> EXISTS{Vault metadata exists?}
  EXISTS -- No --> CREATE[Create vault<br/>passphrase ≥ 12 characters]
  CREATE --> UNLOCKED[Vault unlocked<br/>data key in worker memory]
  EXISTS -- Yes --> MODE{Protection mode}
  MODE -- Convenience Mode, default --> DEVICE[Unwrap data key with<br/>device CryptoKey in IndexedDB]
  DEVICE --> UNLOCKED
  MODE -- Protected Mode --> LOCKED[Locked<br/>passphrase required]
  LOCKED --> PASS[initialize passphrase<br/>verify AES-GCM verifier]
  PASS --> UNLOCKED
  UNLOCKED --> DATA[Encrypt/decrypt profiles,<br/>documents, tracker]
  DATA --> LOCK[Manual lock or Auto-Lock]
  LOCK --> LOCKED
  UNLOCKED --> RESTART[Worker/browser restart]
  RESTART --> MODE
```

- **Convenience Mode** (default, `vaultSecurityEnabled=false`): the random data
  key is wrapped by a non-extractable device CryptoKey; after a restart it is
  unwrapped without a prompt. `VAULT_LOCK` is skipped in this mode.
- **Protected Mode**: the data key is wrapped by the passphrase-derived key and
  lives in worker memory only; a worker restart re-locks the vault.
- **Vault Security** and **Auto-Lock** are independent. Auto-Lock is **off by
  default** and only arms when both settings are enabled; the deadline lives in
  `chrome.storage.session` and a `chrome.alarms` alarm locks the vault after
  5/10/15/30 minutes of inactivity. `enforceAutoLock()` purges stale deadlines
  when either setting is off.
- Mode changes re-wrap the same data key; they do not re-encrypt data.

## 6. Autofill execution flow

```mermaid
sequenceDiagram
  actor U as User
  participant P as Popup
  participant SW as Service Worker
  participant CS as Content Script
  participant I as Inspector
  participant M as Matcher
  participant FP as Fill Planner
  participant W as Writer
  participant RR as Results Reporter

  U->>P: Click "Autofill this page"
  P->>P: ensure host permission
  P->>SW: INJECT_AND_INSPECT {tabId}
  SW->>CS: executeScript assets/content.js (ISOLATED)
  SW->>CS: INSPECT_PAGE
  CS->>I: inspectPage()
  I-->>CS: FieldDescriptor[]
  CS-->>SW: descriptors
  SW-->>P: descriptors
  P->>SW: GET_FILL_PLAN {fields, profileId, domain}
  SW->>M: matchAllFields()
  M-->>SW: candidates (+ Teletalk adapter enhancement)
  SW->>FP: generateFillPlan() + determineFillAction()
  FP-->>SW: Confirmed / Needs review / Skipped
  SW-->>P: fillPlan, action, counts
  P->>P: one-click policy: approve Needs review when confidence ≥ 0.8
  P->>SW: EXECUTE_FILL_APPROVED {tabId, entries, profileId}
  SW->>SW: load profile from worker-owned vault
  SW->>CS: EXECUTE_FILL_APPROVED
  CS->>W: writeFillPlan(Confirmed only)
  W-->>CS: per-field failures
  CS-->>SW: fill result
  SW-->>P: result
  P->>RR: buildAutofillReport()
  RR-->>U: Results drawer (counts and groups, no values)
  Note over P,CS: Up to two bounded follow-up passes re-inspect newly revealed fields.<br/>Already-handled field signatures are never re-run.
```

### Inspection
`detection/inspector.ts` collects inputs, textareas, selects, radios,
checkboxes, file inputs and contenteditable fields across the document and open
shadow roots. It skips hidden/disabled/aria-hidden controls using computed
visibility, resolves labels (`label[for]`, wrapping label excluding option
text, `aria-labelledby`, `aria-label`, `fieldset/legend`, preceding label/text),
consolidates same-name radio groups, records tag/autocomplete/maxLength/order/
frame/record metadata, and remembers elements so the writer can re-locate them.

### Matching
`matching/matcher.ts` normalizes punctuation and builds weighted signals from
label, autocomplete, placeholder, name, id, option text and input type. Exact
alias matches score strongly; token overlap and context adjustments score
weaker. It returns one best candidate per field plus alternatives and an
`ambiguous` flag. Site adapters may override the candidate.

### Classification
`engine/fill-plan.ts` + `field-policy.ts`:
- hard skips: password, CAPTCHA, OTP, payment, file, hidden, disabled,
  read-only;
- option/date/email/maxLength validation; confident selects with no matching
  option stay pending so the writer can retry after a parent change;
- sensitive canonicals (`nid, passport, dateOfBirth, full names, gender,
  nationality, parent/spouse names, birth registration`) → `Needs review`
  (confidence ≥ 0.4) or `Skipped`;
- non-sensitive: confidence ≥ 0.8 → `Confirmed`; ≥ 0.6 → `Needs review`;
  otherwise `Skipped`.

### One-click policy
The popup promotes `Needs review` entries with confidence ≥ 0.8 to
`Confirmed` before writing. This includes sensitive fields; the user's click on
Autofill is the approval. Results are then grouped as filled, skipped,
unmatched, failed and excluded. No value is shown in the drawer.

### Writing
`content/writer.ts` writes only `Confirmed` entries. It re-locates fields
through the inspector (shadow-DOM safe), refuses to overwrite non-empty values,
uses native prototype setters, supports selects/radios/checkboxes/dates/
contenteditable, retries dependent selects (bounded 5×400 ms) and verifies the
selected value, dispatches `input` + `change`, and returns per-field failure
reasons. It never logs values and never submits.

## 7. Profile and document data flow

Profiles are created/edited in Options (or imported from JSON/CV), sent to the
worker and encrypted before write. Reads decrypt in the worker and return to
the requesting page. Documents are attached in Options → Documents: the caller
supplies an already-encrypted blob (`ADD_DOCUMENT`); the worker stores it
embedded in the profile. There is no file-input autofill of documents yet.
CV import (`core/cv-import.ts`) extracts text with vendored PDF.js, falls back to
on-demand Tesseract OCR, and returns `Partial<ProfileData>`; nothing is written
until the user saves the reviewed form.

## 8. Backup and restore flow

Two distinct mechanisms:

1. **Encrypted backup** (`core/backup/export.ts`), schema v2.
2. **Plaintext JSON transfer** (`core/transfer/**`), versioned envelopes with
   preview, duplicate detection and atomic writes. These files are decrypted
   PII and the UI warns accordingly.

```mermaid
flowchart LR
  A[Vault unlocked] --> B[Options → Backup & restore]
  B --> C[Enter backup passphrase]
  C --> D[Worker reads raw encrypted rows<br/>profiles + applications]
  D --> E[BackupManifest schemaVersion 2<br/>kdf salt, optional wrappedDataKey,<br/>encrypted profiles, tracker rows]
  E --> F[Download JSON]
  F --> G[User stores the file]
  G --> H[Restore: choose file + passphrase]
  H --> I[Parse and validate manifest<br/>reject version newer than 2]
  I --> J{Key path}
  J --> K[wrappedDataKey:<br/>derive KEK, unwrap data key]
  J --> L[Direct PBKDF2<br/>with manifest salt]
  K --> M[Decrypt and validate every record]
  L --> M
  M --> N[Re-encrypt under current vault key]
  N --> O[One atomic Dexie transaction<br/>profiles + applications]
  O --> P[Existing records kept; ids remapped]
  I --> Q[InvalidBackupError /<br/>IncompatibleSchemaError]
  M --> R[WrongPassphraseError /<br/>CorruptedDataError - nothing written]
```

v1 profile-only backups remain restorable. Documents are metadata-only in the
backup path. The backup passphrase is currently only checked for being
non-empty, and `restoreBackup` uses the manifest salt but the default PBKDF2
iteration count (see `docs/SECURITY.md`).

## 9. SMS Companion communication

```mermaid
flowchart LR
  subgraph Extension
    UI[SMS Sync page]
    SW[Service worker]
    V[(Encrypted vault)]
  end
  subgraph Windows host process
    NM[Native Messaging host<br/>fixed command allowlist]
    GW[Local SMS gateway<br/>127.0.0.1:8787, LAN only by toggle]
  end
  subgraph Phone
    AND[Android companion<br/>foreground service]
  end
  CARRIER[Carrier SMS network]

  UI -->|chrome.runtime.connectNative| NM
  NM -->|spawn + control token over stdin| GW
  AND -->|pair once: 256-bit token<br/>then device bearer token| GW
  GW -->|queued SMS job| AND
  AND -->|SmsManager send| CARRIER
  CARRIER -->|reply SMS| AND
  AND -->|forward from allowed sender| GW
  GW -->|in-memory messages, 15 min / 50 cap| UI
  UI -->|save parsed reply| SW
  SW <--> V
```

Trust assumptions: the native host is registered for the exact extension
origin; the extension can only issue allowlisted commands; the gateway control
token stays in the host process memory and is passed to the gateway over a
stdin pipe; the phone authenticates with a per-device bearer token whose SHA-256
hash is stored on disk; the gateway speaks HTTP because the phone cannot trust a
self-signed certificate, so it must only be used on a trusted network. SMS
bodies are in-memory only. Windows is the only implemented host platform.

## 10. Regional adapter: Teletalk

`adapters/registry.ts` maps domains (exact, then suffix) and registers exactly
one adapter: `TeletalkAdapter` v1.1.0 for `teletalk.gov.bd`,
`www.teletalk.gov.bd` and `teletalk.com.bd`. Its `enhanceMatchCandidate`
resolves the descriptor's real form name through `TELETALK_EXACT_FIELD_MAP`
(including indexed `job[n][…]` rows), maps Yes/No select gates
(`nid`, `breg`, `passport`) to boolean gate fields, and
`normalizeFillValue` maps GPA/CGPA to the scale of the result-type select.
`injectFillValue` exists for the adapter contract but is not called by the
writer. Live NDR Assistant Programmer verification: 76 filled, 3 skipped,
0 failed, no submission.

## 11. Permissions

| Permission | Why |
|---|---|
| `storage` | Preferences, session lock timers. |
| `activeTab` | User-gesture access to the current tab. |
| `scripting` | Programmatic content-script injection. |
| `sidePanel` | Side panel surface. |
| `alarms` | Auto-Lock timer. |
| `nativeMessaging` | Optional SMS Sync through the Companion host. |
| `host_permissions: []` | No broad access by default. |
| optional `http://*/*`, `https://*/*`, `file:///*` | Requested at Autofill click; `file://` also needs Chrome's "Allow access to file URLs". |

No `<all_urls>`, debugger, or declarative content scripts. The content script is
injected on demand from the separately built `dist/assets/content.js`.

## 12. Build and dependencies

- `npm run build` = `tsc` + `vite build` (CRXJS app build) +
  `vite build --config vite.content.config.ts` (IIFE content script). CRXJS only
  emits manifest-referenced entries, hence the second build.
- Runtime stack: TypeScript 5.7, React 19, Dexie 4, Vite 6, CRXJS beta 28,
  WebCrypto only. Styling is hand-written inline CSS in each `index.html`
  (Forest Green tokens); there is no Tailwind/PostCSS pipeline.
- Vendored local runtimes: PDF.js, Tesseract.js + wasm + eng/ben data, and
  qrcode under `public/vendor/`, loaded on demand.
- Dev dependencies: Vitest 2 (happy-dom), Playwright 1.66, happy-dom,
  `@types/chrome/node/react`, `vite-tsconfig-paths`.
