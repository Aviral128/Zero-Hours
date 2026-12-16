import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { useGameStore } from '../../src/store/gameStore.ts';

const ROOT = process.cwd();

function collectSourceFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      out.push(...collectSourceFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe('Original Obsidian/Neon Sci-Fi Theme Restoration & Settings', () => {
  it('defines the exact restored palette and fonts in src/index.css', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');

    // Original fonts
    expect(css).toContain('Chakra Petch');
    expect(css).toContain('Sora');
    expect(css).toContain('JetBrains Mono');

    // Original core palette hex tokens
    const requiredHexes = [
      '#020408',
      '#070A11',
      '#0E131E',
      '#212B3B',
      '#F5F8FC',
      '#B8C4D4',
      '#00F0FF',
      '#35D9FF',
      '#00FF9D',
      '#A78BFA',
      '#8B5CF6',
      '#FF2A5F',
      '#FF4267',
      '#FFB800',
      '#FCD34D',
      '#F59E0B',
    ];
    for (const hex of requiredHexes) {
      expect(css.toUpperCase()).toContain(hex);
    }

    // Restored glass/blur panels and neon glows
    expect(css).toContain('backdrop-filter: blur(');
    expect(css).toContain('.high-contrast-mode');
    expect(css).toContain('.large-text-mode');
    expect(css).toContain('.reduced-motion');
  });

  it('contains zero remnants of the MVA brand re-theme across src, index.html, and package.json', () => {
    const pkg = fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8');
    expect(pkg).not.toContain('@fontsource/anton');
    expect(pkg).not.toContain('@fontsource/dm-sans');
    expect(pkg).not.toContain('@fontsource/instrument-serif');
    expect(pkg).toContain('@fontsource/chakra-petch');
    expect(pkg).toContain('@fontsource/sora');
    expect(pkg).toContain('@fontsource/jetbrains-mono');

    // Deleted re-theme files must not exist
    expect(fs.existsSync(path.join(ROOT, 'src/shared/brandTheme.ts'))).toBe(false);

    const files = [
      path.join(ROOT, 'index.html'),
      ...collectSourceFiles(path.join(ROOT, 'src'), ['.ts', '.tsx', '.css']),
    ];

    const forbiddenPatterns: Array<[string, RegExp]> = [
      ['Anton font', /\bAnton\b/],
      ['DM Sans font', /DM Sans/i],
      ['Instrument Serif font', /Instrument Serif/i],
      ['Royal blue #2A5BFF', /#2A5BFF/i],
      ['Deep royal #1237A8', /#1237A8/i],
      ['Navy canvas #050B1F', /#050B1F/i],
      ['Navy panel #081538', /#081538/i],
      ['Navy surface #0E2260', /#0E2260/i],
      ['brandTheme import', /brandTheme|BRAND_HEX|BRAND_INT/],
      ['poster-strip / duotone classes', /poster-strip|poster-window|poster-kicker|poster-duotone/],
    ];

    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const [label, regex] of forbiddenPatterns) {
        if (regex.test(content)) {
          violations.push(`${path.relative(ROOT, file)}: matched ${label}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('keeps High-Contrast, Large Text, Reduced Motion, and Graphics Presets working in gameStore', () => {
    const store = useGameStore.getState();
    const initial = { ...store.settings };

    store.updateSettings({
      highContrast: true,
      largeText: true,
      reducedMotion: true,
      graphicsPreset: 'LOW',
    });
    expect(useGameStore.getState().settings.highContrast).toBe(true);
    expect(useGameStore.getState().settings.largeText).toBe(true);
    expect(useGameStore.getState().settings.reducedMotion).toBe(true);
    expect(useGameStore.getState().settings.graphicsPreset).toBe('LOW');

    store.updateSettings({ graphicsPreset: 'HIGH', highContrast: false });
    expect(useGameStore.getState().settings.graphicsPreset).toBe('HIGH');
    expect(useGameStore.getState().settings.highContrast).toBe(false);

    // Restore original settings
    store.updateSettings(initial);
  });
});
