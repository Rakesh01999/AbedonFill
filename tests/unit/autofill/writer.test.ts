import { beforeEach, describe, expect, it } from 'vitest';
import { inspectPage } from '@/autofill/detection/inspector';
import { writeFillPlan } from '@/content/writer';

function descriptorFor(predicate: (field: ReturnType<typeof inspectPage>[number]) => boolean) {
  const found = inspectPage().find(predicate);
  if (!found) throw new Error('Descriptor not found');
  return found;
}

describe('DOM writer', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('fills a plain input and dispatches input/change events', async () => {
    document.body.innerHTML = '<label for="email">Email</label><input id="email" type="email" />';
    const input = document.getElementById('email') as HTMLInputElement;
    const events: string[] = [];
    input.addEventListener('input', () => events.push('input'));
    input.addEventListener('change', () => events.push('change'));
    const descriptor = descriptorFor((f) => f.domId === 'email');
    const outcome = await writeFillPlan([{ status: 'Confirmed', descriptor, value: 'test@example.com' }]);
    expect(outcome.filled).toBe(1);
    expect(input.value).toBe('test@example.com');
    expect(events).toEqual(['input', 'change']);
  });

  it('fills fields inside open shadow roots', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<label>Full name</label><input type="text" />';
    const descriptor = descriptorFor((f) => f.label === 'Full name' && f.type === 'text');
    const outcome = await writeFillPlan([{ status: 'Confirmed', descriptor, value: 'Shadow User' }]);
    expect(outcome.filled).toBe(1);
    expect((shadow.querySelector('input') as HTMLInputElement).value).toBe('Shadow User');
  });

  it('selects the matching option by label', async () => {
    document.body.innerHTML = `
      <label for="district">District</label>
      <select id="district"><option value="">Select</option><option value="dhaka">Dhaka</option></select>`;
    const select = document.getElementById('district') as HTMLSelectElement;
    const descriptor = descriptorFor((f) => f.domId === 'district');
    const outcome = await writeFillPlan([{ status: 'Confirmed', descriptor, value: 'Dhaka' }]);
    expect(outcome.filled).toBe(1);
    expect(select.value).toBe('dhaka');
  });

  it('clicks the matching radio and checkbox', async () => {
    document.body.innerHTML = `
      <fieldset><legend>Gender</legend>
        <label><input type="radio" name="gender" value="male" /> Male</label>
        <label><input type="radio" name="gender" value="female" /> Female</label>
      </fieldset>
      <label><input type="checkbox" name="subscribe" value="yes" /> Subscribe to updates</label>`;
    const radio = descriptorFor((f) => f.type === 'radio' && f.name === 'gender');
    const checkbox = descriptorFor((f) => f.type === 'checkbox' && f.name === 'subscribe');
    const outcome = await writeFillPlan([
      { status: 'Confirmed', descriptor: radio, value: 'Female' },
      { status: 'Confirmed', descriptor: checkbox, value: 'yes' },
    ]);
    expect(outcome.filled).toBe(2);
    expect((document.querySelector('input[value="female"]') as HTMLInputElement).checked).toBe(true);
    expect((document.querySelector('input[name="subscribe"]') as HTMLInputElement).checked).toBe(true);
  });

  it('does not overwrite a value the user already entered', async () => {
    document.body.innerHTML = '<label for="name">Full name</label><input id="name" value="Existing User" />';
    const descriptor = descriptorFor((f) => f.domId === 'name');
    const outcome = await writeFillPlan([{ status: 'Confirmed', descriptor, value: 'New User' }]);
    expect(outcome.filled).toBe(0);
    expect(outcome.failures[0]?.reason).toBe('already-filled');
    expect((document.getElementById('name') as HTMLInputElement).value).toBe('Existing User');
  });

  it('normalizes dates for date inputs', async () => {
    document.body.innerHTML = '<label for="dob">Date of birth</label><input id="dob" type="date" />';
    const descriptor = descriptorFor((f) => f.domId === 'dob');
    const outcome = await writeFillPlan([{ status: 'Confirmed', descriptor, value: '01/02/1996' }]);
    expect(outcome.filled).toBe(1);
    expect((document.getElementById('dob') as HTMLInputElement).value).toBe('1996-02-01');
  });

  it('writes contenteditable fields', async () => {
    document.body.innerHTML = '<div contenteditable="true" aria-label="Professional summary"></div>';
    const descriptor = descriptorFor((f) => f.type === 'contenteditable');
    const outcome = await writeFillPlan([{ status: 'Confirmed', descriptor, value: 'Hello world' }]);
    expect(outcome.filled).toBe(1);
    expect(document.querySelector('[contenteditable]')?.textContent).toBe('Hello world');
  });

  it('refuses password fields even if a plan marks them confirmed', async () => {
    document.body.innerHTML = '<label for="pass">Password</label><input id="pass" type="password" />';
    const descriptor = descriptorFor((f) => f.domId === 'pass');
    const outcome = await writeFillPlan([{ status: 'Confirmed', descriptor, value: 'secret' }]);
    expect(outcome.filled).toBe(0);
    expect((document.getElementById('pass') as HTMLInputElement).value).toBe('');
  });
});
