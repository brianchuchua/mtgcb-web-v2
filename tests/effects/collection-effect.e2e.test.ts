import { type BrowserContext, type Page, expect, test } from '@playwright/test';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';

// The effect itself is mocked, so no test leaves snow on a shared local account. The API side is
// covered by mtgcb-api-v3's collectionEffect.e2e.test.ts.
const API_BASE = 'http://local.mtgcb.com:5000';
const COLLECTION = `/collections/${LOCAL_TEST_USER_ID}`;
const SNOW = { id: 'snow', style: 'mixed', amount: 'medium', layer: 'above' };

const json = (data: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify({ success: status === 200, data, error: null }),
});

const mockEffect = (page: Page, effect: unknown) =>
  page.route(`${API_BASE}/collection/${LOCAL_TEST_USER_ID}/effect*`, (route) => route.fulfill(json({ effect })));

const snow = (page: Page) => page.getByTestId('collection-effect');
const effectSwitch = (page: Page) => page.getByTestId('effect-switch');

const paintedPixels = (page: Page, testId = 'collection-effect') =>
  page.getByTestId(testId).evaluate((canvas: HTMLCanvasElement) => {
    if (!canvas.width || !canvas.height) return 0;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let painted = 0;
    for (let index = 3; index < data.length; index += 4) if (data[index]) painted++;
    return painted;
  });

const picture = (page: Page, testId = 'collection-effect') =>
  page.getByTestId(testId).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

const logIn = async (context: BrowserContext) => {
  test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
  await authenticateAsLocalTestUser(context);
};

test.describe('An effect on a collection', () => {
  test.beforeEach(async ({ context }) => logIn(context));

  test('under the cards, it is behind the page, moves, and takes no clicks', async ({ page }) => {
    await mockEffect(page, { ...SNOW, layer: 'under' });
    await page.goto(COLLECTION);
    await expect(snow(page)).toHaveCount(1);
    await expect.poll(() => paintedPixels(page)).toBeGreaterThan(50);

    const first = await picture(page);
    await expect.poll(() => picture(page)).not.toBe(first);

    const css = await snow(page).evaluate((element) => {
      const { position, zIndex, pointerEvents } = getComputedStyle(element);
      return { position, zIndex, pointerEvents, parent: element.parentElement?.tagName };
    });
    expect(css).toEqual({ position: 'fixed', zIndex: '-1', pointerEvents: 'none', parent: 'BODY' });
    await expect(snow(page)).toHaveAttribute('aria-hidden', 'true');
  });

  test('above the cards, it is over the page but under the top bar and dialogs, and takes no clicks', async ({ page }) => {
    await mockEffect(page, SNOW);
    await page.goto(`${COLLECTION}?contentType=cards`);
    await expect.poll(() => paintedPixels(page)).toBeGreaterThan(50);

    const layers = await page.evaluate(() => {
      const zIndex = (selector: string) => Number(getComputedStyle(document.querySelector(selector)!).zIndex);
      return { snow: zIndex('[data-testid="collection-effect"]'), bar: zIndex('.MuiAppBar-root') };
    });
    expect(layers.snow).toBeGreaterThan(0);
    expect(layers.snow).toBeLessThan(layers.bar);

    await page.locator(`a[href*="${COLLECTION}/cards/"]`).first().click();
    await page.waitForURL(/\/cards\//);
    await expect(snow(page)).toHaveCount(1);
  });

  test('a collection without one has no canvas and no button', async ({ page }) => {
    await mockEffect(page, null);
    const answered = page.waitForResponse((response) => response.url().includes('/effect'));
    await page.goto(COLLECTION);
    await answered;
    await expect(page.getByTestId('pagination-top')).toBeVisible();
    await expect(snow(page)).toHaveCount(0);
    await expect(effectSwitch(page)).toHaveCount(0);
  });

  test('the button turns it off in this browser, and back on', async ({ page }) => {
    await mockEffect(page, SNOW);
    await page.goto(COLLECTION);
    await expect(effectSwitch(page)).toHaveCount(1);
    await expect(effectSwitch(page)).toHaveAccessibleName('Turn off effects');
    await effectSwitch(page).click();
    await expect(snow(page)).toHaveCount(0);

    await page.reload();
    await expect(effectSwitch(page)).toHaveAccessibleName('Turn on effects');
    await expect(snow(page)).toHaveCount(0);

    await effectSwitch(page).click();
    await expect(snow(page)).toHaveCount(1);
  });

  test('someone who asked for less motion starts without it and can turn it on', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockEffect(page, SNOW);
    await page.goto(COLLECTION);
    await expect(effectSwitch(page)).toHaveAccessibleName('Turn on effects');
    await expect(snow(page)).toHaveCount(0);
    await effectSwitch(page).click();
    await expect.poll(() => paintedPixels(page)).toBeGreaterThan(50);
  });

  test('is on a set page and a card page, with the button', async ({ page }) => {
    await mockEffect(page, SNOW);
    await page.goto(`${COLLECTION}/limited-edition-alpha`);
    await expect(snow(page)).toHaveCount(1);
    await expect(effectSwitch(page)).toHaveCount(1);

    await page.goto(`${COLLECTION}?contentType=cards`);
    const href = await page.locator(`a[href*="${COLLECTION}/cards/"]`).first().getAttribute('href');
    await page.goto(href!);
    await expect(snow(page)).toHaveCount(1);
    await expect(effectSwitch(page)).toHaveCount(1);
  });

  for (const layer of ['above', 'under']) {
    test(`is on the owner's home page, with the button (${layer})`, async ({ page }) => {
      await mockEffect(page, { ...SNOW, layer });
      await page.goto('/');
      await expect(page.getByText(/^Welcome back/)).toBeVisible();
      await expect.poll(() => paintedPixels(page)).toBeGreaterThan(50);
      // Nothing between the canvas and the page may paint over it.
      const covered = await page.getByText(/^Welcome back/).evaluate((element) => {
        const colors: string[] = [];
        for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
          colors.push(getComputedStyle(at).backgroundColor);
        }
        return colors.filter((color) => color !== 'rgba(0, 0, 0, 0)');
      });
      expect(covered).toEqual([]);

      await effectSwitch(page).click();
      await expect(snow(page)).toHaveCount(0);
    });
  }

  test('leaves when the page does: Browse has none', async ({ page }) => {
    await mockEffect(page, SNOW);
    await page.goto(COLLECTION);
    await expect(snow(page)).toHaveCount(1);
    await page.goto('/browse');
    await expect(page.getByTestId('pagination-top')).toBeVisible();
    await expect(snow(page)).toHaveCount(0);
    await expect(effectSwitch(page)).toHaveCount(0);
  });

  test('has one button on a phone, inside the screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await mockEffect(page, SNOW);
    await page.goto(COLLECTION);
    await expect(effectSwitch(page)).toHaveCount(1);
    const box = (await effectSwitch(page).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test.describe('Collection Effect on the account page', () => {
  test.beforeEach(async ({ context }) => logIn(context));

  const status = (page: Page, canUseEffects: boolean) =>
    page.route(`${API_BASE}/patreon/status`, (route) => route.fulfill(json({ linked: canUseEffects, canUseEffects })));

  const captureSaves = async (page: Page, code = 200) => {
    const saves: unknown[] = [];
    await page.route(`${API_BASE}/user`, async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      saves.push(route.request().postDataJSON());
      return route.fulfill(json(code === 200 ? { userId: LOCAL_TEST_USER_ID } : null, code));
    });
    return saves;
  };

  const chooseSnow = async (page: Page) => {
    await page.getByTestId('collection-effect-settings').getByRole('combobox', { name: 'Effect' }).click();
    await page.getByRole('option', { name: 'Snow' }).click();
  };

  test('a patron picks snow, a style, an amount and a position, and each is saved', async ({ page }) => {
    await status(page, true);
    const saves = await captureSaves(page);
    await page.goto('/account');
    await expect(page.getByTestId('collection-effect-preview')).toHaveCount(0);

    await chooseSnow(page);
    await expect.poll(() => paintedPixels(page, 'collection-effect-preview')).toBeGreaterThan(5);
    await expect.poll(() => saves.length).toBe(1);
    await page.getByRole('button', { name: 'Flakes' }).click();
    await expect.poll(() => saves.length).toBe(2);
    await page.getByRole('button', { name: 'Heavy' }).click();
    await expect.poll(() => saves.length).toBe(3);
    await page.getByRole('button', { name: 'Below cards' }).click();
    await expect.poll(() => saves.length).toBe(4);

    // Every change saves, so a toast each time is too much (Brian).
    await expect(page.locator('.notistack-SnackbarContainer')).toHaveCount(0);
    expect(saves).toEqual([
      { collectionEffect: SNOW },
      { collectionEffect: { ...SNOW, style: 'flakes' } },
      { collectionEffect: { ...SNOW, style: 'flakes', amount: 'heavy' } },
      { collectionEffect: { ...SNOW, style: 'flakes', amount: 'heavy', layer: 'under' } },
    ]);
  });

  test('a save that fails puts the pick back', async ({ page }) => {
    await status(page, true);
    await captureSaves(page, 500);
    await page.goto('/account');
    await chooseSnow(page);
    await expect(page.getByText('Could not save your collection effect. Please try again later.').first()).toBeVisible();
    await expect(page.getByTestId('collection-effect-preview')).toHaveCount(0);
  });

  test('someone who was never a patron sees one line and no controls', async ({ page }) => {
    await status(page, false);
    await page.goto('/account');
    await expect(page.getByTestId('collection-effect-teaser')).toBeVisible();
    await expect(page.getByTestId('collection-effect-settings')).toHaveCount(0);
  });
});
