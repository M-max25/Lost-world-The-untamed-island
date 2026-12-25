import * as THREE from 'three';
import {
  BASE_SEA_LEVEL,
  CAVE_ORIGIN_X,
  CAVE_ORIGIN_Z,
  CAVE_RADIUS,
  CircleCollider,
  LANDMARKS,
  getBiomeAt,
  getCaveFloorHeight,
  getRiverDistance,
  getSlopeAt,
  getTerrainHeight,
  isWaterAt,
} from './terrain';
import type { ProceduralTexturePack } from './textures';
import type { WorldInteractable } from './types';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface BuiltWorld {
  terrainMesh: THREE.Mesh;
  terrainMat: THREE.MeshStandardMaterial;
  waterMesh: THREE.Mesh;
  waterMat: THREE.MeshStandardMaterial;
  cloudsGroup: THREE.Group;
  rainPoints: THREE.Points;
  firefliesPoints: THREE.Points;
  birdFlockGroup: THREE.Group;
  biolumMaterial: THREE.MeshStandardMaterial;
  aircraftBeaconLight: THREE.PointLight;
  cinematicPlane: THREE.Group;
  waterfallMesh: THREE.Mesh;
  colliders: CircleCollider[];
  interactables: WorldInteractable[];
  dynamicCampsGroup: THREE.Group;
  addCampVisual: (x: number, y: number, z: number) => THREE.Group;
  updateEnvironmentVisuals: (params: {
    dt: number;
    elapsed: number;
    isRaining: boolean;
    isStorm: boolean;
    nightFactor: number;
    waterLevelOffset: number;
    playerX: number;
    playerY: number;
    playerZ: number;
    giantFlush: { active: boolean; x: number; z: number };
  }) => void;
}

export function buildIslandWorld(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
): BuiltWorld {
  const rand = seededRand(1337);
  const colliders: CircleCollider[] = [];
  const interactables: WorldInteractable[] = [];

  // ---------------------------------------------------------------------------
  // 1. PHOTOREALISTIC BIOME-BLENDED ISLAND TERRAIN
  // ---------------------------------------------------------------------------
  const terrainSize = 440;
  const segs = isSoftwareGl ? 128 : 168;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  const colJungle = new THREE.Color('#2b6b28');
  const colRiverGrass = new THREE.Color('#4a8c32');
  const colSand = new THREE.Color('#e2ca91');
  const colWetMud = new THREE.Color('#473927');
  const colSwamp = new THREE.Color('#2b543a');
  const colVolcanic = new THREE.Color('#352e2b');
  const colAsh = new THREE.Color('#574c45');
  const colMountain = new THREE.Color('#66726a');
  const colPeak = new THREE.Color('#97aab0');

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    const biome = getBiomeAt(x, z);
    const slope = getSlopeAt(x, z);
    const n = (Math.sin(x * 0.17) * Math.cos(z * 0.19) + 1) * 0.5;

    if (y < 0.75) {
      cTmp.copy(biome === 'swamp' ? colWetMud : colSand).lerp(colWetMud, Math.max(0, 0.75 - y) * 0.65);
    } else if (biome === 'volcanic') {
      cTmp.copy(colVolcanic).lerp(colAsh, n * 0.55);
      if (y > 15) cTmp.lerp(new THREE.Color('#8c4328'), 0.32);
    } else if (biome === 'mountains') {
      cTmp.copy(colMountain).lerp(colPeak, Math.max(0, (y - 16) / 22));
    } else if (biome === 'swamp') {
      cTmp.copy(colSwamp).lerp(colWetMud, n * 0.38);
    } else if (biome === 'coastline') {
      cTmp.copy(colSand).lerp(colRiverGrass, Math.max(0, (y - 1.3) * 0.72));
    } else if (biome === 'river_valley') {
      cTmp.copy(colRiverGrass).lerp(colJungle, n * 0.34);
      if (getRiverDistance(x, z) < 11) cTmp.lerp(colSand, 0.28);
    } else {
      cTmp.copy(colJungle).lerp(colRiverGrass, n * 0.42);
    }

    // Expose natural rocky strata on steep slopes
    if (slope > 0.44 && y > 1.5) {
      cTmp.lerp(biome === 'volcanic' ? colVolcanic : colMountain, Math.min(0.82, (slope - 0.44) * 1.4));
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.terrainDetail,
    bumpMap: textures.terrainBump,
    bumpScale: 0.28,
    roughness: 0.84,
    metalness: 0.02,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // ---------------------------------------------------------------------------
  // 2. CRYSTAL TROPICAL CERULEAN OCEAN & REFLECTIVE RIVER WATER
  // ---------------------------------------------------------------------------
  const waterGeo = new THREE.PlaneGeometry(1400, 1400, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0c7e9e'),
    roughness: 0.14,
    metalness: 0.22,
    bumpMap: textures.waterNormal,
    bumpScale: 0.22,
    transparent: true,
    opacity: 0.88,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = BASE_SEA_LEVEL + 0.12;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // Upper river pool & Emerald Cascade Waterfall at (-14, -52)
  const waterfallGeo = new THREE.PlaneGeometry(9.5, 10.5, 1, 8);
  const waterfallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c8f2fa'),
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallMat);
  waterfallMesh.position.set(-14, 3.6, -52);
  waterfallMesh.rotation.y = 0.22;
  scene.add(waterfallMesh);

  // ---------------------------------------------------------------------------
  // 3. INSTANCED DENSE COLORFUL PREHISTORIC VEGETATION & GEOLOGY
  // ---------------------------------------------------------------------------
  const treePositions: { x: number; y: number; z: number; scale: number; tint: number; flowerType: number }[] = [];
  const palmPositions: { x: number; y: number; z: number; scale: number; yaw: number; tint: number }[] = [];
  const fernPositions: { x: number; y: number; z: number; scale: number; rot: number; tint: number }[] = [];
  const flowerPositions: { x: number; y: number; z: number; scale: number; rot: number; colorIdx: number }[] = [];
  const grassPositions: { x: number; y: number; z: number; scale: number; rot: number; tint: number }[] = [];
  const lilyPositions: { x: number; z: number; scale: number; rot: number; colorIdx: number }[] = [];
  const rockPositions: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number; dark: boolean }[] = [];
  const biolumPositions: { x: number; y: number; z: number; scale: number }[] = [];

  const isNearLandmark = (x: number, z: number, minPad = 12): boolean => {
    // Keep spawn & vista corridor (-10..12, 20..65) clear of tall blocking trunks
    if (x > -10 && x < 12 && z > 20 && z < 65) return true;
    for (const lm of LANDMARKS) {
      if (Math.hypot(x - lm.x, z - lm.z) < minPad) return true;
    }
    return false;
  };

  // Scatter rainforest trees, flowering tropical canopy trees & sculpted palms
  for (let i = 0; i < 660; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 14 + Math.sqrt(rand()) * 142;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = getTerrainHeight(x, z);
    if (y < 1.1 || y > 24) continue;
    if (isWaterAt(x, z, 0.4) || getSlopeAt(x, z) > 0.52) continue;
    if (isNearLandmark(x, z, 11)) continue;

    const biome = getBiomeAt(x, z);
    if (biome === 'volcanic' && rand() < 0.78) continue;
    if (biome === 'mountains' && y > 18 && rand() < 0.7) continue;

    const isPalm = biome === 'coastline' || (y < 3.6 && rand() < 0.45) || (biome === 'river_valley' && rand() < 0.25);
    const scale = (0.88 + rand() * 0.48) * (biome === 'jungle' ? 1.14 : 0.94);

    if (isPalm) {
      palmPositions.push({ x, y: y - 0.2, z, scale, yaw: rand() * Math.PI * 2, tint: rand() });
      colliders.push({ x, z, radius: 0.48 * scale });
    } else {
      // ~22% flowering tropical canopy trees (Royal Poinciana crimson, Golden Trumpet, Bougainvillea magenta, Jacaranda violet, Coral blossom)
      const flowerRoll = rand();
      const flowerType =
        biome === 'jungle' || biome === 'river_valley'
          ? flowerRoll < 0.055
            ? 1
            : flowerRoll < 0.11
              ? 2
              : flowerRoll < 0.165
                ? 3
                : flowerRoll < 0.21
                  ? 4
                  : flowerRoll < 0.245
                    ? 5
                    : 0
          : 0;
      treePositions.push({ x, y: y - 0.25, z, scale, tint: rand(), flowerType });
      colliders.push({ x, z, radius: 0.65 * scale });
    }
  }

  // Curated hero flowering trees & palms framing the spawn valley vista edges
  const vistaHeroFloras: { x: number; z: number; palm?: boolean; flowerType?: number }[] = [
    { x: -16, z: 46, flowerType: 1 }, // Crimson Poinciana left of wreckage
    { x: 18, z: 44, flowerType: 2 }, // Golden Trumpet tree right of trail
    { x: -18, z: 24, flowerType: 4 }, // Violet Jacaranda by valley edge
    { x: 20, z: 18, flowerType: 3 }, // Magenta Bougainvillea near river bend
    { x: 14, z: 48, palm: true },
    { x: -13, z: 36, palm: true },
    { x: 16, z: 30, palm: true },
    { x: -15, z: 14, palm: true },
  ];
  for (const vf of vistaHeroFloras) {
    const vy = getTerrainHeight(vf.x, vf.z);
    if (vy > 1.0 && !isWaterAt(vf.x, vf.z, 0.3)) {
      if (vf.palm) {
        palmPositions.push({ x: vf.x, y: vy - 0.2, z: vf.z, scale: 1.05, yaw: rand() * Math.PI * 2, tint: 0.5 });
      } else {
        treePositions.push({ x: vf.x, y: vy - 0.25, z: vf.z, scale: 1.08, tint: 0.6, flowerType: vf.flowerType ?? 1 });
      }
    }
  }

  // Scatter giant prehistoric ferns, colorful tropical wildflower clusters & lush grass tufts
  for (let i = 0; i < 460; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 8 + Math.sqrt(rand()) * 138;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = getTerrainHeight(x, z);
    if (y < 0.9 || y > 17 || isWaterAt(x, z, 0.35)) continue;
    const biome = getBiomeAt(x, z);
    if (biome === 'volcanic' || biome === 'coastline') continue;
    if (Math.hypot(x - 4, z - 56) < 4.5) continue;

    fernPositions.push({ x, y: y - 0.04, z, scale: 0.78 + rand() * 0.65, rot: rand() * Math.PI * 2, tint: rand() });

    if ((biome === 'swamp' || (biome === 'jungle' && rand() < 0.14)) && biolumPositions.length < 48) {
      biolumPositions.push({ x: x + 0.8, y: getTerrainHeight(x + 0.8, z + 0.4), z: z + 0.4, scale: 0.6 + rand() * 0.6 });
    }
  }

  // Scatter 440 vibrant tropical wildflower clusters (including lush foreground & valley meadows!)
  for (let i = 0; i < 440; i++) {
    // First 85 flowers concentrated near spawn clearing & river valley vista for immediate color richness
    let x: number;
    let z: number;
    if (i < 85) {
      x = -24 + rand() * 48;
      z = -12 + rand() * 76;
    } else {
      const angle = rand() * Math.PI * 2;
      const radius = 6 + Math.sqrt(rand()) * 132;
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
    }
    const y = getTerrainHeight(x, z);
    if (y < 0.95 || y > 15.5 || isWaterAt(x, z, 0.35)) continue;
    const biome = getBiomeAt(x, z);
    if (biome === 'volcanic') continue;
    if (Math.hypot(x - 4, z - 56) < 2.2) continue;
    if (Math.hypot(x, z - 48) < 4.4) continue; // Keep off aircraft fuselage

    flowerPositions.push({
      x,
      y: y - 0.02,
      z,
      scale: 0.72 + rand() * 0.65,
      rot: rand() * Math.PI * 2,
      colorIdx: Math.floor(rand() * 6),
    });
  }

  // Scatter 620 sunlit tropical grass tufts across meadows & clearings
  for (let i = 0; i < 620; i++) {
    const x = i < 160 ? -28 + rand() * 56 : Math.cos(rand() * Math.PI * 2) * (6 + Math.sqrt(rand()) * 135);
    const z = i < 160 ? -18 + rand() * 84 : Math.sin(rand() * Math.PI * 2) * (6 + Math.sqrt(rand()) * 135);
    const y = getTerrainHeight(x, z);
    if (y < 0.95 || y > 16 || isWaterAt(x, z, 0.35)) continue;
    const biome = getBiomeAt(x, z);
    if (biome === 'volcanic' || biome === 'coastline') continue;
    if (Math.hypot(x, z - 48) < 4.2) continue;
    grassPositions.push({ x, y: y - 0.03, z, scale: 0.7 + rand() * 0.75, rot: rand() * Math.PI * 2, tint: rand() });
  }

  // Scatter floating water lilies & lotus blossoms on river & swamp shallows
  for (let i = 0; i < 180 && lilyPositions.length < 72; i++) {
    const x = -85 + rand() * 115;
    const z = -55 + rand() * 105;
    const y = getTerrainHeight(x, z);
    if (y > -1.2 && y < BASE_SEA_LEVEL - 0.08 && (getRiverDistance(x, z) < 12 || getBiomeAt(x, z) === 'swamp')) {
      lilyPositions.push({ x, z, scale: 0.7 + rand() * 0.6, rot: rand() * Math.PI * 2, colorIdx: i % 3 });
    }
  }

  // Scatter geological rock outcrops & volcanic basalt spires
  for (let i = 0; i < 160; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 16 + Math.sqrt(rand()) * 142;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = getTerrainHeight(x, z);
    if (y < 0.4 || isNearLandmark(x, z, 10)) continue;
    const biome = getBiomeAt(x, z);
    const isVolc = biome === 'volcanic';
    const sx = 1.2 + rand() * (isVolc ? 2.8 : 2.2);
    const sy = isVolc ? 2.4 + rand() * 4.5 : 0.9 + rand() * 2.0;
    const sz = 1.2 + rand() * (isVolc ? 2.8 : 2.2);
    rockPositions.push({ x, y: y - 0.3, z, sx, sy, sz, rot: rand() * Math.PI * 2, dark: isVolc });
    colliders.push({ x, z, radius: Math.max(sx, sz) * 0.75 });
  }

  // Build Instanced Rainforest & Flowering Canopy Trees (flared buttress trunk + 4 sculpted leaf/blossom crown lobes)
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.78, 7.6, 8, 5);
  trunkGeo.translate(0, 3.8, 0);
  const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const vy = tPos.getY(i);
    if (vy < 1.8) {
      // Sculpt natural root buttress flare near ground
      const vx = tPos.getX(i);
      const vz = tPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const flare = 1 + (1 - vy / 1.8) * (0.38 + 0.25 * Math.sin(ang * 4));
      tPos.setXYZ(i, vx * flare, vy, vz * flare);
    }
  }
  trunkGeo.computeVertexNormals();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.barkAlbedo,
    bumpMap: textures.barkBump,
    bumpScale: 0.24,
    roughness: 0.9,
  });

  // Smooth organic displaced rainforest foliage cluster (zero low-poly sharp facets!)
  const makeLeafClusterGeo = (radius: number, ox: number, oy: number, oz: number, sy: number) => {
    const g = new THREE.SphereGeometry(radius, 12, 9);
    const pa = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const vx = pa.getX(i);
      const vy = pa.getY(i);
      const vz = pa.getZ(i);
      const bump =
        0.86 +
        0.18 * Math.sin(vx * 1.8 + vy * 2.1) * Math.cos(vz * 1.9) +
        0.09 * Math.cos(vx * 3.5 - vz * 3.1);
      pa.setXYZ(i, vx * bump * 1.18 + ox, vy * bump * sy + oy, vz * bump * 1.18 + oz);
    }
    g.computeVertexNormals();
    return g;
  };

  const canopyGeoA = makeLeafClusterGeo(3.05, 0.0, 7.8, 0.0, 0.64);
  const canopyGeoB = makeLeafClusterGeo(2.3, 1.65, 7.05, 0.9, 0.58);
  const canopyGeoC = makeLeafClusterGeo(2.2, -1.55, 7.25, -0.8, 0.6);
  const canopyGeoD = makeLeafClusterGeo(1.85, 0.35, 8.9, -0.35, 0.54);

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliageAlbedo,
    bumpMap: textures.foliageBump,
    bumpScale: 0.32,
    roughness: 0.82,
    metalness: 0.01,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopyInstA = new THREE.InstancedMesh(canopyGeoA, canopyMat, treePositions.length);
  const canopyInstB = new THREE.InstancedMesh(canopyGeoB, canopyMat, treePositions.length);
  const canopyInstC = new THREE.InstancedMesh(canopyGeoC, canopyMat, treePositions.length);
  const canopyInstD = new THREE.InstancedMesh(canopyGeoD, canopyMat, treePositions.length);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  canopyInstA.castShadow = true;
  canopyInstA.receiveShadow = true;
  canopyInstB.castShadow = true;
  canopyInstC.castShadow = true;
  canopyInstD.castShadow = true;

  const dummy = new THREE.Object3D();
  const colorA = new THREE.Color('#1d5e26');
  const colorB = new THREE.Color('#478c2e');
  const blossomPalette = [
    new THREE.Color('#1d5e26'), // 0: lush emerald
    new THREE.Color('#d6473a'), // 1: Royal Poinciana Crimson
    new THREE.Color('#e6a924'), // 2: Golden Cassia Trumpet
    new THREE.Color('#c9477c'), // 3: Bougainvillea Rose-Magenta
    new THREE.Color('#6f68cf'), // 4: Jacaranda Periwinkle-Violet
    new THREE.Color('#e06c3e'), // 5: Tropical Coral Flame
  ];
  const instCol = new THREE.Color();

  treePositions.forEach((t, idx) => {
    const yaw = t.tint * Math.PI * 2;
    const tiltX = (t.tint - 0.5) * 0.1;
    const tiltZ = ((idx % 7) / 7 - 0.5) * 0.09;

    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(tiltX, yaw, tiltZ);
    dummy.scale.set(t.scale * 0.96, t.scale, t.scale * 0.96);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.scale.set(t.scale, t.scale, t.scale);
    dummy.updateMatrix();
    canopyInstA.setMatrixAt(idx, dummy.matrix);
    canopyInstB.setMatrixAt(idx, dummy.matrix);
    canopyInstC.setMatrixAt(idx, dummy.matrix);
    canopyInstD.setMatrixAt(idx, dummy.matrix);

    if (t.flowerType > 0) {
      // Naturalistic flowering tropical tree: deep green lower foliage crowned with rich blossoms
      const bCol = blossomPalette[t.flowerType];
      instCol.copy(colorA).lerp(bCol, 0.55);
      canopyInstA.setColorAt(idx, instCol);
      instCol.copy(bCol);
      canopyInstB.setColorAt(idx, instCol);
      instCol.copy(colorA).lerp(colorB, 0.6);
      canopyInstC.setColorAt(idx, instCol);
      instCol.copy(bCol).offsetHSL(0.01, 0.02, 0.04);
      canopyInstD.setColorAt(idx, instCol);
    } else {
      instCol.copy(colorA).lerp(colorB, t.tint);
      canopyInstA.setColorAt(idx, instCol);
      instCol.offsetHSL(0.02, 0.04, -0.05);
      canopyInstB.setColorAt(idx, instCol);
      instCol.offsetHSL(-0.015, 0.03, 0.04);
      canopyInstC.setColorAt(idx, instCol);
      instCol.offsetHSL(0.02, 0.05, 0.06);
      canopyInstD.setColorAt(idx, instCol);
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInstA.instanceMatrix.needsUpdate = true;
  canopyInstB.instanceMatrix.needsUpdate = true;
  canopyInstC.instanceMatrix.needsUpdate = true;
  canopyInstD.instanceMatrix.needsUpdate = true;
  if (canopyInstA.instanceColor) canopyInstA.instanceColor.needsUpdate = true;
  if (canopyInstB.instanceColor) canopyInstB.instanceColor.needsUpdate = true;
  if (canopyInstC.instanceColor) canopyInstC.instanceColor.needsUpdate = true;
  if (canopyInstD.instanceColor) canopyInstD.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInstA.computeBoundingSphere();
  canopyInstB.computeBoundingSphere();
  canopyInstC.computeBoundingSphere();
  canopyInstD.computeBoundingSphere();
  scene.add(trunkInst, canopyInstA, canopyInstB, canopyInstC, canopyInstD);

  // Build True Sculpted Tropical Palm Trees (curved ringed trunk + 8 arching palm fronds!)
  const palmTrunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 7.2, 7, 6);
  palmTrunkGeo.translate(0, 3.6, 0);
  const ptPos = palmTrunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < ptPos.count; i++) {
    const vy = ptPos.getY(i);
    const bend = (vy / 7.2) * (vy / 7.2) * 1.15;
    ptPos.setX(i, ptPos.getX(i) + bend);
  }
  palmTrunkGeo.computeVertexNormals();

  const makePalmCrownGeo = () => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const fronds = 9;
    for (let f = 0; f < fronds; f++) {
      const ang = (f / fronds) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = -sa;
      const pz = ca;
      const len = 3.2 + (f % 2) * 0.45;
      const hw = 0.44;
      const ox = 1.15;
      const oy = 7.15;
      const p0 = [ox, oy, 0];
      const p1L = [ox + ca * len * 0.45 + px * hw, oy + 0.85, sa * len * 0.45 + pz * hw];
      const p1R = [ox + ca * len * 0.45 - px * hw, oy + 0.85, sa * len * 0.45 - pz * hw];
      const p2 = [ox + ca * len, oy - 0.55, sa * len];
      positions.push(...p0, ...p1L, ...p1R, ...p1L, ...p2, ...p1R);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uvs.push(0.5, 0, 0, 0.5, 1, 0.5, 0, 0.5, 0.5, 1, 1, 0.5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  };
  const palmCrownGeo = makePalmCrownGeo();
  const palmCrownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliageAlbedo,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  const palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, Math.max(1, palmPositions.length));
  const palmCrownInst = new THREE.InstancedMesh(palmCrownGeo, palmCrownMat, Math.max(1, palmPositions.length));
  palmTrunkInst.castShadow = true;
  palmCrownInst.castShadow = true;
  palmPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(idx, dummy.matrix);
    palmCrownInst.setMatrixAt(idx, dummy.matrix);
    instCol.set('#388c2c').lerp(new THREE.Color('#6db832'), p.tint);
    palmCrownInst.setColorAt(idx, instCol);
  });
  palmTrunkInst.instanceMatrix.needsUpdate = true;
  palmCrownInst.instanceMatrix.needsUpdate = true;
  if (palmCrownInst.instanceColor) palmCrownInst.instanceColor.needsUpdate = true;
  palmTrunkInst.computeBoundingSphere();
  palmCrownInst.computeBoundingSphere();
  scene.add(palmTrunkInst, palmCrownInst);

  // Build Instanced Giant Prehistoric Ferns (7-frond grounded arching rosette — sunlit emerald & chartreuse)
  const makeFernRosetteGeo = () => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const fronds = 7;
    for (let f = 0; f < fronds; f++) {
      const ang = (f / fronds) * Math.PI * 2 + (f % 2) * 0.2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = -sa;
      const pz = ca;
      const len = 1.45 + (f % 3) * 0.22;
      const peakH = 0.72 + (f % 2) * 0.25;
      const halfW = 0.24;

      const p0 = [0, 0.02, 0];
      const p1L = [ca * len * 0.45 + px * halfW, peakH, sa * len * 0.45 + pz * halfW];
      const p1R = [ca * len * 0.45 - px * halfW, peakH, sa * len * 0.45 - pz * halfW];
      const p2 = [ca * len, peakH * 0.45, sa * len];

      positions.push(...p0, ...p1L, ...p1R, ...p1L, ...p2, ...p1R);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uvs.push(0.5, 0, 0, 0.5, 1, 0.5, 0, 0.5, 0.5, 1, 1, 0.5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  };

  const fernGeo = makeFernRosetteGeo();
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliageAlbedo,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernPositions.length);
  fernPositions.forEach((f, idx) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(0, f.rot, 0);
    dummy.scale.set(f.scale, f.scale, f.scale);
    dummy.updateMatrix();
    fernInst.setMatrixAt(idx, dummy.matrix);
    instCol.set('#287a2a').lerp(new THREE.Color('#6db334'), f.tint);
    fernInst.setColorAt(idx, instCol);
  });
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  fernInst.computeBoundingSphere();
  scene.add(fernInst);

  // Build Instanced Colorful Tropical Wildflower Clusters (lush green base + vibrant multi-petal blossom heads)
  const makeFlowerBlossomGeo = () => {
    const positions: number[] = [];
    const normals: number[] = [];
    const florets = [
      { ox: 0, oy: 0.52, oz: 0, s: 0.24 },
      { ox: 0.26, oy: 0.42, oz: 0.16, s: 0.19 },
      { ox: -0.24, oy: 0.45, oz: 0.18, s: 0.2 },
      { ox: 0.08, oy: 0.38, oz: -0.26, s: 0.18 },
    ];
    for (const fl of florets) {
      for (let p = 0; p < 5; p++) {
        const a1 = (p / 5) * Math.PI * 2;
        const a2 = ((p + 0.55) / 5) * Math.PI * 2;
        const a3 = ((p - 0.55) / 5) * Math.PI * 2;
        const c = [fl.ox, fl.oy, fl.oz];
        const tip = [fl.ox + Math.cos(a1) * fl.s, fl.oy + fl.s * 0.32, fl.oz + Math.sin(a1) * fl.s];
        const l = [fl.ox + Math.cos(a2) * fl.s * 0.55, fl.oy + fl.s * 0.16, fl.oz + Math.sin(a2) * fl.s * 0.55];
        const r = [fl.ox + Math.cos(a3) * fl.s * 0.55, fl.oy + fl.s * 0.16, fl.oz + Math.sin(a3) * fl.s * 0.55];
        positions.push(...c, ...l, ...tip, ...c, ...tip, ...r);
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.computeVertexNormals();
    return geo;
  };
  const flowerBaseGeo = new THREE.ConeGeometry(0.36, 0.42, 6);
  flowerBaseGeo.translate(0, 0.2, 0);
  const flowerBaseMat = new THREE.MeshStandardMaterial({ color: '#2b7528', roughness: 0.78 });
  const flowerPetalGeo = makeFlowerBlossomGeo();
  const flowerPetalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const wildflowerPalette = [
    new THREE.Color('#f03855'), // Hibiscus Crimson Red
    new THREE.Color('#ff8c1a'), // Bird-of-Paradise Sunset Orange
    new THREE.Color('#e03bb5'), // Tropical Orchid Magenta
    new THREE.Color('#ffd026'), // Sunburst Golden Yellow
    new THREE.Color('#3b9eff'), // Azure Bluebell
    new THREE.Color('#9c59ff'), // Amethyst Iris Violet
  ];
  const flowerBaseInst = new THREE.InstancedMesh(flowerBaseGeo, flowerBaseMat, Math.max(1, flowerPositions.length));
  const flowerPetalInst = new THREE.InstancedMesh(flowerPetalGeo, flowerPetalMat, Math.max(1, flowerPositions.length));
  flowerPositions.forEach((fl, idx) => {
    dummy.position.set(fl.x, fl.y, fl.z);
    dummy.rotation.set(0, fl.rot, 0);
    dummy.scale.setScalar(fl.scale);
    dummy.updateMatrix();
    flowerBaseInst.setMatrixAt(idx, dummy.matrix);
    flowerPetalInst.setMatrixAt(idx, dummy.matrix);
    flowerPetalInst.setColorAt(idx, wildflowerPalette[fl.colorIdx % wildflowerPalette.length]);
  });
  flowerBaseInst.instanceMatrix.needsUpdate = true;
  flowerPetalInst.instanceMatrix.needsUpdate = true;
  if (flowerPetalInst.instanceColor) flowerPetalInst.instanceColor.needsUpdate = true;
  flowerBaseInst.computeBoundingSphere();
  flowerPetalInst.computeBoundingSphere();
  scene.add(flowerBaseInst, flowerPetalInst);

  // Build Instanced Sunlit Tropical Grass Tufts (5-blade crossing clump for lush ground depth)
  const makeGrassTuftGeo = () => {
    const positions: number[] = [];
    const normals: number[] = [];
    const blades = 5;
    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI * 2 + 0.3;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = -sa * 0.08;
      const pz = ca * 0.08;
      const h = 0.45 + (b % 3) * 0.16;
      const lean = 0.24 + (b % 2) * 0.14;
      positions.push(
        ca * 0.1 + px, 0, sa * 0.1 + pz,
        ca * 0.1 - px, 0, sa * 0.1 - pz,
        ca * (0.1 + lean), h, sa * (0.1 + lean),
      );
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.computeVertexNormals();
    return geo;
  };
  const grassGeo = makeGrassTuftGeo();
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74, side: THREE.DoubleSide });
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, Math.max(1, grassPositions.length));
  grassPositions.forEach((gr, idx) => {
    dummy.position.set(gr.x, gr.y, gr.z);
    dummy.rotation.set(0, gr.rot, 0);
    dummy.scale.setScalar(gr.scale);
    dummy.updateMatrix();
    grassInst.setMatrixAt(idx, dummy.matrix);
    instCol.set('#37852c').lerp(new THREE.Color('#7ec23a'), gr.tint);
    grassInst.setColorAt(idx, instCol);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  scene.add(grassInst);

  // Build Floating River & Swamp Water Lilies with Pink/Ivory Lotus Blossoms
  const lilyPadGeo = new THREE.CircleGeometry(0.68, 12, 0.2, Math.PI * 1.85);
  lilyPadGeo.rotateX(-Math.PI / 2);
  const lilyPadMat = new THREE.MeshStandardMaterial({ color: '#2b823c', roughness: 0.52, side: THREE.DoubleSide });
  const lotusGeo = new THREE.ConeGeometry(0.24, 0.22, 6);
  lotusGeo.rotateX(Math.PI);
  lotusGeo.translate(0, 0.12, 0);
  const lotusMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
  const lotusColors = [new THREE.Color('#ff85b3'), new THREE.Color('#fff5e6'), new THREE.Color('#ff6b9e')];
  const lilyPadInst = new THREE.InstancedMesh(lilyPadGeo, lilyPadMat, Math.max(1, lilyPositions.length));
  const lotusInst = new THREE.InstancedMesh(lotusGeo, lotusMat, Math.max(1, lilyPositions.length));
  lilyPositions.forEach((lp, idx) => {
    dummy.position.set(lp.x, BASE_SEA_LEVEL + 0.16, lp.z);
    dummy.rotation.set(0, lp.rot, 0);
    dummy.scale.setScalar(lp.scale);
    dummy.updateMatrix();
    lilyPadInst.setMatrixAt(idx, dummy.matrix);
    lotusInst.setMatrixAt(idx, dummy.matrix);
    lotusInst.setColorAt(idx, lotusColors[lp.colorIdx % lotusColors.length]);
  });
  lilyPadInst.instanceMatrix.needsUpdate = true;
  lotusInst.instanceMatrix.needsUpdate = true;
  if (lotusInst.instanceColor) lotusInst.instanceColor.needsUpdate = true;
  lilyPadInst.computeBoundingSphere();
  lotusInst.computeBoundingSphere();
  scene.add(lilyPadInst, lotusInst);

  // Build Instanced Sculpted Mossy Boulders & Basalt Outcrops
  const rockGeo = new THREE.SphereGeometry(1.0, 10, 8);
  const rp = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rp.count; i++) {
    const vx = rp.getX(i);
    const vy = rp.getY(i);
    const vz = rp.getZ(i);
    const crag = 0.8 + 0.24 * Math.sin(vx * 3.1 + vy * 2.5) * Math.cos(vz * 2.9);
    rp.setXYZ(i, vx * crag, vy * crag * 0.85, vz * crag);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.terrainDetail,
    bumpMap: textures.terrainBump,
    bumpScale: 0.24,
    roughness: 0.9,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  rockPositions.forEach((r, idx) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0.2, r.rot, 0.15);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);
    instCol.set(r.dark ? '#2d2928' : '#585c54').offsetHSL(0, 0, (idx % 5) * 0.02 - 0.04);
    rockInst.setColorAt(idx, instCol);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // Restrained Nocturnal Bioluminescent Swamp Fungi (only softly visible after sunset)
  const biolumGeo = new THREE.ConeGeometry(0.32, 0.22, 8);
  biolumGeo.translate(0, 0.28, 0);
  const biolumMaterial = new THREE.MeshStandardMaterial({
    color: '#346960',
    emissive: '#38c8b4',
    emissiveIntensity: 0.0,
    roughness: 0.4,
  });
  const biolumInst = new THREE.InstancedMesh(biolumGeo, biolumMaterial, Math.max(1, biolumPositions.length));
  biolumPositions.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, idx, 0);
    dummy.scale.setScalar(b.scale);
    dummy.updateMatrix();
    biolumInst.setMatrixAt(idx, dummy.matrix);
  });
  biolumInst.instanceMatrix.needsUpdate = true;
  biolumInst.computeBoundingSphere();
  scene.add(biolumInst);

  // ---------------------------------------------------------------------------
  // 4. HERO COMPOSITE STRUCTURES (WRECKAGE, ABANDONED LABS, CAVE PORTAL, UNDERGROUND)
  // ---------------------------------------------------------------------------
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.metalPanel,
    roughness: 0.48,
    metalness: 0.55,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#2e3432',
    roughness: 0.42,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#253c42',
    roughness: 0.14,
    metalness: 0.35,
    transparent: true,
    opacity: 0.72,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#c45e28',
    roughness: 0.55,
    metalness: 0.2,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: '#1b3b36',
    emissive: '#38a892',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  // 4A. CRASHED EXPEDITION RESEARCH AIRCRAFT at (0, 48)
  const crashX = 0;
  const crashZ = 48;
  const crashY = getTerrainHeight(crashX, crashZ);
  const wreckGroup = new THREE.Group();
  wreckGroup.position.set(crashX, crashY, crashZ);
  wreckGroup.rotation.set(0.1, 0.52, -0.14);

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.92, 9.2, 12), metalMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 1.25;
  fuselage.castShadow = true;
  wreckGroup.add(fuselage);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.14, 12, 10), metalMat);
  nose.scale.set(1, 0.95, 1.45);
  nose.position.set(0, 1.22, 4.6);
  wreckGroup.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.68, 1.9), glassMat);
  cockpit.position.set(0, 1.88, 3.2);
  cockpit.rotation.x = 0.2;
  wreckGroup.add(cockpit);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.17, 1.15, 1.1, 12), stripeMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, 1.25, 1.4);
  wreckGroup.add(stripe);

  // Port & tilted broken starboard wings
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 1.95), metalMat);
  wingL.position.set(-3.6, 1.35, 0.8);
  wingL.rotation.z = 0.08;
  wingL.castShadow = true;
  wreckGroup.add(wingL);

  const wingR = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.95), metalMat);
  wingR.position.set(3.4, 0.82, 0.2);
  wingR.rotation.set(0.18, -0.22, -0.26);
  wingR.castShadow = true;
  wreckGroup.add(wingR);

  // Engine pods & tail fin
  const engL = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.42, 1.6, 10), darkMetalMat);
  engL.rotation.x = Math.PI / 2;
  engL.position.set(-2.6, 1.05, 1.35);
  wreckGroup.add(engL);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 1.65), stripeMat);
  tailFin.position.set(0, 2.45, -3.8);
  tailFin.rotation.x = -0.24;
  wreckGroup.add(tailFin);

  // Emergency amber radio beacon on fuselage roof
  const beaconMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#ff9632', emissive: '#ff7a18', emissiveIntensity: 1.6 }),
  );
  beaconMesh.position.set(0, 2.52, 0.5);
  wreckGroup.add(beaconMesh);

  const aircraftBeaconLight = new THREE.PointLight('#ff8c2e', 3.5, 18, 2);
  aircraftBeaconLight.position.set(0, 2.8, 0.5);
  wreckGroup.add(aircraftBeaconLight);

  // Scattered expedition crate right beside the fuselage
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 0.85), stripeMat);
  crate.position.set(2.5, 0.36, 3.8);
  crate.rotation.y = 0.4;
  crate.castShadow = true;
  wreckGroup.add(crate);

  scene.add(wreckGroup);
  colliders.push({ x: crashX, z: crashZ, radius: 3.4 });
  interactables.push({
    id: 'int_wreckage',
    kind: 'wreckage',
    label: 'Inspect Flight 09 Black-Box & Emergency Supplies',
    sublabel: 'Expedition Telemetry · Salvage Alloy',
    x: crashX + 2.4,
    y: crashY + 1.0,
    z: crashZ + 3.2,
    radius: 5.5,
    logId: 'log_wreckage',
  });

  // Separate flying research plane for the Opening Cinematic (hidden during gameplay)
  const cinematicPlane = wreckGroup.clone();
  cinematicPlane.scale.setScalar(0.8);
  cinematicPlane.visible = false;
  scene.add(cinematicPlane);

  // 4B. ABANDONED RESEARCH STATIONS (Composite 10-part prefab field labs)
  const buildResearchStation = (x: number, z: number, rotY: number, id: string, title: string, logId: string) => {
    const y = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    // Elevated steel foundation deck & corner stilts
    const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 5.2), darkMetalMat);
    deck.position.y = 0.85;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    for (const [sx, sz] of [
      [-3.1, -2.1],
      [3.1, -2.1],
      [-3.1, 2.1],
      [3.1, 2.1],
    ]) {
      const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.8, 8), darkMetalMat);
      stilt.position.set(sx, 0.1, sz);
      g.add(stilt);
    }

    // Main modular research hull
    const hull = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.1, 4.4), metalMat);
    hull.position.y = 2.55;
    hull.castShadow = true;
    hull.receiveShadow = true;
    g.add(hull);

    // Roof solar array & comms dish
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 4.8), darkMetalMat);
    roofCap.position.y = 4.18;
    g.add(roofCap);

    const solar = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.1, 2.0),
      new THREE.MeshStandardMaterial({ color: '#1b3146', roughness: 0.2, metalness: 0.65 }),
    );
    solar.position.set(-1.3, 4.75, 0);
    solar.rotation.x = 0.28;
    g.add(solar);

    const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.2, 8), darkMetalMat);
    dishMast.position.set(2.1, 5.2, -0.8);
    g.add(dishMast);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.4, 12, 1, true), metalMat);
    dish.position.set(2.1, 6.2, -0.6);
    dish.rotation.x = 1.15;
    g.add(dish);

    // Observation panoramic window
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 0.14), glassMat);
    win.position.set(-0.6, 2.7, 2.22);
    g.add(win);

    // Illuminated outdoor field terminal kiosk at front steps
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.65, 0.72), darkMetalMat);
    kiosk.position.set(2.3, 1.75, 2.45);
    g.add(kiosk);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.56), screenMat);
    screen.position.set(2.3, 2.1, 2.83);
    g.add(screen);

    // Steps leading onto deck
    const steps = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 1.1), darkMetalMat);
    steps.position.set(2.3, 0.4, 3.0);
    g.add(steps);

    scene.add(g);
    colliders.push({ x, z, radius: 4.1 });

    // Compute world position of kiosk front for interaction
    const ix = x + Math.sin(rotY) * 3.4 + Math.cos(rotY) * 2.2;
    const iz = z + Math.cos(rotY) * 3.4 - Math.sin(rotY) * 2.2;
    interactables.push({
      id,
      kind: 'terminal',
      label: `Access ${title} Terminal`,
      sublabel: 'Abandoned Research Archive',
      x: ix,
      y: y + 1.5,
      z: iz,
      radius: 4.5,
      logId,
    });
  };

  buildResearchStation(16, -16, -0.45, 'int_station_alpha', 'Bio-Station Alpha', 'log_station_alpha');
  buildResearchStation(-78, 22, 0.85, 'int_swamp_post', 'Mire Observation Outpost', 'log_swamp_post');
  buildResearchStation(84, -62, -1.9, 'int_volcano_rig', 'Geothermal Monitoring Rig', 'log_volcano_rig');

  // 4C. FRAMED BASALT CAVERN ENTRANCE at (56, 20)
  const caveEntX = 56;
  const caveEntZ = 20;
  const caveEntY = getTerrainHeight(caveEntX, caveEntZ);
  const cavePortal = new THREE.Group();
  cavePortal.position.set(caveEntX, caveEntY, caveEntZ);
  cavePortal.rotation.y = -0.8;

  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#2d2b2b',
    bumpMap: textures.terrainBump,
    bumpScale: 0.25,
    roughness: 0.92,
  });
  // Solid rock archway jambs on both sides + lintel + dark interior recess
  const leftPillar = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 1), basaltMat);
  leftPillar.scale.set(1.0, 1.85, 1.2);
  leftPillar.position.set(-2.9, 2.2, 0);
  cavePortal.add(leftPillar);
  const rightPillar = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 1), basaltMat);
  rightPillar.scale.set(1.0, 1.85, 1.2);
  rightPillar.position.set(2.9, 2.2, 0);
  cavePortal.add(rightPillar);
  const archTop = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 1), basaltMat);
  archTop.scale.set(1.45, 0.85, 1.25);
  archTop.position.set(0, 5.2, -0.2);
  cavePortal.add(archTop);
  const recess = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 5.2),
    new THREE.MeshBasicMaterial({ color: '#050808' }),
  );
  recess.position.set(0, 2.4, -0.7);
  cavePortal.add(recess);
  // Expedition floodlight pole marking the cave descent
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), darkMetalMat);
  lanternPost.position.set(-2.2, 1.1, 2.1);
  cavePortal.add(lanternPost);
  const lanternBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#ffe09e', emissive: '#ffba52', emissiveIntensity: 1.5 }),
  );
  lanternBulb.position.set(-2.2, 2.25, 2.1);
  cavePortal.add(lanternBulb);

  scene.add(cavePortal);
  interactables.push({
    id: 'int_cave_enter',
    kind: 'cave_entrance',
    label: 'Descend into Subterranean Caverns',
    sublabel: 'Underground World · Flashlight Recommended',
    x: caveEntX,
    y: caveEntY + 1.5,
    z: caveEntZ,
    radius: 5.5,
  });

  // 4D. THE HIDDEN UNDERGROUND WORLD CAVERN at (CAVE_ORIGIN_X, CAVE_ORIGIN_Z)
  const caveGroup = new THREE.Group();
  caveGroup.position.set(CAVE_ORIGIN_X, 0, CAVE_ORIGIN_Z);

  // Cave floor mesh matching getCaveFloorHeight
  const cFloorGeo = new THREE.PlaneGeometry(CAVE_RADIUS * 2.1, CAVE_RADIUS * 2.1, 44, 44);
  cFloorGeo.rotateX(-Math.PI / 2);
  const cfPos = cFloorGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cfPos.count; i++) {
    cfPos.setY(i, getCaveFloorHeight(cfPos.getX(i), cfPos.getZ(i)));
  }
  cFloorGeo.computeVertexNormals();
  const caveFloorMat = new THREE.MeshStandardMaterial({
    color: '#343638',
    bumpMap: textures.terrainBump,
    bumpScale: 0.22,
    roughness: 0.88,
  });
  const caveFloor = new THREE.Mesh(cFloorGeo, caveFloorMat);
  caveFloor.receiveShadow = true;
  caveGroup.add(caveFloor);

  // Enclosed vaulted cavern dome
  const domeGeo = new THREE.SphereGeometry(CAVE_RADIUS, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const domeMat = new THREE.MeshStandardMaterial({
    color: '#222629',
    bumpMap: textures.terrainBump,
    bumpScale: 0.3,
    roughness: 0.94,
    side: THREE.BackSide,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.y = -2;
  caveGroup.add(dome);

  // Luminous subterranean stream running across cavern floor
  const cWater = new THREE.Mesh(
    new THREE.PlaneGeometry(CAVE_RADIUS * 1.9, CAVE_RADIUS * 1.9),
    new THREE.MeshStandardMaterial({
      color: '#194d54',
      emissive: '#0c2e33',
      emissiveIntensity: 0.5,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.85,
    }),
  );
  cWater.rotation.x = -Math.PI / 2;
  cWater.position.y = -0.15;
  caveGroup.add(cWater);

  // Stalactites, stalagmites & restrained mineral crystals
  const stalGeo = new THREE.ConeGeometry(0.95, 5.5, 7);
  for (let i = 0; i < 34; i++) {
    const ang = (i / 34) * Math.PI * 2 + (i % 3) * 0.2;
    const rad = 8 + (i % 5) * 5.2;
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    const stalactite = new THREE.Mesh(stalGeo, basaltMat);
    stalactite.rotation.x = Math.PI;
    stalactite.position.set(sx, 14.5 - rad * 0.15, sz);
    stalactite.scale.setScalar(0.65 + (i % 4) * 0.25);
    caveGroup.add(stalactite);

    if (i % 2 === 0 && rad > 14) {
      const stalagmite = new THREE.Mesh(stalGeo, basaltMat);
      stalagmite.position.set(sx, getCaveFloorHeight(sx, sz) + 1.5, sz);
      stalagmite.scale.setScalar(0.55 + (i % 3) * 0.22);
      caveGroup.add(stalagmite);
    }
  }

  // Giant Ancient Prehistoric Fossil Deposit (Ribcage & Spine) in Cavern
  const fossilMat = new THREE.MeshStandardMaterial({ color: '#c4ba9f', roughness: 0.72 });
  const fossilGroup = new THREE.Group();
  fossilGroup.position.set(10, getCaveFloorHeight(10, -4), -4);
  for (let r = 0; r < 7; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(2.1 - r * 0.12, 0.13, 6, 14, Math.PI * 0.85), fossilMat);
    rib.position.set(0, 0.2, r * 0.85 - 2.6);
    rib.rotation.z = 0.2;
    fossilGroup.add(rib);
  }
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 6.2, 8), fossilMat);
  spine.rotation.x = Math.PI / 2;
  spine.position.set(-0.2, 0.35, 0);
  fossilGroup.add(spine);
  caveGroup.add(fossilGroup);

  // Restricted Vault B Research Console inside Cavern
  const vaultConsole = new THREE.Group();
  vaultConsole.position.set(0, getCaveFloorHeight(0, -18), -18);
  vaultConsole.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 1.2), darkMetalMat));
  const vScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.0), screenMat);
  vScreen.position.set(0, 0.3, 0.62);
  vaultConsole.add(vScreen);
  caveGroup.add(vaultConsole);

  // Cave interior ambient & strategic exploration lights (capped to 3 PointLights!)
  const vaultLight = new THREE.PointLight('#4cc7b2', 6.5, 28, 1.6);
  vaultLight.position.set(0, 3.8, -16);
  caveGroup.add(vaultLight);
  const fossilLight = new THREE.PointLight('#d8a868', 4.5, 22, 1.8);
  fossilLight.position.set(9, 4.2, -3);
  caveGroup.add(fossilLight);
  const exitLight = new THREE.PointLight('#a8c4c8', 5.0, 22, 1.6);
  exitLight.position.set(0, 4.5, 22);
  caveGroup.add(exitLight);

  scene.add(caveGroup);

  // Cave interactables
  interactables.push(
    {
      id: 'int_vault_b',
      kind: 'terminal',
      label: 'Decrypt Restricted Vault B Mainframe',
      sublabel: 'Central Island Mystery Archive',
      x: CAVE_ORIGIN_X,
      y: getCaveFloorHeight(0, -18) + 1.5,
      z: CAVE_ORIGIN_Z - 16.5,
      radius: 5.0,
      logId: 'log_vault_b',
      caveOnly: true,
    },
    {
      id: 'int_cave_fossil',
      kind: 'fossil',
      label: 'Study Subterranean Megafauna Fossil',
      sublabel: 'Prehistoric Skeletal Deposit',
      x: CAVE_ORIGIN_X + 10,
      y: getCaveFloorHeight(10, -4) + 1.2,
      z: CAVE_ORIGIN_Z - 4,
      radius: 4.8,
      caveOnly: true,
    },
    {
      id: 'int_cave_exit',
      kind: 'cave_exit',
      label: 'Ascend to Jungle Surface',
      sublabel: 'Exit Subterranean Caverns',
      x: CAVE_ORIGIN_X,
      y: getCaveFloorHeight(0, 22) + 1.2,
      z: CAVE_ORIGIN_Z + 22,
      radius: 5.5,
      caveOnly: true,
    },
  );

  // ---------------------------------------------------------------------------
  // 5. GATHERABLE RESOURCES, FOSSILS & WATER SOURCES ACROSS THE ISLAND
  // ---------------------------------------------------------------------------
  const addResourceNode = (
    id: string,
    kind: WorldInteractable['kind'],
    label: string,
    sublabel: string,
    x: number,
    z: number,
    colorHex: string,
  ) => {
    const y = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    if (kind === 'plant_edible') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.65, 6), new THREE.MeshStandardMaterial({ color: '#455c2b', roughness: 0.85 }));
      stem.position.y = 0.32;
      g.add(stem);
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 }));
      fruit.position.y = 0.72;
      g.add(fruit);
    } else if (kind === 'plant_fiber') {
      const clump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.88 }));
      clump.scale.set(1.2, 0.85, 1.2);
      clump.position.y = 0.35;
      g.add(clump);
    } else if (kind === 'fossil') {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 1.1), new THREE.MeshStandardMaterial({ color: '#6b655a', roughness: 0.9 }));
      slab.position.y = 0.16;
      g.add(slab);
      const bone = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.08, 6, 12), fossilMat);
      bone.rotation.x = Math.PI / 2;
      bone.position.y = 0.34;
      g.add(bone);
    }
    scene.add(g);

    interactables.push({ id, kind, label, sublabel, x, y: y + 0.6, z, radius: 4.2 });
  };

  // Curated resource nodes along natural exploration routes
  addResourceNode('res_fruit_1', 'plant_edible', 'Harvest Jungle Cycad Fruit', 'Edible Plant (+Hunger)', -7, 42, '#c7722c');
  addResourceNode('res_fruit_2', 'plant_edible', 'Harvest Jungle Cycad Fruit', 'Edible Plant (+Hunger)', 14, 24, '#c7722c');
  addResourceNode('res_fruit_3', 'plant_edible', 'Harvest Jungle Cycad Fruit', 'Edible Plant (+Hunger)', -18, -4, '#c7722c');
  addResourceNode('res_fiber_1', 'plant_fiber', 'Gather Reinforced Vine Fiber', 'Crafting Resource', 9, 41, '#4b6b36');
  addResourceNode('res_fiber_2', 'plant_fiber', 'Gather Reinforced Vine Fiber', 'Crafting Resource', -15, 29, '#4b6b36');
  addResourceNode('res_fiber_3', 'plant_fiber', 'Gather Reinforced Vine Fiber', 'Crafting Resource', 32, 14, '#4b6b36');
  addResourceNode('res_fiber_4', 'plant_fiber', 'Gather Reinforced Vine Fiber', 'Crafting Resource', -58, 28, '#4b6b36');
  addResourceNode('res_fossil_1', 'fossil', 'Examine Exposed Ammonite Fossil', 'Geological Evidence', 28, -4, '#c4ba9f');
  addResourceNode('res_fossil_2', 'fossil', 'Extract Volcanic Basalt Mineral', 'Mineral & Crafting Resource', 68, -44, '#5a4d46');
  addResourceNode('res_fossil_3', 'fossil', 'Examine Highland Theropod Fossil', 'Geological Evidence', -58, -58, '#c4ba9f');

  // Clean river water collection points
  const riverSpots: [number, number][] = [
    [-6, 18],
    [-2, -10],
    [-16, -42],
  ];
  riverSpots.forEach(([rx, rz], idx) => {
    interactables.push({
      id: `water_${idx}`,
      kind: 'water_source',
      label: 'Drink & Refill from Clean River Stream',
      sublabel: 'Restores +40 Hydration',
      x: rx,
      y: BASE_SEA_LEVEL + 0.4,
      z: rz,
      radius: 5.5,
    });
  });

  // ---------------------------------------------------------------------------
  // 6. FLUFFY SUNLIT CLOUDS, RAIN, FIREFLIES, COLORFUL BUTTERFLIES & TROPICAL BIRDS
  // ---------------------------------------------------------------------------
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#cce8ff',
    emissiveIntensity: 0.16,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.78,
  });
  const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 24; i++) {
    const cg = new THREE.Group();
    const ang = (i / 24) * Math.PI * 2;
    const rad = 58 + (i % 4) * 58;
    cg.position.set(Math.cos(ang) * rad, 84 + (i % 3) * 14, Math.sin(ang) * rad);
    for (let p = 0; p < 5; p++) {
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      puff.scale.set(14 + (p % 3) * 6, 4.2 + (p === 2 ? 2.8 : 0), 10 + (p % 2) * 5);
      puff.position.set((p - 2) * 8.5, (p === 2 ? 2.4 : (p % 2) * 1.4), (p % 2 === 0 ? 1 : -1) * 3.5);
      cg.add(puff);
    }
    cloudsGroup.add(cg);
  }
  scene.add(cloudsGroup);

  // Pooled Rain Particles
  const rainCount = isSoftwareGl ? 450 : 950;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (rand() - 0.5) * 65;
    rainPos[i * 3 + 1] = rand() * 34;
    rainPos[i * 3 + 2] = (rand() - 0.5) * 65;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    color: '#b8ced6',
    size: 0.16,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.frustumCulled = false;
  scene.add(rainPoints);

  // Nocturnal Fireflies
  const fireflyCount = 110;
  const ffPos = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 10 + rand() * 110;
    const fx = Math.cos(a) * r;
    const fz = Math.sin(a) * r;
    ffPos[i * 3] = fx;
    ffPos[i * 3 + 1] = Math.max(1.2, getTerrainHeight(fx, fz) + 1.0 + rand() * 3.5);
    ffPos[i * 3 + 2] = fz;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({
    color: '#d9f285',
    map: textures.softParticle,
    size: 0.34,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const firefliesPoints = new THREE.Points(ffGeo, ffMat);
  scene.add(firefliesPoints);

  // Diurnal Colorful Tropical Butterflies (sculpted wing sprite — Morpho Blue, Monarch Orange, Swallowtail Gold, Orchid Pink)
  const butterflyCount = 120;
  const bfPos = new Float32Array(butterflyCount * 3);
  const bfCols = new Float32Array(butterflyCount * 3);
  const bfPalette = [
    new THREE.Color('#2eb8ff'),
    new THREE.Color('#ff8c1a'),
    new THREE.Color('#ffe033'),
    new THREE.Color('#ff5cb8'),
    new THREE.Color('#47e6a8'),
  ];
  for (let i = 0; i < butterflyCount; i++) {
    const bx = i < 45 ? -22 + rand() * 44 : Math.cos(rand() * Math.PI * 2) * (10 + rand() * 95);
    const bz = i < 45 ? -8 + rand() * 70 : Math.sin(rand() * Math.PI * 2) * (10 + rand() * 95);
    bfPos[i * 3] = bx;
    bfPos[i * 3 + 1] = Math.max(1.2, getTerrainHeight(bx, bz) + 0.75 + rand() * 2.2);
    bfPos[i * 3 + 2] = bz;
    const c = bfPalette[i % bfPalette.length];
    bfCols[i * 3] = c.r;
    bfCols[i * 3 + 1] = c.g;
    bfCols[i * 3 + 2] = c.b;
  }
  const bfGeo = new THREE.BufferGeometry();
  bfGeo.setAttribute('position', new THREE.BufferAttribute(bfPos, 3));
  bfGeo.setAttribute('color', new THREE.BufferAttribute(bfCols, 3));
  const bfMat = new THREE.PointsMaterial({
    size: 0.42,
    map: textures.butterflySprite,
    alphaTest: 0.18,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const butterfliesPoints = new THREE.Points(bfGeo, bfMat);
  scene.add(butterfliesPoints);

  // Colorful Tropical Canopy Birds (scarlet, turquoise, and golden macaws wheeling in the sky + startled Giant flock)
  const birdColors = ['#e8382e', '#1fa6d9', '#f5b81d', '#33c46b'];
  const birdGeo = new THREE.ConeGeometry(0.32, 0.82, 3);
  birdGeo.rotateX(Math.PI / 2);

  const soaringBirdsGroup = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const bMat = new THREE.MeshStandardMaterial({
      color: birdColors[i % birdColors.length],
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const b = new THREE.Mesh(birdGeo, bMat);
    const ang = (i / 16) * Math.PI * 2;
    const rad = 18 + (i % 4) * 14;
    b.position.set(Math.cos(ang) * rad, 19 + (i % 5) * 3.5, Math.sin(ang) * rad);
    b.rotation.y = -ang;
    soaringBirdsGroup.add(b);
  }
  scene.add(soaringBirdsGroup);

  const birdFlockGroup = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const bMat = new THREE.MeshBasicMaterial({ color: birdColors[i % birdColors.length], side: THREE.DoubleSide });
    const b = new THREE.Mesh(birdGeo, bMat);
    b.position.set((rand() - 0.5) * 14, (rand() - 0.5) * 4, (rand() - 0.5) * 14);
    birdFlockGroup.add(b);
  }
  birdFlockGroup.visible = false;
  scene.add(birdFlockGroup);

  // Dynamic Deployable Research Camps container
  const dynamicCampsGroup = new THREE.Group();
  scene.add(dynamicCampsGroup);

  const addCampVisual = (x: number, y: number, z: number): THREE.Group => {
    const camp = new THREE.Group();
    camp.position.set(x, y, z);

    const tentMat = new THREE.MeshStandardMaterial({ color: '#c4863b', roughness: 0.82 });
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.3, 4), tentMat);
    tent.rotation.y = Math.PI / 4;
    tent.position.y = 1.15;
    tent.castShadow = true;
    camp.add(tent);

    const table = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.7), darkMetalMat);
    table.position.set(2.2, 0.4, 0.5);
    camp.add(table);

    const campfireLogs = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.55, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 0.95 }),
    );
    campfireLogs.position.set(-1.6, 0.14, 1.8);
    camp.add(campfireLogs);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.65, 6),
      new THREE.MeshStandardMaterial({ color: '#ffae42', emissive: '#ff6e1a', emissiveIntensity: 1.8 }),
    );
    flame.position.set(-1.6, 0.52, 1.8);
    camp.add(flame);

    const lanternLight = new THREE.PointLight('#ff9e4a', 5.0, 18, 1.8);
    lanternLight.position.set(-1.6, 1.4, 1.8);
    camp.add(lanternLight);

    dynamicCampsGroup.add(camp);
    return camp;
  };

  let birdFlightTime = 0;

  const updateEnvironmentVisuals: BuiltWorld['updateEnvironmentVisuals'] = ({
    dt,
    elapsed,
    isRaining,
    isStorm,
    nightFactor,
    waterLevelOffset,
    playerX,
    playerY,
    playerZ,
    giantFlush,
  }) => {
    // Animate water surface level & ripple drift
    waterMesh.position.y = BASE_SEA_LEVEL + 0.12 + waterLevelOffset;
    textures.waterNormal.offset.set(elapsed * 0.018, elapsed * 0.012);

    // Wet surface darkening & sheen after/during rainfall
    const targetRoughness = isStorm ? 0.52 : isRaining ? 0.62 : 0.9;
    terrainMat.roughness += (targetRoughness - terrainMat.roughness) * Math.min(1, dt * 0.8);

    // Drift sunlit cumulus clouds gently across the blue sky
    cloudsGroup.rotation.y += dt * (isStorm ? 0.014 : 0.004);
    cloudMat.color.setHex(isStorm ? 0x5c6d78 : nightFactor > 0.5 ? 0x2a3b4d : 0xffffff);
    cloudMat.emissiveIntensity = isStorm || nightFactor > 0.5 ? 0.02 : 0.18;

    // Gentle diurnal fluttering butterflies & circling colorful tropical macaws
    const dayVisibility = (1 - nightFactor) * (isRaining || isStorm ? 0.12 : 1.0);
    bfMat.opacity = dayVisibility * 0.92;
    butterfliesPoints.visible = bfMat.opacity > 0.05;
    if (butterfliesPoints.visible) {
      butterfliesPoints.position.set(
        Math.sin(elapsed * 0.65) * 0.85,
        Math.sin(elapsed * 2.1) * 0.35,
        Math.cos(elapsed * 0.55) * 0.85,
      );
    }
    soaringBirdsGroup.visible = dayVisibility > 0.2;
    if (soaringBirdsGroup.visible) {
      soaringBirdsGroup.rotation.y += dt * 0.14;
      soaringBirdsGroup.position.y = Math.sin(elapsed * 0.7) * 1.4;
    }

    // Subtle night bioluminescence (restrained glow only at night!)
    biolumMaterial.emissiveIntensity = nightFactor * 0.72;

    // Blinking wreckage emergency beacon
    aircraftBeaconLight.intensity = Math.sin(elapsed * 3.8) > 0.25 ? 4.2 : 0.5;

    // Rain particle drop centered around player
    const targetRainOpacity = isStorm ? 0.62 : isRaining ? 0.42 : 0.0;
    rainMat.opacity += (targetRainOpacity - rainMat.opacity) * Math.min(1, dt * 2.5);
    if (rainMat.opacity > 0.02) {
      rainPoints.visible = true;
      rainPoints.position.set(playerX, playerY, playerZ);
      const arr = rainGeo.attributes.position as THREE.BufferAttribute;
      const fallSpeed = isStorm ? 26 : 18;
      for (let i = 0; i < rainCount; i++) {
        let ry = arr.getY(i) - fallSpeed * dt;
        if (ry < -4) ry = 28;
        arr.setY(i, ry);
      }
      arr.needsUpdate = true;
    } else {
      rainPoints.visible = false;
    }

    // Fireflies fade in at dusk/night
    ffMat.opacity = nightFactor * (isStorm ? 0.1 : 0.78);
    firefliesPoints.visible = ffMat.opacity > 0.03;
    if (firefliesPoints.visible) {
      firefliesPoints.position.y = Math.sin(elapsed * 1.1) * 0.45;
    }

    // Startled canopy bird flock triggered by Unseen Giant
    if (giantFlush.active) {
      if (!birdFlockGroup.visible) {
        birdFlockGroup.visible = true;
        birdFlightTime = 0;
        birdFlockGroup.position.set(giantFlush.x, getTerrainHeight(giantFlush.x, giantFlush.z) + 12, giantFlush.z);
      }
      birdFlightTime += dt;
      birdFlockGroup.position.y += dt * 4.5;
      birdFlockGroup.position.x += dt * 7.0;
      birdFlockGroup.rotation.y = elapsed * 0.4;
      if (birdFlightTime > 8) {
        birdFlockGroup.visible = false;
      }
    }
  };

  return {
    terrainMesh,
    terrainMat,
    waterMesh,
    waterMat,
    cloudsGroup,
    rainPoints,
    firefliesPoints,
    birdFlockGroup,
    biolumMaterial,
    aircraftBeaconLight,
    cinematicPlane,
    waterfallMesh,
    colliders,
    interactables,
    dynamicCampsGroup,
    addCampVisual,
    updateEnvironmentVisuals,
  };
}
