// Dual-pass origin sky layer (skyScene + skyCamera) with colossal background vista planets & single-sun lighting.
import * as THREE from 'three';
import { buildDeepNebulaAndStars, getSectorSkyTheme } from './nebulaSky.js';
import { createRealisticPlanetAssembly } from './planetShader.js';

const SECTOR_BACKGROUND_GIANTS = [
  [
    {
      id: 'bg_hyperion_major', kind: 'super_gas', radius: 26500, ringInner: 35000, ringOuter: 62500,
      ringTilt: [0.38, 0.08, -0.16], position: [22500, -9500, -96000], phaseLightDir: [-0.895, 0.085, 0.438],
      oceanColor: '#193247', baseColor: '#4c7490', bandColor: '#b7cddb',
      ringColorA: '#5c8aa6', ringColorB: '#d6eaf6', atmosphereColor: 0x5cc4ff, atmoIntensity: 0.90, spinRate: 0.008,
    },
    {
      id: 'bg_cryo_moonlet', kind: 'icy_moon', radius: 4600, position: [16000, 26500, -122000], phaseLightDir: [-0.78, 0.34, 0.52],
      oceanColor: '#1c2f42', baseColor: '#5c748a', bandColor: '#bfd2e3', atmosphereColor: 0x74ccff, atmoIntensity: 0.62, hasClouds: false, spinRate: 0.012,
    },
  ],
  [
    {
      id: 'bg_abyssal_jovian', kind: 'super_gas', radius: 35000, ringInner: 46000, ringOuter: 81000,
      ringTilt: [0.32, 0.30, -0.34], position: [-42000, -13000, -85000], phaseLightDir: [0.79, 0.31, 0.52],
      oceanColor: '#181130', baseColor: '#43306b', bandColor: '#b8a8de',
      ringColorA: '#6b5399', ringColorB: '#d4c4f2', atmosphereColor: 0x9b78ff, atmoIntensity: 0.88, spinRate: 0.008,
    },
    {
      id: 'bg_shard_companion', kind: 'crystal_planet', radius: 6800, position: [38000, 22000, -112000], phaseLightDir: [0.65, 0.40, 0.22],
      oceanColor: '#19132b', baseColor: '#453866', bandColor: '#a89ac9', atmosphereColor: 0x8cb8ff, atmoIntensity: 0.68, spinRate: 0.014,
    },
  ],
  [
    {
      id: 'bg_cinder_titan', kind: 'volcanic_world', radius: 33500, position: [-45000, -14500, -82000], phaseLightDir: [-0.62, 0.38, 0.28],
      oceanColor: '#120a08', baseColor: '#331d15', bandColor: '#663c28', atmosphereColor: 0xff7b38, atmoIntensity: 0.98, spinRate: 0.009,
    },
    {
      id: 'bg_ash_companion', kind: 'icy_moon', radius: 5800, position: [42000, -22000, -108000], phaseLightDir: [-0.60, 0.36, 0.25],
      oceanColor: '#1c1512', baseColor: '#4a3a32', bandColor: '#8c7568', atmosphereColor: 0xffa463, atmoIntensity: 0.55, hasClouds: false, spinRate: 0.012,
    },
  ],
];

export function createDualPassSkyLayer(mainScene, seed = 20261206) {
  const skyScene = new THREE.Scene();
  const skyCamera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 2500, 1200000);

  // High-contrast single stellar key light + ultra-low 0.06 hemisphere ambient + subtle cool nebula rim backlight
  const sunLight = new THREE.DirectionalLight(0xfff1d8, 3.6);
  const hemiLight = new THREE.HemisphereLight(0x1b425c, 0x04060a, 0.06);
  const rimLight = new THREE.DirectionalLight(0x2c688a, 0.14);
  mainScene.add(sunLight, hemiLight, rimLight);

  let skyContent = null;
  let nebulaRig = null;
  let bgPlanets = [];
  const currentSunDir = new THREE.Vector3(-0.66, 0.36, -0.66).normalize();
  const currentRimColor = new THREE.Color(0x2c688a);
  const occluders = [];
  const tmpOccDir = new THREE.Vector3();

  function loadSectorSky(sectorIndex, skyThemeOverride = null) {
    if (skyContent) skyScene.remove(skyContent);
    skyContent = new THREE.Group();
    skyScene.add(skyContent);

    const baseIdx = skyThemeOverride !== null && skyThemeOverride !== undefined
      ? skyThemeOverride
      : (((sectorIndex % 3) + 3) % 3);
    const theme = getSectorSkyTheme(baseIdx);
    nebulaRig = buildDeepNebulaAndStars(baseIdx, seed + Math.max(0, sectorIndex - 2) * 193);
    skyContent.add(nebulaRig.group);

    currentSunDir.copy(nebulaRig.sunDir);
    currentRimColor.setHex(theme.rimColor);

    sunLight.color.set(theme.sunColor);
    sunLight.intensity = theme.sunIntensity;
    // 3/4 grazing stellar key light aligned with upper-left/right sun azimuth so hull/truss/rock facets pop with crisp relief
    const keyDir = new THREE.Vector3(currentSunDir.x * 1.45, currentSunDir.y * 1.35 + 0.14, 0.34).normalize();
    sunLight.position.copy(keyDir).multiplyScalar(4000);

    hemiLight.color.setHex(theme.hemiSky);
    hemiLight.groundColor.setHex(0x04060a);
    hemiLight.intensity = 0.07;

    rimLight.color.setHex(theme.rimColor);
    rimLight.intensity = 0.32;
    rimLight.position.set(-keyDir.x * 2600, -600, 1800);

    bgPlanets = [];
    const specs = SECTOR_BACKGROUND_GIANTS[baseIdx] || SECTOR_BACKGROUND_GIANTS[0];
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const built = createRealisticPlanetAssembly(sp, currentSunDir, seed + sectorIndex * 313 + i * 71);
      built.group.position.fromArray(sp.position);
      skyContent.add(built.group);
      bgPlanets.push({ built, spec: sp });
    }
  }

  return {
    skyScene,
    skyCamera,
    sunLight,
    sunDir: currentSunDir,
    rimColor: currentRimColor,
    loadSectorSky,
    syncAndStep(mainCamera, sectorRuntime, dt, elapsed) {
      skyCamera.quaternion.copy(mainCamera.quaternion);
      if (skyCamera.fov !== mainCamera.fov || skyCamera.aspect !== mainCamera.aspect) {
        skyCamera.fov = mainCamera.fov;
        skyCamera.aspect = mainCamera.aspect;
        skyCamera.updateProjectionMatrix();
      }
      for (let i = 0; i < bgPlanets.length; i++) bgPlanets[i].built.update(dt, elapsed);

      if (nebulaRig) {
        occluders.length = 0;
        for (let i = 0; i < bgPlanets.length; i++) {
          const bp = bgPlanets[i].spec;
          occluders.push({ dir: new THREE.Vector3().fromArray(bp.position), radius: bp.radius });
        }
        if (sectorRuntime) {
          for (const p of sectorRuntime.planets) {
            tmpOccDir.copy(p.root.position).sub(mainCamera.position);
            occluders.push({ dir: tmpOccDir.clone(), radius: p.data.radius });
          }
          if (sectorRuntime.station) {
            tmpOccDir.copy(sectorRuntime.station.root.position).sub(mainCamera.position);
            occluders.push({ dir: tmpOccDir.clone(), radius: 130 });
          }
        }
        nebulaRig.updateFlare(skyCamera, occluders, dt);
      }
    },
  };
}
