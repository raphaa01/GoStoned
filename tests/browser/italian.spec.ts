import { expect, test } from "@playwright/test";
import { installHarness } from "../shared/boardDesignHarness";

test("Italian website selection saves the locale and preserves the current route", async ({ page, context }) => {
  await installHarness(page);
  await page.route("**/api/locale", route => route.continue());
  await page.goto("/privacy?source=language#appearance");
  await expect(page.locator(".sidebar-account-loading")).toHaveCount(0);
  await expect(page.locator(".web-navigation")).toHaveAttribute("data-layout", /^(wide|overflow|compact)$/);
  const menu = page.getByRole("button", { name: "Open menu", exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.locator(".language-menu-trigger:visible").click();
  const saved = page.waitForResponse(response => response.url().endsWith("/api/locale") && response.request().method() === "POST");
  await page.getByRole("menuitemradio", { name: "Italiano", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page).toHaveURL(/\/it\/privacy\?source=language#appearance$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByRole("heading", { name: "Informativa sulla privacy", exact: true })).toBeVisible();
  expect((await context.cookies()).find(cookie => cookie.name === "gostone_locale")?.value).toBe("it");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Informativa sulla privacy", exact: true })).toBeVisible();
});

test("Italian public pages use Italian metadata and fit the viewport", async ({ page }) => {
  await installHarness(page);
  await page.goto("/it");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByRole("link", { name: "Inizia una partita", exact: true })).toBeVisible();
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "it_IT");
  await page.goto("/it/privacy");
  await expect(page.getByRole("heading", { name: "Informativa sulla privacy", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
