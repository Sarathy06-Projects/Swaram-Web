import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";
import { SignOutButton } from "./sign-out-button";
import { ExtensionSessions } from "./extension-sessions";

export const metadata: Metadata = { title: "Dashboard" };

async function DashboardContent() {
  await connection();
  const { data: session, error } = await auth.getSession();

  if (error) {
    throw new Error(`Unable to load your session: ${error.message}`);
  }
  if (!session?.user) {
    redirect("/auth/sign-in");
  }

  return (
    <section className="dashboard-content">
      <p className="eyebrow">Your workspace</p>
      <h1>Welcome, {session.user.name || "there"}.</h1>
      <p className="hero-copy">
        Transcribe right here, or use the separate browser extension to dictate anywhere you write.
      </p>
      <div className="hero-actions dashboard-actions">
        <Link className="button" href="/dashboard/transcribe">Open voice-to-text</Link>
      </div>
      <div className="account-card">
        <span className="account-label">Signed in as</span>
        <strong>{session.user.email}</strong>
        <span className="account-note">Your account is managed securely by Neon Auth.</span>
      </div>
      <ExtensionSessions />
    </section>
  );
}

export default function DashboardPage() {
  return (
    <main className="dashboard-shell">
      <header className="site-header">
        <a className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">s</span>
          <span>Svaram</span>
        </a>
        <SignOutButton />
      </header>
      <DashboardContent />
    </main>
  );
}
