interface ChronosphereLogoProps {
  className?: string;
  glowIntensity?: 'hero' | 'standard' | 'compact';
}

const LOGO_SRC = '/assets/aistudio/chronosphere-logo_d1f2b608.webp';

/**
 * Renders the official Chronosphere WebP logo with dual-band dark-UI illumination:
 * - Upper band (0%..76%): "CHR∞SPHERE" metallic blue/violet wordmark with cyan bloom
 * - Lower band (76%..100%): "— AHEAD OF TIME —" dark-ink tagline inverted to luminous crisp white-cyan
 */
export function ChronosphereLogo({
  className = 'w-full max-w-[540px]',
  glowIntensity = 'standard',
}: ChronosphereLogoProps) {
  const topFilter =
    glowIntensity === 'hero'
      ? 'brightness-[1.35] contrast-115 saturate-125 drop-shadow-[0_0_28px_rgba(0,240,255,0.52)]'
      : glowIntensity === 'compact'
        ? 'brightness-[1.3] contrast-115 saturate-120 drop-shadow-[0_0_12px_rgba(0,240,255,0.42)]'
        : 'brightness-[1.32] contrast-115 saturate-125 drop-shadow-[0_0_18px_rgba(0,240,255,0.45)]';

  const taglineFilter =
    glowIntensity === 'hero'
      ? 'invert brightness-[1.85] contrast-125 drop-shadow-[0_0_10px_rgba(0,240,255,0.92)]'
      : 'invert brightness-[1.8] contrast-125 drop-shadow-[0_0_6px_rgba(0,240,255,0.85)]';

  return (
    <span className={`relative inline-block select-none pointer-events-none ${className}`}>
      {/* Base spacer + upper metallic wordmark (0% to 76%) */}
      <img
        src={LOGO_SRC}
        alt="CHRONOSPHERE — Ahead of Time"
        className={`block w-full h-auto object-contain ${topFilter}`}
        style={{ clipPath: 'inset(0 0 24% 0)' }}
      />
      {/* Lower "AHEAD OF TIME" tagline (76% to 100%) illuminated for razor-sharp dark-mode visibility */}
      <img
        src={LOGO_SRC}
        alt=""
        aria-hidden="true"
        className={`absolute inset-0 block w-full h-auto object-contain ${taglineFilter}`}
        style={{ clipPath: 'inset(76% 0 0 0)' }}
      />
    </span>
  );
}
