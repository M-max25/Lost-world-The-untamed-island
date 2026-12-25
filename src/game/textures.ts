import * as THREE from 'three';

export interface ProceduralTexturePack {
  terrainBump: THREE.CanvasTexture;
  terrainDetail: THREE.CanvasTexture;
  barkAlbedo: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  foliageAlbedo: THREE.CanvasTexture;
  foliageBump: THREE.CanvasTexture;
  dinoSkinAlbedo: THREE.CanvasTexture;
  dinoSkinBump: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  footprintThreeToed: THREE.CanvasTexture;
  footprintSauropod: THREE.CanvasTexture;
  metalPanel: THREE.CanvasTexture;
  butterflySprite: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function setupTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTexturePack {
  // 1. High-resolution 512x512 lush organic terrain grass/moss/soil micro-detail & bump maps
  const [tbCanvas, tbCtx] = makeCanvas(512);
  const [tdCanvas, tdCtx] = makeCanvas(512);
  tbCtx.fillStyle = '#808080';
  tbCtx.fillRect(0, 0, 512, 512);
  tdCtx.fillStyle = '#e6eae0';
  tdCtx.fillRect(0, 0, 512, 512);

  // Soft sunlit dappled clover, moss, and rich humus patches
  for (let i = 0; i < 480; i++) {
    const x = (i * 137.5) % 512;
    const y = (i * 293.3) % 512;
    const r = 9 + (i % 24);
    const shade = 205 + ((i * 23) % 48);
    tdCtx.fillStyle = `rgba(${shade - 6}, ${Math.min(255, shade + 10)}, ${shade - 12}, 0.28)`;
    tdCtx.beginPath();
    tdCtx.arc(x, y, r, 0, Math.PI * 2);
    tdCtx.fill();

    const bv = 86 + ((i * 31) % 90);
    tbCtx.fillStyle = `rgba(${bv},${bv},${bv},0.4)`;
    tbCtx.beginPath();
    tbCtx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    tbCtx.fill();
  }
  // Crisp grass blade strokes & natural pebble grit
  for (let i = 0; i < 8200; i++) {
    const x = (i * 97 + Math.floor(i / 512) * 31) % 512;
    const y = (i * 193 + (i % 19) * 7) % 512;
    const v = 175 + ((i * 17) % 78);
    tdCtx.fillStyle = `rgba(${v - 10}, ${Math.min(255, v + 12)}, ${v - 18}, 0.45)`;
    tdCtx.fillRect(x, y, 2, 4 + (i % 5));
    const bv = 48 + ((i * 29) % 160);
    tbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    tbCtx.fillRect(x, y, 2, 2 + (i % 3));
  }
  const terrainBump = setupTexture(tbCanvas, false, 38, 38, maxAniso);
  const terrainDetail = setupTexture(tdCanvas, true, 38, 38, maxAniso);

  // 2. Detailed Tropical Tree Bark (deep vertical furrows, warm sunlit ridges + emerald moss patches)
  const [baCanvas, baCtx] = makeCanvas(256);
  const [bbCanvas, bbCtx] = makeCanvas(256);
  baCtx.fillStyle = '#574331';
  baCtx.fillRect(0, 0, 256, 256);
  bbCtx.fillStyle = '#6c6c6c';
  bbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 280; i++) {
    const x = (i * 17) % 256;
    const y = (i * 43) % 256;
    const w = 2 + (i % 6);
    const h = 36 + (i % 92);
    const dark = i % 2 === 0;
    baCtx.fillStyle = dark ? '#34261a' : '#6e5640';
    baCtx.fillRect(x, y, w, h);
    bbCtx.fillStyle = dark ? '#242424' : '#d2d2d2';
    bbCtx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 95; i++) {
    const x = (i * 53) % 256;
    const y = (i * 89) % 256;
    baCtx.fillStyle = 'rgba(64, 128, 52, 0.42)';
    baCtx.beginPath();
    baCtx.ellipse(x, y, 7 + (i % 9), 11 + (i % 15), 0, 0, Math.PI * 2);
    baCtx.fill();
  }
  const barkAlbedo = setupTexture(baCanvas, true, 2, 4, maxAniso);
  const barkBump = setupTexture(bbCanvas, false, 2, 4, maxAniso);

  // 3. Luminous Dappled Leaf Canopy Albedo & Crisp Bump Map (neutral-bright so rich vertex/instance tints shine!)
  const [faCanvas, faCtx] = makeCanvas(256);
  const [fbCanvas, fbCtx] = makeCanvas(256);
  faCtx.fillStyle = '#d4e0ce';
  faCtx.fillRect(0, 0, 256, 256);
  fbCtx.fillStyle = '#505050';
  fbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1150; i++) {
    const x = (i * 71) % 256;
    const y = (i * 113) % 256;
    const ang = ((i * 29) % 360) * (Math.PI / 180);
    const rx = 5 + (i % 9);
    const ry = 2.4 + (i % 4);
    const tone = 155 + ((i * 19) % 98);
    faCtx.save();
    faCtx.translate(x, y);
    faCtx.rotate(ang);
    faCtx.fillStyle = `rgb(${Math.round(tone * 0.94)}, ${Math.min(255, Math.round(tone * 1.04))}, ${Math.round(tone * 0.9)})`;
    faCtx.beginPath();
    faCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    faCtx.fill();
    // Subtle central leaf vein highlight
    faCtx.strokeStyle = `rgba(255,255,240,0.22)`;
    faCtx.lineWidth = 0.8;
    faCtx.beginPath();
    faCtx.moveTo(-rx * 0.7, 0);
    faCtx.lineTo(rx * 0.7, 0);
    faCtx.stroke();
    faCtx.restore();

    fbCtx.save();
    fbCtx.translate(x, y);
    fbCtx.rotate(ang);
    const bv = 55 + ((i * 37) % 185);
    fbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    fbCtx.beginPath();
    fbCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    fbCtx.fill();
    fbCtx.restore();
  }
  const foliageAlbedo = setupTexture(faCanvas, true, 3, 3, maxAniso);
  const foliageBump = setupTexture(fbCanvas, false, 3, 3, maxAniso);

  // 4. Photorealistic Dinosaur Organic Pattern Albedo (stripes, spots, dermal scales) & High-Relief Bump
  const [daCanvas, daCtx] = makeCanvas(512);
  const [dsCanvas, dsCtx] = makeCanvas(512);
  daCtx.fillStyle = '#e8e6e0';
  daCtx.fillRect(0, 0, 512, 512);
  dsCtx.fillStyle = '#747474';
  dsCtx.fillRect(0, 0, 512, 512);

  // Organic tiger/monitor-lizard dorsal banding & natural countershading mottling
  for (let b = 0; b < 14; b++) {
    const bx = (b * 41) % 512;
    const gradBand = daCtx.createLinearGradient(bx - 16, 0, bx + 16, 0);
    gradBand.addColorStop(0, 'rgba(68, 62, 58, 0.0)');
    gradBand.addColorStop(0.5, 'rgba(68, 62, 58, 0.34)');
    gradBand.addColorStop(1, 'rgba(68, 62, 58, 0.0)');
    daCtx.fillStyle = gradBand;
    daCtx.beginPath();
    daCtx.ellipse(bx, 256 + Math.sin(b * 1.3) * 90, 14 + (b % 9), 185, 0.14 * Math.cos(b), 0, Math.PI * 2);
    daCtx.fill();
  }
  // Natural rosette / dappled scales across hide
  for (let s = 0; s < 260; s++) {
    const sx = (s * 83) % 512;
    const sy = (s * 149) % 512;
    const sr = 4 + (s % 10);
    const bright = s % 3 === 0;
    daCtx.fillStyle = bright ? 'rgba(255, 250, 235, 0.24)' : 'rgba(55, 48, 42, 0.22)';
    daCtx.beginPath();
    daCtx.ellipse(sx, sy, sr, sr * 0.72, (s % 7) * 0.4, 0, Math.PI * 2);
    daCtx.fill();
  }
  // Fine dermal pebble scales in both albedo micro-contrast and bump height
  for (let row = 0; row < 48; row++) {
    for (let col = 0; col < 48; col++) {
      const cx = col * 10.6 + (row % 2 === 0 ? 0 : 5.3);
      const cy = row * 10.6;
      const shade = 132 + ((row * 17 + col * 31) % 88);
      dsCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      dsCtx.beginPath();
      dsCtx.arc(cx, cy, 3.8, 0, Math.PI * 2);
      dsCtx.fill();
      dsCtx.strokeStyle = 'rgba(28,28,28,0.55)';
      dsCtx.lineWidth = 1.1;
      dsCtx.stroke();

      daCtx.strokeStyle = 'rgba(40,36,32,0.12)';
      daCtx.lineWidth = 0.8;
      daCtx.beginPath();
      daCtx.arc(cx, cy, 3.8, 0, Math.PI * 2);
      daCtx.stroke();
    }
  }
  const dinoSkinAlbedo = setupTexture(daCanvas, true, 2, 2, maxAniso);
  const dinoSkinBump = setupTexture(dsCanvas, false, 4, 4, maxAniso);

  // 5. Animated Tropical Water Ripple Normal/Bump Texture
  const [wnCanvas, wnCtx] = makeCanvas(256);
  wnCtx.fillStyle = '#808080';
  wnCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const wave =
        Math.sin(x * 0.13 + Math.sin(y * 0.07) * 2.4) * 0.48 +
        Math.cos(y * 0.17 - x * 0.06) * 0.36 +
        Math.sin((x + y) * 0.09) * 0.16;
      const g = Math.floor(128 + wave * 84);
      wnCtx.fillStyle = `rgb(${g},${g},${g})`;
      wnCtx.fillRect(x, y, 2, 2);
    }
  }
  const waterNormal = setupTexture(wnCanvas, false, 36, 36, maxAniso);

  // 6. Soft radial contact shadow disc
  const [csCanvas, csCtx] = makeCanvas(128);
  const grad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 14, 10, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 14, 10, 0.34)');
  grad.addColorStop(1, 'rgba(6, 14, 10, 0.0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 7. Three-toed dinosaur footprint decal
  const [fp3Canvas, fp3Ctx] = makeCanvas(128);
  fp3Ctx.clearRect(0, 0, 128, 128);
  fp3Ctx.fillStyle = 'rgba(26, 18, 11, 0.84)';
  fp3Ctx.beginPath();
  fp3Ctx.ellipse(64, 86, 18, 22, 0, 0, Math.PI * 2);
  fp3Ctx.fill();
  const drawToe = (x1: number, y1: number, x2: number, y2: number, w: number) => {
    fp3Ctx.strokeStyle = 'rgba(22, 15, 9, 0.86)';
    fp3Ctx.lineWidth = w;
    fp3Ctx.lineCap = 'round';
    fp3Ctx.beginPath();
    fp3Ctx.moveTo(x1, y1);
    fp3Ctx.lineTo(x2, y2);
    fp3Ctx.stroke();
  };
  drawToe(64, 78, 64, 18, 16);
  drawToe(56, 80, 26, 36, 13);
  drawToe(72, 80, 102, 36, 13);
  const footprintThreeToed = new THREE.CanvasTexture(fp3Canvas);
  footprintThreeToed.colorSpace = THREE.SRGBColorSpace;
  footprintThreeToed.needsUpdate = true;

  // 8. Columnar sauropod / broad quadruped footprint decal
  const [fpsCanvas, fpsCtx] = makeCanvas(128);
  fpsCtx.clearRect(0, 0, 128, 128);
  const fpGrad = fpsCtx.createRadialGradient(64, 66, 12, 64, 66, 48);
  fpGrad.addColorStop(0, 'rgba(24, 16, 10, 0.85)');
  fpGrad.addColorStop(0.75, 'rgba(32, 22, 14, 0.65)');
  fpGrad.addColorStop(1, 'rgba(32, 22, 14, 0.0)');
  fpsCtx.fillStyle = fpGrad;
  fpsCtx.beginPath();
  fpsCtx.ellipse(64, 68, 42, 46, 0, 0, Math.PI * 2);
  fpsCtx.fill();
  for (let t = -1; t <= 1; t++) {
    fpsCtx.fillStyle = 'rgba(18, 12, 8, 0.8)';
    fpsCtx.beginPath();
    fpsCtx.arc(64 + t * 22, 26 + Math.abs(t) * 6, 8, 0, Math.PI * 2);
    fpsCtx.fill();
  }
  const footprintSauropod = new THREE.CanvasTexture(fpsCanvas);
  footprintSauropod.colorSpace = THREE.SRGBColorSpace;
  footprintSauropod.needsUpdate = true;

  // 9. Weathered Expedition Metal Panel
  const [mpCanvas, mpCtx] = makeCanvas(256);
  mpCtx.fillStyle = '#c2cbc6';
  mpCtx.fillRect(0, 0, 256, 256);
  mpCtx.strokeStyle = '#75807a';
  mpCtx.lineWidth = 3;
  mpCtx.strokeRect(4, 4, 248, 248);
  mpCtx.beginPath();
  mpCtx.moveTo(0, 128);
  mpCtx.lineTo(256, 128);
  mpCtx.moveTo(128, 0);
  mpCtx.lineTo(128, 256);
  mpCtx.stroke();
  mpCtx.fillStyle = '#5c645e';
  for (let r = 16; r < 256; r += 32) {
    mpCtx.fillRect(r, 10, 3, 3);
    mpCtx.fillRect(r, 134, 3, 3);
  }
  for (let i = 0; i < 40; i++) {
    mpCtx.fillStyle = 'rgba(54, 44, 30, 0.12)';
    mpCtx.fillRect((i * 47) % 240, (i * 83) % 240, 16, 28);
  }
  const metalPanel = setupTexture(mpCanvas, true, 2, 2, maxAniso);

  // 10. Sculpted Tropical Butterfly Wing Sprite (transparent PNG-like procedural alpha)
  const [bfCanvas, bfCtx] = makeCanvas(64);
  bfCtx.clearRect(0, 0, 64, 64);
  // Upper & lower sculpted butterfly wings
  bfCtx.fillStyle = '#ffffff';
  bfCtx.beginPath();
  bfCtx.ellipse(20, 22, 16, 11, -0.42, 0, Math.PI * 2);
  bfCtx.ellipse(44, 22, 16, 11, 0.42, 0, Math.PI * 2);
  bfCtx.ellipse(22, 42, 11, 9, 0.35, 0, Math.PI * 2);
  bfCtx.ellipse(42, 42, 11, 9, -0.35, 0, Math.PI * 2);
  bfCtx.fill();
  // Dark slender butterfly body & wing edge accent
  bfCtx.fillStyle = 'rgba(20, 20, 24, 0.85)';
  bfCtx.beginPath();
  bfCtx.ellipse(32, 32, 2.4, 15, 0, 0, Math.PI * 2);
  bfCtx.fill();
  const butterflySprite = new THREE.CanvasTexture(bfCanvas);
  butterflySprite.colorSpace = THREE.SRGBColorSpace;
  butterflySprite.needsUpdate = true;

  // 11. Soft radial particle sprite (for fireflies & rain)
  const [spCanvas, spCtx] = makeCanvas(64);
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,255,255,1)');
  spGrad.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  spGrad.addColorStop(1, 'rgba(255,255,255,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const softParticle = new THREE.CanvasTexture(spCanvas);
  softParticle.colorSpace = THREE.SRGBColorSpace;
  softParticle.needsUpdate = true;

  return {
    terrainBump,
    terrainDetail,
    barkAlbedo,
    barkBump,
    foliageAlbedo,
    foliageBump,
    dinoSkinAlbedo,
    dinoSkinBump,
    waterNormal,
    contactShadow,
    footprintThreeToed,
    footprintSauropod,
    metalPanel,
    butterflySprite,
    softParticle,
    dispose: () => {
      terrainBump.dispose();
      terrainDetail.dispose();
      barkAlbedo.dispose();
      barkBump.dispose();
      foliageAlbedo.dispose();
      foliageBump.dispose();
      dinoSkinAlbedo.dispose();
      dinoSkinBump.dispose();
      waterNormal.dispose();
      contactShadow.dispose();
      footprintThreeToed.dispose();
      footprintSauropod.dispose();
      metalPanel.dispose();
      butterflySprite.dispose();
      softParticle.dispose();
    },
  };
}
