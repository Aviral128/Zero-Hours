# AGENTS.md — Multi-Agent Development Protocol

Every AI coding agent operating in this repository MUST read `MASTER_SPEC.md`, `AGENTS.md`, and `PROGRESS.md` before modifying code.

## Core Engineering Rules
1. Single shared Git repository with clean modular boundaries:
   - `src/db/` — PostgreSQL schema (Drizzle ORM) and pooled database access.
   - `src/server/` — Server-side challenge definitions, private answer validators, authentication, batch engine, SSE stream, and admin APIs.
   - `src/shared/` — Public TypeScript types, world map metadata, and cutscene scripts (ZERO private answer keys).
   - `src/game/` — Phaser 3 2.5D facility exploration engine, procedural environment art, lighting, collisions, depth sorting, and camera follow.
   - `src/components/puzzles/` — 12 reusable interactive challenge engines.
   - `src/components/cutscene/` — Unskippable cinematic cutscene timeline player.
   - `src/components/admin/` — Separate authenticated Administrator Dashboard.
   - `src/audio/` — Web Audio API procedural electronic soundtrack and sound effects synthesizer.
2. Never ship private validation rules or answer keys in client-side bundles (`src/components`, `src/game`, `src/shared`).
3. Never add hint buttons, hint counters, skip controls, fast-forward buttons, or pause buttons for students.
4. Never substitute real database persistence or validation with client-side `localStorage` mocks.
5. Verify compilation (`npm run build` and `npm run lint`) and automated tests (`npx vitest run`) before closing milestones.
