import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";
import { PairCode } from "./pair-code";

export const metadata: Metadata = { title: "Pair your extension" };

export default async function ExtensionPairPage() {
  await connection();
  const { data: session, error } = await auth.getSession();

  if (error) {
    throw new Error(`Unable to load your session: ${error.message}`);
  }
  if (!session?.user) {
    redirect("/auth/sign-in?returnTo=%2Fextension%2Fpair");
  }

  return (
    <main className="auth-shell">
      <Link className="brand auth-brand" href="/">
        <span className="brand-mark" aria-hidden="true">s</span>
        <span>Svaram</span>
      </Link>
      <section className="auth-card">
        <p className="eyebrow">Browser extension</p>
        <h1>Connect this browser</h1>
        <p className="auth-description">
          Generate a one-time code, then enter it in the Svaram extension popup.
          The code expires after five minutes.
        </p>
        <PairCode />
      </section>
    </main>
  );
}
