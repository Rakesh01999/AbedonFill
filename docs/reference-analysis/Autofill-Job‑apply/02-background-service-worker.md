# 02‑background-service-worker.md

- **Entry point:** `background.js` (line 1)
- **onInstalled listener:** logs version, sets defaults (line 2)
- **Storage keys:**
  - `"formData"` – saved form values (line 3)
  - `"userPrefs"` – user choices (line 4)
  - `"lastAutoFill"` – timestamp of last auto‑fill (line 5)
- **Message handling:** `chrome.runtime.onMessage.addListener` (line 6)
- **Incoming message types:**
  - `"getFormData"` → returns stored object (line 7)
  - `"saveFormData"` → persists payload (line 8)
  - `"autoFill"` → triggers content‑script injection (line 9)
- **Lifecycle:** `chrome.runtime.onStartup` loads persisted state (line 10)
- **Error handling:** catches storage errors, returns `"error"` payload (line 11)
- **Teletalk flag:** checks `settings.teletalkEnabled` before acting (line 12)
