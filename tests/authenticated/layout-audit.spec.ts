import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { GAME_ID, installHarness, USER } from "../shared/boardDesignHarness";
import { installLearningFixture } from "../shared/betaFixHarness";
import { contrast } from "../shared/gameReadabilityHarness";

// Server-rendered account pages need a real isolated PostgreSQL session;
// browser API fixtures alone cannot authorize their server-side page guard.
for (const theme of ["light", "dark"]) test(`authenticated website layout audit (${theme})`, async ({ context, page }, info) => {
  test.setTimeout(90000);
  const identity = crypto.randomUUID().replaceAll("-", "");
  const registered = await context.request.post("/api/auth/register", { headers: { "x-gostone-community-rules": "2026-10-30" }, data: {
    username: `audit_${identity.slice(0, 10)}`, email: `${identity}@example.test`, password: crypto.randomUUID(),
    startingStrength: "unspecified", knownRank: null, boardPlacement: "direct",
  } });
  expect(registered.status()).toBe(201);
  await installHarness(page);
  await installLearningFixture(page);
  const recentGames = Array.from({ length: 10 }, (_, index) => ({
    gameId: `${GAME_ID.slice(0, -1)}${index}`, boardSize: 9, timeControl: "blitz", opponentName: `Player ${index}`,
    result: index % 2 ? "loss" : "win", gameResult: "B+R", rated: true, ratingChange: index % 2 ? -9 : 20,
    ratingBefore: 900, ratingAfter: 920, moveCount: 42, finishedAt: new Date().toISOString(),
  }));
  await page.route("**/api/profile", route => route.fulfill({ json: {
    ok: true, rating: { rating: 473, highestRating: 990, ratedGameCount: 46, ratingChange30Days: 113 },
    preferences: { displayPreference: "both" }, recentGames, history: [], tournamentWins: 2, playerPuzzleRating: 1510,
  } }));
  await page.route("**/api/friends", route => route.fulfill({ json: { ok: true, actor: USER.playerKey,
    dashboard: { friends: [], requests: [], invites: [] } } }));
  await page.addInitScript(value => localStorage.setItem("gostone.theme.v1", value), theme);
  await mkdir(".cache/visual-audit", { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/de");
  await expect(page.locator(".home-puzzle-rating")).toHaveText("1510 20. Kyu");
  for (const route of ["profile", "profile/settings", "friends", "learn", "learn/ai", "review"]) {
    await page.goto(`/de/${route}`);
    await expect(page).toHaveURL(new RegExp(`/de/${route}$`));
    await expect(page.locator("main h1").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route).toBe(true);
    if (route === "profile") {
      const results = page.locator(".profile-metrics .recent-form");
      await expect(results.locator(".result-dot")).toHaveCount(recentGames.length);
      expect(await results.evaluate(element => {
        const label = element.previousElementSibling!.getBoundingClientRect();
        const dots = element.getBoundingClientRect();
        const card = element.closest("article")!.getBoundingClientRect();
        return dots.top >= label.bottom && dots.right <= card.right - 8;
      })).toBe(true);
    }
    if (route === "learn") {
      await expect(page.locator(".learn-route-node").first()).toBeVisible();
      expect(await page.locator(".learn-route-node, .learn-route-node__copy").evaluateAll(elements => elements.filter(element => {
        const box = element.getBoundingClientRect();
        return box.left < -1 || box.right > innerWidth + 1;
      }).length)).toBe(0);
      if (info.project.use.hasTouch) await page.setViewportSize({ width: 320, height: 640 });
      await page.locator(".learn-next-dock__button").click();
      const board = page.getByRole("grid");
      const next = page.getByRole("button", { name: "Weiter", exact: true });
      await expect(board).toBeInViewport({ ratio: 1 });
      await expect(next).toBeInViewport({ ratio: 1 });
      const boardBox = (await board.boundingBox())!;
      const nextBox = (await next.boundingBox())!;
      const navigation = page.locator(info.project.use.hasTouch ? ".mobile-nav" : ".sidebar");
      const navigationBox = (await navigation.boundingBox())!;
      expect(boardBox.y).toBeGreaterThanOrEqual(navigationBox.y + navigationBox.height);
      expect(boardBox.y + boardBox.height <= nextBox.y || boardBox.x + boardBox.width <= nextBox.x).toBe(true);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await page.screenshot({ path: `.cache/visual-audit/audit-web-lesson-${theme}-${info.project.name}.png`, animations: "disabled" });
      await expect(next).toBeDisabled();
      await board.getByRole("gridcell", { name: /A5$/ }).click();
      await expect(next).toBeEnabled();
      await expect(next).toBeInViewport({ ratio: 1 });
      await next.click();
      await expect(page.locator(".learn-player")).toHaveAttribute("data-step-id", "not-enough");
      await page.getByRole("button", { name: "Lernpfad", exact: true }).click();
      await page.setViewportSize(info.project.use.viewport!);
    }
    if (route === "learn/ai") {
      for (const selector of [".training-time-selector button.is-selected", ".training-setting .size-selector button.is-selected"]) {
        expect(await contrast(page.locator(selector))).toBeGreaterThanOrEqual(4.5);
      }
      for (const note of await page.locator(".training-setting > small, .training-privacy-note, .training-model-note").all()) {
        expect(await contrast(note, page.locator(".training-setup-card"))).toBeGreaterThanOrEqual(4.5);
      }
    }
    await page.screenshot({ path: `.cache/visual-audit/audit-web-${route.replaceAll("/", "-")}-${theme}-${info.project.name}.png`, fullPage: true, animations: "disabled" });
  }
  expect(errors).toEqual([]);
});
