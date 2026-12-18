# Extension icons

`manifest.json` references these paths (`icons` + `action.default_icon`):

- `icon16.png` — 16×16 PNG
- `icon48.png` — 48×48 PNG
- `icon128.png` — 128×128 PNG

Files in `public/` are copied verbatim into `dist/icons/` by Vite during
`npm run build`.

The three PNGs currently present are the supplied AbedonFill artwork at the
correct dimensions. Replace them only with owner-approved artwork of the same
sizes.
