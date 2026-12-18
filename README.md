# AbedonFill

A privacy-first, local-first Chrome extension that autofills job-application
forms from your own encrypted profile vault.

## 1. The problem

Applying for jobs means entering the same information over and over: name,
contact details, address, date of birth, identity numbers, education, work
history and documents. Every employer or portal has a different form, and most
of them are long.

## 2. Who experiences it

Anyone applying at scale: fresh graduates, experienced professionals,
government-portal applicants and people applying across several countries. The
repetition is worse for applicants who use more than one CV version or who
apply through both corporate sites and public-sector portals.

## 3. A real application workflow

A candidate finds ten suitable jobs in a week. Each application asks for the
same details, often split across several pages: personal info, address,
education rows, experience rows, and sometimes a NID/passport gate that reveals
another field. Re-typing is slow, and a typo in a phone number or GPA can
invalidate an application.

## 4. Why manual entry is friction

- Repeated typing across unrelated forms.
- Different field names, labels and languages for the same data.
- Conditional sections that appear only after a select or checkbox.
- Education/experience sections that start with one row and need more.
- Sensitive fields copied into pages you may not trust with the whole vault.

## 5. How AbedonFill helps

You keep one or more profiles in an encrypted local vault. When you open a job
form, AbedonFill inspects the page, matches its fields against your profile,
classifies each match, and fills the eligible ones in one action. Nothing is
sent to a server, and the form is never submitted for you.

It is a general autofill engine, not a Bangladesh-only tool. The Teletalk
adapter is one regional integration that adds exact field mapping for that
portal; the same engine works on ordinary forms anywhere.

```mermaid
flowchart TD
  A[User opens a job application] --> B[Open the AbedonFill popup]
  B --> C{Vault unlocked?}
  C -- No --> D[Enter passphrase or create the vault]
  D --> E[Select a profile]
  C -- Yes --> E
  E --> F[Click Autofill this page]
  F --> G[Content script inspects the page]
  G --> H{Fields detected?}
  H -- No --> I[Show 'no fields found']
  H -- Yes --> J[Match fields and build a fill plan]
  J --> K[Write Confirmed entries]
  K --> L[Sensitive and low-confidence fields are left for manual review]
  K --> M[Results drawer: filled / skipped / failed / excluded]
  L --> N[User reviews and submits the form]
  M --> N
```

## 6. How a user interacts with it

1. Install the extension and open the popup.
2. Create a vault with a passphrase (12+ characters) and add a profile in
   Options → Profiles.
3. On a job page, open the popup and click **Autofill this page**.
4. Grant host access if Chrome asks (one click, per origin).
5. Review the results drawer, fill anything that was skipped, and submit the
   form yourself.

Options contains the rest: profiles, applications tracker, documents, vault and
security settings, backup/restore, supported sites, SMS Sync, language and
privacy information. The side panel offers an inspect/review flow with per-site
field mapping.

## 7. What happens after you click Autofill

1. The content script is injected and inspects visible fields (including open
   shadow roots and frames).
2. The matcher scores every field using label, name, id, placeholder,
   autocomplete, option text and input type; the Teletalk adapter can override a
   match on that portal.
3. The fill planner validates values (dates, emails, dropdown options,
   maxLength) and classifies each field as `Confirmed`, `Needs review` or
   `Skipped`. Password, CAPTCHA, OTP, payment, file and hidden fields are always
   excluded.
4. The popup applies its one-click policy (high-confidence `Needs review`
   entries are approved) and sends the plan back to the worker.
5. The worker loads your profile from the vault and forwards approved entries
   to the content script, which writes them with native setters and dispatches
   normal input/change events.
6. The results drawer reports counts and groups (filled, skipped, unmatched,
   failed, excluded) without showing your values. Up to two bounded follow-up
   passes handle sections that appeared after a selection.

## 8. How your information is protected

- AES-256-GCM encryption at rest in IndexedDB, with the key derived by
  PBKDF2-SHA-256 (100,000 iterations, per-vault salt).
- The key lives only in the extension service worker. Pages talk to the worker;
  the content script that touches the page never sees the vault.
- **Convenience Mode** (default) reopens the vault with a device-bound key;
  **Protected Mode** requires your passphrase after a worker restart. Auto-Lock
  is optional and independent.
- No servers, telemetry or cloud sync. The optional SMS gateway runs on your
  own machine. See [docs/SECURITY.md](docs/SECURITY.md) and the unchanged
  [docs/PRIVACY.md](docs/PRIVACY.md).

## 9. Available capabilities

- One-click Autofill with results tracking.
- Multi-profile encrypted vault; Protected and Convenience modes; optional
  Auto-Lock.
- Encrypted documents, encrypted application tracker.
- Encrypted backup/restore (v1 compatible) and versioned JSON import/export
  with preview and duplicate handling.
- Local CV/PDF import with on-demand OCR.
- Teletalk adapter (including NDR forms).
- SMS Sync through a local gateway and a Windows Companion host (optional).
- English/Bangla UI; popup, options page and side panel.

## 10. Actual limitations

- Not every form is supported: CAPTCHA, OTP, payment and file-upload fields are
  excluded; some custom widgets cannot be filled.
- Matching is heuristic. Check the results; do not assume every field was filled
  correctly.
- Argon2id is declared but not implemented; PBKDF2 is the only KDF.
- Recovery shares are shown but do not currently restore access without the
  original passphrase.
- Documents are not included in encrypted backups (metadata only).
- The Android SMS companion has not been built or tested on a device here; the
  Native Companion is Windows-only.
- OCR accuracy on real scanned documents is unverified.
- The automated vault test suites are currently unreliable (IndexedDB mock).

## 11. Install and start

There is no Chrome Web Store listing yet; load the unpacked build:

1. `npm install`
2. `npm run build`
3. `chrome://extensions` → Developer mode → **Load unpacked** → select `dist/`
4. Open the popup, create the vault, add a profile in Options, then use
   **Autofill this page** on a job form.

Requires Chrome/Chromium (Manifest V3). For local `file://` pages, enable
"Allow access to file URLs" and grant the `file://` host permission.

## 12. Build and test

```bash
npm install
npm run build        # tsc + app build + content-script build -> dist/
npm run dev          # Vite dev server
npm test             # Vitest unit tests
npm run test:gateway # SMS gateway tests
npx playwright test  # e2e tests
npx tsc --noEmit     # typecheck
```

Current test baseline: `npm test` is not fully green (32 of 276 tests fail,
mostly vault suites against the IndexedDB mock); see
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#6-tests) and
[docs/TASKS.md](docs/TASKS.md) P0. The full build, typecheck and the gateway
tests pass.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — as-built architecture and diagrams
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — setup, build, test, troubleshooting
- [docs/SECURITY.md](docs/SECURITY.md) — threat model, controls, findings
- [docs/TASKS.md](docs/TASKS.md) — remaining roadmap and release blockers
- [docs/PRD.md](docs/PRD.md) — product requirements intent
- [docs/PRIVACY.md](docs/PRIVACY.md) — privacy policy

## License

MIT — see [LICENSE](LICENSE).
