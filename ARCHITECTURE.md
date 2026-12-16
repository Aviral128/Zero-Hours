# ARCHITECTURE.md — CHRONOSPHERE: ZERO HOUR

## High-Level System Architecture
```
[Browser Client: React 19 + Phaser 4 + Zustand + Tailwind 4 + Web Audio API]
   │  ├── Student Route (/)        : Title Screen → Operator Login (REAL / MOCK) → Waiting Room → 2.5D Facility + 12 Puzzle Engines + Gate Minigames + Cutscenes → Completion & Certificate
   │  └── Admin Route (/admin)     : Role-based Admin / Super Admin Sign-In (Local + Firebase Auth) → Overview, Students, Batches, Live Monitor, Results & CSV Export, Mock Arena, Question Studio, Proctoring, God Command, Team, Incidents
   │
   ▼  HTTPS/LAN REST API + Server-Sent Events (/api/student/events, /api/mock/events, /api/admin/events) with polling fallback
[Node.js Express Server (server.ts — Port 3000, graceful SIGTERM/SIGINT)]
   ├── Auth Layer        : Student scrypt access-code verification + adaptive HttpOnly/Bearer tokens; Admin opaque sessions (5-min idle timeout) + Firebase Admin ID token verification
   ├── Puzzle Validator  : Server-only validation rules for 100 official challenges (Q01–Q100 × 5 Sets = 500 questions) + 20 Mock stations (M01–M20) across 12 engine types + deterministic per-student shuffling + rate limiting + idempotent transactions
   ├── Competition Engine: Server-authoritative personal stopwatch, sequential progression enforcement, cutscene verification, Peak Rush & gate minigames, ranking & 72-qualifier approval
   ├── Voice Proxy       : Authenticated `/api/voice/speak` (Edge Neural en-IN primary, optional Gemini TTS backup, bounded RAM+disk cache, `DISABLE_EXTERNAL_TTS=true` offline LAN mode)
   └── Realtime Hub      : SSE fan-out with per-student stream cap (`MAX_STREAMS_PER_STUDENT = 3`) for mode switches, batch updates, KICK/SYNC commands, and admin telemetry
   │
   ▼  PostgreSQL Connection Pool (pg.Pool max: 60 + Drizzle ORM)
[Cloud SQL / PostgreSQL] — 29 normalized tables (18 Official + 10 Mock + 1 System Settings)
```

## Security Boundaries
- **Answer Key Isolation**: All expected answers and alternate solutions live strictly inside `src/server/puzzles/` and `challenge_variants.validation_rule`. Client payloads returned from `/api/student/challenges/:id` and `/api/mock/challenges/:id` only contain student-facing prompts, visual assets, and interactive configuration.
- **Progression Integrity**: A challenge cannot be submitted unless prior prerequisites and opening cutscenes are verified complete in PostgreSQL. Cutscene completion enforces server-recorded elapsed time.
- **Single Active Session**: Logging in revokes any prior active session token for that student and kicks stale SSE tabs, ensuring one active session per operator.
- **Offline LAN & AI Isolation**: Zero external AI calls are used for gameplay or puzzle validation. Optional neural TTS (`POST /api/voice/speak`) requires an active session and can be fully disabled via `DISABLE_EXTERNAL_TTS=true` for air-gapped LAN operation.
