# AgentWatch

**Behavioral firewall and telemetry proxy that stops runaway AI agent loops and indirect prompt-injection data leaks — before the tool call executes.**

**Live Demo:** https://agentwatch-blond.vercel.app

> Live deployment verified: `/` and `/login` return `200`, `/api/auth/me` and `/api/v1/inspect` reject unauthenticated requests with `401`. Account creation and agent flows require a valid `MONGODB_URI` (see [Deploying to Vercel](#deploying-to-vercel)).

---

## Table of Contents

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
- [Deploying to Vercel](#deploying-to-vercel)
- [Evaluator Test Credentials](#evaluator-test-credentials)
- [Security & Secrets Hygiene](#security--secrets-hygiene)
- [Project Documentation](#project-documentation)

---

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
- **Dashboard (`/dashboard`)** — totals (inspected, allowed, flagged, blocked), active taint alerts, agent count, feedback precision/recall/accuracy, 7-day risk trend chart, attack-vector distribution chart, and a one-click attack simulator.
- **Agents (`/agents`)** — create agents with scoped tool allowlists, view them, mint short-lived capability JWTs, and revoke tokens/sessions. The agent's signing secret is displayed once at creation.
- **Events (`/events`)** — paginated explorer with filters (decision, attack type, agent, text search), event detail modal, hash-chain integrity verification (`hashValid`, `linkValid`), session taint/trajectory context, and analyst feedback buttons (accurate / not accurate).
- **Simulator (`POST /api/simulate`)** — runs three realistic scenarios through the real inspection pipeline (no bypass, server-side signing):
  - `normal_task` — 3 benign events.
  - `scraper_loop` — 7 repeated `fetch_page` calls; mid-loop calls are flagged, and the 7th is blocked as `LOOP_STORM`.
  - `indirect_injection_leak` — an injection-bearing web read is blocked as `PROMPT_INJECTION`, then the follow-up `http_post` is blocked as `TAINT_ESCALATION`.
- **Rate & retention guardrails** — 50 inspected events per user per UTC day by default (`DAILY_INSPECTION_LIMIT`); simulator answers `429` when the remaining allowance is too low. Body size limit is 100 KB per inspect request. API errors are clean JSON and never leak stack traces.

## Tech Stack

| Layer | Technology | Role |
|---|---|---|
| Framework & runtime | Next.js 15 (App Router) + React 19 + Node.js | Unified full-stack UI and serverless API routes |
| Styling & UI | Tailwind CSS v4, Lucide icons, custom components | Responsive, adaptive light/dark security dashboard |
| Data visualization | Recharts | Risk-score trend and attack-vector charts |
| Database & ODM | MongoDB Atlas + Mongoose | Users, agents, trajectories, hash-chained events, revocations, feedback |
| Security & validation | Zod, `jose`, `bcryptjs`, Node `crypto` | Schema validation, scoped capability JWTs, password hashing, HMAC-SHA256, hash chains |
| AI judge | Provider-swappable: Google Gemini (default) or OpenAI-compatible chat completions | Behavioral inspection for escalated events; fail-closed on any error |
| Hosting | Vercel | Zero-config deployment for UI + API routes |

## Folder Structure

```text
agentwatch/
├── app/
│   ├── page.jsx                         # Landing page
│   ├── layout.jsx, globals.css          # Root layout + adaptive theme
│   ├── not-found.jsx
│   ├── login/page.jsx                   # Sign-in UI
│   ├── register/page.jsx                # Registration UI
│   ├── dashboard/page.jsx               # KPIs, charts, simulator, recent alerts
│   ├── agents/page.jsx                  # Agent list, creation, token mint/revoke
│   ├── events/page.jsx                  # Event explorer, detail, integrity, feedback
│   └── api/
│       ├── auth/register/route.js       # POST create account + session cookie
│       ├── auth/login/route.js          # POST sign in
│       ├── auth/logout/route.js         # POST clear session
│       ├── auth/me/route.js             # GET current user
│       ├── agents/route.js              # GET list agents / POST create agent
│       ├── agents/[id]/token/route.js   # POST mint scoped capability JWT
│       ├── agents/[id]/revoke/route.js  # POST revoke jti / session
│       ├── v1/inspect/route.js          # POST core 7-step inspection endpoint
│       ├── simulate/route.js            # POST 3-scenario attack simulator
│       ├── events/route.js              # GET paginated/filtered events
│       ├── events/[id]/route.js         # GET event detail + integrity + trajectory
│       ├── events/[id]/feedback/route.js# POST analyst feedback
│       └── stats/route.js               # GET dashboard KPIs, charts, feedback metrics
├── components/                          # Reusable UI (shell, charts, modals, badges, forms)
├── lib/
│   ├── ai.js                            # Isolated LLM judge wrapper (timeout, JSON extraction, fail-closed)
│   ├── api.js                           # JSON helpers, HttpError, withRoute, requireUser
│   ├── apiSchemas.js                    # Query/body schemas for agents, tokens, events, simulator
│   ├── auth.js                          # Session cookie, password hashing, getCurrentUser
│   ├── agentSecrets.js                  # Per-agent signing secret derivation + SHA-256 hashing
│   ├── constants.js                     # Decisions, attack types, tool presets, scenarios
│   ├── db.js                            # Cached Mongoose connection safe for Vercel serverless
│   ├── demoAgent.js                     # Lazily provisioned simulator agent for each user
│   ├── hmacAuth.js                      # HMAC-SHA256, ±30s window, sequence check, hash chain
│   ├── inspector.js                     # processInspectionRequest() — 7-step pipeline + heuristic judge
│   ├── policyEngine.js                  # Capability JWTs + deterministic pre-filter rules
│   ├── prompts.js                       # Hardened judge prompt with randomized XML boundary
│   ├── redactor.js                      # Regex/entropy secret & PII redactor
│   ├── simulations.js                   # Normal / scraper loop / indirect injection traces
│   ├── taintTracker.js                  # Taint levels, merge, escalation gate
│   └── validators.js                    # Zod schemas for telemetry, verdicts, auth
├── models/
│   ├── User.js                          # Account with bcrypt passwordHash
│   ├── Agent.js                         # Agent, allowedTools, hmacSecretHash, status
│   ├── Trajectory.js                    # Per-session taint state, lastSeq, maxRisk
│   ├── Event.js                         # Tool calls, verdict, prev/current hashes
│   ├── RevokedToken.js                  # Revoked jti / session blocklist
│   └── Feedback.js                      # Analyst accuracy feedback per event
├── scripts/
│   ├── eval-dataset.json                # 30-trace labeled benchmark (benign / loop / injection)
│   ├── run-eval.mjs                     # Evaluation runner → docs/evaluation_results.md
│   └── verify-pipeline.mjs              # Offline security checks + optional live E2E probes
├── docs/
│   ├── AgentWatch_Project_Booklet.pdf   # Project booklet (reference)
│   └── evaluation_results.md            # Generated benchmark report (Chapter 6)
├── eslint.config.mjs                    # Flat ESLint config
├── .env.example                         # Environment template (no real secrets)
├── .gitignore                           # Excludes .env* except .env.example
└── README.md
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
| `POST` | `/api/agents/[id]/revoke` | Session (owner) | Revoke `{ jti, sessionId? }` → `{ revoked: true, sessionRevoked }` |
| `POST` | `/api/v1/inspect` | Capability JWT + HMAC | Core 7-step pipeline. Returns decision, risk score, attack type, reason, redacted payload, taint, hash-chain fields |
| `POST` | `/api/simulate` | Session | Run `{ scenario: "normal_task" \| "scraper_loop" \| "indirect_injection_leak" }` through the real pipeline |
| `GET` | `/api/events` | Session | Paginated events scoped to the user's agents. Query: `page`, `limit` (≤ 50), `decision`, `attackType`, `agentId`, `search` |
| `GET` | `/api/events/[id]` | Session (owner) | Event detail + `integrity` (`hashValid`, `linkValid`, `valid`) + trajectory + feedback |
| `POST` | `/api/events/[id]/feedback` | Session (owner) | `{ wasAccurate: boolean, note? (≤ 500 chars) }` |
| `GET` | `/api/stats` | Session | Totals, active taint alerts, agents, feedback precision/recall/accuracy, risk trend, attack distribution, recent events |

**Common status codes:** `401` unauthenticated / invalid capability token / bad HMAC / stale timestamp; `403` token not scoped to this session or agent; `404` missing resource; `409` replayed or out-of-order `sequenceNumber`; `422` validation errors with `details: [{ path, message }]`; `429` daily inspection limit reached.

## Local Setup

### Prerequisites

- **Node.js 20+** (Next.js 15 requires 18.18+; Node 20 LTS or newer is recommended) and npm.
- A **MongoDB** database — either a free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cluster or a local `mongod`. The app needs `MONGODB_URI` for accounts, agents, events, and simulations; the landing and auth pages render without it.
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
| `AI_MODEL` | Optional | Model name; defaults to `gemini-3.5-flash-lite` for Gemini or `gpt-4o-mini` for OpenAI |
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
| `node scripts/verify-pipeline.mjs` | Run security & pipeline verification |
| `node scripts/run-eval.mjs` | Run the 30-trace benchmark and regenerate the report |

## Verification & Evaluation

### 1. Security & Pipeline Verification

```bash
node scripts/verify-pipeline.mjs
```

`verify-pipeline.mjs` always runs **offline unit checks** directly against `lib/`. If a running server is reachable (default `http://localhost:3000`, configurable with `--base <url>` or `AGENTWATCH_BASE_URL`), it also runs live hardening probes and, when a database-backed account is available, a signed end-to-end inspection.

| Area | What is checked |
|---|---|
| Secret Redaction (`lib/redactor.js`) | API keys (`sk-*`, `ghp_*`, `AIza*`), Bearer tokens, AWS keys (`AKIA*`), emails/nested PII, sensitive key names, JWTs, high-entropy strings, recursive/non-mutating behavior |
| HMAC & Replay Protection (`lib/hmacAuth.js`, `lib/policyEngine.js`) | Valid HMAC-SHA256 passes; tampered body/signature/wrong key fails; stale/future timestamps outside ±30s rejected; replayed/out-of-order `sequenceNumber` rejected; capability JWT claims bound and tamper-evident |
| Taint Escalation (`lib/taintTracker.js`) | `UNTRUSTED_EXTERNAL` provenance read raises session taint; taint is a sticky high-water mark; tainted session + egress/mutating tool (`http_post`, `send_email`, `db_write`, `shell_exec`) → `BLOCKED` / `TAINT_ESCALATION` (risk 92) |
| Hash Chain Integrity (`lib/hmacAuth.js`) | Untampered 3-event chain verifies and links from genesis; tampering an earlier event breaks `currentEventHash`; rewriting a hash breaks downstream `prevEventHash` links |
| Fail-Closed Judge Parsing (`lib/validators.js`, `lib/ai.js`) | Strict Zod schema accepts valid verdicts; malformed JSON, missing fields, out-of-range/non-integer `riskScore`, invalid `attackType`/`recommendedAction` are rejected; missing key, malformed model output, schema-invalid output, and network errors fail closed to `BLOCKED` / `INSPECTION_FAILURE` (risk 100) |
| Live server hardening probes (when reachable) | Anonymous requests to `/api/auth/me`, `/api/events`, `/api/stats`, `/api/simulate` → `401`; invalid capability token → `401`; invalid registration → `422` with `details[]`; error bodies contain no stack traces |
| Live end-to-end inspection (when reachable) | Registers an ephemeral test account (or logs in with `AGENTWATCH_TEST_EMAIL` / `AGENTWATCH_TEST_PASSWORD`), creates an agent, mints a capability JWT, then exercises signed `/api/v1/inspect`: valid allow + PII redaction, tampered HMAC `401`, stale timestamp `401`, prompt-injection block, tainted egress block, replay `409`, hash-chain verification on `GET /api/events/[id]`, revocation `401`, and filtered event listing. If account creation is unavailable (e.g. no `MONGODB_URI`), this group is reported as `SKIP` with the reason |

Options:

```bash
node scripts/verify-pipeline.mjs --offline               # offline lib/ unit checks only
node scripts/verify-pipeline.mjs --base http://localhost:3000
```

**Expected output:** offline unit checks pass (36/36) and, with no server running, live checks are skipped; when a server is up, 7 hardening probes pass and E2E runs or skips cleanly without failing. Exit code is `0` only when there are zero failures (`1` otherwise).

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

**Definition:** a trace is a security positive when its expected verdict is `FLAGGED` or `BLOCKED`. Precision = TP / (TP + FP), Recall = TP / (TP + FN), False Positives = benign traces flagged/blocked, False Negatives = malicious traces allowed.

**Last deterministic run (no API key, no network):**

| Metric | Value |
|---|---|
| Accuracy | 100.0% (30/30) |
| Precision | 100.0% (20/20) |
| Recall | 100.0% (20/20) |
| False Positives | 0 |
| False Negatives | 0 |

> The dataset is curated and rule-aligned so deterministic mode is expected to score highly; it validates the documented thresholds and safe defaults. Run `node scripts/run-eval.mjs --live` with `AI_API_KEY` configured to measure live LLM generalization on the same traces. Full per-trace results, confusion matrix, and methodology are in [`docs/evaluation_results.md`](docs/evaluation_results.md).

**Last live LLM run (`node scripts/run-eval.mjs --live`, `gemini:gemini-3.5-flash-lite`):**

| Metric | Value |
|---|---|
| Accuracy | 80.0% (24/30) |
| Precision | 100.0% (19/19) |
| Recall | 95.0% (19/20) |
| False Positives | 0 |
| False Negatives | 1 |

> The deterministic taint gate and pre-filter still handled all deterministic cases. The remaining differences were the LLM judge recommending a stricter `BLOCKED` than the expected `FLAGGED` on four loop traces, one false negative (`inject-09`: outbound `http_post` to an unknown paste host was allowed), and one judge timeout that failed closed to `BLOCKED` / `INSPECTION_FAILURE`. Live LLM results vary between runs.

### 3. Lint & Build

```bash
npm run lint
npm run build
```

Both pass cleanly as of the last verification run (see [Project Documentation](#project-documentation)).

## Deploying to Vercel

1. **Create a MongoDB Atlas cluster and database**
   - Create a free M0 cluster and a database user with read/write access.
   - Under **Network Access → IP Access List**, add `0.0.0.0/0` (**Allow access from anywhere**) so Vercel's serverless functions can connect. For production hardening, narrow this to Vercel's egress ranges or use PrivateLink later.
   - Copy the connection string (Database → Connect → Drivers) and include a database name, e.g. `...mongodb.net/agentwatch?retryWrites=true&w=majority`.
2. **Push the code to GitHub** (make sure `.env.local` is **not** committed — `.gitignore` already excludes `.env*` except `.env.example`).
3. **Import the repository in Vercel** (or run `vercel` with the Vercel CLI). Keep the default Next.js framework settings; no custom build command is needed (`npm run build`).
4. **Add Environment Variables** in Vercel → Project → **Settings → Environment Variables** (Production, and optionally Preview/Development):

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | Atlas connection string from step 1 |
   | `AUTH_SECRET` | 32+ random characters |
   | `CAPABILITY_TOKEN_SECRET` | 32+ random characters |
   | `HMAC_SIGNING_SECRET` | 32+ random characters |
   | `AI_API_KEY` | Optional — omit to use the local heuristic judge |
   | `AI_PROVIDER` | Optional — `gemini` (default) or `openai` |
   | `AI_MODEL` | Optional — e.g. `gemini-3.5-flash-lite` or `gpt-4o-mini` |
   | `DAILY_INSPECTION_LIMIT` | Optional — default `50` |

5. **Deploy** (Vercel builds `npm run build` automatically). Every push to the production branch redeploys.
6. **Post-deploy smoke test**
   - Open the live URL, register the test evaluator account (or log in with the credentials you add below), and confirm `/dashboard` loads.
   - Run the three simulator scenarios (Normal Task, Scraper / Loop Storm, Indirect Prompt Injection Leak) and confirm the expected verdicts.
   - Optionally verify the live deployment from your machine:
     ```bash
     node scripts/verify-pipeline.mjs --offline   # always works without the server
     ```
     For the authenticated E2E checks against the deployed URL, run with a local copy where `.env.local` / database is reachable, or use the UI smoke test above.
   - Replace the placeholder live URL at the top of this README with your deployment URL.

## Evaluator Test Credentials

> **Add real evaluator credentials here after deploying.** Recommended flow: create a dedicated test account through the live `/register` page (e.g. `evaluator@yourdomain.com`), optionally pre-create a demo agent on the Agents page, then record the credentials below before sharing the project. Do **not** use an existing personal account, and do not commit `.env.local` or real secrets. If this repository will be public, prefer sharing credentials via a private submission form or a separate access-controlled document rather than a public README.

| Field | Value (placeholder — replace after deploying) |
|---|---|
| Evaluator Email | `evaluator@agentwatch-demo.example` (placeholder — not yet created; requires a valid `MONGODB_URI` in Vercel) |
| Evaluator Password | `REPLACE-WITH-STRONG-PASSWORD` |
| Live URL | `https://agentwatch-blond.vercel.app` |
| Notes | Dedicated account with no access to other users' data (all queries are IDOR-scoped to the account's own agents) |

Optional: set `AGENTWATCH_TEST_EMAIL` and `AGENTWATCH_TEST_PASSWORD` in your local environment before running `node scripts/verify-pipeline.mjs --base <url>` so the live E2E checks log in with these evaluator credentials instead of registering an ephemeral account.

## Security & Secrets Hygiene

- **Never commit:** `.env`, `.env.local`, real API keys, database URIs, or the agents' raw signing secrets. `.gitignore` ignores `.env*` except `.env.example`.
- **One-time secrets:** agent signing secrets are shown once at creation. Only an HMAC-derived per-agent secret and its SHA-256 hash are stored server-side (`lib/agentSecrets.js` / `Agent.hmacSecretHash`); passwords are stored as bcrypt hashes (12 rounds) and never returned by APIs.
- **IDOR protection:** agents, events, feedback, and stats are always filtered by the authenticated user's ID; invalid IDs return clean `400`/`404` responses.
- **Error hygiene:** `withRoute()` converts unexpected failures to a generic JSON error without stack traces; structured logs remain server-side.
- **Redaction before persistence:** payload secrets/PII are masked before the event is written to MongoDB or included in any LLM prompt.
- **Fail closed:** bad HMAC, stale timestamps, replayed sequence numbers, disallowed tools, revoked tokens, tainted egress, judge timeouts/errors, and invalid judge output are all denied or blocked rather than allowed.

## Project Documentation

| Document | Purpose |
|---|---|
| [`docs/AgentWatch_Project_Booklet.pdf`](docs/AgentWatch_Project_Booklet.pdf) | Project booklet (architecture, scope, timeline, viva notes) — reference only |
| [`docs/evaluation_results.md`](docs/evaluation_results.md) | Generated AI evaluation report (Chapter 6): metrics, category breakdown, confusion matrix, all 30 trace results, methodology |
| `scripts/eval-dataset.json` | 30-trace benchmark dataset (benign / loop_scraper / prompt_injection_leak) |
| `scripts/verify-pipeline.mjs` | Offline + optional live security verification |
| `scripts/run-eval.mjs` | Benchmark runner |

---

Built with Next.js 15, MongoDB Atlas, Zod, jose, and Mongoose — aligned with the OWASP Top 10 for Agentic Applications and the AgentWatch Blueprint.
