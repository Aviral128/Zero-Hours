import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  SkipForward,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore.ts';
import {
  HiddenObjectEngine,
  LockAndKeyEngine,
  MazeEngine,
  WiringEngine,
} from './PhysicalEngines.tsx';
import {
  DetectiveEngine,
  LogicEngine,
  MemoryEngine,
  TechnicalDiagnosisEngine,
} from './CognitiveEngines.tsx';
import {
  MathematicsEngine,
  PhysicsEngine,
  PythonDebugEngine,
  RhythmEngine,
} from './TechnicalEngines.tsx';
import { TemiLiveAvatar } from '../student/TemiLiveAvatar.tsx';
import type { TemiMood } from '../../shared/temiExpressions.ts';
import { TOTAL_CHALLENGES } from '../../shared/types.ts';

export function ChallengeModal() {
  const challenge = useGameStore((s) => s.activeChallenge);
  const completedCount = useGameStore((s) => s.bootstrap?.progress.completedChallenges.length ?? 0);
  const alreadySolved = useGameStore((s) => s.activeChallengeAlreadySolved);
  const outcome = useGameStore((s) => s.activeChallengeOutcome);
  const attempts = useGameStore((s) => s.activeChallengeAttempts);
  const feedback = useGameStore((s) => s.challengeFeedback);
  const closeChallenge = useGameStore((s) => s.closeChallenge);
  const submitChallenge = useGameStore((s) => s.submitChallenge);
  const bypassChallenge = useGameStore((s) => s.bypassChallenge);
  const setJournalOpen = useGameStore((s) => s.setJournalOpen);

  const [confirmBypass, setConfirmBypass] = useState(false);
  const [bypassing, setBypassing] = useState(false);

  useEffect(() => {
    setConfirmBypass(false);
    setBypassing(false);
  }, [challenge?.id]);

  if (!challenge) return null;

  const progressPct = Math.round((completedCount / TOTAL_CHALLENGES) * 100);
  const handleSubmit = (payload: Record<string, unknown>) => submitChallenge(challenge.id, payload);

  const handleConfirmBypass = async () => {
    setBypassing(true);
    await bypassChallenge(challenge.id);
    setBypassing(false);
    setConfirmBypass(false);
  };

  const modalTemiMood: TemiMood =
    feedback?.type === 'SUCCESS' || (alreadySolved && outcome === 'CORRECT')
      ? 'HAPPY'
      : feedback?.type === 'NEUTRAL_REJECT' || feedback?.type === 'BYPASSED' || outcome === 'INCORRECT'
        ? 'ALERT'
        : 'THINKING';

  const renderEngine = () => {
    switch (challenge.category) {
      case 'WIRING':
        return <WiringEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'LOCK_AND_KEY':
        return <LockAndKeyEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'HIDDEN_OBJECT':
        return <HiddenObjectEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'MAZE':
        return <MazeEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'DETECTIVE':
        return <DetectiveEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'TECHNICAL_DIAGNOSIS':
        return <TechnicalDiagnosisEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'LOGIC':
        return <LogicEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'MEMORY':
        return <MemoryEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'RHYTHM':
        return <RhythmEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'PHYSICS':
        return <PhysicsEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'MATHEMATICS':
        return <MathematicsEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'PYTHON_DEBUG':
        return <PythonDebugEngine challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      default:
        return null;
    }
  };

  const borderGlowClass =
    feedback?.type === 'SUCCESS'
      ? 'border-[#00FF9D]/70 shadow-[0_0_56px_rgba(0,255,157,0.22),0_30px_90px_rgba(0,0,0,0.92)]'
      : feedback?.type === 'NEUTRAL_REJECT'
        ? 'border-[#FF2A5F]/75 shadow-[0_0_56px_rgba(255,42,95,0.26),0_30px_90px_rgba(0,0,0,0.92)]'
        : feedback?.type === 'BYPASSED'
          ? 'border-[#FFB800]/75 shadow-[0_0_48px_rgba(255,184,0,0.22),0_30px_90px_rgba(0,0,0,0.92)]'
          : 'border-white/[0.12] shadow-[0_32px_96px_rgba(0,0,0,0.92)]';

  const topHairlineGradient =
    feedback?.type === 'SUCCESS'
      ? 'from-transparent via-[#00FF9D]/80 to-transparent'
      : feedback?.type === 'NEUTRAL_REJECT'
        ? 'from-transparent via-[#FF2A5F]/85 to-transparent'
        : feedback?.type === 'BYPASSED'
          ? 'from-transparent via-[#FFB800]/80 to-transparent'
          : 'from-transparent via-[#00F0FF]/55 to-transparent';

  return (
    <div
      className="fixed inset-0 z-40 bg-[#020408]/86 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${challenge.id} ${challenge.title}`}
    >
      <div
        className={`relative w-full max-w-4xl max-h-[93vh] chrono-glass rounded-2xl modal-pop-in flex flex-col overflow-hidden transition-all duration-300 ${borderGlowClass}`}
      >
        {/* Top Specular Hairline */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r z-20 ${topHairlineGradient}`}
        />

        {/* Top Real-Time 100-Question Progress Track */}
        <div className="h-1 w-full bg-white/[0.06] shrink-0">
          <div
            className="h-full bg-gradient-to-r from-[#00F0FF] via-[#38F8D8] to-[#00FF9D] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Frosted Obsidian Terminal Header with Live Expressive TEMI */}
        <div className="px-6 py-4 border-b border-white/[0.08] bg-[#03050A]/90 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <TemiLiveAvatar mood={modalTemiMood} size="sm" speaking={Boolean(feedback)} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#9FB0C8]">
                <span className="font-mono font-bold text-[#00F0FF]">{challenge.id}</span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="font-semibold text-[#D6E2F0]">Chapter {challenge.chapterNumber}</span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="font-mono text-xs text-[#00FF9D] tabular-nums">
                  {completedCount}/{TOTAL_CHALLENGES} Done
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="truncate">
                  Obstacle {challenge.obstacleNumber}: {challenge.obstacleTitle}
                </span>
                {challenge.category === 'PYTHON_DEBUG' && (
                  <>
                    <span className="text-white/25" aria-hidden="true">·</span>
                    <span className="font-mono font-bold text-[#C4B5FD] inline-flex items-center gap-1">
                      <Terminal className="w-3.5 h-3.5" /> PYTHON
                    </span>
                  </>
                )}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#FFFFFF] mt-0.5 truncate tracking-tight">
                {challenge.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setJournalOpen(true)}
              className="chrono-btn-ghost px-3.5 py-2 text-sm font-semibold rounded-xl flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4 text-[#00F0FF]" />
              <span>Journal</span>
            </button>
            <button
              type="button"
              onClick={closeChallenge}
              className="p-2 rounded-xl text-[#9FB0C8] hover:text-[#FFFFFF] hover:bg-white/[0.06] border border-transparent hover:border-white/[0.1] transition-colors shrink-0"
              aria-label="Close station interface"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7 overflow-y-auto space-y-5">
          {/* Instructions */}
          <p className="text-base sm:text-[17px] leading-relaxed text-[#F2F7FD] font-medium">
            {challenge.instructions}
          </p>

          {/* Reference Evidence Assets */}
          {challenge.evidenceAssets.length > 0 && (
            <div className="space-y-3">
              {challenge.evidenceAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="chrono-glass-well rounded-xl overflow-hidden"
                >
                  <div className="px-4 sm:px-5 py-2.5 border-b border-white/[0.07] bg-white/[0.02] flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] font-bold text-[#00F0FF]">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{asset.title}</span>
                  </div>
                  <pre className="p-4 sm:p-5 text-sm sm:text-[15px] text-[#E6EEF8] whitespace-pre-wrap font-mono leading-relaxed">
                    {asset.content}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`rounded-xl px-5 py-3.5 border flex items-center gap-3 text-sm sm:text-base font-semibold backdrop-blur-sm ${
                feedback.type === 'SUCCESS'
                  ? 'bg-[#00FF9D]/[0.1] border-[#00FF9D]/55 text-[#E8FFF6]'
                  : feedback.type === 'BYPASSED'
                    ? 'bg-[#FFB800]/[0.12] border-[#FFB800]/55 text-[#FEF3C7]'
                    : 'bg-[#FF2A5F]/[0.12] border-[#FF2A5F]/60 text-[#FFE4EC]'
              }`}
              role="status"
            >
              {feedback.type === 'SUCCESS' ? (
                <CheckCircle2 className="w-5 h-5 text-[#00FF9D] shrink-0" />
              ) : feedback.type === 'BYPASSED' ? (
                <AlertTriangle className="w-5 h-5 text-[#FFB800] shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-[#FF5C85] shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Resolved Status Banner */}
          {alreadySolved && !feedback && (
            <div
              className={`rounded-xl px-5 py-3.5 border text-sm sm:text-base font-semibold flex items-center gap-3 ${
                outcome === 'INCORRECT'
                  ? 'bg-[#FFB800]/[0.1] border-[#FFB800]/45 text-[#FEF3C7]'
                  : 'bg-[#00FF9D]/[0.09] border-[#00FF9D]/45 text-[#E8FFF6]'
              }`}
            >
              {outcome === 'INCORRECT' ? (
                <>
                  <XCircle className="w-5 h-5 text-[#FFB800] shrink-0" />
                  <span>This station was logged as Incorrect and bypassed so you can continue the mission.</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5 text-[#00FF9D] shrink-0" />
                  <span>This station was verified Correct and restored.</span>
                </>
              )}
            </div>
          )}

          {/* Routed Reusable Engine */}
          <div>{renderEngine()}</div>

          {/* Allow finishing with some wrong answers: after >= 1 attempt, operator may log Incorrect & Continue */}
          {!alreadySolved && attempts > 0 && (
            <div className="pt-5 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-[#B8C6D8] tabular-nums">
                Wrong attempts on this station:{' '}
                <span className="font-mono text-[#FF5C85] font-bold">{attempts}</span>
                <span className="mx-2 text-white/25">·</span>
                <span>Keep trying or log as Incorrect to unlock progression.</span>
              </div>

              {!confirmBypass ? (
                <button
                  type="button"
                  onClick={() => setConfirmBypass(true)}
                  className="px-4 py-2.5 rounded-xl bg-[#FFB800]/[0.08] border border-[#FFB800]/45 text-[#FDE68A] hover:bg-[#FFB800]/[0.16] hover:border-[#FFB800]/80 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all"
                >
                  <SkipForward className="w-4 h-4" />
                  <span>Mark Incorrect &amp; Continue</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={bypassing}
                    onClick={handleConfirmBypass}
                    className="px-4 py-2.5 rounded-xl bg-[#FFB800] text-[#05080F] hover:bg-[#FFC933] text-sm font-bold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                  >
                    {bypassing ? 'Logging...' : 'Confirm Incorrect & Unlock'}
                  </button>
                  <button
                    type="button"
                    disabled={bypassing}
                    onClick={() => setConfirmBypass(false)}
                    className="chrono-btn-ghost px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
