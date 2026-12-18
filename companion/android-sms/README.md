# AbedonFill SMS Companion (Android)

A small Android app that connects to the local AbedonFill SMS Gateway, sends
application SMS through the phone's own SIM, and forwards replies from the
allowed sender back to the extension for review.

This is a **separate companion project**; it is not part of the Chrome
extension build.

## What it does

1. You grant SMS permissions (explained in-app first).
2. You scan the pairing QR from AbedonFill → SMS Sync (or paste the URL/token).
3. The phone receives a device token, stored encrypted with Android Keystore.
4. You press **Start SMS sync**. A foreground service polls the local gateway,
   sends queued SMS with `SmsManager`, and reports the result.
5. Incoming SMS from the allowed sender (default `16222`) is forwarded to the
   gateway. Everything else is ignored immediately.

## Permissions

| Permission | Why |
|---|---|
| `INTERNET` | Reach the local gateway on your Wi-Fi. |
| `SEND_SMS` | Send the application SMS you queued in the extension. |
| `RECEIVE_SMS` | Receive the operator's reply. Android grants this for all SMS; the app filters immediately and never stores or logs other messages. |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC` | Keep polling only while you started sync. |
| `POST_NOTIFICATIONS` | Show the required foreground-service notice. |

No `READ_SMS`, no inbox access, no `CALL_PHONE`, no contacts, no location.

**Google Play:** `SEND_SMS`/`RECEIVE_SMS` are restricted permissions. This app is
intended for private sideloading on your own phone, not Play distribution. If
you ever want to publish it, you must justify the SMS use to Google or use the
default SMS handler role.

## Build

1. Install Android Studio (or the Android SDK + Gradle 8.7).
2. Open `companion/android-sms` as a project.
3. Let Gradle sync (it downloads AppCompat, Material and ZXing).
4. Connect your phone with USB debugging and press **Run**.

Command line, with the Android SDK configured:

```bash
cd companion/android-sms
gradle :app:assembleDebug
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

## Setup

1. On the computer:
   ```bash
   cd companion/sms-gateway
   node server.mjs --lan
   ```
2. In AbedonFill → SMS Sync: connect with the printed control token, create a
   pairing QR.
3. In the Android app: grant permissions, scan the QR, press **Pair phone**.
4. Set the allowed sender (`16222` by default) and press **Start SMS sync**.
5. Queue an SMS in AbedonFill; the phone sends it and the reply appears in the
   extension for review.

## Security notes

- The device token is encrypted with a non-exportable Android Keystore key.
- SMS bodies are never logged. The inbound receiver filters by sender before
  doing anything and holds the body only while posting it to the gateway.
- Pairing tokens expire and are single-use; **Unpair** deletes the device token.
- The gateway uses HTTP on the LAN; use a trusted Wi-Fi network.
- Dual-SIM phones use the default SMS SIM (`SmsManager.getDefault()`); choose
  the correct SIM in Android settings if needed.

## Verification status

The project targets the standard Android Gradle setup (AGP 8.5, JDK 17,
compileSdk 34), but it was **not built or run on a physical Android device in
this development environment** (no Android SDK/device available). Treat the
Gradle build, real-device pairing and SMS tests as required manual acceptance
steps.
