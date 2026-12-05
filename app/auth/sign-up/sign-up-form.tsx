"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUpWithEmail } from "./actions";
import type { AuthActionState } from "@/lib/auth/action-state";

const initialState: AuthActionState = { error: null };

export function SignUpForm() {
  const [state, formAction, isPending] = useActionState(signUpWithEmail, initialState);

  return (
    <form className="auth-form" action={formAction}>
      <label className="field">
        <span>Your name</span>
        <input autoComplete="name" autoFocus maxLength={100} name="name" required />
      </label>
      <label className="field">
        <span>Email address</span>
        <input autoComplete="email" name="email" required type="email" />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          name="password"
          required
          type="password"
        />
        <small>Use at least 8 characters.</small>
      </label>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <button className="button button-full" disabled={isPending} type="submit">
        {isPending ? "Creating account…" : "Create account"}
      </button>
      <p className="auth-switch">
        Already have an account? <Link href="/auth/sign-in">Sign in</Link>
      </p>
      <p className="legal-copy">
        Terms of Service and Privacy Policy links must be added before public launch.
      </p>
    </form>
  );
}
