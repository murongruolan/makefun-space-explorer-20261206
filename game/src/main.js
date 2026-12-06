// Main 3D WebGL orchestrator — imports all modules in optimal dossier.json outline order.

import * as THREE from 'three';
import { GAME_CONFIG, PLAYABLE_SHIPS } from './config.js';
import { createSeededRng } from './rng.js';
import { buildDeepNebulaAndStars } from './render/nebulaSky.js';
import { createRealisticPlanetAssembly } from './render/planetShader.js';
import { createDualPassSkyLayer } from './render/skyLayer.js';
import { createHdrPostPipeline } from './render/postfx.js';
import { createBridgeCockpitRig } from './render/cockpit.js';
import { createTacticalCompassRig } from './render/tacticalCompass.js';
import { parseBinaryGlbBuffer } from './render/glbLoader.js';
import { MODEL_REGISTRY, modelsReady } from './modelRegistry.js';
import { generateStarSectorLayout } from './sectorGen.js';
import { createPlayableShipAssembly, setShipNebulaRimColor } from './shipMesh.js';
import { buildMeridianArkStation, buildOrbitalRelaySatellite, buildPrecursorMegastructure } from './structures.js';
import { buildCelestialBodyMesh, buildResourceNodeMesh, buildHazardFieldMesh } from './celestialBodies.js';
import { createFlightState, engagePhaseOverdrive, stepNewtonianFlightDynamics, syncShipTransformAndCamera } from './physics.js';
import { createAutonomousDroneBay } from './drones.js';
import { createHolographicPulseScanner } from './scanner.js';
import { buildAstralConduitStargate, createWarpJumpTunnel } from './stargate.js';
import { createExpeditionCampaignState, recordExpeditionDiscovery, switchPlayableShipAtStation, purchaseStationUpgrade } from './discoveries.js';
import { createThrusterPlumeRig, createOverdriveStarStreakSystem, createRcsAttitudePuffSystem, createFloatingCalloutManager } from './vfx.js';
import { createSciFiAudioEngine } from './audio.js';
import { createTacticalStarChartController } from './sectorMap.js';
import { createExpeditionHudController } from './hud.js';
import { parseShotQueryParams, applyDeterministicShotStaging } from './shots.js';

const { shot, seed, isShotMode } = parseShotQueryParams();
const rng = createSeededRng(seed), mountEl = document.getElementById('webgl-root'), warpFlashEl = document.getElementById('warp-flash'), hudOverlayEl = document.getElementById('hud-overlay');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
mountEl.appendChild(renderer.domElement);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.25, 9500);
const skyLayer = createDualPassSkyLayer(scene, seed), postfx = createHdrPostPipeline(renderer), cockpitRig = createBridgeCockpitRig(renderer);
const tacticalCompass = createTacticalCompassRig(scene), starStreaks = createOverdriveStarStreakSystem(scene, seed);

const campaign = createExpeditionCampaignState('astraea'), audio = createSciFiAudioEngine(isShotMode);
const callouts = createFloatingCalloutManager(document.getElementById('floating-callouts'));
const droneBay = createAutonomousDroneBay(scene), scanner = createHolographicPulseScanner(scene), warpTunnel = createWarpJumpTunnel();
scene.add(warpTunnel.mesh);

const starChart = createTacticalStarChartController(document.getElementById('starchart-canvas'), document.getElementById('starchart-modal'), hudOverlayEl, seed);
document.getElementById('btn-close-chart')?.addEventListener('click', () => { starChart.toggle(false); syncFlightCursor(); });

let sectorGroup = null, sectorRuntime = null, shipAssembly = null, plumeRig = null, rcsRig = null;
const flight = createFlightState(campaign.shipSpec, [-92, 14, 178], -0.22);
const warpState = { active: false, timer: 0, duration: 1.4, targetSector: 0, switchedMidpoint: false };

function mountPlayableVessel(shipId) {
  if (plumeRig) plumeRig.dispose();
  if (shipAssembly) scene.remove(shipAssembly.root);
  switchPlayableShipAtStation(campaign, shipId);
  shipAssembly = createPlayableShipAssembly(campaign.shipId);
  scene.add(shipAssembly.root);
  plumeRig = createThrusterPlumeRig(shipAssembly, scene);
  rcsRig = createRcsAttitudePuffSystem(shipAssembly);
  droneBay.configureForShip(campaign.shipSpec, campaign.upgrades);
}

function loadStarSector(sectorIndex, customSpawn = null) {
  if (sectorGroup) scene.remove(sectorGroup);
  scanner.clearSectorHighlights(); droneBay.clearSectorTransient(); callouts.clear();
  campaign.currentSector = sectorIndex;
  const layout = generateStarSectorLayout(sectorIndex, seed, campaign);
  sectorGroup = new THREE.Group(); scene.add(sectorGroup);

  skyLayer.loadSectorSky(sectorIndex);
  setShipNebulaRimColor(skyLayer.rimColor);
  scene.fog = new THREE.FogExp2(layout.meta.fogColor, 0.000085);

  const station = layout.station ? buildMeridianArkStation(layout.station) : null;
  if (station) sectorGroup.add(station.root);
  const spawnList = (arr, fn) => arr.map((item) => { const b = fn(item, seed, skyLayer.sunDir); sectorGroup.add(b.root); return b; });

  sectorRuntime = {
    layout, station,
    planets: spawnList(layout.planets, buildCelestialBodyMesh),
    hazards: spawnList(layout.hazards, buildHazardFieldMesh),
    satellites: spawnList(layout.satellites, buildOrbitalRelaySatellite),
    megastructures: spawnList(layout.megastructures, buildPrecursorMegastructure),
    stargates: spawnList(layout.stargates, buildAstralConduitStargate),
    resourceNodes: spawnList(layout.resourceNodes, buildResourceNodeMesh),
  };
  const sp = customSpawn || layout.spawnPos;
  flight.position.set(sp[0], sp[1], sp[2]); flight.velocity.set(0, 0, 0);
  flight.yaw = layout.spawnYaw; flight.pitch = 0; flight.phaseOverdrive = false;
}

const hud = createExpeditionHudController({
  onCloseStation: () => { hud.setStationModalOpen(false, campaign); syncFlightCursor(); },
  onCloseBriefing: () => { hud.setBriefingOpen(false); syncFlightCursor(); },
  onSelectShip(nextId) { mountPlayableVessel(nextId); hud.refreshStationCards(campaign); },
  onBuyUpgrade(upgradeId) {
    if (purchaseStationUpgrade(campaign, upgradeId)) { droneBay.configureForShip(campaign.shipSpec, campaign.upgrades); hud.refreshStationCards(campaign); }
  },
});

const cursorEl = document.getElementById('flight-cursor');
const input = {
  keys: new Set(), mouseYawVel: 0, mousePitchVel: 0, ctrlHeld: false,
  cursorX: window.innerWidth * 0.5, cursorY: window.innerHeight * 0.5, lastX: null, lastY: null,
};
const releasePointerLock = () => {
  input.mouseYawVel = input.mousePitchVel = 0; input.lastX = input.lastY = null;
  if (document.pointerLockElement) document.exitPointerLock?.();
};
const syncFlightCursor = () => {
  if (!cursorEl) return;
  const hide = isShotMode || input.ctrlHeld || hud.isStationOpen || hud.isBriefingOpen || starChart.isOpen;
  cursorEl.classList.toggle('hidden', hide);
  if (!hide) { cursorEl.style.left = `${input.cursorX.toFixed(1)}px`; cursorEl.style.top = `${input.cursorY.toFixed(1)}px`; }
};

function findContextAction() {
  if (!sectorRuntime) return null;
  if (sectorRuntime.station && flight.position.distanceTo(sectorRuntime.station.root.position) <= GAME_CONFIG.dockDistance) return { type: 'dock', prompt: '[F] DOCK AT THE MERIDIAN ARK · REFUEL & SWITCH VESSELS [1/2/3]' };
  for (const sat of sectorRuntime.satellites) {
    if (!sat.data.repaired && flight.position.distanceTo(sat.root.position) <= 92) return { type: 'repair_sat', target: sat, prompt: `[F] REPAIR ${sat.data.name.toUpperCase()} (+SURVEY DATA & GATE KEY)` };
  }
  for (const gate of sectorRuntime.stargates) {
    if (flight.position.distanceTo(gate.root.position) <= GAME_CONFIG.gateActivateDistance) {
      if (!gate.data.active) {
        const ready = sectorRuntime.satellites.filter((s) => s.data.repaired).length >= gate.data.requiredRelays || campaign.surveyDataTB >= 120;
        return { type: 'ignite_gate', target: gate, ready, prompt: ready ? `[F] IGNITE ${gate.data.name.toUpperCase()} VORTEX` : 'REPAIR 1 SECTOR RELAY SAT OR COLLECT 120 TB TO IGNITE GATE' };
      }
      return { type: 'jump_gate', target: gate, prompt: `[F] OR FLY THROUGH VORTEX → JUMP TO SECTOR ${gate.data.targetSector + 1}` };
    }
  }
  for (const mega of sectorRuntime.megastructures) {
    if (!mega.data.discovered && flight.position.distanceTo(mega.root.position) <= mega.data.radius + 78) return { type: 'survey_mega', target: mega, prompt: `[F] DECODE ${mega.data.name.toUpperCase()}` };
  }
  return null;
}

function triggerStargateWarp(targetSector) {
  if (!warpState.active) { Object.assign(warpState, { active: true, timer: 0, targetSector, switchedMidpoint: false }); audio.playStargateJump(); }
}

function executeContextAction() {
  if (hud.isStationOpen) { hud.setStationModalOpen(false, campaign); syncFlightCursor(); return; }
  const ctxAct = findContextAction();
  if (!ctxAct) return;
  if (ctxAct.type === 'dock') {
    campaign.fuel = campaign.shipSpec.maxFuel; campaign.hull = campaign.shipSpec.maxHull;
    flight.velocity.set(0, 0, 0); releasePointerLock(); hud.setStationModalOpen(true, campaign); syncFlightCursor();
  } else if (ctxAct.type === 'repair_sat') {
    const sat = ctxAct.target; sat.setRepaired(true); campaign.repairedRelayIds.add(sat.data.id);
    campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + sat.data.fuelReward);
    callouts.spawn(sat.root.position, `+${recordExpeditionDiscovery(campaign, sat.data.id, sat.data.name, sat.data.discoveryNote, sat.data.dataValue, true)} TB · RELAY ONLINE`, 'gold');
    audio.playDiscoveryChime();
  } else if (ctxAct.type === 'ignite_gate' && ctxAct.ready) {
    const gate = ctxAct.target; gate.ignite(); campaign.unlockedGates.add(gate.data.id);
    recordExpeditionDiscovery(campaign, gate.data.siteId, gate.data.name, gate.data.discoveryNote, gate.data.dataValue, true);
    callouts.spawn(gate.root.position, 'EVENT HORIZON IGNITED!', 'gold'); audio.playDiscoveryChime();
  } else if (ctxAct.type === 'jump_gate') triggerStargateWarp(ctxAct.target.data.targetSector);
  else if (ctxAct.type === 'survey_mega') {
    const m = ctxAct.target; m.data.discovered = true;
    campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + (m.data.fuelReward || 20));
    callouts.spawn(m.root.position, `+${recordExpeditionDiscovery(campaign, m.data.id, m.data.name, m.data.discoveryNote, m.data.dataValue, true)} TB ARCHIVE`, 'gold');
    audio.playDiscoveryChime();
  }
}

  function setCockpitView(flag) {
    const next = cockpitRig.setActive(flag);
    flight.cockpitMode = next;
    hud.setCockpitMode(next);
    if (next) cockpitRig.forceRefresh(campaign, flight, sectorRuntime, droneBay, camera);
    return next;
  }

window.addEventListener('keydown', (ev) => {
  audio.unlockOnGesture();
  if (hud.isBriefingOpen && (ev.code === 'Space' || ev.code === 'Enter' || ev.code === 'KeyH' || ev.code === 'Escape')) {
    ev.preventDefault();
    hud.setBriefingOpen(false);
    syncFlightCursor();
    return;
  }
  input.keys.add(ev.code);
  if (ev.code === 'ControlLeft' || ev.code === 'ControlRight') { input.ctrlHeld = true; flight.orbitActive = false; releasePointerLock(); syncFlightCursor(); return; }
  if (ev.code === 'KeyH' && !ev.repeat) {
    if (starChart.isOpen) starChart.toggle(false, campaign.currentSector);
    if (hud.isStationOpen) hud.setStationModalOpen(false, campaign);
    if (hud.setBriefingOpen(true)) releasePointerLock();
    syncFlightCursor();
  } else if (ev.code === 'KeyM') {
    if (hud.isStationOpen) hud.setStationModalOpen(false, campaign);
    if (hud.isBriefingOpen) hud.setBriefingOpen(false);
    if (starChart.toggle(undefined, campaign.currentSector)) releasePointerLock();
    syncFlightCursor();
  } else if (ev.code === 'Escape') {
    if (starChart.isOpen) starChart.toggle(false, campaign.currentSector);
    if (hud.isStationOpen) hud.setStationModalOpen(false, campaign);
    if (hud.isBriefingOpen) hud.setBriefingOpen(false);
    releasePointerLock(); syncFlightCursor();
  } else if (ev.code === 'KeyC') flight.inertialDrift = !flight.inertialDrift;
  else if (ev.code === 'KeyT' && !ev.repeat) {
    flight.compassEnabled = !flight.compassEnabled;
    callouts.spawn(flight.position, flight.compassEnabled ? 'ECLIPTIC COMPASS ONLINE' : 'ECLIPTIC COMPASS HIDDEN', 'cyan');
  } else if (ev.code === 'KeyB' && !ev.repeat) {
    if (!hud.isStationOpen && !starChart.isOpen) {
      input.bDownAt = performance.now();
      if (engagePhaseOverdrive(flight, sectorRuntime)) audio.playOverdriveIgnite();
    }
  } else if (ev.code === 'KeyV') { if (!hud.isStationOpen && !starChart.isOpen) setCockpitView(); }
  else if (ev.code === 'KeyR') { droneBay.toggleDeploy(undefined, flight.position); audio.playDroneToggle(); }
  else if (ev.code === 'Space') {
    ev.preventDefault();
    if (!hud.isStationOpen && !starChart.isOpen && scanner.emitHolographicScanWave(flight.position, campaign.shipSpec)) audio.playScanPulse();
  } else if (ev.code === 'KeyF') { if (!starChart.isOpen) executeContextAction(); }
  else if (ev.code === 'Digit1' || ev.code === 'Digit2' || ev.code === 'Digit3') {
    if (hud.isStationOpen || (sectorRuntime?.station && flight.position.distanceTo(sectorRuntime.station.root.position) <= GAME_CONFIG.dockDistance * 1.25)) {
      const id = ev.code === 'Digit1' ? 'swiftwing' : ev.code === 'Digit2' ? 'astraea' : 'heliopause';
      mountPlayableVessel(id); if (hud.isStationOpen) hud.refreshStationCards(campaign);
      callouts.spawn(flight.position, `BOARDED ${PLAYABLE_SHIPS[id].name}`, 'cyan');
    }
  }
});

window.addEventListener('keyup', (ev) => {
  input.keys.delete(ev.code);
  if (ev.code === 'KeyB' && flight.phaseOverdrive && performance.now() - (input.bDownAt || 0) > 280) flight.phaseOverdrive = false;
  if (ev.code === 'ControlLeft' || ev.code === 'ControlRight') { input.ctrlHeld = input.keys.has('ControlLeft') || input.keys.has('ControlRight'); syncFlightCursor(); }
});
window.addEventListener('blur', () => { input.keys.clear(); input.ctrlHeld = false; flight.orbitActive = false; releasePointerLock(); syncFlightCursor(); });
document.addEventListener('pointerlockchange', syncFlightCursor);
window.addEventListener('contextmenu', (ev) => ev.preventDefault());
renderer.domElement.addEventListener('mousedown', (ev) => {
  audio.unlockOnGesture();
  if (isShotMode || hud.isStationOpen || hud.isBriefingOpen || starChart.isOpen || ev.ctrlKey || input.ctrlHeld) return;
  if (ev.button === 0 && document.pointerLockElement !== renderer.domElement) {
    try { Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {}); } catch {}
    syncFlightCursor();
  }
  else if (ev.button === 2) { flight.orbitActive = true; input.lastX = ev.clientX; input.lastY = ev.clientY; }
});
window.addEventListener('mouseup', (ev) => { if (ev.button === 2) { flight.orbitActive = false; flight.orbitYaw = 0; } });
window.addEventListener('mousemove', (ev) => {
  if (isShotMode) return;
  input.ctrlHeld = Boolean(ev.ctrlKey || input.keys.has('ControlLeft') || input.keys.has('ControlRight'));
  if (input.ctrlHeld || hud.isStationOpen || hud.isBriefingOpen || starChart.isOpen) { releasePointerLock(); syncFlightCursor(); return; }
  const locked = document.pointerLockElement === renderer.domElement;
  const dx = locked || typeof ev.movementX === 'number' ? ev.movementX : (input.lastX === null ? 0 : ev.clientX - input.lastX);
  const dy = locked || typeof ev.movementY === 'number' ? ev.movementY : (input.lastY === null ? 0 : ev.clientY - input.lastY);
  input.lastX = ev.clientX; input.lastY = ev.clientY;
  if (flight.orbitActive) {
    flight.orbitYaw -= dx * 0.0068;
    flight.orbitPitch = THREE.MathUtils.clamp(flight.orbitPitch + dy * 0.0058, -0.52, 0.88);
    return;
  }
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  input.cursorX = (((locked ? input.cursorX + dx : ev.clientX) % w) + w) % w;
  input.cursorY = (((locked ? input.cursorY + dy : ev.clientY) % h) + h) % h;
  input.mouseYawVel = THREE.MathUtils.clamp(input.mouseYawVel - dx * 0.0052, -1.25, 1.25);
  input.mousePitchVel = THREE.MathUtils.clamp(input.mousePitchVel - dy * 0.0046, -1.15, 1.15);
  syncFlightCursor();
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  postfx.setSize(window.innerWidth, window.innerHeight);
});

// Initialize Vessel & Sector I
mountPlayableVessel('astraea');
loadStarSector(0);
syncShipTransformAndCamera(shipAssembly, camera, flight, 0, 1.0);
skyLayer.syncAndStep(camera, sectorRuntime, 0.016, 0);

let elapsed = 0, lastNow = performance.now();

function stepSimulation(dt) {
  elapsed += dt; campaign.elapsedSeconds += dt;
  campaign.cycle = 1.0 + campaign.elapsedSeconds / GAME_CONFIG.cycleSeconds;

  if (warpState.active) {
    warpState.timer += dt;
    const prog = Math.min(1, warpState.timer / warpState.duration);
    if (!warpState.switchedMidpoint && prog >= 0.52) {
      warpState.switchedMidpoint = true; loadStarSector(warpState.targetSector); flight.velocity.set(0, 0, -58);
    }
    if (warpFlashEl) warpFlashEl.style.opacity = `${(Math.sin(prog * Math.PI) * 0.85).toFixed(3)}`;
    if (prog >= 1) { warpState.active = false; if (warpFlashEl) warpFlashEl.style.opacity = '0'; }
  } else if (!hud.isStationOpen && !hud.isBriefingOpen && !starChart.isOpen) {
    stepNewtonianFlightDynamics(flight, input, campaign, sectorRuntime, dt);
    for (const gate of sectorRuntime.stargates) {
      if (gate.data.active && flight.position.distanceTo(gate.root.position) <= GAME_CONFIG.gateTransitRadius) {
        triggerStargateWarp(gate.data.targetSector); break;
      }
    }
  }

  for (const part of shipAssembly.spinParts) part.mesh.rotation[part.axis] += (part.baseSpeed + (scanner.isScanning ? part.scanBoost : 0)) * dt;
  if (sectorRuntime.station) sectorRuntime.station.update(dt, elapsed);
  for (const list of [sectorRuntime.planets, sectorRuntime.hazards, sectorRuntime.satellites, sectorRuntime.megastructures, sectorRuntime.stargates, sectorRuntime.resourceNodes]) {
    for (const item of list) item.update(dt, elapsed, flight.position);
  }

  droneBay.updateAutonomousSurveyDrones(flight.position, sectorRuntime, campaign, recordExpeditionDiscovery, callouts, audio, dt, elapsed);
  scanner.updatePulseScannerLock(dt, sectorRuntime, campaign, recordExpeditionDiscovery, callouts, audio);

  const warpProg = warpState.active ? Math.min(1, warpState.timer / warpState.duration) : 0;
  syncShipTransformAndCamera(shipAssembly, camera, flight, warpProg, dt);
  skyLayer.syncAndStep(camera, sectorRuntime, dt, elapsed);
  tacticalCompass.update(flight, sectorRuntime, campaign, scanner);
  starStreaks.update(camera, flight, dt);
  cockpitRig.update(camera, skyLayer.sunDir, campaign, flight, sectorRuntime, droneBay, dt);
  plumeRig.wakeLines.visible = !flight.cockpitMode;
  plumeRig.update(flight, dt, elapsed); rcsRig.update(flight, elapsed);
  warpTunnel.update(camera, warpProg, elapsed); callouts.update(camera, dt);
  audio.updateEngineHum(flight.throttle, flight.speed, flight.slingshotMultiplier);

  const ctxAct = findContextAction();
  let nearestText = scanner.isScanning ? `3D PULSE SCAN EXPANDING (${Math.round(scanner.currentRadius)}m)` : 'PRESS [SPACE] FOR 3D PULSE SCAN · [R] DRONES';
  if (flight.slingshotBodyName) nearestText = `GRAVITY SLINGSHOT: ${flight.slingshotBodyName.toUpperCase()}`;
  else if (campaign.waypointTarget && campaign.waypointTarget.sectorIndex === campaign.currentSector) {
    const wpPos = campaign.waypointTarget.position;
    nearestText = `NAV BEACON: ${campaign.waypointTarget.name.toUpperCase()} (${Math.round(Math.hypot(flight.position.x - wpPos[0], flight.position.z - wpPos[2]))}m)`;
  }

  if (starChart.isOpen) starChart.renderTacticalStarChart(campaign, flight, sectorRuntime);
  else {
    hud.updateExpeditionHud(campaign, flight, sectorRuntime, droneBay, ctxAct?.prompt || '', nearestText);
    hud.renderScanLockReticles(scanner.activeLocks, flight.position, camera);
  }
}

if (isShotMode) {
  modelsReady.then(() => {
    applyDeterministicShotStaging(shot, {
      loadSector: loadStarSector, selectShip: mountPlayableVessel, setCockpit: setCockpitView, setBriefing: (f) => hud.setBriefingOpen(f),
      cockpitRig, getSectorRuntime: () => sectorRuntime,
      engageOverdrive: () => engagePhaseOverdrive(flight, sectorRuntime),
      droneBay, scanner, starChart, callouts, flight, input, campaign, rng, recordDiscovery: recordExpeditionDiscovery, stepSim: stepSimulation,
    });
    if (cockpitRig.isActive) cockpitRig.forceRefresh(campaign, flight, sectorRuntime, droneBay, camera);
    postfx.render(skyLayer, scene, camera, elapsed, cockpitRig);
    window.__SHOT_READY = true;
  });
} else {
  hud.setBriefingOpen(true);
  syncFlightCursor();
  modelsReady.then(() => {
    const keepPos = flight.position.clone(), keepVel = flight.velocity.clone(), keepYaw = flight.yaw, keepPitch = flight.pitch;
    if (MODEL_REGISTRY[`ship_${campaign.shipId}`]?.source === 'glb') mountPlayableVessel(campaign.shipId);
    if (MODEL_REGISTRY.stargate?.source === 'glb' || MODEL_REGISTRY.station_ark?.source === 'glb') {
      loadStarSector(campaign.currentSector);
      flight.position.copy(keepPos); flight.velocity.copy(keepVel); flight.yaw = keepYaw; flight.pitch = keepPitch;
    }
  });
  const animate = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)); lastNow = now;
    stepSimulation(dt); postfx.render(skyLayer, scene, camera, elapsed, cockpitRig); requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}
