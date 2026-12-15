# Feature Mapping: `auto-fill-v1` → AbedonFill

AbedonFill target capabilities are read from `E:\work\AbedonFill\src` (adapters,
inspector, matcher, writer, vault, repositories) and `manifest.json`/`package.json`.
Legend: **Have** = AbedonFill already implements; **Partial** = exists but less
complete; **Gap** = missing in AbedonFill; **N/A** = intentionally not wanted.

## Storage & privacy

| Reference feature | AbedonFill status | Notes |
| --- | --- | --- |
| Supabase remote storage | N/A (Gap by design) | AbedonFill is local-first; no remote DB. |
| Credentials in `chrome.storage.local` | Have (different) | AbedonFill uses local vault; no anon key. |
| None of these: encryption at rest | Have | `core/crypto/crypto.ts`, encrypted IndexedDB (`core/database/dexie.ts`). |
| Passphrase-protected access | Have | Vault + canonical schema (`core/vault/`). |
| Multiple profiles | Have | `core/repositories/profiles.ts`. |
| Documents / education / experience | Have | `documents.ts`, `education.ts`, `experience.ts`. |
| Backup export | Have | `core/backup/export.ts`. |

Conclusion: the reference's storage layer is not a foundation; AbedonFill's is
stronger and should be kept.

## Form matching & filling

| Reference feature | AbedonFill status | Notes |
| --- | --- | --- |
| Alias dictionary | Have | `autofill/matching/alias-dictionary.ts`. |
| Scored matcher | Have | `autofill/matching/matcher.ts`, `confidence.ts`. |
| Field inspection | Have | `autofill/detection/inspector.ts`. |
| Fill planning | Have | `autofill/engine/fill-plan.ts`. |
| Value writing with native setter + events | Have | `content/writer.ts`. |
| Site adapter registry | Have | `autofill/adapters/registry.ts`, `adapter.ts`. |
| Teletalk-specific mapping | Have | `adapters/teletalk/teletalk.adapter.ts`, `teletalk-mapping.ts`. |
| Multi-frame orchestration | Partial | Reference enumerates all frames; confirm AbedonFill's service worker does the same. |
| Section-toggle checkboxes (`if_applicable_*`) | Gap | Reference ticks HSC/GRA/MAS checkboxes to reveal dependent fields. |
| Iterative retry for dynamic selects | Gap/Partial | Reference re-tries selects with no option yet; verify in AbedonFill. |
| Green-border visual feedback | Gap | Minor UX nicety. |
| Bangla-English field labels | Have | `localization/` modules. |

## UI & workflow

| Reference feature | AbedonFill status | Notes |
| --- | --- | --- |
| Approve-before-fill review UI | Have (per goals) | AbedonFill targets Inspect → Review → Approve → Fill. |
| Popup quick-fill by mobile | Partial | AbedonFill uses profile selection, not mobile lookup. |
| Full CRUD data manager page | Have | `options/` React app. |
| JSON import/export of a record | Have | `core/backup/export.ts`; confirm per-record import. |
| Custom key/value fields | Have/Partial | Vault custom fields; verify import aliases. |
| Bangla-aware reference data (districts, boards) | Have | `localization/bd-reference-data.ts`. |

## Highest-value things to port

1. **Section-toggle logic** (`if_applicable_*`) from `content.ts` (lines ~212–228).
2. **Iterative fill loop with select retry** if AbedonFill's engine lacks it.
3. **Grouped-field scoring** (`ssc_`/`present_` context + label matching) as extra
   aliases/heuristics in AbedonFill's matcher.
4. **Native value setter + `input`/`change`/`blur`** technique (likely already used).

## Things to explicitly NOT port

- Supabase storage, anon-key handling, open RLS SQL, `<all_urls>` content
  injection, plaintext credential storage.
