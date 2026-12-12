import { expect, test } from "@playwright/test";
import { installHarness } from "../shared/boardDesignHarness";

test("Italian app selection works without the locale API and survives a cold entry", async ({ page }) => {
  await installHarness(page);
  let localeRequests = 0;
  await page.route("**/api/locale", route => { localeRequests += 1; return route.abort(); });
  await page.goto("/profile/settings");
  await page.locator(".language-menu-trigger").click();
  await page.getByRole("menuitemradio", { name: "Italiano", exact: true }).click();
  await expect(page).toHaveURL(/\/it\/profile\/settings$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByRole("heading", { name: "Impostazioni", exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("gostone-mobile-locale"))).toBe("it");
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/it\/learn$/);
  await expect(page.locator('.mobile-tab-bar a[aria-current="page"]')).toHaveText("Impara");
  await page.goto("/");
  await expect(page).toHaveURL(/\/it$/);
  await expect(page.locator('.mobile-tab-bar a[aria-current="page"]')).toHaveText("Inizio");
  expect(localeRequests).toBe(0);
});
