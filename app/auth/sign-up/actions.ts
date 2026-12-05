"use server";

import { auth } from "@/lib/auth/server";
import type { AuthActionState } from "@/lib/auth/action-state";
import { redirect } from "next/navigation";

export async function signUpWithEmail(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const nameValue = formData.get("name");
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");

  if (
    typeof nameValue !== "string" ||
    typeof emailValue !== "string" ||
    typeof passwordValue !== "string"
  ) {
    return { error: "Complete all fields to create your account." };
  }

  const name = nameValue.trim();
  const email = emailValue.trim().toLowerCase();
  const password = passwordValue;

  if (!name || name.length > 100) {
    return { error: "Enter a name between 1 and 100 characters." };
  }
  if (!email || !email.includes("@")) {
    return { error: "Enter a valid email address." };
  }
  if (password.length < 8 || password.length > 128) {
    return { error: "Choose a password between 8 and 128 characters." };
  }

  const { error } = await auth.signUp.email({ email, name, password });

  if (error) {
    return { error: error.message || "Unable to create your account. Try again." };
  }

  redirect("/dashboard");
}
