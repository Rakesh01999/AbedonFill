# Native Messaging Companion Integration

One-click local gateway integration for AbedonFill → SMS Sync.
Working platform for this pass: **Windows** (Chrome).

## 1. Previous vs. new workflow

**Before**

1. Open VS Code / a terminal.
2. Find `companion/sms-gateway`.
3. Run `node server.mjs`.
4. Copy the printed control token.
5. Paste it into SMS Sync.
6. Keep the terminal open while using SMS Sync.

**Now**

1. Install the Companion once (`Setup.cmd`, paste the extension ID shown in
   SMS Sync).
2. Open SMS Sync → **Connect Companion**.
3. The Companion starts the gateway, exchanges credentials internally, and
   reports status. Use Start/Stop, Refresh and Disconnect in the page.

No terminal, no Node.js install and no control-token handling for ordinary
users. Developer manual mode remains in a collapsed section for debugging.

## 2. Architecture and changed files

```
AbedonFill Options (SMS Sync)
        │  Chrome Native Messaging (fixed command allowlist)
        ▼
Companion Host  (node host.mjs, launched by abedonfill-host.exe)
        │  spawns gateway-runner.mjs; control token over stdin pipe
        ▼
Local SMS Gateway (127.0.0.1 by default; LAN only after explicit toggle)
        │
        ▼
Android companion (pairing QR, device bearer token)
```

Credential exchange:

- The host generates a 256-bit control token with `crypto.randomBytes`.
- The token is written to the gateway child's **stdin**, never argv or the
  environment. The child reads it once.
- The host keeps it in memory to proxy allowlisted gateway requests. It is
  never returned to the extension, put in a URL, logged or persisted.
- Android pairing tokens remain separate (5-minute, single-use, hashed device
  token at rest).

Key files:

| Area | Files |
|---|---|
| Native host | `companion/host/host.mjs`, `gateway-runner.mjs`, `launcher.c`, `bin/abedonfill-host.exe` |
| Installer / packaging | `companion/host/install.ps1`, `Setup.cmd`, `Uninstall.cmd`, `package.ps1`, `README.md` |
| Extension client | `src/shared/companion-client.ts` |
| SMS Sync UI | `src/options/sms-sync.tsx`, `src/options/index.html`, `src/localization/i18n.ts` |
| Permissions | `manifest.json` (`nativeMessaging`) |
| Gateway manual mode | `companion/sms-gateway/server.mjs`, `README.md` |
| Docs | this file, `docs/PROJECT_STRUCTURE.md`, `docs/ARCHITECTURE.md`, `docs/TASKS.md` |

Host commands accepted from the extension: `ping`, `status`, `start`, `stop`,
`gateway`. Gateway routes are an allowlist (`GET /api/state`,
`GET /api/pairing`, `POST /api/pairing/start`, `POST /api/sms/send`,
`POST /api/messages/:id/ack`, `POST /api/unpair`). Anything else is rejected.

## 3. Installation requirements

- Windows 10/11, Google Chrome.
- The Companion package (`AbedonFill-Companion-Windows.zip` built by
  `companion/host/package.ps1`), which contains `node.exe`.
- One-time setup: double-click `Setup.cmd`. It uses the extension ID from your
  clipboard (the Copy button in SMS Sync) or prompts for it.
- Android phone pairing is a separate, explicit step and still needs the
  Android companion built with Android Studio.

## 4. Is Node.js still required?

**For ordinary users: no.** The Companion release bundles `node.exe`
(`package.ps1`). Developers running from the source tree can use an installed
Node.js; the installer falls back to it only when `runtime/node.exe` is absent.

## 5. Is terminal usage still required?

**No for the normal workflow.** `Setup.cmd` is a double-click wrapper around
`install.ps1`; it asks for the extension ID and installs the host. Everything
afterwards happens inside AbedonFill. Developer manual gateway mode still uses
a terminal and is clearly marked as developer-only.

## 6. Security validation

| Requirement | Result |
|---|---|
| Gateway binds `127.0.0.1` by default | Yes; `--lan` only after the user enables the Wi-Fi toggle and restarts. |
| No automatic LAN access | Toggle is off by default; restart is explicit. |
| Cryptographically secure credentials | `crypto.randomBytes(32)` for control and pairing tokens. |
| Control token separate from Android token | Separate credentials and storage. |
| Native Messaging restricted to AbedonFill | Host manifest has one exact `allowed_origins` entry. A dummy extension with a different ID was rejected by Chrome: “Access to the specified native messaging host is forbidden.” |
| Validate extension messages | Fixed command allowlist, JSON shape checks, 1 MB message cap, 4 KB proxy body cap. |
| Prevent arbitrary process launch | No command/exec message exists; the only child process is the fixed gateway runner path. |
| No token in URLs/logs/storage | Token goes over stdin to the child, stays in host memory, is never returned to the page. Manual mode requires the developer to supply a token and no longer prints it. |
| Least privilege | Host runs as the user; gateway is loopback unless enabled; Android keeps the existing narrow SMS permissions. |
| Preserve sender filtering / review | Gateway and Android filtering unchanged; reply review UI unchanged. |
| Preserve pairing expiry / cleanup | Unchanged gateway tests pass. |
| Disconnect invalidates and cleans up | Host stops the gateway on port disconnect; verified no gateway process or port remained. |
| No silent restart/SMS | Crash shows an error and waits for the user; SMS still requires the existing confirm step. |

## 7. Build and test results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass |
| `npm run build` | Pass |
| `npm --prefix companion/sms-gateway test` | 12/12 pass |
| Native host protocol test (spawn launcher, framed JSON) | Pass: ping, status, start, state proxy, pairing, denied route, unknown command, stop (port closed), restart, host-exit cleanup |
| Bundled-runtime test (PATH without Node.js) | Pass: the packaged `node.exe` ran the host and gateway |
| Companion package build | Pass: `AbedonFill-Companion-Windows.zip` (≈34.7 MB) |
| Chrome UI: Connect Companion → gateway auto-start | Pass |
| Chrome UI: pairing QR generation | Pass |
| Chrome UI: Stop → Start → Disconnect → Reconnect | Pass |
| Chrome UI: LAN toggle → restart → `lanReachable` | Pass (warning disappears) |
| Chrome UI: gateway crash detection and recovery | Pass: killed the gateway child, UI showed “stopped unexpectedly”, no auto-restart, Start recovered |
| Chrome UI: Companion missing state | Pass (localized error shown) |
| Chrome UI: unauthorized extension origin | Pass (Chrome rejected the connection) |
| Full `npm test` | Same pre-existing baseline: 36 failed / 1622 passed (the 36 failures are the pre-existing vault-timeout and alias-dictionary cases; no new failures) |

## 8. Actual manual browser/device test results

Browser tests were run with Playwright driving the **real built extension**
loaded into Chromium, with the Companion installed in
`%LOCALAPPDATA%\AbedonFill\Companion`. Phone pairing used the real gateway and
a generated QR payload; no physical Android device was available.

**Not tested:** real Android device pairing, SMS send/receive over a carrier
SIM, dual-SIM selection. The Android app was not rebuilt in this pass.

## 9. Known limitations

- Windows-only installer; macOS/Linux native messaging manifest locations and
  installers are not implemented.
- The extension ID must be pasted once during Companion setup (Chrome
  extension IDs are not discoverable from the page).
- The LAN link is HTTP; use a trusted network.
- If the gateway child is force-killed, the queued in-memory messages are lost
  (no silent restart; the user starts it again).
- Multiple AbedonFill windows are serialized by a single-instance lock; the
  second window is told to close the other SMS Sync tab.
- QR pairing on Android is unchanged; the app still needs a real-device build
  and test.

## 10. Remaining work for production distribution

1. Code-sign the Windows launcher/installer and produce a proper MSI/EXE
   installer instead of `Setup.cmd`.
2. Auto-detect the installed extension ID during setup (or fix the extension ID
   with a manifest key for Web Store builds).
3. Package the Android companion (or replace it with a WebUSB/Web Bluetooth
   bridge if that becomes practical) and verify on real devices.
4. macOS/Linux Native Messaging manifests and installers.
5. Chrome Web Store review notes for the `nativeMessaging` permission and the
   Android SMS permission policy.
6. End-to-end carrier SMS test.

---

## Current status (added 2026-12-18, documentation audit)

The Windows implementation and its verification are current. Remaining work is
unchanged: macOS/Linux hosts (NM-04), the Android build and real-device SMS
test (SMS-03/SMS-04), and Chrome Web Store review (REL-07/D-4). See
[../TASKS.md](../TASKS.md).
