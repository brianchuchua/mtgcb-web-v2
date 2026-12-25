import { APIRequestContext, Browser, Locator, Page, expect, test } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';

// Records a video of each part of the currency selector, for the walkthrough deck. Not a test:
// nothing here asserts more than it needs to keep the recording going. Each clip is its own test
// so one can be recorded again with -g. Videos go to WALK_OUT (or the temp folder) as <clip>.webm.
// The voice is spoken first by src/app/mockups/currency/walkthrough/narrate.py, which writes how
// long each line is to durations.json in WALK_OUT. say() notes when a line should start and holds
// the next one back until it has finished, so the voice and the picture stay together. The same
// script then mixes the voice in.
//
// The prices are converted with the rates stored locally (seed them with
// mtgcb-api-v3/docs/currency-selector/local-seed-rates.sql). Local user 1337's account is not
// changed: its currency is played by a mock that remembers what the page saved. The one goal a
// clip makes is deleted by name when the clip ends.
const API = 'http://local.mtgcb.com:5000';
const WEB = 'http://local.mtgcb.com:3000';
// Not under test-results: Playwright empties that folder at the start of every run.
const OUT = process.env.WALK_OUT ?? path.join(os.tmpdir(), 'mtgcb-currency-walkthrough');
const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };
const ALPHA = '/browse/sets/limited-edition-alpha';
const CARD = '/browse/cards/animate-wall/5';
const GOAL_NAME = 'Five euros and under';

// A dot that follows the pointer and flashes on a click, so the video shows what was pressed.
const POINTER_SCRIPT = `
  (() => {
    if (window.top !== window) return;
    const install = () => {
      if (document.getElementById('walk-pointer')) return;
      const dot = document.createElement('div');
      dot.id = 'walk-pointer';
      dot.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(255,193,7,.55);border:2px solid #fff;box-shadow:0 0 6px rgba(0,0,0,.6);left:-50px;top:-50px;transition:transform .12s';
      document.documentElement.appendChild(dot);
      document.addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
      document.addEventListener('mousedown', () => { dot.style.transform = 'scale(1.9)'; }, true);
      document.addEventListener('mouseup', () => { setTimeout(() => { dot.style.transform = 'scale(1)'; }, 140); }, true);
    };
    if (document.documentElement) install();
    document.addEventListener('DOMContentLoaded', install);
  })();
`;

const headers = () => ({ 'content-type': 'application/json', cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` });

const deleteGoalsNamed = async (request: APIRequestContext, name: string) => {
  const body = await (await request.get(`${API}/goals/${LOCAL_TEST_USER_ID}`, { headers: headers() })).json();
  for (const goal of body.data?.goals ?? []) {
    if (goal.name === name) await request.delete(`${API}/goals/${LOCAL_TEST_USER_ID}/${goal.id}`, { headers: headers() });
  }
};

const pause = (page: Page, ms = 700) => page.waitForTimeout(ms);

const DURATIONS: Record<string, Record<string, number>> = fs.existsSync(path.join(OUT, 'durations.json'))
  ? JSON.parse(fs.readFileSync(path.join(OUT, 'durations.json'), 'utf8'))
  : {};
const voice = { clip: '', started: 0, freeAt: 0, marks: {} as Record<string, number> };
// Starts a line of the narration here. Waits first if the line before it is still being spoken.
const say = async (page: Page, key: string) => {
  const wait = voice.freeAt - Date.now();
  if (wait > 0) await page.waitForTimeout(wait);
  voice.marks[key] = (Date.now() - voice.started) / 1000;
  voice.freeAt = Date.now() + ((DURATIONS[voice.clip]?.[key] ?? 0) + 0.45) * 1000;
};

// Moves the pointer to the thing first, so the click is seen coming.
const tap = async (target: Locator, after = 900) => {
  const page = target.page();
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
    await pause(page, 300);
  }
  await target.click();
  await pause(page, after);
};
const type = async (target: Locator, text: string, after = 700) => {
  await target.click();
  await target.pressSequentially(text, { delay: 90 });
  await pause(target.page(), after);
};
const scroll = async (page: Page, by: number, after = 1500) => {
  await page.mouse.wheel(0, by);
  await pause(page, after);
};

const pickCurrency = async (page: Page, label: string, after = 2600) => {
  await tap(page.getByTestId('currency-select').getByRole('combobox'), 900);
  await tap(page.getByRole('option', { name: label, exact: true }), after);
};
const openGear = (page: Page) => tap(page.getByRole('button', { name: 'Card Display Settings' }), 1300);
const closePanel = async (page: Page) => {
  await page.keyboard.press('Escape');
  await pause(page, 900);
};
// A phone leaves out the word "Showing".
const cardsShown = (page: Page) => expect(page.getByText(/^(Showing )?1-\d+ of \d+ cards$/).first()).toBeVisible({ timeout: 30000 });

interface ClipOptions {
  viewport?: { width: number; height: number };
  // Logged in, with the account showing this currency. Left out, the clip is logged out.
  account?: string;
  // Logged out: the currency this browser remembered.
  device?: string;
  locale?: string;
  // Rates the page is told about, in place of the stored ones.
  rates?: Record<string, number>;
}

// One clip: a fresh browser window that is recorded from open to close.
const record = async (browser: Browser, name: string, run: (page: Page) => Promise<void>, options: ClipOptions = {}) => {
  const viewport = options.viewport ?? DESKTOP;
  const dir = path.join(OUT, `raw-${name}`);
  fs.rmSync(dir, { recursive: true, force: true });
  const context = await browser.newContext({
    viewport,
    recordVideo: { dir, size: viewport },
    baseURL: WEB,
    locale: options.locale ?? 'en-US',
  });
  context.setDefaultTimeout(15000);
  await context.addInitScript(POINTER_SCRIPT);
  if (options.device) {
    await context.addInitScript((code) => {
      if (!window.localStorage.getItem('mtgcb-currency')) window.localStorage.setItem('mtgcb-currency', code);
    }, options.device);
  }
  if (options.rates) {
    await context.route(`${API}/currencies/rates`, (route) =>
      route.fulfill({
        json: { success: true, data: { base: 'USD', rates: options.rates, rateDate: '2026-12-21', staleCurrencies: [] }, error: null },
      }),
    );
  }
  if (options.account) {
    await authenticateAsLocalTestUser(context);
    let currency = options.account;
    await context.route(`${API}/auth/me*`, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({ response, json: { ...body, data: { ...body.data, currency } } });
    });
    await context.route(`${API}/user`, async (route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      const sent = route.request().postDataJSON();
      if (!sent.currency) return route.continue();
      currency = sent.currency;
      await route.fulfill({ json: { success: true, data: { userId: LOCAL_TEST_USER_ID }, error: null } });
    });
  }
  const page = await context.newPage();
  Object.assign(voice, { clip: name, started: Date.now(), freeAt: 0, marks: {} });
  let failure: unknown;
  try {
    await run(page);
    await pause(page, Math.max(voice.freeAt - Date.now(), 0) + 1200);
  } catch (error) {
    failure = error;
    await page.screenshot({ path: path.join(OUT, `${name}-failed.png`) }).catch(() => undefined);
  }
  await context.close();
  const video = await page.video()?.path();
  if (video) fs.copyFileSync(video, path.join(OUT, `${name}.webm`));
  fs.writeFileSync(path.join(OUT, `${name}.marks.json`), JSON.stringify(voice.marks));
  console.log(JSON.stringify({ label: 'clip', name, ok: !failure, video: `${name}.webm` }));
  if (failure) throw failure;
};

test.describe('Walkthrough videos of the currency selector', () => {
  test.describe.configure({ timeout: 240000 });

  test.beforeAll(() => {
    fs.mkdirSync(OUT, { recursive: true });
  });
  test.beforeEach(() => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
  });

  test('01 the picker, logged out', async ({ browser }) => {
    await record(browser, 'c01-picker', async (page) => {
      await page.goto(ALPHA);
      await cardsShown(page);
      await say(page, 'open');
      await scroll(page, 420, 2200);
      await scroll(page, -420, 900);
      await say(page, 'gear');
      await openGear(page);
      await page.getByTestId('currency-select').hover();
      await say(page, 'euro');
      await pickCurrency(page, 'Euro (EUR)', 1200);
      await page.getByTestId('currency-note').hover();
      await pause(page, 3000);
      await closePanel(page);
      await say(page, 'cards');
      await scroll(page, 420, 2600);
      await scroll(page, -420, 900);
      await openGear(page);
      await say(page, 'yen');
      await pickCurrency(page, 'Japanese yen (JPY)', 1800);
      await closePanel(page);
      await scroll(page, 420, 2000);
      await say(page, 'reload');
      await page.reload();
      await cardsShown(page);
      await scroll(page, 420, 2600);
    });
  });

  test('03 the account page and the home page', async ({ browser }) => {
    await record(
      browser,
      'c03-account',
      async (page) => {
        await page.goto('/account');
        await expect(page.getByRole('heading', { name: 'Account Settings' })).toBeVisible({ timeout: 30000 });
        await page.getByTestId('currency-select').scrollIntoViewIfNeeded();
        await scroll(page, 160, 600);
        await say(page, 'open');
        await page.getByTestId('currency-select').hover();
        await pause(page, 2500);
        await say(page, 'pick');
        await pickCurrency(page, 'Canadian dollar (CAD)', 3500);
        await page.goto('/');
        await expect(page.getByText('Collection Value').first()).toBeVisible({ timeout: 30000 });
        await say(page, 'home');
        await pause(page, 3500);
        await scroll(page, 380, 1200);
        await say(page, 'buckets');
        await scroll(page, 380, 3000);
      },
      { account: 'USD' },
    );
  });

  test('04 a card page', async ({ browser }) => {
    await record(
      browser,
      'c04-card',
      async (page) => {
        await page.goto(CARD);
        await expect(page.getByTestId('store-price-note')).toBeVisible({ timeout: 30000 });
        if (!(await page.getByTestId('tcgplayer-prices-detail').isVisible().catch(() => false))) {
          await tap(page.getByTestId('tcgplayer-prices-header'), 1200);
        }
        await say(page, 'table');
        await page.getByTestId('tcgplayer-prices-detail').hover();
        await pause(page, 4000);
        await say(page, 'buttons');
        await page.getByTestId('store-price-note').scrollIntoViewIfNeeded();
        await page.getByTestId('store-price-note').hover();
        await pause(page, 4000);
        await say(page, 'more');
        await scroll(page, 400, 2500);
      },
      { account: 'EUR' },
    );
  });

  test('05 the pages that show money', async ({ browser }) => {
    await record(
      browser,
      'c05-pages',
      async (page) => {
        await page.goto(`/collections/${LOCAL_TEST_USER_ID}`);
        await expect(page.getByText(/€/).first()).toBeVisible({ timeout: 40000 });
        await say(page, 'collection');
        await pause(page, 2000);
        await scroll(page, 450, 3000);
        await page.goto(ALPHA);
        await cardsShown(page);
        await tap(page.getByTestId('view-mode-toggle-table').first(), 1200);
        await say(page, 'table');
        await scroll(page, 300, 2500);
        await page.goto('/goals');
        await expect(page.getByText(/€/).first()).toBeVisible({ timeout: 40000 });
        await say(page, 'goals');
        await pause(page, 2500);
        await page.goto('/lists');
        await expect(page.getByTestId('create-list-button')).toBeVisible({ timeout: 30000 });
        await say(page, 'lists');
        await pause(page, 3500);
      },
      { account: 'EUR' },
    );
  });

  test('06 a price filter in euros', async ({ browser }) => {
    await record(
      browser,
      'c06-filter',
      async (page) => {
        await page.goto(ALPHA);
        await cardsShown(page);
        await say(page, 'open');
        await pause(page, 2500);
        await tap(page.getByRole('button', { name: 'Add Stat Filters' }), 1200);
        await say(page, 'type');
        await tap(page.getByRole('combobox').filter({ hasText: 'Mana Value' }), 1000);
        await tap(page.getByRole('option', { name: 'Price (Market)' }), 1200);
        await type(page.getByPlaceholder('0.00'), '500', 1500);
        await say(page, 'note');
        await page.getByTestId('price-amounts-note').hover();
        await pause(page, 3000);
        await say(page, 'results');
        await page.mouse.move(880, 400, { steps: 20 });
        await scroll(page, 420, 3500);
        await scroll(page, -420, 2500);
      },
      { device: 'EUR' },
    );
  });

  test('07 a goal with a price rule in euros', async ({ browser, request }) => {
    await deleteGoalsNamed(request, GOAL_NAME);
    try {
      await record(
        browser,
        'c07-goal',
        async (page) => {
          await page.goto('/goals/create');
          await expect(page.getByLabel('Goal Name')).toBeVisible({ timeout: 30000 });
          await say(page, 'open');
          await type(page.getByLabel('Goal Name'), GOAL_NAME, 900);
          await tap(page.getByRole('button', { name: 'Add Stat Filters' }), 1200);
          await say(page, 'rule');
          await tap(page.getByRole('combobox').filter({ hasText: 'Mana Value' }), 1000);
          await tap(page.getByRole('option', { name: 'Market Price' }), 1200);
          await tap(page.getByRole('combobox').filter({ hasText: /^=$/ }), 900)
            .then(() => tap(page.getByRole('option', { name: '<=', exact: true }), 900))
            .catch(() => page.keyboard.press('Escape'));
          await type(page.getByPlaceholder('0.00'), '5', 1500);
          await page.getByTestId('price-amounts-note').hover();
          await pause(page, 2500);
          await say(page, 'save');
          await tap(page.getByRole('button', { name: 'Create Goal' }), 1500);
          await expect(page.getByText('Goal created', { exact: true })).toBeVisible({ timeout: 90000 });
          await pause(page, 1500);
          await page.goto('/goals');
          await expect(page.getByText(GOAL_NAME).first()).toBeVisible({ timeout: 30000 });
          await page.getByText(GOAL_NAME).first().scrollIntoViewIfNeeded();
          await say(page, 'list');
          await page.getByText(GOAL_NAME).first().hover();
          await pause(page, 4500);
        },
        { account: 'EUR' },
      );
    } finally {
      await deleteGoalsNamed(request, GOAL_NAME);
    }
  });

  test('08 a currency with no rate', async ({ browser }) => {
    await record(
      browser,
      'c08-no-rate',
      async (page) => {
        await page.goto(ALPHA);
        await cardsShown(page);
        await say(page, 'open');
        await scroll(page, 420, 3000);
        await scroll(page, -420, 900);
        await openGear(page);
        await say(page, 'note');
        await page.getByTestId('currency-note').hover();
        await pause(page, 5000);
      },
      { device: 'JPY', rates: { EUR: 0.9343, CAD: 1.4422 } },
    );
  });

  test('09 on a phone: the picker and a card', async ({ browser }) => {
    await record(
      browser,
      'c09-phone-picker',
      async (page) => {
        await page.goto(ALPHA);
        await cardsShown(page);
        await say(page, 'open');
        await scroll(page, 500, 1800);
        await scroll(page, -500, 900);
        await openGear(page);
        await say(page, 'pick');
        await pickCurrency(page, 'Euro (EUR)', 2600);
        await closePanel(page);
        await say(page, 'cards');
        await scroll(page, 520, 3000);
        await page.goto(CARD);
        await expect(page.getByTestId('store-price-note')).toBeVisible({ timeout: 30000 });
        await say(page, 'card');
        await page.getByTestId('tcgplayer-prices-header').scrollIntoViewIfNeeded();
        if (!(await page.getByTestId('tcgplayer-prices-detail').isVisible().catch(() => false))) {
          await tap(page.getByTestId('tcgplayer-prices-header'), 800);
        }
        await pause(page, 2500);
        await page.getByTestId('store-price-note').scrollIntoViewIfNeeded();
        await pause(page, 3000);
      },
      { viewport: PHONE },
    );
  });

  test('10 on a phone: the account page and a filter', async ({ browser }) => {
    await record(
      browser,
      'c10-phone-account',
      async (page) => {
        await page.goto('/account');
        await expect(page.getByRole('heading', { name: 'Account Settings' })).toBeVisible({ timeout: 30000 });
        await page.getByTestId('currency-select').scrollIntoViewIfNeeded();
        await scroll(page, 120, 800);
        await say(page, 'open');
        await pause(page, 1500);
        await say(page, 'pick');
        await pickCurrency(page, 'British pound (GBP)', 3000);
        await page.goto('/');
        await expect(page.getByText('Collection Value').first()).toBeVisible({ timeout: 30000 });
        await say(page, 'home');
        await pause(page, 2000);
        await scroll(page, 500, 2500);
        await page.goto(`${ALPHA}?stats=market%3Dgte500%2CpriceCurrency%3DGBP`);
        await cardsShown(page);
        await say(page, 'filter');
        await scroll(page, 450, 3500);
      },
      { viewport: PHONE, account: 'USD' },
    );
  });
});
