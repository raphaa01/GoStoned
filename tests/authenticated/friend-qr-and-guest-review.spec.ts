import { expect, test, type APIRequestContext } from "@playwright/test";
import { query, closePool } from "../../lib/db";
import { EXPECTED_PLAYER_HEADER } from "../../lib/auth/playerBinding";
import { resignGame, submitMove } from "../../lib/game/gameService";

async function register(request: APIRequestContext) {
  const suffix = crypto.randomUUID().slice(0, 10).replace("-", "");
  const response = await request.post("/api/auth/register", {
    headers: { "x-gostone-community-rules": "2026-10-30" },
    data: {
      username: `check_${suffix}`, email: `${suffix}@example.test`,
      password: crypto.randomUUID(), startingStrength: "unspecified", knownRank: null, boardPlacement: "direct",
    },
  });
  expect(response.status()).toBe(201);
  const user = (await response.json()).user as { id: string; playerKey: string; username: string };
  return { ...user, cookie: response.headers()["set-cookie"].split(";")[0] };
}

test("the rendered Go board sends a request via scanner and via its camera link", async ({ baseURL, browser, page }) => {
  const owner = await register(page.request);
  const receiver = await browser.newContext({ baseURL });
  const secondReceiver = await browser.newContext({ baseURL });
  try {
    const first = await register(receiver.request);
    const second = await register(secondReceiver.request);
    const issue = page.waitForResponse(response => response.url().endsWith("/api/friends/qr") && response.ok());
    await page.goto("/friends");
    await page.getByRole("button", { name: "Show QR code" }).click();
    const { token } = await (await issue).json();
    const board = page.getByRole("img", { name: "Your GoStone friend QR code on a Go board" });
    const image = await board.screenshot({ animations: "disabled" });

    const scanner = await receiver.newPage();
    await scanner.goto("/friends");
    await scanner.getByRole("button", { name: "Scan QR code" }).click();
    await scanner.getByLabel("Scan an image").setInputFiles({ name: "gostone-qr.png", mimeType: "image/png", buffer: image });
    await expect(scanner.getByRole("status").filter({ hasText: "Request sent" })).toBeVisible();

    const cameraLink = await secondReceiver.newPage();
    await cameraLink.goto(`/friends?qr=${token}`);
    await expect(cameraLink).toHaveURL("/friends");
    const dashboard = await page.request.get("/api/friends", { headers: {
      [EXPECTED_PLAYER_HEADER]: owner.playerKey, Cookie: owner.cookie,
    } });
    expect(dashboard.ok()).toBe(true);
    const { dashboard: { requests } } = await dashboard.json();
    expect(requests.map(({ username, direction }: { username: string; direction: string }) => [username, direction]))
      .toEqual(expect.arrayContaining([[first.username, "incoming"], [second.username, "incoming"]]));
  } finally {
    await Promise.all([receiver.close(), secondReceiver.close()]);
  }
});

test("a guest can claim only the selected review, once, without gaining game access", async ({ baseURL, browser, page }) => {
  const outsider = await browser.newContext({ baseURL });
  const games: string[] = [];
  try {
    const guestResponse = await page.request.post("/api/auth/guest", { data: {} });
    expect(guestResponse.ok()).toBe(true);
    const { identity } = await guestResponse.json();
    const guestKey: string = identity.playerKey;
    const guestCookie = guestResponse.headers()["set-cookie"].split(";")[0];
    for (let i = 0; i < 2; i++) {
      const { rows } = await query<{ id: string }>(
        `INSERT INTO games (board_size, black_player_key, white_player_key)
         VALUES (9, $1, $2) RETURNING id`, [guestKey, `guest:${crypto.randomUUID()}`],
      );
      const game = rows[0].id;
      games.push(game);
      await submitMove(game, guestKey, { x: 2, y: 2, expectedVersion: 0 });
      await resignGame(game, guestKey);
    }
    const [selected, other] = games;
    const review = (game: string) => `/api/games/${game}/analysis`;
    const guestHeader = { [EXPECTED_PLAYER_HEADER]: guestKey, Cookie: guestCookie };
    expect((await page.request.post(`${review(selected)}/guest`, { headers: guestHeader })).ok()).toBe(true);
    const account = await register(page.request);
    const otherAccount = await register(outsider.request);
    const headers = { [EXPECTED_PLAYER_HEADER]: account.playerKey, Cookie: account.cookie };
    expect((await page.request.get(review(selected), { headers })).status()).toBe(403);
    const claimHeaders = { ...headers, Cookie: `${account.cookie}; ${guestCookie}` };
    const claim = await page.request.post(`${review(selected)}/guest`, { headers: claimHeaders });
    expect(await claim.json()).toMatchObject({ actor: account.playerKey, claimed: true });
    const snapshot = await page.request.get(review(selected), { headers });
    expect(await snapshot.json()).toMatchObject({ actor: account.playerKey, game: { id: selected, moveCount: 1 } });
    const nativeSnapshot = await page.request.get(`${review(selected)}/guest`, { headers });
    expect(await nativeSnapshot.json()).toMatchObject({ actor: account.playerKey, game: { id: selected } });
    expect((await page.request.get(`/api/games/${selected}`, { headers })).status()).toBe(403);
    expect((await page.request.get(review(other), { headers })).status()).toBe(403);
    expect(await (await page.request.post(`${review(other)}/guest`, { headers: claimHeaders })).json()).toMatchObject({ claimed: false });
    const otherHeaders = { [EXPECTED_PLAYER_HEADER]: otherAccount.playerKey, Cookie: otherAccount.cookie };
    expect((await outsider.request.get(review(selected), { headers: otherHeaders })).status()).toBe(403);
    expect(await (await outsider.request.post(`${review(selected)}/guest`, {
      headers: { ...otherHeaders, Cookie: `${otherAccount.cookie}; ${guestCookie}` },
    })).json())
      .toMatchObject({ claimed: false });
  } finally {
    if (games.length) await query("DELETE FROM games WHERE id = ANY($1::uuid[])", [games]);
    await closePool();
    await outsider.close();
  }
});
