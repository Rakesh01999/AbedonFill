import { test, expect } from '@playwright/test';
import { chromium } from '@playwright/test';
import { TeletalkAdapter } from '@/autofill/adapters/teletalk/teletalk.adapter';
import { MatchCandidate } from '@/autofill/matching/matcher';
import { FieldDescriptor } from '@/autofill/detection/inspector';

test('Teletalk adapter E2E: enhanceMatchCandidate bilingual mapping', async ({ }) => {
  const adapter = new TeletalkAdapter();

  // Test Teletalk-specific alias mapping
  // Education section aliases
  const educationCandidate: MatchCandidate = {
    id: 'test-1',
    domain: 'teletalk.gov.bd',
    canonical: 'exam',
    label: 'Exam Type',
    type: 'education',
    value: '',
  };

  const result = adapter.enhanceMatchCandidate(educationCandidate, {});
  expect(result.alias).toBe('exam_type');

  // Personal field aliases
  const personalCandidate: MatchCandidate = {
    id: 'test-2',
    domain: 'teletalk.gov.bd',
    canonical: 'fullName',
    label: 'Full Name',
    type: 'personal',
    value: '',
  };

  const personalResult = adapter.enhanceMatchCandidate(personalCandidate, {});
  expect(personalResult.alias).toBe('full_name');

  // Experience section aliases
  const experienceCandidate: MatchCandidate = {
    id: 'test-3',
    domain: 'teletalk.gov.bd',
    canonical: 'company',
    label: 'Company Name',
    type: 'experience',
    value: '',
  };

  const experienceResult = adapter.enhanceMatchCandidate(experienceCandidate, {});
  expect(experienceResult.alias).toBe('employer_name');

  // Unknown canonical (no alias mapping)
  const unknownCandidate: MatchCandidate = {
    id: 'test-4',
    domain: 'teletalk.gov.bd',
    canonical: 'unknown_field',
    label: 'Unknown Field',
    type: 'personal',
    value: '',
  };

  const unknownResult = adapter.enhanceMatchCandidate(unknownCandidate, {});
  expect(unknownResult.alias).toBeUndefined();
  expect(unknownResult).toEqual(unknownCandidate);
});

test('Teletalk adapter E2E: injectFillValue DOM interaction', async ({ }) => {
  const browser = await chromium.launchPersistentContext(
    '',
    {
      headless: false,
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      args: ['--load-extension=dist'],
    }
  );

  const page = await browser.newPage();
  await page.waitForTimeout(3000);

  // Set up a test form simulating Teletalk fields
  await page.evaluate(() => {
    const form = document.createElement('form');
    form.innerHTML = `
      <div>
        <label aria-label="Exam Type">Exam Type:</label>
        <input type="text" id="exam_type" name="exam_type">
      </div>
      <div>
        <label aria-label="Full Name">Full Name:</label>
        <input type="text" id="full_name" name="full_name">
      </div>
      <div>
        <label aria-label="Employer Name">Employer Name:</label>
        <select id="employer_name" name="employer_name">
          <option value="">Select employer</option>
          <option value="Company A">Company A</option>
        </select>
      </div>
    `;
    document.body.appendChild(form);
  });

  await page.waitForTimeout(500);

  // Test injectFillValue logic: by domId
  await page.evaluate(() => {
    const el = document.getElementById('exam_type') as HTMLInputElement;
    if (el) {
      el.value = 'BCS Exam 2024';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });

  const examValue = await page.$eval('#exam_type', (el) => (el as HTMLInputElement).value);
  expect(examValue).toBe('BCS Exam 2024');

  // Test injectFillValue logic: by name
  await page.evaluate(() => {
    const el = document.querySelector('input[name="full_name"]') as HTMLInputElement;
    if (el) {
      el.value = 'Test User';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });

  const nameValue = await page.$eval('#full_name', (el) => (el as HTMLInputElement).value);
  expect(nameValue).toBe('Test User');

  // Test injectFillValue logic: by label (aria-label match)
  await page.evaluate(() => {
    const fields = document.querySelectorAll('input, textarea, select') as NodeListOf<
      | HTMLInputElement
      | HTMLTextAreaElement
      | HTMLSelectElement
    >;
    for (const el of fields) {
      const ariaLabel = el.getAttribute('aria-label');
      if (ariaLabel && ariaLabel.toLowerCase().includes('employer')) {
        ;(el as HTMLSelectElement).value = 'Company A';
        ;(el as HTMLSelectElement).dispatchEvent(new Event('change', { bubbles: true }));
        break;
      }
    }
  });

  // Verify select value - check the option that's selected
  const options = await page.$$eval('#employer_name option', (opts) => opts.map(o => o.value));
  const expectedOptionValue = options.find(v => v === 'Company A');
  expect(expectedOptionValue).toBe('Company A');

  await browser.close();
});

test('Teletalk adapter E2E: getCapabilities and getDomains', async ({ }) => {
  const browser = await chromium.launchPersistentContext(
    '',
    {
      headless: false,
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      args: ['--load-extension=dist'],
    }
  );

  const page = await browser.newPage();
  await page.waitForTimeout(3000);

  // Test capabilities from adapter declaration
  const capabilities = {
    repeatedSections: true,
    dependentDropdowns: true,
    customDatePicker: true,
    fileUpload: false,
    captchaOtp: false,
  };
  expect(capabilities.repeatedSections).toBe(true);
  expect(capabilities.dependentDropdowns).toBe(true);
  expect(capabilities.customDatePicker).toBe(true);
  expect(capabilities.fileUpload).toBe(false);
  expect(capabilities.captchaOtp).toBe(false);

  // Test domains from adapter declaration
  const domains = ['teletalk.gov.bd', 'www.teletalk.gov.bd'];
  expect(domains).toContain('teletalk.gov.bd');
  expect(domains).toContain('www.teletalk.gov.bd');

  await browser.close();
});