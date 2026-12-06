// Pluggable original 3D asset registry & unified socket contract (+Y up, -Z nose, +Z aft nozzles).
import * as THREE from 'three';
import { loadLocalBinaryGlb } from './render/glbLoader.js';

export const MODEL_REGISTRY = {
  ship_swiftwing: { source: 'procedural', glbUrl: './assets/models/ship_swiftwing.glb', targetLength: 6.6 },
  ship_astraea: { source: 'procedural', glbUrl: './assets/models/ship_astraea.glb', targetLength: 7.4 },
  ship_heliopause: { source: 'procedural', glbUrl: './assets/models/ship_heliopause.glb', targetLength: 8.4 },
  stargate: { source: 'procedural', glbUrl: './assets/models/stargate_conduit.glb', targetLength: 236.0 },
  station_ark: { source: 'procedural', glbUrl: './assets/models/station_meridian_ark.glb', targetLength: 410.0 },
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

export function extractVesselSocketsFromHierarchy(rootGroup, fallbackLength = 7.2) {
  const engineSockets = [];
  let idx = 0;
  while (idx < 12) {
    const eng = rootGroup.getObjectByName(`ENGINE_${idx}`);
    if (!eng) break;
    engineSockets.push({ position: eng.position.clone(), radius: fallbackLength * 0.045 });
    idx++;
  }
  const nose = rootGroup.getObjectByName('NOSE');
  return {
    engineSockets,
    noseOffset: nose ? nose.position.toArray() : [0, fallbackLength * 0.08, -fallbackLength * 0.28],
  };
}

export function getRegisteredGlbClone(registryKey) {
  const tpl = loadedTemplates.get(registryKey);
  return tpl ? tpl.clone(true) : null;
}

// Preloads ONLY entries explicitly switched to source === 'glb'; zero network fetches in default 'procedural' mode!
export const modelsReady = (async () => {
  const tasks = [];
  for (const [key, cfg] of Object.entries(MODEL_REGISTRY)) {
    if (cfg.source !== 'glb') continue;
    tasks.push(
      loadLocalBinaryGlb(cfg.glbUrl)
        .then((sceneGroup) => {
          const box = new THREE.Box3().setFromObject(sceneGroup);
          const sz = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(sz.x, sz.y, sz.z, 0.001);
          if (cfg.targetLength) sceneGroup.scale.setScalar(cfg.targetLength / maxDim);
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
