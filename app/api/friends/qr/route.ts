import { type NextRequest } from "next/server";
import { noStoreJson } from "@/lib/api/responses";
import { assertAuthMutationRequest } from "@/lib/auth/credentialRequest";
import { assertExpectedPlayer } from "@/lib/auth/playerBindingServer";
import { consumeEphemeralIpPolicyRateLimit, consumePolicyRateLimit, RATE_LIMIT_POLICIES } from "@/lib/auth/rateLimit";
import { requireRequestUser } from "@/lib/auth/requestAuth";
import { friendQrPath } from "@/lib/friends/qrLink";
import { issueFriendQr, redeemFriendQr } from "@/lib/friends/qrService";
import { exactFields, friendRequestError, readFriendJson } from "@/lib/friends/request";
import { friendRouteError } from "@/lib/friends/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    assertAuthMutationRequest(request, { requireJson: true });
    if (request.nextUrl.search !== "") throw friendRequestError();
    consumeEphemeralIpPolicyRateLimit(request, RATE_LIMIT_POLICIES.protectedIdentityLookup);
    const user = await requireRequestUser(request);
    assertExpectedPlayer(request, user.playerKey);
    await consumePolicyRateLimit(request, RATE_LIMIT_POLICIES.friendsMutation, user.playerKey);
    const body = await readFriendJson(request);
    if (Object.keys(body).length === 0) {
      return noStoreJson({ ok: true, ...await issueFriendQr(user.id) });
    }
    exactFields(body, ["token"]);
    if (typeof body.token !== "string" || !friendQrPath(body.token)) throw friendRequestError();
    const friendshipId = await redeemFriendQr(user.id, body.token);
    return noStoreJson({ ok: true, friendshipId }, { status: 201 });
  } catch (error) {
    return friendRouteError(error);
  }
}
