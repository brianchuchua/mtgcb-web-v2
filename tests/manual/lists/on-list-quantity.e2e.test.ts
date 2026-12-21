import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E on-list-quantity ';

test.describe('User story: I see and change which finish of a card is on my list', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test.afterAll(async ({ request }) => {
    await deleteTestLists(request, MARKER);
  });

  test('the On list button, its boxes and the Quantity and printing dialog, desktop and phone', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Plain`, { tracking: 'collection' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.counterspell, { quantityFoil: 1, allowAnyFinish: true });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 4 });

    const colours = async (label: string) => {
      const data = await page.evaluate(() => {
        const paper = document.querySelector('[data-testid="list-quantity-popover"], .MuiDialog-paper');
        const button = paper?.querySelector('[aria-label="Increase quantity"]');
        return {
          paper: paper ? getComputedStyle(paper).backgroundColor : null,
          paperImage: paper ? getComputedStyle(paper).backgroundImage : null,
          button: button ? getComputedStyle(button).backgroundColor : null,
        };
      });
      console.log(JSON.stringify({ label, ...data }));
    };

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-entry-quantity').first().waitFor();
    await page.screenshot({ path: shot('onlist-01-desktop') });
    const row = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
    await row.getByTestId('list-entry-quantity').click();
    await page.getByTestId('list-quantity-popover').waitFor();
    await page.waitForTimeout(400);
    await colours('popover-colours');
    await page.screenshot({ path: shot('onlist-02-desktop-open') });
    await page.keyboard.press('Escape');

    await row.getByTestId('list-entry-menu').click();
    await page.getByTestId('entry-menu-quantity').click();
    await page.getByTestId('entry-quantity-dialog').waitFor();
    await page.waitForTimeout(400);
    await colours('dialog-colours');
    await page.screenshot({ path: shot('onlist-03-dialog') });
    await page.keyboard.press('Escape');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-entry-quantity').first().waitFor();
    await page.getByTestId('list-entry-row').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: shot('onlist-04-phone') });
    await page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-quantity').click();
    await page.getByTestId('list-quantity-popover').waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('onlist-05-phone-open') });
  });
});
