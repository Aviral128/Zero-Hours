import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Circle, Square, Star, Triangle, Scale, AlertTriangle, CheckCircle2, Eye } from 'lucide-react';
import type { PublicChallenge } from '../../shared/types.ts';
import { soundEngine } from '../../audio/soundEngine.ts';

interface EngineProps {
  challenge: PublicChallenge;
  onSubmit: (payload: Record<string, unknown>) => Promise<boolean>;
  disabled?: boolean;
}

/* ============================================================================
 * 5. DETECTIVE EVIDENCE ENGINE (Q14, Q15, Q24, Q26, Q27, Q28, Q36, Q48, Q50, Q58)
 * ========================================================================== */
export function DetectiveEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as Record<string, unknown>;
  const mode = String(cfg.mode || 'CHOICE');

  const [textVal, setTextVal] = useState('');
  const [selectedChoice, setSelectedChoice] = useState('');
  const [ordered, setOrdered] = useState<Array<{ id: string; label: string }>>(
    () => ((cfg.items as Array<{ id: string; label: string }>) || []).map((x) => ({ ...x }))
  );
  const [submitting, setSubmitting] = useState(false);

  const moveItem = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= ordered.length) return;
    soundEngine.playTone(460, 0.05, 'sine', 0.06);
    const next = [...ordered];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    setOrdered(next);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    if (mode === 'TEXT_INPUT') {
      await onSubmit({ answer: textVal.trim() });
    } else if (mode === 'CHOICE') {
      await onSubmit({ answer: selectedChoice });
    } else if (mode === 'ORDER_ITEMS') {
      await onSubmit({ sequence: ordered.map((x) => x.id) });
    }
    setSubmitting(false);
  };

  if (mode === 'TEXT_INPUT') {
    return (
      <div className="space-y-4 max-w-md">
        <label className="block text-xs font-medium text-slate-300">
          {String(cfg.inputLabel || 'Enter Value')}
        </label>
        <input
          type="text"
          value={textVal}
          onChange={(e) => setTextVal(e.target.value)}
          placeholder={String(cfg.placeholder || '')}
          className="w-full px-4 py-3 rounded-md bg-[#070A12] border border-slate-700 font-mono text-lg text-[#E5F1FF] focus:outline-none focus:border-[#35D9FF]"
        />
        <button
          type="button"
          disabled={disabled || submitting || !textVal.trim()}
          onClick={handleSubmit}
          className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Verifying...' : 'Log Finding'}
        </button>
      </div>
    );
  }

  if (mode === 'ORDER_ITEMS') {
    return (
      <div className="space-y-4">
        <div className="text-xs text-slate-400">
          Arrange the records from earliest (top) to latest (bottom).
        </div>
        <div className="space-y-2">
          {ordered.map((item, idx) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 bg-[#070A12] border border-slate-800 rounded-md px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-[#35D9FF] w-6">{idx + 1}.</span>
                <span className="text-sm text-[#E5F1FF]">{item.label}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="p-1.5 rounded bg-[#101827] border border-slate-700 hover:border-[#35D9FF] disabled:opacity-30"
                  aria-label={`Move ${item.label} up`}
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === ordered.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="p-1.5 rounded bg-[#101827] border border-slate-700 hover:border-[#35D9FF] disabled:opacity-30"
                  aria-label={`Move ${item.label} down`}
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={disabled || submitting}
            onClick={handleSubmit}
            className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] disabled:opacity-40 transition-colors"
          >
            {submitting ? 'Verifying...' : 'Confirm Chronology'}
          </button>
        </div>
      </div>
    );
  }

  // CHOICE
  const options = (cfg.options as Array<{ id: string; label: string }>) || [];
  return (
    <div className="space-y-4">
      {Boolean(cfg.question) && <div className="text-sm font-medium text-[#E5F1FF]">{String(cfg.question)}</div>}
      <div className="space-y-2.5">
        {options.map((opt) => {
          const active = selectedChoice === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                soundEngine.playTone(480, 0.05, 'sine', 0.06);
                setSelectedChoice(opt.id);
              }}
              className={`w-full text-left p-3.5 rounded-lg border text-sm transition-colors ${
                active
                  ? 'bg-[#35D9FF]/15 border-[#35D9FF] text-[#E5F1FF]'
                  : 'bg-[#070A12] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          disabled={disabled || submitting || !selectedChoice}
          onClick={handleSubmit}
          className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Verifying...' : 'Submit Conclusion'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 6. TECHNICAL DIAGNOSIS ENGINE (Q06, Q22, Q31, Q42, Q56)
 * ========================================================================== */
export function TechnicalDiagnosisEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as {
    telemetry: Array<{ label: string; value: string; status: 'NOMINAL' | 'WARNING' | 'CRITICAL' }>;
    modules: Array<{ id: string; label: string }>;
  };

  const [selectedModule, setSelectedModule] = useState('');
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="space-y-5">
      <div className="bg-[#070A12] border border-slate-800 rounded-lg divide-y divide-slate-800/80">
        {cfg.telemetry.map((t, idx) => (
          <div key={idx} className="px-4 py-3 flex items-center justify-between gap-4">
            <span className="text-sm text-slate-300">{t.label}</span>
            <div className="flex items-center gap-2.5 font-mono text-sm">
              <span className="text-[#E5F1FF]">{t.value}</span>
              <span
                className={`text-xs flex items-center gap-1 ${
                  t.status === 'CRITICAL'
                    ? 'text-[#FF4267]'
                    : t.status === 'WARNING'
                      ? 'text-amber-400'
                      : 'text-[#35D9FF]'
                }`}
              >
                {t.status === 'NOMINAL' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                {t.status}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div>
        <div className="text-xs text-slate-400 mb-2.5">Select the faulty subsystem module:</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {cfg.modules.map((m) => {
            const active = selectedModule === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  soundEngine.playTone(460, 0.05, 'triangle', 0.07);
                  setSelectedModule(m.id);
                }}
                className={`p-3.5 rounded-lg border text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#35D9FF]/15 border-[#35D9FF] text-[#E5F1FF]'
                    : 'bg-[#070A12] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={disabled || submitting || !selectedModule}
          onClick={async () => {
            setSubmitting(true);
            await onSubmit({ answer: selectedModule });
            setSubmitting(false);
          }}
          className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Diagnosing...' : 'Isolate Faulty Module'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 7. LOGICAL REASONING ENGINE (Q07, Q21, Q30, Q40, Q47, Q53, Q59)
 * ========================================================================== */
export function LogicEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as Record<string, unknown>;
  const mode = String(cfg.mode || 'SEQUENCE_ORDER');

  const [ordered, setOrdered] = useState<Array<{ id: string; label: string }>>(
    () => ((cfg.items as Array<{ id: string; label: string }>) || []).map((x) => ({ ...x }))
  );
  const [switches, setSwitches] = useState<Record<string, boolean>>(() => {
    const sw = (cfg.switches as Array<{ id: string }>) || [];
    return Object.fromEntries(sw.map((s) => [s.id, false]));
  });
  const [scalePlacement, setScalePlacement] = useState<Record<number, 'POOL' | 'LEFT' | 'RIGHT'>>(() => {
    const weights = (cfg.weights as number[]) || [];
    return Object.fromEntries(weights.map((w) => [w, 'POOL']));
  });
  const [submitting, setSubmitting] = useState(false);

  if (mode === 'TOGGLE_SWITCHES') {
    const swList = (cfg.switches as Array<{ id: string; label: string }>) || [];
    return (
      <div className="space-y-5">
        {Boolean(cfg.ruleDescription) && (
          <div className="text-sm text-slate-300 bg-[#070A12] border border-slate-800 rounded-lg p-3.5">
            {String(cfg.ruleDescription)}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {swList.map((sw) => {
            const on = Boolean(switches[sw.id]);
            return (
              <button
                key={sw.id}
                type="button"
                onClick={() => {
                  soundEngine.playTone(on ? 320 : 620, 0.06, 'triangle', 0.09);
                  setSwitches((prev) => ({ ...prev, [sw.id]: !prev[sw.id] }));
                }}
                className={`p-5 rounded-lg border flex flex-col items-center gap-3 transition-colors ${
                  on
                    ? 'bg-[#35D9FF]/15 border-[#35D9FF] text-[#E5F1FF]'
                    : 'bg-[#070A12] border-slate-800 text-slate-400 hover:border-slate-600'
                }`}
              >
                <span className="text-sm font-semibold">{sw.label}</span>
                <span className={`font-mono text-xs font-bold px-3 py-1 rounded ${on ? 'bg-[#35D9FF] text-[#070A12]' : 'bg-slate-800 text-slate-400'}`}>
                  {on ? 'ON (1)' : 'OFF (0)'}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={disabled || submitting}
            onClick={async () => {
              setSubmitting(true);
              await onSubmit({ switches });
              setSubmitting(false);
            }}
            className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] disabled:opacity-40 transition-colors"
          >
            {submitting ? 'Verifying...' : 'Apply Switch State'}
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'BALANCE_SCALE') {
    const weights = (cfg.weights as number[]) || [];
    const left = weights.filter((w) => scalePlacement[w] === 'LEFT');
    const right = weights.filter((w) => scalePlacement[w] === 'RIGHT');
    const leftSum = left.reduce((a, b) => a + b, 0);
    const rightSum = right.reduce((a, b) => a + b, 0);
    const tiltDeg = Math.max(-14, Math.min(14, (rightSum - leftSum) * 3));

    const cycle = (w: number, target: 'POOL' | 'LEFT' | 'RIGHT') => {
      soundEngine.playTone(400 + w * 40, 0.06, 'triangle', 0.08);
      setScalePlacement((prev) => ({ ...prev, [w]: target }));
    };

    return (
      <div className="space-y-5">
        <div className="bg-[#070A12] border border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-center mb-4">
            <div className="flex items-center gap-4 text-xs font-mono text-slate-300">
              <span>LEFT: {leftSum} units</span>
              <Scale className="w-5 h-5 text-[#35D9FF]" />
              <span>RIGHT: {rightSum} units</span>
            </div>
          </div>

          <div
            className="h-2 w-64 mx-auto bg-slate-600 rounded-full transition-transform duration-200 mb-6"
            style={{ transform: `rotate(${tiltDeg}deg)` }}
          />

          <div className="grid grid-cols-3 gap-3">
            {weights.map((w) => {
              const loc = scalePlacement[w];
              return (
                <div key={w} className="bg-[#101827] border border-slate-800 rounded-lg p-3 text-center space-y-2.5">
                  <div className="font-mono text-lg font-bold text-[#E5F1FF]">{w} Units</div>
                  <div className="flex justify-center gap-1">
                    {(['LEFT', 'POOL', 'RIGHT'] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => cycle(w, side)}
                        className={`px-2 py-1 rounded text-[11px] font-mono transition-colors ${
                          loc === side
                            ? 'bg-[#35D9FF] text-[#070A12] font-semibold'
                            : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {side === 'POOL' ? 'OFF' : side}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={disabled || submitting || left.length + right.length < weights.length}
            onClick={async () => {
              setSubmitting(true);
              await onSubmit({ left, right });
              setSubmitting(false);
            }}
            className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] disabled:opacity-40 transition-colors"
          >
            {submitting ? 'Verifying...' : 'Lock Equilibrium'}
          </button>
        </div>
      </div>
    );
  }

  // SEQUENCE_ORDER
  const slotLabels = (cfg.slotLabels as string[]) || ordered.map((_, i) => `Position ${i + 1}`);
  const move = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= ordered.length) return;
    soundEngine.playTone(460, 0.05, 'sine', 0.07);
    const next = [...ordered];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setOrdered(next);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {ordered.map((item, idx) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-3 bg-[#070A12] border border-slate-800 rounded-md px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-[#35D9FF] min-w-[72px]">{slotLabels[idx]}</span>
              <span className="text-sm font-medium text-[#E5F1FF]">{item.label}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => move(idx, -1)}
                className="p-1.5 rounded bg-[#101827] border border-slate-700 hover:border-[#35D9FF] disabled:opacity-30"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={idx === ordered.length - 1}
                onClick={() => move(idx, 1)}
                className="p-1.5 rounded bg-[#101827] border border-slate-700 hover:border-[#35D9FF] disabled:opacity-30"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          disabled={disabled || submitting}
          onClick={async () => {
            setSubmitting(true);
            await onSubmit({ sequence: ordered.map((x) => x.id) });
            setSubmitting(false);
          }}
          className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Verifying...' : 'Confirm Arrangement'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 8. MEMORY ENGINE (Q09, Q35)
 * ========================================================================== */
function MemoryGlyph({ id }: { id: string }) {
  switch (id) {
    case 'CIRCLE':
      return <Circle className="w-6 h-6 text-[#35D9FF]" />;
    case 'STAR':
      return <Star className="w-6 h-6 text-amber-400" />;
    case 'SQUARE':
      return <Square className="w-6 h-6 text-[#8B5CF6]" />;
    case 'TRIANGLE':
      return <Triangle className="w-6 h-6 text-[#FF4267]" />;
    default:
      return null;
  }
}

export function MemoryEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as {
    displayDurationSec: number;
    sequenceLength: number;
    previewSequence: string[];
    palette: Array<{ id: string; label: string }>;
  };

  const [phase, setPhase] = useState<'READY' | 'SHOWING' | 'INPUT'>('READY');
  const [remaining, setRemaining] = useState(cfg.displayDurationSec);
  const [entered, setEntered] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (phase !== 'SHOWING') return;
    if (remaining <= 0) {
      setPhase('INPUT');
      return;
    }
    const timer = window.setTimeout(() => setRemaining((r) => r - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, remaining]);

  const startPreview = () => {
    soundEngine.playInteract();
    setEntered([]);
    setRemaining(cfg.displayDurationSec);
    setPhase('SHOWING');
  };

  const pushSymbol = (id: string) => {
    if (entered.length >= cfg.sequenceLength) return;
    soundEngine.playTone(440 + entered.length * 40, 0.06, 'triangle', 0.08);
    setEntered((prev) => [...prev, id]);
  };

  return (
    <div className="space-y-5">
      {phase === 'READY' && (
        <div className="bg-[#070A12] border border-slate-800 rounded-lg p-8 text-center space-y-4">
          <Eye className="w-9 h-9 text-[#35D9FF] mx-auto" />
          <div className="text-sm text-slate-300">
            The {cfg.sequenceLength}-symbol sequence will display for exactly {cfg.displayDurationSec} seconds, then clear.
          </div>
          <button
            type="button"
            onClick={startPreview}
            className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] transition-colors"
          >
            Display Sequence
          </button>
        </div>
      )}

      {phase === 'SHOWING' && (
        <div className="bg-[#070A12] border border-[#35D9FF]/50 rounded-lg p-6 space-y-4 text-center">
          <div className="font-mono text-xs text-[#35D9FF]">
            OBSERVING SEQUENCE — CLEARING IN {remaining}s
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {cfg.previewSequence.map((sym, idx) => (
              <div
                key={idx}
                className="w-20 h-20 rounded-lg bg-[#101827] border border-slate-700 flex flex-col items-center justify-center gap-1.5"
              >
                <MemoryGlyph id={sym} />
                <span className="text-[11px] font-mono text-slate-300">{sym}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {phase === 'INPUT' && (
        <div className="space-y-4">
          <div className="bg-[#070A12] border border-slate-800 rounded-lg p-4">
            <div className="text-xs font-mono text-slate-400 mb-3">
              ENTERED SEQUENCE ({entered.length} / {cfg.sequenceLength})
            </div>
            <div className="flex flex-wrap gap-2 min-h-[68px]">
              {Array.from({ length: cfg.sequenceLength }).map((_, idx) => {
                const val = entered[idx];
                return (
                  <div
                    key={idx}
                    className={`w-16 h-16 rounded-md border flex flex-col items-center justify-center gap-1 ${
                      val ? 'bg-[#101827] border-[#35D9FF]/60' : 'bg-[#0b101d] border-slate-800'
                    }`}
                  >
                    {val ? (
                      <>
                        <MemoryGlyph id={val} />
                        <span className="text-[10px] font-mono text-slate-300">{val}</span>
                      </>
                    ) : (
                      <span className="text-xs font-mono text-slate-600">{idx + 1}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {cfg.palette.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => pushSymbol(item.id)}
                className="p-3.5 rounded-lg bg-[#101827] border border-slate-700 hover:border-[#35D9FF] flex flex-col items-center gap-2 transition-colors"
              >
                <MemoryGlyph id={item.id} />
                <span className="text-xs font-medium text-[#E5F1FF]">{item.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEntered((e) => e.slice(0, -1))}
                className="px-3.5 py-2 text-xs text-slate-300 border border-slate-700 rounded-md hover:border-slate-500"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={startPreview}
                className="px-3.5 py-2 text-xs text-slate-300 border border-slate-700 rounded-md hover:border-slate-500"
              >
                Replay Pattern
              </button>
            </div>
            <button
              type="button"
              disabled={disabled || submitting || entered.length !== cfg.sequenceLength}
              onClick={async () => {
                setSubmitting(true);
                await onSubmit({ sequence: entered });
                setSubmitting(false);
              }}
              className="px-5 py-2.5 text-sm font-semibold bg-[#35D9FF] text-[#070A12] rounded-md hover:bg-[#5ce2ff] disabled:opacity-40 transition-colors"
            >
              {submitting ? 'Verifying...' : 'Confirm Memory Sequence'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
