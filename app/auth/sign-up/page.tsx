import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <main className="auth-shell">
      <Link className="brand auth-brand" href="/">
        <span className="brand-mark" aria-hidden="true">s</span>
        <span>Svaram</span>
      </Link>
      <section className="auth-card">
        <p className="eyebrow">A better way to write</p>
        <h1>Create your account</h1>
        <p className="auth-description">Get started with Svaram in a few seconds.</p>
        <SignUpForm />
      </section>
      <p className="auth-privacy">Your account is protected with secure, managed authentication.</p>
    </main>
  );
}
