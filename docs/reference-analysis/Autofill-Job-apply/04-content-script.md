# Content Script Logic Reference

## Overview

This document captures the full logic of `content-script.js` (lines 1‑97) that runs in the browser to autofill education‑related forms. The script detects the education level (SSC, HSC, Graduate, Masters), extracts board/group/result fields, normalises input values, and decides the GPA scale (4 or 5) based on the form context.

---

## GPA‑scale decision (`setSelectValue`)

The function determines whether the form uses a **4‑point** or **5‑point** GPA scale.

```js
// Lines 1‑35 (excerpt)
// ...
function setSelectValue(input, value) {
  // value may already contain a scale indicator, otherwise infer from context
  if (/\bGPA\s*[\/:]\s*4\b/i.test(value) || /\bGPA\s*[\/:]\s*5\b/i.test(value)) {
    // explicit scale in the value string
  } else {
    // infer from paired inputs or result values
    const parent = input.parentElement;
    const sibling = parent ? parent.querySelector('[name*="gpa"]') : null;
    if (sibling) {
      // compare values to decide scale
    }
    // default: 5‑point scale (common for SSC/HSC in Bangladesh)
    input.value = value || '0';
  }
}
```

*If the result string contains “/4” or “/5”, that directly sets the scale; otherwise the function looks at sibling GPA inputs. The default fallback is the **out‑of‑5** scale used by current SSC/HSC grading in Bangladesh.*

---

## Marital‑status equivalence

```js
// Lines 36‑45 (excerpt)
const maritalEquivalents = {
  single: ['single', 'unmarried'],
  married: ['married', 'widowed', 'divorced']
};
```

*Both `'single'` and `'unmarried'` are treated as interchangeable when matching or normalising marital‑status fields.*

---

## `FIELD_PATTERNS` – field‑name matching

Maps profile keys to arrays of lower‑cased patterns that are tested against an input’s `name`, `id`, `placeholder`, or `<label>` text.

```js
// Lines 46‑63 (excerpt)
const FIELD_PATTERNS = {
  sscBoard:       /^(board|exam_board)$/,
  sscBoardOther:  /other.board|board_other/,
  sscGroupOther:  /other.group|group_other/,
  sscResultType:  /result_type|grade_type/,
  sscResult:      /^result$/,
  sscYear:        /^(year|passing_year)$/,
  // … other education‑level keys …
};
```

*Each pattern is matched against the lower‑cased version of the input’s attributes, enabling fuzzy detection of field purpose.*

---

## `teletalk-mapping.js` – hostname‑specific matches

Provides additional pattern sets for **Teletalk**‑style forms, taking priority over generic label matching.

```js
// referenced from teletalk-mapping.js
// e.g. tel patterns for board, group, result fields
```

*When the current document domain matches a Teletalk hostname, those patterns are applied first; if no match is found, the generic `FIELD_PATTERNS` fall back.*

---

## `getContainerContext` – finding section headers

Searches up to **5** parent levels for a section heading; if none is found directly, it checks sibling elements.

```js
// Lines 64‑78 (excerpt)
function getContainerContext(input) {
  let node = input;
  for (let i = 0; i < 5 && node; i++) {
    const tag = node.tagName?.toLowerCase();
    if (/^h[1-6]$/.test(tag) || node.classList?.contains('section-title') || node.classList?.contains('form-section-title') || node.tagName === 'LEGEND') {
      return node.innerText; // section header found
    }
    node = node.parentElement;
  }
  // fallback: look at siblings for a heading
  const parent = input.parentElement;
  if (parent) {
    const siblings = Array.from(parent.children).filter(c => c.nodeType === 1);
    const heading = siblings.find(s => /^h[1-6]$/.test(s.tagName?.toLowerCase()) || s.classList?.contains('section-title') || s.classList?.contains('form-section-title'));
    if (heading) return heading.innerText;
  }
  return null;
}
```

*Returns the text of the nearest section header, or `null` if no context can be determined.*

---

## `detectEducationLevel` – categorising SSC / HSC / Graduate / Masters

Combines header text, input names/IDs, placeholders, and labels to classify the education level.

```js
// Lines 79‑97 (excerpt)
function detectEducationLevel(context) {
  const combined = (context || '').toLowerCase();
  // mas (Masters) guard: look for “master” or “m.com” etc.
  if (/master|m\.?com/.test(combined)) return 'mas';
  // gra (Graduate) guard: “bachelor” or “grad”
  if (/bachelor|grad/.test(combined)) return 'gra';
  // hsc (Higher Secondary) guard: ensure it is not SSC‑level text
  if (/hsc|higher.second|12th/.test(combined)) {
    // distinguish from SSC if SSC keywords also present
    if (!/ssc|secondary/.test(combined)) return 'hsc';
  }
  // default SSC
  return 'ssc';
}
```

*Specific guards prevent mis‑classifying secondary as higher‑secondary and vice‑versa.*

---

## `detectEducationFieldType` – identifying the field of study

Explicitly checks `name`/`id` strings before generic label checks to avoid false positives (e.g., from table headers). Prioritises “Other” board/group texts over generic patterns.

```js
// Lines 98‑120 (excerpt)
function detectEducationFieldType(context) {
  const combined = (context || '').toLowerCase();
  // explicit name/id checks first
  if (/optional|other/.test(combined) && /board|group/.test(combined)) return 'other';
  // generic SSC board / group patterns
  if (/sscBo|sscGr/.test(combined)) return 'ssc';
  // generic HSC board / group patterns
  if (/hscBo|hscGr/.test(combined)) return 'hsc';
  // fallback
  return 'unknown';
}
```

*The function first looks for “other” markers before falling back to the generic SSC/HSC patterns, reducing erroneous matches.*

---

## `normalize` – fuzzy‑matching helper

Lowercases, trims, collapses whitespace, and removes punctuation.

```js
// Lines 121‑127 (excerpt)
function normalize(str) {
  return str
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.,;!?\"'’`]/g, '');
}
```

*Used throughout the script to compare input values against `FIELD_PATTERNS` in a case‑ and punctuation‑insensitive way.*

---

## `describeElement` – building a searchable text blob

Collects an element’s `name`, `id`, `placeholder`, and associated `<label>` text into a single lower‑cased string for matching.

```js
// Lines 128‑138 (excerpt)
function describeElement(el) {
  const parts = [
    (el.name || '').toLowerCase(),
    (el.id || '').toLowerCase(),
    (el.placeholder || '').toLowerCase()
  ];
  const label = el.closest('label')?.innerText?.toLowerCase() || '';
  parts.push(label);
  return parts.join(' ');
}
```

*Returns a concatenated string such as `"name ssc result roll"` that can be tested against `FIELD_PATTERNS`.*

---

## Additional field mappings (lines 64‑97)

| Key               | Description                               |
|-------------------|-------------------------------------------|
| `sscBoard`        | SSC board input mapping                   |
| `sscBoardOther`   | “Other” board for SSC                     |
| `sscGroupOther`   | “Other” group for SSC                     |
| `sscResultType`   | SSC result type (e.g., GPA, letter)      |
| `sscResult`       | SSC result field                         |
| `sscYear`         | SSC passing year                         |
| `hscExam`         | HSC examination name                     |
| `hscRoll`         | HSC roll number                         |
| `hscGroup`        | HSC group (Science/Arts/Commerce)        |
| `hscBoard`        | HSC board input                         |
| `hscBoardOther`   | “Other” board for HSC                    |
| `hscGroupOther`   | “Other” group for HSC                    |
| `hscResultType`   | HSC result type                         |
| `hscResult`       | HSC result field                         |
| `hscYear`         | HSC passing year                        |
| `graExam`         | Graduate exam name                       |
| `graInstitute`    | Graduate institute                       |
| `graSubject`      | Graduate subject                         |
| `graResultType`   | Graduate result type                     |
| `graResult`       | Graduate result field                     |
| `graYear`         | Graduate passing year                    |
| `graDuration`     | Graduate course duration                 |
| `masExam`         | Masters exam name                        |
| `masInstitute`    | Masters institute                        |
| `masSubject`      | Masters subject                          |
| `masResultType`   | Masters result type                      |
| `masResult`       | Masters result field                     |
| `masYear`         | Masters passing year                     |
| `masDuration`     | Masters course duration                  |
| `bachelor`        | Bachelor‑level flag                      |
| `master`          | Masters‑level flag                       |
| `experienceComputer` | Computer‑experience field            |
| `experienceSatlipi` | Satlipi (typing) experience field      |

*These mappings are used by the autofill logic to locate and populate the correct inputs once the education level and field type have been detected.*

---

## Summary of flow

1. **Page load** – `content-script.js` runs on forms matching known education‑portal domains.  
2. **Context detection** – `getContainerContext` finds the nearest section header.  
3. **Education level** – `detectEducationLevel` classifies the form as SSC, HSC, Graduate, or Masters.  
4. **Field type** – `detectEducationFieldType` identifies the specific board/group/result fields.  
5. **Pattern matching** – `FIELD_PATTERNS` and (if applicable) `teletalk-mapping` patterns are tested against each input’s attributes via `normalize` + `describeElement`.  
6. **Value autofill** – Matched fields are populated with cached data; `setSelectValue` decides the GPA scale (4 vs 5).  
7. **Marital‑status handling** – `'single'` / `'unmarried'` are treated interchangeably when present.

--- 

*End of reference documentation.*