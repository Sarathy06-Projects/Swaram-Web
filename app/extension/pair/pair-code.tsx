"use client";

import { useState } from "react";

type PairCodeResponse = {
  code?: string;
  expiresAt?: string;
  error?: string;
};

export function PairCode() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function createCode() {
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/extension/pair-code", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = (await response.json()) as PairCodeResponse;
      if (!response.ok || !result.code) {
        setError(result.error ?? "Unable to create a pairing code.");
        return;
      }
      setCode(result.code);
    } catch {
      setError("Unable to reach Svaram. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      setError("Copy failed. Select and copy the code manually.");
    }
  }

  return (
    <div className="pairing-panel">
      {code ? (
        <>
          <label className="field">
            <span>One-time pairing code</span>
            <input readOnly value={code} />
          </label>
          <button className="button button-full" onClick={copyCode} type="button">
            Copy code
          </button>
        </>
      ) : (
        <button
          className="button button-full"
          disabled={pending}
          onClick={createCode}
          type="button"
        >
          {pending ? "Creating code…" : "Generate pairing code"}
        </button>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="account-note">Only enter this code in your own Svaram extension.</p>
    </div>
  );
}
