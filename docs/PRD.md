# AbedonFill — Product Requirements Document

**Version:** 1.0 · **Date:** 2026-12-12
**Status:** Proposed Final Requirements Baseline
**Platform:** Chrome Extension (Manifest V3) · **Licensing/Distribution:** Open-source
**Primary audience:** Bangladesh job seekers; later South Asia and other developing countries.

> **Core philosophy.** The technology may be powerful, but the user experience must be extremely simple. Users must not need to understand the technology — they should give their own information once, easily, and then get help filling forms when needed.

> **Security commitment.** We do not claim "100% secure." We follow risk reduction, data minimization, encryption, least privilege, a secure update process, and transparent disclosure of limitations.

> **Cost policy.** No technology or hosted service exceeding a free tier may make a paid upgrade mandatory. Core local functionality must keep working; cloud-only features pause or disable.

> **Final product principle.** Powerful inside. Simple outside. Private by default. Free to use without mandatory paid services.

---

## 0. Document Control and Reading Guidance

| Item | Detail |
|---|---|
| Purpose | Define the product's goal, users, features, UX principles, architecture, security, technology, workflow, references, and delivery criteria in one place. |
| Primary market | Bangladesh; next South Asia and other developing-country job seekers. |
| Primary platform | Manifest V3 extension for Google Chrome and Chromium-based browsers. |
| Primary distribution | Open-source GitHub repository and release package. Chrome Web Store publishing is optional because Developer Account registration may carry a one-time fee. |
| Main policies | Simple UX, Local-first, privacy-first, no mandatory paid service, user-controlled data. |
| Readers | Product owner, software engineer, UI/UX designer, QA engineer, security reviewer, open-source contributor. |

This document is the basis for implementation. If any feature or technology changes, the relevant requirement, security impact, cost impact, and user-experience impact must be reviewed before deciding.

---

## 1. Product Identity and Purpose

AbedonFill is a simple Chrome extension that safely stores a job seeker's personal and professional information and helps place the needed information into job application forms automatically. The goal is to reduce the toil, errors, time, and application-related mental stress of repeatedly typing the same data.

The product is built specifically for people who are not highly technically proficient. It must not look like a complex HR platform, developer tool, or advanced database manager. Users should be able to create a profile in a few simple steps, pick a profile when needed, fill forms, and verify everything themselves before submitting.

> **Product promise.** Save your information once. Quickly place the required information into application forms. See it yourself and be sure before you submit. Control of your data stays in your hands.

### 1.1 Vision

Build the simplest, most reliable, privacy-first, free-to-use job application autofill assistant for ordinary job seekers in Bangladesh and other developing countries.

### 1.2 Mission

- Reduce the need to type the same personal, educational, and experience data repeatedly.
- Recognize field labels in both Bangla and English and assist on familiar job forms.
- Keep the user's sensitive data encrypted on their own device by default.
- Run the core product with no mandatory subscription, paid API, or project-operated central database.
- Always give the user a review and confirmation step after autofill; never submit an application without permission.

---

## 2. Problem and User Reality

### 2.1 Current Problems

- Every application requires re-entering name, parents' names, date of birth, NID, address, mobile, email, and similar data.
- Educational data such as SSC, HSC, Graduation, Masters, Board, Roll, Registration, GPA/CGPA, and Passing Year must be re-supplied every time.
- The same information is requested on different portals under different labels or formats.
- Bangla and English labels, dropdowns, date formats, and validation rules cause mistakes.
- Multiple CVs, photos, signatures, certificates, and other documents live in separate places, making the correct one hard to find at application time.
- Copying data between forms introduces spelling, number, date, and address errors.
- For ordinary users, cloud accounts, API keys, database setup, encryption keys, and technical configuration are difficult.

### 2.2 Target Users

| User | Need | UX implication |
|---|---|---|
| First-time online applicant | Create a profile easily and fill forms | Step-by-step guidance, examples, few fields at a time |
| Government job applicant | Recurring data across Teletalk/BPSC/various government portals | Bangla-English label mapping, site adapters |
| Bank and financial institution applicant | Education, address, family, employment data | Reusable profile sections |
| Power/Energy and Engineering applicant | Engineering degree, registration, experience, technical fields | Custom fields and structured education/experience |
| Private/Corporate applicant | CV, skills, experience, cover letter details | CV/document selection and ATS support |
| Low technical confidence user | Login, setup, backup are hard to understand | Plain language, few steps, sensible defaults |

### 2.3 Language and Educational Diversity

The interface default language is Bangla, with an English option alongside it. Field names and helper text show familiar Bangla terms with the English word where helpful. Example: "মোবাইল নম্বর (Mobile Number)", "পাসের বছর (Passing Year)".

No user may be treated or designed for as ignorant. Assume instead that users vary in technical experience, reading pace, device, internet, and linguistic fluency. The design must be respectful, clear, and forgiving of mistakes.

---

## 3. Goals, Scope, and Non-goals

### 3.1 Product Goals

- Extremely simple onboarding: help a first-time user create a basic profile quickly.
- Local-first vault: keep user data in the user's own browser profile/device by default.
- Encryption: encrypt sensitive information and documents before they go to local or cloud storage.
- Autofill: recognize form fields on supported websites and place values with the user's approval.
- Bangladesh-first: support local job portals and field patterns first.
- Free core: run core features with no mandatory paid backend, paid API, subscription, or AI API.
- User control: provide data export, encrypted backup, delete, and provider-switching.
- Accessibility: consider keyboard, screen reader, readable typography, and mobile/low-resolution-friendly layouts.

### 3.2 In the MVP

- Bangla/English UI, onboarding, and guided profile setup.
- One primary profile, with support for multiple profiles later.
- Personal details, address, education, experience, skills, and documents.
- Local encrypted vault, lock/unlock, and encrypted export/restore.
- Generic form detection and user-reviewed autofill.
- Selected Bangladesh portal adapters in the first phase — initially Teletalk-style forms; support is only declared after real portal testing.
- Optional, user-controlled application history.

### 3.3 Not in the MVP

- Automatic job search, auto-apply, or auto-submit.
- Bypassing CAPTCHA, OTP, payment, login challenges, or anti-bot protection.
- Paid AI services or cloud AI processing of user data.
- Storing user profiles or documents on the project owner's central server.
- Claiming 100% compatibility with every job portal.
- Mobile app, non-Chromium browsers, or complex team collaboration in the first release.
- Paying application fees on the user's behalf or storing account login passwords.

---

## 4. Users and Primary Use Cases

| ID | Use case | Expected result |
|---|---|---|
| UC-01 | User installs the extension and opens it for the first time | Simple welcome screen and language selection |
| UC-02 | User adds their basic information | Step-by-step profile creation |
| UC-03 | User adds an education record | Multiple education records stored |
| UC-04 | User adds CV, photo, signature, and certificates | Secure document vault |
| UC-05 | User opens a job application form | Extension detects the supported form |
| UC-06 | User presses Autofill | Preview of possible field mappings |
| UC-07 | User corrects an uncertain or wrong mapping | Only approved fields are filled |
| UC-08 | User reviews the form | No auto-submit |
| UC-09 | User takes a backup | Encrypted backup file created |
| UC-10 | User moves data to another device | Encrypted backup restore, or sync via their own cloud provider |

### 4.1 Definition of User Success

A new user can, without reading technical documentation and simply following the guidance, add the information their profile needs; can see an autofill preview on a supported form; can correct a wrong field; and can understand where their data is stored.

---

## 5. UX and Accessibility Principles

### 5.1 Core UX Principle

> **Design rule.** The fewer decisions on screen, the better. When an advanced option is needed, show it later or inside Settings; a first-time user must never be shown every configuration at once.

- **Plain language.** Not "Connect provider" but, for ordinary users, "Connect cloud backup".
- **One primary action.** Each screen has one clearly visible main task.
- **Progressive disclosure.** Advanced settings are hidden by default.
- **Safe defaults.** Local-only by default; cloud sync is optional.
- **Inline guidance.** Small examples under fields, such as "01XXXXXXXXX".
- **Friendly errors.** Not "Invalid input"; explain what is wrong and how to fix it.
- **Autosave with status.** "Saving…", "Saved".
- **Undo/confirmation.** A simple confirmation before delete or overwrite.
- **No jargon.** Terms like API key, RLS, KDF, and nonce do not appear in the ordinary user's UI.
- **Visual consistency.** The same button, field, spacing, icon, and color meaning everywhere.
- **Accessibility.** Target WCAG 2.2 AA; contrast, keyboard focus, labels, screen reader semantics.

### 5.2 Proposed Navigation

| Navigation item | Name in the user's language | Job |
|---|---|---|
| Home | হোম | Profile completion, quick actions, recent activity |
| My Profile | আমার তথ্য | Personal, address, education, experience |
| Documents | আমার ডকুমেন্ট | CV, photo, signature, certificates |
| Autofill | ফর্ম পূরণ | Current tab detection, preview, fill |
| Applications | আবেদনের তালিকা | Optional application history |
| Settings | সেটিংস | Language, lock, backup, storage, privacy |

### 5.3 Onboarding Flow

1. **Welcome.** One sentence explaining what the product does; a "Start" button.
2. **Language.** Bangla by default; English selectable.
3. **Data storage explanation.** "Your data will stay on this device first."
4. **Create profile.** Name, mobile, email — only the essential basic fields first.
5. **Add more later.** Option to add education, address, and documents progressively.
6. **Set vault password/PIN.** Explained in plain language; state the password recovery limitation clearly.
7. **Finish.** Profile ready; guidance to "Open a job form and use Autofill".

> **Important.** A PIN may only serve as a UI unlock convenience; a weak PIN must not be used as the cryptographic master secret. Vault encryption must use a strong passphrase or an appropriate key derivation function.

### 5.4 Form Design

- Few related fields per screen.
- Required and optional fields clearly separated.
- Input masks are assistive only; a valid user format must not be arbitrarily rejected.
- Show examples for fields such as mobile number, date, and NID.
- Accept both Bangla and English text input.
- Save/Cancel actions visible; show save status even with autosave.
- Confirm before delete, with an undo or recycle-bin-like recovery window where possible.

---

## 6. Feature Requirements

### 6.1 Personal Vault

User personal information is stored in an organized profile. Each field may carry a label, value, data type, visibility/sensitivity, source, and update time. Sensitive fields are masked by default.

| Section | Possible fields / content | Priority |
|---|---|---|
| Basic information | Full name, Bangla name, English name, date of birth, gender (optional), nationality | P0 |
| Contact | Mobile, alternate phone, email | P0 |
| Identity | NID, passport, birth registration, as needed | P1 |
| Address | Present and permanent address, division, district, upazila, postcode | P0 |
| Family | Parents' / spouse's name, occupation, required details | P1 |
| Education | Exam, institution, board/university, department, result, year, roll/registration | P0 |
| Experience | Organization, position, duration, responsibilities, reference (optional) | P1 |
| Skills | Technical, language, certification, other skills | P1 |
| Documents | CV, photo, signature, certificate, transcript, other files | P0 |
| Custom fields | New field label and value | P2 |

### 6.2 Profile Management

- The first release makes it easy to create one profile; the data model supports multiple profiles from the start.
- Later releases allow creating, duplicating, renaming, and deleting personal/job-specific profiles (e.g. Government, Private, Engineering).
- Each profile's documents and education records can be marked as separate or shared; the default is profile-scoped to keep UX simple.
- Profile completion percentage is guidance only; users must not be forced to fill unnecessary fields.

### 6.3 Document Manager

- Add CV/Resume, photograph, signature, certificates, transcripts, and other attachments.
- Display file name, type, size, upload date, and optional description.
- Keep multiple CV/document variants, such as General CV, Engineering CV, English CV.
- Place a user-selected document into a form's file input when needed.
- Confirm before replacing or deleting a file.
- File type and size limits are configurable; no file may be silently truncated.
- File contents and sensitive metadata are stored encrypted.

### 6.4 Autofill Interaction

1. On a supported job form page, the user selects "Fill the form" from the extension icon or side panel.
2. The extension analyzes the current page's supported fields and form structure.
3. Fields whose mapping is uncertain are shown as "needs verification".
4. The user selects which Profile to use.
5. The preview shows the field and the proposed value; sensitive values may be masked.
6. When the user presses "Place the selected information", the approved fields are filled.
7. No Submit button on the form is ever pressed automatically.
8. The user can manually edit any filled field.

### 6.5 Application Manager (Later Phase)

Optionally, the user can keep a history of their own applications: organization, post title, circular URL, application date, deadline, status, payment status note, CV used, and personal notes. No payment processing and no portal credential storage.

---

## 7. Autofill Engine and Portal Support

### 7.1 Generic Autofill

The generic engine first detects standard HTML form controls: input, textarea, select, radio, checkbox, and file input. It builds candidate mappings using labels, name, id, placeholder, aria-label, nearby text, field grouping, and known aliases.

### 7.2 Bangla-English Alias Mapping

| Canonical field | Possible labels/aliases |
|---|---|
| full_name | নাম, প্রার্থীর নাম, Applicant Name, Full Name, Name |
| father_name | পিতার নাম, Father Name, Father's Name |
| mother_name | মাতার নাম, Mother Name, Mother's Name |
| mobile | মোবাইল, ফোন নম্বর, Mobile No, Contact Number |
| email | ইমেইল, Email Address, E-mail |
| date_of_birth | জন্মতারিখ, Date of Birth, DOB |
| nid | জাতীয় পরিচয়পত্র, NID, National ID |
| present_address | বর্তমান ঠিকানা, Present Address, Current Address |
| permanent_address | স্থায়ী ঠিকানা, Permanent Address |
| ssc_result | এসএসসি ফলাফল, SSC GPA, Secondary Result |
| passing_year | পাসের বছর, Passing Year, Year of Passing |
| institution | প্রতিষ্ঠানের নাম, Institution, School/College/University |

The alias dictionary is versioned and testable. When multiple fields match the same alias, the engine must not force a value; it must ask for user review.

### 7.3 Site-specific Adapters

A generic matcher cannot understand every portal's dynamic behavior, so an adapter architecture exists. Each adapter handles one specific portal or ATS: DOM pattern, dependent dropdowns, repeated sections, custom date widgets, and file upload behavior.

- Each adapter has a supported domain list; unnecessary host permissions must not be requested.
- When a portal's DOM changes, the adapter version and compatibility test must be updated.
- Adapters must not contain hard-coded personal data; data comes from the canonical profile.
- Portal-specific field mapping config must be verified with test fixtures.
- Adapter support status is explicit: Experimental, Supported, Needs update.

### 7.4 Dynamic Forms and Complex Controls

- **Dependent dropdown.** After the parent value is chosen, wait for the child options to load.
- **Repeated education/experience sections.** Add rows to match the user's record count; not a destructive action.
- **Custom date picker.** Site-adapter-specific safe interaction; do not assume native browser events.
- **Radio/checkbox.** Normalize option text/value for exact match; the user selects when ambiguous.
- **File upload.** Attach only the user-selected vault file to the file input; respect browser security restrictions.
- **Shadow DOM/iframe.** Only where valid and necessary; state permission and technical limits for cross-origin iframes explicitly.

### 7.5 Autofill Safety

- No form is ever auto-submitted.
- No bypassing of CAPTCHA, OTP, payment, login, or identity verification challenges.
- Password fields are not filled by default.
- No guessing values for unknown fields — NID, date of birth, or other sensitive values must never be placed speculatively.
- Every fill operation is user-triggered; no silent sensitive data injection on page load.
- Show the domain and form context before placing data on the page.
- Sensitive values are sent to the content script as briefly and as little as possible.

---

## 8. Data Model and Personal Vault

### 8.1 Canonical Data Model

Profile data is not portal-specific; it lives in a normalized canonical schema. The autofill engine transforms this canonical data into field mappings for different portals, so supporting a new portal does not require changing the data structure.

| Entity | Purpose | Key relationships |
|---|---|---|
| Profile | One of the user's profiles | Has many ProfileRecord, Document, and Application |
| PersonalDetails | Personal/identity information | Belongs to Profile |
| Address | Present/permanent address | Belongs to Profile |
| EducationRecord | One education record | One-to-many with Profile |
| ExperienceRecord | Work experience | One-to-many with Profile |
| SkillRecord | Skills and languages | One-to-many with Profile |
| DocumentRecord | Encrypted file and metadata | Belongs to Profile |
| CustomField | User's own field | Belongs to Profile |
| ApplicationRecord | Application history | Links Profile and selected documents |
| VaultMetadata | Key version, KDF parameters, schema version | Vault-level |

### 8.2 Data Storage Principles

- IndexedDB is the primary store for structured local data; Dexie is the ergonomic wrapper.
- Sensitive records are encrypted before being persisted; plaintext database records are not allowed.
- Files/blobs are encrypted and stored in local IndexedDB; browser quota and storage pressure must be considered.
- Chrome storage is used only for non-sensitive preferences, feature flags, or minimal state — never raw NID, passport, or documents.
- Data export defaults to an encrypted backup; plain JSON export requires an explicit warning and confirmation.
- Schema migration is versioned; a backup recommendation is shown before migration.

### 8.3 Example Conceptual Record

Not a mandatory JSON schema for implementation; provided to convey the idea. The sensitive payload is stored as an encrypted blob.

```
VaultRecord: { id, recordType, profileId, ciphertext, nonce, keyVersion,
               schemaVersion, createdAt, updatedAt }
```

---

## 9. Security, Privacy, and Threat Model

### 9.1 Encryption Design

- Use AES-256-GCM authenticated encryption via the Web Crypto API.
- Use a cryptographically secure random unique nonce for every encryption operation; nonce reuse is forbidden.
- Generate a random Vault Key; derive a wrapping key from the Master Passphrase via Argon2id and use it to wrap the Vault Key.
- The Master Password must not be used directly as the AES encryption key.
- The Supabase Auth password and the Vault Master Passphrase must be separate.
- The Argon2id implementation's version, parameters, and salt are stored in vault metadata; they must be security- and performance-tested.
- Key rotation/versioning and backup restore compatibility must be designed.
- If the Master Password is lost, data may be unrecoverable without a recovery key/backup; this must be explained in plain language during onboarding.

### 9.2 Browser Extension Security

- Manifest V3 and a least-privilege permission policy.
- Prefer `activeTab` and `optional_host_permissions`; not `<all_urls>` unless necessary.
- Master keys and the full vault must never be sent to a content script.
- The background service worker must not be treated as a persistent process; MV3 workers can terminate and restart.
- Treat page DOM as untrusted input; do not trust injected scripts or hostile content from a website.
- Validate every extension message payload: verify sender tab, origin, and message type.
- No remote executable code or remotely hosted JavaScript; dependencies are bundled to avoid Web Store policy and supply-chain risk.
- Sensitive data must never reach console logs, analytics, crash reports, or telemetry.

### 9.3 BYOS and Cloud Security

- When Supabase is used, the Publishable Key may live client-side, but it is not a secret; security depends on Auth, RLS, and data encryption.
- Secret/Service Role Keys, raw DB passwords, and root storage credentials must never be stored in the extension.
- Every row is linked to the authenticated user via `user_id`, and RLS must enforce `auth.uid() = user_id`.
- Anonymous unrestricted policies such as `USING(true)` / `WITH CHECK(true)` must not be used.
- Payloads and files are encrypted client-side before being sent to the cloud.
- Metadata such as object size, timestamp, access pattern, or account identity may not be fully hidden — this must be stated in the privacy notice.
- If a provider's quota, availability, or terms change, local-only functionality must continue to work.

### 9.4 Threat Model

| Threat | Possible impact | Mitigation |
|---|---|---|
| Device in someone else's hands | Local vault access | Vault lock, strong key derivation, encrypted records |
| Malicious website | Data access from the page, or a deceptive form | Minimal content script, user review, origin display, isolated world |
| Compromised extension update | All data at risk | Reviewable source, reproducible-build goal, release signing/process, dependency audit |
| Cloud account compromise | Encrypted cloud backup exposure | E2EE, Auth, RLS, MFA where the provider supports it |
| Master password lost | Data may be unrecoverable | Recovery key/backup guidance, clear warning |
| Provider outage/quota end | Cloud sync stops | Local-first mode, export/restore, provider abstraction |
| Dependency vulnerability | Code execution or data exposure | Pinned versions, audit, update policy, minimal dependencies |
| Wrong field mapping | Wrong data placed on an application form | Confidence threshold, preview, user correction, no auto-submit |

### 9.5 Data Minimization

Information that is not needed will not be collected. Extension analytics/telemetry is absent by default. If anonymous diagnostics are added in the future, opt-in, data minimization, and clear privacy disclosure are mandatory.

---

## 10. Local-first and BYOS Storage Architecture

### 10.1 Why Local-first

The user's first task must not involve creating a cloud account, a Supabase project, or an API key. Such setup is complex for ordinary job seekers. Therefore the Local Vault is the default at first launch and is fully usable.

### 10.2 Storage Modes

| Mode | How it works | Benefit | Limitation |
|---|---|---|---|
| Local-only (default) | Encrypted data in the browser's IndexedDB | Simplest; no cloud account; no mandatory cost | Limited to one browser profile/device; the user must take backups |
| User-owned cloud (optional) | The user connects their own provider; encrypted data syncs | Sync across multiple devices | Provider quota/availability/terms; setup is comparatively complex |
| Encrypted manual backup | Encrypted backup file export/import | Device migration without a provider | The user must keep the file safe themselves |

### 10.3 BYOS Onboarding Simplicity

A first-time user must never be shown a Supabase Project URL, Publishable Key, or SQL script. Advanced setup lives in the "Cloud backup (optional)" section of Settings. A connector wizard may be added later.

### 10.4 Provider Adapter Boundary

A single generic CRUD interface cannot be forced onto every storage provider. Relational database and object storage have different capabilities.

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

### 10.5 Supabase's Role

Supabase can be an optional reference connector — not a core dependency. If the user creates their own project, Auth, a Postgres database, and Storage can be used. The extension accesses Supabase over HTTPS via the Supabase JS SDK; a browser cannot connect to a raw PostgreSQL socket.

The Supabase free plan has quotas and inactivity pauses, so it must not be described as unlimited. When the quota is exhausted, the user must not be forced onto a paid plan: cloud sync stops and the local vault keeps working.

### 10.6 Other Provider Support

S3-compatible object storage or Cloudflare R2 may become optional adapters in the future. R2 is object storage, not a relational database. Long-lived root credentials must not be stored in the extension; a limited scoped token, a user-owned Worker, or a short-lived presigned URL design may be required. Implementing these providers is not mandatory for the MVP.

---

## 11. System Architecture and Component Responsibilities

### 11.1 High-level Architecture

| Component | Responsibility | Security/UX boundary |
|---|---|---|
| Popup | Quick status, profile selection, autofill action | Small and simple; not full data editing |
| Options page / Side panel | Profile, documents, backup, settings | The primary management interface |
| Content script | Inspect the current page's form and fill user-approved fields | Receives no vault key; minimum data received |
| Background service worker | Extension events, message routing, permission coordination | Ephemeral; must not hold persistent memory/connections |
| Core vault | Local repository, encryption, validation, migration | Sensitive operations in the trusted extension context |
| Autofill engine | Field detection, matching, mapping, fill orchestration | Confirmation for ambiguous fields |
| Provider adapter | Optional cloud sync/backup provider integration | Provider-specific secrets forbidden |
| Shared UI / design system | Reusable components, tokens, accessibility | The same interaction pattern everywhere |

### 11.2 Suggested Project Structure

```
abedonfill/
├── public/
│   └── manifest.json
├── src/
│   ├── popup/
│   ├── options/
│   ├── sidepanel/
│   ├── background/
│   │   └── service-worker.ts
│   ├── content/
│   │   └── content-script.ts
│   ├── core/
│   │   ├── crypto/
│   │   ├── vault/
│   │   ├── database/
│   │   ├── repositories/
│   │   ├── backup/
│   │   ├── sync/
│   │   └── validation/
│   ├── autofill/
│   │   ├── detection/
│   │   ├── matching/
│   │   ├── engine/
│   │   └── adapters/
│   ├── providers/
│   │   └── supabase/       # optional
│   ├── design-system/
│   └── shared/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── fixtures/
│   └── e2e/
├── docs/
├── package.json
└── vite.config.ts
```

This structure is a proposal; it will be reconciled with the existing architecture after repository inspection. Not every folder/file is created at the start. Modules are added as features are implemented.

### 11.3 Data Flow: Autofill

1. The user opens a supported job form page.
2. The popup/side panel shows the current tab's URL/domain and support status.
3. The user presses "Fill the form"; the content script inspects the form structure and sends field descriptors.
4. The autofill engine builds candidate values and confidence from the canonical profile.
5. A preview is shown in the trusted extension UI.
6. The user selects/corrects fields and presses "Place information".
7. The core layer sends the required values to the content script in a limited way.
8. The content script sets values using native input-event-compatible techniques; site adapters dispatch framework-specific events where required.
9. The extension shows a result summary; the user manually reviews and submits on the portal.

---

## 12. User Journey and End-to-End Workflow

### 12.1 First-time Use

| Step | What the user sees/does | System response |
|---|---|---|
| 1 | Install and open the extension | Welcome screen; Bangla default |
| 2 | Press "Start" | Short explanation: your data stays on this device |
| 3 | Fill the basic profile | Validate mobile/email/name; autosave |
| 4 | Set up the vault lock | Master passphrase and recovery warning |
| 5 | Add education/address | Step-by-step optional sections |
| 6 | Add CV/photo | Encrypted local file store |
| 7 | Home screen | Profile ready; a small guide on how to use Autofill |

### 12.2 Filling a Job Form

1. The user opens a job application website.
2. The extension shows support status; for an unsupported site it may state that generic form support exists, without guaranteeing it.
3. The user presses Autofill and selects a profile.
4. The extension previews the detected fields and the mapped values.
5. High-confidence fields may be preselected; sensitive/ambiguous fields are never filled without user review.
6. The user presses "Place information".
7. After filling, the extension shows how many fields were filled, how many need review, and how many are unsupported.
8. The user verifies every field and presses the portal's Submit action themselves.

### 12.3 Backup and Restore

1. Settings → Backup → "Create encrypted backup".
2. The user unlocks the vault; the backup is encrypted and the file is saved.
3. The file name must not contain personal information; a generic timestamp-based name is acceptable.
4. On restore, the user selects the file and provides the passphrase/recovery key.
5. Before restoring, show a data preview and a conflict policy; by default, existing data is not overwritten.

### 12.4 Multi-device

For the MVP, device migration is guaranteed through encrypted manual backup. Optional cloud sync is added later. If the same cloud vault is updated from multiple devices, conflict detection, versioning, and a recovery strategy are required. Silent last-write-wins must never lose user data.

---

## 13. Technology Stack and Cost Policy

| Layer | Proposed technology | License/Cost position | Use |
|---|---|---|---|
| Extension platform | Chrome Manifest V3 | Platform use free; Web Store developer registration may have a one-time fee | Extension lifecycle and permissions |
| Language | TypeScript | Open-source; free | Type-safe application code |
| UI | React | MIT; free | Popup/Options/Side panel |
| Build | Vite | MIT; free | Development/build |
| CSS | Tailwind CSS | MIT; free | Utility styling |
| Components | shadcn/ui + Radix UI | Open-source; free; component license check | Accessible reusable primitives |
| Icons | Lucide | ISC; free | Icons |
| Local DB | IndexedDB + Dexie | Open-source; free | Structured local persistence |
| Encryption | Web Crypto API | Browser native; free | AES-GCM cryptography |
| KDF | Argon2id implementation | Open-source library; free; audit required | Password-derived wrapping key |
| Validation | Zod | MIT; free | Runtime validation |
| Tests | Vitest + Playwright | Open-source; free; usage on local machine | Unit/E2E testing |
| Cloud (optional) | Supabase JS SDK | SDK open-source; hosted free plan has quotas | Optional user-owned sync |
| Version control | Git | GPLv2; free | Source control |
| Source hosting | GitHub Free | Free plan; quotas apply to Actions/storage | Public repository/releases |

### 13.1 Practical Limits of the Cost-free Guarantee

- Open-source software being free to use does not mean hosted capacity is unlimited.
- Local storage is bounded by the user's device/browser quota.
- A cloud provider's free plan may have storage, bandwidth, request, project, and inactivity limits; provider terms may change.
- Chrome Web Store developer registration may carry a one-time fee; therefore GitHub releases and Developer Mode are the fallback for zero-cash distribution.
- A domain name, custom email, paid code signing, hosted CI minutes, or premium support must not be made mandatory.
- Build/test must be runnable on a local machine; GitHub Actions is optional and quota-aware.
- Every dependency's license and transitive dependencies must be audited.

### 13.2 UI Design Stack and Visual Standard

- A professional but simple SaaS-style visual language.
- A restrained color palette; semantic color used only to convey status.
- A readable font; a system/font stack that renders Bengali glyphs well.
- Tokenized spacing scale, typography scale, radius, shadow, and focus ring.
- Light and dark themes; verified contrast.
- Reusable form controls, alert, modal, empty state, toast, progress indicator.
- No paid template or premium design kit.
- Subtle animations; performance must not degrade on low-end devices.

---

## 14. Reference Projects and Gap Analysis

The repositories below were analyzed as references. Useful patterns may be taken for architecture, form matching, field mapping, UI workflow, ATS support, or local-first concepts. **No repository may be treated as fully safe or production-ready and have its code copied directly.** Before any dependency or code reuse, the license, current maintenance status, security, and compatibility must be re-verified.

### 14.1 Bangladesh-focused References

| Repository | What can be learned/used | Observed gap / caution |
|---|---|---|
| habib-sir/Autofill-Job-apply | Bangladesh-specific Teletalk mapping, Bangla/English fields, NID, education, OCR, import/export, application history | The reviewed code stores the Profile directly in `chrome.storage.local`; no encryption layer was identified. Broad `https` host permissions and `unlimitedStorage`. Optional SMS gateway with permissive CORS, and hardening concerns such as a `Math.random` pairing token. |
| mohifullstack/auto-fill-v1 | Supabase CRUD, bilingual profile, education, NID/passport field model | The README SQL policy shows anonymous unrestricted access (`USING(true)`/`WITH CHECK(true)`); unsafe for real sensitive data. Do not use without Auth + strict RLS + E2EE. |

### 14.2 General Form Autofill Reference

| Repository | What can be learned/used | Gap / caution |
|---|---|---|
| ChirayuDodiya/SmartForm | Local IndexedDB, profile fields, aliases, multi-value, files, export/restore, local-first UX | At-rest encryption could not be identified / was not certain on review; do not adopt directly as a sensitive NID/passport vault. |
| FormFilla | Product workflow and documentation concepts | Core extraction engine and DOM manipulation are closed-source; the repository is mainly a documentation/issues/release hub; proprietary license — not a modifiable open-source engine. |

### 14.3 International ATS/Autofill References

| Repository | Reference value | Gap / caution |
|---|---|---|
| tonybolivar/autograph | ATS adapter approach; support concept for Workday, Greenhouse, Lever, Ashby, SmartRecruiters, Oracle HCM, iCIMS/SuccessFactors etc. | Uses Chrome storage; no separate encrypted vault proven. Broad ATS coverage claims must be verified against real site testing. |
| ExxML/AutoApply | Complex dynamic forms, iframe/shadow DOM, repeated sections, documents, application history, review workflow | Broad permissions/debugger capability and an optional AI integration require privacy/security review; full profile vault encryption is not certain. |
| SwtPtl/OpenApply | Extension + local Python companion, local Ollama/AI provider architecture | The local companion setup is complex for ordinary users; vault encryption/recovery is not fully certain. |
| benhagg/job-app-autofiller | Workday/Greenhouse/Lever workflow, resume selection, LLM answer generation | Data in `chrome.storage.sync`; insufficient evidence of encryption for a full sensitive vault; LLM privacy/cost considerations. |
| AbbasZaidi11/QuickApply | Local-first workflow and basic ATS support | `chrome.storage.local` by default is not an encrypted vault; the security layer must be built separately. |

### 14.4 Security/Reference Products

| Project | Reference value | What we will not take |
|---|---|---|
| KeePassXC | Mature local encrypted vault concepts, key handling, unlock, backup thinking | It is not a job form autofill platform; its UI/feature scope is not copied directly. |

### 14.5 Most Important Autofill References

> **Primary autofill architecture references.** Autograph (`tonybolivar/autograph`) and ExxML/AutoApply (`ExxML/AutoApply`) are kept as the primary technical references for international ATS and complex form handling.

Autograph's adapter-oriented approach is the better reference for understanding modular ATS support. ExxML/AutoApply is an additional reference for dynamic forms, iframe/shadow DOM, repeated sections, and review workflows. For Bangladesh portals, `habib-sir/Autofill-Job-apply` will be analyzed for field mapping and Teletalk-specific patterns.

Before copying directly from any repository, verify the exact license (MIT/GPL/other), attribution, copyleft obligations, dependency licenses, current branch/version, and code security review. GPL-licensed code used in proprietary/closed-source distribution requires a legal compatibility check. Because our goal is open-source, license obligations must be honored appropriately.

### 14.6 Gap Analysis — What We Will Improve

| Area | Limitation seen in references | Our planned improvement |
|---|---|---|
| Sensitive data security | Some projects store data directly in browser storage or lack full vault encryption | Default local-first encrypted vault; AES-GCM; Argon2id key wrapping; recovery design |
| Cloud access control | Some Supabase examples use unrestricted anonymous policies | Auth + strict RLS; no service role key; client-side encryption |
| User experience | Some projects require developer-centric setup or companion services | Bangla guided onboarding; local mode by default; advanced cloud setup optional |
| Permission model | Broad host permissions / debugger permission | Least privilege; optional domain permission; user-triggered access |
| Bangla support | Bangla alias coverage incomplete or portal-specific | Canonical field schema + bilingual alias dictionary + site fixtures |
| Dynamic forms | No project supports every portal's dynamic widgets equally | Adapter architecture; confidence-based matching; explicit review |
| Document handling | File storage and encryption coverage varies | Encrypted local document vault; user-selected file attach |
| Recovery | Backup/recovery semantics are not clear everywhere | Encrypted export/restore, schema versioning, recovery warning |
| Transparency | Some tools use AI or third-party processing | No mandatory AI; no telemetry by default; clear privacy notice |
| Cost | Cloud/AI/companion dependencies can create cost | No mandatory hosted backend/API; local core; optional BYOS |

### 14.7 Reference List

- Bangladesh Autofill Job Apply — https://github.com/habib-sir/Autofill-Job-apply
- auto-fill-v1 — https://github.com/mohifullstack/auto-fill-v1
- SmartForm — https://github.com/ChirayuDodiya/SmartForm
- FormFilla — https://github.com/FormFilla
- Autograph (primary ATS reference) — https://github.com/tonybolivar/autograph
- ExxML AutoApply (complex form reference) — https://github.com/ExxML/AutoApply
- OpenApply — https://github.com/SwtPtl/OpenApply
- job-app-autofiller — https://github.com/benhagg/job-app-autofiller
- QuickApply — https://github.com/AbbasZaidi11/QuickApply
- KeePassXC — https://github.com/keepassxreboot/keepassxc

### 14.8 Documentation / Platform References

- Chrome Extensions — Manifest V3
- Chrome Extension storage
- Chrome Extension content scripts
- Chrome Web Store developer registration
- Supabase pricing
- Supabase Row Level Security
- Supabase JavaScript client
- Cloudflare R2 pricing
- Web Crypto API
- IndexedDB
- OWASP Cheat Sheet Series
- WCAG 2.2

> Repository and vendor documentation URLs are kept as references. Pricing, free-tier limits, license, support status, and policy are changeable; re-verify from official sources before implementation kickoff and before release.

---

## 15. Functional Requirements

| ID | Requirement | Priority | Acceptance condition |
|---|---|---|---|
| FR-001 | Bangla and English UI language selection | P0 | The user can change the language from Settings; main screens fully translated |
| FR-002 | Local-first onboarding | P0 | Core setup completes without a cloud account or API key |
| FR-003 | Vault lock/unlock | P0 | The encrypted vault does not unlock without the correct credential |
| FR-004 | Basic profile CRUD | P0 | Create/read/update/delete with validation and confirmation |
| FR-005 | Education CRUD | P0 | Add/edit/delete multiple education records |
| FR-006 | Document CRUD | P0 | Add file, preview metadata, delete; encrypted persistence |
| FR-007 | Encrypted backup export/import | P0 | Backup decrypts and restores; invalid files are safely rejected |
| FR-008 | Generic form detection | P0 | Standard controls are detected |
| FR-009 | Field mapping preview | P0 | Candidate values are shown before filling |
| FR-010 | User-triggered fill | P0 | No sensitive data is injected into the page without a user action |
| FR-011 | No auto-submit | P0 | The extension never invokes a submit action |
| FR-012 | Bangla-English alias matching | P1 | The defined match accuracy is achieved in the test fixtures |
| FR-013 | Site-specific Bangladesh adapter | P1 | Manual E2E pass on each supported portal |
| FR-014 | Multiple profiles | P1 | Create/select/manage multiple profiles |
| FR-015 | Optional BYOS connector | P2 | Independent from the local core; no secret credential in the extension |
| FR-016 | Encrypted sync/conflict handling | P2 | Multi-device conflict detection; no silent overwrite |
| FR-017 | Application history | P2 | User-controlled create/update/delete/export |

---

## 16. Non-functional Requirements

| Category | Requirement / target |
|---|---|
| Usability | A first-time user can create a basic profile through a guided flow; technical setup is not mandatory. |
| Performance | The popup opens quickly; profile lookup and common fill actions are responsive; tested on low-end devices. |
| Reliability | Data integrity is preserved when the service worker restarts; operations are idempotent where applicable. |
| Security | Encryption at rest; least privilege; no secrets in content scripts; dependency audit. |
| Privacy | No central personal-data backend; no telemetry by default; data export/delete. |
| Compatibility | Current stable Chrome/Chromium; a supported-portal compatibility matrix. |
| Accessibility | WCAG 2.2 AA target; keyboard navigation, focus, labels, contrast. |
| Maintainability | Strict TypeScript, lint, tests, modular adapters, versioned schema. |
| Portability | Versioned encrypted backup format; provider abstraction; no provider lock-in. |
| Cost | No mandatory paid service/API/subscription; quota exhaustion does not disable the local core. |
| Localization | Bangla and English labels; Unicode normalization and Bangla text handling. |
| Transparency | Supported/experimental/unsupported status visible; privacy and limitations documented. |

---

## 17. Testing and Quality Assurance

### 17.1 Test Layers

- **Unit tests:** validators, normalization, alias matcher, confidence scoring, encryption wrappers, schema migration.
- **Integration tests:** IndexedDB repositories, encryption/decryption, file vault, backup/restore.
- **Extension tests:** popup/options/content/background messaging and permission flows.
- **E2E tests:** representative test pages for standard inputs, select/radio/checkbox, repeated rows, dynamic dropdowns.
- **Portal regression tests:** anonymized fixtures and manually verified test accounts where legally and safely possible.
- **Security tests:** nonce uniqueness, wrong password, tampered ciphertext, invalid message sender, permission minimization.
- **Accessibility tests:** keyboard-only, screen reader labels, contrast, zoom and text scaling.
- **Performance tests:** large profile, multiple documents, slow device, low-memory scenarios.

### 17.2 Manual Verification

Passing automated tests does not mean the product is release-ready. An ordinary user should install it on a clean Chrome profile and personally verify onboarding, profile save, browser restart, vault unlock, backup/restore, and test-form autofill.

### 17.3 Test Data Policy

Real NID, passport, phone number, personal address, or real applicant documents must not be used in testing or screenshots. Synthetic sample data must be used. Portal test accounts must follow the portal's terms and the user's authorization.

---

## 18. Development Roadmap and Acceptance Criteria

| Phase | Scope | Done criteria |
|---|---|---|
| 0 — Discovery | Existing repository review, user research, design direction, threat model, licensing review | Requirements approved; stack/permissions/cost policy agreed |
| 1 — Foundation | Manifest V3, React/TS/Vite, design tokens, popup/options, i18n | Build works; simple responsive shell; no unnecessary permissions |
| 2 — Local Vault | IndexedDB/Dexie, profile/education/document CRUD | CRUD persists after browser restart; data schema tested |
| 3 — Security | Argon2id, AES-GCM, lock/unlock, encrypted backup | Wrong-key/tamper tests pass; no plaintext sensitive data persisted |
| 4 — Autofill core | Form detection, canonical field schema, alias matcher, preview/fill | User-triggered fill; no auto-submit; ambiguity handling |
| 5 — Bangladesh adapters | Teletalk-like adapter and selected portal fixtures | Each portal adapter has documented tested fields and known limitations |
| 6 — BYOS optional | Supabase connector, Auth/RLS, encrypted sync | Local-only still works; quota failure is safe; RLS tests pass |
| 7 — Expansion | More Bangladesh portals, ATS adapters, application tracker | Support matrix, regression tests, UX validation |
| 8 — Release | Security review, docs, privacy policy, license, packaging | Release checklist complete; reproducible build process documented |

### 18.1 MVP Release Gate

- No mandatory paid account or cloud service.
- The user can save/edit/delete a basic profile, education, and documents in the local vault.
- Sensitive data is not present as plaintext in IndexedDB/Chrome storage (only documented, necessary non-sensitive metadata exceptions allowed).
- Encrypted backup create/restore works.
- At least generic form autofill plus one Bangladesh portal adapter passes manual testing.
- Preview before fill; no auto-submit; ambiguous fields require user confirmation.
- The permission list is reviewed with no unnecessary host access.
- Bangla onboarding, errors, and help text are complete.
- Privacy notice, threat limitations, and backup/recovery guidance are available.
- All P0 tests pass; no known critical/high security issue is unresolved.

---

## 19. Risks, Limitations, and Mitigation

| Risk / limitation | Impact | Mitigation |
|---|---|---|
| Portal DOM changes | The autofill adapter stops working | Versioned adapters, regression fixtures, support status |
| Wrong field match | Wrong personal data placed on the form | Confidence threshold, preview, sensitive field confirmation |
| Browser storage quota | File/data save fails | Storage estimate, clear warning, export/backup, configurable limits |
| Device loss | Local data is lost | Encrypted backup reminder; optional BYOS |
| Master password loss | The vault cannot be decrypted | Recovery design, clear warning, optional recovery key |
| Cloud free tier changes | Sync pauses or quota exceeded | Local-first; provider optional; no mandatory paid upgrade |
| Cross-device conflicts | Data overwritten | Versioning, conflict-resolution UI, backup before merge |
| Extension permissions | Privacy concern / Web Store review | Least privilege, optional host permissions |
| Low digital literacy | Onboarding drop-off | User testing, plain Bangla, step-by-step, fewer choices |
| License incompatibility | Open-source distribution problem | License audit, attribution, legal review where needed |
| Chrome Web Store fee | Zero-cost public listing is blocked | GitHub release/Developer Mode; store listing if the fee is accepted |

---

## 20. Open-source, Documentation, and Release

### 20.1 Open-source Policy

- A public GitHub repository holds the source code, build instructions, architecture notes, issue templates, and a contribution guide.
- An OSI-approved license will be chosen; MIT/Apache-2.0/GPL compatibility must be reviewed against the product strategy before finalizing.
- The license and attribution of reused third-party code go into NOTICE/README.
- No API secret, user data, real test credential, or production key may be committed to the repository.
- A SECURITY.md and a responsible disclosure process exist for reporting security vulnerabilities.

### 20.2 Required Documentation

- `README.md` — project overview, installation, features, limitations.
- `REQUIREMENTS.md` — the source-of-truth version of this PRD.
- `ARCHITECTURE.md` — component boundaries and data flow.
- `SECURITY.md` — threat model, vulnerability reporting, key handling.
- `PRIVACY.md` — data collection, storage, sync, deletion, third-party services.
- `BACKUP-RESTORE.md` — backup/restore guide in ordinary users' language.
- `SUPPORTED-SITES.md` — portal support matrix, tested date, known limitations.
- `CONTRIBUTING.md` — setup, coding standards, tests, PR process.
- `LICENSE` and `THIRD-PARTY-NOTICES` — open-source compliance.

> **Consolidation note (2026-12-18):** the maintained documentation set is now
> `README.md`, `PRD.md`, `ARCHITECTURE.md`, `SECURITY.md`, `DEVELOPMENT.md`,
> `TASKS.md` and `PRIVACY.md`. Backup/restore, supported-site and companion
> details live inside `ARCHITECTURE.md`, `SECURITY.md` and the companion
> READMEs rather than as separate documents.

### 20.3 Release Strategy

Beta distribution can begin with a public GitHub repository and a versioned release package. Publishing to the Chrome Web Store is optional; the possible one-time developer registration fee must be disclosed up front. Developer Mode installation is comparatively complex for ordinary users, so a store listing may later offer a usability benefit for a non-technical audience, at the cost of the zero-cash constraint.

### 20.4 Support Policy

Support requests must not ask for the user's NID, password, CV, or sensitive data. A bug report should need only a sanitized screenshot, browser version, extension version, and reproduction steps.

---

## 21. Final Product Definition

AbedonFill is a lightweight, privacy-first, open-source Chrome Extension that stores a job seeker's profile and documents in a locally encrypted vault and places information into supported job application forms with the user's approval. The product's first and most important quality is ease of use.

Its technical architecture is modular and extensible, but that complexity is never exposed to the user. Cloud storage is optional; no user has to begin with a provider account, SQL, an API key, or a paid plan.

### 21.1 Product Success Metrics

| Metric | How it is measured |
|---|---|
| Onboarding completion | Whether a new user can finish basic profile setup |
| Time to first autofill | Time from first profile setup to the first successful test fill |
| Autofill correctness | Correct mapping rate and false-positive rate on the test fixtures |
| Manual correction rate | How many fields the user has to correct |
| Data safety | Backup/restore success; encryption/tamper tests |
| User comprehension | Whether the user understands where the data is and how to back it up |
| Permission footprint | Number and scope of required permissions |
| Cost independence | Whether the core workflow completes with no mandatory paid service |

---

## Appendix A — Reference Repository Catalogue

This list is the reference inventory from project research. No permanent certainty is asserted here about any repository's current branch, release, license, or security status; each must be audited again before work starts.

| Project | URL |
|---|---|
| Bangladesh Autofill Job Apply | https://github.com/habib-sir/Autofill-Job-apply |
| auto-fill-v1 | https://github.com/mohifullstack/auto-fill-v1 |
| SmartForm | https://github.com/ChirayuDodiya/SmartForm |
| FormFilla | https://github.com/FormFilla |
| Autograph (primary ATS reference) | https://github.com/tonybolivar/autograph |
| ExxML AutoApply (complex form reference) | https://github.com/ExxML/AutoApply |
| OpenApply | https://github.com/SwtPtl/OpenApply |
| job-app-autofiller | https://github.com/benhagg/job-app-autofiller |
| QuickApply | https://github.com/AbbasZaidi11/QuickApply |
| KeePassXC | https://github.com/keepassxreboot/keepassxc |

## Appendix B — Proposed Data Categories

| Category | Example fields | Sensitivity |
|---|---|---|
| Identity | NID, passport, birth registration, date of birth | Very high |
| Contact | Phone, email | High |
| Address | Present/permanent address | High |
| Family | Parents/spouse details | High |
| Education | Institution, exam, roll, registration, result | Medium–high |
| Experience | Employer, title, duration, reference | Medium–high |
| Documents | Photo, signature, CV, certificates, transcript | Very high |
| Preferences | Language, theme, selected profile | Low |
| Application history | Organization, post, date, status, URL | Medium |

## Appendix C — Glossary

| Term | Plain explanation |
|---|---|
| Autofill | Placing previously stored information into a web form's fields |
| Local-first | Working and storing data on the user's own device first |
| BYOS | Bring Your Own Storage — the user uses their own cloud/storage provider |
| Vault | The protected store for personal information and documents |
| Encryption | Converting data into a form that cannot be read without the key |
| Master Passphrase | The secret passphrase used to unlock the vault's encryption key |
| KDF | The method of deriving a cryptographic key from a password |
| AES-GCM | An authenticated encryption algorithm |
| RLS | Database Row Level Security; controls which user may see or change which row |
| Content Script | The extension part that inspects and fills web page forms |
| Service Worker | The Manifest V3 background event handler; it does not stay permanently running |
| Adapter | A module that handles a specific website/portal's form behavior |
| ATS | Applicant Tracking System; a corporate job application platform |
| E2EE | End-to-end encryption; designed so plaintext never reaches the provider |
| Quota | The defined limit on storage, requests, or bandwidth of a free service |

## Appendix D — Approval Checklist

- [ ] Product purpose and target user approved
- [ ] Simple UX / Bangla-first principle approved
- [ ] Local-first default approved
- [ ] No mandatory paid dependency policy approved
- [ ] Security and encryption model approved for detailed design
- [ ] Bangladesh-first portal scope approved
- [ ] Autograph + ExxML/AutoApply as primary ATS references approved
- [ ] habib-sir/Autofill-Job-apply as Bangladesh mapping reference approved
- [ ] GitHub-first open-source release strategy approved
- [ ] Chrome Web Store one-time registration fee decision — **pending**
