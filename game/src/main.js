// Main 3D WebGL orchestrator — orders core space-exploration modules first for dossier-view outline coverage.

import * as THREE from 'three';
import { GAME_CONFIG, PLAYABLE_SHIPS } from './config.js';
import { createSeededRng } from './rng.js';
import {
  createExpeditionCampaignState,
  recordExpeditionDiscovery,
  switchPlayableShipAtStation,
  purchaseStationUpgrade,
  bankUnbankedSurveyDataAtArk,
  penalizeUnbankedDataOnRescue,
} from './discoveries.js';
import { createHolographicPulseScanner } from './scanner.js';
import { createFlightState, engagePhaseOverdrive, stepNewtonianFlightDynamics, syncShipTransformAndCamera } from './physics.js';
import {
  MODEL_REGISTRY,
  ensureModelLoaded,
  loadTier1HangarModels,
  streamTier2ModelsIdle,
  loadAllModelsForShotMode,
} from './modelRegistry.js';
import { parseBinaryGlbBuffer } from './render/glbLoader.js';
import { createFreeExplorationController, generateUnchartedFrontierSector } from './gameplay/freeExploration.js';
import { evaluateRidgedGlacierTerrain, createPlanetaryLandingController } from './gameplay/planetaryLanding.js';
import { createSciFiAudioEngine } from './audio.js';
import { buildAstralConduitStargate, createWarpJumpTunnel } from './stargate.js';
import { createTacticalStarChartController } from './sectorMap.js';
import { generateStarSectorLayout } from './sectorGen.js';
import { createTacticalCompassRig } from './render/tacticalCompass.js';
import { createStationHangarScene } from './render/hangarScene.js';
import { buildDeepNebulaAndStars } from './render/nebulaSky.js';
import { createRealisticPlanetAssembly } from './render/planetShader.js';
import { createDualPassSkyLayer } from './render/skyLayer.js';
import { createHdrPostPipeline } from './render/postfx.js';
import { createBridgeCockpitRig } from './render/cockpit.js';
import { createPlayableShipAssembly, setShipNebulaRimColor } from './shipMesh.js';
import { buildMeridianArkStation, buildOrbitalRelaySatellite, buildPrecursorMegastructure } from './structures.js';
import { buildCelestialBodyMesh, buildResourceNodeMesh, buildHazardFieldMesh, buildAsteroidBeltCluster } from './celestialBodies.js';
import { createHoneycombShieldRig, createCombatAndMiningSystem } from './combatMining.js';
import { createAutonomousDroneBay } from './drones.js';
import { createThrusterPlumeRig, createOverdriveStarStreakSystem, createRcsAttitudePuffSystem, createFloatingCalloutManager } from './vfx.js';
import { createExpeditionHudController } from './hud.js';
import { parseShotQueryParams, applyDeterministicShotStaging } from './shots.js';

export function initializeSpaceExpeditionEngine() {
const { shot, seed, isShotMode } = parseShotQueryParams();
const rng = createSeededRng(seed);
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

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
let cockpitRig = null;
function getCockpitRig() {
  if (!cockpitRig) cockpitRig = createBridgeCockpitRig(renderer);
  return cockpitRig;
}
const hangarScene = createStationHangarScene(renderer);
const tacticalCompass = createTacticalCompassRig(scene);
const starStreaks = createOverdriveStarStreakSystem(scene, seed);

// Start in ESV SWIFTWING scout interceptor with starter drones & 160 CR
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
let sectorBuildToken = 0;
let sectorWarmupPromise = null;
let gpuWarmupPromise = null;
let spaceGpuWarmed = false;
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

function shipIdToRegistryKey(shipId) {
  return shipId === 'excavator' ? 'ship_miner' : `ship_${shipId}`;
}

async function ensureSpaceCoreAssetsReady(shipId = campaign.shipId) {
  await Promise.all([
    ensureModelLoaded(shipIdToRegistryKey(shipId)),
    ensureModelLoaded('station_ark'),
    ensureModelLoaded('stargate'),
    ensureModelLoaded('asteroid_ore'),
    ensureModelLoaded('enemy_raider'),
    ensureModelLoaded('relay_satellite'),
    ensureModelLoaded('drone_mining'),
    ensureModelLoaded('drone_combat'),
    ensureModelLoaded('drone_repair'),
  ]);
}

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
  spaceGpuWarmed = false;
  if (hangarScene.isActive) {
    hangarScene.syncShipModel(campaign.shipSpec);
    if (!isShotMode && sectorRuntime) warmupSpaceGpuSliced();
  }
}

function loadStarSector(sectorIndex, customSpawn = null) {
  sectorBuildToken++;
  sectorWarmupPromise = null;
  spaceGpuWarmed = false;
  if (sectorGroup) scene.remove(sectorGroup);
  scanner.clearSectorHighlights();
  droneBay.clearSectorTransient();
  callouts.clear();
  campaign.currentSector = sectorIndex;
  if (sectorIndex >= 3) {
    campaign.nextFrontierIndex = Math.max(campaign.nextFrontierIndex || 3, sectorIndex + 1);
  }

  const layout = sectorIndex >= 3
    ? generateUnchartedFrontierSector(sectorIndex, seed, campaign)
    : generateStarSectorLayout(sectorIndex, seed, campaign);
  sectorGroup = new THREE.Group();
  scene.add(sectorGroup);

  skyLayer.loadSectorSky(sectorIndex, layout.meta.skyThemeIndex ?? null);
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

// Frame-sliced Sector I pre-warmup while player is inside 60 FPS Station Hangar (eliminates >50ms main-thread blocks!)
async function buildInitialSectorSliced(sectorIndex = 0) {
  const myToken = ++sectorBuildToken;
  const layout = generateStarSectorLayout(sectorIndex, seed, campaign);

  await nextFrame();
  if (myToken !== sectorBuildToken || sectorRuntime) return;
  skyLayer.loadSectorSky(sectorIndex, layout.meta.skyThemeIndex ?? null);
  setShipNebulaRimColor(skyLayer.rimColor);
  scene.fog = new THREE.FogExp2(layout.meta.fogColor, 0.000085);

  const grp = new THREE.Group();
  const planets = [];
  for (const pData of layout.planets) {
    await nextFrame();
    if (myToken !== sectorBuildToken || sectorRuntime) return;
    const pMesh = buildCelestialBodyMesh(pData, seed, skyLayer.sunDir);
    grp.add(pMesh.root);
    planets.push(pMesh);
  }

  const spawnList = (arr, fn) => arr.map((item) => {
    const b = fn(item, seed, skyLayer.sunDir);
    grp.add(b.root);
    return b;
  });

  await nextFrame();
  if (myToken !== sectorBuildToken || sectorRuntime) return;
  const station = layout.station ? buildMeridianArkStation(layout.station) : null;
  if (station) grp.add(station.root);
  const hazards = spawnList(layout.hazards, buildHazardFieldMesh);
  const satellites = spawnList(layout.satellites, buildOrbitalRelaySatellite);

  await nextFrame();
  if (myToken !== sectorBuildToken || sectorRuntime) return;
  const megastructures = spawnList(layout.megastructures, buildPrecursorMegastructure);
  const stargates = spawnList(layout.stargates, buildAstralConduitStargate);

  await nextFrame();
  if (myToken !== sectorBuildToken || sectorRuntime) return;
  const resourceNodes = spawnList(layout.resourceNodes, buildResourceNodeMesh);
  const asteroidBelts = spawnList(layout.asteroidBelts || [], buildAsteroidBeltCluster);

  await nextFrame();
  if (myToken !== sectorBuildToken || sectorRuntime) return;
  if (sectorGroup) scene.remove(sectorGroup);
  sectorGroup = grp;
  scene.add(sectorGroup);
  campaign.currentSector = sectorIndex;

  sectorRuntime = {
    layout,
    station,
    planets,
    hazards,
    satellites,
    megastructures,
    stargates,
    resourceNodes,
    asteroidBelts,
  };
  combatSystem.rebuildForSector(sectorRuntime);

  const sp = layout.spawnPos;
  flight.position.set(sp[0], sp[1], sp[2]);
  flight.velocity.set(0, 0, 0);
  flight.yaw = layout.spawnYaw;
  flight.pitch = 0;
  if (plumeRig) plumeRig.resetTrails();
}

function ensureSectorPrebuiltSliced(sectorIndex = 0) {
  if (sectorRuntime) return Promise.resolve(true);
  if (sectorWarmupPromise) return sectorWarmupPromise;
  sectorWarmupPromise = buildInitialSectorSliced(sectorIndex).finally(() => {
    sectorWarmupPromise = null;
  });
  return sectorWarmupPromise;
}

function warmupSpaceGpuSliced() {
  if (isShotMode || spaceGpuWarmed) return Promise.resolve();
  if (gpuWarmupPromise) return gpuWarmupPromise;
  gpuWarmupPromise = (async () => {
    if (!shipAssembly) mountPlayableVessel(campaign.shipId, true);
    const texSet = new Set();
    const collectTextures = (rootObj) => {
      if (!rootObj) return;
      rootObj.traverse((node) => {
        const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
        for (const m of mats) {
          for (const v of Object.values(m)) {
            if (v?.isTexture) texSet.add(v);
          }
          if (m.uniforms) {
            for (const u of Object.values(m.uniforms)) {
              if (u?.value?.isTexture) texSet.add(u.value);
            }
          }
        }
      });
    };
    collectTextures(skyLayer.skyScene);
    collectTextures(scene);

    let uploaded = 0;
    for (const tex of texSet) {
      renderer.initTexture(tex);
      if (++uploaded % 2 === 0) await nextFrame();
    }
    await nextFrame();

    const compileWithTimeout = async (targetScene, targetCam) => {
      if (!targetScene || !targetCam) return;
      if (typeof renderer.compileAsync !== 'function') {
        try { renderer.compile(targetScene, targetCam); } catch {}
        return;
      }
      let tid = null;
      try {
        await Promise.race([
          renderer.compileAsync(targetScene, targetCam),
          new Promise((resolve) => { tid = setTimeout(resolve, 1500); }),
        ]);
      } catch {
        // Fallback gracefully if parallel shader compile extension fails
      } finally {
        if (tid) clearTimeout(tid);
      }
    };
    await compileWithTimeout(skyLayer.skyScene, skyLayer.skyCamera);
    await nextFrame();
    await compileWithTimeout(scene, camera);
    spaceGpuWarmed = true;
  })().finally(() => {
    gpuWarmupPromise = null;
  });
  return gpuWarmupPromise;
}

function enterStationHangarImmediate(withReveal = false, skipAutoBankToast = false) {
  campaign.restoreAllAtStation();
  const banked = bankUnbankedSurveyDataAtArk(campaign, 1.25);
  if (!skipAutoBankToast && !isShotMode && banked.raw > 0) {
    hud.showToast(`ARCHIVED ${banked.raw} TB AT MERIDIAN ARK (+${banked.bonusTB} TB 1.25× SAFE-RETURN BONUS)`);
  }
  flight.velocity.set(0, 0, 0);
  flight.phaseOverdrive = false;
  if (freeExplore?.isObservatoryMode) freeExplore.toggleObservatoryCam(flight, hud, false);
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
  hud.setTopBanner('THRUSTER IGNITION · AIRLOCK CLEARANCE GRANTED');
  audio.playOverdriveIgnite();

  // Pre-build sector & pre-compile space shaders/textures in parallel across the 2.55s airlock launch cutscene
  const readyPromise = (async () => {
    await ensureSpaceCoreAssetsReady(campaign.shipId);
    if (!shipAssembly) mountPlayableVessel(campaign.shipId, true);
    if (!sectorRuntime) await ensureSectorPrebuiltSliced(campaign.currentSector || 0);
    await warmupSpaceGpuSliced();
  })();

  hangarScene.startUndockCutscene(async () => {
    await readyPromise;
    if (!shipAssembly) mountPlayableVessel(campaign.shipId, true);
    if (!sectorRuntime) loadStarSector(campaign.currentSector || 0);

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
    flight.orbitActive = false;
    flight.orbitYaw = 0;
    input.mouseYawDelta = 0;
    input.mousePitchDelta = 0;
    input.lastX = input.lastY = null;
    input.smoothMoveMag = 0;
    syncShipTransformAndCamera(shipAssembly, camera, flight, 0, 1.0);
    if (plumeRig) plumeRig.resetTrails();
    postFadeInTimer = 0.55;
    syncFlightCursor();
  });
}

let freeExplore = null;
let planetaryLanding = null;
const btnChartFreeMode = document.getElementById('btn-chart-freemode');
const btnJumpFrontier = document.getElementById('btn-jump-frontier');
const btnLandSurface = document.getElementById('btn-land-surface');

function syncFreeModeButtons() {
  if (btnChartFreeMode && freeExplore) {
    const isFree = freeExplore.isFreeMode;
    btnChartFreeMode.classList.toggle('free-active', isFree);
    btnChartFreeMode.textContent = isFree
      ? 'FREE EXPLORE: ACTIVE'
      : 'CAMPAIGN ⇄ FREE EXPLORE';
  }
  hud.refreshStationCards(campaign);
}

const hud = createExpeditionHudController({
  onCloseStation: () => triggerStationUndockLaunch(),
  onCloseBriefing: () => { hud.setBriefingOpen(false); syncFlightCursor(); },
  onFittingModeChange: (isFit) => hangarScene.setFittingMode(isFit),
  onLaunchFromSurface: () => planetaryLanding?.exitToOrbit(),
  onToggleFreeMode() {
    freeExplore?.setMode();
    droneBay.configureForShip(campaign.shipSpec, campaign.upgrades, campaign, flight.position);
    syncFreeModeButtons();
  },
  async onJumpUnchartedFromStation() {
    if (!freeExplore.isFreeMode) {
      freeExplore.setMode(true);
      syncFreeModeButtons();
    }
    const targetSec = Math.max(3, campaign.nextFrontierIndex || 3);
    campaign.nextFrontierIndex = targetSec + 1;
    await ensureSpaceCoreAssetsReady(campaign.shipId);
    if (!shipAssembly) mountPlayableVessel(campaign.shipId, true);
    hangarScene.exitHangar();
    hud.setStationModalOpen(false, campaign);
    hud.setTopBanner('');
    hud.setScreenFade(0);
    loadStarSector(targetSec);
    flight.velocity.set(0, 0, -58);
    Object.assign(warpState, { active: true, timer: warpState.duration * 0.54, targetSector: targetSec, switchedMidpoint: true });
    audio.playStargateJump();
    syncFlightCursor();
  },
  async onSelectShip(nextId) {
    if (campaign.shipId === nextId) return;
    await ensureModelLoaded(shipIdToRegistryKey(nextId));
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
  async onBuyShip(shipId) {
    const res = campaign.buyShipInMarket(shipId);
    if (res.ok) {
      await ensureModelLoaded(shipIdToRegistryKey(shipId));
      mountPlayableVessel(shipId, true);
      audio.playDiscoveryChime();
      hud.showToast(`VESSEL ACQUIRED & BOARDED: ${PLAYABLE_SHIPS[shipId].name}`);
      hud.switchStationTab('hangar');
      revealHoldSpaceSec = 0;
      hud.setStationCutsceneUiHidden(true);
      hud.setCutsceneSkipVisible(true);
      hud.setTopBanner(`${campaign.shipSpec.hullCode} · ${campaign.shipSpec.name} — ${campaign.shipSpec.role}`);
      hangarScene.startShipRevealCutscene(campaign.shipSpec);
    } else {
      hud.showToast('INSUFFICIENT CREDITS (CR) · MINE ORE OR INTERCEPT RAIDERS TO EARN CR');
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
        hud.showToast(`SOLD ${totalT.toFixed(1)}t ORE · +${totalCR} CR CREDITED`);
      }
    } else {
      const r = campaign.sellOreInMarket(oreIdOrAll);
      if (r.soldTons > 0) {
        audio.playCapsuleCollect();
        hud.showToast(`SOLD ${r.soldTons.toFixed(1)}t ORE · +${r.earnedCR} CR CREDITED`);
      }
    }
    hud.refreshStationCards(campaign);
  },
  onBuyDrone(droneType) {
    const r = campaign.buyDroneToWarehouse(droneType);
    if (r.ok) {
      audio.playCapsuleCollect();
      hud.showToast('DRONE ADDED TO WAREHOUSE · OPEN [FITTING] TO EQUIP');
      hud.refreshStationCards(campaign);
    } else {
      hud.showToast('INSUFFICIENT CREDITS (CR)');
    }
  },
  onInstallDrone(uid) {
    const r = campaign.installDroneFromWarehouse(uid);
    if (r.ok) {
      audio.playDroneToggle();
      droneBay.configureForShip(campaign.shipSpec, campaign.upgrades, campaign, flight.position);
      hud.refreshStationCards(campaign);
    } else if (r.reason === 'slots_full') {
      hud.showToast(`HARDPOINT LIMIT REACHED (MAX ${campaign.shipSpec.maxDrones} DRONES)`);
    } else if (r.reason === 'no_bandwidth') {
      hud.showToast(`INSUFFICIENT DRONE BANDWIDTH (MAX ${campaign.shipSpec.droneBandwidth} Mbit/s)`);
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
      hud.showToast('PRECURSOR TECH MODULE INSTALLED');
      hud.refreshStationCards(campaign);
    }
  },
});

freeExplore = createFreeExplorationController({
  campaign,
  notifyToast: (msg, ms) => hud.showToast(msg, ms),
  setTopBanner: (txt) => hud.setTopBanner(txt),
  audio,
  callouts,
});
planetaryLanding = createPlanetaryLandingController({
  renderer,
  campaign,
  audio,
  callouts,
  hud,
  seed,
  buildPlanet: createRealisticPlanetAssembly,
  buildShip: createPlayableShipAssembly,
  onReturnToOrbit(pInfo) {
    postFadeInTimer = 0.36;
    hud.setTopBanner('');
    const wp = pInfo.worldPos || [-650, -36, 155];
    flight.position.set(wp[0], wp[1] + 28, wp[2] + (pInfo.minSafe || 165) + 55);
    flight.yaw = Math.PI;
    flight.pitch = 0.04;
    flight.velocity.set(0, 3.0, 36);
    flight.orbitActive = false;
    flight.orbitYaw = 0;
    input.mouseYawDelta = input.mousePitchDelta = 0;
    if (shipAssembly) syncShipTransformAndCamera(shipAssembly, camera, flight, 0, 1.0);
    if (plumeRig) plumeRig.resetTrails();
    audio.playOverdriveIgnite();
    hud.showToast(`LAUNCHED TO ORBIT · CLEAR OF ${pInfo.name.toUpperCase()}`);
    syncFlightCursor();
  },
});
syncFreeModeButtons();

async function engageSurfaceLanding(planetData) {
  await ensureSpaceCoreAssetsReady(campaign.shipId);
  if (!shipAssembly) mountPlayableVessel(campaign.shipId, true);
  if (!sectorRuntime) loadStarSector(campaign.currentSector || 0);
  if (starChart.isOpen) starChart.toggle(false, campaign.currentSector);
  if (hud.isBriefingOpen) hud.setBriefingOpen(false);
  if (freeExplore.isObservatoryMode) freeExplore.toggleObservatoryCam(flight, hud, false);
  if (flight.cockpitMode) setCockpitView(false);
  flight.phaseOverdrive = false;
  flight.velocity.set(0, 0, 0);
  postFadeInTimer = 0.34;
  audio.playDockingChime();
  planetaryLanding.enterSurface(planetData);
  hud.showToast(`SURFACE DESCENT COMPLETE · DEPLOYED ESV MULE-9 ON ${(planetData?.name || 'VESPER CRYO-RIDGE').toUpperCase()}`);
  syncFlightCursor();
}

btnLandSurface?.addEventListener('click', async () => {
  const secIdx = starChart.inspectedSector;
  if (secIdx !== campaign.currentSector || !sectorRuntime) {
    await ensureSpaceCoreAssetsReady(campaign.shipId);
    if (!shipAssembly) mountPlayableVessel(campaign.shipId, true);
    loadStarSector(secIdx);
  }
  const nonSingPlanets = (sectorRuntime?.planets || []).map((p) => p.data).filter((d) => d.kind !== 'singularity');
  const wpName = campaign.waypointTarget?.name || '';
  const picked = nonSingPlanets.find((d) => d.name === wpName) || nonSingPlanets[nonSingPlanets.length - 1] || null;
  await engageSurfaceLanding(picked);
});

btnChartFreeMode?.addEventListener('click', () => {
  freeExplore.setMode();
  droneBay.configureForShip(campaign.shipSpec, campaign.upgrades, campaign, flight.position);
  syncFreeModeButtons();
  if (starChart.isOpen && sectorRuntime) {
    starChart.renderTacticalStarChart(campaign, flight, sectorRuntime);
  }
});

btnJumpFrontier?.addEventListener('click', async () => {
  if (!freeExplore.isFreeMode) {
    freeExplore.setMode(true);
    syncFreeModeButtons();
  }
  const targetSec = starChart.inspectedSector >= 3 && starChart.inspectedSector !== campaign.currentSector
    ? starChart.inspectedSector
    : Math.max(3, campaign.currentSector >= 3 ? campaign.currentSector + 1 : (campaign.nextFrontierIndex || 3));
  campaign.nextFrontierIndex = Math.max(campaign.nextFrontierIndex || 3, targetSec + 1);
  starChart.toggle(false, campaign.currentSector);
  if (freeExplore.isObservatoryMode) freeExplore.toggleObservatoryCam(flight, hud, false);
  await ensureSpaceCoreAssetsReady(campaign.shipId);
  if (!shipAssembly) mountPlayableVessel(campaign.shipId, true);
  if (!sectorRuntime) loadStarSector(0);
  syncFlightCursor();
  triggerStargateWarp(targetSec);
});

const cursorEl = document.getElementById('flight-cursor');
const input = {
  keys: new Set(),
  mouseYawDelta: 0,
  mousePitchDelta: 0,
  orbitYawDelta: 0,
  orbitPitchDelta: 0,
  ctrlHeld: false,
  holdG: false,
  lmbHeld: false,
  hangarDragging: false,
  obsDragging: false,
  aimX: window.innerWidth * 0.5,
  aimY: window.innerHeight * 0.5,
  lastX: null,
  lastY: null,
  lockWarmupFrames: 0,
  lockAcquiredAt: -999,
  smoothMoveMag: 0,
};

function requestCanvasPointerLock() {
  const el = renderer.domElement;
  if (!el?.requestPointerLock || document.pointerLockElement === el) return;
  input.mouseYawDelta = 0;
  input.mousePitchDelta = 0;
  input.lastX = input.lastY = null;
  input.smoothMoveMag = 0;
  input.lockWarmupFrames = 2;
  input.lockAcquiredAt = performance.now();
  try {
    const p = el.requestPointerLock({ unadjustedMovement: true });
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        try { Promise.resolve(el.requestPointerLock()).catch(() => {}); } catch {}
      });
    }
  } catch {
    try { Promise.resolve(el.requestPointerLock()).catch(() => {}); } catch {}
  }
}

function releasePointerLock() {
  input.mouseYawDelta = 0;
  input.mousePitchDelta = 0;
  input.lmbHeld = false;
  input.lastX = input.lastY = null;
  input.lockWarmupFrames = 0;
  input.smoothMoveMag = 0;
  if (document.pointerLockElement) document.exitPointerLock?.();
}

function syncFlightCursor() {
  if (cursorEl) cursorEl.classList.add('hidden');
  const showDroneCursor = Boolean(
    !isShotMode && input.holdG && !hud.isStationOpen && !hud.isBriefingOpen && !starChart.isOpen && !dockApproach.active && !freeExplore.isObservatoryMode
  );
  hud.setDroneAimCursor(showDroneCursor, input.aimX, input.aimY);
}

function findContextAction() {
  if (!sectorRuntime || dockApproach.active) return null;
  if (sectorRuntime.station && flight.position.distanceTo(sectorRuntime.station.root.position) <= GAME_CONFIG.dockDistance) {
    return { type: 'dock', prompt: '[F] ENGAGE AUTO-DOCKING GUIDANCE · THE MERIDIAN ARK' };
  }
  for (const sat of sectorRuntime.satellites) {
    if (!sat.data.repaired && flight.position.distanceTo(sat.root.position) <= 92) {
      return { type: 'repair_sat', target: sat, prompt: `[F] REPAIR ${sat.data.name.toUpperCase()} (+SURVEY DATA & STARGATE KEY)` };
    }
  }
  for (const gate of sectorRuntime.stargates) {
    if (flight.position.distanceTo(gate.root.position) <= GAME_CONFIG.gateActivateDistance) {
      if (!gate.data.active) {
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
      const destLabel = gate.data.targetSector >= 3
        ? `UNCHARTED FRONTIER S-${gate.data.targetSector + 1}`
        : `SECTOR ${gate.data.targetSector + 1}`;
      return { type: 'jump_gate', target: gate, prompt: `[F] OR FLY THROUGH VORTEX → JUMP TO ${destLabel}` };
    }
  }
  for (const mega of sectorRuntime.megastructures) {
    if (!mega.data.discovered && flight.position.distanceTo(mega.root.position) <= mega.data.radius + 78) {
      return { type: 'survey_mega', target: mega, prompt: `[F] DECODE ${mega.data.name.toUpperCase()} (+ARCHIVE & SPECTRAL CODEX)` };
    }
  }
  const nearLand = planetaryLanding?.findLandablePlanet(flight.position, sectorRuntime, 360);
  if (nearLand) {
    return {
      type: 'land_planet',
      planet: nearLand.data,
      prompt: `[E] LAND ON ${nearLand.data.name.toUpperCase()} — DEPLOY SURFACE ROVER (+280 TB)`,
    };
  }
  const specCand = freeExplore.findSpectralSurveyCandidate(flight.position, sectorRuntime);
  if (specCand) {
    return { type: 'spectral_codex', candidate: specCand, prompt: specCand.prompt };
  }
  for (const rNode of (sectorRuntime.resourceNodes || [])) {
    if (rNode.data.remaining > 0.15 && rNode.data.name?.includes('Ring Plume') && flight.position.distanceTo(rNode.root.position) <= 295) {
      const pName = sectorRuntime.planets[0]?.data?.name?.split(' ')[0]?.toUpperCase() || 'RING';
      return {
        type: 'pulse_plume',
        target: rNode,
        prompt: `[F] PULSE-SCAN ${pName} RING PLUME (+185 TB) · [M] 3D SLINGSHOT NAV-CHART`,
      };
    }
  }
  const outerLand = planetaryLanding?.findLandablePlanet(flight.position, sectorRuntime, 520);
  if (outerLand) {
    return {
      type: 'land_planet',
      planet: outerLand.data,
      prompt: `[E] LAND ON ${outerLand.data.name.toUpperCase()} — DEPLOY SURFACE ROVER (+280 TB)`,
    };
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
  if (freeExplore.isObservatoryMode) freeExplore.toggleObservatoryCam(flight, hud, false);
  setCockpitView(false);
  releasePointerLock();
  audio.playDockingChime();
  hud.setTopBanner('DOCKING GUIDANCE ENGAGED · APPROACHING THE MERIDIAN ARK');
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
    freeExplore.performSpectralSurvey({ kind: 'megastructure', obj: m, data: m.data, pos: m.root.position }, campaign.currentSector);
  } else if (ctxAct.type === 'spectral_codex') {
    const entry = freeExplore.performSpectralSurvey(ctxAct.candidate, campaign.currentSector);
    if (entry && flight.cockpitMode) {
      hud.setCockpitScanAnswer({
        title: entry.name.toUpperCase(),
        gain: '+CODEX TB',
        comp: `${entry.composition.slice(0, 36)} · ${entry.temperature.split(' ')[0]} K`,
        clue: `★ CODEX LOGGED: ${entry.spectralClass.slice(0, 34).toUpperCase()}`,
        palette: campaign.currentSector === 1 ? 'violet' : 'cyan',
      });
    }
  } else if (ctxAct.type === 'pulse_plume') {
    const rn = ctxAct.target;
    if (scanner.emitHolographicScanWave(flight.position, campaign.shipSpec)) audio.playScanPulse();
    if (rn.data.remaining > 0.15) {
      rn.data.remaining = Math.max(0, rn.data.remaining - 0.5);
      campaign.surveyDataTB += 185;
      campaign.unbankedDataTB = (campaign.unbankedDataTB || 0) + 185;
      campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + (rn.data.fuelYield || 24));
      callouts.spawn(rn.root.position, '+185 TB · RING PLUME SPECTRUM LOGGED', 'gold');
      audio.playDiscoveryChime();
    }
  }
}

function setCockpitView(flag) {
  if (!cockpitRig && flag === false) {
    flight.cockpitMode = false;
    hud.setCockpitMode(false);
    return false;
  }
  const rig = getCockpitRig();
  const next = rig.setActive(flag);
  flight.cockpitMode = next;
  hud.setCockpitMode(next);
  if (next && sectorRuntime) rig.forceRefresh(campaign, flight, sectorRuntime, droneBay, camera);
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

  if (ev.code === 'KeyH' && !ev.repeat) {
    if (starChart.isOpen) starChart.toggle(false, campaign.currentSector);
    if (hud.setBriefingOpen(true)) releasePointerLock();
    syncFlightCursor();
    return;
  }

  if (ev.code === 'KeyG' && !ev.repeat && !hangarScene.isActive && !starChart.isOpen && !hud.isBriefingOpen && !freeExplore.isObservatoryMode) {
    input.holdG = true;
    input.lmbHeld = false;
    input.aimX = window.innerWidth * 0.5;
    input.aimY = window.innerHeight * 0.5;
    syncFlightCursor();
    return;
  }

  if (ev.code === 'ControlLeft' || ev.code === 'ControlRight') {
    input.ctrlHeld = true;
    if (!freeExplore.isObservatoryMode) flight.orbitActive = false;
    releasePointerLock();
    syncFlightCursor();
    return;
  }

  if (hangarScene.isActive) {
    if (ev.code === 'Escape' && hangarScene.mode === 'idle') triggerStationUndockLaunch();
    else if (ev.code === 'KeyF' && !ev.repeat && hangarScene.mode === 'idle') triggerStationUndockLaunch();
    return;
  }

  if (planetaryLanding?.isActive) {
    if (ev.code === 'KeyT' && !ev.repeat) {
      releasePointerLock();
      planetaryLanding.exitToOrbit();
    } else if ((ev.code === 'KeyF' || ev.code === 'Space') && !ev.repeat) {
      ev.preventDefault();
      planetaryLanding.triggerSeismicScan();
    } else if (ev.code === 'Escape') {
      releasePointerLock();
    }
    return;
  }

  if (ev.code === 'KeyE' && !ev.repeat && !dockApproach.active) {
    if (starChart.isOpen) {
      btnLandSurface?.click();
      return;
    }
    const cand = planetaryLanding?.findLandablePlanet(flight.position, sectorRuntime, 520);
    if (cand) {
      engageSurfaceLanding(cand.data);
      return;
    }
  }

  if (ev.code === 'KeyP' && !ev.repeat && !starChart.isOpen && !dockApproach.active) {
    if (flight.cockpitMode) setCockpitView(false);
    releasePointerLock();
    freeExplore.toggleObservatoryCam(flight, hud);
    syncFlightCursor();
  } else if (ev.code === 'KeyM' && !ev.repeat && !dockApproach.active) {
    if (hud.isBriefingOpen) hud.setBriefingOpen(false);
    if (freeExplore.isObservatoryMode) freeExplore.toggleObservatoryCam(flight, hud, false);
    syncFreeModeButtons();
    if (starChart.toggle(undefined, campaign.currentSector)) releasePointerLock();
    syncFlightCursor();
  } else if (ev.code === 'Escape') {
    if (freeExplore.isObservatoryMode) freeExplore.toggleObservatoryCam(flight, hud, false);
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
    if (!starChart.isOpen && !dockApproach.active) {
      if (freeExplore.isObservatoryMode) freeExplore.toggleObservatoryCam(flight, hud, false);
      ensureModelLoaded('cockpit_interior').then(() => setCockpitView());
    }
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
  input.obsDragging = false;
  if (!freeExplore.isObservatoryMode) flight.orbitActive = false;
  releasePointerLock();
  syncFlightCursor();
});

document.addEventListener('pointerlockchange', () => {
  input.mouseYawDelta = 0;
  input.mousePitchDelta = 0;
  input.lastX = null;
  input.lastY = null;
  input.smoothMoveMag = 0;
  if (document.pointerLockElement === renderer.domElement) {
    input.lockWarmupFrames = 2;
    input.lockAcquiredAt = performance.now();
  } else {
    input.lockWarmupFrames = 0;
  }
  syncFlightCursor();
});
window.addEventListener('contextmenu', (ev) => ev.preventDefault());
window.addEventListener('dragstart', (ev) => ev.preventDefault());

renderer.domElement.addEventListener('mousedown', (ev) => {
  if (ev.button === 0 || ev.button === 2) ev.preventDefault();
  audio.unlockOnGesture();
  if (isShotMode || hud.isBriefingOpen || starChart.isOpen || dockApproach.active) return;

  // Inside 3D Station Hangar: drag viewport to orbit levitating ship!
  if (hangarScene.isActive) {
    input.hangarDragging = true;
    input.lastX = ev.clientX;
    input.lastY = ev.clientY;
    return;
  }

  // [P] Observatory Free-Cam: drag LMB or RMB to smoothly orbit 360° around ship & cosmic vistas
  if (freeExplore.isObservatoryMode) {
    input.obsDragging = true;
    flight.orbitActive = true;
    input.lastX = ev.clientX;
    input.lastY = ev.clientY;
    return;
  }

  if (ev.ctrlKey || input.ctrlHeld) return;

  if (ev.button === 0) {
    if (planetaryLanding?.isActive) {
      input.lmbHeld = true;
      if (document.pointerLockElement !== renderer.domElement) {
        requestCanvasPointerLock();
        syncFlightCursor();
      }
      return;
    }

    if (input.holdG) {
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
      requestCanvasPointerLock();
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
  if (ev.button === 2 && !freeExplore.isObservatoryMode) {
    flight.orbitActive = false;
  }
  input.hangarDragging = false;
  input.obsDragging = false;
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

  if (freeExplore.isObservatoryMode) {
    if (input.obsDragging && input.lastX !== null) {
      const dx = THREE.MathUtils.clamp(ev.clientX - input.lastX, -70, 70);
      const dy = THREE.MathUtils.clamp(ev.clientY - input.lastY, -70, 70);
      flight.orbitYaw -= dx * 0.0068;
      flight.orbitPitch = THREE.MathUtils.clamp(flight.orbitPitch + dy * 0.0058, -0.78, 1.05);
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
  let dx = 0;
  let dy = 0;
  if (locked) {
    const withinGraceWindow = (performance.now() - input.lockAcquiredAt) < 75;
    const inWarmupFrames = input.lockWarmupFrames > 0;
    if (inWarmupFrames) input.lockWarmupFrames--;
    if (withinGraceWindow || inWarmupFrames) {
      input.lastX = ev.clientX;
      input.lastY = ev.clientY;
      return;
    }
    const rawDx = Number.isFinite(ev.movementX) ? ev.movementX : 0;
    const rawDy = Number.isFinite(ev.movementY) ? ev.movementY : 0;
    const moveMag = Math.hypot(rawDx, rawDy);
    const prevSmooth = input.smoothMoveMag || 0;
    if (Math.abs(rawDx) > 130 || Math.abs(rawDy) > 130 || (moveMag > 95 && moveMag > prevSmooth * 3.5 + 52)) {
      return;
    }
    input.smoothMoveMag = prevSmooth * 0.72 + moveMag * 0.28;
    dx = THREE.MathUtils.clamp(rawDx, -70, 70);
    dy = THREE.MathUtils.clamp(rawDy, -70, 70);
  } else {
    const rawDx = input.lastX === null ? 0 : ev.clientX - input.lastX;
    const rawDy = input.lastY === null ? 0 : ev.clientY - input.lastY;
    input.lastX = ev.clientX;
    input.lastY = ev.clientY;
    if (Math.abs(rawDx) > 160 || Math.abs(rawDy) > 160) return;
    dx = THREE.MathUtils.clamp(rawDx, -70, 70);
    dy = THREE.MathUtils.clamp(rawDy, -70, 70);
  }

  if (planetaryLanding?.isActive) {
    if (locked || flight.orbitActive) planetaryLanding.onMouseLook(dx, dy);
    return;
  }

  if (input.holdG) {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    input.aimX = locked ? THREE.MathUtils.clamp(input.aimX + dx, 12, w - 12) : ev.clientX;
    input.aimY = locked ? THREE.MathUtils.clamp(input.aimY + dy, 12, h - 12) : ev.clientY;
    syncFlightCursor();
    return;
  }

  if (flight.orbitActive) {
    input.orbitYawDelta = THREE.MathUtils.clamp((input.orbitYawDelta || 0) - dx * 0.0032, -0.085, 0.085);
    input.orbitPitchDelta = THREE.MathUtils.clamp((input.orbitPitchDelta || 0) + dy * 0.0028, -0.07, 0.07);
    return;
  }

  if (locked) {
    input.mouseYawDelta = THREE.MathUtils.clamp(input.mouseYawDelta - dx * 0.0024, -0.09, 0.09);
    input.mousePitchDelta = THREE.MathUtils.clamp(input.mousePitchDelta - dy * 0.0022, -0.075, 0.075);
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
  if (planetaryLanding?.isActive) {
    ev.preventDefault();
    planetaryLanding.onWheelZoom(ev.deltaY);
    return;
  }
  const maxZ = freeExplore.isObservatoryMode ? 3.1 : 2.55;
  flight.zoomTarget = THREE.MathUtils.clamp((flight.zoomTarget ?? 1.0) + Math.sign(ev.deltaY) * 0.14, 0.44, maxZ);
}, { passive: false });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  hangarScene.setSize(window.innerWidth, window.innerHeight);
  planetaryLanding?.setSize(window.innerWidth, window.innerHeight);
  renderer.setSize(window.innerWidth, window.innerHeight);
  postfx.setSize(window.innerWidth, window.innerHeight);
});

let elapsed = 0, lastNow = performance.now();

function stepSimulation(dt) {
  elapsed += dt;
  campaign.elapsedSeconds += dt;
  campaign.cycle = 1.0 + campaign.elapsedSeconds / GAME_CONFIG.cycleSeconds;
  freeExplore.stepAutonomy(dt);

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

  // --- Mode A2: Independent 3D Planetary Surface Expedition ---
  if (planetaryLanding?.isActive) {
    if (!isShotMode) {
      campaign.expeditionWindowSec = Math.max(0, (campaign.expeditionWindowSec ?? 900) - dt);
    }
    planetaryLanding.update(dt, elapsed, input, Boolean(isShotMode));
    callouts.update(planetaryLanding.camera, dt);
    audio.updateEngineHum(Math.abs(planetaryLanding.roverState.speed) > 1 ? 0.55 : 0.08, Math.abs(planetaryLanding.roverState.speed) * 2.2, 1.0);
    return null;
  }

  if (!sectorRuntime || !shipAssembly) return null;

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
      if (warpState.targetSector === 0) {
        const b = bankUnbankedSurveyDataAtArk(campaign, 1.25);
        if (!isShotMode && b.raw > 0) hud.showToast(`RETURN CONDUIT ARCHIVED ${b.raw} TB (+${b.bonusTB} TB 1.25× BONUS)`);
      }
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

    if (!isShotMode) {
      campaign.expeditionWindowSec = Math.max(0, (campaign.expeditionWindowSec ?? 900) - dt);
      if (!campaign.freeExplorationMode && (campaign.fuel <= 0.05 || campaign.expeditionWindowSec <= 0)) {
        campaign.fuelExhaustedGrace = (campaign.fuelExhaustedGrace || 0) + dt;
        if (campaign.fuelExhaustedGrace >= 4.0) flight.hullBreached = true;
      } else {
        campaign.fuelExhaustedGrace = 0;
      }
    }

    if (flight.hullBreached) {
      flight.hullBreached = false;
      audio.playExplosion();
      const pen = penalizeUnbankedDataOnRescue(campaign);
      campaign.creditsCR = Math.max(0, Math.round((campaign.creditsCR || 0) - 40));
      if (campaign.currentSector !== 0) loadStarSector(0);
      enterStationHangarImmediate(false, true);
      hud.showToast(
        pen.lostTB > 0
          ? `EMERGENCY TUG RESCUE · LOST ${pen.lostTB} TB (50% UNBANKED DATA) · RETURNED TO ARK`
          : 'HULL / FUEL CRITICAL · EMERGENCY TUG RETURNED VESSEL TO MERIDIAN ARK HANGAR',
        4000
      );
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
  if (cockpitRig) cockpitRig.update(camera, skyLayer.sunDir, campaign, flight, sectorRuntime, droneBay, dt);
  plumeRig.wakeLines.visible = !flight.cockpitMode;
  plumeRig.update(flight, dt, elapsed, camera);
  rcsRig.update(flight, elapsed);
  warpTunnel.update(camera, warpProg, elapsed);
  callouts.update(camera, dt);
  audio.updateEngineHum(flight.throttle, flight.speed, flight.slingshotMultiplier);

  const ctxAct = findContextAction();
  let nearestText = scanner.isScanning
    ? `3D PULSE SCAN EXPANDING (${Math.round(scanner.currentRadius)}m)`
    : (campaign.shipId === 'excavator' ? 'HOLD LMB: MINING BEAM · [G]+LMB DRONE' : 'LMB: LASER/MINE · [F] PULSE SCAN · [P] FREE-CAM');
  if (flight.slingshotBodyName) nearestText = `GRAVITY SLINGSHOT: ${flight.slingshotBodyName.toUpperCase()}`;
  else if (campaign.waypointTarget && campaign.waypointTarget.sectorIndex === campaign.currentSector) {
    const wpPos = campaign.waypointTarget.position;
    nearestText = `NAV BEACON: ${campaign.waypointTarget.name.toUpperCase()} (${Math.round(Math.hypot(flight.position.x - wpPos[0], flight.position.z - wpPos[2]))}m)`;
  }

  if (starChart.isOpen) {
    starChart.renderTacticalStarChart(campaign, flight, sectorRuntime);
  } else if (!freeExplore.isObservatoryMode) {
    hud.updateExpeditionHud(campaign, flight, sectorRuntime, droneBay, ctxAct?.prompt || '', nearestText, combatSystem);
    hud.renderScanLockReticles(scanner.activeLocks, flight.position, camera);
  }
  return null;
}

async function warmupSpaceSystemsIdle() {
  if (isShotMode) return;
  await nextFrame();
  if (!shipAssembly) mountPlayableVessel(campaign.shipId, true);

  // Stream remaining 12 .glb models one per animation frame (space scene assets prioritized first!)
  await streamTier2ModelsIdle();

  // Slice Sector I construction & async GPU texture/shader warmup across idle hangar frames
  if (!sectorRuntime) {
    await ensureSectorPrebuiltSliced(0);
  }
  await warmupSpaceGpuSliced();

  await nextFrame();
  getCockpitRig();
}

async function bootInteractiveExperience() {
  const bootSplashEl = document.getElementById('boot-splash');
  const bootBarEl = document.getElementById('boot-bar-fill');
  const bootStageEl = document.getElementById('boot-stage-text');
  const setBootUi = (pct, msg) => {
    if (bootBarEl) bootBarEl.style.width = `${Math.round(pct)}%`;
    if (bootStageEl && msg) bootStageEl.textContent = msg;
  };

  setBootUi(26, 'STREAMING TIER-1 HANGAR & VESSEL PBR...');
  await nextFrame();

  await loadTier1HangarModels(campaign.shipId, (frac) => {
    setBootUi(26 + frac * 68, 'MOUNTING 184m LEVITATION BAY & HULL SOCKETS...');
  });

  setBootUi(100, 'MERIDIAN ARK HANGAR ONLINE');
  enterStationHangarImmediate(false);
  postFadeInTimer = 0;
  hud.setScreenFade(0);

  // Render first live 3D Hangar frame immediately and lift boot curtain!
  const firstDof = hangarScene.updateAndGetDof(0.016, 0);
  postfx.render(null, hangarScene.scene, hangarScene.camera, 0, null, firstDof);

  window.__FIRST_INTERACTIVE_MS = Math.round(performance.now());
  window.__SPACE_TELEMETRY = {
    flight,
    camera,
    input,
    getHangarActive: () => hangarScene.isActive,
    getHangarMode: () => hangarScene.mode,
    getSectorRuntime: () => sectorRuntime,
  };
  if (bootSplashEl) {
    bootSplashEl.classList.add('fade-out');
    setTimeout(() => bootSplashEl.remove(), 340);
  }

  lastNow = performance.now();
  const animate = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    const hangarDof = stepSimulation(dt);
    if (hangarScene.isActive) {
      postfx.render(null, hangarScene.scene, hangarScene.camera, elapsed, null, hangarDof);
    } else if (planetaryLanding?.isActive) {
      postfx.render(null, planetaryLanding.scene, planetaryLanding.camera, elapsed);
    } else {
      postfx.render(skyLayer, scene, camera, elapsed, cockpitRig);
    }
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);

  warmupSpaceSystemsIdle();
}

// Deterministic ?shot= mode waits for all 14 .glb models before staging & rendering
if (isShotMode) {
  loadAllModelsForShotMode().then(() => {
    getCockpitRig();
    mountPlayableVessel('swiftwing');
    loadStarSector(0);
    syncShipTransformAndCamera(shipAssembly, camera, flight, 0, 1.0);
    skyLayer.syncAndStep(camera, sectorRuntime, 0.016, 0);

    let customDof = null;
    applyDeterministicShotStaging(shot, {
      loadSector: loadStarSector,
      selectShip: (id) => mountPlayableVessel(id, true),
      setCockpit: setCockpitView,
      setBriefing: (f) => hud.setBriefingOpen(f),
      enterHangar: (tab = 'hangar', zoomOverride = null) => {
        enterStationHangarImmediate(false);
        postFadeInTimer = 0;
        hud.setScreenFade(0);
        hud.switchStationTab(tab);
        if (zoomOverride !== null) hangarScene.onWheelZoom(zoomOverride);
      },
      planetaryLanding,
      freeExplore,
      syncFreeModeButtons,
      hud,
      cockpitRig: getCockpitRig(),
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
    } else if (planetaryLanding?.isActive) {
      postfx.render(null, planetaryLanding.scene, planetaryLanding.camera, elapsed);
    } else {
      if (cockpitRig?.isActive) cockpitRig.forceRefresh(campaign, flight, sectorRuntime, droneBay, camera);
      postfx.render(skyLayer, scene, camera, elapsed, cockpitRig);
    }
    window.__SHOT_READY = true;
  });
} else {
  bootInteractiveExperience();
}
}

initializeSpaceExpeditionEngine();
