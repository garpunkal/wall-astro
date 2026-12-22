import { expect, test } from '@playwright/test';

test.describe('API endpoints & security', () => {
  test('GET /api/sources returns active sources', async ({ request }) => {
    const res = await request.get('/api/sources');
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { sources: Array<{ id: string; name: string }> };
    const ids = body.sources.map((s) => s.id);
    expect(ids).toEqual(['wallhaven', 'pixabay', 'konachan', 'openverse']);
  });

  test('GET /api/thumb blocks missing and disallowed URLs (SSRF guard)', async ({ request }) => {
    const missing = await request.get('/api/thumb');
    expect(missing.status()).toBe(400);

    const blocked = await request.get('/api/thumb?url=https://example.com/evil.jpg');
    expect(blocked.status()).toBe(400);

    const local = await request.get('/api/thumb?url=http://127.0.0.1:4321/api/sources');
    expect(local.status()).toBe(400);
  });

  test('GET /api/download blocks missing and disallowed URLs (SSRF guard)', async ({ request }) => {
    const missing = await request.get('/api/download');
    expect(missing.status()).toBe(400);

    const blocked = await request.get('/api/download?url=https://wallpapers.com/test.jpg');
    expect(blocked.status()).toBe(400);
  });
});

test.describe('Pages & UI', () => {
  test('Home page renders credits, Cloudflare analytics (no GTM), and purity slider clamped to 25-100', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/WallAstro/i);

    // GTM removed, Cloudflare Web Analytics active
    await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0);
    await expect(
      page.locator('script[src="https://static.cloudflareinsights.com/beacon.min.js"]'),
    ).toHaveCount(1);

    // Footer source credits
    const footer = page.locator('footer');
    await expect(footer.getByRole('link', { name: 'Wallhaven' })).toHaveAttribute(
      'href',
      'https://wallhaven.cc',
    );
    await expect(footer.getByRole('link', { name: 'Pixabay' })).toHaveAttribute(
      'href',
      'https://pixabay.com',
    );

    // Purity slider has no 0% NSFW option and defaults to 25% Flex SFW
    const puritySlider = page.locator('#purity-slider');
    await expect(puritySlider).toHaveAttribute('min', '25');
    await expect(puritySlider).toHaveAttribute('max', '100');
    await expect(puritySlider).toHaveValue('25');
    await expect(page.locator('#purity-readout')).toHaveText('25% Flex');
    await expect(page.locator('#purity-readout')).not.toContainText('NSFW');

    // Default sources: Wallhaven active, Pixabay inactive
    await expect(page.locator('[data-source-chip="wallhaven"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-source-chip="pixabay"]')).toHaveAttribute('aria-pressed', 'false');
  });

  test('Query parameter ?purity=0 is clamped to 25% Flex SFW', async ({ page }) => {
    await page.goto('/?purity=0');

    const puritySlider = page.locator('#purity-slider');
    await expect(puritySlider).toHaveValue('25');
    await expect(page.locator('#purity-readout')).toHaveText('25% Flex');
  });

  test('Collections page renders cleanly', async ({ page }) => {
    const response = await page.goto('/collections');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('Color picker popover opens above the wallpaper grid', async ({ page }) => {
    await page.goto('/');

    const toggle = page.locator('#color-picker-toggle');
    await toggle.click();

    const popover = page.locator('#color-picker-popover');
    await expect(popover).toBeVisible();

    const isOnTop = await popover.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const topEl = document.elementFromPoint(rect.left + rect.width / 2, rect.top + 16);
      return Boolean(topEl && el.contains(topEl));
    });
    expect(isOnTop).toBe(true);
  });

  test('Author query parameter displays active author chip and can be cleared', async ({ page }) => {
    await page.goto('/?sources=wallhaven&author=testauthor');

    const chip = page.locator('#active-author-chip');
    await expect(chip).toBeVisible();
    await expect(page.locator('#active-author-name')).toHaveText('testauthor');

    await page.locator('#clear-author-btn').click();
    await expect(chip).toBeHidden();
    await expect(page).not.toHaveURL(/author=/);
  });

  test('Removed providers are not accepted as valid source detail routes', async ({ page }) => {
    const response = await page.goto('/wallpaper/wallpaperscom/123');
    expect(response?.status()).toBe(404);
  });
});
