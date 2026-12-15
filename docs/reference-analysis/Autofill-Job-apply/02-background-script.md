# Background Service Worker (`background.js`) Reference

## Overview
`background.js` acts as the central service worker and message router for the BD Job Autofill extension. It handles storage operations via `chrome.storage.local` and coordinates messaging between content scripts, the popup, and extension state.

---

## Constants & Storage Keys
- **`STORAGE_KEYS`**: Defines keys used in `chrome.storage.local`:
  - `PROFILES`: `'profiles'`
  - `APPLICATIONS`: `'applications'`
  - `ACTIVE_PROFILE_ID`: `'activeProfileId'`

---

## Core Storage Helpers

### `storageGet(key)`
- **Purpose**: Reads a value from `chrome.storage.local` wrapped in a Promise.
- **Parameters**: `key` (`string`)
- **Returns**: `Promise<any>` resolving to the stored value or `undefined`.
- **Error Handling**: Rejects with `chrome.runtime.lastError.message` if an error occurs.

### `storageSet(key, value)`
- **Purpose**: Writes a value to `chrome.storage.local` wrapped in a Promise.
- **Parameters**: 
  - `key` (`string`)
  - `value` (`any`)
- **Returns**: `Promise<void>`
- **Error Handling**: Rejects with `chrome.runtime.lastError.message` if an error occurs.

---

## Message Handlers (Profiles & Applications)

### `handleGetProfiles()`
- Retrieves the list of profiles from storage. Returns an empty array `[]` if no valid array is stored.

### `handleSaveProfile(profile)`
- Validates the profile payload (ensuring `profile.id` exists) and updates or inserts the profile into stored profiles.
