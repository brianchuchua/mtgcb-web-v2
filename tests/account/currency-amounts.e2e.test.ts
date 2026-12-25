import { type Page, type Route, expect, test } from '@playwright/test';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';

// Price amounts someone types: search price filters and a goal's price rules. They keep the
// currency they were typed in, and the API turns them into US dollars.
//
// The searches here go to the real local API with the rates stored locally (seed them with
// mtgcb-api-v3/docs/currency-selector/local-seed-rates.sql). Only the rate shown is mocked, so
// the sums are fixed. Goal writes are mocked: no goal of user 1337 is touched.

const API = 'http://local.mtgcb.com:5000';
const SET_URL = '/browse/sets/limited-edition-alpha';
const EUR_PER_USD = 0.5;

const mockShownRates = (page: Page) =>
  page.route(`${API}/currencies/rates`, (route) =>
    route.fulfill({
      json: {
        success: true,
        data: { base: 'USD', rates: { EUR: EUR_PER_USD, JPY: 150 }, rateDate: '2026-12-21', staleCurrencies: [] },
        error: null,
      },
    }),
  );

const useDeviceCurrency = (page: Page, currency: string) =>
  page.addInitScript((code) => window.localStorage.setItem('mtgcb-currency', code), currency);

const searchBodies = (page: Page): Record<string, any>[] => {
  const bodies: Record<string, any>[] = [];
  page.on('request', (request) => {
    if (request.url() === `${API}/cards/search` && request.method() === 'POST') {
      bodies.push(request.postDataJSON());
    }
  });
  return bodies;
};

const lastPriceSearch = (bodies: Record<string, any>[]) => [...bodies].reverse().find((body) => body.market);

const addMarketPriceFilter = async (page: Page, amount: string) => {
  await page.getByRole('button', { name: 'Add Stat Filters' }).click();
  await page.getByRole('combobox').filter({ hasText: 'Mana Value' }).click();
  await page.getByRole('option', { name: 'Price (Market)' }).click();
  await page.getByPlaceholder('0.00').fill(amount);
};

const note = (page: Page) => page.getByTestId('price-amounts-note');

test.describe('Price filters in another currency', () => {
  test.beforeEach(async ({ page }) => {
    await mockShownRates(page);
  });

  test('an amount typed while prices are in euros is a euro amount', async ({ page }) => {
    await useDeviceCurrency(page, 'EUR');
    const bodies = searchBodies(page);
    await page.goto(SET_URL);

    await addMarketPriceFilter(page, '500');

    await expect(note(page)).toHaveText('Price amounts are in EUR.');
    await expect(page).toHaveURL(/stats=market%3Dgte500%2CpriceCurrency%3DEUR/);
    await expect.poll(() => lastPriceSearch(bodies)?.priceCurrency).toBe('EUR');
    expect(lastPriceSearch(bodies)?.market).toEqual({ AND: ['>=500'] });
    await expect(page.getByText(/^Showing 1-\d+ of \d+ cards$/)).toBeVisible();
  });

  test('a link with no currency is still a US dollar amount for someone seeing euros', async ({ page }) => {
    await useDeviceCurrency(page, 'EUR');
    const bodies = searchBodies(page);

    await page.goto(`${SET_URL}?stats=market%3Dgte500`);

    await expect(note(page)).toHaveText('Price amounts are in USD.');
    await expect.poll(() => lastPriceSearch(bodies)?.market).toEqual({ AND: ['>=500'] });
    expect(lastPriceSearch(bodies)).not.toHaveProperty('priceCurrency');
    await expect(page.getByText(/^€[\d,]+\.\d\d$/).first()).toBeVisible();
  });

  test('a link in euros is still a euro amount for someone seeing US dollars', async ({ page }) => {
    const bodies = searchBodies(page);

    await page.goto(`${SET_URL}?stats=market%3Dgte500%2CpriceCurrency%3DEUR`);

    await expect(note(page)).toHaveText('Price amounts are in EUR.');
    await expect.poll(() => lastPriceSearch(bodies)?.priceCurrency).toBe('EUR');
    await expect(page.getByText(/^\$[\d,]+\.\d\d$/).first()).toBeVisible();
    await expect(page).toHaveURL(/priceCurrency%3DEUR/);
  });

  test('a euro filter finds fewer cards than the same number in US dollars', async ({ page, request }) => {
    const rates = await (await request.get(`${API}/currencies/rates`)).json();
    test.skip(!rates.data?.rates?.EUR || rates.data.rates.EUR >= 0.99, 'needs a local euro rate under 1');
    const count = async (stats: string) => {
      await page.goto(`${SET_URL}?stats=${encodeURIComponent(stats)}`);
      const text = await page.getByText(/^Showing 1-\d+ of \d+ cards$/).textContent();
      return Number(/of (\d+) cards/.exec(text ?? '')?.[1]);
    };

    const inDollars = await count('market=gte100');
    const inEuros = await count('market=gte100,priceCurrency=EUR');

    expect(inDollars).toBeGreaterThan(0);
    expect(inEuros).toBeLessThan(inDollars);
  });

  test('nothing is said about currency while everything is in US dollars', async ({ page }) => {
    const bodies = searchBodies(page);
    await page.goto(SET_URL);

    await addMarketPriceFilter(page, '500');

    await expect.poll(() => lastPriceSearch(bodies)?.market).toEqual({ AND: ['>=500'] });
    expect(lastPriceSearch(bodies)).not.toHaveProperty('priceCurrency');
    await expect(note(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/priceCurrency/);
  });

  test('a filter that is not a price carries no currency', async ({ page }) => {
    await useDeviceCurrency(page, 'EUR');
    await page.goto(SET_URL);

    await page.getByRole('button', { name: 'Add Stat Filters' }).click();
    await page.getByPlaceholder('0', { exact: true }).or(page.locator('input[type=number]').last()).first().fill('3');

    await expect(page).toHaveURL(/stats=convertedManaCost%3Dgte3/);
    await expect(page).not.toHaveURL(/priceCurrency/);
    await expect(note(page)).toHaveCount(0);
  });
});

test.describe('Goal price rules in another currency', () => {
  const GOAL_ID = 9999;
  const GOAL_PATH = `/goals/${LOCAL_TEST_USER_ID}/${GOAL_ID}`;

  const goal = (conditions: Record<string, unknown>) => ({
    id: GOAL_ID,
    userId: LOCAL_TEST_USER_ID,
    name: 'Pricey cards',
    description: '',
    searchCriteria: { conditions },
    targetQuantityAll: 1,
    targetQuantityReg: null,
    targetQuantityFoil: null,
    onePrintingPerPureName: true,
    flexibleFinishes: false,
    includeSetsOutsideGoal: false,
    isActive: true,
    createdAt: '2026-04-26T00:00:00.000Z',
    updatedAt: '2026-04-26T00:00:00.000Z',
  });

  const json = (route: Route, body: unknown) => route.fulfill({ json: body });

  const mockGoal = async (page: Page, conditions: Record<string, unknown>) => {
    const puts: any[] = [];
    await page.route(
      (url) => url.origin === API && url.pathname === GOAL_PATH,
      (route) => {
        if (route.request().method() === 'PUT') {
          puts.push(route.request().postDataJSON());
          return json(route, { success: true, data: goal(conditions) });
        }
        return json(route, { success: true, data: goal(conditions) });
      },
    );
    await page.route(
      (url) => url.origin === API && url.pathname === `/goals/${LOCAL_TEST_USER_ID}`,
      (route) => json(route, { success: true, data: { goals: [goal(conditions)], totalCount: 1, limit: 500, offset: 0 } }),
    );
    return puts;
  };

  test.beforeEach(async ({ context, page }) => {
    test.skip(!getLocalTestJwt(), 'Set E2E_TEST_JWT_1337 to run (see tests/utils/auth.ts)');
    await authenticateAsLocalTestUser(context);
    await mockShownRates(page);
    // The account sees euros, without the real account being changed.
    await page.route(`${API}/auth/me*`, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({ response, json: { ...body, data: { ...body.data, currency: 'EUR' } } });
    });
  });

  test('a new price rule is saved in the currency prices are shown in', async ({ page }) => {
    let created: any = null;
    await page.route(`${API}/goals`, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      created = route.request().postDataJSON();
      await json(route, { success: true, data: goal(created.searchCriteria.conditions) });
    });
    await page.goto('/goals/create');
    await page.getByLabel('Goal Name').fill('Pricey cards');

    await page.getByRole('button', { name: 'Add Stat Filters' }).click();
    await page.getByRole('combobox').filter({ hasText: 'Mana Value' }).click();
    await page.getByRole('option', { name: 'Market Price' }).click();
    await page.getByPlaceholder('0.00').fill('5');

    await expect(note(page)).toHaveText('Price amounts are in EUR.');
    await page.getByRole('button', { name: 'Create Goal' }).click();

    await expect.poll(() => created?.searchCriteria?.conditions?.priceCurrency).toBe('EUR');
    expect(created.searchCriteria.conditions.market).toEqual({ AND: ['=5'] });
  });

  test('a rule written in US dollars stays in US dollars when someone seeing euros edits the goal', async ({ page }) => {
    const puts = await mockGoal(page, { market: { AND: ['>=5'] } });
    await page.goto(`/goals/edit/${GOAL_ID}`);

    await expect(note(page)).toHaveText('Price amounts are in USD.');
    await page.getByLabel('Goal Name').fill('Pricey cards, renamed');
    await page.getByRole('button', { name: 'Update Goal' }).click();

    await expect.poll(() => puts.length).toBeGreaterThan(0);
    expect(puts[0].searchCriteria.conditions.market).toEqual({ AND: ['>=5'] });
    expect(puts[0].searchCriteria.conditions).not.toHaveProperty('priceCurrency');
  });

  test('a rule written in yen stays in yen, and reads in yen', async ({ page }) => {
    const puts = await mockGoal(page, { market: { AND: ['>=1500'] }, priceCurrency: 'JPY' });
    await page.goto(`/goals/edit/${GOAL_ID}`);

    await expect(note(page)).toHaveText('Price amounts are in JPY.');
    await expect(page.getByText('Market Price >= ¥1500').first()).toBeVisible();
    await page.getByLabel('Goal Name').fill('Pricey cards, renamed');
    await page.getByRole('button', { name: 'Update Goal' }).click();

    await expect.poll(() => puts.length).toBeGreaterThan(0);
    expect(puts[0].searchCriteria.conditions.priceCurrency).toBe('JPY');
  });
});
