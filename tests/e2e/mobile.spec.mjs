import { test, expect } from '@playwright/test';

// First-run welcome screen covers the whole page until "Let's start" is tapped, so dismiss it like a real user would.
async function dismissWelcome(page) {
  const go = page.locator('#wGo');
  await go.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  if (await go.isVisible()) await go.click();
  await expect(page.locator('#welcome')).toBeHidden();
}

// Phone-size checks. Screenshots are saved to test-results/ and uploaded by CI so the real mobile layout can be reviewed.
test.describe('phone layout', () => {
  test.skip(({ viewport }) => !viewport || viewport.width > 500, 'phone sizes only');

  test('speak screen: screenshot, mic button reachable, no sideways scroll', async ({ page }, info) => {
    await page.goto('/');
    await dismissWelcome(page);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/mobile-speak-${info.project.name}.png`, fullPage: false });
    const mic = page.locator('#micBtn');
    await expect(mic).toBeVisible();
    const box = await mic.boundingBox();
    const vh = page.viewportSize().height;
    expect(box.y + box.height).toBeLessThanOrEqual(vh + 1);   // not pushed below the screen
    expect(box.width).toBeGreaterThanOrEqual(44);             // tap target
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  for (const tab of ['drills', 'progress']) {
    test(`${tab} screen screenshot`, async ({ page }, info) => {
      await page.goto('/');
      await dismissWelcome(page);
      await page.locator(`#tabs button[data-tab="${tab}"]`).click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `test-results/mobile-${tab}-${info.project.name}.png`, fullPage: false });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
});
