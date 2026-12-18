# Contributing to AgentWatch

Thanks for your interest in improving AgentWatch. This project is a compact full-stack Next.js 15 reference implementation, so keeping changes focused, tested, and easy to review matters.

## Development Setup

1. Install **Node.js 20+** and npm.
2. Fork and clone the repository, then install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and fill in the values. Never commit `.env.local`.
   - `MONGODB_URI` — MongoDB Atlas (or local MongoDB) connection string.
   - `AUTH_SECRET`, `CAPABILITY_TOKEN_SECRET`, `HMAC_SIGNING_SECRET` — 32+ character random secrets (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
   - `AI_API_KEY`, `AI_PROVIDER` (`gemini` default or `openai`), `AI_MODEL` (default `gemini-3.5-flash-lite` / `gpt-4o-mini`), `DAILY_INSPECTION_LIMIT` (default `50`) — optional.
4. Start the dev server:
   ```bash
   npm run dev
   ```

## Before Opening a Pull Request

Run the checks locally and include the results in your PR description:

```bash
npm run lint                  # ESLint must pass
node scripts/verify-pipeline.mjs   # 36/36 offline security checks must pass
node scripts/run-eval.mjs     # deterministic 30-trace benchmark (no network)
npm run build                 # production build must succeed
```

If you change the AI judge, prompts, or policy rules, also run `node scripts/run-eval.mjs --live` when `AI_API_KEY` is available and note the metrics.

## Guidelines

- **Preserve fail-closed behavior.** Any error in token validation, HMAC, timestamps, sequences, taint gates, judge timeouts, or schema validation must deny or block, never silently allow.
- **Security layers are independent.** Deterministic checks (capability JWT, taint gate, HMAC/hash chain, pre-filters) must keep working without the LLM.
- **Redact before storing or calling an LLM.** New sensitive fields belong in `lib/redactor.js` and should be covered by checks in `scripts/verify-pipeline.mjs`.
- **Update docs when behavior changes.** Keep `README.md`, `docs/evaluation_results.md` (regenerate via the runner), and the API reference accurate.
- **Never include secrets** in commits, issues, screenshots, or logs. Report vulnerabilities privately as described in [`SECURITY.md`](SECURITY.md).

## Commit & PR Style

- Use short, imperative commit subjects (e.g. `Harden loop pre-filter threshold`).
- Keep pull requests scoped to one change; describe the motivation, approach, and verification commands run.
- Add or update entries in `scripts/verify-pipeline.mjs` for new security-critical behavior.

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
