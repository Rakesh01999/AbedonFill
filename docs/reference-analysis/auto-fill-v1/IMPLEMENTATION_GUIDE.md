# Implementation Guide: Porting Ideas from `auto-fill-v1` into AbedonFill

This guide assumes the decision in `FOUNDATION_DECISION.md`: do **not** adopt the
reference as a base; port selected autofill logic into AbedonFill's existing
React + local-vault architecture.

## 1. Section-toggle checkboxes (`if_applicable_*`)

Reference (`src/content/content.ts`, ~212–228): before filling, if any `hsc_`,
`gra_`, or `mas_` field has a value, it ticks the corresponding
`input[type=checkbox][name=if_applicable_hsc|gra|mas]` so dependent sections
render, then fills them in the retry loop.

Port into AbedonFill's `content/content-script.ts` (or fill engine):
```
for each (sectionName, prefix) in [if_applicable_hsc→hsc_, if_applicable_gra→gra_, if_applicable_mas→mas_]:
    if profile has any non-empty value with prefix:
        find checkbox by name; if enabled and unchecked → write "1" via writer
```
Keep it adapter-agnostic; Teletalk specifics belong in the Teletalk mapping.

## 2. Iterative fill loop with select retry

Reference loop: deadline ~6 s, idle after 3 no-progress rounds, 150 ms sleep,
re-scan the DOM each round so dynamically revealed fields are caught; selects
with no matching option yet are retried instead of marked done.

If AbodonFill's `engine/fill-plan.ts` is single-pass, add a bounded retry:
- re-query visible/enabled controls each iteration,
- keep a `filled` set,
- distinguish "failed because option missing" (retry) from "no match" (skip),
- cap total time and idle rounds to avoid infinite loops on hostile pages.

## 3. Grouped-field scoring

Reference `matchScore` adds a bonus when a key like `present_village` matches if
both a group token (`present`) and the field token (`village`) appear in the
probes. AbedonFill's `matching/matcher.ts` + `confidence.ts` can incorporate:
- exact probe == alias → highest confidence,
- probe contains alias → medium,
- grouped (prefix + field) both present → medium-high,
- section heading included among probes (walk up ≤7 ancestors for
  `h1..h4`, `legend`, `[role=heading]`, or `aria-label`).

Prefer extending `alias-dictionary.ts` with Bangla/English variants rather than
hard-coding site markup.

## 4. Native value setter + events

Reference `setValue` uses the prototype's `value` setter then dispatches
`input`, `change`, `blur`. Confirm AbedonFill's `content/writer.ts` does the same
for React-controlled inputs; if not, adopt it. Keep the optional visual feedback
(green border) behind a setting.

## 5. Field taxonomy as a coverage checklist

Use `src/types/record.ts` `RECORD_SECTIONS` and the SQL column list in the
reference `README.md` as a checklist to verify AbedonFill's vault schema
(`core/vault/canonical-schema.ts`) covers: personal, identity (NID/BREG/passport),
present/permanent address, SSC/HSC/Graduation/Masters. Add anything missing to
the vault schema rather than to a remote table.

## 6. Frame orchestration

Reference `background.ts`: reject privileged URLs, enumerate frames with
`scripting.executeScript({allFrames:true})`, then `tabs.sendMessage(tabId, msg,
{frameId})` per frame and aggregate counts with `failedFrames`. Ensure
AbedonFill's `background/service-worker.ts` does the same and surfaces
unreachable frames to the review UI.

## 7. What must be re-implemented, never copied

- Any Supabase client code, RLS SQL, or anon-key handling.
- `<all_urls>` content-script injection (AbedonFill injects on demand).
- Plaintext credential storage.

## Suggested order of work

1. Verify current AbodonFill behavior against items 1, 2, 4 (grep the engine).
2. Add section-toggle + select-retry to the fill engine with unit tests.
3. Extend matcher grouped-field scoring; add tests with sample Teletalk markup.
4. Reconcile vault schema with the reference field taxonomy.
5. Add a Playwright test on a saved Teletalk form snapshot.
