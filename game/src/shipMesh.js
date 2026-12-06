// Parametric 3D spacecraft meshes + 1024x1024 Canvas2D-baked 5-map PBR suite for 3 playable ships.
// All vessels use Y-up, -Z forward, DoubleSide hard-surface plating, glowing emissives & thruster/RCS sockets.

import * as THREE from 'three';
import { PLAYABLE_SHIPS } from './config.js';
import { fbmNoise2D } from './rng.js';

const pbrCache = new Map();
let glowSpriteTex = null;

export function getRadialGlowTexture() {
  if (!glowSpriteTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0.0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.24, 'rgba(205,248,255,0.82)');
    grad.addColorStop(0.56, 'rgba(84,206,255,0.26)');
    grad.addColorStop(1.0, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    glowSpriteTex = new THREE.CanvasTexture(c);
    glowSpriteTex.colorSpace = THREE.SRGBColorSpace;
  }
  return glowSpriteTex;
}

export function createRadialGlowSprite(colorHex = 0x5ef8ff, scaleX = 14, scaleY = scaleX, opacity = 0.78) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getRadialGlowTexture(),
      color: colorHex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  s.scale.set(scaleX, scaleY, 1);
  return s;
}

export function bakeHardSurfacePbrSuite(shipKey, palette) {
  if (pbrCache.has(shipKey)) return pbrCache.get(shipKey);

  const size = 1024;
  const mkC = () => { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; };
  const [colC, col] = mkC(), [metC, met] = mkC(), [rghC, rgh] = mkC(), [bmpC, bmp] = mkC(), [emiC, emi] = mkC();

  col.fillStyle = palette.primary; col.fillRect(0, 0, size, size);
  met.fillStyle = '#969696'; met.fillRect(0, 0, size, size);
  rgh.fillStyle = '#585858'; rgh.fillRect(0, 0, size, size);
  bmp.fillStyle = '#808080'; bmp.fillRect(0, 0, size, size);
  emi.fillStyle = '#000000'; emi.fillRect(0, 0, size, size);

  col.fillStyle = palette.secondary; col.fillRect(0, 0, size, 210); col.fillRect(0, 760, size, 264);
  met.fillStyle = '#c8c8c8'; met.fillRect(0, 0, size, 210);
  rgh.fillStyle = '#3c3c3c'; rgh.fillRect(0, 0, size, 210);

  col.fillStyle = palette.trim; col.fillRect(0, 214, size, 34); col.fillRect(0, 722, size, 28);
  met.fillStyle = '#e6e6e6'; met.fillRect(0, 214, size, 34);
  rgh.fillStyle = '#282828'; rgh.fillRect(0, 214, size, 34);

  const seedBase = shipKey.charCodeAt(0) * 131;
  for (let py = 0; py < size; py += 32) {
    for (let px = 0; px < size; px += 64) {
      const n = fbmNoise2D(px * 0.015, py * 0.015, 3, seedBase), shade = Math.floor((n - 0.5) * 34);
      col.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade / 255})` : `rgba(0,0,0,${-shade / 255})`;
      col.fillRect(px + 2, py + 2, 60, 28);
      const rVal = Math.max(28, Math.min(185, Math.floor(68 + (n - 0.5) * 75)));
      rgh.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rgh.fillRect(px + 2, py + 2, 60, 28);
    }
  }

  bmp.strokeStyle = '#262626'; bmp.lineWidth = 4;
  col.strokeStyle = 'rgba(10,18,30,0.55)'; col.lineWidth = 3;
  for (let y = 64; y < size; y += 96) {
    for (const g of [bmp, col]) { g.beginPath(); g.moveTo(0, y); g.lineTo(size, y); g.stroke(); }
    for (let x = 48; x < size; x += y % 192 === 0 ? 128 : 160) {
      for (const g of [bmp, col]) { g.beginPath(); g.moveTo(x, y - 96); g.lineTo(x + 24, y); g.stroke(); }
      bmp.fillStyle = '#d4d4d4'; bmp.fillRect(x + 8, y - 12, 5, 5);
    }
  }
  for (let vx = 80; vx < size - 80; vx += 220) {
    for (let k = 0; k < 7; k++) {
      col.fillStyle = '#0d1726'; col.fillRect(vx, 490 + k * 10, 110, 5);
      bmp.fillStyle = '#181818'; bmp.fillRect(vx, 490 + k * 10, 110, 5);
    }
  }
  emi.fillStyle = palette.emissive;
  for (let ex = 32; ex < size; ex += 128) { emi.fillRect(ex, 256, 72, 10); emi.fillRect(ex + 16, 700, 54, 9); }
  emi.fillStyle = palette.trim;
  for (let ex = 48; ex < size; ex += 192) emi.fillRect(ex, 384, 38, 7);

  const toTex = (canvas, isSRGB = false) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };

  const material = new THREE.MeshStandardMaterial({
    map: toTex(colC, true), metalnessMap: toTex(metC, false), roughnessMap: toTex(rghC, false),
    bumpMap: toTex(bmpC, false), bumpScale: 0.12, emissive: new THREE.Color(0xffffff),
    emissiveMap: toTex(emiC, true), emissiveIntensity: 1.35, metalness: 0.72, roughness: 0.36, side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(palette.secondary), metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette.emissive), emissive: new THREE.Color(palette.emissive),
    emissiveIntensity: 2.4, roughness: 0.15, metalness: 0.2, side: THREE.DoubleSide,
  });
  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette.trim), emissive: new THREE.Color(palette.trim),
    emissiveIntensity: 1.85, roughness: 0.22, metalness: 0.65, side: THREE.DoubleSide,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x0b2540, emissive: 0x176996, emissiveIntensity: 0.75, metalness: 0.92, roughness: 0.08, side: THREE.DoubleSide,
  });

  const suite = { material, trimMat, glowMat, accentGlowMat, canopyMat };
  pbrCache.set(shipKey, suite);
  return suite;
}

function makeExtrudedWingPlate(points2D, thickness, mat) {
  const shape = new THREE.Shape();
  points2D.forEach(([x, y], idx) => (idx === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: true, bevelThickness: thickness * 0.32, bevelSize: thickness * 0.28, bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return new THREE.Mesh(geo, mat);
}

function cylZ(rt, rb, len, seg = 8, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, len, seg, 1, open);
  g.rotateX(Math.PI / 2);
  return g;
}

function addM(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// 1. ESV Swiftwing — Forward-Swept Scout Interceptor (W : H : L = 1.00 : 0.36 : 1.00)
export function buildForwardSweptInterceptor(spec, suite) {
  const L = spec.length;
  const group = new THREE.Group();
  const engineSockets = [];
  const rcsSockets = [];

  const hullGeo = cylZ(0.055 * L, 0.135 * L, 0.92 * L, 6);
  hullGeo.scale(1.18, 0.72, 1.0);
  addM(group, hullGeo, suite.material, 0, 0, -0.03 * L);

  const canopyGeo = cylZ(0.045 * L, 0.095 * L, 0.36 * L, 6);
  canopyGeo.scale(0.95, 0.85, 1.0);
  addM(group, canopyGeo, suite.canopyMat, 0, 0.095 * L, -0.1 * L);

  for (const side of [-1, 1]) {
    const wing = makeExtrudedWingPlate(
      [[0, -0.14 * L], [side * 0.24 * L, 0.16 * L], [side * 0.49 * L, -0.22 * L], [side * 0.45 * L, -0.34 * L], [side * 0.16 * L, -0.04 * L], [0, 0.26 * L]],
      0.028 * L, suite.material
    );
    wing.position.set(side * 0.23 * L, -0.01 * L, 0.04 * L);
    wing.rotation.z = -side * 0.05;
    group.add(wing);

    addM(group, cylZ(0.018 * L, 0.024 * L, 0.34 * L, 8), suite.trimMat, side * 0.48 * L, -0.01 * L, -0.15 * L);
    addM(group, new THREE.BoxGeometry(0.012 * L, 0.016 * L, 0.22 * L), suite.glowMat, side * 0.495 * L, 0.005 * L, -0.16 * L);

    const fin = makeExtrudedWingPlate([[0, 0], [0, 0.22 * L], [0.14 * L, 0.28 * L], [0.09 * L, 0.04 * L]], 0.018 * L, suite.material);
    fin.rotation.z = Math.PI / 2 - side * 0.38;
    fin.position.set(side * 0.13 * L, 0.1 * L, 0.28 * L);
    group.add(fin);

    rcsSockets.push(
      { pos: [side * 0.49 * L, 0, -0.29 * L], dir: [side, 0, -0.3], side },
      { pos: [side * 0.49 * L, 0, 0.02 * L], dir: [side, 0, 0.3], side }
    );
  }

  for (const [nx, ny, nz, nr] of [[-0.145 * L, 0, 0.42 * L, 0.042 * L], [-0.062 * L, 0.012 * L, 0.45 * L, 0.048 * L], [0.062 * L, 0.012 * L, 0.45 * L, 0.048 * L], [0.145 * L, 0, 0.42 * L, 0.042 * L]]) {
    addM(group, cylZ(nr * 1.18, nr * 0.92, 0.1 * L, 12, true), suite.trimMat, nx, ny, nz - 0.03 * L);
    addM(group, new THREE.TorusGeometry(nr * 0.92, nr * 0.16, 8, 16), suite.glowMat, nx, ny, nz + 0.01 * L);
    engineSockets.push({ position: new THREE.Vector3(nx, ny, nz + 0.02 * L), radius: nr });
  }
  return { hullGroup: group, spinParts: [], engineSockets, rcsSockets };
}

// 2. ESV Astraea — Ring-Halo Science Frigate (W : H : L = 0.80 : 0.75 : 1.00)
export function buildRingSurveyorFrigate(spec, suite) {
  const L = spec.length;
  const group = new THREE.Group();
  const spinParts = [];
  const engineSockets = [];
  const rcsSockets = [];

  const noseGeo = cylZ(0.042 * L, 0.125 * L, 0.52 * L, 8);
  noseGeo.scale(1.05, 0.82, 1.0);
  addM(group, noseGeo, suite.material, 0, 0.01 * L, -0.24 * L);

  const aftGeo = cylZ(0.125 * L, 0.105 * L, 0.5 * L, 8);
  aftGeo.scale(1.12, 0.88, 1.0);
  addM(group, aftGeo, suite.material, 0, 0.01 * L, 0.22 * L);

  addM(group, cylZ(0.048 * L, 0.085 * L, 0.32 * L, 6), suite.canopyMat, 0, 0.095 * L, -0.18 * L);
  const ventralPod = addM(group, new THREE.OctahedronGeometry(0.075 * L, 1), suite.accentGlowMat, 0, -0.095 * L, -0.08 * L);
  ventralPod.scale.set(0.75, 0.65, 1.85);

  // Cantilevered Gravimetric Sensor Halo Ring at z = -0.16L (diameter = 0.75L)
  const haloZ = -0.16 * L;
  const haloRadius = 0.365 * L;
  addM(group, new THREE.TorusGeometry(haloRadius, 0.022 * L, 12, 40), suite.material, 0, 0.01 * L, haloZ);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const spoke = addM(group, new THREE.BoxGeometry(0.022 * L, haloRadius * 0.78, 0.036 * L), suite.trimMat, Math.cos(a) * haloRadius * 0.52, 0.01 * L + Math.sin(a) * haloRadius * 0.52, haloZ);
    spoke.rotation.z = a - Math.PI / 2;
  }

  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, 0.01 * L, haloZ);
  addM(rotorGroup, new THREE.TorusGeometry(haloRadius * 0.89, 0.012 * L, 10, 36), suite.glowMat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const node = addM(rotorGroup, new THREE.BoxGeometry(0.028 * L, 0.052 * L, 0.045 * L), i % 2 === 0 ? suite.accentGlowMat : suite.glowMat, Math.cos(a) * haloRadius * 0.88, Math.sin(a) * haloRadius * 0.88, 0);
    node.rotation.z = a;
  }
  group.add(rotorGroup);
  spinParts.push({ mesh: rotorGroup, axis: 'z', baseSpeed: 0.95, scanBoost: 6.5 });

  for (const side of [-1, 1]) {
    const winglet = makeExtrudedWingPlate([[0, -0.06 * L], [side * 0.38 * L, 0.12 * L], [side * 0.35 * L, 0.22 * L], [0, 0.18 * L]], 0.024 * L, suite.material);
    winglet.position.set(side * 0.21 * L, 0, 0.18 * L);
    group.add(winglet);

    addM(group, cylZ(0.056 * L, 0.064 * L, 0.36 * L, 12), suite.trimMat, side * 0.115 * L, 0.008 * L, 0.33 * L);
    addM(group, new THREE.TorusGeometry(0.055 * L, 0.011 * L, 8, 18), suite.glowMat, side * 0.115 * L, 0.008 * L, 0.51 * L);
    engineSockets.push({ position: new THREE.Vector3(side * 0.115 * L, 0.008 * L, 0.52 * L), radius: 0.058 * L });
    rcsSockets.push(
      { pos: [side * 0.38 * L, 0.01 * L, -0.16 * L], dir: [side, 0, -0.25], side },
      { pos: [side * 0.39 * L, 0, 0.24 * L], dir: [side, 0, 0.25], side }
    );
  }
  return { hullGroup: group, spinParts, engineSockets, rcsSockets };
}

// 3. ESV Heliopause — Heavy Drone-Carrier Cruiser (W : H : L = 0.42 : 0.58 : 1.00)
export function buildHeavyDroneCarrier(spec, suite) {
  const L = spec.length;
  const group = new THREE.Group();
  const spinParts = [];
  const engineSockets = [];
  const rcsSockets = [];

  addM(group, new THREE.BoxGeometry(0.22 * L, 0.2 * L, 0.84 * L), suite.material, 0, 0, 0.03 * L);
  addM(group, cylZ(0.065 * L, 0.135 * L, 0.28 * L, 6), suite.accentGlowMat, 0, 0, -0.38 * L);

  const keel = makeExtrudedWingPlate([[-0.18 * L, -0.22 * L], [0.18 * L, -0.06 * L], [0.24 * L, 0.32 * L], [-0.12 * L, 0.35 * L]], 0.052 * L, suite.material);
  keel.rotation.z = Math.PI / 2;
  keel.position.set(0, 0.21 * L, 0.06 * L);
  group.add(keel);

  addM(group, new THREE.BoxGeometry(0.095 * L, 0.055 * L, 0.22 * L), suite.canopyMat, 0, 0.32 * L, -0.04 * L);

  const dishRotor = new THREE.Group();
  dishRotor.position.set(0, 0.41 * L, 0.05 * L);
  addM(dishRotor, new THREE.BoxGeometry(0.16 * L, 0.018 * L, 0.032 * L), suite.glowMat);
  group.add(dishRotor);
  spinParts.push({ mesh: dishRotor, axis: 'y', baseSpeed: 1.6, scanBoost: 4.5 });

  for (const side of [-1, 1]) {
    addM(group, new THREE.BoxGeometry(0.11 * L, 0.13 * L, 0.52 * L), suite.material, side * 0.165 * L, -0.015 * L, 0.02 * L);
    addM(group, new THREE.BoxGeometry(0.022 * L, 0.075 * L, 0.36 * L), suite.glowMat, side * 0.222 * L, -0.015 * L, 0.01 * L);
    rcsSockets.push(
      { pos: [side * 0.22 * L, 0.04 * L, -0.26 * L], dir: [side, 0, -0.25], side },
      { pos: [side * 0.22 * L, -0.04 * L, 0.28 * L], dir: [side, 0, 0.25], side }
    );
  }

  for (const nx of [-0.072 * L, 0.072 * L]) {
    for (const ny of [0.068 * L, 0, -0.068 * L]) {
      const nr = 0.033 * L;
      addM(group, cylZ(nr * 1.15, nr * 0.88, 0.09 * L, 10), suite.trimMat, nx, ny, 0.46 * L);
      addM(group, new THREE.TorusGeometry(nr * 0.9, nr * 0.18, 6, 14), suite.glowMat, nx, ny, 0.505 * L);
      engineSockets.push({ position: new THREE.Vector3(nx, ny, 0.515 * L), radius: nr * 1.05 });
    }
  }
  return { hullGroup: group, spinParts, engineSockets, rcsSockets };
}

export function createPlayableShipAssembly(shipId = 'astraea') {
  const spec = PLAYABLE_SHIPS[shipId] || PLAYABLE_SHIPS.astraea;
  const suite = bakeHardSurfacePbrSuite(spec.id, spec.palette);

  let built;
  if (spec.id === 'swiftwing') {
    built = buildForwardSweptInterceptor(spec, suite);
  } else if (spec.id === 'heliopause') {
    built = buildHeavyDroneCarrier(spec, suite);
  } else {
    built = buildRingSurveyorFrigate(spec, suite);
  }

  const root = new THREE.Group();
  root.name = `vessel_${spec.id}`;
  root.add(built.hullGroup);

  // Dual ship key & rim fill lights so hull armor plates gleam against deep space
  const shipRimLight = new THREE.PointLight(spec.palette.plumeFull, 2.55, spec.length * 4.2, 1.35);
  shipRimLight.position.set(0, spec.length * 0.42, spec.length * 0.28);
  const dorsalFill = new THREE.PointLight(0xeef6ff, 1.65, spec.length * 3.8, 1.4);
  dorsalFill.position.set(spec.length * 0.28, spec.length * 0.55, -spec.length * 0.18);
  root.add(shipRimLight, dorsalFill);

  return {
    root,
    hullGroup: built.hullGroup,
    spinParts: built.spinParts,
    engineSockets: built.engineSockets,
    rcsSockets: built.rcsSockets,
    spec,
  };
}
