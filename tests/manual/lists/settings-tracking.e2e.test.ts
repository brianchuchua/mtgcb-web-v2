import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { createTestList, deleteTestLists } from '../../utils/lists';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E settings-tracking ';

test.describe('User story: I choose how a list keeps track from cards with examples', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test.afterEach(async ({ request }) => {
    await deleteTestLists(request, MARKER);
  });

  test('the settings dialog on a desktop and a phone', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Wishlist`, { tracking: 'collection' });
    for (const [name, size] of [
      ['desktop', { width: 1280, height: 1000 }],
      ['phone', { width: 390, height: 844 }],
    ] as const) {
      await page.setViewportSize(size);
      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-settings-button').click();
      await page.getByTestId('list-settings-tracking-question').waitFor();
      await page.screenshot({ path: shot(`settings-tracking-${name}`) });
      if (name === 'desktop') {
        await page.getByTestId('list-settings-type-trade').click();
        await page.screenshot({ path: shot('settings-tracking-desktop-trade') });
      } else {
        await page.getByTestId('list-settings-tracking-ticks').scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('settings-tracking-phone-scrolled') });
        await page.getByTestId('list-settings-type-plain').click();
        await page.getByTestId('list-settings-printing-exact').scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('settings-tracking-phone-plain') });
      }
    }
    console.log(JSON.stringify({ label: 'settings-tracking', url: page.url() }));
  });
});
