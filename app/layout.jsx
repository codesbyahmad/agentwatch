import "./globals.css";

export const metadata = {
  title: "AgentWatch — Stop rogue AI agents before they leak data",
  description:
    "AgentWatch checks every AI tool call before it runs: HMAC-signed requests, secret redaction, causal taint tracking, a fail-closed judge, and a SHA-256 hash-chained audit log.",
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
