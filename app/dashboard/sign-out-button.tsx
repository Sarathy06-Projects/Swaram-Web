"use client";

import { useActionState } from "react";
import type { AuthActionState } from "@/lib/auth/action-state";
import { signOut } from "./actions";

const initialState: AuthActionState = { error: null };

export function SignOutButton() {
  const [state, formAction, isPending] = useActionState(signOut, initialState);

  return (
    <form action={formAction}>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <button className="button button-outline" disabled={isPending} type="submit">
        {isPending ? "Signing out…" : "Sign out"}
      </button>
    </form>
  );
}
