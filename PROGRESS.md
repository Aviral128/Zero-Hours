# PROGRESS.md — Development Log

## Completed Milestones (1–10)
- **Database**: Provisioned Cloud SQL PostgreSQL (`asia-southeast1`) with Drizzle ORM (`src/db/schema.ts`, 17 tables verified via `information_schema.columns`).
- **Server-Side Competition Engine**: Implemented all 60 challenges (`Q01`–`Q60`), private server-only validation rules (`src/server/puzzles/validators.ts`), scrypt access-code hashing, single-session enforcement, rate limiting, server-authoritative batch timer, unskippable cutscene duration enforcement, SSE realtime hub, and 72-qualifier ranking/shortage engine.
- **2.5D Facility Gameplay**: Built Phaser 3 scene (`FacilityScene.ts`) covering all 5 interconnected sectors, 20 major obstacles, 60 physical stations, directional animated operator sprite, sliding doors, elevators, Fog-of-War minimap, and graphics presets (`Low`/`Balanced`/`High`).
- **12 Reusable Puzzle Engines**: Implemented Wiring, Lock & Key (including Q60 Final Protocol Circular Ring), Hidden Object, Maze & Rotating Pipes, Detective Evidence, Technical Diagnosis, Logic (Switches, Ordering, Balance Scale), Memory, Rhythm (100/110 BPM Web Audio), Physics, Mathematics, and Python Debugging.
- **Narrative & Cutscenes**: Implemented all 6 unskippable cutscenes (`CS01`–`CS06`, 240s total) with TEMI, ECHO, and Dr. Mira Sen art portraits and Web Audio synthesizer cues.
- **Administrator Console (`/admin`)**: Secured with Firebase Auth Google Sign-In; supports batch lifecycle controls, CSV roster import with one-time generated access codes, live participant monitor, official results, 72-qualifier approval, CSV export, and technical incident management.
- **Verification**: Running automated Vitest suite (`tests/unit/validators.test.ts`), TypeScript lint (`lint_applet`), and production build (`compile_applet`).
