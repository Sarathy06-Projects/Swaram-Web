import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";
import { SignOutButton } from "../sign-out-button";
import { InAppTranscriber } from "./in-app-transcriber";

export const metadata: Metadata = { title: "Voice to text" };

export default async function TranscribePage() {
  await connection();
  const { data: session, error } = await auth.getSession();

  if (error) {
    throw new Error(`Unable to load your session: ${error.message}`);
  }
  if (!session?.user) {
    redirect("/auth/sign-in?returnTo=%2Fdashboard%2Ftranscribe");
  }

  return (
    <main className="dashboard-shell">
      <header className="site-header">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">s</span>
          <span>Svaram</span>
        </Link>
        <div className="header-actions">
          <Link className="text-link" href="/dashboard">Dashboard</Link>
          <SignOutButton />
        </div>
      </header>
      <section className="transcribe-page">
        <p className="eyebrow"><span className="eyebrow-dot" /> In-app voice typing</p>
        <h1>Speak, and get text.</h1>
        <p className="hero-copy">
          Record here after signing in. No browser extension or pairing is needed.
        </p>
        <InAppTranscriber />
        <p className="transcription-privacy">
          Recording starts only when you press the button. Audio is sent directly to Deepgram
          for transcription and is not uploaded to Svaram.
        </p>
      </section>
    </main>
  );
}
