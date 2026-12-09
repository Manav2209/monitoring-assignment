import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SLA Lens — health-check monitoring",
  description:
    "Upload messy multi-agent health-check logs and inspect SLA availability, incidents, latency and data quality.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
