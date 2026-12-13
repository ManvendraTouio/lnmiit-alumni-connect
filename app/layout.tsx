import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "LNMIIT Alumni Network",
  description: "WhatsApp-first alumni network: student reps, the alumni association and the founder network.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,500;8..60,600&display=swap"
        />
      </head>
      <body>
        <div className="shell">
          <nav className="side">
            <div className="brand">
              <small>LNMIIT</small>
              Alumni Network
            </div>
            <Link href="/">Dashboard</Link>
            <Link href="/simulator">WhatsApp simulator</Link>
            <Link href="/alumni">Founder directory</Link>
            <Link href="/templates">WhatsApp templates</Link>
          </nav>
          <main className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}
