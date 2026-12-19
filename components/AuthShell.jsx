import Link from "next/link";
import { ArrowLeft, Check, ChevronDown, ShieldCheck } from "lucide-react";
import Logo from "./Logo";

const HIGHLIGHTS = [
  {
    title: "Every call is checked first",
    text: "Agents can only use the tools you approved.",
  },
  {
    title: "Leaks are stopped in real time",
    text: "Once a session reads untrusted content, outbound calls are blocked.",
  },
  {
    title: "Nothing fails open",
    text: "If a safety check is unsure, the action is blocked.",
  },
];

const SAFEGUARDS = [
  "Capability JWTs are scoped to one agent, one session, and an explicit tool allowlist, with per-token revocation via jti.",
  "Requests are HMAC-SHA256 signed with a ±30s replay window and strictly increasing sequence numbers.",
  "Secrets and PII are redacted before storage or any LLM call; timeouts and malformed judge output fail closed.",
  "Stored events are SHA-256 hash-chained so tampering with history is immediately detectable.",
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
            AgentWatch sits between your AI agents and the tools they call —
            catching runaway loops, hidden injections, and data leaks before
            anything leaves your walls.
          </p>

          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <Check size={13} strokeWidth={2.8} />
                </span>
                <div>
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p
                    className="mt-0.5 text-sm leading-relaxed"
                    style={{ color: "var(--muted)" }}
                  >
                    {item.text}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="aw-card aw-card-soft mt-9 max-w-lg p-4">
            <div
              className="flex items-center gap-2 text-xs font-semibold"
              style={{ color: "var(--muted)" }}
            >
              <ShieldCheck size={14} style={{ color: "var(--accent)" }} />
              EXAMPLE VERDICT
            </div>
            <div className="mt-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Outbound data transfer stopped</p>
                <p
                  className="mt-1 text-xs leading-relaxed"
                  style={{ color: "var(--muted)" }}
                >
                  This session had just read an untrusted web page, so AgentWatch
                  blocked the follow-up outbound request.
                </p>
              </div>
              <span className="aw-badge aw-badge-blocked">Blocked</span>
            </div>
          </div>

          <details className="group mt-6 max-w-lg">
            <summary
              className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold"
              style={{ color: "var(--muted)" }}
            >
              <ChevronDown
                size={14}
                className="transition-transform group-open:rotate-180"
              />
              Technical safeguards
            </summary>
            <ul
              className="mt-2 space-y-1.5 text-xs leading-relaxed"
              style={{ color: "var(--muted)" }}
            >
              {SAFEGUARDS.map((item) => (
                <li key={item} className="flex gap-2">
                  <span aria-hidden="true">·</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </details>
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
