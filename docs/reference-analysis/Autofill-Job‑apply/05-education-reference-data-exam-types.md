# 05‑education-reference-data-exam-types.md

- **Source:** `bd-education-reference-data.js` (line 17)
- **Exam type constants:**
  - `EXAM_TYPE_SSC` = `'ssc'` (line 18)
  - `EXAM_TYPE_HSC` = `'hsc'` (line 19)
  - `EXAM_TYPE_EQV` = `'eqv'` (line 20)
- **Description fields:** human‑readable names for each type (line 21)
- **Usage:** dropdown population in the UI (line 22)
- **Validation:** `isValidExamType(value)` checks against the set (line 23)
- **Default:** `EXAM_TYPE_SSC` when none selected (line 24)
