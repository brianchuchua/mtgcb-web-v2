import { test } from '@playwright/test';
import path from 'path';
import { authenticateAsLocalTestUser, getLocalTestJwt } from '../../utils/auth';
import { createTestList, deleteTestLists } from '../../utils/lists';

const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const shot = (name: string) => path.join(SHOTS_DIR, `${name}.png`);
const MARKER = 'E2E Manual paste choices ';

// Pasted lines whose set code does not settle on one printing: the picker in Paste a List.
// "Abolish (PCY)" relies on the local data filing two sets under PCY.
test.describe('User story: I paste a list from another tool and its set codes do not match', () => {
  test.beforeEach(async ({ context }) => {
    test.skip(!getLocalTestJwt(), 'E2E_TEST_JWT_1337 not set');
    await authenticateAsLocalTestUser(context);
  });

  test.afterAll(async ({ request }) => {
    await deleteTestLists(request, MARKER);
  });

  test('lines to pick a printing for', async ({ page, request }) => {
    const reactErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /hooks|hook order/i.test(msg.text())) reactErrors.push(msg.text());
    });
    const list = await createTestList(request, `${MARKER}Pick`);
    await page.goto(`/lists/${list.id}`);
    await page.getByTestId('list-paste-button').click();
    const dialog = page.getByTestId('paste-list-dialog');
    await dialog
      .getByTestId('paste-list-text')
      .fill(['4 Lightning Bolt', '1 Abolish (PCY)', '2 Serra Angel (ZZZZ) 12 *F*', '1 Forest (XYZ)', '3 Zzyzx Not A Card'].join('\n'));
    await page.screenshot({ path: shot('paste-choices-01-typed') });
    await dialog.getByTestId('paste-list-submit').click();
    await dialog.getByTestId('paste-choice').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: shot('paste-choices-02-to-pick') });

    const forest = dialog.locator('[data-testid="paste-choice"][data-label="Forest (XYZ)"]');
    await forest.getByRole('combobox').click();
    await page.locator('[data-testid^="paste-choice-option-"]').nth(3).waitFor();
    await page.screenshot({ path: shot('paste-choices-03-forest-open') });
    await forest.getByRole('combobox').fill('unstable');
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('paste-choices-04-forest-typed') });

    console.log(
      JSON.stringify({
        label: 'paste-choices',
        choices: await dialog.getByTestId('paste-choice').evaluateAll((rows) =>
          rows.map((row) => ({
            label: row.getAttribute('data-label'),
            reason: row.querySelector('[data-testid="paste-choice-reason"]')?.textContent,
            picked: (row.querySelector('input') as HTMLInputElement | null)?.value,
          })),
        ),
        leftover: await dialog.getByTestId('paste-list-leftover').innerText(),
        box: await dialog.getByTestId('paste-list-text').inputValue(),
        count: await dialog.getByTestId('paste-list-count').innerText(),
        options: await page.locator('[data-testid^="paste-choice-option-"]').count(),
        reactErrors,
      }),
    );
  });
});
