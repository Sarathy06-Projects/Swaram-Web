import { useState, type PointerEvent as ReactPointerEvent } from "react";

export default function VoiceBar() {
  const [position, setPosition] = useState({ right: 28, bottom: 28 });
  const [dragging, setDragging] = useState(false);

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

  return (
    <aside
      className="svaram-bar"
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
        <small>Pairing required; transcription disabled</small>
      </span>
      <button
        className="mic-button"
        type="button"
        disabled
        aria-label="Transcription disabled until account pairing is available"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z" />
          <path d="M19 11a7 7 0 0 1-14 0M12 18v4m-4 0h8" />
        </svg>
      </button>
    </aside>
  );
}
