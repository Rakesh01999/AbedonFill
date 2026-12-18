# Teletalk NDR Assistant Programmer Autofill

Date: 2026-12-18. Verified against the live public NDR application form in
Chromium with synthetic data. Nothing was submitted; the declaration was not
checked and the CAPTCHA was not filled.

## 1. Exact root causes

1. **The Teletalk exact field map was dead code.** The adapter only rewrote an
   existing candidate's alias, never its canonical, and the adapter was not
   registered for `teletalk.com.bd`. Real fields such as `quota`,
   `dep_status`, `if_applicable_mas`, `if_applicable_exp`, `gra_subject`,
   `gra_duration` and `job[n][…]` therefore had no working Teletalk mapping.
2. **The adapter only ran when the generic matcher already found something.**
   `quota`, `dep_status` and the Masters/Experience gates produced no generic
   candidate, so the adapter never saw them.
3. **Conditional sections were invisible at inspection time.** Selecting Yes
   for NID / birth registration / passport reveals the number inputs; a Result
   Type reveals the GPA input; the Masters and Experience checkboxes reveal
   whole sections. One-click had no bounded re-inspection pass.
4. **Dependent dropdowns had no options yet.** District→Upazila,
   institute→subject and exam→group load their options asynchronously. They
   were classified `Skipped` at plan time, and the writer did not wait/retry.
5. **Normalized plan values were being overwritten.** `enhanceFillPlanWithProfile`
   replaced the plan's normalized value with the raw profile value: `+880…`
   into an 11-digit phone field, `General` into a numeric quota option,
   `No` into departmental status, and `GPA` into a specific result scale.
6. **Hidden ancestors were treated as visible.** Visibility only checked the
   control itself, so fields inside `.hide` containers could be detected and
   filled before their section was active.
7. **Bangla pseudo-aliases collided.** Entries such as `district_bn` matched
   any field literally named `*_bn`, mapping the applicant's Bangla name to
   `fatherBn`.
8. **Result-scale ambiguity.** `GPA` matched `GPA(out of 4)` before
   `GPA(out of 5)` on SSC/HSC.

## 2. Fields that previously failed and why

| Field group | Previous result | Why |
|---|---|---|
| Mobile / confirm mobile | Skipped (`value-too-long`) | Profile stores `+880…`; the form is 11 digits. |
| Quota / Departmental Status | Unmatched | Adapter never ran without a generic candidate. |
| NID / BReg / Passport detail numbers | Not detected | Hidden until their Yes/No gate was selected. |
| Masters section | Not detected | Hidden behind “If Applicable”. |
| Job Experience rows 2+ | Not filled | No row existed until “ADD MORE” was clicked. |
| Upazila / Subject / Group | Skipped | Options load asynchronously after the parent select. |
| SSC/HSC result type | Wrong scale (`out of 4`) | First tied option won. |
| Bangla names / parents | Wrong or partial | `*_bn` pseudo-alias collision and weak language context. |
| Job start/end dates | Wrong (`dateOfBirth`) | `type=date` hint beat the experience-row context. |
| Employer address | Wrong (`email`) | “Address” matched a generic address field. |

## 3. Files changed

- `src/autofill/adapters/adapter.ts` — descriptor-aware enhancement and optional value normalization.
- `src/autofill/adapters/registry.ts` — register `teletalk.com.bd`.
- `src/autofill/adapters/teletalk/teletalk.adapter.ts` — exact Teletalk mapping, gates, indexed job rows, result-scale normalization.
- `src/autofill/adapters/teletalk/teletalk-mapping.ts` — corrected canonical map and indexed field patterns.
- `src/autofill/detection/inspector.ts` — ancestor-aware visibility, record context, repeated-section expansion.
- `src/autofill/matching/matcher.ts`, `alias-dictionary.ts` — language context, option scoring, Bangla alias cleanup.
- `src/autofill/field-policy.ts` — compact/token option matching, date month expansion.
- `src/autofill/engine/fill-plan.ts` — pending dependent options, local phone normalization, repeated-record values.
- `src/content/writer.ts` / `content-script.ts` — asynchronous dependent-dropdown retry and verified selection.
- `src/background/service-worker.ts` — adapter fallback on empty matches, record counts, value preservation, permanent/present address flattening.
- `src/shared/autofill-client.ts`, `src/popup/main.tsx` — repeated-section request and bounded follow-up passes.
- `src/localization/i18n.ts` and the autofill unit/e2e tests.
- `docs/ARCHITECTURE.md`, `docs/TASKS.md`.

## 4. Fields now filled

Live NDR form: **76 filled** across:

- Basic information: English/Bangla applicant, father and mother names, DOB, nationality, religion, gender, NID + number, birth registration + number, passport + number, marital status, mobile, confirm mobile, email, quota, departmental status.
- Present and permanent addresses: care of, village/road, district, upazila, post office, post code.
- Education: SSC/HSC examination, roll, group, board, result type, result, passing year; Graduation/Masters examination, institute, subject, result type, result, year, duration.
- Other qualifications: programming-skills select.
- Two Job Experience rows: designation, organization, start/end date, current-status checkbox and description.

Dependent selects verified: Dhaka→Savar, Khulna→Dumuria, institute→Computer Science & Engineering.

## 5. Fields still not filled

| Field | Outcome | Reason |
|---|---|---|
| Same as Present Address | Skipped | Deliberately not checked: it would overwrite the independently filled permanent address. |
| Office address (both job rows) | Skipped | The profile experience schema has no employer-address field. |
| Spouse name | Not filled | Marital status is Single and the profile spouse name is empty; the control stays hidden/inapplicable. |
| Employment type (both job rows) | Unmatched | No profile field describes regular/private employment type. |
| Verification CAPTCHA | Excluded | Protected field; never filled. |
| Declaration checkbox | Excluded | Consent must be given by the user. |
| Photo/signature uploads | Not automated | File inputs require explicit user selection. |

## 6. Actual browser verification

- Chrome/Chromium loaded the real public NDR Assistant Programmer form
  (`ndr.teletalk.com.bd`), 87 form controls.
- The extension ran its one-click flow with host permission for the NDR origin.
- Results drawer: **83 detected · 79 matched · 76 filled · 3 skipped · 0 failed · 2 unmatched · 2 excluded**.
- The drawer groups reconciled exactly: 76 + 3 + 0 = 79; 79 + 2 + 2 = 83.
- URL stayed on `application.php`; the form was not submitted.
- The CAPTCHA input and declaration checkbox were empty/unchecked.

## 7. Build and test results

- `npx tsc --noEmit` — pass.
- `npm run build` — pass.
- Autofill unit suite (including new Teletalk adapter/normalization tests) — 195/195 pass.
- `npx playwright test tests/e2e/autofill-workflow.test.ts` — pass.
- Full `npm test` — 32 failed / 244 passed; all 32 are the pre-existing vault-timeout tests.

## 8. Remaining limitations

- No real application was submitted; submission and payment steps are out of scope.
- The imported sample JSON profile has a 1990 date of birth, outside this
  circular's advertised age window. The live run used an age-eligible synthetic
  Bangladeshi profile derived from the same data shape.
- Employment type and employer office address have no matching profile fields.
- Repeated education/experience expansion is capped at five blocks per kind.
- Custom rich widgets, closed shadow roots and cross-origin frames without host
  permission remain outside generic support.
- The public `info` token can expire; reproduce by reopening the NDR application
  flow rather than reusing a stale URL.
