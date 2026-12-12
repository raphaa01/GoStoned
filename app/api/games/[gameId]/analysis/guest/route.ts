import { type NextRequest } from "next/server";
import { claimGuestReview, getReviewGame, selectGuestReview } from "@/lib/analysis/guestReviewAccess";
import { noStoreJson } from "@/lib/api/responses";
import { getGuestSessionIdentity, GUEST_SESSION_COOKIE } from "@/lib/auth/guestSession";
import { assertExpectedPlayer } from "@/lib/auth/playerBindingServer";
import { consumeEphemeralIpPolicyRateLimit, consumeEphemeralPolicyRateLimit, RATE_LIMIT_POLICIES } from "@/lib/auth/rateLimit";
import { getRequestUser, requireRequestUser } from "@/lib/auth/requestAuth";
import { assertEmptyGameMutationBody, assertGameMutationMetadata, gameMutationRouteError } from "@/lib/game/gameMutationRequest";
import { GameServiceError } from "@/lib/game/gameServiceError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ gameId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { gameId } = await params;
    assertGameMutationMetadata(request, gameId, "none");
    consumeEphemeralIpPolicyRateLimit(request, RATE_LIMIT_POLICIES.protectedIdentityLookup);
    const user = await requireRequestUser(request);
    assertExpectedPlayer(request, user.playerKey);
    consumeEphemeralPolicyRateLimit(request, RATE_LIMIT_POLICIES.analysisRead, user.playerKey);
    return noStoreJson({ ok: true, actor: user.playerKey, game: await getReviewGame(gameId, user.playerKey) });
  } catch (error) {
    return gameMutationRouteError(error);
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  try {
    const { gameId } = await params;
    assertGameMutationMetadata(request, gameId, "none");
    consumeEphemeralIpPolicyRateLimit(request, RATE_LIMIT_POLICIES.protectedIdentityLookup);
    await assertEmptyGameMutationBody(request);
    const user = await getRequestUser(request);
    const guest = await getGuestSessionIdentity(request.cookies.get(GUEST_SESSION_COOKIE)?.value);
    const actor = user?.playerKey ?? guest?.playerKey;
    if (!actor) throw new GameServiceError("Your player session has expired.", 401, "session_expired");
    assertExpectedPlayer(request, actor);
    consumeEphemeralPolicyRateLimit(request, RATE_LIMIT_POLICIES.analysisRead, actor);
    if (user) {
      const claimed = guest ? await claimGuestReview(gameId, guest.playerKey, user.id) : false;
      return noStoreJson({ ok: true, actor, claimed });
    }
    await selectGuestReview(gameId, actor);
    return noStoreJson({ ok: true, actor });
  } catch (error) {
    return gameMutationRouteError(error);
  }
}
