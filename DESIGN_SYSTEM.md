# DESIGN_SYSTEM.md — Visual Direction & UI Standards

## Palette
- **Midnight Black**: `#070A12` (Primary canvas / void backdrop)
- **Deep Navy**: `#101827` (Structural panels, laboratory floors, HUD frames)
- **Cyan**: `#35D9FF` (TEMI, active interaction focus, restored conduits)
- **Temporal Violet**: `#8B5CF6` (Temporal anomalies, Chronosphere ring harmonic)
- **Emergency Red**: `#FF4267` (ECHO, locked bulkheads, neutral rejection feedback)
- **Soft White**: `#E5F1FF` (Primary legible text on dark surfaces)

## Typography
- **Display**: `Outfit` (Titles, chapter headings, HUD sector titles)
- **Body**: `Plus Jakarta Sans` (Instructions, evidence documents, dialogue subtitles, admin UI)
- **Data / Code / Timer**: `JetBrains Mono` with `font-variant-numeric: tabular-nums`

## Game & Interface Discipline
- 2.5D top-down isometric-inspired facility built in Phaser 3 with depth-sorted walls, glass containment chambers, desks, sliding doors, elevators, holographic terminals, ambient lighting, and dust/temporal particles.
- Graphics presets (`Low`, `Balanced`, `High`) tune particle density and lighting bloom without affecting movement speed or puzzle difficulty.
- Accessibility toggles: High-Contrast UI mode, Large Text scaling, Subtitles (always on for cutscenes), Reduced Motion, Rhythm Visual-First / Calibration Offset.
- Zero hint indicators, zero skip buttons, neutral rejection feedback (`"VERIFICATION REJECTED — SEQUENCE NOT ACCEPTED"`).
