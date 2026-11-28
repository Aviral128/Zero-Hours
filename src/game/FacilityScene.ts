import Phaser from 'phaser';
import type { ChallengeOutcome, GraphicsPreset, SectorMapDef } from '../shared/types.ts';
import type { TemiMood } from '../shared/temiExpressions.ts';
import type { VfxEvent } from '../store/gameStore.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { ensureRealisticCharacterTextures } from './RealisticModels.ts';

export interface FacilitySceneCallbacks {
  onInteractChallenge: (challengeId: string) => void;
  onUseElevator: (targetChapter: number) => void;
  onCheckpoint: (x: number, y: number, roomId?: string) => void;
  onOpenSettings: () => void;
  onNearbyPromptChange: (prompt: string | null) => void;
  onPlayerPositionChange: (x: number, y: number, roomId: string) => void;
}

export interface FacilityDynamicState {
  map: SectorMapDef;
  spawnX: number;
  spawnY: number;
  completedChallenges: string[];
  challengeOutcomes: Record<string, ChallengeOutcome>;
  completedObstacles: number[];
  completedChapters: number[];
  graphicsPreset: GraphicsPreset;
  inputLocked: boolean;
  lastVfxEvent: VfxEvent | null;
  temiMood?: TemiMood;
}

interface StationBadgeVisual {
  indicator: Phaser.GameObjects.Arc;
  ring: Phaser.GameObjects.Arc;
  screenGfx: Phaser.GameObjects.Graphics;
  statusTag: Phaser.GameObjects.Text;
  x: number;
  y: number;
}

interface AnimatedFloorTurbine {
  gfx: Phaser.GameObjects.Graphics;
  speed: number;
}

interface HoloPropOrb {
  gfx: Phaser.GameObjects.Graphics;
  cx: number;
  cy: number;
  radius: number;
  phase: number;
}

interface ShockwaveRing {
  ring: Phaser.GameObjects.Arc;
  life: number;
  maxLife: number;
  maxRadius: number;
}

export class FacilityScene extends Phaser.Scene {
  private callbacks!: FacilitySceneCallbacks;
  private state!: FacilityDynamicState;

  private playerContainer!: Phaser.GameObjects.Container;
  private playerSprite!: Phaser.GameObjects.Image;
  private playerShadow!: Phaser.GameObjects.Image;
  private playerFlashlightCone!: Phaser.GameObjects.Image;
  private playerAmbientHalo!: Phaser.GameObjects.Arc;
  private walkPhase = 0;
  private facing: 'N' | 'S' | 'E' | 'W' = 'S';
  private facingAngle = Math.PI / 2;
  private lastFootDustAt = 0;

  // Floating Expressive Realistic TEMI Android Companion
  private temiContainer!: Phaser.GameObjects.Container;
  private temiChassisContainer!: Phaser.GameObjects.Container;
  private temiSprite!: Phaser.GameObjects.Image;
  private temiFaceGfx!: Phaser.GameObjects.Graphics;
  private temiFloorPool!: Phaser.GameObjects.Image;
  private temiShadow!: Phaser.GameObjects.Image;
  private temiEmoteTag!: Phaser.GameObjects.Text;
  private temiLastMood: TemiMood = 'CALM';
  private temiOverrideMood: TemiMood | null = null;
  private temiMoodUntil = 0;

  private keys!: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    shift: Phaser.Input.Keyboard.Key;
    e: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    esc: Phaser.Input.Keyboard.Key;
  };

  // Mouse click-to-move & hold-to-steer state
  private mouseTarget: { x: number; y: number } | null = null;
  private mouseHolding = false;
  private blockedTime = 0;
  private pendingInteract:
    | { type: 'CHALLENGE'; id: string; x: number; y: number }
    | { type: 'ELEVATOR'; targetChapter: number; x: number; y: number }
    | null = null;
  private moveMarkerRing?: Phaser.GameObjects.Arc;
  private moveMarkerDot?: Phaser.GameObjects.Arc;
  private movePathGfx?: Phaser.GameObjects.Graphics;
  private guidePathGfx?: Phaser.GameObjects.Graphics;
  private activeObjectiveBeacon?: Phaser.GameObjects.Arc;

  private wallRects: Phaser.Geom.Rectangle[] = [];
  private doorGraphics = new Map<
    string,
    {
      rect: Phaser.Geom.Rectangle;
      leftPanel: Phaser.GameObjects.Container;
      rightPanel: Phaser.GameObjects.Container;
      statusText: Phaser.GameObjects.Text;
      open: boolean;
      orientation: 'H' | 'V';
      width: number;
      height: number;
      cx: number;
      cy: number;
    }
  >();
  private stationBadges = new Map<string, StationBadgeVisual>();
  private elevatorVisual?: {
    x: number;
    y: number;
    ring: Phaser.GameObjects.Arc;
    irisGfx: Phaser.GameObjects.Graphics;
    label: Phaser.GameObjects.Text;
    unlocked: boolean;
    targetChapter: number;
  };
  private proximityReticle?: Phaser.GameObjects.Arc;
  private temporalOuterRing?: Phaser.GameObjects.Graphics;
  private temporalInnerRing?: Phaser.GameObjects.Graphics;
  private floorTurbines: AnimatedFloorTurbine[] = [];
  private holoPropOrbs: HoloPropOrb[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private ambientParticles: Array<{ dot: Phaser.GameObjects.Arc; vx: number; vy: number; baseAlpha: number }> = [];
  private vfxBursts: Array<{ dot: Phaser.GameObjects.Arc; vx: number; vy: number; life: number; maxLife: number }> = [];
  private parallaxBg?: Phaser.GameObjects.TileSprite;
  private parallaxMidBg?: Phaser.GameObjects.TileSprite;
  private resizeHandler?: (gameSize: Phaser.Structs.Size) => void;

  private lastCheckpointAt = 0;
  private lastReportedRoom = '';
  private lastPrompt: string | null = null;
  private lastHandledVfxTs = 0;
  private nearestTarget:
    | { type: 'CHALLENGE'; id: string; label: string; x: number; y: number }
    | { type: 'ELEVATOR'; targetChapter: number; label: string; x: number; y: number }
    | null = null;

  constructor() {
    super('FacilityScene');
  }

  initData(state: FacilityDynamicState, callbacks: FacilitySceneCallbacks) {
    this.state = state;
    this.callbacks = callbacks;
  }

  create() {
    if (!this.state) return;
    this.ensureNonCubeTextures();
    ensureRealisticCharacterTextures(this);
    this.buildWorld();
    this.setupControls();
    this.applyCameraBounds();
    this.cameras.main.startFollow(this.playerContainer, true, 0.12, 0.12);
    this.cameras.main.setFollowOffset(0, -14);
    this.cameras.main.setBackgroundColor('#020306');

    if (this.resizeHandler) {
      this.scale.off('resize', this.resizeHandler);
    }
    this.resizeHandler = () => {
      this.applyCameraBounds();
      this.syncParallaxViewport();
    };
    this.scale.on('resize', this.resizeHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.resizeHandler) {
        this.scale.off('resize', this.resizeHandler);
        this.resizeHandler = undefined;
      }
    });
  }

  private applyCameraBounds() {
    if (!this.sys || !this.sys.isActive() || !this.state || !this.cameras?.main) return;
    const cam = this.cameras.main;
    const vw = cam.width || this.scale?.width || 1280;
    const vh = cam.height || this.scale?.height || 720;
    // Generous HUD-safe overscroll margins so the background & camera ALWAYS keep moving with the player,
    // even near the top wall, bottom wall, or side walls — preventing HUD overlap.
    const sidePad = Math.max(300, Math.round(vw * 0.42));
    const topPad = Math.max(280, Math.round(vh * 0.44));
    const bottomPad = Math.max(260, Math.round(vh * 0.4));
    cam.setBounds(
      -sidePad,
      -topPad,
      this.state.map.width + sidePad * 2,
      this.state.map.height + topPad + bottomPad
    );
  }

  private syncParallaxViewport() {
    if (!this.sys || !this.sys.isActive()) return;
    const w = this.scale?.width || 1280;
    const h = this.scale?.height || 720;
    if (this.parallaxBg) {
      this.parallaxBg.setPosition(w / 2, h / 2);
      this.parallaxBg.setSize(w + 64, h + 64);
    }
    if (this.parallaxMidBg) {
      this.parallaxMidBg.setPosition(w / 2, h / 2);
      this.parallaxMidBg.setSize(w + 64, h + 64);
    }
  }

  /**
   * Generate seamless organic/hexagonal/curved architectural floor surfaces
   * (ZERO boxy square cube tiles!) so every chamber feels sculpted & realistic.
   */
  private ensureNonCubeTextures() {
    // 1. LAB: Smooth dark slate architectural terrazzo with subtle radial sheen & diagonal brushed grain
    if (!this.textures.exists('deck_LAB')) {
      const w = 160;
      const h = 160;
      const tex = this.textures.createCanvas('deck_LAB', w, h);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(80, 80, 10, 80, 80, 118);
        grad.addColorStop(0, '#142238');
        grad.addColorStop(0.65, '#0e192b');
        grad.addColorStop(1, '#09111f');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Diagonal micro-brushed metallic weave (not square boxes)
        ctx.strokeStyle = 'rgba(130, 195, 255, 0.032)';
        ctx.lineWidth = 1;
        for (let i = -h; i < w + h; i += 14) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + h, h);
          ctx.stroke();
        }
        // Soft curved acoustic arc inlays
        ctx.strokeStyle = 'rgba(60, 224, 255, 0.06)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(80, 80, 56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 56, 0, Math.PI / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w, h, 56, Math.PI, Math.PI * 1.5);
        ctx.stroke();

        // Subtle stone/alloy speckles
        ctx.fillStyle = 'rgba(180, 220, 255, 0.035)';
        for (let i = 0; i < 42; i++) {
          const sx = ((i * 53 + 17) % w);
          const sy = ((i * 97 + 29) % h);
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 2) + 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
        tex.refresh();
      }
    }

    // 2. STEEL: Seamless Hexagonal Honeycomb Aerospace Decking (zero cubes!)
    if (!this.textures.exists('deck_STEEL')) {
      const r = 26;
      const dx = r * 1.5;
      const dy = Math.sqrt(3) * r;
      const w = Math.round(dx * 2);
      const h = Math.round(dy);
      const tex = this.textures.createCanvas('deck_STEEL', w, h);
      if (tex) {
        const ctx = tex.getContext();
        ctx.fillStyle = '#0c1524';
        ctx.fillRect(0, 0, w, h);

        const drawHex = (cx: number, cy: number) => {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI / 3) * i;
            const px = cx + Math.cos(ang) * (r - 1.5);
            const py = cy + Math.sin(ang) * (r - 1.5);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          const hg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
          hg.addColorStop(0, '#16253c');
          hg.addColorStop(0.55, '#101c2f');
          hg.addColorStop(1, '#09101d');
          ctx.fillStyle = hg;
          ctx.fill();
          ctx.strokeStyle = 'rgba(62, 114, 175, 0.24)';
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Tiny central hex core dimple
          ctx.fillStyle = 'rgba(60, 224, 255, 0.08)';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        };

        const centers = [
          [0, 0],
          [w, 0],
          [0, h],
          [w, h],
          [dx, dy / 2],
          [0, dy],
          [w, dy],
          [dx, -dy / 2],
          [dx, dy * 1.5],
        ];
        for (const [cx, cy] of centers) drawHex(cx, cy);
        tex.refresh();
      }
    }

    // 3. GLASS: Luminous Curved Observation Glass Deck over Deep Sub-Floor Conduits
    if (!this.textures.exists('deck_GLASS')) {
      const w = 180;
      const h = 180;
      const tex = this.textures.createCanvas('deck_GLASS', w, h);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#10243d');
        grad.addColorStop(0.5, '#0c1c31');
        grad.addColorStop(1, '#091527');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Sweeping sine fiber-optic conduits beneath translucent floor
        ctx.strokeStyle = 'rgba(53, 217, 255, 0.14)';
        ctx.lineWidth = 2;
        for (const yOff of [45, 135]) {
          ctx.beginPath();
          for (let x = 0; x <= w; x += 6) {
            const y = yOff + Math.sin((x / w) * Math.PI * 2) * 14;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        // Soft curved glass specular ribbons
        ctx.strokeStyle = 'rgba(180, 240, 255, 0.05)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-20, 40);
        ctx.quadraticCurveTo(90, 80, 200, 20);
        ctx.stroke();
        tex.refresh();
      }
    }

    // 4. CORRIDOR: Swept Angled Chevron Decking with Braided Cable Channels
    if (!this.textures.exists('deck_CORRIDOR')) {
      const w = 128;
      const h = 128;
      const tex = this.textures.createCanvas('deck_CORRIDOR', w, h);
      if (tex) {
        const ctx = tex.getContext();
        ctx.fillStyle = '#0b1322';
        ctx.fillRect(0, 0, w, h);

        // Smooth chevron ribs (no cubes!)
        ctx.strokeStyle = 'rgba(72, 114, 173, 0.16)';
        ctx.lineWidth = 2;
        for (let y = -64; y < h + 64; y += 24) {
          ctx.beginPath();
          ctx.moveTo(0, y + 18);
          ctx.lineTo(w / 2, y);
          ctx.lineTo(w, y + 18);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(60, 224, 255, 0.05)';
        ctx.lineWidth = 1;
        for (let y = -64; y < h + 64; y += 24) {
          ctx.beginPath();
          ctx.moveTo(0, y + 21);
          ctx.lineTo(w / 2, y + 3);
          ctx.lineTo(w, y + 21);
          ctx.stroke();
        }
        tex.refresh();
      }
    }

    // 5. REACTOR: Deep Obsidian Concentric Ring Containment Deck
    if (!this.textures.exists('deck_REACTOR')) {
      const w = 180;
      const h = 180;
      const tex = this.textures.createCanvas('deck_REACTOR', w, h);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createRadialGradient(90, 90, 8, 90, 90, 128);
        grad.addColorStop(0, '#1c1b3c');
        grad.addColorStop(0.55, '#12142d');
        grad.addColorStop(1, '#090b1b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(139, 92, 246, 0.16)';
        ctx.lineWidth = 1.4;
        for (const rad of [28, 56, 84]) {
          ctx.beginPath();
          ctx.arc(90, 90, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Radial spoke ribs
        ctx.strokeStyle = 'rgba(60, 224, 255, 0.08)';
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(90 + Math.cos(a) * 28, 90 + Math.sin(a) * 28);
          ctx.lineTo(90 + Math.cos(a) * 86, 90 + Math.sin(a) * 86);
          ctx.stroke();
        }
        tex.refresh();
      }
    }

    // 6. Deep Subterranean Parallax Void Backdrop (moves with player camera for 2.5D depth)
    if (!this.textures.exists('subterranean_parallax_deep')) {
      const w = 256;
      const h = 256;
      const tex = this.textures.createCanvas('subterranean_parallax_deep', w, h);
      if (tex) {
        const ctx = tex.getContext();
        ctx.fillStyle = '#020409';
        ctx.fillRect(0, 0, w, h);

        // Soft radial depth cavern glow
        const rg = ctx.createRadialGradient(128, 128, 12, 128, 128, 150);
        rg.addColorStop(0, 'rgba(0, 240, 255, 0.045)');
        rg.addColorStop(0.6, 'rgba(10, 22, 42, 0.08)');
        rg.addColorStop(1, 'rgba(2, 4, 9, 0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);

        // Diagonal deep structural support trusses (organic architectural framing, no boxy tiles)
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.055)';
        ctx.lineWidth = 1.2;
        for (let i = -h; i < w + h; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + h, h);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.04)';
        for (let i = -h; i < w + h; i += 128) {
          ctx.beginPath();
          ctx.moveTo(i + h, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
        }

        // Deep subterranean recessed conduit arcs
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.075)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(128, 128, 72, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle atmospheric nodes
        ctx.fillStyle = 'rgba(0, 240, 255, 0.16)';
        const nodes = [
          [42, 54],
          [198, 72],
          [94, 196],
          [214, 210],
          [128, 128],
        ];
        for (const [nx, ny] of nodes) {
          ctx.beginPath();
          ctx.arc(nx, ny, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        tex.refresh();
      }
    }

    if (!this.textures.exists('subterranean_parallax_mid')) {
      const w = 320;
      const h = 320;
      const tex = this.textures.createCanvas('subterranean_parallax_mid', w, h);
      if (tex) {
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, w, h);
        // Subtle hexagonal/chevron subterranean depth ribs
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 160);
        ctx.lineTo(80, 110);
        ctx.lineTo(240, 110);
        ctx.lineTo(320, 160);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 160);
        ctx.lineTo(80, 210);
        ctx.lineTo(240, 210);
        ctx.lineTo(320, 160);
        ctx.stroke();

        ctx.fillStyle = 'rgba(148, 226, 255, 0.14)';
        for (let i = 0; i < 6; i++) {
          const sx = (i * 59 + 28) % w;
          const sy = (i * 107 + 44) % h;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        tex.refresh();
      }
    }
  }

  private drawChamferedPolygon(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    cut: number,
    fill = true,
    stroke = false
  ) {
    const c = Math.min(cut, w * 0.35, h * 0.35);
    const pts = [
      new Phaser.Math.Vector2(x + c, y),
      new Phaser.Math.Vector2(x + w - c, y),
      new Phaser.Math.Vector2(x + w, y + c),
      new Phaser.Math.Vector2(x + w, y + h - c),
      new Phaser.Math.Vector2(x + w - c, y + h),
      new Phaser.Math.Vector2(x + c, y + h),
      new Phaser.Math.Vector2(x, y + h - c),
      new Phaser.Math.Vector2(x, y + c),
    ];
    if (fill) g.fillPoints(pts, true);
    if (stroke) g.strokePoints(pts, true);
  }

  private buildWorld() {
    const map = this.state.map;
    this.wallRects = [];
    this.doorGraphics.clear();
    this.stationBadges.clear();
    this.floorTurbines = [];
    this.holoPropOrbs = [];
    this.shockwaves = [];
    this.ambientParticles = [];
    this.vfxBursts = [];

    const accentColor = Phaser.Display.Color.HexStringToColor(map.accentHex).color;

    // 1. Moving Multi-Layer Subterranean Parallax Backdrop + Sector Hull Frame + Sculpted Room Decks
    const viewW = this.scale.width || 1280;
    const viewH = this.scale.height || 720;
    this.parallaxBg = this.add
      .tileSprite(viewW / 2, viewH / 2, viewW + 64, viewH + 64, 'subterranean_parallax_deep')
      .setScrollFactor(0)
      .setDepth(-3);
    this.parallaxMidBg = this.add
      .tileSprite(viewW / 2, viewH / 2, viewW + 64, viewH + 64, 'subterranean_parallax_mid')
      .setScrollFactor(0)
      .setAlpha(0.75)
      .setDepth(-2);

    const bgGfx = this.add.graphics().setDepth(0);
    // Recessed sector hull deck foundation with chamfered outer containment frame
    bgGfx.fillStyle(0x040710, 0.94);
    this.drawChamferedPolygon(bgGfx, -24, -24, map.width + 48, map.height + 48, 46, true, false);
    bgGfx.lineStyle(3, accentColor, 0.35);
    this.drawChamferedPolygon(bgGfx, -24, -24, map.width + 48, map.height + 48, 46, false, true);
    bgGfx.lineStyle(1.5, 0x1a2840, 0.85);
    this.drawChamferedPolygon(bgGfx, -12, -12, map.width + 24, map.height + 24, 38, false, true);

    const floorDetailGfx = this.add.graphics().setDepth(2);

    for (const room of map.rooms) {
      const texKey = `deck_${room.floorTone}`;
      if (this.textures.exists(texKey)) {
        this.add
          .tileSprite(room.x + room.width / 2, room.y + room.height / 2, room.width, room.height, texKey)
          .setDepth(1);
      } else {
        bgGfx.fillStyle(0x0e1828, 1);
        bgGfx.fillRect(room.x, room.y, room.width, room.height);
      }

      // Soft volumetric overhead lighting ellipses
      const lightCols = Math.max(1, Math.floor(room.width / 320));
      for (let lc = 0; lc < lightCols; lc++) {
        const lx = room.x + ((lc + 0.5) * room.width) / lightCols;
        const ly = room.y + room.height * 0.5;
        this.add.ellipse(lx, ly, 310, 210, accentColor, 0.055).setDepth(2);
        this.add.ellipse(lx, ly, 130, 88, 0xffffff, 0.028).setDepth(2);
      }

      // Chamfered octagonal chamber perimeter inlay (replaces boxy square borders!)
      floorDetailGfx.lineStyle(2, accentColor, 0.34);
      this.drawChamferedPolygon(floorDetailGfx, room.x + 12, room.y + 12, room.width - 24, room.height - 24, 34, false, true);
      floorDetailGfx.lineStyle(1, 0x050914, 0.72);
      this.drawChamferedPolygon(floorDetailGfx, room.x + 16, room.y + 16, room.width - 32, room.height - 32, 32, false, true);

      // Decorative chamfered architectural corner wedges so rooms look octagonal & engineered
      const wedge = 28;
      floorDetailGfx.fillStyle(0x0c1526, 0.9);
      const corners: Array<[number, number, number, number, number, number]> = [
        [room.x, room.y, room.x + wedge, room.y, room.x, room.y + wedge],
        [room.x + room.width, room.y, room.x + room.width - wedge, room.y, room.x + room.width, room.y + wedge],
        [room.x, room.y + room.height, room.x + wedge, room.y + room.height, room.x, room.y + room.height - wedge],
        [
          room.x + room.width,
          room.y + room.height,
          room.x + room.width - wedge,
          room.y + room.height,
          room.x + room.width,
          room.y + room.height - wedge,
        ],
      ];
      for (const [x1, y1, x2, y2, x3, y3] of corners) {
        floorDetailGfx.fillTriangle(x1, y1, x2, y2, x3, y3);
        floorDetailGfx.lineStyle(1.5, accentColor, 0.42);
        floorDetailGfx.lineBetween(x2, y2, x3, y3);
      }

      // Circular recessed floor ventilation turbine in each chamber center
      const tcx = room.x + room.width * 0.5;
      const tcy = room.y + room.height * 0.5;
      floorDetailGfx.fillStyle(0x050a14, 0.78);
      floorDetailGfx.fillCircle(tcx, tcy, 44);
      floorDetailGfx.lineStyle(2, 0x264066, 0.85);
      floorDetailGfx.strokeCircle(tcx, tcy, 44);
      floorDetailGfx.lineStyle(1.2, accentColor, 0.4);
      floorDetailGfx.strokeCircle(tcx, tcy, 36);

      const fanGfx = this.add.graphics({ x: tcx, y: tcy }).setDepth(2.4);
      fanGfx.fillStyle(0x182b47, 0.92);
      for (let b = 0; b < 6; b++) {
        const a = (b * Math.PI) / 3;
        fanGfx.fillTriangle(
          0,
          0,
          Math.cos(a) * 32,
          Math.sin(a) * 32,
          Math.cos(a + 0.34) * 28,
          Math.sin(a + 0.34) * 28
        );
      }
      fanGfx.fillStyle(0x0d1b30, 1);
      fanGfx.fillCircle(0, 0, 9);
      fanGfx.lineStyle(1.4, accentColor, 0.7);
      fanGfx.strokeCircle(0, 0, 9);
      this.floorTurbines.push({ gfx: fanGfx, speed: room.floorTone === 'REACTOR' ? 1.15 : 0.58 });

      // Translucent radial floor safety grate ring over turbine
      const grateGfx = this.add.graphics().setDepth(2.6);
      grateGfx.lineStyle(1.2, 0x3b5882, 0.38);
      grateGfx.strokeCircle(tcx, tcy, 22);
      grateGfx.lineBetween(tcx - 42, tcy, tcx + 42, tcy);
      grateGfx.lineBetween(tcx, tcy - 42, tcx, tcy + 42);

      // Clean architectural chamber plate
      const roomIdx = map.rooms.indexOf(room) + 1;
      this.add
        .text(room.x + 34, room.y + 18, `CHAMBER 0${roomIdx} · ${room.name.toUpperCase()}`, {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: '#A9CBFA',
          backgroundColor: '#060D1EC8',
          padding: { x: 8, y: 3 },
        })
        .setDepth(4.5)
        .setAlpha(0.92);
    }

    // 1B. Curved Illuminated Architectural Walkways & Braided Floor Energy Conduits
    const walkwayGfx = this.add.graphics().setDepth(3);
    const drawCurvedCorridor = (x1: number, y1: number, x2: number, y2: number, width = 56) => {
      const horiz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
      const rx = horiz ? Math.min(x1, x2) - width / 2 : x1 - width / 2;
      const ry = horiz ? y1 - width / 2 : Math.min(y1, y2) - width / 2;
      const rw = horiz ? Math.abs(x2 - x1) + width : width;
      const rh = horiz ? width : Math.abs(y2 - y1) + width;

      walkwayGfx.fillStyle(0x081122, 0.56);
      walkwayGfx.fillRoundedRect(rx, ry, rw, rh, 26);

      // Twin braided energy conduit curves along walkway edges
      walkwayGfx.lineStyle(2, accentColor, 0.25);
      walkwayGfx.lineBetween(x1, y1, x2, y2);
      walkwayGfx.lineStyle(1.4, accentColor, 0.42);
      if (horiz) {
        walkwayGfx.lineBetween(Math.min(x1, x2), y1 - width / 2 + 5, Math.max(x1, x2), y1 - width / 2 + 5);
        walkwayGfx.lineBetween(Math.min(x1, x2), y1 + width / 2 - 5, Math.max(x1, x2), y1 + width / 2 - 5);
      } else {
        walkwayGfx.lineBetween(x1 - width / 2 + 5, Math.min(y1, y2), x1 - width / 2 + 5, Math.max(y1, y2));
        walkwayGfx.lineBetween(x1 + width / 2 - 5, Math.min(y1, y2), x1 + width / 2 - 5, Math.max(y1, y2));
      }

      // Smooth rounded light chevrons
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      walkwayGfx.lineStyle(2, accentColor, 0.42);
      for (let d = 56; d < dist - 40; d += 76) {
        const cx = x1 + Math.cos(angle) * d;
        const cy = y1 + Math.sin(angle) * d;
        const backX = cx - Math.cos(angle) * 8;
        const backY = cy - Math.sin(angle) * 8;
        const perpX = -Math.sin(angle) * 7;
        const perpY = Math.cos(angle) * 7;
        walkwayGfx.lineBetween(backX + perpX, backY + perpY, cx, cy);
        walkwayGfx.lineBetween(backX - perpX, backY - perpY, cx, cy);
      }
    };

    drawCurvedCorridor(170, 250, 1190, 250, 56);
    drawCurvedCorridor(1190, 250, 1190, 710, 56);
    drawCurvedCorridor(1190, 710, 180, 710, 56);

    // Circular junction hubs at corridor turns
    for (const [hx, hy] of [
      [1190, 250],
      [1190, 710],
    ]) {
      walkwayGfx.fillStyle(0x0c1930, 0.92);
      walkwayGfx.fillCircle(hx, hy, 34);
      walkwayGfx.lineStyle(2, accentColor, 0.55);
      walkwayGfx.strokeCircle(hx, hy, 34);
      walkwayGfx.strokeCircle(hx, hy, 18);
    }

    // Sweeping curved conduit cables linking walkway to each station pad
    walkwayGfx.lineStyle(1.6, accentColor, 0.24);
    for (const node of map.interactables) {
      const targetY = node.y < 480 ? 250 : 710;
      const midY = (targetY + node.y) * 0.5;
      const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(node.x, targetY),
        new Phaser.Math.Vector2(node.x + (node.x % 2 === 0 ? 18 : -18), midY),
        new Phaser.Math.Vector2(node.x, node.y)
      );
      curve.draw(walkwayGfx, 14);
      walkwayGfx.fillStyle(accentColor, 0.45);
      walkwayGfx.fillCircle(node.x, targetY, 3.2);
    }

    // Dynamic live waypoint guide trail + active objective floor beacon + mouse move trail
    this.guidePathGfx = this.add.graphics().setDepth(6);
    this.movePathGfx = this.add.graphics().setDepth(23);
    this.activeObjectiveBeacon = this.add
      .circle(0, 0, 38, accentColor, 0.08)
      .setStrokeStyle(2.5, accentColor, 0.9)
      .setDepth(21)
      .setVisible(false);

    // 2. Sculpted Aerospace Bulkhead Walls with Cylindrical Pressure Conduits & Curved Glass Partitions
    const wallGfx = this.add.graphics().setDepth(10);
    for (const w of map.walls) {
      this.wallRects.push(new Phaser.Geom.Rectangle(w.x, w.y, w.w, w.h));

      // Soft ambient occlusion shadow
      wallGfx.fillStyle(0x02040a, 0.62);
      wallGfx.fillRoundedRect(w.x + 7, w.y + 9, w.w, w.h, 8);

      if (w.glass) {
        // Panoramic armored glass partition with cylindrical support stanchions
        wallGfx.fillStyle(0x0f2744, 0.52);
        wallGfx.fillRoundedRect(w.x, w.y, w.w, w.h, 10);
        // Inner luminous glass sheen
        wallGfx.lineStyle(1.2, 0x7ae8ff, 0.34);
        if (w.w >= w.h) {
          for (let gx = w.x + 18; gx < w.x + w.w - 18; gx += 52) {
            wallGfx.lineBetween(gx, w.y + 4, gx + 14, w.y + w.h - 4);
            // Circular metal stanchion cap
            wallGfx.fillStyle(0x284369, 1);
            wallGfx.fillCircle(gx, w.y + w.h / 2, 5.5);
            wallGfx.lineStyle(1, 0x3ce0ff, 0.65);
            wallGfx.strokeCircle(gx, w.y + w.h / 2, 5.5);
            wallGfx.lineStyle(1.2, 0x7ae8ff, 0.34);
          }
        } else {
          for (let gy = w.y + 18; gy < w.y + w.h - 18; gy += 48) {
            wallGfx.lineBetween(w.x + 4, gy, w.x + w.w - 4, gy + 14);
            wallGfx.fillStyle(0x284369, 1);
            wallGfx.fillCircle(w.x + w.w / 2, gy, 5.5);
            wallGfx.lineStyle(1, 0x3ce0ff, 0.65);
            wallGfx.strokeCircle(w.x + w.w / 2, gy, 5.5);
            wallGfx.lineStyle(1.2, 0x7ae8ff, 0.34);
          }
        }
        wallGfx.lineStyle(2, 0x3ce0ff, 0.62);
        wallGfx.strokeRoundedRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2, 10);
      } else {
        // Sculpted chamfered armored bulkhead with pressure pipes & fiber-optic light rail
        wallGfx.fillStyle(0x141f34, 1);
        this.drawChamferedPolygon(wallGfx, w.x, w.y, w.w, w.h, 12, true, false);
        wallGfx.fillStyle(0x223454, 1);
        wallGfx.fillRoundedRect(w.x + 4, w.y + 4, Math.max(4, w.w - 8), Math.max(4, Math.min(14, w.h - 8)), 6);

        // Tubular pressure pipe running down centerline of thick walls
        if (w.w >= w.h && w.h >= 40) {
          wallGfx.fillStyle(0x2d446b, 0.9);
          wallGfx.fillRoundedRect(w.x + 14, w.y + w.h * 0.45, Math.max(8, w.w - 28), 8, 4);
          wallGfx.lineStyle(1.5, accentColor, 0.35);
          wallGfx.lineBetween(w.x + 18, w.y + w.h * 0.45 + 4, w.x + w.w - 18, w.y + w.h * 0.45 + 4);
          // Structural cylindrical collars along bulkhead
          for (let rx = w.x + 64; rx < w.x + w.w - 48; rx += 120) {
            wallGfx.fillStyle(0x1b2c47, 1);
            wallGfx.fillRoundedRect(rx - 7, w.y + 6, 14, w.h - 12, 5);
            wallGfx.fillStyle(accentColor, 0.55);
            wallGfx.fillCircle(rx, w.y + w.h * 0.5, 2.5);
          }
        } else if (w.h > w.w && w.w >= 40) {
          wallGfx.fillStyle(0x2d446b, 0.9);
          wallGfx.fillRoundedRect(w.x + w.w * 0.45, w.y + 14, 8, Math.max(8, w.h - 28), 4);
          wallGfx.lineStyle(1.5, accentColor, 0.35);
          wallGfx.lineBetween(w.x + w.w * 0.45 + 4, w.y + 18, w.x + w.w * 0.45 + 4, w.y + w.h - 18);
          for (let ry = w.y + 54; ry < w.y + w.h - 40; ry += 110) {
            wallGfx.fillStyle(0x1b2c47, 1);
            wallGfx.fillRoundedRect(w.x + 6, ry - 7, w.w - 12, 14, 5);
            wallGfx.fillStyle(accentColor, 0.55);
            wallGfx.fillCircle(w.x + w.w * 0.5, ry, 2.5);
          }
        }

        wallGfx.lineStyle(1.5, 0x35507a, 0.72);
        this.drawChamferedPolygon(wallGfx, w.x + 1, w.y + 1, w.w - 2, w.h - 2, 12, false, true);
      }
    }

    // 3. Sculpted Non-Cube Architectural Props (Cylinders, Elliptical Holo-Dais, Curved Arcs, Octagonal Columns)
    const propGfx = this.add.graphics().setDepth(15);
    for (const p of map.props) {
      this.wallRects.push(new Phaser.Geom.Rectangle(p.x, p.y, p.w, p.h));
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;

      if (p.kind === 'HOLO_TABLE') {
        // Elliptical floating holographic projection dais
        propGfx.fillStyle(0x02050c, 0.65);
        propGfx.fillEllipse(cx + 5, cy + 9, p.w + 8, p.h + 6);
        propGfx.fillStyle(0x13223b, 1);
        propGfx.fillEllipse(cx, cy, p.w, p.h);
        propGfx.lineStyle(2, 0x385785, 0.9);
        propGfx.strokeEllipse(cx, cy, p.w, p.h);
        propGfx.fillStyle(accentColor, 0.14);
        propGfx.fillEllipse(cx, cy, p.w * 0.8, p.h * 0.72);
        propGfx.lineStyle(1.5, accentColor, 0.78);
        propGfx.strokeEllipse(cx, cy, p.w * 0.78, p.h * 0.68);
        propGfx.lineStyle(1, 0x3ce0ff, 0.65);
        propGfx.strokeEllipse(cx, cy, p.w * 0.42, p.h * 0.36);

        // Animated floating orbital hologram node above table
        const orbGfx = this.add.graphics().setDepth(17);
        this.holoPropOrbs.push({
          gfx: orbGfx,
          cx,
          cy,
          radius: Math.min(p.w, p.h) * 0.34,
          phase: cx * 0.01,
        });
      } else if (p.kind === 'TANK') {
        // Cylindrical Cryo / Bio-Containment Glass Pod
        const r = Math.min(p.w, p.h) * 0.5;
        propGfx.fillStyle(0x02050c, 0.68);
        propGfx.fillEllipse(cx + 6, cy + 8, r * 2.15, r * 1.95);
        // Heavy circular titanium base ring
        propGfx.fillStyle(0x172840, 1);
        propGfx.fillCircle(cx, cy, r);
        propGfx.lineStyle(2.5, 0x3a5a87, 0.95);
        propGfx.strokeCircle(cx, cy, r);
        // Glowing cryo fluid core
        propGfx.fillStyle(0x0e3854, 1);
        propGfx.fillCircle(cx, cy, r * 0.78);
        propGfx.fillStyle(0x3ce0ff, 0.28);
        propGfx.fillCircle(cx, cy, r * 0.66);
        // Curved glass dome specular highlight + bubbles
        propGfx.fillStyle(0xc8f6ff, 0.55);
        propGfx.fillEllipse(cx - r * 0.26, cy - r * 0.26, r * 0.44, r * 0.24);
        propGfx.fillStyle(0x7ae8ff, 0.7);
        propGfx.fillCircle(cx + r * 0.2, cy + r * 0.14, 2.5);
        propGfx.fillCircle(cx - r * 0.08, cy + r * 0.26, 1.8);
        propGfx.lineStyle(1.6, 0x3ce0ff, 0.85);
        propGfx.strokeCircle(cx, cy, r * 0.78);
      } else if (p.kind === 'RING_BASE') {
        const r = p.w * 0.52;
        propGfx.fillStyle(0x02040a, 0.7);
        propGfx.fillCircle(cx + 5, cy + 7, r + 4);
        propGfx.fillStyle(0x151835, 1);
        propGfx.fillCircle(cx, cy, r);
        propGfx.lineStyle(3, 0x8b5cf6, 0.9);
        propGfx.strokeCircle(cx, cy, r - 3);
        propGfx.lineStyle(1.8, 0x3ce0ff, 0.85);
        propGfx.strokeCircle(cx, cy, r - 13);
        propGfx.fillStyle(0x3ce0ff, 0.3);
        propGfx.fillCircle(cx, cy, 10);
      } else if (p.kind === 'SERVER') {
        // Curved / Chamfered Tapered Quantum Data Core Bank
        propGfx.fillStyle(0x02050c, 0.62);
        this.drawChamferedPolygon(propGfx, p.x + 5, p.y + 7, p.w, p.h, 12, true, false);
        propGfx.fillStyle(0x132036, 1);
        this.drawChamferedPolygon(propGfx, p.x, p.y, p.w, p.h, 12, true, false);
        propGfx.fillStyle(0x1f3354, 1);
        this.drawChamferedPolygon(propGfx, p.x + 4, p.y + 4, p.w - 8, p.h * 0.42, 8, true, false);
        propGfx.lineStyle(1.5, 0x3c5d8c, 0.9);
        this.drawChamferedPolygon(propGfx, p.x, p.y, p.w, p.h, 12, false, true);
        // Glowing plasma fiber optic ribs + circular diagnostic diodes
        propGfx.lineStyle(2, accentColor, 0.65);
        propGfx.lineBetween(p.x + 14, cy + 5, p.x + p.w - 14, cy + 5);
        propGfx.lineStyle(1.5, 0x8b5cf6, 0.55);
        propGfx.lineBetween(p.x + 18, cy + 12, p.x + p.w - 18, cy + 12);
        propGfx.fillStyle(0x3ce0ff, 0.95);
        propGfx.fillCircle(p.x + 16, p.y + 11, 2.5);
        propGfx.fillStyle(0x4ade80, 0.95);
        propGfx.fillCircle(p.x + 26, p.y + 11, 2.5);
        propGfx.fillStyle(0xa78bfa, 0.95);
        propGfx.fillCircle(p.x + 36, p.y + 11, 2.5);
      } else if (p.kind === 'DESK') {
        // Curved Ergonomic Arc Lab Console (zero boxy desk!)
        propGfx.fillStyle(0x02050c, 0.6);
        propGfx.fillEllipse(cx + 5, cy + 8, p.w + 4, p.h + 6);
        propGfx.fillStyle(0x17263f, 1);
        propGfx.fillRoundedRect(p.x, p.y, p.w, p.h, 22);
        propGfx.fillStyle(0x213659, 1);
        propGfx.fillRoundedRect(p.x + 5, p.y + 4, p.w - 10, p.h * 0.45, 14);
        propGfx.lineStyle(1.5, 0x3ce0ff, 0.52);
        propGfx.strokeRoundedRect(p.x, p.y, p.w, p.h, 22);
        // Dual angled holographic screen blades
        propGfx.fillStyle(0x3ce0ff, 0.28);
        propGfx.fillRoundedRect(cx - 28, cy - 8, 22, 10, 4);
        propGfx.fillRoundedRect(cx + 6, cy - 8, 22, 10, 4);
        propGfx.lineStyle(1.2, 0x3ce0ff, 0.8);
        propGfx.strokeRoundedRect(cx - 28, cy - 8, 22, 10, 4);
        propGfx.strokeRoundedRect(cx + 6, cy - 8, 22, 10, 4);
      } else if (p.kind === 'CRATE') {
        // Pressurized Octagonal Energy Capsule / Containment Drum (no square crates!)
        const rx = p.w * 0.48;
        const ry = p.h * 0.48;
        propGfx.fillStyle(0x02050c, 0.62);
        propGfx.fillEllipse(cx + 5, cy + 7, rx * 2.1, ry * 2.1);
        propGfx.fillStyle(0x182742, 1);
        this.drawChamferedPolygon(propGfx, p.x + 2, p.y + 2, p.w - 4, p.h - 4, 14, true, false);
        propGfx.lineStyle(1.8, 0x4b6b9c, 0.9);
        this.drawChamferedPolygon(propGfx, p.x + 2, p.y + 2, p.w - 4, p.h - 4, 14, false, true);
        // Circular pressure valve wheel on top
        propGfx.lineStyle(2, 0x3ce0ff, 0.72);
        propGfx.strokeCircle(cx, cy, Math.min(rx, ry) * 0.58);
        propGfx.fillStyle(0x3ce0ff, 0.35);
        propGfx.fillCircle(cx, cy, 4);
      } else {
        // Fluted Cylindrical / Octagonal Structural Energy Column (PILLAR)
        const r = Math.min(p.w, p.h) * 0.5;
        propGfx.fillStyle(0x02050c, 0.68);
        propGfx.fillCircle(cx + 6, cy + 9, r + 3);
        propGfx.fillStyle(0x16243d, 1);
        propGfx.fillCircle(cx, cy, r);
        propGfx.fillStyle(0x253b61, 1);
        propGfx.fillCircle(cx - 3, cy - 3, r * 0.76);
        propGfx.lineStyle(2, 0x486a9e, 0.95);
        propGfx.strokeCircle(cx, cy, r);
        propGfx.lineStyle(1.6, accentColor, 0.75);
        propGfx.strokeCircle(cx, cy, r * 0.52);
        propGfx.fillStyle(accentColor, 0.35);
        propGfx.fillCircle(cx, cy, 5);
      }
    }

    // Chapter 5 colossal counter-rotating Chronosphere gyro-rings
    if (map.chapterNumber === 5) {
      this.temporalOuterRing = this.add.graphics({ x: 515, y: 635 }).setDepth(5);
      this.temporalOuterRing.lineStyle(4, 0x3ce0ff, 0.6);
      this.temporalOuterRing.strokeCircle(0, 0, 148);
      this.temporalOuterRing.lineStyle(1.5, 0x3ce0ff, 0.28);
      this.temporalOuterRing.strokeCircle(0, 0, 166);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        this.temporalOuterRing.lineBetween(
          Math.cos(a) * 136,
          Math.sin(a) * 136,
          Math.cos(a) * 160,
          Math.sin(a) * 160
        );
      }

      this.temporalInnerRing = this.add.graphics({ x: 515, y: 635 }).setDepth(5);
      this.temporalInnerRing.lineStyle(3, 0x8b5cf6, 0.72);
      this.temporalInnerRing.strokeCircle(0, 0, 108);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        this.temporalInnerRing.lineBetween(
          Math.cos(a) * 96,
          Math.sin(a) * 96,
          Math.cos(a) * 116,
          Math.sin(a) * 116
        );
      }
    }

    // 4. Sculpted Hydraulic Blast Doors (Chamfered Interlocking Iris Leaves)
    for (const door of map.doors) {
      const isOpen = this.state.completedObstacles.includes(door.unlockAfterObstacle);
      const cx = door.x + door.width / 2;
      const cy = door.y + door.height / 2;

      const makeLeaf = (offsetX: number, offsetY: number, leafW: number, leafH: number) => {
        const leaf = this.add.container(cx + offsetX, cy + offsetY).setDepth(18);
        const g = this.add.graphics();
        g.fillStyle(0x132036, 0.97);
        this.drawChamferedPolygon(g, -leafW / 2, -leafH / 2, leafW, leafH, 8, true, false);
        g.fillStyle(0x223659, 1);
        g.fillRoundedRect(-leafW / 2 + 3, -leafH / 2 + 3, Math.max(4, leafW - 6), Math.max(4, Math.min(8, leafH - 6)), 4);
        g.lineStyle(1.8, isOpen ? 0x3ce0ff : 0xff4d73, 0.9);
        this.drawChamferedPolygon(g, -leafW / 2 + 1, -leafH / 2 + 1, leafW - 2, leafH - 2, 8, false, true);
        // Center hydraulic lock bar
        g.lineStyle(2, isOpen ? 0x3ce0ff : 0xff4d73, 0.55);
        g.lineBetween(-leafW / 2 + 6, 0, leafW / 2 - 6, 0);
        leaf.add(g);
        if (isOpen) leaf.setAlpha(0.14);
        return leaf;
      };

      const isH = door.orientation === 'H';
      const leftPanel = isH
        ? makeLeaf(-door.width / 4 - (isOpen ? door.width * 0.38 : 0), 0, door.width / 2, door.height)
        : makeLeaf(0, -door.height / 4 - (isOpen ? door.height * 0.38 : 0), door.width, door.height / 2);
      const rightPanel = isH
        ? makeLeaf(door.width / 4 + (isOpen ? door.width * 0.38 : 0), 0, door.width / 2, door.height)
        : makeLeaf(0, door.height / 4 + (isOpen ? door.height * 0.38 : 0), door.width, door.height / 2);

      const statusText = this.add
        .text(cx, cy, isOpen ? 'OPEN' : 'SEALED', {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: isOpen ? '#3CE0FF' : '#FF5C7C',
          backgroundColor: '#050914D8',
          padding: { x: 5, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(19);

      this.doorGraphics.set(door.id, {
        rect: new Phaser.Geom.Rectangle(door.x, door.y, door.width, door.height),
        leftPanel,
        rightPanel,
        statusText,
        open: isOpen,
        orientation: door.orientation,
        width: door.width,
        height: door.height,
        cx,
        cy,
      });
    }

    // 5. Sleek Sculpted Circular/Hexagonal Holographic Console Stations (20 per sector)
    for (const node of map.interactables) {
      const outcome = this.state.challengeOutcomes?.[node.challengeId] || null;
      const resolved = Boolean(outcome) || this.state.completedChallenges.includes(node.challengeId);
      const isIncorrect = outcome === 'INCORRECT';

      const stationColor = !resolved ? 0xa78bfa : isIncorrect ? 0xfbbf24 : 0x3ce0ff;
      const ledColor = !resolved ? 0xff4d73 : isIncorrect ? 0xfbbf24 : 0x4ade80;

      const stationContainer = this.add.container(node.x, node.y).setDepth(22);

      // Circular recessed docking pad + curved sculpted terminal pod (zero square kiosk!)
      const pedestal = this.add.graphics();
      pedestal.fillStyle(0x02040a, 0.72);
      pedestal.fillEllipse(0, 14, 58, 28);
      pedestal.fillStyle(0x111e35, 1);
      pedestal.fillCircle(0, 0, 24);
      pedestal.lineStyle(1.5, 0x33507d, 0.9);
      pedestal.strokeCircle(0, 0, 24);
      // Curved top terminal visor shell
      pedestal.fillStyle(0x1b2d4d, 1);
      pedestal.fillRoundedRect(-20, -16, 40, 24, 11);
      pedestal.lineStyle(1.6, stationColor, 0.88);
      pedestal.strokeRoundedRect(-20, -16, 40, 24, 11);
      // Curved touch console arc
      pedestal.fillStyle(0x263d66, 1);
      pedestal.fillRoundedRect(-14, 6, 28, 7, 3.5);
      stationContainer.add(pedestal);

      const screenGfx = this.add.graphics();
      this.drawStationScreen(screenGfx, resolved, isIncorrect);
      stationContainer.add(screenGfx);

      const ring = this.add.circle(0, 0, 31, stationColor, resolved ? 0.06 : 0.13);
      ring.setStrokeStyle(1.5, stationColor, resolved ? 0.42 : 0.85);
      const indicator = this.add.circle(15, -10, 4, ledColor, 1);
      stationContainer.add([ring, indicator]);

      const statusSuffix = !resolved ? '' : isIncorrect ? ' [INCORRECT]' : ' [OK]';
      const statusTag = this.add
        .text(0, -35, `${node.challengeId} · ${node.label}${statusSuffix}`, {
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: '10.5px',
          fontStyle: 'bold',
          color: !resolved ? '#ECF5FF' : isIncorrect ? '#FCD34D' : '#67E8F9',
          backgroundColor: '#050914E0',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5);
      stationContainer.add(statusTag);

      ring.setInteractive({ useHandCursor: true });
      ring.on('pointerdown', () => {
        if (this.state.inputLocked) return;
        const dist = Phaser.Math.Distance.Between(this.playerContainer.x, this.playerContainer.y, node.x, node.y);
        if (dist <= 145) {
          this.callbacks.onInteractChallenge(node.challengeId);
        }
      });

      this.stationBadges.set(node.challengeId, {
        indicator,
        ring,
        screenGfx,
        statusTag,
        x: node.x,
        y: node.y,
      });
    }

    // 6. Circular Iris Hydraulic Sector Exit Elevator (Chapters 1–4)
    if (map.exitElevator) {
      const ev = map.exitElevator;
      const unlocked = this.state.completedObstacles.includes(ev.unlockAfterObstacle);
      const c = this.add.container(ev.x, ev.y).setDepth(20);
      const g = this.add.graphics();
      g.fillStyle(0x030712, 0.72);
      g.fillCircle(4, 6, 52);
      g.fillStyle(0x0d182d, 1);
      g.fillCircle(0, 0, 50);
      g.lineStyle(2.5, unlocked ? 0x3ce0ff : 0xff4d73, 0.92);
      g.strokeCircle(0, 0, 50);
      g.lineStyle(1.4, unlocked ? 0x4ade80 : 0xff4d73, 0.45);
      g.strokeCircle(0, 0, 39);
      c.add(g);

      const irisGfx = this.add.graphics();
      this.drawElevatorIris(irisGfx, unlocked);
      c.add(irisGfx);

      const ring = this.add.circle(0, 0, 31, unlocked ? 0x3ce0ff : 0xff4d73, 0.16);
      ring.setStrokeStyle(2, unlocked ? 0x3ce0ff : 0xff4d73, 0.85);
      const label = this.add
        .text(0, -64, unlocked ? `${ev.label} [ACTIVE]` : `${ev.label} [LOCKED]`, {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: unlocked ? '#4ADE80' : '#FF5C7C',
          backgroundColor: '#050914EB',
          padding: { x: 7, y: 2 },
        })
        .setOrigin(0.5);
      c.add([ring, label]);

      ring.setInteractive({ useHandCursor: true });
      ring.on('pointerdown', () => {
        if (this.state.inputLocked || !this.elevatorVisual?.unlocked) return;
        const dist = Phaser.Math.Distance.Between(this.playerContainer.x, this.playerContainer.y, ev.x, ev.y);
        if (dist <= 135) {
          this.callbacks.onUseElevator(ev.targetChapter);
        }
      });

      this.elevatorVisual = {
        x: ev.x,
        y: ev.y,
        ring,
        irisGfx,
        label,
        unlocked,
        targetChapter: ev.targetChapter,
      };
    }

    // Proximity interactive reticle
    this.proximityReticle = this.add
      .circle(0, 0, 38, 0x3ce0ff, 0.06)
      .setStrokeStyle(2, 0x3ce0ff, 0.9)
      .setDepth(21)
      .setVisible(false);

    // 7. Playable Realistic 2.5D Operator Character + Directional Volumetric Flashlight Cone
    this.playerContainer = this.add.container(this.state.spawnX, this.state.spawnY).setDepth(35);
    this.playerAmbientHalo = this.add.circle(0, 0, 118, 0x00f0ff, 0.045);
    this.playerFlashlightCone = this.add
      .image(0, -4, 'op_flashlight_cone')
      .setOrigin(0.06, 0.5)
      .setScale(0.92, 0.85)
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setRotation(this.facingAngle);
    this.playerShadow = this.add.image(0, 22, 'char_ground_shadow').setScale(0.56, 0.48).setAlpha(0.82);
    this.playerSprite = this.add.image(0, -4, 'op_S_0').setScale(0.54);
    this.playerContainer.add([
      this.playerAmbientHalo,
      this.playerFlashlightCone,
      this.playerShadow,
      this.playerSprite,
    ]);

    // 8. Expressive Realistic Hovering TEMI Android Companion hovering beside Operator
    this.temiContainer = this.add.container(this.state.spawnX - 46, this.state.spawnY - 26).setDepth(37);
    this.temiShadow = this.add.image(0, 28, 'char_ground_shadow').setScale(0.46, 0.36).setAlpha(0.65);
    this.temiFloorPool = this.add
      .image(0, 26, 'temi_pool_CALM')
      .setScale(0.72, 0.65)
      .setAlpha(0.72)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.temiChassisContainer = this.add.container(0, -6);
    this.temiSprite = this.add.image(0, 0, 'temi_model_CALM').setScale(0.54);
    this.temiFaceGfx = this.add.graphics();
    this.temiChassisContainer.add([this.temiSprite, this.temiFaceGfx]);
    this.temiEmoteTag = this.add
      .text(0, -46, 'TEMI', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: '9.5px',
        fontStyle: 'bold',
        color: '#00F0FF',
        backgroundColor: '#000000D8',
        padding: { x: 5, y: 1.5 },
      })
      .setOrigin(0.5);
    this.temiContainer.add([this.temiShadow, this.temiFloorPool, this.temiChassisContainer, this.temiEmoteTag]);
    this.temiLastMood = 'CALM';
    this.drawTemiCompanion(0);

    // Mouse Click-to-Move Floor Target Waypoint Marker
    this.moveMarkerRing = this.add
      .circle(0, 0, 16, 0x3ce0ff, 0.12)
      .setStrokeStyle(2, 0x3ce0ff, 0.85)
      .setDepth(24)
      .setVisible(false);
    this.moveMarkerDot = this.add.circle(0, 0, 3.5, 0x3ce0ff, 0.95).setDepth(25).setVisible(false);

    // 10. Atmospheric Drifting Temporal Energy Motes
    const particleCount = 72;
    for (let i = 0; i < particleCount; i++) {
      const baseAlpha = Phaser.Math.FloatBetween(0.14, 0.42);
      const dot = this.add
        .circle(
          Phaser.Math.Between(65, map.width - 65),
          Phaser.Math.Between(65, map.height - 65),
          Phaser.Math.FloatBetween(1.1, 2.5),
          i % 3 === 0 ? 0xa78bfa : 0x3ce0ff,
          baseAlpha
        )
        .setDepth(42);
      this.ambientParticles.push({
        dot,
        vx: Phaser.Math.FloatBetween(-12, 12),
        vy: Phaser.Math.FloatBetween(-14, -3),
        baseAlpha,
      });
    }
  }

  private drawElevatorIris(g: Phaser.GameObjects.Graphics, unlocked: boolean) {
    g.clear();
    const color = unlocked ? 0x3ce0ff : 0xff4d73;
    g.lineStyle(1.6, color, 0.65);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g.lineBetween(Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a + 0.4) * 34, Math.sin(a + 0.4) * 34);
    }
  }

  private drawStationScreen(g: Phaser.GameObjects.Graphics, resolved: boolean, isIncorrect: boolean) {
    g.clear();
    const screenColor = !resolved ? 0x1a1438 : isIncorrect ? 0x33200a : 0x0a2c3d;
    const lineColor = !resolved ? 0xa78bfa : isIncorrect ? 0xfbbf24 : 0x3ce0ff;
    g.fillStyle(screenColor, 1);
    g.fillRoundedRect(-14, -12, 24, 13, 5);
    g.fillStyle(lineColor, 0.9);
    g.fillRoundedRect(-11, -9, 12, 2.2, 1);
    g.fillRoundedRect(-11, -4.5, 18, 2.2, 1);
  }

  private updateOperatorVisual(stride: number, dir: 'N' | 'S' | 'E' | 'W', moving: boolean) {
    if (!this.playerSprite) return;
    const frameIdx = moving ? 1 + (Math.floor(stride * 1.45) % 5) : 0;
    const texKey = `op_${dir}_${frameIdx}`;
    if (this.playerSprite.texture.key !== texKey && this.textures.exists(texKey)) {
      this.playerSprite.setTexture(texKey);
    }
  }

  private getActiveTemiMood(): TemiMood {
    if (this.temiOverrideMood && this.time.now < this.temiMoodUntil) {
      return this.temiOverrideMood;
    }
    if (this.state?.temiMood) {
      return this.state.temiMood;
    }
    if (this.nearestTarget?.type === 'CHALLENGE') {
      return 'THINKING';
    }
    return 'CALM';
  }

  /**
   * Updates the 2x supersampled PBR-shaded hovering TEMI humanoid android model
   * and renders crisp live facial expressions directly inside her curved glass visor:
   * CALM (blinking cyan eyes + catchlights + subtle smile), HAPPY (emerald arched eyes + halo),
   * ALERT (sharp crimson-lit tactical optics + radar ring), THINKING (scanning violet-cyan optics + holo ring).
   */
  private drawTemiCompanion(t: number) {
    if (!this.temiChassisContainer || !this.temiFaceGfx || !this.temiSprite) return;
    const mood = this.getActiveTemiMood();

    if (mood !== this.temiLastMood) {
      this.temiLastMood = mood;
      const modelKey = `temi_model_${mood}`;
      const poolKey = `temi_pool_${mood}`;
      if (this.textures.exists(modelKey)) this.temiSprite.setTexture(modelKey);
      if (this.temiFloorPool && this.textures.exists(poolKey)) this.temiFloorPool.setTexture(poolKey);
    }

    const moodColor =
      mood === 'HAPPY'
        ? 0x00ff9d
        : mood === 'ALERT'
          ? 0xff2a5f
          : mood === 'THINKING'
            ? 0xc4b5fd
            : 0x00f0ff;

    const moodLabel =
      mood === 'HAPPY'
        ? 'TEMI ★'
        : mood === 'ALERT'
          ? 'TEMI !'
          : mood === 'THINKING'
            ? 'TEMI …'
            : 'TEMI';

    const labelHex =
      mood === 'HAPPY'
        ? '#00FF9D'
        : mood === 'ALERT'
          ? '#FF4D79'
          : mood === 'THINKING'
            ? '#C4B5FD'
            : '#00F0FF';

    if (this.temiEmoteTag) {
      this.temiEmoteTag.setText(moodLabel);
      this.temiEmoteTag.setColor(labelHex);
    }

    const hoverY =
      mood === 'HAPPY'
        ? -6 - Math.abs(Math.sin(t * 2.6)) * 6.5
        : mood === 'ALERT'
          ? -6 + Math.sin(t * 5.2) * 2
          : -6 + Math.sin(t * 1.45) * 3.8;

    const xShake = mood === 'ALERT' ? Math.sin(t * 10) * 1.1 : 0;
    this.temiChassisContainer.setPosition(xShake, hoverY);

    // Dynamic ground light pool & shadow scale inversely with hover altitude
    const altitudeFactor = 1 + (hoverY + 6) * 0.025;
    if (this.temiFloorPool) {
      this.temiFloorPool.setScale(0.74 * altitudeFactor, 0.62 * altitudeFactor);
      this.temiFloorPool.setAlpha(0.58 + 0.16 * Math.sin(t * 2.4));
    }
    if (this.temiShadow) {
      this.temiShadow.setScale(0.46 * altitudeFactor, 0.36 * altitudeFactor);
    }
    if (this.temiEmoteTag) {
      this.temiEmoteTag.y = hoverY - 40;
    }

    // Render crisp live facial expressions aligned inside TEMI's curved obsidian faceplate
    // (In 116x136 texture centered at (58,68) scaled by 0.54 -> faceplate center sits around y = -21.2)
    const g = this.temiFaceGfx;
    g.clear();
    const fy = -21.2;

    if (mood === 'CALM') {
      const blinkCycle = t % 4.0;
      const isBlinking = blinkCycle > 3.84;
      if (isBlinking) {
        g.fillStyle(moodColor, 0.95);
        g.fillRoundedRect(-6.2, fy - 1.2, 4.2, 1.3, 0.6);
        g.fillRoundedRect(2.0, fy - 1.2, 4.2, 1.3, 0.6);
      } else {
        // Luminous realistic glowing iris + specular white pupil catchlight
        g.fillStyle(moodColor, 0.32);
        g.fillCircle(-4.1, fy - 0.8, 3.1);
        g.fillCircle(4.1, fy - 0.8, 3.1);
        g.fillStyle(moodColor, 1);
        g.fillEllipse(-4.1, fy - 0.8, 4.0, 3.2);
        g.fillEllipse(4.1, fy - 0.8, 4.0, 3.2);
        g.fillStyle(0xffffff, 0.92);
        g.fillCircle(-4.7, fy - 1.5, 0.95);
        g.fillCircle(3.5, fy - 1.5, 0.95);
      }
      // Gentle calm holographic smile
      g.lineStyle(1.3, moodColor, 0.88);
      g.beginPath();
      g.arc(0, fy + 2.2, 2.7, 0.22, Math.PI - 0.22, false);
      g.strokePath();
    } else if (mood === 'HAPPY') {
      // Joyful emerald-cyan arched eyes + warm radiant smile + orbiting motes
      g.lineStyle(2.1, moodColor, 1);
      g.beginPath();
      g.arc(-4.1, fy + 0.5, 2.7, Math.PI + 0.28, -0.28, false);
      g.strokePath();
      g.beginPath();
      g.arc(4.1, fy + 0.5, 2.7, Math.PI + 0.28, -0.28, false);
      g.strokePath();
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.beginPath();
      g.arc(0, fy + 2.0, 3.2, 0.16, Math.PI - 0.16, false);
      g.strokePath();

      for (let i = 0; i < 3; i++) {
        const ang = t * 2.4 + (i * Math.PI * 2) / 3;
        g.fillStyle(i === 0 ? 0x00ff9d : 0x00f0ff, 0.9);
        g.fillCircle(Math.cos(ang) * 23, Math.sin(ang) * 11 - 12, 1.8);
      }
    } else if (mood === 'ALERT') {
      // Fierce crimson-lit tactical optics + pulsing alert halo
      g.fillStyle(moodColor, 1);
      g.fillTriangle(-6.8, fy - 2.6, -1.6, fy - 0.3, -5.6, fy + 0.9);
      g.fillTriangle(6.8, fy - 2.6, 1.6, fy - 0.3, 5.6, fy + 0.9);
      g.fillStyle(0xffffff, 0.85);
      g.fillCircle(-4.2, fy - 0.8, 0.8);
      g.fillCircle(4.2, fy - 0.8, 0.8);
      g.lineStyle(1.3, moodColor, 0.95);
      g.lineBetween(-3.2, fy + 3.2, -1.2, fy + 2.1);
      g.lineBetween(-1.2, fy + 2.1, 0, fy + 3.2);
      g.lineBetween(0, fy + 3.2, 1.2, fy + 2.1);
      g.lineBetween(1.2, fy + 2.1, 3.2, fy + 3.2);

      const pulseR = 19 + ((t * 16) % 16);
      g.lineStyle(1.5, 0xff2a5f, Math.max(0, 1 - (pulseR - 19) / 16));
      g.strokeCircle(0, -10, pulseR);
    } else {
      // THINKING: Smoothly scanning cyan-violet optics + orbiting holographic data ring above crown
      const glance = Math.sin(t * 2.2) * 2.1;
      g.fillStyle(moodColor, 0.35);
      g.fillCircle(-4.0 + glance, fy - 0.8, 2.8);
      g.fillCircle(4.0 + glance, fy - 0.8, 2.8);
      g.fillStyle(moodColor, 1);
      g.fillCircle(-4.0 + glance, fy - 0.8, 1.85);
      g.fillCircle(4.0 + glance, fy - 0.8, 1.85);
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(-4.4 + glance, fy - 1.3, 0.75);
      g.fillCircle(3.6 + glance, fy - 1.3, 0.75);

      g.fillStyle(moodColor, 0.85);
      g.fillCircle(-2.5, fy + 2.8, 0.95);
      g.fillCircle(0, fy + 2.8, 0.95);
      g.fillCircle(2.5, fy + 2.8, 0.95);

      g.lineStyle(1.2, 0xc4b5fd, 0.55);
      g.strokeEllipse(0, -35, 28, 7);
      for (let i = 0; i < 3; i++) {
        const ang = t * 2.2 + (i * Math.PI * 2) / 3;
        g.fillStyle(i === 0 ? 0x00f0ff : 0xc4b5fd, 0.95);
        g.fillCircle(Math.cos(ang) * 14, -35 + Math.sin(ang) * 3.5, 1.8);
      }
    }
  }

  private spawnShockwave(x: number, y: number, color: number, maxRadius = 150) {
    const ring = this.add.circle(x, y, 16, color, 0).setStrokeStyle(3, color, 0.92).setDepth(45);
    this.shockwaves.push({ ring, life: 0, maxLife: 0.72, maxRadius });
  }

  private spawnVfxBurst(x: number, y: number, color: number, count = 22) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Phaser.Math.FloatBetween(-0.2, 0.2);
      const speed = Phaser.Math.FloatBetween(55, 175);
      const dot = this.add.circle(x, y, Phaser.Math.FloatBetween(2, 4.5), color, 0.95).setDepth(48);
      this.vfxBursts.push({
        dot,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: Phaser.Math.FloatBetween(0.45, 0.85),
      });
    }
  }

  private triggerVfx(ev: VfxEvent) {
    const station = ev.challengeId ? this.stationBadges.get(ev.challengeId) : null;
    const x = station?.x ?? this.playerContainer?.x ?? 300;
    const y = station?.y ?? this.playerContainer?.y ?? 300;

    if (ev.type === 'CORRECT') {
      this.temiOverrideMood = 'HAPPY';
      this.temiMoodUntil = this.time.now + 5500;
      this.spawnVfxBurst(x, y, 0x3ce0ff, 26);
      this.spawnVfxBurst(x, y, 0x4ade80, 16);
      this.spawnShockwave(x, y, 0x4ade80, 120);
      this.cameras.main.flash(180, 53, 217, 255, false);
    } else if (ev.type === 'BYPASS') {
      this.temiOverrideMood = 'ALERT';
      this.temiMoodUntil = this.time.now + 5000;
      this.spawnVfxBurst(x, y, 0xfbbf24, 18);
      this.spawnShockwave(x, y, 0xff4d73, 145);
    } else if (ev.type === 'INCORRECT') {
      this.temiOverrideMood = 'ALERT';
      this.temiMoodUntil = this.time.now + 4800;
      this.spawnVfxBurst(x, y, 0xff4d73, 20);
      this.spawnShockwave(x, y, 0xff4d73, 155);
      this.cameras.main.shake(170, 0.004);
    } else if (ev.type === 'DOOR_UNLOCK') {
      this.temiOverrideMood = 'HAPPY';
      this.temiMoodUntil = this.time.now + 6000;
      this.spawnVfxBurst(x, y, 0x3ce0ff, 30);
      this.spawnShockwave(x, y, 0x3ce0ff, 160);
      this.cameras.main.shake(240, 0.005);
      this.cameras.main.flash(210, 53, 217, 255, false);
    }
  }

  private setupControls() {
    if (!this.input.keyboard) return;
    this.keys = {
      w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
      a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
      s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
      d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
      up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP, false),
      down: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN, false),
      left: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT, false),
      right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT, false),
      shift: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT, false),
      e: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, false),
      space: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, false),
      esc: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC, false),
    };

    const triggerNearest = () => {
      if (this.state.inputLocked || !this.nearestTarget) return;
      this.clearMouseMove();
      if (this.nearestTarget.type === 'CHALLENGE') {
        this.callbacks.onInteractChallenge(this.nearestTarget.id);
      } else if (this.nearestTarget.type === 'ELEVATOR') {
        this.callbacks.onUseElevator(this.nearestTarget.targetChapter);
      }
    };

    this.keys.e.on('down', triggerNearest);
    this.keys.space.on('down', triggerNearest);

    this.keys.esc.on('down', () => {
      if (!this.state.inputLocked) {
        this.callbacks.onOpenSettings();
      }
    });

    this.input.mouse?.disableContextMenu();

    const clampWorld = (wx: number, wy: number) => ({
      x: Phaser.Math.Clamp(wx, 68, this.state.map.width - 68),
      y: Phaser.Math.Clamp(wy, 68, this.state.map.height - 68),
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.state.inputLocked || pointer.button !== 0 || !this.playerContainer) return;
      const { x: wx, y: wy } = clampWorld(pointer.worldX, pointer.worldY);
      const px = this.playerContainer.x;
      const py = this.playerContainer.y;

      for (const node of this.state.map.interactables) {
        if (Phaser.Math.Distance.Between(wx, wy, node.x, node.y) <= 58) {
          if (Phaser.Math.Distance.Between(px, py, node.x, node.y) <= 108) {
            this.clearMouseMove();
            this.callbacks.onInteractChallenge(node.challengeId);
            return;
          }
          this.pendingInteract = { type: 'CHALLENGE', id: node.challengeId, x: node.x, y: node.y };
          this.mouseTarget = { x: node.x, y: node.y };
          this.mouseHolding = false;
          this.blockedTime = 0;
          this.showMoveMarker(node.x, node.y);
          return;
        }
      }

      if (this.elevatorVisual?.unlocked) {
        if (Phaser.Math.Distance.Between(wx, wy, this.elevatorVisual.x, this.elevatorVisual.y) <= 62) {
          if (Phaser.Math.Distance.Between(px, py, this.elevatorVisual.x, this.elevatorVisual.y) <= 106) {
            this.clearMouseMove();
            this.callbacks.onUseElevator(this.elevatorVisual.targetChapter);
            return;
          }
          this.pendingInteract = {
            type: 'ELEVATOR',
            targetChapter: this.elevatorVisual.targetChapter,
            x: this.elevatorVisual.x,
            y: this.elevatorVisual.y,
          };
          this.mouseTarget = { x: this.elevatorVisual.x, y: this.elevatorVisual.y };
          this.mouseHolding = false;
          this.blockedTime = 0;
          this.showMoveMarker(this.elevatorVisual.x, this.elevatorVisual.y);
          return;
        }
      }

      this.pendingInteract = null;
      this.mouseTarget = { x: wx, y: wy };
      this.mouseHolding = true;
      this.blockedTime = 0;
      this.showMoveMarker(wx, wy);
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.mouseHolding || !pointer.isDown || this.state.inputLocked) return;
      const { x: wx, y: wy } = clampWorld(pointer.worldX, pointer.worldY);
      this.pendingInteract = null;
      this.mouseTarget = { x: wx, y: wy };
      this.blockedTime = 0;
      this.showMoveMarker(wx, wy);
    });

    this.input.on('pointerup', () => {
      this.mouseHolding = false;
    });
  }

  private showMoveMarker(x: number, y: number) {
    if (this.moveMarkerRing) this.moveMarkerRing.setPosition(x, y).setVisible(true);
    if (this.moveMarkerDot) this.moveMarkerDot.setPosition(x, y).setVisible(true);
  }

  private clearMouseMove() {
    this.mouseTarget = null;
    this.mouseHolding = false;
    this.pendingInteract = null;
    this.blockedTime = 0;
    if (this.moveMarkerRing) this.moveMarkerRing.setVisible(false);
    if (this.moveMarkerDot) this.moveMarkerDot.setVisible(false);
    if (this.movePathGfx) this.movePathGfx.clear();
  }

  private getRoomIndex(x: number, y: number): number {
    if (y < 480) return x < 800 ? 0 : 1;
    return x >= 800 ? 2 : 3;
  }

  private updateGuidancePath(time: number) {
    if (!this.guidePathGfx || !this.playerContainer || !this.state) return;
    this.guidePathGfx.clear();

    let target: { x: number; y: number; color: number } | null = null;
    const nextOpen = this.state.map.interactables.find(
      (n) => !this.state.completedChallenges.includes(n.challengeId)
    );
    if (nextOpen) {
      target = { x: nextOpen.x, y: nextOpen.y, color: 0x3ce0ff };
    } else if (this.elevatorVisual?.unlocked) {
      target = { x: this.elevatorVisual.x, y: this.elevatorVisual.y, color: 0x4ade80 };
    }

    if (!target) {
      if (this.activeObjectiveBeacon) this.activeObjectiveBeacon.setVisible(false);
      return;
    }

    if (this.activeObjectiveBeacon) {
      this.activeObjectiveBeacon
        .setVisible(true)
        .setPosition(target.x, target.y)
        .setStrokeStyle(2.5, target.color, 0.72 + 0.25 * Math.sin(time * 0.006))
        .setScale(1 + 0.14 * Math.sin(time * 0.005));
    }

    const px = this.playerContainer.x;
    const py = this.playerContainer.y;
    const pRoom = this.getRoomIndex(px, py);
    const tRoom = this.getRoomIndex(target.x, target.y);

    const doorWaypoints: Array<{ x: number; y: number }> = [
      { x: 800, y: 250 },
      { x: 1190, y: 480 },
      { x: 800, y: 710 },
    ];
    const roomHubs: Array<{ x: number; y: number }> = [
      { x: 460, y: 250 },
      { x: 1190, y: 250 },
      { x: 1190, y: 710 },
      { x: 460, y: 710 },
    ];

    const pts: Array<{ x: number; y: number }> = [{ x: px, y: py }];
    if (pRoom !== tRoom) {
      const step = tRoom > pRoom ? 1 : -1;
      for (let r = pRoom; r !== tRoom; r += step) {
        const doorIdx = step > 0 ? r : r - 1;
        pts.push(roomHubs[r]);
        pts.push(doorWaypoints[doorIdx]);
        pts.push(roomHubs[r + step]);
      }
    }
    pts.push({ x: target.x, y: target.y });

    const phase = (time * 0.055) % 28;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      if (segLen < 12) continue;
      const ux = (b.x - a.x) / segLen;
      const uy = (b.y - a.y) / segLen;

      this.guidePathGfx.lineStyle(2, target.color, 0.16);
      this.guidePathGfx.lineBetween(a.x, a.y, b.x, b.y);

      for (let d = phase; d < segLen - 16; d += 28) {
        const gx = a.x + ux * d;
        const gy = a.y + uy * d;
        this.guidePathGfx.fillStyle(target.color, 0.68);
        this.guidePathGfx.fillCircle(gx, gy, 2.7);
      }
    }
  }

  syncDynamicState(next: FacilityDynamicState) {
    const sectorChanged = !this.state || this.state.map.sectorId !== next.map.sectorId;
    this.state = next;

    if (!this.sys || !this.scene || !this.sys.isActive() || !this.cameras?.main) {
      return;
    }

    if (sectorChanged) {
      this.scene.restart();
      return;
    }

    if (next.lastVfxEvent && next.lastVfxEvent.ts !== this.lastHandledVfxTs) {
      this.lastHandledVfxTs = next.lastVfxEvent.ts;
      this.triggerVfx(next.lastVfxEvent);
    }

    for (const node of next.map.interactables) {
      const badge = this.stationBadges.get(node.challengeId);
      if (!badge) continue;
      const outcome = next.challengeOutcomes?.[node.challengeId] || null;
      const resolved = Boolean(outcome) || next.completedChallenges.includes(node.challengeId);
      const isIncorrect = outcome === 'INCORRECT';

      const stationColor = !resolved ? 0xa78bfa : isIncorrect ? 0xfbbf24 : 0x3ce0ff;
      const ledColor = !resolved ? 0xff4d73 : isIncorrect ? 0xfbbf24 : 0x4ade80;

      badge.indicator.setFillStyle(ledColor, 1);
      badge.ring.setFillStyle(stationColor, resolved ? 0.06 : 0.13);
      badge.ring.setStrokeStyle(1.5, stationColor, resolved ? 0.42 : 0.85);
      this.drawStationScreen(badge.screenGfx, resolved, isIncorrect);

      const suffix = !resolved ? '' : isIncorrect ? ' [INCORRECT]' : ' [OK]';
      badge.statusTag.setText(`${node.challengeId} · ${node.label}${suffix}`);
      badge.statusTag.setColor(!resolved ? '#ECF5FF' : isIncorrect ? '#FCD34D' : '#67E8F9');
    }

    for (const door of next.map.doors) {
      const entry = this.doorGraphics.get(door.id);
      if (!entry) continue;
      const shouldBeOpen = next.completedObstacles.includes(door.unlockAfterObstacle);
      if (shouldBeOpen && !entry.open) {
        entry.open = true;
        entry.statusText.setText('OPEN');
        entry.statusText.setColor('#3CE0FF');
        this.spawnVfxBurst(entry.cx, entry.cy, 0x3ce0ff, 22);
        this.spawnShockwave(entry.cx, entry.cy, 0x3ce0ff, 140);
        const shift = entry.orientation === 'H' ? entry.width * 0.4 : entry.height * 0.4;
        this.tweens.add({
          targets: entry.leftPanel,
          x: entry.orientation === 'H' ? entry.leftPanel.x - shift : entry.leftPanel.x,
          y: entry.orientation === 'V' ? entry.leftPanel.y - shift : entry.leftPanel.y,
          alpha: 0.14,
          duration: 520,
          ease: 'Cubic.easeOut',
        });
        this.tweens.add({
          targets: entry.rightPanel,
          x: entry.orientation === 'H' ? entry.rightPanel.x + shift : entry.rightPanel.x,
          y: entry.orientation === 'V' ? entry.rightPanel.y + shift : entry.rightPanel.y,
          alpha: 0.14,
          duration: 520,
          ease: 'Cubic.easeOut',
        });
      }
    }

    if (this.elevatorVisual && next.map.exitElevator) {
      const unlocked = next.completedObstacles.includes(next.map.exitElevator.unlockAfterObstacle);
      this.elevatorVisual.unlocked = unlocked;
      this.elevatorVisual.ring.setFillStyle(unlocked ? 0x3ce0ff : 0xff4d73, 0.2);
      this.elevatorVisual.ring.setStrokeStyle(2, unlocked ? 0x3ce0ff : 0xff4d73, 0.9);
      this.drawElevatorIris(this.elevatorVisual.irisGfx, unlocked);
      this.elevatorVisual.label.setText(
        unlocked ? `${next.map.exitElevator.label} [ACTIVE]` : `${next.map.exitElevator.label} [LOCKED]`
      );
      this.elevatorVisual.label.setColor(unlocked ? '#4ADE80' : '#FF5C7C');
    }
  }

  private collidesAt(nx: number, ny: number): boolean {
    const playerBox = new Phaser.Geom.Rectangle(nx - 13, ny - 10, 26, 24);
    for (const w of this.wallRects) {
      if (Phaser.Geom.Intersects.RectangleToRectangle(playerBox, w)) return true;
    }
    for (const d of this.doorGraphics.values()) {
      if (!d.open && Phaser.Geom.Intersects.RectangleToRectangle(playerBox, d.rect)) return true;
    }
    return false;
  }

  update(time: number, delta: number) {
    if (!this.playerContainer || !this.keys || !this.state) return;

    const dt = Math.min(delta / 1000, 0.05);
    const tSec = time * 0.001;

    // Spin recessed circular floor ventilation turbines
    for (const ft of this.floorTurbines) {
      ft.gfx.rotation += dt * ft.speed;
    }

    // Animate floating holographic projection nodes above elliptical holo-tables
    for (const orb of this.holoPropOrbs) {
      orb.gfx.clear();
      const ox = orb.cx + Math.cos(tSec * 1.4 + orb.phase) * orb.radius * 0.65;
      const oy = orb.cy + Math.sin(tSec * 1.4 + orb.phase) * orb.radius * 0.38;
      orb.gfx.fillStyle(0x3ce0ff, 0.35);
      orb.gfx.fillCircle(orb.cx, orb.cy, 4 + Math.sin(tSec * 3 + orb.phase) * 1.2);
      orb.gfx.fillStyle(0xa78bfa, 0.85);
      orb.gfx.fillCircle(ox, oy, 3);
      orb.gfx.lineStyle(1, 0x3ce0ff, 0.45);
      orb.gfx.lineBetween(orb.cx, orb.cy, ox, oy);
    }

    // Rotate central Chronosphere rings & active elevator iris
    if (this.temporalOuterRing) this.temporalOuterRing.rotation += dt * 0.32;
    if (this.temporalInnerRing) this.temporalInnerRing.rotation -= dt * 0.52;
    if (this.elevatorVisual?.unlocked) {
      this.elevatorVisual.irisGfx.rotation += dt * 0.7;
    }

    // Update expanding shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      const p = sw.life / sw.maxLife;
      if (p >= 1) {
        sw.ring.destroy();
        this.shockwaves.splice(i, 1);
      } else {
        sw.ring.setRadius(16 + (sw.maxRadius - 16) * p);
        sw.ring.setAlpha((1 - p) * 0.85);
      }
    }

    // Update VFX burst particles
    for (let i = this.vfxBursts.length - 1; i >= 0; i--) {
      const p = this.vfxBursts[i];
      p.life += dt;
      p.dot.x += p.vx * dt;
      p.dot.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      const ratio = 1 - p.life / p.maxLife;
      if (ratio <= 0) {
        p.dot.destroy();
        this.vfxBursts.splice(i, 1);
      } else {
        p.dot.setAlpha(ratio);
        p.dot.setScale(ratio * 1.15);
      }
    }

    // Ambient atmospheric drift motes
    for (const p of this.ambientParticles) {
      p.dot.x += p.vx * dt;
      p.dot.y += p.vy * dt;
      p.dot.setAlpha(p.baseAlpha * (0.7 + 0.3 * Math.sin(time * 0.002 + p.dot.x * 0.01)));
      if (p.dot.y < 55) p.dot.y = this.state.map.height - 55;
      if (p.dot.x < 55) p.dot.x = this.state.map.width - 55;
      if (p.dot.x > this.state.map.width - 55) p.dot.x = 55;
    }

    // Smoothly hover expressive realistic TEMI companion beside operator with aerodynamic banking tilt
    if (this.temiContainer) {
      const offsetX = this.facing === 'E' ? -46 : this.facing === 'W' ? 46 : -42;
      const offsetY = this.facing === 'S' ? -26 : 24;
      const targetX = this.playerContainer.x + offsetX;
      const targetY = this.playerContainer.y + offsetY;
      const prevX = this.temiContainer.x;
      this.temiContainer.x = Phaser.Math.Linear(this.temiContainer.x, targetX, Math.min(1, dt * 4.8));
      this.temiContainer.y = Phaser.Math.Linear(this.temiContainer.y, targetY, Math.min(1, dt * 4.8));
      const velX = (this.temiContainer.x - prevX) / Math.max(dt, 0.008);
      if (this.temiChassisContainer) {
        const desiredTilt = Phaser.Math.Clamp(velX * 0.0009, -0.2, 0.2);
        this.temiChassisContainer.rotation = Phaser.Math.Linear(
          this.temiChassisContainer.rotation,
          desiredTilt,
          Math.min(1, dt * 8)
        );
      }
      this.drawTemiCompanion(tSec * 2.4);
    }

    if (this.state.inputLocked) {
      if (this.mouseTarget) this.clearMouseMove();
      if (this.playerSprite) {
        this.playerSprite.setScale(0.54, 0.54 + Math.sin(tSec * 2.4) * 0.009);
      }
      return;
    }

    // 1. Keyboard Movement (WASD + Arrow Keys)
    let vx = 0;
    let vy = 0;
    if (this.keys.a.isDown || this.keys.left.isDown) vx -= 1;
    if (this.keys.d.isDown || this.keys.right.isDown) vx += 1;
    if (this.keys.w.isDown || this.keys.up.isDown) vy -= 1;
    if (this.keys.s.isDown || this.keys.down.isDown) vy += 1;

    const usingKeyboard = vx !== 0 || vy !== 0;
    if (usingKeyboard) {
      if (this.mouseTarget || this.pendingInteract) {
        this.clearMouseMove();
      }
    } else if (this.mouseTarget) {
      // 2. Mouse Click-to-Move / Hold-to-Steer Movement
      if (this.pendingInteract) {
        const distToTarget = Phaser.Math.Distance.Between(
          this.playerContainer.x,
          this.playerContainer.y,
          this.pendingInteract.x,
          this.pendingInteract.y
        );
        if (distToTarget <= 98) {
          const target = this.pendingInteract;
          this.clearMouseMove();
          if (target.type === 'CHALLENGE') {
            this.callbacks.onInteractChallenge(target.id);
          } else {
            this.callbacks.onUseElevator(target.targetChapter);
          }
          return;
        }
      }

      const dx = this.mouseTarget.x - this.playerContainer.x;
      const dy = this.mouseTarget.y - this.playerContainer.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 10) {
        if (!this.mouseHolding) {
          this.clearMouseMove();
        }
      } else {
        vx = dx / dist;
        vy = dy / dist;
      }

      if (this.moveMarkerRing?.visible) {
        this.moveMarkerRing.setScale(1 + 0.18 * Math.sin(time * 0.01));
      }
    }

    let movedThisFrame = false;
    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      const sprinting = this.keys.shift.isDown;
      const speed = sprinting ? 315 : 215;

      const nextX = this.playerContainer.x + vx * speed * dt;
      const nextY = this.playerContainer.y + vy * speed * dt;

      let moved = false;
      if (!this.collidesAt(nextX, this.playerContainer.y)) {
        this.playerContainer.x = nextX;
        moved = true;
      }
      if (!this.collidesAt(this.playerContainer.x, nextY)) {
        this.playerContainer.y = nextY;
        moved = true;
      }

      if (Math.abs(vx) > Math.abs(vy)) {
        this.facing = vx > 0 ? 'E' : 'W';
      } else {
        this.facing = vy > 0 ? 'S' : 'N';
      }

      const targetAngle = Math.atan2(vy, vx);
      this.facingAngle = Phaser.Math.Angle.RotateTo(this.facingAngle, targetAngle, dt * 11);
      if (this.playerFlashlightCone) {
        this.playerFlashlightCone.setRotation(this.facingAngle);
      }

      if (moved) {
        movedThisFrame = true;
        this.blockedTime = 0;
        soundEngine.playFootstep(sprinting);
        this.walkPhase += dt * (sprinting ? 14.5 : 9.8);
        this.updateOperatorVisual(this.walkPhase, this.facing, true);

        // Subtle grounded footstep energy dust when sprinting
        if (sprinting && time - this.lastFootDustAt > 115) {
          this.lastFootDustAt = time;
          const dust = this.add
            .circle(
              this.playerContainer.x - vx * 10 + Phaser.Math.FloatBetween(-4, 4),
              this.playerContainer.y + 18 + Phaser.Math.FloatBetween(-2, 2),
              Phaser.Math.FloatBetween(1.6, 2.8),
              0x00f0ff,
              0.38
            )
            .setDepth(32);
          this.vfxBursts.push({
            dot: dust,
            vx: -vx * 22 + Phaser.Math.FloatBetween(-10, 10),
            vy: -vy * 22 - 8,
            life: 0,
            maxLife: 0.34,
          });
        }
      } else if (!usingKeyboard && this.mouseTarget) {
        this.blockedTime += dt;
        if (this.blockedTime > 0.28 && !this.mouseHolding) {
          this.clearMouseMove();
        }
      }
    }

    // Subtle idle breathing & standing pose when stationary
    if (!movedThisFrame && this.playerSprite) {
      this.updateOperatorVisual(0, this.facing, false);
      this.playerSprite.setScale(0.54, 0.54 + Math.sin(tSec * 2.6) * 0.009);
    } else if (this.playerSprite) {
      this.playerSprite.setScale(0.54, 0.54);
    }

    // Room discovery tracking
    const px = this.playerContainer.x;
    const py = this.playerContainer.y;
    let currentRoomId = this.lastReportedRoom;
    for (const r of this.state.map.rooms) {
      if (px >= r.x && px <= r.x + r.width && py >= r.y && py <= r.y + r.height) {
        currentRoomId = r.id;
        break;
      }
    }

    this.callbacks.onPlayerPositionChange(px, py, currentRoomId);

    if (currentRoomId !== this.lastReportedRoom || time - this.lastCheckpointAt > 4000) {
      if (currentRoomId && this.lastReportedRoom && currentRoomId !== this.lastReportedRoom) {
        soundEngine.playRoomEnter();
      }
      this.lastReportedRoom = currentRoomId;
      this.lastCheckpointAt = time;
      this.callbacks.onCheckpoint(Math.round(px), Math.round(py), currentRoomId);
    }

    // Detect closest interactable station or elevator
    let closestDist = 104;
    let found: FacilityScene['nearestTarget'] = null;

    for (const node of this.state.map.interactables) {
      const d = Phaser.Math.Distance.Between(px, py, node.x, node.y);
      if (d < closestDist) {
        closestDist = d;
        const outcome = this.state.challengeOutcomes?.[node.challengeId];
        const statusTag =
          outcome === 'CORRECT' ? ' (Correct)' : outcome === 'INCORRECT' ? ' (Incorrect)' : '';
        found = {
          type: 'CHALLENGE',
          id: node.challengeId,
          x: node.x,
          y: node.y,
          label: outcome
            ? `[E] Inspect ${node.challengeId}: ${node.label}${statusTag}`
            : `[E] Operate ${node.challengeId}: ${node.label}`,
        };
      }
    }

    if (this.elevatorVisual) {
      const d = Phaser.Math.Distance.Between(px, py, this.elevatorVisual.x, this.elevatorVisual.y);
      if (d < 98) {
        if (this.elevatorVisual.unlocked) {
          found = {
            type: 'ELEVATOR',
            targetChapter: this.elevatorVisual.targetChapter,
            x: this.elevatorVisual.x,
            y: this.elevatorVisual.y,
            label: `[E] Enter ${this.state.map.exitElevator?.label} → Chapter ${this.elevatorVisual.targetChapter}`,
          };
        } else {
          found = null;
        }
      }
    }

    this.updateGuidancePath(time);
    if (this.movePathGfx) {
      this.movePathGfx.clear();
      if (this.mouseTarget) {
        const dx = this.mouseTarget.x - px;
        const dy = this.mouseTarget.y - py;
        const dist = Math.hypot(dx, dy);
        if (dist > 22) {
          this.movePathGfx.lineStyle(2, 0x3ce0ff, 0.35);
          this.movePathGfx.lineBetween(px, py, this.mouseTarget.x, this.mouseTarget.y);
        }
      }
    }

    if (this.proximityReticle) {
      if (found) {
        this.proximityReticle.setVisible(true);
        this.proximityReticle.setPosition(found.x, found.y);
        this.proximityReticle.setScale(1 + 0.1 * Math.sin(time * 0.008));
      } else {
        this.proximityReticle.setVisible(false);
      }
    }

    // Move subterranean parallax background layers smoothly with the player camera
    const cam = this.cameras.main;
    if (this.parallaxBg) {
      this.parallaxBg.tilePositionX = cam.scrollX * 0.48;
      this.parallaxBg.tilePositionY = cam.scrollY * 0.48;
    }
    if (this.parallaxMidBg) {
      this.parallaxMidBg.tilePositionX = cam.scrollX * 0.78;
      this.parallaxMidBg.tilePositionY = cam.scrollY * 0.78;
    }

    this.nearestTarget = found;
    const promptText = found ? found.label : null;
    if (promptText !== this.lastPrompt) {
      this.lastPrompt = promptText;
      this.callbacks.onNearbyPromptChange(promptText);
    }
  }
}
