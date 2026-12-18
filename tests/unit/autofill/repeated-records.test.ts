import { beforeEach, describe, expect, it } from 'vitest';
import { inspectPage } from '@/autofill/detection/inspector';
import { getValue } from '@/autofill/engine/fill-plan';

describe('repeated record support', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('detects record kind and ordinal from bracketed names', () => {
    document.body.innerHTML = `
      <form>
        <fieldset><legend>Education</legend>
          <input name="education[0][exam]" />
          <input name="education[1][exam]" />
        </fieldset>
        <fieldset><legend>Work Experience</legend>
          <input name="experience[1][company]" />
        </fieldset>
      </form>`;
    const fields = inspectPage();
    const secondEducation = fields.find((field) => field.name === 'education[1][exam]');
    expect(secondEducation?.recordIndex).toBe(1);
    expect(secondEducation?.recordKind).toBe('education');
    const secondExperience = fields.find((field) => field.name === 'experience[1][company]');
    expect(secondExperience?.recordIndex).toBe(1);
    expect(secondExperience?.recordKind).toBe('experience');
  });

  it('resolves values from the matching education/experience record', () => {
    const profile = {
      educationRecords: [{ exam: 'SSC' }, { exam: 'HSC', result: '4.80' }],
      experienceRecords: [{ company: 'First Co' }, { company: 'Second Co', title: 'Senior' }],
    };
    expect(getValue('exam', profile, 1, 'education')).toBe('HSC');
    expect(getValue('result', profile, 1, 'education')).toBe('4.80');
    expect(getValue('organization', profile, 1, 'experience')).toBe('Second Co');
    expect(getValue('title', profile, 1, 'experience')).toBe('Senior');
  });
});
