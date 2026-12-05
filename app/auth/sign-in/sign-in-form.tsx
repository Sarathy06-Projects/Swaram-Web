"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { AuthActionState } from "@/lib/auth/action-state";
import { signInWithEmail } from "./actions";

const initialState: AuthActionState = { error: null };

export function SignInForm({ returnTo }: { returnTo?: string }) {
  const [state, formAction, isPending] = useActionState(signInWithEmail, initialState);

  return (
    <form className="auth-form" action={formAction}>
      {returnTo && <input name="returnTo" type="hidden" value={returnTo} />}
      <label className="field">
        <span>Email address</span>
        <input autoComplete="email" autoFocus name="email" required type="email" />
      </label>
      <label className="field">
        <span>Password</span>
        <input autoComplete="current-password" name="password" required type="password" />
      </label>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <button className="button button-full" disabled={isPending} type="submit">
        {isPending ? "Signing in…" : "Sign in"}
      </button>
      <p className="auth-switch">
        New to Svaram? <Link href="/auth/sign-up">Create an account</Link>
      </p>
    </form>
  );
}
