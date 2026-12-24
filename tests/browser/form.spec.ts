import { test, expect, type Page } from '@playwright/test';
import { testSeason } from '../fixtures';

const draftKey = `johnson:draft:${testSeason.questionSetVersion}`;

// The lock time only renders in the browser, so it marks the form as ready to type in.
const formReady = (page: Page) => expect(page.locator('time')).toContainText(/\d/);

test('unfinished picks survive leaving the page, can be thrown away, and are gone after submitting', async ({ page }) => {
    await page.goto('/');
    await formReady(page);
    const name = page.getByLabel('Your name');
    const score = page.getByRole('spinbutton', { name: 'Patriots Quarter 1 score' });
    const heads = page.getByRole('radio', { name: /Heads/ });
    await expect(page.getByText(/unfinished picks/)).toHaveCount(0);
    await name.fill('Sample Draft');
    await score.fill('0');
    await heads.check();
    await page.getByRole('link', { name: 'Big Board' }).click();
    await expect(page.getByLabel('Choose your entry')).toBeVisible();
    await page.goBack();
    await expect(name).toHaveValue('Sample Draft');
    await page.reload();
    await expect(page.getByText(/unfinished picks/)).toBeVisible();
    await expect(name).toHaveValue('Sample Draft');
    await expect(score).toHaveValue('0');
    await expect(heads).toBeChecked();

    await page.getByRole('button', { name: 'Start over' }).click();
    await expect(name).toHaveValue('');
    await formReady(page);
    await expect(page.getByText(/unfinished picks/)).toHaveCount(0);

    for (const input of await page.locator('input[type="number"]').all()) await input.fill('3');
    await page.getByPlaceholder('M:SS').fill('1:30');
    for (const question of testSeason.questions.slice(1)) await page.getByRole('group', { name: question.question }).getByRole('radio').first().check();
    await name.fill('Sample Draft');
    await page.getByRole('button', { name: 'Submit picks' }).click();
    await expect(page.getByRole('heading', { name: 'You’re on the board.' })).toBeVisible();
    expect(await page.evaluate(key => localStorage.getItem(key), draftKey)).toBeNull();
    await page.getByRole('button', { name: 'Start another entry' }).click();
    await expect(name).toHaveValue('');
});

test('an unreadable draft starts a blank form', async ({ page }) => {
    await page.addInitScript(key => localStorage.setItem(key, '{not json'), draftKey);
    await page.goto('/');
    await formReady(page);
    await page.getByLabel('Your name').fill('Sample Alex');
    await expect(page.getByLabel('Your name')).toHaveValue('Sample Alex');
});

test('a failed submit moves to the error list, marks blank boxes, and each error clears once fixed', async ({ page }) => {
    await page.goto('/');
    await formReady(page);
    const list = page.getByRole('group', { name: /Fix these and submit again/ });
    await page.getByLabel('Your name').press('Enter'); // the keyboard's Go key doesn't submit
    await expect(list).toHaveCount(0);
    await page.getByRole('button', { name: 'Submit picks' }).click();
    await expect(list).toBeFocused();
    await expect(list.getByRole('link').first()).toBeInViewport();

    const scores = page.locator('#scores');
    await expect(scores.locator('[aria-invalid="true"]')).toHaveCount(11);
    for (const period of ['Quarter 1', 'Quarter 2', 'Quarter 3']) await page.getByRole('spinbutton', { name: `Patriots ${period} score` }).fill('7');
    await expect(scores.locator('[aria-invalid="true"]')).toHaveCount(8);
    await expect(scores.getByText('Enter all four scores for the Patriots.')).toBeVisible();
    await page.getByRole('spinbutton', { name: 'Patriots Final score' }).fill('7');
    await expect(scores.getByText('Enter all four scores for the Patriots.')).toHaveCount(0);
    await expect(scores.getByText('Enter all four scores for the Seahawks.')).toBeVisible();

    // Two quick edits in different sections both clear.
    await page.getByLabel('Your name').fill('Sample Alex');
    await page.getByRole('radio', { name: /Heads/ }).check();
    await expect(page.locator('#name .pool-error')).toHaveCount(0);
    await expect(page.locator('#question_1 .pool-error')).toHaveCount(0);

    // A second failure moves focus again.
    await page.getByRole('button', { name: 'Submit picks' }).click();
    await expect(list).toBeFocused();
});

test('the progress bar jumps to the first unanswered question, then to submit', async ({ page }) => {
    await page.goto('/');
    await formReady(page);
    const next = page.getByRole('button', { name: 'Next question' });
    await next.click();
    await expect(page.getByLabel('Your name')).toBeFocused();
    await page.getByLabel('Your name').fill('Sample Alex');
    await page.getByRole('spinbutton', { name: 'Patriots Quarter 1 score' }).fill('7');
    await next.click();
    await expect(page.getByRole('spinbutton', { name: 'Seahawks Quarter 1 score' })).toBeFocused();
    for (const input of await page.locator('input[type="number"]').all()) await input.fill('3');
    await page.getByPlaceholder('M:SS').fill('1:30');
    await next.click();
    await expect(page.getByRole('radio', { name: /Heads/ })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /Tails/ })).toBeChecked();
    for (const question of testSeason.questions.slice(1)) await page.getByRole('group', { name: question.question }).getByRole('radio').first().check();
    await expect(page.getByText('15 of 15 done')).toBeVisible();
    await page.getByRole('button', { name: 'Go to submit' }).click();
    await expect(page.getByRole('button', { name: 'Submit picks' })).toBeFocused();
});
