import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerAccount } from "../../lib/auth/accountService";
import { SESSION_COOKIE } from "../../lib/auth/session";
import { closePool, getPool } from "../../lib/db";
import { getDatabaseUrl, isUnambiguousLocalDatabase } from "../../lib/env";
import { assertSmokeDatabaseIdentity } from "../../lib/smokeDatabase";
import { registerOpeningsTests } from "../shared/openingsHarness";

registerOpeningsTests(async (page, baseURL) => {
  assert.ok(baseURL && new URL(baseURL).hostname === "127.0.0.1");
  assert.ok(isUnambiguousLocalDatabase(getDatabaseUrl()));
  const identity = randomUUID();
  try {
    await assertSmokeDatabaseIdentity(getPool());
    const { token } = await registerAccount(
      `joseki_${identity.replaceAll("-", "").slice(0, 9)}`,
      randomUUID(),
      `${identity}@example.test`,
      undefined,
      "direct",
      true,
    );
    await page.context().addCookies([{ name: SESSION_COOKIE, value: token, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
  } finally {
    await closePool();
  }
});
