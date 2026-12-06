// VFX #3: Autonomous Survey & Mining Drones — banked orbit, dual-layer harvesting/repair lasers, contact sparks & homing loot capsules.

import * as THREE from 'three';
import { GAME_CONFIG, STAR_SECTORS } from './config.js';
import { createRadialGlowSprite } from './shipMesh.js';

const tmpDir = new THREE.Vector3();
const tmpMid = new THREE.Vector3();
const upAxis = new THREE.Vector3(0, 1, 0);

export function buildAutonomousDroneMesh(accentColor = 0x56f6ff) {
  const S = 3.6, group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2eef9, metalness: 0.78, roughness: 0.26, side: THREE.DoubleSide });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x20344d, metalness: 0.85, roughness: 0.24, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.28 * S, 0.2 * S, 0.45 * S), bodyMat));
  group.add(new THREE.Mesh(new THREE.BoxGeometry(1.0 * S, 0.045 * S, 0.24 * S), bodyMat));
  for (const side of [-1, 1]) {
    const tipPod = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * S, 0.03 * S, 0.34 * S, 6, 1), trimMat);
    tipPod.rotation.x = Math.PI / 2;
    tipPod.position.set(side * 0.48 * S, 0, 0.02 * S);
    group.add(tipPod);
  }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085 * S, 10, 8), new THREE.MeshBasicMaterial({ color: accentColor }));
  eye.position.set(0, -0.02 * S, -0.24 * S);
  group.add(eye);
  const microTrail = createRadialGlowSprite(accentColor, 3.8, 3.8, 0.85);
  microTrail.position.set(0, 0, 0.28 * S);
  group.add(microTrail);
  return group;
}

function makeLaserBeamAssembly(beamHex = 0x12ffa4) {
  const beamGroup = new THREE.Group();
  beamGroup.visible = false;
  const uPulse = { value: 0.85 };
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uCol: { value: new THREE.Color(beamHex) }, uPulse },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uCol; uniform float uPulse;
      void main(){
        float d = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float aura = pow(clamp(d, 0.0, 1.0), 2.4), core = pow(clamp(d, 0.0, 1.0), 11.0);
        float tip = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        vec3 col = mix(uCol, vec3(0.86, 1.0, 0.96), core * 0.82);
        gl_FragColor = vec4(col, (aura * 0.56 + core * 0.72) * tip * uPulse);
      }`,
  });
  for (const ry of [0, Math.PI / 2]) {
    const g = new THREE.PlaneGeometry(1.85, 1);
    g.translate(0, 0.5, 0);
    const m = new THREE.Mesh(g, beamMat);
    m.rotation.y = ry;
    beamGroup.add(m);
  }
  const impactGlow = createRadialGlowSprite(beamHex, 9.5, 9.5, 0.82);
  impactGlow.visible = false;
  const sparks = new THREE.Group();
  sparks.visible = false;
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0x8effdc, toneMapped: false });
  for (let i = 0; i < 4; i++) sparks.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), sparkMat));
  return { beamGroup, uPulse, impactGlow, sparks };
}

export function createAutonomousDroneBay(worldScene) {
  const container = new THREE.Group();
  worldScene.add(container);

  const drones = [], capsules = [];
  let deployed = false;

  function findBestDroneTargets(shipPos, sectorRuntime) {
    const candidates = [], maxR = GAME_CONFIG.droneHarvestRange;
    for (const sat of sectorRuntime.satellites) {
      if (!sat.data.repaired && shipPos.distanceTo(sat.root.position) <= maxR) {
        candidates.push({ kind: 'sat', obj: sat, pos: sat.root.position, dist: shipPos.distanceTo(sat.root.position) - 40 });
      }
    }
    for (const mega of sectorRuntime.megastructures) {
      if (!mega.data.discovered && mega.data.kind === 'wreck' && shipPos.distanceTo(mega.root.position) <= maxR) {
        candidates.push({ kind: 'wreck', obj: mega, pos: mega.root.position, dist: shipPos.distanceTo(mega.root.position) - 25 });
      }
    }
    for (const node of sectorRuntime.resourceNodes) {
      if (node.data.remaining > 0.08 && shipPos.distanceTo(node.root.position) <= maxR) {
        candidates.push({ kind: 'resource', obj: node, pos: node.root.position, dist: shipPos.distanceTo(node.root.position) });
      }
    }
    return candidates.sort((a, b) => a.dist - b.dist);
  }

  function spawnHomingCapsule(startPos, shipPos, payload) {
    const mesh = new THREE.Group();
    mesh.position.copy(startPos);
    mesh.add(new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), new THREE.MeshBasicMaterial({ color: 0xffffff })));
    mesh.add(createRadialGlowSprite(payload.dataTB >= 40 ? 0xffd35c : 0x4ef8ff, 7.2, 7.2, 0.9));
    container.add(mesh);
    capsules.push({
      mesh, start: startPos.clone(), t: 0, speed: 1.15, payload, shipRef: shipPos,
      curveOffset: new THREE.Vector3((Math.random() - 0.5) * 28, 10 + Math.random() * 14, (Math.random() - 0.5) * 28),
    });
  }

  return {
    get isDeployed() { return deployed; },
    get activeCount() { return deployed ? drones.length : 0; },
    configureForShip(shipSpec, upgrades) {
      while (drones.length) {
        const old = drones.pop();
        container.remove(old.mesh, old.laser.beamGroup, old.laser.impactGlow, old.laser.sparks);
      }
      const total = shipSpec.maxDrones + (upgrades.has('drone_overclock') ? 1 : 0);
      for (let i = 0; i < total; i++) {
        const mesh = buildAutonomousDroneMesh(i % 2 === 0 ? 0x2effad : 0x4ef2ff);
        const laser = makeLaserBeamAssembly(i % 2 === 0 ? 0x00ff95 : 0x14e8ff);
        mesh.visible = deployed;
        container.add(mesh, laser.beamGroup, laser.impactGlow, laser.sparks);
        drones.push({ mesh, laser, phase: (i / total) * Math.PI * 2, pos: new THREE.Vector3(), harvestTimer: 0.4 * i });
      }
    },
    toggleDeploy(forceState, shipPos = null) {
      deployed = typeof forceState === 'boolean' ? forceState : !deployed;
      drones.forEach((d, i) => {
        d.mesh.visible = deployed;
        if (deployed && shipPos) { d.pos.set(shipPos.x + (i - 1) * 8, shipPos.y + 4, shipPos.z + 6); d.mesh.position.copy(d.pos); }
        else if (!deployed) { d.laser.beamGroup.visible = d.laser.impactGlow.visible = d.laser.sparks.visible = false; }
      });
      return deployed;
    },
    updateAutonomousSurveyDrones(shipPos, sectorRuntime, campaign, recordDiscoveryFn, callouts, audio, dt, elapsed) {
      for (let i = capsules.length - 1; i >= 0; i--) {
        const cap = capsules[i];
        cap.t += dt * cap.speed;
        if (cap.t >= 1.0) {
          container.remove(cap.mesh); capsules.splice(i, 1);
          const p = cap.payload;
          if (p.fuel > 0) campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + p.fuel);
          if (p.dataTB > 0) {
            const gained = Math.round(p.dataTB * (STAR_SECTORS[campaign.currentSector]?.dataMultiplier || 1) * campaign.shipSpec.dataYieldMult);
            campaign.surveyDataTB += gained;
            callouts?.spawn(shipPos, p.fuel > 0 ? `+${Math.round(p.fuel)} DEUTERIUM · +${gained} TB` : `+${gained} TB SURVEY`, 'gold');
          } else if (p.fuel > 0) callouts?.spawn(shipPos, `+${Math.round(p.fuel)} DEUTERIUM`, 'cyan');
          audio?.playCapsuleCollect?.();
          continue;
        }
        const u = cap.t;
        tmpMid.copy(cap.start).lerp(shipPos, u).addScaledVector(cap.curveOffset, 4 * u * (1 - u));
        cap.mesh.position.copy(tmpMid);
        cap.mesh.rotation.y += dt * 5.0;
      }

      if (!deployed) return;

      const targets = findBestDroneTargets(shipPos, sectorRuntime);
      const speedBoost = campaign.upgrades.has('drone_overclock') ? 1.6 : 1.0;

      for (let i = 0; i < drones.length; i++) {
        const d = drones[i];
        if (d.pos.lengthSq() === 0) d.pos.copy(shipPos);

        const targetEntry = targets.length > 0 ? targets[i % targets.length] : null;
        const ang = d.phase + elapsed * 1.75;
        const setBeamVis = (vis) => {
          d.laser.beamGroup.visible = vis;
          d.laser.impactGlow.visible = vis;
          d.laser.sparks.visible = vis;
        };

        if (targetEntry) {
          const standOffR = 19 + (i % 3) * 3;
          const desired = new THREE.Vector3(targetEntry.pos.x + Math.cos(ang) * standOffR, targetEntry.pos.y + 9.5 + (i % 2) * 3.2 + Math.sin(elapsed * 2.4 + i) * 2.0, targetEntry.pos.z + Math.sin(ang) * standOffR);
          d.pos.lerp(desired, Math.min(1, dt * 3.8 * speedBoost));
          d.mesh.position.copy(d.pos);
          d.mesh.lookAt(targetEntry.pos);
          d.mesh.rotateZ(Math.sin(elapsed * 3.1 + i) * 0.24);

          if (d.pos.distanceTo(targetEntry.pos) < 46) {
            tmpDir.copy(targetEntry.pos).sub(d.pos);
            const len = tmpDir.length();
            setBeamVis(true);
            d.laser.beamGroup.position.copy(d.pos);
            d.laser.beamGroup.scale.set(1, len, 1);
            d.laser.beamGroup.quaternion.setFromUnitVectors(upAxis, tmpDir.normalize());
            d.laser.uPulse.value = 0.78 + 0.22 * Math.sin(elapsed * 26 + i * 2);
            d.laser.impactGlow.position.copy(targetEntry.pos);
            const pulseS = 8.5 + 3.2 * Math.sin(elapsed * 22 + i);
            d.laser.impactGlow.scale.set(pulseS, pulseS, 1);
            d.laser.sparks.position.copy(targetEntry.pos);
            d.laser.sparks.children.forEach((sp, k) => {
              const sa = elapsed * 9.5 + k * 1.57;
              sp.position.set(Math.cos(sa) * 3.2, Math.sin(sa * 1.3) * 2.6, Math.sin(sa) * 3.2);
            });

            d.harvestTimer += dt * speedBoost;
            if (d.harvestTimer >= 1.55) {
              d.harvestTimer = 0;
              const o = targetEntry.obj;
              if (targetEntry.kind === 'sat' && !o.data.repaired) {
                o.setRepaired(true);
                campaign.repairedRelayIds.add(o.data.id);
                recordDiscoveryFn(campaign, o.data.id, o.data.name, o.data.discoveryNote, o.data.dataValue, true);
                spawnHomingCapsule(targetEntry.pos, shipPos, { fuel: o.data.fuelReward, dataTB: 35 });
                audio?.playDiscoveryChime?.();
              } else if (targetEntry.kind === 'wreck' && !o.data.discovered) {
                o.data.discovered = true;
                recordDiscoveryFn(campaign, o.data.id, o.data.name, o.data.discoveryNote, o.data.dataValue, true);
                spawnHomingCapsule(targetEntry.pos, shipPos, { fuel: o.data.fuelReward, dataTB: 45 });
                audio?.playDiscoveryChime?.();
              } else if (targetEntry.kind === 'resource') {
                o.data.remaining = Math.max(0.05, o.data.remaining - 0.22);
                spawnHomingCapsule(targetEntry.pos, shipPos, { fuel: o.data.fuelYield * 0.42, dataTB: o.data.dataYield * 0.35 });
              }
            }
          } else setBeamVis(false);
        } else {
          setBeamVis(false);
          const orbitR = 14.5 + (i % 2) * 4.5;
          d.pos.lerp(new THREE.Vector3(shipPos.x + Math.cos(ang) * orbitR, shipPos.y + 3.8 + Math.sin(elapsed * 2.5 + i) * 2.2, shipPos.z + Math.sin(ang) * orbitR), Math.min(1, dt * 5.2));
          d.mesh.position.copy(d.pos);
          d.mesh.rotation.set(0, -ang, Math.sin(elapsed * 2.6 + i) * 0.28);
        }
      }
    },
    clearSectorTransient() {
      while (capsules.length) container.remove(capsules.pop().mesh);
      for (const d of drones) { d.pos.set(0, 0, 0); d.laser.beamGroup.visible = d.laser.impactGlow.visible = d.laser.sparks.visible = false; }
    },
  };
}
