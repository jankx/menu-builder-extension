import { test, expect } from '@playwright/test';

test.describe('Nghề Sách Xưa mega menu', () => {
  test('renders mega menu and opens submenu on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const menu = page.locator('[data-poly-menu]').first();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: /Danh mục sách/i })).toBeVisible();

    await menu.getByRole('button', { name: /Danh mục sách/i }).hover();
    await expect(menu.locator('.poly-submenu--mega.is-open, .poly-submenu--mega:visible').first()).toBeVisible();
    await expect(menu.getByText('Sách Quý Mùa Thu')).toBeVisible();
  });

  test('mobile toggle opens compact navigation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const menu = page.locator('[data-poly-menu]').first();
    await expect(menu).toBeVisible();
    const toggle = menu.locator('[data-action="toggle-compact"]');
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(menu.locator('[data-compact-surface].is-open, .poly-compact-surface.is-open')).toBeVisible();
    await expect(menu.getByText('Danh mục sách')).toBeVisible();
  });
});
