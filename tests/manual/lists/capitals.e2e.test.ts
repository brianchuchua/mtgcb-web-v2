import { test } from '@playwright/test';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// Pictures of every title, button and menu item on the lists screens, to compare how each is
// capitalized ("Create List" beside "List settings" and "New list"). For Brian's wording review.
// Set CAPS_OUT to a folder outside test-results, which Playwright empties on every run.
const MARKER = 'capitals ';
const SHOTS_DIR = process.env.CAPS_OUT ?? path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);

test.describe('User story: reading the titles and buttons on the lists screens', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });
  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('titles, buttons and menu items', async ({ page, request }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width: 1280, height: 800 });
    const list = await createTestList(request, `${MARKER}Commander upgrades`, { type: 'wishlist' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1 });
    const step = async (name: string, run: () => Promise<void>) => {
      try {
        await run();
        await page.waitForTimeout(400);
        await page.screenshot({ path: shot(name) });
        console.log(JSON.stringify({ label: 'capitals', name, ok: true }));
      } catch (error) {
        console.log(JSON.stringify({ label: 'capitals', name, ok: false, error: String(error).slice(0, 200) }));
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    };

    await page.goto('/lists');
    await page.getByRole('button', { name: 'Create List' }).first().waitFor();
    await step('01-lists-page', async () => {});
    await step('02-create-list', async () => {
      await page.getByRole('button', { name: 'Create List' }).first().click();
      await page.getByRole('dialog').waitFor();
    });

    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-entry-row').first().waitFor();
    await step('03-list-page', async () => {});
    await step('04-paste', async () => {
      await page.getByTestId('list-paste-button').click();
      await page.getByRole('dialog').waitFor();
    });
    await page.getByRole('button', { name: 'Cancel' }).click({ timeout: 1500 }).catch(() => {});
    await step('05-settings', async () => {
      await page.getByTestId('list-settings-button').click();
      await page.getByRole('dialog').waitFor();
    });
    await page.getByRole('button', { name: 'Cancel' }).click({ timeout: 1500 }).catch(() => {});
    await step('06-print', async () => {
      await page.getByTestId('list-print-button').click();
      await page.getByRole('dialog').waitFor();
    });
    await page.getByRole('button', { name: 'Cancel' }).click({ timeout: 1500 }).catch(() => {});
    await step('07-select', async () => {
      await page.getByTestId('list-select-toggle').click();
      await page.getByTestId('list-select-all').click();
    });
    await step('08-row-menu', async () => {
      await page.getByTestId('list-select-toggle').click({ timeout: 1500 }).catch(() => {});
      await page.getByTestId('list-entry-menu').first().click();
      await page.getByRole('menu').waitFor();
    });

    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=Serra%20Angel&includeSets=8`);
    const tile = page.getByTestId('card-item').first();
    await tile.waitFor({ timeout: 30000 });
    await step('09-add-to-menu', async () => {
      await tile.getByTestId('add-to-chip').click();
      await page.getByTestId('add-to-menu').waitFor();
    });
    await step('10-add-card-to-list', async () => {
      await tile.getByTestId('add-to-chip').click();
      await page.getByTestId('add-to-list').click();
      await page.getByRole('dialog').waitFor();
      await page.getByTestId('add-to-list-select').getByRole('combobox').click();
    });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Cancel' }).click({ timeout: 1500 }).catch(() => {});
    await step('11-add-card-to-location', async () => {
      await tile.getByTestId('add-to-chip').click();
      await page.getByTestId('add-to-location').click({ timeout: 3000 });
      await page.getByRole('dialog').waitFor();
      await page.getByTestId('add-location-select').getByRole('combobox').click();
    });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Cancel' }).click({ timeout: 1500 }).catch(() => {});
    await step('12-mass-add', async () => {
      await page.getByTestId('collection-more-actions').first().click();
      await page.getByRole('menu').waitFor();
    });
  });
});
