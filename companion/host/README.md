# AbedonFill Companion (Windows)

A small Native Messaging host that lets AbedonFill start, stop and talk to the
local SMS gateway without a terminal, Node.js setup or manual control token.

```
Chrome extension ── Native Messaging ── Companion Host ── local SMS gateway
                                            (holds the control token in memory)
```

## Install

1. In AbedonFill → **SMS Sync**, press **Copy** next to the extension ID.
2. Run `Setup.cmd` (or `install.ps1`) from this folder. It reads the ID from the
   clipboard automatically; if the clipboard is empty it asks for the ID.
3. Return to AbedonFill and press **Connect Companion**.

`Setup.cmd` is a double-click installer wrapper. It registers the host for
Google Chrome under
`HKCU\Software\Google\Chrome\NativeMessagingHosts\com.abedonfill.companion`
and installs the Companion to
`%LOCALAPPDATA%\AbedonFill\Companion`.

The release package includes its own `node.exe`; users do **not** install
Node.js. Developers running from the source tree may use the Node.js already
installed on the machine.

Paired-phone hashes are kept in `%USERPROFILE%\.abedonfill-sms` (shared with
the manual gateway) and survive uninstalling the Companion. Only SHA-256 token
hashes are stored there.

## Uninstall

Run `Uninstall.cmd` in this folder, or in the installed folder:

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall
```

## Security model

- Only the extension origin listed in the host manifest can connect
  (`allowed_origins`, no wildcard).
- The extension can send a fixed command allowlist only: `ping`, `status`,
  `start`, `stop`, and allowlisted gateway routes. There is no arbitrary
  process launch or command execution.
- The gateway control token is generated with `crypto.randomBytes`, passed to
  the gateway over a stdin pipe (never argv/environment), held only in the host
  process memory, and never returned to the extension or written to disk.
- The gateway binds to `127.0.0.1` unless the user explicitly enables Wi-Fi
  access for phone pairing.
- The host keeps a single-instance PID lock; no background process runs after
  Chrome disconnects (the gateway's stdin closes and it shuts down).

## Build the release package

```powershell
powershell -ExecutionPolicy Bypass -File package.ps1
```

This stages the launcher, host scripts, gateway files and `node.exe`, then
creates `AbedonFill-Companion-Windows.zip`.

The launcher is built from `launcher.c` with MinGW (`gcc -O2 -s`). It fixes the
runtime paths relative to itself and forwards the native messaging handles; it
never uses user-provided arguments.

## Platforms

Windows is the working platform for this task. The host code is plain Node and
would port to macOS/Linux, but those installers and manifest locations are not
implemented yet.
