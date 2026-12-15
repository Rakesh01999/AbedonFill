# Architecture: `auto-fill-v1`

## High-level shape

```
Chrome (MV3)
├── background service worker   src/background/background.ts
│     └── orchestrates active-tab fill across frames
├── content script             src/content/content.ts
│     └── runs in every frame; matches + writes field values
├── popup (action)             src/popup/popup.{html,ts,css}
│     └── quick fill by mobile, connection settings
├── options / edit page        src/edit/edit.{html,ts,css}
│     └── full CRUD data manager + JSON import/export
├── shared types               src/types/{record.ts,chrome.d.ts}
└── data access layer          src/utils/supabaseClient.ts
```

It is a **thin client over Supabase**. There is no application server, no user
account, and no local database. The only local state is the Supabase URL and
anon key in `chrome.storage.local`.

## Technology stack

| Concern | Choice |
| --- | --- |
| Language | TypeScript 5.8 |
| Build | Vite 6 (`vite.config.ts`) with a custom manifest-emitting plugin |
| Framework | None (direct DOM APIs) |
| Storage | Supabase (Postgres via REST) |
| Extension API | Chrome MV3 (`storage`, `activeTab`, `scripting`) |
| Runtime deps | None (only `typescript` + `vite` as dev deps) |

## Build system (`vite.config.ts`)

- `publicDir: false`, output `dist/`, `emptyOutDir: true`.
- Four Rollup inputs: popup HTML, edit HTML, `background.ts`, `content.ts`.
- Output naming: `[name].js` for entries, hashed chunks/assets.
- A custom `extensionManifest()` plugin writes `dist/manifest.json` on
  `closeBundle`. Note: the source `manifest.json` points at `src/...` TS paths,
  while the built manifest points at compiled `background.js` / `content.js`.
  The two manifests are hand-maintained and can drift.

## Data model (`src/types/record.ts`)

A single flat `AutofillRecord` interface with ~68 columns:

- **Personal**: `mobile` (unique key), `name`/`name_bn`, `father`/`father_bn`,
  `mother`/`mother_bn`, `dob`, `religion`, `gender`, `marital_status`,
  `spouse_name`, `quota`, `dep_status`, `email`.
- **Identity**: `nid`/`nid_no`, `breg`/`breg_no`, `passport`/`passport_no`.
- **Present address**: `present_careof`, `_village`, `_district`, `_upazila`,
  `_post`, `_postcode`.
- **Permanent address**: `permanent_*` mirror + `is_permanent_same`.
- **Education**: `ssc_*`, `hsc_*`, `gra_*`, `mas_*` (8 fields each).
- **Extras**: `custom_fields` (JSONB), `created_at`.

It also exports UI metadata: `RECORD_SECTIONS` (grouped field definitions used
to render the editor dynamically), `RECORD_FIELDS` (flattened), and option
lists (`BANGLADESH_DISTRICTS`, `BOARD_OPTIONS`, `YEARS`, result/group options).
The record schema is duplicated in three places: the TS interface, the editor
metadata, and the SQL in `README.md`.

## Data access layer (`src/utils/supabaseClient.ts`)

A hand-rolled Supabase REST client (no `@supabase/supabase-js`):

- Reads credentials from `chrome.storage.local`.
- `validateSupabaseUrl` enforces `https://<slug>.supabase.co` origin, no path/query/hash.
- `request()` attaches `apikey` + `Authorization: Bearer <anonKey>` and hits
  `/rest/v1/autofill_records`.
- Functions: `testConnection`, `findByMobile`, `findById`, `listRecords`
  (paginated, 1000/page), `saveRecord` (upsert-by-id-or-mobile → PATCH or POST),
  `deleteRecord`.

## Extension wiring

- `background.ts` listens for `FILL_ACTIVE_TAB`, refuses privileged URLs
  (`chrome|edge|about|chrome-extension`), enumerates frames via
  `chrome.scripting.executeScript({allFrames:true})`, then sends
  `AUTOFILL_RECORD` to each frame and aggregates counts.
- `content.ts` listens for `AUTOFILL_RECORD`, runs the matcher/filler, replies
  `{ count }`.
- `popup.ts` and `edit.ts` are DOM-driven controllers over the shared client.
- `chrome.d.ts` is a hand-written minimal ambient type shim (no `@types/chrome`).
