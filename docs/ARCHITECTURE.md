# AbedonFill — Technical Architecture

**Status:** Proposed · **Version:** 0.1 · **Date:** 2026-12-12
**Companion documents:** `docs/PRD.md` (requirements — source of truth), `docs/REFERENCE_IMPLEMENTATION_MAP.md` (external references).

This document describes the *proposed* technical architecture: components, module boundaries, data flow, local-first storage, encryption, and security boundaries. It is a design proposal to be validated during implementation; where a decision is not yet settled it is marked **Open** and listed in §12.

---

## 1. Architectural Principles

1. **Local-first is the default.** Every core feature works with no account, no server, and no network. Cloud is an optional adapter, never a prerequisite.
2. **Least privilege.** Minimum host permissions, optional origins, no `<all_urls>`, no debugger permission, no remote code.
3. **The vault is the trust boundary.** Encryption, key handling, and validation live in one trusted module. Nothing else performs cryptography.
4. **Never auto-submit, never silently inject.** Every fill is user-triggered and previewed first.
5. **The content script is a dumb, constrained actuator.** It inspects forms and writes values. It holds no key, no vault, and no profile.
6. **MV3 reality is assumed.** The service worker terminates; no in-memory state may be relied upon across restarts.
7. **Canonical data, portal-specific mapping.** The profile schema is portal-agnostic; only adapters know about specific sites.
8. **Modular, but complexity stays inside.** The architecture is extensible for maintainers and invisible to users.

---

## 2. System Context

```
┌───────────────────────────────────────────────────────────────────┐
│                           Chrome (MV3)                            │
│                                                                   │
│  ┌───────────┐  ┌──────────────┐  ┌───────────────────────────┐  │
│  │  Popup    │  │ Options /    │  │  Background Service Worker │  │
│  │           │  │ Side Panel   │  │  (ephemeral)              │  │
│  └─────┬─────┘  └──────┬───────┘  └───────────┬───────────────┘  │
│        │               │                      │                  │
│        └───────────────┴──────────┬───────────┘                  │
│                                   │  messages (validated)        │
│                          ┌────────▼─────────┐                    │
│                          │  Trusted Context │                    │
│                          │  ┌────────────┐  │                    │
│                          │  │ Core Vault │  │                    │
│                          │  │  crypto    │  │                    │
│                          │  │  database  │  │                    │
│                          │  │  repos     │  │                    │
│                          │  │  backup    │  │                    │
│                          │  │  sync      │  │                    │
│                          │  └────────────┘  │                    │
│                          │  ┌────────────┐  │                    │
│                          │  │  Autofill  │  │                    │
│                          │  │  detect    │  │                    │
│                          │  │  match     │  │                    │
│                          │  │  adapters  │  │                    │
│                          │  └────────────┘  │                    │
│                          │  ┌────────────┐  │                    │
│                          │  │ Providers  │  │                    │
│                          │  │ (optional) │  │                    │
│                          │  └────────────┘  │                    │
│                          └────────┬─────────┘                    │
│                                   │ ▲                             │
│                     (values only)  │ │ (descriptors only)        │
│                          ┌────────▼─┴──────────┐                │
│                          │  Content Script     │                │
│                          │  (isolated world)   │                │
│                          └────────┬────────────┘                │
└───────────────────────────────────┼────────────────────────────┘
                                    ▼
                            ┌───────────────┐
                            │  Job Portal   │  ← untrusted DOM
                            │  (any site)   │
                            └───────────────┘
```

**Trust levels**

| Level | Components | Can access |
|---|---|---|
| Trusted | Service worker, options, side panel, popup, core modules | Vault key, plaintext profile, encrypted records |
| Semi-trusted | Content script | Form descriptors (labels, types, geometry); the specific field values approved for one fill operation, briefly |
| Untrusted | Job portal DOM, injected scripts, remote data | Nothing |
| Never | Anything | Master key, Vault Key, full vault snapshot, any credential |

---

## 3. Component Responsibilities

| Component | Responsibility | Explicitly must not |
|---|---|---|
| **Popup** | Quick status, profile selection, the Autofill action, vault lock state | Edit full profile data; hold decrypted data longer than the open session |
| **Options page** | Full profile, education, experience, skills, documents, backup, settings, privacy | Request unnecessary host permissions |
| **Side panel** | Same management surface, persistent next to the job form | Become a second, divergent management UI (must reuse the same views as Options) |
| **Background service worker** | Event routing, message validation, tab/domain state, coordinating trusted-context work | Hold persistent memory, assume longevity, run crypto directly when a UI context can |
| **Content script** | Inspect the form, report field descriptors, write user-approved values | Receive a key, receive the full vault, auto-submit, or persist data |
| **Core vault** | Encryption, key derivation, key lifecycle, repositories, validation, migrations | Send secrets to content scripts |
| **Autofill engine** | Field detection, alias matching, confidence scoring, mapping, fill orchestration | Decide to fill without user confirmation; fill password/CAPTCHA/OTP fields |
| **Site adapters** | Portal-specific DOM, dependent dropdowns, repeated sections, custom widgets | Contain personal data; request host permissions not declared in the manifest |
| **Provider adapters** | Optional cloud sync/backup | Hold provider secrets or root credentials |
| **Shared UI / design system** | Tokens, form controls, dialogs, toasts, empty states, a11y primitives | Require domain knowledge from the user |

---

## 4. Module Layout

Aligned with the PRD §11.2 proposal. Directories are added as features land — not all created up front.

```
src/
├── background/
│   ├── service-worker.ts        # entry: event listeners, message router
│   └── message-router.ts        # typed dispatch, sender/origin validation
│
├── content/
│   ├── content-script.ts        # entry
│   ├── inspector.ts             # DOM → FieldDescriptor[]
│   └── writer.ts                # FieldDescriptor ← value; native-event-compatible set
│
├── core/
│   ├── crypto/
│   │   ├── kdf.ts               # Argon2id: derive wrapping key
│   │   ├── aead.ts              # AES-256-GCM encrypt/decrypt (unique nonce per op)
│   │   ├── vault-key.ts         # random Vault Key generation, wrap/unwrap
│   │   ├── keyring.ts           # key versions, rotation, selection
│   │   └── random.ts            # CSPRNG wrapper (no Math.random anywhere)
│   ├── vault/
│   │   ├── session.ts           # unlock/lock, in-memory key lifetime
│   │   ├── canonical-schema.ts  # canonical profile data model
│   │   └── vault-metadata.ts    # key version, KDF params+salt, schema version
│   ├── database/
│   │   ├── db.ts                # Dexie schema definition
│   │   └── migrations.ts        # versioned, backup-recommended migration
│   ├── repositories/
│   │   ├── profiles.ts
│   │   ├── education.ts
│   │   ├── experience.ts
│   │   ├── skills.ts
│   │   ├── documents.ts
│   │   ├── custom-fields.ts
│   │   └── applications.ts
│   ├── backup/
│   │   ├── export.ts            # encrypted backup file
│   │   └── restore.ts           # validate → preview → conflict policy → apply
│   ├── sync/                    # provider-agnostic sync contracts
│   │   └── contracts.ts
│   └── validation/
│       └── schemas.ts           # Zod schemas (profile, records, messages)
│
├── autofill/
│   ├── detection/
│   │   ├── controls.ts          # input/textarea/select/radio/checkbox/file
│   │   ├── label-resolution.ts  # label, aria-label, placeholder, nearby text
│   │   └── groups.ts            # field grouping heuristics
│   ├── matching/
│   │   ├── alias-dictionary.ts  # versioned bilingual (Bangla/English) aliases
│   │   ├── matcher.ts           # candidate generation
│   │   └── confidence.ts        # scoring + thresholds
│   ├── engine/
│   │   ├── fill-plan.ts         # build the reviewed fill plan
│   │   └── fill-runner.ts       # execute an approved plan
│   └── adapters/
│       ├── adapter.ts           # adapter interface + support status
│       ├── registry.ts          # domain → adapter resolution
│       └── teletalk/            # first Bangladesh adapter
│
├── providers/
│   ├── provider.ts              # VaultRepository / EncryptedFileStore contracts
│   └── supabase/                # optional, user-owned project
│
├── design-system/               # tokens, primitives, a11y helpers
├── shared/
│   ├── messaging.ts             # typed message contracts
│   ├── i18n.ts                  # bn/en message catalogs
│   └── result.ts                # Result<T> error type (no throwing across boundaries)
└── popup/  options/  sidepanel/
```

**Layering rules**

- `content/` never imports from `core/crypto` or `core/vault`.
- `providers/` never imports from `autofill/`.
- `autofill/` reads canonical profile data through the vault's read API; it never touches the database directly.
- `core/` never imports UI code.
- `shared/` contains no domain logic.

---

## 5. Data Model

### 5.1 Canonical profile (plaintext, in memory only)

```ts
type Profile = {
  id: string;
  label: string;                       // user-facing name, e.g. "Government"
  createdAt: number;
  updatedAt: number;
  personal: {
    fullName?: string;
    nameBn?: string;
    nameEn?: string;
    dateOfBirth?: string;              // ISO date
    gender?: string;
    nationality?: string;
    email?: string;
    mobile?: string;
    alternatePhone?: string;
  };
  identity: {
    nid?: string;
    passport?: string;
    birthRegistration?: string;
  };
  address: {
    present?: Address;
    permanent?: Address;
  };
  family: FamilyRecord[];
  education: EducationRecord[];
  experience: ExperienceRecord[];
  skills: SkillRecord[];
  customFields: CustomField[];
  documentRefs: string[];             // document record ids
};

type Address = {
  line1?: string; line2?: string;
  division?: string; district?: string; upazila?: string;
  postcode?: string; country?: string;
};

type EducationRecord = {
  id: string; exam?: string; institution?: string;
  boardOrUniversity?: string; department?: string;
  result?: string; year?: string; roll?: string; registration?: string;
};

type ExperienceRecord = {
  id: string; organization?: string; title?: string;
  from?: string; to?: string; responsibilities?: string; reference?: string;
};

type SkillRecord = { id: string; name: string; category?: 'technical' | 'language' | 'certification' | 'other' };
type CustomField = { id: string; label: string; value: string; sensitivity?: Sensitivity };
type FamilyRecord = { id: string; relation: string; name?: string; occupation?: string; details?: string };

type Sensitivity = 'normal' | 'sensitive' | 'high';
```

Each field may carry `source` and `updatedAt`. Sensitive fields are masked in the UI by default.

### 5.2 Persisted (encrypted) records

Every sensitive entity is stored as an encrypted envelope. Only a minimal, non-sensitive record index is stored in plaintext so the UI can list profiles and record counts without unlocking.

```ts
type EncryptedRecord = {
  id: string;
  recordType: 'profile' | 'education' | 'experience' | 'skill'
             | 'document' | 'customField' | 'family' | 'application';
  profileId: string;
  ciphertext: ArrayBuffer;   // AES-256-GCM
  nonce: Uint8Array;         // unique per encryption operation
  keyVersion: number;
  schemaVersion: number;
  createdAt: number;
  updatedAt: number;
};

type VaultMetadata = {
  vaultId: string;
  schemaVersion: number;
  keyVersion: number;
  kdf: { algorithm: 'argon2id'; version: string; salt: Uint8Array; memoryKib: number; iterations: number; parallelism: number };
  wrappedVaultKey: ArrayBuffer;
  wrapNonce: Uint8Array;
  createdAt: number;
  updatedAt: number;
};
```

**Plaintext in the database is limited to:** the vault metadata (which contains no user profile data — only KDF parameters, salt, and a wrapped key), a record index (ids, types, timestamps, profileId), and non-sensitive preferences stored via `chrome.storage` (language, theme, UI flags, last selected profile).

### 5.3 Documents

File bytes are encrypted before being written to IndexedDB. The stored blob record holds ciphertext, nonce, key version, and a minimal metadata block (name, MIME type, size, upload date, optional description) — with the sensitive parts of the metadata encrypted too where they reveal content.

### 5.4 Repository interfaces

```ts
interface VaultRepository {
  saveEncryptedRecord(record: EncryptedRecord): Promise<void>;
  getEncryptedRecord(id: string): Promise<EncryptedRecord | null>;
  listEncryptedRecords(query?: RecordQuery): Promise<EncryptedRecord[]>;
  deleteEncryptedRecord(id: string): Promise<void>;
}

interface EncryptedFileStore {
  put(file: EncryptedFile): Promise<FileReference>;
  get(reference: FileReference): Promise<EncryptedFile>;
  remove(reference: FileReference): Promise<void>;
}
```

Two interfaces, not one: relational record storage and blob storage have genuinely different capabilities. A provider adapter that supports one but not the other must say so rather than emulate it incorrectly.

---

## 6. Encryption and Key Management

### 6.1 Key hierarchy

```
Master Passphrase (user-held, never stored)
        │
        │  Argon2id(vault salt, memory/iterations/parallelism from vault metadata)
        ▼
Wrapping Key (derived, in memory while unlocked)
        │  AES-256-GCM wrap
        ▼
Vault Key (random 256-bit, wraps every record)
        │
        ├── encrypt/decrypt each VaultRecord
        └── encrypt/decrypt each document blob
```

**Rules**
- The Master Passphrase is **never** stored. The Vault Key is stored only in wrapped form.
- The passphrase is **never** used directly as an AES key.
- The Supabase Auth password (if a cloud provider is used) is a **separate** secret from the Master Passphrase.
- A short PIN may unlock the *UI* (a convenience gate) but may **not** derive the wrapping key. A weak PIN may only unlock a locally stored, hardware-backed or OS-protected wrapper around an already-strong Vault Key — and if the platform cannot provide that guarantee, the PIN path is disabled and only a passphrase is offered.

### 6.2 Record encryption

- AES-256-GCM via the Web Crypto API.
- A fresh 96-bit nonce from `crypto.getRandomValues` for **every** encryption operation. Nonce reuse under a given key is forbidden — a per-key encryption counter plus random nonce derivation is used to make reuse structurally impossible, not merely unlikely.
- Additional authenticated data (AAD) binds each ciphertext to its `recordType`, `profileId`, and `keyVersion`, preventing ciphertext substitution across records.
- Ciphertext is stored with its nonce and key version; the key version selects the decryption key.

### 6.3 Key lifecycle

| Event | Behaviour |
|---|---|
| Vault creation | Random Vault Key generated; wrapped with an Argon2id-derived wrapping key; KDF params + salt stored in vault metadata |
| Unlock | Derive wrapping key → unwrap Vault Key → hold in memory for the session |
| Lock / session end | Vault Key and derived keys are overwritten and dropped; the session is closed |
| Rotation | New key version generated and records re-wrapped or re-encrypted; old versions retained until migration completes; backup format stays restorable |
| Backup | The backup contains the wrapped Vault Key plus the same KDF parameters, so restore needs only the passphrase |
| Passphrase change | Re-derive the wrapping key with a new salt and re-wrap the same Vault Key; no bulk re-encryption required |

### 6.4 Recovery

Losing the Master Passphrase with no recovery key and no backup means the data cannot be recovered. This is stated in plain Bangla during onboarding, and a recovery key option is offered at vault creation.

### 6.5 KDF parameters

Argon2id parameters (memory, iterations, parallelism) are stored per vault so they can be tuned later without invalidating existing vaults, and so a restore can reproduce the exact derivation. The chosen implementation is audited and pinned; the exact library choice is **Open** (§12).

---

## 7. Local-first Storage

### 7.1 Modes

| Mode | Status | Mechanism |
|---|---|---|
| Local-only | **Default** | Encrypted records and documents in IndexedDB via Dexie |
| Encrypted manual backup | Available from MVP | Portable encrypted backup file for export/restore and device migration |
| User-owned cloud | Optional, later | BYOS provider adapter (Supabase first) — encrypted payload only |

### 7.2 Storage engine

Dexie over IndexedDB. IndexedDB is the only viable local store for structured records plus encrypted blobs, and it keeps everything inside the browser profile — no extension-level file permission needed.

Considerations:
- **Quota.** Local storage is bounded by the browser's quota. The UI surfaces a storage estimate and warns before a save would exceed it; no file is silently truncated.
- **Durability.** `chrome.storage.local` is *not* used for sensitive data. It holds only non-sensitive preferences and feature flags.
- **Persistence.** Records are written to IndexedDB; browser restart must not lose data.
- **Idempotency.** Operations are written to be idempotent where applicable, since the MV3 worker can be terminated mid-flight.

### 7.3 Migrations

Schema versions are explicit (`schemaVersion` on every record, plus the vault-level version). Before a migration runs, the UI recommends a backup. Migrations must be forward-only, reversible-in-effect (a backup is always possible), and tested against fixtures from every prior version.

### 7.4 Optional cloud (BYOS) design

- The user brings their own project. The extension never operates a central server.
- **Only ciphertext crosses the network.** Encryption happens client-side before upload.
- The provider's Publishable Key may live in the extension; it is not a secret. **Service-role keys, DB passwords, and root storage credentials are never stored in the extension** (PRD §9.3).
- Every table row is keyed to the authenticated user and protected by strict RLS (`auth.uid() = user_id`). `USING(true)`/`WITH CHECK(true)` is prohibited.
- Provider abstraction sits behind `sync/contracts.ts` so a provider can be replaced without touching the core.
- Quota exhaustion, provider outage, or a changed free tier pauses sync and leaves the local vault fully functional.
- **Open:** the credential model for a non-Supabase object store (e.g. R2/S3) — scoped token vs. user-owned Worker vs. short-lived presigned URLs. Not required for the MVP.

---

## 8. Autofill Engine

### 8.1 Pipeline

```
Page DOM
   │
   ▼
[1] Inspect ──────────► FieldDescriptor[]  (no user data)
   │                       label, type, name, id, placeholder,
   │                       aria-label, nearby text, group, geometry
   ▼
[2] Match ────────────► Candidate[]         (canonical profile → candidates)
   │                       canonical field, value, confidence, source
   ▼
[3] Plan ─────────────► FillPlan            (preview model)
   │                       confirmed / needs-review / skipped + reason
   ▼
[4] User review ──────► Approved FillPlan   (trusted UI only)
   │
   ▼
[5] Execute ──────────► Values written to the page
```

### 8.2 Stage 1 — Inspection

Recognize `input`, `textarea`, `select`, `radio`, `checkbox`, and `file`. Build descriptors from: associated `<label>`, `aria-label`, `aria-labelledby`, `name`, `id`, `placeholder`, `title`, nearby text, and structural grouping (fieldset/legend, repeated row containers).

Cross-origin iframes and closed shadow roots are **not** reachable by a content script; this limitation is surfaced to the user rather than worked around. Open shadow roots and same-origin iframes may be traversed where necessary, and only where necessary.

### 8.3 Stage 2 — Matching

- A **versioned** bilingual alias dictionary maps normalized label text → canonical field.
- Normalization: Unicode NFC, case folding, whitespace collapse, and Bengali/English punctuation handling.
- When several fields match the same alias, the engine does not force a value — it marks them ambiguous and asks for user review.
- Unknown fields are never guessed. NID, date of birth, and other sensitive fields are never placed on a field whose mapping is below the confidence threshold.

### 8.4 Stage 3 — Confidence and the review plan

Confidence is derived from the strength of the label signal, the field type, and the agreement between candidate signals. The plan classifies each detected field as:

| Class | Meaning | Behaviour |
|---|---|---|
| Confirmed | High-confidence match | Preselected; still visible in the preview |
| Needs review | Ambiguous, low confidence, or sensitive | Not filled unless the user explicitly selects it |
| Skipped | Unsupported, password, CAPTCHA/OTP/payment/login challenge, or an unknown field | Never filled |

**Hard skips:** password fields, CAPTCHA/OTP inputs, payment fields, and login/identity-verification challenges are excluded from the fill set by construction, before confidence is even considered.

### 8.5 Stage 4 — Execution

- Only the values in the approved plan are transmitted to the content script — one fill operation, minimal fields, ephemeral.
- Values are written using native `input`/`change` events so framework state (React/Vue/Angular) stays consistent. Adapters may dispatch framework-specific events where a site requires it.
- No submit button, link, or form `submit` is ever invoked, clicked, or dispatched.
- After the fill, a summary reports fields filled, fields needing review, and fields unsupported.

### 8.6 Site adapters

```ts
type AdapterSupportStatus = 'experimental' | 'supported' | 'needs-update';

interface SiteAdapter {
  id: string;
  version: string;
  domains: string[];              // must be declared in the manifest
  supportStatus: AdapterSupportStatus;
  detect(ctx: PageContext): boolean;
  extract(ctx: PageContext): FieldDescriptor[];   // may override generic detection
  plan(ctx: PageContext, profile: Profile): FillPlan;
  apply?(ctx: PageContext, plan: FillPlan): void; // custom widget interaction
}
```

Adapter rules:
- **No personal data in adapters.** All values come from the canonical profile.
- Adapters declare their domains; the manifest's `host_permissions`/`optional_host_permissions` must match, and no permission is requested for an adapter that is not in use.
- Portal-specific mapping is verified against sanitized DOM fixtures.
- The support status (`experimental` / `supported` / `needs-update`) is visible in the UI and published in `SUPPORTED-SITES.md` with a tested date and known limitations.
- Adapters are versioned; a DOM change bumps the adapter version and its fixture test.

---

## 9. Security Boundaries and Controls

### 9.1 Permission model

| Permission | Use | Alternative considered |
|---|---|---|
| `storage` | Non-sensitive preferences, feature flags | — |
| `unlimitedStorage` | **Avoid.** Encrypted blobs may need it; request only if a storage estimate shows the quota is insufficient | Chrome quota + backup guidance |
| `activeTab` | Default access to the page the user is on | — |
| `optional_host_permissions` | Per-site access granted by the user when they enable a portal adapter | `<all_urls>` — rejected |
| `scripting` | Programmatic injection where a static content script is insufficient | Static content script at `document_start` where possible |
| `downloads` | Writing an encrypted backup file | `chrome.downloads` vs. a Blob link — decide at implementation |
| Debugger | **Never** | — |
| `<all_urls>` | **Never** | — |

### 9.2 Message security

Every message crossing a boundary is validated:
- The sender's tab id and URL/origin are checked against the expected context.
- The message `type` is checked against a closed set of known message types.
- Payloads are schema-validated (Zod) before use.
- Unknown or malformed messages are dropped and logged without payload content.
- The content script cannot request a key, the vault snapshot, or an arbitrary read of records. The message contract exposes only: *inspect this page*, *fill these approved fields*, *describe the current tab*.

### 9.3 Content script containment

- Runs in the isolated world by default.
- Receives only the specific values needed for one approved fill.
- Does not persist anything across navigations; state is discarded on page unload.
- Never receives the Vault Key, the wrapping key, or a whole profile.

### 9.4 DOM as untrusted input

- All descriptor text (labels, names, placeholders) is treated as untrusted data: it is escaped on render and never interpolated as HTML.
- Alias matching operates on normalized text with no regex backtracking risk from page-controlled input.
- Field values are set via property assignment plus trusted events — never via `innerHTML` or `eval`.
- Remote code is never loaded or executed; all dependencies are bundled at build time (MV3 requirement and supply-chain control).
- The MV3 CSP is respected; no inline scripts, no `eval`, no `new Function`.

### 9.5 Logging and telemetry

- No telemetry, no analytics, no crash reporting by default.
- A central logging sink is prohibited. Logs are written to a local, size-bounded buffer surfaced only in a developer view, and never include field values, keys, or profile content.
- No sensitive value may reach `console.log`, error reports, or diagnostics.

### 9.6 Supply chain

- Dependencies are pinned to exact versions.
- An automated dependency audit runs on the build/CI path; a high-severity advisory blocks release.
- Every dependency's license is audited and recorded in `THIRD-PARTY-NOTICES`.
- Releases are reproducible where practical, and artifacts are signed with a documented release process.
- `SECURITY.md` defines responsible disclosure.

### 9.7 Threat coverage

| Threat | Architectural control |
|---|---|
| Device in someone else's hands | Vault lock; strong key derivation; encrypted-at-rest records; auto-lock |
| Malicious website | Isolated-world content script; minimal data transfer; origin shown before fill; user review required |
| Compromised extension update | Reviewable source; dependency audit; pinned versions; reproducible/signed release process |
| Cloud account compromise | Client-side E2EE before upload; strict RLS; no service-role key; MFA where the provider supports it |
| Master passphrase lost | Recovery key guidance and encrypted backup; clear onboarding warning |
| Provider outage or quota end | Local-first mode; provider abstraction; export/restore |
| Dependency vulnerability | Pinned versions, audit gate, minimal dependency count |
| Wrong field mapping | Confidence thresholds, mandatory preview, sensitive/ambiguous fields require explicit selection, never auto-submit |

---

## 10. Data Flow: Autofill (end to end)

1. The user opens a job application page and clicks the extension icon (or opens the side panel).
2. The popup queries the background worker for the current tab's URL/domain. The worker checks the adapter registry and returns a support status (`supported` / `generic` / `unsupported`) and the display origin. **The domain is shown to the user before any data moves.**
3. The user presses "Fill the form" and selects a profile. The vault is unlocked (or the user is prompted to unlock).
4. The UI sends a *inspect* message to the content script for that tab.
5. The content script returns `FieldDescriptor[]` — labels, types, structure. **No user data is involved in this step.**
6. The autofill engine loads the canonical profile from the vault, normalizes labels, matches against the alias dictionary, and produces candidates with confidence.
7. The engine builds a `FillPlan`: confirmed, needs-review, and skipped fields with reasons.
8. The UI renders the preview: field label, proposed value (masked for sensitive fields), and the review state. The user corrects, deselects, or confirms.
9. On "Place information", the core layer extracts only the approved values, encrypts nothing further (they are already plaintext in the trusted context) and sends exactly those values to the content script.
10. The content script writes values with native events (or via the adapter's custom interaction), never touching submit.
11. The content script returns a result summary; the UI shows filled / needs-review / unsupported counts.
12. The user reviews the portal page and submits manually.

**Sensitive-data exposure in this flow:** values exist in plaintext only in the trusted context and, momentarily, in the content script's scope for one fill operation.

---

## 11. Reliability and Performance

| Concern | Approach |
|---|---|
| Service worker termination | No state is held in worker memory across events; the vault session and UI state are recoverable from storage/metadata |
| Idempotency | Writes are keyed by record id and are safe to retry |
| Transactionality | A record write plus its index update is performed as one IndexedDB transaction |
| Startup cost | The popup loads only what it needs; the vault is opened lazily on first use |
| Large vaults | The record index is plaintext and queryable so lists render without decrypting everything; decryption happens per opened record |
| Document size | Encrypted blobs are chunked where needed; quota is estimated before writing |
| Low-end devices | Content script work is minimal; no heavy framework in the content script; animations are subtle and non-blocking |

---

## 12. Open Decisions (critical, blocking)

Only genuinely critical unresolved items are listed. Everything else is an implementation detail to be settled during the corresponding roadmap phase.

| # | Decision | Why it is critical | Blocks | Needed by |
|---|---|---|---|---|
| D-1 | **Argon2id implementation and parameters.** Which library (WASM vs. native), and what memory/iteration/parallelism defaults with what per-device budget. | Determines vault format compatibility, unlock latency on low-end devices, and whether the KDF parameters can be tuned later. A wrong choice here is a format migration. | `core/crypto/kdf.ts`, backup format | Phase 3 |
| D-2 | **PIN vs. passphrase unlock model.** Whether a short PIN may exist at all, and if so, what OS-level protection wraps it (WebAuthn/PRF, or platform keystore) so a weak PIN never derives the wrapping key. | PRD §5.3 forbids a weak PIN as the master secret. The UX promise of a PIN is incompatible with a purely passphrase-only vault unless a platform primitive carries it. | `core/vault/session.ts`, onboarding UI | Phase 3 |
| D-3 | **Own project license.** MIT vs. Apache-2.0 vs. GPL-family. | Determines which upstream reference code may legally be reused, and constrains the optional BYOS distribution story. | Any code reuse from §7 of the reference map | Phase 0 exit |
| D-4 | **Chrome Web Store vs. GitHub-only distribution, and the one-time developer registration fee.** | The zero-cash constraint conflicts with a Web Store listing; the decision affects packaging, release signing, and the update path users depend on. | Phase 8 packaging, `SECURITY.md`/release process | Phase 0 exit |
| D-5 | **Backup file format and container.** What the encrypted backup actually is (a single container file with a header, a manifest plus encrypted parts, etc.), and how the passphrase is verified without exposing the key. | The format is a long-lived compatibility surface; changing it after users have backups is a breaking change. It also determines whether restore can preview before decrypting everything. | `core/backup/`, `BACKUP-RESTORE.md` | Phase 3 |
| D-6 | **Multi-device conflict policy for the optional BYOS sync.** Versioning model and the user-facing resolution flow. PRD forbids silent last-write-wins, but the resolution UI shape is undefined. | Sync is P2 but the policy must be designed before the connector is built, otherwise data loss is possible. | `core/sync/`, `providers/` | Phase 6 |
| D-7 | **First Bangladesh portal set and adapter scope.** Which portals enter Phase 5, and the sanitized-fixture capture process and legal basis for it. | Determines the Phase 5 fixture work and the accuracy target for FR-012/FR-013. | `autofill/adapters/`, `SUPPORTED-SITES.md` | Phase 5 start |

**Not listed as open (settled by the PRD):** local-first default, no mandatory paid service, no auto-submit, least privilege, AES-256-GCM with Argon2id wrapping, strict RLS for any cloud provider, user-reviewed autofill, Bangladesh-first scope, GitHub-first open-source release.

---

## 13. Testing Strategy Tied to Architecture

| Layer | Targets |
|---|---|
| Unit | `core/crypto` (nonce uniqueness, tamper detection, wrong-passphrase failure, key rotation), `core/validation`, `autofill/matching` (normalization, alias hits, ambiguity, confidence thresholds), `autofill/adapters` (fixture-driven mapping) |
| Integration | Dexie repositories, encrypt→persist→read→decrypt round trip, document vault, backup export/restore, migration from each prior schema version |
| Extension | Message router sender/origin/type validation, permission flows, popup↔worker↔content lifecycle, worker-termination recovery |
| E2E | Representative local test pages: standard inputs, select/radio/checkbox, repeated rows, dependent dropdowns, custom date widget, file input |
| Security | Nonce uniqueness across many operations, wrong passphrase, tampered ciphertext, forged message sender, permission minimization, no sensitive value in logs |
| Accessibility | Keyboard-only operation, screen-reader labels, contrast, zoom and text scaling |
| Performance | Large profile with many documents, slow device, low-memory conditions, popup cold-start time |

**Test data:** synthetic only. No real NID, passport, phone number, address, or applicant document may appear in tests, fixtures, or screenshots (PRD §17.3).

---

## 14. Documentation Deliverables

Per PRD §20.2, to be produced alongside the implementation:

`README.md` · `REQUIREMENTS.md` · `SECURITY.md` · `PRIVACY.md` · `BACKUP-RESTORE.md` · `SUPPORTED-SITES.md` · `CONTRIBUTING.md` · `LICENSE` · `THIRD-PARTY-NOTICES`

`docs/PRD.md`, `docs/ARCHITECTURE.md`, and `docs/REFERENCE_IMPLEMENTATION_MAP.md` are the technical source-of-truth set.

---

*Change control: any change to a component boundary, the encryption design, or the permission model requires review of the corresponding requirement in `docs/PRD.md`, the security impact, the cost impact, and the user-experience impact.*
