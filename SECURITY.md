# Security Policy

AgentWatch is a behavioral firewall and inspection proxy for tool-calling AI agents. We take the security of this reference implementation seriously and welcome responsible disclosure.

## Supported Versions

| Version | Supported |
|---|---|
| `1.x` (`main`) | Yes |
| Older commits / forks | Best effort |

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Use GitHub's private vulnerability reporting:

1. Go to **https://github.com/codesbyahmad/agentwatch/security/advisories/new** (repository **Security → Report a vulnerability**).
2. Include:
   - affected endpoint, file, or layer (`lib/hmacAuth.js`, `lib/policyEngine.js`, `lib/redactor.js`, `/api/v1/inspect`, etc.);
   - a minimal reproduction (request shape, sequence of calls, or payload — never real credentials or production secrets);
   - impact and any suggested remediation.

We aim to acknowledge reports within 3 business days and will credit reporters in the advisory unless you prefer otherwise. Please allow time for a fix before public disclosure.

## Fail-Closed Design Notes

AgentWatch is designed so that failure of a single component never silently downgrades security:

- **Deterministic gates run before the LLM.** Capability JWT validation, `jti` revocation checks, scope binding (`agentId` / `sessionId`), HMAC-SHA256 verification, ±30s timestamp window, monotonic `sequenceNumber`, and causal taint escalation are enforced in code without calling a model.
- **Causal taint is a sticky high-water mark.** Once a session ingests `UNTRUSTED_EXTERNAL` data, any later egress or mutating tool (`http_post`, `send_email`, `send_slack`, `db_write`, `shell_exec`, `write_file`, etc.) is `BLOCKED` as `TAINT_ESCALATION` before payload inspection or judging.
- **Judge output is untrusted input.** Untrusted arguments are wrapped in per-request randomized XML delimiters (`untrusted_payload_<nonce>`) and the model response must pass strict JSON extraction plus `JudgeVerdictSchema` (Zod).
- **Configured judge failures fail closed.** When `AI_API_KEY` is configured, any timeout (4.5s), network/API error, malformed JSON, or schema failure returns `BLOCKED` / `INSPECTION_FAILURE` (risk 100). When no key is configured, the inspector falls back to its local deterministic heuristic (`heuristic:local`) so the demo remains usable.
- **Redaction precedes persistence and LLM calls.** API keys, Bearer tokens, JWTs, AWS keys, sensitive key names, emails, and high-entropy strings are masked by `lib/redactor.js` before events are written to MongoDB or sent to a model provider.
- **Audit log tamper-evidence.** Every stored event is chained with `currentEventHash = SHA256(prevEventHash | canonicalEventJson)` starting from the genesis hash; `GET /api/events/[id]` recomputes `hashValid` and `linkValid`.
- **Error hygiene.** API errors return clean JSON without stack traces; unexpected errors are converted by `withRoute()` in `lib/api.js`.

## Secrets & Deployment Hygiene

- Never commit `.env.local`, `.env`, real API keys, database URIs, or agent signing secrets. `.gitignore` excludes `.env*` (except `.env.example`) and `.vercel`.
- Agent signing secrets are shown once at creation; only a SHA-256 hash of the HMAC-derived secret is stored server-side. Passwords use bcrypt (12 rounds) and are never returned by APIs.
- If a secret is exposed, rotate it immediately (`AUTH_SECRET`, `CAPABILITY_TOKEN_SECRET`, `HMAC_SIGNING_SECRET`, `AI_API_KEY`, `MONGODB_URI` credentials), update Vercel environment variables, and redeploy.
- All queries for agents, events, feedback, and stats are scoped to the authenticated user (IDOR-safe).
- Default operational guardrails: 100 KB max inspect body, 50 inspected events per user per UTC day (`DAILY_INSPECTION_LIMIT`), capability JWT TTL 60–3600s (default 600s).

## Known Operational Notes

- The public Vercel deployment (`https://agentwatch-blond.vercel.app`) is connected to MongoDB Atlas and verified end-to-end (registration, login, simulator, events, stats). For self-hosted or forked deployments, a valid `MONGODB_URI` is required in the environment; without it, database-backed endpoints fail cleanly with a generic `500` while `/`, `/login`, and unauthenticated `401` responses still work.
- The README’s evaluator account is a public, low-privilege demo containing synthetic data only. Do not store real secrets, credentials, or personal data in it; it is subject to the 50 inspections/user/UTC-day limit.
- The LLM judge is probabilistic. The benchmark in `docs/evaluation_results.md` documents both the deterministic baseline and a live `gemini-3.5-flash-lite` run honestly, including one false negative and one fail-closed timeout.
