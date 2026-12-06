// Main 3D WebGL orchestrator — imports all modules in optimal dossier.json outline order.

import * as THREE from 'three';
import { GAME_CONFIG, PLAYABLE_SHIPS } from './config.js';
import { createSeededRng } from './rng.js';
import { buildDeepNebulaAndStars } from './render/nebulaSky.js';
import { createRealisticPlanetAssembly } from './render/planetShader.js';
import { createDualPassSkyLayer } from './render/skyLayer.js';
import { createHdrPostPipeline } from './render/postfx.js';
import { createBridgeCockpitRig } from './render/cockpit.js';
import { createStationHangarScene } from './render/hangarScene.js';
import { createTacticalCompassRig } from './render/tacticalCompass.js';
import { parseBinaryGlbBuffer } from './render/glbLoader.js';
import { MODEL_REGISTRY, modelsReady } from './modelRegistry.js';
import { generateStarSectorLayout } from './sectorGen.js';
import { createPlayableShipAssembly, setShipNebulaRimColor } from './shipMesh.js';
import { buildMeridianArkStation, buildOrbitalRelaySatellite, buildPrecursorMegastructure } from './structures.js';
import { buildCelestialBodyMesh, buildResourceNodeMesh, buildHazardFieldMesh, buildAsteroidBeltCluster } from './celestialBodies.js';
import { createFlightState, engagePhaseOverdrive, stepNewtonianFlightDynamics, syncShipTransformAndCamera } from './physics.js';
import { createHoneycombShieldRig, createCombatAndMiningSystem } from './combatMining.js';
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
const rng = createSeededRng(seed);
const mountEl = document.getElementById('webgl-root');
const warpFlashEl = document.getElementById('warp-flash');
const hudOverlayEl = document.getElementById('hud-overlay');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
mountEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.25, 9500);
const skyLayer = createDualPassSkyLayer(scene, seed);
const postfx = createHdrPostPipeline(renderer);
const cockpitRig = createBridgeCockpitRig(renderer);
const hangarScene = createStationHangarScene(renderer);
const tacticalCompass = createTacticalCompassRig(scene);
const starStreaks = createOverdriveStarStreakSystem(scene, seed);

// v3.0: Start in ESV SWIFTWING scout interceptor with starter drones & 160 CR
const campaign = createExpeditionCampaignState('swiftwing');
const audio = createSciFiAudioEngine(isShotMode);
const callouts = createFloatingCalloutManager(document.getElementById('floating-callouts'));
const droneBay = createAutonomousDroneBay(scene);
const scanner = createHolographicPulseScanner(scene);
const warpTunnel = createWarpJumpTunnel();
scene.add(warpTunnel.mesh);
const combatSystem = createCombatAndMiningSystem({ scene, campaign, audio, callouts });

const starChart = createTacticalStarChartController(
  document.getElementById('starchart-canvas'),
  document.getElementById('starchart-modal'),
  hudOverlayEl,
  seed
);
document.getElementById('btn-close-chart')?.addEventListener('click', () => {
  starChart.toggle(false);
  syncFlightCursor();
});

let sectorGroup = null, sectorRuntime = null;
let shipAssembly = null, plumeRig = null, rcsRig = null, shieldRig = null;
const flight = createFlightState(campaign.shipSpec, [-108, 14, 215], -0.22);
const warpState = { active: false, timer: 0, duration: 1.4, targetSector: 0, switchedMidpoint: false };
const dockApproach = {
  active: false,
  timer: 0,
  duration: 2.05,
  startPos: new THREE.Vector3(),
  targetPos: new THREE.Vector3(),
  startYaw: 0,
  targetYaw: 0,
};
let postFadeInTimer = 0;
let revealHoldSpaceSec = 0;

function mountPlayableVessel(shipId, allowFree = true) {
  if (plumeRig) plumeRig.dispose();
  if (shieldRig) shieldRig.dispose();
  if (shipAssembly) scene.remove(shipAssembly.root);
  switchPlayableShipAtStation(campaign, shipId, allowFree);
  shipAssembly = createPlayableShipAssembly(campaign.shipId);
  scene.add(shipAssembly.root);
  plumeRig = createThrusterPlumeRig(shipAssembly, scene);
  rcsRig = createRcsAttitudePuffSystem(shipAssembly);
  shieldRig = createHoneycombShieldRig(shipAssembly);
  droneBay.configureForShip(campaign.shipSpec, campaign.upgrades, campaign, flight.position);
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

  skyLayer.loadSectorSky(sectorIndex);
  setShipNebulaRimColor(skyLayer.rimColor);
  scene.fog = new THREE.FogExp2(layout.meta.fogColor, 0.000085);

  const station = layout.station ? buildMeridianArkStation(layout.station) : null;
  if (station) sectorGroup.add(station.root);
  const spawnList = (arr, fn) => arr.map((item) => {
    const b = fn(item, seed, skyLayer.sunDir);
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
    asteroidBelts: spawnList(layout.asteroidBelts || [], buildAsteroidBeltCluster),
  };
  combatSystem.rebuildForSector(sectorRuntime);

  const sp = customSpawn || layout.spawnPos;
  flight.position.set(sp[0], sp[1], sp[2]);
  flight.velocity.set(0, 0, 0);
  flight.yaw = layout.spawnYaw;
  flight.pitch = 0;
  flight.phaseOverdrive = false;
  if (plumeRig) plumeRig.resetTrails();
}

function enterStationHangarImmediate(withReveal = false) {
  campaign.restoreAllAtStation();
  flight.velocity.set(0, 0, 0);
  flight.phaseOverdrive = false;
  droneBay.toggleDeploy(false, flight.position, campaign);
  setCockpitView(false);
  releasePointerLock();
  hangarScene.enterHangar(campaign.shipSpec);
  hud.setTopBanner('');
  hud.setStationModalOpen(true, campaign, withReveal);
  if (withReveal) {
    hud.setTopBanner(`${campaign.shipSpec.hullCode} · ${campaign.shipSpec.name} — ${campaign.shipSpec.role}`);
    hud.setCutsceneSkipVisible(true);
    hangarScene.startShipRevealCutscene(campaign.shipSpec);
  }
  postFadeInTimer = 0.55;
  syncFlightCursor();
}

function triggerStationUndockLaunch() {
  if (!hangarScene.isActive || hangarScene.mode === 'undock') return;
  if (hangarScene.mode === 'reveal') hangarScene.skipRevealCutscene();
  hud.setCutsceneSkipVisible(false);
  hud.setStationCutsceneUiHidden(true);
  hud.setTopBanner('点火离港程序启动 · THRUSTER IGNITION & AIRLOCK CLEARANCE');
  audio.playOverdriveIgnite();

  hangarScene.startUndockCutscene(() => {
    hud.setStationModalOpen(false, campaign);
    hud.setTopBanner('');
    // Place ship cleanly outside The Meridian Ark approach corridor flying outward
    if (sectorRuntime?.station) {
      const sPos = sectorRuntime.station.data.position;
      flight.position.set(sPos[0], sPos[1] + 22, sPos[2] + 155);
      flight.yaw = Math.PI;
      flight.pitch = 0.03;
      flight.velocity.set(0, 1.5, 42);
    }
    if (plumeRig) plumeRig.resetTrails();
    postFadeInTimer = 0.55;
    syncFlightCursor();
  });
}

const hud = createExpeditionHudController({
  onCloseStation: () => triggerStationUndockLaunch(),
  onCloseBriefing: () => { hud.setBriefingOpen(false); syncFlightCursor(); },
  onFittingModeChange: (isFit) => hangarScene.setFittingMode(isFit),
  onSelectShip(nextId) {
    if (campaign.shipId === nextId) return;
    mountPlayableVessel(nextId, true);
    hud.refreshStationCards(campaign);
    if (hangarScene.isActive) {
      revealHoldSpaceSec = 0;
      hud.setStationCutsceneUiHidden(true);
      hud.setCutsceneSkipVisible(true);
      hud.setTopBanner(`${campaign.shipSpec.hullCode} · ${campaign.shipSpec.name} — ${campaign.shipSpec.role}`);
      audio.playDockingChime();
      hangarScene.startShipRevealCutscene(campaign.shipSpec);
    }
  },
  onBuyShip(shipId) {
    const res = campaign.buyShipInMarket(shipId);
    if (res.ok) {
      mountPlayableVessel(shipId, true);
      audio.playDiscoveryChime();
      hud.showToast(`成功购置并登舰：${PLAYABLE_SHIPS[shipId].name}`);
      hud.switchStationTab('hangar');
      revealHoldSpaceSec = 0;
      hud.setStationCutsceneUiHidden(true);
      hud.setCutsceneSkipVisible(true);
      hud.setTopBanner(`${campaign.shipSpec.hullCode} · ${campaign.shipSpec.name} — ${campaign.shipSpec.role}`);
      hangarScene.startShipRevealCutscene(campaign.shipSpec);
    } else {
      hud.showToast('信用点 (CR) 不足，请先采集矿石或击毁敌舰赚取 CR');
    }
  },
  onSellOre(oreIdOrAll) {
    if (oreIdOrAll === 'ALL') {
      let totalCR = 0, totalT = 0;
      for (const k of Object.keys(campaign.cargoHold)) {
        const r = campaign.sellOreInMarket(k);
        totalCR += r.earnedCR;
        totalT += r.soldTons;
      }
      if (totalT > 0) {
        audio.playCapsuleCollect();
        hud.showToast(`出售 ${totalT.toFixed(1)}t 矿石，入账 +${totalCR} CR！`);
      }
    } else {
      const r = campaign.sellOreInMarket(oreIdOrAll);
      if (r.soldTons > 0) {
        audio.playCapsuleCollect();
        hud.showToast(`出售 ${r.soldTons.toFixed(1)}t 矿石，入账 +${r.earnedCR} CR！`);
      }
    }
    hud.refreshStationCards(campaign);
  },
  onBuyDrone(droneType) {
    const r = campaign.buyDroneToWarehouse(droneType);
    if (r.ok) {
      audio.playCapsuleCollect();
      hud.showToast('已采购 1 架无人机存入仓库，可在 [装配 Fitting] 拖拽安装');
      hud.refreshStationCards(campaign);
    } else {
      hud.showToast('信用点 (CR) 不足');
    }
  },
  onInstallDrone(uid) {
    const r = campaign.installDroneFromWarehouse(uid);
    if (r.ok) {
      audio.playDroneToggle();
      droneBay.configureForShip(campaign.shipSpec, campaign.upgrades, campaign, flight.position);
      hud.refreshStationCards(campaign);
    } else if (r.reason === 'slots_full') {
      hud.showToast(`该舰最大仅支持挂载 ${campaign.shipSpec.maxDrones} 架无人机`);
    } else if (r.reason === 'no_bandwidth') {
      hud.showToast(`无人机带宽不足（上限 ${campaign.shipSpec.droneBandwidth} Mbit/s）`);
    }
  },
  onUninstallDrone(uid) {
    if (campaign.uninstallDroneToWarehouse(uid)) {
      audio.playDroneToggle();
      droneBay.configureForShip(campaign.shipSpec, campaign.upgrades, campaign, flight.position);
      hud.refreshStationCards(campaign);
    }
  },
  onBuyUpgrade(upgradeId) {
    if (purchaseStationUpgrade(campaign, upgradeId)) {
      audio.playDiscoveryChime();
      droneBay.configureForShip(campaign.shipSpec, campaign.upgrades, campaign, flight.position);
      hud.showToast('先驱科技模块研发完成！');
      hud.refreshStationCards(campaign);
    }
  },
});

const cursorEl = document.getElementById('flight-cursor');
const input = {
  keys: new Set(),
  mouseYawDelta: 0,
  mousePitchDelta: 0,
  ctrlHeld: false,
  holdG: false,
  lmbHeld: false,
  hangarDragging: false,
  aimX: window.innerWidth * 0.5,
  aimY: window.innerHeight * 0.5,
  lastX: null,
  lastY: null,
};

function releasePointerLock() {
  input.mouseYawDelta = 0;
  input.mousePitchDelta = 0;
  input.lmbHeld = false;
  input.lastX = input.lastY = null;
  if (document.pointerLockElement) document.exitPointerLock?.();
}

function syncFlightCursor() {
  // v3.0 Requirement 五.1: Hide #flight-cursor blue circle when pointer-locked!
  if (cursorEl) cursorEl.classList.add('hidden');
  const showDroneCursor = Boolean(!isShotMode && input.holdG && !hud.isStationOpen && !hud.isBriefingOpen && !starChart.isOpen && !dockApproach.active);
  hud.setDroneAimCursor(showDroneCursor, input.aimX, input.aimY);
}

function findContextAction() {
  if (!sectorRuntime || dockApproach.active) return null;
  if (sectorRuntime.station && flight.position.distanceTo(sectorRuntime.station.root.position) <= GAME_CONFIG.dockDistance) {
    return { type: 'dock', prompt: '[F] 请求自动引导停靠 [THE MERIDIAN ARK] 空间站机库' };
  }
  for (const sat of sectorRuntime.satellites) {
    if (!sat.data.repaired && flight.position.distanceTo(sat.root.position) <= 92) {
      return { type: 'repair_sat', target: sat, prompt: `[F] REPAIR ${sat.data.name.toUpperCase()} (+SURVEY DATA & STARGATE KEY)` };
    }
  }
  for (const gate of sectorRuntime.stargates) {
    if (flight.position.distanceTo(gate.root.position) <= GAME_CONFIG.gateActivateDistance) {
      if (!gate.data.active) {
        // Strictly require sector relay repair to unlock Stargate (120 TB bypass exploit removed!)
        const ready = sectorRuntime.satellites.filter((s) => s.data.repaired).length >= gate.data.requiredRelays;
        return {
          type: 'ignite_gate',
          target: gate,
          ready,
          prompt: ready
            ? `[F] IGNITE ${gate.data.name.toUpperCase()} VORTEX`
            : 'GATE LOCKED · REPAIR 1 SECTOR RELAY SATELLITE TO IGNITE VORTEX',
        };
      }
      return { type: 'jump_gate', target: gate, prompt: `[F] OR FLY THROUGH VORTEX → JUMP TO SECTOR ${gate.data.targetSector + 1}` };
    }
  }
  for (const mega of sectorRuntime.megastructures) {
    if (!mega.data.discovered && flight.position.distanceTo(mega.root.position) <= mega.data.radius + 78) {
      return { type: 'survey_mega', target: mega, prompt: `[F] DECODE ${mega.data.name.toUpperCase()}` };
    }
  }
  return null;
}

function triggerStargateWarp(targetSector) {
  if (!warpState.active) {
    Object.assign(warpState, { active: true, timer: 0, targetSector, switchedMidpoint: false });
    audio.playStargateJump();
  }
}

function startGuidedStationDocking() {
  if (!sectorRuntime?.station || dockApproach.active) return;
  dockApproach.active = true;
  dockApproach.timer = 0;
  dockApproach.startPos.copy(flight.position);
  if (sectorRuntime.station.dockBayGroup) {
    sectorRuntime.station.dockBayGroup.getWorldPosition(dockApproach.targetPos);
    dockApproach.targetPos.z += 28;
  } else {
    const sp = sectorRuntime.station.data.position;
    dockApproach.targetPos.set(sp[0], sp[1] + 24, sp[2] + 55);
  }
  const dx = dockApproach.targetPos.x - flight.position.x;
  const dz = dockApproach.targetPos.z - flight.position.z;
  dockApproach.startYaw = flight.yaw;
  dockApproach.targetYaw = Math.atan2(-dx, -dz);

  flight.phaseOverdrive = false;
  input.lmbHeld = false;
  setCockpitView(false);
  releasePointerLock();
  audio.playDockingChime();
  hud.setTopBanner('正在引导进入 [THE MERIDIAN ARK] 空间站 · DOCKING GUIDANCE ENGAGED');
  syncFlightCursor();
}

function executeContextAction() {
  if (hangarScene.isActive) {
    if (hangarScene.mode === 'idle') triggerStationUndockLaunch();
    return;
  }
  const ctxAct = findContextAction();
  if (!ctxAct) return;
  if (ctxAct.type === 'dock') {
    startGuidedStationDocking();
  } else if (ctxAct.type === 'repair_sat') {
    const sat = ctxAct.target;
    sat.setRepaired(true);
    campaign.repairedRelayIds.add(sat.data.id);
    campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + sat.data.fuelReward);
    callouts.spawn(sat.root.position, `+${recordExpeditionDiscovery(campaign, sat.data.id, sat.data.name, sat.data.discoveryNote, sat.data.dataValue, true)} TB · RELAY ONLINE`, 'gold');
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

  if (ev.code === 'KeyG' && !ev.repeat && !hangarScene.isActive && !starChart.isOpen && !hud.isBriefingOpen) {
    input.holdG = true;
    input.lmbHeld = false;
    input.aimX = window.innerWidth * 0.5;
    input.aimY = window.innerHeight * 0.5;
    syncFlightCursor();
    return;
  }

  if (ev.code === 'ControlLeft' || ev.code === 'ControlRight') {
    input.ctrlHeld = true;
    flight.orbitActive = false;
    releasePointerLock();
    syncFlightCursor();
    return;
  }

  if (hangarScene.isActive) {
    if (ev.code === 'Escape' && hangarScene.mode === 'idle') triggerStationUndockLaunch();
    else if (ev.code === 'KeyF' && !ev.repeat && hangarScene.mode === 'idle') triggerStationUndockLaunch();
    return;
  }

  if (ev.code === 'KeyH' && !ev.repeat) {
    if (starChart.isOpen) starChart.toggle(false, campaign.currentSector);
    if (hud.setBriefingOpen(true)) releasePointerLock();
    syncFlightCursor();
  } else if (ev.code === 'KeyM' && !ev.repeat && !dockApproach.active) {
    if (hud.isBriefingOpen) hud.setBriefingOpen(false);
    if (starChart.toggle(undefined, campaign.currentSector)) releasePointerLock();
    syncFlightCursor();
  } else if (ev.code === 'Escape') {
    if (starChart.isOpen) starChart.toggle(false, campaign.currentSector);
    if (hud.isBriefingOpen) hud.setBriefingOpen(false);
    releasePointerLock();
    syncFlightCursor();
  } else if (ev.code === 'KeyC' && !ev.repeat) {
    flight.inertialDrift = !flight.inertialDrift;
  } else if (ev.code === 'KeyT' && !ev.repeat) {
    flight.compassEnabled = !flight.compassEnabled;
    callouts.spawn(flight.position, flight.compassEnabled ? 'ECLIPTIC COMPASS ONLINE' : 'ECLIPTIC COMPASS HIDDEN', 'cyan');
  } else if (ev.code === 'KeyB' && !ev.repeat) {
    if (!starChart.isOpen && !dockApproach.active) {
      input.bDownAt = performance.now();
      if (engagePhaseOverdrive(flight, sectorRuntime)) audio.playOverdriveIgnite();
    }
  } else if (ev.code === 'KeyV' && !ev.repeat) {
    if (!starChart.isOpen && !dockApproach.active) setCockpitView();
  } else if (ev.code === 'KeyR' && !ev.repeat) {
    droneBay.toggleDeploy(undefined, flight.position, campaign, (m) => hud.showToast(m));
    audio.playDroneToggle();
  } else if (ev.code === 'Space') {
    ev.preventDefault();
    if (!starChart.isOpen && !dockApproach.active && scanner.emitHolographicScanWave(flight.position, campaign.shipSpec)) {
      audio.playScanPulse();
    }
  } else if (ev.code === 'KeyF' && !ev.repeat) {
    if (!starChart.isOpen) executeContextAction();
  }
});

window.addEventListener('keyup', (ev) => {
  input.keys.delete(ev.code);
  if (ev.code === 'KeyG') {
    input.holdG = false;
    syncFlightCursor();
  }
  if (ev.code === 'KeyB' && flight.phaseOverdrive && performance.now() - (input.bDownAt || 0) > 280) {
    flight.phaseOverdrive = false;
  }
  if (ev.code === 'ControlLeft' || ev.code === 'ControlRight') {
    input.ctrlHeld = input.keys.has('ControlLeft') || input.keys.has('ControlRight');
    syncFlightCursor();
  }
});

window.addEventListener('blur', () => {
  input.keys.clear();
  input.ctrlHeld = false;
  input.holdG = false;
  input.lmbHeld = false;
  input.hangarDragging = false;
  flight.orbitActive = false;
  releasePointerLock();
  syncFlightCursor();
});

document.addEventListener('pointerlockchange', syncFlightCursor);
window.addEventListener('contextmenu', (ev) => ev.preventDefault());

renderer.domElement.addEventListener('mousedown', (ev) => {
  audio.unlockOnGesture();
  if (isShotMode || hud.isBriefingOpen || starChart.isOpen || dockApproach.active) return;

  // Inside 3D Station Hangar: drag viewport to orbit levitating ship!
  if (hangarScene.isActive) {
    input.hangarDragging = true;
    input.lastX = ev.clientX;
    input.lastY = ev.clientY;
    return;
  }

  if (ev.ctrlKey || input.ctrlHeld) return;

  if (ev.button === 0) {
    if (input.holdG) {
      // [G + Left Click]: Assign autonomous drones to clicked asteroid / hostile / satellite (<= 450m)!
      const locked = document.pointerLockElement === renderer.domElement;
      const px = locked ? input.aimX : ev.clientX;
      const py = locked ? input.aimY : ev.clientY;
      const ndcX = (px / Math.max(1, window.innerWidth)) * 2 - 1;
      const ndcY = -(py / Math.max(1, window.innerHeight)) * 2 + 1;
      droneBay.assignTargetAtScreen(ndcX, ndcY, camera, flight.position, campaign, sectorRuntime, combatSystem, (m) => hud.showToast(m));
      return;
    }

    input.lmbHeld = true;
    if (document.pointerLockElement !== renderer.domElement) {
      try { Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {}); } catch {}
      syncFlightCursor();
    }
  } else if (ev.button === 2) {
    flight.orbitActive = true;
    input.lastX = ev.clientX;
    input.lastY = ev.clientY;
  }
});

window.addEventListener('mouseup', (ev) => {
  if (ev.button === 0) input.lmbHeld = false;
  if (ev.button === 2) {
    flight.orbitActive = false;
    flight.orbitYaw = 0;
  }
  input.hangarDragging = false;
});

window.addEventListener('mousemove', (ev) => {
  if (isShotMode) return;
  if (hangarScene.isActive) {
    if (input.hangarDragging && input.lastX !== null) {
      hangarScene.onOrbitDrag(ev.clientX - input.lastX, ev.clientY - input.lastY);
    }
    input.lastX = ev.clientX;
    input.lastY = ev.clientY;
    return;
  }

  input.ctrlHeld = Boolean(ev.ctrlKey || input.keys.has('ControlLeft') || input.keys.has('ControlRight'));
  if (input.ctrlHeld || hud.isBriefingOpen || starChart.isOpen || dockApproach.active) {
    releasePointerLock();
    syncFlightCursor();
    return;
  }

  const locked = document.pointerLockElement === renderer.domElement;
  const dx = locked ? (ev.movementX || 0) : (input.lastX === null ? 0 : ev.clientX - input.lastX);
  const dy = locked ? (ev.movementY || 0) : (input.lastY === null ? 0 : ev.clientY - input.lastY);
  input.lastX = ev.clientX;
  input.lastY = ev.clientY;

  if (input.holdG) {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    input.aimX = locked ? THREE.MathUtils.clamp(input.aimX + dx, 12, w - 12) : ev.clientX;
    input.aimY = locked ? THREE.MathUtils.clamp(input.aimY + dy, 12, h - 12) : ev.clientY;
    syncFlightCursor();
    return;
  }

  if (flight.orbitActive) {
    flight.orbitYaw -= dx * 0.0065;
    flight.orbitPitch = THREE.MathUtils.clamp(flight.orbitPitch + dy * 0.0055, -0.58, 0.92);
    return;
  }

  // Direct 1:1 mouse angular displacement (only active when pointer-locked or RMB-free)
  if (locked) {
    input.mouseYawDelta -= dx * 0.0024;
    input.mousePitchDelta -= dy * 0.0022;
  }
});

window.addEventListener('wheel', (ev) => {
  if (isShotMode || hud.isBriefingOpen || starChart.isOpen) return;
  if (hangarScene.isActive) {
    const inScrollList = ev.target?.closest?.('.station-tab-body, .fitting-drone-list, .fitting-stats-body');
    if (!inScrollList) {
      ev.preventDefault();
      hangarScene.onWheelZoom(ev.deltaY);
    }
    return;
  }
  flight.zoomTarget = THREE.MathUtils.clamp((flight.zoomTarget ?? 1.0) + Math.sign(ev.deltaY) * 0.14, 0.48, 2.55);
}, { passive: false });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  hangarScene.setSize(window.innerWidth, window.innerHeight);
  renderer.setSize(window.innerWidth, window.innerHeight);
  postfx.setSize(window.innerWidth, window.innerHeight);
});

// Initialize Starter Vessel (ESV SWIFTWING) & Sector I
mountPlayableVessel('swiftwing');
loadStarSector(0);
syncShipTransformAndCamera(shipAssembly, camera, flight, 0, 1.0);
skyLayer.syncAndStep(camera, sectorRuntime, 0.016, 0);

let elapsed = 0, lastNow = performance.now();

function stepSimulation(dt) {
  elapsed += dt;
  campaign.elapsedSeconds += dt;
  campaign.cycle = 1.0 + campaign.elapsedSeconds / GAME_CONFIG.cycleSeconds;

  if (postFadeInTimer > 0) {
    postFadeInTimer = Math.max(0, postFadeInTimer - dt);
    hud.setScreenFade(postFadeInTimer / 0.55);
  }

  // --- Mode A: Inside Colossal 3D Station Hangar ---
  if (hangarScene.isActive) {
    const prevMode = hangarScene.mode;
    if (prevMode === 'reveal') {
      if (input.keys.has('Space')) {
        revealHoldSpaceSec += dt;
        if (revealHoldSpaceSec >= 0.42) hangarScene.skipRevealCutscene();
      } else {
        revealHoldSpaceSec = 0;
      }
    }
    const dofOpts = hangarScene.updateAndGetDof(dt, elapsed);
    if (prevMode === 'reveal' && hangarScene.mode === 'idle') {
      hud.setCutsceneSkipVisible(false);
      hud.setTopBanner('');
      hud.setStationCutsceneUiHidden(false);
      hud.refreshStationCards(campaign);
    }
    if (dofOpts.screenFade !== undefined && hangarScene.mode === 'undock') {
      hud.setScreenFade(dofOpts.screenFade);
    }
    audio.updateEngineHum(hangarScene.mode === 'undock' ? 1.15 : 0.0, hangarScene.mode === 'undock' ? 95 : 0, 1.0);
    return dofOpts;
  }

  // --- Mode B: Auto-Guided Station Docking Approach ---
  if (dockApproach.active) {
    dockApproach.timer += dt;
    const u = Math.min(1, dockApproach.timer / dockApproach.duration);
    const s = u * u * (3 - 2 * u);
    flight.position.lerpVectors(dockApproach.startPos, dockApproach.targetPos, s);
    flight.yaw = THREE.MathUtils.lerp(dockApproach.startYaw, dockApproach.targetYaw, Math.min(1, u * 1.4));
    flight.pitch = THREE.MathUtils.lerp(flight.pitch, 0.0, Math.min(1, dt * 4));
    flight.throttle = 0.52;
    flight.forwardSpeed = 32;
    flight.speed = 32;
    hud.setScreenFade(THREE.MathUtils.smoothstep(u, 0.68, 0.99));
    if (u >= 1.0) {
      dockApproach.active = false;
      enterStationHangarImmediate(false);
      return hangarScene.updateAndGetDof(0.016, elapsed);
    }
  } else if (warpState.active) {
    warpState.timer += dt;
    const prog = Math.min(1, warpState.timer / warpState.duration);
    if (!warpState.switchedMidpoint && prog >= 0.52) {
      warpState.switchedMidpoint = true;
      loadStarSector(warpState.targetSector);
      flight.velocity.set(0, 0, -58);
    }
    if (warpFlashEl) warpFlashEl.style.opacity = `${(Math.sin(prog * Math.PI) * 0.85).toFixed(3)}`;
    if (prog >= 1) {
      warpState.active = false;
      if (warpFlashEl) warpFlashEl.style.opacity = '0';
    }
  } else if (!hud.isBriefingOpen && !starChart.isOpen) {
    stepNewtonianFlightDynamics(flight, input, campaign, sectorRuntime, dt, elapsed);

    // Check Hull Breach (0 HP Armor -> Emergency Tow to Meridian Ark Hangar!)
    if (flight.hullBreached) {
      flight.hullBreached = false;
      audio.playExplosion();
      campaign.creditsCR = Math.max(0, Math.round((campaign.creditsCR || 0) - 40));
      if (campaign.currentSector !== 0) loadStarSector(0);
      enterStationHangarImmediate(false);
      hud.showToast('舰体装甲耗尽！紧急救援艇已将您拖回 [THE MERIDIAN ARK] 机库全面修复', 3800);
      return hangarScene.updateAndGetDof(0.016, elapsed);
    }

    for (const gate of sectorRuntime.stargates) {
      if (gate.data.active && flight.position.distanceTo(gate.root.position) <= GAME_CONFIG.gateTransitRadius) {
        triggerStargateWarp(gate.data.targetSector);
        break;
      }
    }
  }

  for (const part of shipAssembly.spinParts) {
    part.mesh.rotation[part.axis] += (part.baseSpeed + (scanner.isScanning ? part.scanBoost : 0)) * dt;
  }
  if (sectorRuntime.station) sectorRuntime.station.update(dt, elapsed);
  for (const list of [
    sectorRuntime.planets,
    sectorRuntime.hazards,
    sectorRuntime.satellites,
    sectorRuntime.megastructures,
    sectorRuntime.stargates,
    sectorRuntime.resourceNodes,
    sectorRuntime.asteroidBelts || [],
  ]) {
    for (const item of list) item.update(dt, elapsed, flight.position);
  }

  const droneProxy = {
    getActiveWorldDrones: () => droneBay.getActiveWorldDrones(),
    damageEquippedDrone: (uid, dmg, hitPos) => droneBay.damageEquippedDrone(uid, dmg, hitPos, campaign, (m) => hud.showToast(m), audio),
    notifyMothershipAttacked: (atk) => droneBay.notifyMothershipAttacked(atk),
  };

  if (!hud.isBriefingOpen && !starChart.isOpen && !dockApproach.active) {
    combatSystem.update({
      dt,
      elapsed,
      flight,
      input,
      shipAssembly,
      camera,
      sectorRuntime,
      droneBay: droneProxy,
      notifyToast: (m) => hud.showToast(m),
    });
  }

  droneBay.updateAutonomousSurveyDrones(
    flight.position,
    sectorRuntime,
    campaign,
    recordExpeditionDiscovery,
    callouts,
    audio,
    dt,
    elapsed,
    combatSystem,
    (m) => hud.showToast(m)
  );
  scanner.updatePulseScannerLock(dt, sectorRuntime, campaign, recordExpeditionDiscovery, callouts, audio);

  const warpProg = warpState.active ? Math.min(1, warpState.timer / warpState.duration) : 0;
  syncShipTransformAndCamera(shipAssembly, camera, flight, warpProg, dt);
  skyLayer.syncAndStep(camera, sectorRuntime, dt, elapsed);
  tacticalCompass.update(flight, sectorRuntime, campaign, scanner);
  starStreaks.update(camera, flight, dt);
  if (shieldRig) shieldRig.update(flight, campaign, dt, elapsed);
  cockpitRig.update(camera, skyLayer.sunDir, campaign, flight, sectorRuntime, droneBay, dt);
  plumeRig.wakeLines.visible = !flight.cockpitMode;
  plumeRig.update(flight, dt, elapsed, camera);
  rcsRig.update(flight, elapsed);
  warpTunnel.update(camera, warpProg, elapsed);
  callouts.update(camera, dt);
  audio.updateEngineHum(flight.throttle, flight.speed, flight.slingshotMultiplier);

  const ctxAct = findContextAction();
  let nearestText = scanner.isScanning
    ? `3D PULSE SCAN EXPANDING (${Math.round(scanner.currentRadius)}m)`
    : (campaign.shipId === 'excavator' ? 'HOLD LMB: BLUE MINING BEAM · [G]+CLICK DRONE TARGET' : 'LMB: PRIMARY WEAPON · [G]+CLICK DRONE TARGET');
  if (flight.slingshotBodyName) nearestText = `GRAVITY SLINGSHOT: ${flight.slingshotBodyName.toUpperCase()}`;
  else if (campaign.waypointTarget && campaign.waypointTarget.sectorIndex === campaign.currentSector) {
    const wpPos = campaign.waypointTarget.position;
    nearestText = `NAV BEACON: ${campaign.waypointTarget.name.toUpperCase()} (${Math.round(Math.hypot(flight.position.x - wpPos[0], flight.position.z - wpPos[2]))}m)`;
  }

  if (starChart.isOpen) {
    starChart.renderTacticalStarChart(campaign, flight, sectorRuntime);
  } else {
    hud.updateExpeditionHud(campaign, flight, sectorRuntime, droneBay, ctxAct?.prompt || '', nearestText, combatSystem);
    hud.renderScanLockReticles(scanner.activeLocks, flight.position, camera);
  }
  return null;
}

if (isShotMode) {
  modelsReady.then(() => {
    let customDof = null;
    applyDeterministicShotStaging(shot, {
      loadSector: loadStarSector,
      selectShip: (id) => mountPlayableVessel(id, true),
      setCockpit: setCockpitView,
      setBriefing: (f) => hud.setBriefingOpen(f),
      enterHangar: (tab = 'hangar', zoomOverride = null) => {
        enterStationHangarImmediate(false);
        hud.setScreenFade(0);
        hud.switchStationTab(tab);
        if (zoomOverride !== null) hangarScene.onWheelZoom(zoomOverride);
      },
      cockpitRig,
      hangarScene,
      combatSystem,
      shieldRig: () => shieldRig,
      getSectorRuntime: () => sectorRuntime,
      engageOverdrive: () => engagePhaseOverdrive(flight, sectorRuntime),
      droneBay,
      scanner,
      starChart,
      callouts,
      flight,
      input,
      campaign,
      rng,
      recordDiscovery: recordExpeditionDiscovery,
      stepSim: (dt) => { customDof = stepSimulation(dt); },
    });
    if (hangarScene.isActive) {
      postfx.render(null, hangarScene.scene, hangarScene.camera, elapsed, null, customDof || hangarScene.updateAndGetDof(0.016, elapsed));
    } else {
      if (cockpitRig.isActive) cockpitRig.forceRefresh(campaign, flight, sectorRuntime, droneBay, camera);
      postfx.render(skyLayer, scene, camera, elapsed, cockpitRig);
    }
    window.__SHOT_READY = true;
  });
} else {
  hud.setBriefingOpen(true);
  syncFlightCursor();
  modelsReady.then(() => {
    const keepPos = flight.position.clone(), keepVel = flight.velocity.clone(), keepYaw = flight.yaw, keepPitch = flight.pitch;
    const regKey = campaign.shipId === 'excavator' ? 'ship_miner' : `ship_${campaign.shipId}`;
    if (MODEL_REGISTRY[regKey]?.source === 'glb') mountPlayableVessel(campaign.shipId, true);
    if (MODEL_REGISTRY.stargate?.source === 'glb' || MODEL_REGISTRY.station_ark?.source === 'glb') {
      loadStarSector(campaign.currentSector);
      flight.position.copy(keepPos);
      flight.velocity.copy(keepVel);
      flight.yaw = keepYaw;
      flight.pitch = keepPitch;
    }
  });
  const animate = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    const hangarDof = stepSimulation(dt);
    if (hangarScene.isActive) {
      postfx.render(null, hangarScene.scene, hangarScene.camera, elapsed, null, hangarDof);
    } else {
      postfx.render(skyLayer, scene, camera, elapsed, cockpitRig);
    }
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}
