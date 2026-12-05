import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

type SignInPageProps = {
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;
  const returnTo = Array.isArray(params.returnTo) ? params.returnTo[0] : params.returnTo;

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
        <SignInForm returnTo={returnTo} />
      </section>
      <p className="auth-privacy">Your account is protected with secure, managed authentication.</p>
    </main>
  );
}
