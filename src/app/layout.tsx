import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { LangProvider } from "./_lib/LangProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Career Vault",
  description: "Local-first resume vault that never claims unconfirmed facts",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <LangProvider>
        <nav>
          <Link href="/">Home</Link> | <Link href="/vault">Vault</Link> | <Link href="/interview">Interview</Link> |{" "}
          <Link href="/offers/new">New offer</Link> | <Link href="/versions">Versions</Link>
        </nav>
        {children}
        </LangProvider>
      </body>
    </html>
  );
}
