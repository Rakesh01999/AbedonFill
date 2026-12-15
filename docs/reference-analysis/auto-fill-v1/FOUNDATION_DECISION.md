# Foundation Decision: Should AbedonFill be built on `auto-fill-v1`?

## Recommendation

**No. Do not adopt `auto-fill-v1` as AbedonFill's foundation.** Use it only as a
*reference for specific autofill heuristics*. AbedonFill's existing architecture
is both more capable and better aligned with the product's privacy goals.

## Evaluation

| Criterion | `auto-fill-v1` | AbedonFill | Winner |
| --- | --- | --- | --- |
| Stack | Vanilla TS + Vite | React 19 + TS + Vite + Tailwind + Zod + Dexie | AbedonFill (matches target) |
| Storage model | Remote Supabase, plaintext | Local encrypted IndexedDB vault | AbedonFill |
| Privacy | Weak (open RLS, anon key) | Strong (passphrase vault, no host perms) | AbedonFill |
| Matching engine | Alias map + score in content script | Dedicated matcher/confidence/aliases/adapters | AbedonFill |
| Site adapters | None (generic heuristics) | Registry + Teletalk adapter | AbedonFill |
| UI | Hand-built DOM | React components | AbedonFill |
| Tests | None | Vitest + Playwright present | AbedonFill |
| Licensing | No LICENSE file in archive | MIT (own project) | AbedonFill |
| Field taxonomy completeness | Very complete (68 columns) | Uses vault schema | Roughly equal |
| Multi-frame fill | Solid | Needs verification | auto-fill-v1 (verify) |
| Size/simplicity | ~1,100 LOC, very readable | Larger | auto-fill-v1 |

## Rationale

1. **Divergent storage philosophy.** The reference is fundamentally remote-first
   with unencrypted data and open RLS. AbedonFill is local-first with an
   encrypted, passphrase-protected vault. Adopting the reference foundation
   would mean *removing* its core data layer and replacing it with AbedonFill's
   already-built one — negative net work.
2. **Framework mismatch.** Reference is framework-free DOM code; AbedonFill is
   React. Porting the UI would be a rewrite.
3. **AbedonFill already exceeds it** in matching structure, adapters, crypto,
   localization, and tests.
4. **Licensing uncertainty** (no LICENSE in the archive) makes wholesale code
   reuse risky without upstream confirmation.
5. **Security debt.** Carrying over any of the Supabase/credential/RLS patterns
   would be a regression.

## What the reference is still good for

- The **field taxonomy and option lists** as a checklist of Bangladeshi job-form
  fields AbedonFill should cover.
- The **matching heuristics** (grouped-field scoring, section-context probe,
  iterative select retry, `if_applicable_*` toggles).
- The **frame-orchestration** message pattern.

See `IMPLEMENTATION_GUIDE.md` for how to port these selectively.
