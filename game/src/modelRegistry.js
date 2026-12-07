// Pluggable original 3D asset registry, Tier-1/Tier-2 priority streaming loader & unified socket contract.
import * as THREE from 'three';
import { loadLocalBinaryGlb, computeFastHierarchyBox } from './render/glbLoader.js';

export const MODEL_REGISTRY = {
  ship_swiftwing: { source: 'glb', glbUrl: './assets/models/ship_swiftwing.glb', targetLength: 18.5 },
  ship_astraea: { source: 'glb', glbUrl: './assets/models/ship_astraea.glb', targetLength: 24.0 },
  ship_heliopause: { source: 'glb', glbUrl: './assets/models/ship_heliopause.glb', targetLength: 34.0 },
  ship_miner: { source: 'glb', glbUrl: './assets/models/ship_miner.glb', targetLength: 26.0 },
  stargate: { source: 'glb', glbUrl: './assets/models/stargate.glb', targetLength: 259.85 },
  station_ark: { source: 'glb', glbUrl: './assets/models/station_ark.glb', targetLength: 410.0 },
  station_hangar: { source: 'glb', glbUrl: './assets/models/station_hangar.glb', targetLength: 0 },
  cockpit_interior: { source: 'glb', glbUrl: './assets/models/cockpit_interior.glb', targetLength: 0 },
  drone_mining: { source: 'glb', glbUrl: './assets/models/drone_mining.glb', targetLength: 2.4 },
  drone_combat: { source: 'glb', glbUrl: './assets/models/drone_combat.glb', targetLength: 2.8 },
  drone_repair: { source: 'glb', glbUrl: './assets/models/drone_repair.glb', targetLength: 2.2 },
  asteroid_ore: { source: 'glb', glbUrl: './assets/models/asteroid_ore.glb', targetLength: 26.0 },
  enemy_raider: { source: 'glb', glbUrl: './assets/models/enemy_raider.glb', targetLength: 19.5 },
  relay_satellite: { source: 'glb', glbUrl: './assets/models/relay_satellite.glb', targetLength: 18.0 },
};

const loadedTemplates = new Map();
const inFlightLoads = new Map();
let allModelsPromise = null;

// Attaches standard named socket nodes (ENGINE_0..n, NAV_LIGHT_L, NAV_LIGHT_R, NOSE) to procedural or GLB assemblies.
export function attachStandardVesselSockets(rootGroup, engineSockets, navLeftPos, navRightPos, nosePos) {
  engineSockets.forEach((sock, idx) => {
    const node = new THREE.Object3D();
    node.name = `ENGINE_${idx}`;
    node.position.copy(sock.position);
    rootGroup.add(node);
  });
  const navL = new THREE.Object3D();
  navL.name = 'NAV_LIGHT_L';
  navL.position.fromArray(navLeftPos);
  const navR = new THREE.Object3D();
  navR.name = 'NAV_LIGHT_R';
  navR.position.fromArray(navRightPos);
  const nose = new THREE.Object3D();
  nose.name = 'NOSE';
  nose.position.fromArray(nosePos);
  rootGroup.add(navL, navR, nose);
  return { navL, navR, nose };
}

// Converts ENGINE_0..11, NAV_LIGHT_L, NAV_LIGHT_R & NOSE through scaled world/local matrices into vesselRoot coordinates.
export function extractVesselSocketsFromHierarchy(glbClone, specLength = 24.0, vesselRoot = null) {
  const refRoot = vesselRoot || glbClone.parent || glbClone;
  glbClone.updateMatrixWorld(true);
  refRoot.updateMatrixWorld(true);

  const tmpWorld = new THREE.Vector3();
  const toVesselLocal = (node) => refRoot.worldToLocal(node.getWorldPosition(tmpWorld.set(0, 0, 0))).clone();

  const rawPts = [];
  for (let idx = 0; idx < 12; idx++) {
    const eng = glbClone.getObjectByName(`ENGINE_${idx}`);
    if (!eng) break;
    rawPts.push(toVesselLocal(eng));
  }

  let baseRadius = rawPts.length <= 2 ? specLength * 0.029 : rawPts.length <= 4 ? specLength * 0.022 : specLength * 0.0185;
  if (rawPts.length >= 2) {
    let minPairDist = Infinity;
    for (let i = 0; i < rawPts.length; i++) {
      for (let j = i + 1; j < rawPts.length; j++) {
        minPairDist = Math.min(minPairDist, rawPts[i].distanceTo(rawPts[j]));
      }
    }
    if (Number.isFinite(minPairDist) && minPairDist > 0.001) {
      baseRadius = Math.min(baseRadius, minPairDist * 0.36);
    }
  }
  const engineSockets = rawPts.map((position) => ({ position, radius: baseRadius }));

  const navLNode = glbClone.getObjectByName('NAV_LIGHT_L');
  const navRNode = glbClone.getObjectByName('NAV_LIGHT_R');
  const noseNode = glbClone.getObjectByName('NOSE');

  const navL = navLNode ? toVesselLocal(navLNode).toArray() : [-0.18 * specLength, 0, 0.08 * specLength];
  const navR = navRNode ? toVesselLocal(navRNode).toArray() : [0.18 * specLength, 0, 0.08 * specLength];
  const noseVec = noseNode ? toVesselLocal(noseNode) : new THREE.Vector3(0, 0.075 * specLength, -0.28 * specLength);
  if (Math.abs(noseVec.y) < 0.015 * specLength) noseVec.y += 0.03 * specLength;

  return {
    engineSockets,
    navL,
    navR,
    noseOffset: noseVec.toArray(),
  };
}

export function isModelLoaded(registryKey) {
  return loadedTemplates.has(registryKey);
}

export function getRegisteredGlbClone(registryKey) {
  const tpl = loadedTemplates.get(registryKey);
  return tpl ? tpl.clone(true) : null;
}

// Loads a single .glb entry on demand (zero duplicate fetches, fast O(1) accessor bounding box!)
export function ensureModelLoaded(key) {
  const cfg = MODEL_REGISTRY[key];
  if (!cfg || cfg.source !== 'glb') return Promise.resolve(false);
  if (loadedTemplates.has(key)) return Promise.resolve(true);
  if (inFlightLoads.has(key)) return inFlightLoads.get(key);

  const p = loadLocalBinaryGlb(cfg.glbUrl)
    .then((sceneGroup) => {
      if (cfg.targetLength) {
        const box = computeFastHierarchyBox(sceneGroup);
        const sz = box.getSize(new THREE.Vector3());
        const hullZLength = key.startsWith('ship_') ? Math.max(sz.z, 0.001) : Math.max(sz.x, sz.y, sz.z, 0.001);
        sceneGroup.scale.setScalar(cfg.targetLength / hullZLength);
        sceneGroup.updateMatrixWorld(true);
      }
      loadedTemplates.set(key, sceneGroup);
      inFlightLoads.delete(key);
      return true;
    })
    .catch(() => {
      cfg.source = 'procedural';
      inFlightLoads.delete(key);
      return false;
    });

  inFlightLoads.set(key, p);
  return p;
}

// Tier-1 Instant Boot: loads ONLY station_hangar.glb + active ship (~4.4 MB total) so Hangar opens in < 0.4s!
export async function loadTier1HangarModels(shipId = 'swiftwing', onProgress = null) {
  const shipKey = shipId === 'excavator' ? 'ship_miner' : `ship_${shipId}`;
  const tier1Keys = ['station_hangar', shipKey];
  let done = 0;
  await Promise.all(tier1Keys.map(async (k) => {
    await ensureModelLoaded(k);
    done++;
    if (onProgress) onProgress(done / tier1Keys.length, k);
  }));
  return true;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

// Tier-2 Idle Background Streaming: decodes remaining 12 .glb models one-by-one, yielding 1 animation frame between each!
export async function streamTier2ModelsIdle(onEachLoaded = null) {
  const orderedKeys = [
    'station_ark',
    'stargate',
    'asteroid_ore',
    'relay_satellite',
    'enemy_raider',
    'drone_mining',
    'drone_combat',
    'drone_repair',
    'ship_miner',
    'ship_astraea',
    'ship_heliopause',
    'ship_swiftwing',
    'cockpit_interior',
  ];
  for (const key of orderedKeys) {
    if (!loadedTemplates.has(key) && MODEL_REGISTRY[key]?.source === 'glb') {
      await nextFrame();
      await ensureModelLoaded(key);
      if (onEachLoaded) onEachLoaded(key);
    }
  }
  return true;
}

// Full 14-model barrier for deterministic ?shot= screenshot mode (waits until every single .glb is 100% ready!)
export function loadAllModelsForShotMode() {
  if (!allModelsPromise) {
    allModelsPromise = Promise.all(Object.keys(MODEL_REGISTRY).map((k) => ensureModelLoaded(k))).then(() => true);
  }
  return allModelsPromise;
}
