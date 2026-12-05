import { useEffect, useState } from "react";

const APP_URL = (import.meta.env.WXT_APP_URL || "https://swaram-one.vercel.app").replace(/\/$/, "");

export default function Popup() {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pairCode, setPairCode] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void browser.runtime
      .sendMessage({ type: "GET_EXTENSION_SESSION" })
      .then((result) => {
        setConnected(Boolean(result?.ok && result?.data?.connected));
        if (!result?.ok && result?.message) setMessage(result.message);
      })
      .catch(() => setMessage("Unable to check the extension connection."))
      .finally(() => setLoading(false));
  }, []);

  async function toggleBar() {
    const result = await browser.runtime.sendMessage({ type: "TOGGLE_FLOATING_BAR" });
    if (!result?.ok) {
      setMessage(result?.message ?? "Open a regular webpage to use the voice bar.");
    } else {
      window.close();
    }
  }

  async function openApp() {
    await browser.tabs.create({ url: `${APP_URL}/extension/pair` });
  }

  async function connect() {
    setPending(true);
    setMessage("");
    try {
      const result = await browser.runtime.sendMessage({
        type: "PAIR_EXTENSION",
        code: pairCode.trim(),
      });
      if (!result?.ok) {
        setMessage(result?.message ?? "Unable to pair this extension.");
        return;
      }
      setConnected(true);
      setPairCode("");
      setMessage("Extension connected. You can start recording.");
    } catch {
      setMessage("Unable to pair this extension. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function signOut() {
    setPending(true);
    setMessage("");
    try {
      const result = await browser.runtime.sendMessage({ type: "SIGN_OUT_EXTENSION" });
      if (!result?.ok) {
        setMessage(result?.message ?? "Unable to revoke this extension session.");
        return;
      }
      setConnected(false);
      setMessage("Extension disconnected.");
    } catch {
      setMessage("Unable to disconnect. Check your connection and try again.");
    } finally {
      setPending(false);
    }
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

      <section className={`connection${connected ? " connected" : ""}`} aria-live="polite">
        <span className="status-dot" />
        <div>
          <strong>
            {loading ? "Checking connection…" : connected ? "Account connected" : "Account not connected"}
          </strong>
          <p>{connected ? "Your browser is paired with Svaram." : "Pair with Svaram before transcribing."}</p>
        </div>
      </section>

      {connected ? (
        <>
          <button className="primary" disabled={pending || loading} type="button" onClick={toggleBar}>
            Show voice bar <kbd>Alt</kbd><span>+</span><kbd>Space</kbd>
          </button>
          <button className="secondary" disabled={pending} type="button" onClick={signOut}>
            {pending ? "Disconnecting…" : "Disconnect extension"}
          </button>
        </>
      ) : (
        <>
          <button className="primary" disabled={loading} type="button" onClick={openApp}>
            Open secure pairing page
          </button>
          <form
            className="pair-form"
            onSubmit={(event) => {
              event.preventDefault();
              void connect();
            }}
          >
            <label htmlFor="pair-code">One-time pairing code</label>
            <input
              autoComplete="one-time-code"
              id="pair-code"
              maxLength={32}
              onChange={(event) => setPairCode(event.target.value)}
              placeholder="Paste code from Svaram"
              value={pairCode}
            />
            <button className="secondary" disabled={pending || pairCode.trim().length !== 32} type="submit">
              {pending ? "Connecting…" : "Connect extension"}
            </button>
          </form>
        </>
      )}
      {message && <p className="message" role="status">{message}</p>}
      <p className="footnote">Microphone access starts only when you press the record button.</p>
    </main>
  );
}
