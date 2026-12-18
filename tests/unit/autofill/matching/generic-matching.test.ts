import { describe, expect, it } from 'vitest';
import { matchField } from '@/autofill/matching/matcher';
import type { FieldDescriptor } from '@/autofill/detection/inspector';

const field = (overrides: Partial<FieldDescriptor>): FieldDescriptor => ({
  id: 'test',
  label: '',
  name: null,
  domId: null,
  placeholder: null,
  type: 'text',
  required: false,
  disabled: false,
  readonly: false,
  options: null,
  ...overrides,
});

describe('generic field matching', () => {
  it('matches from a placeholder when no label exists', () => {
    const result = matchField(field({ placeholder: 'Enter your email address' }));
    expect(result.candidates[0]?.canonical).toBe('email');
  });

  it('matches from name/id attributes (camelCase and snake_case)', () => {
    expect(matchField(field({ name: 'firstName' })).candidates[0]?.canonical).toBe('firstName');
    expect(matchField(field({ domId: 'permanent_address_line1' })).candidates[0]?.canonical).toBe('permanentAddress');
  });

  it('uses autocomplete hints', () => {
    expect(matchField(field({ autocomplete: 'email' })).candidates[0]?.canonical).toBe('email');
    expect(matchField(field({ autocomplete: 'bday' })).candidates[0]?.canonical).toBe('dateOfBirth');
  });

  it('boosts email for type=email even with a vague label', () => {
    const result = matchField(field({ label: 'Contact', type: 'email' }));
    expect(result.candidates[0]?.canonical).toBe('email');
  });

  it('detects gender from a radio group', () => {
    const result = matchField(
      field({
        label: 'Gender',
        type: 'radio',
        options: [
          { value: 'male', label: 'Male' },
          { value: 'female', label: 'Female' },
        ],
      }),
    );
    expect(result.candidates[0]?.canonical).toBe('gender');
  });

  it('returns one best candidate and never plans two values for one field', () => {
    const result = matchField(field({ label: 'name' }));
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].canonical).toBe('fullName');
  });

  it('never matches passwords, OTP, CAPTCHA, payment, consent or file inputs', () => {
    expect(matchField(field({ label: 'Password', type: 'password' })).candidates).toHaveLength(0);
    expect(matchField(field({ label: 'One-time code', name: 'otp' })).candidates).toHaveLength(0);
    expect(matchField(field({ label: 'CAPTCHA verification' })).candidates).toHaveLength(0);
    expect(matchField(field({ label: 'Credit card number', name: 'card_number' })).candidates).toHaveLength(0);
    expect(matchField(field({ label: 'CVV', name: 'cvv' })).candidates).toHaveLength(0);
    expect(matchField(field({ label: 'I agree to the terms', type: 'checkbox' })).candidates).toHaveLength(0);
    expect(matchField(field({ label: 'Upload CV', type: 'file' })).candidates).toHaveLength(0);
  });
});
