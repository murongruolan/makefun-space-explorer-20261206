// VFX #4: Ultra-thin refractive 3D spherical pulse-scan shell & subtle 1px contour locks.
import * as THREE from 'three';
import { GAME_CONFIG } from './config.js';

export function createHolographicPulseScanner(worldScene) {
  const root = new THREE.Group();
  root.visible = false;
  worldScene.add(root);

  const highlightContainer = new THREE.Group();
  worldScene.add(highlightContainer);

  const fresnelMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uOpacity: { value: 0.20 } },
    vertexShader: `varying vec3 vN,vV; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `varying vec3 vN,vV; uniform float uOpacity; void main(){ float rim=pow(1.0-abs(dot(vN,vV)),3.4); gl_FragColor=vec4(vec3(0.42,0.86,0.96),rim*uOpacity); }`,
  });
  root.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), fresnelMat));
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x6fd8e6, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const eqRing = new THREE.Mesh(new THREE.RingGeometry(0.988, 1.0, 72), ringMat);
  eqRing.rotation.x = Math.PI / 2;
  root.add(eqRing);

  let active = false, radius = 0, maxRadius = GAME_CONFIG.scanMaxRadius, cooldown = 0;
  const pingedThisWave = new Set(), scannedSectorIds = new Set(), contourLocks = [];

  function spawnTargetContourRing(targetKey, worldPos, baseScale, label, yieldTag, toneHex = 0x6fd8e6) {
    const existing = contourLocks.find((c) => c.key === targetKey);
    if (existing) { existing.ttl = 6.5; return; }
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const a0 = (i / 48) * Math.PI * 2, a1 = ((i + 0.55) / 48) * Math.PI * 2;
      pts.push(Math.cos(a0) * baseScale, 0, Math.sin(a0) * baseScale, Math.cos(a1) * baseScale, 0, Math.sin(a1) * baseScale);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({ color: toneHex, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.LineSegments(geo, mat);
    ring.position.copy(worldPos);
    ring.rotation.x = 0.25;
    highlightContainer.add(ring);
    contourLocks.push({ key: targetKey, group: ring, mat, pos: worldPos.clone(), label, yieldTag, ttl: 6.5 });
  }

  return {
    get isScanning() { return active; },
    get currentRadius() { return radius; },
    get activeLocks() { return contourLocks; },
    get scannedIds() { return scannedSectorIds; },
    emitHolographicScanWave(originPos, shipSpec) {
      if (cooldown > 0) return false;
      active = true; radius = 5; maxRadius = GAME_CONFIG.scanMaxRadius * shipSpec.scanRadiusMult;
      cooldown = GAME_CONFIG.scanCooldown; pingedThisWave.clear();
      root.position.copy(originPos); root.visible = true;
      return true;
    },
    updatePulseScannerLock(dt, sectorRuntime, campaign, recordDiscoveryFn, callouts, audio) {
      if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);
      for (let i = contourLocks.length - 1; i >= 0; i--) {
        const c = contourLocks[i]; c.ttl -= dt;
        if (c.ttl <= 0) { highlightContainer.remove(c.group); contourLocks.splice(i, 1); continue; }
        c.group.rotation.y += dt * 0.35;
        c.mat.opacity = 0.16 * Math.min(1, c.ttl / 1.4);
      }
      if (!active) return;
      radius += GAME_CONFIG.scanExpandSpeed * dt;
      root.scale.setScalar(radius);
      const fade = Math.max(0, 1.0 - radius / maxRadius);
      fresnelMat.uniforms.uOpacity.value = 0.20 * fade;
      ringMat.opacity = 0.32 * fade;

      const origin = root.position, tryPing = (id, pos, hitDist, ringR, label, tag, hex, onNew) => {
        if (hitDist <= radius && !pingedThisWave.has(id)) { pingedThisWave.add(id); scannedSectorIds.add(id); spawnTargetContourRing(id, pos, ringR, label, tag, hex); onNew?.(); }
      };
      for (const p of sectorRuntime.planets) {
        tryPing(p.data.id, p.root.position, Math.max(0, origin.distanceTo(p.root.position) - p.data.radius), p.data.radius * 1.15, p.data.name, 'SLINGSHOT WELL', 0x6fd8e6, () => {
          if (!p.data.discovered) {
            p.data.discovered = true;
            const gained = recordDiscoveryFn(campaign, p.data.id, p.data.name, p.data.discoveryNote, p.data.dataValue, false);
            if (gained > 0) callouts?.spawn(p.root.position, `SCAN LOCKED · +${gained} TB`, 'gold');
            audio?.playDiscoveryChime?.();
          }
        });
      }
      for (const sat of sectorRuntime.satellites) tryPing(sat.data.id, sat.root.position, origin.distanceTo(sat.root.position), 18, sat.data.name, sat.data.repaired ? 'ONLINE' : 'REPAIR [F/R]', sat.data.repaired ? 0x6fd8e6 : 0xf2b45a);
      for (const mega of sectorRuntime.megastructures) {
        tryPing(mega.data.id, mega.root.position, Math.max(0, origin.distanceTo(mega.root.position) - (mega.data.radius || 20)), (mega.data.radius || 24) * 1.08, mega.data.name, 'PRECURSOR SITE', 0xf2b45a, () => {
          if (!mega.data.discovered) {
            mega.data.discovered = true;
            const gained = recordDiscoveryFn(campaign, mega.data.id, mega.data.name, mega.data.discoveryNote, mega.data.dataValue, true);
            if (gained > 0) callouts?.spawn(mega.root.position, `RELIC SCANNED · +${gained} TB`, 'gold');
            audio?.playDiscoveryChime?.();
          }
        });
      }
      for (const gate of sectorRuntime.stargates) tryPing(gate.data.id, gate.root.position, origin.distanceTo(gate.root.position), 124, gate.data.name.split('→')[0].trim(), gate.data.active ? 'VORTEX ACTIVE' : 'DORMANT CONDUIT', 0x6fd8e6);
      for (const res of sectorRuntime.resourceNodes) if (res.data.remaining > 0.08) tryPing(res.data.id, res.root.position, origin.distanceTo(res.root.position), 19, res.data.name, `+${res.data.fuelYield} FUEL`, 0x6fd8e6);
      if (radius >= maxRadius) { active = false; root.visible = false; }
    },
    clearSectorHighlights() { active = false; root.visible = false; scannedSectorIds.clear(); while (contourLocks.length) highlightContainer.remove(contourLocks.pop().group); },
  };
}
