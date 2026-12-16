# DESIGN_SYSTEM.md — CHRONOSPHERE: ZERO HOUR

## 1. Visual Philosophy
**CHRONOSPHERE: ZERO HOUR** uses a **machined obsidian sci-fi laboratory & holographic telemetry** aesthetic for Macro Vision Academy (MVA), Burhanpur.

- **Obsidian Glass & Crisp Neon Accents:** Deep obsidian canvases (`#020408`), frosted glass panels (`#070A11` / `#0E131E` with `backdrop-filter: blur(...)`), crisp `#212B3B` structural borders, and controlled neon cyan (`#00F0FF` / `#35D9FF`), emerald (`#00FF9D`), violet (`#A78BFA` / `#8B5CF6`), crimson (`#FF2A5F` / `#FF4267`), and amber (`#FFB800` / `#FCD34D` / `#F59E0B`) telemetry glows.
- **Photorealistic Character Portraits:** Realistic cinema-grade character portraits for Temi (4 mood states), Echo, and Dr. Mira Sen (`src/shared/imageAssets.ts`) paired with animated holographic HUD framing and live audio pulse bars.
- **Offline School LAN Ready:** 100% of typography (`Chakra Petch`, `Sora`, `JetBrains Mono`) is self-hosted via `@fontsource` Latin subsets—zero external Google Fonts requests.

---

## 2. Color Tokens (`src/index.css`)
| Role | Hex | Usage |
|---|---|---|
| Canvas | `#020408` | Main viewport & Phaser backdrop |
| Panel | `#070A11` | Frosted glass modals, cards, HUD pods |
| Elevated | `#0E131E` | Interactive tiles, hover states, input wells |
| Border | `#212B3B` | Crisp structural outlines |
| Primary Text | `#F5F8FC` | Headlines & primary body copy |
| Secondary Text | `#B8C4D4` | Metadata, labels, secondary instructions |
| Cyan Accent | `#00F0FF` / `#35D9FF` | Primary actions, active telemetry, Temi CALM |
| Emerald | `#00FF9D` | Verified / solved states, Temi HAPPY, live status |
| Violet | `#A78BFA` / `#8B5CF6` | Archive / Dr. Mira Sen / Temi THINKING accents |
| Crimson | `#FF2A5F` / `#FF4267` | Echo intrusion, errors, critical alerts |
| Amber | `#FFB800` / `#FCD34D` / `#F59E0B` | Mock Practice Arena, warnings, overdrive streaks |

---

## 3. Typography (Self-Hosted via `@fontsource`)
- **Display / Titles:** `Chakra Petch` (`@fontsource/chakra-petch`)
- **Body / UI:** `Sora` (`@fontsource/sora`)
- **Terminal / Timers / Code:** `JetBrains Mono` (`@fontsource/jetbrains-mono`)

---

## 4. Accessibility & Graphics Presets
- **High-Contrast Mode (`html.high-contrast-mode`):** Pure `#000000` canvas, `#FFFFFF` ink, and crisp `#00F0FF` outlines.
- **Large Readable Text (`html.large-text-mode`):** Scales base root font size to `18.5px`.
- **Reduced Motion (`html.reduced-motion`):** Disables ambient animations, camera motion, and pulse effects.
- **Graphics Quality Presets (`LOW` | `BALANCED` | `HIGH`):** Wired from `gameStore.settings.graphicsPreset` to the Phaser 4 `FacilityScene` 2.5D renderer.
