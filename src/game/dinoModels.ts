import * as THREE from 'three';
import { SPECIES_MAP } from './speciesData';
import type { CreatureEntity, SpeciesId } from './types';
import type { ProceduralTexturePack } from './textures';

export interface DinosaurRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group;
  tailPivot: THREE.Group;
  tailTipPivot: THREE.Group;
  legs: THREE.Group[]; // [FL, FR, BL, BR] or [L, R] for bipeds
  wings?: [THREE.Group, THREE.Group];
  shadowDisc: THREE.Mesh;
  isBiped: boolean;
  isFlying: boolean;
  isAquatic: boolean;
  baseBodyY: number;
  baseNeckX: number;
}

// Shared primitive geometries for efficient multi-part procedural rigs
const sharedGeo = {
  sphere: new THREE.SphereGeometry(1, 14, 12),
  cyl: new THREE.CylinderGeometry(0.85, 1.0, 1, 10),
  cone: new THREE.ConeGeometry(0.5, 1, 8),
  box: new THREE.BoxGeometry(1, 1, 1),
  plate: new THREE.ConeGeometry(0.65, 1.2, 4),
  shadowPlane: new THREE.CircleGeometry(1, 18),
};
sharedGeo.shadowPlane.rotateX(-Math.PI / 2);

function createSkinMaterials(speciesId: SpeciesId, textures: ProceduralTexturePack) {
  const info = SPECIES_MAP[speciesId];
  const primary = new THREE.MeshStandardMaterial({
    color: new THREE.Color(info.bodyColor),
    map: textures.dinoSkinAlbedo,
    roughness: 0.64,
    metalness: 0.05,
    bumpMap: textures.dinoSkinBump,
    bumpScale: 0.09,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: new THREE.Color(info.accentColor),
    map: textures.dinoSkinAlbedo,
    roughness: 0.48,
    metalness: 0.08,
    bumpMap: textures.dinoSkinBump,
    bumpScale: 0.06,
  });
  const belly = new THREE.MeshStandardMaterial({
    color: new THREE.Color(info.bellyColor),
    roughness: 0.78,
    metalness: 0.02,
    bumpMap: textures.dinoSkinBump,
    bumpScale: 0.04,
  });
  const horn = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e6ddc0'),
    roughness: 0.3,
    metalness: 0.08,
  });
  const eye = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f5b427'),
    roughness: 0.1,
    metalness: 0.15,
    emissive: new THREE.Color('#523004'),
    emissiveIntensity: 0.45,
  });
  return { primary, accent, belly, horn, eye };
}

function makeScaledPart(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(px, py, pz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeLeg(
  matUpper: THREE.Material,
  matLower: THREE.Material,
  matClaw: THREE.Material,
  length: number,
  thickness: number,
  isBiped: boolean,
): THREE.Group {
  const hip = new THREE.Group();
  const upperLen = length * 0.54;
  const lowerLen = length * 0.48;

  const thigh = makeScaledPart(
    sharedGeo.cyl,
    matUpper,
    thickness * (isBiped ? 1.25 : 1.05),
    upperLen,
    thickness * (isBiped ? 1.35 : 1.05),
    0,
    -upperLen * 0.48,
    isBiped ? 0.05 : 0,
    isBiped ? -0.18 : 0,
  );
  hip.add(thigh);

  const shin = makeScaledPart(
    sharedGeo.cyl,
    matLower,
    thickness * 0.72,
    lowerLen,
    thickness * 0.78,
    0,
    -upperLen - lowerLen * 0.42,
    isBiped ? -0.08 : 0,
    isBiped ? 0.14 : 0,
  );
  hip.add(shin);

  const foot = makeScaledPart(
    sharedGeo.sphere,
    matLower,
    thickness * 0.92,
    thickness * 0.36,
    thickness * 1.25,
    0,
    -length + thickness * 0.25,
    thickness * 0.3,
  );
  hip.add(foot);

  // Subtle keratin claws
  for (let c = -1; c <= 1; c++) {
    const claw = makeScaledPart(
      sharedGeo.cone,
      matClaw,
      thickness * 0.28,
      thickness * 0.55,
      thickness * 0.28,
      c * thickness * 0.36,
      -length + thickness * 0.16,
      thickness * 1.05,
      Math.PI * 0.45,
    );
    hip.add(claw);
  }

  return hip;
}

/**
 * Builds an articulated, multi-part (10–20 mesh) procedural 3D dinosaur rig
 * with grounded bottom-center pivot and species-authentic anatomical silhouette.
 */
export function createDinosaurRig(
  creature: CreatureEntity,
  textures: ProceduralTexturePack,
): DinosaurRig {
  const sp = creature.speciesId;
  const mats = createSkinMaterials(sp, textures);
  const root = new THREE.Group();
  root.userData = { creatureId: creature.id, speciesId: sp };

  const bodyPivot = new THREE.Group();
  const neckPivot = new THREE.Group();
  const headPivot = new THREE.Group();
  const jawPivot = new THREE.Group();
  const tailPivot = new THREE.Group();
  const tailTipPivot = new THREE.Group();
  const legs: THREE.Group[] = [];
  let wings: [THREE.Group, THREE.Group] | undefined;

  const isFlying = sp === 'pteranodon';
  const isAquatic = sp === 'mosasaurus' || sp === 'plesiosaurus';
  const isBiped =
    sp === 'tyrannosaurus' ||
    sp === 'velociraptor' ||
    sp === 'allosaurus' ||
    sp === 'carnotaurus' ||
    sp === 'dilophosaurus' ||
    sp === 'parasaurolophus';

  let baseBodyY = 1.8;
  let baseNeckX = 0;
  let shadowRadius = 2.4;

  // --- SPECIES ANATOMY BUILDER ---
  if (sp === 'brachiosaurus') {
    baseBodyY = 4.4;
    baseNeckX = 0.0;
    shadowRadius = 4.6;
    // Deep sloped sauropod torso with muscular shoulder hump
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 1.85, 2.05, 3.55, 0, 0.3, 0, -0.22));
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.belly, 1.48, 1.35, 2.95, 0, -0.58, 0.15));
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.accent, 1.55, 1.55, 1.85, 0, 1.05, 1.65));

    // Towering naturally arched sauropod neck with golden ochre dorsal ridge markings
    neckPivot.position.set(0, 1.35, 2.25);
    neckPivot.add(makeScaledPart(sharedGeo.cyl, mats.primary, 0.84, 3.2, 0.94, 0, 1.4, 0.55, 0.36));
    neckPivot.add(makeScaledPart(sharedGeo.cyl, mats.primary, 0.62, 3.2, 0.72, 0, 4.1, 1.65, 0.32));
    neckPivot.add(makeScaledPart(sharedGeo.cyl, mats.accent, 0.44, 2.6, 0.5, 0, 6.6, 2.45, 0.22));
    // Sculpted dorsal neck ridge & sunlit shoulder saddle stripe
    for (let r = 0; r < 5; r++) {
      neckPivot.add(
        makeScaledPart(
          sharedGeo.sphere,
          mats.accent,
          0.22,
          0.55,
          0.35,
          0,
          1.2 + r * 1.45,
          -0.05 + r * 0.52,
          0.3,
        ),
      );
    }

    headPivot.position.set(0, 7.85, 2.8);
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 0.5, 0.44, 0.96, 0, 0, 0.42, 0.12));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.accent, 0.38, 0.46, 0.56, 0, 0.28, 0.22));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.1, 0.1, 0.1, 0.38, 0.1, 0.52));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.1, 0.1, 0.1, -0.38, 0.1, 0.52));
    neckPivot.add(headPivot);

    // Counterbalancing tapered tail
    tailPivot.position.set(0, -0.25, -3.0);
    tailPivot.add(makeScaledPart(sharedGeo.cyl, mats.primary, 0.85, 4.4, 0.85, 0, -0.45, -2.0, Math.PI * 0.44));
    tailTipPivot.position.set(0, -0.95, -4.0);
    tailTipPivot.add(makeScaledPart(sharedGeo.cone, mats.accent, 0.48, 4.6, 0.48, 0, -0.2, -2.15, -Math.PI * 0.52));
    tailPivot.add(tailTipPivot);

    // Massive columnar legs (longer forelegs characteristic of Brachiosaurus)
    const legPos: [number, number, number, number][] = [
      [-1.32, 0.25, 1.75, 4.65],
      [1.32, 0.25, 1.75, 4.65],
      [-1.28, -0.35, -1.95, 4.05],
      [1.28, -0.35, -1.95, 4.05],
    ];
    for (const [lx, ly, lz, len] of legPos) {
      const leg = makeLeg(mats.primary, mats.accent, mats.horn, len, 0.58, false);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }
  } else if (sp === 'triceratops') {
    baseBodyY = 1.65;
    shadowRadius = 2.8;
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 1.35, 1.25, 2.35, 0, 0.1, 0));
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.belly, 1.15, 0.9, 2.0, 0, -0.45, 0));

    neckPivot.position.set(0, 0.25, 1.95);
    neckPivot.add(makeScaledPart(sharedGeo.cyl, mats.primary, 0.72, 1.1, 0.72, 0, 0, 0.3, Math.PI * 0.5));
    headPivot.position.set(0, 0.1, 0.85);
    // Iconic flared cranial frill with vibrant territorial display eye-spots
    headPivot.add(makeScaledPart(sharedGeo.cyl, mats.accent, 1.48, 0.22, 1.38, 0, 0.55, -0.15, Math.PI * 0.36));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.32, 0.26, 0.08, -0.64, 0.82, -0.16, 0.35, 0, 0.2));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.32, 0.26, 0.08, 0.64, 0.82, -0.16, 0.35, 0, -0.2));
    // Scalloped horn trim along frill rim
    for (let s = -3; s <= 3; s++) {
      const ang = s * 0.32;
      headPivot.add(
        makeScaledPart(
          sharedGeo.cone,
          mats.horn,
          0.16,
          0.32,
          0.16,
          Math.sin(ang) * 1.28,
          0.62 + Math.cos(ang) * 0.85,
          -0.42 + Math.cos(ang) * 0.22,
          -0.5,
          0,
          -ang * 0.7,
        ),
      );
    }
    // Snout & beak
    headPivot.add(makeScaledPart(sharedGeo.box, mats.primary, 0.85, 0.75, 1.35, 0, -0.05, 0.65));
    headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.45, 0.65, 0.45, 0, -0.22, 1.42, Math.PI * 0.58));
    // Three horns (2 long brow horns + 1 nasal horn)
    headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.18, 1.45, 0.18, -0.46, 0.45, 0.95, Math.PI * 0.38, 0, 0.14));
    headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.18, 1.45, 0.18, 0.46, 0.45, 0.95, Math.PI * 0.38, 0, -0.14));
    headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.15, 0.55, 0.15, 0, 0.32, 1.25, Math.PI * 0.18));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.08, 0.08, 0.08, 0.44, 0.16, 0.5));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.08, 0.08, 0.08, -0.44, 0.16, 0.5));
    neckPivot.add(headPivot);

    tailPivot.position.set(0, -0.05, -2.05);
    tailPivot.add(makeScaledPart(sharedGeo.cone, mats.primary, 0.85, 2.7, 0.85, 0, -0.22, -1.25, -Math.PI * 0.56));

    const legPos: [number, number, number][] = [
      [-1.05, -0.1, 1.25],
      [1.05, -0.1, 1.25],
      [-1.05, 0.0, -1.3],
      [1.05, 0.0, -1.3],
    ];
    for (const [lx, ly, lz] of legPos) {
      const leg = makeLeg(mats.primary, mats.accent, mats.horn, 1.65, 0.38, false);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }
  } else if (sp === 'stegosaurus') {
    baseBodyY = 1.65;
    shadowRadius = 2.6;
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 1.15, 1.35, 2.3, 0, 0.25, 0));
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.belly, 0.95, 0.8, 1.9, 0, -0.35, 0));
    // Twin rows of iconic diamond dorsal osteoderm plates
    for (let p = 0; p < 7; p++) {
      const z = 1.6 - p * 0.56;
      const h = 0.72 + Math.sin((p / 6) * Math.PI) * 0.72;
      const side = p % 2 === 0 ? 0.24 : -0.24;
      bodyPivot.add(makeScaledPart(sharedGeo.plate, mats.accent, 0.14, h, 0.52, side, 1.28 + Math.sin((p / 6) * Math.PI) * 0.35, z));
    }

    neckPivot.position.set(0, 0.15, 2.0);
    neckPivot.add(makeScaledPart(sharedGeo.cyl, mats.primary, 0.42, 1.5, 0.42, 0, -0.1, 0.65, Math.PI * 0.55));
    headPivot.position.set(0, -0.18, 1.38);
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 0.32, 0.28, 0.55, 0, 0, 0.2));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.06, 0.06, 0.06, 0.24, 0.08, 0.2));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.06, 0.06, 0.06, -0.24, 0.08, 0.2));
    neckPivot.add(headPivot);

    tailPivot.position.set(0, 0.1, -2.0);
    tailPivot.add(makeScaledPart(sharedGeo.cone, mats.primary, 0.65, 3.2, 0.65, 0, -0.15, -1.5, -Math.PI * 0.53));
    // Four-spiked thagomizer tail spikes
    for (const side of [-1, 1]) {
      tailPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.12, 0.95, 0.12, side * 0.35, 0.1, -2.55, -0.3, 0, -side * 0.9));
      tailPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.11, 0.85, 0.11, side * 0.28, 0.05, -2.9, -0.35, 0, -side * 0.95));
    }

    const legPos: [number, number, number, number][] = [
      [-0.85, -0.25, 1.3, 1.4],
      [0.85, -0.25, 1.3, 1.4],
      [-0.95, 0.05, -1.25, 1.75],
      [0.95, 0.05, -1.25, 1.75],
    ];
    for (const [lx, ly, lz, len] of legPos) {
      const leg = makeLeg(mats.primary, mats.accent, mats.horn, len, 0.32, false);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }
  } else if (sp === 'ankylosaurus') {
    baseBodyY = 1.05;
    shadowRadius = 2.4;
    // Wide armored dorsal carapace with spikes
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 1.65, 0.85, 2.35, 0, 0.2, 0));
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.belly, 1.35, 0.55, 2.0, 0, -0.25, 0));
    for (let r = -1; r <= 1; r++) {
      for (let z = -1.3; z <= 1.3; z += 0.65) {
        bodyPivot.add(
          makeScaledPart(
            sharedGeo.cone,
            mats.accent,
            0.22,
            0.35,
            0.22,
            r * 0.78,
            0.88 - Math.abs(r) * 0.18,
            z,
            0,
            0,
            -r * 0.35,
          ),
        );
      }
    }
    neckPivot.position.set(0, 0.05, 2.05);
    headPivot.position.set(0, 0.0, 0.55);
    headPivot.add(makeScaledPart(sharedGeo.box, mats.accent, 0.82, 0.52, 0.95, 0, 0, 0.2));
    headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.18, 0.45, 0.18, 0.45, 0.12, -0.1, -0.4, 0, -0.9));
    headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.18, 0.45, 0.18, -0.45, 0.12, -0.1, -0.4, 0, 0.9));
    neckPivot.add(headPivot);

    tailPivot.position.set(0, 0.0, -2.05);
    tailPivot.add(makeScaledPart(sharedGeo.cyl, mats.primary, 0.35, 2.5, 0.35, 0, 0, -1.2, Math.PI * 0.5));
    // Heavy osteoderm bone club
    tailPivot.add(makeScaledPart(sharedGeo.sphere, mats.horn, 0.58, 0.42, 0.72, 0, 0, -2.5));

    const legPos: [number, number, number][] = [
      [-1.15, -0.05, 1.2],
      [1.15, -0.05, 1.2],
      [-1.15, -0.05, -1.25],
      [1.15, -0.05, -1.25],
    ];
    for (const [lx, ly, lz] of legPos) {
      const leg = makeLeg(mats.primary, mats.accent, mats.horn, 1.05, 0.34, false);
      leg.position.set(lx, ly, lz);
      bodyPivot.add(leg);
      legs.push(leg);
    }
  } else if (sp === 'pteranodon') {
    baseBodyY = 0.0;
    shadowRadius = 2.0;
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 0.45, 0.42, 1.25, 0, 0, 0));
    neckPivot.position.set(0, 0.05, 0.95);
    headPivot.position.set(0, 0.1, 0.45);
    // Elongated toothless beak + iconic rearward cranial crest
    headPivot.add(makeScaledPart(sharedGeo.cone, mats.accent, 0.18, 1.45, 0.22, 0, -0.04, 0.85, Math.PI * 0.5));
    headPivot.add(makeScaledPart(sharedGeo.cone, mats.accent, 0.14, 1.25, 0.28, 0, 0.28, -0.45, -Math.PI * 0.34));
    neckPivot.add(headPivot);

    // Articulated colorful bi-tone leathery wingspan (left & right wing pivots)
    const makeWing = (side: -1 | 1) => {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.35, 0.1, 0.15);
      // Inner wing spar + vivid colored membrane + sunlit trim
      wPivot.add(makeScaledPart(sharedGeo.box, mats.accent, 2.25, 0.09, 0.22, side * 1.1, 0, 0.22));
      wPivot.add(makeScaledPart(sharedGeo.box, mats.primary, 2.25, 0.04, 1.18, side * 1.1, -0.02, -0.26));
      wPivot.add(makeScaledPart(sharedGeo.box, mats.belly, 1.75, 0.045, 0.35, side * 1.1, -0.015, -0.68));
      // Outer wing tip swept back
      wPivot.add(makeScaledPart(sharedGeo.box, mats.accent, 2.15, 0.035, 0.78, side * 3.05, -0.03, -0.45, 0, -side * 0.22, 0));
      return wPivot;
    };
    const leftWing = makeWing(-1);
    const rightWing = makeWing(1);
    bodyPivot.add(leftWing);
    bodyPivot.add(rightWing);
    wings = [leftWing, rightWing];
  } else if (sp === 'mosasaurus' || sp === 'plesiosaurus') {
    baseBodyY = 0;
    shadowRadius = 2.2;
    const isMosa = sp === 'mosasaurus';
    const lenScale = isMosa ? 1.55 : 0.85;
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 1.1 * lenScale, 0.85 * lenScale, 2.8 * lenScale, 0, 0, 0));
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.belly, 0.9 * lenScale, 0.5 * lenScale, 2.3 * lenScale, 0, -0.32 * lenScale, 0));

    neckPivot.position.set(0, 0.15 * lenScale, 2.3 * lenScale);
    if (isMosa) {
      headPivot.position.set(0, 0, 0.8);
      headPivot.add(makeScaledPart(sharedGeo.box, mats.primary, 1.1, 0.75, 2.5, 0, 0.15, 1.1));
      jawPivot.position.set(0, -0.28, 0.6);
      jawPivot.add(makeScaledPart(sharedGeo.box, mats.belly, 0.95, 0.34, 2.2, 0, 0, 0.8));
      headPivot.add(jawPivot);
    } else {
      // Sinuous long Plesiosaurus neck arching above water
      neckPivot.add(makeScaledPart(sharedGeo.cyl, mats.primary, 0.28, 2.8, 0.28, 0, 0.95, 1.15, 0.82));
      headPivot.position.set(0, 1.95, 2.1);
      headPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 0.32, 0.26, 0.65, 0, 0, 0.25));
      headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.06, 0.06, 0.06, 0.24, 0.06, 0.32));
      headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.06, 0.06, 0.06, -0.24, 0.06, 0.32));
    }
    neckPivot.add(headPivot);

    // Tail fluke
    tailPivot.position.set(0, 0, -2.5 * lenScale);
    tailPivot.add(makeScaledPart(sharedGeo.cone, mats.primary, 0.85 * lenScale, 4.2 * lenScale, 0.85 * lenScale, 0, 0, -2.0 * lenScale, -Math.PI * 0.5));
    if (isMosa) {
      tailPivot.add(makeScaledPart(sharedGeo.box, mats.accent, 0.16, 2.1, 1.1, 0, 0.35, -3.9 * lenScale, 0.35));
    }

    // Four hydrofoil flippers
    const flipCoords: [number, number][] = [
      [-1.1 * lenScale, 1.1 * lenScale],
      [1.1 * lenScale, 1.1 * lenScale],
      [-0.95 * lenScale, -1.2 * lenScale],
      [0.95 * lenScale, -1.2 * lenScale],
    ];
    for (const [fx, fz] of flipCoords) {
      const fGroup = new THREE.Group();
      fGroup.position.set(fx, -0.15 * lenScale, fz);
      const side = fx < 0 ? -1 : 1;
      fGroup.add(makeScaledPart(sharedGeo.box, mats.accent, 1.8 * lenScale, 0.12, 0.68 * lenScale, side * 0.85 * lenScale, 0, -0.18, 0, -side * 0.28));
      bodyPivot.add(fGroup);
      legs.push(fGroup);
    }
  } else {
    // BIPEDAL THEROPODS & HADROSAURS (T-Rex, Allosaurus, Carnotaurus, Velociraptor, Dilophosaurus, Parasaurolophus)
    const scaleFactor =
      sp === 'tyrannosaurus'
        ? 1.38
        : sp === 'allosaurus'
          ? 1.06
          : sp === 'carnotaurus'
            ? 0.96
            : sp === 'parasaurolophus'
              ? 1.04
              : sp === 'dilophosaurus'
                ? 0.72
                : 0.42; // velociraptor

    baseBodyY = 2.05 * scaleFactor;
    shadowRadius = 2.0 * scaleFactor;

    // Muscular horizontal torso balanced at the hips
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.primary, 0.92 * scaleFactor, 1.02 * scaleFactor, 2.15 * scaleFactor, 0, 0.15 * scaleFactor, 0.15 * scaleFactor, -0.08));
    bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.belly, 0.74 * scaleFactor, 0.68 * scaleFactor, 1.75 * scaleFactor, 0, -0.34 * scaleFactor, 0.1 * scaleFactor));

    // Forelimbs (tiny for T-Rex/Carnotaurus, clawed arms for Raptor/Allo/Para)
    const armScale = sp === 'tyrannosaurus' || sp === 'carnotaurus' ? 0.42 : 0.92;
    for (const side of [-1, 1]) {
      bodyPivot.add(
        makeScaledPart(
          sharedGeo.cyl,
          mats.accent,
          0.14 * scaleFactor * armScale,
          0.95 * scaleFactor * armScale,
          0.14 * scaleFactor * armScale,
          side * 0.68 * scaleFactor,
          -0.25 * scaleFactor,
          1.35 * scaleFactor,
          0.55,
        ),
      );
    }

    // S-curved neck
    neckPivot.position.set(0, 0.35 * scaleFactor, 1.75 * scaleFactor);
    neckPivot.add(
      makeScaledPart(
        sharedGeo.cyl,
        mats.primary,
        0.52 * scaleFactor,
        1.55 * scaleFactor,
        0.58 * scaleFactor,
        0,
        0.55 * scaleFactor,
        0.45 * scaleFactor,
        0.48,
      ),
    );

    headPivot.position.set(0, 1.15 * scaleFactor, 0.95 * scaleFactor);
    const snoutLen = sp === 'tyrannosaurus' ? 1.55 : sp === 'carnotaurus' ? 1.05 : 1.32;
    headPivot.add(makeScaledPart(sharedGeo.box, mats.primary, 0.64 * scaleFactor, 0.62 * scaleFactor, snoutLen * scaleFactor, 0, 0.08 * scaleFactor, 0.48 * scaleFactor));
    // Articulated lower jaw
    jawPivot.position.set(0, -0.18 * scaleFactor, 0.12 * scaleFactor);
    jawPivot.add(makeScaledPart(sharedGeo.box, mats.belly, 0.54 * scaleFactor, 0.24 * scaleFactor, (snoutLen - 0.15) * scaleFactor, 0, 0, 0.42 * scaleFactor));
    headPivot.add(jawPivot);

    // Eyes
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.08 * scaleFactor, 0.08 * scaleFactor, 0.08 * scaleFactor, 0.33 * scaleFactor, 0.22 * scaleFactor, 0.35 * scaleFactor));
    headPivot.add(makeScaledPart(sharedGeo.sphere, mats.eye, 0.08 * scaleFactor, 0.08 * scaleFactor, 0.08 * scaleFactor, -0.33 * scaleFactor, 0.22 * scaleFactor, 0.35 * scaleFactor));

    // Species-defining cranial features, teeth & colorful display plumage
    if (sp === 'tyrannosaurus' || sp === 'allosaurus' || sp === 'carnotaurus') {
      // Sculpted dorsal spine ridge + visible keratin teeth along upper jaw
      for (let d = 0; d < 5; d++) {
        bodyPivot.add(
          makeScaledPart(
            sharedGeo.cone,
            mats.accent,
            0.14 * scaleFactor,
            0.34 * scaleFactor,
            0.24 * scaleFactor,
            0,
            1.02 * scaleFactor,
            (1.1 - d * 0.55) * scaleFactor,
            -0.25,
          ),
        );
      }
      for (let t = 0; t < 4; t++) {
        const tz = (0.35 + t * 0.22) * scaleFactor;
        headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.05 * scaleFactor, 0.18 * scaleFactor, 0.05 * scaleFactor, 0.26 * scaleFactor, -0.18 * scaleFactor, tz, Math.PI));
        headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.05 * scaleFactor, 0.18 * scaleFactor, 0.05 * scaleFactor, -0.26 * scaleFactor, -0.18 * scaleFactor, tz, Math.PI));
      }
    }

    if (sp === 'parasaurolophus') {
      // Swept hollow golden acoustic crest + vibrant dorsal stripe
      headPivot.add(
        makeScaledPart(
          sharedGeo.cyl,
          mats.accent,
          0.18 * scaleFactor,
          1.85 * scaleFactor,
          0.28 * scaleFactor,
          0,
          0.56 * scaleFactor,
          -0.44 * scaleFactor,
          -0.92,
        ),
      );
      bodyPivot.add(makeScaledPart(sharedGeo.sphere, mats.accent, 0.45 * scaleFactor, 0.32 * scaleFactor, 1.85 * scaleFactor, 0, 0.85 * scaleFactor, 0.1 * scaleFactor));
    } else if (sp === 'carnotaurus') {
      // Iconic paired bull-like supraorbital horns
      headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.15 * scaleFactor, 0.65 * scaleFactor, 0.15 * scaleFactor, 0.34 * scaleFactor, 0.48 * scaleFactor, 0.15 * scaleFactor, 0.25, 0, -0.55));
      headPivot.add(makeScaledPart(sharedGeo.cone, mats.horn, 0.15 * scaleFactor, 0.65 * scaleFactor, 0.15 * scaleFactor, -0.34 * scaleFactor, 0.48 * scaleFactor, 0.15 * scaleFactor, 0.25, 0, 0.55));
    } else if (sp === 'dilophosaurus') {
      // Twin vivid saffron sagittal crests + colorful flared display neck frill
      headPivot.add(makeScaledPart(sharedGeo.plate, mats.accent, 0.07 * scaleFactor, 0.62 * scaleFactor, 0.92 * scaleFactor, 0.16 * scaleFactor, 0.54 * scaleFactor, 0.45 * scaleFactor));
      headPivot.add(makeScaledPart(sharedGeo.plate, mats.accent, 0.07 * scaleFactor, 0.62 * scaleFactor, 0.92 * scaleFactor, -0.16 * scaleFactor, 0.54 * scaleFactor, 0.45 * scaleFactor));
      headPivot.add(makeScaledPart(sharedGeo.cyl, mats.accent, 0.92 * scaleFactor, 0.06 * scaleFactor, 0.92 * scaleFactor, 0, 0.06 * scaleFactor, -0.18 * scaleFactor, Math.PI * 0.46));
    } else if (sp === 'velociraptor') {
      // Vibrant feathered occipital crest + forearm wing plumes
      for (let f = 0; f < 4; f++) {
        headPivot.add(makeScaledPart(sharedGeo.cone, mats.accent, 0.09 * scaleFactor, 0.52 * scaleFactor, 0.09 * scaleFactor, 0, 0.42 * scaleFactor, (-0.08 - f * 0.16) * scaleFactor, -0.7));
      }
      for (const side of [-1, 1]) {
        bodyPivot.add(makeScaledPart(sharedGeo.box, mats.accent, 0.08 * scaleFactor, 0.35 * scaleFactor, 0.65 * scaleFactor, side * 0.72 * scaleFactor, -0.32 * scaleFactor, 1.25 * scaleFactor, 0.25));
      }
    } else if (sp === 'allosaurus') {
      // Prominent crimson lacrimal brow ridges
      headPivot.add(makeScaledPart(sharedGeo.cone, mats.accent, 0.13 * scaleFactor, 0.42 * scaleFactor, 0.2 * scaleFactor, 0.28 * scaleFactor, 0.44 * scaleFactor, 0.42 * scaleFactor, 0.2));
      headPivot.add(makeScaledPart(sharedGeo.cone, mats.accent, 0.13 * scaleFactor, 0.42 * scaleFactor, 0.2 * scaleFactor, -0.28 * scaleFactor, 0.44 * scaleFactor, 0.42 * scaleFactor, 0.2));
    }

    neckPivot.add(headPivot);

    // Long counterbalancing muscular tail (2-segment articulation + feathered fan for Velociraptor)
    tailPivot.position.set(0, 0.12 * scaleFactor, -1.75 * scaleFactor);
    tailPivot.add(makeScaledPart(sharedGeo.cyl, mats.primary, 0.52 * scaleFactor, 2.5 * scaleFactor, 0.52 * scaleFactor, 0, 0, -1.15 * scaleFactor, Math.PI * 0.5));
    tailTipPivot.position.set(0, 0, -2.35 * scaleFactor);
    tailTipPivot.add(makeScaledPart(sharedGeo.cone, mats.accent, 0.44 * scaleFactor, 2.7 * scaleFactor, 0.44 * scaleFactor, 0, 0, -1.3 * scaleFactor, -Math.PI * 0.5));
    if (sp === 'velociraptor') {
      tailTipPivot.add(makeScaledPart(sharedGeo.box, mats.accent, 0.95 * scaleFactor, 0.08 * scaleFactor, 1.35 * scaleFactor, 0, 0.04 * scaleFactor, -2.1 * scaleFactor));
    }
    tailPivot.add(tailTipPivot);

    // Muscular bipedal hind legs
    for (const side of [-1, 1]) {
      const leg = makeLeg(mats.primary, mats.accent, mats.horn, 2.1 * scaleFactor, 0.34 * scaleFactor, true);
      leg.position.set(side * 0.72 * scaleFactor, 0.05 * scaleFactor, -0.1 * scaleFactor);
      bodyPivot.add(leg);
      legs.push(leg);
    }
  }

  bodyPivot.position.y = baseBodyY;
  neckPivot.rotation.x = baseNeckX;
  bodyPivot.add(neckPivot);
  bodyPivot.add(tailPivot);
  root.add(bodyPivot);

  // Soft radial contact shadow disc grounded cleanly at y = 0.04
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: isFlying || isAquatic ? 0.0 : 0.48,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(sharedGeo.shadowPlane, shadowMat);
  shadowDisc.scale.setScalar(shadowRadius);
  shadowDisc.position.y = 0.04;
  root.add(shadowDisc);

  // Juvenile scaling (smaller, slightly larger head proportion)
  if (creature.lifeStage === 'juvenile') {
    root.scale.setScalar(0.5);
    headPivot.scale.setScalar(1.22);
  }

  // Put creature meshes on raycast layer 1 as well as default layer 0 for fast scanner raycasting
  root.traverse((obj) => {
    obj.layers.enable(1);
    obj.userData.creatureId = creature.id;
    obj.userData.speciesId = sp;
  });

  return {
    root,
    bodyPivot,
    neckPivot,
    headPivot,
    jawPivot,
    tailPivot,
    tailTipPivot,
    legs,
    wings,
    shadowDisc,
    isBiped,
    isFlying,
    isAquatic,
    baseBodyY,
    baseNeckX,
  };
}

/**
 * Animates a procedural dinosaur rig smoothly based on gaitPhase, speed, behavior, and breathing.
 */
export function animateDinosaurRig(rig: DinosaurRig, creature: CreatureEntity, elapsed: number) {
  rig.root.position.set(creature.x, creature.y, creature.z);
  rig.root.rotation.y = creature.heading;

  const speedFactor = Math.min(1.3, creature.currentSpeed / 3.2);
  const breathe = Math.sin(elapsed * 2.1 + creature.homeX) * 0.03;

  if (rig.isFlying && rig.wings) {
    const flap = Math.sin(creature.gaitPhase) * 0.55;
    rig.wings[0].rotation.z = flap;
    rig.wings[1].rotation.z = -flap;
    rig.bodyPivot.position.y = Math.sin(creature.gaitPhase) * 0.25;
    rig.bodyPivot.rotation.z = Math.sin(elapsed * 0.8) * 0.14;
    return;
  }

  if (rig.isAquatic) {
    rig.tailPivot.rotation.y = Math.sin(creature.gaitPhase) * 0.35;
    rig.bodyPivot.rotation.z = Math.sin(creature.gaitPhase * 0.5) * 0.08;
    for (let i = 0; i < rig.legs.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      rig.legs[i].rotation.z = side * Math.sin(creature.gaitPhase + (i >= 2 ? 1.4 : 0)) * 0.42;
    }
    return;
  }

  // Resting posture: lower body close to terrain, gentle breathing
  if (creature.behavior === 'resting') {
    rig.bodyPivot.position.y += (rig.baseBodyY * 0.58 - rig.bodyPivot.position.y) * 0.08;
    rig.neckPivot.rotation.x += (rig.baseNeckX + 0.35 - rig.neckPivot.rotation.x) * 0.06;
    rig.tailPivot.rotation.y = Math.sin(elapsed * 0.7) * 0.08;
    for (let i = 0; i < rig.legs.length; i++) {
      rig.legs[i].rotation.x *= 0.88;
    }
    return;
  }

  // Active stride bob synced to gaitPhase
  const bob = Math.abs(Math.sin(creature.gaitPhase)) * 0.12 * speedFactor;
  const targetY = rig.baseBodyY + bob + breathe;
  rig.bodyPivot.position.y += (targetY - rig.bodyPivot.position.y) * 0.2;

  // Leg articulation (diagonal quadruped gait or alternating biped stride)
  const swingAmp = 0.52 * Math.min(1.15, speedFactor);
  if (rig.isBiped && rig.legs.length >= 2) {
    rig.legs[0].rotation.x = Math.sin(creature.gaitPhase) * swingAmp;
    rig.legs[1].rotation.x = -Math.sin(creature.gaitPhase) * swingAmp;
  } else if (rig.legs.length >= 4) {
    rig.legs[0].rotation.x = Math.sin(creature.gaitPhase) * swingAmp;
    rig.legs[3].rotation.x = Math.sin(creature.gaitPhase) * swingAmp;
    rig.legs[1].rotation.x = -Math.sin(creature.gaitPhase) * swingAmp;
    rig.legs[2].rotation.x = -Math.sin(creature.gaitPhase) * swingAmp;
  }

  // Natural head/neck behavior (grazing dip, drinking dip, alert investigating, roar jaw open)
  let targetNeckX = rig.baseNeckX + Math.sin(elapsed * 1.4 + creature.homeZ) * 0.06;
  let targetNeckY = Math.sin(elapsed * 0.7 + creature.homeX) * 0.14;
  let targetJawX = 0.04;

  if (creature.behavior === 'grazing' || creature.behavior === 'drinking') {
    targetNeckX = rig.baseNeckX + (creature.speciesId === 'brachiosaurus' ? 0.22 : 0.48) + Math.sin(elapsed * 3.0) * 0.08;
  } else if (creature.behavior === 'charging') {
    targetNeckX = rig.baseNeckX + 0.18;
    targetJawX = 0.42 + Math.sin(elapsed * 10) * 0.12;
  } else if (creature.behavior === 'investigating') {
    targetNeckY = Math.sin(elapsed * 2.2) * 0.38;
  }

  rig.neckPivot.rotation.x += (targetNeckX - rig.neckPivot.rotation.x) * 0.12;
  rig.neckPivot.rotation.y += (targetNeckY - rig.neckPivot.rotation.y) * 0.12;
  rig.jawPivot.rotation.x += (targetJawX - rig.jawPivot.rotation.x) * 0.18;

  // Fluid S-wave tail counterbalance
  const tailFreq = speedFactor > 0.2 ? creature.gaitPhase : elapsed * 1.2;
  rig.tailPivot.rotation.y = Math.sin(tailFreq) * (0.14 + speedFactor * 0.14);
  rig.tailTipPivot.rotation.y = Math.sin(tailFreq - 0.8) * (0.18 + speedFactor * 0.18);
}

/**
 * Builds the mysterious, partially shrouded colossal silhouette for "The Giant You Never See Completely".
 */
export function createElusiveGiantSilhouette(): THREE.Group {
  const g = new THREE.Group();
  const mistMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#192420'),
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.0,
  });

  // Towering colossal profile (~22m tall) glimpsed only partially through jungle mist
  g.add(makeScaledPart(sharedGeo.sphere, mistMat, 4.2, 4.6, 8.2, 0, 10.5, 0, -0.15));
  g.add(makeScaledPart(sharedGeo.cyl, mistMat, 1.5, 11.5, 1.7, 0, 17.5, 6.2, 0.35));
  g.add(makeScaledPart(sharedGeo.sphere, mistMat, 1.5, 1.3, 2.4, 0, 22.8, 8.6));
  g.add(makeScaledPart(sharedGeo.cone, mistMat, 2.2, 13.5, 2.2, 0, 9.2, -10.5, -Math.PI * 0.56));
  for (const [lx, lz] of [
    [-2.8, 3.8],
    [2.8, 3.8],
    [-2.8, -3.8],
    [2.8, -3.8],
  ]) {
    g.add(makeScaledPart(sharedGeo.cyl, mistMat, 1.25, 10.0, 1.25, lx, 5.0, lz));
  }
  g.userData.mistMat = mistMat;
  g.visible = false;
  return g;
}

/**
 * Builds a dinosaur nesting mound with sculpted speckled eggs.
 */
export function createNestMesh(eggCount: number): THREE.Group {
  const g = new THREE.Group();
  const dirtMat = new THREE.MeshStandardMaterial({ color: '#4c3e2c', roughness: 0.95 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.42, 8, 18), dirtMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.24;
  rim.receiveShadow = true;
  g.add(rim);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 0.25, 14), dirtMat);
  bowl.position.y = 0.12;
  g.add(bowl);

  const eggMat = new THREE.MeshStandardMaterial({ color: '#dcd5be', roughness: 0.55 });
  const eggMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < Math.max(5, eggCount); i++) {
    const ang = (i / 5) * Math.PI * 2;
    const r = i === 0 ? 0.0 : 0.62;
    const egg = new THREE.Mesh(sharedGeo.sphere, eggMat);
    egg.scale.set(0.24, 0.34, 0.24);
    egg.position.set(Math.cos(ang) * r, 0.38, Math.sin(ang) * r);
    egg.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.22;
    egg.castShadow = true;
    egg.visible = i < eggCount;
    g.add(egg);
    eggMeshes.push(egg);
  }
  g.userData.eggMeshes = eggMeshes;
  return g;
}

/**
 * Builds the third-person scientific researcher avatar (composite 8-part figure with backpack & headlamp).
 */
export function createResearcherAvatar(): THREE.Group {
  const g = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color: '#4b5b49', roughness: 0.82 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#3b372f', roughness: 0.88 });
  const packMat = new THREE.MeshStandardMaterial({ color: '#785a3a', roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#c49d7e', roughness: 0.65 });
  const gearMat = new THREE.MeshStandardMaterial({ color: '#262b2c', roughness: 0.4, metalness: 0.45 });

  // Torso
  g.add(makeScaledPart(sharedGeo.box, jacketMat, 0.46, 0.62, 0.26, 0, 1.18, 0));
  // Field backpack + radio antenna
  g.add(makeScaledPart(sharedGeo.box, packMat, 0.36, 0.5, 0.22, 0, 1.2, -0.22));
  g.add(makeScaledPart(sharedGeo.cyl, gearMat, 0.02, 0.55, 0.02, 0.14, 1.62, -0.24));
  // Head & expedition cap
  g.add(makeScaledPart(sharedGeo.sphere, skinMat, 0.15, 0.17, 0.15, 0, 1.64, 0));
  g.add(makeScaledPart(sharedGeo.cyl, jacketMat, 0.16, 0.08, 0.16, 0, 1.74, 0));
  // Legs & arms
  const leftLeg = makeScaledPart(sharedGeo.cyl, pantsMat, 0.09, 0.82, 0.09, -0.12, 0.45, 0);
  const rightLeg = makeScaledPart(sharedGeo.cyl, pantsMat, 0.09, 0.82, 0.09, 0.12, 0.45, 0);
  g.add(leftLeg);
  g.add(rightLeg);
  g.add(makeScaledPart(sharedGeo.cyl, jacketMat, 0.07, 0.56, 0.07, -0.3, 1.12, 0));
  g.add(makeScaledPart(sharedGeo.cyl, jacketMat, 0.07, 0.56, 0.07, 0.3, 1.12, 0));
  g.userData.leftLeg = leftLeg;
  g.userData.rightLeg = rightLeg;
  return g;
}
