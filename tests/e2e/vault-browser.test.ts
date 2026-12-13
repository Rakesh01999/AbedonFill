import { test, expect } from '@playwright/test';

test('vault initialize and check locked state', async ({ browser }) => {
  const context = await browser.newContext();
  await context.loadExtension('dist');
  const page = await context.newPage();
  
  await page.goto('chrome-extension://__MSG_EXTENSION_ID___/options.html');
  
  await expect(page.locator('[data-vault-status]')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('[data-vault-status]')).toContainText('locked');
  
  await context.close();
});

test('vault unlock with correct passphrase', async ({ browser }) => {
  const context = await browser.newContext();
  await context.loadExtension('dist');
  const page = await context.newPage();
  
  await page.goto('chrome-extension://__MSG_EXTENSION_ID___/options.html');
  
  await page.fill('[data-passphrase-input]', 'test-password');
  await page.click('[data-unlock-button]');
  
  await expect(page.locator('[data-vault-status]')).toContainText('unlocked');
  
  await context.close();
});

test('vault lock after manual lock', async ({ browser }) => {
  const context = await browser.newContext();
  await context.loadExtension('dist');
  const page = await context.newPage();
  
  await page.goto('chrome-extension://__MSG_EXTENSION_ID___/options.html');
  
  await page.fill('[data-passphrase-input]', 'test-password');
  await page.click('[data-unlock-button]');
  
  await page.click('[data-lock-button]');
  
  await expect(page.locator('[data-vault-status]')).toContainText('locked');
  
  await context.close();
});
