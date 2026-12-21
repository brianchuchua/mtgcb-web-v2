import { Browser, BrowserContext, Locator, Page, expect, test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';
import { TEST_CARDS, addTestCard, createTestList, deleteTestLists, getTestList, setTestCard } from '../utils/lists';

// Sharing a list, and what a visitor with no login sees and can do. The owner is local user 1337;
// the visitor is a fresh browser context with no cookies.
const MARKER = 'share ';
const name = (label: string) => `E2E ${MARKER}${label}`;
const WEB = 'http://local.mtgcb.com:3000';
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');

// reCAPTCHA v3 is loaded from Google. Tests stand in a script that hands back a fixed token, so
// they do not depend on Google, and the local API skips verification (SKIP_RECAPTCHA).
const RECAPTCHA_STUB = `
  window.grecaptcha = {
    ready: (callback) => callback(),
    execute: () => Promise.resolve('e2e-recaptcha-token'),
    render: () => 0,
  };
  window.___grecaptcha_cfg = { clients: {} };
`;

// Reads the clipboard by pasting. The local site is plain http, which has no clipboard API to ask.
async function pasteClipboard(page: Page): Promise<string> {
  await page.evaluate(() => {
    const field = document.createElement('textarea');
    field.id = 'e2e-paste';
    document.body.appendChild(field);
    field.focus();
  });
  await page.keyboard.press('Control+V');
  const value = await page.locator('#e2e-paste').inputValue();
  await page.evaluate(() => document.getElementById('e2e-paste')?.remove());
  return value;
}

const dollars = (text: string | null): number => Number((text ?? '').match(/\$([\d,]+\.\d{2})/)?.[1].replace(/,/g, ''));

async function newVisitor(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  await context.route(/google\.com\/recaptcha\/|gstatic\.com\/recaptcha\//, (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: RECAPTCHA_STUB }),
  );
  const page = await context.newPage();
  return { context, page };
}

// A visitor's row only says what is left. The rest is behind the row's info button.
const expectDetail = async (row: Locator, lines: { wanted?: string; had?: string; bought?: string; left?: string }) => {
  const page = row.page();
  await row.getByTestId('list-entry-detail').click();
  const popover = page.getByTestId('list-entry-detail-popover');
  for (const key of ['wanted', 'had', 'bought', 'left'] as const) {
    const line = popover.getByTestId(`list-entry-${key}`);
    if (lines[key]) await expect(line).toHaveText(lines[key]);
    else await expect(line).toHaveCount(0);
  }
};
const expectBought = async (row: Locator, amount: string) => {
  const page = row.page();
  await row.getByTestId('list-entry-detail').click();
  await expect(page.getByTestId('list-entry-detail-popover').getByTestId('list-entry-bought')).toHaveText(amount);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('list-entry-detail-popover')).toHaveCount(0);
};

test.describe('Sharing a list', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ context, request }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
    await deleteTestLists(request, MARKER);
  });

  test.afterEach(async ({ request }) => {
    if (getLocalTestJwt()) await deleteTestLists(request, MARKER);
  });

  test.describe('Share dialog', () => {
    test('opens on Shared link for a private list and gives the link after saving', async ({ page, request, browser }) => {
      const list = await createTestList(request, `${MARKER}Dialog`);
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('list-visibility-tag')).toHaveText('Private');
      await page.getByTestId('list-share-button').click();

      await expect(page.getByTestId('share-list-visibility-link')).toBeChecked();
      await expect(page.getByTestId('share-list-save-first')).toBeVisible();
      await expect(page.getByTestId('share-list-url')).toHaveCount(0);

      // One button saves, copies the link and closes.
      await expect(page.getByTestId('share-list-save')).toHaveText('Save and copy link');
      await page.getByTestId('share-list-save').click();
      await expect(page.getByText('Sharing saved. Link copied.')).toBeVisible();
      await expect(page.getByTestId('share-list-dialog')).toHaveCount(0);
      await expect(page.getByTestId('list-visibility-tag')).toHaveText('Shared link');

      const saved = await getTestList(request, list.id);
      const shareUrl = `${WEB}/lists/shared/${saved.shareToken}`;
      expect(saved.shareToken).toMatch(/^[0-9a-f]{64}$/);
      expect(await pasteClipboard(page)).toBe(shareUrl);

      // The link is still there to read the next time Share is opened.
      await page.getByTestId('list-share-button').click();
      await expect(page.getByTestId('share-list-url')).toHaveValue(shareUrl);
      await page.getByTestId('share-list-copy').click();
      await expect(page.getByText('Link copied', { exact: true })).toBeVisible();
      await page.keyboard.press('Escape');

      const visitor = await newVisitor(browser);
      await visitor.page.goto(shareUrl);
      await expect(visitor.page.getByTestId('list-name')).toHaveText(name('Dialog'));
      await expect(visitor.page.getByTestId('list-entry-row')).toHaveCount(1);
      await visitor.context.close();
    });

    test('a list is private or shared by link: there is no public choice', async ({ page, request, browser }) => {
      const list = await createTestList(request, `${MARKER}Two choices`);

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-share-button').click();
      await expect(page.locator('[data-testid^="share-list-visibility-"]')).toHaveCount(2);
      // Opening Share on a private list starts on the link, as before.
      await expect(page.getByTestId('share-list-visibility-link')).toBeChecked();
      await expect(page.getByTestId('share-list-visibility-public')).toHaveCount(0);
      await expect(page.getByTestId('share-list-dialog')).not.toContainText(/public/i);
      await page.getByTestId('share-list-visibility-link').check();
      await page.getByTestId('share-list-save').click();
      await expect(page.getByTestId('share-list-dialog')).toHaveCount(0);
      await expect(page.getByTestId('list-visibility-tag')).toHaveText('Shared link');
      const token = (await getTestList(request, list.id)).shareToken as string;
      expect(await pasteClipboard(page)).toBe(`${WEB}/lists/shared/${token}`);

      // The link opens it for anyone. Its id opens it for nobody but the owner.
      const visitor = await newVisitor(browser);
      await visitor.page.goto(`${WEB}/lists/shared/${token}`);
      await expect(visitor.page.getByTestId('visitor-list')).toBeVisible();
      await expect(visitor.page.getByTestId('list-name')).toHaveText(name('Two choices'));
      await visitor.page.goto(`${WEB}/lists/${list.id}`);
      await expect(visitor.page.getByTestId('list-not-found')).toBeVisible();

      await page.getByTestId('list-share-button').click();
      await page.getByTestId('share-list-visibility-private').check();
      // Nothing to copy for a private list.
      await expect(page.getByTestId('share-list-save')).toHaveText('Save');
      await page.getByTestId('share-list-save').click();
      await expect(page.getByTestId('share-list-dialog')).toHaveCount(0);
      await expect(page.getByTestId('list-visibility-tag')).toHaveText('Private');

      await visitor.page.goto(`${WEB}/lists/shared/${token}`);
      await expect(visitor.page.getByTestId('list-not-found')).toBeVisible();
      await visitor.context.close();
    });

    test('makes a new link, and the old one stops working', async ({ page, request, browser }) => {
      const list = await createTestList(request, `${MARKER}New link`, { visibility: 'link' });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-share-button').click();
      const url = page.getByTestId('share-list-url');
      const before = await url.inputValue();
      expect(before).toBe(`${WEB}/lists/shared/${list.shareToken}`);

      await page.getByTestId('share-list-reset').click();
      await expect(url).not.toHaveValue(before);
      const after = await url.inputValue();

      const visitor = await newVisitor(browser);
      await visitor.page.goto(before);
      await expect(visitor.page.getByTestId('list-not-found')).toBeVisible();
      await visitor.page.goto(after);
      await expect(visitor.page.getByTestId('list-name')).toHaveText(name('New link'));
      await visitor.context.close();
    });

    test('asks who the link is for only on a wishlist shared by link', async ({ page, request }) => {
      const wishlist = await createTestList(request, `${MARKER}Gift switch`);
      const plain = await createTestList(request, `${MARKER}No gift switch`, { type: 'plain' });

      await page.goto(`/lists/${wishlist.id}`);
      await page.getByTestId('list-share-button').click();
      await expect(page.getByTestId('share-list-for-question')).toHaveText('Who is the link for?');
      // It starts on trading or selling, so a link never has "Mark as bought" by accident.
      await expect(page.getByTestId('share-list-for-open')).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByTestId('share-list-for-open')).toContainText('Trading or Selling');
      await expect(page.getByTestId('share-list-for-gift')).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByTestId('share-list-for-gift')).toContainText('Gift List');
      await expect(page.getByTestId('share-list-for-gift')).toContainText('They can mark a card as bought.');
      await expect(page.getByTestId('share-list-surprise')).toHaveCount(0);
      await expect(page.getByTestId('share-list-dialog')).not.toContainText('Convert wishlist');

      await page.getByTestId('share-list-for-gift').click();
      await expect(page.getByTestId('share-list-for-gift')).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByTestId('share-list-for-open')).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByTestId('share-list-surprise')).toBeChecked();

      // Back to the first card: the surprise switch goes with it.
      await page.getByTestId('share-list-for-open').click();
      await expect(page.getByTestId('share-list-surprise')).toHaveCount(0);
      await page.getByTestId('share-list-for-gift').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('share-list-for-gift')).toHaveAttribute('aria-checked', 'true');

      // A private list cannot be a gift list, so the question goes away with the link.
      await page.getByTestId('share-list-visibility-private').check();
      await expect(page.getByTestId('share-list-for-gift')).toHaveCount(0);

      await page.getByTestId('share-list-visibility-link').check();
      await page.getByTestId('share-list-save').click();
      // One pill says both; the owner has no separate "Gift list" pill.
      await expect(page.getByTestId('list-visibility-tag')).toHaveText('Shared link as gift list');
      await expect(page.getByTestId('list-gift-tag')).toHaveCount(0);
      expect(await getTestList(request, wishlist.id)).toMatchObject({
        isGift: true,
        giftSurprise: true,
        visibility: 'link',
        giftMarkingOpen: true,
      });

      // Opened again, it is on Gift List. Picking the first card and saving makes it an ordinary link.
      await page.getByTestId('list-share-button').click();
      await expect(page.getByTestId('share-list-for-gift')).toHaveAttribute('aria-checked', 'true');
      await page.getByTestId('share-list-for-open').click();
      await page.getByTestId('share-list-save').click();
      await expect(page.getByTestId('list-visibility-tag')).toHaveText('Shared link');
      expect(await getTestList(request, wishlist.id)).toMatchObject({ isGift: false, visibility: 'link' });

      await page.goto(`/lists/${plain.id}`);
      await page.getByTestId('list-share-button').click();
      await expect(page.getByTestId('share-list-visibility-link')).toBeChecked();
      await expect(page.getByTestId('share-list-for-question')).toHaveCount(0);
      await expect(page.getByTestId('share-list-for-gift')).toHaveCount(0);
    });

    test('saves what visitors may see', async ({ page, request }) => {
      const list = await createTestList(request, `${MARKER}What they see`, { visibility: 'link' });

      await page.goto(`/lists/${list.id}`);
      await page.getByTestId('list-share-button').click();
      await expect(page.getByTestId('share-list-prices')).toBeChecked();
      await expect(page.getByTestId('share-list-progress')).toBeChecked();
      // The switch for the owner's public wishlists went with public lists.
      await expect(page.getByTestId('share-list-wishlists')).toHaveCount(0);

      await page.getByTestId('share-list-prices').uncheck();
      await page.getByTestId('share-list-progress').uncheck();
      await page.getByTestId('share-list-save').click();
      await expect(page.getByText('Sharing saved')).toBeVisible();

      expect(await getTestList(request, list.id)).toMatchObject({ sharePrices: false, shareProgress: false });
    });
  });

  test.describe('A visitor', () => {
    test('sees the cards, notes and what is still wanted, with nothing to edit', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Visitor`, { visibility: 'link', note: 'If anyone is asking.' });
      await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4, note: 'The Revised one' });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await setTestCard(request, list.id, TEST_CARDS.lightningBolt, { doneReg: 1 });
      await setTestCard(request, list.id, TEST_CARDS.serraAngel, { doneReg: 1 });

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);

      await expect(page.getByTestId('visitor-list-intro')).toContainText('Manath shared this wishlist with you.');
      await expect(page.getByTestId('list-name')).toHaveText(name('Visitor'));
      await expect(page.getByTestId('visitor-list')).toContainText('If anyone is asking.');
      await expect(page.getByTestId('visitor-list-summary')).toContainText('3 cards still wanted');
      await expect(page.getByTestId('visitor-list-summary')).toContainText('$');

      // A card the owner already has all of drops out of the list a visitor sees.
      await expect(page.getByTestId('list-entry-row')).toHaveCount(1);
      const row = page.locator(`[data-card-id="${TEST_CARDS.lightningBolt}"]`);
      await expect(row.getByTestId('list-entry-note')).toHaveText('“The Revised one”');
      // A note is in the theme's secondary colour, not grey, so it is not missed.
      await expect(row.getByTestId('list-entry-note')).toHaveCSS('color', 'rgb(206, 147, 216)');
      // Every amount names its finish, and what is left is spelled out.
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('3 regular');
      // Someone else's wishlist: the column says "Wants", not "Want".
      await expect(page.getByTestId('list-entry-table').getByRole('columnheader', { name: 'Wants', exact: true })).toBeVisible();
      // How that was worked out is behind a click, not in the row.
      await expect(row).not.toContainText('acquired');
      await expectDetail(row, { wanted: '4 regular', had: '1 regular', left: '3 regular' });
      await expect(page.getByTestId('list-entry-detail-popover')).toContainText('Already acquired');
      await page.keyboard.press('Escape');
      await expect(row.getByTestId('list-entry-buy')).toHaveAttribute('href', /partner\.tcgplayer\.com/);

      await expect(page.getByTestId('list-entry-menu')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-tick')).toHaveCount(0);
      await expect(page.getByTestId('list-settings-button')).toHaveCount(0);
      await expect(page.getByTestId('list-share-button')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-mark-bought')).toHaveCount(0);
      await expect(page.getByTestId('list-visibility-tag')).toHaveCount(0);
      await context.close();
    });

    test('gets the larger picture on hover too, in both tables of a gift list', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Hover`, { isGift: true });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought').click();
      await page.getByTestId('list-tab-done').click();
      const bought = page.getByTestId('list-entry-table-bought');
      await expect(bought).toBeVisible();

      const shown = page.locator('#card-preview-container:visible');
      await expect(shown).toHaveCount(0);
      await bought.getByTestId('list-entry-name').hover();
      await expect(shown).toHaveCount(1);
      await expect(shown.locator('img').first()).toHaveAttribute('src', new RegExp(`/${TEST_CARDS.serraAngel}\.`));

      await page.getByTestId('list-tab-open').click();
      await page.getByTestId('list-entry-table').getByTestId('list-entry-image').hover();
      await expect(shown).toHaveCount(1);
      await expect(shown.locator('img').first()).toHaveAttribute('src', new RegExp(`/${TEST_CARDS.counterspell}\.`));

      await page.getByTestId('list-name').hover();
      await expect(shown).toHaveCount(0);
      // A visitor's card links stay on Browse, not the owner's collection.
      await page.getByTestId('list-tab-done').click();
      await expect(bought.getByTestId('list-entry-name')).toHaveAttribute(
        'href',
        `/browse/cards/serra-angel/${TEST_CARDS.serraAngel}`,
      );
      await context.close();
    });

    test('sees no prices or progress when the owner turns them off', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Hidden`, {
        visibility: 'link',
        sharePrices: false,
        shareProgress: false,
      });
      await addTestCard(request, list.id, TEST_CARDS.lightningBolt, { quantityReg: 4 });
      await setTestCard(request, list.id, TEST_CARDS.lightningBolt, { doneReg: 3 });

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);

      const row = page.locator(`[data-card-id="${TEST_CARDS.lightningBolt}"]`);
      await expect(row).toBeVisible();
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('4 regular');
      await expect(row.getByTestId('list-entry-detail')).toHaveCount(0);
      await expect(page.getByTestId('visitor-list')).not.toContainText('$');
      await expect(page.getByTestId('visitor-list')).not.toContainText('3 acquired');
      await expect(page.getByTestId('visitor-list-summary')).toContainText('4 cards still wanted');
      await context.close();
    });

    test('never sees what the owner owns on a list that reads the collection', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Reads collection`, {
        visibility: 'link',
        tracking: 'collection',
        shareProgress: true,
      });
      await addTestCard(request, list.id, TEST_CARDS.solRing, { quantityReg: 2, printing: 'any' });
      const owned = (await getTestList(request, list.id)).entries[0].ownedReg;
      expect(owned).toBeGreaterThan(2);

      const { context, page } = await newVisitor(browser);
      const bodies: string[] = [];
      page.on('response', async (response) => {
        if (response.url().includes('/lists/shared/')) bodies.push(await response.text().catch(() => ''));
      });
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(page.getByTestId('visitor-list')).toBeVisible();

      expect(bodies.length).toBeGreaterThan(0);
      for (const body of bodies) {
        expect(body).not.toContain('ownedReg');
        expect(body).not.toContain('shareToken');
      }
      await context.close();
    });

    test('sees a trade list as cards available, and nothing about the owner’s other lists', async ({ request, browser }) => {
      const trades = await createTestList(request, `${MARKER}Trades`, { type: 'trade', visibility: 'link' });
      await addTestCard(request, trades.id, TEST_CARDS.counterspell, { quantityReg: 3 });
      await setTestCard(request, trades.id, TEST_CARDS.counterspell, { doneReg: 1 });
      const wants = await createTestList(request, `${MARKER}Wants`, { visibility: 'link' });
      await addTestCard(request, wants.id, TEST_CARDS.serraAngel, { quantityReg: 2 });

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${trades.shareToken}`);

      await expect(page.getByTestId('visitor-list-intro')).toContainText('shared this trade list with you');
      const row = page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`);
      // Two are left after one was traded.
      await expect(row.getByTestId('list-entry-quantity')).toHaveText('2 regular');
      await expect(row).toContainText('Available');
      await expect(row.getByTestId('list-entry-buy')).toHaveCount(0);

      await expect(page.getByTestId('visitor-list-wishlists')).toHaveCount(0);
      await expect(page.getByTestId('visitor-list')).not.toContainText(name('Wants'));
      await context.close();
    });

    test('gets "not found" for a private list, a shared list by its id, and a bad link', async ({ request, browser }) => {
      const priv = await createTestList(request, `${MARKER}Private`);
      const link = await createTestList(request, `${MARKER}Link only`, { visibility: 'link' });

      const { context, page } = await newVisitor(browser);
      for (const url of [
        `${WEB}/lists/${priv.id}`,
        `${WEB}/lists/${link.id}`,
        `${WEB}/lists/shared/${'0'.repeat(64)}`,
        `${WEB}/lists/shared/not-a-token`,
      ]) {
        await page.goto(url);
        await expect(page.getByTestId('list-not-found')).toBeVisible();
        await expect(page.getByTestId('list-entry-row')).toHaveCount(0);
      }
      await context.close();
    });

    test('the owner opening their own shared list by its id gets the owner view', async ({ request, page }) => {
      const list = await createTestList(request, `${MARKER}Own shared`, { visibility: 'link' });
      await page.goto(`/lists/${list.id}`);
      await expect(page.getByTestId('owner-list')).toBeVisible();
      await expect(page.getByTestId('visitor-list')).toHaveCount(0);
    });
  });

  test.describe('The owner on their own share link', () => {
    const surpriseList = async (request: any, settings: Record<string, unknown> = {}) => {
      const list = await createTestList(request, `${MARKER}Own link ${Date.now()}`, {
        visibility: 'link',
        isGift: true,
        ...settings,
      });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 2 });
      return list;
    };

    test('gets a preview with a way back and nothing to mark', async ({ page, request }) => {
      const list = await surpriseList(request);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);

      const preview = page.getByTestId('visitor-list-owner-preview');
      await expect(preview).toContainText('This is what people see when they open your link.');
      await expect(page.getByTestId('visitor-list-intro')).toHaveCount(0);
      await expect(page.getByText('shared this gift list with you')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(2);
      await expect(page.getByTestId('list-entry-buy')).toHaveCount(2);
      await expect(page.getByTestId('list-entry-mark-bought')).toHaveCount(0);
      // The preview is the visitor's page, so its card links are the visitor's too.
      for (const href of await page.getByTestId('list-entry-name').evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
        expect(href).toMatch(/^\/browse\/cards\//);
      }

      await preview.getByRole('link', { name: 'Back to your list' }).click();
      await page.waitForURL(new RegExp(`/lists/${list.id}$`));
      await expect(page.getByTestId('owner-list')).toBeVisible();
    });

    test('never shows the mark buttons, even while the login is still being checked', async ({ page, request }) => {
      const list = await surpriseList(request);
      let sawMarkButton = false;
      await page.exposeFunction('e2eSawMark', () => {
        sawMarkButton = true;
      });
      await page.addInitScript(() => {
        new MutationObserver(() => {
          if (document.querySelector('[data-testid="list-entry-mark-bought"]')) {
            (window as unknown as { e2eSawMark: () => void }).e2eSawMark();
          }
        }).observe(document, { childList: true, subtree: true });
      });
      // A slow login check is when a visitor's page could flash up for the owner.
      await page.route('**/auth/me', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.continue();
      });

      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(page.getByTestId('visitor-list-owner-preview')).toBeVisible({ timeout: 15000 });
      expect(sawMarkButton).toBe(false);
    });

    test('on a surprise list does not show what was bought, there or in the totals', async ({ page, request, browser }) => {
      const list = await surpriseList(request);
      const visitor = await newVisitor(browser);
      await visitor.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await visitor.page
        .locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)
        .getByTestId('list-entry-mark-bought')
        .click();
      await expect(visitor.page.getByTestId('list-tab-done')).toBeVisible();
      await visitor.context.close();

      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(page.getByTestId('visitor-list-owner-preview')).toContainText(
        'What they have marked as bought is hidden from you here too.',
      );
      await expect(page.getByTestId('list-tabs')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-bought-tag')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-unbought')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-row')).toHaveCount(2);
      await expect(page.getByTestId('list-entry-table')).not.toContainText('bought');
      await expect(page.getByTestId('visitor-list-summary')).not.toContainText('bought');
      await expect(page.getByTestId('visitor-list-summary')).toContainText('3 cards still wanted');
    });

    test('on a list that is not a surprise shows the marks, still with nothing to press', async ({ page, request, browser }) => {
      const list = await surpriseList(request, { giftSurprise: false });
      const visitor = await newVisitor(browser);
      await visitor.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await visitor.page
        .locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)
        .getByTestId('list-entry-mark-bought')
        .click();
      await expect(visitor.page.getByTestId('list-tab-done')).toBeVisible();
      await visitor.context.close();

      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(page.getByTestId('visitor-list-owner-preview')).toHaveText(
        /This is what people see when they open your link\.\s*Back to your list/,
      );
      await page.getByTestId('list-tab-done').click();
      await expect(page.getByTestId('list-tab-done')).toBeVisible();
      await expect(page.getByTestId('list-entry-bought-tag')).toHaveCount(1);
      await expect(page.getByTestId('list-entry-unbought')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-mark-bought')).toHaveCount(0);
    });

    test('someone else who is logged in is still a visitor', async ({ request, browser }) => {
      const list = await surpriseList(request);
      const other = await newVisitor(browser);
      // Logged in as far as the page can tell, but as a different user than the list's owner.
      await other.context.route('**/auth/me', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { userId: 424242, username: 'someone-else', email: 'x@example.test' }, error: null }),
        }),
      );
      await other.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(other.page.getByTestId('visitor-list-intro')).toContainText('shared this gift list with you');
      await expect(other.page.getByTestId('visitor-list-owner-preview')).toHaveCount(0);
      await expect(other.page.getByTestId('list-entry-mark-bought')).toHaveCount(2);
      await other.context.close();
    });
  });

  test.describe('The visitor’s total', () => {
    test('drops by the price of each copy marked as bought, and comes back on undo', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Total ${Date.now()}`, { visibility: 'link', isGift: true });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 2 });
      const owned = await getTestList(request, list.id);
      const price = (cardId: number) => owned.entries.find((entry: any) => entry.cardId === cardId).priceReg as number;
      const serra = price(TEST_CARDS.serraAngel);
      const counterspell = price(TEST_CARDS.counterspell);
      expect(serra).toBeGreaterThan(0);
      expect(counterspell).toBeGreaterThan(0);
      const full = Math.round((serra + 2 * counterspell) * 100) / 100;

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      const summary = page.getByTestId('visitor-list-summary');
      await expect(summary).toContainText('3 cards still wanted');
      expect(dollars(await summary.textContent())).toBeCloseTo(full, 2);

      await page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought').click();
      await expect(summary).toContainText('2 cards still wanted');
      await expect(summary).toContainText('1 more already bought');
      expect(dollars(await summary.textContent())).toBeCloseTo(2 * counterspell, 2);

      // One of two copies: the row stays, and the total drops by one copy.
      await page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`).getByTestId('list-entry-mark-bought').click();
      // Two are left, so it asks how many. It starts on one.
      await page.getByTestId('mark-bought-save').click();
      await expect(summary).toContainText('1 card still wanted');
      expect(dollars(await summary.textContent())).toBeCloseTo(counterspell, 2);

      // The Counterspell that is bought is in "Already bought" too, so name the card.
      await page.getByTestId('list-tab-done').click();
      await page
        .getByTestId('list-entry-table-bought')
        .locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)
        .getByTestId('list-entry-unbought')
        .click();
      await expect(summary).toContainText('2 cards still wanted');
      expect(dollars(await summary.textContent())).toBeCloseTo(Math.round((serra + counterspell) * 100) / 100, 2);
      await context.close();
    });

    test('is left alone on a list that is not a gift list', async ({ request, browser }) => {
      const list = await createTestList(request, `${MARKER}Plain total ${Date.now()}`, { visibility: 'link' });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 2 });
      const owned = await getTestList(request, list.id);

      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      const summary = page.getByTestId('visitor-list-summary');
      await expect(summary).toContainText('2 cards still wanted');
      expect(dollars(await summary.textContent())).toBeCloseTo(owned.summary.remainingValue, 2);
      await context.close();
    });
  });

  test.describe('Collection page', () => {
    test('says nothing about the owner’s lists, and asks the API for none', async ({ page, request }) => {
      await createTestList(request, `${MARKER}Shared, not on page`, { visibility: 'link' });
      const asked: string[] = [];
      page.on('request', (sent) => {
        if (sent.url().includes('/lists/public')) asked.push(sent.url());
      });
      await page.goto('/collections/1337');
      await page.waitForLoadState('networkidle');
      await expect(page.getByTestId('public-lists-strip')).toHaveCount(0);
      await expect(page.getByTestId('public-list-chip')).toHaveCount(0);
      expect(asked).toEqual([]);
    });
  });

  test.describe('Gift list', () => {
    async function giftList(request: any, settings: Record<string, unknown> = {}) {
      const list = await createTestList(request, `${MARKER}Birthday ${Date.now()}`, { isGift: true, ...settings });
      await addTestCard(request, list.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 2 });
      return list;
    }

    test('a visitor marks a card as bought and takes it back', async ({ request, browser }) => {
      const list = await giftList(request);
      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);

      await expect(page.getByTestId('visitor-list-intro')).toContainText('mark it as bought to avoid duplicates');
      await expect(page.getByTestId('visitor-list-intro')).not.toContainText('see what has been bought');
      // A visitor's gift list has the one pill.
      await expect(page.getByTestId('list-gift-tag')).toBeVisible();
      await expect(page.getByTestId('list-type-tag')).toHaveCount(0);

      const dragon = page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`);
      await dragon.getByTestId('list-entry-mark-bought').click();

      await expect(page.getByTestId('list-entry-table').getByTestId('list-entry-row')).toHaveCount(1);
      await expect(page.getByTestId('list-tab-done')).toHaveText('Already bought · 1');
      await page.getByTestId('list-tab-done').click();
      const bought = page.getByTestId('list-entry-table-bought');
      await expect(bought.getByTestId('list-entry-name')).toHaveText('Serra Angel');
      await expect(bought.getByTestId('list-entry-bought-tag')).toBeVisible();
      await expect(page.getByTestId('visitor-list-summary')).toContainText('2 cards still wanted');
      await expect(page.getByTestId('visitor-list-summary')).toContainText('1 more already bought');
      expect((await getTestList(request, list.id, '?revealBought=true')).entries.find((e: any) => e.cardId === TEST_CARDS.serraAngel).boughtReg).toBe(1);

      await bought.getByTestId('list-entry-unbought').click();
      await expect(page.getByTestId('list-tabs')).toHaveCount(0);
      await expect(page.getByTestId('list-entry-table').getByTestId('list-entry-row')).toHaveCount(2);
      expect((await getTestList(request, list.id, '?revealBought=true')).summary.boughtQuantity).toBe(0);
      await context.close();
    });

    test('a visitor is told which finish is wanted, had, bought and left', async ({ request, browser }) => {
      const ABOLISH = 6362;
      const list = await createTestList(request, `${MARKER}Finish ${Date.now()}`, { isGift: true });
      await addTestCard(request, list.id, ABOLISH, { quantityReg: 2, quantityFoil: 1 });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 1 });
      // The owner already has the foil.
      await setTestCard(request, list.id, ABOLISH, { doneFoil: 1 });
      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);

      // Once a copy is bought the card is in "Already bought" too, so name the table.
      const both = page.getByTestId('list-entry-table').locator(`[data-card-id="${ABOLISH}"]`);
      // The big number is what is left to get; the amount first asked for is the small line.
      await expect(both.getByTestId('list-entry-quantity')).toHaveText('2 regular');
      await expectDetail(both, { wanted: '2 regular + 1 foil', had: '1 foil', left: '2 regular' });
      await page.keyboard.press('Escape');
      // A card wanted once, with nothing had or bought, has no second line to read.
      const one = page.locator(`[data-card-id="${TEST_CARDS.counterspell}"]`);
      await expect(one.getByTestId('list-entry-quantity')).toHaveText('1 regular');
      await expect(one.getByTestId('list-entry-detail')).toHaveCount(0);

      await both.getByTestId('list-entry-mark-bought').click();
      await page.getByTestId('mark-bought-save').click();
      await expect(both.getByTestId('list-entry-quantity')).toHaveText('1 regular');
      await expect(both).not.toContainText('regular bought');
      await expectDetail(both, { wanted: '2 regular + 1 foil', had: '1 foil', bought: '1 regular', left: '1 regular' });
      await page.keyboard.press('Escape');
      await context.close();
    });

    test('with several copies left, the visitor says how many they bought, and in which finish', async ({
      page: ownerPage,
      request,
      browser,
    }) => {
      const ABOLISH = 6362;
      const list = await createTestList(request, `${MARKER}Several ${Date.now()}`, { isGift: true, giftSurprise: false });
      await addTestCard(request, list.id, TEST_CARDS.counterspell, { quantityReg: 4 });
      await addTestCard(request, list.id, ABOLISH, { quantityReg: 2, quantityFoil: 1 });
      const boughtOf = async (cardId: number) => {
        const entry = (await getTestList(request, list.id, '?revealBought=true')).entries.find(
          (e: any) => e.cardId === cardId,
        );
        return { regular: entry.boughtReg, foil: entry.boughtFoil };
      };
      const { context, page } = await newVisitor(browser);
      await page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      const ask = page.getByTestId('mark-bought-dialog');

      // Four wanted: three bought in one go. A card with some copies bought is in both tables.
      const inWanted = (cardId: number) => page.getByTestId('list-entry-table').locator(`[data-card-id="${cardId}"]`);
      const inBought = (cardId: number) => page.getByTestId('list-entry-table-bought').locator(`[data-card-id="${cardId}"]`);
      const row = inWanted(TEST_CARDS.counterspell);
      await row.getByTestId('list-entry-mark-bought').click();
      await expect(ask).toContainText('4 still wanted');
      const copies = ask.getByTestId('mark-bought-regular');
      await copies.getByLabel('Increase quantity').click();
      await copies.getByLabel('Increase quantity').click();
      await expect(copies.getByRole('spinbutton')).toHaveValue('3');
      // Cancel marks nothing.
      await ask.getByRole('button', { name: 'Cancel' }).click();
      await expect(ask).toHaveCount(0);
      expect(await boughtOf(TEST_CARDS.counterspell)).toEqual({ regular: 0, foil: 0 });

      await row.getByTestId('list-entry-mark-bought').click();
      await expect(copies.getByRole('spinbutton')).toHaveValue('1');
      // No more than are left, and none is not an answer.
      await copies.getByRole('spinbutton').fill('99');
      await copies.getByRole('spinbutton').blur();
      await expect(copies.getByRole('spinbutton')).toHaveValue('4');
      await expect(copies.getByLabel('Increase quantity')).toBeDisabled();
      await copies.getByRole('spinbutton').fill('0');
      await copies.getByRole('spinbutton').blur();
      await expect(page.getByTestId('mark-bought-save')).toBeDisabled();
      await copies.getByRole('spinbutton').fill('3');
      await copies.getByRole('spinbutton').blur();
      await page.getByTestId('mark-bought-save').click();
      await expectBought(row, '3 regular');
      expect(await boughtOf(TEST_CARDS.counterspell)).toEqual({ regular: 3, foil: 0 });
      // One left: the click marks it.
      await row.getByTestId('list-entry-mark-bought').click();
      await expect(ask).toHaveCount(0);
      await expect(row).toHaveCount(0);
      await page.getByTestId('list-tab-done').click();
      await expect(inBought(TEST_CARDS.counterspell).getByTestId('list-entry-bought-tag')).toHaveText('Bought by you');
      await page.getByTestId('list-tab-open').click();
      expect(await boughtOf(TEST_CARDS.counterspell)).toEqual({ regular: 4, foil: 0 });

      // Two regular and a foil wanted: the foil alone can be marked.
      const both = inWanted(ABOLISH);
      await both.getByTestId('list-entry-mark-bought').click();
      const regular = ask.getByTestId('mark-bought-regular');
      const foil = ask.getByTestId('mark-bought-foil');
      await expect(regular).toContainText('2 still wanted');
      await expect(foil).toContainText('1 still wanted');
      await expect(regular.getByRole('spinbutton')).toHaveValue('1');
      await expect(foil.getByRole('spinbutton')).toHaveValue('0');
      await regular.getByLabel('Decrease quantity').click();
      await foil.getByLabel('Increase quantity').click();
      await page.getByTestId('mark-bought-save').click();
      await expectBought(both, '1 foil');
      expect(await boughtOf(ABOLISH)).toEqual({ regular: 0, foil: 1 });
      // The owner is told which finish was marked, in the row, the tile and the Unmark dialog.
      await ownerPage.goto(`/lists/${list.id}`);
      const ownerRow = ownerPage.locator(`[data-testid="list-entry-row"][data-card-id="${ABOLISH}"]`);
      await expect(ownerRow).toContainText('Someone marked 1 foil as bought');
      await ownerRow.getByTestId('list-entry-clear-bought').click();
      await expect(ownerPage.getByTestId('entry-clear-bought-amount')).toHaveText('Marked as bought: 1 foil.');
      await ownerPage.getByTestId('entry-clear-bought-dialog').getByRole('button', { name: 'Cancel' }).click();
      await ownerPage.getByTestId('list-view-grid').click();
      await expect(
        ownerPage.locator(`[data-testid="list-entry-tile"][data-card-id="${ABOLISH}"]`).getByTestId('list-entry-tile-bought'),
      ).toHaveText('Someone marked 1 foil as bought');
      await ownerPage.getByTestId('list-view-table').click();

      // Only regular copies are left now, so only they are asked about.
      await both.getByTestId('list-entry-mark-bought').click();
      await expect(ask.getByTestId('mark-bought-foil')).toHaveCount(0);
      await regular.getByLabel('Increase quantity').click();
      await page.getByTestId('mark-bought-save').click();
      // The tag is already there from the foil, so wait for the card to leave the table above.
      await expect(both).toHaveCount(0);
      await page.getByTestId('list-tab-done').click();
      await expect(inBought(ABOLISH).getByTestId('list-entry-bought-tag')).toHaveText('Bought by you');
      await expect(inBought(ABOLISH).getByTestId('list-entry-quantity')).toHaveText('2 regular + 1 foil');
      expect(await boughtOf(ABOLISH)).toEqual({ regular: 2, foil: 1 });

      // Undo takes back everything this visitor marked on the card.
      await inBought(ABOLISH).getByTestId('list-entry-unbought').click();
      await page.getByTestId('list-tab-open').click();
      await expect(both.getByTestId('list-entry-mark-bought')).toBeVisible();
      expect(await boughtOf(ABOLISH)).toEqual({ regular: 0, foil: 0 });
      await context.close();
    });

    test('a card wanted twice is bought one copy at a time, and a second visitor sees it', async ({ request, browser }) => {
      const list = await giftList(request);
      const first = await newVisitor(browser);
      await first.page.goto(`${WEB}/lists/shared/${list.shareToken}`);

      const row = first.page.getByTestId('list-entry-table').locator(`[data-card-id="${TEST_CARDS.counterspell}"]`);
      await row.getByTestId('list-entry-mark-bought').click();
      // Two are left, so it asks how many, starting on one.
      const ask = first.page.getByTestId('mark-bought-dialog');
      await expect(ask).toContainText('How many copies of Counterspell did you buy?');
      await expect(ask).toContainText('2 still wanted');
      await expect(ask.getByRole('spinbutton')).toHaveCount(1);
      await expect(ask.getByRole('spinbutton')).toHaveValue('1');
      await first.page.getByTestId('mark-bought-save').click();
      await expectBought(row, '1 regular');
      await expect(row.getByTestId('list-entry-mark-bought')).toBeVisible();

      const second = await newVisitor(browser);
      await second.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      const secondRow = second.page.getByTestId('list-entry-table').locator(`[data-card-id="${TEST_CARDS.counterspell}"]`);
      await expectBought(secondRow, '1 regular');
      // The last copy is marked by the click, with nothing asked.
      await secondRow.getByTestId('list-entry-mark-bought').click();
      await expect(second.page.getByTestId('mark-bought-dialog')).toHaveCount(0);

      // The card is already in "Already bought" from the first copy, so wait for it to leave the table above.
      await expect(secondRow).toHaveCount(0);
      await second.page.getByTestId('list-tab-done').click();
      await expect(
        second.page.getByTestId('list-entry-table-bought').locator(`[data-card-id="${TEST_CARDS.counterspell}"]`),
      ).toBeVisible();
      expect((await getTestList(request, list.id, '?revealBought=true')).entries.find((e: any) => e.cardId === TEST_CARDS.counterspell).boughtReg).toBe(2);
      await first.context.close();
      await second.context.close();
    });

    test('only the visitor who marked a card is offered Undo, and only they can undo it', async ({ request, browser }) => {
      const list = await giftList(request);
      const shareUrl = `${WEB}/lists/shared/${list.shareToken}`;
      const first = await newVisitor(browser);
      await first.page.goto(shareUrl);
      await first.page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought').click();
      await first.page.getByTestId('list-tab-done').click();
      const firstBought = first.page.getByTestId('list-entry-table-bought');
      await expect(firstBought.getByTestId('list-entry-bought-tag')).toHaveText('Bought by you');
      await expect(firstBought.getByTestId('list-entry-unbought')).toBeVisible();

      // Someone else with the link sees it is bought, with no way to take it back.
      const second = await newVisitor(browser);
      await second.page.goto(shareUrl);
      await second.page.getByTestId('list-tab-done').click();
      const secondBought = second.page.getByTestId('list-entry-table-bought');
      await expect(secondBought.getByTestId('list-entry-bought-tag')).toHaveText('Bought');
      await expect(second.page.getByTestId('list-entry-unbought')).toHaveCount(0);
      await expect(second.page.getByTestId('visitor-list-summary')).toContainText('1 more already bought');

      // Not just hidden: the API refuses it, with a marker of their own or with the first visitor's id.
      const firstMarker = JSON.parse(
        (await first.page.evaluate(() => window.localStorage.getItem('mtgcb_gift_marker'))) ?? '{}',
      );
      expect(firstMarker.markerId).toMatch(/^[0-9a-f]{32}$/);
      for (const markerId of ['12'.repeat(16), firstMarker.markerId]) {
        const forced = await request.post(`${WEB}/api/lists/gift-mark`, {
          data: {
            shareToken: list.shareToken,
            cardId: TEST_CARDS.serraAngel,
            deltaReg: -1,
            recaptchaToken: 'x',
            markerId,
            markerSecret: '34'.repeat(32),
          },
        });
        expect(forced.status()).toBe(400);
        expect((await forced.json()).error.message).toBe('Only the person who marked this as bought can undo it');
      }
      // The secret never leaves the first visitor's browser in anything the second one is sent.
      const bodies: string[] = [];
      second.page.on('response', async (response) => {
        if (response.url().includes('/lists/shared/')) bodies.push(await response.text().catch(() => ''));
      });
      await second.page.reload();
      await second.page.getByTestId('list-tab-done').click();
      await expect(secondBought.getByTestId('list-entry-bought-tag')).toHaveText('Bought');
      expect(bodies.length).toBeGreaterThan(0);
      for (const body of bodies) {
        expect(body).not.toContain(firstMarker.markerId);
        expect(body).not.toContain(firstMarker.markerSecret);
      }

      // The first visitor still can after coming back to the page.
      await first.page.reload();
      await first.page.getByTestId('list-tab-done').click();
      await expect(firstBought.getByTestId('list-entry-bought-tag')).toHaveText('Bought by you');
      await firstBought.getByTestId('list-entry-unbought').click();
      await expect(first.page.getByTestId('list-tabs')).toHaveCount(0);
      expect((await getTestList(request, list.id, '?revealBought=true')).summary.boughtQuantity).toBe(0);
      await first.context.close();
      await second.context.close();
    });

    test('two visitors who each bought a copy can each take back only their own', async ({ request, browser }) => {
      const list = await giftList(request);
      const shareUrl = `${WEB}/lists/shared/${list.shareToken}`;
      const boughtOf = async () =>
        (await getTestList(request, list.id, '?revealBought=true')).entries.find(
          (e: any) => e.cardId === TEST_CARDS.counterspell,
        ).boughtReg;

      const first = await newVisitor(browser);
      await first.page.goto(shareUrl);
      const wantedRow = (page: Page) => page.getByTestId('list-entry-table').locator(`[data-card-id="${TEST_CARDS.counterspell}"]`);
      const boughtRow = (page: Page) =>
        page.getByTestId('list-entry-table-bought').locator(`[data-card-id="${TEST_CARDS.counterspell}"]`);
      const firstRow = wantedRow(first.page);
      await firstRow.getByTestId('list-entry-mark-bought').click();
      await first.page.getByTestId('mark-bought-save').click();
      // One of two: this visitor can buy the other or take theirs back.
      await expectBought(firstRow, '1 regular');
      await first.page.getByTestId('list-tab-done').click();
      await expect(boughtRow(first.page).getByTestId('list-entry-unbought')).toBeVisible();
      await first.page.getByTestId('list-tab-open').click();
      await expect(firstRow.getByTestId('list-entry-mark-bought')).toBeVisible();

      const second = await newVisitor(browser);
      await second.page.goto(shareUrl);
      const secondRow = wantedRow(second.page);
      const secondBought = boughtRow(second.page);
      await expectBought(secondRow, '1 regular');
      await second.page.getByTestId('list-tab-done').click();
      await expect(secondBought.getByTestId('list-entry-bought-tag')).toHaveText('Bought');
      await expect(secondBought.getByTestId('list-entry-unbought')).toHaveCount(0);
      await second.page.getByTestId('list-tab-open').click();
      await secondRow.getByTestId('list-entry-mark-bought').click();
      // Both copies are bought now, one of them by this visitor.
      await expect(secondRow).toHaveCount(0);
      await second.page.getByTestId('list-tab-done').click();
      await expect(secondBought.getByTestId('list-entry-bought-tag')).toHaveText('Bought');
      await expect(secondBought.getByTestId('list-entry-unbought')).toBeVisible();
      expect(await boughtOf()).toBe(2);

      await secondBought.getByTestId('list-entry-unbought').click();
      await expect(secondBought.getByTestId('list-entry-unbought')).toHaveCount(0);
      await second.page.getByTestId('list-tab-open').click();
      await expect(secondRow.getByTestId('list-entry-mark-bought')).toBeVisible();
      expect(await boughtOf()).toBe(1);

      await first.page.reload();
      await first.page.getByTestId('list-tab-done').click();
      await boughtRow(first.page).getByTestId('list-entry-unbought').click();
      await expect(first.page.getByTestId('list-entry-unbought')).toHaveCount(0);
      await expect(first.page.getByTestId('list-tabs')).toHaveCount(0);
      expect(await boughtOf()).toBe(0);
      await first.context.close();
      await second.context.close();
    });

    test('the owner can clear a mark for someone who cannot undo it', async ({ page, request, browser }) => {
      const list = await giftList(request, { giftSurprise: false });
      const shareUrl = `${WEB}/lists/shared/${list.shareToken}`;
      const visitor = await newVisitor(browser);
      await visitor.page.goto(shareUrl);
      await visitor.page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought').click();
      await expect(visitor.page.getByTestId('list-tab-done')).toBeVisible();

      await page.goto(`/lists/${list.id}`);
      const angel = page.locator(`[data-testid="list-entry-row"][data-card-id="${TEST_CARDS.serraAngel}"]`);
      await expect(angel).toContainText('Someone marked 1 regular as bought');
      // A card nobody marked has nothing to clear.
      await page
        .locator(`[data-testid="list-entry-row"][data-card-id="${TEST_CARDS.counterspell}"]`)
        .getByTestId('list-entry-menu')
        .click();
      await expect(page.getByTestId('entry-menu-note')).toBeVisible();
      await expect(page.getByTestId('entry-menu-clear-bought')).toHaveCount(0);
      await page.keyboard.press('Escape');

      await angel.getByTestId('list-entry-menu').click();
      await page.getByTestId('entry-menu-clear-bought').click();
      const dialog = page.getByTestId('entry-clear-bought-dialog');
      await expect(dialog).toContainText('Unmark Serra Angel as bought?');
      await expect(dialog.getByTestId('entry-clear-bought-amount')).toHaveText('Marked as bought: 1 regular.');
      // Cancel leaves it.
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(angel).toContainText('Someone marked 1 regular as bought');

      // The row says who can be unmarked, with the way to do it beside it.
      await expect(angel.getByTestId('list-entry-clear-bought')).toHaveText('Unmark');
      await angel.getByTestId('list-entry-clear-bought').click();
      await expect(dialog).toContainText('Unmark Serra Angel as bought?');
      await page.getByTestId('entry-clear-bought-confirm').click();
      await expect(dialog).toHaveCount(0);
      await expect(angel).not.toContainText('marked 1 regular as bought');
      await expect(page.getByTestId('list-buy-button')).toHaveText('Buy All 3');
      expect((await getTestList(request, list.id, '?revealBought=true')).summary.boughtQuantity).toBe(0);

      // The visitor sees it as wanted again, with nothing of theirs left to undo.
      await visitor.page.reload();
      await expect(visitor.page.getByTestId('list-tabs')).toHaveCount(0);
      await expect(visitor.page.getByTestId('list-entry-unbought')).toHaveCount(0);
      await visitor.context.close();
    });

    test('the owner of a surprise list is not offered Clear until they choose to see the marks', async ({ page, request, browser }) => {
      const list = await giftList(request);
      const visitor = await newVisitor(browser);
      await visitor.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await visitor.page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought').click();
      await expect(visitor.page.getByTestId('list-tab-done')).toBeVisible();
      await visitor.context.close();

      await page.goto(`/lists/${list.id}`);
      const angel = page.locator(`[data-testid="list-entry-row"][data-card-id="${TEST_CARDS.serraAngel}"]`);
      await angel.getByTestId('list-entry-menu').click();
      await expect(page.getByTestId('entry-menu-note')).toBeVisible();
      await expect(page.getByTestId('entry-menu-clear-bought')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('list-entry-clear-bought')).toHaveCount(0);

      await page.getByTestId('list-gift-reveal').click();
      await expect(angel).toContainText('Someone marked 1 regular as bought');
      await expect(angel.getByTestId('list-entry-clear-bought')).toBeVisible();
      await angel.getByTestId('list-entry-menu').click();
      await expect(page.getByTestId('entry-menu-clear-bought')).toBeVisible();
    });

    test('the owner does not see the marks until they ask, and can hide them again', async ({ page, request, browser }) => {
      const list = await giftList(request);
      const visitor = await newVisitor(browser);
      await visitor.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await visitor.page
        .locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)
        .getByTestId('list-entry-mark-bought')
        .click();
      await expect(visitor.page.getByTestId('list-tab-done')).toBeVisible();
      await visitor.context.close();

      const bodies: string[] = [];
      page.on('response', async (response) => {
        if (new RegExp(`/lists/${list.id}(\\?|$)`).test(response.url())) bodies.push(await response.text().catch(() => ''));
      });
      await page.goto(`/lists/${list.id}`);
      const notice = page.getByTestId('list-gift-notice');
      await expect(notice).toContainText('What they bought is hidden from you by default.');
      await expect(page.getByTestId('owner-list')).not.toContainText('marked 1 regular as bought');
      // The marks are not just hidden on screen: the API did not send them.
      expect(bodies.length).toBeGreaterThan(0);
      for (const body of bodies) expect(body).not.toContain('boughtReg');
      await expect(page.getByTestId('list-buy-button')).toHaveText('Buy All 3');

      await page.getByTestId('list-gift-reveal').click();
      await expect(notice).toContainText('1 card has been marked as bought.');
      await expect(notice).not.toContainText('duplicates');
      await expect(page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)).toContainText('Someone marked 1 regular as bought');
      await expect(page.getByTestId('list-buy-button')).toHaveText('Buy All 2');

      // The grid names the card too, and only that card.
      await page.getByTestId('list-view-grid').click();
      const boughtTiles = page.getByTestId('list-entry-tile-bought');
      await expect(boughtTiles).toHaveCount(1);
      await expect(
        page.locator(`[data-testid="list-entry-tile"][data-card-id="${TEST_CARDS.serraAngel}"]`),
      ).toContainText('Someone marked 1 regular as bought');

      await page.getByTestId('list-gift-reveal').click();
      await expect(notice).toContainText('hidden from you');
      await expect(boughtTiles).toHaveCount(0);
      await expect(page.getByTestId('owner-list')).not.toContainText('marked 1 regular as bought');
    });

    test('a list that is not kept a surprise shows the owner the marks straight away', async ({ page, request, browser }) => {
      const list = await giftList(request, { giftSurprise: false });
      const visitor = await newVisitor(browser);
      await visitor.page.goto(`${WEB}/lists/shared/${list.shareToken}`);
      await expect(visitor.page.getByTestId('visitor-list-intro')).toHaveText(
        'Manath shared this gift list with you. If you buy a card, mark it as bought to avoid duplicates.',
      );
      await visitor.page
        .locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)
        .getByTestId('list-entry-mark-bought')
        .click();
      await expect(visitor.page.getByTestId('list-tab-done')).toBeVisible();
      await visitor.context.close();

      await page.goto(`/lists/${list.id}`);
      await expect(page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`)).toContainText('Someone marked 1 regular as bought');
      await expect(page.getByTestId('list-gift-reveal')).toHaveCount(0);
      await page.getByTestId('list-view-grid').click();
      await expect(page.getByTestId('list-entry-tile-bought')).toHaveText('Someone marked 1 regular as bought');
    });

    test('the gift-mark route refuses a mark that is not for a gift list or has no reCAPTCHA token', async ({ request }) => {
      const plainShare = await createTestList(request, `${MARKER}Not a gift`, { visibility: 'link' });
      await addTestCard(request, plainShare.id, TEST_CARDS.serraAngel, { quantityReg: 1 });

      const marker = { markerId: 'ab'.repeat(16), markerSecret: 'cd'.repeat(32) };
      const notGift = await request.post(`${WEB}/api/lists/gift-mark`, {
        data: { shareToken: plainShare.shareToken, cardId: TEST_CARDS.serraAngel, deltaReg: 1, recaptchaToken: 'x', ...marker },
      });
      expect(notGift.status()).toBe(400);
      expect((await notGift.json()).error.message).toBe('Cards on this list cannot be marked as bought');

      const noCaptcha = await request.post(`${WEB}/api/lists/gift-mark`, {
        data: { shareToken: plainShare.shareToken, cardId: TEST_CARDS.serraAngel, deltaReg: 1, ...marker },
      });
      expect(noCaptcha.status()).toBe(400);

      const noMarker = await request.post(`${WEB}/api/lists/gift-mark`, {
        data: { shareToken: plainShare.shareToken, cardId: TEST_CARDS.serraAngel, deltaReg: 1, recaptchaToken: 'x' },
      });
      expect(noMarker.status()).toBe(400);
      expect((await noMarker.json()).error.message).toBe('Invalid marker');

      const badToken = await request.post(`${WEB}/api/lists/gift-mark`, {
        data: { shareToken: '../../auth/login', cardId: 1, deltaReg: 1, recaptchaToken: 'x' },
      });
      expect(badToken.status()).toBe(400);
    });
  });

  test('screenshots for review', async ({ page, request, browser }) => {
    const gift = await createTestList(request, `${MARKER}Birthday ideas`, { isGift: true, note: 'If anyone is asking.' });
    await addTestCard(request, gift.id, TEST_CARDS.serraAngel, { quantityReg: 1 });
    await addTestCard(request, gift.id, TEST_CARDS.counterspell, { quantityReg: 2 });
    await addTestCard(request, gift.id, TEST_CARDS.birdsOfParadise, { quantityReg: 1, note: 'The Revised one' });

    const visitor = await newVisitor(browser);
    await visitor.page.setViewportSize({ width: 1440, height: 900 });
    await visitor.page.goto(`${WEB}/lists/shared/${gift.shareToken}`);
    await visitor.page.locator(`[data-card-id="${TEST_CARDS.serraAngel}"]`).getByTestId('list-entry-mark-bought').click();
    await expect(visitor.page.getByTestId('list-tab-done')).toBeVisible();
    await visitor.page.waitForLoadState('networkidle');
    await visitor.page.screenshot({ path: path.join(SHOTS_DIR, 'lists-shared-01-gift-visitor.png'), fullPage: true });
    await visitor.page.setViewportSize({ width: 390, height: 844 });
    await visitor.page.screenshot({ path: path.join(SHOTS_DIR, 'lists-shared-02-gift-visitor-phone.png'), fullPage: true });
    await visitor.context.close();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/lists/${gift.id}`);
    await page.getByTestId('list-gift-notice').waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'lists-shared-03-gift-owner-hidden.png') });
    await page.getByTestId('list-gift-reveal').click();
    await expect(page.getByTestId('list-gift-notice')).toContainText('marked as bought');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'lists-shared-04-gift-owner-revealed.png') });
  });
});
