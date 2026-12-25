import { type Page, type Route, expect, test } from '@playwright/test';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../utils/auth';

// The currency selector. Rates are mocked so the sums are fixed, and a logged-in test mocks the
// account's currency too: the local test accounts are shared with every other spec, and one of
// them flipping to euros mid-run would break those specs' "$" checks.

const API = 'http://local.mtgcb.com:5000';
const SET_URL = '/browse/sets/limited-edition-alpha';
const CARD_URL = '/browse/cards/animate-wall/5';

const RATES = { EUR: 0.5, JPY: 150, CAD: 1.5, GBP: 0.8 };

const mockRates = (page: Page, rates: Record<string, number> = RATES) =>
  page.route(`${API}/currencies/rates`, (route) =>
    route.fulfill({
      json: { success: true, data: { base: 'USD', rates, rateDate: '2026-12-21', staleCurrencies: [] }, error: null },
    }),
  );

const firstPrice = (page: Page, sign: string) =>
  page.getByText(new RegExp(`^${sign.replace('$', '\\$')}[\\d,]+(\\.\\d\\d)?$`)).first();

// A price as a German browser writes it: "1.234,56 €", with a no-break space before the sign.
const germanPrice = (page: Page, sign: string) =>
  page.getByText(new RegExp(`^[\\d.]+,\\d\\d\\s${sign.replace('$', '\\$')}$`)).first();

const amount = (text: string | null) => Number((text ?? '').replace(/[^\d.]/g, ''));

const pickCurrencyInPanel = async (page: Page, label: string) => {
  await page.getByRole('button', { name: 'Card Display Settings' }).click();
  await page.getByTestId('currency-select').getByRole('combobox').click();
  await page.getByRole('option', { name: label, exact: true }).click();
};

test.describe('Currency, logged out', () => {
  test.beforeEach(async ({ page }) => {
    await mockRates(page);
  });

  test('prices start in US dollars and change with the picker, with no reload', async ({ page }) => {
    await page.goto(SET_URL);
    const dollars = amount(await firstPrice(page, '$').textContent());
    expect(dollars).toBeGreaterThan(0);

    await pickCurrencyInPanel(page, 'Euro (EUR)');

    await expect(page.getByTestId('currency-note')).toHaveText(
      '1 USD = €0.50, exchange rate last updated Dec 21, 2026.',
    );
    await page.keyboard.press('Escape');
    const euros = amount(await firstPrice(page, '€').textContent());
    expect(euros).toBeCloseTo(dollars * 0.5, 1);
  });

  test('the choice is kept in this browser across a reload', async ({ page }) => {
    await page.goto(SET_URL);
    await pickCurrencyInPanel(page, 'Euro (EUR)');
    await page.keyboard.press('Escape');
    await expect(firstPrice(page, '€')).toBeVisible();

    await page.reload();

    await expect(firstPrice(page, '€')).toBeVisible();
    expect(await page.evaluate(() => window.localStorage.getItem('mtgcb-currency'))).toBe('EUR');
  });

  test('yen has no decimals', async ({ page }) => {
    await page.goto(SET_URL);
    await pickCurrencyInPanel(page, 'Japanese yen (JPY)');
    await page.keyboard.press('Escape');

    await expect(page.getByText(/^¥[\d,]+$/).first()).toBeVisible();
    await expect(page.getByText(/^¥[\d,]+\.\d/)).toHaveCount(0);
  });

  test('a currency with no rate stays in US dollars and says so', async ({ page }) => {
    await page.goto(SET_URL);
    await pickCurrencyInPanel(page, 'Turkish lira (TRY)');

    await expect(page.getByTestId('currency-note')).toHaveText(
      'There are no recent exchange rates for TRY right now, so prices are shown in US dollars.',
    );
    await page.keyboard.press('Escape');
    await expect(firstPrice(page, '$')).toBeVisible();
  });

  test('prices stay in US dollars when the rates cannot be read', async ({ page }) => {
    await page.unroute(`${API}/currencies/rates`);
    await page.route(`${API}/currencies/rates`, (route) => route.fulfill({ status: 500, json: {} }));
    await page.addInitScript(() => window.localStorage.setItem('mtgcb-currency', 'EUR'));

    await page.goto(SET_URL);

    await expect(firstPrice(page, '$')).toBeVisible();
  });

  test('a card page converts its price tables and the prices on its buy buttons', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('mtgcb-currency', 'EUR'));
    await page.goto(CARD_URL);

    await expect(page.getByTestId('store-price-note')).toHaveText(
      'Some vendors only charge US dollars. Currency conversions are estimates provided by third-parties and prices may differ in your region.',
    );
    for (const store of [/Buy on Card Kingdom/, /Buy on TCGPlayer/]) {
      const button = page.getByRole('link', { name: store }).first();
      await expect(button).toContainText(/\(€[\d,.]+\)/);
      await expect(button).not.toContainText('$');
      await expect(button).not.toContainText('≈');
    }
    await page.getByTestId('tcgplayer-prices-header').click();
    await expect(page.getByTestId('tcgplayer-prices-detail')).toContainText(/€[\d,.]+/);
    await expect(page.getByTestId('tcgplayer-prices-detail')).not.toContainText('$');
  });

  test('in US dollars a buy button has the store price and there is no note about vendors', async ({ page }) => {
    await page.goto(CARD_URL);

    const button = page.getByRole('link', { name: /Buy on Card Kingdom/ }).first();
    await expect(button).toContainText(/\(\$[\d,.]+\)/);
    await expect(page.getByTestId('store-price-note')).toHaveCount(0);
  });
});

test.describe('Currency, in a German browser', () => {
  test.use({ locale: 'de-DE' });

  test.beforeEach(async ({ page }) => {
    await mockRates(page);
  });

  test('does not ask about a currency and stays in US dollars, written the US way', async ({ page }) => {
    await page.goto(SET_URL);

    await expect(firstPrice(page, '$')).toBeVisible();
    await expect(germanPrice(page, '$')).toHaveCount(0);
    await expect(page.getByText(/Show prices in/)).toHaveCount(0);
    expect(await page.evaluate(() => window.localStorage.getItem('mtgcb-currency'))).toBeNull();
  });

  // The server draws no prices: they arrive from the API after the page is running, when the
  // browser's language is already known. So a reload never shows a price the US way first.
  // This fails if a page starts drawing prices on the server.
  for (const url of [SET_URL, CARD_URL]) {
    test(`a reload of ${url} never draws a price the US way first`, async ({ page }) => {
      await page.addInitScript(() => {
        window.localStorage.setItem('mtgcb-currency', 'EUR');
        const seen: string[] = [];
        (window as unknown as { usStylePrices: string[] }).usStylePrices = seen;
        const usStyle = /(€\d[\d,]*\.\d\d|\$\d[\d,]*\.\d\d)/;
        const check = () => {
          const found = document.body?.innerText.match(usStyle);
          if (found) seen.push(found[0]);
        };
        new MutationObserver(check).observe(document, { childList: true, subtree: true, characterData: true });
        document.addEventListener('DOMContentLoaded', check);
      });
      await page.goto(url);
      await expect(germanPrice(page, '€')).toBeVisible();
      await page.reload();
      await expect(germanPrice(page, '€')).toBeVisible();

      expect(await page.evaluate(() => (window as unknown as { usStylePrices: string[] }).usStylePrices)).toEqual([]);
    });
  }

  test('a picked currency is written the way the browser’s language writes it', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('mtgcb-currency', 'EUR'));
    await page.goto(SET_URL);

    await expect(germanPrice(page, '€')).toBeVisible();
  });
});

test.describe('Currency, on an account', () => {
  let accountCurrency: string;
  let saved: unknown[];

  test.beforeEach(async ({ context, page }) => {
    test.skip(!getLocalTestJwt(), 'Set E2E_TEST_JWT_1337 to run (see tests/utils/auth.ts)');
    await authenticateAsLocalTestUser(context);
    await mockRates(page);
    accountCurrency = 'USD';
    saved = [];

    await page.route(`${API}/auth/me*`, async (route: Route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({ response, json: { ...body, data: { ...body.data, currency: accountCurrency } } });
    });
    await page.route(`${API}/user`, async (route: Route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      const body = route.request().postDataJSON();
      saved.push(body);
      if (body.currency) accountCurrency = body.currency;
      await route.fulfill({ json: { success: true, data: { userId: 1337 }, error: null } });
    });
  });

  // A save, failed or not, makes the app read the account again. A test can end while that read
  // is still in the route above, which Playwright reports as a failure of the test.
  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('the home page converts its values and the limits on its value buckets', async ({ page }) => {
    accountCurrency = 'EUR';
    await page.goto('/');

    // The buckets are cut at 1 and 20 US dollars, and the test rate is 0.5.
    await expect(page.getByText('Money Cards (€10.00+)').first()).toBeVisible();
    await expect(page.getByText('Mid-Range (€0.50-€10.00)').first()).toBeVisible();
    await expect(page.getByText('Bulk Cards (<€0.50)').first()).toBeVisible();
    await expect(page.getByText(/\$\d/)).toHaveCount(0);
  });

  test('in US dollars the home page’s value buckets keep their round limits', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('Money Cards ($20+)').first()).toBeVisible();
    await expect(page.getByText('Mid-Range ($1-19)').first()).toBeVisible();
    await expect(page.getByText('Bulk Cards (<$1)').first()).toBeVisible();
  });

  test('the collection page is in the account’s currency, with no US dollar amount left on it', async ({ page }) => {
    accountCurrency = 'EUR';
    await page.goto('/collections/1337');

    await expect(page.getByText(/€\d/).first()).toBeVisible();
    await expect(page.getByText(/\$\d/)).toHaveCount(0);
  });

  test('the account page saves the currency to the account', async ({ page }) => {
    await page.goto('/account');
    const select = page.getByTestId('currency-select').getByRole('combobox');
    await expect(select).toHaveText('US dollar (USD)');

    await select.click();
    await page.getByRole('option', { name: 'Canadian dollar (CAD)', exact: true }).click();

    await expect(select).toHaveText('Canadian dollar (CAD)');
    await expect(page.getByTestId('currency-note')).toHaveText(
      '1 USD = CA$1.50, exchange rate last updated Dec 21, 2026.',
    );
    expect(saved).toEqual([{ currency: 'CAD' }]);

    await page.reload();
    await expect(page.getByTestId('currency-select').getByRole('combobox')).toHaveText('Canadian dollar (CAD)');
  });

  test('the account’s currency wins over what the browser remembered', async ({ page }) => {
    accountCurrency = 'GBP';
    await page.addInitScript(() => window.localStorage.setItem('mtgcb-currency', 'EUR'));

    await page.goto(SET_URL);

    await expect(firstPrice(page, '£')).toBeVisible();
    await expect(firstPrice(page, '€')).toHaveCount(0);
    expect(saved).toEqual([]);
  });

  test('a failed save puts the old currency back and says so', async ({ page }) => {
    await page.unroute(`${API}/user`);
    await page.route(`${API}/user`, (route) =>
      route.request().method() === 'PUT' ? route.fulfill({ status: 500, json: {} }) : route.continue(),
    );
    await page.goto('/account');
    const select = page.getByTestId('currency-select').getByRole('combobox');

    await select.click();
    await page.getByRole('option', { name: 'Euro (EUR)', exact: true }).click();

    await expect(page.getByText('Could not save your currency. Please try again later.')).toBeVisible();
    await expect(select).toHaveText('US dollar (USD)');
  });
});
