import { createHash, randomBytes } from "node:crypto";
import { getPool } from "@/lib/db/pool";

export const EXTENSION_SESSION_DAYS = 30;

export type ExtensionSession = {
  id: string;
  userId: string;
};

export function createExtensionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashExtensionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function getExtensionSession(
  request: Request,
): Promise<ExtensionSession | null> {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match) {
    return null;
  }

  const result = await getPool().query<{
    id: string;
    user_id: string;
  }>(
    `SELECT id, user_id
     FROM extension_sessions
     WHERE token_hash = $1
       AND revoked_at IS NULL
       AND expires_at > now()`,
    [hashExtensionToken(match[1])],
  );

  const session = result.rows[0];
  return session ? { id: session.id, userId: session.user_id } : null;
}
