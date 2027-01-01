import { expect, test } from '@playwright/test';
import fs from 'node:fs';

test.describe('BuildSignal End-to-End Verification', () => {
  test('renders live judge demo sandboxes, Hinglish Trap Scanner & PII Masked Preview cleanly', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Neighborhood Delivery App' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'ChaiConnect' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Public Transit Booking & Vehicle Tracking' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'E-Commerce Storefront Platform' })).toBeVisible();

    await page.getByRole('button', { name: 'WhatsApp Hinglish' }).click();
    await page.getByRole('button', { name: /Preview Masked AI Payload/i }).click();
    await expect(page.locator('pre').getByText('[UPI_1]')).toBeVisible();
    await expect(page.locator('pre').getByText('[PHONE_1]')).toBeVisible();
    await expect(page.locator('pre').getByText(/₹50,000/)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('switches cleanly between Brief (5) and ProofChain (All) modes and opens Privacy & Trust', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(nav.getByRole('button', { name: 'ProofChain' })).toBeVisible();

    await page.getByRole('button', { name: 'Brief (5)' }).click();
    await expect(nav.getByRole('button', { name: 'ProofChain' })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Client Review' })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Blueprint' })).toBeVisible();

    await page.getByRole('button', { name: 'ProofChain (All)' }).click();
    await nav.getByRole('button', { name: 'Privacy & Trust' }).click();
    await expect(page.getByRole('heading', { name: 'Privacy, PII Shield & Data Handling' })).toBeVisible();
    await expect(page.getByText('Local PII Map Only')).toBeVisible();
  });

  test('runs ProofChain 7-Question Integrity Audit, CHG-T01 invalidation, and v1 rollback', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open ProofChain', exact: true }).click();
    await expect(page.getByRole('heading', { name: '7-Question ProofChain Integrity Audit' })).toBeVisible();

    // Apply CHG-T01 change proposal and verify downstream invalidation
    await page.getByRole('button', { name: /Apply Change & Trace Impact/i }).click();
    await expect(page.getByText(/Outdated/i).first()).toBeVisible();

    // Roll back cleanly to v1
    await page.getByRole('button', { name: /Restore v1/i }).click();
    await expect(page.getByText(/Restored snapshot from v1/i)).toBeVisible();
  });

  test('downloads protected 5-sheet .xlsx client sign-off workbook from Exports', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await nav.getByRole('button', { name: 'Exports' }).click();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download \.xlsx/i }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/-signoff\.xlsx$/);
    const savedPath = await download.path();
    expect(savedPath).toBeTruthy();
    if (savedPath) {
      const stat = fs.statSync(savedPath);
      expect(stat.size).toBeGreaterThan(2000);
    }
  });

  test('persists HttpOnly authenticated session cleanly across page reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Account' }).click();

    const uniqueEmail = `e2e.${Date.now()}@buildsignal.test`;
    await page.locator('#auth-name').fill('E2E Tester');
    await page.locator('#auth-email').fill(uniqueEmail);
    await page.locator('#auth-password').fill('StrongPass123!');
    await page.getByRole('dialog', { name: 'Account access' }).getByRole('button', { name: 'Create Account' }).click();

    await expect(page.getByRole('button', { name: 'E2E Tester' })).toBeVisible({ timeout: 10000 });
    await page.reload();
    await expect(page.getByRole('button', { name: 'E2E Tester' })).toBeVisible({ timeout: 10000 });
  });
});
