# DATABASE.md — PostgreSQL Schema & Drizzle ORM

> **Platform Note**: PostgreSQL schema management and type-safe queries use **Drizzle ORM** (`drizzle-orm/node-postgres` + `pg.Pool`, `max: 60` connections in `src/db/index.ts`).

## Tables (29 Normalized PostgreSQL Tables)

### Core Official Competition Tables (18)
1. `administrators` — Authorized Super Admin and Admin accounts (username/password scrypt hashes and/or Firebase Auth UID & email).
2. `admin_sessions` — Server-issued opaque admin session tokens with SHA-256 hashes, device telemetry, and 5-minute inactivity auto-logout.
3. `batches` — Batch lifecycle (`DRAFT` → `LOGIN_OPEN` → `LOCKED` → `RUNNING` → `CLOSED`), assigned `question_set` (1–5), and timestamps.
4. `students` — Official competition roster (`competition_id`, `full_name`, `class_name`, `section`, `batch_id`, `access_code_hash`, `access_code_enc`).
5. `sessions` — Active operator sessions with SHA-256 token hashes, throttled heartbeat timestamps, and single-session enforcement.
6. `challenges` — Public definitions for `Q01`–`Q100`.
7. `challenge_variants` — Server-side validation rules and optional per-set (`1..5`) / per-batch overrides.
8. `player_progress` — Authoritative chapter, obstacle, sector coordinates, stopwatch timers, Peak Rush / battery bonuses, proctor strike/lock state, and counters.
9. `attempts` — Complete audit log of every official puzzle submission.
10. `challenge_completions` — Idempotent unique completions `(student_id, challenge_id)` with `CORRECT` / `INCORRECT` outcome.
11. `obstacle_completions` — Idempotent obstacle clearances `(student_id, obstacle_number)` (`1..20`).
12. `chapter_completions` — Idempotent chapter clearances `(student_id, chapter_number)` (`1..5`).
13. `cutscene_checkpoints` — Server-verified cutscene start and completion timestamps (`CS01`–`CS06`).
14. `evidence_inventory` — Collected items and journal records persisted per student.
15. `competition_results` — Official server-timestamped completion results, elapsed times, and rankings.
16. `qualification_records` — Administrator-approved Phase Two qualifier records (top 72).
17. `technical_incidents` — Logged competition incidents (manual + auto-captured 5xx/client errors) and resolutions.
18. `audit_logs` — Immutable administrative and security audit trail.

### Isolated Mock Practice Arena Tables (10)
19. `mock_batches` — Mock Practice batches isolated from official batches.
20. `mock_students` — Mock Practice participant roster (`mock_id`, `access_code_hash`, `access_code_enc`).
21. `mock_sessions` — Active Mock Practice sessions (`cs_mock_session`).
22. `mock_player_progress` — Mock Practice progress across 4 chambers, 20 stations (`M01`–`M20`), and gate minigames.
23. `mock_attempts` — Mock submission log (`M01`–`M20`).
24. `mock_challenge_completions` — Idempotent mock station completions (`M01`–`M20`).
25. `mock_obstacle_completions` — Idempotent mock chamber clearances (`1..4`).
26. `mock_cutscene_checkpoints` — Server-verified mock cutscenes (`MCS01`, `MCS02`).
27. `mock_evidence_inventory` — Mock journal items.
28. `mock_results` — Mock Practice completion records and rankings.

### Global System State Table (1)
29. `system_settings` — Global key-value settings including `active_game_mode` (`REAL` | `MOCK`), `peak_rush_state`, and custom Question Studio overrides.
