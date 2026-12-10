import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Flame,
  SkipForward,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore.ts';
import { condenseChallengePrompt } from '../../shared/promptFormatter.ts';
import { isSingleAttemptChoiceChallenge } from '../../shared/challengeRules.ts';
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
  const bootstrap = useGameStore((s) => s.bootstrap);
  const completedCount = bootstrap?.progress.completedChallenges.length ?? 0;
  const totalChallenges = bootstrap?.totalChallenges ?? TOTAL_CHALLENGES;
  const isMockMode = bootstrap?.mode === 'MOCK';
  const alreadySolved = useGameStore((s) => s.activeChallengeAlreadySolved);
  const outcome = useGameStore((s) => s.activeChallengeOutcome);
  const attempts = useGameStore((s) => s.activeChallengeAttempts);
  const feedback = useGameStore((s) => s.challengeFeedback);
  const currentStreak = useGameStore((s) => s.currentStreak);
  const overdriveActive = useGameStore((s) => s.overdriveActive);
  const closeChallenge = useGameStore((s) => s.closeChallenge);
  const submitChallenge = useGameStore((s) => s.submitChallenge);
  const bypassChallenge = useGameStore((s) => s.bypassChallenge);
  const setJournalOpen = useGameStore((s) => s.setJournalOpen);

  const [confirmBypass, setConfirmBypass] = useState(false);
  const [bypassing, setBypassing] = useState(false);
  const modalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setConfirmBypass(false);
    setBypassing(false);
  }, [challenge?.id]);

  // Enter key submits the active challenge answer cleanly across all 12 puzzle engines.
  useEffect(() => {
    if (!challenge || alreadySolved) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.isComposing) return;
      const root = modalRef.current;
      if (!root) return;

      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-modal-chrome="true"]')) {
        return;
      }

      // Inside multiline Python code textarea, keep plain Enter for newlines and submit on Ctrl/Cmd+Enter.
      if (target && target.tagName === 'TEXTAREA') {
        if (!e.ctrlKey && !e.metaKey) return;
      }

      const submitBtn = root.querySelector<HTMLButtonElement>('button[data-challenge-submit="true"]:not([disabled])');
      if (!submitBtn) return;

      e.preventDefault();
      submitBtn.click();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [challenge, alreadySolved]);

  if (!challenge) return null;

  const progressPct = Math.round((completedCount / Math.max(1, totalChallenges)) * 100);
  const crispPrompt = condenseChallengePrompt(challenge.instructions);
  const isSingleAttempt = isSingleAttemptChoiceChallenge(challenge);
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
        return <WiringEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'LOCK_AND_KEY':
        return <LockAndKeyEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'HIDDEN_OBJECT':
        return <HiddenObjectEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'MAZE':
        return <MazeEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'DETECTIVE':
        return <DetectiveEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'TECHNICAL_DIAGNOSIS':
        return <TechnicalDiagnosisEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'LOGIC':
        return <LogicEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'MEMORY':
        return <MemoryEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'RHYTHM':
        return <RhythmEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'PHYSICS':
        return <PhysicsEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'MATHEMATICS':
        return <MathematicsEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
      case 'PYTHON_DEBUG':
        return <PythonDebugEngine key={challenge.id} challenge={challenge} onSubmit={handleSubmit} disabled={alreadySolved} />;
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

  const reticleColor =
    feedback?.type === 'SUCCESS'
      ? 'border-[#00FF9D]/90'
      : feedback?.type === 'NEUTRAL_REJECT'
        ? 'border-[#FF2A5F]/90'
        : feedback?.type === 'BYPASSED' || isMockMode
          ? 'border-[#FCD34D]/85'
          : 'border-[#00F0FF]/85';

  return (
    <div
      className="fixed inset-0 z-40 bg-[#020408]/86 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${challenge.id} ${challenge.title}`}
    >
      <div
        ref={modalRef}
        className={`relative w-full max-w-4xl max-h-[93vh] chrono-glass rounded-2xl modal-pop-in flex flex-col overflow-hidden transition-all duration-300 ${borderGlowClass} ${
          feedback?.type === 'NEUTRAL_REJECT' ? 'kinetic-glitch-hit' : ''
        }`}
      >
        {/* State-Reactive Pragmata Corner Reticles */}
        <span aria-hidden="true" className={`pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 z-30 transition-colors ${reticleColor}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 z-30 transition-colors ${reticleColor}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 z-30 opacity-70 transition-colors ${reticleColor}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 z-30 opacity-70 transition-colors ${reticleColor}`} />

        {/* Animated Pragmata Horizontal Laser Scanline */}
        <div aria-hidden="true" className={`pragmata-scan-line z-20 ${isMockMode ? 'pragmata-scan-line-amber' : ''}`} />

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
        <div
          data-modal-chrome="true"
          className="px-6 py-4 border-b border-white/[0.08] bg-[#03050A]/90 flex items-center justify-between gap-4 shrink-0"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <TemiLiveAvatar mood={modalTemiMood} size="sm" speaking={Boolean(feedback)} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#9FB0C8]">
                <span className={`font-mono font-bold ${isMockMode ? 'text-[#FCD34D]' : 'text-[#00F0FF]'}`}>
                  {challenge.id}
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className={`font-semibold ${isMockMode ? 'text-[#FDE68A]' : 'text-[#D6E2F0]'}`}>
                  {isMockMode ? 'Mock Arena' : `Chapter ${challenge.chapterNumber}`}
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="font-mono text-xs text-[#00FF9D] tabular-nums">
                  {completedCount}/{totalChallenges} Done
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="truncate">
                  {isMockMode ? challenge.obstacleTitle : `Obstacle ${challenge.obstacleNumber}: ${challenge.obstacleTitle}`}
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
            {currentStreak >= 2 && (
              <div
                className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-xs font-extrabold tracking-wider whitespace-nowrap shrink-0 ${
                  overdriveActive
                    ? 'bg-[#FFB800]/16 border-[#FFB800]/75 text-[#FFD166] shadow-[0_0_20px_rgba(255,184,0,0.3)]'
                    : 'bg-[#00FF9D]/14 border-[#00FF9D]/65 text-[#6EFFC5]'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>{overdriveActive ? `OVERDRIVE ×${currentStreak}` : `STREAK ×${currentStreak}`}</span>
              </div>
            )}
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
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {/* Crisp Scannable Question Directive (Story lives exclusively in cutscenes) */}
          <p className="text-base sm:text-[17px] leading-snug text-[#F5F9FF] font-semibold">
            {crispPrompt}
          </p>

          {/* Single-Attempt Anti-Guessing Notice for Option-Based Stations */}
          {!alreadySolved && isSingleAttempt && (
            <div className="rounded-xl px-4 py-2.5 border border-[#FFB800]/45 bg-[#FFB800]/[0.09] flex items-center gap-2.5 text-xs sm:text-sm text-[#FDE68A]">
              <AlertTriangle className="w-4 h-4 text-[#FFB800] shrink-0" />
              <span>
                <strong className="font-mono uppercase tracking-wider text-[#FFD166]">Single Attempt Only:</strong>{' '}
                Review all clues carefully before submitting — a wrong selection immediately locks this station as Incorrect.
              </span>
            </div>
          )}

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
              <span className="flex-1">{feedback.message}</span>
              {feedback.type === 'SUCCESS' && currentStreak >= 2 && (
                <span className="font-mono text-xs font-extrabold tracking-wider text-[#FFD166] whitespace-nowrap shrink-0 inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  {overdriveActive ? `OVERDRIVE ×${currentStreak}` : `STREAK ×${currentStreak}`}
                </span>
              )}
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
            <div
              data-modal-chrome="true"
              className="pt-5 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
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
