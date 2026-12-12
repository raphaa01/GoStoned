import { randomBytes } from "node:crypto";
import { query } from "@/lib/db";
import { GameServiceError } from "@/lib/game/gameServiceError";
import { sendFriendRequest } from "./friendService";

export async function issueFriendQr(accountId: string) {
  const result = await query<{ token: string; expires_at: Date }>(
    `INSERT INTO friend_qr_codes (account_id, token, expires_at)
     VALUES ($1, $2, statement_timestamp() + INTERVAL '30 minutes')
     ON CONFLICT (account_id) DO UPDATE SET
       token = CASE WHEN friend_qr_codes.expires_at <= statement_timestamp() + INTERVAL '5 minutes'
         THEN EXCLUDED.token ELSE friend_qr_codes.token END,
       expires_at = CASE WHEN friend_qr_codes.expires_at <= statement_timestamp() + INTERVAL '5 minutes'
         THEN EXCLUDED.expires_at ELSE friend_qr_codes.expires_at END
     RETURNING token, expires_at`,
    [accountId, randomBytes(16).toString("base64url")],
  );
  const { token, expires_at } = result.rows[0];
  return { token, expiresAt: expires_at.toISOString() };
}

export async function redeemFriendQr(actorId: string, token: string) {
  const result = await query<{ account_id: string }>(
    `SELECT account_id FROM friend_qr_codes WHERE token = $1 AND expires_at > statement_timestamp()`,
    [token],
  );
  if (!result.rows[0]) {
    throw new GameServiceError("This QR code has expired. Ask the player to show a new one.", 404, "friend_qr_expired");
  }
  return sendFriendRequest(actorId, result.rows[0].account_id);
}
