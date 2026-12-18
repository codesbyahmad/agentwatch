import Link from "next/link";
import { ArrowLeft, Check, ShieldCheck } from "lucide-react";
import Logo from "./Logo";

const HIGHLIGHTS = [
  {
    title: "Signed telemetry",
    text: "HMAC-SHA256 signatures with a ±30s replay window and monotonic sequence numbers.",
  },
  {
    title: "Causal taint tracking",
    text: "Once a session reads untrusted external data, egress tools are blocked.",
  },
  {
    title: "Fail-closed by design",
    text: "If the AI judge times out or returns malformed output, the action is blocked.",
  },
];

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="aw-shell-bg min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:gap-16 lg:py-10">
        <div className="mb-8 flex items-center justify-between lg:hidden">
          <Logo />
          <Link href="/" className="aw-btn aw-btn-ghost aw-btn-sm">
            <ArrowLeft size={15} />
            Home
          </Link>
        </div>

        <aside className="hidden flex-1 lg:block">
          <Logo />
          <h2 className="aw-display mt-9 text-[2.6rem] font-semibold leading-[1.08]">
            Your agents move fast.
            <br />
            <span style={{ color: "var(--accent)" }}>Your guardrails should too.</span>
          </h2>
          <p
            className="mt-5 max-w-lg text-[0.95rem] leading-relaxed"
            style={{ color: "var(--muted)" }}
          >
            AgentWatch inspects every agent tool call before it executes —
            catching runaway scraper loops, indirect prompt injections, and
            causal taint escalations before data leaves your walls.
          </p>

          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  <Check size={13} strokeWidth={2.8} />
                </span>
                <div>
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
                    {item.text}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="aw-card aw-card-soft mt-9 max-w-lg p-4">
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--muted)" }}>
              <ShieldCheck size={14} style={{ color: "var(--accent)" }} />
              LIVE VERDICT
            </div>
            <div className="mt-3 flex items-start justify-between gap-3">
              <div>
                <p className="aw-mono text-xs" style={{ color: "var(--ink)" }}>
                  http_post → attacker-collector.example
                </p>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                  Blocked because this session previously read untrusted external
                  content.
                </p>
              </div>
              <span className="aw-badge aw-badge-blocked">Blocked</span>
            </div>
          </div>
        </aside>

        <main className="w-full lg:max-w-md">
          <div className="aw-card aw-card-raised p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-bold">{title}</h1>
              <p className="mt-1.5 text-sm" style={{ color: "var(--muted)" }}>
                {subtitle}
              </p>
            </div>
            {children}
            {footer && (
              <div className="mt-6 text-center text-sm" style={{ color: "var(--muted)" }}>
                {footer}
              </div>
            )}
          </div>
          <p className="mt-4 text-center text-xs lg:hidden">
            <Link href="/" className="aw-link">
              ← Back to home
            </Link>
          </p>
        </main>
      </div>
    </div>
  );
}
