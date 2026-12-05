import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const MAX_RECORDING_SECONDS = 120;
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;
type VoiceState = "idle" | "recording" | "processing" | "complete" | "error";
type TranscriptionResult = {
  ok?: boolean;
  data?: {
    transcript?: unknown;
    usageWarning?: unknown;
  };
  message?: unknown;
};

function getMicrophoneErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Allow microphone access for this website in Chrome’s site settings, then try again.";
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

function getRecordingMimeType(): string {
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function findEditableTarget(element: Element | null): HTMLElement | null {
  if (!(element instanceof HTMLElement)) {
    return null;
  }
  const target = element.closest("textarea, input, [contenteditable]");
  if (!(target instanceof HTMLElement)) {
    return null;
  }
  if (target instanceof HTMLInputElement) {
    return ["text", "search", "url", "email", "tel"].includes(target.type) ? target : null;
  }
  return target instanceof HTMLTextAreaElement || target.isContentEditable ? target : null;
}

function insertAtSavedCursor(
  target: HTMLElement | null,
  range: Range | null,
  start: number | null,
  end: number | null,
  text: string,
): boolean {
  if (!target?.isConnected) {
    return false;
  }

  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const selectionStart = Math.min(start ?? target.value.length, target.value.length);
    const selectionEnd = Math.min(end ?? selectionStart, target.value.length);
    target.focus();
    target.setRangeText(text, selectionStart, selectionEnd, "end");
    target.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }),
    );
    return true;
  }

  if (!target.isContentEditable) {
    return false;
  }

  const selection = document.getSelection();
  if (!selection) {
    return false;
  }

  target.focus();
  if (range && range.startContainer.isConnected && target.contains(range.commonAncestorContainer)) {
    selection.removeAllRanges();
    selection.addRange(range);
  } else {
    const endRange = document.createRange();
    endRange.selectNodeContents(target);
    endRange.collapse(false);
    selection.removeAllRanges();
    selection.addRange(endRange);
  }

  const insertionRange = selection.getRangeAt(0);
  insertionRange.deleteContents();
  const textNode = document.createTextNode(text);
  insertionRange.insertNode(textNode);
  insertionRange.setStartAfter(textNode);
  insertionRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(insertionRange);
  target.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }),
  );
  return true;
}

export default function VoiceBar() {
  const [position, setPosition] = useState({ right: 28, bottom: 28 });
  const [dragging, setDragging] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingFailedRef = useRef(false);
  const stopTimerRef = useRef<number | null>(null);
  const recordingIntervalRef = useRef<number | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const selectionRangeRef = useRef<Range | null>(null);
  const selectionStartRef = useRef<number | null>(null);
  const selectionEndRef = useRef<number | null>(null);

  useEffect(() => {
    void browser.runtime
      .sendMessage({ type: "GET_EXTENSION_SESSION" })
      .then((result) => {
        setStatusMessage(
          result?.ok && result?.data?.connected
            ? "Ready — recording starts only when you click."
            : "Pair the extension from its popup before recording.",
        );
      })
      .catch(() => setStatusMessage("Unable to check the extension connection."));

    function rememberFocusedTarget() {
      const target = findEditableTarget(document.activeElement);
      if (!target) {
        return;
      }
      targetRef.current = target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        selectionStartRef.current = target.selectionStart;
        selectionEndRef.current = target.selectionEnd;
        selectionRangeRef.current = null;
      } else {
        const selection = document.getSelection();
        selectionRangeRef.current =
          selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
        selectionStartRef.current = null;
        selectionEndRef.current = null;
      }
    }

    document.addEventListener("focusin", rememberFocusedTarget, true);
    return () => {
      document.removeEventListener("focusin", rememberFocusedTarget, true);
      recordingFailedRef.current = true;
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
      if (recordingIntervalRef.current !== null) {
        window.clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function startDragging(event: ReactPointerEvent<HTMLButtonElement>) {
    const startX = event.clientX;
    const startY = event.clientY;
    const startPosition = position;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);

    function move(moveEvent: globalThis.PointerEvent) {
      setPosition({
        right: Math.max(8, startPosition.right - (moveEvent.clientX - startX)),
        bottom: Math.max(8, startPosition.bottom - (moveEvent.clientY - startY)),
      });
    }

    function stop() {
      setDragging(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    }

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
  }

  function rememberInsertionPoint() {
    const target = findEditableTarget(document.activeElement);
    if (!target) {
      return;
    }
    targetRef.current = target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      selectionStartRef.current = target.selectionStart;
      selectionEndRef.current = target.selectionEnd;
      selectionRangeRef.current = null;
    } else {
      const selection = document.getSelection();
      selectionRangeRef.current =
        selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
      selectionStartRef.current = null;
      selectionEndRef.current = null;
    }
  }

  async function transcribe(blob: Blob) {
    if (blob.size === 0) {
      setVoiceState("error");
      setErrorMessage("No audio was captured. Try recording again.");
      return;
    }
    if (blob.size > MAX_AUDIO_BYTES) {
      setVoiceState("error");
      setErrorMessage("This recording is too large to transcribe. Try a shorter recording.");
      return;
    }

    setVoiceState("processing");
    setStatusMessage("Transcribing with Deepgram Nova-3…");
    setErrorMessage("");
    setTranscript("");
    setCopied(false);

    try {
      const audioBase64 = arrayBufferToBase64(await blob.arrayBuffer());
      const result = (await browser.runtime.sendMessage({
        type: "TRANSCRIBE_AUDIO",
        audioBase64,
        mimeType: blob.type || "audio/webm",
      })) as TranscriptionResult;

      if (!result?.ok || typeof result.data?.transcript !== "string") {
        setVoiceState("error");
        setErrorMessage(
          typeof result?.message === "string"
            ? result.message
            : "Transcription failed. Try again.",
        );
        return;
      }

      const text = result.data.transcript.trim();
      setTranscript(text);
      const inserted = insertAtSavedCursor(
        targetRef.current,
        selectionRangeRef.current,
        selectionStartRef.current,
        selectionEndRef.current,
        text,
      );
      setVoiceState("complete");
      setStatusMessage(
        inserted ? "Transcript inserted at your cursor." : "Transcript ready to copy or insert.",
      );
      if (typeof result.data.usageWarning === "string") {
        setErrorMessage(result.data.usageWarning);
      }
    } catch {
      setVoiceState("error");
      setErrorMessage("Unable to reach the extension service. Try again.");
    }
  }

  async function startRecording() {
    setErrorMessage("");
    setStatusMessage("");
    setTranscript("");
    rememberInsertionPoint();

    let connection: { ok?: boolean; data?: { connected?: boolean } };
    try {
      connection = await browser.runtime.sendMessage({ type: "GET_EXTENSION_SESSION" });
    } catch {
      setVoiceState("error");
      setErrorMessage("Unable to validate the extension connection. Try again.");
      return;
    }
    if (!connection?.ok || !connection?.data?.connected) {
      setVoiceState("error");
      setErrorMessage("Pair the extension with your Svaram account before recording.");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceState("error");
      setErrorMessage("This browser does not support microphone recording on this page.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      setVoiceState("error");
      setErrorMessage(getMicrophoneErrorMessage(error));
      return;
    }

    const mimeType = getRecordingMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      setVoiceState("error");
      setErrorMessage(getMicrophoneErrorMessage(error));
      return;
    }

    streamRef.current = stream;
    recorderRef.current = recorder;
    chunksRef.current = [];
    recordingFailedRef.current = false;
    setElapsedSeconds(0);
    setVoiceState("recording");
    setStatusMessage("Recording — press stop when you’re done.");

    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    });
    recorder.addEventListener("error", () => {
      recordingFailedRef.current = true;
      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
      if (recordingIntervalRef.current !== null) {
        window.clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setVoiceState("error");
      setErrorMessage("The browser reported an audio recording error. Try again.");
    });
    recorder.addEventListener("stop", () => {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
      if (recordingIntervalRef.current !== null) {
        window.clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      if (recordingFailedRef.current) {
        chunksRef.current = [];
        return;
      }
      void transcribe(new Blob(chunksRef.current, { type: recorder.mimeType || mimeType }));
    });

    try {
      recorder.start(250);
      recordingIntervalRef.current = window.setInterval(
        () => setElapsedSeconds((current) => Math.min(MAX_RECORDING_SECONDS, current + 1)),
        1_000,
      );
      stopTimerRef.current = window.setTimeout(
        () => recorder.stop(),
        MAX_RECORDING_SECONDS * 1000,
      );
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setVoiceState("error");
      setErrorMessage(getMicrophoneErrorMessage(error));
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") {
      recorder.stop();
    }
  }

  async function copyTranscript() {
    try {
      await navigator.clipboard.writeText(transcript);
      setCopied(true);
    } catch {
      setErrorMessage("Copy failed. Select the transcript and copy it manually.");
    }
  }

  const statusText =
    voiceState === "recording"
      ? `Recording ${elapsedSeconds}s / ${MAX_RECORDING_SECONDS}s`
      : voiceState === "processing"
        ? "Processing audio…"
        : statusMessage || "Ready — recording starts only when you click.";

  return (
    <aside
      className={`svaram-bar${voiceState === "recording" ? " is-recording" : ""}`}
      style={{ right: position.right, bottom: position.bottom }}
      aria-label="Svaram voice bar"
    >
      <button
        className={`drag-handle${dragging ? " dragging" : ""}`}
        type="button"
        aria-label="Drag Svaram voice bar"
        onPointerDown={startDragging}
      >
        <span />
        <span />
        <span />
      </button>
      <span className="bar-brand" aria-hidden="true">S</span>
      <span className="bar-copy">
        <strong>Svaram</strong>
        <small aria-live="polite">{statusText}</small>
      </span>
      <button
        className={`mic-button${voiceState === "recording" ? " stop-button" : ""}`}
        type="button"
        disabled={voiceState === "processing"}
        aria-label={voiceState === "recording" ? "Stop recording" : "Start recording"}
        onPointerDownCapture={rememberInsertionPoint}
        onClick={() => {
          if (voiceState === "recording") {
            stopRecording();
          } else {
            void startRecording();
          }
        }}
      >
        {voiceState === "recording" ? (
          <span className="stop-icon" aria-hidden="true" />
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z" />
            <path d="M19 11a7 7 0 0 1-14 0M12 18v4m-4 0h8" />
          </svg>
        )}
      </button>
      {(transcript || errorMessage) && (
        <div className="bar-result" aria-live="polite">
          {transcript && <p>{transcript}</p>}
          {errorMessage && <small className="bar-error">{errorMessage}</small>}
          {transcript && (
            <button className="copy-button" type="button" onClick={() => void copyTranscript()}>
              {copied ? "Copied" : "Copy transcript"}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
