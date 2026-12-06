// Main 3D WebGL orchestrator — imports all modules in optimal dossier.json outline order.

import * as THREE from 'three';
import { GAME_CONFIG, PLAYABLE_SHIPS } from './config.js';
import { createSeededRng } from './rng.js';
import { generateStarSectorLayout } from './sectorGen.js';
import { createPlayableShipAssembly } from './shipMesh.js';
import { buildMeridianArkStation, buildOrbitalRelaySatellite, buildPrecursorMegastructure } from './structures.js';
import { buildSectorBackdrop, buildCelestialBodyMesh, buildResourceNodeMesh, buildHazardFieldMesh } from './celestialBodies.js';
import { createFlightState, stepNewtonianFlightDynamics, syncShipTransformAndCamera } from './physics.js';
import { createAutonomousDroneBay } from './drones.js';
import { createHolographicPulseScanner } from './scanner.js';
import { buildAstralConduitStargate, createWarpJumpTunnel } from './stargate.js';
import { createExpeditionCampaignState, recordExpeditionDiscovery, switchPlayableShipAtStation, purchaseStationUpgrade } from './discoveries.js';
import { createThrusterPlumeRig, createRcsAttitudePuffSystem, createFloatingCalloutManager } from './vfx.js';
import { createSciFiAudioEngine } from './audio.js';
import { createTacticalStarChartController } from './sectorMap.js';
import { createExpeditionHudController } from './hud.js';
import { parseShotQueryParams, applyDeterministicShotStaging } from './shots.js';

const { shot, seed, isShotMode } = parseShotQueryParams();
const rng = createSeededRng(seed);
const mountEl = document.getElementById('webgl-root');
const warpFlashEl = document.getElementById('warp-flash');
const hudOverlayEl = document.getElementById('hud-overlay');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
mountEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.6, 5200);
const ambientLight = new THREE.AmbientLight(0x5c84b4, 1.08);
const sunLight = new THREE.DirectionalLight(0xe8f6ff, 2.4);
sunLight.position.set(420, 320, 380);
scene.add(ambientLight, sunLight);

const campaign = createExpeditionCampaignState('astraea');
const audio = createSciFiAudioEngine(isShotMode);
const callouts = createFloatingCalloutManager(document.getElementById('floating-callouts'));
const droneBay = createAutonomousDroneBay(scene);
const scanner = createHolographicPulseScanner(scene);
const warpTunnel = createWarpJumpTunnel();
scene.add(warpTunnel.mesh);

const starChart = createTacticalStarChartController(document.getElementById('starchart-canvas'), document.getElementById('starchart-modal'), hudOverlayEl, seed);
document.getElementById('btn-close-chart')?.addEventListener('click', () => starChart.toggle(false));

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
  scanner.clearSectorHighlights();
  droneBay.clearSectorTransient();
  callouts.clear();

  campaign.currentSector = sectorIndex;
  const layout = generateStarSectorLayout(sectorIndex, seed, campaign);
  sectorGroup = new THREE.Group();
  scene.add(sectorGroup);

  ambientLight.color.setHex(layout.meta.ambientColor);
  sunLight.color.setHex(layout.meta.sunColor);
  sunLight.position.set(layout.meta.sunDirection[0] * 600, layout.meta.sunDirection[1] * 600, layout.meta.sunDirection[2] * 600);
  scene.fog = new THREE.FogExp2(layout.meta.fogColor, 0.00018);
  sectorGroup.add(buildSectorBackdrop(layout.meta, seed));

  const station = layout.station ? buildMeridianArkStation(layout.station) : null;
  if (station) sectorGroup.add(station.root);

  const spawnList = (arr, fn) => arr.map((item) => {
    const b = fn(item, seed);
    sectorGroup.add(b.root);
    return b;
  });

  sectorRuntime = {
    layout,
    station,
    planets: spawnList(layout.planets, buildCelestialBodyMesh),
    hazards: spawnList(layout.hazards, buildHazardFieldMesh),
    satellites: spawnList(layout.satellites, buildOrbitalRelaySatellite),
    megastructures: spawnList(layout.megastructures, buildPrecursorMegastructure),
    stargates: spawnList(layout.stargates, buildAstralConduitStargate),
    resourceNodes: spawnList(layout.resourceNodes, buildResourceNodeMesh),
  };

  const sp = customSpawn || layout.spawnPos;
  flight.position.set(sp[0], sp[1], sp[2]);
  flight.velocity.set(0, 0, 0);
  flight.yaw = layout.spawnYaw;
  flight.pitch = 0;
}

const hud = createExpeditionHudController({
  onCloseStation: () => hud.setStationModalOpen(false, campaign),
  onSelectShip(nextId) { mountPlayableVessel(nextId); hud.refreshStationCards(campaign); },
  onBuyUpgrade(upgradeId) {
    if (purchaseStationUpgrade(campaign, upgradeId)) {
      droneBay.configureForShip(campaign.shipSpec, campaign.upgrades);
      hud.refreshStationCards(campaign);
    }
  },
});

const input = { keys: new Set(), mouseSteerY: 0, rightDragLastX: 0, rightDragLastY: 0 };

function findContextAction() {
  if (!sectorRuntime) return null;
  if (sectorRuntime.station && flight.position.distanceTo(sectorRuntime.station.root.position) <= GAME_CONFIG.dockDistance) {
    return { type: 'dock', prompt: '[E] DOCK AT THE MERIDIAN ARK · REFUEL & SWITCH VESSELS [1/2/3]' };
  }
  for (const sat of sectorRuntime.satellites) {
    if (!sat.data.repaired && flight.position.distanceTo(sat.root.position) <= 92) {
      return { type: 'repair_sat', target: sat, prompt: `[E] REPAIR ${sat.data.name.toUpperCase()} (+SURVEY DATA & GATE KEY)` };
    }
  }
  for (const gate of sectorRuntime.stargates) {
    if (flight.position.distanceTo(gate.root.position) <= GAME_CONFIG.gateActivateDistance) {
      if (!gate.data.active) {
        const ready = sectorRuntime.satellites.filter((s) => s.data.repaired).length >= gate.data.requiredRelays || campaign.surveyDataTB >= 120;
        return {
          type: 'ignite_gate', target: gate, ready,
          prompt: ready ? `[E] IGNITE ${gate.data.name.toUpperCase()} VORTEX` : 'REPAIR 1 SECTOR RELAY SAT OR COLLECT 120 TB TO IGNITE GATE',
        };
      }
      return { type: 'jump_gate', target: gate, prompt: `[E] OR FLY THROUGH VORTEX → JUMP TO SECTOR ${gate.data.targetSector + 1}` };
    }
  }
  for (const mega of sectorRuntime.megastructures) {
    if (!mega.data.discovered && flight.position.distanceTo(mega.root.position) <= mega.data.radius + 78) {
      return { type: 'survey_mega', target: mega, prompt: `[E] DECODE ${mega.data.name.toUpperCase()}` };
    }
  }
  return null;
}

function triggerStargateWarp(targetSector) {
  if (warpState.active) return;
  Object.assign(warpState, { active: true, timer: 0, targetSector, switchedMidpoint: false });
  audio.playStargateJump();
}

function executeContextAction() {
  if (hud.isStationOpen) {
    hud.setStationModalOpen(false, campaign);
    return;
  }
  const ctxAct = findContextAction();
  if (!ctxAct) return;

  if (ctxAct.type === 'dock') {
    campaign.fuel = campaign.shipSpec.maxFuel;
    campaign.hull = campaign.shipSpec.maxHull;
    flight.velocity.set(0, 0, 0);
    hud.setStationModalOpen(true, campaign);
  } else if (ctxAct.type === 'repair_sat') {
    const sat = ctxAct.target;
    sat.setRepaired(true);
    campaign.repairedRelayIds.add(sat.data.id);
    campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + sat.data.fuelReward);
    const gained = recordExpeditionDiscovery(campaign, sat.data.id, sat.data.name, sat.data.discoveryNote, sat.data.dataValue, true);
    callouts.spawn(sat.root.position, `+${gained} TB · RELAY ONLINE`, 'gold');
    audio.playDiscoveryChime();
  } else if (ctxAct.type === 'ignite_gate' && ctxAct.ready) {
    const gate = ctxAct.target;
    gate.ignite();
    campaign.unlockedGates.add(gate.data.id);
    recordExpeditionDiscovery(campaign, gate.data.siteId, gate.data.name, gate.data.discoveryNote, gate.data.dataValue, true);
    callouts.spawn(gate.root.position, 'EVENT HORIZON IGNITED!', 'gold');
    audio.playDiscoveryChime();
  } else if (ctxAct.type === 'jump_gate') {
    triggerStargateWarp(ctxAct.target.data.targetSector);
  } else if (ctxAct.type === 'survey_mega') {
    const m = ctxAct.target;
    m.data.discovered = true;
    campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + (m.data.fuelReward || 20));
    const gained = recordExpeditionDiscovery(campaign, m.data.id, m.data.name, m.data.discoveryNote, m.data.dataValue, true);
    callouts.spawn(m.root.position, `+${gained} TB ARCHIVE`, 'gold');
    audio.playDiscoveryChime();
  }
}

window.addEventListener('keydown', (ev) => {
  audio.unlockOnGesture();
  input.keys.add(ev.code);

  if (ev.code === 'KeyM') {
    if (hud.isStationOpen) hud.setStationModalOpen(false, campaign);
    starChart.toggle(undefined, campaign.currentSector);
  } else if (ev.code === 'Escape') {
    if (starChart.isOpen) starChart.toggle(false, campaign.currentSector);
    if (hud.isStationOpen) hud.setStationModalOpen(false, campaign);
  } else if (ev.code === 'KeyC') {
    flight.inertialDrift = !flight.inertialDrift;
  } else if (ev.code === 'KeyF') {
    droneBay.toggleDeploy(undefined, flight.position);
    audio.playDroneToggle();
  } else if (ev.code === 'Space') {
    ev.preventDefault();
    if (!hud.isStationOpen && !starChart.isOpen) {
      if (scanner.emitHolographicScanWave(flight.position, campaign.shipSpec)) {
        audio.playScanPulse();
      }
    }
  } else if (ev.code === 'KeyE') {
    if (!starChart.isOpen) executeContextAction();
  } else if (ev.code === 'Digit1' || ev.code === 'Digit2' || ev.code === 'Digit3') {
    const nearStation =
      sectorRuntime?.station &&
      flight.position.distanceTo(sectorRuntime.station.root.position) <= GAME_CONFIG.dockDistance * 1.25;
    if (hud.isStationOpen || nearStation) {
      const id = ev.code === 'Digit1' ? 'swiftwing' : ev.code === 'Digit2' ? 'astraea' : 'heliopause';
      mountPlayableVessel(id);
      if (hud.isStationOpen) hud.refreshStationCards(campaign);
      callouts.spawn(flight.position, `BOARDED ${PLAYABLE_SHIPS[id].name}`, 'cyan');
    }
  }
});

window.addEventListener('keyup', (ev) => input.keys.delete(ev.code));
window.addEventListener('contextmenu', (ev) => ev.preventDefault());
window.addEventListener('mousedown', (ev) => {
  audio.unlockOnGesture();
  if (ev.button === 2) { flight.orbitActive = true; input.rightDragLastX = ev.clientX; input.rightDragLastY = ev.clientY; }
});
window.addEventListener('mouseup', (ev) => { if (ev.button === 2) { flight.orbitActive = false; flight.orbitYaw = 0; } });
window.addEventListener('mousemove', (ev) => {
  const normY = (ev.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  input.mouseSteerY = Math.abs(normY) < 0.16 ? 0 : (normY - Math.sign(normY) * 0.16) * 0.65;
  if (flight.orbitActive) {
    flight.orbitYaw -= (ev.clientX - input.rightDragLastX) * 0.007;
    flight.orbitPitch = THREE.MathUtils.clamp(flight.orbitPitch + (ev.clientY - input.rightDragLastY) * 0.006, -0.45, 0.85);
    input.rightDragLastX = ev.clientX; input.rightDragLastY = ev.clientY;
  }
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Initialize Vessel & Sector I
mountPlayableVessel('astraea');
loadStarSector(0);
syncShipTransformAndCamera(shipAssembly, camera, flight, 0, 1.0);

let elapsed = 0;
let lastNow = performance.now();

function stepSimulation(dt) {
  elapsed += dt;
  campaign.elapsedSeconds += dt;
  campaign.cycle = 1.0 + campaign.elapsedSeconds / GAME_CONFIG.cycleSeconds;

  if (warpState.active) {
    warpState.timer += dt;
    const prog = Math.min(1, warpState.timer / warpState.duration);
    if (!warpState.switchedMidpoint && prog >= 0.52) {
      warpState.switchedMidpoint = true;
      loadStarSector(warpState.targetSector);
      flight.velocity.set(0, 0, -58);
    }
    if (warpFlashEl) {
      warpFlashEl.style.opacity = `${(Math.sin(prog * Math.PI) * 0.85).toFixed(3)}`;
    }
    if (prog >= 1) {
      warpState.active = false;
      if (warpFlashEl) warpFlashEl.style.opacity = '0';
    }
  } else if (!hud.isStationOpen && !starChart.isOpen) {
    stepNewtonianFlightDynamics(flight, input, campaign, sectorRuntime, dt);

    // Check physical fly-through of active Astral Conduit Stargates!
    for (const gate of sectorRuntime.stargates) {
      if (gate.data.active && flight.position.distanceTo(gate.root.position) <= GAME_CONFIG.gateTransitRadius) {
        triggerStargateWarp(gate.data.targetSector);
        break;
      }
    }
  }

  // Spin ship moving assemblies (Astraea's Gravimetric Sensor Halo & Heliopause's dorsal radar!)
  for (const part of shipAssembly.spinParts) {
    const rate = part.baseSpeed + (scanner.isScanning ? part.scanBoost : 0);
    part.mesh.rotation[part.axis] += rate * dt;
  }

  if (sectorRuntime.station) sectorRuntime.station.update(dt, elapsed);
  for (const list of [sectorRuntime.planets, sectorRuntime.hazards, sectorRuntime.satellites, sectorRuntime.megastructures, sectorRuntime.stargates, sectorRuntime.resourceNodes]) {
    for (const item of list) item.update(dt, elapsed);
  }

  droneBay.updateAutonomousSurveyDrones(
    flight.position, sectorRuntime, campaign, recordExpeditionDiscovery, callouts, audio, dt, elapsed
  );
  scanner.updatePulseScannerLock(dt, sectorRuntime, campaign, recordExpeditionDiscovery, callouts, audio);

  const warpProg = warpState.active ? Math.min(1, warpState.timer / warpState.duration) : 0;
  syncShipTransformAndCamera(shipAssembly, camera, flight, warpProg, dt);
  plumeRig.update(flight, dt, elapsed);
  rcsRig.update(flight, elapsed);
  warpTunnel.update(camera, warpProg, elapsed);
  callouts.update(camera, dt);
  audio.updateEngineHum(flight.throttle, flight.speed, flight.slingshotMultiplier);

  const ctxAct = findContextAction();
  let nearestText = scanner.isScanning
    ? `3D PULSE SCAN EXPANDING (${Math.round(scanner.currentRadius)}m)`
    : 'PRESS [SPACE] FOR 3D PULSE SCAN · [F] DRONES';
  if (flight.slingshotBodyName) {
    nearestText = `GRAVITY SLINGSHOT: ${flight.slingshotBodyName.toUpperCase()}`;
  } else if (campaign.waypointTarget && campaign.waypointTarget.sectorIndex === campaign.currentSector) {
    const wpPos = campaign.waypointTarget.position;
    const wpDist = Math.round(Math.hypot(flight.position.x - wpPos[0], flight.position.z - wpPos[2]));
    nearestText = `NAV BEACON: ${campaign.waypointTarget.name.toUpperCase()} (${wpDist}m)`;
  }

  if (starChart.isOpen) {
    starChart.renderTacticalStarChart(campaign, flight, sectorRuntime);
  } else {
    hud.updateExpeditionHud(campaign, flight, sectorRuntime, droneBay, ctxAct?.prompt || '', nearestText);
    hud.renderScanLockReticles(scanner.activeLocks, flight.position, camera);
  }
}

if (isShotMode) {
  applyDeterministicShotStaging(shot, {
    loadSector: loadStarSector, selectShip: mountPlayableVessel, getSectorRuntime: () => sectorRuntime,
    droneBay, scanner, starChart, flight, input, campaign, rng, recordDiscovery: recordExpeditionDiscovery, stepSim: stepSimulation,
  });
  renderer.render(scene, camera);
} else {
  const animate = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    stepSimulation(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}
