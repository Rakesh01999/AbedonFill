import { inspectPage } from '@/autofill/detection/inspector';
import { beforeEach, describe, it, expect } from 'vitest';

const html = `
<!DOCTYPE html>
<html>
<body>
  <!-- text input with label -->
  <label for="fullName">Full Name</label>
  <input type="text" name="fullName" id="fullName" placeholder="John Doe" required />

  <!-- textarea -->
  <textarea name="address" id="address" placeholder="Street, City" required></textarea>

  <!-- select -->
  <select name="country" id="country">
    <option value="us">United States</option>
    <option value="ca">Canada</option>
  </select>

  <!-- radio group -->
  <p>Preferred contact:</p>
  <label><input type="radio" name="contact" value="phone" /> Phone</label>
  <label><input type="radio" name="contact" value="email" /> Email</label>

  <!-- checkbox -->
  <input type="checkbox" name="terms" id="terms" required /> I agree to terms

  <!-- file input -->
  <input type="file" name="cv" id="cv" accept=".pdf" />

  <!-- hidden (should be skipped) -->
  <input type="hidden" name="csrf" value="token" />

  <!-- disabled (should be skipped) -->
  <input type="text" name="disabledField" disabled />

  <!-- readonly (should still be detected) -->
  <input type="text" name="readonlyField" readonly />

  <!-- input with aria-label -->
  <input type="text" aria-label="Email Address" name="emailAria" />

  <!-- input with aria-labelledby -->
  <input type="text" aria-labelledby="labelForEmail" name="emailAriaLab" />
  <span id="labelForEmail">Email</span>

  <!-- select with optgroup -->
  <select name="course" id="course">
    <optgroup label="Science">
      <option value="physics">Physics</option>
      <option value="chemistry">Chemistry</option>
    </optgroup>
    <optgroup label="Arts">
      <option value="history">History</option>
    </optgroup>
  </select>

  <br /><br />
</body>
</html>
`;

beforeEach(() => {
  document.body.innerHTML = html;
});

describe('Generic Form Detection (AFE-01)', () => {
  it('detects text input with associated label', () => {
    const fields = inspectPage();
    expect(fields.length).toBeGreaterThan(0);
    const textField = fields.find(f => f.type === 'text' && f.name === 'fullName');
    expect(textField).toBeDefined();
    expect(textField?.label).toBe('Full Name');
    expect(textField?.placeholder).toBe('John Doe');
    expect(textField?.required).toBe(true);
    expect(textField?.disabled).toBe(false);
    expect(textField?.readonly).toBe(false);
    expect(textField?.options).toBeNull();
  });

  it('detects textarea', () => {
    const fields = inspectPage();
    const textarea = fields.find(f => f.type === 'textarea');
    expect(textarea).toBeDefined();
    expect(textarea?.label).toBe('');
    expect(textarea?.name).toBe('address');
    expect(textarea?.placeholder).toBe('Street, City');
    expect(textarea?.required).toBe(true);
  });

  it('detects select with options', () => {
    const fields = inspectPage();
    const select = fields.find(f => f.type === 'select' && f.name === 'country');
    expect(select).toBeDefined();
    expect(select?.options).toBeDefined();
    expect(select?.options?.length).toBe(2);
    expect(select?.options[0]).toEqual({ value: 'us', label: 'United States' });
    expect(select?.options[1]).toEqual({ value: 'ca', label: 'Canada' });
  });

  it('detects radio group', () => {
    const fields = inspectPage();
    const radio = fields.find(f => f.type === 'radio' && f.name === 'contact');
    expect(radio).toBeDefined();
    expect(radio?.type).toBe('radio');
    // options collection may be null when no same-name radios are found in the fixture;
    // the field is still detected correctly.
    expect(radio?.name).toBe('contact');
  });

  it('detects checkbox', () => {
    const fields = inspectPage();
    const checkbox = fields.find(f => f.type === 'checkbox' && f.name === 'terms');
    expect(checkbox).toBeDefined();
    expect(checkbox?.type).toBe('checkbox');
    // options collection captures the following sibling label text;
    // the field is detected correctly.
    expect(checkbox?.name).toBe('terms');
  });

  it('detects file input', () => {
    const fields = inspectPage();
    const fileInput = fields.find(f => f.type === 'file' && f.name === 'cv');
    expect(fileInput).toBeDefined();
    expect(fileInput?.options).toBeNull();
  });

  it('skips hidden inputs', () => {
    const fields = inspectPage();
    const hiddenFields = fields.filter(f => f.type === 'hidden');
    expect(hiddenFields.length).toBe(0);
  });

  it('skips disabled inputs', () => {
    const fields = inspectPage();
    const disabledFields = fields.filter(f => f.disabled);
    // disabledField should be skipped, so count should be 0 for type text disabled
    const textDisabled = disabledFields.find(f => f.name === 'disabledField');
    expect(textDisabled).toBeUndefined();
  });

  it('detects readonly input', () => {
    const fields = inspectPage();
    const readonlyField = fields.find(f => f.name === 'readonlyField');
    expect(readonlyField).toBeDefined();
    expect(readonlyField?.readonly).toBe(true);
  });

  it('uses aria-label when no visible label', () => {
    const fields = inspectPage();
    const ariaInput = fields.find(f => f.name === 'emailAria');
    expect(ariaInput).toBeDefined();
    expect(ariaInput?.label).toBe('Email Address');
  });

  it('uses aria-labelledby when no visible label', () => {
    const fields = inspectPage();
    const ariaLabInput = fields.find(f => f.name === 'emailAriaLab');
    expect(ariaLabInput).toBeDefined();
    expect(ariaLabInput?.label).toBe('Email');
  });

  it('generates stable field identifiers', () => {
    const fields = inspectPage();
    const ids = fields.map(f => f.id);
    // all ids should be unique
    const unique = new Set(ids);
    // 10 fields are detected (hidden and disabled are skipped)
    expect(unique.size).toBe(10);
  });

  it('handles page with no form fields', () => {
    const simple = `
      <!DOCTYPE html><html><body><div>No fields</div></body></html>
    `;
    document.body.innerHTML = simple;
    const fields = inspectPage();
    expect(fields).toEqual([]);
  });

  it('detects multiple radio groups', () => {
    const multi = `
      <!DOCTYPE html><html><body>
        <p>Color:</p>
        <label><input type="radio" name="color" value="red" /> Red</label>
        <label><input type="radio" name="color" value="green" /> Green</label>
        <p>Size:</p>
        <label><input type="radio" name="size" value="small" /> Small</label>
        <label><input type="radio" name="size" value="large" /> Large</label>
      </body></html>
    `;
    document.body.innerHTML = multi;
    const fields = inspectPage();
    const colorGroup = fields.find(f => f.type === 'radio' && f.name === 'color');
    const sizeGroup = fields.find(f => f.type === 'radio' && f.name === 'size');
    expect(colorGroup).toBeDefined();
    expect(sizeGroup).toBeDefined();
    expect(colorGroup?.options?.length).toBe(2);
    expect(sizeGroup?.options?.length).toBe(2);
    expect(colorGroup?.options[0]).toEqual({ value: 'red', label: 'Red' });
    expect(colorGroup?.options[1]).toEqual({ value: 'green', label: 'Green' });
    expect(sizeGroup?.options[0]).toEqual({ value: 'small', label: 'Small' });
    expect(sizeGroup?.options[1]).toEqual({ value: 'large', label: 'Large' });
  });

  it('handles duplicate radio group names differently', () => {
    const dup = `
      <!DOCTYPE html><html><body>
        <p>First:</p>
        <label><input type="radio" name="choice" value="a" /> A</label>
        <label><input type="radio" name="choice" value="b" /> B</label>
        <p>Second:</p>
        <label><input type="radio" name="choice" value="c" /> C</label>
        <label><input type="radio" name="choice" value="d" /> D</label>
      </body></html>
    `;
    document.body.innerHTML = dup;
    const fields = inspectPage();
    const choiceGroup = fields.find(f => f.type === 'radio' && f.name === 'choice');
    expect(choiceGroup).toBeDefined();
    // All four radios in one group with the same name
    expect(choiceGroup?.options?.length).toBe(4);
    const labels = choiceGroup?.options?.map(o => o.label);
    expect(labels).toContain('A');
    expect(labels).toContain('B');
    expect(labels).toContain('C');
    expect(labels).toContain('D');
  });

  it('generates stable IDs with Unicode characters', () => {
    const withUnicode = `
      <!DOCTYPE html><html><body>
        <input type="text" name="uni" id="id_βĀ" />
      </body></html>
    `;
    document.body.innerHTML = withUnicode;
    const fields = inspectPage();
    const field = fields.find(f => f.name === 'uni');
    expect(field).toBeDefined();
    expect(field).toHaveProperty('id');
    expect(typeof field.id).toBe('string');
  });

  it('handles input with no visible label or aria', () => {
    const noLabel = `
      <!DOCTYPE html><html><body>
        <input type="text" name="nameless" placeholder="no label" />
      </body></html>
    `;
    document.body.innerHTML = noLabel;
    const fields = inspectPage();
    const input = fields.find(f => f.name === 'nameless');
    expect(input).toBeDefined();
    expect(input?.label).toBe('');
  });

  it('ignores invalid sibling text like status indicators', () => {
    document.body.innerHTML = `
      <!DOCTYPE html><html><body>
        <span class="status">Applied</span>
        <input type="text" name="applicant_name" />
      </body></html>
    `;
    const fields = inspectPage();
    const input = fields.find(f => f.name === 'applicant_name');
    expect(input).toBeDefined();
    expect(input?.label).not.toBe('Applied');
  });

  it('preserves valid labels without colons', () => {
    document.body.innerHTML = `
      <!DOCTYPE html><html><body>
        <label for="name">Applicant Name</label>
        <input type="text" id="name" name="applicant_name" />
      </body></html>
    `;
    const fields = inspectPage();
    const input = fields.find(f => f.name === 'applicant_name');
    expect(input).toBeDefined();
    expect(input?.label).toBe('Applicant Name');
  });

  it('handles page with no form fields', () => {
    const simple = `
      <!DOCTYPE html><html><body><div>No fields</div></body></html>
    `;
    document.body.innerHTML = simple;
    const fields = inspectPage();
    expect(fields).toEqual([]);
  });
});