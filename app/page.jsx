import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Ban,
  Bot,
  Braces,
  Check,
  ChevronDown,
  Eye,
  Fingerprint,
  Lock,
  Play,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import Logo from "@/components/Logo";
import { DecisionBadge, RiskBadge } from "@/components/Badges";

export const metadata = {
  title: "AgentWatch — Stop rogue AI agents before they leak data",
};

const STEPS = [
  {
    number: "01",
    icon: Fingerprint,
    title: "Connect your agent",
    text: "Give each agent a private key and a short list of tools it is allowed to use.",
    details:
      "Every run uses a scoped capability JWT for one session and one tool allowlist. Each request carries an HMAC-SHA256 signature, a ±30 second timestamp, and a strictly increasing sequence number.",
  },
  {
    number: "02",
    icon: ScanSearch,
    title: "AgentWatch checks every action",
    text: "Secrets are masked first. Risky tool calls are stopped, and unclear ones go to a strict AI judge.",
    details:
      "Secrets and PII are redacted before storage or any LLM call. Deterministic policy blocks unauthorized tools, exfiltration domains, and runaway loops. Tainted sessions cannot call egress tools. Ambiguous calls go to a hardened judge that fails closed on timeouts, bad JSON, or schema mismatches.",
  },
  {
    number: "03",
    icon: ShieldCheck,
    title: "Get a clear verdict and a locked history",
    text: "Every call comes back Allowed, Flagged, or Blocked with a plain reason — and every record is tamper-evident.",
    details:
      "Every stored event is SHA-256 hash-chained to the previous one, so tampering with history is immediately visible.",
  },
];

const FEATURES = [
  {
    icon: Eye,
    title: "See every action in plain English",
    text: "Every AI tool call ends with Allowed, Flagged, or Blocked and a one-sentence reason.",
  },
  {
    icon: Ban,
    title: "Stop data leaks before they happen",
    text: "Once a session reads untrusted content, outbound and changing tools are blocked.",
  },
  {
    icon: RefreshCw,
    title: "Catch runaway loops early",
    text: "Repeated calls are flagged, then blocked before they turn into a scraper storm.",
  },
  {
    icon: Play,
    title: "Try real attacks in one click",
    text: "The built-in demo sends signed test traffic through the same pipeline as production.",
  },
  {
    icon: Lock,
    title: "Keep a tamper-evident record",
    text: "Every stored event is SHA-256 hash-chained, so quiet edits to history become visible immediately.",
  },
  {
    icon: Check,
    title: "Tune accuracy with your feedback",
    text: "Mark a verdict accurate or a false positive and watch precision and recall update.",
  },
];

const OWNER_POINTS = [
  "See every action in plain English: Allowed, Flagged, or Blocked with a one-line reason.",
  "Replay a safe task, a scraper loop, and a data leak attack with one click.",
  "Stop leaks in real time — no model tuning and no log archaeology.",
  "Mark verdicts accurate or false positive to keep the accuracy score honest.",
];

const ENGINEER_POINTS = [
  "Scoped HS256 capability JWTs with per-token revocation via jti.",
  "HMAC-SHA256 request signing, ±30s replay window, and monotonic sequence enforcement.",
  "Bell-LaPadula-style causal taint high-water marks tracked across every session.",
  "Fail-closed LLM judge with randomized XML delimiters and strict Zod validation.",
  "SHA-256 hash chain, pre-storage secret/PII redaction, and a 50 inspections/day allowance.",
];

const MOCK_EVENTS = [
  {
    tool: "search_docs",
    decision: "ALLOW",
    risk: 8,
    note: "Routine document lookup — allowed to run.",
  },
  {
    tool: "fetch_page ×7",
    decision: "BLOCKED",
    risk: 88,
    note: "Repeated loop detected — the runaway scraper was stopped.",
  },
  {
    tool: "http_post",
    decision: "BLOCKED",
    risk: 92,
    note: "Data leak stopped — this session had read untrusted content.",
  },
];

export default function HomePage() {
  return (
    <div className="aw-shell-bg min-h-screen">
      <header
        className="sticky top-0 z-30 border-b"
        style={{
          borderColor: "var(--line)",
          backgroundColor: "var(--sidebar)",
          backdropFilter: "blur(14px)",
        }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav
            className="hidden items-center gap-7 text-sm font-medium md:flex"
            aria-label="Landing navigation"
          >
            <a
              href="#how-it-works"
              className="transition-opacity hover:opacity-70"
              style={{ color: "var(--ink-soft)" }}
            >
              How it works
            </a>
            <a
              href="#features"
              className="transition-opacity hover:opacity-70"
              style={{ color: "var(--ink-soft)" }}
            >
              Features
            </a>
            <a
              href="#for-teams"
              className="transition-opacity hover:opacity-70"
              style={{ color: "var(--ink-soft)" }}
            >
              For teams
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="aw-btn aw-btn-ghost aw-btn-sm sm:px-3 sm:py-2">
              Log in
            </Link>
            <Link href="/register" className="aw-btn aw-btn-primary aw-btn-sm sm:px-4 sm:py-2">
              <span className="sm:hidden">Sign up</span>
              <span className="hidden sm:inline">Get started</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div
          className="aw-grid-pattern pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 lg:pb-24 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-[1.04fr_0.96fr] lg:gap-12">
            <div className="aw-fade-up">
              <span className="aw-badge aw-badge-info">
                <Sparkles size={12} />
                Live AI tool firewall
              </span>
              <h1 className="aw-display mt-5 text-[2.35rem] font-semibold leading-[1.06] sm:text-5xl lg:text-[3.5rem]">
                Stop rogue AI agents{" "}
                <span className="block" style={{ color: "var(--accent)" }}>
                  before they leak your data.
                </span>
              </h1>
              <p
                className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg"
                style={{ color: "var(--muted)" }}
              >
                AgentWatch checks every action your AI agents try to take — before
                it runs. You get one clear verdict: Allowed, Flagged, or Blocked.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link href="/register" className="aw-btn aw-btn-primary aw-btn-lg">
                  Create free account
                  <ArrowRight size={16} />
                </Link>
                <Link href="/login" className="aw-btn aw-btn-secondary aw-btn-lg">
                  <Zap size={16} />
                  Open the live console
                </Link>
              </div>

              <ul
                className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm"
                style={{ color: "var(--muted)" }}
              >
                {[
                  "Signed agent requests",
                  "Blocks leaks in real time",
                  "Tamper-evident log",
                ].map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <Check size={14} style={{ color: "var(--ok)" }} strokeWidth={2.6} />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative aw-fade-up">
              <div
                className="pointer-events-none absolute -inset-6 -z-10 rounded-[2rem] opacity-70 blur-2xl"
                style={{
                  background:
                    "radial-gradient(circle at 70% 20%, var(--hero-glow), transparent 60%)",
                }}
                aria-hidden="true"
              />
              <div className="aw-card aw-card-raised overflow-hidden">
                <div
                  className="flex items-center justify-between border-b px-4 py-3"
                  style={{
                    borderColor: "var(--line)",
                    backgroundColor: "var(--surface-2)",
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: "var(--danger)" }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: "var(--warn)" }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: "var(--ok)" }}
                    />
                  </div>
                  <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                    Live inspection
                  </span>
                  <span className="aw-badge aw-badge-allow">Online</span>
                </div>

                <div className="space-y-2.5 p-4">
                  {MOCK_EVENTS.map((item) => (
                    <div key={item.tool} className="aw-card-soft flex items-start gap-3 p-3">
                      <div
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          backgroundColor: "var(--surface)",
                          color: "var(--ink-soft)",
                        }}
                      >
                        <Terminal size={15} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="aw-mono text-xs font-semibold"
                            style={{ color: "var(--ink)" }}
                          >
                            {item.tool}
                          </span>
                          <DecisionBadge decision={item.decision} />
                        </div>
                        <p
                          className="mt-1 text-xs leading-relaxed"
                          style={{ color: "var(--muted)" }}
                        >
                          {item.note}
                        </p>
                        <div className="mt-2">
                          <RiskBadge score={item.risk} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-[0.7rem]"
                  style={{ borderColor: "var(--line)", color: "var(--muted)" }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Fingerprint size={13} style={{ color: "var(--accent)" }} />
                    Secrets masked before storage
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Activity size={13} style={{ color: "var(--ok)" }} />
                    SHA-256 chain verified
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:py-24"
      >
        <div className="max-w-2xl">
          <p className="aw-eyebrow">How it works</p>
          <h2 className="aw-display mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
            Three steps from a tool call to a safe verdict.
          </h2>
          <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--muted)" }}>
            Every request follows the same path — whether it comes from your
            production agent or the one-click demo.
          </p>
        </div>

        <div className="relative mt-10 grid gap-5 md:grid-cols-3">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <article key={step.number} className="aw-card relative flex h-full flex-col p-6">
                <div className="flex items-center justify-between">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <Icon size={21} />
                  </div>
                  <span
                    className="aw-display text-3xl font-semibold"
                    style={{ color: "var(--line-strong)" }}
                  >
                    {step.number}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                <p
                  className="mt-2 flex-1 text-sm leading-relaxed"
                  style={{ color: "var(--muted)" }}
                >
                  {step.text}
                </p>
                <details
                  className="group mt-4 border-t pt-4"
                  style={{ borderColor: "var(--line)" }}
                >
                  <summary
                    className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold"
                    style={{ color: "var(--muted)" }}
                  >
                    <ChevronDown
                      size={14}
                      className="transition-transform group-open:rotate-180"
                    />
                    Technical details
                  </summary>
                  <p
                    className="mt-2 text-xs leading-relaxed"
                    style={{ color: "var(--muted)" }}
                  >
                    {step.details}
                  </p>
                </details>
                {index < STEPS.length - 1 && (
                  <span
                    className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border md:flex"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--line)",
                      color: "var(--accent)",
                    }}
                    aria-hidden="true"
                  >
                    <ArrowRight size={13} />
                  </span>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section
        id="features"
        className="scroll-mt-20 border-y"
        style={{ borderColor: "var(--line)", backgroundColor: "var(--surface-2)" }}
      >
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <p className="aw-eyebrow">What you get</p>
            <h2 className="aw-display mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
              Clarity on the surface. Hard guarantees underneath.
            </h2>
            <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--muted)" }}>
              Everything a first-time operator needs to see, backed by the
              security primitives an engineer will want to verify.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article key={feature.title} className="aw-card flex items-start gap-3.5 p-5">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <Icon size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold">{feature.title}</h3>
                    <p
                      className="mt-1.5 text-sm leading-relaxed"
                      style={{ color: "var(--muted)" }}
                    >
                      {feature.text}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="for-teams"
        className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:py-24"
      >
        <div className="mx-auto max-w-2xl text-center">
          <p className="aw-eyebrow justify-center">Built for two audiences</p>
          <h2 className="aw-display mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
            Plain English for owners. Hard guarantees for engineers.
          </h2>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <article className="aw-card aw-card-raised flex flex-col p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Bot size={21} />
              </div>
              <div>
                <p className="aw-eyebrow">For owners &amp; teams</p>
                <h3 className="mt-0.5 text-xl font-bold">
                  Know what your AI is doing — and stop it in time.
                </h3>
              </div>
            </div>
            <p
              className="mt-4 text-sm leading-relaxed"
              style={{ color: "var(--muted)" }}
            >
              You do not need to read raw logs to run a safe agent. AgentWatch
              gives you clear verdicts, short reasons, and a risk score you can
              act on.
            </p>
            <ul className="mt-5 flex-1 space-y-3">
              {OWNER_POINTS.map((point) => (
                <li key={point} className="flex gap-2.5 text-sm leading-relaxed">
                  <Check
                    size={16}
                    className="mt-0.5 shrink-0"
                    style={{ color: "var(--ok)" }}
                    strokeWidth={2.5}
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7">
              <Link href="/dashboard" className="aw-btn aw-btn-primary">
                Try the one-click demo
                <ArrowRight size={15} />
              </Link>
            </div>
          </article>

          <article
            id="for-engineers"
            className="aw-card aw-card-raised flex scroll-mt-24 flex-col p-6 sm:p-8"
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: "var(--info-soft)", color: "var(--info)" }}
              >
                <Braces size={21} />
              </div>
              <div>
                <p className="aw-eyebrow" style={{ color: "var(--info)" }}>
                  For engineers
                </p>
                <h3 className="mt-0.5 text-xl font-bold">
                  Hardened primitives at every hop.
                </h3>
              </div>
            </div>
            <p
              className="mt-4 text-sm leading-relaxed"
              style={{ color: "var(--muted)" }}
            >
              No prompt-only security theater. Cryptography, deterministic policy,
              and a fail-closed judge work together on every call.
            </p>
            <ul className="mt-5 flex-1 space-y-3">
              {ENGINEER_POINTS.map((point) => (
                <li key={point} className="flex gap-2.5 text-sm leading-relaxed">
                  <Check
                    size={16}
                    className="mt-0.5 shrink-0"
                    style={{ color: "var(--info)" }}
                    strokeWidth={2.5}
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-2">
              {["jose HS256", "bcryptjs", "Zod", "Mongoose", "SHA-256 chain"].map(
                (chip) => (
                  <span key={chip} className="aw-chip">
                    {chip}
                  </span>
                )
              )}
            </div>
          </article>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div
          className="aw-card aw-card-raised relative overflow-hidden px-6 py-10 text-center sm:px-12 sm:py-14"
          style={{
            background:
              "linear-gradient(135deg, var(--surface) 0%, var(--surface-2) 55%, var(--accent-soft) 140%)",
          }}
        >
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-60 blur-3xl"
            style={{ backgroundColor: "var(--accent-soft)" }}
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-2xl">
            <span className="aw-badge aw-badge-allow">
              <ShieldCheck size={12} />
              Ready in minutes
            </span>
            <h2 className="aw-display mt-4 text-3xl font-semibold leading-tight sm:text-4xl">
              Put a firewall in front of your AI agents.
            </h2>
            <p
              className="mx-auto mt-4 max-w-xl text-base leading-relaxed"
              style={{ color: "var(--muted)" }}
            >
              Create an account, add an agent, and run the live demo. You&apos;ll
              see a real data leak attempt get blocked in under a minute.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/register" className="aw-btn aw-btn-primary aw-btn-lg">
                Create free account
                <ArrowRight size={16} />
              </Link>
              <Link href="/login" className="aw-btn aw-btn-secondary aw-btn-lg">
                Log in
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t" style={{ borderColor: "var(--line)" }}>
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm sm:flex-row sm:px-6">
          <Logo />
          <div className="text-center sm:text-right">
            <p className="text-xs font-semibold" style={{ color: "var(--ink-soft)" }}>
              Live AI tool firewall
            </p>
            <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
              Every tool call checked before it runs.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
