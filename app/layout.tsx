import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Svaram — Your voice, everywhere you type",
    template: "%s | Svaram",
  },
  description:
    "Turn natural speech into text across your browser with Svaram.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
