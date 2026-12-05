import { getPool } from "@/lib/db/pool";
import {
  extensionJson,
  isAllowedTranscriptionOrigin,
  transcriptionOptions,
} from "@/lib/extension/cors";
import { getVerifiedDeepgramUsage } from "@/lib/transcription/deepgram";
import {
  getTranscriptionIdentity,
  type TranscriptionIdentity,
} from "@/lib/transcription/identity";

type ReservationRow = {
  id: string;
  status: "reserved" | "reconciled" | "failed";
  deepgram_request_id: string | null;
  actual_seconds: string | null;
  created_at: Date;
  expires_at: Date;
};

export function OPTIONS(request: Request) {
  return transcriptionOptions(request);
}

export async function POST(request: Request) {
  if (!isAllowedTranscriptionOrigin(request)) {
    return extensionJson(request, { error: "Origin is not allowed." }, 403);
  }

  let identity: TranscriptionIdentity | null;
  try {
    identity = await getTranscriptionIdentity(request);
  } catch (sessionError) {
    console.error("Unable to authenticate transcription reconciliation.", sessionError);
    return extensionJson(request, { error: "Unable to verify your sign-in." }, 500);
  }
  if (!identity) {
    return extensionJson(request, { error: "Sign in to Svaram or connect the extension." }, 401);
  }

  let body: { reservationId?: unknown; requestId?: unknown };
  try {
    body = (await request.json()) as { reservationId?: unknown; requestId?: unknown };
  } catch {
    return extensionJson(request, { error: "A reservation and Deepgram request are required." }, 400);
  }

  if (
    typeof body.reservationId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      body.reservationId,
    ) ||
    typeof body.requestId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      body.requestId,
    )
  ) {
    return extensionJson(request, { error: "A valid reservation and Deepgram request are required." }, 400);
  }

  const apiKey = process.env.DEEPGRAM_API_KEY;
  const projectId = process.env.DEEPGRAM_PROJECT_ID;
  if (!apiKey || !projectId) {
    return extensionJson(request, { error: "Usage reconciliation is not configured." }, 503);
  }

  const reservationResult = await getPool().query<ReservationRow>(
    `SELECT id, status, deepgram_request_id, actual_seconds, created_at, expires_at
     FROM transcription_reservations
     WHERE id = $1 AND user_id = $2
       AND extension_session_id IS NOT DISTINCT FROM $3`,
    [body.reservationId, identity.userId, identity.extensionSessionId],
  );
  const reservation = reservationResult.rows[0];
  if (!reservation) {
    return extensionJson(request, { error: "The reservation was not found." }, 404);
  }
  if (reservation.status === "reconciled") {
    if (reservation.deepgram_request_id !== body.requestId) {
      return extensionJson(request, { error: "The reservation was already reconciled." }, 409);
    }
    return extensionJson(request, {
      reconciled: true,
      actualSeconds: Number(reservation.actual_seconds),
    });
  }
  if (reservation.status !== "reserved") {
    return extensionJson(request, { error: "The reservation is no longer active." }, 409);
  }

  let actualSeconds: number;
  try {
    actualSeconds = await getVerifiedDeepgramUsage({
      apiKey,
      projectId,
      requestId: body.requestId,
      reservationTag: `svaram-${reservation.id}`,
      reservationCreatedAt: reservation.created_at,
      reservationExpiresAt: reservation.expires_at,
    });
  } catch (deepgramError) {
    console.error("Unable to verify Deepgram usage.", deepgramError);
    return extensionJson(request, { error: "Deepgram usage could not be verified; retry reconciliation." }, 503);
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const lockedReservation = await client.query<ReservationRow>(
      `SELECT id, status, deepgram_request_id, actual_seconds, created_at, expires_at
       FROM transcription_reservations
       WHERE id = $1 AND user_id = $2
         AND extension_session_id IS NOT DISTINCT FROM $3
       FOR UPDATE`,
      [reservation.id, identity.userId, identity.extensionSessionId],
    );
    const current = lockedReservation.rows[0];
    if (!current) {
      await client.query("ROLLBACK");
      return extensionJson(request, { error: "The reservation was not found." }, 404);
    }
    if (current.status === "reconciled") {
      if (current.deepgram_request_id !== body.requestId) {
        await client.query("ROLLBACK");
        return extensionJson(request, { error: "The reservation was already reconciled." }, 409);
      }
      await client.query("COMMIT");
      return extensionJson(request, {
        reconciled: true,
        actualSeconds: Number(current.actual_seconds),
      });
    }
    if (current.status !== "reserved") {
      await client.query("ROLLBACK");
      return extensionJson(request, { error: "The reservation is no longer active." }, 409);
    }

    await client.query(
      `UPDATE transcription_reservations
       SET status = 'reconciled',
           actual_seconds = $2,
           deepgram_request_id = $3,
           reconciled_at = now()
       WHERE id = $1`,
      [current.id, actualSeconds, body.requestId],
    );
    await client.query("COMMIT");

    return extensionJson(request, { reconciled: true, actualSeconds });
  } catch (databaseError) {
    await client.query("ROLLBACK");
    console.error("Unable to reconcile transcription usage.", databaseError);
    return extensionJson(request, { error: "Unable to save transcription usage." }, 500);
  } finally {
    client.release();
  }
}
