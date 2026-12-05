import { createHash } from "node:crypto";
import { getPool } from "@/lib/db/pool";
import { extensionJson, extensionOptions, isAllowedExtensionOrigin } from "@/lib/extension/cors";
import {
  createExtensionToken,
  EXTENSION_SESSION_DAYS,
  hashExtensionToken,
} from "@/lib/extension/sessions";

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function POST(request: Request) {
  if (!isAllowedExtensionOrigin(request)) {
    return extensionJson(request, { error: "Origin is not allowed." }, 403);
  }

  let body: { code?: unknown };
  try {
    body = (await request.json()) as { code?: unknown };
  } catch {
    return extensionJson(request, { error: "A valid pairing code is required." }, 400);
  }

  if (typeof body.code !== "string" || !/^[a-f0-9]{32}$/i.test(body.code)) {
    return extensionJson(request, { error: "A valid pairing code is required." }, 400);
  }

  const hashedCode = createHash("sha256").update(body.code.toLowerCase()).digest("hex");
  const token = createExtensionToken();
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");
    const codeResult = await client.query<{ user_id: string }>(
      `UPDATE extension_pair_codes
       SET attempts = attempts + 1
       WHERE code_hash = $1
         AND used_at IS NULL
         AND expires_at > now()
         AND attempts < 5
       RETURNING user_id`,
      [hashedCode],
    );

    if (!codeResult.rows[0]) {
      await client.query("ROLLBACK");
      return extensionJson(request, { error: "The pairing code is invalid or expired." }, 400);
    }

    const userId = codeResult.rows[0].user_id;
    await client.query(
      "UPDATE extension_pair_codes SET used_at = now() WHERE code_hash = $1",
      [hashedCode],
    );
    const sessionResult = await client.query<{ id: string; expires_at: Date }>(
      `INSERT INTO extension_sessions (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + ($3 * interval '1 day'))
       RETURNING id, expires_at`,
      [userId, hashExtensionToken(token), EXTENSION_SESSION_DAYS],
    );
    await client.query("COMMIT");

    return extensionJson(request, {
      token,
      sessionId: sessionResult.rows[0].id,
      expiresAt: sessionResult.rows[0].expires_at.toISOString(),
    });
  } catch (databaseError) {
    await client.query("ROLLBACK");
    console.error("Unable to exchange an extension pairing code.", databaseError);
    return extensionJson(request, { error: "Unable to connect this extension." }, 500);
  } finally {
    client.release();
  }
}
