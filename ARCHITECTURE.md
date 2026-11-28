# ARCHITECTURE.md — CHRONOSPHERE: ZERO HOUR

## High-Level System Architecture
```
[Browser Client: React 19 + Phaser 3 + Zustand + Web Audio API]
   │  ├── Student Route (/)        : Title Screen → Operator Login → Waiting Room → 2.5D Facility + 12 Puzzle Engines + Cutscenes → Completion Screen
   │  └── Admin Route (/admin)     : Firebase Auth Google Sign-In → Overview, Students, Batches, Live Monitor, Results & 72 Qualifiers, Incidents
   │
   ▼  HTTPS REST API + Server-Sent Events (/api/events) with polling fallback
[Node.js Express Server (server.ts — Port 3000)]
   ├── Auth Layer        : Student scrypt access-code verification + HttpOnly/Bearer session tokens; Firebase Admin ID token verification for Admins
   ├── Puzzle Validator  : Server-only validation rules for all 60 challenges across 12 engine types + rate limiting + idempotent transactions
   ├── Competition Engine: Server-authoritative batch timer, sequential progression enforcement, cutscene minimum-duration verification, ranking & qualification
   └── Realtime Hub      : SSE fan-out for batch state changes (LOGIN_OPEN → RUNNING → CLOSED) and live admin telemetry
   │
   ▼  PostgreSQL Connection Pool (pg.Pool Object Method + Drizzle ORM)
[Cloud SQL / PostgreSQL] — 17 normalized competition tables
```

## Security Boundaries
- **Answer Key Isolation**: All expected answers and alternate solutions live strictly inside `src/server/puzzles/validators.ts` and `challenge_variants.validation_rule`. Client payloads returned from `/api/challenges/:id` only contain student-facing prompts, evidence assets, and interactive configuration.
- **Progression Integrity**: A challenge cannot be submitted unless the prior challenge (or chapter opening cutscene) has been verified complete in PostgreSQL. Cutscene completion enforces server-recorded elapsed time `>= requiredDurationSec - 2s` (accounting for network jitter without allowing skipping).
- **Single Active Session**: Logging in with a Competition ID revokes any prior active session token for that student or blocks simultaneous play, ensuring one active session per operator.
- **No External AI Runtime**: Zero runtime calls to Gemini, OpenAI, or external APIs during competition play.
