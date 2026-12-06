import { expect, test } from "@playwright/test";
import { EXPECTED_PLAYER_HEADER } from "../../lib/auth/playerBinding";
import { registerAccount } from "../../lib/auth/accountService";
import { SESSION_COOKIE } from "../../lib/auth/session";
import { closePool, getPool } from "../../lib/db";
import { getDatabaseUrl, isUnambiguousLocalDatabase } from "../../lib/env";
import { dailyImportedPuzzle } from "../../lib/puzzles/importedCatalog";
import { INITIAL_PUZZLE_RATING } from "../../lib/puzzles/rating";
import type { PuzzleAttemptResult, PuzzleHub } from "../../lib/puzzles/types";
import { assertSmokeDatabaseIdentity } from "../../lib/smokeDatabase";

test("daily and practice share one puzzle Elo result per account, even when solved concurrently", async ({ request, baseURL }) => {
  expect(baseURL && new URL(baseURL).hostname).toBe("127.0.0.1");
  expect(isUnambiguousLocalDatabase(getDatabaseUrl())).toBe(true);
  const suffix = crypto.randomUUID().slice(0, 8);
  // Use the isolated database fixture, leaving the server's IP rate limit
  // available for the registration calls made by the other suites.
  let account: Awaited<ReturnType<typeof registerAccount>>;
  try {
    await assertSmokeDatabaseIdentity(getPool());
    account = await registerAccount(`puzzle_${suffix}`, crypto.randomUUID(),
      `puzzle_${suffix}@example.test`, undefined, "direct", true);
  } finally {
    await closePool();
  }
  const { user, token } = account;
  const headers = { [EXPECTED_PLAYER_HEADER]: user.playerKey, Cookie: `${SESSION_COOKIE}=${token}` };

  async function hub(mode: "daily" | "practice"): Promise<PuzzleHub> {
    const response = await request.get(`/api/puzzles?mode=${mode}`, { headers });
    expect(response.status(), await response.text()).toBe(200);
    return response.json();
  }

  const daily = (await hub("daily")).puzzles[0];
  const source = dailyImportedPuzzle(daily.dailyDate!);
  const practice = await hub("practice");
  expect(practice.playerPuzzleRating).toBe(INITIAL_PUZZLE_RATING);
  expect(practice.puzzles.find(puzzle => puzzle.id === source.id)?.puzzleRating).toBe(daily.puzzleRating);

  async function solve(id: string) {
    let revision = 0;
    let attempt: PuzzleAttemptResult | undefined;
    for (const move of source.paths[0].line.filter(ply => ply.color === source.toPlay)) {
      const response = await request.post(`/api/puzzles/${id}/attempt`, {
        headers,
        data: { x: move.x, y: move.y, revision, ...(move.move === "pass" ? { action: "pass" } : {}) },
      });
      expect(response.status(), await response.text()).toBe(200);
      ({ attempt } = await response.json() as { attempt: PuzzleAttemptResult });
      revision = attempt.variationRevision;
    }
    expect(attempt?.solved).toBe(true);
    return attempt!;
  }

  const [dailyResult, practiceResult] = await Promise.all([solve(daily.id), solve(source.id)]);
  expect(dailyResult.playerPuzzleRating).toBe(practiceResult.playerPuzzleRating);
  expect(dailyResult.puzzleRating).toBe(practiceResult.puzzleRating);
  const gain = dailyResult.playerPuzzleRating! - INITIAL_PUZZLE_RATING;
  expect(gain).toBeGreaterThan(0);
  expect(dailyResult.puzzleRating).toBe(daily.puzzleRating! - gain);
  expect((await hub("daily")).puzzles[0].puzzleRating).toBe(dailyResult.puzzleRating);
  const profile = await request.get("/api/profile", { headers });
  expect(profile.status(), await profile.text()).toBe(200);
  expect((await profile.json()).playerPuzzleRating).toBe(dailyResult.playerPuzzleRating);
});
