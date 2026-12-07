// v3.1 3-Class .glb Drones (drone_mining/combat/repair.glb) with MUZZLE / MUZZLE_L / MUZZLE_R & ENGINE_0..1 Sockets.
import * as THREE from 'three';
import { GAME_CONFIG, DRONE_TYPES } from './config.js';
import { createRadialGlowSprite } from './shipMesh.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from './modelRegistry.js';

export function buildDroneClassMesh(droneType = 'combat') {
  const regKey = droneType === 'mining' ? 'drone_mining' : droneType === 'repair' ? 'drone_repair' : 'drone_combat';
  const plumeHex = droneType === 'mining' ? 0x45dcff : droneType === 'repair' ? 0x4effa8 : 0xff6258;
  const glbClone = MODEL_REGISTRY[regKey]?.source === 'glb' ? getRegisteredGlbClone(regKey) : null;

  if (glbClone) {
    const wrapper = new THREE.Group();
    wrapper.add(glbClone);
    glbClone.updateMatrixWorld(true);

    // Mount lively micro thruster trails onto ENGINE_0 and ENGINE_1 sockets of the .glb!
    const enginePlumes = [];
    for (const engName of ['ENGINE_0', 'ENGINE_1']) {
      const engNode = glbClone.getObjectByName(engName);
      if (!engNode) continue;
      const halo = createRadialGlowSprite(plumeHex, 0.95, 0.95, 0.85);
      halo.material.toneMapped = false;
      halo.position.set(0, 0, 0.06);

      const coneGeo = new THREE.CylinderGeometry(0.08, 0.01, 0.85, 8, 1, true);
      coneGeo.translate(0, -0.425, 0);
      coneGeo.rotateX(-Math.PI / 2);
      const cone = new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(plumeHex).multiplyScalar(1.65),
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      );
      engNode.add(halo, cone);
      enginePlumes.push(cone);
    }

    wrapper.userData = {
      isGlbBacked: true,
      muzzle: glbClone.getObjectByName('MUZZLE'),
      muzzleL: glbClone.getObjectByName('MUZZLE_L'),
      muzzleR: glbClone.getObjectByName('MUZZLE_R'),
      enginePlumes,
    };
    return wrapper;
  }

  // Procedural fallback only if .glb is still loading
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xb8c6d4, metalness: 0.78, roughness: 0.30 });
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 1.4), hullMat));
  const trail = createRadialGlowSprite(plumeHex, 1.4, 1.4, 0.8);
  trail.position.set(0, 0, 0.8);
  group.add(trail);
  group.userData = { isGlbBacked: false, enginePlumes: [] };
  return group;
}

function makeDroneBeamAssembly(beamHex = 0x3eff9e, width = 1.05) {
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
        float core = pow(clamp(d, 0.0, 1.0), 9.0);
        float tip = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        gl_FragColor = vec4(mix(uCol, vec3(0.92, 1.0, 0.98), core * 0.72), (aura * 0.48 + core * 0.68) * tip * uPulse);
      }`,
  });
  for (const ry of [0, Math.PI / 2]) {
    const g = new THREE.PlaneGeometry(width, 1.0);
    g.translate(0, 0.5, 0);
    const m = new THREE.Mesh(g, beamMat);
    m.rotation.y = ry;
    beamGroup.add(m);
  }
  const impactGlow = createRadialGlowSprite(beamHex, 4.4, 4.4, 0.78);
  impactGlow.material.toneMapped = false;
  impactGlow.visible = false;
  return { beamGroup, uPulse, impactGlow };
}

// Orient a -Z forward .glb drone mesh so its -Z nose points directly toward targetWorldPos!
function lookAtNegativeZ(obj3d, targetWorldPos) {
  const p = obj3d.position;
  obj3d.lookAt(2 * p.x - targetWorldPos.x, 2 * p.y - targetWorldPos.y, 2 * p.z - targetWorldPos.z);
}

const tmpDir = new THREE.Vector3();
const tmpOrigin = new THREE.Vector3();
const tmpOrigin2 = new THREE.Vector3();
const tmpTargetPos = new THREE.Vector3();
const tmpProj = new THREE.Vector3();
const upAxis = new THREE.Vector3(0, 1, 0);
const raycaster = new THREE.Raycaster();
const ndcVec = new THREE.Vector2();

export function createAutonomousDroneBay(worldScene) {
  const container = new THREE.Group();
  worldScene.add(container);

  const units = [];
  let deployed = false;
  let lockedMineTarget = null;
  let lockedCombatTarget = null;
  let autoDefendTarget = null;
  let lockedSurveyTarget = null;

  function removeUnitAt(idx) {
    const u = units[idx];
    if (!u) return;
    container.remove(u.mesh, u.laser.beamGroup, u.laser.impactGlow);
    if (u.laserR) container.remove(u.laserR.beamGroup, u.laserR.impactGlow);
    units.splice(idx, 1);
  }

  function syncUnitsWithCampaign(campaign, shipPos) {
    const equipped = campaign?.equippedDrones || [];
    const eqIds = new Set(equipped.map((e) => e.uid));
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i];
      const regKey = u.type === 'mining' ? 'drone_mining' : u.type === 'repair' ? 'drone_repair' : 'drone_combat';
      const shouldUpgradeToGlb = !u.mesh.userData?.isGlbBacked && MODEL_REGISTRY[regKey]?.source === 'glb' && Boolean(getRegisteredGlbClone(regKey));
      if (!eqIds.has(u.uid) || shouldUpgradeToGlb) removeUnitAt(i);
    }
    for (let i = 0; i < equipped.length; i++) {
      const slot = equipped[i];
      let unit = units.find((u) => u.uid === slot.uid);
      if (!unit) {
        const meta = DRONE_TYPES[slot.type] || DRONE_TYPES.combat;
        const beamCol = slot.type === 'mining' ? 0x38d8ff : slot.type === 'repair' ? 0x4effa8 : 0xff5a68;
        const mesh = buildDroneClassMesh(slot.type);
        const laser = makeDroneBeamAssembly(beamCol, slot.type === 'combat' ? 0.65 : 1.05);
        const laserR = slot.type === 'combat' ? makeDroneBeamAssembly(beamCol, 0.65) : null;
        mesh.visible = deployed;
        const spawnPos = shipPos ? shipPos.clone().add(new THREE.Vector3((i - 1.5) * 6.0, 3.5, 5.0)) : new THREE.Vector3();
        mesh.position.copy(spawnPos);
        container.add(mesh, laser.beamGroup, laser.impactGlow);
        if (laserR) container.add(laserR.beamGroup, laserR.impactGlow);
        unit = {
          uid: slot.uid,
          type: slot.type,
          meta,
          slotRef: slot,
          mesh,
          laser,
          laserR,
          pos: spawnPos,
          phase: i * 1.45,
          state: 'orbit_ship',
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

  function hideUnitBeams(u) {
    u.laser.beamGroup.visible = false;
    u.laser.impactGlow.visible = false;
    if (u.laserR) {
      u.laserR.beamGroup.visible = false;
      u.laserR.impactGlow.visible = false;
    }
  }

  function aimSingleBeam(beamRig, originPos, targetPos, elapsed, phase) {
    tmpDir.subVectors(targetPos, originPos);
    const len = tmpDir.length();
    if (len < 0.2) {
      beamRig.beamGroup.visible = false;
      beamRig.impactGlow.visible = false;
      return;
    }
    beamRig.beamGroup.visible = true;
    beamRig.impactGlow.visible = true;
    beamRig.beamGroup.position.copy(originPos);
    beamRig.beamGroup.scale.set(1, len, 1);
    beamRig.beamGroup.quaternion.setFromUnitVectors(upAxis, tmpDir.divideScalar(len));
    beamRig.uPulse.value = 0.78 + 0.22 * Math.sin(elapsed * 28.0 + phase);
    beamRig.impactGlow.position.copy(targetPos);
  }

  function aimDroneMuzzleBeam(u, targetPos, elapsed) {
    u.mesh.updateMatrixWorld(true);
    const ud = u.mesh.userData || {};
    if (u.type === 'combat' && ud.muzzleL && ud.muzzleR && u.laserR) {
      ud.muzzleL.getWorldPosition(tmpOrigin);
      ud.muzzleR.getWorldPosition(tmpOrigin2);
      aimSingleBeam(u.laser, tmpOrigin, targetPos, elapsed, u.phase);
      aimSingleBeam(u.laserR, tmpOrigin2, targetPos, elapsed, u.phase + 1.5);
      return;
    }
    if (ud.muzzle) ud.muzzle.getWorldPosition(tmpOrigin);
    else tmpOrigin.copy(u.pos);
    aimSingleBeam(u.laser, tmpOrigin, targetPos, elapsed, u.phase);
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
    setLockedTargetsDirect({ mineRock = undefined, combatEnemy = undefined } = {}) {
      if (mineRock !== undefined) {
        lockedMineTarget = mineRock;
        for (const u of units) {
          if (u.type === 'mining') u.state = mineRock ? 'mine_rock' : 'orbit_ship';
        }
      }
      if (combatEnemy !== undefined) {
        lockedCombatTarget = combatEnemy;
      }
    },
    toggleDeploy(forceState, shipPos = null, campaign = null, notifyToast = null) {
      if (campaign) syncUnitsWithCampaign(campaign, shipPos);
      const eqCount = campaign ? campaign.equippedDrones.length : units.length;
      const wantDeploy = typeof forceState === 'boolean' ? forceState : !deployed;
      if (wantDeploy && eqCount === 0) {
        deployed = false;
        if (notifyToast) notifyToast('NO DRONES EQUIPPED · DOCK AT STATION [FITTING] TO MOUNT DRONES');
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
          u.pos.set(shipPos.x + (i - 1.5) * 7.5, shipPos.y + 4.2, shipPos.z + 6.5);
          u.mesh.position.copy(u.pos);
          u.state = 'orbit_ship';
        } else {
          hideUnitBeams(u);
        }
      });
      if (notifyToast) {
        if (deployed) notifyToast('DRONE WING DEPLOYED · HOLD [G] + LEFT CLICK TARGET TO ASSIGN');
        else notifyToast('DRONE WING RECALLED · NANITE BAY RESTORING DRONE INTEGRITY');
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
        if (notifyToast) notifyToast(`ALERT: ${dName.toUpperCase()} DESTROYED BY HOSTILE FIRE`);
      }
    },
    notifyMothershipAttacked(attackerEnemy) {
      if (!deployed || !attackerEnemy || attackerEnemy.dead) return;
      if (!lockedCombatTarget || lockedCombatTarget.dead) {
        autoDefendTarget = attackerEnemy;
      }
    },
    assignTargetAtScreen(ndcX, ndcY, camera, shipPos, campaign, sectorRuntime, combatSystem, notifyToast) {
      syncUnitsWithCampaign(campaign, shipPos);
      if ((campaign?.equippedDrones?.length || 0) === 0) {
        if (notifyToast) notifyToast('NO DRONES EQUIPPED · DOCK AT STATION [FITTING] TO MOUNT DRONES');
        return false;
      }
      if (!deployed) {
        if (notifyToast) notifyToast('PRESS [R] TO DEPLOY DRONE WING FIRST');
        return false;
      }

      ndcVec.set(ndcX, ndcY);
      raycaster.setFromCamera(ndcVec, camera);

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
        if (notifyToast) notifyToast('NO VALID TARGET AT CURSOR (CLICK ORE ASTEROID, HOSTILE OR RELAY)');
        return false;
      }

      candidates.sort((a, b) => a.scrDist - b.scrDist);
      const picked = candidates[0];
      const dist = shipPos.distanceTo(picked.pos);
      const maxR = GAME_CONFIG.droneControlRange || 450;

      if (dist > maxR) {
        if (notifyToast) notifyToast('TARGET BEYOND 450m MAXIMUM DRONE CONTROL RANGE');
        return false;
      }

      if (picked.kind === 'enemy') {
        const hasCombat = units.some((u) => u.type === 'combat');
        lockedCombatTarget = picked.obj;
        autoDefendTarget = null;
        if (notifyToast) {
          notifyToast(hasCombat
            ? `INTERCEPT · ENGAGED: ${picked.name} (${Math.round(dist)}m)`
            : `HOSTILE MARKED: ${picked.name} (NO COMBAT DRONE EQUIPPED)`);
        }
      } else if (picked.kind === 'rock') {
        const hasMining = units.some((u) => u.type === 'mining');
        lockedMineTarget = picked.obj;
        for (const u of units) {
          if (u.type === 'mining' && u.state === 'orbit_ship') u.state = 'mine_rock';
        }
        if (notifyToast) {
          notifyToast(hasMining
            ? `MINING · LOCKED: ${picked.name} (${Math.round(dist)}m)`
            : `ORE MARKED: ${picked.name} (NO MINING DRONE EQUIPPED)`);
        }
      } else if (picked.kind === 'sat') {
        lockedSurveyTarget = picked;
        if (notifyToast) notifyToast(`REPAIR · DISPATCHED: ${picked.name} (${Math.round(dist)}m)`);
      }
      return true;
    },
    getHudSummary(shipPos, campaign) {
      const maxR = GAME_CONFIG.droneControlRange || 450;
      let tName = 'ESCORT · STANDBY';
      let tDist = null;
      if (lockedCombatTarget && !lockedCombatTarget.dead) {
        tName = `INTERCEPT · ${lockedCombatTarget.name}`;
        tDist = Math.round(shipPos.distanceTo(lockedCombatTarget.root.position));
      } else if (autoDefendTarget && !autoDefendTarget.dead) {
        tName = `INTERCEPT · ${autoDefendTarget.name}`;
        tDist = Math.round(shipPos.distanceTo(autoDefendTarget.root.position));
      } else if (lockedMineTarget && !lockedMineTarget.depleted) {
        lockedMineTarget.root.getWorldPosition(tmpTargetPos);
        tName = `MINING · ${lockedMineTarget.name}`;
        tDist = Math.round(shipPos.distanceTo(tmpTargetPos));
      } else if (lockedSurveyTarget && !lockedSurveyTarget.obj.data.repaired) {
        tName = `REPAIR · ${lockedSurveyTarget.name}`;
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

      if (!deployed) {
        for (const slot of (campaign?.equippedDrones || [])) {
          if (slot.hp < slot.maxHp) slot.hp = Math.min(slot.maxHp, slot.hp + 7.5 * dt);
        }
        return;
      }

      const maxR = GAME_CONFIG.droneControlRange || 450;
      const overclock = campaign.upgrades.has('drone_overclock') ? 1.38 : 1.0;
      const shipLen = campaign?.shipSpec?.length || 24.0;
      const baseEscortR = Math.max(14.5, shipLen * 0.62);

      // Enforce 450m maximum control range leash
      if (lockedMineTarget) {
        if (lockedMineTarget.depleted) {
          lockedMineTarget = null;
        } else {
          lockedMineTarget.root.getWorldPosition(tmpTargetPos);
          if (shipPos.distanceTo(tmpTargetPos) > maxR) {
            lockedMineTarget = null;
            if (notifyToast) notifyToast('BEYOND 450m CONTROL RANGE · MINING DRONES RETURNING TO ESCORT');
          }
        }
      }
      if (lockedCombatTarget) {
        if (lockedCombatTarget.dead) {
          lockedCombatTarget = null;
        } else if (shipPos.distanceTo(lockedCombatTarget.root.position) > maxR) {
          lockedCombatTarget = null;
          if (notifyToast) notifyToast('HOSTILE BEYOND 450m RANGE · COMBAT DRONES RETURNING TO ESCORT');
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
        const baseOrbitAng = u.phase + elapsed * 1.45;
        // Subtle lively pulse on ENGINE_0..1 micro plumes
        const pFlicker = 0.75 + 0.25 * Math.sin(elapsed * 32.0 + u.phase);
        for (const ep of (u.mesh.userData?.enginePlumes || [])) ep.scale.set(1, 1, pFlicker);

        // --- CLASS 1: REPAIR DRONE (drone_repair.glb, 2.2m) — MUZZLE projects green nanite wave! ---
        if (u.type === 'repair') {
          const orbitR = baseEscortR + (i % 2) * 2.5;
          const desired = new THREE.Vector3(
            shipPos.x + Math.cos(baseOrbitAng) * orbitR,
            shipPos.y + 4.2 + Math.sin(elapsed * 2.2 + i) * 1.4,
            shipPos.z + Math.sin(baseOrbitAng) * orbitR
          );
          u.pos.lerp(desired, Math.min(1, dt * 6.2));
          u.mesh.position.copy(u.pos);

          const needShield = (campaign.shield ?? 0) < (campaign.shipSpec.maxShield || 100) - 0.2;
          const needHull = campaign.hull < campaign.shipSpec.maxHull - 0.2;
          if (needShield || needHull) {
            lookAtNegativeZ(u.mesh, shipPos);
            aimDroneMuzzleBeam(u, shipPos, elapsed);
            if (needShield) {
              campaign.shield = Math.min(campaign.shipSpec.maxShield, (campaign.shield || 0) + 5.2 * overclock * dt);
            }
            if (needHull) {
              campaign.hull = Math.min(campaign.shipSpec.maxHull, campaign.hull + 3.6 * overclock * dt);
            }
          } else if (lockedSurveyTarget) {
            u.pos.lerp(lockedSurveyTarget.pos.clone().add(new THREE.Vector3(8, 6, 8)), Math.min(1, dt * 3.5));
            u.mesh.position.copy(u.pos);
            lookAtNegativeZ(u.mesh, lockedSurveyTarget.pos);
            if (u.pos.distanceTo(lockedSurveyTarget.pos) < 32) {
              aimDroneMuzzleBeam(u, lockedSurveyTarget.pos, elapsed);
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
            } else hideUnitBeams(u);
          } else {
            hideUnitBeams(u);
            u.mesh.rotation.set(0, Math.PI - baseOrbitAng, 0.20 * Math.sin(elapsed * 2.4 + i));
          }
          continue;
        }

        // --- CLASS 2: COMBAT DRONE (drone_combat.glb, 2.8m) — MUZZLE_L & MUZZLE_R twin cannons! ---
        if (u.type === 'combat') {
          const foe = (lockedCombatTarget && !lockedCombatTarget.dead) ? lockedCombatTarget
            : (autoDefendTarget && !autoDefendTarget.dead) ? autoDefendTarget : null;

          if (foe) {
            const dogAng = u.phase + elapsed * 2.85;
            const standOff = 24 + (i % 3) * 4.5;
            const goal = new THREE.Vector3(
              foe.root.position.x + Math.cos(dogAng) * standOff,
              foe.root.position.y + 5.5 * Math.sin(dogAng * 1.3),
              foe.root.position.z + Math.sin(dogAng) * standOff
            );
            u.pos.lerp(goal, Math.min(1, dt * 4.8 * overclock));
            u.mesh.position.copy(u.pos);
            lookAtNegativeZ(u.mesh, foe.root.position);

            if (u.pos.distanceTo(foe.root.position) < 48) {
              const duty = (elapsed * 4.5 + u.phase) % 1.0;
              if (duty < 0.72) {
                aimDroneMuzzleBeam(u, foe.root.position, elapsed);
                combatSystem?.damageEnemy?.(foe, 24.0 * overclock * dt, foe.root.position);
              } else {
                hideUnitBeams(u);
              }
            } else {
              hideUnitBeams(u);
            }
          } else {
            hideUnitBeams(u);
            const orbitR = baseEscortR + 3.0 + (i % 3) * 2.5;
            const guardPos = new THREE.Vector3(
              shipPos.x + Math.cos(baseOrbitAng) * orbitR,
              shipPos.y + 2.8 + Math.sin(elapsed * 2.2 + i) * 1.4,
              shipPos.z + Math.sin(baseOrbitAng) * orbitR
            );
            u.pos.lerp(guardPos, Math.min(1, dt * 5.2));
            u.mesh.position.copy(u.pos);
            u.mesh.rotation.set(0, Math.PI - baseOrbitAng, 0.22 * Math.sin(elapsed * 2.6 + i));
          }
          continue;
        }

        // --- CLASS 3: MINING DRONE (drone_mining.glb, 2.4m) — MUZZLE cutting laser & 8t pod loop! ---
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
              hideUnitBeams(u);
              u.state = u.carriedTons > 0.05 ? 'return_unload' : 'orbit_ship';
              u.unloadLapAng = 0;
            } else {
              lockedMineTarget.root.getWorldPosition(tmpTargetPos);
              const cutAng = u.phase + elapsed * 1.15;
              const standOff = lockedMineTarget.radius + 9.5;
              const goal = new THREE.Vector3(
                tmpTargetPos.x + Math.cos(cutAng) * standOff,
                tmpTargetPos.y + 4.0 * Math.sin(cutAng * 1.5),
                tmpTargetPos.z + Math.sin(cutAng) * standOff
              );
              u.pos.lerp(goal, Math.min(1, dt * 3.8 * overclock));
              u.mesh.position.copy(u.pos);
              lookAtNegativeZ(u.mesh, tmpTargetPos);

              if (u.pos.distanceTo(tmpTargetPos) <= standOff + 16.0) {
                aimDroneMuzzleBeam(u, tmpTargetPos, elapsed);
                const want = Math.min(podCap - u.carriedTons, 2.35 * overclock * dt);
                const carved = combatSystem?.carveOreFromRock ? combatSystem.carveOreFromRock(lockedMineTarget, want) : want;
                if (carved > 0) {
                  u.carriedTons += carved;
                  u.carriedOreId = lockedMineTarget.oreId;
                }
                if (u.carriedTons >= podCap - 0.02 || lockedMineTarget.depleted) {
                  hideUnitBeams(u);
                  u.state = 'return_unload';
                  u.unloadLapAng = 0;
                }
              } else {
                hideUnitBeams(u);
              }
            }
          } else if (u.state === 'return_unload') {
            hideUnitBeams(u);
            const distHome = u.pos.distanceTo(shipPos);
            if (distHome > baseEscortR + 4.0) {
              tmpDir.subVectors(shipPos, u.pos).normalize();
              u.pos.addScaledVector(tmpDir, Math.min(distHome - baseEscortR, 72 * overclock * dt));
              u.mesh.position.copy(u.pos);
              lookAtNegativeZ(u.mesh, shipPos);
            } else {
              u.unloadLapAng += dt * 4.2 * overclock;
              const lapA = u.phase + u.unloadLapAng;
              u.pos.set(
                shipPos.x + Math.cos(lapA) * baseEscortR,
                shipPos.y + 3.2,
                shipPos.z + Math.sin(lapA) * baseEscortR
              );
              u.mesh.position.copy(u.pos);
              u.mesh.rotation.set(0, Math.PI - lapA, 0.24);

              if (u.unloadLapAng >= Math.PI * 2) {
                const unloaded = campaign.addOreToCargo(u.carriedOreId || 'cryo_ore', u.carriedTons);
                u.carriedTons = Math.max(0, u.carriedTons - unloaded);
                audio?.playCapsuleCollect?.();
                if (unloaded > 0) {
                  callouts?.spawn(shipPos, `DRONE UNLOAD +${unloaded.toFixed(1)}t`, 'cyan');
                  if (notifyToast) notifyToast(`MINING DRONE UNLOADED +${unloaded.toFixed(1)}t ORE TO CARGO HOLD`);
                }
                if (campaign.cargoFreeTons() <= 0.05) {
                  u.state = 'orbit_ship';
                  if (notifyToast) notifyToast('CARGO HOLD FULL · MINING DRONES HOLDING ESCORT FORMATION');
                } else if (lockedMineTarget && !lockedMineTarget.depleted) {
                  u.state = 'mine_rock';
                } else {
                  u.state = 'orbit_ship';
                }
              }
            }
          } else {
            hideUnitBeams(u);
            const orbitR = baseEscortR + 1.5 + (i % 3) * 2.2;
            const idlePos = new THREE.Vector3(
              shipPos.x + Math.cos(baseOrbitAng) * orbitR,
              shipPos.y + 2.0 + Math.sin(elapsed * 2.1 + i) * 1.2,
              shipPos.z + Math.sin(baseOrbitAng) * orbitR
            );
            u.pos.lerp(idlePos, Math.min(1, dt * 5.0));
            u.mesh.position.copy(u.pos);
            u.mesh.rotation.set(0, Math.PI - baseOrbitAng, 0.2 * Math.sin(elapsed * 2.2 + i));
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
        hideUnitBeams(u);
      }
    },
  };
}
