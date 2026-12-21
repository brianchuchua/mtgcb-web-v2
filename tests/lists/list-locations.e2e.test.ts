import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { LOCAL_TEST_USER_ID, authenticateAsLocalTestUser, getLocalTestJwt, resetCollectionEntry } from '../utils/auth';
import { addTestCard, createTestList, deleteTestLists, getTestList } from '../utils/lists';

// Lists and locations on the same card, with a real location (the add-to-list tests stand in
// for locations with a mock). Card 1250 is in Revised Edition and no other list test uses it.
const MARKER = 'locations ';
const API = 'http://local.mtgcb.com:5000';
const CARD = 1250;
const LOCATION_NAME = 'E2E Lists Interop Binder';
const NEW_LOCATION_NAME = 'E2E Lists Interop New Box';
const FIRST_LOCATION_NAME = 'E2E Lists Interop First Box';
const MASS_LOCATION_NAME = 'E2E Lists Interop Mass Box';
// Owned, in no location, and used by no other test: for the table's "Add to location" chip.
const LOOSE_CARD = 1251;

const headers = () => ({ 'content-type': 'application/json', cookie: `MTGCB_AuthToken=${getLocalTestJwt()}` });
const api = async (request: APIRequestContext, method: 'get' | 'post' | 'delete', path: string, data?: unknown) => {
  const response = await request[method](`${API}${path}`, { headers: headers(), ...(data ? { data } : {}) });
  return response.json();
};

const deleteTestLocations = async (request: APIRequestContext) => {
  const body = await api(request, 'get', '/locations?limit=500');
  const locations: Array<{ id: number; name: string }> = body.data?.locations ?? body.data ?? [];
  for (const location of locations.filter((entry) => [LOCATION_NAME, NEW_LOCATION_NAME, FIRST_LOCATION_NAME, MASS_LOCATION_NAME].includes(entry.name))) {
    await api(request, 'delete', `/locations/${location.id}`);
  }
};

const cardLocations = async (request: APIRequestContext) =>
  ((await api(request, 'get', `/collection/cards/${CARD}/locations`)).data?.locations ?? []) as Array<{
    locationId: number;
    quantityReg: number;
    quantityFoil: number;
  }>;

const row = (page: Page) => page.locator(`[data-testid="list-entry-row"][data-card-id="${CARD}"]`);
const tile = (page: Page) =>
  page.getByTestId('card-item').filter({ has: page.locator(`img[src*="/normal/${CARD}.jpg"]`) });

test.describe('Lists and locations on one card', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ viewport: { width: 1280, height: 900 } });

  let cardName = '';
  let locationId = 0;

  test.beforeAll(async ({ request }) => {
    if (!getLocalTestJwt()) return;
    await deleteTestLocations(request);
    const found = await request.post(`${API}/cards/search`, {
      data: { id: { OR: [String(CARD)] }, limit: 1, select: ['name'] },
    });
    cardName = (await found.json()).data.cards[0].name;
    await resetCollectionEntry(request, CARD, { quantityReg: 3 });
    const created = await api(request, 'post', '/locations', { name: LOCATION_NAME });
    locationId = created.data.id;
    const put = await api(request, 'post', '/collection/locations', { cardId: CARD, locationId, quantityReg: 2 });
    expect(put.success).toBe(true);
  });
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });
  test.afterAll(async ({ request }) => {
    if (!getLocalTestJwt()) return;
    await deleteTestLists(request, MARKER);
    await deleteTestLocations(request);
    await resetCollectionEntry(request, CARD);
    await resetCollectionEntry(request, LOOSE_CARD);
  });

  test('a card in a location and on a list shows both on its tile, and "Add to..." offers both', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Both`);
    await addTestCard(request, list.id, CARD, { quantityReg: 1 });
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=${encodeURIComponent(cardName)}&includeSets=8`);
    await expect(tile(page)).toBeVisible({ timeout: 30000 });

    await expect(tile(page)).toContainText(LOCATION_NAME);
    // A location's pill has the pin, as a list's pill has the list icon.
    const locationPill = tile(page).getByTestId('location-pill').filter({ hasText: LOCATION_NAME });
    await expect(locationPill.locator('svg[data-testid="LocationOnIcon"]')).toBeVisible();
    await expect(tile(page).getByTestId('list-pill')).toContainText(`${MARKER}Both`);

    await tile(page).getByTestId('add-to-chip').click();
    const menu = page.getByTestId('add-to-menu');
    await expect(menu.getByRole('menuitem')).toHaveCount(2);
    await expect(page.getByTestId('add-to-location')).not.toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
  });

  test('"New location" in Add Card to Location makes one and selects it', async ({ page }) => {
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=${encodeURIComponent(cardName)}&includeSets=8`);
    await expect(tile(page)).toBeVisible({ timeout: 30000 });
    await tile(page).getByTestId('add-to-chip').click();
    await page.getByTestId('add-to-location').click();

    const dialog = page.getByRole('dialog').filter({ hasText: 'Add Card to Location' });
    await dialog.getByTestId('add-location-select').getByRole('combobox').click();
    await page.getByTestId('add-location-new').click();

    const create = page.getByRole('dialog').filter({ hasText: 'New Location' });
    await expect(create.getByTestId('new-location-name')).toHaveAttribute('maxlength', '255');
    await expect(create.getByTestId('new-location-submit')).toBeDisabled();
    await create.getByTestId('new-location-name').fill(NEW_LOCATION_NAME);
    await create.getByTestId('new-location-submit').click();
    await expect(create).toHaveCount(0);

    // Back in the first dialog with the new location chosen; Add puts the card in it.
    await expect(dialog.getByTestId('add-location-select')).toContainText(NEW_LOCATION_NAME);
    await dialog.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(tile(page).getByTestId('location-pill').filter({ hasText: NEW_LOCATION_NAME })).toBeVisible();
  });

  // The test user has locations (this file makes one), so "none yet" is what the page is told
  // until it creates one. The create itself is real, and so is everything after it.
  test('someone with no locations makes their first one from "Add to..."', async ({ page, request }) => {
    let created = false;
    await page.route(`${API}/locations/hierarchy*`, async (route) => {
      if (created) return route.continue();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) });
    });
    page.on('response', (response) => {
      if (response.request().method() === 'POST' && /\/locations$/.test(new URL(response.url()).pathname) && response.ok()) created = true;
    });

    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=${encodeURIComponent(cardName)}&includeSets=8`);
    await expect(tile(page)).toBeVisible({ timeout: 30000 });
    await tile(page).getByTestId('add-to-chip').click();
    await expect(page.getByTestId('add-to-menu').getByRole('menuitem')).toHaveCount(2);
    await page.getByTestId('add-to-location').click();

    const dialog = page.getByRole('dialog').filter({ hasText: 'Add Card to Location' });
    await expect(dialog).toContainText('You have no locations yet.');
    await expect(dialog.getByTestId('add-location-select')).toHaveCount(0);
    await dialog.getByTestId('add-location-create').click();

    // Nothing to nest it under yet, so the dialog asks for a name only.
    const create = page.getByRole('dialog').filter({ hasText: 'New Location' });
    await expect(create.getByTestId('new-location-parent')).toHaveCount(0);
    await create.getByTestId('new-location-name').fill(FIRST_LOCATION_NAME);
    await create.getByTestId('new-location-name').press('Enter');
    await expect(create).toHaveCount(0);
    await expect(page.getByText(`Created ${FIRST_LOCATION_NAME}`)).toBeVisible();

    // The first dialog now has the dropdown, on the new location, and Add puts the card in it.
    await expect(dialog.getByTestId('add-location-select')).toContainText(FIRST_LOCATION_NAME);
    await expect(dialog).not.toContainText('You have no locations yet.');
    await dialog.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(tile(page).getByTestId('location-pill').filter({ hasText: FIRST_LOCATION_NAME })).toBeVisible();

    const made = ((await api(request, 'get', '/locations?limit=500')).data?.locations ?? []) as Array<{ id: number; name: string }>;
    const first = made.find((entry) => entry.name === FIRST_LOCATION_NAME);
    expect(first).toBeTruthy();
    expect((await cardLocations(request)).some((entry) => entry.locationId === first!.id)).toBe(true);
  });

  // Mirrors the Lists column: on your own collection the Locations column, its chip and the mass
  // action are there before any location is made.
  test('with no locations the table still has the Locations column and its chip', async ({ page, request }) => {
    await resetCollectionEntry(request, LOOSE_CARD, { quantityReg: 1 });
    const found = await request.post(`${API}/cards/search`, {
      data: { id: { OR: [String(LOOSE_CARD)] }, limit: 1, select: ['name'] },
    });
    const looseName = (await found.json()).data.cards[0].name as string;
    await page.route(`${API}/locations/hierarchy*`, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) }),
    );
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=${encodeURIComponent(looseName)}&includeSets=8`);
    await expect(page.getByTestId('card-item').first()).toBeVisible({ timeout: 30000 });
    await page.getByTestId('view-mode-toggle-table').first().click();

    const tableRow = page.locator('tbody tr').filter({ hasText: looseName }).first();
    await expect(tableRow).toBeVisible();
    const headers = (await page.locator('thead th').allInnerTexts()).map((text) => text.trim());
    expect(headers).toContain('Locations');
    expect(headers).toContain('Lists');

    await tableRow.getByText('Add to location', { exact: true }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: 'Add Card to Location' });
    await expect(dialog).toContainText('You have no locations yet.');
    await expect(dialog.getByTestId('add-location-create')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // The mass action is offered too.
    await page.getByTestId('collection-more-actions').first().click();
    await expect(page.getByRole('menuitem', { name: 'Locations' })).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('the mass location panel can make a location and comes back with it chosen', async ({ page, request }) => {
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=${encodeURIComponent(cardName)}&includeSets=8`);
    await expect(tile(page)).toBeVisible({ timeout: 30000 });
    await page.getByTestId('collection-more-actions').first().click();
    await page.getByRole('menuitem', { name: 'Locations' }).click();

    const panel = page.getByTestId('mass-update-location-panel');
    await panel.getByTestId('mass-update-location-select').getByRole('combobox').click();
    await page.getByTestId('mass-update-location-new').click();
    const create = page.getByRole('dialog').filter({ hasText: 'New Location' });
    await create.getByTestId('new-location-name').fill(MASS_LOCATION_NAME);
    await create.getByTestId('new-location-submit').click();
    await expect(create).toHaveCount(0);

    await expect(panel.getByTestId('mass-update-location-select')).toContainText(MASS_LOCATION_NAME);
    await expect(panel).toContainText(`to "${MASS_LOCATION_NAME}"`);
    await expect(panel.getByRole('button', { name: 'Apply' })).toBeEnabled();
    await panel.getByRole('button', { name: 'Cancel' }).click();

    const made = ((await api(request, 'get', '/locations?limit=500')).data?.locations ?? []) as Array<{ name: string }>;
    expect(made.some((entry) => entry.name === MASS_LOCATION_NAME)).toBe(true);
  });

  test('the collection filtered to the location still shows the list the card is on', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Filtered`);
    await addTestCard(request, list.id, CARD, { quantityReg: 1 });
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&locationId=${locationId}`);
    await expect(tile(page)).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('card-item')).toHaveCount(1);
    await expect(tile(page).getByTestId('list-pill').first()).toBeVisible();
  });

  // The collection's own boxes do not lower a location when the count drops below it, on any
  // page (found 2026-12-18, not a lists matter). This only checks the list page saves the count.
  test('lowering the collection from a list page saves the new count', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Lower`, { tracking: 'collection' });
    await addTestCard(request, list.id, CARD, { quantityReg: 4 });
    await page.goto(`/lists/${list.id}`);
    await expect(row(page).getByTestId('list-entry-owned')).toHaveText('3', { timeout: 20000 });

    await row(page).getByTestId('list-entry-owned').click();
    const box = page.getByTestId('list-owned-popover').getByTestId('editable-card-quantity-regular');
    await expect(box).toHaveValue('3');
    await box.fill('1');
    await box.blur();
    await expect(row(page).getByTestId('list-entry-owned')).toHaveText('1', { timeout: 15000 });

    const entry = (await getTestList(request, list.id)).entries[0];
    const inLocation = (await cardLocations(request)).find((entry) => entry.locationId === locationId);
    console.log(JSON.stringify({ label: 'location-after-lowering', owned: entry.ownedReg ?? entry.haveReg, inLocation }));
    expect(entry.haveReg ?? entry.ownedReg).toBe(1);
  });

  test('deleting the location leaves the card on its lists', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Kept`);
    await addTestCard(request, list.id, CARD, { quantityReg: 2 });
    await deleteTestLocations(request);
    expect((await getTestList(request, list.id)).entries).toHaveLength(1);

    await page.goto(`/lists/${list.id}`);
    await expect(row(page)).toBeVisible({ timeout: 20000 });
    await page.goto(`/collections/${LOCAL_TEST_USER_ID}?contentType=cards&name=${encodeURIComponent(cardName)}&includeSets=8`);
    await expect(tile(page)).toBeVisible({ timeout: 30000 });
    await expect(tile(page)).not.toContainText(LOCATION_NAME);
    await expect(tile(page).getByTestId('list-pill').first()).toBeVisible();
  });
});
