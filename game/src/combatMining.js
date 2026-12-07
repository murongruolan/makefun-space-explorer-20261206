// v3.1 Localized Pale-Gold Honeycomb Shield, Dual MINING_EMITTER_L/R 3D Ore Stream & enemy_raider.glb Combat.
import * as THREE from 'three';
import { GAME_CONFIG, ORE_TYPES } from './config.js';
import { createRadialGlowSprite, getRadialGlowTexture } from './shipMesh.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from './modelRegistry.js';
import { computeFastHierarchyBox } from './render/glbLoader.js';
import { applyPlayerShipDamage } from './physics.js';

// 1. Soft Localized Pale-Gold Hexagonal Honeycomb Shield (fades completely to 0 after 1.6s unhit; flares locally on impact!)
export function createHoneycombShieldRig(shipAssembly) {
  const L = shipAssembly.spec.length;
  shipAssembly.root.updateMatrixWorld(true);
  const hullBox = computeFastHierarchyBox(shipAssembly.hullGroup || shipAssembly.root);
  const hullSize = hullBox.getSize(new THREE.Vector3());
  const hullCenter = hullBox.getCenter(new THREE.Vector3());
  shipAssembly.root.worldToLocal(hullCenter);

  const uniforms = {
    uHitDir: { value: new THREE.Vector3(0, 0, -1) },
    uHitFlash: { value: 0.0 },
    uAmbientBreath: { value: 0.0 },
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
      uniform float uAmbientBreath;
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
        if (uHitFlash <= 0.003 && uAmbientBreath <= 0.003) discard;
        vec3 n = normalize(vLocalDir);
        // Seamless 24-column polar hex lattice around vessel
        vec2 hp = vec2(atan(n.x, n.z) * (24.0 / 6.2831853), n.y * 7.8);
        float dEdge = hexEdgeDist(hp);

        float hexLine = 1.0 - smoothstep(0.0, 0.068, dEdge);
        float hexCell = smoothstep(0.068, 0.145, dEdge);

        float cosHit = dot(n, normalize(uHitDir));
        // Tight directional impact cone: ONLY the struck side lights up!
        float impactCone = pow(max(0.0, cosHit), 3.6);
        float wavePos = (1.0 - uHitFlash) * 0.92;
        float ripple = exp(-pow(((1.0 - max(-0.15, cosHit)) - wavePos) / 0.13, 2.0)) * step(-0.05, cosHit) * uHitFlash;
        float rim = pow(1.0 - abs(dot(normalize(vWorldN), normalize(vViewDir))), 2.2);

        // Whisper-thin translucent golden breath elsewhere (0.016 + 0.036 * rim) so hull PBR stays 100% crisp!
        float idleEnv = uAmbientBreath * (0.016 + 0.036 * rim) * (0.85 + 0.15 * sin(uTime * 2.2));
        float hitEnv = uHitFlash * (1.18 * impactCone + 0.76 * ripple);
        float localEnvelope = idleEnv + hitEnv;

        vec3 lineCol = vec3(1.20, 0.90, 0.24);
        vec3 cellCol = vec3(0.80, 0.64, 0.18);
        vec3 col = lineCol * hexLine + cellCol * hexCell * (0.16 + 0.28 * impactCone);
        float alpha = clamp((hexLine * 0.86 + hexCell * 0.16) * localEnvelope, 0.0, 0.82);
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(1.0, 40, 26);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(hullCenter);
  mesh.scale.set(
    Math.max(L * 0.26, hullSize.x * 0.58 + 1.1),
    Math.max(L * 0.18, hullSize.y * 0.66 + 1.1),
    Math.max(L * 0.54, hullSize.z * 0.55 + 1.3)
  );
  mesh.visible = false;
  shipAssembly.root.add(mesh);

  let seenSeq = 0;
  let calmLingering = 0.0;

  return {
    mesh,
    triggerHit(worldHitPos) {
      shipAssembly.root.updateMatrixWorld(true);
      const localHit = mesh.worldToLocal(worldHitPos.clone());
      if (localHit.lengthSq() < 1e-4) localHit.set(0, 0, -1);
      uniforms.uHitDir.value.copy(localHit.normalize());
      uniforms.uHitFlash.value = 1.0;
      calmLingering = 1.6;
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
      if (flight.inHazardName && (campaign.shield ?? 0) > 0.5) {
        calmLingering = Math.max(calmLingering, 0.75);
      }
      if (uniforms.uHitFlash.value > 0) {
        uniforms.uHitFlash.value = Math.max(0, uniforms.uHitFlash.value - dt * 1.15);
      }
      if (calmLingering > 0) {
        calmLingering = Math.max(0, calmLingering - dt);
      }
      const hasShield = (campaign.shield ?? 0) > 0.5;
      // Smoothly decay outer yellow honeycomb barrier completely to 0 when unhit > 1.6s so vessel PBR metallic paint shines!
      const targetBreath = hasShield && calmLingering > 0 ? THREE.MathUtils.clamp(calmLingering / 1.6, 0.0, 0.85) : 0.0;
      uniforms.uAmbientBreath.value = THREE.MathUtils.lerp(uniforms.uAmbientBreath.value, targetBreath, Math.min(1, dt * 4.6));
      if (calmLingering <= 0 && uniforms.uAmbientBreath.value < 0.004) uniforms.uAmbientBreath.value = 0.0;
      mesh.visible = !flight.cockpitMode && (uniforms.uHitFlash.value > 0.003 || uniforms.uAmbientBreath.value > 0.003);
    },
    dispose() {
      shipAssembly.root.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}

const tmpDir = new THREE.Vector3();
const tmpPosA = new THREE.Vector3();
const tmpPosB = new THREE.Vector3();
const tmpIntake = new THREE.Vector3();
const tmpNormal = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpOrthoA = new THREE.Vector3();
const tmpOrthoB = new THREE.Vector3();
const UP_Y = new THREE.Vector3(0, 1, 0);

// 2. Build Hostile Raider / Sentinel using enemy_raider.glb (with MUZZLE_L / MUZZLE_R & ENGINE_0..1 sockets!)
function buildHostileVesselInstance(spec) {
  const root = new THREE.Group();
  const isSentinel = spec.faction === 'sentinel';
  const accentHex = isSentinel ? 0xff9b28 : 0xff3b4e;
  const glbClone = MODEL_REGISTRY.enemy_raider?.source === 'glb' ? getRegisteredGlbClone('enemy_raider') : null;

  let muzzleL = null, muzzleR = null;
  if (glbClone) {
    root.add(glbClone);
    glbClone.updateMatrixWorld(true);
    muzzleL = glbClone.getObjectByName('MUZZLE_L');
    muzzleR = glbClone.getObjectByName('MUZZLE_R');

    // Attach twin engine thruster glow & tapered plasma plumes on ENGINE_0 and ENGINE_1
    for (const engName of ['ENGINE_0', 'ENGINE_1']) {
      const engNode = glbClone.getObjectByName(engName);
      if (!engNode) continue;
      const halo = createRadialGlowSprite(accentHex, 3.6, 3.6, 0.85);
      halo.material.toneMapped = false;
      halo.position.set(0, 0, 0.18);
      const coneGeo = new THREE.CylinderGeometry(0.32, 0.03, 4.2, 10, 1, true);
      coneGeo.translate(0, -2.1, 0);
      coneGeo.rotateX(-Math.PI / 2);
      const cone = new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({
          color: isSentinel ? new THREE.Color(2.2, 1.15, 0.25) : new THREE.Color(2.4, 0.35, 0.48),
          transparent: true,
          opacity: 0.76,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      );
      engNode.add(halo, cone);
    }
  } else {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x262932, metalness: 0.72, roughness: 0.32 });
    const body = new THREE.Mesh(new THREE.ConeGeometry(2.2, 16.5, 6), hullMat);
    body.rotation.x = -Math.PI / 2;
    root.add(body);
  }
  return { root, muzzleL, muzzleR };
}

// Shared polyhedral 3D ore-chunk geometries (lit PBR rock + glowing crystal vein facets)
const sharedOreChunkGeos = [
  new THREE.DodecahedronGeometry(0.88, 0),
  new THREE.IcosahedronGeometry(0.84, 0),
];

const SECTOR_VEIN_HEX = {
  cryo_ore: 0x48e5ff,
  amethyst_ore: 0xb86bff,
  amber_ore: 0xffb23f,
};

export function createCombatAndMiningSystem({ scene, campaign, audio, callouts }) {
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  let enemies = [];
  const projectiles = [];
  const missiles = [];
  const oreChunks = [];
  const bursts = [];

  // ESV EXCAVATOR Dual Soft Sapphire-Blue Mining Beams (MINING_EMITTER_L & MINING_EMITTER_R -> Ore Vein)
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
        float core = pow(max(0.0, across), 2.4);
        float aura = pow(max(0.0, across), 1.25);
        float flow = 0.78 + 0.22 * sin(vUv.y * 32.0 - uTime * 24.0);
        float ends = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        vec3 col = mix(vec3(0.12, 0.52, 1.65), vec3(0.58, 1.55, 2.35), core);
        gl_FragColor = vec4(col, (aura * 0.34 + core * 0.52) * flow * ends);
      }
    `,
  });
  const unitBeamGeo = new THREE.CylinderGeometry(0.28, 0.16, 1.0, 12, 1, true);
  unitBeamGeo.translate(0, 0.5, 0);
  const miningBeams = [new THREE.Mesh(unitBeamGeo, miningBeamMat), new THREE.Mesh(unitBeamGeo, miningBeamMat)];
  for (const mb of miningBeams) { mb.visible = false; mb.frustumCulled = false; rootGroup.add(mb); }

  // Helical Blue Energy Particles around both mining beams — uses radial glow CanvasTexture (ZERO white square blocks!)
  const beamPtCount = 76;
  const beamPtPos = new Float32Array(beamPtCount * 3);
  const beamPtCol = new Float32Array(beamPtCount * 3);
  const beamPtGeo = new THREE.BufferGeometry();
  beamPtGeo.setAttribute('position', new THREE.BufferAttribute(beamPtPos, 3));
  beamPtGeo.setAttribute('color', new THREE.BufferAttribute(beamPtCol, 3));
  const beamPtMat = new THREE.PointsMaterial({
    map: getRadialGlowTexture(),
    vertexColors: true,
    size: 1.55,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    alphaTest: 0.01,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const beamParticles = new THREE.Points(beamPtGeo, beamPtMat);
  beamParticles.visible = false;
  beamParticles.frustumCulled = false;
  rootGroup.add(beamParticles);

  // ESV ASTRAEA Focused Continuous Phase Laser
  const phaseLaserMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.85, 1.95, 2.85),
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const phaseLaserMesh = new THREE.Mesh(unitBeamGeo, phaseLaserMat);
  phaseLaserMesh.visible = false;
  phaseLaserMesh.frustumCulled = false;
  rootGroup.add(phaseLaserMesh);
  const phaseImpactSprite = createRadialGlowSprite(0x6eeeff, 6.2, 6.2, 0.82);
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

  function spawnShatterBurst(worldPos, colorHex, count = 16, speedScale = 1.0) {
    const col = new THREE.Color(colorHex);
    const fragMat = new THREE.MeshStandardMaterial({
      color: 0x323d4a,
      emissive: col,
      emissiveIntensity: 0.95,
      roughness: 0.46,
      metalness: 0.34,
      flatShading: true,
    });
    for (let i = 0; i < count; i++) {
      const geo = sharedOreChunkGeos[i % sharedOreChunkGeos.length];
      const m = new THREE.Mesh(geo, fragMat);
      m.position.copy(worldPos);
      const sc = (0.52 + (i % 5) * 0.24) * speedScale;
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
        maxAge: 0.92 + (i % 4) * 0.16,
        baseScale: sc,
      });
    }
    const flash = createRadialGlowSprite(colorHex, 20 * speedScale, 20 * speedScale, 0.82);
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
      maxAge: 0.42,
      baseScale: 20 * speedScale,
      isFlash: true,
    });
  }

  function spawn3DOreChunk(originPos, oreId, tons) {
    const veinHex = SECTOR_VEIN_HEX[oreId] || ORE_TYPES[oreId]?.color || 0x48e5ff;
    const veinCol = new THREE.Color(veinHex);
    // PBR-lit rock + subtle crystalline ore vein emissive so 3D facets stand out clearly without white blowout!
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x2d3947).lerp(veinCol, 0.36),
      emissive: veinCol,
      emissiveIntensity: 0.72,
      roughness: 0.40,
      metalness: 0.32,
      flatShading: true,
    });
    const geo = sharedOreChunkGeos[oreChunks.length % sharedOreChunkGeos.length];
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(originPos);
    const sc = 0.85 + Math.min(0.75, tons * 0.28);
    mesh.scale.set(sc * 1.18, sc * 0.86, sc * 1.02);
    rootGroup.add(mesh);

    oreChunks.push({
      mesh,
      mat,
      pos: originPos.clone(),
      vel: new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5),
      rotSpd: new THREE.Vector3(3.4, -2.8, 2.1),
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
      spawnShatterBurst(tmpPosA, rockObj.color, 22, 1.35);
      audio.playExplosion();
      if (callouts) callouts.spawn(tmpPosA, `${rockObj.shortName} VEIN DEPLETED`, 'gold');
    }
    return actual;
  }

  function damageEnemy(enemy, dmg, hitPos = null) {
    if (!enemy || enemy.dead) return false;
    enemy.provoked = true;
    enemy.hp -= dmg;
    enemy.hitFlash = 0.22;
    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.dead = true;
      enemy.root.visible = false;
      const ePos = hitPos || enemy.root.position;
      spawnShatterBurst(ePos, enemy.faction === 'sentinel' ? 0xffa834 : 0xff4658, 22, 1.35);
      audio.playExplosion();
      campaign.creditsCR = Math.round((campaign.creditsCR || 0) + enemy.rewardCR);
      campaign.surveyDataTB = Math.round((campaign.surveyDataTB || 0) + enemy.rewardTB);
      if (callouts) callouts.spawn(ePos, `+${enemy.rewardCR} CR · +${enemy.rewardTB} TB`, 'gold');
      return true;
    }
    return false;
  }

  function spawnBolt(startPos, dirNorm, speed, dmg, friendly, colorHex, attackerId = null) {
    const c = new THREE.Color(colorHex).multiplyScalar(friendly ? 1.85 : 2.1);
    const mat = new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    const geo = new THREE.CylinderGeometry(0.16, 0.16, friendly ? 4.8 : 4.4, 6);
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
      life: friendly ? 1.45 : 1.95,
    });
  }

  function spawnSeekerMissile(startPos, forwardDir, targetEnemy) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.45), toneMapped: false });
    const geo = new THREE.ConeGeometry(0.32, 2.2, 6);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    const glow = createRadialGlowSprite(0xffb84d, 3.6, 3.6, 0.85);
    glow.material.toneMapped = false;
    glow.position.z = -1.0;
    mesh.add(glow);
    mesh.position.copy(startPos);
    rootGroup.add(mesh);
    missiles.push({
      mesh,
      geo,
      mat,
      pos: startPos.clone(),
      vel: forwardDir.clone().multiplyScalar(155),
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
    spawnBoltExternal: spawnBolt,
    rebuildForSector(sectorRuntime) {
      for (const e of enemies) rootGroup.remove(e.root);
      enemies = [];
      while (projectiles.length) { const p = projectiles.pop(); rootGroup.remove(p.mesh); p.geo.dispose(); p.mat.dispose(); }
      while (missiles.length) { const m = missiles.pop(); rootGroup.remove(m.mesh); m.geo.dispose(); m.mat.dispose(); }
      while (oreChunks.length) { const c = oreChunks.pop(); rootGroup.remove(c.mesh); c.mat.dispose(); }
      while (bursts.length) { const b = bursts.pop(); rootGroup.remove(b.mesh); if (b.mat) b.mat.dispose(); }

      const specs = sectorRuntime?.layout?.enemies || [];
      for (let i = 0; i < specs.length; i++) {
        const sp = specs[i];
        const built = buildHostileVesselInstance(sp);
        built.root.position.fromArray(sp.position);
        rootGroup.add(built.root);
        enemies.push({
          id: sp.id,
          name: sp.name,
          faction: sp.faction,
          anchor: new THREE.Vector3(sp.position[0], sp.position[1], sp.position[2]),
          root: built.root,
          muzzleL: built.muzzleL,
          muzzleR: built.muzzleR,
          hp: sp.hp,
          maxHp: sp.maxHp,
          dps: sp.dps,
          rewardCR: sp.rewardCR,
          rewardTB: sp.rewardTB,
          radius: 10.5,
          dead: false,
          phase: i * 1.7,
          fireCd: 1.1 + i * 0.42,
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
    update({ dt, elapsed, flight, input, shipAssembly, sectorRuntime, droneBay, notifyToast }) {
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
      const L = shipAssembly.spec.length;

      shipAssembly.root.updateMatrixWorld(true);
      const cosP = Math.cos(flight.pitch);
      const aimDir = new THREE.Vector3(-Math.sin(flight.yaw) * cosP, Math.sin(flight.pitch), -Math.cos(flight.yaw) * cosP).normalize();

      // Compute forward collector intake position (midpoint between MINING_EMITTER_L & MINING_EMITTER_R or NOSE)
      const emNodes = shipAssembly.miningEmitterNodes;
      const emitWorldL = new THREE.Vector3();
      const emitWorldR = new THREE.Vector3();
      if (emNodes && emNodes[0] && emNodes[1]) {
        emNodes[0].getWorldPosition(emitWorldL);
        emNodes[1].getWorldPosition(emitWorldR);
        tmpIntake.addVectors(emitWorldL, emitWorldR).multiplyScalar(0.5);
      } else {
        const mzs = shipAssembly.miningMuzzles || [[-0.15 * L, -0.08 * L, -0.46 * L], [0.15 * L, -0.08 * L, -0.46 * L]];
        emitWorldL.set(mzs[0][0], mzs[0][1], mzs[0][2]).applyMatrix4(shipAssembly.root.matrixWorld);
        emitWorldR.set(mzs[1][0], mzs[1][1], mzs[1][2]).applyMatrix4(shipAssembly.root.matrixWorld);
        tmpIntake.addVectors(emitWorldL, emitWorldR).multiplyScalar(0.5);
      }

      // --- A. ESV EXCAVATOR Dual MINING_EMITTER_L/R Blue Beams + Helical Particles + PBR 3D Ore Chunks ---
      let activeMiningBeam = false;
      if (isExcavator && firingLmb) {
        activeMiningBeam = true;
        const maxMineRange = 195;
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
          const perpSq = Math.max(0, tmpPosB.lengthSq() - proj * proj);
          const hitR = rk.radius * 1.48 + 4.5;
          if (perpSq <= hitR * hitR && d < bestDist) {
            bestDist = d;
            bestRock = rk;
            tmpNormal.copy(flight.position).sub(tmpPosA).normalize();
            bestHitPos = tmpPosA.clone().addScaledVector(tmpNormal, rk.radius * 0.78);
          }
        }

        const beamEnd = bestHitPos ? bestHitPos : tmpIntake.clone().addScaledVector(aimDir, 145);
        orientCylinderBetween(miningBeams[0], emitWorldL, beamEnd, bestRock ? 1.15 : 0.72);
        orientCylinderBetween(miningBeams[1], emitWorldR, beamEnd, bestRock ? 1.15 : 0.72);

        // Helical glowing blue energy motes spiraling around both MINING_EMITTER_L & MINING_EMITTER_R beams
        beamParticles.visible = true;
        for (let i = 0; i < beamPtCount; i++) {
          const isLeft = i % 2 === 0;
          const startOrigin = isLeft ? emitWorldL : emitWorldR;
          tmpDir.subVectors(beamEnd, startOrigin);
          const segLen = Math.max(0.1, tmpDir.length());
          tmpDir.divideScalar(segLen);
          tmpOrthoA.crossVectors(tmpDir, UP_Y);
          if (tmpOrthoA.lengthSq() < 1e-4) tmpOrthoA.set(1, 0, 0);
          else tmpOrthoA.normalize();
          tmpOrthoB.crossVectors(tmpDir, tmpOrthoA).normalize();

          const u = (((i / beamPtCount) + elapsed * (bestRock ? -1.45 : 1.85)) % 1.0 + 1.0) % 1.0;
          const spiralAng = u * 18.0 + elapsed * 9.5 + (isLeft ? 0 : Math.PI);
          const spiralRad = (0.25 + 0.52 * Math.sin(u * Math.PI)) * (bestRock ? 1.0 : 0.55);
          const ox = THREE.MathUtils.lerp(startOrigin.x, beamEnd.x, u) + (tmpOrthoA.x * Math.cos(spiralAng) + tmpOrthoB.x * Math.sin(spiralAng)) * spiralRad;
          const oy = THREE.MathUtils.lerp(startOrigin.y, beamEnd.y, u) + (tmpOrthoA.y * Math.cos(spiralAng) + tmpOrthoB.y * Math.sin(spiralAng)) * spiralRad;
          const oz = THREE.MathUtils.lerp(startOrigin.z, beamEnd.z, u) + (tmpOrthoA.z * Math.cos(spiralAng) + tmpOrthoB.z * Math.sin(spiralAng)) * spiralRad;
          const b = i * 3;
          beamPtPos[b] = ox; beamPtPos[b + 1] = oy; beamPtPos[b + 2] = oz;

          const fade = Math.sin(u * Math.PI);
          beamPtCol[b] = (0.18 + 0.35 * u) * fade;
          beamPtCol[b + 1] = (0.68 + 0.65 * u) * fade;
          beamPtCol[b + 2] = (1.35 + 0.55 * u) * fade;
        }
        beamPtGeo.attributes.position.needsUpdate = true;
        beamPtGeo.attributes.color.needsUpdate = true;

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
                notifyToast('CARGO HOLD FULL · DOCK AT MERIDIAN ARK [MARKET] TO SELL ORE');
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

      // Update 3D Polyhedral Ore Chunks: tumble into forward collector intake (<= 30m collect; > 30m scatter on LMB release!)
      const collectR = GAME_CONFIG.miningCollectRadius || 30;
      for (let i = oreChunks.length - 1; i >= 0; i--) {
        const ch = oreChunks[i];
        ch.mesh.rotation.x += ch.rotSpd.x * dt;
        ch.mesh.rotation.y += ch.rotSpd.y * dt;
        ch.mesh.rotation.z += ch.rotSpd.z * dt;

        const distToIntake = ch.pos.distanceTo(tmpIntake);
        const distToShip = Math.min(distToIntake, ch.pos.distanceTo(flight.position));
        if (!ch.scattering && !activeMiningBeam && distToShip > collectR) {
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
          if (distToIntake <= 4.2 || distToShip <= 5.5) {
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
          tmpDir.subVectors(tmpIntake, ch.pos).normalize();
          ch.pos.addScaledVector(tmpDir, 108 * dt);
          ch.mesh.position.copy(ch.pos);
        } else {
          tmpDir.subVectors(tmpIntake, ch.pos).normalize();
          ch.vel.lerp(tmpDir.multiplyScalar(78), Math.min(1, dt * 8.5));
          ch.pos.addScaledVector(ch.vel, dt);
          ch.mesh.position.copy(ch.pos);
        }
      }

      // --- B. Standard Combat Vessel Primary Weapons (Swiftwing / Astraea / Heliopause) ---
      phaseLaserMesh.visible = false;
      phaseImpactSprite.visible = false;

      let aimedEnemy = null;
      let bestAimDot = 0.980;
      for (const e of enemies) {
        if (e.dead) continue;
        tmpDir.subVectors(e.root.position, flight.position);
        const d = tmpDir.length();
        if (d > 480 || d < 1) continue;
        tmpDir.divideScalar(d);
        const dot = tmpDir.dot(aimDir);
        if (dot > bestAimDot) { bestAimDot = dot; aimedEnemy = e; }
      }
      const fireVec = aimedEnemy ? tmpPosB.subVectors(aimedEnemy.root.position, flight.position).normalize().clone() : aimDir;

      if (!isExcavator && firingLmb) {
        const wType = campaign.shipSpec.weaponType;
        if ((wType === 'twin_pulse' || wType === 'pulse_cannon') && gunCooldown <= 0) {
          gunCooldown = 0.145;
          for (const sx of [-0.15 * L, 0.15 * L]) {
            tmpPosA.set(sx, -0.02 * L, -0.46 * L).applyMatrix4(shipAssembly.root.matrixWorld);
            spawnBolt(tmpPosA, fireVec, 440 + flight.speed * 0.5, 16, true, 0x4ef6ff);
          }
          audio.playPulseCannon();
        } else if (wType === 'phase_laser') {
          tmpPosA.set(0, 0.01 * L, -0.48 * L).applyMatrix4(shipAssembly.root.matrixWorld);
          const laserEnd = aimedEnemy ? aimedEnemy.root.position.clone() : flight.position.clone().addScaledVector(aimDir, 380);
          orientCylinderBetween(phaseLaserMesh, tmpPosA, laserEnd, 0.85);
          if (aimedEnemy) {
            phaseImpactSprite.visible = true;
            phaseImpactSprite.position.copy(laserEnd);
            damageEnemy(aimedEnemy, 96 * dt, laserEnd);
          }
        } else if (wType === 'heavy_missile' || wType === 'heavy_salvo') {
          if (gunCooldown <= 0) {
            gunCooldown = 0.32;
            for (const sx of [-0.14 * L, 0.14 * L]) {
              tmpPosA.set(sx, 0.01 * L, -0.46 * L).applyMatrix4(shipAssembly.root.matrixWorld);
              spawnBolt(tmpPosA, fireVec, 400 + flight.speed * 0.5, 34, true, 0xffd268);
            }
            audio.playPulseCannon();
          }
          if (missileCooldown <= 0) {
            missileCooldown = 1.28;
            let lockTarget = aimedEnemy;
            if (!lockTarget) {
              let minD = 480;
              for (const e of enemies) {
                if (e.dead) continue;
                const d = e.root.position.distanceTo(flight.position);
                if (d < minD) { minD = d; lockTarget = e; }
              }
            }
            tmpPosA.set(0, 0.06 * L, -0.38 * L).applyMatrix4(shipAssembly.root.matrixWorld);
            spawnSeekerMissile(tmpPosA, aimDir, lockTarget);
          }
        }
      }

      // --- C. Update enemy_raider.glb Raiders (firing twin dark-crimson bolts from MUZZLE_L & MUZZLE_R!) ---
      const liveDroneTargets = droneBay?.getActiveWorldDrones ? droneBay.getActiveWorldDrones() : [];
      for (const e of enemies) {
        if (e.dead) continue;
        const distPlayer = e.root.position.distanceTo(flight.position);
        // In Open-Horizon Free Exploration Mode, raiders remain peaceful/neutral unless provoked by player fire!
        const isHostile = !campaign.freeExplorationMode || Boolean(e.provoked);
        if (isHostile && distPlayer < 410) {
          const orbitAng = elapsed * 0.50 + e.phase;
          tmpPosA.set(
            flight.position.x + Math.cos(orbitAng) * 124,
            flight.position.y + Math.sin(orbitAng * 1.4) * 24,
            flight.position.z + Math.sin(orbitAng) * 124
          );
          tmpDir.subVectors(tmpPosA, e.root.position);
          if (tmpDir.lengthSq() > 1) tmpDir.normalize();
          e.root.position.addScaledVector(tmpDir, 46 * dt);
          // Raider nose is -Z -> lookAt in Three.js points +Z for Object3D unless rotated, wait:
          // Let's orient -Z nose toward target cleanly using Matrix4.lookAt(eye, target, up)!
          tmpPosB.copy(flight.position);
          e.root.lookAt(
            e.root.position.x - (tmpPosB.x - e.root.position.x),
            e.root.position.y - (tmpPosB.y - e.root.position.y),
            e.root.position.z - (tmpPosB.z - e.root.position.z)
          );

          e.fireCd -= dt;
          if (e.fireCd <= 0 && distPlayer < 375) {
            e.fireCd = 1.18 + (e.phase % 0.42);
            let shotTargetPos = flight.position;
            if (liveDroneTargets.length > 0 && ((Math.floor(elapsed * 7 + e.phase) % 5) === 0)) {
              const dPick = liveDroneTargets[Math.floor(elapsed) % liveDroneTargets.length];
              if (dPick && dPick.pos.distanceTo(e.root.position) < 220) shotTargetPos = dPick.pos;
            }

            e.root.updateMatrixWorld(true);
            const boltHex = e.faction === 'sentinel' ? 0xff8a24 : 0xd92638;
            if (e.muzzleL && e.muzzleR) {
              for (const mzNode of [e.muzzleL, e.muzzleR]) {
                mzNode.getWorldPosition(tmpPosA);
                tmpDir.subVectors(shotTargetPos, tmpPosA).normalize();
                spawnBolt(tmpPosA, tmpDir, 255, e.dps * 0.58, false, boltHex, e.id);
              }
            } else {
              tmpDir.subVectors(shotTargetPos, e.root.position).normalize();
              spawnBolt(e.root.position, tmpDir, 255, e.dps * 1.15, false, boltHex, e.id);
            }
          }
        } else {
          const pAng = elapsed * 0.34 + e.phase;
          tmpPosA.set(
            e.anchor.x + Math.cos(pAng) * 52,
            e.anchor.y + Math.sin(pAng * 2.0) * 10,
            e.anchor.z + Math.sin(pAng) * 46
          );
          tmpDir.subVectors(tmpPosA, e.root.position);
          if (tmpDir.length() > 1.0) {
            e.root.lookAt(
              e.root.position.x - tmpDir.x,
              e.root.position.y - tmpDir.y,
              e.root.position.z - tmpDir.z
            );
            e.root.position.addScaledVector(tmpDir.normalize(), 25 * dt);
          }
        }
      }

      // --- D. Step Projectiles & Homing Missiles ---
      const shipHitRadius = Math.max(8.5, shipAssembly.spec.length * 0.42);
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.life -= dt;
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);
        let hit = false;

        if (p.friendly) {
          for (const e of enemies) {
            if (e.dead) continue;
            if (p.pos.distanceTo(e.root.position) <= e.radius + 2.5) {
              damageEnemy(e, p.dmg, p.pos);
              spawnShatterBurst(p.pos, 0x5ef8ff, 5, 0.42);
              hit = true;
              break;
            }
          }
        } else {
          for (const dr of liveDroneTargets) {
            if (p.pos.distanceTo(dr.pos) <= 3.2) {
              if (droneBay?.damageEquippedDrone) droneBay.damageEquippedDrone(dr.uid, p.dmg, p.pos);
              spawnShatterBurst(p.pos, 0xff5a4e, 5, 0.42);
              hit = true;
              break;
            }
          }
          if (!hit && p.pos.distanceTo(flight.position) <= shipHitRadius) {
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
          m.vel.lerp(tmpDir.multiplyScalar(205), Math.min(1, dt * 5.8));
        }
        m.pos.addScaledVector(m.vel, dt);
        m.mesh.position.copy(m.pos);
        m.mesh.lookAt(tmpPosA.copy(m.pos).add(m.vel));

        let hit = false;
        for (const e of enemies) {
          if (e.dead) continue;
          if (m.pos.distanceTo(e.root.position) <= e.radius + 4.5) {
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
          b.mesh.scale.setScalar(b.baseScale * (0.6 + u * 1.5));
          b.mesh.material.opacity = (1.0 - u) * 0.85;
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
