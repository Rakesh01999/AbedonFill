# Documentation Audit & Reconciliation

**Date:** 2026-12-18
**Scope:** `docs/ARCHITECTURE.md`, `docs/PROJECT_STRUCTURE.md`,
`docs/DEVELOPMENT_WORKFLOW.md`, `docs/PRD.md`, plus `public/icons/README.md`.
**Constraint:** documentation only — no application source code was changed.
`LICENSE` and `docs/PRIVACY.md` were not touched.

## Methodology

1. Treated `src/`, `manifest.json`, `package.json`, `vite.config.ts`,
   `vitest.config.ts` and `vitest.setup.ts` as the source of truth.
2. Read each as-built document and checked every verifiable claim
   (permissions, scripts, DB version, module usage, test baseline, icons).
3. Ran `npm test` to capture the current baseline instead of trusting the
   failure list written into older docs.
4. Corrected only statements that are demonstrably false; left requirements
   intent (`docs/PRD.md`) intact.

## Verdict

- `docs/ARCHITECTURE.md` — accurate overall; five stale details corrected.
- `docs/PROJECT_STRUCTURE.md` — accurate overall; seven stale details corrected.
- `docs/DEVELOPMENT_WORKFLOW.md` — most drifted document; eight corrections.
- `docs/PRD.md` — requirements intent, not an as-built description. It is
  deliberately not rewritten; where it disagrees with code, the code wins.
- `public/icons/README.md` — claimed transparent placeholders; the icons are
  real supplied artwork.

## Findings and corrections

### ARCHITECTURE.md

| # | Claim | Reality | Fix |
|---|---|---|---|
| 1 | Diagram says the worker uses *dynamic imports* for matcher/registry/fill-plan/repository | `src/background/service-worker.ts` uses static imports (comment at lines 3–4 explains Vite's preload helper breaks in a worker) | Diagram updated to "static imports" |
| 2 | Manifest permissions are `storage, activeTab, sidePanel, scripting` | Also `alarms` (auto-lock) and `nativeMessaging` (companion host) | Added |
| 3 | Optional host permissions are http/https | Also `file:///*` | Added |
| 4 | Icons are transparent placeholders | Real artwork is present at 16×16, 48×48, 128×128 | Corrected |
| 5 | "No network communication exists in `src/` (no fetch/XHR/WebSocket/URLs)" | `src/shared/sms-gateway-client.ts` calls `fetch()` against the user's own local gateway (lines 138, 162); `companion-client.ts` uses `chrome.runtime.connectNative` | Reworded: no remote/third-party network, only the optional local SMS gateway / native host |
| 6 | `chrome.storage.local` stores only language + vault settings | Also active profile id, last options page, SMS gateway URL and saved field-mapping overrides | Listed as non-sensitive preference keys |
| 7 | `hash-wasm` is in `package.json` | It has been removed from dependencies | Removed |

### PROJECT_STRUCTURE.md

| # | Claim | Reality | Fix |
|---|---|---|---|
| 1 | Manifest permissions `storage, activeTab, sidePanel, scripting, alarms` | Also `nativeMessaging`; optional hosts also include `file:///*` | Added |
| 2 | `package.json` scripts are `dev, build, preview, test` | Also `test:gateway` (`npm --prefix companion/sms-gateway test`) | Added |
| 3 | `vitest.config.ts` excludes `tests/e2e/**` | It also excludes `**/companion/**`, and because it overrides Vitest's defaults it does **not** exclude `node_modules` (third-party spec files get collected and fail) | Documented |
| 4 | Icons are transparent placeholders | Real artwork supplied | Corrected |
| 5 | `teletalk-mapping.ts` is "not imported anywhere" | Imported by `teletalk.adapter.ts` (`TELETALK_SELECT_GATES`, `resolveTeletalkFieldKey`) | Corrected |
| 6 | `matcher.ts` "matches the label only; the name attribute is not matched" | It builds weighted signals from label, autocomplete, placeholder, name, id, option text and input type | Corrected |
| 7 | Known test issues: `vault-ui.test.ts` needs `@testing-library/react`; alias-dictionary tests fail | Both currently pass (the vault-ui test body is empty). Current failures are the vault suites timing out and a truncated test file | Replaced with the current baseline |
| 8 | E2E described generically | Four specs exist: `vault-browser`, `teletalk-adapter`, `backup-restore-browser`, `autofill-workflow` | Listed |

### DEVELOPMENT_WORKFLOW.md

| # | Claim | Reality | Fix |
|---|---|---|---|
| 1 | Dexie DB `AbedonFillVault` v1 | `DATABASE_VERSION = 2` in `src/core/database/dexie.ts` (v2 adds `applications`) | Corrected |
| 2 | Declared-but-unused deps: `hash-wasm`, `zod`, `lucide-react` | All three are no longer declared. `jsdom` is installed but unused (tests run in `happy-dom`) | Corrected |
| 3 | `npm run build` is `tsc && vite build` | It is `tsc && vite build && vite build --config vite.content.config.ts` | Corrected |
| 4 | No icons are declared in the manifest | `icons` and `action.default_icon` are declared and real artwork exists | Corrected |
| 5 | Manifest permissions are `storage, activeTab, sidePanel, scripting` | Also `alarms`, `nativeMessaging`; optional hosts include `file:///*` | Corrected |
| 6 | Known failures: alias-dictionary, `vault-ui.test.ts` | Both pass now; the baseline is different (below) | Replaced |
| 7 | Commands table has no gateway test | `test:gateway` exists | Added |
| 8 | E2E specs: three | Four exist | Corrected |

### PRD.md

Requirements intent by design. No implementation claims were silently
rewritten. Known intent/implementation gaps remain documented in
`ARCHITECTURE.md` §8 and the AGENTS known-gaps list (BD reference data not
wired, Argon2id unimplemented, etc.).

## Test baseline (2026-12-18, `npm test`)

`30` test files collected: `21` passed, `9` failed. `276` tests: `244` passed,
`32` failed. Duration ≈ 77 s.

Failing suites and their causes:

| Suite | Result | Cause |
|---|---|---|
| `tests/unit/vault/vault-integration.test.ts` | 15 failed | 5 s test timeouts |
| `tests/unit/vault/vault-regression.test.ts` | 8 failed | 5 s test timeouts |
| `tests/unit/options/vault-state-sync.test.ts` | 6 failed | 5 s test timeouts |
| `tests/unit/vault/vault-init-test.test.ts` | 2 failed | 5 s test timeouts |
| `tests/unit/vault/vault-debug.test.ts` | 1 failed | 10 s `beforeEach` timeout on `db.profiles.clear()` |
| `tests/unit/vault/debug-test.test.ts` | suite error | File is truncated (missing closing braces) → esbuild "Unexpected end of file" |
| `node_modules/fraction.js/tests/fraction.test.js` | suite error | `describe is not defined`; collected because the vitest `exclude` list overrides the default `node_modules` exclusion |
| `node_modules/playwright-core/.../react/button.spec.ts` | suite error | Playwright spec collected by Vitest for the same reason |
| `node_modules/playwright-core/.../vue/button.spec.ts` | suite error | Same |

Assessment: none of these indicate a demonstrated defect in product code. They
are test-infrastructure debt: the hand-rolled IndexedDB mock in
`vitest.setup.ts` does not satisfy Dexie's open/upgrade protocol (operations
never settle), the vault suites do real PBKDF2 work per test, the Vitest
`exclude` list drops the default `node_modules` exclusion, and one test file is
incomplete. Until the mock is replaced (for example with `fake-indexeddb`),
vault behaviour is only meaningfully covered in the browser via Playwright.

## Known gaps retained (not papered over)

- `ProfilesRepository.create()` still falls back to
  `initialize('default-password')` when no key is set (unit tests rely on it).
- Argon2id is declared in types but unsupported by WebCrypto.
- `matching/confidence.ts` remains an unused duplicate classifier.
- BD reference data is still not wired into the forms.
- `AGENTS.md`'s known-gaps list is now itself stale, but it is gitignored,
  local-only developer instructions and was intentionally left alone.

---

# Follow-up: second reconciliation pass (2026-12-18)

Phase 2 covered every remaining documentation file in the repository, not just
the four as-built documents above.

## Inventory and disposition

| File | Purpose | Status found | Action |
|---|---|---|---|
| `README.md` (root) | Project entry point | **Missing** | **Created** |
| `docs/TASKS.md` | Task tracker/roadmap | Outdated and self-contradictory: duplicated Phase 1 block, false `[x]` claims (Argon2id, Tailwind/Shadcn, Zod, file-upload autofill, security audit), stale counts | **Rewritten and reconciled** |
| `docs/SECURITY.md` | Security policy | Mostly accurate; overstated Argon2id/recovery/audit claims | **Updated** |
| `docs/BACKUP-RESTORE.md` | Backup feature doc | Accurate | One caveat added (passphrase strength) |
| `docs/SUPPORTED-SITES.md` | Adapter documentation | Outdated (version/domains/mapping) | Reconciled in the previous pass; verified |
| `docs/PRD.md` | Requirements intent | Intent, not as-built | Retained |
| `docs/PRIVACY.md` | Privacy policy | Protected | Not modified |
| `docs/ARCHITECTURE.md` | As-built architecture | One internal contradiction (pages "talk to IndexedDB directly" vs worker-owned vault) | Minimal correction |
| `docs/PROJECT_STRUCTURE.md`, `docs/DEVELOPMENT_WORKFLOW.md` | As-built structure/workflow | Reconciled previously | Retained |
| `docs/reports/POST_IMPLEMENTATION_AUDIT.md` | Historical full audit | Dated snapshot | Current-status note appended |
| `docs/reports/REFERENCE_FEATURE_PARITY_AUDIT.md` | Parity snapshot | Counts predate SMS/CV implementation | Current-status note appended |
| `docs/reports/AUTOFILL_RELIABILITY_TRACKER_FILTERS.md` | Implementation record | Stale test/limits notes | Current-status note appended |
| `docs/reports/FEATURE_COMPLETION_IMPLEMENTATION.md` | CV/SMS implementation record | Verification uneven | Current-status note appended |
| `docs/reports/NATIVE_MESSAGING_COMPANION.md` | Companion implementation record | Remaining work | Current-status note appended |
| `docs/reports/UNIVERSAL_AUTOFILL_COMPLETENESS.md`, `TELETALK_NDR_AUTOFILL.md`, `AUTOFILL_RESULTS_TRACKING.md` | Implementation records | Accurate | Retained |
| `companion/host/README.md`, `companion/sms-gateway/README.md`, `companion/android-sms/README.md` | Installation/user guides | Accurate, including honest verification caveats | Retained |
| `public/vendor/README.md` | Vendored runtime provenance | Accurate | Retained |
| `public/icons/README.md` | Icon notes | Outdated | Corrected in the previous pass |
| `AGENTS.md` | Local-only agent instructions | Known-gaps list stale | Retained (gitignored); authoritative gaps moved to `TASKS.md` |
| `docs/AbedonFill_Detailed_Requirements_BN.docx` | Bangla requirements | Binary, intent | Excluded from editing |

**Totals:** 24 Markdown documents inspected (plus the binary `.docx`), 1 new
Markdown file created. After this pass the repository has 25 Markdown docs.

## TASKS reconciliation

The tracker now uses six explicit statuses (completed and verified;
implemented, verification pending; in progress; planned; deferred; blocked).
Reconciled counts: **55 ✅, 6 🟡, 1 🔵, 14 ⚪, 4 ⏸, 2 ⛔** tasks, plus the 6
architecture decisions (3 resolved, 1 planned, 1 deferred, 1 blocked). Notable
corrections:

- **Argon2id was marked complete; it is not implemented.** PBKDF2 is the only
  working KDF. `D-1`/`SEC-01` reopened.
- Tailwind/Shadcn and Zod were marked done; neither is used (hand-written CSS;
  hand-written runtime validation).
- File-upload autofill was listed inconsistently; it is not implemented.
- The formal security audit and release packaging were marked complete
  without evidence; now planned/in progress with the distribution blocker.
- Dynamic dropdowns, repeated sections and custom mapping were still open in
  the old checklist but are implemented; marked verified.
- The duplicated Phase 1 block was merged, preserving the later verification
  notes.
- A prioritized P0–P3 roadmap now carries the known gaps, including new IDs
  `TST-02..04`, `SEC-11..13`, `ARC-01..02`.

## Known gaps transferred into tracked documentation

- Vault test infrastructure and IndexedDB mock timeouts (`TST-02`).
- Vitest exclusion configuration collecting `node_modules` specs (`TST-03`).
- Truncated `debug-test.test.ts` and debug suites (`TST-04`).
- `ProfilesRepository.create()` default-password fallback (`SEC-11`).
- Backup passphrase policy and manifest KDF-parameter handling (`SEC-12`;
  code inspection confirms `restoreBackup` uses the manifest salt but calls
  `deriveKey` with the default iteration count).
- Argon2id (`SEC-01`).
- Recovery shares are not cryptographically meaningful (`SEC-08`/`SEC-13`;
  `recoverWithShares` re-derives from the passphrase only).
- Auto-lock/session verification and dead legacy session code (`SEC-04`).
- Unused duplicate confidence classifier (`ARC-01`).
- BD reference data not wired (`ARC-02`).
- Privacy threat-model verification, accessibility audit and security-audit
  sign-off (`REL-02`, `REL-03`, `REL-06`).
- Real-device SMS, Android build, macOS/Linux companion (`SMS-03`, `SMS-04`,
  `NM-04`).
- OCR accuracy on real scans (`CV-02`) and document-flow e2e (`VLT-04`).

## Validation results

- **Markdown links:** all local links in all 25 Markdown files resolve.
- **Commands:** `dev`, `build`, `preview`, `test` and `test:gateway` verified
  against `package.json`.
- **Task statuses:** checklist counts match the summary table (see above).
- **Obsolete workflows:** no living document describes a two-step popup
  approval/fill workflow. The side panel's "Fill confirmed fields" is its
  actual review flow, not the popup flow.
- **Protected files:** `LICENSE` and `docs/PRIVACY.md` unchanged; no source,
  test, dependency or configuration file was modified.

## Remaining unverified claims

- `PERF-01` package sizes were not re-measured (historical report evidence;
  no `dist/` build in this pass).
- Playwright e2e results were not rerun; the last recorded run is in the
  historical reports.
- OCR accuracy on real scans, real-device SMS/Android build and auto-lock
  browser behaviour require hardware or manual testing.

