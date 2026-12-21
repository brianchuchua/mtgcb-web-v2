import { test } from '@playwright/test';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists } from '../../utils/lists';

// Screenshots of the click-saving changes from the 2026-11-20 UX pass: the Add Card to List dialog
// starting on the list used last, the "Add all to list" button, quantity steppers in the list row, the Create
// List dialog starting on a kind, "Save and copy link", and the owner's preview of a share link.
// Lists are made as local user 1337 and deleted afterwards.
const MARKER = 'clicks ';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `lists-clicks-${name}.png`);
const BROWSE = '/browse?contentType=cards&name=Shivan%20Dragon';

test.describe('User story: adding to and editing a list takes fewer clicks', () => {
  test.skip(!process.env.RUN_MANUAL_TESTS, 'Set RUN_MANUAL_TESTS=1 to run manual screenshot tests');

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('happy path: add from the dialog, add all, row steppers, share and preview', async ({ page, request }) => {
    test.setTimeout(120000);
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (
        text.includes('Rendered more hooks') ||
        text.includes('Rendered fewer hooks') ||
        text.includes('Rules of Hooks') ||
        text.includes('hook order') ||
        text.includes('Hydration')
      ) {
        reactErrors.push(text);
      }
    });

    const wishlist = await createTestList(request, `${MARKER}Dragon wants`, { visibility: 'link', isGift: true });
    await createTestList(request, `${MARKER}Trade binder`, { type: 'trade' });
    await addTestCard(request, wishlist.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
    await addTestCard(request, wishlist.id, TEST_CARDS.counterspell, { quantityReg: 1 });
    await page.setViewportSize({ width: 1440, height: 900 });

    // "Add Cards" on the list page is what makes it the list Browse offers.
    await page.goto(`/lists/${wishlist.id}`);
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('01-list-row-steppers') });
    await page.getByTestId('list-entry-quantity').first().click();
    await page.getByTestId('list-quantity-popover').getByLabel('Increase quantity').first().click();
    await page.keyboard.press('Escape');
    await page.waitForLoadState('networkidle');
    await page.getByTestId('list-entry-menu').first().click();
    await page.getByTestId('entry-menu-quantity').waitFor();
    await page.screenshot({ path: shot('02-list-row-menu') });
    await page.keyboard.press('Escape');

    await page.goto(BROWSE);
    await page.getByTestId('add-to-chip').first().waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('03-browse-grid-add-to') });

    // The dialog starts on the list "Find in My Collection" came from, so adding is "Add to..." then Add.
    await page.getByTestId('add-to-chip').first().click();
    const addDialog = page.getByTestId('add-to-list-dialog');
    await addDialog.getByTestId('add-to-list-select').waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('04-dialog-starts-on-last-list') });
    await addDialog.getByTestId('add-to-list-save').click();
    await page.getByTestId('list-pill').first().waitFor();
    await page.screenshot({ path: shot('04b-browse-grid-after-add') });

    await page.getByTestId('view-mode-toggle-table').first().click();
    await page.getByTestId('card-lists-cell').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('05-browse-table') });

    await page.getByTestId('browse-add-all-to-list').first().click();
    await page.getByTestId('mass-add-list-panel').waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: shot('06-add-all-panel-preselected') });
    await page.getByTestId('mass-add-list-cancel').click();

    await page.goto(`/browse/cards/shivan-dragon/${TEST_CARDS.shivanDragon}`);
    await page.getByTestId('card-add-to-row').waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('07-card-page') });

    await page.goto('/lists');
    await page.getByTestId('create-list-button').click();
    await page.getByTestId('create-list-dialog').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('08-create-list-default-kind') });
    await page.keyboard.press('Escape');

    await page.goto(`/lists/${wishlist.id}`);
    await page.getByTestId('list-share-button').click();
    await page.getByTestId('share-list-dialog').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('09-share-save-and-copy') });
    await page.keyboard.press('Escape');

    await page.getByTestId('list-settings-button').click();
    await page.getByTestId('list-settings-tracking-collection').check();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('10-settings-tracking-changed') });
    await page.keyboard.press('Escape');

    await page.goto(`/lists/shared/${wishlist.shareToken}`);
    await page.getByTestId('visitor-list-owner-preview').waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('11-owner-preview-of-share-link') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/lists/${wishlist.id}`);
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('12-phone-list') });
    await page.goto(BROWSE);
    // The table view chosen above is remembered, so this is the table on a phone.
    await page.getByTestId('add-to-chip').first().waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('13-phone-browse') });

    console.log(
      JSON.stringify({
        label: 'fewer-clicks-result',
        user: LOCAL_TEST_USER_ID,
        reactErrors,
        phoneOverflow: await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      }),
    );
  });
});
