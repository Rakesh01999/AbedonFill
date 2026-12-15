# Reference Analysis: `auto-fill-v1` ("Free Auto Job Fill")

This folder documents a source-level analysis of the reference Chrome extension
`auto-fill-v1` (product name **Free Auto Job Fill**, version `1.0.0`), located at
`E:\tmp\auto-fill-v1`, and evaluates it as a possible foundation for **AbedonFill**
(`E:\work\AbedonFill`).

## Documents

| File | Purpose |
| --- | --- |
| `README.md` | This index and executive summary. |
| `ARCHITECTURE.md` | Components, data model, build system, and how the pieces fit together. |
| `WORKFLOWS.md` | End-to-end runtime flows (setup, save, fill, matching, edit). |
| `SECURITY_AUDIT.md` | Security and privacy findings with severity and remediation. |
| `FEATURE_MAPPING.md` | Reference feature → AbedonFill target capability, gap analysis. |
| `FOUNDATION_DECISION.md` | Whether to use `auto-fill-v1` as the foundation, with rationale. |
| `IMPLEMENTATION_GUIDE.md` | Concrete guidance for porting ideas/code into AbedonFill. |

## Executive summary

`auto-fill-v1` is a small, dependency-light MV3 extension written in **vanilla
TypeScript + Vite** with **no UI framework**. It stores applicant data in the
user's *own* Supabase project and fills Teletalk / Bangladesh government job
forms by heuristic label/name matching across all frames.

Strengths:
- Very small, readable codebase (~1,100 lines of TS across 6 modules).
- Complete field taxonomy for Bangladeshi job applications (SSC/HSC/Graduation/Masters, addresses, identity docs).
- Robust multi-frame fill orchestration.
- Practical alias dictionary and a scoring matcher that handles grouped fields.

Weaknesses (see `SECURITY_AUDIT.md`):
- **Remote-first storage**: all personal data lives in Supabase, protected only by a browser-embedded anon key and `using (true)` RLS policies.
- Credentials stored in plaintext in `chrome.storage.local`.
- Broad `<all_urls>` host permission and content script on every frame.
- No encryption at rest, no passphrase, no local-first store.
- No automated tests; no LICENSE file in the archive.

These weaknesses are exactly the areas where AbedonFill's design goals
(local-first, passphrase-protected encrypted IndexedDB vault, privacy-first)
diverge. See `FOUNDATION_DECISION.md` for the recommendation.

## Analysis provenance

- Reference source read directly from `E:\tmp\auto-fill-v1\src`, plus
  `manifest.json`, `package.json`, `vite.config.ts`, and `README.md`.
- No files in either repository were modified during the analysis.
