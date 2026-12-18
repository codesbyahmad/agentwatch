import "./globals.css";

export const metadata = {
  title: "AgentWatch — Behavioral Firewall for AI Agents",
  description:
    "Stop rogue AI agents and bot swarms before they leak data. HMAC-signed telemetry, causal taint tracking, fail-closed inspection, and a tamper-evident hash chain.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3ede3" },
    { media: "(prefers-color-scheme: dark)", color: "#080d1a" },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
