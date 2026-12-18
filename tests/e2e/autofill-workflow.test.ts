import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium, expect, test } from '@playwright/test';

/**
 * Popup + Side Panel autofill against a local fixture.
 *
 * The test loads the built extension (dist/) in a real Chromium instance.
 * A temporary copy of the manifest grants host access to the fixture origin,
 * so no native permission prompt is needed; the extension code itself is
 * unchanged. The fixture form is never submitted.
 */
test('popup and side panel autofill a generic form', async () => {
  test.setTimeout(120000);
  const repo = process.cwd();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-autofill-e2e-'));
  const extensionDir = path.join(workDir, 'extension');
  fs.cpSync(path.join(repo, 'dist'), extensionDir, { recursive: true });
  const manifestPath = path.join(extensionDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*']; // test-only grant
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const file = path.join(repo, 'tests', 'fixtures', url.pathname === '/' ? 'autofill-form.html' : url.pathname.replace(/^\//, ''));
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const fixtureUrl = `http://127.0.0.1:${port}/autofill-form.html`;

  const context = await chromium.launchPersistentContext(path.join(workDir, 'profile'), {
    headless: false,
    args: [
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`,
      '--no-first-run',
    ],
  });

  const readFixture = (page: import('@playwright/test').Page) =>
    page.evaluate(() => {
      const shadow = document.querySelector('#shadow-host') as HTMLElement;
      const frame = document.querySelector('#frame') as HTMLIFrameElement | null;
      const frameDoc = frame?.contentDocument;
      return {
        fullName: (document.querySelector('#fullName') as HTMLInputElement).value,
        email: (document.querySelector('#email') as HTMLInputElement).value,
        phone: (document.querySelector('#phone') as HTMLInputElement).value,
        dob: (document.querySelector('#dob') as HTMLInputElement).value,
        district: (document.querySelector('#district') as HTMLSelectElement).value,
        gender: (document.querySelector('input[name="gender"]:checked') as HTMLInputElement | null)?.value || '',
        summary: (document.querySelector('#summary') as HTMLTextAreaElement).value,
        password: (document.querySelector('#password') as HTMLInputElement).value,
        captcha: (document.querySelector('#captcha') as HTMLInputElement).value,
        reactState: (document.querySelector('#reactState') as HTMLElement).textContent || '',
        passport: (shadow.shadowRoot?.querySelector('input') as HTMLInputElement | null)?.value || '',
        framePhone: (frameDoc?.querySelector('#framePhone') as HTMLInputElement | null)?.value || '',
        dynamicEmail: (document.querySelector('#dynamicEmail') as HTMLInputElement | null)?.value || '',
        submitted: (window as unknown as { __submitted: boolean }).__submitted,
      };
    });

  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 20000 });
    const extensionId = new URL(worker.url()).host;

    const fixturePage = await context.newPage();
    await fixturePage.goto(fixtureUrl);

    const popupPage = await context.newPage();
    popupPage.on('pageerror', (error) => console.log('[popup pageerror]', error.message));
    popupPage.on('console', (message) => {
      if (message.type() === 'error') console.log('[popup console]', message.text());
    });
    await popupPage.goto(`chrome-extension://${extensionId}/src/popup/index.html`);
    await popupPage.waitForTimeout(1500);
    if (await popupPage.locator('#passphrase-input').count()) {
      await popupPage.fill('#passphrase-input', 'verification-passphrase-123');
      await popupPage.locator('.btn--primary').first().click();
      await popupPage.waitForTimeout(2500);
    }

    const created = await popupPage.evaluate(async () =>
      chrome.runtime.sendMessage({
        action: 'CREATE_PROFILE',
        payload: {
          label: 'Autofill Test Profile',
          data: {
            personal: { fullName: 'Test Applicant', email: 'test.applicant@example.com', phone: '01712345678' },
            identity: { dateOfBirth: '1990-01-01', gender: 'Male' },
            address: {
              presentAddress: { line1: 'House 1, Road 2', district: 'Dhaka', division: 'Dhaka', postcode: '1207' },
              permanentAddress: {},
            },
            education: [], experience: [], skills: [], documents: [],
            customFields: { professionalSummary: 'Experienced software engineer.' },
          },
        },
      }),
    );
    expect((created as { status: string }).status).toBe('ok');
    const createdSecond = await popupPage.evaluate(async () =>
      chrome.runtime.sendMessage({
        action: 'CREATE_PROFILE',
        payload: {
          label: 'Second Profile',
          data: {
            personal: { fullName: 'Second Applicant' },
            identity: {}, address: {}, education: [], experience: [], skills: [], documents: [],
            customFields: {},
          },
        },
      }),
    );
    expect((createdSecond as { status: string }).status).toBe('ok');
    await popupPage.reload();
    await popupPage.waitForTimeout(1500);

    /* ---------- popup: one click ---------- */
    await fixturePage.bringToFront();
    await popupPage.getByRole('button', { name: 'Autofill this page' }).click();
    await popupPage.waitForSelector('.banner--success', { timeout: 45000 });
    const afterAuto = await readFixture(fixturePage);
    expect(afterAuto.fullName).toBe('Test Applicant');
    expect(afterAuto.email).toBe('test.applicant@example.com');
    expect(afterAuto.phone).toBe('01712345678');
    expect(afterAuto.dob).toBe('1990-01-01');
    expect(afterAuto.district).toBe('dhaka');
    expect(afterAuto.gender).toBe('Male');
    expect(afterAuto.summary).toBe('Experienced software engineer.');
    expect(afterAuto.reactState).toBe('test.applicant@example.com');
    expect(afterAuto.framePhone).toBe('01712345678');
    expect(afterAuto.dynamicEmail).toBe('test.applicant@example.com');
    expect(afterAuto.password).toBe('');
    expect(afterAuto.captcha).toBe('');
    expect(afterAuto.submitted).toBe(false);
    // No review / mapping / second-fill UI in the normal workflow.
    await expect(popupPage.locator('.review-list')).toHaveCount(0);
    await expect(popupPage.locator('.approve-label')).toHaveCount(0);
    await expect(popupPage.locator('.map-list')).toHaveCount(0);
    await expect(popupPage.getByRole('button', { name: 'Fill the form' })).toHaveCount(0);

    /* ---------- results drawer ---------- */
    const results = popupPage.locator('.results');
    await expect(results).toHaveCount(1);
    const toggle = results.locator('.results__toggle');
    // Compact by default so the primary action stays accessible.
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(results.locator('.results__stat')).toHaveCount(6);
    const resultsText = (await results.innerText()).toLowerCase();
    expect(resultsText).toContain('successfully filled');
    expect(resultsText).toContain('matched but skipped');
    // Tracking shows labels/statuses only, never applicant values.
    expect(resultsText).not.toContain('test.applicant@example.com');
    expect(resultsText).not.toContain('01712345678');
    expect(resultsText).not.toContain('test applicant');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(results.locator('.results__details')).toHaveCount(0);

    // Profile change clears the report so it never appears to belong to the new profile.
    await popupPage.locator('#profile-select').selectOption({ index: 1 });
    await expect(popupPage.locator('.results')).toHaveCount(0);
    await popupPage.locator('#profile-select').selectOption({ index: 0 });

    // A value the user already typed must not be overwritten.
    await fixturePage.evaluate(() => {
      const email = document.querySelector('#email') as HTMLInputElement;
      email.value = 'someone.else@example.com';
      email.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // Two synchronous clicks must still run Autofill exactly once.
    await popupPage.evaluate(() => {
      (window as any).__execCount = 0;
      const original = chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage = async (...args: any[]) => {
        if ((args[0] as any)?.action === 'EXECUTE_FILL_APPROVED') (window as any).__execCount++;
        return original(...args);
      };
      const button = Array.from(document.querySelectorAll('button')).find((b) =>
        (b.textContent || '').includes('Autofill this page'),
      ) as HTMLButtonElement;
      button.click();
      button.click();
    });
    await popupPage.waitForFunction(() => {
      const button = Array.from(document.querySelectorAll('button')).find((b) =>
        (b.textContent || '').includes('Autofill this page'),
      ) as HTMLButtonElement;
      return button && !button.disabled;
    }, null, { timeout: 20000 });
    expect(await popupPage.evaluate(() => (window as any).__execCount)).toBe(1);
    await expect(popupPage.locator('.results')).toHaveCount(1);
    expect((await readFixture(fixturePage)).email).toBe('someone.else@example.com');

    // Values already on the page are reported as preserved, not overwritten.
    await popupPage.locator('.results__toggle').click();
    const secondResults = (await popupPage.locator('.results').innerText()).toLowerCase();
    expect(secondResults).toContain('existing value preserved');
    await popupPage.locator('.results__toggle').click();

    /* ---------- side panel ---------- */
    await fixturePage.reload();
    const sidePage = await context.newPage();
    await sidePage.goto(`chrome-extension://${extensionId}/src/sidepanel/index.html`);
    await sidePage.waitForTimeout(800);
    await fixturePage.bringToFront();
    await sidePage.getByRole('button', { name: 'Inspect page' }).click();
    await sidePage.waitForSelector('.sidepanel__field--plan', { timeout: 45000 });
    const sideApproves = sidePage.locator('.sidepanel__approve input');
    for (let i = 0; i < await sideApproves.count(); i++) await sideApproves.nth(i).check();
    await sidePage.getByRole('button', { name: 'Fill confirmed fields' }).click();
    await sidePage.waitForTimeout(1000);
    const afterSide = await readFixture(fixturePage);
    expect(afterSide.email).toBe('test.applicant@example.com');
    expect(afterSide.submitted).toBe(false);

    // Switching the active tab clears the previous report.
    const otherTab = await context.newPage();
    await otherTab.goto('about:blank');
    await otherTab.bringToFront();
    await popupPage.waitForTimeout(600);
    await expect(popupPage.locator('.results')).toHaveCount(0);
    await otherTab.close();
    await fixturePage.bringToFront();

    /* ---------- Bangla localization + narrow popup ---------- */
    await popupPage.setViewportSize({ width: 320, height: 700 });
    await popupPage.evaluate(() => chrome.storage.local.set({ language: 'bn' }));
    await popupPage.reload();
    await fixturePage.reload();
    await fixturePage.bringToFront();
    await popupPage.getByRole('button', { name: 'এই পেজ অটোফিল করুন' }).click();
    await popupPage.waitForSelector('.results', { timeout: 45000 });
    await popupPage.locator('.results__toggle').click();
    const banglaResults = await popupPage.locator('.results').innerText();
    expect(banglaResults).toContain('অটোফিলের ফলাফল');
    expect(banglaResults).toContain('সফলভাবে পূরণ');
    const horizontalOverflow = await popupPage.evaluate(() => document.body.scrollWidth - 320);
    expect(horizontalOverflow).toBeLessThanOrEqual(1);

    // A lock broadcast clears the report. (Convenience Mode intentionally
    // refuses VAULT_LOCK, so the same session-storage event is simulated.)
    await popupPage.evaluate(() =>
      chrome.storage.session.set({ vaultLockBroadcast: { unlocked: false, reason: 'manual', at: Date.now() } }),
    );
    await popupPage.waitForTimeout(500);
    await expect(popupPage.locator('.results')).toHaveCount(0);
  } finally {
    await context.close();
    server.close();
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
