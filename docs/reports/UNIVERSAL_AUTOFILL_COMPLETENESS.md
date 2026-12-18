# Universal Autofill Completeness & One-Click Workflow

Date: 2026-12-18. Primary repository only. Every test value was fake; no form
was submitted.

## 1. Demo-form failure: exact root cause

Target: `file:///E:/tmp/autofill-job-apply/demo-form.html`.

The extension could not run on the page at all:

`ensureHostPermissionForUrl()` accepted only `http:`/`https:` and threw
“AbedonFill cannot run on browser or extension pages” for `file:` URLs.
`manifest.json` also had no `file://` host permission, and Chrome's `activeTab`
grant does not cover local files. Chrome additionally requires the
per-extension **“Allow access to file URLs”** toggle on `chrome://extensions`.

So the failure was a local-file permission/injection issue, not a form-detection
issue. Once file access is granted, the page was detected and filled.

Secondary defects found while tracing the same form:

- matching used only `field.label` (many fields had no label);
- Bangla pseudo-aliases such as `district_bn` collided with `name_bn`;
- `Care Of` / `Post Office` were mapped to the present address even in the
  permanent block;
- `flattenProfile()` only resolved education by an explicit `level`, so
  imported records without one produced empty SSC/HSC/Graduation/Masters rows;
- the popup required review/approval before filling sensitive fields.

## 2. Per-field results on the exact demo form

Profile used: complete synthetic data (all values fake).

| Measure | Result |
|---|---:|
| Detected eligible fields | 50 |
| Matched | 49 |
| Unmatched | 0 |
| Intentionally excluded | 1 (terms-agreement checkbox) |
| Planned entries | 49 |
| **Successfully filled** | **46** |
| **Skipped** | **3** |
| **Failed** | **0** |
| Form submitted | No (`window.__submitted === false`) |

Filled (46): all personal fields (English/Bangla name, parents, DOB, gender,
religion, blood group, NID, birth registration, passport, email, mobile,
confirm mobile, marital status), all present/permanent address subfields,
all SSC/HSC/Graduation/Masters board/roll/result/year/institute/degree fields,
and the computer-efficiency select.

Skipped (3):

| Field | Reason |
|---|---|
| Spouse Name | No saved value in the profile. |
| Same as Present Address (checkbox) | Not a profile value; low confidence, so it is never checked automatically. |
| Typing-speed select | Medium-confidence match; the one-click policy only fills high-confidence matches. |

Excluded (1): the statutory “information is true” agreement checkbox. Consent
checkboxes are never checked on the user's behalf.

## 3. Files changed

**Autofill core:** `src/autofill/detection/inspector.ts`,
`src/autofill/matching/matcher.ts`,
`src/autofill/matching/alias-dictionary.ts`,
`src/autofill/matching/field-signature.ts` (new),
`src/autofill/mapping-overrides.ts` (new),
`src/autofill/field-policy.ts` (new),
`src/autofill/engine/fill-plan.ts`,
`src/content/writer.ts`, `src/content/content-script.ts`,
`src/background/service-worker.ts`, `src/shared/autofill-client.ts`.

**UI:** `src/popup/main.tsx`, `src/popup/index.html`,
`src/sidepanel/main.tsx`, `src/sidepanel/index.html`,
`src/options/main.tsx`, `src/options/index.html`,
`src/options/application-filters.ts` (new),
`src/localization/i18n.ts`.

**Permissions/build:** `manifest.json` (`file:///*` optional host),
`vite.content.config.ts` (`publicDir: false`), `package.json`/lock
(removed unused `hash-wasm`, `zod`, `lucide-react`), removed unused
`public/vendor/tesseract/tesseract-core-lstm.wasm`.

**Tests:** `tests/unit/autofill/writer.test.ts`,
`tests/unit/autofill/matching/generic-matching.test.ts`,
`tests/unit/autofill/repeated-records.test.ts`,
`tests/unit/options/application-filters.test.ts`,
`tests/e2e/autofill-workflow.test.ts`,
`tests/fixtures/autofill-form.html`, `tests/fixtures/autofill-frame.html`,
and alias-dictionary expectations.

**Docs:** `docs/ARCHITECTURE.md`, `docs/PROJECT_STRUCTURE.md`,
`docs/TASKS.md`, this report.

## 4. Generic field coverage

- Detection: inputs, textareas, selects, radios, checkboxes, file inputs and
  contenteditable across the document and open shadow roots; hidden/disabled
  controls skipped; labels from `label[for]`, wrapping labels, `aria-label`,
  `aria-labelledby`, `fieldset/legend`, preceding labels and text.
- Matching signals: label, autocomplete, placeholder, name, id and option text,
  with type/context adjustments and Bangla/English variants.
- Context-aware address mapping distinguishes Present and Permanent segments.
- Custom profile fields are matched automatically when their key overlaps the
  field's label/name.
- Unmatched fields are listed in the Side Panel with a per-site reusable
  mapping selector. No value is fabricated.

## 5. Repeated records

`FieldDescriptor` now carries `recordIndex`/`recordKind`, detected from
`education[1][…]`-style names or the ordinal of the record container.
`flattenProfile()` exposes `educationRecords` and `experienceRecords`, and the
fill planner resolves the Nth record for generic education/experience
canonicals. Unit tests cover both index detection and value resolution.

## 6. Local HTML permission requirements

1. `chrome://extensions` → AbedonFill → enable **Allow access to file URLs**
   (Chrome requirement, cannot be automated by the extension).
2. Grant the `file:///*` host permission. It is declared as optional in the
   manifest and requested when the user clicks Autofill on a file page.

`activeTab` alone is not sufficient for `file://` pages.

## 7. Extension size before/after

Measured from the actual `dist/` output:

| | Before | After |
|---|---:|---:|
| Unpacked extension | 21.68 MB | **8.49 MB** |
| Distribution ZIP | 10.73 MB | **4.46 MB** |

The Windows Companion package is separate: ≈34.7 MB zipped (it bundles its own
`node.exe`). These numbers are not combined.

## 8. Largest assets after optimization

| Asset | Size |
|---|---:|
| `tesseract-core-lstm.wasm.js` | 3,938,559 B |
| `eng.traineddata.gz` | 1,984,273 B |
| `pdf.worker.min.js` | 1,087,233 B |
| `ben.traineddata.gz` | 551,932 B |
| `pdf.min.js` | 320,025 B |
| JS total (all chunks) | 739,482 B |

Vendor totals: Tesseract 6.67 MB, PDF.js 1.34 MB, QR 24 KB.

## 9. Performance measurements

| Scenario | Result |
|---|---|
| Popup cold ready (includes vault init) | 199–258 ms |
| Popup DOMContentLoaded | 158–198 ms |
| Autofill on the local fixture | 160–335 ms typical; one 2.1 s outlier |
| Autofill on the exact demo form (50 fields) | 246–275 ms |
| First OCR run (eng+ben, small canvas) | 395 ms |
| OCR/PDF assets requested at popup startup | None |

OCR stays lazy: `tesseract.min.js` is injected only when a PDF has no text
layer. Network tracing showed only `tesseract.min.js`, `worker.min.js`,
`tesseract-core-lstm.wasm.js` and the trained data during OCR. Normal autofill
never requests them.

## 10. Duplicate/dead code removed

- The content-script build was re-copying `public/` into `dist/assets/vendor`,
  duplicating **10.96 MB** of vendor files. Fixed with `publicDir: false`.
- Removed the unused `tesseract-core-lstm.wasm` (**2.86 MB**) after tracing
  proved Tesseract requests only `tesseract-core-lstm.wasm.js`.
- Removed unused npm dependencies `hash-wasm`, `zod`, `lucide-react`.
- Removed the popup review/mapping UI and its CSS/i18n keys after the one-click
  change.
- `src/autofill/matching/confidence.ts` remains a duplicate unused classifier
  (two test suites import it); it is not in the production bundle.

## 11. Build and test results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass |
| `npm run build` | Pass |
| Autofill unit suite | 183/183 pass |
| Tracker filter unit tests | 5/5 pass |
| Popup/Side Panel Playwright e2e | Pass |
| Full `npm test` | 32 failed / 232 passed after pruning unused dependencies — the same pre-existing vault-timeout failures; no new failures |

## 12. Remaining genuine limitations

- Closed shadow roots, cross-origin frames without host permission, canvas
  fields and exotic custom widgets remain inaccessible.
- Repeated-section filling depends on recognizable record containers or
  indexed names.
- `file://` access needs the Chrome toggle once per extension install.
- Dependent selects that update asynchronously may need a second click.
- File uploads require explicit user selection; they are never automated.
- The exact demo form was tested on Windows Chromium; other browsers were not.
