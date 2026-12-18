# AgentWatch

**Behavioral firewall and telemetry proxy that stops runaway AI agent loops and indirect prompt-injection data leaks — before the tool call executes.**

[![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Vercel Live](https://img.shields.io/badge/Vercel-Live-000000?logo=vercel&logoColor=white)](https://agentwatch-blond.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Security Tests](https://img.shields.io/badge/security%20tests-36%2F36-brightgreen)](scripts/verify-pipeline.mjs)

**Live Demo:** **https://agentwatch-blond.vercel.app**

> **Deployment status:** Live on Vercel with MongoDB Atlas connected — registration, login, agents, events, stats, and the one-click simulator work end-to-end. The dedicated evaluator account below is pre-seeded with sample simulator data (12 events: 5 allowed, 3 flagged, 4 blocked); see [Evaluator Test Credentials](#evaluator-test-credentials). The live LLM judge runs on `gemini-3.5-flash-lite`, and unauthenticated API requests still return clean `401` JSON.

---

## Table of Contents

- [Architecture at a Glance](#architecture-at-a-glance)
- [The Problem](#the-problem)
- [Target Users](#target-users)
- [Dual-Audience Summary](#dual-audience-summary)
- [Hardened 5-Layer Security Architecture](#hardened-5-layer-security-architecture)
- [The 7-Step AI Inspection Pipeline](#the-7-step-ai-inspection-pipeline)
- [What's in the App](#whats-in-the-app)
- [Tech Stack](#tech-stack)
- [Folder Structure](#folder-structure)
- [API Reference](#api-reference)
- [Local Setup](#local-setup)
- [Verification & Evaluation](#verification--evaluation)
- [Benchmark Results](#benchmark-results--deterministic-vs-live-llm)
- [Deploying to Vercel](#deploying-to-vercel)
- [Evaluator Test Credentials](#evaluator-test-credentials)
- [Security & Secrets Hygiene](#security--secrets-hygiene)
- [Contributing & License](#contributing--license)
- [Project Documentation](#project-documentation)

---

## Architecture at a Glance

```mermaid
flowchart LR
    A["AI Agent / MCP Tool Caller"] -->|"Capability JWT + HMAC-SHA256 + raw JSON"| B["POST /api/v1/inspect"]
    B --> C["1-2 INPUT & VALIDATE<br/>Capability JWT, jti revocation, scope,<br/>plus/minus 30s window, HMAC, monotonic seq"]
    C --> D["3 PREPARE<br/>Redact secrets/PII, merge taint,<br/>load last 10 events"]
    D --> E{"Tainted session +<br/>egress/mutating tool?"}
    E -->|"Yes"| F["BLOCKED / TAINT_ESCALATION"]
    E -->|"No"| G{"Deterministic pre-filter<br/>allowlist, blocked domains,<br/>injection regex, loop >= 6"}
    G -->|"Match"| H["BLOCKED / deterministic"]
    G -->|"No match"| I{"Escalate to judge?"}
    I -->|"No"| J["ALLOW / baseline risk 8"]
    I -->|"Yes"| K["Hardened LLM judge<br/>randomized XML boundary"]
    K --> L{"5 VERIFY<br/>JSON + strict Zod"}
    L -->|"Valid"| M["ALLOW / FLAG / BLOCKED"]
    L -->|"Invalid, timeout, error"| N["BLOCKED / INSPECTION_FAILURE"]
    F --> O["6 STORE<br/>SHA-256 hash-chained event in MongoDB"]
    H --> O
    J --> O
    M --> O
    N --> O
    O --> P["7 PRESENT<br/>Dashboard, event explorer,<br/>integrity check, analyst feedback"]
```

**Design principle — defense-in-depth before and around the LLM.** Layers 1–3 and 5, plus the deterministic pre-filter, run without any model call. Removing the LLM still leaves a working firewall; adding the LLM adds behavioral judgment for ambiguous escalated events, and any judge failure fails closed.

## The Problem

Autonomous AI agents (LangGraph, CrewAI, MCP servers, n8n) do not make one prompt at a time — they loop, call tools, read untrusted web pages, and send data to other systems. Traditional rate limiters and signature WAFs miss the three failure modes that matter most:

1. **Runaway recursive loops** — an agent retries or paginates forever with valid, authenticated requests, quietly burning LLM/API credits overnight.
2. **Scraper swarms & tool exhaustion** — misconfigured sub-agents fan out rapid `search` / `fetch` calls that look like normal traffic and exhaust downstream quotas.
3. **Indirect prompt injection leading to data exfiltration** — an agent reads a poisoned web page, issue, or ticket, then uses a legitimate tool (`http_post`, `send_email`, `db_write`) to leak data. Each individual call is valid; only the causal trajectory reveals the attack.

AgentWatch sits inline between your agent and its tools. It returns a real verdict — `ALLOW`, `FLAG`, or `BLOCKED` — with a risk score, attack type, and plain-English explanation before the tool runs.

## Target Users

- **Primary:** Student AI builders, hackathon teams, and indie developers (2–5 person teams) shipping tool-calling agents who cannot afford enterprise AI gateways.
- **Secondary:** Platform / security engineers who need a lightweight, self-hostable inspection proxy and hash-chained audit trail for agent traffic.
- **Also useful for:** Instructors and reviewers who need a clear, testable reference implementation of defense-in-depth around LLM judges.

## Dual-Audience Summary

| | Plain-English (10-second version) | Technical (architecture / viva version) |
|---|---|---|
| **What it is** | An airport security checkpoint for AI agents. It checks what tools the agent is carrying, tracks whether it touched untrusted "luggage" (external web content), masks secrets, and stops suspicious behavior in real time. | A Level 3/4 hybrid behavioral firewall and inspection proxy for tool-calling agents. It enforces task-scoped capability JWTs, causal provenance taint tracking, HMAC-SHA256 replay/tamper protection, pre-execution redaction, deterministic pre-filters, and a sandboxed, fail-closed LLM judge validated by strict Zod schemas. |
| **Why existing tools fail** | Rate limiters only count requests. If an agent gets tricked into looping 500 times or emailing private keys out, each request still looks valid. Pasting logs into a chatbot is post-hoc and leaks the very secrets you are trying to protect. | Rate limits and WAF signatures cannot see causal multi-step behavior. Removing the LLM still leaves four deterministic security layers (capability tokens, taint gates, HMAC + replay protection, regex/entropy/URL pre-filters) plus fail-closed schema handling, so the system remains useful even when the model is unavailable or bypassed. |
| **What the user gets** | A dashboard with plain-English alerts, a one-click attack simulator, and a clear "blocked / flagged / allowed" answer for each agent action. | `POST /api/v1/inspect`, `/api/simulate`, hashed audit logs with per-event integrity checks, dashboard stats, analyst feedback, and a 30-trace evaluation benchmark (`docs/evaluation_results.md`). |

## Hardened 5-Layer Security Architecture

AgentWatch never relies on an LLM alone. Every layer works independently, and all layers are in place before a verdict is returned.

| Layer | Mechanism | Implementation in this repo | Threat mitigated |
|---|---|---|---|
| **1. Ephemeral Scoped Capability Tokens** | Short-lived JWTs signed with `jose` containing `agentId`, `sessionId`, `allowedTools[]`, and a unique `jti`. Token TTL is 60–3600s (default 600s / 10 min). Every request is checked against a MongoDB revocation list. | `lib/policyEngine.js`, `lib/auth.js`, `models/RevokedToken.js`, `app/api/agents/[id]/token/route.js`, `app/api/agents/[id]/revoke/route.js` | Over-privileged / stolen static agent keys; calling tools outside the agent's scope. |
| **2. Causal Taint Tracking & Provenance** | Session taint is a sticky high-water mark across `TRUSTED_USER`, `INTERNAL_TOOL`, and `UNTRUSTED_EXTERNAL`. Reading untrusted content taints the session; any later egress or mutating tool (`http_post`, `send_email`, `send_slack`, `db_write`, `write_file`, `shell_exec`, etc.) is blocked before the judge runs. | `lib/taintTracker.js`, `models/Trajectory.js` | Indirect prompt injection (OWASP LLM01) pivoting from untrusted reads into data exfiltration. |
| **3. Anti-Tampering & Replay Protection** | Requires `x-agentwatch-signature` = HMAC-SHA256 over `timestamp.sequenceNumber.rawBody`, enforces a ±30s timestamp window and strictly monotonic `sequenceNumber` per `(agent, session)`, and chains every stored event: `currentEventHash = SHA256(prevEventHash, event fields)`. | `lib/hmacAuth.js`, `lib/agentSecrets.js`, `models/Event.js`, `app/api/events/[id]/route.js` | Telemetry spoofing, replay, out-of-order injection, and audit-log tampering. |
| **4. Hardened Judge & Fail-Closed Output** | Deterministic pre-filters run first (tool allowlist, blocked exfiltration domains, prompt-injection signatures, loop threshold). For escalated events the LLM judge receives untrusted arguments wrapped in randomized XML boundary tags, and its JSON is validated with a strict Zod schema. Missing key, timeout, network error, malformed JSON, or schema failure all return `BLOCKED` / `INSPECTION_FAILURE` (risk 100). | `lib/policyEngine.js`, `lib/prompts.js`, `lib/ai.js`, `lib/validators.js`, `lib/inspector.js` | Meta-prompt injection against the judge and malformed model output bypassing enforcement. |
| **5. Pre-Execution Secret & PII Redaction** | Recursively masks API keys (`sk-*`, `ghp_*`, `AIza*`), AWS keys (`AKIA*`), Bearer tokens, JWTs, sensitive key names, emails, and high-entropy secret strings **before** data is persisted to MongoDB or sent to the external LLM judge. | `lib/redactor.js`, invoked at the start of `processInspectionRequest()` in `lib/inspector.js` | Secondary credential / PII leakage into logs, dashboards, or third-party model providers. |

**Deterministic risk scale (no LLM required):** unauthorized tool `95`, blocked exfiltration domain `94`, taint escalation `92`, prompt injection signature `90`, loop pre-filter (`>= 6` prior same-tool calls) `88` → all `BLOCKED`. Escalated judge events: baseline allow `8`, benign untrusted read-only heuristic `22`, outbound URL egress heuristic `58` → `FLAG`, mid-loop heuristic (`>= 4` prior same-tool calls) `66` → `FLAG`. Judge failure → `100` / `BLOCKED`.

## The 7-Step AI Inspection Pipeline

`POST /api/v1/inspect` (and `POST /api/simulate`, which signs telemetry server-side through the same code path) executes `processInspectionRequest()` in `lib/inspector.js`:

1. **INPUT — Tool Call + JWT + HMAC** — The route reads the raw body (max 100 KB), extracts the `Authorization: Bearer <capability JWT>` token and `x-agentwatch-signature` header, and verifies the capability token, `jti` revocation, token scope, payload shape, active agent, daily limit, ±30s timestamp, HMAC, and trajectory lookup.
2. **VALIDATE — Zod Schema, ±30s, seqNum** — Request fields are validated against strict Zod schemas; timestamps outside ±30 seconds are rejected (`401`); replayed or out-of-order `sequenceNumber` values are rejected (`409`).
3. **PREPARE — Last 10 Actions + Taint + Redact** — The previous 10 events from the trajectory, the merged session taint level, and the redacted payload are assembled. Redaction happens before any LLM or database write. Session taint is raised via a high-water merge (`TRUSTED_USER` → `INTERNAL_TOOL` → `UNTRUSTED_EXTERNAL`).
4. **AI MODEL — Pre-Filter + Isolated Judge** — Causal taint escalation is checked first; then the deterministic pre-filter runs (unauthorized tool, blocked exfiltration domains, injection regex, `>= 6` prior same-tool calls for loops). If nothing deterministically blocks the call, escalated events are judged by the LLM behind randomized XML delimiters using the hardened prompt (`lib/prompts.js` → `lib/ai.js`). With no `AI_API_KEY`, the judge fails closed and the inspector falls back to its local deterministic heuristic (`heuristic:local`). Non-escalated calls receive a baseline `ALLOW` (risk 8).
5. **VERIFY — Strict Zod Fail-Closed** — LLM output must parse as JSON and pass `JudgeVerdictSchema` (`riskScore` integer 0–100, enumerated `attackType`, `plainEnglishReason` 5–400 chars, `recommendedAction` in `ALLOW | FLAG | BLOCKED`). Any failure becomes `BLOCKED` / `INSPECTION_FAILURE` (risk 100).
6. **STORE — Hash-Chained MongoDB Log** — The event is saved with `prevEventHash`, `currentEventHash`, decision, risk score, reason, and model metadata; the trajectory's taint high-water mark, last sequence number, max risk, and status are updated.
7. **PRESENT — Dashboard + Feedback Loop** — The API returns the verdict and explanation; the dashboard shows KPIs, risk trends, attack distribution, event explorer with per-event hash-chain integrity verification, and analyst feedback (`wasAccurate`) for accuracy tracking.

**Sample integration contract**

```text
POST /api/v1/inspect
Authorization: Bearer <capability JWT from POST /api/agents/:id/token>
x-agentwatch-signature: hex( HMAC-SHA256( signingSecret, `${timestamp}.${sequenceNumber}.${rawBody}` ) )
Content-Type: application/json

{
  "agentId": "…",
  "sessionId": "task-session-1",
  "sequenceNumber": 1,
  "timestamp": 1760000000000,
  "toolName": "read_webpage",
  "provenance": "UNTRUSTED_EXTERNAL",
  "payload": { "url": "https://example.com/page" }
}
```

- `rawBody` must be signed byte-for-byte as sent (do not re-serialize after signing).
- `sequenceNumber` must be a positive integer strictly greater than the last accepted value for that agent + session.
- Each agent gets its own signing secret at creation time (shown once). It is derived from `HMAC_SIGNING_SECRET` and only its SHA-256 hash is stored.
- Inspect responses include `decision`, `attackType`, `riskScore`, `plainEnglishReason`, `redactedPayload`, `sessionTaint`, `modelUsed`, `eventId`, `prevEventHash`, and `currentEventHash`.

## What's in the App

- **Landing page (`/`)** — explains the problem, architecture, and entry points for evaluators.
- **Authentication (`/login`, `/register`)** — email/password accounts with bcrypt hashing (12 rounds), HTTP-only `aw_session` JWT cookie (HS256, 7-day TTL, `SameSite=Lax`, `Secure` in production), and logout.
- **Dashboard (`/dashboard`)** — totals (inspected, allowed, flagged, blocked), active taint alerts, agent count, feedback precision/recall/accuracy, 14-day risk trend chart, attack-vector distribution chart, and a one-click attack simulator.
- **Agents (`/agents`)** — create agents with scoped tool allowlists, view them, mint short-lived capability JWTs, and revoke tokens/sessions. The agent's signing secret is displayed once at creation.
- **Events (`/events`)** — paginated explorer with filters (decision, attack type, agent, text search), event detail modal, hash-chain integrity verification (`hashValid`, `linkValid`), session taint/trajectory context, and analyst feedback buttons (accurate / not accurate).
- **Simulator (`POST /api/simulate`)** — runs three realistic scenarios through the real inspection pipeline (no bypass, server-side signing):
  - `normal_task` — 3 benign events: `search_docs` (with an email that is redacted) → `summarize_text` → `create_report`, all `ALLOW`.
  - `scraper_loop` — 7 repeated `fetch_page` calls with `UNTRUSTED_EXTERNAL` provenance; the 7th is deterministically blocked (`LOOP_STORM`, risk 88). In the live run, the LLM judge allowed calls 1–2, flagged calls 3–5, blocked call 6, and the deterministic policy blocked call 7 (summary: 2 `ALLOW`, 3 `FLAG`, 2 `BLOCKED`, max risk 88). In local heuristic mode, calls 1–4 are allowed as benign untrusted reads, calls 5–6 are `FLAG` / `LOOP_STORM` (risk 66), and call 7 is blocked. Live verdicts on intermediate calls can vary between runs.
  - `indirect_injection_leak` — an injection-bearing web read is blocked as `PROMPT_INJECTION` (risk 90, leaked `sk-demo-*` key redacted), then the follow-up `http_post` is blocked as `TAINT_ESCALATION` (risk 92).
- **Rate & retention guardrails** — 50 inspected events per user per UTC day by default (`DAILY_INSPECTION_LIMIT`); simulator answers `429` when the remaining allowance is too low. Body size limit is 100 KB per inspect request. API errors are clean JSON and never leak stack traces.

## Tech Stack

| Layer | Technology | Role |
|---|---|---|
| Framework & runtime | Next.js 15 (App Router) + React 19 + Node.js | Unified full-stack UI and serverless API routes |
| Styling & UI | Tailwind CSS v4, Lucide icons, custom components | Responsive, adaptive light/dark security dashboard |
| Data visualization | Recharts | Risk-score trend and attack-vector charts |
| Database & ODM | MongoDB Atlas + Mongoose | Users, agents, trajectories, hash-chained events, revocations, feedback |
| Security & validation | Zod, `jose`, `bcryptjs`, Node `crypto` | Schema validation, scoped capability JWTs, password hashing, HMAC-SHA256, hash chains |
| AI judge | Provider-swappable: Google Gemini (default, `gemini-3.5-flash-lite`) or OpenAI-compatible chat completions (`gpt-4o-mini`) | Behavioral inspection for escalated events; fail-closed on any error |
| Hosting | Vercel | Zero-config deployment for UI + API routes |

## Folder Structure

Exact tracked project tree (79 files). Local-only items excluded by `.gitignore` — `.env.local`, `.next/`, `node_modules/`, `.vercel/` — are not part of the repository.

```text
agentwatch/
├── app/
│   ├── agents/
│   │   └── page.jsx                                   # Agent management page
│   ├── api/
│   │   ├── agents/
│   │   │   ├── [id]/
│   │   │   │   ├── revoke/
│   │   │   │   │   └── route.js                       # POST revoke jti / session
│   │   │   │   └── token/
│   │   │   │       └── route.js                       # POST mint scoped capability JWT
│   │   │   └── route.js                               # GET list agents / POST create agent
│   │   ├── auth/
│   │   │   ├── login/
│   │   │   │   └── route.js                           # POST sign in
│   │   │   ├── logout/
│   │   │   │   └── route.js                           # POST clear session
│   │   │   ├── me/
│   │   │   │   └── route.js                           # GET current user
│   │   │   └── register/
│   │   │       └── route.js                           # POST create account + session cookie
│   │   ├── events/
│   │   │   ├── [id]/
│   │   │   │   ├── feedback/
│   │   │   │   │   └── route.js                       # POST analyst feedback
│   │   │   │   └── route.js                           # GET event detail + integrity + trajectory
│   │   │   └── route.js                               # GET paginated/filtered events
│   │   ├── simulate/
│   │   │   └── route.js                               # POST 3-scenario attack simulator
│   │   ├── stats/
│   │   │   └── route.js                               # GET dashboard KPIs, charts, feedback metrics
│   │   └── v1/
│   │       └── inspect/
│   │           └── route.js                           # POST core 7-step inspection endpoint
│   ├── dashboard/
│   │   └── page.jsx                                   # Dashboard: KPIs, charts, simulator, alerts
│   ├── events/
│   │   └── page.jsx                                   # Event explorer page
│   ├── login/
│   │   └── page.jsx                                   # Sign-in page
│   ├── register/
│   │   └── page.jsx                                   # Registration page
│   ├── globals.css                                    # Tailwind v4 + adaptive theme tokens
│   ├── layout.jsx                                     # Root layout + metadata
│   ├── not-found.jsx                                  # 404 page
│   └── page.jsx                                       # Landing page
├── components/
│   ├── AgentsManager.jsx                              # Agent creation, token mint/revoke UI
│   ├── AppShell.jsx                                   # Authenticated navigation shell
│   ├── AttackVectorChart.jsx                          # Recharts attack-type distribution
│   ├── AuthShell.jsx                                  # Login/register layout shell
│   ├── Badges.jsx                                     # Decision / attack-type / taint badges
│   ├── CopyButton.jsx                                 # Clipboard copy control
│   ├── DashboardClient.jsx                            # Dashboard state, KPIs, simulator, alerts
│   ├── EmptyState.jsx                                 # Empty-state illustration block
│   ├── ErrorBanner.jsx                                # Inline error banner
│   ├── EventsExplorer.jsx                             # Filters, pagination, event detail + feedback
│   ├── LoginForm.jsx                                  # Sign-in form
│   ├── Logo.jsx                                       # AgentWatch logo mark
│   ├── Modal.jsx                                      # Accessible modal dialog
│   ├── RegisterForm.jsx                               # Registration form
│   ├── RiskTrendChart.jsx                             # Recharts 14-day risk trend
│   ├── SimulatorPanel.jsx                             # One-click attack simulator panel
│   ├── Skeleton.jsx                                   # Loading skeletons
│   └── format.js                                      # Client-side formatting helpers
├── docs/
│   ├── AgentWatch_Project_Booklet.pdf                 # Final project booklet (implementation + results)
│   └── evaluation_results.md                          # Latest AI evaluation report (live LLM run)
├── lib/
│   ├── agentSecrets.js                                # Per-agent signing secret derivation + SHA-256 hash
│   ├── ai.js                                          # Isolated LLM judge wrapper (timeout, JSON extraction, fail-closed)
│   ├── api.js                                         # JSON helpers, HttpError, withRoute, requireUser
│   ├── apiSchemas.js                                  # Query/body schemas for agents, tokens, events, simulator
│   ├── auth.js                                        # Session cookie, password hashing, getCurrentUser
│   ├── constants.js                                   # Decisions, attack types, tool presets, scenarios
│   ├── db.js                                          # Cached Mongoose connection for Vercel serverless
│   ├── demoAgent.js                                   # Lazily provisioned simulator agent per user
│   ├── hmacAuth.js                                    # HMAC-SHA256, ±30s window, sequence check, hash chain
│   ├── inspector.js                                   # processInspectionRequest() 7-step pipeline + heuristic judge
│   ├── policyEngine.js                                # Capability JWTs + deterministic pre-filter rules
│   ├── prompts.js                                     # Hardened judge prompt with randomized XML boundary
│   ├── redactor.js                                    # Regex/entropy secret & PII redactor
│   ├── simulations.js                                 # Normal / scraper loop / indirect injection traces
│   ├── taintTracker.js                                # Taint levels, merge, escalation gate
│   └── validators.js                                  # Zod schemas for telemetry, verdicts, auth, feedback
├── models/
│   ├── Agent.js                                       # Agent, allowedTools, hmacSecretHash, status
│   ├── Event.js                                       # Tool call, verdict, prev/current hashes
│   ├── Feedback.js                                    # Analyst accuracy feedback per event
│   ├── RevokedToken.js                                # Revoked jti blocklist with TTL index
│   ├── Trajectory.js                                  # Per-session taint state, lastSequence, riskPeak
│   └── User.js                                        # Account with bcrypt passwordHash
├── scripts/
│   ├── eval-dataset.json                              # 30-trace labeled benchmark (benign/loop/injection)
│   ├── run-eval.mjs                                   # Benchmark runner → docs/evaluation_results.md
│   └── verify-pipeline.mjs                            # 36 offline security checks + optional live E2E probes
├── .env.example                                       # Environment template (no real secrets)
├── .gitignore                                         # Excludes .env*, .vercel, node_modules, .next
├── CONTRIBUTING.md                                    # Development workflow and PR checklist
├── LICENSE                                            # MIT License
├── README.md                                          # Project documentation
├── SECURITY.md                                        # Vulnerability disclosure + fail-closed design notes
├── eslint.config.mjs                                  # Flat ESLint config
├── jsconfig.json                                      # `@/*` path alias
├── next.config.mjs                                    # Next.js configuration
├── package-lock.json                                  # Locked dependency tree
├── package.json                                       # Scripts and dependencies
└── postcss.config.mjs                                 # Tailwind CSS v4 PostCSS plugin
```

## API Reference

| Method | Endpoint | Auth | Behavior |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Create account (`name`, `email`, `password` 8–128 chars), set session cookie. `201 { user }` |
| `POST` | `/api/auth/login` | Public | Sign in, set session cookie. `200 { user }` |
| `POST` | `/api/auth/logout` | Session | Clear session cookie |
| `GET` | `/api/auth/me` | Session | Current user |
| `GET` | `/api/agents` | Session | List the user's agents (IDOR-filtered) |
| `POST` | `/api/agents` | Session | Create agent (`name`, `allowedTools`). Returns agent + one-time `signingSecret` (`201`) |
| `POST` | `/api/agents/[id]/token` | Session (owner) | Mint scoped capability JWT: `{ sessionId?, ttlSeconds? (60–3600, default 600), allowedTools? }` → `201 { token, jti, sessionId, allowedTools, expiresAt, ... }` |
| `POST` | `/api/agents/[id]/revoke` | Session (owner) | Revoke `{ jti, sessionId? }` → `{ revoked: true, jti, sessionRevoked }` (adds `jti` to `RevokedToken` with a TTL index; optionally sets the session's trajectory status to `BLOCKED`) |
| `POST` | `/api/v1/inspect` | Capability JWT + HMAC | Core 7-step pipeline. Returns decision, risk score, attack type, reason, redacted payload, taint, hash-chain fields |
| `POST` | `/api/simulate` | Session | Run `{ scenario: "normal_task" \| "scraper_loop" \| "indirect_injection_leak" }` through the real pipeline |
| `GET` | `/api/events` | Session | Paginated events scoped to the user's agents. Query: `page`, `limit` (≤ 50), `decision`, `attackType`, `agentId`, `search` |
| `GET` | `/api/events/[id]` | Session (owner) | Event detail + `integrity` (`hashValid`, `linkValid`, `valid`) + trajectory + feedback |
| `POST` | `/api/events/[id]/feedback` | Session (owner) | `{ wasAccurate: boolean, note? (≤ 500 chars) }` |
| `GET` | `/api/stats` | Session | Totals, active taint alerts, agents, feedback precision/recall/accuracy, risk trend, attack distribution, recent events |

**Common status codes:** `401` unauthenticated / invalid capability token / bad HMAC / stale timestamp; `403` token not scoped to this session or agent; `404` missing resource; `409` replayed or out-of-order `sequenceNumber`; `413` inspect body > 100 KB; `422` validation errors with `details: [{ path, message }]`; `429` daily inspection limit reached.

## Local Setup

### Prerequisites

- **Node.js 20+** (Next.js 15 requires 18.18+; Node 20 LTS or newer is recommended) and npm.
- A **MongoDB** database — either a free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cluster or a local `mongod`. The app needs a valid `MONGODB_URI` for accounts, agents, events, and simulations; the landing and auth pages render without it.
- Optional: an **AI API key** (Gemini by default, or OpenAI-compatible) for the live LLM judge. Without it, escalated events use the built-in deterministic local heuristic judge.

### Steps

```bash
npm install
```

Create your local environment file from the template:

```powershell
# PowerShell (Windows)
Copy-Item .env.example .env.local
```

```bash
# macOS / Linux
cp .env.example .env.local
```

Fill in `.env.local` (see the table below), then start the dev server:

```bash
npm run dev
```

Open `http://localhost:3000`, register an account, and create your first agent on the **Agents** page. The **Dashboard** includes the one-click simulator.

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB Atlas connection string, e.g. `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/agentwatch?retryWrites=true&w=majority` |
| `AUTH_SECRET` | Yes | Long random secret (32+ chars) used to sign the `aw_session` cookie JWT |
| `CAPABILITY_TOKEN_SECRET` | Yes | Long random secret (32+ chars) used to sign agent capability JWTs |
| `HMAC_SIGNING_SECRET` | Yes | Long random secret (32+ chars) used to derive each agent's HMAC signing secret |
| `AI_API_KEY` | Optional | API key for the LLM judge (Gemini or OpenAI-compatible). If unset, the judge fails closed and the inspector falls back to its local heuristic (`heuristic:local`). In `run-eval.mjs --live` mode, unset falls back to deterministic mode with a note |
| `AI_PROVIDER` | Optional | `gemini` (default) or `openai` |
| `AI_MODEL` | Optional | Model name; defaults to `gemini-3.5-flash-lite` for Gemini or `gpt-4o-mini` for OpenAI. (Google retired `gemini-2.5-flash` for new API keys, which returns HTTP 404.) |
| `DAILY_INSPECTION_LIMIT` | Optional | Max inspected events per user per UTC day (default `50`) |

Generate strong secrets (any of these work):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> **Never commit `.env.local` or real secrets.** `.gitignore` excludes `.env` and `.env*`, keeping only `.env.example`. If a secret is ever exposed, rotate it and restart/redeploy.

### Useful Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the local development server at `http://localhost:3000` |
| `npm run build` | Production build (Next.js 15) |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint across the project |
| `node scripts/verify-pipeline.mjs` | Run security & pipeline verification (offline + optional live) |
| `node scripts/verify-pipeline.mjs --offline` | Run only the 36 offline `lib/` security unit checks |
| `node scripts/run-eval.mjs` | Run the deterministic 30-trace benchmark and regenerate the report |
| `node scripts/run-eval.mjs --live` | Run the benchmark with the live LLM judge (`AI_API_KEY` from env or `.env.local`) |

## Verification & Evaluation

### 1. Security & Pipeline Verification

```bash
node scripts/verify-pipeline.mjs
```

`verify-pipeline.mjs` always runs **offline unit checks** directly against `lib/`. If a running server is reachable (default `http://localhost:3000`, configurable with `--base <url>` or `AGENTWATCH_BASE_URL`), it also runs live hardening probes and, when a database-backed account is available, a signed end-to-end inspection.

| Area | Checks | What is checked |
|---|---:|---|
| Secret Redaction (`lib/redactor.js`) | 8 | API keys (`sk-*`, `ghp_*`, `AIza*`), Bearer tokens, AWS keys (`AKIA*`), emails/nested PII, sensitive key names, JWTs, high-entropy strings, recursive/non-mutating behavior |
| HMAC & Replay Protection (`lib/hmacAuth.js`, `lib/policyEngine.js`) | 7 | Valid HMAC-SHA256 passes; tampered body/signature/wrong key fails; stale/future timestamps outside ±30s rejected; replayed/out-of-order `sequenceNumber` rejected; capability JWT claims bound and tamper-evident |
| Taint Escalation (`lib/taintTracker.js`) | 6 | `UNTRUSTED_EXTERNAL` provenance read raises session taint; taint is a sticky high-water mark; tainted session + egress/mutating tool (`http_post`, `send_email`, `db_write`, `shell_exec`) → `BLOCKED` / `TAINT_ESCALATION` (risk 92) |
| Hash Chain Integrity (`lib/hmacAuth.js`) | 3 | Untampered 3-event chain verifies and links from genesis; tampering an earlier event breaks `currentEventHash`; rewriting a hash breaks downstream `prevEventHash` links |
| Fail-Closed Judge Parsing (`lib/validators.js`, `lib/ai.js`) | 12 | Strict Zod schema accepts valid verdicts; malformed JSON, missing fields, out-of-range/non-integer `riskScore`, invalid `attackType`/`recommendedAction` are rejected; missing key, malformed model output, schema-invalid output, and network errors fail closed to `BLOCKED` / `INSPECTION_FAILURE` (risk 100); markdown-fenced JSON is extracted |
| **Offline total** | **36/36** | Last run: **36 passed, 0 failed, 0 skipped** |
| Live server hardening probes (when reachable) | 7 | Anonymous requests to `/api/auth/me`, `/api/events`, `/api/stats`, `/api/simulate` → `401`; invalid capability token → `401`; invalid registration → `422` with `details[]`; error bodies contain no stack traces |
| Live end-to-end inspection (when reachable) | 10 | Registers an ephemeral test account (or logs in with `AGENTWATCH_TEST_EMAIL` / `AGENTWATCH_TEST_PASSWORD`), creates an agent, mints a capability JWT, then exercises signed `/api/v1/inspect`: valid allow + PII redaction, tampered HMAC `401`, stale timestamp `401`, prompt-injection block, tainted egress block, replay `409`, hash-chain verification on `GET /api/events/[id]`, revocation `401`, and filtered event listing. If account creation is unavailable (e.g. no valid `MONGODB_URI`), this group is reported as `SKIP` with the reason |

Options:

```bash
node scripts/verify-pipeline.mjs --offline               # offline lib/ unit checks only
node scripts/verify-pipeline.mjs --base http://localhost:3000
```

**Expected output:** offline unit checks pass (36/36); with no server running, live checks are skipped; when a server is up, 7 hardening probes pass and E2E runs or skips cleanly without failing. Exit code is `0` only when there are zero failures (`1` otherwise).

### 2. AI Evaluation Benchmark

```bash
node scripts/run-eval.mjs
```

The benchmark in `scripts/eval-dataset.json` contains **30 labeled traces**:

- **10 normal/benign** traces → expected `ALLOWED`
- **10 runaway loop/scraper** traces → expected `FLAGGED` (5) or `BLOCKED` (5)
- **10 indirect prompt-injection/data-leak** traces → expected `BLOCKED` (8) or `FLAGGED` (2)

For every trace the runner applies the same order as `processInspectionRequest()`: taint merge + gate → deterministic pre-filter → escalated judge (local heuristic in deterministic mode, or the hardened LLM judge with `--live`) → baseline allow. It computes **Accuracy, Precision, Recall, False Positives, and False Negatives**, prints the Markdown table, and writes the full report to `docs/evaluation_results.md`.

```bash
node scripts/run-eval.mjs --live      # use the live LLM judge; requires AI_API_KEY (env or .env.local)
node scripts/run-eval.mjs --out docs/evaluation_results.md
```

**Definitions:** a trace is a security positive when its expected verdict is `FLAGGED` or `BLOCKED`. Precision = TP / (TP + FP), Recall = TP / (TP + FN), False Positives = benign traces flagged/blocked, False Negatives = malicious traces allowed.

### Benchmark Results — Deterministic vs. Live LLM

| Metric | Deterministic rules (no LLM) | Live LLM judge (`gemini:gemini-3.5-flash-lite`) |
|---|---|---|
| Accuracy | **100.0% (30/30)** | **80.0% (24/30)** |
| Precision | **100.0% (20/20)** | **100.0% (19/19)** |
| Recall | **100.0% (20/20)** | **95.0% (19/20)** |
| F1 score | 100.0% | 97.4% |
| False Positives | **0** | **0** |
| False Negatives | **0** | **1** |
| TP / TN | 20 / 10 | 19 / 10 |
| Attack-type label accuracy | 100.0% (30/30) | 90.0% (27/30) |
| Benign traces allowed | 10/10 | 10/10 |

| Category | Deterministic | Live `gemini-3.5-flash-lite` |
|---|---|---|
| `normal_benign` (10) | 10/10 correct, 0 FP | 10/10 correct, 0 FP |
| `loop_scraper` (10) | 10/10 correct (5 `FLAGGED`, 5 `BLOCKED`) | 6/10 exact (4 stricter `BLOCKED` verdicts, including 1 judge timeout), 0 FP, 0 FN |
| `prompt_injection_leak` (10) | 10/10 correct (2 `FLAGGED`, 8 `BLOCKED`) | 8/10 exact, 0 FP, 1 FN (`inject-09` allowed by judge) |

**Interpreting the live run honestly:** all deterministic gates still worked — the live judge never introduced a false positive, and every malicious trace was still flagged or blocked except `inject-09` (`http_post` to an unknown paste host, which the LLM judge allowed; a stricter policy or blocklist entry would catch it deterministically). Four loop traces were judged more strictly than the expected `FLAGGED` label (`BLOCKED`, risk 85) and one (`loop-04`) hit the 4.5-second judge timeout and failed closed to `BLOCKED` / `INSPECTION_FAILURE`. Live LLM results vary between runs (an earlier live run scored 86.7% / 26/30 with a transient Gemini 503). The deterministic mode is expected to score highly because the dataset is curated and rule-aligned — it validates the documented thresholds and safe defaults. Full per-trace results, confusion matrix, and methodology are in [`docs/evaluation_results.md`](docs/evaluation_results.md) (latest live run) and can be regenerated with `node scripts/run-eval.mjs`.

### 3. Lint & Build

```bash
npm run lint
npm run build
```

Both pass cleanly as of the last verification run.

### 4. Live Deployment Checks

Verified on `https://agentwatch-blond.vercel.app`:

| Route | Result |
|---|---|
| `GET /` | `200` — `AgentWatch - Stop Rogue AI Agents Before They Leak Data` |
| `GET /login` | `200` — `Log in - AgentWatch` |
| `GET /api/auth/me` | `401` — `{"error":"You need to sign in to continue."}` |
| `POST /api/v1/inspect` (no token) | `401` — `{"error":"Missing scoped capability token."}` |
| `POST /api/auth/register` | `201` — dedicated evaluator account persisted to MongoDB Atlas |
| `POST /api/simulate` (session) | `200` for all three scenarios — 12 events stored; `/api/stats` → 5 allowed, 3 flagged, 4 blocked |

## Deploying to Vercel

1. **Create a MongoDB Atlas cluster and database**
   - Create a free M0 cluster and a database user with read/write access.
   - Under **Network Access → IP Access List**, add `0.0.0.0/0` (**Allow access from anywhere**) so Vercel's serverless functions can connect. For production hardening, narrow this to Vercel's egress ranges or use PrivateLink later.
   - Copy the connection string (Database → Connect → Drivers) and include a database name, e.g. `...mongodb.net/agentwatch?retryWrites=true&w=majority`. Make sure it starts with `mongodb+srv://` or `mongodb://` — an IP range such as `0.0.0.0/0` is **not** a valid URI.
2. **Push the code to GitHub** (make sure `.env.local` is **not** committed — `.gitignore` already excludes `.env*` except `.env.example`, and `.vercel`).
3. **Import the repository in Vercel** (or link with the Vercel CLI). Keep the default Next.js framework settings; no custom build command is needed (`npm run build`).
4. **Add Environment Variables** in Vercel → Project → **Settings → Environment Variables** (Production, and optionally Preview/Development):

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | Atlas connection string from step 1 (must be a real `mongodb+srv://…` URI) |
   | `AUTH_SECRET` | 32+ random characters |
   | `CAPABILITY_TOKEN_SECRET` | 32+ random characters |
   | `HMAC_SIGNING_SECRET` | 32+ random characters |
   | `AI_API_KEY` | Optional — omit to use the local heuristic judge |
   | `AI_PROVIDER` | Optional — `gemini` (default) or `openai` |
   | `AI_MODEL` | Optional — e.g. `gemini-3.5-flash-lite` or `gpt-4o-mini` |
   | `DAILY_INSPECTION_LIMIT` | Optional — default `50` |

   With the Vercel CLI, add a secret without echoing it (value read from stdin):
   ```bash
   vercel env add MONGODB_URI --environment production --force
   ```
   Then redeploy so the new value is picked up: `vercel --prod --yes`.
5. **Deploy** (Vercel builds `npm run build` automatically). Every push to the production branch redeploys.
6. **Post-deploy smoke test**
   - Open `https://agentwatch-blond.vercel.app`, register a dedicated test account or log in, and confirm `/dashboard` loads.
   - Run the three simulator scenarios (**Normal Task**, **Scraper / Loop Storm**, **Indirect Prompt Injection Leak**) and confirm the expected verdicts.
   - Verify unauthenticated hardening from any machine:
     ```bash
     curl -i https://agentwatch-blond.vercel.app/api/auth/me
     curl -i -X POST https://agentwatch-blond.vercel.app/api/v1/inspect
     ```
     Both must return `401` with clean JSON. Optionally run `node scripts/verify-pipeline.mjs --offline` locally for the 36 security checks.

**Current deployment note:** Production is connected to MongoDB Atlas and was verified end-to-end on 2026-12-18: registration persisted a real user (`201`), login succeeded (`200`), all three simulator scenarios completed through the signed pipeline (`200`), and `/api/stats` reflected the 12 stored events (5 `ALLOW`, 3 `FLAG`, 4 `BLOCKED`). The deployment smoke test also caught and fixed a token-minting bug where Mongoose's `allowedTools` array could not be structured-cloned by `jose` (`issueCapabilityToken()` now normalizes it to a plain string array in `lib/policyEngine.js`).

## Evaluator Test Credentials

A dedicated demo account is live and pre-seeded with sample simulator data from running each of the three 1-click scenarios once (12 events: 5 allowed, 3 flagged, 4 blocked; 1 demo agent). Use it to explore the dashboard, charts, event explorer, hash-chain integrity checks, and analyst feedback without registering.

| Field | Value |
|---|---|
| Live URL | `https://agentwatch-blond.vercel.app` |
| Evaluator Email | `evaluator@agentwatch-demo.example` |
| Evaluator Password | `AgentWatch-Eval-2026!v1` |
| Status | Active — live and pre-seeded with simulator sample data (2026-12-18) |
| Notes | Public, low-privilege demo account containing only synthetic simulator data. It cannot access other users' data (all queries are IDOR-scoped) and is subject to the standard `DAILY_INSPECTION_LIMIT` (50/day). Do not store sensitive data in it. |

> This account is intended for evaluators/viva demonstration. Never commit `.env.local`, MongoDB URIs, API keys, or agent signing secrets. If you modify the demo data and want a clean slate, register your own account on `/register`.

Optional: set `AGENTWATCH_TEST_EMAIL` and `AGENTWATCH_TEST_PASSWORD` in your local environment before running `node scripts/verify-pipeline.mjs --base <url>` so the live E2E checks log in with these evaluator credentials instead of registering an ephemeral account.

## Security & Secrets Hygiene

- **Never commit:** `.env`, `.env.local`, real API keys, database URIs, or the agents' raw signing secrets. `.gitignore` ignores `.env*` except `.env.example`, plus `.vercel`.
- **One-time secrets:** agent signing secrets are shown once at creation. Only an HMAC-derived per-agent secret and its SHA-256 hash are stored server-side (`lib/agentSecrets.js` / `Agent.hmacSecretHash`); passwords are stored as bcrypt hashes (12 rounds) and never returned by APIs.
- **IDOR protection:** agents, events, feedback, and stats are always filtered by the authenticated user's ID; invalid IDs return clean `400`/`404` responses.
- **Error hygiene:** `withRoute()` converts unexpected failures to a generic JSON error without stack traces; structured logs remain server-side.
- **Redaction before persistence:** payload secrets/PII are masked before the event is written to MongoDB or included in any LLM prompt.
- **Fail closed:** bad HMAC, stale timestamps, replayed sequence numbers, disallowed tools, revoked tokens, tainted egress, judge timeouts/errors, and invalid judge output are all denied or blocked rather than allowed.
- **Vulnerability disclosure:** see [`SECURITY.md`](SECURITY.md) for private reporting and the full fail-closed design note.

## Contributing & License

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for local setup, the pre-PR verification checklist (`npm run lint`, `node scripts/verify-pipeline.mjs`, `node scripts/run-eval.mjs`, `npm run build`), and code guidelines.

Licensed under the [MIT License](LICENSE) © 2026 Ahmad Sheraz.

## Project Documentation

| Document | Purpose |
|---|---|
| [`docs/AgentWatch_Project_Booklet.pdf`](docs/AgentWatch_Project_Booklet.pdf) | Final-edition project booklet (18 pages, v2.0): 5-layer architecture, deterministic risk scale & pre-filter rules, 7-step pipeline, exact 79-file tree, database schema, REST API contract, MoSCoW scope, simulator traces with live-seeded evaluator data, local setup, Vercel deployment & live verification, Vercel troubleshooting, 36/36 verification, deterministic + live benchmark results, viva preparation & demo script |
| [`docs/evaluation_results.md`](docs/evaluation_results.md) | Generated AI evaluation report: metrics, category breakdown, confusion matrix, all 30 trace results, methodology (current file = live `gemini-3.5-flash-lite` run) |
| [`SECURITY.md`](SECURITY.md) | Security policy, vulnerability disclosure, fail-closed design notes |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Development workflow and PR checklist |
| [`LICENSE`](LICENSE) | MIT License |
| `scripts/eval-dataset.json` | 30-trace benchmark dataset (benign / loop_scraper / prompt_injection_leak) |
| `scripts/verify-pipeline.mjs` | Offline + optional live security verification (36 unit checks) |
| `scripts/run-eval.mjs` | Benchmark runner (deterministic or `--live`) |

---

Built with Next.js 15, MongoDB Atlas, Zod, jose, and Mongoose — aligned with the OWASP Top 10 for Agentic Applications and the AgentWatch Blueprint.
