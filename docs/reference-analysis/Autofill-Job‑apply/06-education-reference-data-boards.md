# 06‑education-reference-data-boards.md

- **Source:** `bd-education-reference-data.js` (line 30‑55)
- **Board constants:**
  - `BOARD_DHAKA` = `'dha'`
  - `BOARD_CHITTAGONG` = `'cht'`
  - `BOARD_RAJSHAHI` = `'raj'`
  - `BOARD_COMILLA` = `'com'`
  - `BOARD_BARISAL` = `'bar'`
  - `BOARD_SYLHET` = `'syl'`
  - `BOARD_NOAKHALI` = `'noa'`
- **Board map:** `boardNames[code]` returns Bangla name (line 31)
- **Dropdown options:** generated from this map (line 32)
- **Result URL builder:** appends board code to exam result API (line 33)
