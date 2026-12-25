import type { BiomeId } from './types';

export const ISLAND_RADIUS = 180;
export const PLAYABLE_RADIUS = 162;
export const BASE_SEA_LEVEL = 0.0;

export interface LandmarkPoint {
  id: string;
  name: string;
  biome: BiomeId;
  x: number;
  z: number;
  kind: 'wreckage' | 'station' | 'cave' | 'waterfall' | 'volcano' | 'peak' | 'cove';
}

export const LANDMARKS: LandmarkPoint[] = [
  {
    id: 'crash_site',
    name: 'Expedition Aircraft Wreckage',
    biome: 'jungle',
    x: 0,
    z: 48,
    kind: 'wreckage',
  },
  {
    id: 'river_station',
    name: 'Bio-Station Alpha',
    biome: 'river_valley',
    x: 16,
    z: -16,
    kind: 'station',
  },
  {
    id: 'emerald_falls',
    name: 'Emerald Cascade Waterfall',
    biome: 'river_valley',
    x: -22,
    z: -52,
    kind: 'waterfall',
  },
  {
    id: 'swamp_post',
    name: 'Mire Observation Outpost',
    biome: 'swamp',
    x: -78,
    z: 22,
    kind: 'station',
  },
  {
    id: 'cave_portal',
    name: 'Basalt Cavern Entrance',
    biome: 'jungle',
    x: 56,
    z: 20,
    kind: 'cave',
  },
  {
    id: 'volcano_rig',
    name: 'Geothermal Monitoring Rig',
    biome: 'volcanic',
    x: 84,
    z: -62,
    kind: 'volcano',
  },
  {
    id: 'summit_overlook',
    name: 'Cloudcrest Ridge',
    biome: 'mountains',
    x: -74,
    z: -74,
    kind: 'peak',
  },
  {
    id: 'southern_cove',
    name: 'Pelagic Cove',
    biome: 'coastline',
    x: 6,
    z: 126,
    kind: 'cove',
  },
];

export const BIOME_LABELS: Record<BiomeId, string> = {
  jungle: 'The Ancient Jungle',
  river_valley: 'The River Valley',
  volcanic: 'The Volcanic Caldera',
  coastline: 'Pelagic Coastline',
  swamp: 'The Ancient Swamp',
  mountains: 'Cloudcrest Mountains',
  underground: 'Subterranean Vault Caverns',
};

export const BIOME_BASE_TEMP_C: Record<BiomeId, number> = {
  jungle: 27,
  river_valley: 24,
  volcanic: 35,
  coastline: 26,
  swamp: 29,
  mountains: 14,
  underground: 17,
};

// Deterministic value noise for reproducible heightmap and biome blending
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function smoothNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * (smoothNoise2D(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * River centerline X coordinate as a function of Z.
 * Flows from northern mountain waterfall (-22, -62) through River Valley (0, -10) out toward the southwest coast.
 */
export function getRiverCenterX(z: number): number {
  return -8 + Math.sin(z * 0.032) * 18 - (z < -25 ? (z + 25) * 0.28 : 0);
}

export function getRiverDistance(x: number, z: number): number {
  if (z < -68 || z > 135) return 999;
  const cx = getRiverCenterX(z);
  return Math.abs(x - cx);
}

export function getRiverWidth(z: number): number {
  const mouthExpand = smoothstep(75, 130, z) * 10;
  return 7.5 + Math.sin(z * 0.05) * 1.6 + mouthExpand;
}

/**
 * Deterministic terrain elevation at any (x, z) in world meters.
 * Sea level is 0.0. Spawn clearing around (0, 56) is gently sloped and open.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);
  const coastNoise = fbm2D(x * 0.015 + 4.1, z * 0.015 - 2.3, 3) * 22;
  const effectiveRadius = ISLAND_RADIUS - 22 + coastNoise;

  // Radial island falloff to deep ocean floor
  const islandMask = 1 - smoothstep(effectiveRadius - 42, effectiveRadius + 14, distFromCenter);
  if (islandMask <= 0.001) {
    return -7.5 + fbm2D(x * 0.03, z * 0.03, 2) * 1.5;
  }

  // Base undulating tropical terrain
  const macro = fbm2D(x * 0.011 + 1.3, z * 0.011 + 7.2, 4) * 11;
  const detail = fbm2D(x * 0.045, z * 0.045, 3) * 1.9;
  let h = (4.2 + macro * 0.55 + detail * 0.45) * islandMask;

  // Northwest Mountains peak (-78, -78)
  const mtnDist = Math.hypot(x + 78, z + 78);
  const mtnFactor = Math.exp(-(mtnDist * mtnDist) / (56 * 56));
  const mtnRidges = Math.abs(fbm2D(x * 0.025 + 10, z * 0.025 - 4, 3));
  h += mtnFactor * (34 + mtnRidges * 14) * islandMask;

  // Northeast Volcanic Ridge & Caldera (88, -68)
  const volcDist = Math.hypot(x - 88, z + 68);
  const volcCone = Math.exp(-(volcDist * volcDist) / (50 * 50)) * 31;
  const calderaDip = Math.exp(-(volcDist * volcDist) / (15 * 15)) * 12;
  h += (volcCone - calderaDip) * islandMask;

  // Western Ancient Swamp depression (-82, 22)
  const swampDist = Math.hypot(x + 82, z - 22);
  const swampFactor = Math.exp(-(swampDist * swampDist) / (44 * 44));
  h = h * (1 - swampFactor * 0.72) + swampFactor * 0.85;

  // Southern Coastline gentle beach slope (z > 85)
  const southBeach = smoothstep(82, 128, z) * Math.exp(-((x * x) / (78 * 78)));
  h = h * (1 - southBeach * 0.65) + southBeach * 1.1;

  // Carve the meandering River Valley channel
  const riverDist = getRiverDistance(x, z);
  const riverWidth = getRiverWidth(z);
  if (riverDist < riverWidth * 2.4 && z > -64 && z < 135) {
    const channelFactor = 1 - smoothstep(riverWidth * 0.45, riverWidth * 2.3, riverDist);
    // Higher basin north of the waterfall at z = -52
    const waterfallDrop = smoothstep(-58, -46, z);
    const riverBedY = -0.85 + (1 - waterfallDrop) * 7.5;
    h = h * (1 - channelFactor) + riverBedY * channelFactor;
  }

  // Smooth clearing at Spawn & Crash Site (0, 50..64) so wreckage and opening vista sit cleanly
  const spawnDist = Math.hypot(x - 0, z - 54);
  if (spawnDist < 22) {
    const flat = 1 - smoothstep(8, 22, spawnDist);
    h = h * (1 - flat) + 4.4 * flat;
  }

  // Smooth pad at Bio-Station Alpha (16, -16)
  const stationDist = Math.hypot(x - 16, z + 16);
  if (stationDist < 15) {
    const flat = 1 - smoothstep(6, 15, stationDist);
    h = h * (1 - flat) + 4.8 * flat;
  }

  // Smooth approach to Cave Entrance (56, 20)
  const caveDist = Math.hypot(x - 56, z - 20);
  if (caveDist < 14) {
    const flat = 1 - smoothstep(5, 14, caveDist);
    h = h * (1 - flat) + 6.0 * flat;
  }

  // Blend smoothly into seabed beyond shoreline
  const seabed = -7.5;
  return seabed + (h - seabed) * smoothstep(0.0, 0.24, islandMask);
}

/**
 * Classifies biome at surface coordinate (x, z).
 */
export function getBiomeAt(x: number, z: number, inCave = false): BiomeId {
  if (inCave) return 'underground';

  const h = getTerrainHeight(x, z);
  const distFromCenter = Math.hypot(x, z);

  // Coastline if near sea level or outer beach rim
  if (h < 1.9 && (distFromCenter > 95 || z > 92)) {
    return 'coastline';
  }

  // Volcanic region in NE
  if (Math.hypot(x - 86, z + 66) < 62) {
    return 'volcanic';
  }

  // Mountains in NW or high elevation
  if (Math.hypot(x + 76, z + 74) < 58 || h > 19.5) {
    return 'mountains';
  }

  // Ancient Swamp in W
  if (Math.hypot(x + 82, z - 22) < 48) {
    return 'swamp';
  }

  // River Valley along the central-northern river corridor
  if (getRiverDistance(x, z) < getRiverWidth(z) + 15 && z > -66 && z < 34) {
    return 'river_valley';
  }

  // Default core biome: dense prehistoric jungle
  return 'jungle';
}

export function getSlopeAt(x: number, z: number): number {
  const eps = 1.0;
  const hx = getTerrainHeight(x + eps, z) - getTerrainHeight(x - eps, z);
  const hz = getTerrainHeight(x, z + eps) - getTerrainHeight(x, z - eps);
  return Math.hypot(hx, hz) / (2 * eps);
}

export function isWaterAt(x: number, z: number, waterLevelOffset = 0): boolean {
  const h = getTerrainHeight(x, z);
  return h < BASE_SEA_LEVEL + waterLevelOffset + 0.15;
}

export function getWaterDepthAt(x: number, z: number, waterLevelOffset = 0): number {
  const surface = BASE_SEA_LEVEL + waterLevelOffset + 0.15;
  return Math.max(0, surface - getTerrainHeight(x, z));
}

/**
 * Subterranean cavern floor height (located in an offset render zone at X + 1000).
 */
export const CAVE_ORIGIN_X = 1000;
export const CAVE_ORIGIN_Z = 0;
export const CAVE_RADIUS = 38;

export function getCaveFloorHeight(localX: number, localZ: number): number {
  // Gently terraced cave floor with a shallow luminous subterranean stream along localX ~ -8
  const streamDist = Math.abs(localX + 8 - Math.sin(localZ * 0.14) * 3.5);
  const streamDip = (1 - smoothstep(2.0, 6.0, streamDist)) * 1.1;
  const undulation = fbm2D(localX * 0.08 + 2, localZ * 0.08 - 5, 2) * 0.7;
  return 0.4 + undulation - streamDip;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export function resolveCircleCollisions(
  x: number,
  z: number,
  playerRadius: number,
  colliders: CircleCollider[],
): { x: number; z: number } {
  let outX = x;
  let outZ = z;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const dx = outX - c.x;
    const dz = outZ - c.z;
    const minDist = playerRadius + c.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist && distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const push = minDist - dist;
      outX += (dx / dist) * push;
      outZ += (dz / dist) * push;
    }
  }
  return { x: outX, z: outZ };
}
