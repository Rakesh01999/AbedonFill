export interface FieldDescriptor {
  id: string;
  label: string;
  name: string | null;
  domId: string | null;
  placeholder: string | null;
  type: string;
  required: boolean;
  disabled: boolean;
  readonly: boolean;
  options: ReadonlyArray<{ value: string; label: string }> | null;
}

function getAttribute(el: Element, attr: string): string | null {
  const value = el.getAttribute(attr);
  return value === null ? null : value.trim();
}

function getBooleanAttribute(el: Element, attr: string): boolean {
  return el.hasAttribute(attr);
}

function extractSelectOptions(el: HTMLSelectElement): ReadonlyArray<{ value: string; label: string }> {
  const result: Array<{ value: string; label: string }> = [];
  for (const opt of el.options) {
    result.push({ value: opt.value, label: opt.label || opt.text || '' });
  }
  return result;
}

function resolveLabel(el: Element): string {
  const id = el.getAttribute('id');
  if (id) {
    const label = document.querySelector(`label[for="${id}"]`);
    if (label) {
      return label.textContent.trim();
    }
  }
  const parentLabel = el.closest('label');
  if (parentLabel) {
    return parentLabel.textContent.trim();
  }
  const aria = getAttribute(el, 'aria-label');
  if (aria) {
    return aria;
  }
  const labelledBy = getAttribute(el, 'aria-labelledby');
  if (labelledBy) {
    const labelledEl = document.getElementById(labelledBy);
    if (labelledEl) {
      return labelledEl.textContent.trim();
    }
  }
  const prev = el.previousSibling;
  if (prev && prev.nodeType === Node.TEXT_NODE) {
    const text = (prev as Text).textContent.trim();
    if (text) {
      return text;
    }
  }
  const legend = el.closest('fieldset')?.querySelector('legend');
  if (legend) {
    return legend.textContent.trim();
  }
  return '';
}

function shouldSkip(el: Element): boolean {
  if (el.tagName === 'INPUT' && el.getAttribute('type')?.toLowerCase() === 'hidden') {
    return true;
  }
  if (getBooleanAttribute(el, 'disabled')) {
    return true;
  }
  if (el.hasAttribute('hidden')) {
    return true;
  }
  return false;
}

function safeBtoa(str: string): string {
  const ascii = str.replace(/[^\x00-\x7F]/g, c => {
    return escape(c).replace(/%/g, '');
  });
  return btoa(ascii).replace(/=/g, '');
}

function generateStableId(first: string, ...rest: (string | null)[]): string {
  const hashSource = [first, ...rest].filter(p => p !== null && p !== '').join('|');
  return hashSource ? safeBtoa(hashSource) : crypto.randomUUID();
}

/** Identify repeated section patterns in field descriptors.
 *  Looks for fields with similar names, prefixes, or patterns that suggest
 *  they belong to repeated records (e.g., multiple education entries, experience entries).
 *  Returns a map of section name -> field indices that belong to that section.
 */
function identifyRepeatedSections(fields: FieldDescriptor[]): Map<string, number[]> {
  const sectionMap = new Map<string, number[]>();

  // Group fields by name prefix patterns
  // Education-related: 'education', 'edLevel', 'edInstitution', etc.
  // Experience-related: 'experience', 'jobTitle', 'company', etc.
  const educationPatterns = /education|edLevel|edInstitute|edYear/i;
  const experiencePatterns = /experience|jobTitle|company|position|from|to|responsibilities/i;

  for (let i = 0; i < fields.length; i++) {
    const field = fields[i];
    let sectionKey = '';

    if (educationPatterns.test(field.name ?? '') || educationPatterns.test(field.label ?? '')) {
      sectionKey = 'education';
    } else if (experiencePatterns.test(field.name ?? '') || experiencePatterns.test(field.label ?? '')) {
      sectionKey = 'experience';
    }

    if (sectionKey) {
      const existing = sectionMap.get(sectionKey) || [];
      existing.push(i);
      sectionMap.set(sectionKey, existing);
    }
  }

  // Only mark as repeated if there are 2+ fields in the section
  const result = new Map<string, number[]>();
  for (const [key, indices] of sectionMap) {
    if (indices.length >= 2) {
      result.set(key, indices);
    }
  }

  return result;
}

/** Handle repeated education/experience sections.
 *  For identified repeated sections, adds placeholder rows for user review.
 *  Non-destructive: does not overwrite existing user-entered values.
 *  Returns updated field descriptors with repeated-section markers.
 */
async function handleRepeatedSections(
  fields: FieldDescriptor[],
  _maxNewRows = 2,
): Promise<FieldDescriptor[]> {
  const sectionMap = identifyRepeatedSections(fields);
  let resultFields = fields;

  for (const sectionName of sectionMap.keys()) {
    const indices = sectionMap.get(sectionName) || [];

    // For each repeated section, mark the fields for UI layer to add rows
    // The actual adding of rows happens in the UI/profile layer;
    // here we identify and metadata-enable the sections

    // Add a special marker by ensuring the field descriptors are preserved
    // and can be identified by the fill-plan layer as repeated-section fields
    for (const idx of indices) {
      if (idx >= 0 && idx < resultFields.length) {
        // Mark field as part of a repeated section via the options property
        // This will be picked up by the fill-plan classification later
        if (!resultFields[idx].options) {
          resultFields[idx].options = [];
        }
        ;(resultFields[idx].options as any[]).push({
          value: 'add-row',
          label: 'Add another entry',
        });
      }
    }
  }

  // Return fields with repeated-section identification metadata
  // The actual row addition is handled by the UI/profile layer
  return resultFields;
}

/** Wait for DOM to stabilize after a change event */
function waitForDom(stableMs = 300): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, stableMs));
}

/** Trigger a change event on an element and wait for DOM stability */
async function triggerChangeAndWait(
  el: HTMLElement,
  stableMs = 300,
): Promise<void> {
  const event = new Event('change', { bubbles: true, cancelable: true });
  el.dispatchEvent(event);
  await waitForDom(stableMs);
}

/** Handle dynamic/dependent dropdowns by triggering parent changes.
 *  After triggering, re-inspects the page to capture updated options.
 *  Returns the updated field descriptors, or originals if no changes detected.
 */
async function handleDynamicDropdowns(
  fields: FieldDescriptor[],
  maxIterations = 3,
): Promise<FieldDescriptor[]> {
  let currentFields = fields;
  let iteration = 0;

  while (iteration < maxIterations) {
    iteration++;

    // Find select fields that may have dependent options
    const selectIndices: number[] = [];
    for (let i = 0; i < currentFields.length; i++) {
      if (currentFields[i].type === 'select') {
        selectIndices.push(i);
      }
    }

    // No selects found, stop
    if (selectIndices.length === 0) break;

    // For each select, check if it has a "parent" relationship
    // by looking for selects with the same name pattern or sequential naming
    const parentsToTrigger = new Set<number>();

    for (const idx of selectIndices) {
      const field = currentFields[idx];
      // Check if there's another select with a related name
      // e.g., "country" and "country_other", or "state" then "city"
      for (let j = 0; j < currentFields.length; j++) {
        if (j === idx) continue;
        if (currentFields[j].type !== 'select') continue;

        // Same name suggests dependency
        if (field.name === currentFields[j].name) {
          parentsToTrigger.add(j);
          break;
        }

        // Sequential naming patterns: "state" -> "city", "country" -> "province"
        const nameLower = field.name?.toLowerCase() || '';
        const otherNameLower = currentFields[j].name?.toLowerCase() || '';
        const sequentialPatterns = [
          'state'.includes(nameLower) && 'city'.includes(otherNameLower),
          'country'.includes(nameLower) && 'province'.includes(otherNameLower),
          'district'.includes(nameLower) && 'upazila'.includes(otherNameLower),
          'division'.includes(nameLower) && 'district'.includes(otherNameLower),
        ];
        if (sequentialPatterns.some((p) => p)) {
          parentsToTrigger.add(j);
          break;
        }
      }
    }

    // If no parent-child relationships detected, stop
    if (parentsToTrigger.size === 0) break;

    // Trigger change on parent selects and wait for DOM update
    for (const parentIdx of parentsToTrigger) {
      const parentEl = document.getElementById(
        currentFields[parentIdx].domId || '',
      ) as HTMLSelectElement | null;
      if (parentEl) {
        await triggerChangeAndWait(parentEl);
      }
    }

    // Re-inspect the page to capture updated options
    const refreshedFields = inspectPage();

    // Check if any select options changed significantly
    let changesDetected = false;
    for (let i = 0; i < currentFields.length; i++) {
      if (currentFields[i].type !== 'select') continue;
      const refreshed = refreshedFields.find(
        (f) => f.id === currentFields[i].id,
      );
      if (refreshed && refreshed.options?.length !== currentFields[i].options?.length) {
        changesDetected = true;
        break;
      }
    }

    if (!changesDetected) break;

    currentFields = refreshedFields;
  }

  return currentFields;
}

export function inspectPage(): FieldDescriptor[] {
  const fields: FieldDescriptor[] = [];
  const elements = document.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >('input, textarea, select');

  // Collect radio inputs by name for group processing
  const radioGroups = new Map<string, HTMLInputElement[]>();
  const radioElements: HTMLInputElement[] = [];

  for (const el of Array.from(elements)) {
    if (shouldSkip(el)) {
      continue;
    }

    const tag = el.tagName.toLowerCase();
    let type = el.getAttribute('type')?.toLowerCase() || '';
    if (tag === 'textarea') {
      type = 'textarea';
    } else if (tag === 'select') {
      type = 'select';
    } else if (tag === 'input' && !type) {
      type = 'text';
    }

    const name = getAttribute(el, 'name');
    const domId = getAttribute(el, 'id');
    const placeholder = getAttribute(el, 'placeholder');
    const required = getBooleanAttribute(el, 'required');
    const disabled = getBooleanAttribute(el, 'disabled');
    const readonly = getBooleanAttribute(el, 'readonly');

    if (tag === 'input' && type === 'radio') {
      radioElements.push(el as HTMLInputElement);
      if (name) {
        if (!radioGroups.has(name)) {
          radioGroups.set(name, []);
        }
        radioGroups.get(name)!.push(el as HTMLInputElement);
      }
      continue;
    }

    // Checkboxes and file inputs are emitted by their dedicated loops below;
    // pushing them here too would duplicate their descriptors.
    if (tag === 'input' && (type === 'checkbox' || type === 'file')) {
      continue;
    }

    let options: ReadonlyArray<{ value: string; label: string }> | null = null;

    if (tag === 'select') {
      options = extractSelectOptions(el as HTMLSelectElement);
    }

    const label = resolveLabel(el);
    const stableId = generateStableId(tag, name, domId, placeholder);

    fields.push({
      id: stableId,
      label: label || '',
      name: name || null,
      domId: domId || null,
      placeholder: placeholder || null,
      type: type || 'text',
      required,
      disabled,
      readonly,
      options,
    });
  }

  // Process radio groups: one field per same-name group
  for (const [name, radios] of radioGroups) {
    const options: Array<{ value: string; label: string }> = [];
    for (const el of radios) {
      const labelEl = el.closest('label')?.textContent?.trim() || el.getAttribute('aria-label') || el.textContent?.trim() || '';
      const value = el.getAttribute('value') || '';
      options.push({ value, label: labelEl });
    }

    // Use the first radio's id/placeholder for the group stable ID
    const first = radios[0];
    const domId = getAttribute(first, 'id');
    const placeholder = getAttribute(first, 'placeholder');
    const stableId = generateStableId('input', name, domId, placeholder);

    // Group label: prefer the fieldset legend ("Marital Status") over the
    // first option's own label ("Single"), which would never match.
    const groupLegend = first.closest('fieldset')?.querySelector('legend')?.textContent?.trim();

    fields.push({
      id: stableId,
      label: groupLegend || resolveLabel(first),
      name: name || null,
      domId: domId || null,
      placeholder: placeholder || null,
      type: 'radio',
      required: getBooleanAttribute(first, 'required'),
      disabled: false, // individual radios already filtered by :not([disabled])
      readonly: getBooleanAttribute(first, 'readonly'),
      options: options.length > 0 ? options as ReadonlyArray<{ value: string; label: string }> : null,
    });
  }

  // Process individual checkbox inputs (not part of a consolidated group)
  const checkboxes = document.querySelectorAll('input[type="checkbox"]:not([disabled])');
  for (const el of Array.from(checkboxes)) {
    if (shouldSkip(el)) continue;

    const name = getAttribute(el, 'name');
    const domId = getAttribute(el, 'id');
    const placeholder = getAttribute(el, 'placeholder');
    const required = getBooleanAttribute(el, 'required');
    const readonly = getBooleanAttribute(el, 'readonly');

    // capture label from following sibling text or associated label
    let labelText = '';
    const next = el.nextSibling;
    if (next && next.nodeType === Node.TEXT_NODE) {
      labelText = (next as Text).textContent.trim();
    }
    if (!labelText) {
      const labelEl = el.closest('label');
      if (labelEl) {
        labelText = labelEl.textContent.trim();
      }
    }
    const optionValue = el.getAttribute('value') || 'on';

    const stableId = generateStableId('input', name, domId, placeholder);

    fields.push({
      id: stableId,
      label: resolveLabel(el) || labelText,
      name: name || null,
      domId: domId || null,
      placeholder: placeholder || null,
      type: 'checkbox',
      required,
      disabled: false,
      readonly,
      options: optionValue ? [{ value: optionValue, label: labelText }] : null,
    });
  }

  // File inputs
  const fileInputs = document.querySelectorAll('input[type="file"]:not([disabled])');
  for (const el of Array.from(fileInputs)) {
    if (shouldSkip(el)) continue;

    const name = getAttribute(el, 'name');
    const domId = getAttribute(el, 'id');
    const placeholder = getAttribute(el, 'placeholder');
    const required = getBooleanAttribute(el, 'required');
    const readonly = getBooleanAttribute(el, 'readonly');

    const stableId = generateStableId('input', name, domId, placeholder);

    fields.push({
      id: stableId,
      label: resolveLabel(el),
      name: name || null,
      domId: domId || null,
      placeholder: placeholder || null,
      type: 'file',
      required,
      disabled: false,
      readonly,
      options: null,
    });
  }

  return fields;
}

export { handleDynamicDropdowns, handleRepeatedSections };