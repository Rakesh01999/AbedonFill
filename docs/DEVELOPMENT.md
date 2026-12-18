# AbedonFill — Development

Practical setup, build, test and contribution guide. Commands are exactly the
ones in `package.json`; if they disagree with this document, `package.json`
wins.

## 1. Requirements

- Node.js 20 or newer (the SMS gateway explicitly requires it; the extension
  build has no `engines` field) and npm with the committed `package-lock.json`.
- Chrome/Chromium for manual extension testing.
- Optional: Android Studio (Android companion), Windows + PowerShell
  (Native Messaging Companion).

```bash
npm install
```

## 2. Stack

TypeScript 5.7 (strict, `noEmit`, `@/* → src/*`), React 19, Vite 6 with
`@crxjs/vite-plugin` 2.0.0-beta.28, Dexie 4, WebCrypto (PBKDF2 + AES-GCM),
Vitest 2 (happy-dom), Playwright 1.66. Styling is hand-written inline CSS in
each `index.html`; there is no Tailwind/PostCSS pipeline.

## 3. Commands

```bash
npm run dev        # Vite dev server (CRXJS)
npm run build      # tsc + vite build + vite build --config vite.content.config.ts -> dist/
npm run preview    # preview the web build of entry pages (not an extension load test)
npm test           # Vitest unit tests (excludes tests/e2e and companion)
npm run test:gateway  # SMS gateway tests (node --test)
npx playwright test   # Playwright e2e (tests/e2e)
npx tsc --noEmit   # standalone typecheck
```

There is no lint script. The TypeScript build is `noEmit`; JavaScript is
produced only by Vite into `dist/`.

## 4. Build output

`npm run build` empties and regenerates `dist/` (gitignored). CRXJS rewrites
`manifest.json` and emits `service-worker-loader.js`, hashed bundles under
`dist/assets/`, and `dist/src/{popup,options,sidepanel}/index.html`. Because
CRXJS only emits manifest-referenced entries, the content script is built by a
second config into the fixed IIFE file `dist/assets/content.js`. Verify with
`Test-Path dist\assets\content.js`.

Load `dist/` as an unpacked extension; never load `src/` or the repository root.

## 5. Load in Chrome

1. `npm install`
2. `npm run build`
3. `chrome://extensions` → enable Developer mode.
4. **Load unpacked** → select `dist/`.
5. After changes: rebuild and click **Reload** on the extension card.
6. Inspect popup/options with DevTools; inspect the worker from the extension
   card ("service worker" link).

Smoke test: create/unlock the vault, add a profile, open an http/https form,
click **Autofill this page** and approve the host-access prompt if shown.
Confirmed fields fill; sensitive/medium-confidence fields are left for review.
Chrome's permission bubble cannot be automated; verify that click manually.

For local `file://` pages, enable "Allow access to file URLs" on the extension
card and grant the optional `file://` host permission when prompted.

## 6. Tests

- Unit tests run in happy-dom with `vitest.setup.ts` mocking IndexedDB and
  `chrome.*`. `tests/e2e` and `companion` are excluded.
- E2E specs: `vault-browser`, `teletalk-adapter`, `backup-restore-browser`,
  `autofill-workflow`. They do not load the extension in every test; the
  autofill workflow and Teletalk injection use a real Chromium.
- Gateway tests: `npm run test:gateway` (12 tests: auth, CORS, pairing expiry,
  sender filter, retention).

**Current baseline (2026-12-18):** `npm test` collects 29 files: 21 pass,
8 fail; 276 tests: 244 pass, 32 fail. The failures are vault/options suites
timing out against the hand-rolled IndexedDB mock, plus third-party spec files
under `node_modules` (the explicit `exclude` list replaces Vitest's defaults).
`tests/unit/vault/debug-test.test.ts` is truncated. These are P0 items in
`docs/TASKS.md`, not product regressions. `npx playwright test` is green after
the stale Teletalk adapter test was updated to the current contract.

## 7. Companion setup (optional SMS Sync)

See the companion READMEs, which are the authoritative install guides:

- `companion/host/README.md` — Windows Companion install/uninstall, security
  model, release packaging.
- `companion/sms-gateway/README.md` — gateway API, security model, manual
  developer mode.
- `companion/android-sms/README.md` — Android app build and pairing (not built
  or device-tested in this repository's environment).

Ordinary users install the Companion once and press **Connect Companion** in
Options → SMS Sync. Developers can run the gateway manually with a control
token.

## 8. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `npm test` shows vault timeouts | Known P0: the hand-rolled IndexedDB mock does not satisfy Dexie. Use browser e2e for vault verification until it is replaced. |
| Third-party tests fail under `npm test` | `vitest.config.ts` `exclude` overrides defaults; add `**/node_modules/**`. |
| `debug-test.test.ts` transform error | The file is truncated; fix or remove it (P0). |
| "Cannot access contents of the page" on Autofill | No host permission for the origin. Click Autofill again and accept the prompt, or use `activeTab`; `file://` also needs the Chrome file-access toggle. |
| Content script appears twice | The `window.__ABEDON_READY__` guard should prevent it; rebuild `dist/assets/content.js`. |
| Vault re-locks after idle | Auto-Lock is on (Options → Vault & security). Both Vault Security and Auto-Lock must be enabled for the timer. |
| Vault asks for a passphrase after a worker restart | Protected Mode is enabled; Convenience Mode reopens from the device key. |
| OCR/QR assets fail | `public/vendor/` must be copied to `dist/vendor/`; OCR loads only on demand and needs `wasm-unsafe-eval` CSP. |
| Native host not found | Re-run the Companion installer and confirm the extension ID; see `companion/host/README.md`. |
| Gateway unreachable from the phone | Start it with LAN enabled and both devices on the same trusted network. |

## 9. Repository layout

```text
manifest.json            MV3 manifest (source)
vite.config.ts           app build (CRXJS)
vite.content.config.ts   content-script IIFE build
vitest.config.ts         unit-test config
src/
  background/            service worker (vault owner, router, auto-lock)
  content/               content script + DOM writer
  popup/ options/ sidepanel/  React surfaces
  autofill/              inspector, matcher, fill planner, policy, adapters
  core/                  crypto, Dexie, vault repository, backup, transfer, CV import
  localization/          en/bn catalog
  shared/                page client, SMS/Companion clients, result types
tests/unit, tests/e2e    Vitest / Playwright
companion/               host, SMS gateway, Android app (separate projects)
docs/                    PRD, ARCHITECTURE, SECURITY, TASKS, PRIVACY
public/vendor/           local PDF.js, Tesseract, qrcode runtimes
```

## 10. Contribution rules

- Keep the content script vault-free: only approved fill-plan entries may reach
  it.
- Never auto-submit a form.
- Only `Confirmed` entries are written; sensitive fields require an explicit
  product decision.
- Preserve backup/encryption compatibility and existing data formats.
- Use `@/...` imports.
- Do not commit `node_modules/` or `dist/`; commit `package-lock.json` with
  dependency changes.
- `LICENSE` and `docs/PRIVACY.md` are protected.
