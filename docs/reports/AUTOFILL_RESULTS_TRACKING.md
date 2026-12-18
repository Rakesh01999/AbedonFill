# One-Click Autofill Results & Field Tracking

Date: 2026-12-18. Popup UX and result-reporting only; the one-click fill policy
was not changed. No form was submitted and no applicant values are shown.

## 1. What the Reference tracking interaction does

The Reference popup shows a toast after autofill: a full-screen translucent
overlay with a bottom sheet that slides up, a summary count, a list of filled
fields with their **values**, a close button and backdrop-click dismissal.

Useful ideas kept: bottom-anchored summary, expandable detail, explicit close,
field-level list.

Deliberately not copied: the overlay, its layout/styling, per-field values
(a privacy risk), and its field-status model. The AbedonFill version is an
inline fixed-bottom Forest Green drawer with status-only rows.

## 2. Original AbedonFill UI

- Compact bottom bar: check/warning badge, “Autofill results”, and
  `filled · skipped · failed` counts.
- `Details` / `Hide` toggle with `aria-expanded` and `aria-controls`.
- Expanded view: six count tiles (Detected, Matched, Filled, Skipped, Failed,
  Excluded), then grouped rows:
  - Successfully filled
  - Matched but skipped
  - Unmatched
  - Failed
  - Excluded for safety
- Each row shows the page field label, the matched profile field (localized),
  and a short status/reason. Values are never shown.
- Starts collapsed so the primary Autofill action stays usable; opens
  automatically only when something failed.
- Cleared on profile change, vault lock and tab activation, so stale results
  are never shown for another page.
- English and Bangla via the existing catalog; status is text, not colour only.

## 3. Files changed

| File | Why |
|---|---|
| `src/shared/autofill-result.ts` (new) | Typed report model and `buildAutofillReport()` - one source of truth for counts/groups. |
| `src/popup/autofill-results.tsx` (new) | The results drawer component. |
| `src/popup/main.tsx` | Builds the report from the same one-click run, clears stale state, renders the drawer. |
| `src/popup/index.html` | Drawer styles and the bottom padding offset. |
| `src/autofill/engine/fill-plan.ts` | Adds `reasonCode` and `confidence` to plan entries. |
| `src/background/service-worker.ts` | Reports every matched field (including no-value/low-confidence fallbacks) and aggregates per-frame failures. |
| `src/shared/autofill-client.ts` | `FillOutcome` carries `failures`/`frameErrors`. |
| `src/localization/i18n.ts` | English/Bangla result, reason and group strings. |
| `tests/unit/autofill/autofill-result.test.ts` (new) | Count/group/never-infer-success tests. |
| `tests/e2e/autofill-workflow.test.ts` | Verifies the drawer, collapse/expand, no values, no duplicate panel, Bangla and 320px layout. |

## 4. Result data flow

```
content script inspectPage()
  -> FieldDescriptor[] (label, name, id, type, frameId, record info)
service worker GET_FILL_PLAN
  -> matchAllFields() -> generateFillPlan()
  -> FillPlanEntry[] (canonical, label, status, reasonCode, confidence, descriptor)
popup one-click policy
  -> fills Confirmed + high-confidence sensitive entries
service worker EXECUTE_FILL_APPROVED
  -> per-frame writer results { filled, skipped, needsReview, failed, failures }
popup buildAutofillReport(plan, metadata, outcome)
  -> AutofillReport { counts + per-field statuses }
AutofillResults drawer
```

Filled is derived from actual writer outcomes (`Confirmed` minus failures and
unreachable frames), never from the matched count. Policy skips such as
“existing value preserved” are shown as skipped, not failed.

## 5. Collapsed and expanded states

**Collapsed:** 56 px bottom bar with a green check (or amber warning), the
title, `N filled · N skipped · N failed`, and a `Details` button. It overlays the
bottom of the popup but leaves the primary action above it usable.

**Expanded:** the same bar stays at the bottom; a scrollable region opens above
it (max 76vh) with the six count tiles and grouped rows. Each row is
`page field label` / `matched profile field` / `status`. `Hide` collapses it.

## 6. Chromium verification

Playwright, real built extension, local fixture:

- One click filled 11 fields; the report showed detected 16, matched 13,
  filled 11, skipped 2, failed 0, unmatched 1, excluded 2 (password and
  CAPTCHA).
- Text, email, phone, date, textarea, select, radio, React-controlled input,
  iframe field and dynamically rendered field were filled.
- Password and CAPTCHA stayed empty; the form was not submitted.
- The drawer expanded and collapsed; a second Autofill click replaced the
  report (one `.results` element, no stacking).
- The drawer text contained no email, phone or applicant name values.
- Bangla UI showed `অটোফিলের ফলাফল` and the Bangla groups; at a 320 px viewport
  the body stayed within its designed 320 px width.
- The Side Panel diagnostic still inspected and filled the same fixture.

## 7. Build, typecheck and tests

- `npx tsc --noEmit` - pass.
- `npm run build` - pass.
- Autofill unit suite - 186/186 pass.
- `npx playwright test tests/e2e/autofill-workflow.test.ts` - pass.
- Full `npm test` - 32 failed / 235 passed; the 32 failures are the pre-existing
  vault-timeout tests, unchanged.

## 7a. Validation pass fixes

- **Frame-keyed failure attribution:** failures are now keyed by
  `frameId:fieldId`. Two fields with the same per-frame descriptor id can no
  longer mark each other failed. An explicit field failure wins over a frame
  error, so one field is never counted twice.
- **Synchronous in-flight guard:** `handleAutofill` uses a ref, not only React
  state, so two clicks dispatched in the same task still run exactly one fill.
- Tests added: frame isolation/double-count prevention; summary reconciliation
  (`filled + skipped + failed = matched`, `matched + unmatched + excluded =
  detected`); payment/CVV/consent exclusions; e2e clearing on profile change,
  tab switch and a simulated lock broadcast; duplicate-click single execution;
  existing-value preservation in the browser.
- The lock-broadcast check uses the real session-storage event because
  Convenience Mode intentionally refuses `VAULT_LOCK`.


## 8. Remaining limitations

- The expanded drawer overlays the popup content by design; collapse it to use
  the action behind it.
- Field labels come from the page, so they are not translated by AbedonFill.
- Custom widgets that cannot be written are reported as failed/skipped with a
  reason; they are not magically supported.
- Cross-origin frames without host permission are reported as frame errors.
- The exact demo form was not re-run after this drawer-only change; its fill
  behaviour is unchanged by the popup UI.
