import { test, expect, type Page } from '@playwright/test';
import { entryFixture, testSeason } from '../fixtures';
import { getSeason } from '../../src/data/seasons';

async function noOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function fillEntry(page: Page, name: string) {
    await page.goto('/');
    for (const input of await page.locator('input[type="number"]').all()) await input.fill('0');
    await page.getByPlaceholder('M:SS').fill('1:30');
    for (const question of testSeason.questions.slice(1)) {
        if (question.options) await page.getByRole('group', { name: question.question }).getByRole('radio').first().check();
    }
    await page.locator('input[name="name"]').fill(name);
}

test('synthetic entry saves to local DynamoDB, shows receipt and opens year-scoped My Picks at 360px', async ({ page, request }) => {
    await fillEntry(page, 'Sample Receipt');
    await page.getByRole('button', { name: 'Submit picks', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'You’re on the board.' })).toBeVisible();
    const link = page.getByRole('link', { name: 'Open My Picks' });
    const href = await link.getAttribute('href');
    expect(href).toMatch(/^\/big_board\?year=2026&entry=\d+$/);
    const id = Number(new URL(href!, 'http://local').searchParams.get('entry'));
    const rows = await (await request.get('/api/entry/2026')).json();
    expect(rows.find((row: { id: number }) => row.id === id).entry.Patriots.Final.score).toBe(0);
    await noOverflow(page);
    await page.screenshot({ path: 'test-results/receipt-360.png' });
    await link.click();
    await expect(page.getByLabel('Choose your entry')).toHaveValue(String(id));
    await expect(page.getByRole('heading', { name: 'My Picks', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Choose your entry')).toHaveValue(String(id));
    await noOverflow(page);
    await page.screenshot({ path: 'test-results/my-picks-360.png' });
});

test('duplicate names, explicit clear, changing year, links and device pins remain scoped by entry ID', async ({ page }) => {
    await page.goto('/big_board?year=2026&entry=101');
    await expect(page.getByLabel('Choose your entry')).toHaveValue('101');
    await page.getByLabel('Choose your entry').selectOption('102');
    await expect(page).toHaveURL(/entry=102/);
    await page.getByRole('button', { name: 'Pin on this device' }).click();
    await page.goto('/big_board?year=2026');
    await expect(page.getByLabel('Choose your entry')).toHaveValue('102');
    await page.getByRole('button', { name: 'Clear selection' }).click();
    await expect(page).toHaveURL(/entry=$/);
    await page.reload();
    await expect(page.getByLabel('Choose your entry')).toHaveValue('');
    await page.getByRole('combobox', { name: 'Season', exact: true }).selectOption('2025');
    await expect(page.getByLabel('Choose your entry')).toHaveValue('');
    await expect(page.getByText(/awaiting host review/)).toBeVisible();
    await page.goto('/big_board?year=2025&entry=102');
    await expect(page.getByText(/That entry isn’t on the 2025 board/)).toBeVisible();
    await page.goto('/big_board?year=bogus&entry=nope');
    await expect(page.getByText(/That season isn’t available/)).toBeVisible();
    await expect(page.getByLabel('Choose your entry')).toHaveValue('');
});

test('both views use one snapshot; zero, tied final ranks and sparse answers render without overflow', async ({ page }) => {
    const reads: string[] = [];
    page.on('request', req => { if (/\/api\/(entry|winningentry)\/2026$/.test(req.url())) reads.push(req.url()); });
    await page.goto('/big_board?year=2026&entry=101');
    await expect(page.getByLabel('Choose your entry')).toHaveValue('101');
    await expect(page.getByRole('region', { name: 'My Picks' }).getByText('Exact score, Rank 1')).toBeVisible();
    await noOverflow(page);
    await page.getByRole('button', { name: 'Prop Bets', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Prop Bets', exact: true })).toBeVisible();
    await noOverflow(page);
    await page.getByLabel('Choose your entry').selectOption('103');
    await expect(page.getByText('Missing prediction').first()).toBeVisible();
    await page.getByRole('button', { name: 'Scores', exact: true }).click();
    expect(reads.length).toBe(2);
    await page.getByLabel('Team colors').selectOption('Buffalo Bills');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'buffalobills');
    await page.reload();
    await expect(page.getByLabel('Team colors')).toHaveValue('buffalobills');
    await noOverflow(page);
});

test('result read failure displays retry; a missing record displays Pending', async ({ page }) => {
    let failed = true;
    await page.route('**/api/winningentry/2026', route => route.fulfill({ status: failed ? 503 : 200, json: failed ? { error: 'fixture read failure' } : null }));
    await page.goto('/big_board?year=2026&entry=101');
    await expect(page.locator('main').getByRole('alert')).toContainText('could not be loaded');
    failed = false;
    await page.getByRole('button', { name: 'Retry loading board' }).click();
    await expect(page.getByText(/Results pending. Picks are saved/)).toBeVisible();
    await expect(page.getByLabel('Choose your entry')).toHaveValue('101');
    await expect(page.getByText(/Rank 1/)).toHaveCount(0);
});

test('a slow prior-season response cannot replace the selected year', async ({ page }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/entry/2026', async route => { await gate; await route.fulfill({ json: [{ id: 999, yearKey: 2026, entry: entryFixture(testSeason, 'Sample Late') }] }).catch(() => {}); });
    await page.goto('/big_board?year=2026');
    await page.getByRole('combobox', { name: 'Season', exact: true }).selectOption('2025');
    await expect(page.getByLabel('Choose your entry')).toBeVisible();
    release();
    await expect(page.getByRole('combobox', { name: 'Season', exact: true })).toHaveValue('2025');
    await expect(page.getByRole('option', { name: /Sample Late/ })).toHaveCount(0);
});

test('empty season, legacy redirect and closed POST remain usable', async ({ page, request }) => {
    await page.goto('/big_board?year=2020');
    await expect(page.getByText('No entries for 2020 yet. Try another season.')).toBeVisible();
    const closed = await request.post('/api/entry/new', { data: { year: 2025, entry: entryFixture(getSeason(2025)!) } });
    expect(closed.status()).toBe(409);
    const malformed = await request.post('/api/entry/new', { data: { entry: entryFixture() } });
    expect(malformed.status()).toBe(400);
    await page.goto('/propbetboard');
    await expect(page).toHaveURL(/\/big_board/);
});


test('server validation and uncertain saves preserve the filled form', async ({ page }) => {
    await fillEntry(page, 'Sample Retry');
    let failed = false;
    await page.route('**/api/entry/new', route => failed ? route.abort('failed') : route.fulfill({ status: 400, json: { error: 'Fix anthem format.', errors: { question_0: 'Use M:SS.' } } }));
    await page.getByRole('button', { name: 'Submit picks', exact: true }).click();
    await expect(page.getByText('Fix anthem format.')).toBeVisible();
    await expect(page.getByLabel('Your name')).toHaveValue('Sample Retry');
    await expect(page.getByRole('spinbutton', { name: 'Patriots Final score', exact: true })).toHaveValue('0');
    await page.getByPlaceholder('M:SS').fill('1:31');
    failed = true;
    await page.getByRole('button', { name: 'Submit picks', exact: true }).click();
    await expect(page.getByText(/Unable to confirm your save/)).toBeVisible();
    await expect(page.getByLabel('Your name')).toHaveValue('Sample Retry');
    await expect(page.getByRole('link', { name: 'Open My Picks' })).toHaveCount(0);
});

test('blocked device storage leaves entry links usable and primary controls accessible', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
    });
    await page.goto('/big_board?year=2026&entry=101');
    await expect(page.getByLabel('Choose your entry')).toHaveValue('101');
    const pin = page.getByRole('button', { name: 'Pin on this device' });
    await pin.click();
    await expect(page.getByText(/can’t save a pin/)).toBeVisible();
    await pin.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(pin).toBeFocused();
    expect(await pin.evaluate(element => getComputedStyle(element).outlineStyle)).toBe('solid');
    for (const control of await page.locator('.board-button, .board-select').filter({ visible: true }).all()) {
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await noOverflow(page);
});

test('one period drives both the table and My Picks; a pending tiebreaker names no winner', async ({ page, request }) => {
    const row = await (await request.get('/api/winningentry/2026')).json();
    const settled = { ...row.settled, 'score:Quarter 1': true, 'tiebreaker:Quarter 1': false };
    await page.route('**/api/winningentry/2026', route => route.fulfill({ json: { ...row, settled } }));
    await page.goto('/big_board?year=2026&entry=101');
    const table = page.getByRole('table', { name: 'Final picks' });
    await expect(table.getByText('Winner').first()).toBeVisible();
    await expect(table.getByRole('row', { name: /Viewing/ })).toHaveCount(1);
    await page.getByRole('button', { name: 'Pin on this device' }).click();
    await expect(table.getByRole('row', { name: /You/ })).toHaveCount(1);

    await page.getByRole('button', { name: /^Quarter 1/ }).click();
    const quarter = page.getByRole('table', { name: 'Quarter 1 picks' });
    await expect(quarter.getByText('Exact').first()).toBeVisible();
    await expect(quarter.getByText('Winner')).toHaveCount(0);
    await expect(page.getByText(/Waiting on the tiebreaker: Patriots Passing Yards/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'My Picks' }).getByText('Quarter 1 pick')).toBeVisible();
    await noOverflow(page);
});

test('a wide screen shows every period at once, and picking one still drives My Picks', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/big_board?year=2026&entry=101');
    const table = page.getByRole('table', { name: 'Picks for every period' });
    await expect(table.getByRole('row', { name: /Viewing/ })).toHaveCount(1);
    await expect(page.getByRole('table', { name: 'Final picks' })).toHaveCount(0);
    await expect(table.getByText(/^Winner/).first()).toBeVisible();
    await table.getByRole('button', { name: /^Quarter 2/ }).click();
    await expect(page.getByRole('region', { name: 'My Picks' }).getByText('Quarter 2 pick')).toBeVisible();
    await noOverflow(page);
});
