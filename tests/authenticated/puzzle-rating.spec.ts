import { expect, test } from "@playwright/test";
import { EXPECTED_PLAYER_HEADER } from "../../lib/auth/playerBinding";
import { SESSION_COOKIE } from "../../lib/auth/session";
import { dailyImportedPuzzle } from "../../lib/puzzles/importedCatalog";
import { INITIAL_PUZZLE_RATING } from "../../lib/puzzles/rating";
import type { PuzzleAttemptResult, PuzzleHub } from "../../lib/puzzles/types";

test("daily and practice share one puzzle Elo result per account, even when solved concurrently", async ({ request }) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const registration = await request.post("/api/auth/register", {
    headers: { "x-gostone-community-rules": "2026-10-30" },
    data: {
      username: `puzzle_${suffix}`, email: `puzzle_${suffix}@example.test`, password: crypto.randomUUID(),
      startingStrength: "unspecified", knownRank: null, boardPlacement: "direct",
    },
  });
  expect(registration.status()).toBe(201);
  const { user } = await registration.json();
  const session = registration.headers()["set-cookie"]?.split(";")[0];
  if (!session?.startsWith(`${SESSION_COOKIE}=`)) throw new Error("Missing session cookie from local registration.");
  const headers = { [EXPECTED_PLAYER_HEADER]: user.playerKey, Cookie: session };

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
