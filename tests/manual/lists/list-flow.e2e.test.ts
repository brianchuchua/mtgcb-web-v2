import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

// User story: a logged-in collector opens Lists, creates a wishlist, and works with the cards on it.
// Screenshots go to test-results/manual-screenshots/lists-flow-*.png. The lists are made for local
// user 1337 and deleted afterwards.

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `lists-flow-${name}.png`);
const MARKER = 'flow ';

test.describe('User story: lists, as their owner', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('happy path: index, create, list page, dialogs', async ({ page, request }) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
    });
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message.slice(0, 300)}`));

    const wishlist = await createTestList(request, `${MARKER}Nineties rebuy`, {
      note: 'Cards I had as a kid and lost in the flood.',
    });
    await addTestCard(request, wishlist.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, wishlist.id, TEST_CARDS.lightningBolt, { quantityReg: 4, note: 'The Revised one' });
    await addTestCard(request, wishlist.id, TEST_CARDS.counterspell, { quantityReg: 2 });
    await addTestCard(request, wishlist.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
    await addTestCard(request, wishlist.id, TEST_CARDS.birdsOfParadise, { quantityReg: 1 });
    await setTestCard(request, wishlist.id, TEST_CARDS.lightningBolt, { doneReg: 2 });
    await setTestCard(request, wishlist.id, TEST_CARDS.birdsOfParadise, { doneReg: 1 });

    const trades = await createTestList(request, `${MARKER}Trade binder`, { type: 'trade', visibility: 'link' });
    await addTestCard(request, trades.id, TEST_CARDS.counterspell, { quantityReg: 3 });
    const goblins = await createTestList(request, `${MARKER}Reads collection`, { tracking: 'collection' });
    await addTestCard(request, goblins.id, TEST_CARDS.solRing, { quantityReg: 4, printing: 'any' });
    await addTestCard(request, goblins.id, TEST_CARDS.swordsToPlowshares, { quantityReg: 2 });
    await createTestList(request, `${MARKER}Favourite art`, { type: 'plain' });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/lists');
    await page.getByTestId('lists-grid').waitFor();
    await page.screenshot({ path: shot('01-index') });

    await page.getByTestId('create-list-button').click();
    await page.getByTestId('create-list-dialog').waitFor();
    await page.screenshot({ path: shot('02-create-empty') });
    await page.getByTestId('create-list-name').fill('E2E flow Commander upgrades');
    await page.getByTestId('create-list-type-wishlist').click();
    await page.screenshot({ path: shot('03-create-filled') });
    await page.getByTestId('create-list-submit').click();
    await page.waitForURL(/\/lists\/\d+$/);
    await page.getByTestId('owner-list').waitFor();
    await page.screenshot({ path: shot('04-new-empty-list') });

    await page.goto(`/lists/${wishlist.id}`);
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('05-wishlist-table'), fullPage: true });

    await page.getByTestId('list-view-grid').click();
    await page.getByTestId('list-entry-tile').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('06-wishlist-grid'), fullPage: true });
    await page.getByTestId('list-view-table').click();

    await page.getByTestId('list-entry-menu').first().click();
    await page.getByTestId('entry-menu-note').waitFor();
    await page.screenshot({ path: shot('07-row-menu') });
    await page.getByTestId('entry-menu-quantity').click();
    await page.getByTestId('entry-quantity-dialog').waitFor();
    await page.screenshot({ path: shot('08-quantity-dialog') });
    await page.keyboard.press('Escape');

    await page.getByTestId('list-settings-button').click();
    await page.getByTestId('list-settings-dialog').waitFor();
    await page.screenshot({ path: shot('09-settings') });
    await page.keyboard.press('Escape');

    await page.getByTestId('list-share-button').click();
    await page.getByTestId('share-list-dialog').waitFor();
    await page.screenshot({ path: shot('10-share') });
    await page.keyboard.press('Escape');

    await page.getByTestId('list-buy-button').click();
    await page.getByTestId('buy-list-dialog').waitFor();
    await page.screenshot({ path: shot('11-buy') });
    await page.keyboard.press('Escape');

    await page.goto(`/lists/${goblins.id}`);
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('12-reads-collection') });

    await page.goto(`/lists/${trades.id}`);
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('13-trade-list') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/lists/${wishlist.id}`);
    await page.getByTestId('list-entry-row').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('14-wishlist-phone'), fullPage: true });
    await page.goto('/lists');
    await page.getByTestId('lists-grid').waitFor();
    await page.screenshot({ path: shot('15-index-phone'), fullPage: true });

    console.log(JSON.stringify({ label: 'lists-flow', url: page.url(), errors }));
  });
});

test('buy dialog: a list with regular and foil copies splits into two imports', async ({ context, page, request }) => {
  test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
  await authenticateAsLocalTestUser(context);
  await deleteTestLists(request, 'buyshot ');

  const search = await request.post('http://local.mtgcb.com:5000/cards/search', {
    data: { canBeFoil: true, canBeNonFoil: true, limit: 5, sortBy: 'name', sortDirection: 'asc' },
  });
  const cards = (await search.json()).data.cards as { id: string }[];
  const list = await createTestList(request, 'buyshot Commander upgrades');
  await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });
  await addTestCard(request, list.id, Number(cards[0].id), { quantityReg: 1, quantityFoil: 2 });
  await addTestCard(request, list.id, Number(cards[1].id), { quantityFoil: 1 });

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-buy-button').click();
    await page.getByTestId('buy-list-import-foil-1').waitFor();
    // Let the dialog finish fading in.
    await page.waitForTimeout(600);
    await page.screenshot({ path: shot('16-buy-both-finishes') });
  } finally {
    await deleteTestLists(request, 'buyshot ');
  }
});
