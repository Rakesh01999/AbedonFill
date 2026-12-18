# Vendored local runtimes

These files are shipped inside the extension so CV import and phone pairing
work fully offline. They are loaded from the extension itself; no CDN or
network request is involved.

| Folder | Project | Version / origin | License |
|---|---|---|---|
| `pdfjs/` | [PDF.js](https://mozilla.github.io/pdf.js/) (`pdf.min.js`, `pdf.worker.min.js`) | Legacy UMD build, copied from the reference AbedonFill `lib/pdfjs` | Apache-2.0 |
| `tesseract/` | [Tesseract.js](https://github.com/naptha/tesseract.js) + `tesseract-core-lstm` wasm and `eng`/`ben` trained data | Copied from the reference AbedonFill `lib/tesseract` | Apache-2.0 (Tesseract.js); trained data from tessdata |
| `qrcode/` | [node-qrcode](https://github.com/soldair/node-qrcode) browser bundle (`qrcode.min.js`) | Copied from the reference AbedonFill repository root | MIT |

Keep the upstream license notices when updating these files.
