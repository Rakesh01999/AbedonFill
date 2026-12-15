# Foundation Comparison: `auto-fill-v1` vs `Autofill-Job-apply`

Scope: choose the best existing foundation for AbedonFill from the two reference
extensions, using their actual source (read from `E:\tmp\auto-fill-v1` and
`E:\tmp\autofill-job-apply`). Neither reference repository was modified.

## Bottom line

**Neither reference should be AbedonFill's code foundation.** AbedonFill's own
codebase (`E:\work\AbedonFill`) is already the best foundation: React 19 + TS,
local encrypted IndexedDB vault, adapter registry with Teletalk mapping, matcher
with confidence scoring, and Vitest/Playwright tests.

If forced to pick between the two references:

1. **`Autofill-Job-apply`** is the better *domain reference* (Teletalk exact field
   map, multi-profile, bilingual fields, local-only storage).
2. **`auto-fill-v1`** is the better *code-quality reference* (small modular TS,
   clean matcher and multi-frame orchestration).

Use both for selective ideas; copy neither wholesale.

## Evaluation matrix

| Criterion | `auto-fill-v1` | `Autofill-Job-apply` | AbedonFill (own) |
| --- | --- | --- | --- |
| Stack | Vanilla TS + Vite | Vanilla JS, no build | React 19 + TS + Vite |
| Size | ~1,100 LOC / 6 modules | ~9,500 LOC / 29 files | Larger, modular |
| Storage | Supabase remote (plaintext) | `chrome.storage.local` (plaintext) | Encrypted IndexedDB vault |
| Encryption at rest | None | None | Yes (passphrase-derived key) |
| Privacy posture | Weak: open RLS, anon key in README | Local-only, but unencrypted PII | Strong: local-first, no host perms |
| Teletalk support | Generic heuristics only | Exact Teletalk name/id map | Adapter + mapping |
| Field taxonomy | Very complete (68 columns) | Complete education/BD reference data | Vault schema |
| Profile management | Single record table | Multiple profiles + JSON import/export | Profiles repository |
| UI | Hand-built DOM | Hand-built HTML/CSS/JS | React design system |
| Tests | None | None | Vitest + Playwright |
| License | **No LICENSE file** | README says MIT, **no LICENSE file in archive** | MIT |
| Extra features | Multi-frame fill | PDF OCR, SMS gateway, application history | Core product scope |
| Permissions | `<all_urls>` | `https://*/*` + tabs | `host_permissions: []`, activeTab |
| Maintainability | Good structure, tiny | Large monolith files (profiles.js ~1,800 lines) | Good structure |

## Why not `auto-fill-v1`

- Remote-first Supabase storage with `using (true)` RLS and a committed anon key
  (critical data exposure). AbedonFill is local-first and encrypted.
- Framework-free DOM UI; adopting it means rewriting AbedonFill's React UI.
- No LICENSE file, so wholesale reuse is legally unsafe without upstream consent.
- AbedonFill already exceeds it in matching structure, adapters, crypto and tests.

Keep from it: field-taxonomy checklist, grouped-field scoring, section-toggle
checkboxes, iterative select retry, multi-frame message pattern. Details in
`auto-fill-v1/FEATURE_MAPPING.md` and `auto-fill-v1/IMPLEMENTATION_GUIDE.md`.

## Why not `Autofill-Job-apply`

- Personal data (NID, addresses, phone) sits unencrypted in
  `chrome.storage.local`. AbedonFill's core requirement is encrypted local
  storage with a passphrase vault.
- No build system, no tests, no TypeScript; core files are large and monolithic.
- Broad `https://*/*` host permission and always-injected content script.
- README claims MIT but the archive contains no LICENSE file; provenance must be
  confirmed upstream before copying code.
- Its UI is plain HTML/CSS/JS, not compatible with AbedonFill's React design
  system.

Keep from it as ideas/reference data:
- `teletalk-mapping.js` exact name/id field map (valuable Teletalk coverage
  checklist).
- Education-level detection guards (SSC/HSC/Graduate/Masters) and "other"
  board/group disambiguation.
- GPA 4-vs-5 scale inference and paired result-input detection.
- Marital-status equivalence (`single`/`unmarried`) and BD districts/education
  reference data.
- Multi-profile UX and application-history concept.

Do not port: plaintext storage, OCR/SMS bridge attachments, always-on content
injection, or any file whose license is unconfirmed.

## Recommended path (fastest safe MVP)

1. Keep AbedonFill's architecture and vault; no migration.
2. Add the Teletalk exact-map coverage from `teletalk-mapping.js` into
   `src/autofill/adapters/teletalk/teletalk-mapping.ts`.
3. Add section-toggle, select retry and grouped-field scoring
   (`auto-fill-v1/IMPLEMENTATION_GUIDE.md`).
4. Add GPA-scale inference and education-level guards from the job-apply content
   script.
5. Cover each addition with Vitest unit tests and a Playwright Teletalk snapshot.

This gives the domain coverage of `Autofill-Job-apply` and the matching quality
of `auto-fill-v1` without inheriting either one's security or licensing debt.

## Verification notes

- Reference sources were inspected from `E:\tmp\auto-fill-v1` and
  `E:\tmp\autofill-job-apply`; no files in either were changed.
- `Autofill-Job-apply` git origin: `https://github.com/habib-sir/Autofill-Job-apply.git`.
- License status was verified by directory listing for LICENSE/COPYING/NOTICE:
  none found in either archive.
