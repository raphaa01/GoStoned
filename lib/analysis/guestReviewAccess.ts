import { query } from "@/lib/db";
import { GameServiceError, getGameState } from "@/lib/game/gameService";

export async function selectGuestReview(gameId: string, guestKey: string): Promise<void> {
  const result = await query(
    `INSERT INTO guest_game_reviews (game_id, guest_key)
     SELECT id, $2 FROM games
      WHERE id = $1 AND status = 'finished' AND $2 IN (black_player_key, white_player_key)
     ON CONFLICT (game_id, guest_key) DO UPDATE SET selected_at = statement_timestamp()
       WHERE guest_game_reviews.account_id IS NULL
     RETURNING game_id`,
    [gameId, guestKey],
  );
  if (!result.rowCount) {
    throw new GameServiceError("This guest game is unavailable for review.", 403, "not_participant");
  }
}

export async function claimGuestReview(gameId: string, guestKey: string, accountId: string): Promise<boolean> {
  const result = await query(
    `UPDATE guest_game_reviews SET account_id = $3
      WHERE game_id = $1 AND guest_key = $2 AND (
        account_id = $3 OR
        (account_id IS NULL AND selected_at > statement_timestamp() - INTERVAL '24 hours')
      ) RETURNING game_id`,
    [gameId, guestKey, accountId],
  );
  return Boolean(result.rowCount);
}

export async function getReviewGame(gameId: string, playerKey: string) {
  try {
    return await getGameState(gameId, playerKey);
  } catch (error) {
    if (!(error instanceof GameServiceError) || error.code !== "not_participant" || !playerKey.startsWith("user:")) {
      throw error;
    }
    const result = await query<{ guest_key: string }>(
      `SELECT guest_key FROM guest_game_reviews WHERE game_id = $1 AND account_id = $2 LIMIT 1`,
      [gameId, playerKey.slice(5)],
    );
    if (!result.rows[0]) throw error;
    const game = await getGameState(gameId, result.rows[0].guest_key);
    if (game.status !== "finished") throw error;
    return game;
  }
}
