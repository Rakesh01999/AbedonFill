# Workflows: `auto-fill-v1`

## 1. First-run setup

1. User opens popup → `getCredentials()` returns `null` → settings view shown.
2. User pastes Supabase **Project URL** and **Publishable/Anon key**.
3. `validateSupabaseUrl` normalizes/validates the URL.
4. `testConnection` issues `GET /autofill_records?select=id&limit=1`.
5. On success, credentials are written to `chrome.storage.local` and the main
   view opens.

Prerequisite (manual, in Supabase SQL editor): create `autofill_records`, a
unique index on `mobile`, enable RLS, and create four `anon` policies with
`using (true)` / `with check (true)` (see `SECURITY_AUDIT.md`).

## 2. Add / edit a record (Data Manager)

1. `edit.ts` builds the entire form dynamically from `RECORD_SECTIONS`
   (`buildForm` → `buildSection` → `addFieldControl`).
2. Address sections are merged into a paired widget; `is_permanent_same`
   disables and mirrors permanent fields from present fields.
3. `marital_status` toggles the spouse field (`updateSpouseField`).
4. On submit, `collectRecord()` gathers every field via `getControlValue`,
   then `saveRecord()`:
   - find existing by `id` (if editing) else by `mobile`,
   - `PATCH` if found, otherwise `POST`.
5. Success → form reset → `loadRecords()` refreshes the list.

### JSON import / export
- Import parses one JSON object, maps recognized keys (plus aliases
  `phone/full_name/father_name/mother_name/date_of_birth`), puts unknown keys
  into `custom_fields`, and attempts to resolve an `id` for edit mode.
- Export serializes the current form to a downloadable JSON file.

## 3. Fill a form (the core workflow)

1. User enters the saved **mobile** in the popup and clicks **Fill**.
2. Popup calls `findByMobile` → one record (or "Data Not Found").
3. Popup sends `FILL_ACTIVE_TAB` with the record to the background worker.
4. Background:
   - rejects privileged URLs,
   - enumerates all frames with `scripting.executeScript({allFrames:true})`,
   - sends `AUTOFILL_RECORD` to each frame via `tabs.sendMessage(tabId, msg, {frameId})`,
   - aggregates `{count, frames, failedFrames}`.
5. Popup renders a status message (success / warning thresholds at ≤3 fields).

## 4. Matching and writing (content script)

`fillRecord(record)`:

1. **Build candidate fields**: custom field entries first, then known
   `FIELD_ALIASES`, then any remaining non-meta record keys. Empty values and
   duplicate keys are skipped.
2. **Section checkboxes**: if `hsc_/gra_/mas_` data exists, tick
   `if_applicable_*` checkboxes to reveal dependent sections.
3. **Iterative fill loop** (deadline 6 s, idle after 3 no-progress rounds):
   - collect visible, enabled, writable `input/select/textarea` (skip
     hidden/submit/button/reset/file/image and readonly),
   - for each element, score every candidate field with `matchScore`,
   - pick best field, write via `setValue`, mark filled,
   - retry selects that had no matching option yet,
   - sleep 150 ms and repeat so dynamically revealed fields are caught.

### `matchScore` heuristics
Probes = normalized `name`, `id`, `placeholder`, `aria-label`, `autocomplete`,
associated/wrapping label text, and nearest section heading (up to 7 ancestors).
Scoring:
- exact probe == key → `1000 + len`
- probe contains key → `100 + len`
- grouped keys (`ssc_`, `present_`, …) → if group context present *and* field
  label matches → `700 + len`

### `setValue`
- radio: only check if value matches;
- checkbox: truthy tokens (`true/yes/1/checked`);
- select: choose option whose value/text normalizes to the target, else fail;
- text: use the native prototype value setter (works with React-style inputs),
  dispatch `input`/`change`/`blur`;
- flashes a green border for 2 s as visual feedback.

## 5. List / search / delete

- `loadRecords()` pages through the table (`created_at.desc`).
- Client-side filter by mobile or name as the user types.
- Delete → `deleteRecord(id)` → re-render.

## Failure modes
- No credentials → settings view.
- Empty table / wrong schema → "Table not found" guidance.
- Key/RLS misconfig → 401/403 message.
- No matching fields → warning with populated-field count.
- Unreachable frames → reported as `failedFrames`.
