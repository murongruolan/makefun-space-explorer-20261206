// Dual-pass origin sky layer (skyScene + skyCamera) with colossal background vista planets & single-sun lighting.
import * as THREE from 'three';
import { buildDeepNebulaAndStars, getSectorSkyTheme } from './nebulaSky.js';
import { createRealisticPlanetAssembly } from './planetShader.js';

const SECTOR_BACKGROUND_GIANTS = [
  [
    {
      id: 'bg_hyperion_major', kind: 'super_gas', radius: 46000, ringInner: 60500, ringOuter: 108000,
      ringTilt: [0.36, 0.14, -0.24], position: [78000, -22000, -90000],
      oceanColor: '#152736', baseColor: '#3d5c73', bandColor: '#8ba1b0',
      ringColorA: '#506e82', ringColorB: '#afc3d1', atmosphereColor: 0x5c8ead, atmoIntensity: 0.44, spinRate: 0.006,
    },
    {
      id: 'bg_cryo_moonlet', kind: 'icy_moon', radius: 4600, position: [24000, 31000, -128000],
      oceanColor: '#1a2c3d', baseColor: '#536a7d', bandColor: '#9fb3c4', atmosphereColor: 0x6ca8cc, atmoIntensity: 0.38, hasClouds: false, spinRate: 0.012,
    },
  ],
  [
    {
      id: 'bg_abyssal_jovian', kind: 'super_gas', radius: 58500, ringInner: 76500, ringOuter: 136000,
      ringTilt: [0.30, -0.24, 0.28], position: [-68000, 15000, -86000],
      oceanColor: '#161129', baseColor: '#3b2e5c', bandColor: '#8d80ab',
      ringColorA: '#5b4a80', ringColorB: '#afa3cc', atmosphereColor: 0x7c68ad, atmoIntensity: 0.42, spinRate: 0.006,
    },
    {
      id: 'bg_shard_companion', kind: 'crystal_planet', radius: 6400, position: [42000, 25000, -116000],
      oceanColor: '#19132b', baseColor: '#423661', bandColor: '#988bb8', atmosphereColor: 0x7c6fb0, atmoIntensity: 0.40, spinRate: 0.014,
    },
  ],
  [
    {
      id: 'bg_cinder_titan', kind: 'volcanic_world', radius: 48000, position: [-66000, -22000, -84000],
      oceanColor: '#120a08', baseColor: '#331d15', bandColor: '#663c28', atmosphereColor: 0xc9622e, atmoIntensity: 0.52, spinRate: 0.008,
    },
    {
      id: 'bg_ash_companion', kind: 'icy_moon', radius: 5600, position: [44000, -24000, -112000],
      oceanColor: '#1c1512', baseColor: '#4a3a32', bandColor: '#857063', atmosphereColor: 0xb8784b, atmoIntensity: 0.36, hasClouds: false, spinRate: 0.012,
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
