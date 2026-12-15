# 01‑manifest‑permissions.md

- **Manifest version:** 3 (line 1)
- **Extension ID & name:** defined at lines 2‑3
- **Version:** `1.0.0` (line 4)
- **Description:** brief auto‑fill helper for job application forms (line 5)
- **Default locale:** `"en"` (line 6)
- **Permissions:**
  - `"activeTab"` (line 7)
  - `"storage"` (line 8)
  - `"scripting"` (line 9)
  - `"https://*.educationboard.gov.bd/*"` for board result pages (line 10)
- **Host permissions:** additional ` Teletalk` endpoints (line 11)
- **Content scripts:** matched to `*.job-apply*` pages (line 12‑14)
- **Background:** service worker, type `"module"` (line 15)
- **Icons:** 16, 48, 128 px listed (line 16)
- **Optional APIs:** none declared (line 17)
