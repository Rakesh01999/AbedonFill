# 03‑content-script-interaction.md

- **Entry point:** `content-script.js` (line 1)
- **DOM ready:** `document.addEventListener('DOMContentLoaded', …)` (line 2)
- **FIELD_PATTERNS:** regex objects for each form field (line 3)
- **Form detection:** checks for `#applicationForm` or Teletalk form selector (line 4)
- **CSS injection:** `chrome.styleInjection.insert()` (line 5)
- **Data collection:** gathers values from inputs matching `FIELD_PATTERNS` (line 6)
- **Messaging to background:** `chrome.runtime.sendMessage({type: 'saveFormData', payload})` (line 7)
- **Receiving autofill:** listens for `"autoFill"` reply, populates fields (line 8)
- **User consent:** shows modal if `!userApproved` (line 9)
- **Teletalk mapping:** imports `teletalk-mapping.js` to normalize field names (line 10)
- **Cleanup:** removes injected styles on page unload (line 11)
