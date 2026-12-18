import { expect, test, type Page } from "@playwright/test";
import { gameFor, installHarness, USER, GAME_ID, assertNoOverflow } from "../shared/boardDesignHarness";
import { installLearningFixture } from "../shared/betaFixHarness";

async function installCompactFixture(page: Page, puzzleGate?: Promise<void>) {
  await installHarness(page);
  await installLearningFixture(page);
  const requests = { profile: 0, stats: 0, puzzles: 0, attempts: 0 };
  const recentGames = Array.from({ length: 10 }, (_, index) => ({
    gameId: `${GAME_ID.slice(0, -1)}${index}`, boardSize: 9, timeControl: "blitz", opponentName: index ? `Player ${index}` : "AutumnGoban3",
    result: index % 2 ? "loss" : "win", gameResult: "B+R", rated: true, ratingChange: index % 2 ? -9 : 20,
    ratingBefore: 900, ratingAfter: 920, moveCount: 42, finishedAt: new Date().toISOString(),
  }));
  await page.route("**/api/profile", async (route) => {
    requests.profile++;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true,
      rating: { rating: 473, highestRating: 990, ratedGameCount: 46, ratingChange30Days: 113 }, preferences: { displayPreference: "both" }, recentGames,
      playerPuzzleRating: 1510, tournamentWins: 2,
      history: Array.from({ length: 16 }, (_, index) => ({ id: String(index), ratingBefore: 1000 - index * 30, ratingAfter: 990 - index * 30, result: "loss", recordedAt: new Date(Date.now() - (16 - index) * 86400000).toISOString() })),
    }) });
  });
  await page.route("**/api/stats", async (route) => {
    requests.stats++;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, observedAt: new Date().toISOString(),
      leaderboard: [{ position: 1, playerName: "AutumnGoban3", games: 24, wins: 15, rating: 1642, ratingDeviation: 58 }],
    }) });
  });
  await page.route("**/api/friends", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, dashboard: { friends: [], requests: [], invites: [] } }) }));
  await page.route("**/api/matchmaking", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, actor: USER.playerKey, matchmaking: { status: "idle" } }) }));
  await page.route("**/api/puzzles**", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/attempt")) {
      requests.attempts++;
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, actor: USER.playerKey, attempt: {
        puzzleId: GAME_ID, outcome: "continue", solved: false, attemptCount: 1, firstAttemptCorrect: true,
        variationProgress: [{ x: 2, y: 2, color: "black", move: "C7" }], variationRevision: 1, solution: null, displayLine: [],
      } }) });
    }
    requests.puzzles++;
    await puzzleGate;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, actor: USER.playerKey, status: "ready", mode: "daily", expectedPerCategory: 1,
      categoryCounts: {}, playerPuzzleRating: 1510, puzzles: [{ id: GAME_ID, kind: "daily", category: null, dailyDate: new Date().toISOString().slice(0, 10), boardSize: 9, toPlay: "black",
        board: Array.from({ length: 9 }, () => Array(9).fill(null)), difficulty: "beginner", attemptCount: requests.attempts,
        publishedAt: new Date().toISOString(), solved: false, firstAttemptCorrect: null, variationProgress: requests.attempts ? [{ x: 2, y: 2, color: "black", move: "C7" }] : [], variationRevision: requests.attempts, solution: null,
      }],
    }) });
  });
  return requests;
}

test("the puzzle rating is visible and the recent results sit below their profile label", async ({ page }) => {
  await installCompactFixture(page);
  await page.goto("/");
  await expect(page.locator(".home-puzzle-rating")).toContainText("1510");
  await page.getByRole("link", { name: "Puzzles", exact: true }).click();
  await expect(page.getByText("1510 · 20 kyu", { exact: true })).toBeVisible();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/profile");
    const form = page.locator(".profile-metrics .recent-form");
    await expect(form.locator(".result-dot")).toHaveCount(10);
    const clearance = await form.evaluate(element => {
      const label = element.previousElementSibling!.getBoundingClientRect();
      const dots = element.getBoundingClientRect();
      const card = element.closest("article")!.getBoundingClientRect();
      return Math.min(dots.top - label.bottom, card.right - dots.right);
    });
    expect(clearance).toBeGreaterThanOrEqual(4);
  }
});

test("Home prefetch and an immediate puzzle tab click share the same slow request", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const requests = await installCompactFixture(page, gate);
  await page.goto("/");
  await expect.poll(() => requests.puzzles).toBe(1);
  await page.locator(".mobile-tab-bar").getByRole("link", { name: "Puzzles", exact: true }).click();
  expect(requests.puzzles).toBe(1);
  release();
  await expect(page.locator(".go-board")).toBeVisible();
  expect(requests.puzzles).toBe(1);
});

test("retry stays disabled through a correct move and resets after a mistake", async ({ page }) => {
  await installCompactFixture(page);
  let restarted = false;
  await page.route(`**/api/puzzles/${GAME_ID}/attempt`, async (route) => {
    const move = route.request().postDataJSON();
    if (move.revision === 0) return route.fallback();
    restarted = move.action === "restart";
    const progress = [{ x: 2, y: 2, color: "black", move: "C7" }];
    await route.fulfill({ json: { ok: true, actor: USER.playerKey, attempt: {
      puzzleId: GAME_ID, outcome: restarted ? "continue" : "retry", solved: false, attemptCount: move.revision + 1,
      firstAttemptCorrect: false, variationProgress: restarted ? [] : progress,
      variationRevision: move.revision + 1, solution: null,
      displayLine: restarted ? [] : [...progress, { x: move.x, y: move.y, color: "black", move: "D7" }],
      displayLineIsComplete: true,
    } } });
  });
  await page.goto("/puzzles");
  await expect(page.locator(".mobile-splash")).toHaveAttribute("aria-hidden", "true");
  const retry = page.getByRole("button", { name: "Try again", exact: true });
  const next = page.getByRole("button", { name: "Next problem", exact: true });
  await expect(retry).toBeDisabled();
  await page.locator(".intersection").nth(20).click();
  await expect(page.locator(".stone--black")).toHaveCount(1);
  await expect(retry).toBeDisabled();
  await page.locator(".intersection").nth(21).click();
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect.poll(() => restarted).toBe(true);
  await expect(retry).toBeDisabled();
  await expect(next).toBeInViewport({ ratio: 1 });
  await next.click();
  await expect(page.getByRole("tab", { name: "More problems" })).toHaveAttribute("aria-selected", "true");
});

test("an expired puzzle paints its snapshot while a slow network refresh is pending", async ({ page }) => {
  await page.clock.install();
  await installCompactFixture(page);
  await page.goto("/puzzles");
  await expect(page.locator(".go-board")).toBeVisible();
  await page.locator(".mobile-tab-bar").getByRole("link", { name: "Home", exact: true }).click();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let refreshing = false;
  await page.route("**/api/puzzles?mode=daily", async route => { refreshing = true; await gate; await route.fallback(); });
  await page.clock.fastForward(61_000);
  await page.clock.runFor(200);
  await expect.poll(() => refreshing).toBe(true);
  await page.locator(".mobile-tab-bar").getByRole("link", { name: "Puzzles", exact: true }).click();
  await expect(page.locator(".go-board")).toBeVisible();
  release();
});

test("returning to daily puzzle, leaderboard, review and profile reuses reads; moves invalidate puzzle progress", async ({ page }) => {
  const requests = await installCompactFixture(page);
  await page.goto("/");
  await expect(page.getByText("AutumnGoban3", { exact: true })).toBeVisible();
  await expect(page.locator(".home-shortcuts .home-shortcut")).toHaveCount(2);
  await expect(page.locator("main a[href*='/puzzles']")).toHaveCount(0);
  // Both destinations are warm before the first tab click, not just on return.
  await expect.poll(() => requests.puzzles).toBe(1);
  await expect.poll(() => requests.stats).toBe(1);
  const tabs = page.locator(".mobile-tab-bar");
  await tabs.getByRole("link", { name: "Puzzles", exact: true }).click();
  await expect(page.locator(".go-board")).toBeVisible();
  await tabs.getByRole("link", { name: "Home", exact: true }).click();
  await tabs.getByRole("link", { name: "Puzzles", exact: true }).click();
  await expect(page.locator(".go-board")).toBeVisible();
  expect(requests.puzzles).toBe(1);
  await page.locator(".intersection").nth(20).click();
  await expect.poll(() => requests.attempts).toBe(1);
  await tabs.getByRole("link", { name: "Home", exact: true }).click();
  await tabs.getByRole("link", { name: "Puzzles", exact: true }).click();
  await expect(page.locator(".stone--black")).toHaveCount(1);
  expect(requests.puzzles).toBe(2);
  for (let visit = 0; visit < 2; visit++) {
    await tabs.getByRole("link", { name: "Leaderboard", exact: true }).click();
    await expect(page.locator(".leaderboard-player-name")).toHaveText("AutumnGoban3");
    await tabs.getByRole("link", { name: "Review", exact: true }).click();
    await expect(page.getByText("AutumnGoban3", { exact: true })).toBeVisible();
  }
  await tabs.getByRole("link", { name: "Home", exact: true }).click();
  await page.locator(".mobile-profile-button").click();
  await expect(page.locator(".profile-rating-band")).toBeVisible();
  expect(requests.profile).toBe(1);
  expect(requests.stats).toBe(1);
});

test("solved daily puzzle leads straight to practice within the phone viewport", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile-390-touch", "This layout check uses the phone tab bar.");
  await page.setViewportSize({ width: 320, height: 640 });
  await installCompactFixture(page);
  const move = { x: 2, y: 2, color: "black", move: "C7" };
  const daily = {
    id: GAME_ID, kind: "daily", collectionOrder: 37, rankKyu: 28, boardSize: 9,
    toPlay: "black", board: Array.from({ length: 9 }, () => Array(9).fill(null)),
    goalLabel: { en: "Make two eyes" }, difficulty: "beginner", attemptCount: 1, solved: true,
    firstAttemptCorrect: true, variationProgress: [], variationRevision: 1,
    solution: { ...move, line: [move], explanation: { en: "Goal reached." } },
  };
  const hub = { ok: true, actor: USER.playerKey, status: "ready", dailyCycleLength: 61 };
  await page.route("**/api/puzzles?mode=daily", (route) => route.fulfill({ json: { ...hub, mode: "daily", puzzles: [daily] } }));
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/puzzles?mode=practice", async (route) => {
    await gate;
    const practice = { ...daily, kind: "practice", solved: false, solution: null, attemptCount: 0, variationRevision: 0 };
    await route.fulfill({ json: { ...hub, mode: "practice", puzzles: [practice, { ...practice, id: "practice-2", toPlay: "white" }] } });
  });

  await page.goto("/puzzles");
  await expect(page.locator(".mobile-splash")).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByText("Black to play", { exact: true })).toBeVisible();
  await expect(page.getByText("Problem 37 of 61", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Correct.", { exact: true })).toBeVisible();
  await expect(page.getByText("Solved on the first try", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Goal reached.", { exact: true })).toHaveCount(0);
  const next = page.getByRole("button", { name: "Next problem" });
  const nextBox = (await next.boundingBox())!;
  const tabsBox = (await page.locator(".mobile-tab-bar").boundingBox())!;
  expect(nextBox.y + nextBox.height).toBeLessThanOrEqual(tabsBox.y);

  try {
    await next.click();
    await expect(page.getByRole("tab", { name: "More problems" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('.go-board, [class*="loadingBoard"]')).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.locator(".go-board")).toBeVisible();
  const nextProblem = page.getByRole("button", { name: "Next problem" });
  await expect(nextProblem).toBeInViewport({ ratio: 1 });
  await nextProblem.click();
  await expect(page.getByText("White to play", { exact: true })).toBeVisible();
});

test("matchmaking and live game actions fit on a short phone", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile-390-touch", "This check exercises the phone layout.");
  await page.setViewportSize({ width: 320, height: 640 });
  const state = await installHarness(page);
  let waiting = false;
  await page.route("**/api/matchmaking", (route) => {
    const method = route.request().method();
    if (method === "POST") waiting = true;
    if (method === "DELETE") waiting = false;
    return route.fulfill({ json: {
      ok: true, actor: USER.playerKey,
      matchmaking: waiting ? { status: "waiting", boardSize: 9, timeControl: "blitz" } : { status: "idle" },
    } });
  });
  await page.goto("/play");
  await expect(page.locator(".mobile-splash")).toHaveAttribute("aria-hidden", "true");
  await page.locator("html").evaluate((root) => {
    root.style.setProperty("--mobile-safe-top", "24px");
    root.style.setProperty("--mobile-safe-bottom", "12px");
  });
  const find = page.getByRole("button", { name: "Find an opponent" });
  await expect(find).toBeInViewport({ ratio: 1 });
  const localPlay = (await page.getByRole("link", { name: "Play on one device" }).boundingBox())!;
  const tabs = (await page.locator(".mobile-tab-bar").boundingBox())!;
  expect(localPlay.y + localPlay.height).toBeLessThanOrEqual(tabs.y);
  await find.click();
  await expect(page.getByText("Finding an opponent…", { exact: true })).toBeVisible();
  await expect(page.getByText("9×9 · Blitz", { exact: true })).toBeVisible();
  await expect(page.locator(".time-selector")).toBeHidden();
  const cancel = page.getByRole("button", { name: "Cancel search" });
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await cancel.click();
  await expect(find).toBeEnabled();

  state.game = gameFor(13, "matchmaking");
  await page.goto(`/game/${GAME_ID}`);
  await expect(page.getByRole("button", { name: "Pass", exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Resign", exact: true })).toBeInViewport({ ratio: 1 });
  const board = page.locator(".go-board");
  expect(await board.evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
});

for (const viewport of [{ width: 320, height: 740 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 1366 }, { width: 1366, height: 1024 }]) {
  test(`all app destinations fit ${viewport.width}×${viewport.height} in light and dark`, async ({ page }, info) => {
    test.skip(info.project.name !== "mobile-390-touch", "One touch-device sweep covers phone and tablet orientations.");
    test.setTimeout(90000);
    await page.setViewportSize(viewport);
    await installCompactFixture(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const theme of ["light", "dark"]) {
      await page.addInitScript((value) => localStorage.setItem("gostone.mobile.theme.v1", value), theme);
      for (const route of ["/", "/play", "/puzzles", "/learn", "/review", "/leaderboard", "/profile", "/profile/settings", "/friends"]) {
        await page.goto(route);
        await expect(page.locator(".mobile-splash")).toHaveAttribute("aria-hidden", "true");
        await assertNoOverflow(page);
        const outside = await page.locator("main :is(h1,h2,.profile-metrics article,.play-board-preview,.time-selector,.leaderboard-table)").evaluateAll((elements) => elements.filter((element) => {
          const box = element.getBoundingClientRect();
          return box.width && (box.x < -1 || box.right > innerWidth + 1);
        }).map((element) => element.className));
        expect(outside, route).toEqual([]);
        if (route === "/play") {
          const pace = page.locator(".play-pace-column");
          const clearance = await pace.evaluate((card) => {
            const title = card.querySelector("h1")!;
            const text = document.createRange();
            text.selectNodeContents(title);
            const frame = card.getBoundingClientRect();
            const heading = text.getBoundingClientRect();
            return Math.min(heading.left - frame.left, frame.right - heading.right, heading.top - frame.top);
          });
          expect(clearance).toBeGreaterThanOrEqual(8);
          const board = (await page.locator(".play-board-preview").boundingBox())!;
          const time = (await page.locator(".time-selector").boundingBox())!;
          expect(board.x + board.width <= time.x || board.y + board.height <= time.y, "board and time selector must not overlap").toBe(true);
          if (viewport.width >= 760) expect(board.width).toBeGreaterThan(300);
        }
        if (route === "/") {
          await expect(page.getByText("Find the strongest move on the board.")).toHaveCount(0);
          const actions = (await page.locator(".home-shortcuts").boundingBox())!;
          expect(actions.height).toBeLessThan(210);
        }
        await page.screenshot({ path: `.cache/compact-${route.replaceAll("/", "") || "home"}-${theme}-${viewport.width}.png` });
      }
    }
    expect(errors).toEqual([]);
  });
}
