# TESTING.md — Automated Verification & Load Testing

## Test Suites
1. **Unit & Validator Tests (`tests/unit/validators.test.ts`)**:
   - Verifies all 60 challenge validators (Q01–Q60).
   - Verifies alternate valid solutions (e.g., Q10/Q23/Q46/Q55 alternate orthogonal maze paths, Q21 XOR ON/OFF & OFF/ON, Q47 balanced scale both orientations, Q53 permission matrix both valid states, Q34/Q41/Q52 whitespace-tolerant Python repairs).
   - Verifies invalid submission rejection with neutral feedback.
   - Verifies ranking & qualification tie-breaking and shortage detection.
2. **Load Testing (`tests/load/k6-competition.js`)**:
   - k6 script simulating 250 concurrent operators through login, waiting room, batch start spike, SSE stream connection, puzzle submissions, and reconnection recovery.
3. **E2E Verification (`tests/e2e/full-playthrough.spec.ts`)**:
   - Playwright specification template for automated five-chapter playthrough in test-only environments.

## Running Tests
```bash
npx vitest run
```
