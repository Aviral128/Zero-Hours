# Login Proctoring Fix & Living Story Immersion Upgrade

Eliminates Chrome's "Change your password" breach popup (which steals focus and triggers a false proctoring warning right after login) and connects every chamber, console station, and door unlock to an animated, living narrative between the Operator, TEMI, and ECHO.

## User Review & Critical Decisions

> [!IMPORTANT]
> All core decisions below reflect your confirmed choices. Please review and approve to begin implementation — no game code has been changed yet.

- **Confirmed Decision 1 — Browser Breach Popup & Login Grace**: Mask the student Access Code visually without triggering Chrome Password Manager's breach scanner, and add a 4-second startup grace window right after login so browser UI transitions never issue a false fullscreen/focus warning.
- **Confirmed Decision 2 — Story Framing Inside Every Console**: Every puzzle console displays a compact, animated story mission dispatch explaining *what facility system* the Operator is repairing and *why ECHO locked it*, without adding hints or altering answers.
- **Confirmed Decision 3 — Interactive Story Logs & Animated Door Unlock Reactions**: Clearing a chamber unlocks a permanent illustrated story memory shard in the Evidence Journal and triggers a dramatic in-world facility power-up sequence (door steam hiss, conduit color shift, chamber light pulse, and TEMI/ECHO comms clash).
- **Confirmed Decision 4 — Brief Animated Mid-Chapter Story Moments**: Clearing each chamber triggers a short, punchy animated holographic transmission card (with TEMI & ECHO portraits, scanline sweep, and a Continue button) advancing the chapter plot before moving into the next room.
- **Confirmed Decision 5 — Live In-World ECHO Interference & TEMI Responses**: While walking between stations, students experience non-blocking live ECHO sabotage pulses inside the 2.5D facility (brief crimson visor flicker, security camera alert sweep, and ECHO taunt) immediately countered by TEMI's animated cyan shield pulse and reassuring response.

---

## 1. Overview & Core Concept

- **What It Does**:
  1. **Clean, Frictionless Login**: Students type their Competition ID (or Mock Operator ID) and masked Access Code with zero Chrome "Change your password" popups and zero false Warning 1/3 strikes when entering fullscreen gameplay.
  2. **Story-First Gameplay Loop**: Instead of feeling like 100 disconnected questions, every station, chamber transition, and corridor walk advances the battle to recover TEMI's erased 02:14 memory and stop ECHO before Zero Hour.
- **Target Audience / Persona**: School students competing in real or mock batches on lab desktops (Chrome/Edge), plus faculty/admins monitoring fair proctoring without false alerts.
- **Key Value**: Removes frustrating false proctoring warnings at login and makes students genuinely feel like an aerospace Operator collaborating with TEMI inside a living sci-fi facility.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Zero-Warning Login Flow**:
   - Student enters Competition ID and Access Code (visually masked with security dots + Show/Hide eye toggle).
   - Submitting authenticates smoothly without invoking browser Password Manager breach checks.
   - Upon entering active gameplay, a 4-second proctoring grace timer absorbs any browser fullscreen animation before focus/blur monitoring arms.
2. **Station Console Story Dispatch Flow**:
   - Student walks up to a glowing console (TEMI locks her cyan scanner beam onto it) and opens the station.
   - At the top of the console, a sleek animated **Mission Dispatch strip** reveals the in-world stakes (e.g., *"Chamber 01 Coolant Relay — ECHO rerouted thermal valves to freeze the Engineering Wing. Re-align the circuit to restore power."*), paired with TEMI's live animated avatar reacting on submit.
3. **Live In-World ECHO Interference Flow (While Exploring)**:
   - As the student crosses into a newly opened chamber or reaches key midpoint progress inside a room, a brief 3-second **ECHO Intrusion Pulse** ripples across the 2.5D playfield: nearby ceiling lights and security camera cones briefly flash crimson, a subtle holographic glitch wave crosses the visor edges, and ECHO broadcasts a short taunt.
   - Immediately afterward, TEMI emits a cyan stabilizing ring around the Operator, sweeps the lights back to cyan, and responds with a crisp story line — never pausing movement or blocking input!
4. **Chamber Clear & Animated Door Unlock Story Moment**:
   - Completing the final station of a chamber triggers an orchestrated world reaction: blast doors slide open with billowing pneumatic steam puffs, floor conduits ignite from violet to luminous cyan, and a brief animated **Mid-Chapter Story Transmission** overlays with TEMI/ECHO portraits, kinetic scanline reveal, and a **Continue Mission** button (also auto-unlocking a collectible **Memory Shard** in the Evidence Journal).
5. **Interactive Story Archive (Evidence Journal)**:
   - Inside the Evidence Journal (`J`), students can switch between their **Station Evidence Log** and **Recovered Story Logs** — readable, chronologically unlocked transmissions from TEMI, ECHO, and the Facility Director that piece together the 02:14 mystery.

### Visual Identity & Theme

- **Aesthetic Direction**: AAA Sci-Fi Tactical Visor (Pragmata obsidian glass, precision corner reticles, kinetic holographic scanlines, zero cartoon clutter).
- **Color Palette & Mood** (60-30-10 discipline):
  - *60% Canvas*: Deep obsidian facility backdrop (`#020408`–`#060B14`).
  - *30% Structural Glass*: Translucent frosted tactical panels (`rgba(6, 12, 22, 0.86)`) with subtle hairline borders and crisp white/ice-blue typography (`#F2F7FD`, `#B8C6D8`).
  - *10% State & Faction Accents*: TEMI Cyan (`#00F0FF`) for restored systems and guidance, Emerald (`#00FF9D`) for verified progress/streaks, ECHO Crimson (`#FF2A5F`) for interference/threats, and Mock/Alert Amber (`#F59E0B`). Every state pairs color with explicit icons and clear text labels.
- **Typography & Hierarchy**: Existing display (`Plus Jakarta Sans` / geometric display) + crisp body + `JetBrains Mono` with `tabular-nums` for telemetry and mission codes; no all-caps multi-line shouting or pill clutter.
- **Interactive Feedback & Motion**:
  - Compositor-only `transform` and `opacity` keyframes for holographic transmission slides, visor glitch pulses, and TEMI shield rings (`prefers-reduced-motion` respected).
  - Routine modal and button transitions settle within `<= 200ms`; world reactions run smoothly at 60fps inside the existing Phaser scene.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Non-Password-Manager Masked Input vs. Plain Text**
  - *Chosen Approach*: Use a text input with CSS disc masking (`-webkit-text-security: disc`) when hidden, decoupled from native HTML password-form heuristics (`autoComplete="off"`, non-password input type, custom submit trigger), plus a 4-second proctoring grace timer on entering gameplay.
  - *Why*: Chrome's leaked-password breach check only fires on `<input type="password">` form submissions. CSS disc masking keeps the access code visually private on lab monitors while completely preventing Chrome's popup from appearing and stealing focus.
  - *Alternatives Considered*: Showing access codes in plain text (reduces shoulder-surfing privacy in school computer labs) or only extending the grace timer (would still show Chrome's distracting popup).

- **Decision 2 — Non-Blocking World Interference & Fast-Dismiss Mid-Chapter Beats**
  - *Chosen Approach*: ECHO interference events animate directly in the 2.5D world and slim floating visor strip without freezing player controls; mid-chapter story transmissions are punchy single-card holographic dispatches with an immediate "Continue" button (and never block the student from keeping pace in a timed batch).
  - *Why*: Preserves competitive fairness, zero hint leakage, and brisk pacing while dramatically elevating emotional connection to the story.
  - *Alternatives Considered*: Long unskippable full-screen cutscenes between every room (would slow down competitive batches and frustrate fast students).

- **Decision 3 — Deterministic Client Story Narrative Engine (Zero Database Migrations)**
  - *Chosen Approach*: Map every chapter, chamber, station category/slot, and obstacle milestone to rich authored story dispatches, ECHO interference lines, and collectible Memory Shards derived automatically from existing student progress (`completedChallenges`, `completedObstacles`, `currentChapter`).
  - *Why*: Works instantly for both Official (100-station) and Mock (15-station) modes, preserves 100% compatibility with existing database records and admin tools, and ships zero answer keys or hints in client code.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                         Student Client Runtime                          │
│                                                                         │
│  ┌──────────────────────────┐       ┌────────────────────────────────┐  │
│  │ Operator Login Gateway   │       │ Proctoring Guard               │  │
│  │ • CSS-masked Access Code │──────▶│ • 4s post-login focus grace    │  │
│  │ • Zero Chrome breach UI  │       │ • Fullscreen & tab enforcement │  │
│  └──────────────────────────┘       └────────────────────────────────┘  │
│                                                                         │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │ Story & Narrative Director (Derived from Server Progress State)    │ │
│  │ • Station Mission Framing (100 Official + 15 Mock dispatches)      │ │
│  │ • Chamber-Clear Mid-Chapter Transmissions (20 Official + 3 Mock)   │ │
│  │ • Collectible Story Memory Shards (Evidence Journal Archive)       │ │
│  │ • Live ECHO Interference Triggers & TEMI Counter-Responses         │ │
│  └───────┬──────────────────────────┬────────────────────────┬────────┘ │
│          │                          │                        │          │
│          ▼                          ▼                        ▼          │
│  ┌──────────────────┐    ┌─────────────────────┐   ┌─────────────────┐  │
│  │ Challenge Modal  │    │ 2.5D Facility World │   │ HUD & Story UI  │  │
│  │ • Animated Story │    │ • ECHO Crimson Wave │   │ • Mid-Chapter   │  │
│  │   Mission Strip  │    │ • TEMI Shield Pulse │   │   Holo Card     │  │
│  │ • Live TEMI Mood │    │ • Door Power Surge  │   │ • Story Logs Tab│  │
│  └──────────────────┘    └─────────────────────┘   └─────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Auth Input Layer**: Maintains the exact same `/api/student/login` and `/api/mock/login` payloads and server-side validation; only changes how the client masks and submits the access code field so browser password breach dialogs never trigger.
- **Proctoring State**: Extends the startup grace window inside the proctoring guard to `4000ms` upon transitioning into active gameplay (`PLAYING`) and ensures login-time blur events never accrue before the player enters the arena.
- **Story Narrative State**: Pure client-side derived state (plus lightweight per-session `seenInterferenceIds` and `activeStoryBeat` UI state in the game store) keyed to `chapterNumber`, `obstacleNumber`, `roomId`, and `challengeId`. Zero answer keys or hints are stored or exposed.

### Interactive Component & State Mapping

- **Login Submission**: Pressing `Enter` or clicking **Sign In** validates input, calls the login endpoint, plays success SFX, and transitions cleanly into gameplay without triggering Chrome Password Manager.
- **Console Open**: Opening any station looks up its contextual mission dispatch (sector, chamber subsystem, ECHO sabotage context) and animates it into the console header; solving or bypassing updates TEMI's mood and story reaction immediately.
- **Chamber Exploration**: Entering a new chamber or passing mid-room milestones triggers a timed ECHO interference event (max once per milestone per session) -> dispatches a visual anomaly cue into the 2.5D Phaser scene (crimson sweep + TEMI cyan shield burst) -> animates the compact visor comms clash.
- **Door Unlock / Chamber Clear**: When `obstacleCleared` returns from the server, triggers the enhanced Phaser blast-door surge (steam, conduit glow shift, dual shockwaves), unlocks the corresponding Story Memory Shard in the Evidence Journal, and opens the animated mid-chapter holographic transmission card until the student clicks **Continue** (or presses `Enter`/`Space`).
