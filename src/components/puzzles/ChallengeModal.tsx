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
      ? 'border-[#00FF9D] shadow-[0_0_52px_rgba(0,255,157,0.22)]'
      : feedback?.type === 'NEUTRAL_REJECT'
        ? 'border-[#FF2A5F] shadow-[0_0_52px_rgba(255,42,95,0.28)]'
        : feedback?.type === 'BYPASSED'
          ? 'border-[#FFB800] shadow-[0_0_46px_rgba(255,184,0,0.24)]'
          : 'border-[#252D3D] shadow-[0_30px_90px_rgba(0,0,0,0.95)]';

  return (
    <div
      className="fixed inset-0 z-40 bg-[#000000]/90 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${challenge.id} ${challenge.title}`}
    >
      <div
        className={`w-full max-w-4xl max-h-[93vh] bg-[#06070A] border rounded-xl flex flex-col overflow-hidden transition-all duration-300 ${borderGlowClass}`}
      >
        {/* Top Real-Time 100-Question Progress Hairline */}
        <div className="h-1 w-full bg-[#12161F]">
          <div
            className="h-full bg-gradient-to-r from-[#00F0FF] to-[#00FF9D] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Sleek Pitch-Black Header with Live Expressive TEMI */}
        <div className="px-6 py-4 border-b border-[#1E2430] bg-[#000000] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <TemiLiveAvatar mood={modalTemiMood} size="sm" speaking={Boolean(feedback)} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#A6B3C6]">
                <span className="font-mono font-bold text-[#00F0FF]">{challenge.id}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold">Chapter {challenge.chapterNumber}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-xs text-[#00FF9D] tabular-nums">
                  {completedCount}/{TOTAL_CHALLENGES} Done
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">
                  Obstacle {challenge.obstacleNumber}: {challenge.obstacleTitle}
                </span>
                {challenge.category === 'PYTHON_DEBUG' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-bold text-[#C4B5FD] inline-flex items-center gap-1">
                      <Terminal className="w-3.5 h-3.5" /> PYTHON
                    </span>
                  </>
                )}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#FFFFFF] mt-0.5 truncate">
                {challenge.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setJournalOpen(true)}
              className="px-4 py-2 text-sm font-semibold text-[#FFFFFF] bg-[#0A0C10] border border-[#252D3D] hover:border-[#00F0FF] rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[#00F0FF]" />
              <span>Journal</span>
            </button>
            <button
              type="button"
              onClick={closeChallenge}
              className="p-2 rounded-lg text-[#B8C4D4] hover:text-[#FFFFFF] hover:bg-[#121620] transition-colors"
              aria-label="Close station interface"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-7 overflow-y-auto space-y-5">
          {/* Instructions */}
          <p className="text-base sm:text-lg leading-relaxed text-[#F5F8FC] font-medium">
            {challenge.instructions}
          </p>

          {/* Reference Evidence Assets */}
          {challenge.evidenceAssets.length > 0 && (
            <div className="space-y-3">
              {challenge.evidenceAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="bg-[#000000] border border-[#222936] rounded-xl p-4 sm:p-5 space-y-2"
                >
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#00F0FF]">
                    <FileText className="w-4 h-4" />
                    <span>{asset.title}</span>
                  </div>
                  <pre className="text-sm sm:text-base text-[#E6EEF8] whitespace-pre-wrap font-mono leading-relaxed">
                    {asset.content}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`rounded-xl px-5 py-3.5 border-2 flex items-center gap-3 text-base font-semibold ${
                feedback.type === 'SUCCESS'
                  ? 'bg-[#3CE0FF]/16 border-[#3CE0FF] text-[#FFFFFF]'
                  : feedback.type === 'BYPASSED'
                    ? 'bg-[#FBBF24]/16 border-[#FBBF24] text-[#FEF3C7]'
                    : 'bg-[#FF4D73]/18 border-[#FF4D73] text-[#FFF0F4]'
              }`}
              role="status"
            >
              {feedback.type === 'SUCCESS' ? (
                <CheckCircle2 className="w-5 h-5 text-[#3CE0FF] shrink-0" />
              ) : feedback.type === 'BYPASSED' ? (
                <AlertTriangle className="w-5 h-5 text-[#FBBF24] shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-[#FF6B8A] shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Resolved Status Banner */}
          {alreadySolved && !feedback && (
            <div
              className={`rounded-xl px-5 py-3.5 border-2 text-base font-semibold flex items-center gap-3 ${
                outcome === 'INCORRECT'
                  ? 'bg-[#FBBF24]/14 border-[#FBBF24]/70 text-[#FEF3C7]'
                  : 'bg-[#3CE0FF]/14 border-[#3CE0FF]/70 text-[#FFFFFF]'
              }`}
            >
              {outcome === 'INCORRECT' ? (
                <>
                  <XCircle className="w-5 h-5 text-[#FBBF24] shrink-0" />
                  <span>This station was logged as Incorrect and bypassed so you can continue the mission.</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5 text-[#3CE0FF] shrink-0" />
                  <span>This station was verified Correct and restored.</span>
                </>
              )}
            </div>
          )}

          {/* Routed Reusable Engine */}
          <div>{renderEngine()}</div>

          {/* Allow finishing with some wrong answers: after >= 1 attempt, operator may log Incorrect & Continue */}
          {!alreadySolved && attempts > 0 && (
            <div className="pt-5 border-t border-[#24395C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-[#D0DFF2] tabular-nums">
                Wrong attempts on this station:{' '}
                <span className="font-mono text-[#FF6B8A] font-bold">{attempts}</span>
                <span className="mx-2 text-[#5B759C]">·</span>
                <span>You can keep trying or log as Incorrect to unlock progression.</span>
              </div>

              {!confirmBypass ? (
                <button
                  type="button"
                  onClick={() => setConfirmBypass(true)}
                  className="px-4 py-2.5 rounded-xl bg-[#060C1A] border-2 border-[#FBBF24]/75 text-[#FDE68A] hover:bg-[#FBBF24]/15 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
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
                    className="px-4 py-2.5 rounded-xl bg-[#FBBF24] text-[#050914] hover:bg-[#FCD34D] text-sm font-bold whitespace-nowrap disabled:opacity-50"
                  >
                    {bypassing ? 'Logging...' : 'Confirm Incorrect & Unlock'}
                  </button>
                  <button
                    type="button"
                    disabled={bypassing}
                    onClick={() => setConfirmBypass(false)}
                    className="px-4 py-2.5 rounded-xl bg-[#060C1A] border-2 border-[#2C446B] text-[#F4F9FF] hover:border-[#FFFFFF] text-sm font-semibold whitespace-nowrap"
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
