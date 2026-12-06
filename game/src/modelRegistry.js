// Pluggable original 3D asset registry & unified socket contract (+Y up, -Z nose, +Z aft nozzles).
import * as THREE from 'three';
import { loadLocalBinaryGlb } from './render/glbLoader.js';

export const MODEL_REGISTRY = {
  ship_swiftwing: { source: 'glb', glbUrl: './assets/models/ship_swiftwing.glb', targetLength: 6.6 },
  ship_astraea: { source: 'glb', glbUrl: './assets/models/ship_astraea.glb', targetLength: 7.4 },
  ship_heliopause: { source: 'glb', glbUrl: './assets/models/ship_heliopause.glb', targetLength: 8.4 },
  ship_miner: { source: 'procedural', glbUrl: './assets/models/ship_miner.glb', targetLength: 7.8 },
  stargate: { source: 'glb', glbUrl: './assets/models/stargate.glb', targetLength: 259.85 },
  station_ark: { source: 'glb', glbUrl: './assets/models/station_ark.glb', targetLength: 410.0 },
  station_hangar: { source: 'procedural', glbUrl: './assets/models/station_hangar.glb', targetLength: 260.0 },
  cockpit_interior: { source: 'glb', glbUrl: './assets/models/cockpit_interior.glb', targetLength: 0 },
  drone_mining: { source: 'procedural', glbUrl: './assets/models/drone_mining.glb', targetLength: 1.85 },
  drone_combat: { source: 'procedural', glbUrl: './assets/models/drone_combat.glb', targetLength: 1.75 },
  drone_repair: { source: 'procedural', glbUrl: './assets/models/drone_repair.glb', targetLength: 1.65 },
  asteroid_ore: { source: 'procedural', glbUrl: './assets/models/asteroid_ore.glb', targetLength: 28.0 },
  enemy_raider: { source: 'procedural', glbUrl: './assets/models/enemy_raider.glb', targetLength: 6.8 },
  relay_satellite: { source: 'procedural', glbUrl: './assets/models/relay_satellite.glb', targetLength: 18.0 },
};

const loadedTemplates = new Map();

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
export function extractVesselSocketsFromHierarchy(glbClone, specLength = 7.4, vesselRoot = null) {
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

export function getRegisteredGlbClone(registryKey) {
  const tpl = loadedTemplates.get(registryKey);
  return tpl ? tpl.clone(true) : null;
}

// Preloads ONLY entries explicitly switched to source === 'glb'; scales strictly along Z hull length!
export const modelsReady = (async () => {
  const tasks = [];
  for (const [key, cfg] of Object.entries(MODEL_REGISTRY)) {
    if (cfg.source !== 'glb') continue;
    tasks.push(
      loadLocalBinaryGlb(cfg.glbUrl)
        .then((sceneGroup) => {
          sceneGroup.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(sceneGroup);
          const sz = box.getSize(new THREE.Vector3());
          const hullZLength = key.startsWith('ship_') ? Math.max(sz.z, 0.001) : Math.max(sz.x, sz.y, sz.z, 0.001);
          if (cfg.targetLength) {
            sceneGroup.scale.setScalar(cfg.targetLength / hullZLength);
            sceneGroup.updateMatrixWorld(true);
          }
          loadedTemplates.set(key, sceneGroup);
        })
        .catch(() => {
          cfg.source = 'procedural';
        })
    );
  }
  if (tasks.length > 0) await Promise.all(tasks);
  return true;
})();
