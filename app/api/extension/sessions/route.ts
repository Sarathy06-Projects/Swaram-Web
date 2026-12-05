import { auth } from "@/lib/auth/server";
import { getPool } from "@/lib/db/pool";

type ExtensionSessionRow = {
  id: string;
  created_at: Date;
  expires_at: Date;
};

async function getSignedInUser(): Promise<
  { userId: string; error?: never } | { error: Response; userId?: never }
> {
  const { data: session, error } = await auth.getSession();
  if (error) {
    console.error("Unable to validate the extension-management session.", error);
    return { error: Response.json({ error: "Unable to validate your session." }, { status: 500 }) };
  }
  if (!session?.user) {
    return { error: Response.json({ error: "Sign in to manage connected extensions." }, { status: 401 }) };
  }
  return { userId: session.user.id };
}

export async function GET() {
  const user = await getSignedInUser();
  if ("error" in user) {
    return user.error;
  }

  const result = await getPool().query<ExtensionSessionRow>(
    `SELECT id, created_at, expires_at
     FROM extension_sessions
     WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
     ORDER BY created_at DESC`,
    [user.userId],
  );

  return Response.json(
    {
      sessions: result.rows.map((session) => ({
        id: session.id,
        createdAt: session.created_at.toISOString(),
        expiresAt: session.expires_at.toISOString(),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "Origin is not allowed." }, { status: 403 });
  }

  const user = await getSignedInUser();
  if ("error" in user) {
    return user.error;
  }

  let body: { sessionId?: unknown };
  try {
    body = (await request.json()) as { sessionId?: unknown };
  } catch {
    return Response.json({ error: "A valid extension session is required." }, { status: 400 });
  }
  if (
    typeof body.sessionId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      body.sessionId,
    )
  ) {
    return Response.json({ error: "A valid extension session is required." }, { status: 400 });
  }

  const result = await getPool().query(
    `UPDATE extension_sessions
     SET revoked_at = now()
     WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
    [body.sessionId, user.userId],
  );
  if (result.rowCount === 0) {
    return Response.json({ error: "The extension session was not found." }, { status: 404 });
  }

  return Response.json({ revoked: true });
}
