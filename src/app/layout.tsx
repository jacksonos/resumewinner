import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { LangProvider } from "./_lib/LangProvider";
import Nav from "./Nav";
import SkipLink from "./SkipLink";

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
  description: "Bóveda local de tu trayectoria profesional para generar un CV a medida de cada oferta",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <LangProvider>
          <SkipLink />
          {/* usePathname may suspend on dynamic routes under cacheComponents */}
          <Suspense fallback={<header className="site-header"><div className="inner"><span className="brand">Career Vault</span></div></header>}>
            <Nav />
          </Suspense>
          {children}
        </LangProvider>
      </body>
    </html>
  );
}
