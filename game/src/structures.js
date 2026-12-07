// Space structures: 410m Multi-Bay Meridian Ark + Twin Box-Habitat Rings + Shuttles, Relay Sats & Obsidian Relics.
import * as THREE from 'three';
import { createSeededRng } from './rng.js';
import { createRadialGlowSprite, sharedShipRimUniform } from './shipMesh.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from './modelRegistry.js';

let stationMatCache = null;

function addStructRim(mat, key) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = sharedShipRimUniform;
    shader.fragmentShader = `uniform vec3 uRimColor;\n` + shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `gl_FragColor.rgb += uRimColor * pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 3.8) * 0.48;\n#include <tonemapping_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `struct_${key}`;
  return mat;
}

function getStationMaterials() {
  if (stationMatCache) return stationMatCache;
  const size = 1024, colC = document.createElement('canvas'), bmpC = document.createElement('canvas'), emiC = document.createElement('canvas');
  colC.width = bmpC.width = emiC.width = colC.height = bmpC.height = emiC.height = size;
  const col = colC.getContext('2d'), bmp = bmpC.getContext('2d'), emi = emiC.getContext('2d');
  const rng = createSeededRng(8088);

  col.fillStyle = '#38414d'; col.fillRect(0, 0, size, size);
  col.fillStyle = '#222831'; col.fillRect(0, 0, size, 156); col.fillRect(0, 868, size, 156);
  bmp.fillStyle = '#808080'; bmp.fillRect(0, 0, size, size);
  emi.fillStyle = '#000000'; emi.fillRect(0, 0, size, size);

  // Clean low-saturation architectural armor plates (zero noisy speckle!)
  for (let py = 160; py < 860; py += 140) {
    for (let px = 0; px < size; px += 256) {
      col.fillStyle = ((px + py) % 512 === 0) ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      col.fillRect(px + 4, py + 4, 248, 132);
    }
  }
  col.strokeStyle = 'rgba(14, 18, 24, 0.72)'; col.lineWidth = 4;
  bmp.strokeStyle = '#484848'; bmp.lineWidth = 4;
  for (let x = 256; x < size; x += 256) {
    for (const g of [col, bmp]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, size); g.stroke(); }
  }

  // Crisp, bold horizontal multi-deck #ffd9a0 warm-gold living-quarter window bands (HDR soft bloom!)
  for (const wy of [224, 336, 496, 616, 756]) {
    for (const g of [col, bmp]) { g.beginPath(); g.moveTo(0, wy - 18); g.lineTo(size, wy - 18); g.stroke(); }
    for (let x = 20; x < size - 36; x += 48) {
      const roll = rng.next();
      col.fillStyle = '#121821'; col.fillRect(x - 2, wy - 2, 34, 14);
      if (roll > 0.16) {
        const br = 0.72 + rng.next() * 0.28;
        emi.fillStyle = roll > 0.92
          ? `rgb(${Math.round(145 * br)},${Math.round(230 * br)},${Math.round(255 * br)})`
          : `rgb(${Math.round(255 * br)},${Math.round(217 * br)},${Math.round(156 * br)})`;
        emi.fillRect(x, wy, 30, 10);
      }
    }
  }

  // Deep mirror-blue gridded photovoltaic solar array canvas
  const solC = document.createElement('canvas'); solC.width = solC.height = 512;
  const sol = solC.getContext('2d');
  sol.fillStyle = '#0d2342'; sol.fillRect(0, 0, 512, 512);
  sol.strokeStyle = 'rgba(110, 175, 235, 0.36)'; sol.lineWidth = 2;
  for (let i = 0; i <= 512; i += 32) {
    sol.beginPath(); sol.moveTo(i, 0); sol.lineTo(i, 512); sol.stroke();
    sol.beginPath(); sol.moveTo(0, i); sol.lineTo(512, i); sol.stroke();
  }
  sol.strokeStyle = 'rgba(210, 235, 255, 0.55)'; sol.lineWidth = 4;
  sol.beginPath(); sol.moveTo(0, 256); sol.lineTo(512, 256); sol.stroke();

  const mkTex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  stationMatCache = {
    hullMat: addStructRim(new THREE.MeshStandardMaterial({
      map: mkTex(colC, true), bumpMap: mkTex(bmpC, false), bumpScale: 0.04,
      emissive: new THREE.Color(0xffffff), emissiveMap: mkTex(emiC, true), emissiveIntensity: 2.75,
      metalness: 0.74, roughness: 0.36, side: THREE.DoubleSide,
    }), 'ark_hull'),
    darkTrim: addStructRim(new THREE.MeshStandardMaterial({ color: 0x22272f, metalness: 0.85, roughness: 0.32, side: THREE.DoubleSide }), 'ark_trim'),
    tankMat: addStructRim(new THREE.MeshStandardMaterial({ color: 0xb6bec7, metalness: 0.68, roughness: 0.34 }), 'ark_tank'),
    solarMat: new THREE.MeshStandardMaterial({ map: mkTex(solC, true), emissive: 0x061428, emissiveIntensity: 0.25, metalness: 0.92, roughness: 0.12, side: THREE.DoubleSide }),
    goldFoilMat: new THREE.MeshStandardMaterial({ color: 0xb88b3c, metalness: 0.90, roughness: 0.24, side: THREE.DoubleSide }),
    // Smooth dark obsidian Precursor material (roughness 0.18, zero flatShading) + crisp cyan-gold energy inlays
    obsidianMat: addStructRim(new THREE.MeshStandardMaterial({ color: 0x0b0e14, metalness: 0.88, roughness: 0.18, side: THREE.DoubleSide }), 'obsidian'),
    precursorCyanMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 2.25, 2.65), toneMapped: false }),
    precursorGoldMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.35, 1.55, 0.55), toneMapped: false }),
  };
  return stationMatCache;
}

function addS(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }

// 1. Orbital Sanctuary Station — The Meridian Ark (H = 410m, Twin Box-Section Habitat Rings +Approach Lights +4 Shuttles)
export function buildMeridianArkStation(stationSpec) {
  const mats = getStationMaterials();
  const H = 410;
  const root = new THREE.Group();
  root.position.fromArray(stationSpec.position);

  const glbClone = MODEL_REGISTRY.station_ark?.source === 'glb' ? getRegisteredGlbClone('station_ark') : null;
  const wheels = [];
  let dockPortPos = null;
  if (glbClone) {
    root.add(glbClone);
    glbClone.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    const habRing = glbClone.getObjectByName('HAB_RING');
    if (habRing) wheels.push({ group: habRing, speed: 0.16 });
    const dockPortNode = glbClone.getObjectByName('DOCK_PORT');
    if (dockPortNode) {
      dockPortPos = root.worldToLocal(dockPortNode.getWorldPosition(new THREE.Vector3()));
    } else {
      dockPortPos = new THREE.Vector3(0, 26, 19);
    }
  } else {
    // Multi-bay articulated industrial spine: central truss core, command tower, fuel spheres & cargo racks
    addS(root, new THREE.CylinderGeometry(0.032 * H, 0.042 * H, H * 0.96, 8, 1), mats.darkTrim);
    for (let b = -3; b <= 3; b++) {
      addS(root, new THREE.BoxGeometry(0.095 * H, 0.068 * H, 0.095 * H), b % 2 === 0 ? mats.hullMat : mats.darkTrim, 0, b * 0.11 * H, 0);
    }
    addS(root, new THREE.CylinderGeometry(0.012 * H, 0.055 * H, 0.16 * H, 8), mats.hullMat, 0, 0.52 * H, 0);
    addS(root, new THREE.CylinderGeometry(0.003 * H, 0.008 * H, 0.14 * H, 6), mats.darkTrim, 0, 0.64 * H, 0);
    addS(root, new THREE.CylinderGeometry(0.052 * H, 0.018 * H, 0.14 * H, 8), mats.darkTrim, 0, -0.52 * H, 0);

    // Spherical cryo-deuterium storage cluster around lower spine
    for (let t = 0; t < 6; t++) {
      const a = (t / 6) * Math.PI * 2;
      addS(root, new THREE.SphereGeometry(0.034 * H, 18, 14), mats.tankMat, Math.cos(a) * 0.078 * H, -0.22 * H, Math.sin(a) * 0.078 * H);
    }

    // Twin Counter-Rotating 16-Segment Box-Section Habitat Rings!
    for (const cfg of [
      { y: -0.06 * H, radius: 0.275 * H, w: 0.052 * H, h: 0.038 * H, speed: 0.18 },
      { y: 0.24 * H, radius: 0.205 * H, w: 0.042 * H, h: 0.032 * H, speed: -0.26 },
    ]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.y = cfg.y;
      const segs = 16;
      const chord = 2 * cfg.radius * Math.tan(Math.PI / segs) * 0.92;
      addS(wheelGroup, new THREE.TorusGeometry(cfg.radius * 0.90, cfg.h * 0.16, 6, 48), mats.darkTrim).rotation.x = Math.PI / 2;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const mod = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, chord), mats.hullMat);
        mod.position.set(Math.cos(a) * cfg.radius, 0, Math.sin(a) * cfg.radius);
        mod.rotation.y = -a;
        wheelGroup.add(mod);
      }
      for (let i = 0; i < 4; i++) {
        const spk = addS(wheelGroup, new THREE.BoxGeometry(cfg.radius * 1.88, cfg.h * 0.28, cfg.h * 0.28), mats.darkTrim);
        spk.rotation.y = (i / 4) * Math.PI;
      }
      root.add(wheelGroup);
      wheels.push({ group: wheelGroup, speed: cfg.speed });
    }

    // 4 Deep Mirror-Blue Gridded Solar Wings
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const wing = addS(root, new THREE.BoxGeometry(0.28 * H, 0.068 * H, 0.005 * H), mats.solarMat, Math.cos(ang) * 0.21 * H, -0.35 * H, Math.sin(ang) * 0.21 * H);
      wing.rotation.y = -ang;
    }
  }

  // Translucent Docking Bay + Sequential Approach Guide Light Corridor
  const shieldUniforms = { uTime: { value: 0 } };
  const shieldMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: shieldUniforms,
    vertexShader: `varying vec2 vC; void main(){ vC=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vC; uniform float uTime; void main(){ float r=length(vC); if(r>1.0) discard; float rim=smoothstep(0.74,0.99,r), rings=(0.5+0.5*sin(r*28.0-uTime*3.2))*smoothstep(0.25,0.88,r); gl_FragColor=vec4(vec3(0.28,0.86,1.08),(0.018+0.03*rings+0.36*pow(rim,2.0))*(1.0-smoothstep(0.96,1.0,r))); }`,
  });
  const dockBayGroup = new THREE.Group();
  if (glbClone && dockPortPos) {
    dockBayGroup.position.copy(dockPortPos);
    addS(dockBayGroup, new THREE.CircleGeometry(23.5, 48), shieldMat);
  } else {
    dockBayGroup.position.set(0, 0.09 * H, 0.12 * H);
    addS(dockBayGroup, new THREE.BoxGeometry(0.15 * H, 0.10 * H, 0.06 * H), mats.darkTrim, 0, 0, -0.045 * H);
    addS(dockBayGroup, new THREE.TorusGeometry(0.085 * H, 0.008 * H, 8, 36), mats.hullMat);
    addS(dockBayGroup, new THREE.CircleGeometry(0.082 * H, 40), shieldMat);
  }

  const approachSprites = [];
  const laneX = glbClone ? 25.5 : 0.058 * H;
  const laneY = glbClone ? 0.0 : -0.038 * H;
  for (let k = 0; k < 7; k++) {
    for (const side of [-1, 1]) {
      const zOut = glbClone ? (24.5 + k * 11.5) : (0.02 * H + k * 0.026 * H);
      addS(dockBayGroup, new THREE.BoxGeometry(0.8, 0.8, 6.0), mats.darkTrim, side * laneX, laneY, zOut);
      const sp = createRadialGlowSprite(0x46ffd2, 5.2, 5.2, 0.75);
      sp.position.set(side * laneX, laneY, zOut);
      dockBayGroup.add(sp);
      approachSprites.push({ sp, idx: k });
    }
  }
  root.add(dockBayGroup);

  // 4 Orbiting Micro-Shuttles (~4.6m) providing unmistakable scale reference around the 410m station!
  const shuttles = [];
  for (let i = 0; i < 4; i++) {
    const sh = new THREE.Group();
    addS(sh, new THREE.BoxGeometry(1.6, 1.0, 4.6), mats.tankMat);
    addS(sh, new THREE.BoxGeometry(3.4, 0.25, 1.8), mats.darkTrim, 0, 0, 0.6);
    const plume = createRadialGlowSprite(i % 2 === 0 ? 0x62eeff : 0xffcb78, 3.8, 3.8, 0.88);
    plume.position.set(0, 0, 2.6);
    sh.add(plume);
    root.add(sh);
    shuttles.push({
      mesh: sh,
      orbitR: (0.34 + (i % 2) * 0.065) * H,
      yBase: (-0.08 + i * 0.11) * H,
      speed: (i % 2 === 0 ? 1 : -1) * (0.11 + i * 0.025),
      phase: (i / 4) * Math.PI * 2,
    });
  }

  return {
    root, dockBayGroup, data: stationSpec,
    update(dt, elapsed) {
      for (const w of wheels) w.group.rotation.y += w.speed * dt;
      shieldUniforms.uTime.value = elapsed;
      const wave = (elapsed * 4.5) % 7;
      for (const a of approachSprites) {
        const d = Math.abs(((7 - a.idx + wave) % 7) - 3.5);
        a.sp.material.opacity = 0.18 + 0.72 * Math.max(0, 1 - d * 0.55);
      }
      for (const s of shuttles) {
        const ang = s.phase + elapsed * s.speed;
        const x = Math.cos(ang) * s.orbitR, z = Math.sin(ang) * s.orbitR;
        s.mesh.position.set(x, s.yBase + Math.sin(elapsed * 0.6 + s.phase) * 8, z);
        s.mesh.rotation.set(0, -ang + (s.speed > 0 ? 0 : Math.PI), 0.15 * Math.sign(s.speed));
      }
    },
  };
}

export function buildOrbitalRelaySatellite(satSpec) {
  const mats = getStationMaterials(), S = 18, root = new THREE.Group();
  root.position.fromArray(satSpec.position);
  const glbClone = MODEL_REGISTRY.relay_satellite?.source === 'glb' ? getRegisteredGlbClone('relay_satellite') : null;
  const wingPivot = new THREE.Group();
  const beaconMat = new THREE.MeshBasicMaterial({ color: satSpec.repaired ? new THREE.Color(0.3, 2.6, 1.7) : new THREE.Color(2.6, 0.3, 0.25), toneMapped: false });
  const beaconSprite = createRadialGlowSprite(satSpec.repaired ? 0x3effc8 : 0xff3b3b, 7.8, 7.8, 0.78);
  const glbCoreMats = [];

  if (glbClone) {
    root.add(glbClone);
    glbClone.updateMatrixWorld(true);
    glbClone.traverse((c) => {
      if (c.isMesh && c.material && /glow_core/i.test(c.material.name || '')) {
        const cm = c.material.clone();
        cm.emissive.setHex(satSpec.repaired ? 0x2ef5b8 : 0xff3b3b);
        cm.color.setHex(satSpec.repaired ? 0x5effd2 : 0xff6258);
        c.material = cm;
        glbCoreMats.push(cm);
      }
    });
    const beaconNode = glbClone.getObjectByName('BEACON_LIGHT');
    if (beaconNode) {
      beaconSprite.position.set(0, 0, 0);
      beaconNode.add(beaconSprite);
    } else {
      beaconSprite.position.set(0, 3.0, 0);
      root.add(beaconSprite);
    }
  } else {
    addS(root, new THREE.CylinderGeometry(0.15 * S, 0.15 * S, 0.56 * S, 8, 1), mats.goldFoilMat);
    addS(root, new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), new THREE.Vector2(0.18 * S, 0.04 * S), new THREE.Vector2(0.32 * S, 0.14 * S)], 20), mats.tankMat, 0, 0.3 * S, 0);
    addS(root, new THREE.CylinderGeometry(0.018 * S, 0.026 * S, 0.26 * S, 6, 1), mats.darkTrim, 0, 0.42 * S, 0);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      addS(wingPivot, new THREE.BoxGeometry(0.38 * S, 0.11 * S, 0.012 * S), mats.solarMat, Math.cos(ang) * 0.30 * S, 0, Math.sin(ang) * 0.30 * S).rotation.y = -ang;
    }
    root.add(wingPivot);
    addS(root, new THREE.SphereGeometry(0.075 * S, 12, 10), beaconMat, 0, 0.56 * S, 0);
    beaconSprite.position.y = 0.56 * S;
    root.add(beaconSprite);
  }
  if (!satSpec.repaired) root.rotation.set(-0.2, 0, 0.34);

  return {
    root, data: satSpec,
    setRepaired(flag) {
      satSpec.repaired = flag;
      if (flag) {
        beaconMat.color.setRGB(0.3, 2.6, 1.7);
        beaconSprite.material.color.setHex(0x3effc8);
        for (const cm of glbCoreMats) { cm.emissive.setHex(0x2ef5b8); cm.color.setHex(0x5effd2); }
        root.rotation.set(0, root.rotation.y, 0);
      } else {
        beaconMat.color.setRGB(2.6, 0.3, 0.25);
        beaconSprite.material.color.setHex(0xff3b3b);
        for (const cm of glbCoreMats) { cm.emissive.setHex(0xff3b3b); cm.color.setHex(0xff6258); }
      }
    },
    update(dt, elapsed) {
      if (satSpec.repaired) { wingPivot.rotation.y += dt * 0.45; root.rotation.y += dt * 0.18; beaconSprite.material.opacity = 0.75; }
      else { wingPivot.rotation.y += dt * 0.06; beaconSprite.material.opacity = 0.22 + 0.68 * (0.5 + 0.5 * Math.sin(elapsed * 7.2)); }
    },
  };
}

// 3. Colossal Smooth Dark-Obsidian Precursor Megastructures (Dyson Arc & Prime Astrolabe Vault)
export function buildPrecursorMegastructure(siteSpec) {
  const mats = getStationMaterials(), root = new THREE.Group(), movers = [];
  root.position.fromArray(siteSpec.position);

  if (siteSpec.kind === 'wreck') {
    const hull = addS(root, new THREE.CylinderGeometry(5.2, 7.8, 28, 12, 1), mats.darkTrim);
    hull.rotation.set(0.42, 0, 1.12);
    addS(root, new THREE.BoxGeometry(24, 5.2, 0.6), mats.solarMat, 8, 5, -3).rotation.set(0.4, 0.3, -0.6);
    movers.push({ mesh: addS(root, new THREE.OctahedronGeometry(3.2, 1), mats.precursorCyanMat, -4, 3, 2), axis: 'y', speed: 1.4 });
  } else if (siteSpec.kind === 'dyson_ring') {
    const R = siteSpec.radius || 255;
    for (const [start, end] of [[0.12, 1.62], [2.05, 3.68], [4.22, 5.82]]) {
      const arcGroup = new THREE.Group();
      arcGroup.rotation.set(0.35, 0, start);
      addS(arcGroup, new THREE.TorusGeometry(R, 16.5, 16, 48, end - start), mats.obsidianMat);
      addS(arcGroup, new THREE.TorusGeometry(R * 0.935, 1.1, 8, 48, end - start), mats.precursorCyanMat);
      addS(arcGroup, new THREE.TorusGeometry(R * 1.062, 0.85, 8, 48, end - start), mats.precursorGoldMat);
      root.add(arcGroup);
    }
    const innerGyro = new THREE.Group();
    addS(innerGyro, new THREE.TorusGeometry(R * 0.46, 5.5, 16, 56), mats.obsidianMat);
    addS(innerGyro, new THREE.TorusGeometry(R * 0.438, 0.8, 8, 56), mats.precursorGoldMat);
    root.add(innerGyro);
    movers.push({ mesh: innerGyro, axis: 'y', speed: 0.32 });
    movers.push({ mesh: addS(root, new THREE.OctahedronGeometry(22, 2), mats.obsidianMat), axis: 'x', speed: 0.55 });
    root.add(createRadialGlowSprite(0x52e8ff, 72, 72, 0.36));
  } else {
    // Prime Precursor Astrolabe Vault: colossal nested smooth obsidian monolith rings + fine cyan-gold energy inlays
    const R = siteSpec.radius || 205, axes = ['x', 'y', 'z'];
    for (let i = 0; i < 3; i++) {
      const rr = R * (1.0 - i * 0.22), rg = new THREE.Group();
      addS(rg, new THREE.TorusGeometry(rr, 9.5 - i * 1.5, 18, 64), mats.obsidianMat);
      addS(rg, new THREE.TorusGeometry(rr - (9.2 - i * 1.5), 0.95, 8, 64), i % 2 === 0 ? mats.precursorCyanMat : mats.precursorGoldMat);
      addS(rg, new THREE.TorusGeometry(rr + (9.2 - i * 1.5), 0.75, 8, 64), mats.precursorGoldMat);
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        const spire = addS(rg, new THREE.BoxGeometry(4.5, 22 - i * 3, 12), mats.obsidianMat, Math.cos(a) * rr, Math.sin(a) * rr, 0);
        spire.rotation.z = a;
      }
      root.add(rg);
      movers.push({ mesh: rg, axis: axes[i], speed: (i % 2 === 0 ? 1 : -1) * (0.28 + i * 0.14) });
    }
    const core = new THREE.Group();
    addS(core, new THREE.OctahedronGeometry(28, 0), mats.obsidianMat);
    addS(core, new THREE.OctahedronGeometry(14, 1), mats.precursorCyanMat);
    root.add(core);
    movers.push({ mesh: core, axis: 'y', speed: 0.85 });
    root.add(createRadialGlowSprite(0x54ecff, 88, 88, 0.42));
  }

  return { root, data: siteSpec, update(dt) { for (const m of movers) m.mesh.rotation[m.axis] += m.speed * dt; } };
}
