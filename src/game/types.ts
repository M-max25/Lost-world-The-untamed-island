export type GamePhase =
  | 'title'
  | 'cinematic'
  | 'playing'
  | 'paused'
  | 'gameover';

export type BiomeId =
  | 'jungle'
  | 'river_valley'
  | 'volcanic'
  | 'coastline'
  | 'swamp'
  | 'mountains'
  | 'underground';

export type WeatherType =
  | 'clear'
  | 'overcast'
  | 'fog'
  | 'rain'
  | 'storm';

export type SpeciesId =
  | 'triceratops'
  | 'brachiosaurus'
  | 'stegosaurus'
  | 'parasaurolophus'
  | 'ankylosaurus'
  | 'tyrannosaurus'
  | 'velociraptor'
  | 'allosaurus'
  | 'carnotaurus'
  | 'dilophosaurus'
  | 'pteranodon'
  | 'mosasaurus'
  | 'plesiosaurus';

export type DietType = 'Herbivore' | 'Carnivore' | 'Piscivore';
export type ActivityCycle = 'Diurnal' | 'Nocturnal' | 'Crepuscular' | 'Cathemeral';
export type LifeStage = 'juvenile' | 'adult';

export type BehaviorState =
  | 'grazing'
  | 'wandering'
  | 'drinking'
  | 'resting'
  | 'investigating'
  | 'fleeing'
  | 'stalking'
  | 'charging'
  | 'parenting'
  | 'soaring'
  | 'swimming';

export interface SpeciesInfo {
  id: SpeciesId;
  commonName: string;
  scientificName: string;
  category: 'Herbivore' | 'Carnivore' | 'Flying & Aquatic';
  diet: DietType;
  estimatedLengthMeters: number;
  estimatedHeightMeters: number;
  historicalEpoch: string;
  habitatBiomes: BiomeId[];
  activityCycle: ActivityCycle;
  ecologicalRole: string;
  temperament: 'Docile' | 'Cautious' | 'Territorial' | 'Apex Predator' | 'Pack Hunter' | 'Elusive';
  baseSpeed: number;
  runSpeed: number;
  detectionRange: number;
  bodyColor: string;
  accentColor: string;
  bellyColor: string;
  trackType: 'three-toed-heavy' | 'three-toed-clawed' | 'columnar-sauropod' | 'broad-quadruped' | 'none';
  description: string;
  anachronismNote: string;
  soundPitchHz: number;
}

export interface CreatureEntity {
  id: string;
  speciesId: SpeciesId;
  lifeStage: LifeStage;
  herdId: string | null;
  parentId: string | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  targetX: number;
  targetZ: number;
  homeX: number;
  homeZ: number;
  territoryRadius: number;
  behavior: BehaviorState;
  behaviorTimer: number;
  stamina: number;
  cautionLevel: number; // 0..1 rises when disturbed
  curiosity: number; // 0..1 individual personality trait
  aggression: number; // 0..1 individual personality trait
  gaitPhase: number;
  currentSpeed: number;
  attackCooldown: number;
  telegraphTimer: number;
  lastTrackDist: number;
  callTimer: number;
  scanned: boolean;
  observations: string[];
}

export interface NestSite {
  id: string;
  speciesId: SpeciesId;
  x: number;
  z: number;
  eggCount: number;
  hatchProgress: number; // 0..100
  hatchedCount: number;
  disturbed: boolean;
  discovered: boolean;
}

export interface FootprintTrack {
  id: string;
  speciesId: SpeciesId;
  x: number;
  y: number;
  z: number;
  heading: number;
  createdAtSimTime: number;
  scale: number;
  visibility: number; // 0..1 degrades in rain
  examined: boolean;
}

export type InteractableKind =
  | 'wreckage'
  | 'terminal'
  | 'fossil'
  | 'plant_edible'
  | 'plant_fiber'
  | 'water_source'
  | 'nest'
  | 'footprint'
  | 'cave_entrance'
  | 'cave_exit'
  | 'camp'
  | 'giant_track';

export interface WorldInteractable {
  id: string;
  kind: InteractableKind;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  depletedUntil?: number;
  discovered?: boolean;
  logId?: string;
  speciesId?: SpeciesId;
  caveOnly?: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'resource' | 'consumable' | 'equipment' | 'specimen';
  quantity: number;
  description: string;
  icon: 'berry' | 'water' | 'fiber' | 'mineral' | 'medkit' | 'camp' | 'lure' | 'fossil' | 'flare';
}

export interface CraftingRecipe {
  id: string;
  resultItemId: string;
  resultName: string;
  description: string;
  ingredients: { itemId: string; name: string; count: number }[];
}

export interface ResearchPhoto {
  id: string;
  dataUrl: string;
  speciesId: SpeciesId | null;
  speciesName: string;
  behavior: string;
  biome: BiomeId;
  distanceMeters: number;
  qualityScore: number; // 0..100
  qualityGrade: 'S' | 'A' | 'B' | 'C';
  caption: string;
  timestamp: string;
}

export interface JournalEntry {
  id: string;
  category: 'Species' | 'Track' | 'Evidence' | 'Audio Log' | 'Ecology' | 'Mystery';
  title: string;
  summary: string;
  body: string;
  biome: BiomeId;
  simTimeFormatted: string;
}

export interface MissionItem {
  id: string;
  title: string;
  description: string;
  isMain: boolean;
  progress: number;
  target: number;
  completed: boolean;
}

export interface ResearchCamp {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  biome: BiomeId;
}

export interface PlayerVitals {
  health: number; // 0..100
  stamina: number; // 0..100
  hydration: number; // 0..100
  hunger: number; // 0..100
  temperatureC: number;
  isCrouching: boolean;
  isSprinting: boolean;
  noiseLevel: number; // 0..1
  inShelter: boolean;
}

export interface GiantSuspenseState {
  active: boolean;
  phase: 'dormant' | 'distant_steps' | 'canopy_sway' | 'bird_flush' | 'silhouette';
  timer: number;
  x: number;
  z: number;
  heading: number;
  visibility: number;
  lastEventText: string | null;
}

export interface GameSettings {
  graphicsQuality: 'low' | 'medium' | 'high';
  mouseSensitivity: number;
  fov: number;
  masterVolume: number;
  muted: boolean;
  timeScale: number; // 1 = normal, 2 = fast
}

export interface ScannerTargetHUD {
  creatureId: string;
  speciesId: SpeciesId;
  speciesName: string;
  scientificName: string;
  diet: DietType;
  behavior: BehaviorState;
  lifeStage: LifeStage;
  distance: number;
  progress: number; // 0..1
  alreadyScanned: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  vitals: PlayerVitals;
  playerX: number;
  playerY: number;
  playerZ: number;
  headingDeg: number;
  biome: BiomeId;
  biomeName: string;
  inCave: boolean;
  timeOfDayHours: number; // 0..24
  timeFormatted: string;
  dayNumber: number;
  weather: WeatherType;
  weatherLabel: string;
  waterLevelOffset: number;
  flashlightOn: boolean;
  cameraThirdPerson: boolean;
  cameraModeOpen: boolean;
  scannerActive: boolean;
  scannerTarget: ScannerTargetHUD | null;
  interactPrompt: {
    id: string;
    label: string;
    sublabel?: string;
    kind: InteractableKind;
  } | null;
  activeToast: {
    id: number;
    title: string;
    subtitle: string;
  } | null;
  ambientCue: string | null;
  cinematicBeat: {
    sceneIndex: number;
    caption: string;
    showTitle: boolean;
  } | null;
  discoveredSpeciesIds: SpeciesId[];
  speciesObservations: Record<string, string[]>;
  photos: ResearchPhoto[];
  journal: JournalEntry[];
  inventory: InventoryItem[];
  missions: MissionItem[];
  camps: ResearchCamp[];
  creatureMarkers: { id: string; speciesId: SpeciesId; x: number; z: number; scanned: boolean }[];
  nestMarkers: { id: string; speciesId: SpeciesId; x: number; z: number; discovered: boolean }[];
  ecosystemImpact: {
    disturbanceLevel: number;
    tracksExamined: number;
    eggsHatched: number;
    plantsHarvested: number;
  };
  damageFlash: number;
  causeOfDefeat: string | null;
}

export interface SavedExpedition {
  version: number;
  savedAt: string;
  playerX: number;
  playerZ: number;
  inCave: boolean;
  vitals: PlayerVitals;
  timeOfDayHours: number;
  dayNumber: number;
  weather: WeatherType;
  discoveredSpeciesIds: SpeciesId[];
  speciesObservations: Record<string, string[]>;
  journal: JournalEntry[];
  photos: ResearchPhoto[];
  inventory: InventoryItem[];
  missions: MissionItem[];
  camps: ResearchCamp[];
  collectedLogIds: string[];
  ecosystemImpact: {
    disturbanceLevel: number;
    tracksExamined: number;
    eggsHatched: number;
    plantsHarvested: number;
  };
}
