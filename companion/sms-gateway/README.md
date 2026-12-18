# AbedonFill SMS Gateway

A tiny local bridge between the AbedonFill Chrome extension and the Android
companion app. It runs on your computer, talks to your phone over your own
Wi-Fi/LAN, and never sends SMS or data to a cloud service.

## Requirements

- Node.js 20 or newer (no npm packages to install).
- The Android companion app (`companion/android-sms`) installed on your phone.
- Both devices on the same trusted network for phone pairing.

## Start

Ordinary users should use the **Companion** (`companion/host`) from AbedonFill →
SMS Sync. It starts and stops this gateway automatically and keeps the control
token inside the Companion process; no terminal or token handling is needed.

Developers can still run the gateway manually:

```bash
cd companion/sms-gateway
node server.mjs --control-token <your-token>          # localhost only
node server.mjs --lan --control-token <your-token>    # LAN access for the phone
```

Generate a throwaway token with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

The token is never printed by the gateway and is never written to disk. In the
extension, paste the URL and token into SMS Sync → Developer mode.

### Options

| Flag | Meaning |
|---|---|
| `--port 8787` | Listen port (default 8787). |
| `--lan` | Bind to all interfaces so the phone can reach the gateway. Without it the gateway only listens on `127.0.0.1`. |
| `--control-token <value>` | Required in manual mode. Never printed. |
| `--dev` | Enables the synthetic reply simulator (`POST /api/dev/simulate-reply`). Never use it for real applications. |
| `--allow-sender 16222` | Allowed SMS sender(s). Repeat the flag for more. Default `16222`. |
| `--public-host 192.168.1.10` | Override the host used in the pairing QR/URL. |
| `--data-dir <path>` | Where the paired-device file lives. Default `~/.abedonfill-sms`. |

## Security model

- **Loopback by default.** LAN exposure requires the explicit `--lan` flag.
- **Two credentials.** The extension uses a per-start control token; the phone
  gets a device token at pairing. Every sensitive request is authenticated.
- **Strong pairing.** Pairing tokens are 256-bit values from
  `crypto.randomBytes`, expire after five minutes and are single-use.
- **Hashed at rest.** Only SHA-256 hashes of device tokens are stored
  (`devices.json`, mode 0600). The control token is never stored.
- **Restricted CORS.** Only `chrome-extension://` origins (and same-origin) are
  allowed; there is no `Access-Control-Allow-Origin: *`.
- **Minimal retention.** SMS bodies, PINs and passwords live in memory, capped
  at 50 messages and auto-deleted after 15 minutes. They are deleted when you
  discard or save them. Outgoing bodies are dropped after the send report.
- **Narrow SMS access.** The phone never reads the SMS inbox; it only receives
  incoming SMS broadcasts and forwards messages from the allowed sender.
- **Rate limits and size limits.** Pairing attempts and body sizes are bounded.

The gateway speaks HTTP on the LAN because the phone cannot trust a
self-signed certificate without extra setup. Use it only on a trusted network.
Phone-to-gateway traffic never leaves your network.

## HTTP API

Extension (control token, header `X-Abedon-Control`):

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Public health/version (no secrets). |
| POST | `/api/pairing/start` | Create a pairing token (5 min, one use). |
| GET | `/api/pairing` | Current pairing info (token, URL, QR payload). |
| GET | `/api/state` | Devices, pairing, messages and job summaries. |
| POST | `/api/sms/send` | Queue `{recipient, body}` for the phone. |
| POST | `/api/messages/:id/ack` | Delete a reviewed message from memory. |
| POST | `/api/unpair` | Revoke all devices and purge pending state. |
| POST | `/api/dev/simulate-reply` | Dev mode only: inject a synthetic reply. |

Phone (device token, header `Authorization: Bearer <token>`):

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/pair` | Exchange a pairing token for a device token (no auth). |
| GET | `/api/device/jobs` | Claim queued outgoing SMS. |
| POST | `/api/device/report` | Report `{jobId, status: sent/failed}`. |
| POST | `/api/device/incoming` | Forward an incoming SMS `{sender, body}`. |
| POST | `/api/device/heartbeat` | Connection heartbeat. |

## Test

```bash
cd companion/sms-gateway
node --test
```

The tests cover CORS rejection, control/device authentication, pairing expiry
and single use, sender filtering, the dev simulator, and the guarantee that SMS
contents never reach the persisted state file.
