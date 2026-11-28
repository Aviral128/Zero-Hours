# TASKS.md — Milestone Tracking

- [x] **Milestone 1**: Repository documentation (`MASTER_SPEC.md`, `AGENTS.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `PUZZLE_SPEC.md`, `STORYLINE.md`, `DATABASE.md`, `TESTING.md`, `DEPLOYMENT.md`), Cloud SQL PostgreSQL provisioning, Drizzle schema (17 tables), visual assets.
- [x] **Milestone 2**: Phaser 3 2.5D facility exploration engine (`src/game/FacilityScene.ts`, `src/game/PhaserFacilityView.tsx`), directional character animation, collision detection, sliding bulkheads, depth sorting, camera follow, Fog-of-War minimap, interactive objects.
- [x] **Milestone 3**: All 12 reusable interactive puzzle engines (`PhysicalEngines.tsx`, `CognitiveEngines.tsx`, `TechnicalEngines.tsx`, `ChallengeModal.tsx`).
- [x] **Milestone 4**: All 60 challenges and 20 environmental obstacles with server-side validation (`src/server/puzzles/catalog.ts`, `src/server/puzzles/validators.ts`).
- [x] **Milestone 5**: All 5 interconnected chapters (`src/shared/worldMaps.ts`) with persistent repaired machinery & unlocked pathways.
- [x] **Milestone 6**: TEMI, ECHO, Dr. Mira Sen, Web Audio API procedural soundtrack & SFX (`src/audio/soundEngine.ts`), 6 unskippable cutscenes (`src/shared/cutscenes.ts`, `src/components/cutscene/CutscenePlayer.tsx`).
- [x] **Milestone 7**: Student Competition ID + Access Code authentication, Waiting Room, server-authoritative 55-minute timer, SSE real-time sync & reconnection recovery (`src/server/routes/studentRoutes.ts`, `src/server/realtime.ts`).
- [x] **Milestone 8**: Separate authenticated Administrator Dashboard (`src/components/admin/AdminDashboard.tsx`, `src/server/routes/adminRoutes.ts`) with Firebase Auth, Overview, CSV Roster Import & Access Code Generation, Batch Controls, Live Monitor, Results, 72 Qualifier Approval, CSV Export, Incident Log.
- [x] **Milestone 9**: Automated Vitest suite (`tests/unit/validators.test.ts`), k6 250-player load test script (`tests/load/k6-competition.js`), security hardening, performance presets.
- [x] **Milestone 10**: Final compilation, lint verification, unit test execution, and deployment configuration (`docker-compose.yml`, `DEPLOYMENT.md`).
