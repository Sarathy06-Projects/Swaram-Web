import { createHash, randomBytes } from "node:crypto";
import { auth } from "@/lib/auth/server";
import { getPool } from "@/lib/db/pool";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "Origin is not allowed." }, { status: 403 });
  }

  const { data: session, error } = await auth.getSession();
  if (error) {
    console.error("Unable to validate the pairing-code session.", error);
    return Response.json({ error: "Unable to validate your session." }, { status: 500 });
  }
  if (!session?.user) {
    return Response.json({ error: "Sign in before pairing the extension." }, { status: 401 });
  }

  const code = randomBytes(16).toString("hex");
  const codeHash = createHash("sha256").update(code).digest("hex");
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE extension_pair_codes
       SET used_at = now()
       WHERE user_id = $1 AND used_at IS NULL`,
      [session.user.id],
    );
    const result = await client.query<{ expires_at: Date }>(
      `INSERT INTO extension_pair_codes (code_hash, user_id, expires_at)
       VALUES ($1, $2, now() + interval '5 minutes')
       RETURNING expires_at`,
      [codeHash, session.user.id],
    );
    await client.query("COMMIT");

    return Response.json(
      { code, expiresAt: result.rows[0].expires_at.toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (databaseError) {
    await client.query("ROLLBACK");
    console.error("Unable to create an extension pairing code.", databaseError);
    return Response.json({ error: "Unable to create a pairing code." }, { status: 500 });
  } finally {
    client.release();
  }
}
