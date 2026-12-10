import { useEffect, useRef, useState } from 'react';
import { CUTSCENES, personalizeDialogue } from '../../shared/cutscenes.ts';
import type { CutsceneBeat, CutsceneDef } from '../../shared/types.ts';
import { useGameStore } from '../../store/gameStore.ts';
import { soundEngine } from '../../audio/soundEngine.ts';
import { TEMI_EXPRESSIONS, inferTemiCutsceneMood } from '../../shared/temiExpressions.ts';
import { EchoLiveAvatar, TemiLiveAvatar } from '../student/TemiLiveAvatar.tsx';
import {
  SystemBatteryIndicator,
  computePersonalTimerTelemetry,
  type PersonalTimerTelemetry,
} from '../student/SystemBatteryIndicator.tsx';

import { IMAGE_ASSETS } from '../../shared/imageAssets.ts';

const ART = {
  LAB: IMAGE_ASSETS.sectorLabEnvironment,
  TITLE_LAB: IMAGE_ASSETS.titleLabBackdrop,
  ELEVATOR: IMAGE_ASSETS.cutsceneElevatorShaft,
  COMMS: IMAGE_ASSETS.cutsceneCommsArray,
  ARCHIVES: IMAGE_ASSETS.cutsceneResearchArchives,
  TEMPORAL: IMAGE_ASSETS.temporalSectorChamber,
  CHAMBER: IMAGE_ASSETS.centralChronosphereChamber,
  MIRA: IMAGE_ASSETS.drMiraSenPortrait,
};

interface Props {
  cutsceneId: CutsceneDef['id'];
}

function resolveSceneBackdrop(cutsceneId: CutsceneDef['id'], cue?: CutsceneBeat['visualCue']): string {
  if (cue === 'ELEVATOR_DESCENT') return ART.ELEVATOR;
  if (cue === 'CHRONOSPHERE_CHAMBER' || cue === 'RING_ACTIVATE' || cue === 'PHASE_TWO_REVEAL') return ART.CHAMBER;
  if (cue === 'TEMPORAL_RING_CHAMBER') return ART.TEMPORAL;
  if (cue === 'MIRA_TRANSMISSION') return ART.ARCHIVES;
  if (cue === 'EMERGENCY_LIGHTS') return ART.TITLE_LAB;
  if (cue === 'ECHO_APPEAR' || cue === 'CORRUPT_STATIC') {
    return cutsceneId.startsWith('CS02')
      ? ART.COMMS
      : cutsceneId.startsWith('CS03')
        ? ART.ARCHIVES
        : cutsceneId.startsWith('CS01')
          ? ART.LAB
          : ART.TEMPORAL;
  }
  if (cutsceneId.startsWith('CS02')) return ART.COMMS;
  if (cutsceneId.startsWith('CS03')) return ART.ARCHIVES;
  if (cutsceneId.startsWith('CS04')) return ART.TEMPORAL;
  if (cutsceneId === 'CS05' || cutsceneId === 'CS06' || cutsceneId === 'MCS02A') return ART.CHAMBER;
  return ART.LAB;
}

/**
 * Real-time 60fps HTML5 Canvas moving-scene layer synchronized to each cutscene visualCue.
 * Renders sliding blast doors, rotating emergency spotlights, descending elevator shaft streaks,
 * holographic assembly cones, clashing TEMI-vs-ECHO energy arcs, orbiting time-shards, and
 * colossal 3D-perspective spinning Chronosphere gyro-rings.
 */
function CutsceneMotionCanvas({
  visualCue,
  speaker,
  reducedMotion,
}: {
  visualCue?: CutsceneBeat['visualCue'];
  speaker: CutsceneBeat['speaker'];
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cueRef = useRef(visualCue);
  const speakerRef = useRef(speaker);
  const cueStartRef = useRef<number>(performance.now());

  useEffect(() => {
    if (cueRef.current !== visualCue) {
      cueRef.current = visualCue;
      cueStartRef.current = performance.now();
    }
    speakerRef.current = speaker;
  }, [visualCue, speaker]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const particles = Array.from({ length: 68 }, (_, i) => ({
      x: ((i * 197) % 1000) / 1000,
      y: ((i * 353) % 1000) / 1000,
      r: 1.2 + (i % 4) * 0.9,
      speed: 0.04 + (i % 5) * 0.025,
      drift: ((i % 7) - 3) * 0.012,
      hue: i % 3 === 0 ? '#A78BFA' : '#3CE0FF',
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const t = reducedMotion ? 1.5 : now * 0.001;
      const cueAge = Math.max(0, (now - cueStartRef.current) * 0.001);
      const cue = cueRef.current;
      const spk = speakerRef.current;

      ctx.clearRect(0, 0, w, h);

      // 1. BLACK_HUM — Waking optical shutter aperture + blue heartbeat pulse line
      if (cue === 'BLACK_HUM') {
        const openAmt = reducedMotion ? 0.5 : Math.min(1, cueAge * 0.35);
        ctx.fillStyle = '#03050c';
        ctx.fillRect(0, 0, w, h * (0.48 - openAmt * 0.14));
        ctx.fillRect(0, h * (0.52 + openAmt * 0.14), w, h);

        ctx.strokeStyle = 'rgba(60, 224, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const wave = Math.sin(x * 0.015 - t * 3.5) * 14 * Math.exp(-Math.abs(x - w / 2) / 360);
          const y = h * 0.5 + wave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // 2. EMERGENCY_LIGHTS — Heavy metallic blast doors sliding apart + twin sweeping red warning beams
      if (cue === 'EMERGENCY_LIGHTS') {
        const slide = reducedMotion ? 0.65 : Math.min(1, cueAge * 0.26);
        const doorW = w * 0.5 * (1 - slide * 0.72);

        // Twin sweeping crimson warning searchlights
        for (const side of [-1, 1]) {
          const sx = w * (side < 0 ? 0.22 : 0.78);
          const sy = 40;
          const ang = Math.PI * 0.5 + Math.sin(t * 2.4 + side) * 0.62;
          const beamLen = h * 1.1;
          const grad = ctx.createLinearGradient(sx, sy, sx + Math.cos(ang) * beamLen, sy + Math.sin(ang) * beamLen);
          grad.addColorStop(0, 'rgba(255, 66, 103, 0.36)');
          grad.addColorStop(1, 'rgba(255, 66, 103, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(ang - 0.18) * beamLen, sy + Math.sin(ang - 0.18) * beamLen);
          ctx.lineTo(sx + Math.cos(ang + 0.18) * beamLen, sy + Math.sin(ang + 0.18) * beamLen);
          ctx.closePath();
          ctx.fill();
        }

        // Sliding armored steel blast doors framing left & right
        ctx.fillStyle = 'rgba(9, 16, 30, 0.88)';
        ctx.fillRect(0, 0, doorW, h);
        ctx.fillRect(w - doorW, 0, doorW, h);
        ctx.strokeStyle = 'rgba(255, 77, 115, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(doorW, 0);
        ctx.lineTo(doorW, h);
        ctx.moveTo(w - doorW, 0);
        ctx.lineTo(w - doorW, h);
        ctx.stroke();
      }

      // 3. ELEVATOR_DESCENT — High-speed upward-rushing vertical light rails & depth floor rings
      if (cue === 'ELEVATOR_DESCENT') {
        const speed = reducedMotion ? 0 : 620;
        // Glowing vertical guide lasers
        for (const rx of [0.16, 0.84]) {
          const gx = w * rx;
          const lg = ctx.createLinearGradient(gx - 24, 0, gx + 24, 0);
          lg.addColorStop(0, 'rgba(60,224,255,0)');
          lg.addColorStop(0.5, 'rgba(60,224,255,0.45)');
          lg.addColorStop(1, 'rgba(60,224,255,0)');
          ctx.fillStyle = lg;
          ctx.fillRect(gx - 24, 0, 48, h);
        }
        // Horizontal structural shaft decks rushing upward past the glass cabin
        for (let i = 0; i < 8; i++) {
          const y = h - (((t * speed + i * (h / 7)) % (h + 120)) - 60);
          ctx.strokeStyle = 'rgba(60, 224, 255, 0.24)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(w * 0.12, y);
          ctx.lineTo(w * 0.88, y);
          ctx.stroke();
          ctx.fillStyle = 'rgba(60, 224, 255, 0.55)';
          ctx.fillRect(w * 0.16 - 3, y - 16, 6, 32);
          ctx.fillRect(w * 0.84 - 3, y - 16, 6, 32);
        }
      }

      // 4. TEMI_MATERIALIZE / MIRA_TRANSMISSION — Rising holographic projection beam & scan rings
      if (cue === 'TEMI_MATERIALIZE' || cue === 'MIRA_TRANSMISSION') {
        const color = cue === 'MIRA_TRANSMISSION' ? '167, 139, 250' : '60, 224, 255';
        const cx = w * 0.5;
        const coneGrad = ctx.createLinearGradient(cx, h, cx, h * 0.1);
        coneGrad.addColorStop(0, `rgba(${color}, 0.28)`);
        coneGrad.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(cx - 120, h);
        ctx.lineTo(cx + 120, h);
        ctx.lineTo(cx + 360, h * 0.1);
        ctx.lineTo(cx - 360, h * 0.1);
        ctx.closePath();
        ctx.fill();

        // Rising horizontal holo-reconstruction rings
        for (let i = 0; i < 4; i++) {
          const prog = (t * 0.45 + i * 0.25) % 1;
          const ry = h * 0.85 - prog * h * 0.65;
          const rx = 110 + prog * 180;
          ctx.strokeStyle = `rgba(${color}, ${(1 - prog) * 0.55})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(cx, ry, rx, rx * 0.2, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 5. ECHO_APPEAR / CORRUPT_STATIC / TEMI_GLITCH — Crimson radar pulse & electrical lightning tears
      if (cue === 'ECHO_APPEAR' || cue === 'CORRUPT_STATIC' || cue === 'TEMI_GLITCH') {
        const cx = w * 0.5;
        const cy = h * 0.45;
        for (let i = 0; i < 3; i++) {
          const prog = (t * 0.65 + i * 0.33) % 1;
          ctx.strokeStyle = `rgba(255, 77, 115, ${(1 - prog) * 0.5})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 40 + prog * Math.min(w, h) * 0.55, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Horizontal glitch interference slices
        if (!reducedMotion) {
          for (let s = 0; s < 7; s++) {
            const sy = ((Math.sin(t * 17 + s * 3.1) * 0.5 + 0.5) * h);
            const sw = w * (0.2 + ((s * 17) % 5) * 0.12);
            const sx = ((Math.cos(t * 13 + s * 2.2) * 0.5 + 0.5) * (w - sw));
            ctx.fillStyle = s % 2 === 0 ? 'rgba(255, 77, 115, 0.18)' : 'rgba(60, 224, 255, 0.16)';
            ctx.fillRect(sx, sy, sw, 2 + (s % 3));
          }
        }
      }

      // 6. TEMI_ECHO_DUEL — Opposing cyan vs crimson energy streams clashing at center
      if (cue === 'TEMI_ECHO_DUEL') {
        const cy = h * 0.44;
        const midX = w * 0.5 + Math.sin(t * 4.5) * 26;

        // Left cyan beam (TEMI)
        ctx.strokeStyle = 'rgba(60, 224, 255, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 0; x <= midX; x += 14) {
          const y = cy + Math.sin(x * 0.035 - t * 9) * 14;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Right crimson beam (ECHO)
        ctx.strokeStyle = 'rgba(255, 77, 115, 0.78)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = w; x >= midX; x -= 14) {
          const y = cy + Math.sin(x * 0.04 + t * 11) * 16;
          if (x === w) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Center clash energy core flare
        const flare = ctx.createRadialGradient(midX, cy, 4, midX, cy, 78);
        flare.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
        flare.addColorStop(0.35, 'rgba(167, 139, 250, 0.45)');
        flare.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = flare;
        ctx.beginPath();
        ctx.arc(midX, cy, 78, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. TEMPORAL_RING_CHAMBER / CHRONOSPHERE_CHAMBER / RING_ACTIVATE / PHASE_TWO_REVEAL / MONTAGE
      if (
        cue === 'TEMPORAL_RING_CHAMBER' ||
        cue === 'CHRONOSPHERE_CHAMBER' ||
        cue === 'RING_ACTIVATE' ||
        cue === 'PHASE_TWO_REVEAL' ||
        cue === 'MONTAGE' ||
        cue === 'CHAPTER_TITLE'
      ) {
        const cx = w * 0.5;
        const cy = h * 0.46;
        const baseR = Math.min(w, h) * (cue === 'RING_ACTIVATE' ? 0.34 : 0.28);
        const speedMul = cue === 'RING_ACTIVATE' ? 1.85 : 0.65;

        // Outer tilted 3D-perspective Chronosphere gyroscope rings
        ctx.save();
        ctx.translate(cx, cy);

        for (let ring = 0; ring < 3; ring++) {
          ctx.save();
          ctx.rotate(t * speedMul * (ring % 2 === 0 ? 0.55 : -0.78) + ring * 0.9);
          const rx = baseR * (1 - ring * 0.17);
          const ry = rx * (0.42 + 0.22 * Math.sin(t * 0.7 + ring));
          ctx.strokeStyle =
            ring === 0
              ? 'rgba(60, 224, 255, 0.55)'
              : ring === 1
                ? 'rgba(167, 139, 250, 0.55)'
                : 'rgba(103, 232, 249, 0.42)';
          ctx.lineWidth = ring === 0 ? 3 : 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Orbiting luminous energy node on each ring
          const nodeA = t * speedMul * (ring + 1.2);
          const nx = Math.cos(nodeA) * rx;
          const ny = Math.sin(nodeA) * ry;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(nx, ny, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (cue === 'RING_ACTIVATE') {
          const pulse = 0.7 + 0.3 * Math.sin(t * 6);
          const core = ctx.createRadialGradient(0, 0, 6, 0, 0, baseR * 0.75 * pulse);
          core.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
          core.addColorStop(0.35, 'rgba(60, 224, 255, 0.42)');
          core.addColorStop(1, 'rgba(60, 224, 255, 0)');
          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(0, 0, baseR * 0.75 * pulse, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 8. LAB_PAN / Global Volumetric Floating Dust & Parallax Light Motes
      if (cue !== 'BLACK_HUM') {
        for (const p of particles) {
          const px = ((p.x + t * p.drift + 10) % 1) * w;
          const py = ((p.y - t * p.speed + 10) % 1) * h;
          const alpha = 0.25 + 0.3 * Math.sin(t * 2.2 + p.x * 12);
          ctx.fillStyle = spk === 'ECHO' ? `rgba(255, 92, 124, ${alpha})` : p.hue === '#A78BFA' ? `rgba(167, 139, 250, ${alpha})` : `rgba(60, 224, 255, ${alpha})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />;
}

export function CutscenePlayer({ cutsceneId }: Props) {
  const def = CUTSCENES[cutsceneId];
  const bootstrap = useGameStore((s) => s.bootstrap);
  const startCutscene = useGameStore((s) => s.startCutscene);
  const completeCutscene = useGameStore((s) => s.completeCutscene);
  const showToast = useGameStore((s) => s.showToast);
  const serverTimeOffsetMs = useGameStore((s) => s.serverTimeOffsetMs);
  const reducedMotion = useGameStore((s) => s.settings.reducedMotion);

  const [currentBeatIdx, setCurrentBeatIdx] = useState(0);
  const [beatElapsedSec, setBeatElapsedSec] = useState(0);
  const [sceneLoaded, setSceneLoaded] = useState(false);
  const [narrationComplete, setNarrationComplete] = useState(false);
  const [minHoldComplete, setMinHoldComplete] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [glitchFlash, setGlitchFlash] = useState(false);
  const [timerTelemetry, setTimerTelemetry] = useState<PersonalTimerTelemetry>(() =>
    computePersonalTimerTelemetry(bootstrap, serverTimeOffsetMs)
  );

  const beatStartRef = useRef<number>(performance.now());
  const finalizingRef = useRef<boolean>(false);
  const retryTimerRef = useRef<number | null>(null);
  const backdropImgRef = useRef<HTMLImageElement | null>(null);

  const beat = def.beats[Math.min(currentBeatIdx, def.beats.length - 1)];
  const totalBeats = def.beats.length;
  const isLastBeat = currentBeatIdx >= totalBeats - 1;
  const backdropImg = resolveSceneBackdrop(cutsceneId, beat.visualCue);

  // Register cutscene start with server & start chapter ambient score
  useEffect(() => {
    setCurrentBeatIdx(0);
    setBeatElapsedSec(0);
    setSceneLoaded(false);
    setNarrationComplete(false);
    setMinHoldComplete(false);
    setFinalizing(false);
    finalizingRef.current = false;
    beatStartRef.current = performance.now();

    soundEngine.startAmbient(
      cutsceneId === 'CS06' ? 'REVELATION' : cutsceneId === 'CS05' ? 'ZERO_HOUR' : 'TENSE'
    );
    startCutscene(cutsceneId);

    return () => {
      soundEngine.stopSpeech();
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [cutsceneId, startCutscene]);

  // Live per-user personal stopwatch + System Battery — cutscene playback time counts while logged in
  useEffect(() => {
    if (!bootstrap) return;
    const tick = () => {
      setTimerTelemetry(computePersonalTimerTelemetry(bootstrap, serverTimeOffsetMs));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => clearInterval(id);
  }, [
    bootstrap,
    bootstrap?.progress.startedPlayingAt,
    bootstrap?.progress.accumulatedElapsedMs,
    bootstrap?.progress.activeTimerStartedAt,
    bootstrap?.progress.completedGameAt,
    bootstrap?.progress.batteryBonusMs,
    bootstrap?.batch.startedAt,
    bootstrap?.batch.deadlineAt,
    bootstrap?.batch.durationMinutes,
    bootstrap?.sessionExpiresAt,
    serverTimeOffsetMs,
  ]);

  // Ensure scene backdrop image is loaded (with cached-image detection + 1.5s safety fallback)
  useEffect(() => {
    if (beat.visualCue === 'BLACK_HUM') {
      setSceneLoaded(true);
      return;
    }
    if (backdropImgRef.current && backdropImgRef.current.complete && backdropImgRef.current.naturalWidth > 0) {
      setSceneLoaded(true);
      return;
    }
    setSceneLoaded(false);
    const fallbackTimer = window.setTimeout(() => setSceneLoaded(true), 1500);
    return () => clearTimeout(fallbackTimer);
  }, [backdropImg, beat.visualCue, currentBeatIdx]);

  // Smooth typewriter ticker for the currently displayed beat (unskippable; never fast-forwards!)
  useEffect(() => {
    beatStartRef.current = performance.now();
    setBeatElapsedSec(0);

    const id = window.setInterval(() => {
      const secs = (performance.now() - beatStartRef.current) / 1000;
      setBeatElapsedSec(secs);
    }, 35);
    return () => clearInterval(id);
  }, [currentBeatIdx, cutsceneId]);

  const isMockCutscene = cutsceneId.startsWith('MCS');
  const mockNarrationSpeed = isMockCutscene ? 1.18 : 1;
  const beatText = personalizeDialogue(beat.text, bootstrap?.student.fullName);
  const charsPerSec = isMockCutscene ? 58 : 44;
  const visibleChars = reducedMotion
    ? beatText.length
    : Math.min(beatText.length, Math.floor(beatElapsedSec * charsPerSec) + 2);
  const displayedText = beatText.slice(0, visibleChars);
  const isTyping = visibleChars < beatText.length;

  // Trigger audio cue + voice dictation once per beat, and gate OK button until narration finishes!
  useEffect(() => {
    let active = true;
    setNarrationComplete(false);
    setMinHoldComplete(false);

    const timers: number[] = [];
    const shouldDictate = beat.visualCue !== 'CHAPTER_TITLE' && beat.speaker !== 'TITLE';
    const voiceSpeaker =
      beat.speaker === 'TITLE' || beat.speaker === 'SYSTEM' ? 'NARRATOR' : beat.speaker;
    const voiceOpts = isMockCutscene ? { speedMultiplier: mockNarrationSpeed } : undefined;

    const markNarrationDone = () => {
      if (!active) return;
      setNarrationComplete(true);
    };

    let speechStarted = false;
    if (beat.visualCue === 'CORRUPT_STATIC' || beat.visualCue === 'TEMI_GLITCH') {
      soundEngine.playGlitch();
      if (shouldDictate) {
        speechStarted = soundEngine.speakDialogue(beatText, voiceSpeaker, markNarrationDone, voiceOpts);
      }
      setGlitchFlash(true);
      timers.push(window.setTimeout(() => { if (active) setGlitchFlash(false); }, 320));
    } else if (beat.speaker === 'TEMI') {
      soundEngine.playTemiCue();
      if (shouldDictate) {
        speechStarted = soundEngine.speakDialogue(beatText, 'TEMI', markNarrationDone, voiceOpts);
      }
    } else if (beat.speaker === 'ECHO') {
      soundEngine.playEchoCue();
      if (shouldDictate) {
        speechStarted = soundEngine.speakDialogue(beatText, 'ECHO', markNarrationDone, voiceOpts);
      }
    } else if (beat.speaker === 'MIRA') {
      soundEngine.playMiraCue();
      if (shouldDictate) {
        speechStarted = soundEngine.speakDialogue(beatText, 'MIRA', markNarrationDone, voiceOpts);
      }
    } else if (shouldDictate) {
      speechStarted = soundEngine.speakDialogue(beatText, voiceSpeaker, markNarrationDone, voiceOpts);
    }

    // Preload the next beat's Indian-accented voice audio slightly after current beat starts
    const nextBeat = def.beats[currentBeatIdx + 1];
    if (nextBeat && nextBeat.visualCue !== 'CHAPTER_TITLE' && nextBeat.speaker !== 'TITLE') {
      const nextSpeaker = nextBeat.speaker === 'SYSTEM' ? 'NARRATOR' : nextBeat.speaker;
      const nextText = personalizeDialogue(nextBeat.text, bootstrap?.student.fullName);
      timers.push(
        window.setTimeout(() => {
          if (active) soundEngine.prefetchDialogue(nextText, nextSpeaker);
        }, isMockCutscene ? 1000 : 1800)
      );
    }

    if (speechStarted) {
      // Minimum natural hold so abnormally fast TTS errors never make the beat instantly skippable
      const baseFloorMs = Math.min(2400, Math.max(1000, Math.round(beatText.length * 24)));
      const minFloorMs = Math.round(baseFloorMs / mockNarrationSpeed);
      timers.push(window.setTimeout(() => { if (active) setMinHoldComplete(true); }, minFloorMs));

      // Safety upper-bound fallback in case a browser speech engine hangs without firing onend
      const baseFallbackMs = Math.max(4800, Math.round(beatText.length * 115) + 3200);
      const maxFallbackMs = Math.round(baseFallbackMs / mockNarrationSpeed);
      timers.push(window.setTimeout(() => { if (active) setNarrationComplete(true); }, maxFallbackMs));
    } else {
      // Silent title card or Voice OFF / Muted: enforce natural reading duration before OK unlocks
      const baseReadMs = shouldDictate
        ? Math.max(2200, Math.min(7800, Math.round(Math.max(beatText.length * 52, (beat.durationSec || 3) * 800))))
        : Math.max(1800, Math.min(3500, Math.round((beat.durationSec || 2.5) * 750)));
      const readMs = Math.round(baseReadMs / mockNarrationSpeed);
      timers.push(
        window.setTimeout(() => {
          if (!active) return;
          setMinHoldComplete(true);
          setNarrationComplete(true);
        }, readMs)
      );
    }

    return () => {
      active = false;
      timers.forEach((t) => clearTimeout(t));
      soundEngine.stopSpeech();
    };
  }, [beat.durationSec, beat.speaker, beatText, beat.visualCue, bootstrap?.student.fullName, currentBeatIdx, cutsceneId, def.beats, isMockCutscene, mockNarrationSpeed]);

  const canProceed = sceneLoaded && !isTyping && narrationComplete && minHoldComplete && !finalizing;
  const isNarrating = !isTyping && (!narrationComplete || !minHoldComplete);

  // Explicit OK-to-advance handler: strictly blocked until scene is loaded AND narration finishes.
  const handleAdvance = () => {
    if (finalizingRef.current || !canProceed) return;

    soundEngine.playUiClick();
    if (!isLastBeat) {
      setCurrentBeatIdx((idx) => Math.min(totalBeats - 1, idx + 1));
      return;
    }

    finalizingRef.current = true;
    setFinalizing(true);
    soundEngine.stopSpeech();

    const finish = () => {
      completeCutscene(cutsceneId).then((result) => {
        if (!result.ok && !result.fatal) {
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            completeCutscene(cutsceneId).then((retryRes) => {
              if (!retryRes.ok && !retryRes.fatal) {
                finalizingRef.current = false;
                setFinalizing(false);
                showToast(retryRes.error || 'Could not sync cutscene completion — click OK to retry.');
              }
            });
          }, 1100);
        }
      });
    };
    finish();
  };

  // Keyboard support: Space / Enter / ArrowRight advances beat-by-beat; Escape is blocked (no skipping cutscene)
  const advanceRef = useRef(handleAdvance);
  advanceRef.current = handleAdvance;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        advanceRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const temiMood = inferTemiCutsceneMood(beat.text, beat.visualCue);
  const temiMoodInfo = TEMI_EXPRESSIONS[temiMood];
  const isGlitchBeat = beat.visualCue === 'CORRUPT_STATIC' || beat.visualCue === 'TEMI_GLITCH';

  const cameraMotionClass = reducedMotion
    ? ''
    : beat.visualCue === 'ELEVATOR_DESCENT'
      ? 'cutscene-elevator-pan'
      : 'cutscene-ken-burns';

  const speakerMeta: Record<string, { label: string; role: string; accent: string; border: string }> = {
    TEMI: {
      label: 'TEMI',
      role: `${temiMoodInfo.label} · UNIT 01`,
      accent: temiMoodInfo.accentTextClass,
      border: temiMoodInfo.borderClass,
    },
    ECHO: {
      label: 'ECHO',
      role: 'ROGUE SHADOW INTELLIGENCE · OVERRIDE',
      accent: 'text-[#FF4D79]',
      border: 'border-[#FF2A5F]/85',
    },
    MIRA: {
      label: 'DR. MIRA SEN',
      role: 'CHIEF TEMPORAL ARCHITECT · ARCHIVED FEED',
      accent: 'text-[#C4B5FD]',
      border: 'border-[#A78BFA]/85',
    },
  };

  const formatStopwatch = (ms: number) => {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const pct = Math.min(100, ((currentBeatIdx + 1) / Math.max(1, totalBeats)) * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#000000] flex flex-col justify-between select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Story Sequence ${def.title}`}
    >
      {/* Layer 1: Continuously Moving Ken Burns Widescreen Scene Backdrop */}
      <div className="absolute inset-0 overflow-hidden bg-[#000000]">
        {beat.visualCue !== 'BLACK_HUM' && (
          <img
            ref={backdropImgRef}
            key={backdropImg}
            src={backdropImg}
            alt="Chronosphere facility scene"
            referrerPolicy="no-referrer"
            onLoad={() => setSceneLoaded(true)}
            onError={() => setSceneLoaded(true)}
            className={`w-full h-full object-cover transition-opacity duration-700 ${cameraMotionClass} ${
              beat.visualCue === 'EMERGENCY_LIGHTS'
                ? 'opacity-58'
                : isGlitchBeat
                  ? 'opacity-46 contrast-150 saturate-150'
                  : beat.visualCue === 'RING_ACTIVATE' || beat.visualCue === 'TEMPORAL_RING_CHAMBER'
                    ? 'opacity-76'
                    : 'opacity-58'
            }`}
          />
        )}

        {/* Cinematic atmospheric vignette */}
        <div
          className={`absolute inset-0 transition-colors duration-700 ${
            beat.visualCue === 'EMERGENCY_LIGHTS'
              ? 'bg-gradient-to-b from-[#FF2A5F]/24 via-[#000000]/55 to-[#000000]/96'
              : isGlitchBeat || beat.speaker === 'ECHO'
                ? 'bg-gradient-to-b from-[#FF2A5F]/18 via-[#0A0306]/58 to-[#000000]/96'
                : 'bg-gradient-to-b from-[#000000]/75 via-[#000000]/42 to-[#000000]/96'
          }`}
        />

        {/* Layer 2: Real-Time 60fps Animated Moving Scene Canvas */}
        <CutsceneMotionCanvas
          visualCue={beat.visualCue}
          speaker={beat.speaker}
          reducedMotion={reducedMotion}
        />

        {/* Brief glitch flash VFX */}
        {glitchFlash && !reducedMotion && (
          <div className="absolute inset-0 bg-[#FF2A5F]/24 mix-blend-screen pointer-events-none" />
        )}
      </div>

      {/* Top Cinema Letterbox Header with Live Mission Stopwatch */}
      <div className="relative z-10 px-6 sm:px-8 py-3.5 flex items-center justify-between border-b border-white/[0.08] bg-[#020408]/88 backdrop-blur-xl">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-mono text-[#D0DFF2] min-w-0">
          <span className="text-[#00F0FF] font-bold shrink-0">{def.id}</span>
          <span className="text-white/25" aria-hidden="true">·</span>
          <span className="text-[#FFFFFF] font-semibold truncate">{def.title}</span>
          <span className="hidden sm:inline text-white/25" aria-hidden="true">·</span>
          <span className="hidden sm:inline text-[#9FB0C8] truncate">{def.subtitle}</span>
        </div>
        <div className="flex items-center gap-3 sm:gap-4 font-mono text-xs sm:text-sm font-semibold tabular-nums shrink-0">
          <span className="text-[#00F0FF] whitespace-nowrap">
            STOPWATCH · <strong className="text-[#FFFFFF]">{formatStopwatch(timerTelemetry.elapsedMs)}</strong>
          </span>
          <span className="hidden md:inline text-white/20">|</span>
          <span className="hidden md:inline-flex">
            <SystemBatteryIndicator telemetry={timerTelemetry} compact />
          </span>
          <span className="text-white/20">|</span>
          <span className="text-[#B8C6D8] whitespace-nowrap">
            {finalizing ? 'SYNCHRONIZING…' : `BEAT ${currentBeatIdx + 1} / ${totalBeats}`}
          </span>
        </div>
      </div>

      {/* Center Live Character & Motion Stage (Stays on Screen Until User Clicks) */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-4 max-w-5xl w-full mx-auto">
        {beat.visualCue === 'CHAPTER_TITLE' || beat.visualCue === 'PHASE_TWO_REVEAL' ? (
          <div key={currentBeatIdx} className="text-center space-y-5 cutscene-enter">
            <div className="flex items-center justify-center gap-3.5">
              <span className="h-px w-10 sm:w-16 bg-gradient-to-r from-transparent to-[#00F0FF]/70" />
              <span className="font-mono text-xs sm:text-sm font-bold tracking-[0.34em] text-[#00F0FF]">
                MVA CHRONOSPHERE · PROJECT ZERO
              </span>
              <span className="h-px w-10 sm:w-16 bg-gradient-to-l from-transparent to-[#00F0FF]/70" />
            </div>
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight chrono-title-glow">
              {beat.text}
            </h1>
            {beat.subtext && (
              <p className="font-mono text-sm sm:text-lg font-semibold tracking-[0.2em] text-[#C4B5FD] max-w-2xl mx-auto">
                {beat.subtext}
              </p>
            )}
          </div>
        ) : beat.visualCue === 'TEMI_ECHO_DUEL' ? (
          <div key={`duel-${currentBeatIdx}`} className="w-full max-w-4xl space-y-6 cutscene-enter">
            <div className="flex items-center justify-between gap-6">
              <div
                className={`transition-all duration-500 ${
                  beat.speaker === 'TEMI' ? 'scale-105 opacity-100' : 'scale-95 opacity-55'
                }`}
              >
                <TemiLiveAvatar mood="ALERT" size="lg" speaking={beat.speaker === 'TEMI' && !canProceed} />
              </div>

              <div className="hidden sm:flex flex-col items-center gap-2 text-center px-3">
                <div className="font-mono text-xs font-bold tracking-[0.28em] text-[#E2EEFF]">SIGNAL CLASH</div>
                <div className="w-28 h-0.5 bg-gradient-to-r from-[#00F0FF] via-[#FFFFFF] to-[#FF2A5F]" />
              </div>

              <div
                className={`transition-all duration-500 ${
                  beat.speaker === 'ECHO' ? 'scale-105 opacity-100' : 'scale-95 opacity-55'
                }`}
              >
                <EchoLiveAvatar size="lg" speaking={beat.speaker === 'ECHO' && !canProceed} glitch />
              </div>
            </div>

            <div
              className={`relative chrono-glass rounded-2xl p-6 text-center space-y-2 overflow-hidden ${
                beat.speaker === 'ECHO'
                  ? 'border-[#FF2A5F]/45 shadow-[0_24px_80px_rgba(255,42,95,0.18)]'
                  : 'border-[#00F0FF]/35 shadow-[0_24px_80px_rgba(0,240,255,0.14)]'
              }`}
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r ${
                  beat.speaker === 'ECHO'
                    ? 'from-transparent via-[#FF2A5F]/85 to-transparent'
                    : 'from-transparent via-[#00F0FF]/85 to-transparent'
                }`}
              />
              {beat.speaker !== 'SYSTEM' && speakerMeta[beat.speaker] && (
                <div className={`font-mono text-xs sm:text-sm tracking-[0.22em] font-bold ${speakerMeta[beat.speaker].accent}`}>
                  {speakerMeta[beat.speaker].label} · {speakerMeta[beat.speaker].role}
                </div>
              )}
              <p className="font-display text-xl sm:text-2xl font-medium leading-relaxed text-[#FFFFFF]">
                &ldquo;{displayedText}&rdquo;
              </p>
            </div>
          </div>
        ) : beat.speaker === 'TEMI' || beat.speaker === 'ECHO' || beat.speaker === 'MIRA' ? (
          <div
            key={`beat-${currentBeatIdx}`}
            className="w-full max-w-4xl flex flex-col md:flex-row items-center gap-7 cutscene-enter"
          >
            {/* Animated Realistic Character Portrait */}
            {beat.speaker === 'TEMI' ? (
              <TemiLiveAvatar mood={temiMood} size="lg" speaking={!canProceed} />
            ) : beat.speaker === 'ECHO' ? (
              <EchoLiveAvatar size="lg" speaking={!canProceed} glitch={isGlitchBeat || true} />
            ) : (
              <div className="relative w-56 h-72 sm:w-64 sm:h-80 shrink-0 rounded-2xl overflow-hidden border border-[#A78BFA]/70 shadow-[0_0_44px_rgba(167,139,250,0.28)] bg-[#05060C] temi-anim-calm">
                <img
                  src={ART.MIRA}
                  alt="Dr. Mira Sen hologram"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#020408] via-transparent to-transparent" />
                <div className="absolute bottom-3 inset-x-3.5 flex items-center justify-between">
                  <span className="font-mono text-xs font-bold tracking-[0.18em] text-[#C4B5FD]">DR. MIRA SEN</span>
                  <span className="font-mono text-[11px] font-semibold text-[#D6E2F0]">ARCHIVE</span>
                </div>
              </div>
            )}

            {/* Cinema Dialogue Card — speaker-tinted obsidian glass */}
            <div
              className={`relative flex-1 chrono-glass rounded-2xl p-6 sm:p-7 text-left space-y-3 overflow-hidden ${
                beat.speaker === 'ECHO'
                  ? 'border-[#FF2A5F]/40 shadow-[0_26px_80px_rgba(255,42,95,0.16)]'
                  : beat.speaker === 'MIRA'
                    ? 'border-[#A78BFA]/40 shadow-[0_26px_80px_rgba(167,139,250,0.16)]'
                    : 'border-[#00F0FF]/30 shadow-[0_26px_80px_rgba(0,0,0,0.88)]'
              }`}
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r ${
                  beat.speaker === 'ECHO'
                    ? 'from-transparent via-[#FF2A5F]/85 to-transparent'
                    : beat.speaker === 'MIRA'
                      ? 'from-transparent via-[#A78BFA]/85 to-transparent'
                      : 'from-transparent via-[#00F0FF]/80 to-transparent'
                }`}
              />
              <span
                className={`pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 border-t border-l rounded-tl-2xl ${
                  beat.speaker === 'ECHO'
                    ? 'border-[#FF2A5F]/75'
                    : beat.speaker === 'MIRA'
                      ? 'border-[#A78BFA]/75'
                      : 'border-[#00F0FF]/75'
                }`}
              />
              <span
                className={`pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 border-b border-r rounded-br-2xl ${
                  beat.speaker === 'ECHO'
                    ? 'border-[#FF2A5F]/75'
                    : beat.speaker === 'MIRA'
                      ? 'border-[#A78BFA]/75'
                      : 'border-[#00F0FF]/75'
                }`}
              />
              <div className={`font-mono text-xs sm:text-sm tracking-[0.2em] font-bold ${speakerMeta[beat.speaker].accent}`}>
                {speakerMeta[beat.speaker].role}
              </div>
              <p className="font-display text-xl sm:text-2xl font-medium leading-relaxed text-[#FFFFFF] min-h-[4.5rem]">
                &ldquo;{displayedText}&rdquo;
              </p>
              {beat.subtext && (
                <div className="font-mono text-xs sm:text-sm text-[#A8B8CE] pt-3 border-t border-white/[0.08]">
                  {beat.subtext}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            key={`sys-${currentBeatIdx}`}
            className="relative max-w-3xl text-center chrono-glass border-white/[0.12] rounded-2xl px-8 py-6 space-y-2.5 overflow-hidden cutscene-enter"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#00F0FF]/70 to-transparent"
            />
            <div className="font-mono text-xs font-bold tracking-[0.3em] text-[#00F0FF]">
              FACILITY TELEMETRY LOG
            </div>
            <p className="font-display text-xl sm:text-2xl font-medium leading-relaxed text-[#FFFFFF]">
              {displayedText}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Cinema Letterbox Bar with Segmented Beat Timeline & Click-to-Continue */}
      <div className="relative z-10 px-6 sm:px-8 py-4 bg-[#020408]/92 border-t border-white/[0.08] backdrop-blur-xl">
        <div className="max-w-5xl mx-auto space-y-3">
          {/* Non-interactive segmented beat progress timeline */}
          <div
            className="flex items-center gap-1.5"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            aria-label="Story sequence progress"
          >
            {Array.from({ length: totalBeats }).map((_, idx) => {
              const isPast = idx < currentBeatIdx;
              const isCurrent = idx === currentBeatIdx;
              const activeFill = beat.speaker === 'ECHO' ? 'bg-[#FF2A5F]' : 'bg-[#00F0FF]';
              const activeGlow =
                beat.speaker === 'ECHO'
                  ? 'shadow-[0_0_10px_rgba(255,42,95,0.75)]'
                  : 'shadow-[0_0_10px_rgba(0,240,255,0.7)]';
              return (
                <div
                  key={idx}
                  className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                    isCurrent
                      ? `${activeFill} ${activeGlow}`
                      : isPast
                        ? beat.speaker === 'ECHO'
                          ? 'bg-[#FF2A5F]/55'
                          : 'bg-[#00F0FF]/55'
                        : 'bg-white/[0.12]'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#9FB0C8]">
            <span className="flex items-center flex-wrap gap-2">
              {!canProceed ? (
                <>
                  <span
                    className={`w-2 h-2 rounded-full animate-pulse ${
                      beat.speaker === 'ECHO' ? 'bg-[#FF4D79]' : 'bg-[#00F0FF]'
                    }`}
                  />
                  <span className="text-[#CBD9EC]">
                    {!sceneLoaded
                      ? 'Loading scene…'
                      : isTyping || isNarrating
                        ? 'Playing scene & narration — OK unlocks once narration completes'
                        : 'Preparing next beat…'}
                  </span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-[#00FF9D] shadow-[0_0_8px_rgba(0,255,157,0.85)]" />
                  <span className="text-[#D6F4E7]">Narration complete — Click</span>
                  <strong className="text-white">OK</strong>
                  <span className="text-[#D6F4E7]">or press</span>
                  <kbd className="chrono-kbd text-[10px]">Enter</kbd>
                  <span className="text-[#D6F4E7]">to move ahead</span>
                </>
              )}
            </span>
            <button
              type="button"
              disabled={!canProceed}
              onClick={(e) => {
                e.stopPropagation();
                handleAdvance();
              }}
              className={`px-6 py-2.5 rounded-xl font-display font-bold text-xs sm:text-sm uppercase tracking-[0.14em] transition-all whitespace-nowrap shrink-0 ${
                !canProceed
                  ? 'bg-white/[0.06] border border-white/[0.12] text-[#7D92AE] cursor-not-allowed opacity-70'
                  : beat.speaker === 'ECHO'
                    ? 'bg-gradient-to-r from-[#FF2A5F] to-[#FF507A] text-[#FFFFFF] shadow-[0_0_24px_rgba(255,42,95,0.4)] hover:shadow-[0_0_32px_rgba(255,42,95,0.6)] cursor-pointer'
                    : 'chrono-btn-primary cursor-pointer'
              }`}
            >
              {finalizing
                ? 'Entering Sector...'
                : !sceneLoaded
                  ? 'Loading Scene…'
                  : !canProceed
                    ? 'Narrating…'
                    : isLastBeat
                      ? cutsceneId === 'CS06'
                        ? 'OK · Finish Mission →'
                        : cutsceneId === 'MCS02'
                          ? 'OK · Complete Mock Run →'
                          : 'OK · Continue to Sector →'
                      : 'OK · Next →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
