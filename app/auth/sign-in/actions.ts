"use server";

import { auth } from "@/lib/auth/server";
import type { AuthActionState } from "@/lib/auth/action-state";
import { redirect } from "next/navigation";

export async function signInWithEmail(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");
  const returnToValue = formData.get("returnTo");

  if (typeof emailValue !== "string" || typeof passwordValue !== "string") {
    return { error: "Enter your email and password." };
  }

  const email = emailValue.trim().toLowerCase();
  if (!email || !email.includes("@") || !passwordValue) {
    return { error: "Enter a valid email and password." };
  }

  const { error } = await auth.signIn.email({
    email,
    password: passwordValue,
  });

  if (error) {
    return { error: error.message || "Unable to sign in. Check your details and try again." };
  }

  const returnTo =
    typeof returnToValue === "string" &&
    returnToValue.startsWith("/") &&
    !returnToValue.startsWith("//") &&
    !returnToValue.includes("\\") &&
    !/[\r\n]/.test(returnToValue)
      ? returnToValue
      : "/dashboard";

  redirect(returnTo);
}
