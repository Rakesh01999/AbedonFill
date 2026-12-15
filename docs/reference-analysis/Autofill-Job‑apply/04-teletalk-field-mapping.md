# 04‑teletalk-field-mapping.md

- **Module:** `teletalk-mapping.js` (line 1)
- **Exported map:** `fieldMap` object (line 2)
- **Bangla ↔ English aliases:** e.g. `bangla: 'সম্পূর্ণ পদ 이름은...'` (line 3)
- **Field selector keys:** match input `name` or `id` attributes (line 4‑5)
- **Exact Teletalk fields:**
  - `applicantName`
  - `fatherName`
  - `motherName`
  - `ninNumber`
  - `registrationNumber`
- **Fallback mapping:** if exact name not found, uses partial match (line 6)
- **Normalization function:** `normalizeField(name)` strips Bangla diacritics (line 7)
- **Usage:** called from content‑script before sending data to background (line 8)
