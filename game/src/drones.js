// v3.0 3-Class Bandwidth Drone System (Mining 25Mb / Combat 15Mb / Repair 10Mb), Individual HP & [G]+Click 450m Assignment.
import * as THREE from 'three';
import { GAME_CONFIG, DRONE_TYPES, STAR_SECTORS } from './config.js';
import { createRadialGlowSprite } from './shipMesh.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from './modelRegistry.js';

const tmpDir = new THREE.Vector3();
const tmpTargetPos = new THREE.Vector3();
const tmpProj = new THREE.Vector3();
const upAxis = new THREE.Vector3(0, 1, 0);
const raycaster = new THREE.Raycaster();
const ndcVec = new THREE.Vector2();

export function buildDroneClassMesh(droneType = 'combat') {
  const regKey = droneType === 'mining' ? 'drone_mining' : droneType === 'repair' ? 'drone_repair' : 'drone_combat';
  const glbClone = MODEL_REGISTRY[regKey]?.source === 'glb' ? getRegisteredGlbClone(regKey) : null;
  if (glbClone) return glbClone;

  const group = new THREE.Group();
  const S = 1.68;
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xb8c6d4, metalness: 0.78, roughness: 0.30 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x222a34, metalness: 0.82, roughness: 0.32 });

  if (droneType === 'mining') {
    // Heavy industrial mining drone + ventral 8t yellow-amber ore pod + twin laser prongs
    const amberMat = new THREE.MeshStandardMaterial({ color: 0xd9942e, metalness: 0.45, roughness: 0.38 });
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.42 * S, 0.24 * S, 0.56 * S), amberMat));
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * S, 0.18 * S, 0.44 * S, 10), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(0, -0.18 * S, 0.04 * S);
    group.add(pod);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.10 * S, 0.10 * S, 0.48 * S), hullMat);
      arm.position.set(s * 0.28 * S, 0, -0.18 * S);
      group.add(arm);
    }
    const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.09 * S, 10, 8), new THREE.MeshBasicMaterial({ color: 0x5ef8ff, toneMapped: false }));
    emitter.position.set(0, 0, -0.36 * S);
    const trail = createRadialGlowSprite(0xffbe55, 1.9, 1.9, 0.78);
    trail.position.set(0, 0, 0.34 * S);
    group.add(emitter, trail);
  } else if (droneType === 'repair') {
    // Nanite repair drone: clean white-emerald cross-frame + green harmonic projector dish
    const medMat = new THREE.MeshStandardMaterial({ color: 0xdaf2ea, metalness: 0.55, roughness: 0.28 });
    group.add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.22 * S, 0.22 * S, 0.16 * S, 12), medMat),
      new THREE.Mesh(new THREE.BoxGeometry(0.92 * S, 0.05 * S, 0.16 * S), darkMat),
      new THREE.Mesh(new THREE.BoxGeometry(0.16 * S, 0.05 * S, 0.92 * S), darkMat)
    );
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.11 * S, 10, 8), new THREE.MeshBasicMaterial({ color: 0x3eff9e, toneMapped: false }));
    dish.position.set(0, -0.04 * S, -0.26 * S);
    const halo = createRadialGlowSprite(0x3eff9e, 1.85, 1.85, 0.8);
    halo.position.set(0, 0, 0.28 * S);
    group.add(dish, halo);
  } else {
    // Combat interceptor drone: swept twin razor wings + twin pulse barrels
    group.add(
      new THREE.Mesh(new THREE.ConeGeometry(0.20 * S, 0.72 * S, 6), hullMat).rotateX(-Math.PI / 2),
      new THREE.Mesh(new THREE.BoxGeometry(1.06 * S, 0.04 * S, 0.28 * S), darkMat)
    );
    for (const s of [-1, 1]) {
      const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * S, 0.028 * S, 0.42 * S, 6), darkMat);
      gun.rotation.x = Math.PI / 2;
      gun.position.set(s * 0.36 * S, -0.03 * S, -0.16 * S);
      group.add(gun);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08 * S, 10, 8), new THREE.MeshBasicMaterial({ color: 0x4ef6ff, toneMapped: false }));
    eye.position.set(0, 0.03 * S, -0.24 * S);
    const trail = createRadialGlowSprite(0x4ef6ff, 1.8, 1.8, 0.8);
    trail.position.set(0, 0, 0.36 * S);
    group.add(eye, trail);
  }
  return group;
}

function makeDroneBeamAssembly(beamHex = 0x3eff9e) {
  const beamGroup = new THREE.Group();
  beamGroup.visible = false;
  const uPulse = { value: 0.9 };
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { uCol: { value: new THREE.Color(beamHex) }, uPulse },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uCol; uniform float uPulse;
      void main(){
        float d = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float aura = pow(clamp(d, 0.0, 1.0), 2.4);
        float core = pow(clamp(d, 0.0, 1.0), 10.0);
        float tip = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        gl_FragColor = vec4(mix(uCol, vec3(0.92, 1.0, 0.98), core * 0.82), (aura * 0.56 + core * 0.72) * tip * uPulse);
      }`,
  });
  for (const ry of [0, Math.PI / 2]) {
    const g = new THREE.PlaneGeometry(1.45, 1.0);
    g.translate(0, 0.5, 0);
    const m = new THREE.Mesh(g, beamMat);
    m.rotation.y = ry;
    beamGroup.add(m);
  }
  const impactGlow = createRadialGlowSprite(beamHex, 6.2, 6.2, 0.85);
  impactGlow.material.toneMapped = false;
  impactGlow.visible = false;
  return { beamGroup, uPulse, impactGlow };
}

export function createAutonomousDroneBay(worldScene) {
  const container = new THREE.Group();
  worldScene.add(container);

  const units = []; // synced 1:1 with campaign.equippedDrones by uid
  let deployed = false;
  let lockedMineTarget = null;    // rockObj from buildAsteroidBeltCluster
  let lockedCombatTarget = null;  // enemyObj from combatMining
  let autoDefendTarget = null;    // enemyObj that attacked mothership while idle
  let lockedSurveyTarget = null;  // { kind: 'sat'|'wreck', obj, pos, name }

  function removeUnitAt(idx) {
    const u = units[idx];
    if (!u) return;
    container.remove(u.mesh, u.laser.beamGroup, u.laser.impactGlow);
    units.splice(idx, 1);
  }

  function syncUnitsWithCampaign(campaign, shipPos) {
    const equipped = campaign?.equippedDrones || [];
    const eqIds = new Set(equipped.map((e) => e.uid));
    for (let i = units.length - 1; i >= 0; i--) {
      if (!eqIds.has(units[i].uid)) removeUnitAt(i);
    }
    for (let i = 0; i < equipped.length; i++) {
      const slot = equipped[i];
      let unit = units.find((u) => u.uid === slot.uid);
      if (!unit) {
        const meta = DRONE_TYPES[slot.type] || DRONE_TYPES.combat;
        const beamCol = slot.type === 'mining' ? 0x3ef0ff : slot.type === 'repair' ? 0x3eff98 : 0xff5a6e;
        const mesh = buildDroneClassMesh(slot.type);
        const laser = makeDroneBeamAssembly(beamCol);
        mesh.visible = deployed;
        const spawnPos = shipPos ? shipPos.clone().add(new THREE.Vector3((i - 1.5) * 4.5, 2.5, 4.0)) : new THREE.Vector3();
        mesh.position.copy(spawnPos);
        container.add(mesh, laser.beamGroup, laser.impactGlow);
        unit = {
          uid: slot.uid,
          type: slot.type,
          meta,
          slotRef: slot,
          mesh,
          laser,
          pos: spawnPos,
          phase: i * 1.35,
          state: 'orbit_ship', // 'orbit_ship' | 'mine_rock' | 'return_unload'
          carriedTons: 0,
          carriedOreId: null,
          unloadLapAng: 0,
          burstTimer: 0,
        };
        units.push(unit);
      } else {
        unit.slotRef = slot;
      }
    }
  }

  function hideUnitBeam(u) {
    u.laser.beamGroup.visible = false;
    u.laser.impactGlow.visible = false;
  }

  function aimUnitBeam(u, targetPos, elapsed) {
    tmpDir.subVectors(targetPos, u.pos);
    const len = tmpDir.length();
    if (len < 0.2) { hideUnitBeam(u); return; }
    u.laser.beamGroup.visible = true;
    u.laser.impactGlow.visible = true;
    u.laser.beamGroup.position.copy(u.pos);
    u.laser.beamGroup.scale.set(1, len, 1);
    u.laser.beamGroup.quaternion.setFromUnitVectors(upAxis, tmpDir.divideScalar(len));
    u.laser.uPulse.value = 0.78 + 0.22 * Math.sin(elapsed * 28.0 + u.phase);
    u.laser.impactGlow.position.copy(targetPos);
  }

  return {
    get isDeployed() { return deployed; },
    get activeCount() { return deployed ? units.length : 0; },
    get lockedLabel() {
      if (lockedCombatTarget && !lockedCombatTarget.dead) return `${lockedCombatTarget.name}`;
      if (lockedMineTarget && !lockedMineTarget.depleted) return `${lockedMineTarget.name}`;
      if (lockedSurveyTarget) return `${lockedSurveyTarget.name}`;
      if (autoDefendTarget && !autoDefendTarget.dead) return `AUTO: ${autoDefendTarget.name}`;
      return '';
    },
    configureForShip(shipSpec, upgrades, campaign = null, shipPos = null) {
      while (units.length) removeUnitAt(units.length - 1);
      if (campaign) syncUnitsWithCampaign(campaign, shipPos);
    },
    toggleDeploy(forceState, shipPos = null, campaign = null, notifyToast = null) {
      if (campaign) syncUnitsWithCampaign(campaign, shipPos);
      const eqCount = campaign ? campaign.equippedDrones.length : units.length;
      const wantDeploy = typeof forceState === 'boolean' ? forceState : !deployed;
      if (wantDeploy && eqCount === 0) {
        deployed = false;
        if (notifyToast) notifyToast('暂未装配无人机，请前往空间站装配');
        return false;
      }
      deployed = wantDeploy;
      if (!deployed) {
        lockedMineTarget = null;
        lockedCombatTarget = null;
        autoDefendTarget = null;
        lockedSurveyTarget = null;
      }
      units.forEach((u, i) => {
        u.mesh.visible = deployed;
        if (deployed && shipPos) {
          u.pos.set(shipPos.x + (i - 1.5) * 5.5, shipPos.y + 3.2, shipPos.z + 4.5);
          u.mesh.position.copy(u.pos);
          u.state = 'orbit_ship';
        } else {
          hideUnitBeam(u);
        }
      });
      if (notifyToast) {
        if (deployed) notifyToast('无人机群已放飞 · 按住 [G] + 鼠标点击目标 指派无人机采集/迎击');
        else notifyToast('无人机群已收回舱内 · 正在自动缓慢修复机体耐久');
      }
      return deployed;
    },
    getActiveWorldDrones() {
      if (!deployed) return [];
      return units.map((u) => ({ uid: u.uid, type: u.type, pos: u.pos }));
    },
    damageEquippedDrone(uid, dmg, hitPos = null, campaign = null, notifyToast = null, audio = null) {
      const idx = units.findIndex((u) => u.uid === uid);
      if (idx < 0) return;
      const u = units[idx];
      u.slotRef.hp = Math.max(0, u.slotRef.hp - dmg);
      if (u.slotRef.hp <= 0) {
        const dName = u.meta.name;
        if (campaign) {
          const eqIdx = campaign.equippedDrones.findIndex((s) => s.uid === uid);
          if (eqIdx >= 0) campaign.equippedDrones.splice(eqIdx, 1);
        }
        removeUnitAt(idx);
        audio?.playExplosion?.();
        if (notifyToast) notifyToast(`警告：${dName} 耐久归零被敌火击毁！`);
      }
    },
    notifyMothershipAttacked(attackerEnemy) {
      if (!deployed || !attackerEnemy || attackerEnemy.dead) return;
      // Only auto-engage if player has not manually overridden combat target via G+Click
      if (!lockedCombatTarget || lockedCombatTarget.dead) {
        autoDefendTarget = attackerEnemy;
      }
    },
    assignTargetAtScreen(ndcX, ndcY, camera, shipPos, campaign, sectorRuntime, combatSystem, notifyToast) {
      syncUnitsWithCampaign(campaign, shipPos);
      if ((campaign?.equippedDrones?.length || 0) === 0) {
        if (notifyToast) notifyToast('暂未装配无人机，请前往空间站装配');
        return false;
      }
      if (!deployed) {
        if (notifyToast) notifyToast('请先按 [R] 放飞无人机');
        return false;
      }

      ndcVec.set(ndcX, ndcY);
      raycaster.setFromCamera(ndcVec, camera);

      // Evaluate candidate clickable targets (Enemies, Ore Rocks, Unrepaired Satellites) using ray + screen-space magnet
      const candidates = [];
      const enemies = combatSystem?.getEnemies ? combatSystem.getEnemies() : [];
      for (const e of enemies) {
        if (e.dead) continue;
        tmpProj.copy(e.root.position).project(camera);
        if (tmpProj.z > 1) continue;
        const scrDist = Math.hypot(tmpProj.x - ndcX, tmpProj.y - ndcY);
        if (scrDist <= 0.095) candidates.push({ kind: 'enemy', obj: e, pos: e.root.position, name: e.name, scrDist: scrDist * 0.85 });
      }

      const rocks = combatSystem?.getAllMineableRocks ? combatSystem.getAllMineableRocks(sectorRuntime) : [];
      for (const rk of rocks) {
        if (rk.depleted) continue;
        rk.root.getWorldPosition(tmpTargetPos);
        tmpProj.copy(tmpTargetPos).project(camera);
        if (tmpProj.z > 1) continue;
        const scrDist = Math.hypot(tmpProj.x - ndcX, tmpProj.y - ndcY);
        if (scrDist <= 0.095) candidates.push({ kind: 'rock', obj: rk, pos: tmpTargetPos.clone(), name: rk.name, scrDist });
      }

      for (const sat of (sectorRuntime?.satellites || [])) {
        if (sat.data.repaired) continue;
        tmpProj.copy(sat.root.position).project(camera);
        if (tmpProj.z > 1) continue;
        const scrDist = Math.hypot(tmpProj.x - ndcX, tmpProj.y - ndcY);
        if (scrDist <= 0.09) candidates.push({ kind: 'sat', obj: sat, pos: sat.root.position, name: sat.data.name, scrDist });
      }

      if (candidates.length === 0) {
        if (notifyToast) notifyToast('未点中有效目标（可点击矿石小行星、敌舰或受损卫星）');
        return false;
      }

      candidates.sort((a, b) => a.scrDist - b.scrDist);
      const picked = candidates[0];
      const dist = shipPos.distanceTo(picked.pos);
      const maxR = GAME_CONFIG.droneControlRange || 450;

      if (dist > maxR) {
        if (notifyToast) notifyToast('目标超出无人机最大控制距离 450m');
        return false;
      }

      if (picked.kind === 'enemy') {
        const hasCombat = units.some((u) => u.type === 'combat');
        lockedCombatTarget = picked.obj;
        autoDefendTarget = null;
        if (notifyToast) {
          notifyToast(hasCombat
            ? `战斗无人机已锁定迎击 [${picked.name}] (${Math.round(dist)}m)`
            : `已标记敌舰 [${picked.name}]（当前未装备战斗无人机）`);
        }
      } else if (picked.kind === 'rock') {
        const hasMining = units.some((u) => u.type === 'mining');
        lockedMineTarget = picked.obj;
        for (const u of units) {
          if (u.type === 'mining' && u.state === 'orbit_ship') u.state = 'mine_rock';
        }
        if (notifyToast) {
          notifyToast(hasMining
            ? `采矿无人机已指派采集 [${picked.name}] (${Math.round(dist)}m)`
            : `已标记矿石 [${picked.name}]（当前未装备采矿无人机）`);
        }
      } else if (picked.kind === 'sat') {
        lockedSurveyTarget = picked;
        if (notifyToast) notifyToast(`工程无人机已前往抢修 [${picked.name}] (${Math.round(dist)}m)`);
      }
      return true;
    },
    getHudSummary(shipPos, campaign) {
      const maxR = GAME_CONFIG.droneControlRange || 450;
      let tName = '护航待命 · STANDBY';
      let tDist = null;
      if (lockedCombatTarget && !lockedCombatTarget.dead) {
        tName = lockedCombatTarget.name;
        tDist = Math.round(shipPos.distanceTo(lockedCombatTarget.root.position));
      } else if (autoDefendTarget && !autoDefendTarget.dead) {
        tName = `迎击: ${autoDefendTarget.name}`;
        tDist = Math.round(shipPos.distanceTo(autoDefendTarget.root.position));
      } else if (lockedMineTarget && !lockedMineTarget.depleted) {
        lockedMineTarget.root.getWorldPosition(tmpTargetPos);
        tName = lockedMineTarget.name;
        tDist = Math.round(shipPos.distanceTo(tmpTargetPos));
      } else if (lockedSurveyTarget && !lockedSurveyTarget.obj.data.repaired) {
        tName = lockedSurveyTarget.name;
        tDist = Math.round(shipPos.distanceTo(lockedSurveyTarget.pos));
      }
      return {
        deployed,
        activeCount: deployed ? units.length : 0,
        totalEquipped: campaign?.equippedDrones?.length || 0,
        usedBandwidth: campaign?.usedBandwidth ? campaign.usedBandwidth() : 0,
        maxBandwidth: campaign?.shipSpec?.droneBandwidth || 50,
        targetName: tName,
        targetDist: tDist,
        maxRange: maxR,
      };
    },
    updateAutonomousSurveyDrones(shipPos, sectorRuntime, campaign, recordDiscoveryFn, callouts, audio, dt, elapsed, combatSystem = null, notifyToast = null) {
      syncUnitsWithCampaign(campaign, shipPos);

      // When stowed inside drone bay (!deployed), slowly regenerate damaged drone HP
      if (!deployed) {
        for (const slot of (campaign?.equippedDrones || [])) {
          if (slot.hp < slot.maxHp) slot.hp = Math.min(slot.maxHp, slot.hp + 7.5 * dt);
        }
        return;
      }

      const maxR = GAME_CONFIG.droneControlRange || 450;
      const overclock = campaign.upgrades.has('drone_overclock') ? 1.38 : 1.0;

      // Enforce 450m maximum control range leash!
      if (lockedMineTarget) {
        if (lockedMineTarget.depleted) {
          lockedMineTarget = null;
        } else {
          lockedMineTarget.root.getWorldPosition(tmpTargetPos);
          if (shipPos.distanceTo(tmpTargetPos) > maxR) {
            lockedMineTarget = null;
            if (notifyToast) notifyToast('超出 450m 最大控制距离，采矿无人机已中止采集返航');
          }
        }
      }
      if (lockedCombatTarget) {
        if (lockedCombatTarget.dead) {
          lockedCombatTarget = null;
        } else if (shipPos.distanceTo(lockedCombatTarget.root.position) > maxR) {
          lockedCombatTarget = null;
          if (notifyToast) notifyToast('敌舰超出 450m 最大控制距离，战斗无人机已返航护航');
        }
      }
      if (autoDefendTarget) {
        if (autoDefendTarget.dead || shipPos.distanceTo(autoDefendTarget.root.position) > maxR) {
          autoDefendTarget = null;
        }
      }
      if (lockedSurveyTarget) {
        if (lockedSurveyTarget.obj.data.repaired || shipPos.distanceTo(lockedSurveyTarget.pos) > maxR) {
          lockedSurveyTarget = null;
        }
      }

      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        const baseOrbitAng = u.phase + elapsed * 1.65;

        // --- CLASS 1: REPAIR DRONE (10 Mbit) — orbits mothership & repairs Shield/Armor even under fire! ---
        if (u.type === 'repair') {
          const orbitR = 7.8 + (i % 2) * 1.8;
          const desired = new THREE.Vector3(
            shipPos.x + Math.cos(baseOrbitAng) * orbitR,
            shipPos.y + 2.4 + Math.sin(elapsed * 2.4 + i) * 1.1,
            shipPos.z + Math.sin(baseOrbitAng) * orbitR
          );
          u.pos.lerp(desired, Math.min(1, dt * 6.5));
          u.mesh.position.copy(u.pos);

          const needShield = (campaign.shield ?? 0) < (campaign.shipSpec.maxShield || 100) - 0.2;
          const needHull = campaign.hull < campaign.shipSpec.maxHull - 0.2;
          if (needShield || needHull) {
            u.mesh.lookAt(shipPos);
            aimUnitBeam(u, shipPos, elapsed);
            if (needShield) {
              campaign.shield = Math.min(campaign.shipSpec.maxShield, (campaign.shield || 0) + 5.2 * overclock * dt);
            }
            if (needHull) {
              campaign.hull = Math.min(campaign.shipSpec.maxHull, campaign.hull + 3.6 * overclock * dt);
            }
          } else if (lockedSurveyTarget) {
            // Bonus utility: repair drone can also fix damaged relay satellite when assigned
            u.pos.lerp(lockedSurveyTarget.pos.clone().add(new THREE.Vector3(6, 5, 6)), Math.min(1, dt * 3.5));
            u.mesh.position.copy(u.pos);
            u.mesh.lookAt(lockedSurveyTarget.pos);
            if (u.pos.distanceTo(lockedSurveyTarget.pos) < 28) {
              aimUnitBeam(u, lockedSurveyTarget.pos, elapsed);
              u.burstTimer += dt * overclock;
              if (u.burstTimer >= 1.8 && !lockedSurveyTarget.obj.data.repaired) {
                u.burstTimer = 0;
                const sat = lockedSurveyTarget.obj;
                sat.setRepaired(true);
                campaign.repairedRelayIds.add(sat.data.id);
                recordDiscoveryFn?.(campaign, sat.data.id, sat.data.name, sat.data.discoveryNote, sat.data.dataValue, true);
                audio?.playDiscoveryChime?.();
                lockedSurveyTarget = null;
              }
            } else hideUnitBeam(u);
          } else {
            hideUnitBeam(u);
            u.mesh.rotation.set(0, -baseOrbitAng, 0.22 * Math.sin(elapsed * 2.5 + i));
          }
          continue;
        }

        // --- CLASS 2: COMBAT DRONE (15 Mbit) — attacks G+Click enemy or auto-intercepts mothership attacker! ---
        if (u.type === 'combat') {
          const foe = (lockedCombatTarget && !lockedCombatTarget.dead) ? lockedCombatTarget
            : (autoDefendTarget && !autoDefendTarget.dead) ? autoDefendTarget : null;

          if (foe) {
            const dogAng = u.phase + elapsed * 3.1;
            const standOff = 20 + (i % 3) * 3.5;
            const goal = new THREE.Vector3(
              foe.root.position.x + Math.cos(dogAng) * standOff,
              foe.root.position.y + 4.5 * Math.sin(dogAng * 1.3),
              foe.root.position.z + Math.sin(dogAng) * standOff
            );
            u.pos.lerp(goal, Math.min(1, dt * 4.8 * overclock));
            u.mesh.position.copy(u.pos);
            u.mesh.lookAt(foe.root.position);

            if (u.pos.distanceTo(foe.root.position) < 42) {
              // Rapid pulse laser bursts
              const duty = (elapsed * 4.5 + u.phase) % 1.0;
              if (duty < 0.68) {
                aimUnitBeam(u, foe.root.position, elapsed);
                combatSystem?.damageEnemy?.(foe, 24.0 * overclock * dt, foe.root.position);
              } else {
                hideUnitBeam(u);
              }
            } else {
              hideUnitBeam(u);
            }
          } else {
            hideUnitBeam(u);
            const orbitR = 9.8 + (i % 3) * 2.2;
            const guardPos = new THREE.Vector3(
              shipPos.x + Math.cos(baseOrbitAng) * orbitR,
              shipPos.y + 1.6 + Math.sin(elapsed * 2.2 + i) * 1.2,
              shipPos.z + Math.sin(baseOrbitAng) * orbitR
            );
            u.pos.lerp(guardPos, Math.min(1, dt * 5.4));
            u.mesh.position.copy(u.pos);
            u.mesh.rotation.set(0, -baseOrbitAng, 0.25 * Math.sin(elapsed * 2.6 + i));
          }
          continue;
        }

        // --- CLASS 3: MINING DRONE (25 Mbit, 8t pod) — cut rock -> orbit mothership 1 lap to unload -> auto-return! ---
        if (u.type === 'mining') {
          const podCap = u.meta.orePodCapacity || 8;
          if (u.state === 'orbit_ship') {
            if (u.carriedTons > 0.05 && campaign.cargoFreeTons() > 0.05) {
              u.state = 'return_unload';
              u.unloadLapAng = 0;
            } else if (lockedMineTarget && !lockedMineTarget.depleted && campaign.cargoFreeTons() > 0.05) {
              u.state = 'mine_rock';
            }
          }

          if (u.state === 'mine_rock') {
            if (!lockedMineTarget || lockedMineTarget.depleted || campaign.cargoFreeTons() <= 0.05) {
              hideUnitBeam(u);
              u.state = u.carriedTons > 0.05 ? 'return_unload' : 'orbit_ship';
              u.unloadLapAng = 0;
            } else {
              lockedMineTarget.root.getWorldPosition(tmpTargetPos);
              const cutAng = u.phase + elapsed * 1.15;
              const standOff = lockedMineTarget.radius + 7.5;
              const goal = new THREE.Vector3(
                tmpTargetPos.x + Math.cos(cutAng) * standOff,
                tmpTargetPos.y + 3.5 * Math.sin(cutAng * 1.5),
                tmpTargetPos.z + Math.sin(cutAng) * standOff
              );
              u.pos.lerp(goal, Math.min(1, dt * 3.8 * overclock));
              u.mesh.position.copy(u.pos);
              u.mesh.lookAt(tmpTargetPos);

              if (u.pos.distanceTo(tmpTargetPos) <= standOff + 14.0) {
                // Long-burst cutting laser into rock surface
                aimUnitBeam(u, tmpTargetPos, elapsed);
                const want = Math.min(podCap - u.carriedTons, 2.35 * overclock * dt);
                const carved = combatSystem?.carveOreFromRock ? combatSystem.carveOreFromRock(lockedMineTarget, want) : want;
                if (carved > 0) {
                  u.carriedTons += carved;
                  u.carriedOreId = lockedMineTarget.oreId;
                }
                if (u.carriedTons >= podCap - 0.02 || lockedMineTarget.depleted) {
                  hideUnitBeam(u);
                  u.state = 'return_unload';
                  u.unloadLapAng = 0;
                }
              } else {
                hideUnitBeam(u);
              }
            }
          } else if (u.state === 'return_unload') {
            hideUnitBeam(u);
            const distHome = u.pos.distanceTo(shipPos);
            if (distHome > 16.5) {
              // Fly briskly back to mothership
              tmpDir.subVectors(shipPos, u.pos).normalize();
              u.pos.addScaledVector(tmpDir, Math.min(distHome - 11.0, 68 * overclock * dt));
              u.mesh.position.copy(u.pos);
              u.mesh.lookAt(shipPos);
            } else {
              // Orbit mothership one full revolution (2*PI) to transfer 8t ore pod into cargo hold!
              u.unloadLapAng += dt * 4.4 * overclock;
              const lapA = u.phase + u.unloadLapAng;
              u.pos.set(
                shipPos.x + Math.cos(lapA) * 9.5,
                shipPos.y + 2.2,
                shipPos.z + Math.sin(lapA) * 9.5
              );
              u.mesh.position.copy(u.pos);
              u.mesh.rotation.set(0, -lapA, 0.25);

              if (u.unloadLapAng >= Math.PI * 2) {
                const unloaded = campaign.addOreToCargo(u.carriedOreId || 'cryo_ore', u.carriedTons);
                u.carriedTons = Math.max(0, u.carriedTons - unloaded);
                audio?.playCapsuleCollect?.();
                if (unloaded > 0) {
                  callouts?.spawn(shipPos, `DRONE UNLOAD +${unloaded.toFixed(1)}t`, 'cyan');
                  if (notifyToast) notifyToast(`采矿无人机完成环绕卸货：+${unloaded.toFixed(1)}t 矿石已入舱`);
                }
                if (campaign.cargoFreeTons() <= 0.05) {
                  u.state = 'orbit_ship';
                  if (notifyToast) notifyToast('母舰货舱已满，采矿无人机暂停返工并护航待命');
                } else if (lockedMineTarget && !lockedMineTarget.depleted) {
                  u.state = 'mine_rock';
                } else {
                  u.state = 'orbit_ship';
                }
              }
            }
          } else {
            hideUnitBeam(u);
            const orbitR = 8.8 + (i % 3) * 2.0;
            const idlePos = new THREE.Vector3(
              shipPos.x + Math.cos(baseOrbitAng) * orbitR,
              shipPos.y + 1.2 + Math.sin(elapsed * 2.1 + i) * 1.0,
              shipPos.z + Math.sin(baseOrbitAng) * orbitR
            );
            u.pos.lerp(idlePos, Math.min(1, dt * 5.0));
            u.mesh.position.copy(u.pos);
            u.mesh.rotation.set(0, -baseOrbitAng, 0.2 * Math.sin(elapsed * 2.2 + i));
          }
        }
      }
    },
    clearSectorTransient() {
      lockedMineTarget = null;
      lockedCombatTarget = null;
      autoDefendTarget = null;
      lockedSurveyTarget = null;
      for (const u of units) {
        u.state = 'orbit_ship';
        u.pos.set(0, 0, 0);
        hideUnitBeam(u);
      }
    },
  };
}
