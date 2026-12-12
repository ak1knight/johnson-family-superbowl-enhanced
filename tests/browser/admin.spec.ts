import { test, expect } from '@playwright/test';

test('host results page needs the token, recovers from a wrong one, and saves settlement markers flat', async ({ page, request }) => {
    await page.goto('/admin-live');
    await expect(page.getByPlaceholder('1:45')).toHaveCount(1); // the dedicated anthem input
    await expect(page.getByPlaceholder('M:SS')).toHaveCount(0); // and no second, ignored copy of it
    const settleQ1 = page.getByLabel('Quarter 1 score');
    await expect(settleQ1).toBeChecked(); // fixture row has every category settled
    const saveNow = page.getByRole('button', { name: 'Save Now' });
    await expect(saveNow).toBeDisabled();

    // Direct writes without the token are refused before touching the row.
    expect((await request.patch('/api/winningentry/update/2026', { data: { settled: { anthem: false } } })).status()).toBe(401);

    const token = page.getByLabel('Host token (required to save results)');
    await token.fill('wrong-token-wrong-token');
    await page.getByRole('button', { name: 'Use token' }).click();
    await settleQ1.uncheck();
    await saveNow.click();
    await expect(page.getByText('Save failed: Host token missing or incorrect.')).toBeVisible();
    await expect(token).toBeVisible(); // bad token was dropped, so autosave stops retrying it

    await token.fill('browser-fixture-host-token');
    await page.getByRole('button', { name: 'Use token' }).click();
    await saveNow.click();
    await expect(page.getByText(/Last saved:/)).toBeVisible();

    const row = await (await request.get('/api/winningentry/2026')).json();
    expect(row.settled['score:Quarter 1']).toBe(false);
    expect(row.settled.anthem).toBe(true);
    expect(Object.hasOwn(row.entry, 'entry')).toBe(false);
    expect(row.entry.Patriots['Quarter 1'].score).toBe(0);

    await page.reload(); // token persists on this device
    await expect(page.getByLabel('Host token (required to save results)')).toHaveCount(0);
    await expect(page.getByLabel('Quarter 1 score')).not.toBeChecked();
});
