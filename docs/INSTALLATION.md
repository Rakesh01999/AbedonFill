# Installing AbedonFill

This guide is for ordinary users. You do **not** need Node.js, npm, a terminal, or the source code.

> **Controlled beta (v0.1.0).** This is an early beta with known security limitations. Do not store highly sensitive personal information, and create a verified encrypted backup before entering real data. It is not a security certification. See [SECURITY.md](SECURITY.md).

> **Screenshots were captured on Windows with Chrome's extension page. Chrome on macOS and Linux looks almost the same; the differences are noted where they matter.**

---

## 1. Before you start

You need:

- **Google Chrome** (or another Chromium browser) on Windows, macOS or Linux.
- The AbedonFill ZIP file, downloaded from the GitHub Releases page.
- About 5 minutes.

You do **not** need a GitHub account to download a release.

> **Important:** AbedonFill stores your profiles, documents and applications in your browser's local extension storage. Uninstalling the extension or switching to a different Chrome profile can make that data inaccessible. **Create and verify an encrypted backup first** (Options → Backup & restore). See [Uninstall Safely](#11-uninstall-safely).

---

## 2. Download AbedonFill

1. Open the Releases page: **https://github.com/Rakesh01999/AbedonFill/releases**
2. Under the newest release, download **`AbedonFill-vX.Y.Z-chrome.zip`** (for example `AbedonFill-v0.1.0-chrome.zip`).
3. Optional: download the matching **`.sha256`** file if you want to verify the download.

If the Releases page says there are no releases yet, no ready-to-install package has been published. Use the [developer installation](#13-developer-installation) instead, or ask the project owner.

> A screenshot of the Releases page will be added once the first release is published; there is no release to show today, and this guide does not use a mocked image.

---

## 3. Extract the ZIP

Do not try to load the ZIP itself into Chrome. Chrome needs the extracted folder.

**Windows:**

1. Open File Explorer and find the downloaded ZIP (usually in **Downloads**).
2. Right-click the ZIP and choose **Extract All…**
3. Accept the suggested location and click **Extract**.
4. Open the extracted folder.

![The downloaded ZIP in File Explorer](assets/installation/02-extract-zip.png)

**macOS:** double-click the ZIP in Finder.
**Linux:** right-click → *Extract Here* (or `unzip` in a terminal).

### What the extracted folder must contain

The folder you will select in Chrome must have **`manifest.json` directly inside it** (not one level deeper):

![The extracted folder with manifest.json at its root](assets/installation/03-extracted-folder.png)

If you see a folder inside a folder, open the inner folder until `manifest.json` is visible. That inner folder is the one Chrome needs.

---

## 4. Install in Google Chrome

1. Open Chrome.
2. Go to **`chrome://extensions`** (copy this into the address bar and press Enter).

![Chrome's Extensions page](assets/installation/04-chrome-extensions.png)

---

## 5. Enable Developer Mode

In the top-right corner of the Extensions page, turn on **Developer mode**.

![Developer mode enabled](assets/installation/05-developer-mode.png)

This only enables manual installation. AbedonFill does not run any developer tools or code on your computer.

---

## 6. Load the Unpacked Extension

1. Click **Load unpacked**.
2. In the folder picker, select the folder that contains **`manifest.json`** (the folder from section 3).
3. Click **Select Folder** (Windows) or **Open**.

![The Load unpacked button](assets/installation/06-load-unpacked.png)

If Chrome says *"Manifest file is missing or unreadable"*, you selected the wrong folder. Go back one level and select the folder where `manifest.json` is visible.

You should now see the AbedonFill card:

![AbedonFill loaded in Chrome](assets/installation/08-extension-installed.png)

Keep **Developer mode** on if you want to update the extension manually later by clicking the reload icon on its card.

---

## 7. Pin AbedonFill (optional, recommended)

1. Click the **puzzle-piece icon** in Chrome's toolbar.
2. Find **AbedonFill** in the list.
3. Click the **pin icon** next to it.

The AbedonFill icon then stays in your toolbar for quick access.

> This toolbar step is browser UI that could not be captured reliably in the documentation environment; the Extensions page also offers a **Pin new extensions to Toolbar** toggle (visible in the screenshots above).

---

## 8. Initial Vault Setup

Open AbedonFill (click its toolbar icon, or open **Options** from its card).

By default AbedonFill uses **Convenience Mode**: the vault opens automatically on this device and no password is required. This is the fastest way to start.

![Vault & security settings](assets/installation/10-vault-setup.png)

If you want a password prompt (for example on a shared computer):

1. Open **Vault & security**.
2. Choose **Protected Mode**.
3. Enter a strong passphrase (12+ characters) when asked.
4. Optionally enable **Auto-Lock** and choose 5/10/15/30 minutes of inactivity.

> **Remember your passphrase.** There is no password reset. Recovery shares exist but currently still require the original passphrase. Keep a backup.

---

## 9. Create Your First Profile

1. Open **Profiles**.
2. Click **New profile**.
3. Fill in your details. Only a profile label is required; everything else is optional and can be added later.
4. Click **Create profile**.

![Creating the first profile with example data](assets/installation/11-create-first-profile.png)

Once saved, the profile appears in the list and can be selected in the popup:

![Saved profile](assets/installation/12-profile-saved.png)

Then open a job application form, open the AbedonFill popup, choose the profile and click **Autofill this page**. AbedonFill fills the fields it is confident about and shows a results summary. It never submits the form.

---

## 10. Update AbedonFill

1. **Back up first:** Options → Backup & restore → download an encrypted backup.
2. Download the new ZIP from the Releases page and extract it (overwrite the old folder or use a new one).
3. Go to `chrome://extensions` and click the **reload** icon on the AbedonFill card.
4. If you extracted to a new folder, click **Remove** on the old card first, then **Load unpacked** and select the new folder.
5. Unlock AbedonFill and confirm your profiles are still there.

Your data lives in the extension's browser storage, keyed to the extension, not in the ZIP folder, so replacing the folder normally keeps your data. A backup is still mandatory before updating.

---

## 11. Uninstall Safely

**Uninstalling can delete your locally stored profiles, documents and applications.** Chrome does not guarantee that extension data survives removal.

Before uninstalling or switching Chrome profiles:

1. Open **Options → Backup & restore** and download an encrypted backup.
2. Test that the backup restores on a separate Chrome profile (optional but recommended).
3. Only then remove the extension: `chrome://extensions` → **Remove**.

To restore later, reinstall AbedonFill, unlock it, open **Backup & restore** and import the backup file with its passphrase.

---

## 12. Troubleshooting

| Problem | What to do |
|---|---|
| **"Manifest file is missing or unreadable"** | You selected the wrong folder. Select the folder where `manifest.json` is directly visible. |
| **The ZIP will not load** | Extract it first. Chrome loads folders, not ZIP files. |
| **No AbedonFill icon in the toolbar** | Click the puzzle-piece icon and pin AbedonFill (section 7). |
| **Autofill does nothing** | Click **Autofill this page** and accept Chrome's host-access prompt for that site. |
| **Local `file://` pages do not work** | On `chrome://extensions`, open AbedonFill → Details and enable **Allow access to file URLs**. |
| **The vault keeps locking** | You enabled Auto-Lock. Change it in **Vault & security**. |
| **The vault asks for a passphrase after Chrome restarts** | You are in Protected Mode. That is expected; enter your passphrase. |
| **"This extension may have been corrupted"** | Remove it and load the extracted folder again. |
| **Chrome says the extension is not supported** | Use Chrome/Chromium (Manifest V3 is required). |

If nothing helps, open an issue at **https://github.com/Rakesh01999/AbedonFill/issues** and include your Chrome version and the exact error text. Never paste real personal data, passwords or your vault file.

---

## 13. Developer Installation

For contributors only. You need Node.js 20+, npm and Git.

```bash
git clone https://github.com/Rakesh01999/AbedonFill.git
cd AbedonFill
npm install
npm run build
```

Then load the generated **`dist/`** folder with **Load unpacked** (same steps as sections 4–6). Do not load the repository root or `src/`.

```bash
npm run dev          # Vite dev server
npm test             # unit tests (current baseline is not fully green)
npx playwright test  # e2e tests
npm run test:gateway # local SMS gateway tests
```

See [DEVELOPMENT.md](DEVELOPMENT.md) for the full workflow, test baseline and troubleshooting.

---

## 14. Optional SMS Companion Setup

SMS Sync lets AbedonFill send an application SMS and read the operator's reply. It requires a computer and an Android phone on the same trusted network, and it is **optional** — autofill works without it.

- **Windows Companion (recommended):** install from `companion/host` with `Setup.cmd`; see [companion/host/README.md](../companion/host/README.md).
- **Developer/manual gateway:** run `companion/sms-gateway` with a control token; see [companion/sms-gateway/README.md](../companion/sms-gateway/README.md).
- **Android app:** build `companion/android-sms` yourself; it is not distributed and has not been device-tested here. See [companion/android-sms/README.md](../companion/android-sms/README.md).

Only use SMS Sync on a trusted Wi-Fi network. The gateway speaks HTTP on your LAN because a phone cannot trust a self-signed certificate without extra setup.
