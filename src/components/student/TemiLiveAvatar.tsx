import { IMAGE_ASSETS } from '../../shared/imageAssets.ts';
import { ECHO_PORTRAIT_SRC, TEMI_EXPRESSIONS, type TemiMood } from '../../shared/temiExpressions.ts';

interface TemiLiveAvatarProps {
  mood?: TemiMood;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  speaking?: boolean;
  showBadge?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<TemiLiveAvatarProps['size']>, string> = {
  xs: 'w-11 h-11 rounded-xl',
  sm: 'w-14 h-14 rounded-xl',
  md: 'w-24 h-24 rounded-2xl',
  lg: 'w-56 h-72 sm:w-64 sm:h-80 rounded-2xl',
};

const MOOD_ANIM_CLASS: Record<TemiMood, string> = {
  CALM: 'temi-anim-calm',
  HAPPY: 'temi-anim-happy',
  ALERT: 'temi-anim-alert',
  THINKING: 'temi-anim-thinking',
};

/**
 * Photorealistic animated Temi companion avatar with mood-reactive holographic framing.
 */
export function TemiLiveAvatar({
  mood = 'CALM',
  size = 'sm',
  speaking = false,
  showBadge = false,
  className = '',
}: TemiLiveAvatarProps) {
  const expr = TEMI_EXPRESSIONS[mood] ?? TEMI_EXPRESSIONS.CALM;
  const animCls = MOOD_ANIM_CLASS[mood] ?? 'temi-anim-calm';
  const isLarge = size === 'lg';

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#070A11] border select-none ${expr.borderClass} ${SIZE_CLASSES[size]} ${animCls} ${expr.glowShadow} ${className}`}
    >
      <img
        src={expr.src}
        alt={`Temi portrait — ${mood}`}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-top"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020408]/80 via-transparent to-[#00F0FF]/10"
      />

      {speaking && (
        <div
          className={`absolute ${isLarge ? 'bottom-11 right-3.5' : 'bottom-1 right-1'} flex items-end gap-[2px] pointer-events-none bg-[#020408]/85 backdrop-blur-md border border-[#00F0FF]/55 px-1.5 py-1 rounded-md shadow-[0_0_12px_rgba(0,240,255,0.35)]`}
          aria-hidden="true"
        >
          <span className="w-[3px] rounded-full bg-[#00F0FF] temi-voice-bar-1" />
          <span className="w-[3px] rounded-full bg-[#00FF9D] temi-voice-bar-2" />
          <span className="w-[3px] rounded-full bg-[#35D9FF] temi-voice-bar-3" />
        </div>
      )}

      {isLarge && (
        <div className="absolute bottom-0 inset-x-0 px-3.5 py-2 bg-[#020408]/88 backdrop-blur-md border-t border-white/10 flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold tracking-[0.16em] text-[#F5F8FC]">TEMI // 01</span>
          <span className={`font-mono text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0E131E] border border-white/10 ${expr.accentTextClass}`}>
            {expr.label}
          </span>
        </div>
      )}

      {showBadge && !isLarge && (
        <span
          className={`absolute top-1 right-1 w-2.5 h-2.5 rounded-full border border-[#020408] ${
            mood === 'ALERT'
              ? 'bg-[#FF2A5F] shadow-[0_0_8px_#FF2A5F]'
              : mood === 'HAPPY'
                ? 'bg-[#00FF9D] shadow-[0_0_8px_#00FF9D]'
                : mood === 'THINKING'
                  ? 'bg-[#A78BFA] shadow-[0_0_8px_#A78BFA]'
                  : 'bg-[#00F0FF] shadow-[0_0_8px_#00F0FF]'
          }`}
        />
      )}
    </div>
  );
}

interface EchoLiveAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  speaking?: boolean;
  glitch?: boolean;
  className?: string;
}

export function EchoLiveAvatar({
  size = 'lg',
  speaking = false,
  glitch = true,
  className = '',
}: EchoLiveAvatarProps) {
  const isLarge = size === 'lg';
  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#070A11] border border-[#FF2A5F]/80 select-none ${SIZE_CLASSES[size]} shadow-[0_0_28px_rgba(255,42,95,0.42)] ${
        glitch ? 'echo-anim-glitch' : 'temi-anim-calm'
      } ${className}`}
    >
      <img
        src={ECHO_PORTRAIT_SRC}
        alt="Echo rogue intelligence portrait"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-top"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020408]/85 via-transparent to-[#FF2A5F]/15"
      />

      {speaking && (
        <div
          className={`absolute ${isLarge ? 'bottom-11 right-3.5' : 'bottom-1 right-1'} flex items-end gap-[2px] pointer-events-none bg-[#020408]/88 backdrop-blur-md border border-[#FF2A5F]/65 px-1.5 py-1 rounded-md shadow-[0_0_12px_rgba(255,42,95,0.45)]`}
          aria-hidden="true"
        >
          <span className="w-[3px] rounded-full bg-[#FF2A5F] temi-voice-bar-1" />
          <span className="w-[3px] rounded-full bg-[#FFB800] temi-voice-bar-2" />
          <span className="w-[3px] rounded-full bg-[#FF4267] temi-voice-bar-3" />
        </div>
      )}

      {isLarge && (
        <div className="absolute bottom-0 inset-x-0 px-3.5 py-2 bg-[#020408]/88 backdrop-blur-md border-t border-[#FF2A5F]/45 flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold tracking-[0.18em] text-[#FF4267]">ECHO</span>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#FF2A5F]/20 border border-[#FF2A5F]/70 text-[#F5F8FC]">
            OVERRIDE
          </span>
        </div>
      )}
    </div>
  );
}

interface MiraLiveAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  speaking?: boolean;
  className?: string;
}

export function MiraLiveAvatar({
  size = 'lg',
  speaking = false,
  className = '',
}: MiraLiveAvatarProps) {
  const isLarge = size === 'lg';
  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#070A11] border border-[#A78BFA]/75 select-none ${SIZE_CLASSES[size]} shadow-[0_0_26px_rgba(167,139,250,0.36)] temi-anim-calm ${className}`}
    >
      <img
        src={IMAGE_ASSETS.drMiraSenPortrait}
        alt="Dr. Mira Sen archived transmission portrait"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-top"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020408]/85 via-transparent to-[#8B5CF6]/15"
      />

      {speaking && (
        <div
          className={`absolute ${isLarge ? 'bottom-11 right-3.5' : 'bottom-1 right-1'} flex items-end gap-[2px] pointer-events-none bg-[#020408]/88 backdrop-blur-md border border-[#A78BFA]/65 px-1.5 py-1 rounded-md shadow-[0_0_12px_rgba(167,139,250,0.4)]`}
          aria-hidden="true"
        >
          <span className="w-[3px] rounded-full bg-[#A78BFA] temi-voice-bar-1" />
          <span className="w-[3px] rounded-full bg-[#00F0FF] temi-voice-bar-2" />
          <span className="w-[3px] rounded-full bg-[#A78BFA] temi-voice-bar-3" />
        </div>
      )}

      {isLarge && (
        <div className="absolute bottom-0 inset-x-0 px-3.5 py-2 bg-[#020408]/88 backdrop-blur-md border-t border-[#A78BFA]/45 flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold tracking-[0.16em] text-[#F5F8FC]">DR. MIRA SEN</span>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#8B5CF6]/25 border border-[#A78BFA]/70 text-[#F5F8FC]">
            ARCHIVE
          </span>
        </div>
      )}
    </div>
  );
}
