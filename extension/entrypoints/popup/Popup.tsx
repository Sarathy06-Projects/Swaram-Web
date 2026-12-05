import { useState } from "react";

const APP_URL = (import.meta.env.WXT_APP_URL || "https://svaram.app").replace(/\/$/, "");

export default function Popup() {
  const [message, setMessage] = useState("");

  async function toggleBar() {
    const result = await browser.runtime.sendMessage({ type: "TOGGLE_FLOATING_BAR" });
    if (!result?.ok) {
      setMessage(result?.message ?? "Open a regular webpage to use the voice bar.");
    } else {
      window.close();
    }
  }

  async function openApp() {
    await browser.tabs.create({ url: `${APP_URL}/auth/sign-in?source=extension` });
  }

  return (
    <main className="popup">
      <header className="brand">
        <span className="brand-mark" aria-hidden="true">S</span>
        <div>
          <strong>Svaram</strong>
          <span>Voice typing</span>
        </div>
      </header>

      <section className="connection" aria-live="polite">
        <span className="status-dot" />
        <div>
          <strong>Account not connected</strong>
          <p>Sign in to Svaram before using transcription.</p>
        </div>
      </section>

      <button className="primary" type="button" onClick={openApp}>
        Sign in to Svaram
      </button>
      <button className="secondary" type="button" onClick={toggleBar}>
        Show voice bar <kbd>Alt</kbd><span>+</span><kbd>Space</kbd>
      </button>
      {message && <p className="message" role="status">{message}</p>}
      <p className="footnote">Microphone access activates after account pairing.</p>
    </main>
  );
}
