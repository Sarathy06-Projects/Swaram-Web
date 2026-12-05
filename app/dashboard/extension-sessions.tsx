"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type ExtensionSession = {
  id: string;
  createdAt: string;
  expiresAt: string;
};

type SessionsResponse = {
  sessions?: ExtensionSession[];
  error?: string;
};

export function ExtensionSessions() {
  const [sessions, setSessions] = useState<ExtensionSession[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadSessions = useCallback(async () => {
    try {
      const response = await fetch("/api/extension/sessions", { cache: "no-store" });
      const result = (await response.json()) as SessionsResponse;
      if (!response.ok) {
        setError(result.error ?? "Unable to load connected extensions.");
        return;
      }
      setSessions(result.sessions ?? []);
      setError("");
    } catch {
      setError("Unable to load connected extensions. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function revoke(sessionId: string) {
    setError("");
    try {
      const response = await fetch("/api/extension/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Unable to revoke this extension.");
        return;
      }
      setSessions((current) => current.filter((session) => session.id !== sessionId));
    } catch {
      setError("Unable to revoke this extension. Check your connection.");
    }
  }

  return (
    <section className="extension-sessions">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Browser access</p>
          <h2>Connected extensions</h2>
        </div>
        <Link className="button button-compact" href="/extension/pair">
          Pair extension
        </Link>
      </div>
      {loading ? (
        <p className="account-note">Loading connected extensions…</p>
      ) : sessions.length === 0 ? (
        <p className="account-note">No browser extensions are connected.</p>
      ) : (
        <ul className="session-list">
          {sessions.map((session) => (
            <li className="session-row" key={session.id}>
              <div>
                <strong>Svaram browser extension</strong>
                <span>Expires {new Date(session.expiresAt).toLocaleDateString()}</span>
              </div>
              <button
                className="button button-danger"
                onClick={() => void revoke(session.id)}
                type="button"
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
