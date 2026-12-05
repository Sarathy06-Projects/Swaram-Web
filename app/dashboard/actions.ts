"use server";

import { auth } from "@/lib/auth/server";
import type { AuthActionState } from "@/lib/auth/action-state";
import { redirect } from "next/navigation";

export async function signOut(
  _previousState: AuthActionState,
  _formData: FormData,
): Promise<AuthActionState> {
  const { error } = await auth.signOut();
  if (error) {
    return { error: error.message || "Unable to sign out. Please try again." };
  }

  redirect("/");
}
