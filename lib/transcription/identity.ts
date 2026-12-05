import { auth } from "@/lib/auth/server";
import { getExtensionSession } from "@/lib/extension/sessions";
import { isExtensionOrigin } from "@/lib/extension/cors";

export type TranscriptionIdentity = {
  userId: string;
  extensionSessionId: string | null;
};

export async function getTranscriptionIdentity(
  request: Request,
): Promise<TranscriptionIdentity | null> {
  if (
    request.headers.has("authorization") ||
    isExtensionOrigin(request.headers.get("origin"))
  ) {
    const extensionSession = await getExtensionSession(request);
    return extensionSession
      ? {
          userId: extensionSession.userId,
          extensionSessionId: extensionSession.id,
        }
      : null;
  }

  const { data: session, error } = await auth.getSession();
  if (error) {
    throw new Error(`Unable to load your session: ${error.message}`);
  }
  return session?.user
    ? { userId: session.user.id, extensionSessionId: null }
    : null;
}
