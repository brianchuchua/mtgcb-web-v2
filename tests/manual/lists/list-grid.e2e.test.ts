import { expect, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, setTestCard } from '../../utils/lists';

// User story: a list's grid view looks and is configured like the Browse grid.
// Screenshots of the list grid and the Browse grid at the same settings, to compare by eye.
// Uses real cards from the local database as local user 1337.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `lists-grid-${name}.png`);
const MARKER = 'manual grid ';

test.describe('User story: a list grid matches the Browse grid', () => {
  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test('list grid beside the Browse grid, desktop and phone', async ({ page, request }) => {
    test.setTimeout(120000);
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (/Rendered (more|fewer) hooks|Rules of Hooks|hook order|Hydration|did not match/.test(text)) reactErrors.push(text);
    });

    const search = await request.post('http://local.mtgcb.com:5000/cards/search', {
      data: { name: 'Delver of Secrets', limit: 20, select: ['id', 'backScryfallId', 'canBeFoil', 'canBeNonFoil'] },
    });
    const delver = ((await search.json()).data?.cards ?? []).find((card: any) => card.backScryfallId && card.canBeFoil && card.canBeNonFoil);

    const list = await createTestList(request, `${MARKER}Compare`, { tracking: 'ticks' });
    await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1, note: 'For the cube' });
    await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4, note: 'Only the white-bordered ones, near mint or better. Ask Sam first, he may have a playset to trade for the dual lands.' });
    await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 2 });
    await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 1, printing: 'any' });
    await addTestCard(request, list.id, TEST_CARDS.swordsToPlowshares, { quantityReg: 1 });
    await addTestCard(request, list.id, TEST_CARDS.birdsOfParadise, { quantityReg: 3 });
    if (delver) await addTestCard(request, list.id, Number(delver.id), { quantityReg: 1, quantityFoil: 2 });
    await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneReg: 1 });
    await setTestCard(request, list.id, TEST_CARDS.counterspell, { doneReg: 1 });

    const tilesLoaded = async (testId: string, count: number) => {
      await page.waitForFunction(
        ([id, wanted]) => {
          const images = Array.from(document.querySelectorAll(`[data-testid="${id}"] img`)) as HTMLImageElement[];
          return images.length >= (wanted as number) && images.every((image) => image.complete && image.naturalWidth > 0);
        },
        [testId, count] as const,
        { timeout: 30000 },
      );
    };

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-view-grid').click();
    await tilesLoaded('list-entry-tile', 6);
    await page.screenshot({ path: shot('01-list-auto'), fullPage: true });

    await page.getByTestId('list-display-settings').getByRole('button').click();
    await expect(page.locator('#listCardGallerySettings')).toBeVisible();
    await page.screenshot({ path: shot('02-list-settings-panel') });
    await page.locator('#listCardGallerySettings').getByText('5', { exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('#listCardGallerySettings')).toHaveCount(0);
    await page.mouse.move(700, 5);
    await tilesLoaded('list-entry-tile', 6);
    await page.screenshot({ path: shot('03-list-five-per-row'), fullPage: true });

    const listTile = await page.getByTestId('list-entry-tile').first().getByTestId('card-item').boundingBox();

    await page.goto('/browse?contentType=cards');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="card-item"]').length >= 5);
    await tilesLoaded('cards-grid', 5);
    await page.screenshot({ path: shot('04-browse-five-per-row') });
    const browseTile = await page.getByTestId('card-item').first().boundingBox();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/lists/${list.id}`);
    await tilesLoaded('list-entry-tile', 1);
    await page.screenshot({ path: shot('05-list-phone') });

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-view-table').click();
    await expect(page.getByTestId('list-entry-table')).toBeVisible();
    await page.screenshot({ path: shot('06-list-table') });

    console.log(
      JSON.stringify({
        label: 'grid-compare',
        listTileWidth: listTile && Math.round(listTile.width),
        browseTileWidth: browseTile && Math.round(browseTile.width),
        hadDoubleFaced: Boolean(delver),
        reactErrors,
      }),
    );
    expect(reactErrors).toEqual([]);
  });
});
