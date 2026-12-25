import type { BiomeId, MissionItem } from './types';

export interface ExpeditionLog {
  id: string;
  code: string;
  title: string;
  author: string;
  biome: BiomeId;
  summary: string;
  body: string;
}

export const EXPEDITION_LOGS: Record<string, ExpeditionLog> = {
  log_wreckage: {
    id: 'log_wreckage',
    code: 'REC-01',
    title: 'Flight 09 Black-Box Telemetry',
    author: 'Capt. E. Vance — Pacific Research Charter',
    biome: 'jungle',
    summary: 'Severe electromagnetic shear knocked out avionics above the island caldera.',
    body: 'Altitude 1,400 meters. Instruments spiked the moment we crossed the thermal updraft over the northern ridge. Compass spun thirty degrees, hydraulic pressure dropped, and the squall closed in. Emergency beacon is active at the crash clearing. If you are reading this, locate Bio-Station Alpha to the north along the river—prior survey teams left shelter and archives there.',
  },
  log_station_alpha: {
    id: 'log_station_alpha',
    code: 'BIO-04',
    title: 'Station Alpha: Anachronistic Ecosystem Report',
    author: 'Dr. Mara Lindqvist — Chief Paleoecologist (1998)',
    biome: 'river_valley',
    summary: 'Species separated by 120 million years are coexisting in stable trophic equilibrium.',
    body: 'Our first six months defied every textbook. Late Jurassic Brachiosaurus and Stegosaurus share the River Valley directly with Late Cretaceous Triceratops and Tyrannosaurus. Genetic sampling confirms these populations are not lab clones—their mitochondrial diversity spans millennia. Something beneath the island’s basalt shelf has been preserving isolated lineages across deep time. Check the Mire Outpost and the Geothermal Rig before accessing Cavern Vault B.',
  },
  log_swamp_post: {
    id: 'log_swamp_post',
    code: 'MIRE-07',
    title: 'Nocturnal Bioluminescence & The Unseen Giant',
    author: 'Dr. Kenji Sato — Acoustic Ecologist (1999)',
    biome: 'swamp',
    summary: 'Infrasound recordings point to an undocumented megafauna entity deep in the interior.',
    body: 'At 02:14 during heavy rainfall, our swamp hydrophones picked up 14 Hz seismic footsteps—heavier than any Brachiosaurus on record. Canopy cameras caught entire fig trees bending in the mist, followed by flocks flushing simultaneously, yet thermal sensors showed only a massive silhouette vanishing into the valley fog. We also cataloged symbiotic bioluminescent fungi along marsh roots that flare softly only after sunset.',
  },
  log_volcano_rig: {
    id: 'log_volcano_rig',
    code: 'GEO-11',
    title: 'Geothermal Vent & Magnetic Anomaly Survey',
    author: 'Eng. H. Kowalski — Subsurface Survey (2001)',
    biome: 'volcanic',
    summary: 'Deep hydrothermal chambers regulate the island’s microclimate and shield a subterranean vault.',
    body: 'Core drilling near the caldera hit an ancient volcanic lava-tube network stretching straight beneath the jungle floor. Warm mineral springs keep the island frost-free even during Pacific winter cycles. More unsettling: the basalt cavern east of the central trail holds equipment predating our 1998 expedition by decades. We sealed the terminal before the evacuation order came through.',
  },
  log_vault_b: {
    id: 'log_vault_b',
    code: 'VAULT-B',
    title: 'Restricted Archive: Project Refuge Final Entry',
    author: 'Director A. Thorne — Deep-Time Conservation Initiative',
    biome: 'underground',
    summary: 'The island was declared an untouched sanctuary after researchers realized interference threatened the ecosystem.',
    body: 'Final directive: We did not create this island—we discovered a living ecological time capsule sustained by volcanic microclimates and oceanic isolation. Every fence we built failed; every extraction disrupted herd migrations. In 2002 the council voted to erase the island from maritime charts, dismantle all radio relays, and leave the wildlife completely sovereign. If another expedition reaches Vault B, document without conquering. Observe, understand, and leave the Untamed Island wild.',
  },
};

export function createInitialMissions(): MissionItem[] {
  return [
    {
      id: 'm_crash_beacon',
      title: 'Inspect the Aircraft Wreckage',
      description: 'Recover flight telemetry and emergency field supplies from the downed research plane.',
      isMain: true,
      progress: 0,
      target: 1,
      completed: false,
    },
    {
      id: 'm_scan_species',
      title: 'Catalog Prehistoric Wildlife',
      description: 'Use the Field Scanner [Q] to observe and record 5 distinct dinosaur species.',
      isMain: true,
      progress: 0,
      target: 5,
      completed: false,
    },
    {
      id: 'm_wildlife_photo',
      title: 'Wildlife Documentary Archive',
      description: 'Use the Scientific Camera [P] to photograph 3 dinosaurs in natural habitats.',
      isMain: false,
      progress: 0,
      target: 3,
      completed: false,
    },
    {
      id: 'm_track_footprints',
      title: 'Field Tracking & Nesting Study',
      description: 'Examine 2 dinosaur footprints or nesting sites [E] to map ecological movement.',
      isMain: false,
      progress: 0,
      target: 2,
      completed: false,
    },
    {
      id: 'm_establish_camp',
      title: 'Establish a Field Research Camp',
      description: 'Gather fibers & resources, craft a Research Camp Kit in the Tablet, and deploy it.',
      isMain: false,
      progress: 0,
      target: 1,
      completed: false,
    },
    {
      id: 'm_uncover_mystery',
      title: 'Uncover the Island Mystery',
      description: 'Investigate Abandoned Research Stations and descend into the Underground Cavern Vault B.',
      isMain: true,
      progress: 0,
      target: 3,
      completed: false,
    },
  ];
}

export const CINEMATIC_BEATS = [
  {
    duration: 3.4,
    caption: 'Pacific Sector 14-South · Uncharted Volcanic Archipelago',
    showTitle: false,
  },
  {
    duration: 3.4,
    caption: 'Aerial survey reveals untouched valleys, ancient rivers, and an active caldera.',
    showTitle: false,
  },
  {
    duration: 3.2,
    caption: 'Warning: Violent tropical squall ahead. Magnetic interference spiking—avionics failing.',
    showTitle: false,
  },
  {
    duration: 2.8,
    caption: 'Emergency descent through the canopy. Brace for impact.',
    showTitle: false,
  },
  {
    duration: 3.0,
    caption: 'You regain consciousness beside the smoking wreckage as warm rain sweeps the jungle.',
    showTitle: false,
  },
  {
    duration: 3.2,
    caption: 'Deep calls resonate across the valley. Something massive shifts between the distant trees.',
    showTitle: false,
  },
  {
    duration: 3.2,
    caption: 'Explore. Discover. Understand. Survive.',
    showTitle: true,
  },
];
