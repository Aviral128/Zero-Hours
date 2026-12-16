import { useCallback, useEffect, useRef, useState } from 'react';
import { Music, Play, RotateCcw, Terminal } from 'lucide-react';
import type { PublicChallenge } from '../../shared/types.ts';
import { soundEngine } from '../../audio/soundEngine.ts';
import { useGameStore } from '../../store/gameStore.ts';

interface EngineProps {
  challenge: PublicChallenge;
  onSubmit: (payload: Record<string, unknown>) => Promise<boolean>;
  disabled?: boolean;
}

/* ============================================================================
 * 9. MUSICAL TAPPING / RHYTHM ENGINE (Q18, Q19, Q43, Q44)
 * ========================================================================== */
const RHYTHM_KEYS: Array<'D' | 'F' | 'J' | 'K'> = ['D', 'F', 'J', 'K'];

export function RhythmEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as {
    bpm: number;
    pattern: string[][];
    allowSimultaneous: boolean;
  };
  const latencyOffset = useGameStore((s) => s.settings.audioLatencyOffsetMs);

  const beatMs = Math.round(60_000 / (cfg.bpm || 100));
  const [phase, setPhase] = useState<'IDLE' | 'DEMO' | 'COUNTIN' | 'RECORDING' | 'DONE'>('IDLE');
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(-1);
  const [countInNum, setCountInNum] = useState<number>(0);
  const [litKeys, setLitKeys] = useState<string[]>([]);
  const [recordedBeats, setRecordedBeats] = useState<string[][]>(() => cfg.pattern.map(() => []));
  const [submitting, setSubmitting] = useState(false);

  const activeBeatRef = useRef<number>(-1);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const flashKey = useCallback((k: 'D' | 'F' | 'J' | 'K') => {
    soundEngine.playRhythmKey(k);
    setLitKeys((prev) => (prev.includes(k) ? prev : [...prev, k]));
    const t = window.setTimeout(() => {
      setLitKeys((prev) => prev.filter((x) => x !== k));
    }, 180);
    timersRef.current.push(t);
  }, []);

  const registerHit = useCallback(
    (k: 'D' | 'F' | 'J' | 'K') => {
      flashKey(k);
      if (phaseRef.current !== 'RECORDING') return;
      const idx = activeBeatRef.current;
      if (idx < 0 || idx >= cfg.pattern.length) return;
      setRecordedBeats((prev) =>
        prev.map((beat, i) => {
          if (i !== idx) return beat;
          if (beat.includes(k)) return beat;
          return [...beat, k];
        })
      );
    },
    [cfg.pattern.length, flashKey]
  );

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toUpperCase();
      if (key === 'D' || key === 'F' || key === 'J' || key === 'K') {
        e.preventDefault();
        registerHit(key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, registerHit]);

  const startDemo = () => {
    clearTimers();
    setPhase('DEMO');
    setActiveBeatIdx(-1);
    cfg.pattern.forEach((beat, idx) => {
      const t = window.setTimeout(() => {
        setActiveBeatIdx(idx);
        const isRest = beat.length === 1 && beat[0] === 'REST';
        if (isRest) {
          soundEngine.playRhythmKey('TICK');
          setLitKeys([]);
        } else {
          beat.forEach((k) => {
            if (k === 'D' || k === 'F' || k === 'J' || k === 'K') {
              soundEngine.playRhythmKey(k);
            }
          });
          setLitKeys(beat);
          timersRef.current.push(window.setTimeout(() => setLitKeys([]), Math.floor(beatMs * 0.6)));
        }
      }, idx * beatMs);
      timersRef.current.push(t);
    });
    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('IDLE');
        setActiveBeatIdx(-1);
        setLitKeys([]);
      }, cfg.pattern.length * beatMs + 300)
    );
  };

  const startRecording = () => {
    clearTimers();
    setRecordedBeats(cfg.pattern.map(() => []));
    setPhase('COUNTIN');
    setActiveBeatIdx(-1);

    // 3-beat audible & visual count-in
    [3, 2, 1].forEach((n, idx) => {
      timersRef.current.push(
        window.setTimeout(() => {
          setCountInNum(n);
          soundEngine.playRhythmKey('TICK');
        }, idx * beatMs)
      );
    });

    const recordStart = 3 * beatMs + latencyOffset;
    timersRef.current.push(
      window.setTimeout(() => {
        setPhase('RECORDING');
        setCountInNum(0);
      }, Math.max(0, recordStart))
    );

    cfg.pattern.forEach((_, idx) => {
      timersRef.current.push(
        window.setTimeout(() => {
          activeBeatRef.current = idx;
          setActiveBeatIdx(idx);
          soundEngine.playRhythmKey('TICK');
        }, Math.max(0, recordStart + idx * beatMs))
      );
    });

    timersRef.current.push(
      window.setTimeout(() => {
        activeBeatRef.current = -1;
        setActiveBeatIdx(-1);
        setPhase('DONE');
      }, Math.max(0, recordStart + cfg.pattern.length * beatMs + 150))
    );
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    const normalized = recordedBeats.map((b) => (b.length === 0 ? ['REST'] : b));
    await onSubmit({ beats: normalized });
    setSubmitting(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#020408] border border-[#212B3B] rounded-lg px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs font-mono text-[#F5F8FC]">
          <Music className="w-4 h-4 text-[#35D9FF]" />
          <span>TEMPO: {cfg.bpm} BPM</span>
          <span className="text-[#B8C4D4]">·</span>
          <span>BEATS: {cfg.pattern.length}</span>
          {cfg.allowSimultaneous && (
            <>
              <span className="text-[#B8C4D4]">·</span>
              <span className="text-[#35D9FF]">DUAL-KEY CHORDS ACTIVE</span>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={disabled || phase === 'DEMO' || phase === 'COUNTIN' || phase === 'RECORDING'}
            onClick={startDemo}
            className="px-3.5 py-1.5 text-xs font-medium bg-[#070A11] border border-[#212B3B] hover:border-[#00F0FF] rounded flex items-center gap-1.5 disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5" /> Watch Pattern
          </button>
          <button
            type="button"
            disabled={disabled || phase === 'DEMO' || phase === 'COUNTIN' || phase === 'RECORDING'}
            onClick={startRecording}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#00F0FF] text-[#020408] rounded hover:bg-[#35D9FF] disabled:opacity-40"
          >
            {phase === 'DONE' ? 'Record Again' : 'Start Sync Attempt'}
          </button>
        </div>
      </div>

      {/* Beat Timeline Strip */}
      <div className="bg-[#020408] border border-[#212B3B] rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-mono text-[#B8C4D4]">
            {phase === 'COUNTIN'
              ? `GET READY — ${countInNum}`
              : phase === 'DEMO'
                ? 'DEMONSTRATING TARGET HARMONIC'
                : phase === 'RECORDING'
                  ? 'RECORDING — TAP D, F, J, K ON EACH BEAT (LEAVE BLANK FOR REST)'
                  : phase === 'DONE'
                    ? 'CAPTURE COMPLETE — REVIEW & TRANSMIT'
                    : 'WATCH PATTERN OR BEGIN SYNC ATTEMPT'}
          </span>
        </div>

        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cfg.pattern.length}, minmax(0, 1fr))` }}>
          {cfg.pattern.map((targetBeat, idx) => {
            const isNow = activeBeatIdx === idx;
            const rec = recordedBeats[idx] || [];
            const showTarget = phase === 'DEMO' && isNow;
            const targetLabel = targetBeat.join('+');
            return (
              <div
                key={idx}
                className={`rounded-md border p-2.5 text-center transition-colors ${
                  isNow
                    ? 'bg-[#00F0FF]/20 border-[#00F0FF]'
                    : 'bg-[#070A11] border-[#212B3B]'
                }`}
              >
                <div className="text-[10px] font-mono text-[#B8C4D4]">B{idx + 1}</div>
                <div className="font-mono text-xs font-bold mt-1 min-h-[20px] text-[#F5F8FC]">
                  {showTarget
                    ? targetLabel
                    : phase === 'RECORDING' || phase === 'DONE'
                      ? rec.length
                        ? rec.join('+')
                        : 'REST'
                      : '·'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4 Interactive Pads (Keyboard D F J K + Mouse/Touch) */}
      <div className="grid grid-cols-4 gap-3">
        {RHYTHM_KEYS.map((key) => {
          const lit = litKeys.includes(key);
          return (
            <button
              key={key}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                registerHit(key);
              }}
              className={`h-20 rounded-lg border font-mono text-xl font-bold transition-all touch-none select-none ${
                lit
                  ? 'bg-[#00F0FF] border-[#00F0FF] text-[#020408] scale-[0.98]'
                  : 'bg-[#070A11] border-[#212B3B] text-[#F5F8FC] hover:border-[#00F0FF]/60'
              }`}
            >
              {key}
            </button>
          );
        })}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          data-challenge-submit="true"
          disabled={disabled || submitting || phase !== 'DONE'}
          onClick={handleSubmit}
          className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Verifying...' : 'Transmit Rhythm Sync'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 10. PHYSICS CALIBRATION ENGINE (Q05, Q32, Q51)
 * ========================================================================== */
export function PhysicsEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as {
    formulaDisplay: string;
    readings: Array<{ label: string; value: string }>;
    unit: string;
    inputLabel: string;
  };
  const [val, setVal] = useState('');
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#020408] border border-[#00F0FF]/40 rounded-lg p-4">
          <div className="text-xs text-[#B8C4D4]">Reference Formula</div>
          <div className="font-mono text-lg font-bold text-[#35D9FF] mt-1">{cfg.formulaDisplay}</div>
        </div>
        {cfg.readings.map((r, i) => (
          <div key={i} className="bg-[#020408] border border-[#212B3B] rounded-lg p-4">
            <div className="text-xs text-[#B8C4D4]">{r.label}</div>
            <div className="font-mono text-lg font-bold text-[#F5F8FC] mt-1">{r.value}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
        <div className="flex-1">
          <label className="block text-xs text-[#F5F8FC] mb-1.5">{cfg.inputLabel}</label>
          <div className="flex items-center bg-[#020408] border border-[#212B3B] rounded-md focus-within:border-[#00F0FF]">
            <input
              type="text"
              inputMode="decimal"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder="Enter numeric reading"
              className="flex-1 px-4 py-2.5 bg-transparent font-mono text-base text-[#F5F8FC] focus:outline-none"
            />
            <span className="px-4 font-mono text-sm text-[#35D9FF] border-l border-[#212B3B]">{cfg.unit}</span>
          </div>
        </div>
        <button
          type="button"
          data-challenge-submit="true"
          disabled={disabled || submitting || !val.trim()}
          onClick={async () => {
            setSubmitting(true);
            await onSubmit({ answer: val.trim() });
            setSubmitting(false);
          }}
          className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Calibrating...' : 'Apply Calibration'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 11. MATHEMATICS SEQUENCE ENGINE (Q20, Q39, Q57)
 * ========================================================================== */
export function MathematicsEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as {
    mode: 'SINGLE_BLANK' | 'MULTI_BLANK';
    sequence: string[];
    blankCount?: number;
    unit?: string;
  };
  const blankCount = cfg.mode === 'MULTI_BLANK' ? cfg.blankCount || 2 : 1;
  const [inputs, setInputs] = useState<string[]>(() => Array(blankCount).fill(''));
  const [submitting, setSubmitting] = useState(false);

  let blankCursor = 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-center gap-3 bg-[#020408] border border-[#212B3B] rounded-lg p-6">
        {cfg.sequence.map((token, idx) => {
          if (token === '?') {
            const bi = blankCursor++;
            return (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={inputs[bi] || ''}
                  onChange={(e) =>
                    setInputs((prev) => prev.map((v, i) => (i === bi ? e.target.value.replace(/[^0-9.-]/g, '') : v)))
                  }
                  placeholder="?"
                  className="w-20 h-14 text-center font-mono text-xl font-bold rounded-md bg-[#070A11] border-2 border-[#00F0FF] text-[#35D9FF] focus:outline-none"
                />
              </div>
            );
          }
          return (
            <div
              key={idx}
              className="w-20 h-14 rounded-md bg-[#070A11] border border-[#212B3B] flex items-center justify-center font-mono text-xl font-bold text-[#F5F8FC]"
            >
              {token}
            </div>
          );
        })}
        {cfg.unit && <span className="font-mono text-xs text-[#B8C4D4] ml-2">{cfg.unit}</span>}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          data-challenge-submit="true"
          disabled={disabled || submitting || inputs.some((v) => !v.trim())}
          onClick={async () => {
            setSubmitting(true);
            if (cfg.mode === 'MULTI_BLANK') {
              await onSubmit({ values: inputs.map((v) => Number(v)) });
            } else {
              await onSubmit({ answer: inputs[0] });
            }
            setSubmitting(false);
          }}
          className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Verifying...' : 'Confirm Sequence'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 12. PYTHON TERMINAL ENGINE — PATCH & TRACE OUTPUT (15 Story Python Stations)
 * ========================================================================== */
export function PythonDebugEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as {
    mode?: 'PATCH' | 'OUTPUT';
    initialCode: string;
    objective: string;
    inputLabel?: string;
    placeholder?: string;
  };
  const isOutputMode = cfg.mode === 'OUTPUT';
  const [code, setCode] = useState(cfg.initialCode);
  const [outputVal, setOutputVal] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const lines = cfg.initialCode.split('\n');

  if (isOutputMode) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-[#F5F8FC] bg-[#020408] border border-[#212B3B] rounded-md px-4 py-2.5">
          <span className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#35D9FF] shrink-0" />
            <span>{cfg.objective}</span>
          </span>
          <span className="font-mono text-[11px] text-[#35D9FF] whitespace-nowrap">PYTHON 3 · TRACE</span>
        </div>

        <div className="bg-[#020408] border border-[#212B3B]/90 rounded-lg overflow-hidden">
          <div className="px-4 py-2 border-b border-[#212B3B] flex items-center justify-between text-[11px] font-mono text-[#B8C4D4]">
            <span>chronosphere_trace.py · Read-Only Diagnostic</span>
            <span>stdout</span>
          </div>
          <div className="p-4 overflow-x-auto font-mono text-sm leading-6">
            {lines.map((line, i) => (
              <div key={i} className="flex gap-4">
                <span className="text-[#B8C4D4] select-none w-5 text-right tabular-nums">{i + 1}</span>
                <span className="text-[#F5F8FC] whitespace-pre">{line}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          <div className="flex-1">
            <label className="block text-xs text-[#F5F8FC] mb-1.5">
              {cfg.inputLabel || 'Exact Printed Output'}
            </label>
            <input
              type="text"
              value={outputVal}
              onChange={(e) => setOutputVal(e.target.value)}
              disabled={disabled}
              placeholder={cfg.placeholder || 'Type exact console output'}
              className="w-full px-4 py-2.5 rounded-md bg-[#020408] border border-[#212B3B] font-mono text-sm text-[#F5F8FC] focus:outline-none focus:border-[#00F0FF]"
            />
          </div>
          <button
            type="button"
            data-challenge-submit="true"
            disabled={disabled || submitting || !outputVal.trim()}
            onClick={async () => {
              setSubmitting(true);
              await onSubmit({ answer: outputVal.trim() });
              setSubmitting(false);
            }}
            className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {submitting ? 'Verifying Output...' : 'Verify Output'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-[#F5F8FC] bg-[#020408] border border-[#212B3B] rounded-md px-4 py-2.5 gap-3">
        <span className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-[#35D9FF] shrink-0" />
          <span>Objective: {cfg.objective}</span>
        </span>
        <button
          type="button"
          onClick={() => setCode(cfg.initialCode)}
          className="text-[#B8C4D4] hover:text-[#F5F8FC] flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Code
        </button>
      </div>

      <div className="bg-[#020408] border border-[#212B3B]/90 rounded-lg overflow-hidden">
        <div className="px-4 py-2 border-b border-[#212B3B] flex items-center justify-between text-[11px] font-mono text-[#B8C4D4]">
          <span>facility_patch.py · Python 3 Live Patch</span>
          <span>UTF-8</span>
        </div>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={disabled}
          spellCheck={false}
          rows={Math.max(5, lines.length + 1)}
          className="w-full p-4 bg-[#020408] font-mono text-sm leading-6 text-[#F5F8FC] focus:outline-none resize-y"
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[11px] text-[#B8C4D4]">
          Tip: Press Ctrl+Enter (or Cmd+Enter) to deploy code patch
        </span>
        <button
          type="button"
          data-challenge-submit="true"
          disabled={disabled || submitting || !code.trim()}
          onClick={async () => {
            setSubmitting(true);
            await onSubmit({ code });
            setSubmitting(false);
          }}
          className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors whitespace-nowrap"
        >
          {submitting ? 'Validating Patch...' : 'Deploy Code Patch'}
        </button>
      </div>
    </div>
  );
}
