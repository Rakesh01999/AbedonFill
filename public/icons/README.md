# Extension icons — awaiting supplied artwork

Place the final AbedonFill icon files in this directory:

- `icon16.png` — 16×16 PNG
- `icon48.png` — 48×48 PNG
- `icon128.png` — 128×128 PNG

`manifest.json` already references these paths (`icons` + `action.default_icon`).
Files in `public/` are copied verbatim into `dist/icons/` by Vite during
`npm run build`. Until the real icon is supplied, Chrome will warn about the
missing files on Load Unpacked but the extension still loads.

The `icon16.png` / `icon48.png` / `icon128.png` files currently present are
fully transparent placeholders at the correct dimensions — they exist only so
the CRXJS build (which hard-fails on missing manifest assets) and Chrome load
work today. Overwrite all three with the official artwork when supplied; do
not ship the placeholders as the final icon.
