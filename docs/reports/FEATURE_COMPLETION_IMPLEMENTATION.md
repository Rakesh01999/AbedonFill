# Feature Completion Implementation

Status snapshot for the CV import, Phone SMS Sync and sample-data work.
Reference repository: `E:\tmp\AbedonFill` (read-only). Primary repository:
`E:\work\AbedonFill`.

## 1. Reference inspection

| Area | Reference files inspected | What was reused |
|---|---|---|
| CV / PDF / OCR | `profiles.ts` (CV import section, ~1200-2100), `types/vendor.d.ts`, `lib/pdfjs/*`, `lib/tesseract/*`, `manifest.json` (CSP + web-accessible resources) | PDF.js text extraction, Tesseract fallback only when there is no text layer, OCR row reconstruction, present/permanent address table parser, education table parser, field regexes and date normalization. |
| SMS gateway | `server.ts`, `sms-bridge-data.json`, `sms-sync.ts`, `mobile-sms-bridge.ts`, `qrcode.min.js` | Teletalk reply parser and the practical pairing / send / reply workflow. The Express gateway itself was rewritten (see §5). |
| Android companion | `android-sms-gateway/**` (manifest, `MainActivity.java`, `SmsGatewayService.java`, `SmsReceiver.java`, `UssdAccessibilityService.java`, Gradle files) | The idea of a native companion that sends via `SmsManager` and forwards `SMS_RECEIVED` replies. The new app is much smaller and drops inbox, call, USSD/accessibility and Shizuku access. |
| Sample data / simulator | `profiles.ts` (`getSampleProfileData`), `server.ts` (`/api/sms/simulate-reply`), `mobile-sms-bridge.ts` demo buttons | Clearly-marked sample profiles and a dev-only synthetic SMS reply simulator. No permanent demo dashboard. |

## 2. What was implemented in the primary repository

### CV / PDF / OCR import (Profiles → Import CV)

- `src/core/cv-import.ts` (new, replaces the unused `localization/cv-import.ts` skeleton):
  - local PDF text extraction with vendored PDF.js;
  - OCR fallback through Tesseract.js only when the text layer is empty,
    loaded on demand (never at startup);
  - file type/size/page caps, progress callbacks, typed error codes;
  - extraction of name, email, phone, DOB, gender, NID, passport, address,
    SSC/HSC/graduation/masters, skills, summary and work experience;
  - returns `Partial<ProfileData>` for the existing schema (no second model).
- `src/options/main.tsx`: Import CV panel on Profiles with file selection,
  progress, error/warning states, review chips and a review notice in the
  existing profile editor. Import always opens a **new** profile form; nothing
  is saved until the user presses Create profile.
- Vendored assets: `public/vendor/pdfjs/*`, `public/vendor/tesseract/*`
  (copied from the reference `lib/`, local-only).
- `manifest.json`: `wasm-unsafe-eval` CSP for local wasm OCR.
- `src/options/index.html`: local PDF.js script tag.

### Phone SMS Sync (Options → SMS Sync)

- `companion/sms-gateway/` (new, dependency-free Node 20+ project):
  - `gateway.mjs` — HTTP server, pairing, auth, rate limits, message/job
    lifecycle; `server.mjs` CLI; `sms-parser.mjs`; `test/`.
- `src/shared/sms-gateway-client.ts`: typed local-gateway client and
  host-permission helper.
- `src/options/sms-sync.tsx`: connection (URL + control token), pairing QR
  rendering, device status, unpair, SMS composer with cost confirmation,
  parsed-reply review (PIN / fee / user ID / password / balance), copy,
  discard, save-to-profile, and a dev-only simulator.
- `src/options/main.tsx`: new `sms` page in the sidebar with hash routing.
- `src/options/index.html`: vendored QR renderer.
- `companion/android-sms/`: separate Android Studio project (Java) with
  pairing by QR/manual entry, Keystore-encrypted device token, explicit SMS
  permission flow, foreground sync service, sender-filtered inbound receiver.

### Sample data and simulator

- `src/core/sample-data.ts`: two fully synthetic profiles, marked with
  `[Sample]` labels and `__abedonfillSample` custom-field markers.
- Profiles → “Sample data & testing” accordion: explicit load/remove with a
  delete confirmation. Removal only touches marked profiles.
- SMS Sync dev simulator (gateway `--dev`): injects synthetic PIN or payment
  replies, clearly tagged “Simulated”.

## 3. Dependencies

No new npm packages in the extension build. PDF.js, Tesseract.js and the QR
renderer are vendored local assets (copied from the reference repository).
The gateway uses only Node built-ins. The Android app uses AppCompat, Material
and ZXing embedded (QR scan), declared in its own Gradle project.

## 4. Privacy and security changes over the reference

| Reference weakness | Primary implementation |
|---|---|
| `Math.random()` pairing tokens | `crypto.randomBytes(32)` (base64url), 5-minute expiry, single use. |
| Unauthenticated gateway endpoints | Per-request control token for the extension and bearer device token for the phone; constant-time comparison. |
| CORS `*` | Only `chrome-extension://` origins (and same-origin) are echoed; everything else is rejected. |
| Bind `0.0.0.0` | Loopback by default; `--lan` is an explicit opt-in. |
| Plaintext PIN/password in `sms-bridge-data.json` | No SMS content is persisted. Only SHA-256 device-token hashes live in `devices.json`; messages expire after 15 min and are deleted on discard/save. |
| Broad SMS/inbox access | Phone never reads the inbox. Only `SEND_SMS` + `RECEIVE_SMS`, immediate sender filtering, no READ_SMS, no call/contacts/USSD/accessibility. |
| SMS contents in logs | Gateway and Android code do not log bodies, PINs, passwords or tokens. |
| Pairing never invalidated | Unpair revokes device tokens and purges pending state; tokens are hashed. |

## 5. Deferred reference capabilities (investigated, not implemented)

- **Full-inbox sync** (`/api/sms/sync-inbox` + `READ_SMS`): reading the entire inbox gives the gateway every personal SMS on the phone and needs a broad, Play-restricted permission. The practical value for a job application is low because only the operator's reply matters. Not implemented; the phone forwards only incoming messages from the allowed sender.
- **USSD balance check** (`*152#` + accessibility service / `CALL_PHONE`): requires an AccessibilityService or phone-call permission and automates a carrier menu. That is a broad capability for a cosmetic balance readout. Not implemented.
- **Always-on paired device**: the reference keeps a server-side device record with a persistent pairing token. Here the phone keeps a device token in Android Keystore and the gateway keeps only its hash; sync is explicitly started/stopped by the user.
- **Public/demo dashboard**: the reference Express server also serves the web dashboard. AbedonFill keeps user-facing UI in the extension and only runs the gateway as a local bridge; the dev simulator is hidden behind `--dev` and the control token.

## 6. Testing

Verified in this environment:

- `npx tsc --noEmit` — passes.
- `npm run build` — passes; vendored assets and the new manifest CSP are in
  `dist/`.
- `npx vitest run tests/unit/cv/cv-import.test.ts` — 5/5 pass (field extraction,
  schema mapping, date normalization, no invented education rows, label
  suggestion).
- `cd companion/sms-gateway && node --test` — 12/12 pass (CORS, control/device
  auth, pairing expiry/single-use, sender filtering, dev simulator, no SMS
  content persisted).
- PDF.js text extraction and Tesseract OCR were exercised in headless
  Chromium against the vendored `dist/vendor` assets with a generated text PDF
  and a rendered canvas: both returned the expected text.
- The **full Options-page click path** was verified with Playwright loading the
  built extension: Import CV on a generated text PDF extracted 6 fields and
  opened a new profile editor with the name, email and phone filled; importing
  a generated image-only PDF ran the on-demand OCR fallback and extracted the
  name and email. Both runs rendered the review notice in the real extension UI.
- **Vault persistence:** the imported CV profile was saved through the normal
  encrypted vault flow, appeared in the profile list, and was still there after
  a page reload.
- **Sample data:** loading created the two marked `[Sample]` profiles; removing
  samples deleted both and left the real profile untouched.

Not verified here (hardware/browser dependent):

- OCR accuracy on low-quality real scans (the pipeline ran, but no real CV was
  available to judge accuracy).
- Real Android build, pairing and SMS send/receive (no Android SDK/device in
  this environment).
- Full Vitest suite is not green at baseline (pre-existing vault timeout
  failures and alias-dictionary collisions); these are unrelated to this work.

## 7. Manual acceptance steps

1. Load `dist/` unpacked in Chrome, create/unlock the vault.
2. Profiles → Import CV → choose a text-based PDF, review the filled form,
   save. Repeat with a scanned PDF to exercise on-demand OCR.
3. `cd companion/sms-gateway && node server.mjs --lan`; paste the token in
   SMS Sync; create a pairing QR.
4. Build/install `companion/android-sms`, grant SMS permissions, scan the QR,
   pair, start sync.
5. Queue an SMS, confirm the phone sends it, and check the reply appears
   parsed in the extension. Press Discard and confirm it disappears.
6. Profiles → Sample data → Load, verify the `[Sample]` tags, then Remove and
   confirm real profiles remain.

## Companion note

The normal SMS Sync path now uses the one-click Companion (Native Messaging)
instead of a manually started gateway and token. The manual URL/token flow is
still available under Developer mode. See
`docs/reports/NATIVE_MESSAGING_COMPANION.md` for installation, verification
and remaining platform work.

---

## Current status (added 2026-12-18, documentation audit)

Implementation record. Verification is uneven by design: CV import unit tests
pass but OCR accuracy on real scans is unverified; the gateway tests pass
(12/12); the Android app was never built or run on a device; the SMS round-trip
needs hardware. Statuses are reconciled in [../TASKS.md](../TASKS.md)
(CV-02, SMS-02, SMS-03, SMS-04).
