const APP_URL = (import.meta.env.WXT_APP_URL || "https://swaram-one.vercel.app").replace(/\/$/, "");
const TOKEN_STORAGE_KEY = "svaramExtensionToken";
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;
const MAX_AUDIO_BASE64_CHARS = Math.ceil(MAX_AUDIO_BYTES / 3) * 4;

type ApiResult = {
  ok: boolean;
  data?: Record<string, unknown>;
  message?: string;
};

async function fetchWithTimeout(
  input: string,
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

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const result: unknown = await response.json();
    return result && typeof result === "object"
      ? (result as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

async function getStoredToken(): Promise<string | null> {
  const stored = await browser.storage.local.get(TOKEN_STORAGE_KEY);
  const token = stored[TOKEN_STORAGE_KEY];
  return typeof token === "string" ? token : null;
}

async function callApp(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<{ response: Response; data: Record<string, unknown> }> {
  const response = await fetchWithTimeout(
    `${APP_URL}${path}`,
    {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    },
    12_000,
  );
  return { response, data: await readJson(response) };
}

async function getConnectionStatus(): Promise<ApiResult> {
  const token = await getStoredToken();
  if (!token) {
    return { ok: true, data: { connected: false } };
  }

  const { response, data } = await callApp("/api/extension/session", token);
  if (!response.ok) {
    if (response.status === 401) {
      await browser.storage.local.remove(TOKEN_STORAGE_KEY);
    }
    return {
      ok: false,
      data: { connected: false },
      message: typeof data.error === "string" ? data.error : "Unable to validate the extension session.",
    };
  }
  return { ok: true, data };
}

async function pairExtension(code: string): Promise<ApiResult> {
  const response = await fetchWithTimeout(
    `${APP_URL}/api/extension/exchange`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    },
    12_000,
  );
  const data = await readJson(response);
  if (!response.ok || typeof data.token !== "string") {
    return {
      ok: false,
      message: typeof data.error === "string" ? data.error : "Unable to pair this extension.",
    };
  }

  await browser.storage.local.set({ [TOKEN_STORAGE_KEY]: data.token });
  return { ok: true, data: { expiresAt: data.expiresAt } };
}

async function signOutExtension(): Promise<ApiResult> {
  const token = await getStoredToken();
  if (!token) {
    return { ok: true };
  }

  const { response, data } = await callApp("/api/extension/session", token, { method: "DELETE" });
  if (!response.ok) {
    return {
      ok: false,
      message: typeof data.error === "string" ? data.error : "Unable to revoke this extension session.",
    };
  }

  await browser.storage.local.remove(TOKEN_STORAGE_KEY);
  return { ok: true };
}

function decodeAudioBase64(audioBase64: string): ArrayBuffer | null {
  if (
    audioBase64.length === 0 ||
    audioBase64.length > MAX_AUDIO_BASE64_CHARS ||
    audioBase64.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      audioBase64,
    )
  ) {
    return null;
  }

  const binary = atob(audioBase64);
  if (binary.length === 0 || binary.length > MAX_AUDIO_BYTES) {
    return null;
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

async function transcribeAudio(message: {
  audioBase64?: unknown;
  mimeType?: unknown;
}): Promise<ApiResult> {
  const token = await getStoredToken();
  if (!token) {
    return { ok: false, message: "Pair the extension with your Svaram account first." };
  }
  const audio =
    typeof message.audioBase64 === "string" ? decodeAudioBase64(message.audioBase64) : null;
  const contentType =
    typeof message.mimeType === "string"
      ? (message.mimeType.split(";", 1)[0] ?? "").trim().toLowerCase()
      : "";
  if (!audio || !/^audio\/(webm|mp4|ogg|wav)$/.test(contentType)) {
    return {
      ok: false,
      message: "Svaram could not prepare this recording for upload. Try recording again.",
    };
  }

  let authorization: Record<string, unknown>;
  try {
    const { response, data } = await callApp("/api/transcription/authorize", token, {
      method: "POST",
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
    });
    if (!response.ok) {
      return {
        ok: false,
        message: typeof data.error === "string" ? data.error : "Unable to authorize transcription.",
      };
    }
    authorization = data;
  } catch {
    return { ok: false, message: "Unable to reach Svaram to authorize transcription." };
  }

  const accessToken = authorization.accessToken;
  const reservationId = authorization.reservationId;
  if (typeof accessToken !== "string" || typeof reservationId !== "string") {
    return { ok: false, message: "Svaram returned an invalid transcription authorization." };
  }

  const deepgramUrl = new URL("https://api.deepgram.com/v1/listen");
  deepgramUrl.searchParams.set("model", "nova-3");
  deepgramUrl.searchParams.set("smart_format", "true");
  deepgramUrl.searchParams.set("punctuate", "true");
  deepgramUrl.searchParams.set("mip_opt_out", "true");
  deepgramUrl.searchParams.append("tag", `svaram-${reservationId}`);

  try {
    const response = await fetchWithTimeout(
      deepgramUrl.toString(),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": contentType,
        },
        body: audio,
      },
      120_000,
    );
    const data = await readJson(response);
    if (!response.ok) {
      const requestId =
        typeof data.request_id === "string"
          ? data.request_id
          : typeof (data.metadata as Record<string, unknown> | undefined)?.request_id === "string"
            ? (data.metadata as Record<string, unknown>).request_id
            : response.headers.get("dg-request-id");
      if (typeof requestId === "string") {
        try {
          await callApp("/api/transcription/reconcile", token, {
            method: "POST",
            body: JSON.stringify({ reservationId, requestId }),
          });
        } catch {
          return {
            ok: false,
            message: `Deepgram transcription failed (HTTP ${response.status}); usage verification is pending.`,
          };
        }
      }
      return {
        ok: false,
        message:
          typeof data.err_msg === "string"
            ? data.err_msg
            : `Deepgram transcription failed (HTTP ${response.status}).`,
      };
    }

    const metadata = data.metadata as Record<string, unknown> | undefined;
    const requestId = metadata?.request_id;
    const results = data.results as
      | { channels?: Array<{ alternatives?: Array<{ transcript?: unknown }> }> }
      | undefined;
    const transcript = results?.channels?.[0]?.alternatives?.[0]?.transcript;
    if (typeof requestId !== "string") {
      return {
        ok: false,
        message: "Deepgram returned no request ID; the usage reservation could not be reconciled.",
      };
    }

    let usageWarning: string | undefined;
    let actualSeconds: unknown;
    try {
      const { response: reconcileResponse, data: reconcileData } = await callApp(
        "/api/transcription/reconcile",
        token,
        {
          method: "POST",
          body: JSON.stringify({ reservationId, requestId }),
        },
      );
      if (!reconcileResponse.ok) {
        usageWarning =
          typeof reconcileData.error === "string"
            ? reconcileData.error
            : "Usage could not be reconciled yet.";
      } else {
        actualSeconds = reconcileData.actualSeconds;
      }
    } catch {
      usageWarning = "Usage could not be reconciled yet. It will remain reserved until retried.";
    }

    if (typeof transcript !== "string") {
      return { ok: false, message: "Deepgram returned an incomplete transcription result." };
    }
    if (!transcript.trim()) {
      return {
        ok: false,
        message: usageWarning
          ? `No speech was recognized. ${usageWarning}`
          : "No speech was recognized in that recording.",
      };
    }

    return {
      ok: true,
      data: {
        transcript,
        actualSeconds,
        usageWarning,
      },
    };
  } catch {
    return {
      ok: false,
      message: "Deepgram did not respond before the request timed out. Try recording again.",
    };
  }
}

export default defineBackground(() => {
  async function toggleActiveTab() {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (activeTab?.id === undefined) {
      return { ok: false, message: "No active tab is available." };
    }

    try {
      await browser.tabs.sendMessage(activeTab.id, { type: "TOGGLE_FLOATING_BAR" });
      return { ok: true };
    } catch {
      return {
        ok: false,
        message:
          "Refresh this page to load Svaram. Browser pages such as chrome:// settings and the Chrome Web Store block extensions.",
      };
    }
  }

  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === "TOGGLE_FLOATING_BAR") {
      return toggleActiveTab();
    }
    if (message?.type === "GET_EXTENSION_SESSION") {
      return getConnectionStatus();
    }
    if (message?.type === "PAIR_EXTENSION" && typeof message.code === "string") {
      return pairExtension(message.code);
    }
    if (message?.type === "SIGN_OUT_EXTENSION") {
      return signOutExtension();
    }
    if (message?.type === "TRANSCRIBE_AUDIO") {
      return transcribeAudio(message);
    }
    return undefined;
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === "toggle-floating-bar") {
      void toggleActiveTab();
    }
  });
});
