// VFX #4: 3D Expanding Spherical Holographic Pulse-Scan Wave + persistent contour rings & HUD waveform target locks.

import * as THREE from 'three';
import { GAME_CONFIG } from './config.js';

export function createHolographicPulseScanner(worldScene) {
  const root = new THREE.Group();
  root.visible = false;
  worldScene.add(root);

  const highlightContainer = new THREE.Group();
  worldScene.add(highlightContainer);

  const fresnelMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uOpacity: { value: 0.4 } },
    vertexShader: `varying vec3 vN,vV,vL; void main(){ vL=position; vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `varying vec3 vN,vV,vL; uniform float uOpacity; void main(){ float rim=pow(1.0-abs(dot(vN,vV)),1.9); float b=step(0.84,fract(vL.y*9.0)); gl_FragColor=vec4(mix(vec3(0.18,0.88,1.0),vec3(0.65,0.98,1.0),b),(rim*0.78+b*0.24)*uOpacity); }`,
  });
  root.add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), fresnelMat));
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x58f5ff, transparent: true, opacity: 0.22, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false });
  root.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.005, 2), wireMat));
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xa6fcff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const eqRing = new THREE.Mesh(new THREE.RingGeometry(0.955, 1.0, 64), ringMat);
  eqRing.rotation.x = Math.PI / 2;
  root.add(eqRing);

  let active = false;
  let radius = 0;
  let maxRadius = GAME_CONFIG.scanMaxRadius;
  let cooldown = 0;
  const pingedThisWave = new Set();
  const contourLocks = [];

  function spawnTargetContourRing(targetKey, worldPos, baseScale, label, yieldTag, toneHex = 0x54f6ff) {
    const existing = contourLocks.find((c) => c.key === targetKey);
    if (existing) {
      existing.ttl = 7.5;
      return;
    }

    const g = new THREE.Group();
    g.position.copy(worldPos);
    const matA = new THREE.MeshBasicMaterial({
      color: toneHex, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const tube = Math.min(1.05, Math.max(0.32, baseScale * 0.01));
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(baseScale, tube, 8, 44), matA);
    r1.rotation.x = Math.PI / 2 + 0.28;
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(baseScale * 0.86, tube * 0.78, 8, 40), matA);
    r2.rotation.y = 0.55;
    g.add(r1, r2);
    highlightContainer.add(g);

    contourLocks.push({
      key: targetKey,
      group: g,
      r1,
      r2,
      mat: matA,
      pos: worldPos.clone(),
      label,
      yieldTag,
      ttl: 7.5,
      maxTtl: 7.5,
    });
  }

  return {
    get isScanning() {
      return active;
    },
    get currentRadius() {
      return radius;
    },
    get activeLocks() {
      return contourLocks;
    },
    emitHolographicScanWave(originPos, shipSpec) {
      if (cooldown > 0) return false;
      active = true;
      radius = 5;
      maxRadius = GAME_CONFIG.scanMaxRadius * shipSpec.scanRadiusMult;
      cooldown = GAME_CONFIG.scanCooldown;
      pingedThisWave.clear();
      root.position.copy(originPos);
      root.visible = true;
      return true;
    },
    updatePulseScannerLock(dt, sectorRuntime, campaign, recordDiscoveryFn, callouts, audio) {
      if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);

      // Animate persistent 3D holographic contour scan rings
      for (let i = contourLocks.length - 1; i >= 0; i--) {
        const c = contourLocks[i];
        c.ttl -= dt;
        if (c.ttl <= 0) {
          highlightContainer.remove(c.group);
          contourLocks.splice(i, 1);
          continue;
        }
        c.r1.rotation.z += dt * 0.95;
        c.r2.rotation.x -= dt * 1.15;
        c.mat.opacity = 0.42 * Math.min(1, c.ttl / 1.4);
      }

      if (!active) return;

      radius += GAME_CONFIG.scanExpandSpeed * dt;
      root.scale.setScalar(radius);
      root.rotation.y += dt * 0.65;
      const fade = Math.max(0, 1.0 - radius / maxRadius);
      fresnelMat.uniforms.uOpacity.value = 0.44 * fade;
      wireMat.opacity = 0.2 * fade;
      ringMat.opacity = 0.78 * fade;

      const origin = root.position;
      const tryPing = (id, pos, hitDist, ringR, label, tag, hex, onNew) => {
        if (hitDist <= radius && !pingedThisWave.has(id)) {
          pingedThisWave.add(id);
          spawnTargetContourRing(id, pos, ringR, label, tag, hex);
          onNew?.();
        }
      };

      for (const p of sectorRuntime.planets) {
        tryPing(p.data.id, p.root.position, Math.max(0, origin.distanceTo(p.root.position) - p.data.radius), p.data.radius * 1.24, p.data.name, 'SLINGSHOT WELL', 0x5ef8ff, () => {
          if (!p.data.discovered) {
            p.data.discovered = true;
            const gained = recordDiscoveryFn(campaign, p.data.id, p.data.name, p.data.discoveryNote, p.data.dataValue, false);
            if (gained > 0) callouts?.spawn(p.root.position, `SCAN LOCKED · +${gained} TB`, 'gold');
            audio?.playDiscoveryChime?.();
          }
        });
      }
      for (const sat of sectorRuntime.satellites) {
        tryPing(sat.data.id, sat.root.position, origin.distanceTo(sat.root.position), 19, sat.data.name, sat.data.repaired ? 'ONLINE' : 'REPAIR [E/F]', sat.data.repaired ? 0x48ffc8 : 0xffb84d);
      }
      for (const mega of sectorRuntime.megastructures) {
        tryPing(mega.data.id, mega.root.position, Math.max(0, origin.distanceTo(mega.root.position) - (mega.data.radius || 20)), (mega.data.radius || 24) * 1.12, mega.data.name, 'PRECURSOR SITE', 0xffd35c, () => {
          if (!mega.data.discovered) {
            mega.data.discovered = true;
            const gained = recordDiscoveryFn(campaign, mega.data.id, mega.data.name, mega.data.discoveryNote, mega.data.dataValue, true);
            if (gained > 0) callouts?.spawn(mega.root.position, `RELIC SCANNED · +${gained} TB`, 'gold');
            audio?.playDiscoveryChime?.();
          }
        });
      }
      for (const gate of sectorRuntime.stargates) {
        tryPing(gate.data.id, gate.root.position, origin.distanceTo(gate.root.position), 52, gate.data.name.split('→')[0].trim(), gate.data.active ? 'VORTEX ACTIVE' : 'DORMANT CONDUIT', 0x78f6ff);
      }
      for (const res of sectorRuntime.resourceNodes) {
        if (res.data.remaining > 0.08) tryPing(res.data.id, res.root.position, origin.distanceTo(res.root.position), 22, res.data.name, `+${res.data.fuelYield} FUEL`, 0x4ef8ff);
      }
      if (radius >= maxRadius) { active = false; root.visible = false; }
    },
    clearSectorHighlights() {
      active = false; root.visible = false;
      while (contourLocks.length) highlightContainer.remove(contourLocks.pop().group);
    },
  };
}
