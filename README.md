# AbedonFill

Privacy-first, local-first Chrome extension that autofills job-application
forms from an encrypted personal vault.

AbedonFill targets the repetitive parts of applying for jobs: personal details,
address, education, experience, documents and the same answers across different
portals. It is not tied to one country or one portal: the generic engine works
on ordinary HTML forms, and site adapters (currently Teletalk, including NDR)
add exact field mapping where a portal is known.

## Key capabilities

- **One-click Autofill** from the popup: inspect the page, match fields, fill
  every confident eligible field, and show a results drawer. `Needs review`
  fields are never written without explicit approval, and forms are never
  submitted.
- **Universal field detection** across inputs, textareas, selects, radios,
  checkboxes, contenteditable fields, open shadow roots and frames, with
  label/aria/autocomplete/name/id/placeholder signals.
- **Encrypted vault** (IndexedDB + WebCrypto AES-GCM) holding multiple
  profiles, education/experience records, documents and a job-application
  tracker.
- **Convenience Mode** (default; key wrapped by a device-bound CryptoKey) or
  **Protected Mode** (passphrase-wrapped key, memory-only). Optional
  **Auto-Lock** by inactivity.
- **Encrypted backup/restore** (schema v2, profiles + tracker) and versioned
  **plaintext JSON export/import** with preview and duplicate handling.
- **Job Application Tracker** with statuses, filters, follow-ups and contacts.
- **Local CV/PDF import** with an on-demand OCR fallback (no upload).
- **English/Bangla UI** with a live language switch.
- **Optional SMS Sync** through a local gateway and a Windows Companion host
  for phones that cannot be reached otherwise.

## Privacy and architecture

- No remote servers, telemetry or cloud sync. The optional SMS gateway runs locally on your own machine; all data stays on your devices.
- The vault is encrypted at rest; the key lives only in the extension service
  worker. Extension pages talk to the worker through messages.
- The content script that touches the page never sees the vault: it receives
  only approved fill-plan entries.
- The only network traffic is to the user's own local SMS gateway when the
  optional SMS Sync feature is used.
- Third-party runtimes (PDF.js, Tesseract, QR) are vendored locally.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/SECURITY.md](docs/SECURITY.md) and [docs/PRIVACY.md](docs/PRIVACY.md).

## Supported platforms

- **Chrome / Chromium** (Manifest V3). No Firefox or Safari build exists.
- **Windows** for the Native Messaging Companion host; macOS/Linux hosts are
  not implemented yet.
- The Android SMS companion is a separate project and has not been built or
  device-tested in this environment.

## Install (unpacked)

1. `npm install`
2. `npm run build`
3. Open `chrome://extensions`, enable **Developer mode**.
4. **Load unpacked** → select the generated `dist/` folder.
5. Open the popup, create/unlock the vault with a passphrase, then add a
   profile in Options → Profiles.

There is no Chrome Web Store listing yet. Host access is requested on demand
when you click Autofill; for local `file://` pages Chrome also requires the
per-extension "Allow access to file URLs" toggle.

## Development

```bash
npm install
npm run dev        # Vite dev server
npm run build      # tsc + app build + content-script build -> dist/
npm run preview    # preview the web build (not an extension load test)
```

Requirements: Node.js + npm with the committed `package-lock.json`. The stack is
TypeScript 5.7, React 19 and Vite 6 with `@crxjs/vite-plugin`; the import alias
`@/...` maps to `src/...`. See
[docs/DEVELOPMENT_WORKFLOW.md](docs/DEVELOPMENT_WORKFLOW.md).

## Testing

```bash
npm test              # Vitest unit tests (happy-dom)
npx playwright test   # Playwright e2e (tests/e2e)
npx tsc --noEmit      # typecheck
npm run test:gateway  # local SMS gateway tests
```

**Current test baseline is not green.** On 2026-12-18 `npm test` collected 30
files: 21 passed / 9 failed (244/276 tests passed). Most failures are vault
suites timing out against the hand-rolled IndexedDB mock; a truncated test file
and third-party specs under `node_modules` account for the rest. This is
tracked as P0 work in [docs/TASKS.md](docs/TASKS.md) and analysed in
[docs/reports/DOCUMENTATION_AUDIT.md](docs/reports/DOCUMENTATION_AUDIT.md).

## SMS Sync and the Native Companion (optional)

The SMS gateway is a dependency-free Node 20+ project in
`companion/sms-gateway`; the Windows Companion host and installer live in
`companion/host`; the Android app is in `companion/android-sms`. Ordinary users
install the Companion once and press **Connect Companion** in SMS Sync.
Developers can run the gateway manually with a control token. Setup and
security details are in the companion READMEs and
[docs/reports/NATIVE_MESSAGING_COMPANION.md](docs/reports/NATIVE_MESSAGING_COMPANION.md).

## Known limitations

- Argon2id is declared in the KDF types but not implemented; PBKDF2 is the only
  working KDF.
- The vault unit-test suites are unreliable (IndexedDB mock); browser e2e is the
  trustworthy vault signal today.
- File-input autofill of vault documents is not implemented.
- BD reference data (divisions/districts/upazilas) is not wired into the forms.
- Recovery shares are displayed, but the current recovery routine still needs
  the original passphrase.
- OCR accuracy on real low-quality scans is unverified.
- The Android companion is unbuilt/untested on hardware.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — as-built architecture
- [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md) — repository layout
- [docs/DEVELOPMENT_WORKFLOW.md](docs/DEVELOPMENT_WORKFLOW.md) — build/test/load
- [docs/TASKS.md](docs/TASKS.md) — reconciled task tracker and roadmap
- [docs/PRD.md](docs/PRD.md) — product requirements intent
- [docs/BACKUP-RESTORE.md](docs/BACKUP-RESTORE.md),
  [docs/SECURITY.md](docs/SECURITY.md),
  [docs/SUPPORTED-SITES.md](docs/SUPPORTED-SITES.md)
- [docs/reports/](docs/reports/) — dated audits and implementation reports

## License

MIT — see [LICENSE](LICENSE).
