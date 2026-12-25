import { SPECIES_MAP } from './speciesData';
import {
  BASE_SEA_LEVEL,
  PLAYABLE_RADIUS,
  getRiverCenterX,
  getTerrainHeight,
  isWaterAt,
} from './terrain';
import type {
  BehaviorState,
  CreatureEntity,
  FootprintTrack,
  GiantSuspenseState,
  NestSite,
  SpeciesId,
  WeatherType,
} from './types';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface EcosystemState {
  creatures: CreatureEntity[];
  nests: NestSite[];
  footprints: FootprintTrack[];
  giant: GiantSuspenseState;
  simTimeSeconds: number;
  disturbanceLevel: number;
  eggsHatched: number;
}

interface SpawnSpec {
  speciesId: SpeciesId;
  x: number;
  z: number;
  herdId: string | null;
  lifeStage?: 'adult' | 'juvenile';
  parentId?: string | null;
  territoryRadius?: number;
}

export function createInitialEcosystem(): EcosystemState {
  const rand = seededRand(4207);

  // Curated living ecosystem covering all 13 requested species in their natural biomes
  // Including visible herbivores near the opening River Valley vista so the world feels alive immediately!
  const specs: SpawnSpec[] = [
    // Opening vista & River Valley Triceratops family herd (with juvenile)
    { speciesId: 'triceratops', x: -12, z: 16, herdId: 'herd_trike_1', territoryRadius: 28 },
    { speciesId: 'triceratops', x: -18, z: 11, herdId: 'herd_trike_1', territoryRadius: 28 },
    { speciesId: 'triceratops', x: -14, z: 13, herdId: 'herd_trike_1', lifeStage: 'juvenile', parentId: 'c_0', territoryRadius: 24 },

    // Towering Brachiosaurus pair browsing the Valley canopy (tall landmark silhouettes!)
    { speciesId: 'brachiosaurus', x: 18, z: 6, herdId: 'herd_brach_1', territoryRadius: 36 },
    { speciesId: 'brachiosaurus', x: 29, z: -8, herdId: 'herd_brach_1', territoryRadius: 36 },

    // Parasaurolophus grazing herd near river bend
    { speciesId: 'parasaurolophus', x: -4, z: -22, herdId: 'herd_para_1', territoryRadius: 32 },
    { speciesId: 'parasaurolophus', x: 3, z: -26, herdId: 'herd_para_1', territoryRadius: 32 },
    { speciesId: 'parasaurolophus', x: -9, z: -28, herdId: 'herd_para_1', lifeStage: 'juvenile', parentId: 'c_5', territoryRadius: 28 },

    // Stegosaurus pair in Jungle / eastern trail
    { speciesId: 'stegosaurus', x: 38, z: 32, herdId: 'herd_stego_1', territoryRadius: 26 },
    { speciesId: 'stegosaurus', x: 44, z: 25, herdId: 'herd_stego_1', territoryRadius: 26 },

    // Ankylosaurus on volcanic/mountain edge
    { speciesId: 'ankylosaurus', x: 56, z: -38, herdId: null, territoryRadius: 24 },
    { speciesId: 'ankylosaurus', x: -42, z: -56, herdId: null, territoryRadius: 24 },

    // Apex Tyrannosaurus rex patrolling deep northern valley (far enough from spawn for safe opening!)
    { speciesId: 'tyrannosaurus', x: -24, z: -42, herdId: null, territoryRadius: 42 },

    // Velociraptor pack in eastern jungle & swamp border
    { speciesId: 'velociraptor', x: -46, z: 34, herdId: 'pack_raptor_1', territoryRadius: 30 },
    { speciesId: 'velociraptor', x: -52, z: 39, herdId: 'pack_raptor_1', territoryRadius: 30 },

    // Allosaurus in mountain foothills
    { speciesId: 'allosaurus', x: -56, z: -48, herdId: null, territoryRadius: 34 },

    // Carnotaurus patrolling the Volcanic Caldera slopes
    { speciesId: 'carnotaurus', x: 74, z: -50, herdId: null, territoryRadius: 34 },

    // Dilophosaurus in the misty Ancient Swamp
    { speciesId: 'dilophosaurus', x: -72, z: 12, herdId: null, territoryRadius: 28 },

    // Soaring Pteranodons riding thermal currents over mountains, valley, and coast
    { speciesId: 'pteranodon', x: -16, z: -18, herdId: 'flock_ptera', territoryRadius: 85 },
    { speciesId: 'pteranodon', x: 26, z: 62, herdId: 'flock_ptera', territoryRadius: 90 },
    { speciesId: 'pteranodon', x: -58, z: -60, herdId: 'flock_ptera', territoryRadius: 80 },

    // Aquatic species off the Southern Coastline (Pelagic Cove & deep shelf)
    { speciesId: 'plesiosaurus', x: 4, z: 148, herdId: null, territoryRadius: 28 },
    { speciesId: 'mosasaurus', x: -26, z: 168, herdId: null, territoryRadius: 45 },
  ];

  const creatures: CreatureEntity[] = specs.map((spec, idx) => {
    const info = SPECIES_MAP[spec.speciesId];
    const isFlying = spec.speciesId === 'pteranodon';
    const isAquatic = spec.speciesId === 'mosasaurus' || spec.speciesId === 'plesiosaurus';
    const groundY = getTerrainHeight(spec.x, spec.z);
    const y = isFlying ? Math.max(groundY + 18, 26) : isAquatic ? BASE_SEA_LEVEL - 0.6 : groundY;
    const initialBehavior: BehaviorState = isFlying
      ? 'soaring'
      : isAquatic
        ? 'swimming'
        : info.diet === 'Herbivore'
          ? 'grazing'
          : 'wandering';

    return {
      id: `c_${idx}`,
      speciesId: spec.speciesId,
      lifeStage: spec.lifeStage ?? 'adult',
      herdId: spec.herdId,
      parentId: spec.parentId ?? null,
      x: spec.x,
      y,
      z: spec.z,
      vx: 0,
      vz: 0,
      heading: rand() * Math.PI * 2,
      targetX: spec.x + (rand() - 0.5) * 14,
      targetZ: spec.z + (rand() - 0.5) * 14,
      homeX: spec.x,
      homeZ: spec.z,
      territoryRadius: spec.territoryRadius ?? 30,
      behavior: initialBehavior,
      behaviorTimer: 4 + rand() * 8,
      stamina: 100,
      cautionLevel: 0.1,
      curiosity: 0.25 + rand() * 0.65,
      aggression: info.diet === 'Carnivore' ? 0.55 + rand() * 0.35 : 0.1 + rand() * 0.25,
      gaitPhase: rand() * Math.PI * 2,
      currentSpeed: 0,
      attackCooldown: 0,
      telegraphTimer: 0,
      lastTrackDist: 0,
      callTimer: 8 + rand() * 20,
      scanned: false,
      observations: [],
    };
  });

  // Active dinosaur nesting sites with eggs & hatching life-cycle
  const nests: NestSite[] = [
    {
      id: 'nest_trike_1',
      speciesId: 'triceratops',
      x: -22,
      z: 18,
      eggCount: 4,
      hatchProgress: 52,
      hatchedCount: 0,
      disturbed: false,
      discovered: false,
    },
    {
      id: 'nest_para_1',
      speciesId: 'parasaurolophus',
      x: 10,
      z: -31,
      eggCount: 5,
      hatchProgress: 74,
      hatchedCount: 0,
      disturbed: false,
      discovered: false,
    },
    {
      id: 'nest_stego_1',
      speciesId: 'stegosaurus',
      x: 42,
      z: 36,
      eggCount: 3,
      hatchProgress: 38,
      hatchedCount: 0,
      disturbed: false,
      discovered: false,
    },
  ];

  // Pre-seed several natural footprint trails near the crash site & river bank so players can track immediately
  const footprints: FootprintTrack[] = [];
  const seedTrackLine = (
    speciesId: SpeciesId,
    startX: number,
    startZ: number,
    endX: number,
    endZ: number,
    steps: number,
    ageOffset: number,
  ) => {
    const heading = Math.atan2(endX - startX, endZ - startZ);
    for (let i = 0; i < steps; i++) {
      const t = i / Math.max(1, steps - 1);
      const x = startX + (endX - startX) * t + (i % 2 === 0 ? 0.35 : -0.35);
      const z = startZ + (endZ - startZ) * t;
      const y = getTerrainHeight(x, z);
      footprints.push({
        id: `fp_seed_${speciesId}_${i}`,
        speciesId,
        x,
        y,
        z,
        heading,
        createdAtSimTime: -ageOffset * (1 - t * 0.5),
        scale: speciesId === 'brachiosaurus' ? 1.5 : speciesId === 'tyrannosaurus' ? 1.25 : 0.9,
        visibility: 0.92,
        examined: false,
      });
    }
  };

  seedTrackLine('triceratops', -6, 36, -12, 20, 6, 45);
  seedTrackLine('brachiosaurus', 12, 32, 18, 12, 5, 90);
  seedTrackLine('tyrannosaurus', -14, -18, -22, -36, 5, 130);

  return {
    creatures,
    nests,
    footprints,
    giant: {
      active: false,
      phase: 'dormant',
      timer: 26,
      x: -44,
      z: -4,
      heading: 0.5,
      visibility: 0,
      lastEventText: null,
    },
    simTimeSeconds: 0,
    disturbanceLevel: 0,
    eggsHatched: 0,
  };
}

export interface EcosystemStepInput {
  dt: number;
  playerX: number;
  playerZ: number;
  playerNoise: number; // 0..1
  playerCrouching: boolean;
  playerInCave: boolean;
  timeOfDayHours: number; // 0..24
  weather: WeatherType;
  waterLevelOffset: number;
  gracePeriodActive: boolean; // true during first ~15s after spawn
}

export interface EcosystemStepEvents {
  playerDamage: number;
  attackerName: string | null;
  hatchedNest: NestSite | null;
  creatureCalls: { speciesId: SpeciesId; x: number; z: number }[];
  giantEvent: { phase: GiantSuspenseState['phase']; x: number; z: number; message: string } | null;
}

export function isSpeciesActiveHour(speciesId: SpeciesId, hour: number): boolean {
  const cycle = SPECIES_MAP[speciesId].activityCycle;
  const isNight = hour < 5.5 || hour >= 20.0;
  const isTwilight = (hour >= 5.0 && hour < 7.5) || (hour >= 17.5 && hour < 20.5);
  if (cycle === 'Cathemeral') return true;
  if (cycle === 'Diurnal') return !isNight;
  if (cycle === 'Nocturnal') return isNight || isTwilight;
  if (cycle === 'Crepuscular') return isTwilight || !isNight;
  return true;
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/**
 * Pure deterministic ecosystem simulation step.
 * Updates all 13 species AI, herd cohesion, nesting & hatching, footprint decay, and the Elusive Giant suspense system.
 */
export function stepEcosystem(state: EcosystemState, input: EcosystemStepInput): EcosystemStepEvents {
  const { dt, playerX, playerZ, playerNoise, playerCrouching, playerInCave, timeOfDayHours, weather, waterLevelOffset } =
    input;
  state.simTimeSeconds += dt;

  const events: EcosystemStepEvents = {
    playerDamage: 0,
    attackerName: null,
    hatchedNest: null,
    creatureCalls: [],
    giantEvent: null,
  };

  // Weather visibility & noise modifiers
  const weatherVisMult = weather === 'fog' ? 0.55 : weather === 'storm' ? 0.6 : weather === 'rain' ? 0.78 : 1.0;
  const nightVisMult = timeOfDayHours < 5.5 || timeOfDayHours > 20.0 ? 0.65 : 1.0;
  const stealthMult = playerCrouching ? 0.55 : 1.0 + playerNoise * 0.65;

  // Slowly decay global disturbance
  state.disturbanceLevel = Math.max(0, state.disturbanceLevel - dt * 0.015);
  if (playerNoise > 0.65 && !playerInCave) {
    state.disturbanceLevel = Math.min(1, state.disturbanceLevel + dt * 0.06);
  }

  // Update nests & egg hatching life-cycle
  for (let i = 0; i < state.nests.length; i++) {
    const nest = state.nests[i];
    const dPlayer = Math.hypot(playerX - nest.x, playerZ - nest.z);
    if (!playerInCave && dPlayer < 9 && !playerCrouching) {
      nest.disturbed = true;
      state.disturbanceLevel = Math.min(1, state.disturbanceLevel + dt * 0.12);
    }

    if (nest.eggCount > 0 && nest.hatchedCount < 2) {
      // Warm clear/overcast weather speeds incubation
      const rate = weather === 'storm' ? 0.4 : 1.05;
      nest.hatchProgress += dt * rate;
      if (nest.hatchProgress >= 100) {
        nest.hatchProgress = 0;
        nest.eggCount = Math.max(0, nest.eggCount - 1);
        nest.hatchedCount += 1;
        state.eggsHatched += 1;
        events.hatchedNest = nest;

        // Spawn a new juvenile dinosaur right by the nest!
        const parent = state.creatures.find(
          (c) => c.speciesId === nest.speciesId && c.lifeStage === 'adult',
        );
        const juvenileId = `c_juv_${state.creatures.length}`;
        const jx = nest.x + 1.8;
        const jz = nest.z + 1.4;
        state.creatures.push({
          id: juvenileId,
          speciesId: nest.speciesId,
          lifeStage: 'juvenile',
          herdId: parent?.herdId ?? null,
          parentId: parent?.id ?? null,
          x: jx,
          y: getTerrainHeight(jx, jz),
          z: jz,
          vx: 0,
          vz: 0,
          heading: 0,
          targetX: nest.x + 3,
          targetZ: nest.z + 2,
          homeX: nest.x,
          homeZ: nest.z,
          territoryRadius: 20,
          behavior: 'wandering',
          behaviorTimer: 5,
          stamina: 100,
          cautionLevel: 0.25,
          curiosity: 0.7,
          aggression: 0.05,
          gaitPhase: 0,
          currentSpeed: 0,
          attackCooldown: 0,
          telegraphTimer: 0,
          lastTrackDist: 0,
          callTimer: 12,
          scanned: false,
          observations: ['Freshly hatched juvenile'],
        });
      }
    }
  }

  // Compute herd centroids for cohesive grazing/movement
  const herdSums = new Map<string, { x: number; z: number; count: number }>();
  for (let i = 0; i < state.creatures.length; i++) {
    const c = state.creatures[i];
    if (!c.herdId) continue;
    const entry = herdSums.get(c.herdId) ?? { x: 0, z: 0, count: 0 };
    entry.x += c.x;
    entry.z += c.z;
    entry.count += 1;
    herdSums.set(c.herdId, entry);
  }

  // Limit concurrent predator attacks (fair crowd token pool)
  let activeChargingPredators = 0;

  for (let i = 0; i < state.creatures.length; i++) {
    const c = state.creatures[i];
    const info = SPECIES_MAP[c.speciesId];
    const isFlying = c.speciesId === 'pteranodon';
    const isAquatic = c.speciesId === 'mosasaurus' || c.speciesId === 'plesiosaurus';

    c.attackCooldown = Math.max(0, c.attackCooldown - dt);
    c.behaviorTimer -= dt;
    c.callTimer -= dt;

    // Periodic ambient species vocalization
    if (c.callTimer <= 0) {
      c.callTimer = 14 + ((i * 7.3 + state.simTimeSeconds) % 18);
      if (!playerInCave && Math.hypot(c.x - playerX, c.z - playerZ) < 115) {
        events.creatureCalls.push({ speciesId: c.speciesId, x: c.x, z: c.z });
      }
    }

    // 1. Flying species: thermal soaring circles with altitude wave
    if (isFlying) {
      const orbitSpeed = 0.14 + (i % 3) * 0.03;
      const angle = state.simTimeSeconds * orbitSpeed + i * 2.1;
      const radius = 36 + (i % 3) * 14;
      const nx = c.homeX + Math.cos(angle) * radius;
      const nz = c.homeZ + Math.sin(angle) * radius;
      const dx = nx - c.x;
      const dz = nz - c.z;
      c.heading = Math.atan2(dx, dz);
      c.x = nx;
      c.z = nz;
      const groundY = Math.max(0, getTerrainHeight(c.x, c.z));
      const targetAlt = groundY + 17 + Math.sin(state.simTimeSeconds * 0.6 + i) * 5;
      c.y += (targetAlt - c.y) * Math.min(1, dt * 2.5);
      c.currentSpeed = info.baseSpeed;
      c.gaitPhase += dt * 4.2;
      c.behavior = 'soaring';
      continue;
    }

    // 2. Aquatic species: swimming patrols along Pelagic Cove & offshore shelf
    if (isAquatic) {
      const swimAngle = state.simTimeSeconds * (c.speciesId === 'plesiosaurus' ? 0.16 : 0.11) + i * 1.9;
      const rx = c.speciesId === 'mosasaurus' ? 42 : 22;
      const rz = c.speciesId === 'mosasaurus' ? 16 : 11;
      const nx = c.homeX + Math.cos(swimAngle) * rx;
      const nz = Math.max(138, c.homeZ + Math.sin(swimAngle) * rz);
      c.heading = Math.atan2(nx - c.x, nz - c.z);
      c.x = nx;
      c.z = nz;
      c.y = BASE_SEA_LEVEL + waterLevelOffset - (c.speciesId === 'mosasaurus' ? 0.45 : 0.25) + Math.sin(state.simTimeSeconds * 1.4 + i) * 0.22;
      c.currentSpeed = info.baseSpeed;
      c.gaitPhase += dt * 3.0;
      c.behavior = 'swimming';
      continue;
    }

    // 3. Terrestrial dinosaurs: perception, activity cycle, weather, herd & predator-prey dynamics
    const distToPlayer = playerInCave ? 999 : Math.hypot(playerX - c.x, playerZ - c.z);
    const effectiveSense = info.detectionRange * weatherVisMult * nightVisMult * stealthMult;
    const isActiveHour = isSpeciesActiveHour(c.speciesId, timeOfDayHours);

    // Check if an adult is near a nest of its species
    const nearOwnNest = state.nests.find(
      (n) => n.speciesId === c.speciesId && Math.hypot(n.x - c.x, n.z - c.z) < 22,
    );

    // Check if a carnivore is nearby (for herbivore reaction)
    let nearestThreat: CreatureEntity | null = null;
    if (info.diet === 'Herbivore') {
      for (let j = 0; j < state.creatures.length; j++) {
        const other = state.creatures[j];
        if (other.id === c.id) continue;
        const otherInfo = SPECIES_MAP[other.speciesId];
        if (otherInfo.diet === 'Carnivore' && Math.hypot(other.x - c.x, other.z - c.z) < 28) {
          nearestThreat = other;
          break;
        }
      }
    }

    // Juvenile stays close to parent adult
    const parent = c.parentId ? state.creatures.find((p) => p.id === c.parentId) : null;

    // Decision state machine
    if (parent) {
      const distParent = Math.hypot(parent.x - c.x, parent.z - c.z);
      if (distParent > 5.5) {
        c.targetX = parent.x - Math.sin(parent.heading) * 3.0;
        c.targetZ = parent.z - Math.cos(parent.heading) * 3.0;
        c.behavior = parent.behavior === 'fleeing' ? 'fleeing' : 'wandering';
      } else if (c.behaviorTimer <= 0) {
        c.behavior = parent.behavior === 'resting' ? 'resting' : 'grazing';
        c.behaviorTimer = 3.5;
      }
    } else if (nearestThreat && info.estimatedLengthMeters < 14) {
      // Smaller herbivores flee from nearby carnivores
      c.behavior = 'fleeing';
      const awayX = c.x - nearestThreat.x;
      const awayZ = c.z - nearestThreat.z;
      const len = Math.max(0.1, Math.hypot(awayX, awayZ));
      c.targetX = c.x + (awayX / len) * 24;
      c.targetZ = c.z + (awayZ / len) * 24;
      c.behaviorTimer = 4.0;
      c.cautionLevel = Math.min(1, c.cautionLevel + dt * 0.35);
    } else if (!playerInCave && distToPlayer < effectiveSense) {
      // Player detected — reaction depends on temperament, distance, stealth, and nest proximity
      c.cautionLevel = Math.min(1, c.cautionLevel + dt * (playerNoise > 0.5 ? 0.25 : 0.06));

      if (info.diet === 'Carnivore' && !input.gracePeriodActive) {
        // Predators don't mindlessly attack from afar — they stalk/investigate first, then telegraph a charge when close
        if (distToPlayer < 13 && activeChargingPredators < 2 && c.aggression + c.cautionLevel > 0.62) {
          activeChargingPredators += 1;
          c.behavior = 'charging';
          c.targetX = playerX;
          c.targetZ = playerZ;
          c.telegraphTimer = Math.max(0, c.telegraphTimer - dt);

          // Attack impact with telegraph windup
          if (distToPlayer < 3.4 && c.attackCooldown <= 0) {
            if (c.telegraphTimer <= 0) {
              events.playerDamage += c.speciesId === 'tyrannosaurus' ? 28 : c.speciesId === 'velociraptor' ? 14 : 20;
              events.attackerName = info.commonName;
              c.attackCooldown = 2.6;
              c.telegraphTimer = 0.65;
            }
          }
        } else if (distToPlayer < effectiveSense * 0.85) {
          c.behavior = 'stalking';
          c.targetX = playerX;
          c.targetZ = playerZ;
          c.telegraphTimer = 0.55;
        }
      } else if (info.temperament === 'Cautious' && (distToPlayer < 12 || playerNoise > 0.7)) {
        // Cautious herbivores bolt if player runs too close
        c.behavior = 'fleeing';
        const dx = c.x - playerX;
        const dz = c.z - playerZ;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        c.targetX = c.x + (dx / len) * 22;
        c.targetZ = c.z + (dz / len) * 22;
        c.behaviorTimer = 3.5;
      } else if (nearOwnNest && nearOwnNest.disturbed && distToPlayer < 12 && !input.gracePeriodActive) {
        // Parental defense around disturbed nests
        c.behavior = 'parenting';
        c.targetX = nearOwnNest.x + (playerX - nearOwnNest.x) * 0.4;
        c.targetZ = nearOwnNest.z + (playerZ - nearOwnNest.z) * 0.4;
        if (distToPlayer < 3.6 && c.attackCooldown <= 0) {
          events.playerDamage += 16;
          events.attackerName = `${info.commonName} (Nest Defense)`;
          c.attackCooldown = 3.0;
        }
      } else if (c.curiosity > 0.55 && distToPlayer > 12 && distToPlayer < 22 && c.behavior !== 'investigating') {
        // Curious observation rather than combat
        c.behavior = 'investigating';
        c.targetX = c.x + (playerX - c.x) * 0.35;
        c.targetZ = c.z + (playerZ - c.z) * 0.35;
        c.behaviorTimer = 4.5;
      }
    } else if (c.behaviorTimer <= 0) {
      // Autonomous natural routine when player is not disturbing them
      c.cautionLevel = Math.max(0.05, c.cautionLevel - dt * 0.03);
      const roll = ((Math.sin(state.simTimeSeconds * 1.7 + i * 11.3) + 1) * 0.5);

      if (!isActiveHour || (weather === 'storm' && roll < 0.6)) {
        // Rest during off-cycle hours or shelter during heavy thunderstorms
        c.behavior = 'resting';
        c.behaviorTimer = 8 + roll * 8;
        c.targetX = c.x;
        c.targetZ = c.z;
      } else if (nearOwnNest && roll < 0.3) {
        c.behavior = 'parenting';
        c.targetX = nearOwnNest.x + (roll - 0.15) * 8;
        c.targetZ = nearOwnNest.z + (0.15 - roll) * 8;
        c.behaviorTimer = 7;
      } else if (info.diet === 'Herbivore' && roll < 0.48) {
        c.behavior = 'grazing';
        const angle = (state.simTimeSeconds * 0.3 + i * 2.3) % (Math.PI * 2);
        const r = 4 + roll * 10;
        c.targetX = c.homeX + Math.cos(angle) * r;
        c.targetZ = c.homeZ + Math.sin(angle) * r;
        c.behaviorTimer = 6 + roll * 6;
      } else if (roll < 0.66 && c.speciesId !== 'carnotaurus' && c.speciesId !== 'ankylosaurus') {
        // Walk toward river bank to drink
        c.behavior = 'drinking';
        const rz = Math.max(-45, Math.min(72, c.homeZ));
        const rx = getRiverCenterX(rz) + (c.homeX >= getRiverCenterX(rz) ? 10 : -10);
        c.targetX = rx;
        c.targetZ = rz;
        c.behaviorTimer = 9;
      } else {
        // Territory patrol / herd wander
        c.behavior = 'wandering';
        const angle = (state.simTimeSeconds * 0.5 + i * 3.7) % (Math.PI * 2);
        const r = c.territoryRadius * (0.35 + roll * 0.55);
        let tx = c.homeX + Math.cos(angle) * r;
        let tz = c.homeZ + Math.sin(angle) * r;

        // Pull toward herd centroid for natural group travel
        if (c.herdId) {
          const centroid = herdSums.get(c.herdId);
          if (centroid && centroid.count > 1) {
            tx = tx * 0.65 + (centroid.x / centroid.count) * 0.35;
            tz = tz * 0.65 + (centroid.z / centroid.count) * 0.35;
          }
        }
        c.targetX = tx;
        c.targetZ = tz;
        c.behaviorTimer = 7 + roll * 6;
      }
    }

    // Movement integration
    const dx = c.targetX - c.x;
    const dz = c.targetZ - c.z;
    const distTarget = Math.hypot(dx, dz);

    let desiredSpeed = 0;
    if (c.behavior === 'resting') {
      desiredSpeed = 0;
    } else if (c.behavior === 'charging' || c.behavior === 'fleeing') {
      desiredSpeed = info.runSpeed * (c.lifeStage === 'juvenile' ? 0.78 : 1.0);
    } else if (c.behavior === 'stalking') {
      desiredSpeed = info.baseSpeed * 0.72;
    } else if (distTarget > 1.8) {
      desiredSpeed = info.baseSpeed * (c.behavior === 'grazing' ? 0.45 : 0.85);
    }

    if (desiredSpeed > 0.05 && distTarget > 0.5) {
      const desiredHeading = Math.atan2(dx, dz);
      const turnDiff = normalizeAngle(desiredHeading - c.heading);
      const turnRate = c.behavior === 'charging' || c.behavior === 'fleeing' ? 3.8 : 2.0;
      c.heading = normalizeAngle(c.heading + Math.max(-turnRate * dt, Math.min(turnRate * dt, turnDiff)));
    }

    // Smooth acceleration & deceleration
    c.currentSpeed += (desiredSpeed - c.currentSpeed) * Math.min(1, dt * 4.0);
    const stepX = Math.sin(c.heading) * c.currentSpeed * dt;
    const stepZ = Math.cos(c.heading) * c.currentSpeed * dt;
    const nextX = c.x + stepX;
    const nextZ = c.z + stepZ;

    // Keep terrestrial dinosaurs on land inside island bounds
    const inBounds = Math.hypot(nextX, nextZ) < PLAYABLE_RADIUS - 14;
    const nextWater = isWaterAt(nextX, nextZ, waterLevelOffset) && getTerrainHeight(nextX, nextZ) < -0.55;
    if (inBounds && !nextWater) {
      c.x = nextX;
      c.z = nextZ;
      c.vx = stepX / Math.max(0.001, dt);
      c.vz = stepZ / Math.max(0.001, dt);
    } else {
      // Steer gently back toward home territory
      c.targetX = c.homeX;
      c.targetZ = c.homeZ;
      c.currentSpeed *= 0.4;
    }

    c.y = getTerrainHeight(c.x, c.z);
    // Sync gait animation strictly to distance traveled so feet never skate
    const strideLen = Math.max(1.2, info.estimatedHeightMeters * 0.65);
    c.gaitPhase += (c.currentSpeed * dt * Math.PI * 2) / strideLen;

    // Leave persistent footprints on appropriate ground
    if (info.trackType !== 'none' && c.currentSpeed > 0.4) {
      c.lastTrackDist += c.currentSpeed * dt;
      const trackSpacing = Math.max(3.6, info.estimatedLengthMeters * 0.42);
      if (c.lastTrackDist >= trackSpacing) {
        c.lastTrackDist = 0;
        const sideOffset = (state.footprints.length % 2 === 0 ? 1 : -1) * 0.4;
        const fx = c.x + Math.cos(c.heading) * sideOffset;
        const fz = c.z - Math.sin(c.heading) * sideOffset;
        state.footprints.push({
          id: `fp_${Math.floor(state.simTimeSeconds * 10)}_${c.id}`,
          speciesId: c.speciesId,
          x: fx,
          y: getTerrainHeight(fx, fz),
          z: fz,
          heading: c.heading,
          createdAtSimTime: state.simTimeSeconds,
          scale: c.lifeStage === 'juvenile' ? 0.55 : Math.min(1.6, info.estimatedLengthMeters / 9.5),
          visibility: 1.0,
          examined: false,
        });
        if (state.footprints.length > 54) {
          state.footprints.shift();
        }
      }
    }
  }

  // Rain & time gradually wash away footprints
  const decayRate = weather === 'storm' ? 0.014 : weather === 'rain' ? 0.008 : 0.0018;
  for (let i = state.footprints.length - 1; i >= 0; i--) {
    const fp = state.footprints[i];
    fp.visibility -= decayRate * dt;
    if (fp.visibility <= 0.08) {
      state.footprints.splice(i, 1);
    }
  }

  // 4. "THE GIANT YOU NEVER SEE COMPLETELY" suspense director
  if (!playerInCave) {
    state.giant.timer -= dt;
    if (state.giant.phase === 'dormant' && state.giant.timer <= 0) {
      // Position the unseen colossal presence ~62m away in the jungle/river mist
      const angle = (state.simTimeSeconds * 0.37) % (Math.PI * 2);
      state.giant.x = Math.max(-100, Math.min(100, playerX + Math.cos(angle) * 62));
      state.giant.z = Math.max(-90, Math.min(90, playerZ + Math.sin(angle) * 62));
      state.giant.heading = angle + Math.PI * 0.5;
      state.giant.active = true;
      state.giant.phase = 'distant_steps';
      state.giant.timer = 7.5;
      state.giant.visibility = 0.0;
      const msg = 'Deep rhythmic tremors ripple through the soil in the distance...';
      state.giant.lastEventText = msg;
      events.giantEvent = { phase: 'distant_steps', x: state.giant.x, z: state.giant.z, message: msg };
    } else if (state.giant.phase === 'distant_steps') {
      state.giant.x += Math.sin(state.giant.heading) * 2.2 * dt;
      state.giant.z += Math.cos(state.giant.heading) * 2.2 * dt;
      if (state.giant.timer <= 0) {
        state.giant.phase = 'canopy_sway';
        state.giant.timer = 6.0;
        const msg = 'Distant jungle treetops sway violently—birds burst upward from the canopy.';
        state.giant.lastEventText = msg;
        events.giantEvent = { phase: 'canopy_sway', x: state.giant.x, z: state.giant.z, message: msg };
      }
    } else if (state.giant.phase === 'canopy_sway') {
      state.giant.x += Math.sin(state.giant.heading) * 2.5 * dt;
      state.giant.z += Math.cos(state.giant.heading) * 2.5 * dt;
      state.giant.visibility = Math.min(0.42, state.giant.visibility + dt * 0.14);
      if (state.giant.timer <= 0) {
        state.giant.phase = 'silhouette';
        state.giant.timer = 7.5;
        const msg = 'A colossal silhouette drifts behind the treeline fog, leaving massive tracks.';
        state.giant.lastEventText = msg;
        events.giantEvent = { phase: 'silhouette', x: state.giant.x, z: state.giant.z, message: msg };
      }
    } else if (state.giant.phase === 'silhouette') {
      state.giant.x += Math.sin(state.giant.heading) * 2.6 * dt;
      state.giant.z += Math.cos(state.giant.heading) * 2.6 * dt;
      if (state.giant.timer < 3.0) {
        state.giant.visibility = Math.max(0, state.giant.visibility - dt * 0.18);
      }
      if (state.giant.timer <= 0) {
        state.giant.phase = 'dormant';
        state.giant.active = false;
        state.giant.visibility = 0;
        state.giant.timer = 46;
      }
    }
  }

  return events;
}

export function formatTrackAge(ageSeconds: number): string {
  if (ageSeconds < 45) return 'Fresh (< 1 min old)';
  if (ageSeconds < 180) return `Recent (~${Math.round(ageSeconds / 60)} min old)`;
  return 'Weathered (> 5 min old)';
}
