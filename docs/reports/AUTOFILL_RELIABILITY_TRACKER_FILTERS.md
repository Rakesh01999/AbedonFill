# Autofill Reliability & Tracker Filters

Date: 2026-12-18. Primary repository only; no submissions were made and every
test value was fake.

## 1. Root causes

| Symptom | Root cause |
|---|---|
| Popup had no "Autofill this page" action | The popup only offered a separate Inspect step and a later Fill button. The handlers existed, but the primary one-click action was missing. |
| Side Panel Inspect missed fields | `inspectPage()` queried only `input, textarea, select` in the top-frame light DOM. No shadow roots, no iframes, no computed-visibility filtering. |
| Detected fields never matched | `matchField()` used only `field.label`. A field with a placeholder/name/autocomplete but no label could never match. Labels also sometimes included a `<select>`'s option text. |
| Filling failed or filled the wrong element | The writer re-found elements only by id/name/label; fields without those (or inside shadow roots) were lost. The overwrite check read the `value` attribute instead of the live property. Multiple candidates for one field could write twice. Checkbox/radio/select/contenteditable/date handling was incomplete, and fill errors were only counted, not reported. |
| Fill after navigation failed | `EXECUTE_FILL_APPROVED` assumed the content script from inspection was still present. |
| Tracker filters lacked controls | Search/status/sort worked together, but there was no Clear filters, no active-filter display, and no filtered empty state. |

## 2. Changes

- `src/autofill/detection/inspector.ts` — full rewrite of detection: open shadow
  roots, computed visibility, aria-hidden, contenteditable, autocomplete,
  maxLength, order/frame metadata, accessible-label precedence, select option
  text excluded from labels, radio group heading detection, and element
  re-location for the writer.
- `src/autofill/matching/matcher.ts` — composite signals (label, autocomplete,
  placeholder, name, id, option text) with weights; punctuation-tolerant
  scoring; generic-word protection; type/context adjustments; one best
  candidate per field plus alternatives.
- `src/autofill/field-policy.ts` (new) — shared sensitive-field list, hard-skip
  policy (password/CAPTCHA/OTP/payment/file/hidden/disabled/readonly), date
  normalization and option matching.
- `src/autofill/matching/alias-dictionary.ts` — punctuation-tolerant
  normalization, deduplicated aliases, first/last name, state/city, telephone,
  NID/passport, summary and other common aliases.
- `src/autofill/engine/fill-plan.ts` — value normalization, option/date/email
  validation, hard skips, sensitive-review masking, maxLength checks, no
  duplicate field writes.
- `src/content/writer.ts` — native prototype setters, live-value overwrite
  protection, select/radio/checkbox/contenteditable/date support, validity
  rollback, focus/blur, per-field failure reasons, no value logging.
- `src/content/content-script.ts` — returns failure details.
- `src/background/service-worker.ts` — all-frames inspection with main-frame
  fallback, 500 ms retry for empty dynamic pages, detected/matched counts,
  per-frame fill aggregation, content re-injection before a main-frame retry.
- `src/shared/autofill-client.ts` — exposes counts and failed-field results.
- `src/popup/main.tsx` — primary "Autofill this page" action that fills
  Confirmed fields and keeps Needs-review entries for explicit approval.
- `src/sidepanel/main.tsx` + `index.html` — matched-field review with approve
  checkboxes, detected/matched/unmatched summary and fill results.
- `src/options/application-filters.ts` (new) + `src/options/main.tsx` +
  `index.html` + `i18n.ts` — active-filter chips, true Clear filters, filtered
  empty state, compact styles.
- `docs/ARCHITECTURE.md`, `docs/TASKS.md`, `docs/PROJECT_STRUCTURE.md`.
- Tests: `tests/unit/autofill/writer.test.ts`,
  `tests/unit/autofill/matching/generic-matching.test.ts`,
  `tests/unit/options/application-filters.test.ts`,
  `tests/e2e/autofill-workflow.test.ts`,
  `tests/fixtures/autofill-form.html`, `tests/fixtures/autofill-frame.html`.

## 3. Popup workflow results

Verified in the built extension loaded in Chromium:

- "Autofill this page" inspected, planned, and filled 5 of 8 fields.
- Remaining 3 sensitive fields appeared as review rows with approve boxes.
- Approving them and pressing "Fill the form" filled full name, DOB and gender.
- Password and CAPTCHA stayed empty; the form was not submitted.
- A React-controlled input received the value through the native setter (its
  controlled state updated).
- A field inside a same-origin iframe and a field rendered after load were
  both filled.
- Popup and Side Panel were both exercised by the committed e2e test.

## 4. Inspect detection results

Real public pages (actual modules, fake profile, no submission):

| Page | Detected | Planned/filled | Notes |
|---|---|---|---|
| https://httpbin.org/forms/post | 10 | 3 | Customer name → full name, telephone → mobile, e-mail → email. |
| https://www.selenium.dev/selenium/web/web-form.html | 13 | 0 | Password detected but skipped; generic demo fields have no profile meaning, so nothing was guessed. |
| https://www.roboform.com/filling-test-all-fields | 40 | 10 | Cryptic legacy names; filled title, last/full name, company, position, address lines, city, zip, gender. |

Local fixture: Side Panel detected 12 fields, matched 9 (full name, email,
phone, DOB, address, district, gender, summary, embedded frame phone).

## 5. Actual filling results

- Text/email/tel/date/textarea: filled through native setters.
- Select: matched by value or label.
- Radio: clicked the matching option.
- Checkbox: clicked only to check, never to uncheck a user choice.
- Contenteditable: filled in unit tests.
- Shadow DOM: filled in unit tests.
- Same-origin iframe: filled in the extension e2e test.
- Existing non-empty values are not overwritten.
- Partial results and per-field failure reasons are returned.

## 6. Website-specific limitations

- Cross-origin iframes need host access for that origin; without it the service
  worker falls back to the top frame.
- Closed shadow roots are inaccessible.
- Custom ARIA widgets, rich-text editors and canvas-based fields may not fill.
- Repeated education/experience blocks still use the first flattened record.
- File uploads are never filled (browser security).
- Some frameworks ignore synthetic events; the native setter covers the common
  React/Vue pattern but cannot guarantee every widget.

## 7. Tracker filter results

Verified in the loaded extension:

- 3 applications → search "developer" = 2 → + status Applied = 1.
- Active chips showed the search and status.
- Clear filters reset search, status (`all`) and sort (`updated-desc`), and the
  list returned to 3 immediately.
- Custom sort showed its chip and sorted correctly.
- A no-match search showed the filtered empty state; its Clear filters button
  restored all rows.

## 8. Build and test results

- `npx tsc --noEmit` — pass.
- `npm run build` — pass.
- Autofill + tracker unit suites — 186/186 pass.
- `npx playwright test tests/e2e/autofill-workflow.test.ts` — pass.
- Full `npm test` — 32 failed / 1646 passed; all 32 failures are the
  pre-existing vault timeout tests plus test files discovered inside
  `node_modules` (the alias-dictionary failures are now fixed). No new failures.

## 9. Remaining issues

- Cross-origin iframe support depends on per-origin host permission.
- Dynamic dependent dropdowns that update asynchronously may need a second
  fill pass.
- Repeated section filling is still limited to the first record.
- The full e2e requires a built `dist/` and a desktop Chromium session.

---

## Current status (added 2026-12-18, documentation audit)

Implementation record, not a live status report. Two notes have moved since it
was written: alias-dictionary tests now pass, and the current `npm test`
baseline is red because the vault suites time out against the IndexedDB mock
(see [DOCUMENTATION_AUDIT.md](DOCUMENTATION_AUDIT.md)). Repeated-section
filling has since been extended by the NDR work (bounded passes and record
indexing), verified live in [TELETALK_NDR_AUTOFILL.md](TELETALK_NDR_AUTOFILL.md).
