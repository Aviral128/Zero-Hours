import Phaser from 'phaser';
import type { TemiMood } from '../shared/temiExpressions.ts';

export type FacingDir = 'N' | 'S' | 'E' | 'W';

export const OPERATOR_SCALE = 0.43;
export const OPERATOR_WALK_FRAMES = 7;
export const TEMI_SCALE = 0.44;
export const TEMI_FACE_OFFSET_Y = -22.8;

const MOOD_PALETTE: Record<
  TemiMood,
  { core: string; glow: string; rim: string; visorTint: string; deep: string }
> = {
  CALM: {
    core: '#00F0FF',
    glow: 'rgba(0, 240, 255, 0.56)',
    rim: 'rgba(130, 248, 255, 0.92)',
    visorTint: '#041422',
    deep: '#063B54',
  },
  HAPPY: {
    core: '#00FF9D',
    glow: 'rgba(0, 255, 157, 0.58)',
    rim: 'rgba(136, 255, 208, 0.94)',
    visorTint: '#031A13',
    deep: '#064732',
  },
  ALERT: {
    core: '#FF2A5F',
    glow: 'rgba(255, 42, 95, 0.65)',
    rim: 'rgba(255, 128, 160, 0.94)',
    visorTint: '#20050C',
    deep: '#5C0B22',
  },
  THINKING: {
    core: '#C4B5FD',
    glow: 'rgba(196, 181, 253, 0.6)',
    rim: 'rgba(226, 218, 255, 0.94)',
    visorTint: '#140B29',
    deep: '#37236B',
  },
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Generates 2.5x supersampled PBR-shaded Canvas2D textures for:
 * 1) Playable Realistic Operator Character (4 directions x 8 frames: idle + 7 smooth stride frames)
 * 2) Hovering TEMI Android Companion chassis + articulated stabilizer wing textures (4 moods)
 * 3) Realistic volumetric lighting, security scanner cones, holo beams, and cryo-steam mist puffs
 */
export function ensureRealisticCharacterTextures(scene: Phaser.Scene) {
  // 1. Soft multi-stop ground contact ambient occlusion shadow
  if (!scene.textures.exists('char_ground_shadow')) {
    const tex = scene.textures.createCanvas('char_ground_shadow', 128, 64);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(64, 32, 6, 64, 32, 58);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.84)');
      grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.48)');
      grad.addColorStop(0.78, 'rgba(0, 0, 0, 0.14)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(64, 32, 56, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }

  // 2. Volumetric directional operator flashlight beam cone with atmospheric falloff
  if (!scene.textures.exists('op_flashlight_cone')) {
    const tex = scene.textures.createCanvas('op_flashlight_cone', 300, 190);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createLinearGradient(12, 95, 290, 95);
      grad.addColorStop(0, 'rgba(200, 248, 255, 0.36)');
      grad.addColorStop(0.24, 'rgba(0, 240, 255, 0.18)');
      grad.addColorStop(0.62, 'rgba(56, 189, 248, 0.06)');
      grad.addColorStop(1, 'rgba(0, 220, 255, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(14, 87);
      ctx.lineTo(284, 12);
      ctx.quadraticCurveTo(298, 95, 284, 178);
      ctx.lineTo(14, 103);
      ctx.closePath();
      ctx.fill();

      // Focused optical lamp core
      const coreGrad = ctx.createLinearGradient(14, 95, 195, 95);
      coreGrad.addColorStop(0, 'rgba(245, 254, 255, 0.42)');
      coreGrad.addColorStop(0.45, 'rgba(0, 240, 255, 0.14)');
      coreGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.moveTo(14, 90);
      ctx.lineTo(195, 56);
      ctx.lineTo(195, 134);
      ctx.lineTo(14, 100);
      ctx.closePath();
      ctx.fill();

      // Subtle volumetric dust glint rays
      ctx.strokeStyle = 'rgba(210, 250, 255, 0.08)';
      ctx.lineWidth = 1.2;
      for (const offset of [-32, -14, 14, 32]) {
        ctx.beginPath();
        ctx.moveTo(18, 95);
        ctx.lineTo(215, 95 + offset * 1.45);
        ctx.stroke();
      }
      tex.refresh();
    }
  }

  // 3. Volumetric overhead ceiling light pool (realistic room lighting)
  if (!scene.textures.exists('volumetric_ceiling_light')) {
    const tex = scene.textures.createCanvas('volumetric_ceiling_light', 256, 256);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
      grad.addColorStop(0, 'rgba(230, 250, 255, 0.24)');
      grad.addColorStop(0.28, 'rgba(56, 215, 255, 0.12)');
      grad.addColorStop(0.65, 'rgba(14, 96, 168, 0.045)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      tex.refresh();
    }
  }

  // 4. Organic soft cryo-coolant / pneumatic steam puff texture
  if (!scene.textures.exists('cryo_steam_puff')) {
    const tex = scene.textures.createCanvas('cryo_steam_puff', 96, 96);
    if (tex) {
      const ctx = tex.getContext();
      const puffs: Array<[number, number, number, number]> = [
        [48, 48, 36, 0.42],
        [34, 42, 24, 0.28],
        [60, 44, 22, 0.28],
        [46, 58, 22, 0.24],
        [52, 34, 20, 0.22],
      ];
      for (const [px, py, rad, alpha] of puffs) {
        const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
        g.addColorStop(0, `rgba(210, 244, 255, ${alpha})`);
        g.addColorStop(0.55, `rgba(120, 215, 245, ${alpha * 0.45})`);
        g.addColorStop(1, 'rgba(120, 215, 245, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      tex.refresh();
    }
  }

  // 5. Security camera optical sweeping laser cone
  if (!scene.textures.exists('security_scan_cone')) {
    const tex = scene.textures.createCanvas('security_scan_cone', 220, 140);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createLinearGradient(8, 70, 212, 70);
      grad.addColorStop(0, 'rgba(0, 240, 255, 0.28)');
      grad.addColorStop(0.45, 'rgba(0, 240, 255, 0.11)');
      grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(8, 66);
      ctx.lineTo(212, 10);
      ctx.quadraticCurveTo(220, 70, 212, 130);
      ctx.lineTo(8, 74);
      ctx.closePath();
      ctx.fill();

      // Subtle optical scan lines inside beam
      ctx.strokeStyle = 'rgba(180, 248, 255, 0.18)';
      ctx.lineWidth = 1;
      for (let x = 42; x < 195; x += 28) {
        const spread = ((x - 8) / 204) * 58;
        ctx.beginPath();
        ctx.moveTo(x, 70 - spread);
        ctx.lineTo(x, 70 + spread);
        ctx.stroke();
      }
      tex.refresh();
    }
  }

  // 6. Upward holographic projection beam cone (for stations & holo tables)
  if (!scene.textures.exists('holo_beam_cone')) {
    const tex = scene.textures.createCanvas('holo_beam_cone', 120, 140);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createLinearGradient(60, 136, 60, 8);
      grad.addColorStop(0, 'rgba(130, 244, 255, 0.42)');
      grad.addColorStop(0.45, 'rgba(56, 215, 255, 0.16)');
      grad.addColorStop(1, 'rgba(56, 215, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(42, 136);
      ctx.lineTo(10, 12);
      ctx.lineTo(110, 12);
      ctx.lineTo(78, 136);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(200, 250, 255, 0.22)';
      ctx.lineWidth = 1;
      for (let y = 32; y < 126; y += 18) {
        const frac = (136 - y) / 124;
        const halfW = 18 + frac * 30;
        ctx.beginPath();
        ctx.moveTo(60 - halfW, y);
        ctx.lineTo(60 + halfW, y);
        ctx.stroke();
      }
      tex.refresh();
    }
  }

  // 7. TEMI anti-gravity floor light pool per mood
  (['CALM', 'HAPPY', 'ALERT', 'THINKING'] as TemiMood[]).forEach((mood) => {
    const poolKey = `temi_pool_${mood}`;
    if (!scene.textures.exists(poolKey)) {
      const tex = scene.textures.createCanvas(poolKey, 112, 64);
      if (tex) {
        const ctx = tex.getContext();
        const pal = MOOD_PALETTE[mood];
        const grad = ctx.createRadialGradient(56, 32, 4, 56, 32, 50);
        grad.addColorStop(0, pal.rim);
        grad.addColorStop(0.32, pal.glow);
        grad.addColorStop(0.72, 'rgba(0, 140, 200, 0.1)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(56, 32, 48, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        tex.refresh();
      }
    }
  });

  // 8. Playable Realistic Operator Character (2.5x supersampled 144x176, 4 dirs x 8 frames: idle + 7 smooth walk frames)
  const dirs: FacingDir[] = ['S', 'N', 'E', 'W'];
  for (const dir of dirs) {
    for (let frame = 0; frame <= OPERATOR_WALK_FRAMES; frame++) {
      const key = `op_${dir}_${frame}`;
      if (scene.textures.exists(key)) continue;
      const tex = scene.textures.createCanvas(key, 144, 176);
      if (!tex) continue;
      const ctx = tex.getContext();
      const phase = frame === 0 ? 0 : ((frame - 1) / OPERATOR_WALK_FRAMES) * Math.PI * 2;
      renderRealisticOperatorFrame(ctx, dir, phase, frame > 0);
      tex.refresh();
    }
  }

  // 9. Realistic Hovering TEMI Humanoid Android Models (2.5x supersampled 152x180 per mood) + Articulated Wing Textures
  (['CALM', 'HAPPY', 'ALERT', 'THINKING'] as TemiMood[]).forEach((mood) => {
    const key = `temi_model_${mood}`;
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.createCanvas(key, 152, 180);
      if (tex) {
        const ctx = tex.getContext();
        renderRealisticTemiChassis(ctx, mood);
        tex.refresh();
      }
    }

    const wingKey = `temi_wing_${mood}`;
    if (!scene.textures.exists(wingKey)) {
      const tex = scene.textures.createCanvas(wingKey, 56, 76);
      if (tex) {
        const ctx = tex.getContext();
        renderRealisticTemiWing(ctx, mood);
        tex.refresh();
      }
    }
  });
}

function renderRealisticOperatorFrame(
  ctx: CanvasRenderingContext2D,
  dir: FacingDir,
  phase: number,
  walking: boolean
) {
  const cx = 72;
  const stride = walking ? Math.sin(phase) : 0;
  const stepLift = walking ? Math.cos(phase) : 0;
  const bounce = walking ? -Math.abs(Math.cos(phase)) * 3.8 : 0;
  const torsoTwist = walking ? stride * 1.4 : 0;
  const armSwing = walking ? -stride * 11.5 : 0;
  const legSwing = walking ? stride * 13.0 : 0;
  const isSide = dir === 'E' || dir === 'W';
  const sideSign = dir === 'E' ? 1 : -1;

  ctx.save();
  ctx.translate(0, bounce);

  // ---- A. DORSAL CHRONOSPHERE CRYO-PACK (visible behind torso on E/W) ----
  if (isSide) {
    const px = dir === 'E' ? cx - 30 : cx + 8;
    const packGrad = ctx.createLinearGradient(px, 56, px + 22, 114);
    packGrad.addColorStop(0, '#41526E');
    packGrad.addColorStop(0.45, '#1D2738');
    packGrad.addColorStop(1, '#090D16');
    ctx.fillStyle = packGrad;
    drawRoundedRectPath(ctx, px, 58, 22, 50, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 210, 245, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Cooling louver ribs on pack
    ctx.fillStyle = '#0D131F';
    for (let ry = 66; ry <= 94; ry += 7) {
      ctx.fillRect(px + 3, ry, 16, 3);
    }

    // Glowing cryo-battery core tube
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 9;
    drawRoundedRectPath(ctx, px + (dir === 'E' ? 4 : 13), 66, 4.5, 28, 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Top antenna telemetry node on backpack
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + (dir === 'E' ? 6 : 16), 58);
    ctx.lineTo(px + (dir === 'E' ? 3 : 19), 42);
    ctx.stroke();
    ctx.fillStyle = '#00F0FF';
    ctx.beginPath();
    ctx.arc(px + (dir === 'E' ? 3 : 19), 41, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- B. ARTICULATED LEGS, ARMORED KNEE GUARDS & TACTICAL BOOTS ----
  if (!isSide) {
    const legs: Array<{ x: number; swing: number; lift: number }> = [
      { x: cx - 19, swing: legSwing * 0.62, lift: Math.max(0, stepLift) * 4 },
      { x: cx + 3, swing: -legSwing * 0.62, lift: Math.max(0, -stepLift) * 4 },
    ];
    for (const leg of legs) {
      const legY = 100 + leg.swing * 0.34 - leg.lift * 0.4;
      const legH = 44 + leg.swing * 0.25;

      // Carbon-weave tactical thigh + shin
      const legGrad = ctx.createLinearGradient(leg.x, legY, leg.x + 16, legY + legH);
      legGrad.addColorStop(0, '#273348');
      legGrad.addColorStop(0.5, '#141B29');
      legGrad.addColorStop(1, '#080B12');
      ctx.fillStyle = legGrad;
      drawRoundedRectPath(ctx, leg.x, legY, 16, legH, 6.5);
      ctx.fill();

      // Side metallic exo-strut trim
      ctx.strokeStyle = 'rgba(148, 196, 240, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Pearl-titanium articulated knee pad
      const kneeY = 117 + leg.swing * 0.48 - leg.lift * 0.6;
      const kneeGrad = ctx.createLinearGradient(leg.x + 2, kneeY, leg.x + 14, kneeY + 11);
      kneeGrad.addColorStop(0, '#9FB5CF');
      kneeGrad.addColorStop(0.5, '#4A5D7A');
      kneeGrad.addColorStop(1, '#1E2A3D');
      ctx.fillStyle = kneeGrad;
      drawRoundedRectPath(ctx, leg.x + 2, kneeY, 12, 10, 4);
      ctx.fill();

      // Heavy aerospace combat boot with luminous sole stabilizer
      const bootY = 138 + leg.swing * 0.58 - leg.lift;
      const bootGrad = ctx.createLinearGradient(leg.x - 1, bootY, leg.x + 17, bootY + 18);
      bootGrad.addColorStop(0, '#364661');
      bootGrad.addColorStop(0.45, '#171F30');
      bootGrad.addColorStop(1, '#070A10');
      ctx.fillStyle = bootGrad;
      drawRoundedRectPath(ctx, leg.x - 1.5, bootY, 19, 18, 6.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 190, 235, 0.32)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Boot toe cap specular highlight
      ctx.fillStyle = 'rgba(200, 232, 255, 0.22)';
      drawRoundedRectPath(ctx, leg.x + 2, bootY + 3, 12, 4, 2);
      ctx.fill();

      // Glowing cyan magnetic sole strip
      ctx.fillStyle = '#00F0FF';
      ctx.shadowColor = '#00F0FF';
      ctx.shadowBlur = 5;
      ctx.fillRect(leg.x + 2, bootY + 13.5, 12, 2.2);
      ctx.shadowBlur = 0;
    }
  } else {
    // Side-profile fluid articulated scissor stride (far leg + near leg)
    const farX = cx - legSwing * 0.78 - 7;
    const nearX = cx + legSwing * 0.78 - 7;
    const farLift = Math.max(0, -stepLift) * 5;
    const nearLift = Math.max(0, stepLift) * 5;

    // Far leg (depth-darkened)
    ctx.fillStyle = '#0D131F';
    drawRoundedRectPath(ctx, farX, 102 - farLift * 0.4, 15, 48, 6.5);
    ctx.fill();
    ctx.fillStyle = '#182132';
    drawRoundedRectPath(ctx, farX - (sideSign < 0 ? 5 : 0), 140 - farLift, 20, 15, 5.5);
    ctx.fill();

    // Near leg (lit titanium thigh, knee carapace, combat boot)
    const nearGrad = ctx.createLinearGradient(nearX, 100, nearX + 16, 152);
    nearGrad.addColorStop(0, '#33425C');
    nearGrad.addColorStop(0.55, '#1B2537');
    nearGrad.addColorStop(1, '#0C111C');
    ctx.fillStyle = nearGrad;
    drawRoundedRectPath(ctx, nearX, 100 - nearLift * 0.4, 16, 48, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 205, 245, 0.3)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Molded knee guard facing movement direction
    ctx.fillStyle = '#8FA7C4';
    drawRoundedRectPath(ctx, nearX + (sideSign > 0 ? 8 : 1), 118 - nearLift * 0.6, 8, 11, 3.5);
    ctx.fill();

    // Sculpted side boot
    const bootX = nearX - (sideSign < 0 ? 6 : 0);
    const bootGrad = ctx.createLinearGradient(bootX, 138 - nearLift, bootX + 22, 156 - nearLift);
    bootGrad.addColorStop(0, '#3C4E6B');
    bootGrad.addColorStop(0.55, '#192233');
    bootGrad.addColorStop(1, '#070A10');
    ctx.fillStyle = bootGrad;
    drawRoundedRectPath(ctx, bootX, 139 - nearLift, 22, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 5;
    ctx.fillRect(bootX + (sideSign > 0 ? 5 : 2), 151 - nearLift, 13, 2.2);
    ctx.shadowBlur = 0;
  }

  // ---- C. FAR ARM (Side View Only) ----
  if (isSide) {
    ctx.fillStyle = '#101725';
    drawRoundedRectPath(ctx, cx - armSwing * 0.7 - 6, 64, 12, 38, 6);
    ctx.fill();
  }

  // ---- D. AEROSPACE TITANIUM & PEARL-CERAMIC EXOSUIT TORSO ----
  const torsoW = isSide ? 35 : 52;
  const torsoX = cx - torsoW / 2 + torsoTwist * 0.5;
  const torsoGrad = ctx.createLinearGradient(torsoX, 54, torsoX + torsoW, 112);
  torsoGrad.addColorStop(0, '#3D506E');
  torsoGrad.addColorStop(0.38, '#1E2A3F');
  torsoGrad.addColorStop(0.78, '#111826');
  torsoGrad.addColorStop(1, '#090D16');
  ctx.fillStyle = torsoGrad;
  drawRoundedRectPath(ctx, torsoX, 56, torsoW, 54, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150, 212, 248, 0.42)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Pearl-ceramic upper chest/shoulder carapace (Pragmata-inspired contrast)
  const plateGrad = ctx.createLinearGradient(torsoX + 4, 57, torsoX + torsoW - 4, 88);
  plateGrad.addColorStop(0, '#E4EEF9');
  plateGrad.addColorStop(0.35, '#A9BDD6');
  plateGrad.addColorStop(0.75, '#465B7A');
  plateGrad.addColorStop(1, '#1E2A3F');
  ctx.fillStyle = plateGrad;
  drawRoundedRectPath(ctx, torsoX + 5, 58, torsoW - 10, 27, 9);
  ctx.fill();

  // Diagonal tactical chest harness straps
  ctx.strokeStyle = '#101624';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(torsoX + 10, 59);
  ctx.lineTo(torsoX + torsoW - 10, 96);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148, 210, 245, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Tactical waist belt + dual pouches + glowing buckle
  ctx.fillStyle = '#090D15';
  drawRoundedRectPath(ctx, torsoX + 2, 97, torsoW - 4, 9, 3);
  ctx.fill();
  ctx.fillStyle = '#556B8D';
  drawRoundedRectPath(ctx, cx - 7, 98, 14, 7, 2.5);
  ctx.fill();
  ctx.fillStyle = '#00F0FF';
  ctx.fillRect(cx - 3.5, 100.5, 7, 2);

  if (dir === 'S') {
    // Front recessed sternum arc reactor + glowing telemetry core
    ctx.fillStyle = '#0A1322';
    drawRoundedRectPath(ctx, cx - 12, 70, 24, 11, 4);
    ctx.fill();

    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 11;
    drawRoundedRectPath(ctx, cx - 9, 73.5, 18, 4.2, 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // White core glint
    ctx.fillStyle = '#E6FCFF';
    ctx.fillRect(cx - 5, 74.7, 10, 1.5);

    // Armored collar V-trim
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 14, 59);
    ctx.lineTo(cx, 69);
    ctx.lineTo(cx + 14, 59);
    ctx.stroke();
  } else if (dir === 'N') {
    // Sculpted Dorsal Chronosphere Spine Pack (Back View)
    const backGrad = ctx.createLinearGradient(cx - 16, 61, cx + 16, 102);
    backGrad.addColorStop(0, '#3D4F6B');
    backGrad.addColorStop(0.5, '#1B2537');
    backGrad.addColorStop(1, '#0C111C');
    ctx.fillStyle = backGrad;
    drawRoundedRectPath(ctx, cx - 16, 61, 32, 38, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Twin vertical cryo-cells + braided spine conduit
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 10;
    drawRoundedRectPath(ctx, cx - 3.5, 67, 7, 24, 3);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Dorsal exhaust micro-vents
    ctx.fillStyle = '#080C14';
    ctx.fillRect(cx - 12, 70, 5, 16);
    ctx.fillRect(cx + 7, 70, 5, 16);
  }

  // ---- E. ARTICULATED ARMS, CERAMIC SHOULDER PAULDRONS & WRIST HOLO-GAUNTLET ----
  if (!isSide) {
    const arms: Array<{ x: number; swing: number; hasHolo: boolean }> = [
      { x: cx - 35, swing: armSwing * 0.58, hasHolo: dir === 'S' },
      { x: cx + 22, swing: -armSwing * 0.58, hasHolo: dir === 'N' },
    ];
    for (const arm of arms) {
      // Sculpted pearl-white ceramic shoulder pauldron
      const shGrad = ctx.createRadialGradient(arm.x + 5, 60, 2, arm.x + 6.5, 65, 14);
      shGrad.addColorStop(0, '#F5FAFF');
      shGrad.addColorStop(0.45, '#A9BED8');
      shGrad.addColorStop(0.85, '#3E5270');
      shGrad.addColorStop(1, '#182233');
      ctx.fillStyle = shGrad;
      drawRoundedRectPath(ctx, arm.x - 1, 57, 14.5, 18, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Articulated forearm & tactical glove
      const fGrad = ctx.createLinearGradient(arm.x, 72, arm.x + 12, 104);
      fGrad.addColorStop(0, '#2F405C');
      fGrad.addColorStop(0.6, '#172133');
      fGrad.addColorStop(1, '#090D16');
      ctx.fillStyle = fGrad;
      drawRoundedRectPath(ctx, arm.x + 1, 72 + arm.swing * 0.42, 11.5, 29, 5.5);
      ctx.fill();

      // Wrist cuff telemetry LED / holo-pad
      ctx.fillStyle = '#00F0FF';
      ctx.shadowColor = '#00F0FF';
      ctx.shadowBlur = arm.hasHolo ? 8 : 4;
      drawRoundedRectPath(ctx, arm.x + 2, 91 + arm.swing * 0.42, 9.5, arm.hasHolo ? 4.2 : 2.4, 1.5);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  } else {
    // Near arm swinging smoothly in foreground with white ceramic pauldron
    const ax = cx + armSwing * 0.74 - 7;
    const shGrad = ctx.createRadialGradient(cx - 2, 61, 2, cx, 66, 15);
    shGrad.addColorStop(0, '#F6FAFF');
    shGrad.addColorStop(0.45, '#AFC3DC');
    shGrad.addColorStop(0.85, '#435877');
    shGrad.addColorStop(1, '#192334');
    ctx.fillStyle = shGrad;
    drawRoundedRectPath(ctx, cx - 9, 58, 17, 18, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const armGrad = ctx.createLinearGradient(ax, 72, ax + 13, 105);
    armGrad.addColorStop(0, '#364968');
    armGrad.addColorStop(0.55, '#192335');
    armGrad.addColorStop(1, '#0B101A');
    ctx.fillStyle = armGrad;
    drawRoundedRectPath(ctx, ax, 72, 13.5, 32, 6.5);
    ctx.fill();

    // Glowing holographic tactical gauntlet readout
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 8;
    drawRoundedRectPath(ctx, ax + 2, 93, 9.5, 3.8, 1.8);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // ---- F. SCULPTED AEROSPACE HELMET & CURVED OBSIDIAN-CYAN VISOR ----
  // Articulated ribbed neck seal
  ctx.fillStyle = '#0B101A';
  drawRoundedRectPath(ctx, cx - 9.5, 48, 19, 12, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 185, 225, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 3D PBR-shaded aerospace helmet shell
  const headGrad = ctx.createRadialGradient(cx - 7, 21, 3, cx, 32, 28);
  headGrad.addColorStop(0, '#FFFFFF');
  headGrad.addColorStop(0.32, '#D7E5F5');
  headGrad.addColorStop(0.66, '#6E85A6');
  headGrad.addColorStop(0.92, '#28364E');
  headGrad.addColorStop(1, '#131C2B');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, 32, 23.5, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crown ridge seam & subtle Fresnel rim highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(26, 38, 58, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx, 10.5);
  ctx.lineTo(cx, 20);
  ctx.stroke();

  // Side armored audio/comm pods with cyan link LEDs
  for (const side of [-1, 1]) {
    const ex = cx + side * 23 - 2.5;
    ctx.fillStyle = '#1B2639';
    drawRoundedRectPath(ctx, ex, 26, 5.5, 13, 2.6);
    ctx.fill();
    ctx.fillStyle = '#00F0FF';
    ctx.beginPath();
    ctx.arc(ex + 2.75, 32.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Curved reflective glass visor
  if (dir === 'S') {
    const visorGrad = ctx.createLinearGradient(cx - 17, 24, cx + 17, 42);
    visorGrad.addColorStop(0, '#030812');
    visorGrad.addColorStop(0.48, '#082940');
    visorGrad.addColorStop(1, '#02050B');
    ctx.fillStyle = visorGrad;
    drawRoundedRectPath(ctx, cx - 17.5, 25, 35, 15, 7.5);
    ctx.fill();

    // Recessed metallic visor bezel
    ctx.strokeStyle = 'rgba(110, 215, 255, 0.52)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Dual-layer optical HUD reticle glow inside visor
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 12;
    drawRoundedRectPath(ctx, cx - 12.5, 30.8, 25, 3.8, 1.9);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#E8FDFF';
    drawRoundedRectPath(ctx, cx - 7, 31.8, 14, 1.6, 0.8);
    ctx.fill();

    // Realistic diagonal white glass specular reflection
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.beginPath();
    ctx.moveTo(cx - 12.5, 26.8);
    ctx.lineTo(cx - 2, 26.8);
    ctx.lineTo(cx - 7.5, 32.8);
    ctx.lineTo(cx - 14.5, 32.8);
    ctx.closePath();
    ctx.fill();
  } else if (dir === 'N') {
    // Rear cranial stabilizer vent + status telemetry bar
    ctx.fillStyle = '#1B273A';
    drawRoundedRectPath(ctx, cx - 12, 23, 24, 16, 5.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 195, 240, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 8;
    drawRoundedRectPath(ctx, cx - 7, 29, 14, 3.8, 1.9);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    // Side-profile sculpted wraparound visor
    const vx = dir === 'E' ? cx + 1 : cx - 23;
    const vGrad = ctx.createLinearGradient(vx, 25, vx + 22, 41);
    vGrad.addColorStop(0, '#041222');
    vGrad.addColorStop(0.5, '#082942');
    vGrad.addColorStop(1, '#02070F');
    ctx.fillStyle = vGrad;
    drawRoundedRectPath(ctx, vx, 25, 22, 15, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 215, 255, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 10;
    drawRoundedRectPath(ctx, dir === 'E' ? vx + 5 : vx + 2, 30.8, 14.5, 3.6, 1.8);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    drawRoundedRectPath(ctx, dir === 'E' ? vx + 4 : vx + 6, 27, 9, 2.6, 1.3);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Renders an articulated aerodynamic stabilizer wing for TEMI (rendered separately so it
 * dynamically banks, flares, and flutters in FacilityScene).
 */
function renderRealisticTemiWing(ctx: CanvasRenderingContext2D, mood: TemiMood) {
  const pal = MOOD_PALETTE[mood];
  const grad = ctx.createLinearGradient(8, 8, 48, 68);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.4, '#CFE0F2');
  grad.addColorStop(0.8, '#5C7291');
  grad.addColorStop(1, '#233044');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(10, 14);
  ctx.quadraticCurveTo(46, 18, 42, 64);
  ctx.quadraticCurveTo(22, 68, 10, 44);
  ctx.closePath();
  ctx.fill();

  // Inner luminous feather-slit
  ctx.fillStyle = pal.core;
  ctx.shadowColor = pal.core;
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.moveTo(18, 24);
  ctx.quadraticCurveTo(35, 28, 33, 54);
  ctx.quadraticCurveTo(24, 52, 18, 36);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // Rim highlight
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(10, 14);
  ctx.quadraticCurveTo(46, 18, 42, 64);
  ctx.quadraticCurveTo(22, 68, 10, 44);
  ctx.closePath();
  ctx.stroke();
}

/**
 * Renders the 2.5x supersampled sculpted pearl-ceramic & brushed-titanium TEMI chassis
 * (152x180, faceplate centered at y=38 -> offset -52 * 0.44 = -22.88px in FacilityScene).
 */
function renderRealisticTemiChassis(ctx: CanvasRenderingContext2D, mood: TemiMood) {
  const cx = 76;
  const pal = MOOD_PALETTE[mood];

  // 1. Soft Anti-Gravity Downward Plasma Thruster Cone
  const coneGrad = ctx.createLinearGradient(cx, 118, cx, 174);
  coneGrad.addColorStop(0, pal.rim);
  coneGrad.addColorStop(0.38, pal.glow);
  coneGrad.addColorStop(0.75, 'rgba(0, 180, 255, 0.14)');
  coneGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 15, 120);
  ctx.lineTo(cx + 15, 120);
  ctx.lineTo(cx + 34, 172);
  ctx.lineTo(cx - 34, 172);
  ctx.closePath();
  ctx.fill();

  // Inner bright ion thruster core plume
  const innerPlume = ctx.createLinearGradient(cx, 120, cx, 152);
  innerPlume.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  innerPlume.addColorStop(0.45, pal.glow);
  innerPlume.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = innerPlume;
  ctx.beginPath();
  ctx.moveTo(cx - 7, 120);
  ctx.lineTo(cx + 7, 120);
  ctx.lineTo(cx + 15, 152);
  ctx.lineTo(cx - 15, 152);
  ctx.closePath();
  ctx.fill();

  // 2. Sculpted Pearl-Ceramic Humanoid Torso Chassis
  const torsoGrad = ctx.createRadialGradient(cx - 7, 76, 4, cx, 92, 36);
  torsoGrad.addColorStop(0, '#FFFFFF');
  torsoGrad.addColorStop(0.38, '#E3EDF8');
  torsoGrad.addColorStop(0.76, '#7A90AE');
  torsoGrad.addColorStop(1, '#232F42');
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 23, 68);
  ctx.quadraticCurveTo(cx, 62, cx + 23, 68);
  ctx.lineTo(cx + 17, 114);
  ctx.quadraticCurveTo(cx, 125, cx - 17, 114);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Brushed dark-titanium clavicle & collar yoke (echoing Pragmata android aesthetics)
  const collarGrad = ctx.createLinearGradient(cx - 21, 65, cx + 21, 84);
  collarGrad.addColorStop(0, '#222C3E');
  collarGrad.addColorStop(0.5, '#0B0F17');
  collarGrad.addColorStop(1, '#253145');
  ctx.fillStyle = collarGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 20, 66);
  ctx.quadraticCurveTo(cx, 83, cx + 20, 66);
  ctx.lineTo(cx + 16, 78);
  ctx.quadraticCurveTo(cx, 91, cx - 16, 78);
  ctx.closePath();
  ctx.fill();

  // Panel contour seam lines on chest
  ctx.strokeStyle = 'rgba(30, 44, 66, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 12, 85);
  ctx.lineTo(cx - 8, 112);
  ctx.moveTo(cx + 12, 85);
  ctx.lineTo(cx + 8, 112);
  ctx.stroke();

  // Multi-Ring Recessed Glowing Chest Reactor Jewel
  ctx.fillStyle = '#0B1220';
  ctx.beginPath();
  ctx.arc(cx, 94, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = pal.core;
  ctx.shadowColor = pal.core;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(cx, 94, 6.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx - 1.8, 92.2, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Lower Concentric Anti-Gravity Ion Propulsion Rings
  ctx.strokeStyle = '#334663';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(cx, 119, 19, 5.8, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = pal.core;
  ctx.shadowColor = pal.core;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(cx, 122, 16, 5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 3. Articulated Ribbed Titanium Neck Servo
  const neckGrad = ctx.createLinearGradient(cx - 8, 56, cx + 8, 70);
  neckGrad.addColorStop(0, '#36465E');
  neckGrad.addColorStop(0.5, '#182233');
  neckGrad.addColorStop(1, '#36465E');
  ctx.fillStyle = neckGrad;
  drawRoundedRectPath(ctx, cx - 8, 56, 16, 14, 5);
  ctx.fill();

  // 4. Sculpted Humanoid Pearl-Ceramic Head Dome
  const headGrad = ctx.createRadialGradient(cx - 10, 22, 4, cx, 36, 33);
  headGrad.addColorStop(0, '#FFFFFF');
  headGrad.addColorStop(0.36, '#E8F1FB');
  headGrad.addColorStop(0.74, '#92A8C5');
  headGrad.addColorStop(1, '#2D3C54');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, 37, 29, 25.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Sleek sculpted dark-obsidian crown cap accent
  const crownGrad = ctx.createLinearGradient(cx - 25, 11, cx + 25, 30);
  crownGrad.addColorStop(0, '#263144');
  crownGrad.addColorStop(0.5, '#0B0F17');
  crownGrad.addColorStop(1, '#232D3F');
  ctx.fillStyle = crownGrad;
  ctx.beginPath();
  ctx.ellipse(cx, 19, 25.5, 11, 0, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(cx, 25.5, cx - 25.5, 19);
  ctx.fill();

  // Subtle holographic crown hairline arc
  ctx.strokeStyle = pal.core;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(cx, 25, 22, Math.PI + 0.52, -0.52);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Sculpted side optical ear receivers with mood LED rings
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#253247';
    drawRoundedRectPath(ctx, cx + side * 28 - 3.5, 30, 7, 15, 3.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 232, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = pal.core;
    ctx.shadowColor = pal.core;
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(cx + side * 28, 37.5, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // 5. Curved High-Contrast Glossy Obsidian Expression Faceplate (centered at y=38)
  const faceGrad = ctx.createLinearGradient(cx - 22, 24, cx + 22, 54);
  faceGrad.addColorStop(0, '#04070E');
  faceGrad.addColorStop(0.45, pal.visorTint);
  faceGrad.addColorStop(0.85, pal.deep);
  faceGrad.addColorStop(1, '#020408');
  ctx.fillStyle = faceGrad;
  drawRoundedRectPath(ctx, cx - 22.5, 24, 45, 28.5, 13.5);
  ctx.fill();

  ctx.strokeStyle = pal.core;
  ctx.globalAlpha = 0.82;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Dual curved realistic glass specular highlights across faceplate
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx - 6, 29.5, 14.5, 3.8, -0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.ellipse(cx + 10, 48.5, 7, 1.8, -0.1, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// 2.5D Visual Depth Geometry, Shading, Foot-Y Sorting & Cutaway Helpers
// ---------------------------------------------------------------------------

export const FOOT_DEPTH_BASE = 100;
export const CUTAWAY_MIN_HEIGHT = 28;
export const CUTAWAY_TARGET_ALPHA = 0.42;

export interface Point2D {
  x: number;
  y: number;
}

export interface Rect2D {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Box34Geometry {
  topFace: Point2D[];
  frontFace: Point2D[];
  sideFace: Point2D[] | null;
  topRect: Rect2D;
  frontRect: Rect2D;
  sideWidth: number;
  sideSkewY: number;
  extrudeH: number;
}

export interface TallOccluderBounds {
  x: number;
  y: number;
  w: number;
  h: number;
  extrudeH: number;
}

/**
 * Derives a lighter or darker shade of an existing 24-bit hex color integer
 * without introducing any external palette.
 */
export function shadeColorInt(color: number, factor: number): number {
  const safeFactor = Number.isFinite(factor) ? Math.max(0, factor) : 1;
  const r = Math.min(255, Math.max(0, Math.round(((color >> 16) & 0xff) * safeFactor)));
  const g = Math.min(255, Math.max(0, Math.round(((color >> 8) & 0xff) * safeFactor)));
  const b = Math.min(255, Math.max(0, Math.round((color & 0xff) * safeFactor)));
  return (r << 16) | (g << 8) | b;
}

/**
 * Computes consistent Phaser display depth from an object's ground contact foot-Y.
 * Keeps all Y-sorted world entities cleanly in [100..1100], above floor layers
 * and below ceiling fixtures / full-screen overlays.
 */
export function computeFootDepth(footY: number, bias = 0): number {
  return FOOT_DEPTH_BASE + footY + bias;
}

/**
 * Computes 3/4-view extruded box faces (top lightest, front medium, right side darkest)
 * whose horizontal footprint stays strictly within [x, x + w] so collisions remain 1:1.
 */
export function compute34BoxGeometry(
  x: number,
  y: number,
  w: number,
  h: number,
  extrudeH: number,
  sideWidthOverride?: number
): Box34Geometry {
  const safeH = Math.max(2, extrudeH);
  const autoSide =
    w < 20 ? 0 : Math.max(4, Math.min(10, Math.round(safeH * 0.22), Math.floor(w * 0.22)));
  const sideWidth =
    sideWidthOverride !== undefined
      ? Math.max(0, Math.min(Math.floor(w * 0.35), sideWidthOverride))
      : autoSide;
  const sideSkewY = sideWidth > 0 ? Math.min(Math.floor(h * 0.32), Math.round(sideWidth * 1.1)) : 0;
  const topW = w - sideWidth;

  const topRect: Rect2D = { x, y: y - safeH, w: topW, h };
  const frontRect: Rect2D = { x, y: y + h - safeH, w: topW, h: safeH };

  const topFace: Point2D[] = [
    { x, y: y - safeH },
    { x: x + topW, y: y - safeH },
    { x: x + topW, y: y + h - safeH },
    { x, y: y + h - safeH },
  ];

  const frontFace: Point2D[] = [
    { x, y: y + h - safeH },
    { x: x + topW, y: y + h - safeH },
    { x: x + topW, y: y + h },
    { x, y: y + h },
  ];

  const sideFace: Point2D[] | null =
    sideWidth > 0
      ? [
          { x: x + topW, y: y - safeH },
          { x: x + w, y: y - safeH + sideSkewY },
          { x: x + w, y: y + h },
          { x: x + topW, y: y + h },
        ]
      : null;

  return {
    topFace,
    frontFace,
    sideFace,
    topRect,
    frontRect,
    sideWidth,
    sideSkewY,
    extrudeH: safeH,
  };
}

/**
 * Pure occlusion test for cutaway transparency: returns true when the player stands
 * behind (north of) a tall object's foot line and overlaps its extruded silhouette.
 */
export function isBehindTallOccluder(
  playerX: number,
  playerY: number,
  occ: TallOccluderBounds
): boolean {
  if (occ.extrudeH < CUTAWAY_MIN_HEIGHT) return false;
  const playerFootY = playerY + 20;
  const playerHalfW = 16;
  const baseFootY = occ.y + occ.h;

  // Player must be strictly behind (north of) the object's base foot-Y
  if (playerFootY >= baseFootY) return false;
  // Horizontal overlap with object footprint
  if (playerX + playerHalfW <= occ.x || playerX - playerHalfW >= occ.x + occ.w) return false;
  // Vertical overlap with the object's extruded zone rising above its footprint
  if (playerFootY <= occ.y - occ.extrudeH - 8) return false;

  return true;
}

// ---------------------------------------------------------------------------
// Step B: Shadows, Ambient Occlusion & Lighting Depth Helpers
// ---------------------------------------------------------------------------

export interface LightingDepthProfile {
  enableCornerAo: boolean;
  enablePropDirectionalShadow: boolean;
  enableStationBouncePools: boolean;
  enableGlassDoubleHighlight: boolean;
  wallAoAlpha: number;
  cornerAoAlpha: number;
  contactShadowAlpha: number;
  lightPoolAlpha: number;
  vignetteAlpha: number;
}

export function getLightingDepthProfile(
  preset: 'LOW' | 'BALANCED' | 'HIGH'
): LightingDepthProfile {
  if (preset === 'LOW') {
    return {
      enableCornerAo: false,
      enablePropDirectionalShadow: false,
      enableStationBouncePools: false,
      enableGlassDoubleHighlight: false,
      wallAoAlpha: 0.36,
      cornerAoAlpha: 0,
      contactShadowAlpha: 0.52,
      lightPoolAlpha: 0.42,
      vignetteAlpha: 0.26,
    };
  }
  if (preset === 'HIGH') {
    return {
      enableCornerAo: true,
      enablePropDirectionalShadow: true,
      enableStationBouncePools: true,
      enableGlassDoubleHighlight: true,
      wallAoAlpha: 0.66,
      cornerAoAlpha: 0.58,
      contactShadowAlpha: 0.82,
      lightPoolAlpha: 0.6,
      vignetteAlpha: 0.42,
    };
  }
  return {
    enableCornerAo: true,
    enablePropDirectionalShadow: true,
    enableStationBouncePools: true,
    enableGlassDoubleHighlight: true,
    wallAoAlpha: 0.54,
    cornerAoAlpha: 0.46,
    contactShadowAlpha: 0.72,
    lightPoolAlpha: 0.52,
    vignetteAlpha: 0.36,
  };
}

export interface RoomAoLayout {
  topBand: Rect2D;
  bottomBand: Rect2D;
  leftBand: Rect2D;
  rightBand: Rect2D;
  corners: Point2D[];
}

/**
 * Computes inner room wall-floor ambient occlusion band rectangles and corner pocket centers.
 * The top (south-facing wall base) seam is widest to match the 3/4 overhead light direction.
 */
export function computeRoomWallAoLayout(
  room: { x: number; y: number; width: number; height: number },
  baseDepth = 18
): RoomAoLayout {
  const topD = Math.max(8, baseDepth);
  const sideD = Math.max(6, Math.round(baseDepth * 0.72));
  const bottomD = Math.max(6, Math.round(baseDepth * 0.58));

  return {
    topBand: { x: room.x, y: room.y, w: room.width, h: topD },
    bottomBand: { x: room.x, y: room.y + room.height - bottomD, w: room.width, h: bottomD },
    leftBand: { x: room.x, y: room.y, w: sideD, h: room.height },
    rightBand: { x: room.x + room.width - sideD, y: room.y, w: sideD, h: room.height },
    corners: [
      { x: room.x + sideD * 0.5, y: room.y + topD * 0.5 },
      { x: room.x + room.width - sideD * 0.5, y: room.y + topD * 0.5 },
      { x: room.x + sideD * 0.5, y: room.y + room.height - bottomD * 0.5 },
      { x: room.x + room.width - sideD * 0.5, y: room.y + room.height - bottomD * 0.5 },
    ],
  };
}

export interface ContactShadowMetrics {
  cx: number;
  cy: number;
  width: number;
  height: number;
  castCx: number;
  castCy: number;
  castWidth: number;
  castHeight: number;
}

/**
 * Computes grounded contact shadow ellipse plus subtle height-scaled directional cast shadow
 * so taller objects (pillars, tanks, servers) project fuller floor grounding than low desks.
 */
export function computeContactShadowMetrics(
  x: number,
  y: number,
  w: number,
  h: number,
  extrudeH: number
): ContactShadowMetrics {
  const safeH = Math.max(4, extrudeH);
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const heightRatio = Math.min(1.5, safeH / 32);

  return {
    cx: cx + 2,
    cy: cy + 4,
    width: w + 14 + heightRatio * 4,
    height: h + 10 + heightRatio * 4,
    castCx: cx + 5 + heightRatio * 5,
    castCy: cy + 7 + heightRatio * 5,
    castWidth: w + 10 + heightRatio * 8,
    castHeight: h + 6 + heightRatio * 6,
  };
}


