import { expect, test } from '@playwright/test';

const BASE = process.env.BASE_PATH ?? '';
const url = path => `${BASE}${path}`;

test('the landing comparison reveals a result from the committed data', async ({ page }) => {
  await page.goto(url('/index.html'));
  await expect(page.getByRole('heading', { level: 1, name: 'Do you know what your appliances really cost?' })).toBeVisible();
  const choices = page.locator('#guess-pair button');
  await expect(choices).toHaveCount(2);
  await choices.first().click();
  await expect(page.locator('#guess-verdict')).not.toBeEmpty();
  await expect(page.getByRole('button', { name: 'Next pair ›' })).toBeVisible();
});

test('the homeowner AI drawer clears old keys and bounds its inputs', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('appliance-usage.ask', JSON.stringify({ key: 'old-secret' })));
  await page.goto(url('/overview.html'));
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await page.getByRole('button', { name: 'Ask about this home' }).click();
  await expect(page.getByRole('dialog', { name: 'Ask about this home' })).toBeVisible();
  await expect(page.getByLabel('Your question')).toHaveAttribute('maxlength', '600');
  await expect(page.getByLabel('API key')).toHaveAttribute('maxlength', '256');
  await expect(page.getByLabel('Model')).toHaveAttribute('maxlength', '128');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('appliance-usage.ask'))).toBeNull();
});
