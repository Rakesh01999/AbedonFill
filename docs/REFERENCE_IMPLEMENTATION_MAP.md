# AbedonFill — Reference Implementation Map

This document records the external projects studied as references, what each can teach us, the limitations and security concerns observed in them, licensing considerations, and which AbedonFill modules should learn from them.

## How to use this document

1. **Read-only learning.** Every entry here is a *learning resource*. No repository listed below is treated as a trusted or production-ready implementation.
2. **Verify before reuse.** Before any dependency, snippet, or pattern is adopted, re-check the upstream license, current branch/release, maintenance activity, and dependency tree. See §5.
3. **No verified code reuse yet.** As of this document's creation, **no third-party code has been copied into AbedonFill**, and no upstream source path is quoted here. All entries below describe *concepts and observations*; none asserts that a specific upstream file or function will be reused. Where a specific file is named (for example `chrome.storage.local` or a README SQL policy), that is a *documented storage/config location*, not a source path we intend to import.
4. **Never copy insecure patterns.** Insecure storage, permissions, or authentication patterns listed under "Do not copy" are the reason these projects are references and not foundations.

> **Audit status.** The observations below were captured during project research, prior to implementation. Branch, release, license, and security status are volatile — re-audit each repository before relying on it, and before the release gate in PRD §18.1.

---

## 1. Bangladesh-Focused References

### 1.1 habib-sir/Autofill-Job-apply — https://github.com/habib-sir/Autofill-Job-apply

**Reference value**
- Field mapping for Bangladesh job portals, including Teletalk-style application forms.
- Bangla and English field label vocabulary used in Bangladeshi government/recruitment forms.
- Coverage of locally common data points: NID, education records, SSC/HSC/graduation results.
- Product-level ideas around OCR, import/export, and application history.

**Observed limitations and security concerns**
- Profile data was observed to be stored **directly in `chrome.storage.local`**, with no encryption layer identified. This is incompatible with our threat model — the local vault must be encrypted at rest.
- Broad `https` host permissions and `unlimitedStorage` were observed. Our permission model requires least privilege with optional host permissions.
- An optional SMS gateway integration used permissive CORS, and hardening concerns such as a pairing token derived from `Math.random` were observed. Non-cryptographic randomness and permissive cross-origin access are disqualifying patterns.
- OCR implies untrusted third-party text input; any OCR result must be treated as untrusted and never as authoritative personal data.

**Licensing**
- License was not confirmed during research. Treat as **unknown** until verified on the upstream repository. Do not copy code until the license is identified and its obligations (attribution, copyleft, patent grant) are accepted.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/autofill/matching/` — canonical alias dictionary | The Bangla/English label vocabulary for Bangladeshi forms | Unencrypted storage of the profile |
| `src/autofill/adapters/` | Teletalk-style DOM pattern handling and dependent dropdown behavior | Broad host permission requests |
| `src/core/vault/` | Which local data points Bangladeshi forms actually require | `chrome.storage.local` for sensitive records |
| `src/core/backup/` | Import/export UX shape for Bangladeshi users | Any `Math.random` token or permissive CORS gateway |

### 1.2 mohifullstack/auto-fill-v1 — https://github.com/mohifullstack/auto-fill-v1

**Reference value**
- A Supabase-backed CRUD shape for a bilingual job-seeker profile.
- A concrete field model covering education records and NID/passport identity fields.
- Evidence that the bilingual (Bangla/English) profile concept is workable.

**Observed limitations and security concerns**
- The README SQL policy documents **anonymous unrestricted access** (`USING(true)` / `WITH CHECK(true)`). For a vault holding NID, passport, and CV data this is disqualifying. Our policy requires `auth.uid() = user_id` enforcement with strict RLS on every row.
- No end-to-end encryption of the payload was identified; the model appears to rely on transport and RLS alone.

**Licensing**
- Not confirmed during research. Treat as **unknown** until verified. Even with a permissive license, the RLS policy is a design decision we must not inherit.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/core/vault/` (canonical schema) | Which profile fields a bilingual job-seeker schema needs | Anonymous/unrestricted row policies |
| `src/providers/` | What a Postgres-backed provider adapter must abstract | Relying on the provider for plaintext safety |
| `src/backup/` | How cloud state could map to an exportable encrypted backup | `USING(true)` / `WITH CHECK(true)` |

---

## 2. General Form Autofill Reference

### 2.1 ChirayuDodiya/SmartForm — https://github.com/ChirayuDodiya/SmartForm

**Reference value**
- A local-first UX model: everything works in the browser without an account.
- Local IndexedDB persistence of profile fields.
- Alias-based field matching, multi-value fields, and file attachments.
- Export/restore of the stored profile.

**Observed limitations and security concerns**
- At-rest encryption **could not be identified** during review and was not confirmed. A store that cannot be shown to encrypt at rest must not be adopted as a sensitive NID/passport vault.
- Its convenience-first model is nonetheless a good match for our non-technical target user, which is why it remains a UX reference even though it is not a security reference.

**Licensing**
- Not confirmed during research. Treat as **unknown** until verified.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/design-system/` and `src/options/` | Local-first navigation, empty states, no-account-first messaging | Plaintext persistence of sensitive fields |
| `src/autofill/matching/` | Alias-dictionary UX and multi-value field handling | Assuming at-rest safety |
| `src/core/backup/` | Export/restore flow shape | Unencrypted export defaults |

### 2.2 FormFilla — https://github.com/FormFilla

**Reference value**
- Product workflow and documentation only: the user-facing shape of a form autofill product, and the documentation/support structure around it.

**Observed limitations and security concerns**
- The core extraction engine and DOM manipulation are **closed-source**; the repository is mainly a documentation, issues, and release hub.
- It is therefore **not a modifiable open-source engine** and cannot be a source of reusable implementation. We may only take product-level ideas.

**Licensing**
- **Proprietary.** No code reuse is possible or intended.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/popup/`, `src/sidepanel/` | User-facing workflow and documentation tone | Any engine code — there is none to reuse |

---

## 3. International ATS / Autofill References

### 3.1 tonybolivar/autograph — https://github.com/tonybolivar/autograph

**Status: primary ATS architecture reference.**

**Reference value**
- The adapter-oriented approach: one adapter per ATS/portal, isolated behind a common interface.
- The breadth of ATS categories it targets as a concept — Workday, Greenhouse, Lever, Ashby, SmartRecruiters, Oracle HCM, iCIMS, SuccessFactors. This is a *coverage concept* to learn from, not a support claim.
- A practical example of how many portals can be added without changing the core.

**Observed limitations and security concerns**
- Uses Chrome storage; a separate encrypted vault was not proven.
- Broad ATS coverage claims must be verified against real site testing before we make any support claim ourselves.

**Licensing**
- Not confirmed during research. Treat as **unknown** until verified; a permissive license alone does not waive the need for a code-level security review.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/autofill/adapters/` | Adapter interface shape, per-portal capability declaration, "support status" concept (Experimental / Supported / Needs update) | Chrome storage for sensitive data |
| `src/autofill/engine/` | How a portal-specific adapter relates to a shared matching engine | Unverified ATS coverage claims |
| `docs/SUPPORTED-SITES.md` | The matrix shape: portal, tested date, known limitations | — |

### 3.2 ExxML/AutoApply — https://github.com/ExxML/AutoApply

**Status: primary complex-form reference.**

**Reference value**
- Handling of difficult DOM shapes: dynamic forms, iframe and shadow DOM traversal, repeated sections.
- A review workflow around filling and application tracking, and document attachment to file inputs.
- Application history modelling.

**Observed limitations and security concerns**
- Broad permissions and debugger-level capability were observed, plus an optional AI integration. Both need privacy/security review before adoption, and neither is needed in our MVP.
- Full profile-vault encryption was not certain.

**Licensing**
- Not confirmed during research. Treat as **unknown** until verified.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/autofill/detection/` | Strategies for iframe/shadow DOM traversal and repeated-section discovery | Debugger permission usage |
| `src/autofill/engine/` | Fill orchestration with framework-specific event dispatch | Broad host permission requests |
| `src/autofill/adapters/` | Custom date-picker interaction patterns | Any optional AI/third-party processing — we require no mandatory AI |

### 3.3 SwtPtl/OpenApply — https://github.com/SwtPtl/OpenApply

**Reference value**
- The "extension + local companion service" architecture, and the local-Ollama/local-AI-provider variant of it.
- A concrete example of why a companion process increases setup burden.

**Observed limitations and security concerns**
- The local companion setup is complex for ordinary users, which directly conflicts with our "no technical setup" requirement.
- Vault encryption and recovery were not fully certain.

**Licensing**
- Not confirmed during research. Treat as **unknown** until verified.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `docs/ARCHITECTURE.md` (constraints section) | The dependency-risk analysis that justifies a pure-extension design | The companion-process model itself |
| `src/providers/` | The shape of a provider abstraction — a local model provider is conceptually a provider | Requiring any local runtime to be installed |

### 3.4 benhagg/job-app-autofiller — https://github.com/benhagg/job-app-autofiller

**Reference value**
- Workday/Greenhouse/Lever application workflows.
- Resume selection when several CV variants exist.
- LLM-based answer generation for open-ended fields.

**Observed limitations and security concerns**
- Data was observed in `chrome.storage.sync`, which is insufficient evidence of encryption for a full sensitive vault — and `sync` additionally propagates data to a signed-in browser profile, which we do not want at all.
- LLM usage introduces privacy and cost considerations. Our product requires no mandatory AI and no user-data-based cloud processing.

**Licensing**
- Not confirmed during research. Treat as **unknown** until verified.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/autofill/engine/` | Resume-variant selection during a fill | `chrome.storage.sync` for sensitive data |
| `src/core/vault/` (documents) | Document-variant naming and selection UX | LLM/cloud answer generation in the core path |

### 3.5 AbbasZaidi11/QuickApply — https://github.com/AbbasZaidi11/QuickApply

**Reference value**
- A local-first workflow and a basic ATS support surface.
- A compact reference for the minimum viable extension shape.

**Observed limitations and security concerns**
- `chrome.storage.local` by default is not an encrypted vault. Our security layer must be built separately, which we have designed as a first-class module rather than a bolt-on.

**Licensing**
- Not confirmed during research. Treat as **unknown** until verified.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/popup/`, `src/background/` | Minimal viable extension wiring | Unencrypted local storage |

---

## 4. Security-Focused Reference

### 4.1 KeePassXC — https://github.com/keepassxreboot/keepassxc

**Reference value**
- Mature local encrypted-vault concepts: master secret handling, key derivation, unlocking, and backup thinking.
- A useful mental model for how a real password vault separates "unlock convenience" from "cryptographic master secret" — the same distinction our PIN-vs-passphrase rule (PRD §5.3) requires.

**Observed limitations and security concerns**
- It is a **desktop password manager**, not a job-form autofill extension. Its threat surface (local file access, browser integration) differs from ours.
- Its UI/feature scope is not copied directly; we are not building a password manager.

**Licensing**
- GPL-family open source (verify the exact license of the version consulted). Copying GPL code into our project has copyleft obligations. We intend to learn **concepts only**, not copy code.

**AbedonFill modules to learn from**
| Module | What to learn | What not to copy |
|---|---|---|
| `src/core/crypto/` | Master-secret vs. convenience-unlock separation; KDF parameter handling; key-versioning thinking | Desktop-app interaction patterns |
| `src/core/backup/` | Backup-as-encrypted-file semantics and recovery expectations | The full feature scope of a password manager |

---

## 5. Licensing and Reuse Policy

**Current status: no third-party code has been copied.** All entries above are concept-level references.

Rules that apply before any reuse:

1. **Identify the exact license** of the upstream repository *and* of every file considered for reuse. Repositories may carry per-file or per-directory license headers that differ from the root license.
2. **Prefer permissive licenses** (MIT, Apache-2.0, BSD) for anything we import. **GPL-family code** (GPLv2, GPLv3, AGPL) triggers a copyleft and legal-compatibility review before use, particularly for any future closed-source distribution path. AGPL additionally has network-use implications that must be checked against our optional cloud connector.
3. **Check transitive dependencies**, not just the top-level project. A permissively licensed repository can pull in an incompatible or unmaintained dependency tree.
4. **Record attribution** for every reused fragment in `THIRD-PARTY-NOTICES` and the README, per PRD §20.1.
5. **Re-audit before release.** License, maintenance status, and security posture change; the audit must be repeated at the release gate, not only at import time.
6. **Our own project license is still undecided** (MIT vs. Apache-2.0 vs. GPL). This decision constrains which upstream licenses are usable and must be settled early — see PRD Appendix D.

**Privacy/licensing note on the Bangladesh references.** Several reference projects bundle third-party services (an SMS gateway, a hosted AI provider, a hosted database). Their terms of service, and the licensing of their bundled assets, are separate from the code license and must be reviewed independently. AbedonFill ships no mandatory third-party service, so nothing here creates a runtime dependency.

---

## 6. Consolidated Gap Analysis — What AbedonFill Must Do Differently

| Area | Limitation observed across references | AbedonFill's planned improvement | Primary reference |
|---|---|---|---|
| Sensitive data at rest | Data stored directly in Chrome storage or in plain IndexedDB | Default local-first encrypted vault; AES-256-GCM; Argon2id key wrapping | KeePassXC (concepts) |
| Cloud access control | Unrestricted anonymous RLS policies documented | Auth + strict RLS (`auth.uid() = user_id`); no service-role key; client-side encryption before upload | auto-fill-v1 (to avoid) |
| Permission model | Broad host permissions; debugger-level capability | Least privilege; `activeTab` + `optional_host_permissions`; user-triggered access | ExxML/AutoApply, Autofill-Job-apply (to avoid) |
| Randomness and tokens | Non-cryptographic random tokens; permissive CORS gateways | CSPRNG for all secrets; no cross-origin gateway in core | Autofill-Job-apply (to avoid) |
| User experience | Developer-centric setup, companion services, API keys | Bangla guided onboarding; local mode default; advanced cloud setup optional | OpenApply, auto-fill-v1 (to avoid) |
| Bangla field coverage | Incomplete or portal-specific alias coverage | Canonical schema + versioned bilingual alias dictionary + site fixtures | Autofill-Job-apply |
| Dynamic forms | Uneven support for dynamic widgets across portals | Adapter architecture + confidence-based matching + explicit user review | ExxML/AutoApply, Autograph |
| Document handling | Variable file storage and encryption coverage | Encrypted local document vault; user-selected file attach only | SmartForm |
| Recovery | Backup/recovery semantics unclear in references | Encrypted export/restore, versioned schema, recovery warning, optional recovery key | KeePassXC (concepts) |
| Transparency | Some tools perform AI or third-party processing | No mandatory AI, no telemetry by default, clear privacy notice | job-app-autofiller (to avoid) |
| Cost | Cloud/AI/companion dependencies create cost pressure | No mandatory hosted backend or API; local core; optional BYOS | — |

---

## 7. Module → Reference Learning Map (consolidated)

| AbedonFill module | Learn from | Primary caution |
|---|---|---|
| `src/core/crypto/` | KeePassXC | Concepts only; GPL — do not copy code |
| `src/core/vault/` (schema) | auto-fill-v1 | Avoid its RLS model |
| `src/core/vault/` (at-rest) | — (design gap in all references) | Build encrypted-at-rest from the start |
| `src/core/backup/` | SmartForm, KeePassXC | Encrypted export must be the default |
| `src/core/database/` | SmartForm | IndexedDB/Dexie without plaintext sensitive records |
| `src/autofill/matching/` | Autofill-Job-apply, SmartForm | Alias dictionary must be versioned + tested |
| `src/autofill/detection/` | ExxML/AutoApply | No debugger permission |
| `src/autofill/engine/` | Autograph, ExxML/AutoApply | No auto-submit, ever |
| `src/autofill/adapters/` | Autograph, Autofill-Job-apply | No hard-coded personal data in adapters |
| `src/providers/` | OpenApply, auto-fill-v1 | Provider optional; no secret in the extension |
| `src/design-system/`, `src/options/` | SmartForm, FormFilla | No jargon in user-facing copy |
| `src/popup/`, `src/sidepanel/` | QuickApply, FormFilla | Small surface; status + actions only |

---

## 8. Platform and Standards References

Non-code references that constrain the design (see PRD §14.8):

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

---

## 9. Outstanding Reference Work

These items must be completed before the corresponding phase, and are **not** covered by this document today:

1. **License and maintenance audit** of every reference repository listed above (exact license, last release, open security issues, dependency health). Required before Phase 0 completes.
2. **Bangladesh portal fixture capture** — sanitized DOM fixtures for Teletalk-style forms, to support PRD FR-013 and Phase 5.
3. **Argon2id library selection** — a specific implementation must be chosen and audited (PRD §9.1 requires version, parameters, and salt to be recorded in vault metadata).
4. **Accessibility baseline** — WCAG 2.2 AA mapping onto our component inventory before Phase 1 sign-off.

---

*Companion documents: `docs/PRD.md` (requirements), `docs/ARCHITECTURE.md` (technical design).*
