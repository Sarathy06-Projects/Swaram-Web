import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <main className="auth-shell">
      <Link className="brand auth-brand" href="/">
        <span className="brand-mark" aria-hidden="true">s</span>
        <span>Svaram</span>
      </Link>
      <section className="auth-card">
        <p className="eyebrow">Welcome back</p>
        <h1>Sign in to Svaram</h1>
        <p className="auth-description">Pick up where your voice left off.</p>
        <SignInForm />
      </section>
      <p className="auth-privacy">Your account is protected with secure, managed authentication.</p>
    </main>
  );
}
