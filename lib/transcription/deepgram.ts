type DeepgramGrant = {
  access_token?: unknown;
  expires_in?: unknown;
};

type DeepgramUsageResponse = {
  request?: {
    request_id?: unknown;
    created?: unknown;
    path?: unknown;
    response?: {
      code?: unknown;
      details?: {
        duration?: unknown;
        total_audio?: unknown;
        tags?: unknown;
      };
    };
  };
};

async function fetchWithTimeout(
  input: string | URL,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timeout);
  }
}

export async function createTemporaryDeepgramToken(
  apiKey: string,
): Promise<{ accessToken: string; expiresIn: number }> {
  const response = await fetchWithTimeout(
    "https://api.deepgram.com/v1/auth/grant",
    {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    },
    8_000,
  );

  if (!response.ok) {
    throw new Error(`Deepgram token grant failed with status ${response.status}.`);
  }

  const grant = (await response.json()) as DeepgramGrant;
  if (
    typeof grant.access_token !== "string" ||
    typeof grant.expires_in !== "number" ||
    !Number.isFinite(grant.expires_in) ||
    grant.expires_in <= 0
  ) {
    throw new Error("Deepgram returned an invalid temporary token.");
  }

  return { accessToken: grant.access_token, expiresIn: grant.expires_in };
}

export async function getVerifiedDeepgramUsage(input: {
  apiKey: string;
  projectId: string;
  requestId: string;
  reservationTag: string;
  reservationCreatedAt: Date;
  reservationExpiresAt: Date;
}): Promise<number> {
  const url = new URL(
    `https://api.deepgram.com/v1/projects/${encodeURIComponent(input.projectId)}/requests/${encodeURIComponent(input.requestId)}`,
  );
  const response = await fetchWithTimeout(
    url,
    { headers: { Authorization: `Token ${input.apiKey}` } },
    8_000,
  );

  if (!response.ok) {
    throw new Error(`Deepgram request lookup failed with status ${response.status}.`);
  }

  const data = (await response.json()) as DeepgramUsageResponse;
  const request = data.request;
  const requestPath = request?.path;
  const createdAt =
    typeof request?.created === "string" ? new Date(request.created) : null;
  const details = request?.response?.details;
  const tags = Array.isArray(details?.tags) ? details.tags : [];
  const requestCode = request?.response?.code;
  const query =
    typeof requestPath === "string" ? requestPath.split("?", 2)[1] ?? "" : "";
  const pathTags = new URLSearchParams(query).getAll("tag");
  const hasReservationTag =
    tags.includes(input.reservationTag) || pathTags.includes(input.reservationTag);
  const duration =
    typeof details?.total_audio === "number"
      ? details.total_audio
      : details?.duration;

  if (
    request?.request_id !== input.requestId ||
    typeof requestPath !== "string" ||
    !requestPath.startsWith("/v1/listen") ||
    !createdAt ||
    Number.isNaN(createdAt.getTime()) ||
    createdAt < input.reservationCreatedAt ||
    createdAt > input.reservationExpiresAt ||
    !hasReservationTag ||
    typeof requestCode !== "number" ||
    requestCode < 200
  ) {
    throw new Error("Deepgram request metadata did not match the reservation.");
  }

  if (requestCode >= 400) {
    return 0;
  }
  if (
    requestCode >= 300 ||
    typeof duration !== "number" ||
    !Number.isFinite(duration) ||
    duration < 0
  ) {
    throw new Error("Deepgram request metadata did not include valid usage.");
  }

  return duration;
}
