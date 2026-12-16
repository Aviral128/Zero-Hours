import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const administrators = pgTable('administrators', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('PROCTOR'), // SUPER_ADMIN | PROCTOR
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminSessions = pgTable(
  'admin_sessions',
  {
    id: serial('id').primaryKey(),
    adminId: integer('admin_id')
      .references(() => administrators.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    deviceInfo: jsonb('device_info'),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('admin_sessions_admin_idx').on(table.adminId)]
);


export const batches = pgTable('batches', {
  id: serial('id').primaryKey(),
  batchCode: text('batch_code').notNull().unique(),
  name: text('name').notNull(),
  status: text('status').notNull().default('DRAFT'), // DRAFT | LOGIN_OPEN | LOCKED | RUNNING | CLOSED
  durationMinutes: integer('duration_minutes').notNull().default(180),
  questionSet: integer('question_set').notNull().default(1), // 1..5 official question bank set
  loginOpenedAt: timestamp('login_opened_at'),
  startedAt: timestamp('started_at'),
  deadlineAt: timestamp('deadline_at'),
  closedAt: timestamp('closed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const students = pgTable(
  'students',
  {
    id: serial('id').primaryKey(),
    competitionId: text('competition_id').notNull().unique(),
    fullName: text('full_name').notNull(),
    className: text('class_name').notNull(), // '9' | '10' | '11'
    section: text('section').notNull().default('A'),
    batchId: integer('batch_id').references(() => batches.id, { onDelete: 'set null' }),
    accessCodeHash: text('access_code_hash').notNull(),
    accessCodeEnc: text('access_code_enc'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('students_batch_idx').on(table.batchId),
    index('students_class_idx').on(table.className),
  ]
);

export const sessions = pgTable(
  'sessions',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    batchId: integer('batch_id')
      .references(() => batches.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    status: text('status').notNull().default('WAITING'), // WAITING | ACTIVE | COMPLETED | EXPIRED | REVOKED
    connected: boolean('connected').notNull().default(true),
    lastHeartbeatAt: timestamp('last_heartbeat_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    clientMeta: jsonb('client_meta'),
  },
  (table) => [
    index('sessions_student_idx').on(table.studentId),
    index('sessions_batch_idx').on(table.batchId),
    index('sessions_status_idx').on(table.status),
  ]
);

export const challenges = pgTable('challenges', {
  id: text('id').primaryKey(), // 'Q01' .. 'Q100'
  chapterNumber: integer('chapter_number').notNull(),
  obstacleNumber: integer('obstacle_number').notNull(),
  orderIndex: integer('order_index').notNull().unique(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  difficulty: text('difficulty').notNull(), // EASY | MEDIUM | HARD
  estimatedSeconds: integer('estimated_seconds').notNull(),
  instructions: text('instructions').notNull(),
  evidenceAssets: jsonb('evidence_assets').notNull(),
  interactiveConfig: jsonb('interactive_config').notNull(),
  accessibilityConfig: jsonb('accessibility_config').notNull(),
});

export const challengeVariants = pgTable(
  'challenge_variants',
  {
    id: serial('id').primaryKey(),
    challengeId: text('challenge_id')
      .references(() => challenges.id, { onDelete: 'cascade' })
      .notNull(),
    variantKey: text('variant_key').notNull(),
    interactiveConfig: jsonb('interactive_config').notNull(),
    validationRule: jsonb('validation_rule').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
  },
  (table) => [uniqueIndex('challenge_variant_unique_idx').on(table.challengeId, table.variantKey)]
);

export const playerProgress = pgTable(
  'player_progress',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    batchId: integer('batch_id')
      .references(() => batches.id, { onDelete: 'cascade' })
      .notNull(),
    currentChapter: integer('current_chapter').notNull().default(1),
    currentObstacle: integer('current_obstacle').notNull().default(1),
    currentSector: text('current_sector').notNull().default('SECTOR_1_ENGINEERING'),
    posX: integer('pos_x').notNull().default(160),
    posY: integer('pos_y').notNull().default(240),
    discoveredRooms: jsonb('discovered_rooms').notNull().default(['engineering_entrance']),
    repairedMachinery: jsonb('repaired_machinery').notNull().default([]),
    unlockedPathways: jsonb('unlocked_pathways').notNull().default([]),
    completedChallengesCount: integer('completed_challenges_count').notNull().default(0),
    correctChallengesCount: integer('correct_challenges_count').notNull().default(0),
    incorrectChallengesCount: integer('incorrect_challenges_count').notNull().default(0),
    incorrectSubmissionsCount: integer('incorrect_submissions_count').notNull().default(0),
    startedPlayingAt: timestamp('started_playing_at'),
    accumulatedElapsedMs: integer('accumulated_elapsed_ms').notNull().default(0),
    activeTimerStartedAt: timestamp('active_timer_started_at'),
    completedGateMinigames: jsonb('completed_gate_minigames').notNull().default([]),
    minigameBonusPoints: integer('minigame_bonus_points').notNull().default(0),
    batteryBonusMs: integer('battery_bonus_ms').notNull().default(0),
    completedGameAt: timestamp('completed_game_at'),
    proctorWarningsCount: integer('proctor_warnings_count').notNull().default(0),
    proctorLocked: boolean('proctor_locked').notNull().default(false),
    proctorLockedAt: timestamp('proctor_locked_at'),
    proctorLastViolation: text('proctor_last_violation'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('player_progress_batch_idx').on(table.batchId)]
);

export const attempts = pgTable(
  'attempts',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    sessionId: integer('session_id')
      .references(() => sessions.id, { onDelete: 'set null' }),
    challengeId: text('challenge_id').notNull(),
    submittedPayload: jsonb('submitted_payload').notNull(),
    isCorrect: boolean('is_correct').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('attempts_student_challenge_idx').on(table.studentId, table.challengeId),
    index('attempts_created_idx').on(table.createdAt),
  ]
);

export const challengeCompletions = pgTable(
  'challenge_completions',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    challengeId: text('challenge_id').notNull(),
    outcome: text('outcome').notNull().default('CORRECT'), // CORRECT | INCORRECT
    attemptsCount: integer('attempts_count').notNull().default(1),
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('challenge_completions_student_challenge_uq').on(
      table.studentId,
      table.challengeId
    ),
  ]
);

export const obstacleCompletions = pgTable(
  'obstacle_completions',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    obstacleNumber: integer('obstacle_number').notNull(),
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('obstacle_completions_student_obs_uq').on(
      table.studentId,
      table.obstacleNumber
    ),
  ]
);

export const chapterCompletions = pgTable(
  'chapter_completions',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    chapterNumber: integer('chapter_number').notNull(),
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('chapter_completions_student_chap_uq').on(
      table.studentId,
      table.chapterNumber
    ),
  ]
);

export const cutsceneCheckpoints = pgTable(
  'cutscene_checkpoints',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    cutsceneId: text('cutscene_id').notNull(), // 'CS01' .. 'CS06'
    requiredDurationSec: integer('required_duration_sec').notNull(),
    status: text('status').notNull().default('STARTED'), // STARTED | COMPLETED
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    uniqueIndex('cutscene_checkpoints_student_cs_uq').on(
      table.studentId,
      table.cutsceneId
    ),
  ]
);

export const evidenceInventory = pgTable(
  'evidence_inventory',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    itemKey: text('item_key').notNull(),
    title: text('title').notNull(),
    category: text('category').notNull(),
    content: text('content').notNull(),
    chapterNumber: integer('chapter_number').notNull(),
    collectedAt: timestamp('collected_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('evidence_inventory_student_item_uq').on(
      table.studentId,
      table.itemKey
    ),
  ]
);

export const competitionResults = pgTable(
  'competition_results',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    batchId: integer('batch_id')
      .references(() => batches.id, { onDelete: 'cascade' })
      .notNull(),
    completedChallenges: integer('completed_challenges').notNull().default(0),
    correctChallenges: integer('correct_challenges').notNull().default(0),
    incorrectChallenges: integer('incorrect_challenges').notNull().default(0),
    completedObstacles: integer('completed_obstacles').notNull().default(0),
    completedChapters: integer('completed_chapters').notNull().default(0),
    completedCutscenes: integer('completed_cutscenes').notNull().default(0),
    minigameBonusPoints: integer('minigame_bonus_points').notNull().default(0),
    incorrectSubmissions: integer('incorrect_submissions').notNull().default(0),
    officialElapsedMs: integer('official_elapsed_ms').notNull(),
    isValidCompletion: boolean('is_valid_completion').notNull().default(false),
    completedBeforeDeadline: boolean('completed_before_deadline').notNull().default(false),
    rankPosition: integer('rank_position'),
    status: text('status').notNull().default('PENDING_APPROVAL'), // PENDING_APPROVAL | APPROVED | DISQUALIFIED
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [
    index('competition_results_batch_idx').on(table.batchId),
    index('competition_results_rank_idx').on(table.officialElapsedMs, table.incorrectSubmissions),
  ]
);

export const qualificationRecords = pgTable('qualification_records', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  batchId: integer('batch_id')
    .references(() => batches.id, { onDelete: 'cascade' })
    .notNull(),
  rankPosition: integer('rank_position').notNull(),
  qualified: boolean('qualified').notNull().default(false),
  tieBreakerNote: text('tie_breaker_note'),
  approvedByAdminId: integer('approved_by_admin_id').references(() => administrators.id, {
    onDelete: 'set null',
  }),
  approvedAt: timestamp('approved_at').defaultNow().notNull(),
});

export const technicalIncidents = pgTable(
  'technical_incidents',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id').references(() => students.id, { onDelete: 'set null' }),
    batchId: integer('batch_id').references(() => batches.id, { onDelete: 'set null' }),
    reportedByAdminId: integer('reported_by_admin_id').references(() => administrators.id, {
      onDelete: 'set null',
    }),
    category: text('category').notNull(),
    description: text('description').notNull(),
    resolution: text('resolution'),
    status: text('status').notNull().default('OPEN'), // OPEN | RESOLVED
    createdAt: timestamp('created_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
  },
  (table) => [
    index('technical_incidents_batch_idx').on(table.batchId),
    index('technical_incidents_status_idx').on(table.status),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorType: text('actor_type').notNull(), // ADMIN | STUDENT | SYSTEM
    actorId: text('actor_id').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: jsonb('details'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)]
);

// ============================================================================
// SYSTEM MODE & ISOLATED MOCK EDITION TABLES (100% SEPARATED FROM REAL DATA)
// ============================================================================

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(), // e.g. 'ACTIVE_GAME_MODE'
  value: text('value').notNull(), // 'REAL' | 'MOCK'
  updatedByAdminId: integer('updated_by_admin_id').references(() => administrators.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const mockBatches = pgTable('mock_batches', {
  id: serial('id').primaryKey(),
  batchCode: text('batch_code').notNull().unique(),
  name: text('name').notNull(),
  status: text('status').notNull().default('DRAFT'), // DRAFT | LOGIN_OPEN | LOCKED | RUNNING | CLOSED
  durationMinutes: integer('duration_minutes').notNull().default(180),
  loginOpenedAt: timestamp('login_opened_at'),
  startedAt: timestamp('started_at'),
  deadlineAt: timestamp('deadline_at'),
  closedAt: timestamp('closed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mockStudents = pgTable(
  'mock_students',
  {
    id: serial('id').primaryKey(),
    mockId: text('mock_id').notNull().unique(), // e.g. 'MOCK-101'
    fullName: text('full_name').notNull(),
    className: text('class_name').notNull().default('10'),
    section: text('section').notNull().default('MOCK'),
    batchId: integer('batch_id').references(() => mockBatches.id, { onDelete: 'set null' }),
    accessCodeHash: text('access_code_hash').notNull(),
    accessCodeEnc: text('access_code_enc'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('mock_students_batch_idx').on(table.batchId)]
);

export const mockSessions = pgTable(
  'mock_sessions',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => mockStudents.id, { onDelete: 'cascade' })
      .notNull(),
    batchId: integer('batch_id')
      .references(() => mockBatches.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    status: text('status').notNull().default('WAITING'), // WAITING | ACTIVE | COMPLETED | EXPIRED | REVOKED
    connected: boolean('connected').notNull().default(true),
    lastHeartbeatAt: timestamp('last_heartbeat_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    clientMeta: jsonb('client_meta'),
  },
  (table) => [
    index('mock_sessions_student_idx').on(table.studentId),
    index('mock_sessions_batch_idx').on(table.batchId),
    index('mock_sessions_status_idx').on(table.status),
  ]
);

export const mockPlayerProgress = pgTable(
  'mock_player_progress',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => mockStudents.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    batchId: integer('batch_id')
      .references(() => mockBatches.id, { onDelete: 'cascade' })
      .notNull(),
    currentChapter: integer('current_chapter').notNull().default(1),
    currentObstacle: integer('current_obstacle').notNull().default(1),
    currentSector: text('current_sector').notNull().default('MOCK_TRAINING_SECTOR'),
    posX: integer('pos_x').notNull().default(170),
    posY: integer('pos_y').notNull().default(310),
    discoveredRooms: jsonb('discovered_rooms').notNull().default(['mock_orientation_bay']),
    repairedMachinery: jsonb('repaired_machinery').notNull().default([]),
    unlockedPathways: jsonb('unlocked_pathways').notNull().default([]),
    completedChallengesCount: integer('completed_challenges_count').notNull().default(0),
    correctChallengesCount: integer('correct_challenges_count').notNull().default(0),
    incorrectChallengesCount: integer('incorrect_challenges_count').notNull().default(0),
    incorrectSubmissionsCount: integer('incorrect_submissions_count').notNull().default(0),
    startedPlayingAt: timestamp('started_playing_at'),
    accumulatedElapsedMs: integer('accumulated_elapsed_ms').notNull().default(0),
    activeTimerStartedAt: timestamp('active_timer_started_at'),
    completedGateMinigames: jsonb('completed_gate_minigames').notNull().default([]),
    minigameBonusPoints: integer('minigame_bonus_points').notNull().default(0),
    batteryBonusMs: integer('battery_bonus_ms').notNull().default(0),
    completedGameAt: timestamp('completed_game_at'),
    proctorWarningsCount: integer('proctor_warnings_count').notNull().default(0),
    proctorLocked: boolean('proctor_locked').notNull().default(false),
    proctorLockedAt: timestamp('proctor_locked_at'),
    proctorLastViolation: text('proctor_last_violation'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('mock_player_progress_batch_idx').on(table.batchId)]
);

export const mockAttempts = pgTable(
  'mock_attempts',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => mockStudents.id, { onDelete: 'cascade' })
      .notNull(),
    sessionId: integer('session_id').references(() => mockSessions.id, { onDelete: 'set null' }),
    challengeId: text('challenge_id').notNull(), // 'M01' .. 'M15'
    submittedPayload: jsonb('submitted_payload').notNull(),
    isCorrect: boolean('is_correct').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('mock_attempts_student_challenge_idx').on(table.studentId, table.challengeId)]
);

export const mockChallengeCompletions = pgTable(
  'mock_challenge_completions',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => mockStudents.id, { onDelete: 'cascade' })
      .notNull(),
    challengeId: text('challenge_id').notNull(), // 'M01' .. 'M15'
    outcome: text('outcome').notNull().default('CORRECT'), // CORRECT | INCORRECT
    attemptsCount: integer('attempts_count').notNull().default(1),
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('mock_challenge_completions_student_ch_uq').on(table.studentId, table.challengeId),
  ]
);

export const mockObstacleCompletions = pgTable(
  'mock_obstacle_completions',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => mockStudents.id, { onDelete: 'cascade' })
      .notNull(),
    obstacleNumber: integer('obstacle_number').notNull(), // 1 | 2 | 3
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('mock_obstacle_completions_student_obs_uq').on(table.studentId, table.obstacleNumber),
  ]
);

export const mockCutsceneCheckpoints = pgTable(
  'mock_cutscene_checkpoints',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => mockStudents.id, { onDelete: 'cascade' })
      .notNull(),
    cutsceneId: text('cutscene_id').notNull(), // 'MCS01' | 'MCS02'
    requiredDurationSec: integer('required_duration_sec').notNull(),
    status: text('status').notNull().default('STARTED'), // STARTED | COMPLETED
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    uniqueIndex('mock_cutscene_checkpoints_student_cs_uq').on(table.studentId, table.cutsceneId),
  ]
);

export const mockEvidenceInventory = pgTable(
  'mock_evidence_inventory',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => mockStudents.id, { onDelete: 'cascade' })
      .notNull(),
    itemKey: text('item_key').notNull(),
    title: text('title').notNull(),
    category: text('category').notNull(),
    content: text('content').notNull(),
    chapterNumber: integer('chapter_number').notNull().default(1),
    collectedAt: timestamp('collected_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('mock_evidence_inventory_student_item_uq').on(table.studentId, table.itemKey),
  ]
);

export const mockResults = pgTable(
  'mock_results',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => mockStudents.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    batchId: integer('batch_id')
      .references(() => mockBatches.id, { onDelete: 'cascade' })
      .notNull(),
    completedChallenges: integer('completed_challenges').notNull().default(0),
    correctChallenges: integer('correct_challenges').notNull().default(0),
    incorrectChallenges: integer('incorrect_challenges').notNull().default(0),
    completedObstacles: integer('completed_obstacles').notNull().default(0),
    minigameBonusPoints: integer('minigame_bonus_points').notNull().default(0),
    incorrectSubmissions: integer('incorrect_submissions').notNull().default(0),
    officialElapsedMs: integer('official_elapsed_ms').notNull(),
    isValidCompletion: boolean('is_valid_completion').notNull().default(false),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [index('mock_results_batch_idx').on(table.batchId)]
);

// Relations
export const batchesRelations = relations(batches, ({ many }) => ({
  students: many(students),
  sessions: many(sessions),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  batch: one(batches, {
    fields: [students.batchId],
    references: [batches.id],
  }),
  sessions: many(sessions),
  progress: one(playerProgress, {
    fields: [students.id],
    references: [playerProgress.studentId],
  }),
}));
