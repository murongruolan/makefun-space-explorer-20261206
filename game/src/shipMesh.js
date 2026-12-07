// Industrial hard-surface spacecraft (>= 2.6:1 proportions), InstancedMesh Greebles, 1024² low-sat PBR & Fresnel rim.
import * as THREE from 'three';
import { PLAYABLE_SHIPS } from './config.js';
import { createSeededRng, fbmNoise2D } from './rng.js';
import { MODEL_REGISTRY, attachStandardVesselSockets, extractVesselSocketsFromHierarchy, getRegisteredGlbClone } from './modelRegistry.js';
import { injectNebulaFresnelRim, sharedShipRimUniform } from './render/glbLoader.js';

const pbrCache = new Map();
let glowSpriteTex = null;
export { sharedShipRimUniform, injectNebulaFresnelRim };

export function setShipNebulaRimColor(hexOrColor) {
  sharedShipRimUniform.value.set(hexOrColor);
}

export function getRadialGlowTexture() {
  if (!glowSpriteTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 1, 64, 64, 64);
    [[0, 'rgba(255,255,255,1)'], [0.22, 'rgba(205,248,255,0.78)'], [0.54, 'rgba(84,206,255,0.22)'], [1, 'rgba(0,0,0,0)']].forEach(([p, s]) => grad.addColorStop(p, s));
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    glowSpriteTex = new THREE.CanvasTexture(c); glowSpriteTex.colorSpace = THREE.SRGBColorSpace;
  }
  return glowSpriteTex;
}

export function createRadialGlowSprite(colorHex = 0x5ef8ff, scaleX = 14, scaleY = scaleX, opacity = 0.72) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getRadialGlowTexture(), color: colorHex, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  s.scale.set(scaleX, scaleY, 1);
  return s;
}

export function bakeHardSurfacePbrSuite(shipKey, palette, hullCode = 'ESV-02') {
  if (pbrCache.has(shipKey)) return pbrCache.get(shipKey);
  const size = 1024, mkC = () => { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; };
  const [colC, col] = mkC(), [metC, met] = mkC(), [rghC, rgh] = mkC(), [bmpC, bmp] = mkC(), [emiC, emi] = mkC();
  [[col, palette.primary], [met, '#9c9c9c'], [rgh, '#686868'], [bmp, '#808080'], [emi, '#000000']].forEach(([g, f]) => { g.fillStyle = f; g.fillRect(0, 0, size, size); });

  // Low-saturation charcoal thermal armor bands & subtle military trim stripe
  col.fillStyle = palette.secondary; col.fillRect(0, 0, size, 196); col.fillRect(0, 790, size, 234);
  met.fillStyle = '#bababa'; met.fillRect(0, 0, size, 196); rgh.fillStyle = '#4c4c4c'; rgh.fillRect(0, 0, size, 196);
  col.fillStyle = palette.trim; col.fillRect(0, 202, size, 18); col.fillRect(0, 768, size, 14);

  // Subtle individual armor tile variation & edge wear
  const seedBase = shipKey.charCodeAt(0) * 137;
  for (let py = 0; py < size; py += 32) {
    for (let px = 0; px < size; px += 64) {
      const n = fbmNoise2D(px * 0.018, py * 0.018, 3, seedBase);
      const shade = Math.floor((n - 0.5) * 28), rVal = Math.max(42, Math.min(188, Math.floor(88 + (n - 0.5) * 72)));
      col.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade / 255})` : `rgba(0,0,0,${-shade / 255})`;
      col.fillRect(px + 2, py + 2, 60, 28);
      rgh.fillStyle = `rgb(${rVal},${rVal},${rVal})`; rgh.fillRect(px + 2, py + 2, 60, 28);
    }
  }

  // Fine panel seams, rivets & radiator louvers
  bmp.strokeStyle = '#242424'; bmp.lineWidth = 3;
  col.strokeStyle = 'rgba(14,18,24,0.58)'; col.lineWidth = 2;
  for (let y = 64; y < size; y += 64) {
    for (const g of [bmp, col]) { g.beginPath(); g.moveTo(0, y); g.lineTo(size, y); g.stroke(); }
    for (let x = 32; x < size; x += y % 128 === 0 ? 96 : 128) {
      for (const g of [bmp, col]) { g.beginPath(); g.moveTo(x, y - 64); g.lineTo(x + 12, y); g.stroke(); }
      bmp.fillStyle = '#cccccc'; bmp.fillRect(x + 5, y - 8, 3, 3);
      col.fillStyle = 'rgba(215,225,235,0.22)'; col.fillRect(x + 2, y - 62, 18, 2);
    }
  }
  for (let vx = 72; vx < size - 72; vx += 210) {
    for (let k = 0; k < 8; k++) {
      col.fillStyle = '#12161c'; col.fillRect(vx, 460 + k * 8, 96, 4);
      bmp.fillStyle = '#181818'; bmp.fillRect(vx, 460 + k * 8, 96, 4);
    }
  }

  // Original military hull stencil markings
  col.save();
  col.fillStyle = 'rgba(28,34,42,0.78)';
  col.font = 'bold 54px "Segoe UI", sans-serif';
  col.fillText(hullCode, 76, 368);
  col.fillText(hullCode, 588, 668);
  col.restore();

  // Dense micro cabin window pinpoints (#ffd9a0, HDR 2.5)
  for (const ey of [246, 258, 548, 728, 740]) {
    for (let ex = 18; ex < size - 18; ex += 22) {
      if ((ex * 7 + ey * 3) % 5 !== 0) {
        emi.fillStyle = (ex + ey) % 132 === 0 ? '#9be8ff' : '#ffd9a0';
        emi.fillRect(ex, ey, 9, 4);
        col.fillStyle = '#111820'; col.fillRect(ex - 1, ey - 1, 11, 6);
      }
    }
  }

  const toTex = (canvas, isSRGB = false) => {
    const t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4; t.needsUpdate = true; return t;
  };
  const suite = {
    material: injectNebulaFresnelRim(new THREE.MeshStandardMaterial({
      map: toTex(colC, true), metalnessMap: toTex(metC, false), roughnessMap: toTex(rghC, false),
      bumpMap: toTex(bmpC, false), bumpScale: 0.06,
      emissive: new THREE.Color(0xffffff), emissiveMap: toTex(emiC, true), emissiveIntensity: 2.5,
      metalness: 0.76, roughness: 0.38, side: THREE.DoubleSide,
    }), `${shipKey}_hull`),
    trimMat: injectNebulaFresnelRim(new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.secondary), metalness: 0.84, roughness: 0.32, side: THREE.DoubleSide,
    }), `${shipKey}_trim`),
    accentMat: injectNebulaFresnelRim(new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.trim), metalness: 0.78, roughness: 0.30, side: THREE.DoubleSide,
    }), `${shipKey}_acc`),
    sensorGlowMat: new THREE.MeshStandardMaterial({
      color: 0x58e4ff, emissive: 0x3ec8f0, emissiveIntensity: 1.55, roughness: 0.22, metalness: 0.3,
    }),
    windowStripMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.85, 1.15), toneMapped: false }),
    canopyMat: new THREE.MeshStandardMaterial({
      color: 0x0a1724, emissive: 0xffcf8c, emissiveIntensity: 0.38, metalness: 0.94, roughness: 0.08,
    }),
  };
  pbrCache.set(shipKey, suite);
  return suite;
}

// Batched InstancedMesh procedural hull micro-details (220-380 plates, vents, conduits & micro-aerials per vessel!)
export function addGreebles(targetGroup, zones, suite, seed = 404) {
  const rng = createSeededRng(seed);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const matsA = [], matsB = [];
  const dummy = new THREE.Object3D();

  for (const z of zones) {
    const count = z.count || 48;
    for (let i = 0; i < count; i++) {
      const px = z.x + rng.range(-z.wx * 0.5, z.wx * 0.5);
      const py = z.y + rng.range(-z.wy * 0.5, z.wy * 0.5);
      const pz = z.z + rng.range(-z.wz * 0.5, z.wz * 0.5);
      const kind = i % 6;
      const sx = kind === 0 ? z.s * rng.range(0.22, 0.38) : kind === 1 ? z.s * 0.14 : z.s * rng.range(0.55, 1.25);
      const sy = kind === 0 ? z.s * rng.range(0.9, 1.8) : kind === 1 ? z.s * rng.range(0.35, 0.65) : z.s * rng.range(0.18, 0.42);
      const sz = kind === 1 ? z.s * rng.range(1.6, 3.2) : z.s * rng.range(0.6, 1.7);
      dummy.position.set(px, py, pz);
      dummy.rotation.set(z.rx || 0, z.ry || 0, z.rz || 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      if (i % 3 === 0) matsB.push(dummy.matrix.clone());
      else matsA.push(dummy.matrix.clone());
    }
  }

  if (matsA.length) {
    const imA = new THREE.InstancedMesh(unitBox, suite.material, matsA.length);
    matsA.forEach((m, i) => imA.setMatrixAt(i, m));
    imA.instanceMatrix.needsUpdate = true;
    targetGroup.add(imA);
  }
  if (matsB.length) {
    const imB = new THREE.InstancedMesh(unitBox, suite.trimMat, matsB.length);
    matsB.forEach((m, i) => imB.setMatrixAt(i, m));
    imB.instanceMatrix.needsUpdate = true;
    targetGroup.add(imB);
  }
}

function makeExtrudedPlate(pts, d, mat) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.25, bevelSize: d * 0.22, bevelSegments: 1 });
  g.rotateX(Math.PI / 2); g.center();
  return new THREE.Mesh(g, mat);
}
function cylZ(rt, rb, len, seg = 8, open = false) { const g = new THREE.CylinderGeometry(rt, rb, len, seg, 1, open); g.rotateX(Math.PI / 2); return g; }
function addM(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }

function addNavLights(group, leftPos, rightPos) {
  const redMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.22, 0.18), toneMapped: false });
  const grnMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 3.0, 0.65), toneMapped: false });
  addM(group, new THREE.SphereGeometry(0.032, 8, 8), redMat, leftPos[0], leftPos[1], leftPos[2]);
  addM(group, new THREE.SphereGeometry(0.032, 8, 8), grnMat, rightPos[0], rightPos[1], rightPos[2]);
  const rGlow = createRadialGlowSprite(0xff3030, 0.34, 0.34, 0.65); rGlow.position.fromArray(leftPos);
  const gGlow = createRadialGlowSprite(0x30ff78, 0.34, 0.34, 0.65); gGlow.position.fromArray(rightPos);
  group.add(rGlow, gGlow);
}

// 1. ESV Swiftwing — Sleek 2.70:1 Forward-Swept Interceptor Scout (+Y up, -Z nose, +Z aft nozzles)
export function buildForwardSweptInterceptor(spec, suite) {
  const L = spec.length, group = new THREE.Group(), engineSockets = [], rcsSockets = [];
  // Elongated faceted needle fuselage (-0.50L to +0.44L)
  const foreGeo = cylZ(0.018 * L, 0.068 * L, 0.48 * L, 6); foreGeo.scale(1.12, 0.68, 1); addM(group, foreGeo, suite.material, 0, 0, -0.26 * L);
  const midGeo = cylZ(0.068 * L, 0.082 * L, 0.48 * L, 6); midGeo.scale(1.18, 0.72, 1); addM(group, midGeo, suite.material, 0, 0, 0.20 * L);
  addM(group, new THREE.BoxGeometry(0.056 * L, 0.032 * L, 0.56 * L), suite.trimMat, 0, 0.054 * L, 0.05 * L);
  addM(group, cylZ(0.022 * L, 0.048 * L, 0.24 * L, 6), suite.canopyMat, 0, 0.058 * L, -0.18 * L);

  // Asymmetric port long-baseline optical sensor pod & nose pitot boom
  addM(group, cylZ(0.014 * L, 0.020 * L, 0.32 * L, 8), suite.trimMat, -0.095 * L, -0.024 * L, -0.16 * L);
  addM(group, new THREE.SphereGeometry(0.015 * L, 10, 8), suite.sensorGlowMat, -0.095 * L, -0.024 * L, -0.32 * L);
  addM(group, cylZ(0.002 * L, 0.005 * L, 0.12 * L, 6), suite.trimMat, 0, -0.005 * L, -0.54 * L);

  // Narrow-chord forward-swept razor wings (total span = 0.37 * L => 2.70 : 1 ratio!)
  for (const side of [-1, 1]) {
    const wing = makeExtrudedPlate([
      [0, -0.08 * L], [side * 0.105 * L, 0.14 * L], [side * 0.185 * L, -0.15 * L],
      [side * 0.168 * L, -0.24 * L], [side * 0.075 * L, -0.02 * L], [0, 0.22 * L],
    ], 0.012 * L, suite.material);
    wing.position.set(side * 0.092 * L, -0.006 * L, 0.06 * L);
    wing.rotation.z = -side * 0.04;
    group.add(wing);

    addM(group, cylZ(0.009 * L, 0.012 * L, 0.24 * L, 6), suite.trimMat, side * 0.182 * L, -0.006 * L, -0.12 * L);
    const fin = makeExtrudedPlate([[0, 0], [0, 0.11 * L], [0.065 * L, 0.14 * L], [0.045 * L, 0.02 * L]], 0.009 * L, suite.trimMat);
    fin.rotation.z = Math.PI / 2 - side * 0.42;
    fin.position.set(side * 0.068 * L, 0.056 * L, 0.31 * L);
    group.add(fin);

    // Armored wing-root engine shroud
    addM(group, new THREE.BoxGeometry(0.075 * L, 0.048 * L, 0.26 * L), suite.trimMat, side * 0.058 * L, 0.004 * L, 0.33 * L);
    rcsSockets.push({ pos: [side * 0.182 * L, 0, -0.22 * L], dir: [side, 0, -0.3], side }, { pos: [side * 0.175 * L, 0, 0.18 * L], dir: [side, 0, 0.3], side });
  }

  for (const [nx, ny, nz, nr] of [
    [-0.078 * L, 0.004 * L, 0.46 * L, 0.021 * L], [-0.036 * L, 0.006 * L, 0.475 * L, 0.024 * L],
    [0.036 * L, 0.006 * L, 0.475 * L, 0.024 * L], [0.078 * L, 0.004 * L, 0.46 * L, 0.021 * L],
  ]) {
    addM(group, cylZ(nr * 1.18, nr * 0.88, 0.065 * L, 12, true), suite.trimMat, nx, ny, nz);
    engineSockets.push({ position: new THREE.Vector3(nx, ny, nz + 0.025 * L), radius: nr });
  }

  addGreebles(group, [
    { x: 0, y: 0.048 * L, z: 0.08 * L, wx: 0.08 * L, wy: 0.015 * L, wz: 0.52 * L, s: 0.016 * L, count: 95 },
    { x: -0.08 * L, y: 0.002 * L, z: 0.12 * L, wx: 0.09 * L, wy: 0.012 * L, wz: 0.32 * L, s: 0.014 * L, count: 65 },
    { x: 0.08 * L, y: 0.002 * L, z: 0.12 * L, wx: 0.09 * L, wy: 0.012 * L, wz: 0.32 * L, s: 0.014 * L, count: 65 },
  ], suite, 1101);

  const navL = [-0.184 * L, -0.006 * L, -0.23 * L], navR = [0.184 * L, -0.006 * L, -0.23 * L];
  addNavLights(group, navL, navR);
  return { hullGroup: group, spinParts: [], engineSockets, rcsSockets, navL, navR, nosePos: [0, 0.062 * L, -0.22 * L] };
}

// 2. ESV Astraea — Sleek 2.72:1 Cantilevered Open-Truss Ring Surveyor (+Y up, -Z nose, +Z aft nozzles)
export function buildRingSurveyorFrigate(spec, suite) {
  const L = spec.length, group = new THREE.Group(), spinParts = [], engineSockets = [], rcsSockets = [];
  // Long hexagonal industrial keel spine (-0.50L to +0.47L)
  addM(group, new THREE.BoxGeometry(0.086 * L, 0.074 * L, 0.88 * L), suite.material, 0, 0.005 * L, 0.02 * L);
  const prow = cylZ(0.024 * L, 0.062 * L, 0.24 * L, 6); prow.scale(1.05, 0.82, 1); addM(group, prow, suite.material, 0, 0.005 * L, -0.42 * L);
  addM(group, new THREE.BoxGeometry(0.064 * L, 0.036 * L, 0.32 * L), suite.trimMat, 0, 0.056 * L, -0.18 * L);
  addM(group, new THREE.BoxGeometry(0.048 * L, 0.022 * L, 0.14 * L), suite.canopyMat, 0, 0.072 * L, -0.26 * L);
  addM(group, new THREE.BoxGeometry(0.024 * L, 0.058 * L, 0.36 * L), suite.trimMat, 0, -0.052 * L, -0.08 * L);

  // Warm illuminated observation window strips along forward hull chine
  for (const side of [-1, 1]) {
    for (let w = 0; w < 7; w++) {
      addM(group, new THREE.BoxGeometry(0.004 * L, 0.005 * L, 0.014 * L), suite.windowStripMat, side * 0.044 * L, 0.022 * L, -0.30 * L + w * 0.032 * L);
    }
  }

  // Offset cantilevered 16-segment OPEN-TRUSS gravimetric sensor ring (zero fat donut!)
  const haloZ = -0.11 * L, haloY = 0.018 * L, haloR = 0.178 * L;
  const haloRig = new THREE.Group(); haloRig.position.set(0, haloY, haloZ);
  addM(haloRig, new THREE.TorusGeometry(haloR * 1.03, 0.0045 * L, 6, 48), suite.trimMat);
  addM(haloRig, new THREE.TorusGeometry(haloR * 0.91, 0.004 * L, 6, 48), suite.trimMat);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const seg = new THREE.Group();
    seg.position.set(Math.cos(a) * haloR, Math.sin(a) * haloR, 0);
    seg.rotation.z = a;
    addM(seg, new THREE.BoxGeometry(0.018 * L, 0.048 * L, 0.026 * L), i % 4 === 0 ? suite.accentMat : suite.material);
    addM(seg, new THREE.BoxGeometry(0.024 * L, 0.006 * L, 0.032 * L), suite.trimMat, 0, 0.022 * L, 0);
    haloRig.add(seg);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = addM(haloRig, new THREE.BoxGeometry(0.009 * L, haloR * 0.92, 0.014 * L), suite.trimMat, Math.cos(a) * haloR * 0.48, Math.sin(a) * haloR * 0.48, 0);
    strut.rotation.z = a - Math.PI / 2;
  }
  const rotorGroup = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const node = addM(rotorGroup, new THREE.BoxGeometry(0.008 * L, 0.024 * L, 0.016 * L), i % 3 === 0 ? suite.sensorGlowMat : suite.trimMat, Math.cos(a) * haloR * 0.87, Math.sin(a) * haloR * 0.87, 0);
    node.rotation.z = a;
  }
  haloRig.add(rotorGroup);
  group.add(haloRig);
  spinParts.push({ mesh: rotorGroup, axis: 'z', baseSpeed: 0.75, scanBoost: 5.2 });

  // Slim aft radiator vanes & side saddle fuel pods (total span = 0.368 * L => 2.72 : 1)
  for (const side of [-1, 1]) {
    addM(group, new THREE.BoxGeometry(0.038 * L, 0.046 * L, 0.42 * L), suite.trimMat, side * 0.062 * L, -0.004 * L, 0.22 * L);
    const vane = makeExtrudedPlate([[0, -0.05 * L], [side * 0.125 * L, 0.06 * L], [side * 0.115 * L, 0.14 * L], [0, 0.11 * L]], 0.009 * L, suite.material);
    vane.position.set(side * 0.118 * L, 0.004 * L, 0.26 * L);
    group.add(vane);
    rcsSockets.push({ pos: [side * 0.18 * L, 0.018 * L, haloZ], dir: [side, 0, -0.25], side }, { pos: [side * 0.175 * L, 0, 0.30 * L], dir: [side, 0, 0.25], side });
  }

  // Quad compact clustered fusion nozzles (2x2 armored drive block at +0.48L)
  addM(group, new THREE.BoxGeometry(0.145 * L, 0.095 * L, 0.08 * L), suite.trimMat, 0, 0.004 * L, 0.45 * L);
  for (const nx of [-0.042 * L, 0.042 * L]) {
    for (const ny of [0.024 * L, -0.018 * L]) {
      const nr = 0.022 * L;
      addM(group, cylZ(nr * 1.18, nr * 0.88, 0.065 * L, 12, true), suite.trimMat, nx, ny, 0.485 * L);
      engineSockets.push({ position: new THREE.Vector3(nx, ny, 0.512 * L), radius: nr });
    }
  }

  addGreebles(group, [
    { x: 0, y: 0.044 * L, z: 0.08 * L, wx: 0.082 * L, wy: 0.014 * L, wz: 0.68 * L, s: 0.015 * L, count: 135 },
    { x: -0.064 * L, y: 0, z: 0.18 * L, wx: 0.036 * L, wy: 0.042 * L, wz: 0.42 * L, s: 0.014 * L, count: 75 },
    { x: 0.064 * L, y: 0, z: 0.18 * L, wx: 0.036 * L, wy: 0.042 * L, wz: 0.42 * L, s: 0.014 * L, count: 75 },
  ], suite, 2202);

  const navL = [-0.182 * L, 0.004 * L, 0.28 * L], navR = [0.182 * L, 0.004 * L, 0.28 * L];
  addNavLights(group, navL, navR);
  return { hullGroup: group, spinParts, engineSockets, rcsSockets, navL, navR, nosePos: [0, 0.075 * L, -0.28 * L] };
}

// 3. ESV Heliopause — Sleek 2.76:1 Heavy Armored Drone Expedition Carrier (+Y up, -Z nose, +Z aft nozzles)
export function buildHeavyDroneCarrier(spec, suite) {
  const L = spec.length, group = new THREE.Group(), spinParts = [], engineSockets = [], rcsSockets = [];
  // Terraced industrial rectangular spine & armored twin-prong bow (-0.50L to +0.47L)
  addM(group, new THREE.BoxGeometry(0.155 * L, 0.115 * L, 0.84 * L), suite.material, 0, -0.008 * L, 0.04 * L);
  for (const side of [-1, 1]) {
    addM(group, new THREE.BoxGeometry(0.056 * L, 0.076 * L, 0.22 * L), suite.material, side * 0.048 * L, -0.008 * L, -0.40 * L);
    addM(group, new THREE.BoxGeometry(0.058 * L, 0.018 * L, 0.18 * L), suite.accentMat, side * 0.048 * L, 0.034 * L, -0.39 * L);
  }

  // Dorsal recessed drone hangar bay deck with shutter doors & overhead gantry ribs
  addM(group, new THREE.BoxGeometry(0.115 * L, 0.018 * L, 0.36 * L), suite.trimMat, 0, 0.055 * L, -0.02 * L);
  addM(group, new THREE.BoxGeometry(0.075 * L, 0.006 * L, 0.28 * L), suite.sensorGlowMat, 0, 0.065 * L, -0.02 * L);
  for (let g = -2; g <= 2; g++) {
    addM(group, new THREE.BoxGeometry(0.125 * L, 0.014 * L, 0.012 * L), suite.material, 0, 0.074 * L, -0.02 * L + g * 0.068 * L);
  }

  // Asymmetric starboard island command tower & rotating radar mast
  addM(group, new THREE.BoxGeometry(0.058 * L, 0.088 * L, 0.20 * L), suite.material, 0.046 * L, 0.095 * L, 0.20 * L);
  addM(group, new THREE.BoxGeometry(0.052 * L, 0.020 * L, 0.08 * L), suite.canopyMat, 0.046 * L, 0.122 * L, 0.12 * L);
  const mastRotor = new THREE.Group(); mastRotor.position.set(0.046 * L, 0.158 * L, 0.21 * L);
  addM(mastRotor, new THREE.BoxGeometry(0.095 * L, 0.008 * L, 0.016 * L), suite.sensorGlowMat);
  group.add(mastRotor);
  spinParts.push({ mesh: mastRotor, axis: 'y', baseSpeed: 1.5, scanBoost: 4.5 });

  // Heavy side fuel/cargo sponsons (total span = 0.36 * L => 2.78 : 1)
  for (const side of [-1, 1]) {
    addM(group, new THREE.BoxGeometry(0.068 * L, 0.078 * L, 0.56 * L), suite.trimMat, side * 0.114 * L, -0.014 * L, 0.06 * L);
    addM(group, new THREE.BoxGeometry(0.032 * L, 0.026 * L, 0.42 * L), suite.material, side * 0.162 * L, -0.012 * L, 0.08 * L);
    for (let w = 0; w < 8; w++) {
      addM(group, new THREE.BoxGeometry(0.004 * L, 0.005 * L, 0.012 * L), suite.windowStripMat, side * 0.149 * L, 0.014 * L, -0.14 * L + w * 0.045 * L);
    }
    rcsSockets.push({ pos: [side * 0.175 * L, 0.02 * L, -0.22 * L], dir: [side, 0, -0.25], side }, { pos: [side * 0.175 * L, -0.02 * L, 0.30 * L], dir: [side, 0, 0.25], side });
  }

  // 2x3 Six-Nozzle Heavy Fusion Drive Block at +0.48L
  addM(group, new THREE.BoxGeometry(0.195 * L, 0.128 * L, 0.08 * L), suite.trimMat, 0, -0.006 * L, 0.455 * L);
  for (const nx of [-0.052 * L, 0.052 * L]) {
    for (const ny of [0.036 * L, -0.006 * L, -0.048 * L]) {
      const nr = 0.0185 * L;
      addM(group, cylZ(nr * 1.18, nr * 0.88, 0.062 * L, 10, true), suite.trimMat, nx, ny, 0.488 * L);
      engineSockets.push({ position: new THREE.Vector3(nx, ny, 0.515 * L), radius: nr });
    }
  }

  addGreebles(group, [
    { x: 0, y: 0.055 * L, z: 0.06 * L, wx: 0.14 * L, wy: 0.018 * L, wz: 0.74 * L, s: 0.015 * L, count: 165 },
    { x: -0.125 * L, y: -0.01 * L, z: 0.06 * L, wx: 0.045 * L, wy: 0.068 * L, wz: 0.52 * L, s: 0.015 * L, count: 95 },
    { x: 0.125 * L, y: -0.01 * L, z: 0.06 * L, wx: 0.045 * L, wy: 0.068 * L, wz: 0.52 * L, s: 0.015 * L, count: 95 },
  ], suite, 3303);

  const navL = [-0.18 * L, -0.012 * L, 0.08 * L], navR = [0.18 * L, -0.012 * L, 0.08 * L];
  addNavLights(group, navL, navR);
  return { hullGroup: group, spinParts, engineSockets, rcsSockets, navL, navR, nosePos: [0.046 * L, 0.125 * L, 0.10 * L] };
}

// 4. ESV Excavator — Heavy Twin-Jaw Industrial Mining Barge (0 CR, Twin Blue Particle Emitter Jaws + 4 Ore Silos)
export function buildMiningExcavatorBarge(spec, suite) {
  const L = spec.length, group = new THREE.Group(), spinParts = [], engineSockets = [], rcsSockets = [];
  const emitterMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.95, 3.4), toneMapped: false });

  // Heavy industrial dorsal girder spine & raised aft bridge cab
  addM(group, new THREE.BoxGeometry(0.145 * L, 0.095 * L, 0.78 * L), suite.material, 0, 0.006 * L, 0.06 * L);
  addM(group, new THREE.BoxGeometry(0.105 * L, 0.072 * L, 0.22 * L), suite.material, 0, 0.082 * L, 0.16 * L);
  addM(group, new THREE.BoxGeometry(0.088 * L, 0.024 * L, 0.09 * L), suite.canopyMat, 0, 0.104 * L, 0.06 * L);

  // Twin forward heavy excavator mandibles + dual blue particle beam lenses
  for (const side of [-1, 1]) {
    addM(group, new THREE.BoxGeometry(0.056 * L, 0.068 * L, 0.34 * L), suite.trimMat, side * 0.098 * L, -0.008 * L, -0.32 * L);
    addM(group, new THREE.BoxGeometry(0.060 * L, 0.020 * L, 0.26 * L), suite.accentMat, side * 0.098 * L, 0.032 * L, -0.30 * L);
    addM(group, cylZ(0.018 * L, 0.024 * L, 0.08 * L, 10), suite.trimMat, side * 0.092 * L, -0.008 * L, -0.49 * L);
    addM(group, new THREE.SphereGeometry(0.016 * L, 10, 8), emitterMat, side * 0.092 * L, -0.008 * L, -0.52 * L);

    // Dual cylindrical pressurized ore silos per flank (4 total) + industrial gantry cage
    for (const sz of [-0.05 * L, 0.20 * L]) {
      addM(group, cylZ(0.052 * L, 0.052 * L, 0.21 * L, 14), suite.material, side * 0.138 * L, -0.010 * L, sz);
      addM(group, cylZ(0.054 * L, 0.054 * L, 0.024 * L, 14), suite.accentMat, side * 0.138 * L, -0.010 * L, sz);
    }
    addM(group, new THREE.BoxGeometry(0.014 * L, 0.016 * L, 0.56 * L), suite.trimMat, side * 0.192 * L, -0.010 * L, 0.07 * L);
    rcsSockets.push({ pos: [side * 0.19 * L, 0.02 * L, -0.24 * L], dir: [side, 0, -0.25], side }, { pos: [side * 0.19 * L, -0.01 * L, 0.32 * L], dir: [side, 0, 0.25], side });
  }

  // Rotating ventral ore-crusher intake auger drum between the jaws
  const auger = new THREE.Group();
  auger.position.set(0, -0.022 * L, -0.26 * L);
  addM(auger, new THREE.CylinderGeometry(0.032 * L, 0.032 * L, 0.11 * L, 8), suite.accentMat).rotation.z = Math.PI / 2;
  group.add(auger);
  spinParts.push({ mesh: auger, axis: 'x', baseSpeed: 1.8, scanBoost: 3.0 });

  // Quad wide-bell industrial fusion nozzles at +0.47L
  addM(group, new THREE.BoxGeometry(0.22 * L, 0.105 * L, 0.08 * L), suite.trimMat, 0, -0.004 * L, 0.45 * L);
  for (const nx of [-0.074 * L, -0.025 * L, 0.025 * L, 0.074 * L]) {
    const nr = 0.021 * L;
    addM(group, cylZ(nr * 1.2, nr * 0.9, 0.065 * L, 12, true), suite.trimMat, nx, -0.004 * L, 0.485 * L);
    engineSockets.push({ position: new THREE.Vector3(nx, -0.004 * L, 0.512 * L), radius: nr });
  }

  addGreebles(group, [
    { x: 0, y: 0.056 * L, z: 0.04 * L, wx: 0.12 * L, wy: 0.016 * L, wz: 0.68 * L, s: 0.015 * L, count: 120 },
    { x: -0.135 * L, y: 0.042 * L, z: 0.06 * L, wx: 0.05 * L, wy: 0.02 * L, wz: 0.48 * L, s: 0.014 * L, count: 65 },
    { x: 0.135 * L, y: 0.042 * L, z: 0.06 * L, wx: 0.05 * L, wy: 0.02 * L, wz: 0.48 * L, s: 0.014 * L, count: 65 },
  ], suite, 4404);

  const navL = [-0.195 * L, -0.01 * L, 0.06 * L], navR = [0.195 * L, -0.01 * L, 0.06 * L];
  addNavLights(group, navL, navR);
  return {
    hullGroup: group, spinParts, engineSockets, rcsSockets, navL, navR,
    nosePos: [0, 0.11 * L, -0.05 * L],
    miningMuzzles: [[-0.092 * L, -0.008 * L, -0.52 * L], [0.092 * L, -0.008 * L, -0.52 * L]],
  };
}

export function createPlayableShipAssembly(shipIdOrSpec = 'swiftwing') {
  const shipKey = typeof shipIdOrSpec === 'string' ? shipIdOrSpec : (shipIdOrSpec?.id || 'swiftwing');
  const spec = PLAYABLE_SHIPS[shipKey] || PLAYABLE_SHIPS.swiftwing;
  const regKey = spec.id === 'excavator' ? 'ship_miner' : `ship_${spec.id}`;
  const scRatio = spec.length / 7.4;
  const cockpitCamPos = spec.id === 'astraea' ? [-0.52 * scRatio, 1.38 * scRatio, 1.05 * scRatio]
    : spec.id === 'heliopause' ? [-0.12 * scRatio, 0.96 * scRatio, -1.15 * scRatio]
    : spec.id === 'excavator' ? [0.0, 1.02 * scRatio, -0.35 * scRatio]
    : [0.0, 0.68 * scRatio, -0.45 * scRatio];
  const glbClone = MODEL_REGISTRY[regKey]?.source === 'glb' ? getRegisteredGlbClone(regKey) : null;
  if (glbClone) {
    const L = spec.length;
    const root = new THREE.Group();
    root.name = `vessel_${spec.id}`;
    root.add(glbClone);
    const extracted = extractVesselSocketsFromHierarchy(glbClone, L, root);
    const engineSockets = extracted.engineSockets.length
      ? extracted.engineSockets
      : [{ position: new THREE.Vector3(0, 0, L * 0.48), radius: L * 0.025 }];
    const { navL, navR, noseOffset } = extracted;
    addNavLights(root, navL, navR);

    // Extract MINING_EMITTER_L / MINING_EMITTER_R & NOSE nodes on ship_miner.glb
    const emLNode = glbClone.getObjectByName('MINING_EMITTER_L');
    const emRNode = glbClone.getObjectByName('MINING_EMITTER_R');
    const noseNode = glbClone.getObjectByName('NOSE');
    const miningEmitterNodes = (emLNode && emRNode) ? [emLNode, emRNode] : null;
    const miningMuzzles = [[-0.15 * L, -0.09 * L, -0.48 * L], [0.15 * L, -0.09 * L, -0.48 * L]];

    const rcsX = Math.min(Math.abs(navR[0]), 0.18 * L);
    const rcsSockets = [
      { pos: [-rcsX, 0, -0.22 * L], dir: [-1, 0, -0.25], side: -1 },
      { pos: [-rcsX, 0, 0.26 * L], dir: [-1, 0, 0.25], side: -1 },
      { pos: [rcsX, 0, -0.22 * L], dir: [1, 0, -0.25], side: 1 },
      { pos: [rcsX, 0, 0.26 * L], dir: [1, 0, 0.25], side: 1 },
    ];
    return {
      hullGroup: glbClone,
      isGlbBacked: true,
      spinParts: [],
      engineSockets,
      rcsSockets,
      navL,
      navR,
      nosePos: noseOffset,
      noseNode,
      miningEmitterNodes,
      miningMuzzles,
      cockpitCamPos,
      root,
      spec,
    };
  }

  const suite = bakeHardSurfacePbrSuite(spec.id, spec.palette, spec.hullCode);
  const built = spec.id === 'swiftwing' ? buildForwardSweptInterceptor(spec, suite)
    : spec.id === 'excavator' ? buildMiningExcavatorBarge(spec, suite)
    : spec.id === 'heliopause' ? buildHeavyDroneCarrier(spec, suite)
    : buildRingSurveyorFrigate(spec, suite);
  const root = new THREE.Group();
  root.name = `vessel_${spec.id}`;
  root.add(built.hullGroup);
  attachStandardVesselSockets(root, built.engineSockets, built.navL, built.navR, built.nosePos);
  return { ...built, isGlbBacked: false, cockpitCamPos, root, spec };
}
