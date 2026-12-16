import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));

import {
  compute34BoxGeometry,
  computeContactShadowMetrics,
  computeFootDepth,
  computeRoomWallAoLayout,
  CUTAWAY_MIN_HEIGHT,
  CUTAWAY_TARGET_ALPHA,
  getLightingDepthProfile,
  isBehindTallOccluder,
  shadeColorInt,
} from '../../src/game/RealisticModels.ts';
import {
  DEFAULT_DOOR_HEIGHT,
  DEFAULT_GLASS_WALL_HEIGHT,
  DEFAULT_WALL_HEIGHT,
  getPropHeight,
  getStationHeight,
  getWallHeight,
  PROP_DEFAULT_HEIGHTS,
  STATION_DEFAULT_HEIGHTS,
  WORLD_MAPS,
} from '../../src/shared/worldMaps.ts';

function luminance(color: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('Step A: 2.5D Volume, Shading, Foot-Y Depth Sorting & Cutaway', () => {
  it('derives top/front/side shades strictly from existing object colors with monotonic brightness', () => {
    const baseWall = 0x1b2c47;
    const top = shadeColorInt(baseWall, 1.36);
    const front = shadeColorInt(baseWall, 0.92);
    const side = shadeColorInt(baseWall, 0.56);

    expect(luminance(top)).toBeGreaterThan(luminance(baseWall));
    expect(luminance(baseWall)).toBeGreaterThan(luminance(front));
    expect(luminance(front)).toBeGreaterThan(luminance(side));

    // Boundary clamping
    expect(shadeColorInt(0xffffff, 2.0)).toBe(0xffffff);
    expect(shadeColorInt(0x1b2c47, 0)).toBe(0x000000);
  });

  it('provides sensible default heights for walls, props, doors, and stations while honoring optional overrides', () => {
    expect(getWallHeight({})).toBe(DEFAULT_WALL_HEIGHT);
    expect(getWallHeight({ glass: true })).toBe(DEFAULT_GLASS_WALL_HEIGHT);
    expect(getWallHeight({ glass: false, height: 56 })).toBe(56);
    expect(DEFAULT_DOOR_HEIGHT).toBeGreaterThan(30);

    // Varied prop heights: low desk < medium holo table < tall server/tank < ceiling pillar
    expect(PROP_DEFAULT_HEIGHTS.DESK).toBeLessThan(PROP_DEFAULT_HEIGHTS.HOLO_TABLE);
    expect(PROP_DEFAULT_HEIGHTS.HOLO_TABLE).toBeLessThan(PROP_DEFAULT_HEIGHTS.SERVER);
    expect(PROP_DEFAULT_HEIGHTS.SERVER).toBeLessThan(PROP_DEFAULT_HEIGHTS.PILLAR);

    expect(getPropHeight({ kind: 'DESK' })).toBe(PROP_DEFAULT_HEIGHTS.DESK);
    expect(getPropHeight({ kind: 'DESK', height: 24 })).toBe(24);
    expect(getPropHeight({ kind: 'SERVER', height: -10 })).toBe(PROP_DEFAULT_HEIGHTS.SERVER);

    expect(getStationHeight({ kind: 'CONSOLE' })).toBe(STATION_DEFAULT_HEIGHTS.CONSOLE);
    expect(getStationHeight({ kind: 'CONSOLE', height: 30 })).toBe(30);

    // Every existing sector map resolves cleanly with zero missing/invalid heights
    for (const sector of Object.values(WORLD_MAPS)) {
      expect(sector.width).toBe(1600);
      expect(sector.height).toBe(960);
      for (const wall of sector.walls) {
        expect(getWallHeight(wall)).toBeGreaterThan(0);
      }
      for (const prop of sector.props) {
        expect(getPropHeight(prop)).toBeGreaterThan(0);
      }
      for (const station of sector.interactables) {
        expect(getStationHeight(station)).toBeGreaterThan(0);
      }
    }
  });

  it('keeps 3/4 extruded box geometry strictly inside collision horizontal bounds', () => {
    const box = compute34BoxGeometry(300, 440, 200, 80, 44);
    expect(box.sideWidth).toBeGreaterThan(0);
    expect(box.sideFace).not.toBeNull();
    expect(box.topRect.x).toBe(300);
    expect(box.topRect.y).toBe(440 - 44);
    expect(box.topRect.w + box.sideWidth).toBe(200);
    expect(box.frontRect.y + box.frontRect.h).toBe(440 + 80);

    // Outer perimeter wall with sideWidthOverride = 0 stays flush
    const flushWall = compute34BoxGeometry(0, 0, 1600, 60, 44, 0);
    expect(flushWall.sideFace).toBeNull();
    expect(flushWall.topRect.w).toBe(1600);
  });

  it('sorts player, Temi, walls, and props consistently by base foot-Y', () => {
    const serverBaseY = 110 + 42; // 152
    const serverDepth = computeFootDepth(serverBaseY);

    // Player standing behind (north of) server
    const playerNorthY = 92; // footY = 112
    expect(computeFootDepth(playerNorthY + 20)).toBeLessThan(serverDepth);

    // Player standing in front (south of) server
    const playerSouthY = 165; // footY = 185
    expect(computeFootDepth(playerSouthY + 20)).toBeGreaterThan(serverDepth);

    // Temi hovering behind vs in front of player
    expect(computeFootDepth(playerSouthY - 26 + 24)).toBeLessThan(
      computeFootDepth(playerSouthY + 20)
    );
    expect(computeFootDepth(playerSouthY + 24 + 24)).toBeGreaterThan(
      computeFootDepth(playerSouthY + 20)
    );
  });

  it('triggers cutaway fading only when player is behind a tall wall or prop overlapping its silhouette', () => {
    const interiorWall = { x: 840, y: 440, w: 300, h: 80, extrudeH: DEFAULT_WALL_HEIGHT };
    const tallServer = { x: 110, y: 110, w: 72, h: 42, extrudeH: PROP_DEFAULT_HEIGHTS.SERVER };
    const lowDesk = { x: 910, y: 335, w: 100, h: 46, extrudeH: PROP_DEFAULT_HEIGHTS.DESK };

    expect(CUTAWAY_TARGET_ALPHA).toBeGreaterThanOrEqual(0.35);
    expect(CUTAWAY_TARGET_ALPHA).toBeLessThanOrEqual(0.5);
    expect(lowDesk.extrudeH).toBeLessThan(CUTAWAY_MIN_HEIGHT);

    // Player directly behind interior wall -> cutaway active
    expect(isBehindTallOccluder(980, 424, interiorWall)).toBe(true);
    // Player in front (south) of interior wall -> cutaway inactive
    expect(isBehindTallOccluder(980, 540, interiorWall)).toBe(false);
    // Player far north of interior wall (no silhouette overlap) -> cutaway inactive
    expect(isBehindTallOccluder(980, 260, interiorWall)).toBe(false);
    // Player horizontally outside interior wall -> cutaway inactive
    expect(isBehindTallOccluder(700, 424, interiorWall)).toBe(false);

    // Tall server fades when player walks behind it, restores in front
    expect(isBehindTallOccluder(145, 96, tallServer)).toBe(true);
    expect(isBehindTallOccluder(145, 168, tallServer)).toBe(false);

    // Low desk never triggers cutaway
    expect(isBehindTallOccluder(955, 322, lowDesk)).toBe(false);
  });
});

describe('Step B: Contact Shadows, Wall-Floor AO & Lighting Depth Profiles', () => {
  it('scales shadow, AO, bounce pools, and vignette progressively across LOW/BALANCED/HIGH presets', () => {
    const low = getLightingDepthProfile('LOW');
    const balanced = getLightingDepthProfile('BALANCED');
    const high = getLightingDepthProfile('HIGH');

    expect(low.enableCornerAo).toBe(false);
    expect(low.enableStationBouncePools).toBe(false);
    expect(low.enablePropDirectionalShadow).toBe(false);

    expect(balanced.enableCornerAo).toBe(true);
    expect(balanced.enableStationBouncePools).toBe(true);
    expect(balanced.wallAoAlpha).toBeGreaterThan(low.wallAoAlpha);
    expect(balanced.contactShadowAlpha).toBeGreaterThan(low.contactShadowAlpha);

    expect(high.wallAoAlpha).toBeGreaterThan(balanced.wallAoAlpha);
    expect(high.vignetteAlpha).toBeGreaterThan(balanced.vignetteAlpha);
    expect(high.vignetteAlpha).toBeLessThanOrEqual(0.5);
  });

  it('computes inner room wall-floor AO bands and corner pockets staying inside room bounds', () => {
    const room = { x: 60, y: 60, width: 700, height: 380 };
    const ao = computeRoomWallAoLayout(room, 18);

    expect(ao.topBand.h).toBeGreaterThan(ao.bottomBand.h);
    expect(ao.topBand.x).toBe(room.x);
    expect(ao.topBand.y).toBe(room.y);
    expect(ao.bottomBand.y + ao.bottomBand.h).toBe(room.y + room.height);
    expect(ao.rightBand.x + ao.rightBand.w).toBe(room.x + room.width);
    expect(ao.corners).toHaveLength(4);
    for (const c of ao.corners) {
      expect(c.x).toBeGreaterThanOrEqual(room.x);
      expect(c.x).toBeLessThanOrEqual(room.x + room.width);
      expect(c.y).toBeGreaterThanOrEqual(room.y);
      expect(c.y).toBeLessThanOrEqual(room.y + room.height);
    }
  });

  it('scales prop contact and directional cast shadows proportionally to object extrusion height', () => {
    const lowDeskShadow = computeContactShadowMetrics(910, 335, 100, 46, PROP_DEFAULT_HEIGHTS.DESK);
    const tallServerShadow = computeContactShadowMetrics(910, 335, 100, 46, PROP_DEFAULT_HEIGHTS.SERVER);
    const pillarShadow = computeContactShadowMetrics(910, 335, 100, 46, PROP_DEFAULT_HEIGHTS.PILLAR);

    expect(tallServerShadow.castWidth).toBeGreaterThan(lowDeskShadow.castWidth);
    expect(tallServerShadow.castCy).toBeGreaterThan(lowDeskShadow.castCy);
    expect(pillarShadow.castWidth).toBeGreaterThan(tallServerShadow.castWidth);
  });
});
