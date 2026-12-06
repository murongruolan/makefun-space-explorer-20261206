// Space structures: The Meridian Ark twin-centrifuge station, Orbital Relay Satellites & Precursor Megastructures.

import * as THREE from 'three';
import { createRadialGlowSprite } from './shipMesh.js';

let stationMatCache = null;

function getStationMaterials() {
  if (stationMatCache) return stationMatCache;
  const size = 1024, colC = document.createElement('canvas'), bmpC = document.createElement('canvas'), emiC = document.createElement('canvas');
  colC.width = bmpC.width = emiC.width = colC.height = bmpC.height = emiC.height = size;
  const col = colC.getContext('2d'), bmp = bmpC.getContext('2d'), emi = emiC.getContext('2d');

  col.fillStyle = '#cfdbe8'; col.fillRect(0, 0, size, size);
  col.fillStyle = '#253852'; col.fillRect(0, 0, size, 180); col.fillRect(0, 820, size, 204);
  bmp.fillStyle = '#808080'; bmp.fillRect(0, 0, size, size);
  emi.fillStyle = '#000000'; emi.fillRect(0, 0, size, size);
  col.strokeStyle = 'rgba(12, 24, 42, 0.6)'; col.lineWidth = 3;
  bmp.strokeStyle = '#2a2a2a'; bmp.lineWidth = 4;

  for (let y = 64; y < size; y += 96) {
    for (const g of [col, bmp]) { g.beginPath(); g.moveTo(0, y); g.lineTo(size, y); g.stroke(); }
    for (let x = 24; x < size; x += 64) {
      if (y >= 240 && y <= 760) {
        emi.fillStyle = (x + y) % 128 === 0 ? '#68f3ff' : '#ffd57a';
        emi.fillRect(x, y - 28, 36, 12);
        col.fillStyle = '#102844'; col.fillRect(x - 2, y - 30, 40, 16);
      }
    }
  }
  const mkTex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  stationMatCache = {
    hullMat: new THREE.MeshStandardMaterial({ map: mkTex(colC, true), bumpMap: mkTex(bmpC, false), bumpScale: 0.14, emissive: new THREE.Color(0xffffff), emissiveMap: mkTex(emiC, true), emissiveIntensity: 1.5, metalness: 0.68, roughness: 0.34, side: THREE.DoubleSide }),
    darkTrim: new THREE.MeshStandardMaterial({ color: 0x1e2e44, metalness: 0.84, roughness: 0.28, side: THREE.DoubleSide }),
    solarMat: new THREE.MeshStandardMaterial({ color: 0x164488, emissive: 0x0b2a5e, emissiveIntensity: 0.65, metalness: 0.88, roughness: 0.18, side: THREE.DoubleSide }),
    goldFoilMat: new THREE.MeshStandardMaterial({ color: 0xe6ac3c, emissive: 0x452804, emissiveIntensity: 0.45, metalness: 0.92, roughness: 0.24, side: THREE.DoubleSide }),
    precursorStoneMat: new THREE.MeshStandardMaterial({ color: 0x1b1e2b, metalness: 0.78, roughness: 0.32, side: THREE.DoubleSide }),
    precursorGlyphMat: new THREE.MeshStandardMaterial({ color: 0x54f6ff, emissive: 0x48e8ff, emissiveIntensity: 2.3, roughness: 0.15, side: THREE.DoubleSide }),
  };
  return stationMatCache;
}

function addS(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }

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

  const shieldUniforms = { uTime: { value: 0 } };
  const shieldMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: shieldUniforms,
    vertexShader: `varying vec2 vC; void main(){ vC=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vC; uniform float uTime;
      void main(){
        float r = length(vC); if (r > 1.0) discard;
        float rim = smoothstep(0.64, 0.98, r);
        float rings = (0.5 + 0.5 * sin(r * 26.0 - uTime * 3.4)) * smoothstep(0.18, 0.85, r);
        float grid = smoothstep(0.92, 1.0, abs(sin(vC.x * 14.0)) * abs(sin(vC.y * 14.0)));
        float alpha = (0.032 + 0.055 * rings + 0.04 * grid + 0.46 * pow(rim, 1.8)) * (1.0 - smoothstep(0.96, 1.0, r));
        vec3 col = mix(vec3(0.18, 0.78, 1.0), vec3(0.68, 0.98, 1.0), rim);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const dockBayGroup = new THREE.Group();
  dockBayGroup.position.set(0, 0.11 * H, 0.14 * H);
  addS(dockBayGroup, new THREE.TorusGeometry(0.115 * H, 0.013 * H, 10, 36), mats.darkTrim);
  addS(dockBayGroup, new THREE.TorusGeometry(0.105 * H, 0.0045 * H, 8, 36), mats.precursorGlyphMat);
  addS(dockBayGroup, new THREE.CircleGeometry(0.105 * H, 40), shieldMat);
  dockBayGroup.add(createRadialGlowSprite(0x3eeaff, 38, 38, 0.16));
  root.add(dockBayGroup);

  const stationLight = new THREE.PointLight(0x4ee8ff, 2.8, 320, 1.4);
  stationLight.position.set(0, 0.12 * H, 0.2 * H);
  root.add(stationLight);

  return {
    root, data: stationSpec,
    update(dt, elapsed) { for (const w of wheels) w.group.rotation.y += w.speed * dt; shieldUniforms.uTime.value = elapsed; },
  };
}

export function buildOrbitalRelaySatellite(satSpec) {
  const mats = getStationMaterials(), S = 18, root = new THREE.Group();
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
  beaconLight.position.y = 0.58 * S; root.add(beaconLight);
  if (!satSpec.repaired) root.rotation.set(-0.2, 0, 0.34);

  return {
    root, data: satSpec,
    setRepaired(flag) {
      satSpec.repaired = flag;
      const hex = flag ? 0x3effc8 : 0xff3b3b;
      beaconMat.color.setHex(hex); beaconLight.color.setHex(hex);
      if (flag) root.rotation.set(0, root.rotation.y, 0);
    },
    update(dt, elapsed) {
      if (satSpec.repaired) { wingPivot.rotation.y += dt * 0.55; root.rotation.y += dt * 0.22; beaconLight.intensity = 2.4; }
      else { wingPivot.rotation.y += dt * 0.08; beaconLight.intensity = 0.6 + (0.5 + 0.5 * Math.sin(elapsed * 7.5)) * 2.4; }
    },
  };
}

export function buildPrecursorMegastructure(siteSpec) {
  const mats = getStationMaterials(), root = new THREE.Group(), movers = [];
  root.position.fromArray(siteSpec.position);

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
    const coreCrystalMat = new THREE.MeshStandardMaterial({ color: 0x4ae8ff, emissive: 0x1ca8ff, emissiveIntensity: 0.85, roughness: 0.14, metalness: 0.25, transparent: true, opacity: 0.86, flatShading: true });
    const cageMat = new THREE.MeshBasicMaterial({ color: 0x84fbff, wireframe: true, transparent: true, opacity: 0.52 });
    movers.push({ mesh: addS(root, new THREE.OctahedronGeometry(16, 0), coreCrystalMat), axis: 'y', speed: 1.1 });
    movers.push({ mesh: addS(root, new THREE.IcosahedronGeometry(22, 0), cageMat), axis: 'x', speed: -0.65 });
    root.add(createRadialGlowSprite(0x52f2ff, 58, 58, 0.34));
    root.add(new THREE.PointLight(0x64f6ff, 3.6, 280, 1.4));
  }
  return { root, data: siteSpec, update(dt) { for (const m of movers) m.mesh.rotation[m.axis] += m.speed * dt; } };
}
