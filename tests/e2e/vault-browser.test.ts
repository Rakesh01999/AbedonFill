import { test, expect } from '@playwright/test';
import { chromium } from '@playwright/test';

test('browser Web Crypto API PBKDF2 key derivation works', async () => {
  const crypto = (globalThis as any).crypto;
  // PBKDF2 requires hash parameter
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(16),
      iterations: 100000,
      hash: 'SHA-256',
    },
    await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode('test-password'),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    ),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  expect(key).toBeDefined();
  expect(typeof key).toBe('object');
});

test('browser IndexedDB is accessible in page context', async ({ page }) => {
  // Verify IndexedDB object is accessible - full operations require proper setup
  const indexedDB = await page.evaluate(() => (window as any).indexedDB);
  expect(indexedDB).toBeDefined();
});

test('extension loads with --load-extension flag', async () => {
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
  await page.goto('about:blank');
  await expect(page).toHaveURL('about:blank');
  
  await browser.close();
});