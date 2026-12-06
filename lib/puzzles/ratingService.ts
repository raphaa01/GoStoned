import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { INITIAL_PUZZLE_RATING, puzzleRatingChange } from "./rating";

export function puzzleRatingUser(playerKey: string): string | null {
  return /^user:([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.exec(playerKey)?.[1] ?? null;
}

export async function readPlayerPuzzleRating(userId: string): Promise<number> {
  const result = await query<{ rating: number }>("SELECT rating FROM player_puzzle_ratings WHERE user_id = $1", [userId]);
  return result.rows[0]?.rating ?? INITIAL_PUZZLE_RATING;
}

export async function recordPuzzleRating(
  client: PoolClient, userId: string, puzzleId: string, initialDifficulty: number, solved: boolean,
) {
  await client.query("INSERT INTO player_puzzle_ratings (user_id, rating) VALUES ($1, $2) ON CONFLICT DO NOTHING", [userId, INITIAL_PUZZLE_RATING]);
  await client.query("INSERT INTO puzzle_ratings (puzzle_id, rating) VALUES ($1, $2) ON CONFLICT DO NOTHING", [puzzleId, initialDifficulty]);
  // Every rating transaction locks the player before the puzzle.
  const player = await client.query<{ rating: number }>("SELECT rating FROM player_puzzle_ratings WHERE user_id = $1 FOR UPDATE", [userId]);
  const puzzle = await client.query<{ rating: number; rated_count: number }>("SELECT rating, rated_count FROM puzzle_ratings WHERE puzzle_id = $1 FOR UPDATE", [puzzleId]);
  const result = await client.query("INSERT INTO puzzle_rating_results (user_id, puzzle_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [userId, puzzleId]);
  const current = player.rows[0].rating;
  const difficulty = puzzle.rows[0].rating;
  if (!result.rowCount) return { playerPuzzleRating: current, puzzleRating: difficulty };

  const change = puzzleRatingChange(current, difficulty, puzzle.rows[0].rated_count, solved);
  const playerPuzzleRating = current + change;
  const puzzleRating = difficulty - change;
  await client.query("UPDATE player_puzzle_ratings SET rating = $2 WHERE user_id = $1", [userId, playerPuzzleRating]);
  await client.query("UPDATE puzzle_ratings SET rating = $2, rated_count = rated_count + 1 WHERE puzzle_id = $1", [puzzleId, puzzleRating]);
  return { playerPuzzleRating, puzzleRating };
}
