# AbedonFill

AbedonFill is a privacy-first Chrome extension that autofills job-application forms from your own encrypted profile vault. Enter your details once and reuse them across government portals, corporate career sites, international job boards and freelance platforms.

> **Controlled beta (v0.1.0).** AbedonFill is an early beta with known security limitations. Do **not** store highly sensitive personal information, keep a **verified encrypted backup**, and read [SECURITY.md](docs/SECURITY.md) before use. This release is **not** a security certification.

## Install (ordinary users)

**Download the latest release:** https://github.com/Rakesh01999/AbedonFill/releases

**Follow the illustrated guide:** [docs/INSTALLATION.md](docs/INSTALLATION.md) (screenshots included)

The short version:

1. **Download** `AbedonFill-vX.Y.Z-chrome.zip` from the Releases page.
2. **Extract** the ZIP (right-click → *Extract All* on Windows).
3. **Install** it in Chrome: open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select the extracted folder that contains `manifest.json`.

You do **not** need Node.js, npm, a terminal or the source code.

> No release is published yet. If the Releases page is empty, use the [developer installation](docs/INSTALLATION.md#13-developer-installation) until the first release is published.

## What it does

Job applications ask for the same information again and again: name, contact details, address, date of birth, identity numbers, education, work history and documents. AbedonFill keeps that information in a local encrypted vault, inspects each application form, matches its fields and fills the eligible ones in one click.

- **One-click Autofill** from the popup, with a results summary (filled / skipped / failed / excluded).
- **Universal field detection**: labels, ARIA attributes, placeholders, names, ids, autocomplete, input types, shadow roots and frames.
- **Confidence-based matching** with explicit review for sensitive fields.
- **Multi-profile vault** with encrypted profiles, documents and a job-application tracker.
- **Convenience Mode** (default, no password on this device) or **Protected Mode** (passphrase), plus optional **Auto-Lock**.
- **Encrypted backup/restore** and versioned JSON import/export with previews.
- **Local CV/PDF import** with on-demand OCR.
- **English/Bangla UI**, popup, options page and side panel.
- **Optional SMS Sync** through a local gateway and a Windows Companion host.
- **Regional adapter** for Bangladesh's Teletalk/NDR portal; the general engine is not limited to Bangladesh.

```mermaid
flowchart TD
  A[Open a job application] --> B[Open the popup and pick a profile]
  B --> C[Click Autofill this page]
  C --> D[Inspect the page and match fields]
  D --> E[Fill confident fields]
  D --> F[Sensitive or unsure fields stay for manual review]
  E --> G[Results summary]
  G --> H[You review and submit the form yourself]
```

## Privacy and architecture

- **Local-first:** no servers, telemetry or cloud sync. The optional SMS gateway runs on your own machine.
- **Encrypted at rest:** AES-256-GCM in IndexedDB, with the key held only by the extension's service worker.
- **Least privilege:** no broad host access by default; site access is requested when you click Autofill.
- **Vault-free content script:** the code that touches the web page never sees your vault.
- **No auto-submit:** AbedonFill never submits an application for you.

Read [ARCHITECTURE.md](docs/ARCHITECTURE.md), [SECURITY.md](docs/SECURITY.md) and [PRIVACY.md](docs/PRIVACY.md).

## Supported platforms

- Chrome/Chromium (Manifest V3). No Firefox or Safari build.
- Windows for the optional Native Messaging Companion. macOS/Linux hosts are not implemented.
- The Android SMS companion is a separate project; it has not been distributed or device-tested.

## Known limitations

- Heuristic matching: not every form or widget is supported; CAPTCHA, OTP, payment and file-upload fields are excluded.
- Argon2id is declared but not implemented; PBKDF2 is the only KDF.
- Recovery shares do not currently restore access without the original passphrase.
- Documents are metadata-only in encrypted backups.
- OCR accuracy on real scans and the Android/SMS hardware flow are unverified.
- The automated vault test suites are currently unreliable (IndexedDB mock). See [TASKS.md](docs/TASKS.md).

## For developers

Setup, build, tests, extension loading, packaging and troubleshooting:

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)

```bash
npm install
npm run build      # -> dist/ (load dist/ unpacked)
npm test
npx playwright test
npm run test:gateway
```

The release workflow (`.github/workflows/release.yml`) builds and publishes `AbedonFill-vX.Y.Z-chrome.zip` plus a SHA-256 checksum when a `vX.Y.Z` tag is pushed.

## Documentation

- [docs/INSTALLATION.md](docs/INSTALLATION.md) — illustrated installation guide
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — as-built architecture and diagrams
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — build, test and contribution workflow
- [docs/SECURITY.md](docs/SECURITY.md) — threat model, controls and open findings
- [docs/TASKS.md](docs/TASKS.md) — roadmap and release blockers
- [docs/PRD.md](docs/PRD.md) — product requirements intent
- [docs/PRIVACY.md](docs/PRIVACY.md) — privacy policy

## License

MIT — see [LICENSE](LICENSE).
