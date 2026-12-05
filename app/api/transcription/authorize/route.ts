import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db/pool";
import {
  extensionJson,
  isAllowedTranscriptionOrigin,
  transcriptionOptions,
} from "@/lib/extension/cors";
import { createTemporaryDeepgramToken } from "@/lib/transcription/deepgram";
import {
  getTranscriptionIdentity,
  type TranscriptionIdentity,
} from "@/lib/transcription/identity";
import {
  MAX_RECORDING_SECONDS,
  PLAN_ALLOWANCE_SECONDS,
  RESERVATION_LIFETIME_MINUTES,
  TRANSCRIPTION_RATE_LIMIT_PER_MINUTE,
  type PlanName,
} from "@/lib/transcription/plans";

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
    console.error("Unable to authenticate transcription request.", sessionError);
    return extensionJson(request, { error: "Unable to verify your sign-in." }, 500);
  }
  if (!identity) {
    return extensionJson(request, { error: "Sign in to Svaram or connect the extension." }, 401);
  }

  let body: { idempotencyKey?: unknown };
  try {
    body = (await request.json()) as { idempotencyKey?: unknown };
  } catch {
    return extensionJson(request, { error: "A valid idempotency key is required." }, 400);
  }
  if (
    typeof body.idempotencyKey !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      body.idempotencyKey,
    )
  ) {
    return extensionJson(request, { error: "A valid idempotency key is required." }, 400);
  }

  const apiKey = process.env.DEEPGRAM_API_KEY;
  const projectId = process.env.DEEPGRAM_PROJECT_ID;
  if (!apiKey || !projectId) {
    return extensionJson(request, { error: "Transcription is not configured." }, 503);
  }

  const client = await getPool().connect();
  let reservationId: string;

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [identity.userId]);

    const priorReservation = await client.query<{ id: string }>(
      `SELECT id
       FROM transcription_reservations
       WHERE user_id = $1 AND idempotency_key = $2`,
      [identity.userId, body.idempotencyKey],
    );
    if (priorReservation.rows[0]) {
      await client.query("ROLLBACK");
      return extensionJson(
        request,
        { error: "This recording has already been authorized. Start a new recording." },
        409,
      );
    }

    await client.query(
      "INSERT INTO svaram_user_plans (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING",
      [identity.userId],
    );
    const planResult = await client.query<{ plan: PlanName }>(
      "SELECT plan FROM svaram_user_plans WHERE user_id = $1",
      [identity.userId],
    );
    const plan = planResult.rows[0]?.plan;
    if (plan !== "free" && plan !== "pro") {
      throw new Error("The account has an unsupported subscription plan.");
    }

    const rateResult = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM transcription_reservations
       WHERE user_id = $1 AND created_at > now() - interval '1 minute'`,
      [identity.userId],
    );
    if (Number(rateResult.rows[0].count) >= TRANSCRIPTION_RATE_LIMIT_PER_MINUTE) {
      await client.query("ROLLBACK");
      return extensionJson(request, { error: "Too many recordings. Try again shortly." }, 429);
    }

    const usageResult = await client.query<{ used_seconds: string }>(
      `SELECT COALESCE(
         SUM(
           CASE
             WHEN status = 'reconciled' THEN COALESCE(actual_seconds, reserved_seconds)
             WHEN status = 'failed'
               OR (status = 'reserved' AND expires_at <= now()) THEN 0
             ELSE reserved_seconds
           END
         ),
         0
       )::text AS used_seconds
       FROM transcription_reservations
       WHERE user_id = $1
         AND created_at >= date_trunc('month', now())`,
      [identity.userId],
    );
    const usedSeconds = Number(usageResult.rows[0].used_seconds);
    const allowanceSeconds = PLAN_ALLOWANCE_SECONDS[plan];
    if (
      !Number.isFinite(usedSeconds) ||
      usedSeconds + MAX_RECORDING_SECONDS > allowanceSeconds
    ) {
      await client.query("ROLLBACK");
      return extensionJson(
        request,
        {
          error: "There is not enough transcription time remaining for another recording.",
          remainingSeconds: Math.max(0, allowanceSeconds - usedSeconds),
        },
        429,
      );
    }

    reservationId = randomUUID();
    await client.query(
      `INSERT INTO transcription_reservations (
         id, user_id,          extension_session_id, idempotency_key, reserved_seconds, expires_at
       )
       VALUES (
         $1, $2, $3, $4, $5, now() + ($6 * interval '1 minute')
       )`,
      [
        reservationId,
        identity.userId,
        identity.extensionSessionId,
        body.idempotencyKey,
        MAX_RECORDING_SECONDS,
        RESERVATION_LIFETIME_MINUTES,
      ],
    );
    await client.query("COMMIT");
  } catch (databaseError) {
    await client.query("ROLLBACK");
    console.error("Unable to reserve transcription usage.", databaseError);
    return extensionJson(request, { error: "Unable to authorize transcription." }, 500);
  } finally {
    client.release();
  }

  try {
    const grant = await createTemporaryDeepgramToken(apiKey);
    return extensionJson(request, {
      reservationId,
      accessToken: grant.accessToken,
      expiresIn: grant.expiresIn,
      maxRecordingSeconds: MAX_RECORDING_SECONDS,
    });
  } catch (deepgramError) {
    await getPool().query(
      `UPDATE transcription_reservations
       SET status = 'failed', actual_seconds = 0, reconciled_at = now()
       WHERE id = $1 AND status = 'reserved'`,
      [reservationId],
    );
    console.error("Unable to obtain a temporary Deepgram token.", deepgramError);
    return extensionJson(request, { error: "Deepgram authorization is temporarily unavailable." }, 502);
  }
}
