// v3.0 Combat, Yellow Hexagonal Honeycomb Shield, ESV EXCAVATOR 3D Particle Mining Beam & Hostile Raiders.
import * as THREE from 'three';
import { GAME_CONFIG, ORE_TYPES } from './config.js';
import { createRadialGlowSprite } from './shipMesh.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from './modelRegistry.js';
import { applyPlayerShipDamage } from './physics.js';

const tmpDir = new THREE.Vector3();
const tmpPosA = new THREE.Vector3();
const tmpPosB = new THREE.Vector3();
const tmpNormal = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const UP_Y = new THREE.Vector3(0, 1, 0);

// 1. Yellow Hexagonal Honeycomb Energy Shield (bright hex grid lines + softer translucent yellow hex cells)
export function createHoneycombShieldRig(shipAssembly) {
  const L = shipAssembly.spec.length;
  const uniforms = {
    uHitDir: { value: new THREE.Vector3(0, 0, -1) },
    uHitFlash: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms,
    vertexShader: `
      varying vec3 vLocalDir;
      varying vec3 vWorldN;
      varying vec3 vViewDir;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldN = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vLocalDir;
      varying vec3 vWorldN;
      varying vec3 vViewDir;
      uniform vec3 uHitDir;
      uniform float uHitFlash;
      uniform float uTime;

      float hexEdgeDist(vec2 p) {
        const vec2 s = vec2(1.0, 1.7320508);
        vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
        vec4 h = vec4(p - hC.xy * s, p - (hC.zw + 0.5) * s);
        vec2 cell = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw;
        cell = abs(cell);
        float hexR = max(cell.x, dot(cell, vec2(0.5, 0.8660254)));
        return 0.5 - hexR;
      }

      void main() {
        if (uHitFlash <= 0.005) discard;
        vec3 n = normalize(vLocalDir);
        // Seamless cylindrical-polar hex mapping around vessel hull (22 integer columns around 2*PI)
        vec2 hp = vec2(atan(n.x, n.z) * (22.0 / 6.2831853), n.y * 7.2);
        float dEdge = hexEdgeDist(hp);

        // Crisp bright golden-yellow hexagonal grid lines + paler translucent yellow hex cells
        float hexLine = 1.0 - smoothstep(0.0, 0.072, dEdge);
        float hexCell = smoothstep(0.072, 0.145, dEdge);

        float cosHit = dot(n, normalize(uHitDir));
        float impactCone = pow(max(0.0, cosHit * 0.5 + 0.5), 5.2);
        float wavePos = (1.0 - uHitFlash) * 1.55;
        float ripple = exp(-pow(((1.0 - cosHit) - wavePos) / 0.17, 2.0)) * uHitFlash;
        float rim = pow(1.0 - abs(dot(normalize(vWorldN), normalize(vViewDir))), 1.85);

        // Bright flare at hit direction, subtle translucent honeycomb shimmer elsewhere
        float localEnvelope = uHitFlash * (0.065 + 0.14 * rim + 1.75 * impactCone + 0.95 * ripple);
        vec3 lineCol = vec3(3.35, 2.42, 0.28);
        vec3 cellCol = vec3(1.18, 0.90, 0.20);
        vec3 col = lineCol * hexLine * 1.15 + cellCol * hexCell * (0.18 + 0.30 * impactCone);
        float alpha = clamp((hexLine * 0.88 + hexCell * 0.18) * localEnvelope, 0.0, 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(1.0, 36, 24);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(L * 0.44, L * 0.28, L * 0.62);
  mesh.visible = false;
  shipAssembly.root.add(mesh);

  let seenSeq = 0;
  return {
    mesh,
    triggerHit(worldHitPos) {
      shipAssembly.root.updateMatrixWorld(true);
      const localHit = shipAssembly.root.worldToLocal(worldHitPos.clone());
      if (localHit.lengthSq() < 1e-4) localHit.set(0, 0, -1);
      uniforms.uHitDir.value.copy(localHit.normalize());
      uniforms.uHitFlash.value = 1.0;
      mesh.visible = true;
    },
    update(flight, campaign, dt, elapsed) {
      uniforms.uTime.value = elapsed;
      if ((flight.lastShieldHitSeq || 0) !== seenSeq) {
        seenSeq = flight.lastShieldHitSeq || 0;
        if ((campaign.shield ?? 0) > 0 || uniforms.uHitFlash.value <= 0.1) {
          this.triggerHit(flight.lastHitWorldPos || flight.position);
        }
      }
      if (uniforms.uHitFlash.value > 0) {
        uniforms.uHitFlash.value = Math.max(0, uniforms.uHitFlash.value - dt * 1.25);
        mesh.visible = !flight.cockpitMode && uniforms.uHitFlash.value > 0.008;
      } else {
        mesh.visible = false;
      }
    },
    dispose() {
      shipAssembly.root.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}

// Build procedural Raider / Precursor Sentinel interceptor (used until enemy_raider.glb is switched to 'glb')
function buildHostileVesselMesh(spec) {
  const root = new THREE.Group();
  const glbClone = MODEL_REGISTRY.enemy_raider?.source === 'glb' ? getRegisteredGlbClone('enemy_raider') : null;
  const isSentinel = spec.faction === 'sentinel';
  const accentHex = isSentinel ? 0xff9b28 : 0xff3b4e;

  if (glbClone) {
    root.add(glbClone);
  } else {
    const hullMat = new THREE.MeshStandardMaterial({
      color: isSentinel ? 0x1e1a18 : 0x262932,
      metalness: 0.72,
      roughness: 0.32,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: isSentinel ? 0x5c4224 : 0x54222a,
      metalness: 0.62,
      roughness: 0.38,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: isSentinel ? new THREE.Color(3.4, 1.8, 0.35) : new THREE.Color(3.6, 0.45, 0.55),
      toneMapped: false,
    });

    // Forward dagger fuselage (-Z nose, +Z twin thruster bells)
    const body = new THREE.Mesh(new THREE.ConeGeometry(1.65, 11.5, 6), hullMat);
    body.rotation.x = -Math.PI / 2;
    body.scale.set(1.15, 0.58, 1.0);
    root.add(body);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 2.4), glowMat);
    canopy.position.set(0, 0.48, -1.8);
    root.add(canopy);

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.24, 3.6), trimMat);
      wing.position.set(s * 2.8, -0.05, 0.8);
      wing.rotation.set(0, s * -0.28, s * -0.16);
      root.add(wing);

      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 5.4), hullMat);
      claw.position.set(s * 4.6, -0.18, -0.6);
      root.add(claw);

      const tipGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.8), glowMat);
      tipGlow.position.set(s * 4.6, -0.18, -2.6);
      root.add(tipGlow);

      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.8, 10), hullMat);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(s * 1.15, 0, 5.4);
      root.add(eng);

      const plume = createRadialGlowSprite(accentHex, 3.8, 3.8, 0.88);
      plume.material.toneMapped = false;
      plume.position.set(s * 1.15, 0, 6.4);
      root.add(plume);
    }
  }
  return root;
}

// Shared 3D faceted ore-chunk geometries (true 3D polyhedra with rock + glowing crystal facets — never 2D dots!)
const sharedOreChunkGeos = [
  new THREE.DodecahedronGeometry(0.68, 0),
  new THREE.OctahedronGeometry(0.74, 0),
  new THREE.IcosahedronGeometry(0.64, 0),
];

export function createCombatAndMiningSystem({ scene, campaign, audio, callouts }) {
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  let enemies = [];
  const projectiles = []; // { mesh, pos, vel, dmg, friendly, life, colorHex }
  const missiles = [];    // { mesh, trailSprites, pos, vel, target, dmg, life }
  const oreChunks = [];   // { mesh, pos, vel, rotSpd, oreId, tons, scattering, age }
  const bursts = [];      // { mesh, pos, vel, rotSpd, age, maxAge, baseScale }

  // ESV EXCAVATOR Twin Blue Particle Mining Beams + Stream Particles
  const miningBeamMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime;
      void main() {
        float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float core = pow(max(0.0, across), 2.2);
        // Flowing ionized blue particle pulses traveling between emitter and molten crater
        float flow = 0.72 + 0.28 * sin(vUv.y * 34.0 - uTime * 28.0);
        vec3 col = mix(vec3(0.18, 0.68, 3.10), vec3(1.15, 2.85, 4.20), pow(core, 1.8));
        gl_FragColor = vec4(col, core * flow * 0.85);
      }
    `,
  });
  const unitBeamGeo = new THREE.CylinderGeometry(0.32, 0.20, 1.0, 10, 1, true);
  unitBeamGeo.translate(0, 0.5, 0);
  const miningBeams = [new THREE.Mesh(unitBeamGeo, miningBeamMat), new THREE.Mesh(unitBeamGeo, miningBeamMat)];
  for (const mb of miningBeams) { mb.visible = false; mb.frustumCulled = false; rootGroup.add(mb); }

  // Flowing blue particle dots along the Excavator mining beam
  const beamPtCount = 42;
  const beamPtPos = new Float32Array(beamPtCount * 3);
  const beamPtGeo = new THREE.BufferGeometry();
  beamPtGeo.setAttribute('position', new THREE.BufferAttribute(beamPtPos, 3));
  const beamPtMat = new THREE.PointsMaterial({
    color: new THREE.Color(1.1, 2.7, 4.2),
    size: 1.35,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const beamParticles = new THREE.Points(beamPtGeo, beamPtMat);
  beamParticles.visible = false;
  beamParticles.frustumCulled = false;
  rootGroup.add(beamParticles);

  // ESV ASTRAEA Focused Continuous Phase Laser
  const phaseLaserMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.45, 2.95, 4.4),
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const phaseLaserMesh = new THREE.Mesh(unitBeamGeo, phaseLaserMat);
  phaseLaserMesh.visible = false;
  phaseLaserMesh.frustumCulled = false;
  rootGroup.add(phaseLaserMesh);
  const phaseImpactSprite = createRadialGlowSprite(0x7af4ff, 6.5, 6.5, 0.9);
  phaseImpactSprite.material.toneMapped = false;
  phaseImpactSprite.visible = false;
  rootGroup.add(phaseImpactSprite);

  let gunCooldown = 0;
  let missileCooldown = 0;
  let miningChunkAcc = 0;
  let cargoFullWarnCd = 0;
  let collectedToastTons = 0;
  let collectedToastTimer = 0;

  function orientCylinderBetween(mesh, startPos, endPos, radiusScale = 1.0) {
    tmpDir.subVectors(endPos, startPos);
    const len = tmpDir.length();
    if (len < 0.05) { mesh.visible = false; return; }
    mesh.visible = true;
    mesh.position.copy(startPos);
    tmpQuat.setFromUnitVectors(UP_Y, tmpDir.divideScalar(len));
    mesh.quaternion.copy(tmpQuat);
    mesh.scale.set(radiusScale, len, radiusScale);
  }

  function spawnShatterBurst(worldPos, colorHex, count = 18, speedScale = 1.0) {
    const col = new THREE.Color(colorHex);
    const fragMat = new THREE.MeshStandardMaterial({
      color: 0x3b4654,
      emissive: col,
      emissiveIntensity: 1.45,
      roughness: 0.45,
      metalness: 0.35,
      flatShading: true,
    });
    for (let i = 0; i < count; i++) {
      const geo = sharedOreChunkGeos[i % sharedOreChunkGeos.length];
      const m = new THREE.Mesh(geo, fragMat);
      m.position.copy(worldPos);
      const sc = (0.55 + (i % 5) * 0.28) * speedScale;
      m.scale.setScalar(sc);
      rootGroup.add(m);
      const theta = (i / count) * Math.PI * 2 + (i * 0.618);
      const elev = ((i % 7) / 3.0 - 1.0) * 0.85;
      const spd = (14 + (i % 6) * 6.5) * speedScale;
      bursts.push({
        mesh: m,
        mat: i === 0 ? fragMat : null,
        pos: worldPos.clone(),
        vel: new THREE.Vector3(Math.cos(theta) * spd, elev * spd, Math.sin(theta) * spd),
        rotSpd: new THREE.Vector3(2.4, -3.1, 1.8),
        age: 0,
        maxAge: 0.95 + (i % 4) * 0.18,
        baseScale: sc,
      });
    }
    const flash = createRadialGlowSprite(colorHex, 26 * speedScale, 26 * speedScale, 0.95);
    flash.material.toneMapped = false;
    flash.position.copy(worldPos);
    rootGroup.add(flash);
    bursts.push({
      mesh: flash,
      mat: flash.material,
      pos: worldPos.clone(),
      vel: new THREE.Vector3(),
      rotSpd: new THREE.Vector3(),
      age: 0,
      maxAge: 0.45,
      baseScale: 26 * speedScale,
      isFlash: true,
    });
  }

  function spawn3DOreChunk(originPos, oreId, tons) {
    const oreMeta = ORE_TYPES[oreId] || ORE_TYPES.cryo_ore;
    const col = new THREE.Color(oreMeta.color);
    const mat = new THREE.MeshStandardMaterial({
      color: col.clone().lerp(new THREE.Color(0x3a4856), 0.42),
      emissive: col,
      emissiveIntensity: 1.55,
      roughness: 0.32,
      metalness: 0.28,
      flatShading: true,
    });
    const geo = sharedOreChunkGeos[oreChunks.length % sharedOreChunkGeos.length];
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(originPos);
    const sc = 0.72 + Math.min(0.65, tons * 0.22);
    mesh.scale.set(sc * 1.15, sc * 0.88, sc);
    rootGroup.add(mesh);

    oreChunks.push({
      mesh,
      mat,
      pos: originPos.clone(),
      vel: new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6),
      rotSpd: new THREE.Vector3(3.2, -2.6, 1.9),
      oreId,
      tons,
      scattering: false,
      scatterAge: 0,
      baseScale: sc,
    });
  }

  function carveOreFromRock(rockObj, requestedTons) {
    if (!rockObj || rockObj.depleted || rockObj.remainingTons <= 0) return 0;
    const actual = Math.min(rockObj.remainingTons, requestedTons);
    rockObj.remainingTons = Math.max(0, rockObj.remainingTons - actual);
    if (rockObj.remainingTons <= 0.02) {
      rockObj.remainingTons = 0;
      rockObj.depleted = true;
      rockObj.root.visible = false;
      rockObj.root.getWorldPosition(tmpPosA);
      spawnShatterBurst(tmpPosA, rockObj.color, 24, 1.35);
      audio.playExplosion();
      if (callouts) callouts.spawn(tmpPosA, `${rockObj.shortName} VEIN DEPLETED`, 'gold');
    }
    return actual;
  }

  function damageEnemy(enemy, dmg, hitPos = null) {
    if (!enemy || enemy.dead) return false;
    enemy.hp -= dmg;
    enemy.hitFlash = 0.22;
    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.dead = true;
      enemy.root.visible = false;
      const ePos = hitPos || enemy.root.position;
      spawnShatterBurst(ePos, enemy.faction === 'sentinel' ? 0xffa834 : 0xff4658, 22, 1.25);
      audio.playExplosion();
      campaign.creditsCR = Math.round((campaign.creditsCR || 0) + enemy.rewardCR);
      campaign.surveyDataTB = Math.round((campaign.surveyDataTB || 0) + enemy.rewardTB);
      if (callouts) callouts.spawn(ePos, `+${enemy.rewardCR} CR · +${enemy.rewardTB} TB`, 'gold');
      return true;
    }
    return false;
  }

  function spawnBolt(startPos, dirNorm, speed, dmg, friendly, colorHex, attackerId = null) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.4), toneMapped: false });
    const geo = new THREE.CylinderGeometry(0.14, 0.14, friendly ? 3.8 : 3.2, 6);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(startPos);
    mesh.lookAt(tmpPosA.copy(startPos).add(dirNorm));
    rootGroup.add(mesh);
    projectiles.push({
      mesh,
      geo,
      mat,
      pos: startPos.clone(),
      vel: dirNorm.clone().multiplyScalar(speed),
      dmg,
      friendly,
      attackerId,
      life: friendly ? 1.35 : 1.85,
    });
  }

  function spawnSeekerMissile(startPos, forwardDir, targetEnemy) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 0.6), toneMapped: false });
    const geo = new THREE.ConeGeometry(0.28, 1.9, 6);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    const glow = createRadialGlowSprite(0xffb84d, 3.4, 3.4, 0.9);
    glow.material.toneMapped = false;
    glow.position.z = -0.9;
    mesh.add(glow);
    mesh.position.copy(startPos);
    rootGroup.add(mesh);
    missiles.push({
      mesh,
      geo,
      mat,
      pos: startPos.clone(),
      vel: forwardDir.clone().multiplyScalar(145),
      target: targetEnemy,
      dmg: 68,
      life: 3.6,
    });
    audio.playMissileLaunch();
  }

  return {
    getEnemies() { return enemies; },
    carveOreFromRock,
    damageEnemy,
    rebuildForSector(sectorRuntime) {
      // Clear previous sector entities
      for (const e of enemies) rootGroup.remove(e.root);
      enemies = [];
      while (projectiles.length) { const p = projectiles.pop(); rootGroup.remove(p.mesh); p.geo.dispose(); p.mat.dispose(); }
      while (missiles.length) { const m = missiles.pop(); rootGroup.remove(m.mesh); m.geo.dispose(); m.mat.dispose(); }
      while (oreChunks.length) { const c = oreChunks.pop(); rootGroup.remove(c.mesh); c.mat.dispose(); }
      while (bursts.length) { const b = bursts.pop(); rootGroup.remove(b.mesh); if (b.mat) b.mat.dispose(); }

      const specs = sectorRuntime?.layout?.enemies || [];
      for (let i = 0; i < specs.length; i++) {
        const sp = specs[i];
        const eRoot = buildHostileVesselMesh(sp);
        eRoot.position.fromArray(sp.position);
        rootGroup.add(eRoot);
        enemies.push({
          id: sp.id,
          name: sp.name,
          faction: sp.faction,
          anchor: new THREE.Vector3(sp.position[0], sp.position[1], sp.position[2]),
          root: eRoot,
          hp: sp.hp,
          maxHp: sp.maxHp,
          dps: sp.dps,
          rewardCR: sp.rewardCR,
          rewardTB: sp.rewardTB,
          radius: 8.5,
          dead: false,
          phase: i * 1.7,
          fireCd: 1.2 + i * 0.45,
          hitFlash: 0,
        });
      }
    },
    getAllMineableRocks(sectorRuntime) {
      const list = [];
      if (!sectorRuntime?.asteroidBelts) return list;
      for (const belt of sectorRuntime.asteroidBelts) {
        for (const rk of belt.rocks) {
          if (!rk.depleted) list.push(rk);
        }
      }
      return list;
    },
    update({ dt, elapsed, flight, input, shipAssembly, camera, sectorRuntime, droneBay, notifyToast }) {
      miningBeamMat.uniforms.uTime.value = elapsed;
      if (gunCooldown > 0) gunCooldown = Math.max(0, gunCooldown - dt);
      if (missileCooldown > 0) missileCooldown = Math.max(0, missileCooldown - dt);
      if (cargoFullWarnCd > 0) cargoFullWarnCd = Math.max(0, cargoFullWarnCd - dt);
      if (collectedToastTimer > 0) {
        collectedToastTimer -= dt;
        if (collectedToastTimer <= 0 && collectedToastTons >= 0.5 && callouts) {
          callouts.spawn(flight.position, `+${collectedToastTons.toFixed(1)}t ORE IN HOLD`, 'cyan');
          collectedToastTons = 0;
        }
      }

      const firingLmb = Boolean(input.lmbHeld && !input.holdG && !input.ctrlHeld);
      const isExcavator = campaign.shipId === 'excavator';

      // Ship forward aim vector
      shipAssembly.root.updateMatrixWorld(true);
      const cosP = Math.cos(flight.pitch);
      const aimDir = new THREE.Vector3(-Math.sin(flight.yaw) * cosP, Math.sin(flight.pitch), -Math.cos(flight.yaw) * cosP).normalize();

      // --- A. ESV EXCAVATOR Blue Particle Mining Beam + Molten Crater + 3D Ore Chunks ---
      let activeMiningBeam = false;
      if (isExcavator && firingLmb) {
        activeMiningBeam = true;
        const maxMineRange = 175;
        let bestRock = null;
        let bestDist = maxMineRange;
        let bestHitPos = null;

        const rocks = this.getAllMineableRocks(sectorRuntime);
        for (const rk of rocks) {
          rk.root.getWorldPosition(tmpPosA);
          tmpPosB.subVectors(tmpPosA, flight.position);
          const d = tmpPosB.length();
          if (d > maxMineRange + rk.radius) continue;
          const proj = tmpPosB.dot(aimDir);
          if (proj < 2) continue;
          // Perpendicular distance from aim ray to rock sphere
          const perpSq = Math.max(0, tmpPosB.lengthSq() - proj * proj);
          const hitR = rk.radius * 1.45 + 3.5; // forgiving cone assist
          if (perpSq <= hitR * hitR && d < bestDist) {
            bestDist = d;
            bestRock = rk;
            tmpNormal.copy(flight.position).sub(tmpPosA).normalize();
            bestHitPos = tmpPosA.clone().addScaledVector(tmpNormal, rk.radius * 0.82);
          }
        }

        const beamEnd = bestHitPos ? bestHitPos : flight.position.clone().addScaledVector(aimDir, 135);
        const muzzles = shipAssembly.miningMuzzles || [[-2.0, 0, -6.5], [2.0, 0, -6.5]];
        for (let m = 0; m < 2; m++) {
          const mz = muzzles[m % muzzles.length];
          tmpPosA.set(mz[0], mz[1], mz[2]).applyMatrix4(shipAssembly.root.matrixWorld);
          orientCylinderBetween(miningBeams[m], tmpPosA, beamEnd, bestRock ? 1.15 : 0.72);
        }

        // Flowing blue particles along beam
        beamParticles.visible = true;
        tmpPosA.set(0, 0, -5.5).applyMatrix4(shipAssembly.root.matrixWorld);
        for (let i = 0; i < beamPtCount; i++) {
          const u = ((i / beamPtCount) + elapsed * (bestRock ? -2.2 : 2.6) + 100.0) % 1.0;
          const jitter = Math.sin(elapsed * 24 + i * 1.9) * 0.38;
          beamPtPos[i * 3] = THREE.MathUtils.lerp(tmpPosA.x, beamEnd.x, u) + jitter;
          beamPtPos[i * 3 + 1] = THREE.MathUtils.lerp(tmpPosA.y, beamEnd.y, u) + Math.cos(elapsed * 19 + i) * 0.38;
          beamPtPos[i * 3 + 2] = THREE.MathUtils.lerp(tmpPosA.z, beamEnd.z, u);
        }
        beamPtGeo.attributes.position.needsUpdate = true;

        if (bestRock && bestHitPos) {
          bestRock.root.getWorldPosition(tmpPosB);
          tmpNormal.subVectors(bestHitPos, tmpPosB).normalize();
          bestRock.setMoltenHit(bestHitPos, tmpNormal, dt);

          miningChunkAcc += dt;
          if (miningChunkAcc >= 0.145) {
            miningChunkAcc = 0;
            if (campaign.cargoFreeTons() <= 0.05) {
              if (cargoFullWarnCd <= 0 && notifyToast) {
                cargoFullWarnCd = 3.0;
                notifyToast('货舱已满！请返回空间站 [交易 Market] 出售矿石');
              }
            } else {
              const carved = carveOreFromRock(bestRock, 1.35);
              if (carved > 0) spawn3DOreChunk(bestHitPos, bestRock.oreId, carved);
            }
          }
        }
      } else {
        miningBeams[0].visible = false;
        miningBeams[1].visible = false;
        beamParticles.visible = false;
      }

      // Update 3D Ore Chunks:
      // - Chunks <= 30m enter cargo hold!
      // - If LMB is released (!activeMiningBeam), ALL chunks currently > 30m away immediately scatter & vanish!
      const collectR = GAME_CONFIG.miningCollectRadius || 30;
      for (let i = oreChunks.length - 1; i >= 0; i--) {
        const ch = oreChunks[i];
        ch.mesh.rotation.x += ch.rotSpd.x * dt;
        ch.mesh.rotation.y += ch.rotSpd.y * dt;
        ch.mesh.rotation.z += ch.rotSpd.z * dt;

        const distToShip = ch.pos.distanceTo(flight.position);
        if (!ch.scattering && !activeMiningBeam && distToShip > collectR) {
          // Released LMB mid-stream -> chunks beyond 30m lose containment, scatter outward & vanish!
          ch.scattering = true;
          ch.scatterAge = 0;
          tmpDir.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
          ch.vel.addScaledVector(tmpDir, 28);
        }

        if (ch.scattering) {
          ch.scatterAge += dt;
          ch.pos.addScaledVector(ch.vel, dt);
          ch.mesh.position.copy(ch.pos);
          const fade = Math.max(0, 1.0 - ch.scatterAge / 0.36);
          ch.mesh.scale.setScalar(ch.baseScale * fade);
          if (ch.scatterAge >= 0.36) {
            rootGroup.remove(ch.mesh);
            ch.mat.dispose();
            oreChunks.splice(i, 1);
          }
          continue;
        }

        if (distToShip <= collectR) {
          // Entered <= 30m capture envelope -> snap rapidly into hold or collect immediately
          if (distToShip <= 7.5) {
            const added = campaign.addOreToCargo(ch.oreId, ch.tons);
            if (added > 0) {
              audio.playMiningTick();
              collectedToastTons += added;
              collectedToastTimer = 0.65;
            }
            rootGroup.remove(ch.mesh);
            ch.mat.dispose();
            oreChunks.splice(i, 1);
            continue;
          }
          tmpDir.subVectors(flight.position, ch.pos).normalize();
          ch.pos.addScaledVector(tmpDir, 105 * dt);
          ch.mesh.position.copy(ch.pos);
        } else {
          // Guided tractor stream along blue particle beam toward ship
          tmpDir.subVectors(flight.position, ch.pos).normalize();
          ch.vel.lerp(tmpDir.multiplyScalar(76), Math.min(1, dt * 8.5));
          ch.pos.addScaledVector(ch.vel, dt);
          ch.mesh.position.copy(ch.pos);
        }
      }

      // --- B. Standard Combat Vessel Primary Weapons (Swiftwing / Astraea / Heliopause) ---
      phaseLaserMesh.visible = false;
      phaseImpactSprite.visible = false;

      // Soft aim-assist toward enemy closest to forward reticle (within ~9 degrees)
      let aimedEnemy = null;
      let bestAimDot = 0.982;
      for (const e of enemies) {
        if (e.dead) continue;
        tmpDir.subVectors(e.root.position, flight.position);
        const d = tmpDir.length();
        if (d > 460 || d < 1) continue;
        tmpDir.divideScalar(d);
        const dot = tmpDir.dot(aimDir);
        if (dot > bestAimDot) { bestAimDot = dot; aimedEnemy = e; }
      }
      const fireVec = aimedEnemy ? tmpPosB.subVectors(aimedEnemy.root.position, flight.position).normalize().clone() : aimDir;

      if (!isExcavator && firingLmb) {
        const wType = campaign.shipSpec.weaponType;
        if ((wType === 'twin_pulse' || wType === 'pulse_cannon') && gunCooldown <= 0) {
          gunCooldown = 0.145;
          for (const sx of [-2.4, 2.4]) {
            tmpPosA.set(sx, -0.2, -5.8).applyMatrix4(shipAssembly.root.matrixWorld);
            spawnBolt(tmpPosA, fireVec, 430 + flight.speed * 0.5, 16, true, 0x4ef6ff);
          }
          audio.playPulseCannon();
        } else if (wType === 'phase_laser') {
          tmpPosA.set(0, 0.1, -7.2).applyMatrix4(shipAssembly.root.matrixWorld);
          const laserEnd = aimedEnemy ? aimedEnemy.root.position.clone() : flight.position.clone().addScaledVector(aimDir, 360);
          orientCylinderBetween(phaseLaserMesh, tmpPosA, laserEnd, 0.82);
          if (aimedEnemy) {
            phaseImpactSprite.visible = true;
            phaseImpactSprite.position.copy(laserEnd);
            damageEnemy(aimedEnemy, 96 * dt, laserEnd);
          }
        } else if (wType === 'heavy_missile' || wType === 'heavy_salvo') {
          if (gunCooldown <= 0) {
            gunCooldown = 0.32;
            for (const sx of [-3.2, 3.2]) {
              tmpPosA.set(sx, 0.1, -8.5).applyMatrix4(shipAssembly.root.matrixWorld);
              spawnBolt(tmpPosA, fireVec, 390 + flight.speed * 0.5, 34, true, 0xffd268);
            }
            audio.playPulseCannon();
          }
          if (missileCooldown <= 0) {
            missileCooldown = 1.28;
            // Find any live enemy within 480m for seeker lock
            let lockTarget = aimedEnemy;
            if (!lockTarget) {
              let minD = 480;
              for (const e of enemies) {
                if (e.dead) continue;
                const d = e.root.position.distanceTo(flight.position);
                if (d < minD) { minD = d; lockTarget = e; }
              }
            }
            tmpPosA.set(0, 0.9, -6.2).applyMatrix4(shipAssembly.root.matrixWorld);
            spawnSeekerMissile(tmpPosA, aimDir, lockTarget);
          }
        }
      }

      // --- C. Update Hostile Raiders & Precursor Sentinels ---
      const liveDroneTargets = droneBay?.getActiveWorldDrones ? droneBay.getActiveWorldDrones() : [];
      for (const e of enemies) {
        if (e.dead) continue;
        const distPlayer = e.root.position.distanceTo(flight.position);
        if (distPlayer < 385) {
          // Combat engagement maneuver: circle-strafe around player vessel
          const orbitAng = elapsed * 0.52 + e.phase;
          tmpPosA.set(
            flight.position.x + Math.cos(orbitAng) * 115,
            flight.position.y + Math.sin(orbitAng * 1.4) * 24,
            flight.position.z + Math.sin(orbitAng) * 115
          );
          tmpDir.subVectors(tmpPosA, e.root.position);
          if (tmpDir.lengthSq() > 1) tmpDir.normalize();
          e.root.position.addScaledVector(tmpDir, 44 * dt);
          e.root.lookAt(flight.position);

          e.fireCd -= dt;
          if (e.fireCd <= 0 && distPlayer < 355) {
            e.fireCd = 1.15 + (e.phase % 0.45);
            // 22% chance to fire at a nearby deployed player drone (if within 180m) so drone HP / repair bay matters!
            let shotTargetPos = flight.position;
            if (liveDroneTargets.length > 0 && ((Math.floor(elapsed * 7 + e.phase) % 5) === 0)) {
              const dPick = liveDroneTargets[Math.floor(elapsed) % liveDroneTargets.length];
              if (dPick && dPick.pos.distanceTo(e.root.position) < 210) shotTargetPos = dPick.pos;
            }
            tmpDir.subVectors(shotTargetPos, e.root.position).normalize();
            spawnBolt(e.root.position, tmpDir, 245, e.dps * 1.15, false, e.faction === 'sentinel' ? 0xff9a2e : 0xff3b52, e.id);
          }
        } else {
          // Calm figure-8 patrol around anchor
          const pAng = elapsed * 0.34 + e.phase;
          tmpPosA.set(
            e.anchor.x + Math.cos(pAng) * 48,
            e.anchor.y + Math.sin(pAng * 2.0) * 10,
            e.anchor.z + Math.sin(pAng) * 42
          );
          tmpDir.subVectors(tmpPosA, e.root.position);
          if (tmpDir.length() > 1.0) {
            tmpPosB.copy(e.root.position).add(tmpDir);
            e.root.lookAt(tmpPosB);
            e.root.position.addScaledVector(tmpDir.normalize(), 24 * dt);
          }
        }
      }

      // --- D. Step Projectiles & Homing Missiles ---
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.life -= dt;
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);
        let hit = false;

        if (p.friendly) {
          for (const e of enemies) {
            if (e.dead) continue;
            if (p.pos.distanceTo(e.root.position) <= e.radius + 2.2) {
              damageEnemy(e, p.dmg, p.pos);
              spawnShatterBurst(p.pos, 0x5ef8ff, 5, 0.45);
              hit = true;
              break;
            }
          }
        } else {
          // Check hit against deployed drones first
          for (const dr of liveDroneTargets) {
            if (p.pos.distanceTo(dr.pos) <= 3.2) {
              if (droneBay?.damageEquippedDrone) droneBay.damageEquippedDrone(dr.uid, p.dmg, p.pos);
              spawnShatterBurst(p.pos, 0xff5a4e, 6, 0.45);
              hit = true;
              break;
            }
          }
          // Check hit against player ship -> triggers Yellow Hexagonal Honeycomb Shield!
          if (!hit && p.pos.distanceTo(flight.position) <= Math.max(6.5, shipAssembly.spec.length * 0.38)) {
            const res = applyPlayerShipDamage(campaign, flight, p.dmg, elapsed, p.pos, p.attackerId);
            if (res.shieldAbsorbed > 0) audio.playShieldHit();
            else audio.playArmorHit();
            if (droneBay?.notifyMothershipAttacked && p.attackerId) {
              const atk = enemies.find((en) => en.id === p.attackerId && !en.dead);
              if (atk) droneBay.notifyMothershipAttacked(atk);
            }
            hit = true;
          }
        }

        if (hit || p.life <= 0) {
          rootGroup.remove(p.mesh);
          p.geo.dispose();
          p.mat.dispose();
          projectiles.splice(i, 1);
        }
      }

      for (let i = missiles.length - 1; i >= 0; i--) {
        const m = missiles[i];
        m.life -= dt;
        if (m.target && !m.target.dead) {
          tmpDir.subVectors(m.target.root.position, m.pos).normalize();
          m.vel.lerp(tmpDir.multiplyScalar(195), Math.min(1, dt * 5.8));
        }
        m.pos.addScaledVector(m.vel, dt);
        m.mesh.position.copy(m.pos);
        m.mesh.lookAt(tmpPosA.copy(m.pos).add(m.vel));

        let hit = false;
        for (const e of enemies) {
          if (e.dead) continue;
          if (m.pos.distanceTo(e.root.position) <= e.radius + 4.0) {
            damageEnemy(e, m.dmg, m.pos);
            spawnShatterBurst(m.pos, 0xffbe55, 14, 0.95);
            audio.playExplosion();
            hit = true;
            break;
          }
        }
        if (hit || m.life <= 0) {
          rootGroup.remove(m.mesh);
          m.geo.dispose();
          m.mat.dispose();
          missiles.splice(i, 1);
        }
      }

      // --- E. Step Explosion Fragments ---
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        if (b.age >= b.maxAge) {
          rootGroup.remove(b.mesh);
          if (b.mat) b.mat.dispose();
          bursts.splice(i, 1);
          continue;
        }
        const u = b.age / b.maxAge;
        if (b.isFlash) {
          b.mesh.scale.setScalar(b.baseScale * (0.6 + u * 1.6));
          b.mesh.material.opacity = (1.0 - u) * 0.95;
        } else {
          b.pos.addScaledVector(b.vel, dt);
          b.mesh.position.copy(b.pos);
          b.mesh.rotation.x += b.rotSpd.x * dt;
          b.mesh.rotation.y += b.rotSpd.y * dt;
          b.mesh.scale.setScalar(b.baseScale * (1.0 - u * 0.85));
        }
      }
    },
  };
}
