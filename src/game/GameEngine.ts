import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ExpeditionAudioEngine } from './audioEngine';
import {
  DinosaurRig,
  animateDinosaurRig,
  createDinosaurRig,
  createElusiveGiantSilhouette,
  createNestMesh,
  createResearcherAvatar,
} from './dinoModels';
import {
  EcosystemState,
  createInitialEcosystem,
  formatTrackAge,
  stepEcosystem,
} from './ecosystemSim';
import { SPECIES_MAP } from './speciesData';
import { CINEMATIC_BEATS, EXPEDITION_LOGS, createInitialMissions } from './storyData';
import {
  CRAFTING_RECIPES,
  addInventoryItem,
  craftItem,
  createInitialInventory,
  createInitialVitals,
  evaluatePhotoQuality,
  formatClockHours,
  loadExpeditionFromStorage,
  saveExpeditionToStorage,
  stepVitals,
} from './survival';
import {
  BIOME_LABELS,
  CAVE_ORIGIN_X,
  CAVE_ORIGIN_Z,
  CAVE_RADIUS,
  PLAYABLE_RADIUS,
  getBiomeAt,
  getCaveFloorHeight,
  getTerrainHeight,
  getWaterDepthAt,
  resolveCircleCollisions,
} from './terrain';
import { createProceduralTextures, ProceduralTexturePack } from './textures';
import type {
  BiomeId,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InventoryItem,
  JournalEntry,
  MissionItem,
  PlayerVitals,
  ResearchCamp,
  ResearchPhoto,
  SavedExpedition,
  ScannerTargetHUD,
  SpeciesId,
  WeatherType,
  WorldInteractable,
} from './types';
import { BuiltWorld, buildIslandWorld } from './worldBuilder';

const WEATHER_CYCLE: WeatherType[] = ['clear', 'overcast', 'rain', 'fog', 'storm', 'clear'];
const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'Clear Tropical Sky',
  overcast: 'High Marine Cloud',
  fog: 'Dense Valley Mist',
  rain: 'Tropical Rainfall',
  storm: 'Violent Thunderstorm',
};

// Pre-allocated zero-GC scratch vectors
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3C = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToggleTablet: (tab?: 'species' | 'journal' | 'photos' | 'map' | 'inventory' | 'missions') => void;
  onToggleCameraMode: (open: boolean) => void;
  onTogglePause: () => void;
}

export class LostWorldEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTexturePack;
  private world: BuiltWorld;
  private audio: ExpeditionAudioEngine;

  // Lighting & Atmospheric Sky-Blue Dome
  private skyDome: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private flashlight: THREE.SpotLight;
  private fog: THREE.FogExp2;
  private envRT: THREE.WebGLRenderTarget | null = null;

  // Dynamic 3D entities
  private dinoRigs = new Map<string, DinosaurRig>();
  private nestMeshes = new Map<string, THREE.Group>();
  private footprintPool: THREE.Mesh[] = [];
  private giantSilhouette: THREE.Group;
  private researcherAvatar: THREE.Group;

  // Simulation & Player State
  private phase: GamePhase = 'title';
  private ecosystem: EcosystemState;
  private vitals: PlayerVitals = createInitialVitals();
  private inventory: InventoryItem[] = createInitialInventory();
  private missions: MissionItem[] = createInitialMissions();
  private journal: JournalEntry[] = [];
  private photos: ResearchPhoto[] = [];
  private camps: ResearchCamp[] = [];
  private discoveredSpecies = new Set<SpeciesId>();
  private speciesObservations: Record<string, string[]> = {};
  private collectedLogs = new Set<string>();

  private playerX = 8.5;
  private playerY = 5;
  private playerZ = 56;
  private playerVy = 0;
  private playerYaw = 0.22; // Frames Flight 09 in 3/4 view on left + open River Valley, flowers & Brachiosaurus ahead!
  private playerPitch = -0.01;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private strideAccum = 0;
  private inCave = false;
  private graceTimer = 16;

  // Time & Weather
  private timeOfDayHours = 10.4; // Radiant mid-morning sky-blue tropical sunlight
  private dayNumber = 1;
  private weather: WeatherType = 'clear';
  private weatherTimer = 95;
  private weatherIndex = 0;
  private waterLevelOffset = 0;
  private lightningFlash = 0;
  private thunderCooldown = 8;

  // Tools & Modes
  private flashlightOn = false;
  private cameraThirdPerson = false;
  private cameraModeOpen = false;
  private cameraZoom = 1.0;
  private cameraFocus = 0.5;
  private scannerActive = false;
  private scannerTarget: ScannerTargetHUD | null = null;
  private scanProgress = 0;
  private lastScannedId: string | null = null;
  private raycaster = new THREE.Raycaster();

  // Cinematic & Feedback
  private cinematicElapsed = 0;
  private trauma = 0;
  private damageFlash = 0;
  private causeOfDefeat: string | null = null;
  private toastCounter = 0;
  private activeToast: { id: number; title: string; subtitle: string; expiresAt: number } | null = null;
  private ambientCue: { text: string; expiresAt: number } | null = null;
  private tracksExamined = 0;
  private plantsHarvested = 0;

  // Settings
  private settings: GameSettings = {
    graphicsQuality: 'high',
    mouseSensitivity: 1.0,
    fov: 68,
    masterVolume: 0.65,
    muted: false,
    timeScale: 1,
  };

  // Input state
  private keys = new Set<string>();
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hudEmitAccum = 0;
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private totalElapsed = 0;
  private tabletOpen = false;
  private caveDripTimer = 4;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new ExpeditionAudioEngine();

    // Renderer configured strictly per Three.js & Software-WebGL guidelines
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x7cc8f7, 0.0022);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x42a5f5);

    // Studio RoomEnvironment PBR IBL (runs on every device for crisp reflections)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, aspect, 0.15, 780);

    // Photorealistic Physical Sky-Blue Atmospheric Dome Shader (never blows out to white!)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color('#1470d6') },
        uMidSkyColor: { value: new THREE.Color('#42a8f5') },
        uHorizonColor: { value: new THREE.Color('#a4dcff') },
        uSunColor: { value: new THREE.Color('#fff5d6') },
        uSunDir: { value: new THREE.Vector3(0.3, 0.65, -0.55).normalize() },
        uSunGlow: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uMidSkyColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uSunGlow;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Rich Rayleigh tropical sky-blue vertical atmospheric gradient
          vec3 lower = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, h));
          vec3 col = mix(lower, uZenithColor, smoothstep(0.2, 0.85, h));

          // Crisp solar disc + soft atmospheric Mie scattering halo
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 12.0) * 0.24 * uSunGlow;
          float core = smoothstep(0.9972, 0.9994, sunDot) * 1.15 * uSunGlow;
          col += uSunColor * (halo + core);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(620, 32, 20), this.skyMat);
    this.scene.add(this.skyDome);

    // Balanced Warm Tropical Sun Key Light + Sky-Blue Hemisphere Fill + Cool Azure Rim Light
    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.35);
    this.sunLight.position.set(80, 115, 45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    this.sunLight.shadow.camera.left = -85;
    this.sunLight.shadow.camera.right = 85;
    this.sunLight.shadow.camera.top = 85;
    this.sunLight.shadow.camera.bottom = -85;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x52b6ff, 0.55);
    this.rimLight.position.set(-70, 55, -80);
    this.scene.add(this.rimLight);

    this.hemiLight = new THREE.HemisphereLight(0x5cbdff, 0x2d5424, 0.78);
    this.scene.add(this.hemiLight);

    // Player tactical headlamp / flashlight (attached to camera)
    this.flashlight = new THREE.SpotLight(0xfff4df, 0, 48, Math.PI * 0.24, 0.45, 1.5);
    this.flashlight.position.set(0, 0, 0);
    this.flashlight.target.position.set(0, 0, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);
    this.scene.add(this.camera);

    // Build textures & photorealistic island world
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildIslandWorld(this.scene, this.textures, this.isSoftwareGl);

    // Initialize ecosystem & 3D creature rigs
    this.ecosystem = createInitialEcosystem();
    this.syncCreatureRigs();
    this.initFootprintPool();

    // Unseen Giant silhouette & third-person researcher avatar
    this.giantSilhouette = createElusiveGiantSilhouette();
    this.scene.add(this.giantSilhouette);

    this.researcherAvatar = createResearcherAvatar();
    this.researcherAvatar.visible = false;
    this.scene.add(this.researcherAvatar);

    // Initial journal entry establishing the expedition premise
    this.journal.push({
      id: 'j_intro',
      category: 'Mystery',
      title: 'Emergency Landing — Uncharted Pacific Island',
      summary: 'Flight 09 went down in a sudden tropical storm near the southern jungle.',
      body: 'Field Tablet online. Primary objective: inspect the aircraft wreckage for telemetry, catalog the island’s anomalous prehistoric wildlife with the Scanner [Q] and Camera [P], and locate previous expedition research stations.',
      biome: 'jungle',
      simTimeFormatted: 'Day 1 · 08:24',
    });

    this.playerY = getTerrainHeight(this.playerX, this.playerZ);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.updateSunAndAtmosphere(0.016);
    this.emitHudSnapshot();
    this.lastTimestamp = performance.now();
    this.tick();
  }

  private initFootprintPool() {
    const geo = new THREE.PlaneGeometry(1.1, 1.35);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 56; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.footprintThreeToed,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.footprintPool.push(mesh);
    }
  }

  private syncCreatureRigs() {
    for (const creature of this.ecosystem.creatures) {
      if (!this.dinoRigs.has(creature.id)) {
        const rig = createDinosaurRig(creature, this.textures);
        this.scene.add(rig.root);
        this.dinoRigs.set(creature.id, rig);
      }
    }
    for (const nest of this.ecosystem.nests) {
      if (!this.nestMeshes.has(nest.id)) {
        const mesh = createNestMesh(nest.eggCount);
        const y = getTerrainHeight(nest.x, nest.z);
        mesh.position.set(nest.x, y, nest.z);
        this.scene.add(mesh);
        this.nestMeshes.set(nest.id, mesh);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // PUBLIC CONTROL API (CALLED BY REACT SHELL)
  // ---------------------------------------------------------------------------
  public startNewExpedition(skipCinematic = false) {
    if (!skipCinematic) {
      this.audio.unlock();
    }
    this.resetWorldState();
    if (skipCinematic) {
      this.enterPlayingState();
    } else {
      this.phase = 'cinematic';
      this.cinematicElapsed = 0;
      this.world.cinematicPlane.visible = true;
      document.body.dataset.state = 'playing';
      this.emitHudSnapshot();
    }
  }

  public skipCinematic() {
    if (this.phase !== 'cinematic') return;
    this.world.cinematicPlane.visible = false;
    this.enterPlayingState();
  }

  public continueExpedition(): boolean {
    const saved = loadExpeditionFromStorage();
    if (!saved) return false;
    this.audio.unlock();
    this.resetWorldState();

    this.playerX = saved.playerX;
    this.playerZ = saved.playerZ;
    this.inCave = saved.inCave;
    this.playerY = this.inCave
      ? getCaveFloorHeight(this.playerX - CAVE_ORIGIN_X, this.playerZ - CAVE_ORIGIN_Z)
      : getTerrainHeight(this.playerX, this.playerZ);
    this.vitals = { ...saved.vitals };
    this.timeOfDayHours = saved.timeOfDayHours;
    this.dayNumber = saved.dayNumber;
    this.weather = saved.weather;
    this.discoveredSpecies = new Set(saved.discoveredSpeciesIds);
    this.speciesObservations = { ...saved.speciesObservations };
    this.journal = [...saved.journal];
    this.photos = [...saved.photos];
    this.inventory = [...saved.inventory];
    this.missions = [...saved.missions];
    this.collectedLogs = new Set(saved.collectedLogIds);
    this.tracksExamined = saved.ecosystemImpact.tracksExamined;
    this.plantsHarvested = saved.ecosystemImpact.plantsHarvested;
    this.camps = [...saved.camps];
    this.camps.forEach((c) => this.world.addCampVisual(c.x, c.y, c.z));

    this.enterPlayingState();
    this.showToast('Expedition Restored', `Day ${this.dayNumber} · ${BIOME_LABELS[this.getCurrentBiome()]}`);
    return true;
  }

  public saveExpedition(): boolean {
    const data: SavedExpedition = {
      version: 1,
      savedAt: new Date().toISOString(),
      playerX: this.playerX,
      playerZ: this.playerZ,
      inCave: this.inCave,
      vitals: { ...this.vitals },
      timeOfDayHours: this.timeOfDayHours,
      dayNumber: this.dayNumber,
      weather: this.weather,
      discoveredSpeciesIds: Array.from(this.discoveredSpecies),
      speciesObservations: this.speciesObservations,
      journal: this.journal,
      photos: this.photos.slice(0, 12), // Keep storage compact
      inventory: this.inventory,
      missions: this.missions,
      camps: this.camps,
      collectedLogIds: Array.from(this.collectedLogs),
      ecosystemImpact: {
        disturbanceLevel: this.ecosystem.disturbanceLevel,
        tracksExamined: this.tracksExamined,
        eggsHatched: this.ecosystem.eggsHatched,
        plantsHarvested: this.plantsHarvested,
      },
    };
    const ok = saveExpeditionToStorage(data);
    if (ok) {
      this.showToast('Expedition Saved', 'Field records synced to local archive.');
    }
    return ok;
  }

  private resetWorldState() {
    this.vitals = createInitialVitals();
    this.inventory = createInitialInventory();
    this.missions = createInitialMissions();
    this.discoveredSpecies.clear();
    this.speciesObservations = {};
    this.collectedLogs.clear();
    this.photos = [];
    this.camps = [];
    this.world.dynamicCampsGroup.clear();
    this.journal = [
      {
        id: 'j_intro',
        category: 'Mystery',
        title: 'Emergency Landing — Uncharted Pacific Island',
        summary: 'Flight 09 went down in a sudden tropical storm near the southern jungle.',
        body: 'Field Tablet online. Primary objective: inspect the aircraft wreckage for telemetry, catalog the island’s anomalous prehistoric wildlife with the Scanner [Q] and Camera [P], and locate previous expedition research stations.',
        biome: 'jungle',
        simTimeFormatted: 'Day 1 · 08:24',
      },
    ];
    this.playerX = 8.5;
    this.playerZ = 56;
    this.playerY = getTerrainHeight(8.5, 56);
    this.playerYaw = 0.22; // Frames Flight 09 in 3/4 view on left + River Valley & Brachiosaurus ahead!
    this.playerPitch = -0.01;
    this.playerVy = 0;
    this.inCave = false;
    this.timeOfDayHours = 10.4;
    this.dayNumber = 1;
    this.weather = 'clear';
    this.waterLevelOffset = 0;
    this.graceTimer = 16;
    this.damageFlash = 0;
    this.causeOfDefeat = null;
    this.flashlightOn = false;
    this.cameraModeOpen = false;
    this.scannerActive = false;
    this.tabletOpen = false;
    this.keys.clear();
  }

  private enterPlayingState() {
    this.phase = 'playing';
    this.keys.clear();
    this.world.cinematicPlane.visible = false;
    document.body.dataset.state = 'playing';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.emitHudSnapshot();
  }

  public setPaused(paused: boolean) {
    if (this.phase === 'title' || this.phase === 'gameover') return;
    this.phase = paused ? 'paused' : 'playing';
    document.body.dataset.state = this.phase;
    this.keys.clear();
    if (paused && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHudSnapshot();
  }

  public returnToTitle() {
    this.phase = 'title';
    this.tabletOpen = false;
    this.cameraModeOpen = false;
    this.world.cinematicPlane.visible = false;
    document.body.dataset.state = 'title';
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHudSnapshot();
  }

  public setTabletOpen(open: boolean) {
    this.tabletOpen = open;
    this.keys.clear();
    if (open) {
      this.cameraModeOpen = false;
      this.callbacks.onToggleCameraMode(false);
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHudSnapshot();
  }

  public setCameraMode(open: boolean) {
    if (this.phase !== 'playing') return;
    this.cameraModeOpen = open;
    if (open) {
      this.scannerActive = false;
      this.cameraZoom = 1.4;
      this.cameraFocus = 0.5;
    } else {
      this.cameraZoom = 1.0;
    }
    this.camera.fov = this.settings.fov / this.cameraZoom;
    this.camera.updateProjectionMatrix();
    this.callbacks.onToggleCameraMode(open);
    this.emitHudSnapshot();
  }

  public setCameraZoomAndFocus(zoom: number, focus: number) {
    this.cameraZoom = Math.max(1.0, Math.min(6.0, zoom));
    this.cameraFocus = Math.max(0, Math.min(1, focus));
    if (this.cameraModeOpen) {
      this.camera.fov = this.settings.fov / this.cameraZoom;
      this.camera.updateProjectionMatrix();
    }
  }

  public toggleScanner() {
    if (this.phase !== 'playing') return;
    this.scannerActive = !this.scannerActive;
    if (this.scannerActive && this.cameraModeOpen) {
      this.setCameraMode(false);
    }
    this.emitHudSnapshot();
  }

  public toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 8.5 : 0;
    this.emitHudSnapshot();
  }

  public toggleCameraPerspective() {
    this.cameraThirdPerson = !this.cameraThirdPerson;
    this.researcherAvatar.visible = this.cameraThirdPerson;
    this.emitHudSnapshot();
  }

  public updateSettings(partial: Partial<GameSettings>) {
    this.settings = { ...this.settings, ...partial };
    this.audio.setVolume(this.settings.masterVolume, this.settings.muted);
    if (!this.cameraModeOpen) {
      this.camera.fov = this.settings.fov;
      this.camera.updateProjectionMatrix();
    }
    if (!this.isSoftwareGl) {
      const pr =
        this.settings.graphicsQuality === 'low'
          ? 1
          : this.settings.graphicsQuality === 'medium'
            ? 1.5
            : Math.min(window.devicePixelRatio, 2);
      this.renderer.setPixelRatio(pr);
      this.renderer.shadowMap.enabled = this.settings.graphicsQuality !== 'low';
    }
    this.emitHudSnapshot();
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public setWeatherManual(weather: WeatherType) {
    this.weather = weather;
    this.weatherTimer = 75;
    this.emitHudSnapshot();
  }

  public setTimeOfDayManual(hours: number) {
    this.timeOfDayHours = ((hours % 24) + 24) % 24;
    this.updateSunAndAtmosphere(0.016);
    this.emitHudSnapshot();
  }

  public requestPointerLock() {
    if (this.phase !== 'playing' || this.tabletOpen) return;
    this.audio.unlock();
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignored if blocked by iframe/sandbox
    }
  }

  // ---------------------------------------------------------------------------
  // SURVIVAL, CRAFTING & CAMP DEPLOYMENT
  // ---------------------------------------------------------------------------
  public useInventoryItem(itemId: string): boolean {
    const idx = this.inventory.findIndex((i) => i.id === itemId && i.quantity > 0);
    if (idx === -1) return false;

    if (itemId === 'purified_water') {
      this.vitals.hydration = Math.min(100, this.vitals.hydration + 45);
      this.showToast('Hydration Restored', '+45 Hydration from Purified Canteen');
    } else if (itemId === 'edible_frond') {
      this.vitals.hunger = Math.min(100, this.vitals.hunger + 30);
      this.showToast('Nourished', '+30 Hunger from Jungle Cycad Fruit');
    } else if (itemId === 'medkit') {
      this.vitals.health = Math.min(100, this.vitals.health + 40);
      this.showToast('Wounds Treated', '+40 Health from Botanical Salve');
    } else if (itemId === 'camp_kit') {
      return this.deployResearchCamp();
    } else if (itemId === 'acoustic_lure') {
      // Calms all nearby wildlife caution levels
      for (const c of this.ecosystem.creatures) {
        if (Math.hypot(c.x - this.playerX, c.z - this.playerZ) < 48) {
          c.cautionLevel = 0;
          if (c.behavior === 'charging' || c.behavior === 'stalking') {
            c.behavior = 'wandering';
            c.behaviorTimer = 10;
          }
        }
      }
      this.audio.playDiscoveryChord();
      this.showToast('Calm Beacon Activated', 'Nearby wildlife tension reduced.');
    } else {
      return false;
    }

    const next = this.inventory.map((i) => ({ ...i }));
    next[idx].quantity -= 1;
    this.inventory = next.filter((i) => i.quantity > 0);
    this.emitHudSnapshot();
    return true;
  }

  public craftRecipeById(recipeId: string): boolean {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    const res = craftItem(this.inventory, recipe);
    if (!res.success) return false;
    this.inventory = res.inventory;
    this.audio.playDiscoveryChord();
    this.showToast('Equipment Crafted', recipe.resultName);
    this.emitHudSnapshot();
    return true;
  }

  public deployResearchCamp(): boolean {
    if (this.inCave) {
      this.showToast('Cannot Deploy Underground', 'Research camps must be placed on surface terrain.');
      return false;
    }
    const kitIdx = this.inventory.findIndex((i) => i.id === 'camp_kit' && i.quantity > 0);
    if (kitIdx === -1) return false;

    const cx = this.playerX - Math.sin(this.playerYaw) * 4.5;
    const cz = this.playerZ - Math.cos(this.playerYaw) * 4.5;
    const cy = getTerrainHeight(cx, cz);
    const biome = getBiomeAt(cx, cz);

    const camp: ResearchCamp = {
      id: `camp_${this.camps.length + 1}`,
      name: `Field Camp ${this.camps.length + 1} (${BIOME_LABELS[biome]})`,
      x: cx,
      y: cy,
      z: cz,
      biome,
    };
    this.camps.push(camp);
    this.world.addCampVisual(cx, cy, cz);
    this.world.interactables.push({
      id: `int_${camp.id}`,
      kind: 'camp',
      label: `Rest & Recover at ${camp.name}`,
      sublabel: 'Restores Health, Stamina & Saves Progress',
      x: cx,
      y: cy + 1.2,
      z: cz,
      radius: 5.0,
    });

    const next = this.inventory.map((i) => ({ ...i }));
    next[kitIdx].quantity -= 1;
    this.inventory = next.filter((i) => i.quantity > 0);

    this.advanceMission('m_establish_camp', 1);
    this.addJournalEntry({
      id: `j_${camp.id}`,
      category: 'Ecology',
      title: `Established ${camp.name}`,
      summary: 'Temporary field shelter erected with solar lantern and supply cache.',
      body: `Camp established at (${Math.round(cx)}, ${Math.round(cz)}) in ${BIOME_LABELS[biome]}. Provides protection from tropical storms and restores expedition vitals.`,
      biome,
    });
    this.audio.playDiscoveryChord();
    this.showToast('Research Camp Established', camp.name);
    this.saveExpedition();
    this.emitHudSnapshot();
    return true;
  }

  // ---------------------------------------------------------------------------
  // WILDLIFE PHOTOGRAPHY CAPTURE
  // ---------------------------------------------------------------------------
  public captureWildlifePhoto(): ResearchPhoto {
    this.audio.unlock();
    this.audio.playShutter();

    // Find best creature inside viewfinder cone
    const target = this.findViewfinderSubject();
    const idealFocus = target ? Math.min(1, Math.max(0, target.distance / 75)) : 0.5;
    const focusError = Math.abs(this.cameraFocus - idealFocus);

    const evaluation = evaluatePhotoQuality({
      speciesId: target?.speciesId ?? null,
      distanceMeters: target?.distance ?? 45,
      centerOffsetNorm: target?.centerOffset ?? 0.5,
      focusError,
      behavior: target?.behavior ?? null,
      zoomLevel: this.cameraZoom,
    });

    // Capture crisp live WebGL frame
    this.renderer.render(this.scene, this.camera);
    let dataUrl = '';
    try {
      const srcCanvas = this.renderer.domElement;
      const thumb = document.createElement('canvas');
      thumb.width = 480;
      thumb.height = 270;
      const ctx = thumb.getContext('2d');
      if (ctx) {
        ctx.drawImage(srcCanvas, 0, 0, thumb.width, thumb.height);
        dataUrl = thumb.toDataURL('image/jpeg', 0.8);
      }
    } catch {
      dataUrl = '';
    }

    const biome = this.getCurrentBiome();
    const spInfo = target ? SPECIES_MAP[target.speciesId] : null;
    const photo: ResearchPhoto = {
      id: `photo_${Date.now()}`,
      dataUrl,
      speciesId: target?.speciesId ?? null,
      speciesName: spInfo ? spInfo.commonName : BIOME_LABELS[biome],
      behavior: target ? target.behavior : 'landscape',
      biome,
      distanceMeters: Math.round(target?.distance ?? 30),
      qualityScore: evaluation.score,
      qualityGrade: evaluation.grade,
      caption: evaluation.caption,
      timestamp: `Day ${this.dayNumber} · ${formatClockHours(this.timeOfDayHours)}`,
    };

    this.photos.unshift(photo);
    if (this.photos.length > 24) this.photos.pop();

    if (target && spInfo) {
      this.recordSpeciesDiscovery(target.speciesId, `Photographed ${target.behavior} (Grade ${evaluation.grade})`);
      this.advanceMission('m_wildlife_photo', 1);
      this.showToast(`Photo Saved — Grade ${evaluation.grade}`, `${spInfo.commonName} · ${evaluation.score}/100`);
    } else {
      this.showToast('Field Photograph Saved', `${BIOME_LABELS[biome]} · Grade ${evaluation.grade}`);
    }

    this.emitHudSnapshot();
    return photo;
  }

  private findViewfinderSubject(): {
    creatureId: string;
    speciesId: SpeciesId;
    distance: number;
    centerOffset: number;
    behavior: ScannerTargetHUD['behavior'];
  } | null {
    let best: {
      creatureId: string;
      speciesId: SpeciesId;
      distance: number;
      centerOffset: number;
      behavior: ScannerTargetHUD['behavior'];
    } | null = null;
    let bestScore = Infinity;

    for (const c of this.ecosystem.creatures) {
      _v3A.set(c.x, c.y + 1.8, c.z);
      const dist = _v3A.distanceTo(this.camera.position);
      if (dist > 115) continue;
      _v3A.project(this.camera);
      if (_v3A.z < -1 || _v3A.z > 1) continue;
      const offset = Math.hypot(_v3A.x, _v3A.y);
      if (offset < 0.55) {
        const rank = offset * 40 + dist * 0.25;
        if (rank < bestScore) {
          bestScore = rank;
          best = {
            creatureId: c.id,
            speciesId: c.speciesId,
            distance: dist,
            centerOffset: offset,
            behavior: c.behavior,
          };
        }
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // INTERACTIONS, SCANNING & MISSIONS
  // ---------------------------------------------------------------------------
  private findNearestInteractable(): {
    id: string;
    kind: WorldInteractable['kind'];
    label: string;
    sublabel?: string;
    ref?: WorldInteractable;
    nestId?: string;
    footprintId?: string;
  } | null {
    let bestDist = Infinity;
    let best: {
      id: string;
      kind: WorldInteractable['kind'];
      label: string;
      sublabel?: string;
      ref?: WorldInteractable;
      nestId?: string;
      footprintId?: string;
    } | null = null;

    // Static & camp interactables
    for (const item of this.world.interactables) {
      if (Boolean(item.caveOnly) !== this.inCave) continue;
      if (item.depletedUntil && this.ecosystem.simTimeSeconds < item.depletedUntil) continue;
      const d = Math.hypot(item.x - this.playerX, item.z - this.playerZ);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        best = { id: item.id, kind: item.kind, label: item.label, sublabel: item.sublabel, ref: item };
      }
    }

    if (!this.inCave) {
      // Nesting sites
      for (const nest of this.ecosystem.nests) {
        const d = Math.hypot(nest.x - this.playerX, nest.z - this.playerZ);
        if (d < 5.0 && d < bestDist) {
          bestDist = d;
          best = {
            id: nest.id,
            kind: 'nest',
            label: `Examine ${SPECIES_MAP[nest.speciesId].commonName} Nest (${nest.eggCount} eggs)`,
            sublabel: `Incubation ${Math.round(nest.hatchProgress)}% · Observe Quietly`,
            nestId: nest.id,
          };
        }
      }

      // Unexamined dinosaur footprints
      for (const fp of this.ecosystem.footprints) {
        if (fp.examined) continue;
        const d = Math.hypot(fp.x - this.playerX, fp.z - this.playerZ);
        if (d < 3.6 && d < bestDist) {
          bestDist = d;
          best = {
            id: fp.id,
            kind: 'footprint',
            label: 'Examine Prehistoric Footprint Track',
            sublabel: 'Analyze Species, Age & Heading',
            footprintId: fp.id,
          };
        }
      }
    }

    return best;
  }

  public triggerInteract() {
    if (this.phase !== 'playing' || this.tabletOpen) return;
    const target = this.findNearestInteractable();
    if (!target) return;
    this.audio.unlock();

    if (target.kind === 'cave_entrance') {
      this.inCave = true;
      this.playerX = CAVE_ORIGIN_X;
      this.playerZ = CAVE_ORIGIN_Z + 19;
      this.playerY = getCaveFloorHeight(0, 19);
      this.playerYaw = 0;
      if (!this.flashlightOn) this.toggleFlashlight();
      this.showToast('Entered Subterranean Caverns', 'Flashlight auto-engaged. Explore Vault B ahead.');
      this.emitHudSnapshot();
      return;
    }

    if (target.kind === 'cave_exit') {
      this.inCave = false;
      this.playerX = 52;
      this.playerZ = 22;
      this.playerY = getTerrainHeight(52, 22);
      this.playerYaw = 1.1;
      this.showToast('Returned to Island Surface', BIOME_LABELS[this.getCurrentBiome()]);
      this.emitHudSnapshot();
      return;
    }

    if (target.kind === 'water_source') {
      this.vitals.hydration = Math.min(100, this.vitals.hydration + 40);
      this.audio.playCaveDrip();
      this.showToast('Clean River Water', '+40 Hydration restored.');
      this.emitHudSnapshot();
      return;
    }

    if (target.kind === 'camp') {
      this.vitals.health = Math.min(100, this.vitals.health + 45);
      this.vitals.stamina = 100;
      this.saveExpedition();
      this.showToast('Rested at Research Camp', 'Vitals recovered & expedition saved.');
      this.emitHudSnapshot();
      return;
    }

    if (target.kind === 'plant_edible' && target.ref) {
      target.ref.depletedUntil = this.ecosystem.simTimeSeconds + 90;
      this.plantsHarvested += 1;
      this.inventory = addInventoryItem(this.inventory, {
        id: 'edible_frond',
        name: 'Jungle Cycad Fruit',
        category: 'consumable',
        description: 'Nutritious prehistoric fruit harvested from ferns. Restores +30 Hunger.',
        icon: 'berry',
      });
      this.showToast('Harvested Cycad Fruit', 'Added to Inventory [Tab]. Local patch will regrow slowly.');
      this.emitHudSnapshot();
      return;
    }

    if (target.kind === 'plant_fiber' && target.ref) {
      target.ref.depletedUntil = this.ecosystem.simTimeSeconds + 90;
      this.plantsHarvested += 1;
      this.inventory = addInventoryItem(this.inventory, {
        id: 'plant_fiber',
        name: 'Reinforced Vine Fiber',
        category: 'resource',
        description: 'Strong fibrous jungle vines useful for crafting field shelters and gear.',
        icon: 'fiber',
      });
      this.showToast('Gathered Vine Fiber', 'Useful for crafting a Research Camp Kit or Salve.');
      this.emitHudSnapshot();
      return;
    }

    if (target.kind === 'fossil' && target.ref) {
      target.ref.depletedUntil = this.ecosystem.simTimeSeconds + 9999;
      this.inventory = addInventoryItem(this.inventory, {
        id: 'mineral_sample',
        name: 'Volcanic Basalt Mineral',
        category: 'resource',
        description: 'Mineral-rich prehistoric sample useful for filtration & acoustic gear.',
        icon: 'mineral',
      });
      this.addJournalEntry({
        id: `j_${target.id}`,
        category: 'Evidence',
        title: target.label,
        summary: 'Geological and fossil sample logged into research archive.',
        body: `Collected mineral and fossil evidence in ${BIOME_LABELS[this.getCurrentBiome()]}. Isotopic layering confirms multi-era stratigraphic mixing beneath the island’s volcanic foundation.`,
        biome: this.getCurrentBiome(),
      });
      this.audio.playDiscoveryChord();
      this.showToast('Specimen Recorded', target.label);
      this.emitHudSnapshot();
      return;
    }

    if ((target.kind === 'wreckage' || target.kind === 'terminal') && target.ref?.logId) {
      const log = EXPEDITION_LOGS[target.ref.logId];
      if (log && !this.collectedLogs.has(log.id)) {
        this.collectedLogs.add(log.id);
        this.addJournalEntry({
          id: `j_${log.id}`,
          category: 'Audio Log',
          title: `${log.code}: ${log.title}`,
          summary: log.summary,
          body: `${log.author}\n\n${log.body}`,
          biome: log.biome,
        });
        if (target.kind === 'wreckage') {
          this.inventory = addInventoryItem(this.inventory, {
            id: 'salvage_alloy',
            name: 'Aircraft Alloy Strut',
            category: 'resource',
            description: 'Lightweight titanium strut salvaged from Flight 09 wreckage.',
            icon: 'flare',
          });
          this.advanceMission('m_crash_beacon', 1);
        } else {
          this.advanceMission('m_uncover_mystery', 1);
        }
        this.audio.playDiscoveryChord();
        this.showToast(`Archive Recovered: ${log.code}`, log.title);
      } else if (log) {
        this.showToast(`Archive Already Logged: ${log.code}`, 'Open Field Tablet [Tab] to read full entry.');
      }
      this.emitHudSnapshot();
      return;
    }

    if (target.kind === 'nest' && target.nestId) {
      const nest = this.ecosystem.nests.find((n) => n.id === target.nestId);
      if (nest) {
        const sp = SPECIES_MAP[nest.speciesId];
        if (!nest.discovered) {
          nest.discovered = true;
          this.advanceMission('m_track_footprints', 1);
          this.recordSpeciesDiscovery(nest.speciesId, 'Active nesting mound documented');
          this.addJournalEntry({
            id: `j_${nest.id}`,
            category: 'Ecology',
            title: `${sp.commonName} Nesting Site`,
            summary: `Active nest containing ${nest.eggCount} eggs (${Math.round(nest.hatchProgress)}% incubated).`,
            body: `Observed an active ${sp.commonName} breeding mound. Adults guard the perimeter closely; crouching prevents nest disturbance while allowing juvenile hatching observation.`,
            biome: this.getCurrentBiome(),
          });
          this.audio.playDiscoveryChord();
        }
        this.showToast(`${sp.commonName} Nest Studied`, `${nest.eggCount} eggs · ${Math.round(nest.hatchProgress)}% incubation`);
        this.emitHudSnapshot();
      }
      return;
    }

    if (target.kind === 'footprint' && target.footprintId) {
      const fp = this.ecosystem.footprints.find((f) => f.id === target.footprintId);
      if (fp) {
        fp.examined = true;
        this.tracksExamined += 1;
        const sp = SPECIES_MAP[fp.speciesId];
        const ageText = formatTrackAge(Math.max(0, this.ecosystem.simTimeSeconds - fp.createdAtSimTime));
        this.advanceMission('m_track_footprints', 1);
        this.addJournalEntry({
          id: `j_track_${fp.speciesId}_${this.tracksExamined}`,
          category: 'Track',
          title: `${sp.commonName} Track Analysis`,
          summary: `${ageText} · ${sp.trackType.replace(/-/g, ' ')} print`,
          body: `Track matches ${sp.commonName} (${sp.scientificName}). Condition: ${Math.round(fp.visibility * 100)}% clarity (${ageText}). Follow the stride bearing to locate feeding or resting areas.`,
          biome: this.getCurrentBiome(),
        });
        this.audio.playDiscoveryChord();
        this.showToast(`Track Identified: ${sp.commonName}`, ageText);
        this.emitHudSnapshot();
      }
    }
  }

  private recordSpeciesDiscovery(speciesId: SpeciesId, observation: string) {
    const isNew = !this.discoveredSpecies.has(speciesId);
    this.discoveredSpecies.add(speciesId);
    const list = this.speciesObservations[speciesId] ?? [];
    if (!list.includes(observation)) {
      list.push(observation);
      this.speciesObservations[speciesId] = list;
    }
    if (isNew) {
      const info = SPECIES_MAP[speciesId];
      this.advanceMission('m_scan_species', 1);
      this.addJournalEntry({
        id: `j_sp_${speciesId}`,
        category: 'Species',
        title: `Discovered: ${info.commonName}`,
        summary: `${info.scientificName} · ${info.diet} · ${info.estimatedLengthMeters}m`,
        body: `${info.description}\n\n${info.anachronismNote}`,
        biome: this.getCurrentBiome(),
      });
      this.audio.playDiscoveryChord();
      this.showToast(`New Species Cataloged`, `${info.commonName} (${info.scientificName})`);
    }
  }

  private advanceMission(missionId: string, delta: number) {
    const m = this.missions.find((item) => item.id === missionId);
    if (!m || m.completed) return;
    m.progress = Math.min(m.target, m.progress + delta);
    if (m.progress >= m.target) {
      m.completed = true;
      this.showToast('Objective Complete', m.title);
    }
  }

  private addJournalEntry(entry: Omit<JournalEntry, 'simTimeFormatted'>) {
    if (this.journal.some((j) => j.id === entry.id)) return;
    this.journal.unshift({
      ...entry,
      simTimeFormatted: `Day ${this.dayNumber} · ${formatClockHours(this.timeOfDayHours)}`,
    });
  }

  private showToast(title: string, subtitle: string) {
    this.toastCounter += 1;
    this.activeToast = {
      id: this.toastCounter,
      title,
      subtitle,
      expiresAt: this.totalElapsed + 4.4,
    };
  }

  private getCurrentBiome(): BiomeId {
    return getBiomeAt(this.playerX, this.playerZ, this.inCave);
  }

  // ---------------------------------------------------------------------------
  // SIMULATION & RENDER LOOP (SOFTWARE-WEBGL SAFE)
  // ---------------------------------------------------------------------------
  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.totalElapsed += dt;

    if (this.phase === 'title') {
      this.updateTitleCameraTour(dt);
      this.stepAmbientSimulation(dt);
    } else if (this.phase === 'cinematic') {
      this.updateOpeningCinematic(dt);
      this.stepAmbientSimulation(dt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(dt);
    } else {
      // Paused or GameOver — silence continuous loops
      this.audio.updateAmbience({
        biome: this.getCurrentBiome(),
        weather: this.weather,
        timeOfDayHours: this.timeOfDayHours,
        inCave: this.inCave,
        paused: true,
        nearWater: false,
      });
    }

    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD snapshots to ~8Hz for silky 60fps simulation
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.125) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateTitleCameraTour(dt: number) {
    // Sweeping panoramic flyover showcasing River Valley, Brachiosaurus, waterfalls, and coastline
    const t = this.totalElapsed * 0.085;
    const cx = Math.sin(t) * 56 + 10;
    const cz = Math.cos(t) * 52 + 8;
    const cy = Math.max(17, getTerrainHeight(cx, cz) + 12) + Math.sin(t * 2.1) * 3.0;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(6, 7.5, -2);
    this.updateSunAndAtmosphere(dt);
  }

  private updateOpeningCinematic(dt: number) {
    this.cinematicElapsed += dt;
    let accum = 0;
    let beatIdx = 0;
    let localT = 0;
    for (let i = 0; i < CINEMATIC_BEATS.length; i++) {
      if (this.cinematicElapsed < accum + CINEMATIC_BEATS[i].duration) {
        beatIdx = i;
        localT = (this.cinematicElapsed - accum) / CINEMATIC_BEATS[i].duration;
        break;
      }
      accum += CINEMATIC_BEATS[i].duration;
      beatIdx = i + 1;
    }

    if (beatIdx >= CINEMATIC_BEATS.length) {
      this.skipCinematic();
      return;
    }

    const plane = this.world.cinematicPlane;
    if (beatIdx === 0) {
      // Scene 1: Aircraft flies above unexplored prehistoric island
      plane.visible = true;
      plane.position.set(-40 + localT * 30, 56, 120 - localT * 35);
      plane.rotation.set(0.02, Math.PI - 0.35, 0.06);
      this.camera.position.set(plane.position.x + 14, plane.position.y + 4, plane.position.z + 18);
      this.camera.lookAt(plane.position);
      this.weather = 'clear';
    } else if (beatIdx === 1) {
      // Scene 2: Panoramic reveal of mountains, valley, volcano
      plane.position.set(-10 + localT * 18, 48 - localT * 6, 85 - localT * 25);
      this.camera.position.set(42 - localT * 22, 34, 48 - localT * 24);
      this.camera.lookAt(-6, 10, -28);
    } else if (beatIdx === 2) {
      // Scene 3: Tropical storm hits
      this.weather = 'storm';
      plane.position.set(8 - localT * 8, 42 - localT * 18, 60 - localT * 10);
      plane.rotation.set(0.22, Math.PI, Math.sin(this.totalElapsed * 9) * 0.28);
      this.camera.position.set(plane.position.x + 11, plane.position.y + 3, plane.position.z + 12);
      this.camera.lookAt(plane.position);
      if (localT > 0.4 && localT < 0.46) {
        this.lightningFlash = 1.0;
        this.audio.playThunder();
      }
    } else if (beatIdx === 3) {
      // Scene 4: Emergency landing near jungle
      plane.position.set(0, 24 - localT * 18, 50);
      this.camera.position.set(16, 12, 66);
      this.camera.lookAt(0, 6, 48);
    } else if (beatIdx === 4) {
      // Scene 5: Regain consciousness near wreckage in gentle rain
      plane.visible = false;
      this.weather = 'rain';
      const y = getTerrainHeight(0, 58);
      this.camera.position.set(0, y + 0.6 + localT * 1.1, 58);
      this.camera.lookAt(0, y + 1.5, 48);
    } else {
      // Scene 6-8: Step forward & gaze toward colossal dinosaur silhouettes across the valley
      plane.visible = false;
      this.weather = 'clear';
      const y = getTerrainHeight(0, 58);
      this.camera.position.set(0, y + 1.72, 58 - localT * 2.0);
      this.camera.lookAt(12, y + 5.5, 4);
    }

    this.updateSunAndAtmosphere(dt);
  }

  private stepAmbientSimulation(dt: number) {
    stepEcosystem(this.ecosystem, {
      dt,
      playerX: 999,
      playerZ: 999,
      playerNoise: 0,
      playerCrouching: true,
      playerInCave: false,
      timeOfDayHours: this.timeOfDayHours,
      weather: this.weather,
      waterLevelOffset: this.waterLevelOffset,
      gracePeriodActive: true,
    });
    this.syncCreatureRigs();
    for (const c of this.ecosystem.creatures) {
      const rig = this.dinoRigs.get(c.id);
      if (rig) animateDinosaurRig(rig, c, this.totalElapsed);
    }
    this.world.updateEnvironmentVisuals({
      dt,
      elapsed: this.totalElapsed,
      isRaining: this.weather === 'rain' || this.weather === 'storm',
      isStorm: this.weather === 'storm',
      nightFactor: this.getNightFactor(),
      waterLevelOffset: this.waterLevelOffset,
      playerX: this.camera.position.x,
      playerY: this.camera.position.y,
      playerZ: this.camera.position.z,
      giantFlush: { active: false, x: 0, z: 0 },
    });
  }

  private updatePlaying(dt: number) {
    // Advance Day-Night clock (1 full day ~ 12 real minutes at 1x)
    const simHoursDelta = (dt / 30) * this.settings.timeScale;
    this.timeOfDayHours += simHoursDelta;
    if (this.timeOfDayHours >= 24) {
      this.timeOfDayHours -= 24;
      this.dayNumber += 1;
    }

    // Dynamic weather progression & river water level variation
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherIndex = (this.weatherIndex + 1) % WEATHER_CYCLE.length;
      this.weather = WEATHER_CYCLE[this.weatherIndex];
      this.weatherTimer = 65 + Math.random() * 55;
      if (!this.inCave) {
        this.ambientCue = {
          text: `Weather shifting: ${WEATHER_LABELS[this.weather]}`,
          expiresAt: this.totalElapsed + 4.5,
        };
      }
    }

    const targetWaterOffset = this.weather === 'storm' ? 0.55 : this.weather === 'rain' ? 0.28 : 0.0;
    this.waterLevelOffset += (targetWaterOffset - this.waterLevelOffset) * Math.min(1, dt * 0.15);

    if (this.weather === 'storm' && !this.inCave) {
      this.thunderCooldown -= dt;
      if (this.thunderCooldown <= 0) {
        this.thunderCooldown = 9 + Math.random() * 14;
        this.lightningFlash = 1.0;
        this.audio.playThunder();
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    this.graceTimer = Math.max(0, this.graceTimer - dt);

    // 1. Player Movement & Physics (only when Field Tablet is closed)
    let isMoving = false;
    const isCrouching = this.keys.has('KeyC');
    const wantsSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !isCrouching && !this.cameraModeOpen;

    if (!this.tabletOpen) {
      let moveFwd = 0;
      let moveRight = 0;
      if (this.keys.has('ArrowUp')) moveFwd += 1;
      if (this.keys.has('ArrowDown')) moveFwd -= 1;
      if (this.keys.has('ArrowRight')) moveRight += 1;
      if (this.keys.has('ArrowLeft')) moveRight -= 1;

      const moveLen = Math.hypot(moveFwd, moveRight);
      if (moveLen > 0.01) {
        isMoving = true;
        moveFwd /= moveLen;
        moveRight /= moveLen;

        const baseSpeed = isCrouching ? 2.6 : wantsSprint && this.vitals.stamina > 3 ? 8.4 : 5.0;
        const waterDepth = this.inCave ? 0 : getWaterDepthAt(this.playerX, this.playerZ, this.waterLevelOffset);
        const speed = waterDepth > 0.35 ? baseSpeed * 0.65 : baseSpeed;

        const sinY = Math.sin(this.playerYaw);
        const cosY = Math.cos(this.playerYaw);
        const dirX = -sinY * moveFwd + cosY * moveRight;
        const dirZ = -cosY * moveFwd - sinY * moveRight;

        let nextX = this.playerX + dirX * speed * dt;
        let nextZ = this.playerZ + dirZ * speed * dt;

        if (this.inCave) {
          const lx = nextX - CAVE_ORIGIN_X;
          const lz = nextZ - CAVE_ORIGIN_Z;
          const dist = Math.hypot(lx, lz);
          if (dist > CAVE_RADIUS - 3.5) {
            const clampScale = (CAVE_RADIUS - 3.5) / dist;
            nextX = CAVE_ORIGIN_X + lx * clampScale;
            nextZ = CAVE_ORIGIN_Z + lz * clampScale;
          }
        } else {
          // Keep player inside island & shallow cove shelf
          const radial = Math.hypot(nextX, nextZ);
          if (radial > PLAYABLE_RADIUS) {
            nextX = (nextX / radial) * PLAYABLE_RADIUS;
            nextZ = (nextZ / radial) * PLAYABLE_RADIUS;
          }
          const resolved = resolveCircleCollisions(nextX, nextZ, 0.55, this.world.colliders);
          nextX = resolved.x;
          nextZ = resolved.z;
        }

        this.playerX = nextX;
        this.playerZ = nextZ;
        this.strideAccum += speed * dt;

        // Surface-aware footsteps
        if (this.grounded) {
          const biome = this.getCurrentBiome();
          const surface =
            waterDepth > 0.2
              ? 'water'
              : this.inCave || biome === 'volcanic' || biome === 'mountains'
                ? 'stone'
                : biome === 'coastline'
                  ? 'sand'
                  : 'earth';
          this.audio.playFootstep(surface, wantsSprint && this.vitals.stamina > 3);
        }
      }

      // Jump with coyote time & input buffer
      this.coyoteTimer = this.grounded ? 0.12 : Math.max(0, this.coyoteTimer - dt);
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.playerVy = 6.8;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
      }

      this.playerVy -= 18.5 * dt;
      this.playerY += this.playerVy * dt;

      const groundY = this.inCave
        ? getCaveFloorHeight(this.playerX - CAVE_ORIGIN_X, this.playerZ - CAVE_ORIGIN_Z)
        : getTerrainHeight(this.playerX, this.playerZ);

      if (this.playerY <= groundY) {
        this.playerY = groundY;
        this.playerVy = 0;
        this.grounded = true;
      }
    }

    // 2. Survival Vitals Update
    const biome = this.getCurrentBiome();
    const nearCamp = this.camps.some((c) => Math.hypot(c.x - this.playerX, c.z - this.playerZ) < 7.5);
    this.vitals = stepVitals(this.vitals, dt, {
      isMoving,
      isSprinting: wantsSprint,
      isCrouching,
      biome,
      timeOfDayHours: this.timeOfDayHours,
      weather: this.weather,
      inShelter: nearCamp || this.inCave,
    });

    // 3. Autonomous Ecosystem Simulation Step
    const ecoEvents = stepEcosystem(this.ecosystem, {
      dt,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerNoise: this.vitals.noiseLevel,
      playerCrouching: isCrouching,
      playerInCave: this.inCave,
      timeOfDayHours: this.timeOfDayHours,
      weather: this.weather,
      waterLevelOffset: this.waterLevelOffset,
      gracePeriodActive: this.graceTimer > 0,
    });

    if (ecoEvents.playerDamage > 0) {
      this.vitals.health = Math.max(0, this.vitals.health - ecoEvents.playerDamage);
      this.damageFlash = 0.85;
      this.trauma = Math.min(1, this.trauma + 0.65);
      this.showToast('Wildlife Attack!', `${ecoEvents.attackerName ?? 'Predator'} struck you.`);
      if (this.vitals.health <= 0) {
        this.triggerGameOver(`Overwhelmed by ${ecoEvents.attackerName ?? 'prehistoric wildlife'}`);
        return;
      }
    }

    if (this.vitals.health <= 0) {
      this.triggerGameOver('Succumbed to severe dehydration and exhaustion');
      return;
    }

    if (ecoEvents.hatchedNest) {
      this.syncCreatureRigs();
      const sp = SPECIES_MAP[ecoEvents.hatchedNest.speciesId];
      this.ambientCue = {
        text: `Life Cycle Event: A juvenile ${sp.commonName} has hatched in the valley!`,
        expiresAt: this.totalElapsed + 5.5,
      };
    }

    // Spatialized species vocalizations
    for (const call of ecoEvents.creatureCalls) {
      const dist = Math.hypot(call.x - this.playerX, call.z - this.playerZ);
      const relX = call.x - this.playerX;
      const relZ = call.z - this.playerZ;
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      const pan = (relX * rightX + relZ * rightZ) / Math.max(12, dist);
      this.audio.playSpeciesCall(call.speciesId, dist, pan);
    }

    // Unseen Giant suspense director visuals & tremors
    const giant = this.ecosystem.giant;
    if (ecoEvents.giantEvent) {
      this.ambientCue = { text: ecoEvents.giantEvent.message, expiresAt: this.totalElapsed + 6.0 };
      if (ecoEvents.giantEvent.phase === 'distant_steps') {
        this.audio.playGiantFootstep();
        this.trauma = Math.max(this.trauma, 0.34);
      }
    }
    if (giant.active && !this.inCave) {
      this.giantSilhouette.visible = giant.visibility > 0.02;
      this.giantSilhouette.position.set(giant.x, getTerrainHeight(giant.x, giant.z), giant.z);
      this.giantSilhouette.rotation.y = giant.heading;
      const mat = this.giantSilhouette.userData.mistMat as THREE.MeshStandardMaterial;
      if (mat) mat.opacity = giant.visibility;
    } else {
      this.giantSilhouette.visible = false;
    }

    // Sync creature rigs, nest eggs, and footprint decals
    this.syncCreatureRigs();
    for (const c of this.ecosystem.creatures) {
      const rig = this.dinoRigs.get(c.id);
      if (rig) {
        rig.root.visible = !this.inCave;
        if (!this.inCave) {
          animateDinosaurRig(rig, c, this.totalElapsed);
        }
      }
    }
    for (const nest of this.ecosystem.nests) {
      const nMesh = this.nestMeshes.get(nest.id);
      if (nMesh) {
        nMesh.visible = !this.inCave;
        const eggs = nMesh.userData.eggMeshes as THREE.Mesh[] | undefined;
        if (eggs) {
          eggs.forEach((eg, idx) => {
            eg.visible = idx < nest.eggCount;
          });
        }
      }
    }

    // Sync footprints pool
    for (let i = 0; i < this.footprintPool.length; i++) {
      const fpMesh = this.footprintPool[i];
      const fp = this.ecosystem.footprints[i];
      if (!this.inCave && fp) {
        fpMesh.visible = true;
        fpMesh.position.set(fp.x, fp.y + 0.05, fp.z);
        fpMesh.rotation.y = fp.heading;
        fpMesh.scale.setScalar(fp.scale);
        const mat = fpMesh.material as THREE.MeshBasicMaterial;
        const trackType = SPECIES_MAP[fp.speciesId].trackType;
        mat.map =
          trackType === 'columnar-sauropod' || trackType === 'broad-quadruped'
            ? this.textures.footprintSauropod
            : this.textures.footprintThreeToed;
        mat.opacity = fp.visibility * (fp.examined ? 0.35 : 0.78);
      } else {
        fpMesh.visible = false;
      }
    }

    // 4. Camera Rig (First-Person & Optional Third-Person + Stride Bob + Trauma Shake)
    const eyeHeight = isCrouching ? 1.12 : 1.72;
    const bobOffset = isMoving && this.grounded ? Math.sin(this.strideAccum * 2.2) * (wantsSprint ? 0.075 : 0.04) : 0;

    // Update third-person researcher avatar
    this.researcherAvatar.visible = this.cameraThirdPerson;
    this.researcherAvatar.position.set(this.playerX, this.playerY, this.playerZ);
    this.researcherAvatar.rotation.y = this.playerYaw + Math.PI;
    if (this.cameraThirdPerson) {
      const lLeg = this.researcherAvatar.userData.leftLeg as THREE.Mesh;
      const rLeg = this.researcherAvatar.userData.rightLeg as THREE.Mesh;
      const swing = isMoving ? Math.sin(this.strideAccum * 2.2) * 0.45 : 0;
      if (lLeg && rLeg) {
        lLeg.rotation.x = swing;
        rLeg.rotation.x = -swing;
      }
    }

    const shakeAmp = this.trauma * this.trauma * 0.16;
    const shakeX = (Math.sin(this.totalElapsed * 37) * 0.5) * shakeAmp;
    const shakeY = (Math.cos(this.totalElapsed * 43) * 0.5) * shakeAmp;

    if (this.cameraThirdPerson) {
      const distBack = 4.4;
      const camX = this.playerX + Math.sin(this.playerYaw) * distBack;
      const camZ = this.playerZ + Math.cos(this.playerYaw) * distBack;
      const camGround = this.inCave
        ? getCaveFloorHeight(camX - CAVE_ORIGIN_X, camZ - CAVE_ORIGIN_Z)
        : getTerrainHeight(camX, camZ);
      const camY = Math.max(camGround + 0.6, this.playerY + 2.4 - Math.sin(this.playerPitch) * 2.2);
      _v3B.set(camX + shakeX, camY + shakeY, camZ);
      this.camera.position.lerp(_v3B, 1 - Math.exp(-12 * dt));
      _v3C.set(
        this.playerX - Math.sin(this.playerYaw) * 8,
        this.playerY + 1.6 + Math.sin(this.playerPitch) * 6,
        this.playerZ - Math.cos(this.playerYaw) * 8,
      );
      this.camera.lookAt(_v3C);
    } else {
      this.camera.position.set(this.playerX + shakeX, this.playerY + eyeHeight + bobOffset + shakeY, this.playerZ);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.playerYaw;
      this.camera.rotation.x = this.playerPitch;
      this.camera.rotation.z = 0;
    }

    // Subtle sprint FOV kick (only when not zoomed in Camera Mode)
    if (!this.cameraModeOpen) {
      const targetFov = this.settings.fov + (this.vitals.isSprinting ? 5.5 : 0);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
        this.camera.updateProjectionMatrix();
      }
    }

    // 5. Dinosaur Scanner Logic (active with [Q] or automatic mild crosshair lock)
    this.updateScanner(dt);

    // 6. Lighting, Atmosphere, Audio & Visual Effects
    this.updateSunAndAtmosphere(dt);
    this.world.updateEnvironmentVisuals({
      dt,
      elapsed: this.totalElapsed,
      isRaining: !this.inCave && (this.weather === 'rain' || this.weather === 'storm'),
      isStorm: !this.inCave && this.weather === 'storm',
      nightFactor: this.getNightFactor(),
      waterLevelOffset: this.waterLevelOffset,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      giantFlush: { active: giant.active && giant.phase === 'canopy_sway', x: giant.x, z: giant.z },
    });

    const nearWater = !this.inCave && getWaterDepthAt(this.playerX, this.playerZ, this.waterLevelOffset) > 0.01;
    this.audio.updateAmbience({
      biome,
      weather: this.weather,
      timeOfDayHours: this.timeOfDayHours,
      inCave: this.inCave,
      paused: false,
      nearWater,
    });

    if (this.inCave) {
      this.caveDripTimer -= dt;
      if (this.caveDripTimer <= 0) {
        this.caveDripTimer = 3.5 + Math.random() * 6.0;
        this.audio.playCaveDrip();
      }
    }
  }

  private updateScanner(dt: number) {
    if (this.inCave || this.tabletOpen || this.cameraModeOpen) {
      this.scannerTarget = null;
      this.scanProgress = 0;
      return;
    }

    // Fast raycast strictly on layer 1 (dinosaur rigs only)
    this.raycaster.layers.set(1);
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.raycaster.far = 75;

    let hitCreatureId: string | null = null;
    let hitDist = 75;

    // Lightweight angular proximity fallback so scanning moving dinos feels crisp and reliable
    for (const c of this.ecosystem.creatures) {
      _v3A.set(c.x, c.y + 1.8, c.z);
      const dist = _v3A.distanceTo(this.camera.position);
      if (dist > 72) continue;
      _v3A.project(this.camera);
      if (_v3A.z < -1 || _v3A.z > 1) continue;
      const rad = Math.hypot(_v3A.x, _v3A.y);
      if (rad < (this.scannerActive ? 0.26 : 0.14) && dist < hitDist) {
        hitDist = dist;
        hitCreatureId = c.id;
      }
    }

    if (!hitCreatureId) {
      this.scannerTarget = null;
      this.scanProgress = Math.max(0, this.scanProgress - dt * 1.4);
      this.lastScannedId = null;
      return;
    }

    const creature = this.ecosystem.creatures.find((c) => c.id === hitCreatureId);
    if (!creature) return;
    const info = SPECIES_MAP[creature.speciesId];

    if (this.lastScannedId !== creature.id) {
      this.lastScannedId = creature.id;
      this.scanProgress = creature.scanned ? 1 : 0;
    }

    if (this.scannerActive && !creature.scanned) {
      const prevStep = Math.floor(this.scanProgress * 5);
      this.scanProgress = Math.min(1, this.scanProgress + dt * 0.62);
      if (Math.floor(this.scanProgress * 5) > prevStep) {
        this.audio.playScanTick(this.scanProgress);
      }
      if (this.scanProgress >= 1) {
        creature.scanned = true;
        this.recordSpeciesDiscovery(
          creature.speciesId,
          `Observed ${creature.behavior} (${creature.lifeStage}) in ${BIOME_LABELS[this.getCurrentBiome()]}`,
        );
      }
    }

    this.scannerTarget = {
      creatureId: creature.id,
      speciesId: creature.speciesId,
      speciesName: info.commonName,
      scientificName: info.scientificName,
      diet: info.diet,
      behavior: creature.behavior,
      lifeStage: creature.lifeStage,
      distance: Math.round(hitDist),
      progress: creature.scanned ? 1 : this.scanProgress,
      alreadyScanned: creature.scanned,
    };
  }

  private getNightFactor(): number {
    // 0 during full day, 1 during deep night
    if (this.timeOfDayHours >= 7.5 && this.timeOfDayHours <= 17.5) return 0;
    if (this.timeOfDayHours <= 5.0 || this.timeOfDayHours >= 20.5) return 1;
    if (this.timeOfDayHours < 7.5) return 1 - (this.timeOfDayHours - 5.0) / 2.5;
    return (this.timeOfDayHours - 17.5) / 3.0;
  }

  private updateSunAndAtmosphere(_dt: number) {
    // Keep sky dome centered on camera so horizon is always seamless
    this.skyDome.position.copy(this.camera.position);

    if (this.inCave) {
      this.skyDome.visible = false;
      this.sunLight.intensity = 0.08;
      this.rimLight.intensity = 0.06;
      this.hemiLight.intensity = 0.22;
      this.hemiLight.color.setHex(0x283e46);
      this.hemiLight.groundColor.setHex(0x14181a);
      this.fog.color.setHex(0x0b1214);
      this.fog.density = 0.026;
      this.scene.background = this.fog.color;
      return;
    }

    this.skyDome.visible = true;
    const night = this.getNightFactor();
    const sunAngle = ((this.timeOfDayHours - 6) / 12) * Math.PI;
    const elevation = Math.max(-0.12, Math.sin(sunAngle));
    const azimuth = Math.cos(sunAngle);

    const sunX = azimuth * 140;
    const sunY = Math.max(16, elevation * 145);
    const sunZ = -55 + Math.sin(sunAngle * 0.5) * 35;

    // Keep shadow frustum anchored around player for razor-sharp shadows
    this.sunLight.position.set(this.playerX + sunX * 0.5, sunY, this.playerZ + sunZ * 0.5);
    this.sunLight.target.position.set(this.playerX, this.playerY, this.playerZ);

    _v3A.set(sunX, sunY, sunZ).normalize();
    const skyU = this.skyMat.uniforms;
    skyU.uSunDir.value.copy(_v3A);

    const isTwilight = (this.timeOfDayHours >= 5.2 && this.timeOfDayHours <= 7.4) || (this.timeOfDayHours >= 17.3 && this.timeOfDayHours <= 19.8);
    const weatherDim = this.weather === 'storm' ? 0.4 : this.weather === 'rain' ? 0.65 : this.weather === 'overcast' ? 0.8 : 1.0;

    if (night > 0.65) {
      skyU.uZenithColor.value.set('#061124');
      skyU.uMidSkyColor.value.set('#0e2140');
      skyU.uHorizonColor.value.set('#1a3352');
      skyU.uSunColor.value.set('#b8d4ff');
      skyU.uSunGlow.value = 0.35;

      this.sunLight.color.setHex(0x88b4e6);
      this.sunLight.intensity = 0.52 + this.lightningFlash * 3.8;
      this.rimLight.color.setHex(0x3a6494);
      this.rimLight.intensity = 0.24;
      this.hemiLight.color.setHex(0x284566);
      this.hemiLight.groundColor.setHex(0x132118);
      this.hemiLight.intensity = 0.42 + this.lightningFlash * 0.8;
    } else if (this.weather === 'storm' || this.weather === 'rain') {
      skyU.uZenithColor.value.set('#2c4459');
      skyU.uMidSkyColor.value.set('#47647a');
      skyU.uHorizonColor.value.set('#738f9e');
      skyU.uSunColor.value.set('#dceaf5');
      skyU.uSunGlow.value = 0.15;

      this.sunLight.color.setHex(0xd4e4f0);
      this.sunLight.intensity = (1.5 * weatherDim) + this.lightningFlash * 3.8;
      this.rimLight.color.setHex(0x5d82a3);
      this.rimLight.intensity = 0.35;
      this.hemiLight.color.setHex(0x6d8ca6);
      this.hemiLight.groundColor.setHex(0x263826);
      this.hemiLight.intensity = 0.68;
    } else if (isTwilight) {
      skyU.uZenithColor.value.set('#1d4b8c');
      skyU.uMidSkyColor.value.set('#6e82bd');
      skyU.uHorizonColor.value.set('#f5a169');
      skyU.uSunColor.value.set('#ffd28a');
      skyU.uSunGlow.value = 1.15;

      this.sunLight.color.setHex(0xffb56e);
      this.sunLight.intensity = (1.85 * weatherDim) + this.lightningFlash * 3.5;
      this.rimLight.color.setHex(0x6e9ee0);
      this.rimLight.intensity = 0.42;
      this.hemiLight.color.setHex(0x8aa8d9);
      this.hemiLight.groundColor.setHex(0x3d3524);
      this.hemiLight.intensity = 0.68;
    } else {
      // Crisp radiant Pacific sky-blue daylight
      skyU.uZenithColor.value.set('#1470d6');
      skyU.uMidSkyColor.value.set('#42a8f5');
      skyU.uHorizonColor.value.set('#a4dcff');
      skyU.uSunColor.value.set('#fff5d6');
      skyU.uSunGlow.value = this.weather === 'overcast' ? 0.35 : 0.95;

      this.sunLight.color.setHex(0xfff4d6);
      this.sunLight.intensity = (2.35 * weatherDim) + this.lightningFlash * 3.5;
      this.rimLight.color.setHex(0x52b6ff);
      this.rimLight.intensity = 0.55 * weatherDim;
      this.hemiLight.color.setHex(0x5cbdff);
      this.hemiLight.groundColor.setHex(0x2d5424);
      this.hemiLight.intensity = 0.78 * (0.75 + weatherDim * 0.25);
    }

    // Horizon-matched atmospheric fog color (vivid sky blue during clear daylight!)
    const biome = this.getCurrentBiome();
    const baseFogHex =
      night > 0.65
        ? 0x0c1a28
        : this.weather === 'storm'
          ? 0x4b6375
          : this.weather === 'overcast'
            ? 0x9ec4de
            : biome === 'volcanic'
              ? 0x736966
              : biome === 'swamp'
                ? 0x5c8c80
                : isTwilight
                  ? 0xd69b78
                  : 0x8ad0fa;

    this.fog.color.setHex(baseFogHex);
    if (this.lightningFlash > 0.1) {
      this.fog.color.lerp(new THREE.Color(0xcceeff), this.lightningFlash * 0.6);
    }
    this.scene.background = this.fog.color;

    const targetDensity =
      this.weather === 'fog'
        ? 0.015
        : this.weather === 'storm'
          ? 0.012
          : biome === 'swamp'
            ? 0.008
            : night > 0.65
              ? 0.009
              : 0.0022;
    this.fog.density += (targetDensity - this.fog.density) * 0.08;
  }

  private triggerGameOver(reason: string) {
    this.phase = 'gameover';
    this.causeOfDefeat = reason;
    document.body.dataset.state = 'gameover';
    this.keys.clear();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHudSnapshot();
  }

  private getCurrentCinematicBeat() {
    if (this.phase !== 'cinematic') return null;
    let accum = 0;
    for (let i = 0; i < CINEMATIC_BEATS.length; i++) {
      if (this.cinematicElapsed < accum + CINEMATIC_BEATS[i].duration) {
        return {
          sceneIndex: i,
          caption: CINEMATIC_BEATS[i].caption,
          showTitle: CINEMATIC_BEATS[i].showTitle,
        };
      }
      accum += CINEMATIC_BEATS[i].duration;
    }
    return null;
  }

  private emitHudSnapshot() {
    const biome = this.getCurrentBiome();
    const interact = this.phase === 'playing' && !this.tabletOpen ? this.findNearestInteractable() : null;
    const headingDeg = (Math.round(((-this.playerYaw * 180) / Math.PI) % 360) + 360) % 360;

    const snapshot: HudSnapshot = {
      phase: this.phase,
      vitals: { ...this.vitals },
      playerX: Math.round(this.playerX),
      playerY: Math.round(this.playerY),
      playerZ: Math.round(this.playerZ),
      headingDeg,
      biome,
      biomeName: BIOME_LABELS[biome],
      inCave: this.inCave,
      timeOfDayHours: this.timeOfDayHours,
      timeFormatted: formatClockHours(this.timeOfDayHours),
      dayNumber: this.dayNumber,
      weather: this.weather,
      weatherLabel: WEATHER_LABELS[this.weather],
      waterLevelOffset: this.waterLevelOffset,
      flashlightOn: this.flashlightOn,
      cameraThirdPerson: this.cameraThirdPerson,
      cameraModeOpen: this.cameraModeOpen,
      scannerActive: this.scannerActive,
      scannerTarget: this.scannerTarget,
      interactPrompt: interact
        ? { id: interact.id, label: interact.label, sublabel: interact.sublabel, kind: interact.kind }
        : null,
      activeToast:
        this.activeToast && this.totalElapsed < this.activeToast.expiresAt
          ? { id: this.activeToast.id, title: this.activeToast.title, subtitle: this.activeToast.subtitle }
          : null,
      ambientCue:
        this.ambientCue && this.totalElapsed < this.ambientCue.expiresAt ? this.ambientCue.text : null,
      cinematicBeat: this.getCurrentCinematicBeat(),
      discoveredSpeciesIds: Array.from(this.discoveredSpecies),
      speciesObservations: { ...this.speciesObservations },
      photos: this.photos,
      journal: this.journal,
      inventory: this.inventory,
      missions: this.missions.map((m) => ({ ...m })),
      camps: this.camps,
      creatureMarkers: this.ecosystem.creatures.map((c) => ({
        id: c.id,
        speciesId: c.speciesId,
        x: c.x,
        z: c.z,
        scanned: c.scanned,
      })),
      nestMarkers: this.ecosystem.nests.map((n) => ({
        id: n.id,
        speciesId: n.speciesId,
        x: n.x,
        z: n.z,
        discovered: n.discovered,
      })),
      ecosystemImpact: {
        disturbanceLevel: Math.round(this.ecosystem.disturbanceLevel * 100),
        tracksExamined: this.tracksExamined,
        eggsHatched: this.ecosystem.eggsHatched,
        plantsHarvested: this.plantsHarvested,
      },
      damageFlash: this.damageFlash,
      causeOfDefeat: this.causeOfDefeat,
    };

    this.callbacks.onHudUpdate(snapshot);
  }

  // ---------------------------------------------------------------------------
  // INPUT & LIFECYCLE EVENT LISTENERS
  // ---------------------------------------------------------------------------
  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.audio.unlock();

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startNewExpedition(false);
      }
      return;
    }

    if (this.phase === 'cinematic') {
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        this.skipCinematic();
      }
      return;
    }

    if (e.code === 'Escape') {
      e.preventDefault();
      if (this.tabletOpen) {
        this.callbacks.onToggleTablet();
      } else if (this.cameraModeOpen) {
        this.setCameraMode(false);
      } else {
        this.callbacks.onTogglePause();
      }
      return;
    }

    if (this.phase === 'paused' && e.code === 'KeyP') {
      e.preventDefault();
      this.callbacks.onTogglePause();
      return;
    }

    if (this.phase !== 'playing') return;

    if (e.code === 'Tab') {
      e.preventDefault();
      this.callbacks.onToggleTablet('species');
      return;
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      this.callbacks.onToggleTablet('map');
      return;
    }

    if (this.tabletOpen) return;

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (e.code === 'Space') {
        e.preventDefault();
        if (this.cameraModeOpen) {
          this.captureWildlifePhoto();
        } else {
          this.jumpBufferTimer = 0.14;
        }
      } else if (e.code === 'KeyE') {
        this.triggerInteract();
      } else if (e.code === 'KeyF') {
        this.toggleFlashlight();
      } else if (e.code === 'KeyQ') {
        this.toggleScanner();
      } else if (e.code === 'KeyP') {
        this.setCameraMode(!this.cameraModeOpen);
      } else if (e.code === 'KeyV') {
        this.toggleCameraPerspective();
      }
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.tabletOpen) return;
    const sens = 0.0022 * this.settings.mouseSensitivity / Math.sqrt(this.cameraZoom);

    if (document.pointerLockElement === this.renderer.domElement) {
      this.playerYaw -= e.movementX * sens;
      this.playerPitch = Math.max(-1.32, Math.min(1.32, this.playerPitch - e.movementY * sens));
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.playerYaw -= dx * sens * 1.4;
      this.playerPitch = Math.max(-1.32, Math.min(1.32, this.playerPitch - dy * sens * 1.4));
    }
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.tabletOpen) return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.unlock();
    if (this.cameraModeOpen && e.button === 0) {
      this.captureWildlifePhoto();
      return;
    }
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handleMouseUp = () => {
    this.isDraggingLook = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing' || !this.cameraModeOpen) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.35 : 0.35;
    this.setCameraZoomAndFocus(this.cameraZoom + delta, this.cameraFocus);
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.isDraggingLook = false;
  };

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('blur', this.handleBlur);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.handleBlur);
    this.textures.dispose();
    this.envRT?.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
