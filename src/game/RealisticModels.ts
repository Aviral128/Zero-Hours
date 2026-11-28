import Phaser from 'phaser';
import type { TemiMood } from '../shared/temiExpressions.ts';

export type FacingDir = 'N' | 'S' | 'E' | 'W';

const MOOD_PALETTE: Record<
  TemiMood,
  { core: string; glow: string; rim: string; visorTint: string }
> = {
  CALM: {
    core: '#00F0FF',
    glow: 'rgba(0, 240, 255, 0.55)',
    rim: 'rgba(103, 245, 255, 0.85)',
    visorTint: '#04121D',
  },
  HAPPY: {
    core: '#00FF9D',
    glow: 'rgba(0, 255, 157, 0.55)',
    rim: 'rgba(110, 255, 198, 0.9)',
    visorTint: '#031712',
  },
  ALERT: {
    core: '#FF2A5F',
    glow: 'rgba(255, 42, 95, 0.62)',
    rim: 'rgba(255, 110, 146, 0.9)',
    visorTint: '#1D050B',
  },
  THINKING: {
    core: '#C4B5FD',
    glow: 'rgba(196, 181, 253, 0.58)',
    rim: 'rgba(216, 206, 255, 0.9)',
    visorTint: '#120A24',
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
 * Generates 2x supersampled PBR-shaded Canvas2D textures for:
 * 1) Playable Operator character (4 directions x 6 stride frames = 24 high-res frames)
 * 2) Hovering TEMI Android Companion chassis (4 mood-reactive ceramic-titanium models)
 * 3) Volumetric directional flashlight cone + soft ambient occlusion contact shadows
 */
export function ensureRealisticCharacterTextures(scene: Phaser.Scene) {
  // 1. Soft multi-stop ground contact shadow
  if (!scene.textures.exists('char_ground_shadow')) {
    const tex = scene.textures.createCanvas('char_ground_shadow', 96, 48);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(48, 24, 4, 48, 24, 44);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
      grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(48, 24, 44, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }

  // 2. Volumetric directional operator flashlight beam cone
  if (!scene.textures.exists('op_flashlight_cone')) {
    const tex = scene.textures.createCanvas('op_flashlight_cone', 260, 170);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createLinearGradient(12, 85, 250, 85);
      grad.addColorStop(0, 'rgba(175, 245, 255, 0.34)');
      grad.addColorStop(0.28, 'rgba(0, 240, 255, 0.16)');
      grad.addColorStop(0.7, 'rgba(0, 220, 255, 0.05)');
      grad.addColorStop(1, 'rgba(0, 220, 255, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(14, 78);
      ctx.lineTo(246, 12);
      ctx.quadraticCurveTo(258, 85, 246, 158);
      ctx.lineTo(14, 92);
      ctx.closePath();
      ctx.fill();

      // Inner focused lamp core beam
      const coreGrad = ctx.createLinearGradient(14, 85, 165, 85);
      coreGrad.addColorStop(0, 'rgba(235, 252, 255, 0.38)');
      coreGrad.addColorStop(0.5, 'rgba(0, 240, 255, 0.12)');
      coreGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.moveTo(14, 81);
      ctx.lineTo(165, 52);
      ctx.lineTo(165, 118);
      ctx.lineTo(14, 89);
      ctx.closePath();
      ctx.fill();

      tex.refresh();
    }
  }

  // 3. TEMI anti-gravity floor light pool per mood
  (['CALM', 'HAPPY', 'ALERT', 'THINKING'] as TemiMood[]).forEach((mood) => {
    const poolKey = `temi_pool_${mood}`;
    if (!scene.textures.exists(poolKey)) {
      const tex = scene.textures.createCanvas(poolKey, 96, 56);
      if (tex) {
        const ctx = tex.getContext();
        const pal = MOOD_PALETTE[mood];
        const grad = ctx.createRadialGradient(48, 28, 3, 48, 28, 42);
        grad.addColorStop(0, pal.rim);
        grad.addColorStop(0.35, pal.glow);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(48, 28, 42, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        tex.refresh();
      }
    }
  });

  // 4. Playable Realistic Operator Character (2x supersampled 108x132, 4 dirs x 6 stride frames)
  const dirs: FacingDir[] = ['S', 'N', 'E', 'W'];
  for (const dir of dirs) {
    for (let frame = 0; frame < 6; frame++) {
      const key = `op_${dir}_${frame}`;
      if (scene.textures.exists(key)) continue;
      const tex = scene.textures.createCanvas(key, 108, 132);
      if (!tex) continue;
      const ctx = tex.getContext();
      const phase = frame === 0 ? 0 : ((frame - 1) / 5) * Math.PI * 2;
      renderRealisticOperatorFrame(ctx, dir, phase, frame > 0);
      tex.refresh();
    }
  }

  // 5. Realistic Hovering TEMI Humanoid Android Models (2x supersampled 116x136 per mood)
  (['CALM', 'HAPPY', 'ALERT', 'THINKING'] as TemiMood[]).forEach((mood) => {
    const key = `temi_model_${mood}`;
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, 116, 136);
    if (!tex) return;
    const ctx = tex.getContext();
    renderRealisticTemiChassis(ctx, mood);
    tex.refresh();
  });
}

function renderRealisticOperatorFrame(
  ctx: CanvasRenderingContext2D,
  dir: FacingDir,
  phase: number,
  walking: boolean
) {
  const cx = 54;
  const stride = walking ? Math.sin(phase) : 0;
  const bounce = walking ? -Math.abs(Math.cos(phase)) * 2.6 : 0;
  const armSwing = walking ? -stride * 7.5 : 0;
  const legSwing = walking ? stride * 8.5 : 0;
  const isSide = dir === 'E' || dir === 'W';
  const sideSign = dir === 'E' ? 1 : -1;

  ctx.save();
  ctx.translate(0, bounce);

  // ---- A. DORSAL CHRONOSPHERE PACK (visible behind torso on E/W, or prominent on N) ----
  if (dir === 'E' || dir === 'W') {
    const px = dir === 'E' ? cx - 22 : cx + 6;
    const packGrad = ctx.createLinearGradient(px, 44, px + 16, 86);
    packGrad.addColorStop(0, '#2B3548');
    packGrad.addColorStop(0.5, '#151B27');
    packGrad.addColorStop(1, '#090C12');
    ctx.fillStyle = packGrad;
    drawRoundedRectPath(ctx, px, 45, 16, 36, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Glowing telemetry strip on backpack
    ctx.fillStyle = '#00F0FF';
    drawRoundedRectPath(ctx, px + (dir === 'E' ? 3 : 9), 52, 3.5, 18, 1.5);
    ctx.fill();
  }

  // ---- B. ARTICULATED LEGS & ARMORED TACTICAL BOOTS ----
  if (!isSide) {
    // Front/Back 2-leg stance with knee armor and metallic boot cuffs
    const legs: Array<{ x: number; yOff: number }> = [
      { x: cx - 14, yOff: legSwing * 0.65 },
      { x: cx + 2, yOff: -legSwing * 0.65 },
    ];
    for (const leg of legs) {
      // Matte carbon trouser thigh + shin
      const legGrad = ctx.createLinearGradient(leg.x, 76, leg.x + 12, 114);
      legGrad.addColorStop(0, '#1D2534');
      legGrad.addColorStop(0.55, '#101520');
      legGrad.addColorStop(1, '#07090E');
      ctx.fillStyle = legGrad;
      drawRoundedRectPath(ctx, leg.x, 76 + leg.yOff * 0.35, 12, 33 + leg.yOff * 0.35, 5);
      ctx.fill();

      // Molded knee pad highlight
      ctx.fillStyle = '#2B364A';
      drawRoundedRectPath(ctx, leg.x + 1.5, 89 + leg.yOff * 0.55, 9, 7, 3);
      ctx.fill();

      // Reinforced armored combat boot
      const bootY = 104 + leg.yOff * 0.65;
      const bootGrad = ctx.createLinearGradient(leg.x - 1, bootY, leg.x + 13, bootY + 14);
      bootGrad.addColorStop(0, '#273245');
      bootGrad.addColorStop(0.5, '#121824');
      bootGrad.addColorStop(1, '#05070B');
      ctx.fillStyle = bootGrad;
      drawRoundedRectPath(ctx, leg.x - 1, bootY, 14, 14, 5);
      ctx.fill();

      // Boot sole edge & subtle cyan stabilization line
      ctx.fillStyle = '#00F0FF';
      ctx.globalAlpha = 0.72;
      ctx.fillRect(leg.x + 2, bootY + 10, 8, 1.8);
      ctx.globalAlpha = 1;
    }
  } else {
    // Side-profile scissor stride with near/far depth shading
    const farX = cx - legSwing * 0.75 - 5;
    const nearX = cx + legSwing * 0.75 - 5;
    // Far leg (darker shadow)
    ctx.fillStyle = '#0B0F18';
    drawRoundedRectPath(ctx, farX, 78, 11, 36, 5);
    ctx.fill();
    ctx.fillStyle = '#121824';
    drawRoundedRectPath(ctx, farX - (sideSign < 0 ? 3 : 0), 106, 14, 11, 4);
    ctx.fill();

    // Near leg (lit titanium knee & boot)
    const nearGrad = ctx.createLinearGradient(nearX, 76, nearX + 12, 114);
    nearGrad.addColorStop(0, '#273245');
    nearGrad.addColorStop(1, '#0D121C');
    ctx.fillStyle = nearGrad;
    drawRoundedRectPath(ctx, nearX, 76, 12, 36, 5);
    ctx.fill();
    ctx.fillStyle = '#38465E';
    drawRoundedRectPath(ctx, nearX + (sideSign > 0 ? 5 : 1), 90, 6, 8, 2.5);
    ctx.fill();
    ctx.fillStyle = '#192232';
    drawRoundedRectPath(ctx, nearX - (sideSign < 0 ? 4 : 0), 105, 16, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#00F0FF';
    ctx.fillRect(nearX + (sideSign > 0 ? 4 : 0), 114, 9, 1.8);
  }

  // ---- C. FAR ARM (Side View Only) ----
  if (isSide) {
    ctx.fillStyle = '#0D121D';
    drawRoundedRectPath(ctx, cx - armSwing * 0.65 - 4, 49, 9, 28, 4.5);
    ctx.fill();
  }

  // ---- D. STEALTH-OBSIDIAN & TITANIUM TACTICAL EXOSUIT TORSO ----
  const torsoW = isSide ? 26 : 38;
  const torsoX = cx - torsoW / 2;
  const torsoGrad = ctx.createLinearGradient(torsoX, 41, torsoX + torsoW, 84);
  torsoGrad.addColorStop(0, '#324159');
  torsoGrad.addColorStop(0.42, '#1A2334');
  torsoGrad.addColorStop(1, '#0A0E16');
  ctx.fillStyle = torsoGrad;
  drawRoundedRectPath(ctx, torsoX, 42, torsoW, 41, 11);
  ctx.fill();

  // Outer suit rim specular highlight
  ctx.strokeStyle = 'rgba(130, 190, 230, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Contoured upper chest / back armor carapace
  const plateGrad = ctx.createLinearGradient(torsoX + 4, 44, torsoX + torsoW - 4, 66);
  plateGrad.addColorStop(0, '#445775');
  plateGrad.addColorStop(0.5, '#222F45');
  plateGrad.addColorStop(1, '#111824');
  ctx.fillStyle = plateGrad;
  drawRoundedRectPath(ctx, torsoX + 4, 44, torsoW - 8, 21, 7);
  ctx.fill();

  // Tactical waist belt + buckle
  ctx.fillStyle = '#080B11';
  ctx.fillRect(torsoX + 2, 74, torsoW - 4, 6);
  ctx.fillStyle = '#4B5E7D';
  drawRoundedRectPath(ctx, cx - 5, 74.5, 10, 5, 2);
  ctx.fill();

  if (dir === 'S') {
    // Front sternum reactor seam + cyan telemetry bar
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 8;
    drawRoundedRectPath(ctx, cx - 7, 56, 14, 3.6, 1.8);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Collar V-trim
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 10, 44);
    ctx.lineTo(cx, 52);
    ctx.lineTo(cx + 10, 44);
    ctx.stroke();
  } else if (dir === 'N') {
    // Sculpted dorsal Chronosphere neural pack (back view)
    const backGrad = ctx.createLinearGradient(cx - 12, 46, cx + 12, 76);
    backGrad.addColorStop(0, '#2C384D');
    backGrad.addColorStop(1, '#0E131E');
    ctx.fillStyle = backGrad;
    drawRoundedRectPath(ctx, cx - 12, 46, 24, 28, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 7;
    drawRoundedRectPath(ctx, cx - 2.5, 51, 5, 16, 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // ---- E. ARTICULATED ARMS, SHOULDER PAULDRONS & TACTICAL GLOVES ----
  if (!isSide) {
    const arms: Array<{ x: number; swing: number }> = [
      { x: cx - 26, swing: armSwing * 0.55 },
      { x: cx + 17, swing: -armSwing * 0.55 },
    ];
    for (const arm of arms) {
      // Shoulder pauldron
      const shGrad = ctx.createRadialGradient(arm.x + 4, 47, 1, arm.x + 4.5, 50, 10);
      shGrad.addColorStop(0, '#516787');
      shGrad.addColorStop(1, '#172030');
      ctx.fillStyle = shGrad;
      drawRoundedRectPath(ctx, arm.x - 0.5, 43, 10, 13, 5);
      ctx.fill();

      // Forearm & glove
      const fGrad = ctx.createLinearGradient(arm.x, 53, arm.x + 9, 77);
      fGrad.addColorStop(0, '#26344B');
      fGrad.addColorStop(1, '#0C111B');
      ctx.fillStyle = fGrad;
      drawRoundedRectPath(ctx, arm.x + 0.5, 53 + arm.swing * 0.45, 8.5, 22, 4);
      ctx.fill();

      // Wrist cuff accent
      ctx.fillStyle = '#00F0FF';
      ctx.fillRect(arm.x + 1.5, 69 + arm.swing * 0.45, 6.5, 1.8);
    }
  } else {
    // Near arm swinging in foreground
    const ax = cx + armSwing * 0.7 - 5;
    const shGrad = ctx.createRadialGradient(ax + 4, 48, 1, ax + 5, 51, 10);
    shGrad.addColorStop(0, '#566D8F');
    shGrad.addColorStop(1, '#182132');
    ctx.fillStyle = shGrad;
    drawRoundedRectPath(ctx, cx - 6, 44, 12, 13, 6);
    ctx.fill();

    const armGrad = ctx.createLinearGradient(ax, 53, ax + 10, 77);
    armGrad.addColorStop(0, '#2C3B54');
    armGrad.addColorStop(1, '#0E1420');
    ctx.fillStyle = armGrad;
    drawRoundedRectPath(ctx, ax, 53, 10, 24, 5);
    ctx.fill();
    ctx.fillStyle = '#00F0FF';
    ctx.fillRect(ax + 1.5, 70, 7, 1.8);
  }

  // ---- F. SCULPTED REALISTIC HELMET & REFLECTIVE OBSIDIAN-CYAN VISOR ----
  // Neck seal
  ctx.fillStyle = '#0B0F18';
  drawRoundedRectPath(ctx, cx - 7, 36, 14, 9, 4);
  ctx.fill();

  // 3D-shaded aerospace helmet shell
  const headGrad = ctx.createRadialGradient(cx - 5, 17, 3, cx, 24, 21);
  headGrad.addColorStop(0, '#F1F7FF');
  headGrad.addColorStop(0.38, '#B8C9DF');
  headGrad.addColorStop(0.75, '#4A5D7A');
  headGrad.addColorStop(1, '#192233');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, 24, 17.5, 16.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle helmet panel seam & crown rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Ear audio pods
  ctx.fillStyle = '#182233';
  drawRoundedRectPath(ctx, cx - 19, 20, 4, 9, 2);
  ctx.fill();
  drawRoundedRectPath(ctx, cx + 15, 20, 4, 9, 2);
  ctx.fill();

  // Curved reflective glass visor
  if (dir === 'S') {
    const visorGrad = ctx.createLinearGradient(cx - 13, 19, cx + 13, 31);
    visorGrad.addColorStop(0, '#040914');
    visorGrad.addColorStop(0.5, '#072235');
    visorGrad.addColorStop(1, '#02060D');
    ctx.fillStyle = visorGrad;
    drawRoundedRectPath(ctx, cx - 13, 19, 26, 11, 5.5);
    ctx.fill();

    // Glowing optical HUD strip inside visor
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 9;
    drawRoundedRectPath(ctx, cx - 9.5, 23.2, 19, 3.2, 1.6);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Realistic diagonal white glass specular glare
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(cx - 9, 20.3);
    ctx.lineTo(cx - 1, 20.3);
    ctx.lineTo(cx - 5, 24.5);
    ctx.lineTo(cx - 11, 24.5);
    ctx.closePath();
    ctx.fill();
  } else if (dir === 'N') {
    // Rear helmet cranial vent & status LED
    ctx.fillStyle = '#182233';
    drawRoundedRectPath(ctx, cx - 9, 17, 18, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 6;
    drawRoundedRectPath(ctx, cx - 5, 21, 10, 3, 1.5);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    // Side-profile curved glass visor
    const vx = dir === 'E' ? cx + 1 : cx - 17;
    ctx.fillStyle = '#051524';
    drawRoundedRectPath(ctx, vx, 19, 16, 11, 5);
    ctx.fill();
    ctx.fillStyle = '#00F0FF';
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 8;
    drawRoundedRectPath(ctx, dir === 'E' ? vx + 4 : vx + 1.5, 23.2, 10.5, 3, 1.5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    drawRoundedRectPath(ctx, dir === 'E' ? vx + 3 : vx + 4, 20.4, 7, 2, 1);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Renders the 2x supersampled sculpted pearl-ceramic & brushed-titanium TEMI chassis.
 * Dynamic live facial expressions (blinking eyes, smile, alert optics, scanning ring)
 * are drawn on top each frame inside the curved dark-glass faceplate.
 */
function renderRealisticTemiChassis(ctx: CanvasRenderingContext2D, mood: TemiMood) {
  const cx = 58;
  const pal = MOOD_PALETTE[mood];

  // 1. Soft Anti-Gravity Downward Plasma Cone
  const coneGrad = ctx.createLinearGradient(cx, 88, cx, 128);
  coneGrad.addColorStop(0, pal.rim);
  coneGrad.addColorStop(0.45, pal.glow);
  coneGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 11, 90);
  ctx.lineTo(cx + 11, 90);
  ctx.lineTo(cx + 25, 126);
  ctx.lineTo(cx - 25, 126);
  ctx.closePath();
  ctx.fill();

  // 2. Sculpted Floating Aerodynamic Wing-Stabilizers (Left & Right)
  for (const side of [-1, 1]) {
    ctx.save();
    const wx = cx + side * 26;
    const wingGrad = ctx.createLinearGradient(wx - 7, 50, wx + 7, 84);
    wingGrad.addColorStop(0, '#EDF4FF');
    wingGrad.addColorStop(0.55, '#9FB2C9');
    wingGrad.addColorStop(1, '#314157');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(cx + side * 19, 53);
    ctx.quadraticCurveTo(cx + side * 34, 58, cx + side * 30, 82);
    ctx.quadraticCurveTo(cx + side * 22, 86, cx + side * 18, 72);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = pal.core;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Contoured Matte-Obsidian Inner Frame + Pearl-Ceramic Sculpted Torso
  const torsoGrad = ctx.createRadialGradient(cx - 5, 58, 3, cx, 68, 26);
  torsoGrad.addColorStop(0, '#FFFFFF');
  torsoGrad.addColorStop(0.45, '#D2DFEE');
  torsoGrad.addColorStop(0.8, '#667A96');
  torsoGrad.addColorStop(1, '#1E2838');
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 16, 51);
  ctx.quadraticCurveTo(cx, 47, cx + 16, 51);
  ctx.lineTo(cx + 12, 86);
  ctx.quadraticCurveTo(cx, 94, cx - 12, 86);
  ctx.closePath();
  ctx.fill();

  // Brushed titanium clavicle & collar armor (matching TEMI's realistic portrait!)
  const collarGrad = ctx.createLinearGradient(cx - 15, 48, cx + 15, 62);
  collarGrad.addColorStop(0, '#1B2230');
  collarGrad.addColorStop(0.5, '#090C12');
  collarGrad.addColorStop(1, '#1F2838');
  ctx.fillStyle = collarGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 14, 49);
  ctx.quadraticCurveTo(cx, 62, cx + 14, 49);
  ctx.lineTo(cx + 11, 58);
  ctx.quadraticCurveTo(cx, 67, cx - 11, 58);
  ctx.closePath();
  ctx.fill();

  // Glowing Chest Reactor Core Jewel
  ctx.fillStyle = pal.core;
  ctx.shadowColor = pal.core;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(cx, 70, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx - 1.2, 68.8, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Lower Propulsion Ring
  ctx.strokeStyle = pal.core;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, 91, 14, 4.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 4. Articulated Titanium Neck Joint
  ctx.fillStyle = '#202A3A';
  drawRoundedRectPath(ctx, cx - 6, 42, 12, 10, 4);
  ctx.fill();

  // 5. Sculpted Humanoid Pearl-Ceramic Head Dome (PBR radial gradient + subtle hair/crown contour)
  const headGrad = ctx.createRadialGradient(cx - 7, 17, 3, cx, 27, 25);
  headGrad.addColorStop(0, '#FFFFFF');
  headGrad.addColorStop(0.4, '#E0EAF6');
  headGrad.addColorStop(0.78, '#8DA1BC');
  headGrad.addColorStop(1, '#2D3A4F');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, 27, 22, 19.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sleek dark-obsidian crown cap accent (echoing TEMI's realistic dark hair silhouette!)
  const crownGrad = ctx.createLinearGradient(cx - 18, 8, cx + 18, 22);
  crownGrad.addColorStop(0, '#1D2430');
  crownGrad.addColorStop(0.5, '#0B0E14');
  crownGrad.addColorStop(1, '#1B2330');
  ctx.fillStyle = crownGrad;
  ctx.beginPath();
  ctx.ellipse(cx, 13.5, 19, 8.5, 0, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(cx, 18, cx - 19, 13.5);
  ctx.fill();

  // Side optical ear receivers with mood LEDs
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#253145';
    drawRoundedRectPath(ctx, cx + side * 21 - 2.5, 22, 5, 11, 2.5);
    ctx.fill();
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.arc(cx + side * 21, 27.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Curved High-Contrast Obsidian Expression Faceplate
  const faceGrad = ctx.createLinearGradient(cx - 16, 17, cx + 16, 41);
  faceGrad.addColorStop(0, '#05080F');
  faceGrad.addColorStop(0.5, pal.visorTint);
  faceGrad.addColorStop(1, '#020408');
  ctx.fillStyle = faceGrad;
  drawRoundedRectPath(ctx, cx - 17, 17.5, 34, 22, 10.5);
  ctx.fill();

  ctx.strokeStyle = pal.core;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Realistic curved glass highlight arc across upper faceplate
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx - 4, 21.5, 11, 3, -0.14, 0, Math.PI * 2);
  ctx.fill();
}
