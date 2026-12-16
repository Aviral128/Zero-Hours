import { useMemo, useState } from 'react';
import { Circle, Square, Star, Triangle, RotateCw, RotateCcw, KeyRound, Package, Check } from 'lucide-react';
import type { PublicChallenge } from '../../shared/types.ts';
import { soundEngine } from '../../audio/soundEngine.ts';

interface EngineProps {
  challenge: PublicChallenge;
  onSubmit: (payload: Record<string, unknown>) => Promise<boolean>;
  disabled?: boolean;
}

function ShapeIcon({ shape, className = 'w-5 h-5' }: { shape?: string; className?: string }) {
  switch ((shape || '').toLowerCase()) {
    case 'circle':
      return <Circle className={className} />;
    case 'square':
      return <Square className={className} />;
    case 'triangle':
      return <Triangle className={className} />;
    case 'star':
      return <Star className={className} />;
    default:
      return <KeyRound className={className} />;
  }
}

/* ============================================================================
 * 1. VIRTUAL WIRING ENGINE (Q03, Q04, Q11, Q17, Q33, Q45)
 * ========================================================================== */
export function WiringEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as {
    sources: Array<{ id: string; label: string; symbol?: string }>;
    targets: Array<{ id: string; label: string; symbol?: string }>;
    initialConnections?: Record<string, string>;
  };

  const [connections, setConnections] = useState<Record<string, string>>(cfg.initialConnections || {});
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const wireColors = ['#00F0FF', '#00FF9D', '#A78BFA', '#FF2A5F', '#FFB800'];

  const handleTargetClick = (targetId: string) => {
    if (disabled || submitting) return;
    if (!selectedSource) {
      // Disconnect any source currently connected to this target
      const next = { ...connections };
      for (const [k, v] of Object.entries(next)) {
        if (v === targetId) delete next[k];
      }
      setConnections(next);
      return;
    }
    soundEngine.playInteract();
    const next = { ...connections };
    // Ensure 1-to-1 socket assignment by clearing previous link to targetId
    for (const [k, v] of Object.entries(next)) {
      if (v === targetId) delete next[k];
    }
    next[selectedSource] = targetId;
    setConnections(next);
    setSelectedSource(null);
  };

  const handleSourceClick = (sourceId: string) => {
    if (disabled || submitting) return;
    soundEngine.playTone(440, 0.06, 'sine', 0.07);
    if (selectedSource === sourceId) {
      setSelectedSource(null);
    } else {
      setSelectedSource(sourceId);
    }
  };

  const handleClear = () => {
    setConnections({});
    setSelectedSource(null);
  };

  const handleVerify = async () => {
    setSubmitting(true);
    await onSubmit({ connections });
    setSubmitting(false);
  };

  const rowHeight = 64;
  const svgHeight = Math.max(cfg.sources.length, cfg.targets.length) * rowHeight;

  return (
    <div className="space-y-4">
      <div className="text-xs text-[#B8C4D4]">
        Select a cable on the left, then select a target socket on the right to connect or reroute. Click a connected socket with no cable selected to unplug it.
      </div>

      <div className="relative bg-[#020408] border border-[#212B3B] rounded-lg p-5">
        <div className="grid grid-cols-[1fr_140px_1fr] items-center gap-2 relative">
          {/* Sources column */}
          <div className="space-y-3 z-10">
            {cfg.sources.map((src, idx) => {
              const isSelected = selectedSource === src.id;
              const connectedTarget = connections[src.id];
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => handleSourceClick(src.id)}
                  className={`w-full h-13 px-4 rounded-md border flex items-center justify-between transition-colors text-sm font-medium ${
                    isSelected
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#F5F8FC]'
                      : connectedTarget
                        ? 'bg-[#070A11] border-[#00F0FF]/50 text-[#F5F8FC]'
                        : 'bg-[#070A11] border-[#212B3B] text-[#F5F8FC] hover:border-[#B8C4D4]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {src.symbol && <ShapeIcon shape={src.symbol} className="w-4 h-4 text-[#35D9FF]" />}
                    <span>{src.label}</span>
                  </span>
                  <span
                    className="w-3 h-3 rounded-full border"
                    style={{
                      backgroundColor: connectedTarget ? wireColors[idx % wireColors.length] : 'transparent',
                      borderColor: wireColors[idx % wireColors.length],
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Center SVG cables */}
          <svg
            viewBox={`0 0 140 ${svgHeight}`}
            className="w-full h-full overflow-visible pointer-events-none"
            style={{ height: svgHeight }}
          >
            {cfg.sources.map((src, sIdx) => {
              const tId = connections[src.id];
              if (!tId) return null;
              const tIdx = cfg.targets.findIndex((t) => t.id === tId);
              if (tIdx < 0) return null;
              const y1 = sIdx * rowHeight + 26;
              const y2 = tIdx * rowHeight + 26;
              const color = wireColors[sIdx % wireColors.length];
              return (
                <g key={src.id}>
                  <path
                    d={`M 0 ${y1} C 55 ${y1}, 85 ${y2}, 140 ${y2}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </svg>

          {/* Targets column */}
          <div className="space-y-3 z-10">
            {cfg.targets.map((tgt) => {
              const linkedSrcIdx = cfg.sources.findIndex((s) => connections[s.id] === tgt.id);
              const isLinked = linkedSrcIdx >= 0;
              return (
                <button
                  key={tgt.id}
                  type="button"
                  onClick={() => handleTargetClick(tgt.id)}
                  className={`w-full h-13 px-4 rounded-md border flex items-center justify-between transition-colors text-sm font-medium ${
                    selectedSource
                      ? 'bg-[#070A11] border-[#00F0FF]/70 text-[#F5F8FC] hover:bg-[#00F0FF]/15'
                      : isLinked
                        ? 'bg-[#070A11] border-[#00F0FF]/50 text-[#F5F8FC]'
                        : 'bg-[#070A11] border-[#212B3B] text-[#F5F8FC] hover:border-[#B8C4D4]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border"
                    style={{
                      backgroundColor: isLinked ? wireColors[linkedSrcIdx % wireColors.length] : 'transparent',
                      borderColor: isLinked ? wireColors[linkedSrcIdx % wireColors.length] : "#B8C4D4",
                    }}
                  />
                  <span className="flex items-center gap-2.5">
                    <span>{tgt.label}</span>
                    {tgt.symbol && <ShapeIcon shape={tgt.symbol} className="w-4 h-4 text-[#35D9FF]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={handleClear}
          className="px-4 py-2 text-xs font-medium text-[#F5F8FC] border border-[#212B3B] rounded-md hover:border-[#B8C4D4] transition-colors"
        >
          Reset Cables
        </button>
        <button
          type="button"
          data-challenge-submit="true"
          disabled={disabled || submitting}
          onClick={handleVerify}
          className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-50 transition-colors"
        >
          {submitting ? 'Verifying...' : 'Confirm Connections'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. FICTIONAL LOCK-AND-KEY ENGINE (Q02, Q08, Q12, Q16, Q29, Q38, Q54, Q60)
 * ========================================================================== */
export function LockAndKeyEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as Record<string, unknown>;
  const mode = String(cfg.mode || 'SINGLE_TOKEN');
  const [selectedSingle, setSelectedSingle] = useState<string>('');
  const [selectedMulti, setSelectedMulti] = useState<string[]>([]);
  const [keypadValue, setKeypadValue] = useState<string>('');
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [ringParts, setRingParts] = useState({ section1: '', section2: '', section3: '' });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    if (mode === 'SINGLE_TOKEN') {
      await onSubmit({ answer: selectedSingle });
    } else if (mode === 'MULTI_TOKEN') {
      await onSubmit({ selected: selectedMulti });
    } else if (mode === 'KEYPAD') {
      await onSubmit({ answer: keypadValue });
    } else if (mode === 'KEY_ASSIGNMENT') {
      await onSubmit({ connections: assignments });
    } else if (mode === 'FINAL_PROTOCOL_RING') {
      await onSubmit({
        section1: ringParts.section1.trim(),
        section2: ringParts.section2.trim(),
        section3: ringParts.section3.trim(),
      });
    }
    setSubmitting(false);
  };

  if (mode === 'SINGLE_TOKEN') {
    const tokens = (cfg.tokens as Array<{ id: string; label: string; shape?: string }>) || [];
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {tokens.map((t) => {
            const active = selectedSingle === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  soundEngine.playTone(520, 0.06, 'triangle', 0.08);
                  setSelectedSingle(t.id);
                }}
                className={`p-4 rounded-lg border flex flex-col items-center gap-3 transition-colors ${
                  active
                    ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#F5F8FC]'
                    : 'bg-[#020408] border-[#212B3B] text-[#F5F8FC] hover:border-[#B8C4D4]'
                }`}
              >
                <ShapeIcon shape={t.shape} className={`w-8 h-8 ${active ? 'text-[#35D9FF]' : 'text-[#B8C4D4]'}`} />
                <span className="text-sm font-medium">{t.label}</span>
              </button>
            );
          })}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            data-challenge-submit="true"
            disabled={disabled || submitting || !selectedSingle}
            onClick={handleSubmit}
            className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
          >
            {submitting ? 'Verifying...' : 'Insert Token'}
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'MULTI_TOKEN') {
    const tokens = (cfg.tokens as Array<{ id: string; label: string }>) || [];
    const toggle = (id: string) => {
      soundEngine.playTone(500, 0.06, 'sine', 0.07);
      setSelectedMulti((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {tokens.map((t) => {
            const active = selectedMulti.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => toggle(t.id)}
                className={`p-4 rounded-lg border flex items-center justify-between transition-colors ${
                  active
                    ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#F5F8FC]'
                    : 'bg-[#020408] border-[#212B3B] text-[#F5F8FC] hover:border-[#B8C4D4]'
                }`}
              >
                <span className="text-sm font-medium">{t.label}</span>
                <span
                  className={`w-5 h-5 rounded border flex items-center justify-center ${
                    active ? 'bg-[#00F0FF] border-[#00F0FF] text-[#020408]' : 'border-[#B8C4D4]'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            data-challenge-submit="true"
            disabled={disabled || submitting || selectedMulti.length === 0}
            onClick={handleSubmit}
            className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
          >
            {submitting ? 'Verifying...' : 'Engage Authorization Slots'}
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'KEYPAD') {
    const digits = Number(cfg.digits || 4);
    const pushDigit = (d: string) => {
      if (keypadValue.length >= digits) return;
      soundEngine.playTone(440 + Number(d) * 35, 0.05, 'triangle', 0.08);
      setKeypadValue((v) => v + d);
    };
    return (
      <div className="space-y-5 max-w-sm mx-auto">
        <div className="bg-[#020408] border border-[#212B3B] rounded-lg p-4 text-center">
          <div className="text-xs text-[#B8C4D4] mb-2">{String(cfg.prompt || 'Enter Code')}</div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={digits}
            value={keypadValue}
            onChange={(e) => setKeypadValue(e.target.value.replace(/[^0-9]/g, '').slice(0, digits))}
            className="w-full text-center font-mono text-3xl tracking-[0.4em] bg-[#070A11] border border-[#212B3B] rounded-md py-3 text-[#35D9FF] focus:outline-none focus:border-[#00F0FF]"
            placeholder={'•'.repeat(digits)}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'DEL'].map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key === 'CLR') setKeypadValue('');
                else if (key === 'DEL') setKeypadValue((v) => v.slice(0, -1));
                else pushDigit(key);
              }}
              className="py-3 rounded-md bg-[#070A11] border border-[#212B3B] hover:border-[#00F0FF]/60 font-mono text-base text-[#F5F8FC] transition-colors"
            >
              {key}
            </button>
          ))}
        </div>
        <button
          type="button"
          data-challenge-submit="true"
          disabled={disabled || submitting || keypadValue.length !== digits}
          onClick={handleSubmit}
          className="w-full py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Verifying...' : 'Submit Authorization Code'}
        </button>
      </div>
    );
  }

  if (mode === 'KEY_ASSIGNMENT') {
    const keys = (cfg.keys as string[]) || [];
    const chambers = (cfg.chambers as Array<{ id: string; label: string }>) || [];
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {chambers.map((ch) => (
            <div key={ch.id} className="bg-[#020408] border border-[#212B3B] rounded-lg p-4 space-y-3">
              <div className="text-sm font-semibold text-[#F5F8FC]">{ch.label}</div>
              <div className="space-y-2">
                {keys.map((k) => {
                  const selected = assignments[ch.id] === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        soundEngine.playTone(540, 0.05, 'sine', 0.07);
                        setAssignments((prev) => ({ ...prev, [ch.id]: k }));
                      }}
                      className={`w-full py-2 px-3 rounded border text-xs font-mono transition-colors ${
                        selected
                          ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#35D9FF]'
                          : 'bg-[#070A11] border-[#212B3B] text-[#F5F8FC] hover:border-[#B8C4D4]'
                      }`}
                    >
                      {k} KEY
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            data-challenge-submit="true"
            disabled={disabled || submitting || Object.keys(assignments).length < chambers.length}
            onClick={handleSubmit}
            className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
          >
            {submitting ? 'Verifying...' : 'Turn Archive Keys'}
          </button>
        </div>
      </div>
    );
  }

  // FINAL_PROTOCOL_RING (Q60) — Cinematic Circular 3-Section Control Interface
  const sections = (cfg.sections as Array<{ id: 'section1' | 'section2' | 'section3'; label: string; description: string }>) || [];
  return (
    <div className="space-y-6">
      <div className="relative bg-[#020408] border border-[#00F0FF]/30 rounded-xl p-6 overflow-hidden">
        {/* Decorative rotating temporal ring behind the 3 inputs */}
        <div className="flex flex-col lg:flex-row items-center gap-6">
          <div className="relative w-52 h-52 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 200 200" className="w-full h-full animate-ring-slow">
              <circle cx="100" cy="100" r="90" fill="none" stroke="#00F0FF" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="10 6" />
              <circle cx="100" cy="100" r="70" fill="none" stroke="#A78BFA" strokeOpacity="0.5" strokeWidth="2.5" strokeDasharray="24 10" />
              <circle cx="100" cy="100" r="48" fill="none" stroke="#00FF9D" strokeOpacity="0.65" strokeWidth="1.5" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-mono text-[#B8C4D4]">PROTOCOL</span>
              <span className="text-2xl font-mono font-bold text-[#35D9FF] tracking-widest mt-1">
                {`${ringParts.section1 || '·'}${ringParts.section2 || '··'}${ringParts.section3 || '·'}`}
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-3">
            {sections.map((sec) => (
              <div key={sec.id} className="bg-[#070A11] border border-[#212B3B] rounded-lg p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-[#35D9FF]">{sec.label}</div>
                    <div className="text-xs text-[#F5F8FC] mt-0.5">{sec.description}</div>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={ringParts[sec.id]}
                    onChange={(e) =>
                      setRingParts((prev) => ({
                        ...prev,
                        [sec.id]: e.target.value.replace(/[^0-9]/g, ''),
                      }))
                    }
                    className="w-24 text-center font-mono text-xl bg-[#020408] border border-[#212B3B] rounded-md py-2 text-[#F5F8FC] focus:outline-none focus:border-[#00F0FF]"
                    placeholder="—"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          data-challenge-submit="true"
          disabled={disabled || submitting || !ringParts.section1 || !ringParts.section2 || !ringParts.section3}
          onClick={handleSubmit}
          className="px-6 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Validating Protocol...' : 'Activate Central Temporal Ring'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. HIDDEN-OBJECT INSPECTION ENGINE (Q01, Q13, Q25, Q37, Q49)
 * ========================================================================== */
export function HiddenObjectEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as {
    containers: Array<{
      id: string;
      label: string;
      subtitle: string;
      compartments: Array<{ id: string; label: string; item: string; collectId?: string }>;
    }>;
  };

  const [openContainerId, setOpenContainerId] = useState<string | null>(null);
  const [openedCompartments, setOpenedCompartments] = useState<string[]>([]);
  const [selectedCollectId, setSelectedCollectId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeContainer = cfg.containers.find((c) => c.id === openContainerId) || null;

  const handleOpenCompartment = (compId: string) => {
    soundEngine.playTone(360, 0.07, 'triangle', 0.08);
    if (!openedCompartments.includes(compId)) {
      setOpenedCompartments((prev) => [...prev, compId]);
    }
  };

  const handleCollect = async (collectId: string) => {
    setSelectedCollectId(collectId);
    setSubmitting(true);
    await onSubmit({ answer: collectId });
    setSubmitting(false);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {cfg.containers.map((c) => {
          const isOpen = openContainerId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                soundEngine.playInteract();
                setOpenContainerId(c.id);
              }}
              className={`p-4 rounded-lg border text-left transition-colors ${
                isOpen
                  ? 'bg-[#00F0FF]/12 border-[#00F0FF] text-[#F5F8FC]'
                  : 'bg-[#020408] border-[#212B3B] text-[#F5F8FC] hover:border-[#B8C4D4]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{c.label}</span>
                <Package className={`w-4 h-4 ${isOpen ? 'text-[#35D9FF]' : 'text-[#B8C4D4]'}`} />
              </div>
              <div className="text-xs text-[#B8C4D4] mt-1">{c.subtitle}</div>
            </button>
          );
        })}
      </div>

      {activeContainer ? (
        <div className="bg-[#020408] border border-[#212B3B] rounded-lg p-4 space-y-3">
          <div className="text-xs font-mono text-[#35D9FF]">
            Inspecting {activeContainer.label} — {activeContainer.subtitle}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeContainer.compartments.map((comp) => {
              const revealed = openedCompartments.includes(comp.id);
              return (
                <div
                  key={comp.id}
                  className="bg-[#070A11] border border-[#212B3B] rounded-md p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#F5F8FC]">{comp.label}</span>
                    {!revealed && (
                      <button
                        type="button"
                        onClick={() => handleOpenCompartment(comp.id)}
                        className="px-3 py-1 text-xs font-medium bg-[#0E131E] hover:bg-[#192233] text-[#F5F8FC] rounded transition-colors"
                      >
                        Open
                      </button>
                    )}
                  </div>
                  {revealed ? (
                    <div className="pt-2 border-t border-[#212B3B] flex items-center justify-between gap-2">
                      <span className="text-xs text-[#F5F8FC]">{comp.item}</span>
                      {comp.collectId && (
                        <button
                          type="button"
                          disabled={disabled || submitting}
                          onClick={() => handleCollect(comp.collectId!)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                            selectedCollectId === comp.collectId
                              ? 'bg-[#00F0FF] text-[#020408]'
                              : 'bg-[#00F0FF]/20 text-[#35D9FF] border border-[#00F0FF]/40 hover:bg-[#35D9FF] hover:text-[#020408]'
                          }`}
                        >
                          Collect
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-[#B8C4D4]">Compartment closed.</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-[#020408] border border-[#212B3B] rounded-lg p-6 text-center text-sm text-[#B8C4D4]">
          Select a station or compartment above to inspect its contents.
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. MAZE & PATHWAY ENGINE (Q10, Q23, Q46, Q55)
 * ========================================================================== */
const PIPE_OPENINGS: Record<string, number[]> = {
  STRAIGHT: [0, 2],
  CORNER: [0, 1],
  TEE: [0, 1, 2],
  CROSS: [0, 1, 2, 3],
  START: [1, 2],
  GOAL: [0, 3],
  BLOCK: [],
};

function PipeTileSvg({ type, rotation, energized }: { type: string; rotation: number; energized: boolean }) {
  if (type === 'BLOCK') {
    return (
      <div className="w-full h-full bg-[#070A11]/90 flex items-center justify-center text-[#0E131E] font-mono text-xs">
        #
      </div>
    );
  }
  const stroke = energized ? "#00F0FF" : "#B8C4D4";
  return (
    <svg
      viewBox="0 0 60 60"
      className="w-full h-full transition-transform duration-150"
      style={{ transform: `rotate(${rotation * 90}deg)` }}
    >
      {type === 'STRAIGHT' && <line x1="30" y1="0" x2="30" y2="60" stroke={stroke} strokeWidth="10" strokeLinecap="butt" />}
      {type === 'CORNER' && <path d="M 30 0 L 30 30 L 60 30" fill="none" stroke={stroke} strokeWidth="10" strokeLinejoin="round" />}
      {type === 'TEE' && (
        <>
          <line x1="30" y1="0" x2="30" y2="60" stroke={stroke} strokeWidth="10" strokeLinecap="butt" />
          <line x1="30" y1="30" x2="60" y2="30" stroke={stroke} strokeWidth="10" strokeLinecap="butt" />
        </>
      )}
      {type === 'CROSS' && (
        <>
          <line x1="30" y1="0" x2="30" y2="60" stroke={stroke} strokeWidth="10" strokeLinecap="butt" />
          <line x1="0" y1="30" x2="60" y2="30" stroke={stroke} strokeWidth="10" strokeLinecap="butt" />
        </>
      )}
      {type === 'START' && (
        <>
          <path d="M 30 60 L 30 30 L 60 30" fill="none" stroke="#00FF9D" strokeWidth="10" strokeLinejoin="round" />
          <circle cx="30" cy="30" r="10" fill="#00FF9D" />
        </>
      )}
      {type === 'GOAL' && (
        <>
          <path d="M 30 0 L 30 30 L 0 30" fill="none" stroke={energized ? '#00FF9D' : '#FFB800'} strokeWidth="10" strokeLinejoin="round" />
          <circle cx="30" cy="30" r="10" fill={energized ? '#00FF9D' : '#FFB800'} />
        </>
      )}
    </svg>
  );
}

const GRID_COLS_CLASS: Record<number, string> = {
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
  6: 'grid-cols-6',
  7: 'grid-cols-7',
  8: 'grid-cols-8',
};

export function MazeEngine({ challenge, onSubmit, disabled }: EngineProps) {
  const cfg = challenge.interactiveConfig as Record<string, unknown>;
  const mode = String(cfg.mode || 'GRID_PATH');

  const grid = (cfg.grid as string[]) || [];
  const startCell = useMemo<[number, number]>(() => {
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c] === 'S') return [r, c];
      }
    }
    return [0, 0];
  }, [grid]);

  const [path, setPath] = useState<Array<[number, number]>>([startCell]);
  const [rotations, setRotations] = useState<number[][]>(
    () => ((cfg.initialRotations as number[][]) || []).map((row) => [...row])
  );
  const [submitting, setSubmitting] = useState(false);

  const baseTiles = useMemo(() => (cfg.baseTiles as string[][]) || [], [cfg.baseTiles]);
  const pipeRows = Number(cfg.rows || baseTiles.length || 4);
  const pipeCols = Number(cfg.cols || baseTiles[0]?.length || 4);
  const pipeStart = useMemo<[number, number]>(
    () => (cfg.start as [number, number]) || [0, 0],
    [cfg.start]
  );

  // Live energized visualization from start cell (unconditional hook call per Rules of Hooks)
  const energizedSet = useMemo(() => {
    if (mode !== 'ROTATING_PIPES' || baseTiles.length === 0) return new Set<string>();
    const dr = [-1, 0, 1, 0];
    const dc = [0, 1, 0, -1];
    const opp = [2, 3, 0, 1];
    const visited = new Set<string>([`${pipeStart[0]},${pipeStart[1]}`]);
    const q: Array<[number, number]> = [pipeStart];
    while (q.length > 0) {
      const [r, c] = q.shift()!;
      const dirs = (PIPE_OPENINGS[baseTiles[r]?.[c]] || []).map((d) => (d + (rotations[r]?.[c] || 0)) % 4);
      for (const d of dirs) {
        const nr = r + dr[d];
        const nc = c + dc[d];
        if (nr < 0 || nr >= pipeRows || nc < 0 || nc >= pipeCols) continue;
        const key = `${nr},${nc}`;
        if (visited.has(key)) continue;
        const nDirs = (PIPE_OPENINGS[baseTiles[nr]?.[nc]] || []).map((nd) => (nd + (rotations[nr]?.[nc] || 0)) % 4);
        if (nDirs.includes(opp[d])) {
          visited.add(key);
          q.push([nr, nc]);
        }
      }
    }
    return visited;
  }, [baseTiles, mode, pipeCols, pipeRows, pipeStart, rotations]);

  if (mode === 'ROTATING_PIPES') {
    const rotateCell = (r: number, c: number) => {
      if (disabled || submitting) return;
      if (baseTiles[r][c] === 'BLOCK' || baseTiles[r][c] === 'START' || baseTiles[r][c] === 'GOAL') return;
      soundEngine.playTone(420, 0.05, 'triangle', 0.08);
      setRotations((prev) =>
        prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? (v + 1) % 4 : v)) : row))
      );
    };

    const pipeColsClass = GRID_COLS_CLASS[pipeCols] || 'grid-cols-4';
    return (
      <div className="space-y-4">
        <div className="text-xs text-[#B8C4D4]">
          Click rotatable pathway tiles to turn them 90° clockwise until power flows continuously from Start (top-left) to Goal (bottom-right).
        </div>
        <div className={`grid ${pipeColsClass} gap-2 max-w-xs mx-auto bg-[#020408] p-3 rounded-lg border border-[#212B3B]`}>
          {baseTiles.map((row, r) =>
            row.map((tileType, c) => {
              const fixed = tileType === 'BLOCK' || tileType === 'START' || tileType === 'GOAL';
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => rotateCell(r, c)}
                  disabled={fixed}
                  className={`aspect-square rounded border overflow-hidden relative ${
                    fixed
                      ? 'border-[#212B3B] cursor-default bg-[#070A11]'
                      : 'border-[#212B3B] hover:border-[#00F0FF] bg-[#070A11] cursor-pointer'
                  }`}
                >
                  <PipeTileSvg
                    type={tileType}
                    rotation={rotations[r]?.[c] || 0}
                    energized={energizedSet.has(`${r},${c}`)}
                  />
                  {!fixed && <RotateCw className="w-3 h-3 text-[#B8C4D4] absolute bottom-1 right-1 pointer-events-none" />}
                </button>
              );
            })
          )}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            data-challenge-submit="true"
            disabled={disabled || submitting}
            onClick={async () => {
              setSubmitting(true);
              await onSubmit({ rotations });
              setSubmitting(false);
            }}
            className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
          >
            {submitting ? 'Verifying...' : 'Engage Conduit Matrix'}
          </button>
        </div>
      </div>
    );
  }

  // Orthogonal GRID_PATH maze (Q10, Q23, Q55)
  const head = path[path.length - 1];
  const handleCellClick = (r: number, c: number) => {
    if (disabled || submitting) return;
    if (grid[r][c] === '#') return;

    // Clicking previous step backtracks
    if (path.length > 1 && path[path.length - 2][0] === r && path[path.length - 2][1] === c) {
      soundEngine.playTone(300, 0.05, 'sine', 0.06);
      setPath((p) => p.slice(0, -1));
      return;
    }

    const dr = Math.abs(r - head[0]);
    const dc = Math.abs(c - head[1]);
    if (dr + dc === 1) {
      soundEngine.playTone(540, 0.05, 'triangle', 0.07);
      setPath((p) => [...p, [r, c]]);
    }
  };

  const stepDir = (dr: number, dc: number) => {
    const nr = head[0] + dr;
    const nc = head[1] + dc;
    if (nr >= 0 && nr < grid.length && nc >= 0 && nc < grid[0].length) {
      handleCellClick(nr, nc);
    }
  };

  const inPath = (r: number, c: number) => path.some(([pr, pc]) => pr === r && pc === c);

  const gridCols = grid[0]?.length || 5;
  const gridColsClass = GRID_COLS_CLASS[gridCols] || 'grid-cols-5';
  const cellSizeClass = gridCols >= 6 ? 'w-10 h-10 sm:w-11 sm:h-11' : 'w-12 h-12';

  return (
    <div className="space-y-4">
      <div className="text-xs text-[#B8C4D4]">
        Click adjacent open cells (or use the directional buttons) to plot an orthogonal route from S to G. Click the previous cell to backtrack.
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
        <div className={`grid ${gridColsClass} gap-1.5 bg-[#020408] p-3 rounded-lg border border-[#212B3B]`}>
          {grid.map((rowStr, r) =>
            rowStr.split('').map((ch, c) => {
              const isHead = head[0] === r && head[1] === c;
              const visited = inPath(r, c);
              const blocked = ch === '#';
              const isAdj = Math.abs(r - head[0]) + Math.abs(c - head[1]) === 1 && !blocked;
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  disabled={blocked}
                  onClick={() => handleCellClick(r, c)}
                  className={`${cellSizeClass} rounded font-mono text-sm font-bold flex items-center justify-center border transition-colors ${
                    blocked
                      ? 'bg-[#070A11] border-[#212B3B] text-[#0E131E] cursor-not-allowed'
                      : isHead
                        ? 'bg-[#00F0FF] border-[#00F0FF] text-[#020408]'
                        : visited
                          ? 'bg-[#00F0FF]/25 border-[#00F0FF]/70 text-[#F5F8FC]'
                          : ch === 'G'
                            ? 'bg-[#00F0FF]/20 border-[#00F0FF] text-[#F5F8FC]'
                            : isAdj
                              ? 'bg-[#070A11] border-[#B8C4D4] text-[#F5F8FC] hover:border-[#00F0FF]'
                              : 'bg-[#070A11] border-[#212B3B] text-[#B8C4D4]'
                  }`}
                >
                  {ch === '.' ? (visited ? '•' : '') : ch}
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button type="button" onClick={() => stepDir(-1, 0)} className="w-11 h-11 rounded bg-[#070A11] border border-[#212B3B] hover:border-[#00F0FF] text-sm font-mono">
            ↑
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={() => stepDir(0, -1)} className="w-11 h-11 rounded bg-[#070A11] border border-[#212B3B] hover:border-[#00F0FF] text-sm font-mono">
              ←
            </button>
            <button type="button" onClick={() => stepDir(1, 0)} className="w-11 h-11 rounded bg-[#070A11] border border-[#212B3B] hover:border-[#00F0FF] text-sm font-mono">
              ↓
            </button>
            <button type="button" onClick={() => stepDir(0, 1)} className="w-11 h-11 rounded bg-[#070A11] border border-[#212B3B] hover:border-[#00F0FF] text-sm font-mono">
              →
            </button>
          </div>
          <button
            type="button"
            onClick={() => setPath([startCell])}
            className="mt-2 px-3 py-1.5 text-xs text-[#F5F8FC] border border-[#212B3B] rounded hover:border-[#B8C4D4] flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Path
          </button>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          data-challenge-submit="true"
          disabled={disabled || submitting}
          onClick={async () => {
            setSubmitting(true);
            await onSubmit({ path });
            setSubmitting(false);
          }}
          className="px-5 py-2.5 text-sm font-semibold bg-[#00F0FF] text-[#020408] rounded-md hover:bg-[#35D9FF] disabled:opacity-40 transition-colors"
        >
          {submitting ? 'Verifying...' : 'Confirm Route'}
        </button>
      </div>
    </div>
  );
}
