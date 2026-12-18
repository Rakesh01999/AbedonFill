# AbedonFill — Development Workflow (verified)

Derived from `package.json`, `vite.config.ts`, `tsconfig.json`, `manifest.json`,
`vitest.config.ts`, and `playwright.config.ts` as they exist in the repo.
Re-verify against those files before relying on this document after upgrades.

## 1. Technology stack

| Layer | Technology (from `package.json`) |
|---|---|
| Language | TypeScript 5.7 (`tsconfig`: strict, `noEmit`, `moduleResolution: bundler`, `@/* → src/*`) |
| UI | React 19 + ReactDOM 19 (`jsx: react-jsx`); `@types/react(-dom)` declared under `dependencies` |
| Extension build | Vite 6 + `@crxjs/vite-plugin` 2.0.0-beta.28, `vite-tsconfig-paths` |
| Storage | Dexie 4 (IndexedDB wrapper), DB `AbedonFillVault` v2 (`applications` added in v2) |
| Crypto | WebCrypto (`crypto.subtle`): PBKDF2-SHA-256 (100k iterations) + AES-GCM-256 |
| Unit tests | Vitest 2 in `happy-dom` (`vitest.setup.ts` fakes IndexedDB + `chrome.*`) |
| E2E tests | Playwright 1.66 (`@playwright/test`), Chromium Desktop Chrome project |
| Styling | Hand-written inline CSS in each `index.html` (custom properties + utility classes). `tailwindcss` v4, `postcss`, `autoprefixer` are installed but **not wired up** — no PostCSS config, no CSS imports; `tailwind.config.cjs` is vestigial |
| Declared-but-unused deps | `jsdom` is installed but the test environment is `happy-dom`; runtime validation is hand-written (`dexie.ts::isValidProfile`) |

Prerequisites: Node.js + npm with the committed `package-lock.json`. There is no
`engines` field and no `.nvmrc`, so no specific Node version is enforced by the repo.

```bash
npm install   # or: npm ci   (lockfile is committed)
```

## 2. Commands (exactly as defined in `package.json`)

```bash
npm run dev       # vite dev server (extension HMR via CRXJS; load unpacked from dist/ per §4)
npm run build     # tsc (typecheck, noEmit) && vite build && vite build --config vite.content.config.ts  ->  dist/
npm run preview   # vite preview (preview the web build of entry pages; not an extension load test)
npm test          # vitest run  (unit tests only; excludes tests/e2e/** and companion/**)
npm run test:gateway  # companion/sms-gateway tests
npx playwright test   # e2e tests (no npm script exists)
npx tsc --noEmit  # standalone typecheck (equivalent to the tsc half of `build`)
```

There is **no** standalone `typecheck`, `lint`, or `playwright` script. The
TypeScript build is `noEmit: true` — compiled JS is produced **only** by Vite/Rollup
into `dist/`; there is no in-place `src/*.js` output. Never load `src/` directly
as an unpacked extension (the manifest's TS paths are build inputs, not runtime files).

### Test notes

- `vitest.config.ts`: environment `happy-dom`, `setupFiles: ./vitest.setup.ts`,
  `exclude: ['**/tests/e2e/**', '**/companion/**']`. The setup file provides a
  hand-rolled IndexedDB mock and `chrome.*` mocks — unit tests do not touch a
  real browser/extension. Because the explicit `exclude` list replaces Vitest's
  defaults, `node_modules` spec files are also collected and fail; adding
  `'**/node_modules/**'` to the list would fix that.
- `playwright.config.ts`: `testDir: ./tests/e2e`, one Chromium project,
  `baseURL: http://localhost`, trace/screenshot on failure. The four e2e specs
  exercise browser WebCrypto, the Teletalk adapter, a persistent-context
  backup, and the autofill workflow; they do not load the built extension as
  an unpacked extension.
- Known test-health issues (2026-12-18 baseline: 21/30 files, 244/276 tests
  passing): the vault suites time out (5 s) against the hand-rolled IndexedDB
  mock, `tests/unit/vault/debug-test.test.ts` is truncated, and third-party
  specs under `node_modules` are collected. `vault-ui.test.ts` imports
  `@testing-library/react`, which is not installed, although its (empty) test
  currently passes. Run `npm test` for the live baseline.

## 3. Build output (`dist/`)

`npm run build` empties and regenerates `dist/` (gitignored). CRXJS transforms
`manifest.json`: the service worker becomes `service-worker-loader.js`, which
imports the hashed bundle `assets/service-worker.ts-<hash>.js`. Popup/options/side-panel
HTML are emitted under `dist/src/<page>/index.html` with hashed JS/CSS assets in
`dist/assets/`. This `dist/` directory is what you load into Chrome — it is a
generated artifact; do not edit it by hand and do not commit it.

The service worker injects `assets/content.js` at runtime
(`src/background/service-worker.ts::handleInjectAndInspect`). Because CRXJS
only emits manifest-referenced entries (an extra Rollup input in
`vite.config.ts` is silently dropped — verified), the content script is built
by a second Vite config: `npm run build` runs `vite build --config
vite.content.config.ts`, emitting a single IIFE `dist/assets/content.js`.
Verify with: `Test-Path dist\assets\content.js` → `True`.
Injection additionally needs host access for the target origin: either the
optional host permission the popup/side panel request at Autofill click
(`optional_host_permissions` http/https in the manifest), or an `activeTab`
grant from invoking the extension. Without one, injection fails with
"Cannot access contents of the page".

## 4. Chrome "Load unpacked" procedure

1. `npm install`
2. `npm run build`
3. Open `chrome://extensions`, enable **Developer mode**.
4. **Load unpacked** → select the repo's **`dist/`** folder (not the repo root, not `src/`).
5. After any code change, re-run `npm run build` and click **Reload** on the
   extension card (or use `npm run dev`, then load `dist/` once and let Vite/CRXJS rebuild it).
6. For popup/options debugging, right-click the extension → *Inspect popup* /
   open the options page and use DevTools Elements/Console. For the service
   worker, use the "service worker" inspect link on the extensions page, or
   `chrome://extensions` → Details → *Inspect views: service worker*.
7. Smoke checks: popup renders the lock card; create/unlock the vault with a
   passphrase; create a profile in Options → Profiles; open any http/https form
   page, click the toolbar popup → "Autofill this page" (approve the host-access
   prompt if shown). Confirmed fields fill; sensitive fields (e.g. Full Name)
   stay unfilled as Needs review by design. Note: automating the permission
   prompt is not possible (Chrome bubble) — verify that one click manually.

Manifest reminders: permissions are `storage`, `activeTab`, `sidePanel`,
`scripting`, `alarms`, `nativeMessaging` with `host_permissions: []` and
optional http/https/file host access requested on demand — programmatic
injection relies on that grant or on `activeTab` from a user gesture context
(a runtime message from the extension is not itself a gesture; expect
`activeTab` limits in manual testing). Icons are declared in `manifest.json`
and supplied in `public/icons/`.

## 5. Repository hygiene

- Never commit `node_modules/` or `dist/` (both gitignored). Commit `package-lock.json` changes with dependency changes.
- `LICENSE` (MIT, © AbedonFill Contributors) and `docs/PRIVACY.md` are user-owned legal documents — do not rewrite them as part of routine development.
- `AGENTS.md` at the root is intentionally gitignored (local-only agent instructions).
- `.kilo/` and `.puku-cli/` are local tool state, gitignored — not project source.
- Path alias `@/...` maps to `src/...` in both TS and Vite (`vite-tsconfig-paths`); Vitest sets its own `@ → /src` alias. Keep imports using `@/…` for `src/` modules.
- The `src/index.css` referenced by `vite.config.ts` SCSS `additionalData` does not exist; if you introduce SCSS, create that file (or fix the config) deliberately.
