import { getPool } from "@/lib/db/pool";
import { extensionJson, extensionOptions, isAllowedExtensionOrigin } from "@/lib/extension/cors";
import { getExtensionSession } from "@/lib/extension/sessions";

export function OPTIONS(request: Request) {
  return extensionOptions(request);
}

export async function GET(request: Request) {
  if (!isAllowedExtensionOrigin(request)) {
    return extensionJson(request, { error: "Origin is not allowed." }, 403);
  }

  const session = await getExtensionSession(request);
  if (!session) {
    return extensionJson(request, { error: "Connect the extension to Svaram." }, 401);
  }

  const result = await getPool().query<{ expires_at: Date }>(
    "SELECT expires_at FROM extension_sessions WHERE id = $1",
    [session.id],
  );
  return extensionJson(request, {
    connected: true,
    expiresAt: result.rows[0].expires_at.toISOString(),
  });
}

export async function DELETE(request: Request) {
  if (!isAllowedExtensionOrigin(request)) {
    return extensionJson(request, { error: "Origin is not allowed." }, 403);
  }

  const session = await getExtensionSession(request);
  if (!session) {
    return extensionJson(request, { error: "The extension session has expired." }, 401);
  }

  await getPool().query(
    "UPDATE extension_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL",
    [session.id],
  );
  return extensionJson(request, { revoked: true });
}
