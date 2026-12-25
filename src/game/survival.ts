import { BIOME_BASE_TEMP_C } from './terrain';
import type {
  BehaviorState,
  BiomeId,
  CraftingRecipe,
  InventoryItem,
  PlayerVitals,
  SavedExpedition,
  SpeciesId,
  WeatherType,
} from './types';

export const SAVE_STORAGE_KEY = 'lost_world_untamed_island_save_v1';

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'recipe_medkit',
    resultItemId: 'medkit',
    resultName: 'Field Botanical Salve',
    description: 'Restores +40 Health using antiseptic jungle fronds and mineral clay.',
    ingredients: [
      { itemId: 'edible_frond', name: 'Jungle Cycad Fruit', count: 2 },
      { itemId: 'plant_fiber', name: 'Reinforced Vine Fiber', count: 1 },
    ],
  },
  {
    id: 'recipe_water',
    resultItemId: 'purified_water',
    resultName: 'Purified Canteen',
    description: 'Restores +45 Hydration with volcanic charcoal filtration.',
    ingredients: [
      { itemId: 'plant_fiber', name: 'Reinforced Vine Fiber', count: 1 },
      { itemId: 'mineral_sample', name: 'Volcanic Basalt Mineral', count: 1 },
    ],
  },
  {
    id: 'recipe_camp',
    resultItemId: 'camp_kit',
    resultName: 'Research Camp Kit',
    description: 'Deploy a weatherproof field tent & lantern that restores vitals and shelters from storms.',
    ingredients: [
      { itemId: 'plant_fiber', name: 'Reinforced Vine Fiber', count: 2 },
      { itemId: 'salvage_alloy', name: 'Aircraft Alloy Strut', count: 1 },
    ],
  },
  {
    id: 'recipe_lure',
    resultItemId: 'acoustic_lure',
    resultName: 'Bio-Acoustic Calm Beacon',
    description: 'Emits a low harmonic frequency that calms nearby cautious wildlife.',
    ingredients: [
      { itemId: 'salvage_alloy', name: 'Aircraft Alloy Strut', count: 1 },
      { itemId: 'mineral_sample', name: 'Volcanic Basalt Mineral', count: 1 },
    ],
  },
];

export function createInitialInventory(): InventoryItem[] {
  return [
    {
      id: 'purified_water',
      name: 'Purified Canteen',
      category: 'consumable',
      quantity: 2,
      description: 'Filtered expedition water. Restores +45 Hydration.',
      icon: 'water',
    },
    {
      id: 'edible_frond',
      name: 'Jungle Cycad Fruit',
      category: 'consumable',
      quantity: 2,
      description: 'Nutritious prehistoric fruit harvested from ferns. Restores +30 Hunger.',
      icon: 'berry',
    },
    {
      id: 'medkit',
      name: 'Field Botanical Salve',
      category: 'consumable',
      quantity: 1,
      description: 'Emergency expedition dressing. Restores +40 Health.',
      icon: 'medkit',
    },
    {
      id: 'salvage_alloy',
      name: 'Aircraft Alloy Strut',
      category: 'resource',
      quantity: 1,
      description: 'Lightweight titanium strut salvaged from Flight 09 wreckage.',
      icon: 'flare',
    },
    {
      id: 'plant_fiber',
      name: 'Reinforced Vine Fiber',
      category: 'resource',
      quantity: 1,
      description: 'Strong fibrous jungle vines useful for crafting field shelters and gear.',
      icon: 'fiber',
    },
  ];
}

export function createInitialVitals(): PlayerVitals {
  return {
    health: 100,
    stamina: 100,
    hydration: 92,
    hunger: 90,
    temperatureC: 26,
    isCrouching: false,
    isSprinting: false,
    noiseLevel: 0.1,
    inShelter: false,
  };
}

export function computeAmbientTemperatureC(
  biome: BiomeId,
  timeOfDayHours: number,
  weather: WeatherType,
): number {
  const base = BIOME_BASE_TEMP_C[biome];
  // Diurnal curve: warmest at 14:00, coolest at 04:00
  const diurnal = biome === 'underground' ? 0 : Math.sin(((timeOfDayHours - 8) / 24) * Math.PI * 2) * 4.5;
  const weatherOffset =
    biome === 'underground'
      ? 0
      : weather === 'storm'
        ? -4.5
        : weather === 'rain'
          ? -3.0
          : weather === 'fog'
            ? -1.5
            : 0;
  return Math.round((base + diurnal + weatherOffset) * 10) / 10;
}

export function stepVitals(
  vitals: PlayerVitals,
  dt: number,
  params: {
    isMoving: boolean;
    isSprinting: boolean;
    isCrouching: boolean;
    biome: BiomeId;
    timeOfDayHours: number;
    weather: WeatherType;
    inShelter: boolean;
  },
): PlayerVitals {
  const next = { ...vitals };
  next.isCrouching = params.isCrouching;
  next.isSprinting = params.isSprinting && params.isMoving && next.stamina > 2;
  next.inShelter = params.inShelter;
  next.temperatureC = computeAmbientTemperatureC(params.biome, params.timeOfDayHours, params.weather);

  // Stamina drain / recovery
  if (next.isSprinting) {
    next.stamina = Math.max(0, next.stamina - 16 * dt);
  } else {
    const recovery = params.inShelter ? 22 : params.isMoving ? 8 : 15;
    next.stamina = Math.min(100, next.stamina + recovery * dt);
  }

  // Acoustic signature for wildlife perception
  if (!params.isMoving) {
    next.noiseLevel = 0.05;
  } else if (params.isCrouching) {
    next.noiseLevel = 0.18;
  } else if (next.isSprinting) {
    next.noiseLevel = 0.92;
  } else {
    next.noiseLevel = 0.45;
  }

  // Gentle, meaningful survival drain (never tedious)
  const heatMultiplier = next.temperatureC > 32 ? 1.45 : 1.0;
  const sprintMult = next.isSprinting ? 1.6 : 1.0;
  next.hydration = Math.max(0, next.hydration - 0.19 * heatMultiplier * sprintMult * dt);
  next.hunger = Math.max(0, next.hunger - 0.13 * sprintMult * dt);

  // Camp shelter restores health & warmth gently
  if (params.inShelter && next.hydration > 15 && next.hunger > 15) {
    next.health = Math.min(100, next.health + 4.5 * dt);
  } else if (next.hydration <= 0 || next.hunger <= 0) {
    next.health = Math.max(0, next.health - 1.8 * dt);
  }

  return next;
}

export function canCraftRecipe(inventory: InventoryItem[], recipe: CraftingRecipe): boolean {
  return recipe.ingredients.every((ing) => {
    const found = inventory.find((it) => it.id === ing.itemId);
    return found !== undefined && found.quantity >= ing.count;
  });
}

export function craftItem(
  inventory: InventoryItem[],
  recipe: CraftingRecipe,
): { success: boolean; inventory: InventoryItem[] } {
  if (!canCraftRecipe(inventory, recipe)) {
    return { success: false, inventory };
  }

  const next = inventory.map((item) => ({ ...item }));
  for (const ing of recipe.ingredients) {
    const target = next.find((it) => it.id === ing.itemId);
    if (target) target.quantity -= ing.count;
  }

  const cleaned = next.filter((it) => it.quantity > 0);
  const existingResult = cleaned.find((it) => it.id === recipe.resultItemId);
  if (existingResult) {
    existingResult.quantity += 1;
  } else {
    const iconMap: Record<string, InventoryItem['icon']> = {
      medkit: 'medkit',
      purified_water: 'water',
      camp_kit: 'camp',
      acoustic_lure: 'lure',
    };
    const categoryMap: Record<string, InventoryItem['category']> = {
      medkit: 'consumable',
      purified_water: 'consumable',
      camp_kit: 'equipment',
      acoustic_lure: 'equipment',
    };
    cleaned.push({
      id: recipe.resultItemId,
      name: recipe.resultName,
      category: categoryMap[recipe.resultItemId] ?? 'equipment',
      quantity: 1,
      description: recipe.description,
      icon: iconMap[recipe.resultItemId] ?? 'flare',
    });
  }

  return { success: true, inventory: cleaned };
}

export function addInventoryItem(
  inventory: InventoryItem[],
  newItem: Omit<InventoryItem, 'quantity'>,
  amount = 1,
): InventoryItem[] {
  const next = inventory.map((item) => ({ ...item }));
  const existing = next.find((it) => it.id === newItem.id);
  if (existing) {
    existing.quantity += amount;
  } else {
    next.push({ ...newItem, quantity: amount });
  }
  return next;
}

export interface PhotoScoreInput {
  speciesId: SpeciesId | null;
  distanceMeters: number;
  centerOffsetNorm: number; // 0 = dead center, 1 = edge
  focusError: number; // 0 = razor sharp, 1 = blurry
  behavior: BehaviorState | null;
  zoomLevel: number;
}

export function evaluatePhotoQuality(input: PhotoScoreInput): {
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  caption: string;
} {
  if (!input.speciesId) {
    const landscapeScore = Math.round(Math.max(35, 65 - input.focusError * 35));
    return {
      score: landscapeScore,
      grade: landscapeScore >= 60 ? 'B' : 'C',
      caption: 'Environmental terrain documentation.',
    };
  }

  // Distance sweet spot depends on optical zoom (effective apparent distance ~12-26m)
  const effectiveDist = input.distanceMeters / Math.max(1, input.zoomLevel * 0.72);
  const distScore =
    effectiveDist >= 8 && effectiveDist <= 28
      ? 35
      : Math.max(8, 35 - Math.abs(effectiveDist - 18) * 0.9);

  const framingScore = Math.max(0, 25 * (1 - input.centerOffsetNorm));
  const focusScore = Math.max(0, 25 * (1 - input.focusError * 1.15));

  // Reward natural non-combat behaviors
  let behaviorBonus = 8;
  let behaviorNote = 'observed in natural habitat';
  if (input.behavior === 'grazing' || input.behavior === 'drinking') {
    behaviorBonus = 15;
    behaviorNote = `captured ${input.behavior} peacefully`;
  } else if (input.behavior === 'parenting') {
    behaviorBonus = 18;
    behaviorNote = 'rare parental nest-guarding behavior';
  } else if (input.behavior === 'soaring' || input.behavior === 'swimming') {
    behaviorBonus = 16;
    behaviorNote = `captured ${input.behavior} in motion`;
  } else if (input.behavior === 'resting') {
    behaviorBonus = 13;
    behaviorNote = 'documented at rest';
  }

  const score = Math.round(Math.max(15, Math.min(100, distScore + framingScore + focusScore + behaviorBonus)));
  const grade: 'S' | 'A' | 'B' | 'C' =
    score >= 88 ? 'S' : score >= 74 ? 'A' : score >= 55 ? 'B' : 'C';

  return {
    score,
    grade,
    caption: `${behaviorNote} at ${Math.round(input.distanceMeters)}m (${input.zoomLevel.toFixed(1)}x lens).`,
  };
}

export function formatClockHours(hours: number): string {
  const wrapped = ((hours % 24) + 24) % 24;
  const h = Math.floor(wrapped);
  const m = Math.floor((wrapped - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function saveExpeditionToStorage(data: SavedExpedition): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadExpeditionFromStorage(): SavedExpedition | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedExpedition;
    if (!parsed || parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}
