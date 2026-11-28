# DATABASE.md — PostgreSQL Schema & Drizzle ORM

> **Platform Note**: In AI Studio Cloud SQL, PostgreSQL schema management and type-safe queries use **Drizzle ORM** (`drizzle-orm/node-postgres` + `pg.Pool` Object Method).

## Tables (17 Core Competition Tables)
1. `administrators` — Authorized competition administrators (linked to Firebase Auth UID & email).
2. `batches` — Batch lifecycle (`DRAFT` → `LOGIN_OPEN` → `LOCKED` → `RUNNING` → `CLOSED`) and server-controlled deadlines.
3. `students` — Competition roster (`competition_id`, `full_name`, `class_name`, `section`, `batch_id`, `access_code_hash`).
4. `sessions` — Active operator sessions with SHA-256 token hashes, heartbeat timestamps, and single-session enforcement.
5. `challenges` — Public definitions for Q01–Q60.
6. `challenge_variants` — Server-side validation rules and optional batch variants.
7. `player_progress` — Authoritative chapter, obstacle, sector coordinates, discovered rooms, repaired machinery, unlocked pathways, and counters.
8. `attempts` — Complete audit log of every puzzle submission.
9. `challenge_completions` — Idempotent unique completions `(student_id, challenge_id)`.
10. `obstacle_completions` — Idempotent obstacle clearances `(student_id, obstacle_number)`.
11. `chapter_completions` — Idempotent chapter clearances `(student_id, chapter_number)`.
12. `cutscene_checkpoints` — Server-verified cutscene start and completion timestamps enforcing minimum durations.
13. `evidence_inventory` — Collected items and journal records persisted per student.
14. `competition_results` — Official server-timestamped completion results and rankings.
15. `qualification_records` — Administrator-approved Phase Two qualifier records (top 72).
16. `technical_incidents` — Logged competition incidents and resolutions.
17. `audit_logs` — Immutable administrative and security audit trail.
