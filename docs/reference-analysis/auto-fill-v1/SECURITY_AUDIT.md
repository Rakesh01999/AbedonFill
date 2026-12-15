# Security Audit: `auto-fill-v1`

Scope: full reference source (`src/`, `manifest.json`, `README.md`). No running
system was tested; findings are from code review. Severity reflects impact on
personal data confidentiality and integrity for a privacy-first product.

## Summary

| ID | Finding | Severity |
| --- | --- | --- |
| S1 | Personal data stored remotely in Supabase, readable/writable by anyone with the anon key | Critical |
| S2 | RLS policies grant full CRUD to `anon` with `using (true)` / `with check (true)` | Critical |
| S3 | Supabase URL + anon key stored in plaintext in `chrome.storage.local` | High |
| S4 | No encryption at rest or in transit beyond TLS to Supabase | High |
| S5 | Hard-coded project URL and publishable key committed in `README.md` | High |
| S6 | `<all_urls>` host permission + content script injected into every frame | Medium |
| S7 | No user authentication; anon key is the only (non-)identity | Medium |
| S8 | `service_role` key misuse is only prevented by documentation | Medium |
| S9 | No integrity/CSRF protection beyond Supabase's own controls | Low |
| S10 | No LICENSE file in the archive; upstream provenance unclear | Low |

## Findings

### S1 / S2 — Open RLS policies (Critical)
`README.md` instructs the user to run SQL that:
- grants `select, insert, update, delete` to `anon`,
- creates policies `for select using (true)`, `for insert with check (true)`,
  `for update using (true) with check (true)`, `for delete using (true)`.

The README itself is honest that "anyone who obtains your project URL and
Publishable/Anon key can read, add, update, or delete records." Because the anon
key ships in the extension and is also committed in the README, this is
effectively an **unauthenticated public table**. All identity numbers, addresses,
and contact data of every user sharing a project are exposed.
**Impact:** mass disclosure / tampering of sensitive personal data.
**Remediation for AbedonFill:** do not replicate. Keep data local and encrypted;
if any remote sync is added, use real Supabase Auth with per-user RLS
(`auth.uid() = owner`) and never `using (true)`.

### S3 — Plaintext credentials (High)
`getCredentials()` reads `supabaseUrl`/`supabaseAnonKey` from
`chrome.storage.local`, which is unencrypted and readable by the extension and
by anyone with disk/browser-profile access. **Mitigation:** store only non-secret
config; never store secrets, and prefer a vault-held secret unlocked by a
passphrase.

### S4 — No application-layer encryption (High)
Records are plaintext JSON in Postgres and plaintext JSON in the REST bodies.
Only TLS protects transit. There is no field/record encryption, no passphrase,
no key derivation. AbedonFill targets Encrypted IndexedDB + passphrase-protected
vault, which directly addresses this.

### S5 — Committed credentials (High)
`README.md` lines 1–4 contain a Supabase project URL and a `sb_publishable_...`
key, plus a Google Drive link. Even if "publishable," it invites abuse of that
project. **Mitigation:** remove secrets from docs; use placeholders.

### S6 — Broad permissions (Medium)
`manifest.json` requests `host_permissions: ["<all_urls>"]` and injects the
content script into all URLs, all frames, `match_about_blank: true`. This is
needed for arbitrary job sites but maximizes attack surface and privacy exposure
(the script can read every page). **Mitigation:** scope to supported domains or
inject on demand via `activeTab` + `scripting` (AbedonFill already uses
`host_permissions: []` and `activeTab`).

### S7 / S8 — No auth, key-handling risk (Medium)
There is no login; the anon key is the sole credential. The README warns against
putting a `service_role` key in the extension, but nothing technical prevents it.
A mistaken service-role paste would grant full database control from the browser.

### S9 / S10 (Low)
Reliance on Supabase REST for authorization correctness; no local integrity
checks. No LICENSE file was found in the archive (only a GitHub URL in README),
so reuse terms must be confirmed upstream before porting code.

## What to keep vs. drop for AbedonFill

- **Keep (patterns):** URL validation, frame-aware fill orchestration, native
  value-setter technique, alias/score matching design.
- **Drop (anti-patterns):** remote plaintext storage, open RLS, plaintext
  credential storage, `<all_urls>` content injection, committed keys.
