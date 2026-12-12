import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { registerAccount } from "../../lib/auth/accountService";
import { SESSION_COOKIE } from "../../lib/auth/session";
import { closePool, getPool } from "../../lib/db";
import { getDatabaseUrl, isUnambiguousLocalDatabase } from "../../lib/env";
import { assertSmokeDatabaseIdentity } from "../../lib/smokeDatabase";

/** UI fixtures need a real session without consuming the public signup budget. */
export async function installAccountSession(context: BrowserContext, baseURL: string | undefined) {
  assert.ok(baseURL && new URL(baseURL).hostname === "127.0.0.1");
  assert.ok(isUnambiguousLocalDatabase(getDatabaseUrl()));
  const identity = randomUUID();
  try {
    await assertSmokeDatabaseIdentity(getPool());
    const { token } = await registerAccount(
      `ui_${identity.replaceAll("-", "").slice(0, 12)}`,
      randomUUID(),
      `${identity}@example.test`,
      undefined,
      "direct",
      true,
    );
    await context.addCookies([{ name: SESSION_COOKIE, value: token, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
  } finally {
    await closePool();
  }
}
