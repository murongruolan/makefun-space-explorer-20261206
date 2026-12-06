// Space structures: The Meridian Ark twin-centrifuge station, Orbital Relay Satellites & Precursor Megastructures.

import * as THREE from 'three';
import { createRadialGlowSprite } from './shipMesh.js';

let stationMatCache = null;

function getStationMaterials() {
  if (stationMatCache) return stationMatCache;
  const size = 1024;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const emiC = document.createElement('canvas');
  colC.width = bmpC.width = emiC.width = size;
  colC.height = bmpC.height = emiC.height = size;

  const col = colC.getContext('2d');
  const bmp = bmpC.getContext('2d');
  const emi = emiC.getContext('2d');

  col.fillStyle = '#cfdbe8';
  col.fillRect(0, 0, size, size);
  col.fillStyle = '#253852';
  col.fillRect(0, 0, size, 180);
  col.fillRect(0, 820, size, 204);

  bmp.fillStyle = '#808080';
  bmp.fillRect(0, 0, size, size);
  emi.fillStyle = '#000000';
  emi.fillRect(0, 0, size, size);

  // Architectural hull plating & illuminated habitat observation window strips
  col.strokeStyle = 'rgba(12, 24, 42, 0.6)';
  col.lineWidth = 3;
  bmp.strokeStyle = '#2a2a2a';
  bmp.lineWidth = 4;

  for (let y = 64; y < size; y += 96) {
    col.beginPath();
    col.moveTo(0, y);
    col.lineTo(size, y);
    col.stroke();
    bmp.beginPath();
    bmp.moveTo(0, y);
    bmp.lineTo(size, y);
    bmp.stroke();

    for (let x = 24; x < size; x += 64) {
      if (y >= 240 && y <= 760) {
        emi.fillStyle = (x + y) % 128 === 0 ? '#68f3ff' : '#ffd57a';
        emi.fillRect(x, y - 28, 36, 12);
        col.fillStyle = '#102844';
        col.fillRect(x - 2, y - 30, 40, 16);
      }
    }
  }

  const mkTex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const hullMat = new THREE.MeshStandardMaterial({
    map: mkTex(colC, true), bumpMap: mkTex(bmpC, false), bumpScale: 0.14,
    emissive: new THREE.Color(0xffffff), emissiveMap: mkTex(emiC, true), emissiveIntensity: 1.5,
    metalness: 0.68, roughness: 0.34, side: THREE.DoubleSide,
  });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1e2e44, metalness: 0.84, roughness: 0.28, side: THREE.DoubleSide });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x164488, emissive: 0x0b2a5e, emissiveIntensity: 0.65, metalness: 0.88, roughness: 0.18, side: THREE.DoubleSide });
  const goldFoilMat = new THREE.MeshStandardMaterial({ color: 0xe6ac3c, emissive: 0x452804, emissiveIntensity: 0.45, metalness: 0.92, roughness: 0.24, side: THREE.DoubleSide });
  const precursorStoneMat = new THREE.MeshStandardMaterial({ color: 0x1b1e2b, metalness: 0.78, roughness: 0.32, side: THREE.DoubleSide });
  const precursorGlyphMat = new THREE.MeshStandardMaterial({ color: 0x54f6ff, emissive: 0x48e8ff, emissiveIntensity: 2.3, roughness: 0.15, side: THREE.DoubleSide });
  stationMatCache = { hullMat, darkTrim, solarMat, goldFoilMat, precursorStoneMat, precursorGlyphMat };
  return stationMatCache;
}

function addS(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// 1. Orbital Sanctuary Station — The Meridian Ark (W : H : D = 0.54 : 1.00 : 0.54, H = 140m)
export function buildMeridianArkStation(stationSpec) {
  const mats = getStationMaterials();
  const H = 140;
  const root = new THREE.Group();
  root.position.fromArray(stationSpec.position);

  addS(root, new THREE.CylinderGeometry(0.048 * H, 0.062 * H, H, 8, 1), mats.hullMat);
  addS(root, new THREE.OctahedronGeometry(0.085 * H, 1), mats.hullMat, 0, 0.5 * H, 0);
  addS(root, new THREE.OctahedronGeometry(0.072 * H, 1), mats.darkTrim, 0, -0.5 * H, 0);

  const wheels = [];
  for (const cfg of [{ y: -0.08 * H, radius: 0.27 * H, tube: 0.032 * H, speed: 0.36 }, { y: 0.32 * H, radius: 0.205 * H, tube: 0.025 * H, speed: -0.52 }]) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.y = cfg.y;
    addS(wheelGroup, new THREE.TorusGeometry(cfg.radius, cfg.tube, 12, 48), mats.hullMat).rotation.x = Math.PI / 2;
    addS(wheelGroup, new THREE.TorusGeometry(cfg.radius * 0.89, cfg.tube * 0.28, 8, 48), mats.precursorGlyphMat).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const spoke = addS(wheelGroup, new THREE.CylinderGeometry(0.01 * H, 0.012 * H, cfg.radius * 1.92, 6, 1), mats.darkTrim);
      spoke.rotation.set(0, (i / 6) * Math.PI * 2, Math.PI / 2);
    }
    root.add(wheelGroup);
    wheels.push({ group: wheelGroup, speed: cfg.speed });
  }

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    addS(root, new THREE.BoxGeometry(0.22 * H, 0.065 * H, 0.008 * H), mats.solarMat, Math.cos(ang) * 0.17 * H, -0.31 * H, Math.sin(ang) * 0.17 * H).rotation.y = -ang;
  }

  const shieldMat = new THREE.MeshBasicMaterial({ color: 0x35e8ff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const dockBayGroup = new THREE.Group();
  dockBayGroup.position.set(0, 0.11 * H, 0.14 * H);
  addS(dockBayGroup, new THREE.TorusGeometry(0.115 * H, 0.014 * H, 10, 32), mats.darkTrim);
  addS(dockBayGroup, new THREE.CylinderGeometry(0.108 * H, 0.108 * H, 0.09 * H, 24, 1, false), shieldMat).rotation.x = Math.PI / 2;
  dockBayGroup.add(createRadialGlowSprite(0x3eeaff, 46, 46, 0.56));
  root.add(dockBayGroup);

  const stationLight = new THREE.PointLight(0x4ee8ff, 2.8, 320, 1.4);
  stationLight.position.set(0, 0.12 * H, 0.2 * H);
  root.add(stationLight);

  return {
    root, data: stationSpec,
    update(dt, elapsed) {
      for (const w of wheels) w.group.rotation.y += w.speed * dt;
      shieldMat.opacity = 0.2 + 0.09 * Math.sin(elapsed * 3.1);
    },
  };
}

// 2. Orbital Relay Satellites (W : H : D = 0.80 : 1.00 : 0.80)
export function buildOrbitalRelaySatellite(satSpec) {
  const mats = getStationMaterials();
  const S = 18;
  const root = new THREE.Group();
  root.position.fromArray(satSpec.position);

  addS(root, new THREE.CylinderGeometry(0.16 * S, 0.16 * S, 0.56 * S, 8, 1), mats.goldFoilMat);
  addS(root, new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), new THREE.Vector2(0.18 * S, 0.04 * S), new THREE.Vector2(0.32 * S, 0.14 * S)], 18), mats.hullMat, 0, 0.3 * S, 0);
  addS(root, new THREE.CylinderGeometry(0.02 * S, 0.03 * S, 0.24 * S, 6, 1), mats.darkTrim, 0, 0.42 * S, 0);

  const wingPivot = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    addS(wingPivot, new THREE.BoxGeometry(0.34 * S, 0.11 * S, 0.014 * S), mats.solarMat, Math.cos(ang) * 0.28 * S, 0, Math.sin(ang) * 0.28 * S).rotation.y = -ang;
  }
  root.add(wingPivot);

  const beaconMat = new THREE.MeshBasicMaterial({ color: satSpec.repaired ? 0x3effb8 : 0xff3b3b });
  addS(root, new THREE.SphereGeometry(0.095 * S, 12, 10), beaconMat, 0, 0.56 * S, 0);
  const beaconLight = new THREE.PointLight(satSpec.repaired ? 0x3effb8 : 0xff3b3b, 2.2, 110, 1.5);
  beaconLight.position.y = 0.58 * S;
  root.add(beaconLight);
  if (!satSpec.repaired) root.rotation.set(-0.2, 0, 0.34);

  return {
    root, data: satSpec,
    setRepaired(flag) {
      satSpec.repaired = flag;
      const hex = flag ? 0x3effc8 : 0xff3b3b;
      beaconMat.color.setHex(hex);
      beaconLight.color.setHex(hex);
      if (flag) root.rotation.set(0, root.rotation.y, 0);
    },
    update(dt, elapsed) {
      if (satSpec.repaired) {
        wingPivot.rotation.y += dt * 0.55;
        root.rotation.y += dt * 0.22;
        beaconLight.intensity = 2.4;
      } else {
        wingPivot.rotation.y += dt * 0.08;
        beaconLight.intensity = 0.6 + (0.5 + 0.5 * Math.sin(elapsed * 7.5)) * 2.4;
      }
    },
  };
}

// 3. Precursor Dyson Relay Ring, Prime Astrolabe Vault & Derelict Probe Wreck
export function buildPrecursorMegastructure(siteSpec) {
  const mats = getStationMaterials();
  const root = new THREE.Group();
  root.position.fromArray(siteSpec.position);
  const movers = [];

  if (siteSpec.kind === 'wreck') {
    const hull = addS(root, new THREE.CylinderGeometry(5.5, 8.2, 26, 7, 1), mats.darkTrim);
    hull.rotation.set(0.42, 0, 1.12);
    addS(root, new THREE.BoxGeometry(22, 5.5, 0.8), mats.solarMat, 8, 5, -3).rotation.set(0.4, 0.3, -0.6);
    movers.push({ mesh: addS(root, new THREE.OctahedronGeometry(4.2, 0), mats.precursorGlyphMat, -4, 3, 2), axis: 'y', speed: 1.5 });
  } else if (siteSpec.kind === 'dyson_ring') {
    const R = siteSpec.radius || 145;
    for (const [start, end] of [[0.15, 1.55], [2.05, 3.65], [4.25, 5.75]]) {
      addS(root, new THREE.TorusGeometry(R, 11.5, 8, 28, end - start), mats.precursorStoneMat).rotation.set(0.35, 0, start);
      addS(root, new THREE.TorusGeometry(R * 0.92, 2.4, 6, 26, end - start), mats.precursorGlyphMat).rotation.set(0.35, 0, start);
    }
    movers.push({ mesh: addS(root, new THREE.TorusGeometry(R * 0.48, 3.8, 8, 36), mats.goldFoilMat), axis: 'y', speed: 0.42 });
    movers.push({ mesh: addS(root, new THREE.OctahedronGeometry(18, 1), mats.precursorGlyphMat), axis: 'x', speed: 0.75 });
  } else {
    const R = siteSpec.radius || 95, axes = ['x', 'y', 'z'];
    for (let i = 0; i < 3; i++) {
      const rr = R * (1.0 - i * 0.22), rg = new THREE.Group();
      addS(rg, new THREE.TorusGeometry(rr, 4.6 - i * 0.7, 10, 42), mats.goldFoilMat);
      addS(rg, new THREE.TorusGeometry(rr * 0.93, 1.4, 8, 42), mats.precursorGlyphMat);
      root.add(rg);
      movers.push({ mesh: rg, axis: axes[i], speed: (i % 2 === 0 ? 1 : -1) * (0.45 + i * 0.2) });
    }
    movers.push({ mesh: addS(root, new THREE.IcosahedronGeometry(19, 1), mats.precursorGlyphMat), axis: 'y', speed: 1.1 });
    root.add(new THREE.PointLight(0x64f6ff, 3.6, 280, 1.4));
  }
  return { root, data: siteSpec, update(dt) { for (const m of movers) m.mesh.rotation[m.axis] += m.speed * dt; } };
}
