# TESTING.md — Automated Verification & Load Testing

## Test Suites
1. **Unit, Puzzle & Security Tests (`npx vitest run`)**:
   - `tests/unit/validators.test.ts` — Verifies all 100 official challenge validators (`Q01`–`Q100`), alternate solutions, neutral rejection, and ranking tie-breakers.
   - `src/server/puzzles/__tests__/questionSets.test.ts` — Verifies all 5 deterministic question sets (500 questions), answer-key isolation, PDF export, and admin hierarchy protection.
   - `tests/unit/publishAuditHardening.test.ts` — Verifies production secret checks, CSV formula-injection neutralization, RFC-4180 CSV parsing, SSE per-student connection capping, and student settings toggles.
   - Additional suites across `tests/` and `src/**/__tests__/` covering Mock Arena isolation, cutscene guards, shuffle determinism, proctor telemetry, voice pronunciation, and UI helpers.
2. **Load & Concurrency Suites (require a running local server + PostgreSQL)**:
   - `scripts/ultimate-600-user-test.ts` — 600-user simultaneous login, SSE stream, batch start, broadcast, gameplay, and security pen-test suite.
   - `tests/load/e2e-500-full-game.ts` & `tests/load/ramp-50-to-400.ts` — Multi-hundred virtual user ramp and full-game stress runners.
   - `tests/load/k6-competition.js` — k6 load script template for 250+ concurrent operators.

## Running Automated Tests
```bash
npm run lint
npm run build
npx vitest run
```
