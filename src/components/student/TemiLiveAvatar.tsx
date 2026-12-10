import { useEffect, useState } from 'react';
import { ECHO_PORTRAIT_SRC, TEMI_EXPRESSIONS, type TemiMood } from '../../shared/temiExpressions.ts';

interface TemiLiveAvatarProps {
  mood: TemiMood;
  size?: 'sm' | 'md' | 'lg';
  speaking?: boolean;
  showExpressionBar?: boolean;
}

/**
 * Photorealistic TEMI character portrait with mood-reactive crossfade,
 * tactical obsidian framing, and minimal real-time optical voice equalizer.
 */
export function TemiLiveAvatar({
  mood,
  size = 'md',
  speaking = false,
  showExpressionBar = true,
}: TemiLiveAvatarProps) {
  const visual = TEMI_EXPRESSIONS[mood];
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [visual.src]);

  const sizeClass =
    size === 'sm'
      ? 'w-12 h-14 rounded-lg'
      : size === 'lg'
        ? 'w-56 h-72 sm:w-64 sm:h-80 rounded-2xl'
        : 'w-[4.75rem] h-[5.75rem] rounded-xl';

  const moodAnimClass =
    mood === 'HAPPY'
      ? 'temi-anim-happy'
      : mood === 'ALERT'
        ? 'temi-anim-alert'
        : mood === 'THINKING'
          ? 'temi-anim-thinking'
          : 'temi-anim-calm';

  const accentHex =
    mood === 'HAPPY'
      ? '#00FF9D'
      : mood === 'ALERT'
        ? '#FF2A5F'
        : mood === 'THINKING'
          ? '#C4B5FD'
          : '#00F0FF';

  const moodShort =
    mood === 'HAPPY'
      ? 'HAPPY'
      : mood === 'ALERT'
        ? 'ALERT'
        : mood === 'THINKING'
          ? 'SCAN'
          : 'CALM';

  return (
    <div
      className={`relative ${sizeClass} overflow-hidden border ${visual.borderClass} ${visual.glowShadow} bg-[#040508] shrink-0 transition-all duration-300 ${moodAnimClass}`}
    >
      {/* Photorealistic TEMI Portrait */}
      {!imgFailed ? (
        <img
          key={mood}
          src={visual.src}
          alt={`TEMI ${mood.toLowerCase()} realistic portrait`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top transition-transform duration-500 scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#0C121D] to-[#030508] font-mono text-xs font-bold text-[#00F0FF]">
          TEMI
        </div>
      )}

      {/* Measured cinematic bottom scrim for contrast */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.08) 58%, rgba(0,0,0,0.88) 100%)',
        }}
      />

      {/* Precision Corner Reticles */}
      <span className="pointer-events-none absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t border-l" style={{ borderColor: accentHex }} />
      <span className="pointer-events-none absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t border-r" style={{ borderColor: accentHex }} />

      {/* Subtle inner rim reflection */}
      <div
        className="absolute inset-0 pointer-events-none opacity-35"
        style={{
          boxShadow: `inset 0 0 18px ${accentHex}`,
        }}
      />

      {/* Sleek Pitch-Black Voice & Mood Bar */}
      {showExpressionBar && (
        <div className="absolute inset-x-1 bottom-1 rounded-md bg-[#000000]/85 border border-[#1E2532] px-1.5 py-1 flex items-center justify-between gap-1.5 backdrop-blur-md">
          <span
            className={`font-mono font-bold tracking-[0.14em] leading-none ${
              size === 'lg' ? 'text-[11px]' : 'text-[9px]'
            }`}
            style={{ color: accentHex }}
          >
            {moodShort}
          </span>

          <div className="flex items-end gap-[2px] h-3 flex-1 justify-end pr-0.5" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((idx) => (
              <span
                key={idx}
                className={`w-[2px] rounded-full transition-all ${speaking ? 'temi-wave-bar' : ''}`}
                style={{
                  backgroundColor: accentHex,
                  height: speaking ? '100%' : `${34 + ((idx * 21) % 50)}%`,
                  animationDelay: `${idx * 95}ms`,
                  opacity: speaking ? 0.96 : 0.58,
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface EchoLiveAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  speaking?: boolean;
  glitch?: boolean;
}

/**
 * Photorealistic ECHO character portrait for Main Menu, Cutscenes, and HUD Intercepts.
 * (ECHO's physical in-world walking model remains removed inside the playable Phaser facility.)
 */
export function EchoLiveAvatar({ size = 'md', speaking = false, glitch = false }: EchoLiveAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'w-12 h-14 rounded-lg'
      : size === 'lg'
        ? 'w-56 h-72 sm:w-64 sm:h-80 rounded-2xl'
        : 'w-[4.5rem] h-[5.5rem] rounded-xl';

  const barCount = size === 'lg' ? 7 : 5;

  return (
    <div
      className={`relative ${sizeClass} overflow-hidden border border-[#FF2A5F]/85 shadow-[0_0_32px_rgba(255,42,95,0.32)] bg-[#070204] shrink-0 ${
        glitch ? 'echo-anim-glitch' : ''
      }`}
    >
      {/* Photorealistic ECHO Portrait */}
      {!imgFailed ? (
        <img
          src={ECHO_PORTRAIT_SRC}
          alt="ECHO realistic rogue android portrait"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#1A050B] to-[#050103] font-mono text-xs font-bold text-[#FF2A5F]">
          ECHO
        </div>
      )}

      {/* High-contrast stealth bottom scrim */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.06) 0%, rgba(12,0,4,0.16) 56%, rgba(0,0,0,0.92) 100%)',
        }}
      />

      {/* Precision Crimson Corner Reticles */}
      <span className="pointer-events-none absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t border-l border-[#FF2A5F]" />
      <span className="pointer-events-none absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t border-r border-[#FF2A5F]" />

      {/* Crimson inner rim sheen */}
      <div
        className="absolute inset-0 pointer-events-none opacity-45"
        style={{
          boxShadow: 'inset 0 0 20px #FF2A5F',
        }}
      />

      {/* Bottom Signal Equalizer Bar */}
      <div className="absolute inset-x-1 bottom-1 rounded-md bg-[#000000]/88 border border-[#3B1520] px-1.5 py-1 flex items-center justify-between gap-1.5 backdrop-blur-md">
        <span
          className={`font-mono font-bold tracking-[0.14em] text-[#FF4D79] leading-none ${
            size === 'lg' ? 'text-[11px]' : 'text-[9px]'
          }`}
        >
          ECHO
        </span>
        <div className="flex items-end gap-[2px] h-3 flex-1 justify-end pr-0.5" aria-hidden="true">
          {Array.from({ length: barCount }).map((_, idx) => (
            <span
              key={idx}
              className={`w-[2px] rounded-full bg-gradient-to-t from-[#FF2A5F] to-[#FF94AE] ${
                speaking ? 'temi-wave-bar' : ''
              }`}
              style={{
                height: speaking ? '100%' : `${35 + ((idx * 23) % 52)}%`,
                animationDelay: `${idx * 85}ms`,
                opacity: speaking ? 0.96 : 0.65,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
