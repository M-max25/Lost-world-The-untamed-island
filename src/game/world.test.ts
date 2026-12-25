import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBiomeAt,
  getTerrainHeight,
  getCaveFloorHeight,
  isWaterAt,
  resolveCircleCollisions,
} from './terrain';
import { SPECIES_LIST } from './speciesData';
import {
  createInitialEcosystem,
  stepEcosystem,
  formatTrackAge,
  isSpeciesActiveHour,
} from './ecosystemSim';
import {
  CRAFTING_RECIPES,
  addInventoryItem,
  canCraftRecipe,
  craftItem,
  createInitialInventory,
  createInitialVitals,
  evaluatePhotoQuality,
  formatClockHours,
  stepVitals,
} from './survival';

test('island terrain generates all 7 distinct biomes and open crash clearing', () => {
  const spawnH = getTerrainHeight(0, 56);
  assert.ok(spawnH > 2.5 && spawnH < 6.5, `Expected safe open clearing height, got ${spawnH}`);

  assert.equal(getBiomeAt(0, 56), 'jungle');
  assert.equal(getBiomeAt(-6, -12), 'river_valley');
  assert.equal(getBiomeAt(84, -62), 'volcanic');
  assert.equal(getBiomeAt(-78, -74), 'mountains');
  assert.equal(getBiomeAt(-82, 22), 'swamp');
  assert.equal(getBiomeAt(6, 128), 'coastline');
  assert.equal(getBiomeAt(0, 0, true), 'underground');

  // Deep ocean outside island radius
  assert.equal(isWaterAt(240, 240), true);
  // Underground cavern floor returns valid elevation
  assert.ok(Number.isFinite(getCaveFloorHeight(0, 0)));
});

test('circle collision resolution pushes player cleanly out of obstacle', () => {
  const res = resolveCircleCollisions(0.4, 0, 0.5, [{ x: 0, z: 0, radius: 1.0 }]);
  assert.ok(Math.hypot(res.x, res.z) >= 1.49);
});

test('all 13 requested species exist in species database and initial ecosystem', () => {
  assert.equal(SPECIES_LIST.length, 13);
  const eco = createInitialEcosystem();
  const spawnedSpecies = new Set(eco.creatures.map((c) => c.speciesId));
  for (const sp of SPECIES_LIST) {
    assert.ok(spawnedSpecies.has(sp.id), `Missing species ${sp.id} in live ecosystem`);
  }
  assert.ok(eco.nests.length >= 3);
  assert.ok(eco.footprints.length >= 10);
});

test('autonomous ecosystem updates creatures, hatches juveniles, decays tracks in rain, and runs Giant suspense', () => {
  const eco = createInitialEcosystem();
  const initialCount = eco.creatures.length;
  const startTrikeX = eco.creatures[0].x;
  const startTrikeZ = eco.creatures[0].z;

  // Simulate 45 seconds of world time in rain with player safely at spawn
  let hatched = false;
  let giantTriggered = false;
  for (let step = 0; step < 900; step++) {
    const ev = stepEcosystem(eco, {
      dt: 0.05,
      playerX: 0,
      playerZ: 56,
      playerNoise: 0.1,
      playerCrouching: false,
      playerInCave: false,
      timeOfDayHours: 10.5,
      weather: 'rain',
      waterLevelOffset: 0.25,
      gracePeriodActive: step < 300,
    });
    if (ev.hatchedNest) hatched = true;
    if (ev.giantEvent) giantTriggered = true;
  }

  // Dinosaurs moved autonomously
  const movedDist = Math.hypot(eco.creatures[0].x - startTrikeX, eco.creatures[0].z - startTrikeZ);
  assert.ok(movedDist > 1.0, `Expected autonomous herd movement, moved ${movedDist}`);

  // Egg hatched into a new juvenile dinosaur
  assert.equal(hatched, true, 'Expected at least one nest to hatch a juvenile');
  assert.ok(eco.creatures.length > initialCount, 'Juvenile should be added to live creatures');

  // Elusive giant event fired
  assert.equal(giantTriggered, true, 'Expected Unseen Giant suspense event to fire');

  // Activity cycles differentiate nocturnal vs diurnal species
  assert.equal(isSpeciesActiveHour('brachiosaurus', 12), true);
  assert.equal(isSpeciesActiveHour('brachiosaurus', 2), false);
  assert.equal(isSpeciesActiveHour('velociraptor', 2), true);

  // Track age formatting
  assert.equal(formatTrackAge(20), 'Fresh (< 1 min old)');
});

test('survival vitals, crafting recipes, and wildlife photography quality scoring work deterministically', () => {
  const v0 = createInitialVitals();
  const vSprint = stepVitals(v0, 2.0, {
    isMoving: true,
    isSprinting: true,
    isCrouching: false,
    biome: 'volcanic',
    timeOfDayHours: 14,
    weather: 'clear',
    inShelter: false,
  });
  assert.ok(vSprint.stamina < v0.stamina);
  assert.ok(vSprint.hydration < v0.hydration);
  assert.ok(vSprint.temperatureC > 34, `Expected warm volcanic temp, got ${vSprint.temperatureC}`);

  // Crafting a Research Camp Kit requires 2 plant_fiber + 1 salvage_alloy
  let inv = createInitialInventory();
  const campRecipe = CRAFTING_RECIPES.find((r) => r.id === 'recipe_camp')!;
  assert.equal(canCraftRecipe(inv, campRecipe), false);
  inv = addInventoryItem(inv, {
    id: 'plant_fiber',
    name: 'Reinforced Vine Fiber',
    category: 'resource',
    description: 'Vine',
    icon: 'fiber',
  }, 1);
  assert.equal(canCraftRecipe(inv, campRecipe), true);
  const crafted = craftItem(inv, campRecipe);
  assert.equal(crafted.success, true);
  assert.ok(crafted.inventory.some((i) => i.id === 'camp_kit' && i.quantity === 1));

  // Wildlife photography rewards crisp framing + natural behavior
  const sPhoto = evaluatePhotoQuality({
    speciesId: 'triceratops',
    distanceMeters: 22,
    centerOffsetNorm: 0.05,
    focusError: 0.02,
    behavior: 'parenting',
    zoomLevel: 2.0,
  });
  assert.equal(sPhoto.grade, 'S');
  assert.ok(sPhoto.score >= 88);

  const blurryPhoto = evaluatePhotoQuality({
    speciesId: 'triceratops',
    distanceMeters: 65,
    centerOffsetNorm: 0.85,
    focusError: 0.9,
    behavior: 'wandering',
    zoomLevel: 1.0,
  });
  assert.ok(blurryPhoto.score < sPhoto.score);
  assert.equal(formatClockHours(9.5), '09:30');
});
