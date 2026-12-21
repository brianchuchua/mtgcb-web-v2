import { test } from '@playwright/test';
import path from 'path';

// A look at an existing shared gift list in this dev database (token below), to see how a
// visitor is told which finish is wanted. Only meaningful on Brian's local data.
const SHOTS_DIR = path.join(process.cwd(), 'test-results', 'manual-screenshots');
const URL = process.env.GIFT_FINISH_URL || '/lists/shared/ddb0f48ef115c616642efe628aa981fe7cec6a5ba0d8d8d8b42e4864e0f26350';

test('how a shared gift list shows the finish wanted', async ({ page }) => {
  for (const [name, width] of [['desktop', 1280], ['phone', 390]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(URL);
    await page.getByTestId('list-entry-row').first().waitFor({ timeout: 20000 });
    await page.screenshot({ path: path.join(SHOTS_DIR, `gift-finish-${name}.png`), fullPage: true });
    // What the row no longer says is behind its info button.
    const detail = page.getByTestId('list-entry-detail').first();
    if (await detail.count()) {
      await detail.click();
      await page.getByTestId('list-entry-detail-popover').waitFor();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOTS_DIR, `gift-finish-${name}-detail.png`) });
      await page.keyboard.press('Escape');
    }
  }
  const rows = await page.getByTestId('list-entry-row').allInnerTexts();
  console.log(JSON.stringify({ label: 'gift-finish', rows: rows.map((row) => row.replace(/\s+/g, ' ')) }));
});
