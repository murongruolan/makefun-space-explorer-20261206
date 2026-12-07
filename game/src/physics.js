// Vacuum Newtonian propulsion, direct 1:1 mouse aim, wheel zoom, shield/armor damage & chase camera.

import * as THREE from 'three';
import { GAME_CONFIG } from './config.js';

export function createFlightState(shipSpec, spawnPos = [0, 12, 220], spawnYaw = 0) {
  return {
    position: new THREE.Vector3(spawnPos[0], spawnPos[1], spawnPos[2]),
    velocity: new THREE.Vector3(0, 0, 0),
    yaw: spawnYaw,
    pitch: 0,
    visualRoll: 0,
    throttle: 0,
    forwardSpeed: 0,
    thrustHeld: false,
    boosting: false,
    inertialDrift: false,
    braking: false,
    phaseCap: 100,
    phaseOverdrive: false,
    phaseIgniteSeq: 0,
    phaseRechargeFast: false,
    phaseProximityCut: 0,
    overdriveVisual: 0,
    compassEnabled: true,
    yawInput: 0,
    pitchInput: 0,
    mouseRollCue: 0,
    speed: 0,
    zoomTarget: 1.0,
    zoomMult: 1.0,
    slingshotMultiplier: 1.0,
    slingshotBodyName: '',
    inGravityWell: false,
    fuelNetRate: 0,
    inHazardName: '',
    hullBreached: false,
    lastShieldHitSeq: 0,
    lastHitWorldPos: new THREE.Vector3(),
    lastAttackerId: null,
    orbitYaw: 0,
    orbitPitch: 0.22,
    orbitActive: false,
    cockpitMode: false,
  };
}

const tmpVecA = new THREE.Vector3();
const tmpVecB = new THREE.Vector3();
const tmpForward = new THREE.Vector3();

export function applyPlayerShipDamage(campaign, flight, amount, elapsed = 0, hitWorldPos = null, attackerId = null) {
  if (amount <= 0) return { shieldAbsorbed: 0, hullDamaged: 0 };
  campaign.lastHitElapsed = elapsed;
  if (attackerId) flight.lastAttackerId = attackerId;
  let rem = amount;
  let shieldAbsorbed = 0;
  if ((campaign.shield ?? 0) > 0) {
    shieldAbsorbed = Math.min(campaign.shield, rem);
    campaign.shield = Math.max(0, campaign.shield - shieldAbsorbed);
    rem -= shieldAbsorbed;
    flight.lastShieldHitSeq = (flight.lastShieldHitSeq || 0) + 1;
    if (hitWorldPos) flight.lastHitWorldPos.copy(hitWorldPos);
    else flight.lastHitWorldPos.copy(flight.position);
  }
  let hullDamaged = 0;
  if (rem > 0) {
    hullDamaged = Math.min(campaign.hull, rem);
    campaign.hull = Math.max(0, campaign.hull - rem);
    if (campaign.hull <= 0.001) {
      campaign.hull = 0;
      flight.hullBreached = true;
    }
  }
  return { shieldAbsorbed, hullDamaged };
}

export function isNearProximityExclusion(pos, sectorRuntime, threshold = 160) {
  if (!sectorRuntime) return false;
  if (sectorRuntime.station) {
    const sPos = sectorRuntime.station.data.position, colR = sectorRuntime.station.data.collisionRadius || 112;
    if (Math.hypot(pos.x - sPos[0], pos.y - sPos[1], pos.z - sPos[2]) - colR < threshold) return true;
  }
  for (const bodyObj of sectorRuntime.planets) {
    const p = bodyObj.data, minSafe = p.radius + 18;
    if (Math.hypot(pos.x - p.position[0], pos.y - p.position[1], pos.z - p.position[2]) - minSafe < threshold) return true;
  }
  for (const gate of sectorRuntime.stargates) {
    if (pos.distanceTo(gate.root.position) < threshold) return true;
  }
  return false;
}

export function engagePhaseOverdrive(flight, sectorRuntime) {
  if (flight.phaseOverdrive) {
    flight.phaseOverdrive = false;
    return false;
  }
  if (flight.phaseCap < 12 || isNearProximityExclusion(flight.position, sectorRuntime, 160)) return false;
  flight.phaseOverdrive = true;
  flight.phaseProximityCut = 0;
  flight.phaseIgniteSeq = (flight.phaseIgniteSeq || 0) + 1;
  return true;
}

export function applyGravityWellSlingshot(flight, shipSpec, upgrades, planets, dt) {
  let bestBoost = 1.0, activeBody = '', insideWell = false;
  const navBonus = upgrades.has('slingshot_nav') ? 1.45 : 1.0;
  for (const bodyObj of planets) {
    const p = bodyObj.data;
    if (!p.slingshotRadius) continue;
    tmpVecA.set(p.position[0], p.position[1], p.position[2]).sub(flight.position);
    const dist = tmpVecA.length(), minSafe = p.radius + 18;
    if (dist < minSafe && dist > 0.001) {
      tmpVecB.copy(tmpVecA).divideScalar(-dist);
      flight.position.set(p.position[0], p.position[1], p.position[2]).addScaledVector(tmpVecB, minSafe);
      const vn = flight.velocity.dot(tmpVecB);
      if (vn < 0) flight.velocity.addScaledVector(tmpVecB, -vn);
      continue;
    }
    if (dist < p.slingshotRadius && dist >= minSafe) {
      insideWell = true;
      const wellFactor = 1.0 - (dist - minSafe) / Math.max(1, p.slingshotRadius - minSafe);
      const dirToPlanet = tmpVecA.normalize();
      flight.velocity.addScaledVector(dirToPlanet, p.gravityStrength * 0.42 * wellFactor * dt);
      const speed = flight.velocity.length();
      if (speed > 8) {
        tmpVecB.copy(flight.velocity).divideScalar(speed);
        const tangency = 1.0 - Math.abs(tmpVecB.dot(dirToPlanet));
        flight.velocity.addScaledVector(tmpVecB, p.gravityStrength * 0.92 * wellFactor * (0.35 + 0.65 * tangency) * shipSpec.slingshotBonus * navBonus * dt);
        const mult = 1.0 + 0.65 * wellFactor * shipSpec.slingshotBonus * navBonus;
        if (mult > bestBoost) { bestBoost = mult; activeBody = p.name; }
      }
    }
  }
  flight.inGravityWell = insideWell;
  flight.slingshotMultiplier = THREE.MathUtils.lerp(flight.slingshotMultiplier, bestBoost, Math.min(1, dt * 5));
  flight.slingshotBodyName = activeBody;
}

export function stepNewtonianFlightDynamics(flight, input, campaign, sectorRuntime, dt, elapsed = 0) {
  const shipSpec = campaign.shipSpec, upgrades = campaign.upgrades;

  // Direct 1:1 angular displacement mouse aiming with per-frame angular safety clamp (eliminates pointer-lock jump spikes)
  const rawYawDelta = (!flight.orbitActive && !input.ctrlHeld && !input.holdG) ? (input.mouseYawDelta || 0) : 0;
  const rawPitchDelta = (!flight.orbitActive && !input.ctrlHeld && !input.holdG) ? (input.mousePitchDelta || 0) : 0;
  const mYawDelta = THREE.MathUtils.clamp(rawYawDelta, -0.09, 0.09);
  const mPitchDelta = THREE.MathUtils.clamp(rawPitchDelta, -0.075, 0.075);
  input.mouseYawDelta = 0;
  input.mousePitchDelta = 0;
  if (flight.orbitActive) {
    flight.orbitYaw += THREE.MathUtils.clamp(input.orbitYawDelta || 0, -0.085, 0.085);
    flight.orbitPitch = THREE.MathUtils.clamp(
      flight.orbitPitch + THREE.MathUtils.clamp(input.orbitPitchDelta || 0, -0.07, 0.07),
      -0.58,
      0.92
    );
  }
  input.orbitYawDelta = 0;
  input.orbitPitchDelta = 0;

  const keyYaw = (input.keys.has('KeyA') || input.keys.has('ArrowLeft') ? 1 : 0) - (input.keys.has('KeyD') || input.keys.has('ArrowRight') ? 1 : 0);
  const keyPitch = (input.keys.has('KeyQ') || input.keys.has('ArrowUp') ? 1 : 0) - (input.keys.has('KeyE') || input.keys.has('ArrowDown') ? 1 : 0);

  flight.yaw += mYawDelta + keyYaw * shipSpec.turnRate * dt;
  flight.pitch = THREE.MathUtils.clamp(flight.pitch + mPitchDelta + keyPitch * 1.35 * dt, -1.22, 1.22);

  // Instantaneous visual banking cue only (never alters heading when mouse stops)
  const instYawCue = keyYaw + THREE.MathUtils.clamp(mYawDelta / Math.max(0.004, dt * 1.8), -1.2, 1.2);
  const instPitchCue = keyPitch + THREE.MathUtils.clamp(mPitchDelta / Math.max(0.004, dt * 1.6), -1.2, 1.2);
  flight.yawInput = THREE.MathUtils.lerp(flight.yawInput || 0, instYawCue, Math.min(1, dt * 14));
  flight.pitchInput = THREE.MathUtils.lerp(flight.pitchInput || 0, instPitchCue, Math.min(1, dt * 14));
  flight.visualRoll = THREE.MathUtils.lerp(flight.visualRoll, flight.yawInput * 0.42, Math.min(1, dt * 8.0));

  const cosP = Math.cos(flight.pitch);
  tmpForward.set(-Math.sin(flight.yaw) * cosP, Math.sin(flight.pitch), -Math.cos(flight.yaw) * cosP).normalize();

  const thrustHeld = input.keys.has('KeyW'), brakeHeld = input.keys.has('KeyS') || input.keys.has('KeyX');
  const boostHeld = (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight')) && campaign.fuel > 1.0;
  flight.thrustHeld = thrustHeld;
  flight.braking = brakeHeld;
  if (brakeHeld && flight.phaseOverdrive) flight.phaseOverdrive = false;
  if (flight.phaseProximityCut > 0) flight.phaseProximityCut = Math.max(0, flight.phaseProximityCut - dt);

  if (flight.phaseOverdrive) {
    if (isNearProximityExclusion(flight.position, sectorRuntime, 160)) {
      flight.phaseOverdrive = false;
      flight.phaseProximityCut = 1.35;
    } else {
      flight.phaseCap = Math.max(0, flight.phaseCap - 31.25 * dt);
      if (flight.phaseCap <= 0.01) flight.phaseOverdrive = false;
    }
  }

  flight.boosting = !flight.phaseOverdrive && thrustHeld && boostHeld;
  const baseCruise = shipSpec.maxSpeed * (upgrades.has('slingshot_nav') ? 1.25 : 1.0) * flight.slingshotMultiplier;
  const maxCruise = baseCruise * (flight.phaseOverdrive ? 3.4 : flight.boosting ? 1.48 : 1.0);
  let fuelDelta = 0;

  if (flight.phaseOverdrive) {
    flight.throttle = THREE.MathUtils.lerp(flight.throttle, 1.85, Math.min(1, dt * 10));
    flight.velocity.addScaledVector(tmpForward, shipSpec.thrust * 3.8 * dt);
    if (campaign.fuel > 0) fuelDelta -= shipSpec.fuelBurnRate * 1.15;
  } else if (thrustHeld && campaign.fuel > 0) {
    flight.throttle = THREE.MathUtils.lerp(flight.throttle, flight.boosting ? 1.35 : 1.0, Math.min(1, dt * 6));
    flight.velocity.addScaledVector(tmpForward, shipSpec.thrust * (flight.boosting ? 1.62 : 1.0) * dt);
    fuelDelta -= shipSpec.fuelBurnRate * (flight.boosting ? 1.85 : 1.0);
  } else if (thrustHeld) {
    flight.throttle = 0.28;
    flight.velocity.addScaledVector(tmpForward, shipSpec.thrust * 0.34 * dt);
  } else {
    flight.throttle = THREE.MathUtils.lerp(flight.throttle, 0, Math.min(1, dt * 7.5));
  }

  if (brakeHeld) {
    flight.velocity.multiplyScalar(Math.max(0, 1.0 - 2.4 * dt)).addScaledVector(tmpForward, -shipSpec.thrust * 0.45 * dt);
  } else if (!thrustHeld && !flight.phaseOverdrive) {
    // True vacuum Newtonian inertia: 0.0 linear damping in uncoupled [C] drift, 0.045 gentle drag in coupled flight
    const linDamp = flight.inertialDrift ? 0.0 : 0.045;
    if (linDamp > 0) flight.velocity.multiplyScalar(Math.max(0, 1.0 - linDamp * dt));
  }

  applyGravityWellSlingshot(flight, shipSpec, upgrades, sectorRuntime.planets, dt);
  const spd = flight.velocity.length();
  const speedCap = flight.inertialDrift && !flight.phaseOverdrive && flight.phaseProximityCut <= 0 ? baseCruise * 3.42 : maxCruise;
  if (spd > speedCap) {
    const easeRate = flight.phaseProximityCut > 0 ? 3.8 : flight.phaseOverdrive ? 6.0 : thrustHeld ? 2.4 : 0.85;
    flight.velocity.multiplyScalar(THREE.MathUtils.lerp(spd, speedCap, Math.min(1, dt * easeRate)) / spd);
  }
  flight.position.addScaledVector(flight.velocity, dt);

  // Project inward radial velocity onto sphere tangent planes on planet, station, and sector boundary contact
  for (const bodyObj of sectorRuntime.planets) {
    const p = bodyObj.data, minSafe = p.radius + 18;
    tmpVecA.set(flight.position.x - p.position[0], flight.position.y - p.position[1], flight.position.z - p.position[2]);
    const pDist = tmpVecA.length();
    if (pDist < minSafe && pDist > 0.001) {
      tmpVecA.divideScalar(pDist);
      flight.position.set(p.position[0], p.position[1], p.position[2]).addScaledVector(tmpVecA, minSafe);
      const vn = flight.velocity.dot(tmpVecA);
      if (vn < 0) flight.velocity.addScaledVector(tmpVecA, -vn);
    }
  }
  if (sectorRuntime.station) {
    const sPos = sectorRuntime.station.data.position, colR = sectorRuntime.station.data.collisionRadius || 112;
    tmpVecA.set(flight.position.x - sPos[0], flight.position.y - sPos[1], flight.position.z - sPos[2]);
    const sDist = tmpVecA.length();
    if (sDist < colR && sDist > 0.01) {
      tmpVecA.divideScalar(sDist);
      flight.position.set(sPos[0], sPos[1], sPos[2]).addScaledVector(tmpVecA, colR);
      const vn = flight.velocity.dot(tmpVecA);
      if (vn < 0) flight.velocity.addScaledVector(tmpVecA, -vn);
    }
  }
  const radialDist = flight.position.length();
  if (radialDist > GAME_CONFIG.sectorBoundaryRadius) {
    tmpVecA.copy(flight.position).divideScalar(-radialDist);
    flight.position.multiplyScalar(GAME_CONFIG.sectorBoundaryRadius / radialDist);
    const vn = flight.velocity.dot(tmpVecA);
    if (vn < 0) flight.velocity.addScaledVector(tmpVecA, -vn);
  }
  flight.speed = flight.velocity.length();
  flight.forwardSpeed = flight.velocity.dot(tmpForward);

  const scoopMult = upgrades.has('ramscoop') ? 2.2 : 1.0;
  let inDeuteriumPlume = false;
  if (sectorRuntime.layout.sectorIndex === 1 && flight.speed > 18) {
    fuelDelta += 0.55 * scoopMult;
    inDeuteriumPlume = true;
  }
  for (const node of sectorRuntime.resourceNodes) {
    if (node.data.remaining > 0.05 && node.data.kind === 'plume') {
      const pDist = flight.position.distanceTo(node.root.position);
      if (pDist < 92) inDeuteriumPlume = true;
      if (pDist < 68) {
        fuelDelta += 4.2 * scoopMult;
        node.data.remaining = Math.max(0.1, node.data.remaining - 0.04 * dt);
      }
    }
  }
  campaign.fuel = THREE.MathUtils.clamp(campaign.fuel + fuelDelta * dt, 0, shipSpec.maxFuel);
  flight.fuelNetRate = fuelDelta;

  flight.phaseRechargeFast = Boolean(flight.inGravityWell || inDeuteriumPlume);
  if (!flight.phaseOverdrive && flight.phaseCap < 100) {
    const chgRate = 9.5 * (flight.phaseRechargeFast ? 2.5 : 1.0);
    flight.phaseCap = Math.min(100, flight.phaseCap + chgRate * dt);
  }

  flight.inHazardName = '';
  const shieldMitigation = (upgrades.has('corona_carapace') ? 0.25 : 1.0) / shipSpec.thermalShieldMult;
  for (const haz of sectorRuntime.hazards) {
    const dist = flight.position.distanceTo(haz.root.position);
    if (dist < haz.data.radius) {
      flight.inHazardName = haz.data.name;
      const hazDmg = haz.data.dps * (1.0 - 0.55 * (dist / haz.data.radius)) * shieldMitigation * dt;
      applyPlayerShipDamage(campaign, flight, hazDmg, elapsed, haz.root.position);
    }
  }

  // Outer shield auto-recharges after out-of-combat delay; inner armor requires Repair Drones or Station service
  const maxShield = shipSpec.maxShield || 100;
  if (!flight.inHazardName && (elapsed - (campaign.lastHitElapsed ?? -99)) >= GAME_CONFIG.shieldRechargeDelay && campaign.shield < maxShield) {
    campaign.shield = Math.min(maxShield, campaign.shield + maxShield * 0.16 * dt);
  }
}

export function syncShipTransformAndCamera(shipAssembly, camera, flight, warpProgress, dt) {
  shipAssembly.root.position.copy(flight.position);
  shipAssembly.root.rotation.set(flight.pitch, flight.yaw, flight.visualRoll, 'YXZ');
  const L = shipAssembly.spec.length, sr = Math.min(1.5, flight.speed / 130);
  flight.overdriveVisual = THREE.MathUtils.lerp(flight.overdriveVisual || 0, flight.phaseOverdrive ? 1 : 0, Math.min(1, dt * 6.5));
  const odFov = 15.0 * flight.overdriveVisual;

  flight.zoomTarget = THREE.MathUtils.clamp(flight.zoomTarget ?? 1.0, 0.48, 2.55);
  flight.zoomMult = THREE.MathUtils.lerp(flight.zoomMult ?? 1.0, flight.zoomTarget, Math.min(1, dt * 10.5));
  if (!flight.orbitActive && flight.orbitYaw) {
    const targetLerp = dt >= 0.4 ? 0 : THREE.MathUtils.lerp(flight.orbitYaw, 0, Math.min(1, dt * 7.5));
    const maxStep = dt >= 0.4 ? Infinity : Math.min(0.085, Math.max(0.02, dt * 3.8));
    const nextYaw = flight.orbitYaw + THREE.MathUtils.clamp(targetLerp - flight.orbitYaw, -maxStep, maxStep);
    flight.orbitYaw = Math.abs(nextYaw) < 0.0004 ? 0 : nextYaw;
  }

  if (flight.cockpitMode) {
    shipAssembly.root.visible = false;
    shipAssembly.root.updateMatrixWorld(true);
    const bridgeOff = shipAssembly.nosePos || [0, L * 0.06, -L * 0.42];
    tmpVecA.set(bridgeOff[0], bridgeOff[1], bridgeOff[2]).applyQuaternion(shipAssembly.root.quaternion).add(flight.position);
    camera.position.copy(tmpVecA);
    const lookPitch = flight.pitch + (flight.orbitActive ? -flight.orbitPitch * 0.65 : -0.035);
    const lookYaw = flight.yaw + flight.orbitYaw;
    camera.rotation.set(lookPitch, lookYaw, -flight.visualRoll * 0.45, 'YXZ');
    const cFov = warpProgress > 0 ? 58 + Math.sin(warpProgress * Math.PI) * 30 : 58 + sr * 4.0 + odFov;
    if (Math.abs(camera.fov - cFov) > 0.05) { camera.fov = THREE.MathUtils.lerp(camera.fov, cFov, Math.min(1, dt * 8)); camera.updateProjectionMatrix(); }
    return;
  }

  shipAssembly.root.visible = true;
  const targetOb = flight.orbitActive ? 1 : 0;
  if (dt >= 0.4 || flight.orbitBlend === undefined) {
    flight.orbitBlend = targetOb;
  } else {
    const obStep = Math.min(0.12, dt * 5.0);
    flight.orbitBlend += THREE.MathUtils.clamp(targetOb - flight.orbitBlend, -obStep, obStep);
  }
  const ob = flight.orbitBlend;
  const distMult = (flight.camBias ? flight.camBias[2] : 1.0) * (flight.camBias ? 1.0 : flight.zoomMult);
  const camDist = L * (1.88 + Math.min(0.85, sr) * 0.32 + flight.overdriveVisual * 0.25) * distMult;
  const camHeight = L * (0.52 + Math.min(0.85, sr) * 0.07) * (0.65 + 0.35 * distMult);
  const totalYaw = flight.yaw + flight.orbitYaw;
  const chasePitch = -flight.pitch * 0.45 + 0.14;
  const totalPitch = flight.camBias
    ? (flight.orbitActive ? flight.orbitPitch : chasePitch)
    : THREE.MathUtils.lerp(chasePitch, flight.orbitPitch, ob);
  const hd = camDist * Math.cos(totalPitch);
  tmpVecA.set(
    flight.position.x + Math.sin(totalYaw) * hd,
    flight.position.y + camHeight + Math.sin(totalPitch) * camDist * 0.45,
    flight.position.z + Math.cos(totalYaw) * hd
  );
  if (dt >= 0.4) camera.position.copy(tmpVecA);
  else {
    camera.position.addScaledVector(flight.velocity, dt * 0.92);
    camera.position.lerp(tmpVecA, Math.min(1, dt * 9.5));
  }
  const la = flight.camBias ? L * 1.55 : L * 1.55 * (1 - ob);
  const cosP = Math.cos(flight.pitch);
  const rightBias = flight.camBias ? flight.camBias[0] : L * 0.22 * (1 - ob);
  const upBias = flight.camBias ? flight.camBias[1] : L * 0.18;
  tmpVecB.set(
    flight.position.x - Math.sin(flight.yaw) * cosP * la + Math.cos(totalYaw) * rightBias,
    flight.position.y + upBias + Math.sin(flight.pitch) * la,
    flight.position.z - Math.cos(flight.yaw) * cosP * la - Math.sin(totalYaw) * rightBias
  );
  camera.lookAt(tmpVecB);
  const targetFov = warpProgress > 0 ? 60 + Math.sin(warpProgress * Math.PI) * 34 : 58 + sr * 5.0 + odFov;
  if (Math.abs(camera.fov - targetFov) > 0.05) { camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 8)); camera.updateProjectionMatrix(); }
}
