# Vault Authentication Regression Fix Summary

**Root cause**: Salt format mismatch. The vault key derivation (`deriveKey()`) expects an `ArrayBuffer`, but the salt stored in IndexedDB could be in 3 formats depending on vault initialization timing:
- `ArrayBuffer` (new vaults, generated via `crypto.getRandomValues(new Uint8Array(16)).buffer`)
- `Uint8Array` (older format, stored directly)
- Base64-encoded string (legacy format)

Without normalization, `deriveKey()` would fail on non-ArrayBuffer formats, causing authentication regression.

**Exact change** (profiles.ts:96-109): Added salt normalization before `deriveKey()` call:

```typescript
let saltArrayBuffer: ArrayBuffer;
if (saltBuf instanceof ArrayBuffer) {
  saltArrayBuffer = saltBuf;
} else if (saltBuf instanceof Uint8Array) {
  // Uint8Array stored directly (original creation format)
  saltArrayBuffer = saltBuf.buffer.slice(0) as ArrayBuffer;
} else {
  // Base64-encoded salt string
  saltArrayBuffer = Uint8Array.from(atob(saltBuf), (c) => c.charCodeAt(0)).buffer;
}
```

**Backward compatible**: Handles all 3 existing salt formats without modifying any persisted data. The normalization runs on every `initialize()` call, converting whatever format the salt is stored in to `ArrayBuffer` for `deriveKey()`. Existing vaults with any salt format continue to work unchanged.

**Verification results**:
- Existing vault regression tests pass (correct/wrong passphrase on empty/filled vaults, data preservation across lock/unlock)
- No data migration required - the fix only normalizes the format on read
- TypeScript compilation successful