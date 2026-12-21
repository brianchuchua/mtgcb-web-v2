import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { createTestList, deleteTestLists } from '../../utils/lists';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E Manual set box ';

// The set box beside "Search for a card to add", on a list that adds exact printings.
test.describe('User story: I add cards from one set to a list', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test.afterAll(async ({ request }) => {
    await deleteTestLists(request, MARKER);
  });

  test('the add row with a set chosen', async ({ page, request }) => {
    const list = await createTestList(request, `${MARKER}Exact`);
    const any = await createTestList(request, `${MARKER}Any`, { printingDefault: 'any' });
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-add-set-input').waitFor();
    await page.screenshot({ path: shot('add-set-box-01-row') });
    await page.getByTestId('list-add-set-input').click();
    await page.getByTestId('list-add-set-option').first().waitFor();
    await page.screenshot({ path: shot('add-set-box-01b-sets-opened') });
    await page.getByTestId('list-add-set-expand').first().click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: shot('add-set-box-01d-set-expanded') });
    await page.getByTestId('list-add-set-expand').first().click();
    await page.getByTestId('list-add-set-more').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: shot('add-set-box-01e-show-more') });
    await page.getByTestId('list-add-set-more').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('add-set-box-01f-after-show-more') });
    await page.getByTestId('list-add-set-input').fill('duskmourn');
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('add-set-box-01c-sets-family') });
    await page.getByTestId('list-add-set-input').fill('Unstable');
    await page.getByRole('option').filter({ hasText: 'Unstable (' }).first().click();
    await page.getByTestId('list-add-input').click();
    await page.getByTestId('list-add-option').first().waitFor();
    await page.screenshot({ path: shot('add-set-box-02-set-listed') });
    await page.getByTestId('list-add-input').fill('forest');
    await page.getByTestId('list-add-option').first().waitFor();
    await page.screenshot({ path: shot('add-set-box-03-forest-in-set') });
    const options = await page.getByTestId('list-add-option').count();
    await page.setViewportSize({ width: 1000, height: 720 });
    await page.keyboard.press('Escape');
    await page.screenshot({ path: shot('add-set-box-04-narrow-window') });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: shot('add-set-box-05-phone') });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/lists/${any.id}`);
    await page.getByTestId('list-add-input').waitFor();
    await page.screenshot({ path: shot('add-set-box-06-any-printing') });
    console.log(JSON.stringify({ label: 'add-set-box', forestOptions: options }));
  });
});
