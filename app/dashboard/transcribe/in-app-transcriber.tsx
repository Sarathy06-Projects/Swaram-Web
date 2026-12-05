"use client";

import { useEffect, useRef, useState } from "react";

const MAX_RECORDING_SECONDS = 120;
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;
const NOVA3_LANGUAGE_HINTS = [
  { code: "af", name: "Afrikaans" },
  { code: "ar", name: "Arabic" },
  { code: "be", name: "Belarusian" },
  { code: "bn", name: "Bengali" },
  { code: "bs", name: "Bosnian" },
  { code: "bg", name: "Bulgarian" },
  { code: "ca", name: "Catalan" },
  { code: "zh-HK", name: "Chinese (Cantonese, Traditional)" },
  { code: "zh", name: "Chinese (Mandarin, Simplified)" },
  { code: "hr", name: "Croatian" },
  { code: "cs", name: "Czech" },
  { code: "da", name: "Danish" },
  { code: "nl", name: "Dutch" },
  { code: "en", name: "English" },
  { code: "et", name: "Estonian" },
  { code: "fi", name: "Finnish" },
  { code: "nl-BE", name: "Flemish" },
  { code: "fr", name: "French" },
  { code: "gl", name: "Galician" },
  { code: "de", name: "German" },
  { code: "el", name: "Greek" },
  { code: "gu", name: "Gujarati" },
  { code: "he", name: "Hebrew" },
  { code: "hi", name: "Hindi" },
  { code: "hu", name: "Hungarian" },
  { code: "id", name: "Indonesian" },
  { code: "it", name: "Italian" },
  { code: "ja", name: "Japanese" },
  { code: "kn", name: "Kannada" },
  { code: "ko", name: "Korean" },
  { code: "lv", name: "Latvian" },
  { code: "lt", name: "Lithuanian" },
  { code: "mk", name: "Macedonian" },
  { code: "ms", name: "Malay" },
  { code: "mr", name: "Marathi" },
  { code: "no", name: "Norwegian" },
  { code: "fa", name: "Persian" },
  { code: "pl", name: "Polish" },
  { code: "pt", name: "Portuguese" },
  { code: "ro", name: "Romanian" },
  { code: "ru", name: "Russian" },
  { code: "sr", name: "Serbian" },
  { code: "sk", name: "Slovak" },
  { code: "sl", name: "Slovenian" },
  { code: "es", name: "Spanish" },
  { code: "tl", name: "Tagalog" },
  { code: "ta", name: "Tamil" },
  { code: "te", name: "Telugu" },
  { code: "th", name: "Thai" },
  { code: "tr", name: "Turkish" },
  { code: "uk", name: "Ukrainian" },
  { code: "vi", name: "Vietnamese" },
  { code: "xh", name: "Xhosa" },
  { code: "zu", name: "Zulu" },
] as const;
type TranscriptionState = "idle" | "requesting" | "recording" | "processing" | "complete" | "error";
type JsonRecord = Record<string, unknown>;

function getRecordingMimeType(): string {
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function getMicrophoneError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Allow microphone access for this site in your browser settings, then try again.";
    }
    if (error.name === "NotFoundError") {
      return "No microphone was found. Connect a microphone and try again.";
    }
    if (error.name === "NotReadableError") {
      return "The microphone is busy or unavailable. Close other apps using it and try again.";
    }
    return `Microphone error (${error.name}).`;
  }
  return "The browser could not start microphone recording.";
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainingSeconds = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

async function fetchWithTimeout(
  input: string | URL,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      credentials: "same-origin",
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

async function readJson(response: Response): Promise<JsonRecord> {
  try {
    const data: unknown = await response.json();
    return data && typeof data === "object" ? (data as JsonRecord) : {};
  } catch {
    return {};
  }
}

function getRequestId(data: JsonRecord, response: Response): string | null {
  if (typeof data.request_id === "string") {
    return data.request_id;
  }
  const metadata = data.metadata;
  if (
    metadata &&
    typeof metadata === "object" &&
    "request_id" in metadata &&
    typeof metadata.request_id === "string"
  ) {
    return metadata.request_id;
  }
  return response.headers.get("dg-request-id");
}

function getApiError(data: JsonRecord, fallback: string): string {
  if (typeof data.error === "string") {
    return data.error;
  }
  if (typeof data.err_msg === "string") {
    return data.err_msg;
  }
  if (typeof data.message === "string") {
    return data.message;
  }
  return fallback;
}

export function InAppTranscriber() {
  const [state, setState] = useState<TranscriptionState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [languageHint, setLanguageHint] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const recordingFailedRef = useRef(false);

  function clearRecordingResources() {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  }

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
      clearRecordingResources();
    };
  }, []);

  async function reconcileUsage(reservationId: string, requestId: string): Promise<void> {
    const response = await fetchWithTimeout(
      "/api/transcription/reconcile",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId, requestId }),
      },
      12_000,
    );
    const data = await readJson(response);
    if (!response.ok) {
      throw new Error(getApiError(data, "Usage could not be reconciled."));
    }
  }

  async function transcribe(blob: Blob) {
    if (blob.size === 0) {
      setState("error");
      setErrorMessage("No audio was captured. Try recording again.");
      return;
    }
    if (blob.size > MAX_AUDIO_BYTES) {
      setState("error");
      setErrorMessage("This recording is too large to transcribe. Try a shorter recording.");
      return;
    }
    const contentType = (blob.type.split(";", 1)[0] ?? "").trim().toLowerCase();
    if (!/^audio\/(webm|mp4|ogg|wav)$/.test(contentType)) {
      setState("error");
      setErrorMessage("This browser returned an unsupported recording format.");
      return;
    }

    setState("processing");
    setErrorMessage("");
    setNotice("");
    setTranscript("");
    setCopied(false);

    try {
      const authorizationResponse = await fetchWithTimeout(
        "/api/transcription/authorize",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
        },
        12_000,
      );
      const authorization = await readJson(authorizationResponse);
      if (!authorizationResponse.ok) {
        throw new Error(
          getApiError(authorization, "Unable to authorize this transcription."),
        );
      }
      if (
        typeof authorization.accessToken !== "string" ||
        typeof authorization.reservationId !== "string"
      ) {
        throw new Error("Svaram returned an invalid transcription authorization.");
      }

      const deepgramUrl = new URL("https://api.deepgram.com/v1/listen");
      deepgramUrl.searchParams.set("model", "nova-3");
      deepgramUrl.searchParams.set("language", "multi");
      if (languageHint) {
        deepgramUrl.searchParams.set("language_hint", languageHint);
      }
      deepgramUrl.searchParams.set("smart_format", "true");
      deepgramUrl.searchParams.set("punctuate", "true");
      deepgramUrl.searchParams.set("mip_opt_out", "true");
      deepgramUrl.searchParams.set("tag", `svaram-${authorization.reservationId}`);

      const transcriptionResponse = await fetchWithTimeout(
        deepgramUrl,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${authorization.accessToken}`,
            "Content-Type": contentType,
          },
          body: blob,
        },
        120_000,
      );
      const result = await readJson(transcriptionResponse);
      const requestId = getRequestId(result, transcriptionResponse);
      let reconciliationWarning = "";

      if (requestId) {
        try {
          await reconcileUsage(authorization.reservationId, requestId);
        } catch {
          reconciliationWarning =
            "Usage could not be reconciled yet; it will remain reserved until retried.";
        }
      } else {
        reconciliationWarning = "Deepgram returned no request ID, so usage could not be verified.";
      }

      if (!transcriptionResponse.ok) {
        throw new Error(
          `${getApiError(result, `Deepgram request failed (${transcriptionResponse.status}).`)}${
            reconciliationWarning ? ` ${reconciliationWarning}` : ""
          }`,
        );
      }

      const results = result.results;
      const channels =
        results && typeof results === "object" && "channels" in results
          ? results.channels
          : undefined;
      const firstChannel = Array.isArray(channels) ? channels[0] : undefined;
      const alternatives =
        firstChannel && typeof firstChannel === "object" && "alternatives" in firstChannel
          ? firstChannel.alternatives
          : undefined;
      const firstAlternative = Array.isArray(alternatives) ? alternatives[0] : undefined;
      const text =
        firstAlternative &&
        typeof firstAlternative === "object" &&
        "transcript" in firstAlternative &&
        typeof firstAlternative.transcript === "string"
          ? firstAlternative.transcript.trim()
          : "";

      if (!text) {
        throw new Error("No speech was recognized in that recording.");
      }

      setTranscript(text);
      setState("complete");
      if (reconciliationWarning) {
        setNotice(reconciliationWarning);
      }
    } catch (error) {
      setState("error");
      setErrorMessage(
        error instanceof Error ? error.message : "Transcription failed. Try again.",
      );
    }
  }

  async function startRecording() {
    setErrorMessage("");
    setNotice("");
    setTranscript("");
    setCopied(false);
    setElapsedSeconds(0);
    cancelledRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setState("error");
      setErrorMessage("This browser does not support microphone recording on this page.");
      return;
    }

    setState("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (cancelledRef.current) {
        return;
      }
      setState("error");
      setErrorMessage(getMicrophoneError(error));
      return;
    }
    if (cancelledRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    const requestedMimeType = getRecordingMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(
        stream,
        requestedMimeType ? { mimeType: requestedMimeType } : undefined,
      );
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      setState("error");
      setErrorMessage(getMicrophoneError(error));
      return;
    }

    streamRef.current = stream;
    recorderRef.current = recorder;
    chunksRef.current = [];
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    });
    recorder.addEventListener("error", () => {
      recordingFailedRef.current = true;
      clearRecordingResources();
      setState("error");
      setErrorMessage("The browser reported an audio recording error. Try again.");
    });
    recorder.addEventListener("stop", () => {
      clearRecordingResources();
      if (cancelledRef.current || recordingFailedRef.current) {
        chunksRef.current = [];
        return;
      }
      const blob = new Blob(chunksRef.current, {
        type: recorder.mimeType || requestedMimeType,
      });
      chunksRef.current = [];
      void transcribe(blob);
    });

    try {
      recordingFailedRef.current = false;
      recorder.start();
      setState("recording");
      intervalRef.current = window.setInterval(
        () => setElapsedSeconds((seconds) => Math.min(MAX_RECORDING_SECONDS, seconds + 1)),
        1_000,
      );
      stopTimerRef.current = window.setTimeout(
        () => recorder.stop(),
        MAX_RECORDING_SECONDS * 1_000,
      );
    } catch (error) {
      clearRecordingResources();
      setState("error");
      setErrorMessage(getMicrophoneError(error));
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
  }

  async function copyTranscript() {
    try {
      await navigator.clipboard.writeText(transcript);
      setCopied(true);
      setErrorMessage("");
    } catch {
      setErrorMessage("Copy failed. Select the transcript and copy it manually.");
    }
  }

  const recording = state === "recording";
  const busy = state === "requesting" || state === "processing";
  const status =
    state === "requesting"
      ? "Waiting for microphone permission…"
      : recording
        ? `Recording ${formatTime(elapsedSeconds)} / ${formatTime(MAX_RECORDING_SECONDS)}`
        : state === "processing"
          ? "Transcribing your recording…"
          : state === "complete"
            ? "Transcript ready."
            : "Your microphone starts only when you press record.";

  return (
    <div className="transcription-card">
      <div className="transcription-controls">
        <div className={`record-indicator${recording ? " is-recording" : ""}`}>
          <span aria-hidden="true" />
          <span>{recording ? "Recording" : busy ? "Working" : "Ready"}</span>
        </div>
        <button
          className={`button transcription-record-button${recording ? " is-recording" : ""}`}
          disabled={busy}
          onClick={recording ? stopRecording : startRecording}
          type="button"
        >
          <span aria-hidden="true">{recording ? "■" : "●"}</span>
          {recording ? "Stop recording" : busy ? "Please wait…" : "Start recording"}
        </button>
        <p className="transcription-status" aria-live="polite" role="status">{status}</p>
      </div>
      <div className="transcription-language-settings">
        <label htmlFor="transcription-language">Language preference</label>
        <select
          id="transcription-language"
          aria-describedby="transcription-language-help"
          disabled={busy || recording}
          onChange={(event) => setLanguageHint(event.target.value)}
          value={languageHint}
        >
          <option value="">Auto-detect multilingual</option>
          {NOVA3_LANGUAGE_HINTS.map(({ code, name }) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </select>
        <p id="transcription-language-help">
          This prioritizes your selection; Nova-3 can still recognize other supported languages
          and code-switching.
        </p>
      </div>

      {errorMessage && <p className="transcription-error" role="alert">{errorMessage}</p>}
      {notice && <p className="transcription-notice" role="status">{notice}</p>}

      <section className="transcription-result" aria-labelledby="transcription-result-heading">
        <div className="section-heading">
          <div>
            <p className="account-label">Your recording</p>
            <h2 id="transcription-result-heading">Transcript</h2>
          </div>
          <button
            className="button button-outline button-small"
            disabled={!transcript}
            onClick={copyTranscript}
            type="button"
          >
            {copied ? "Copied" : "Copy text"}
          </button>
        </div>
        <textarea
          aria-label="Transcription result"
          className="transcription-text"
          placeholder="Your transcript will appear here."
          readOnly
          value={transcript}
        />
      </section>
    </div>
  );
}
