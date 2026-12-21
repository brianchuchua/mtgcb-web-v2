import { expect, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// Screenshots of the tools on a list page: the add box, pasting, sorting, finding and selecting.
// The cards are Revised Edition cards that every local database has.
const MARKER = 'tools shots ';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const SETTLE = 700;

test.describe('User story: I build and tidy a list from its own page', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('add, paste, sort, find and select', async ({ page, request }) => {
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (/Rendered (more|fewer) hooks|Rules of Hooks|hook order|Hydration|validateDOMNesting|unique "key" prop/.test(text)) {
        reactErrors.push(text);
      }
    });

    const list = await createTestList(request, `${MARKER}Nineties rebuy`, { tracking: 'collection' });
    await createTestList(request, `${MARKER}Trade pile`, { type: 'trade' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/lists/${list.id}`);
    await expect(page.getByTestId('list-add-input')).toBeVisible();
    await page.screenshot({ path: shot('lists-tools-01-empty-list') });

    await page.getByTestId('list-add-input').fill('Serra Angel');
    await expect(page.getByTestId('list-add-option').first()).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-02-add-box-open') });
    await page.getByTestId('list-add-option').filter({ hasText: /Revised Edition/ }).first().click();
    await expect(page.getByTestId('list-entry-row')).toHaveCount(1);

    await page.getByTestId('list-paste-button').click();
    await page
      .getByTestId('paste-list-text')
      .fill(['4 Lightning Bolt', '2 Counterspell (3ED)', '1 Sol Ring (3ED)', '1 Lightning Blot', '1 Serra Angel (ZZZ)'].join('\n'));
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-03-paste-filled') });
    await page.getByTestId('paste-list-submit').click();
    await expect(page.getByTestId('paste-list-leftover')).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-04-paste-leftover') });
    await page.getByTestId('paste-list-dialog').getByRole('button', { name: 'Done' }).click();

    for (const cardId of [
      TEST_CARDS.swordsToPlowshares,
      TEST_CARDS.birdsOfParadise,
      TEST_CARDS.shivanDragon,
    ]) {
      await addTestCard(request, list.id, cardId, { quantityReg: 1 });
    }
    const more = await request.post('http://local.mtgcb.com:5000/cards/search', {
      data: { name: 'Elves', limit: 6, offset: 0, select: ['id', 'name', 'canBeNonFoil'] },
    });
    for (const card of ((await more.json()).data?.cards ?? []).filter((item: any) => item.canBeNonFoil !== false).slice(0, 3)) {
      await addTestCard(request, list.id, Number(card.id), { quantityReg: 1 });
    }
    await page.reload();
    await expect(page.getByTestId('list-entry-row').first()).toBeVisible();
    const rows = await page.getByTestId('list-entry-row').count();
    await page.screenshot({ path: shot('lists-tools-05-list-with-toolbar') });

    await page.getByTestId('list-sort').click();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-06-sort-menu') });
    await page.getByTestId('list-sort-price').click();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-07-sorted-by-price') });

    if (rows >= 9) {
      await page.getByTestId('list-find').fill('bolt');
      await page.waitForTimeout(SETTLE);
      await page.screenshot({ path: shot('lists-tools-08-find') });
      await page.getByTestId('list-find').fill('');
    }

    await page.getByTestId('list-select-toggle').click();
    await page.getByTestId('list-select-row').nth(0).check();
    await page.getByTestId('list-select-row').nth(2).check();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-09-select-mode') });

    await page.getByTestId('list-select-move').click();
    await page.getByTestId('bulk-copy-select').click();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-10-move-dialog') });
    await page.keyboard.press('Escape');
    await page.getByTestId('bulk-copy-dialog').getByRole('button', { name: 'Cancel' }).click();
    await page.getByTestId('list-select-remove').click();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-11-remove-dialog') });
    await page.getByTestId('bulk-remove-dialog').getByRole('button', { name: 'Cancel' }).click();
    await page.getByTestId('list-select-toggle').click();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-12-phone'), fullPage: true });
    await page.getByTestId('list-select-toggle').click();
    await page.getByTestId('list-select-row').nth(0).check();
    await page.waitForTimeout(SETTLE);
    await page.screenshot({ path: shot('lists-tools-13-phone-select') });

    // The sort is a saved display setting. Put it back so other runs start by name.
    await page.evaluate(() => {
      const key = 'mtgcb-display-settings';
      const stored = JSON.parse(window.localStorage.getItem(key) ?? '{}');
      delete stored.listSort;
      window.localStorage.setItem(key, JSON.stringify(stored));
    });

    console.log(JSON.stringify({ label: 'list-page-tools', rows, reactErrors }));
    expect(reactErrors).toEqual([]);
  });
});
