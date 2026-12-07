// Independent zero-coupling 3D Planetary Surface Expedition: Ridged Glacier/Basalt terrain, horizon ringed gas giant,
// parked .glb mothership camp, 6-wheeled PBR rover (ESV MULE-9), thermal core-drill laser & seismic scan loop.
import * as THREE from 'three';
import { createSeededRng, fbmNoise2D } from '../rng.js';
import { recordExpeditionDiscovery } from '../discoveries.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from '../modelRegistry.js';

function ridged2D(nx, nz, octaves, seed) {
  let sum = 0, amp = 0.56, freq = 1.0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = fbmNoise2D(nx * freq + i * 3.7, nz * freq - i * 2.9, 2, seed + i * 131);
    let r = 1.0 - Math.abs(n * 2.0 - 1.0);
    r = r * r;
    sum += r * amp;
    norm += amp;
    freq *= 2.12;
    amp *= 0.50;
  }
  return sum / Math.max(1e-4, norm);
}

export function evaluateRidgedGlacierTerrain(wx, wz, seed = 20261206) {
  const macroRidge = ridged2D(wx * 0.0055 + 4.1, wz * 0.0055 - 2.7, 4, seed);
  const mesoCrag = ridged2D(wx * 0.0185 - 1.8, wz * 0.0185 + 3.4, 3, seed + 409);
  const microCrevasse = ridged2D(wx * 0.052 + 2.3, wz * 0.052 - 5.1, 2, seed + 617);
  const dune = fbmNoise2D(wx * 0.026 + 7.5, wz * 0.026 + 2.1, 3, seed + 887) - 0.48;

  // Sculpted glacial valley around (0, -24): crisp undulating snow-basalt ridges near camp, soaring crags on flanks!
  const dx = wx * 1.05, dz = (wz + 24) * 0.88;
  const distBasin = Math.hypot(dx, dz);
  const wallMask = THREE.MathUtils.smoothstep(distBasin, 34, 165);
  const outerPeaks = THREE.MathUtils.smoothstep(distBasin, 118, 410);

  // V-notch glacial saddle around x ~ +34 in -Z horizon so dark jagged crags frame the colossal ringed gas giant!
  const horizonNorth = THREE.MathUtils.smoothstep(-wz, 70, 280);
  const passNotch = 1.0 - 0.68 * Math.exp(-Math.pow((wx - 34) / 88, 2.0)) * horizonNorth;

  const basinUndulation = dune * 4.8 + (mesoCrag - 0.44) * 3.2 * THREE.MathUtils.smoothstep(distBasin, 10, 44) + (microCrevasse - 0.5) * 0.95;
  const mountainH = (macroRidge * 92 + mesoCrag * 38) * wallMask * passNotch + outerPeaks * macroRidge * 64 * passNotch;
  return basinUndulation + mountainH;
}

function createSurfaceEnvTexture(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vP;
      void main(){
        float y = vP.y;
        vec3 sky = mix(vec3(0.42, 0.34, 0.24), vec3(0.10, 0.24, 0.38), smoothstep(-0.05, 0.45, y));
        sky = mix(sky, vec3(0.03, 0.07, 0.14), smoothstep(0.45, 0.95, y));
        vec3 snowBounce = vec3(0.24, 0.38, 0.48);
        vec3 col = y >= 0.0 ? sky : mix(snowBounce, vec3(0.10, 0.16, 0.22), smoothstep(0.0, -0.7, y));
        gl_FragColor = vec4(col * 1.45, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), domeMat));
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  domeMat.dispose();
  return rt.texture;
}

export function createPlanetaryLandingController({
  renderer,
  campaign,
  audio,
  callouts,
  hud,
  seed = 20261206,
  buildPlanet,
  buildShip,
  onReturnToOrbit,
}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030812);
  scene.fog = new THREE.FogExp2(0x071524, 0.00175);
  scene.environment = createSurfaceEnvTexture(renderer);
  scene.environmentIntensity = 0.95;

  const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.35, 6800);

  // Dramatic low-angle grazing alien sunlight + crisp shadow contrast across glacial ridges
  const hemiLight = new THREE.HemisphereLight(0x68a8d8, 0x101924, 0.44);
  const sunDir = new THREE.Vector3(-0.82, 0.24, 0.52).normalize();
  const sunLight = new THREE.DirectionalLight(0xffe2b0, 2.35);
  sunLight.position.copy(sunDir).multiplyScalar(1200);
  const rimLight = new THREE.DirectionalLight(0x42b8f0, 0.72);
  rimLight.position.set(420, 220, -520);
  scene.add(hemiLight, sunLight, rimLight);

  // Fog-exempt Deep Space-Twilight Sky Dome + Crisp Pinpoint Stars + Colossal Ringed Gas Giant!
  const skyGroup = new THREE.Group();
  scene.add(skyGroup);
  const skyDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 zenith = vec3(0.006, 0.016, 0.042);
        vec3 midSky = vec3(0.022, 0.068, 0.132);
        vec3 horizon = vec3(0.11, 0.16, 0.21);
        vec3 warmGlow = vec3(0.42, 0.26, 0.12) * pow(max(0.0, dot(normalize(vDir), normalize(vec3(-0.55, 0.14, -0.82)))), 3.4);
        vec3 col = mix(horizon, midSky, smoothstep(-0.02, 0.18, h));
        col = mix(col, zenith, smoothstep(0.18, 0.68, h)) + warmGlow * smoothstep(0.46, -0.05, h);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  skyGroup.add(new THREE.Mesh(new THREE.SphereGeometry(4600, 32, 20), skyDomeMat));

  // Pinpoint alien sky stars (fog-exempt)
  {
    const sRng = createSeededRng(seed + 5119);
    const sCount = 900;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      const th = sRng.range(0, Math.PI * 2);
      const ph = Math.acos(sRng.range(0.04, 0.99));
      const r = 4200;
      sPos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      sPos[i * 3 + 1] = Math.cos(ph) * r;
      sPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const sMat = new THREE.PointsMaterial({ color: 0xdcf0ff, size: 6.5, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.88 });
    skyGroup.add(new THREE.Points(sGeo, sMat));
  }

  // Colossal Warm-Amber & Champagne-Gold Ringed Gas Giant + Wide Open Rings towering over jagged peaks!
  let skyGiantRig = null;
  if (buildPlanet) {
    skyGiantRig = buildPlanet({
      id: 'surface_vista_saturn',
      kind: 'super_gas',
      radius: 460,
      ringInner: 600,
      ringOuter: 1090,
      ringTilt: [0.84, 0.18, -0.28],
      phaseLightDir: [-0.82, 0.30, 0.49],
      oceanColor: '#16314a',
      baseColor: '#7e603c',
      bandColor: '#f7e2bb',
      ringColorA: '#b48c58',
      ringColorB: '#fff0d4',
      atmosphereColor: 0xffc472,
      atmoIntensity: 0.92,
      spinRate: 0.008,
    }, sunDir, seed + 733);
    skyGiantRig.group.position.set(58, 525, -1820);
    skyGiantRig.group.traverse((obj) => {
      if (obj.material) obj.material.fog = false;
    });
    skyGroup.add(skyGiantRig.group);
  }

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const rover = buildArticulatedRoverAssembly();
  scene.add(rover.root);
  const roverHeadLight = new THREE.PointLight(0x9ceeff, 2.4, 42, 1.3);
  scene.add(roverHeadLight);

  // Dual-core Thermal Core-Drill Laser Beam + Spark Shower + Seismic Scan Pulse Ring
  const beamOuterMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.45, 2.35, 3.2),
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const beamCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.2, 2.45, 1.15),
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
  unitCyl.translate(0, 0.5, 0);
  unitCyl.rotateX(Math.PI / 2);
  const drillBeamOuter = new THREE.Mesh(unitCyl, beamOuterMat);
  const drillBeamCore = new THREE.Mesh(unitCyl, beamCoreMat);
  drillBeamOuter.visible = false;
  drillBeamCore.visible = false;
  scene.add(drillBeamOuter, drillBeamCore);

  const drillImpactLight = new THREE.PointLight(0xffcf68, 0, 26, 1.4);
  scene.add(drillImpactLight);

  // Drill impact golden/cyan spark particles
  const SPARK_COUNT = 44;
  const sparkPos = new Float32Array(SPARK_COUNT * 3);
  const sparkVel = Array.from({ length: SPARK_COUNT }, () => new THREE.Vector3());
  const sparkLife = new Float32Array(SPARK_COUNT);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkPoints = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      color: new THREE.Color(2.8, 1.95, 0.75),
      size: 0.42,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  sparkPoints.visible = false;
  scene.add(sparkPoints);

  // Expanding 3D Seismic Core Scan Ring
  const seismicRing = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1.0, 64),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 2.45, 2.9),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  seismicRing.rotation.x = -Math.PI / 2;
  seismicRing.visible = false;
  scene.add(seismicRing);

  // Ambient Cryo-Snow / Diamond-Dust Wind Particles
  const SNOW_COUNT = 380;
  const snowArr = new Float32Array(SNOW_COUNT * 3);
  const snowRng = createSeededRng(seed + 919);
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowArr[i * 3] = snowRng.range(-75, 75);
    snowArr[i * 3 + 1] = snowRng.range(0.5, 26);
    snowArr[i * 3 + 2] = snowRng.range(-85, 45);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowArr, 3));
  const snowPoints = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({ color: 0xd6f4ff, size: 0.24, transparent: true, opacity: 0.62, depthWrite: false })
  );
  scene.add(snowPoints);

  let active = false;
  let planetSeed = seed;
  let currentPlanetInfo = { id: 'site_vesper_moon', name: 'Vesper Cryo-Ridge', gravityG: '0.38 G', worldPos: [-650, -36, 155], minSafe: 163 };
  let terrainMesh = null;
  let parkedShip = null;
  let orbitingDrone = null;
  let sites = [];
  let geyserJets = [];
  let obeliskRings = [];

  const roverState = {
    x: 2.5,
    y: 0,
    z: -12.0,
    yaw: 0.24,
    speed: 0,
    wheelSpin: 0,
    camYawOffset: 0,
    camPitch: 0.22,
    camDist: 11.8,
    drillActive: false,
    drillTarget: null,
    seismicTimer: 0,
    seismicActive: false,
    samplesCollected: 0,
  };

  const getH = (x, z) => evaluateRidgedGlacierTerrain(x, z, planetSeed);

  function rebuildSurfaceSiteGeometry() {
    while (worldGroup.children.length > 0) worldGroup.remove(worldGroup.children[0]);
    sites = [];
    geyserJets = [];
    obeliskRings = [];

    // 1. High-Detail PlaneGeometry(1100, 1100, 160, 160) Multi-Octave Ridged Glacier & Basalt Terrain
    const tGeo = new THREE.PlaneGeometry(1100, 1100, 160, 160);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vz = pos.getZ(i);
      pos.setY(i, getH(vx, vz));
    }
    tGeo.computeVertexNormals();

    const nrm = tGeo.attributes.normal;
    const cols = new Float32Array(pos.count * 3);
    const cRockDark = new THREE.Color('#101924');
    const cRockSlate = new THREE.Color('#253649');
    const cGlacierBlue = new THREE.Color('#447ea6');
    const cSnowBright = new THREE.Color('#a8d6f0');
    const tmpC = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const ny = Math.max(0, nrm.getY(i));
      const vy = pos.getY(i);
      const strata = 0.5 + 0.5 * Math.sin(vy * 0.45 + pos.getX(i) * 0.07);
      if (ny < 0.75) {
        tmpC.copy(cRockDark).lerp(cRockSlate, THREE.MathUtils.clamp((ny - 0.30) * 2.1 + strata * 0.28, 0, 1));
      } else if (ny < 0.91) {
        const t = (ny - 0.75) / 0.16;
        tmpC.copy(cRockSlate).lerp(cGlacierBlue, 0.25 + t * 0.75);
      } else {
        const t = THREE.MathUtils.clamp((ny - 0.91) / 0.09, 0, 1);
        tmpC.copy(cGlacierBlue).lerp(cSnowBright, 0.35 + 0.65 * t * (0.75 + 0.25 * strata));
      }
      cols[i * 3] = tmpC.r;
      cols[i * 3 + 1] = tmpC.g;
      cols[i * 3 + 2] = tmpC.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    terrainMesh = new THREE.Mesh(
      tGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.10 })
    );
    worldGroup.add(terrainMesh);

    // 2. Parked Authentic .glb Mothership Base Camp + Landing Struts + Perimeter Beacon Ring + Orbiting .glb Drone
    const shipX = -14.8, shipZ = -36.5;
    const shipGroundY = getH(shipX, shipZ);
    const campGroup = new THREE.Group();
    campGroup.position.set(shipX, shipGroundY, shipZ);
    worldGroup.add(campGroup);

    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(10.6, 11.2, 48),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 1.85, 2.4), side: THREE.DoubleSide, toneMapped: false })
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = 0.18;
    campGroup.add(padRing);

    const strutMat = new THREE.MeshStandardMaterial({ color: 0x324254, metalness: 0.72, roughness: 0.35 });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.78;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 4.4, 10), strutMat);
      leg.position.set(Math.cos(a) * 4.8, 1.9, Math.sin(a) * 6.2);
      leg.rotation.z = -Math.cos(a) * 0.28;
      leg.rotation.x = Math.sin(a) * 0.22;
      campGroup.add(leg);

      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.45, 0.35),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, 0.4), toneMapped: false })
      );
      beacon.position.set(Math.cos(a) * 10.8, 0.35, Math.sin(a) * 10.8);
      campGroup.add(beacon);
    }

    if (buildShip) {
      parkedShip = buildShip(campaign.shipId);
      parkedShip.root.position.set(0, 3.85, 0);
      parkedShip.root.rotation.set(0.03, -0.62, -0.02);
      campGroup.add(parkedShip.root);
    }
    const campLight = new THREE.PointLight(0x88dcff, 3.2, 44, 1.2);
    campLight.position.set(4, 7.5, 6);
    campGroup.add(campLight);

    const droneClone = MODEL_REGISTRY.drone_mining?.source === 'glb' ? getRegisteredGlbClone('drone_mining') : null;
    orbitingDrone = new THREE.Group();
    if (droneClone) {
      droneClone.scale.multiplyScalar(1.75);
      orbitingDrone.add(droneClone);
    } else {
      orbitingDrone.add(new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 1), strutMat));
    }
    const droneCone = new THREE.Mesh(
      new THREE.ConeGeometry(1.8, 6.8, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.35, 1.65, 2.15),
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    droneCone.position.y = -3.5;
    orbitingDrone.add(droneCone);
    orbitingDrone.position.set(shipX + 6, shipGroundY + 9.5, shipZ + 3);
    worldGroup.add(orbitingDrone);

    // 3. Three High-Contrast Interactive Surface Landmarks
    // Landmark A: Precursor Surface Obelisk Spire + .glb Relay Crown + Vertical Golden Sky-Beam
    {
      const sx = 8.2, sz = -31.5, sy = getH(sx, sz);
      const g = new THREE.Group();
      g.position.set(sx, sy, sz);
      const matObsidian = new THREE.MeshStandardMaterial({ color: 0x151c28, metalness: 0.78, roughness: 0.22 });
      const matGoldGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.85, 0.58), toneMapped: false });

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 1.4, 6), matObsidian);
      plinth.position.y = 0.6;
      g.add(plinth);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.15, 15.5, 4), matObsidian);
      spire.position.y = 8.4;
      spire.rotation.y = Math.PI * 0.25;
      g.add(spire);

      for (let rib = 0; rib < 4; rib++) {
        const a = (rib / 4) * Math.PI * 2 + Math.PI * 0.25;
        const vein = new THREE.Mesh(new THREE.BoxGeometry(0.16, 11.5, 0.16), matGoldGlow);
        vein.position.set(Math.cos(a) * 1.15, 6.6, Math.sin(a) * 1.15);
        vein.rotation.z = Math.cos(a) * 0.11;
        vein.rotation.x = -Math.sin(a) * 0.11;
        g.add(vein);
      }

      const relClone = MODEL_REGISTRY.relay_satellite?.source === 'glb' ? getRegisteredGlbClone('relay_satellite') : null;
      if (relClone) {
        relClone.scale.multiplyScalar(0.36);
        relClone.position.y = 11.2;
        g.add(relClone);
      }

      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4 + rIdx * 1.15, 0.11, 12, 48), matGoldGlow);
        ring.position.y = 9.4 + rIdx * 2.1;
        ring.rotation.x = 1.1 + rIdx * 0.5;
        g.add(ring);
        obeliskRings.push(ring);
      }

      const skyPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.95, 155, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.2, 1.65, 0.55),
          transparent: true,
          opacity: 0.26,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        })
      );
      skyPillar.position.y = 78;
      g.add(skyPillar);

      const spireLight = new THREE.PointLight(0xffcb6b, 3.4, 34, 1.25);
      spireLight.position.set(0, 7.5, 0);
      g.add(spireLight);
      worldGroup.add(g);

      sites.push({
        id: `${currentPlanetInfo.id}_obelisk`,
        name: 'Precursor Surface Obelisk Spire',
        shortPrompt: 'PRECURSOR SPIRE',
        kind: 'obelisk',
        pos: new THREE.Vector3(sx, sy + 5.6, sz),
        groundPos: new THREE.Vector3(sx, sy, sz),
        rewardTB: 280,
        fuelBonus: 18,
        oreId: 'helios_ore',
        oreTons: 12,
        progress: 0,
        harvested: false,
      });
    }

    // Landmark B: Cryo-Deuterium Thermal Geyser Vent (slender multi-filament vapor spire + ice crystals!)
    {
      const gx = -3.8, gz = -44.0, gy = getH(gx, gz);
      const g = new THREE.Group();
      g.position.set(gx, gy, gz);
      const crater = new THREE.Mesh(
        new THREE.CylinderGeometry(1.6, 3.2, 1.1, 14),
        new THREE.MeshStandardMaterial({ color: 0x183146, roughness: 0.38, metalness: 0.22 })
      );
      crater.position.y = 0.35;
      g.add(crater);

      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(1.45, 20),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 2.3, 2.8), toneMapped: false })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.92;
      g.add(pool);

      for (let tier = 0; tier < 5; tier++) {
        const h = 11 + tier * 4.2;
        const wTop = 0.55 + tier * 0.42;
        const plume = new THREE.Mesh(
          new THREE.CylinderGeometry(wTop, 0.28 + tier * 0.12, h, 14, 1, true),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(0.38, 1.85, 2.45),
            transparent: true,
            opacity: 0.13 - tier * 0.018,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
            toneMapped: false,
          })
        );
        plume.position.set(Math.sin(tier * 1.9) * 0.25, h * 0.48 + 0.7, Math.cos(tier * 1.9) * 0.25);
        g.add(plume);
        geyserJets.push({ mesh: plume, baseY: plume.position.y, phase: tier * 1.4 });
      }
      worldGroup.add(g);

      sites.push({
        id: `${currentPlanetInfo.id}_geyser`,
        name: 'Cryo-Deuterium Thermal Geyser',
        shortPrompt: 'DEUTERIUM GEYSER',
        kind: 'geyser',
        pos: new THREE.Vector3(gx, gy + 3.2, gz),
        groundPos: new THREE.Vector3(gx, gy, gz),
        rewardTB: 240,
        fuelBonus: 32,
        oreId: 'cryo_ore',
        oreTons: 14,
        progress: 0,
        harvested: false,
      });
    }

    // Landmark C: Rich Crystalline Vein Outcrop (.glb asteroid_ore + glowing faceted crystal spires!)
    {
      const cx = 20.5, cz = -22.5, cy = getH(cx, cz);
      const g = new THREE.Group();
      g.position.set(cx, cy, cz);
      const oreClone = MODEL_REGISTRY.asteroid_ore?.source === 'glb' ? getRegisteredGlbClone('asteroid_ore') : null;
      if (oreClone) {
        oreClone.scale.multiplyScalar(0.32);
        oreClone.position.y = 0.8;
        g.add(oreClone);
      }
      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0x7ce6ff,
        emissive: new THREE.Color(0x3ad4ff),
        emissiveIntensity: 1.35,
        metalness: 0.25,
        roughness: 0.14,
      });
      const crystalAmberMat = new THREE.MeshStandardMaterial({
        color: 0xffcf70,
        emissive: new THREE.Color(0xff9d2e),
        emissiveIntensity: 1.45,
        metalness: 0.30,
        roughness: 0.16,
      });
      const cRng = createSeededRng(planetSeed + 313);
      for (let k = 0; k < 8; k++) {
        const h = cRng.range(2.6, 5.8);
        const shard = new THREE.Mesh(new THREE.ConeGeometry(cRng.range(0.38, 0.72), h, 6), k % 2 === 0 ? crystalMat : crystalAmberMat);
        const a = (k / 8) * Math.PI * 2;
        const rad = cRng.range(0.5, 2.4);
        shard.position.set(Math.cos(a) * rad, h * 0.42, Math.sin(a) * rad);
        shard.rotation.z = -Math.cos(a) * 0.32;
        shard.rotation.x = Math.sin(a) * 0.28;
        g.add(shard);
      }
      worldGroup.add(g);

      sites.push({
        id: `${currentPlanetInfo.id}_outcrop`,
        name: 'Subglacial Crystal Vein Outcrop',
        shortPrompt: 'CRYSTAL OUTCROP',
        kind: 'crystal',
        pos: new THREE.Vector3(cx, cy + 2.5, cz),
        groundPos: new THREE.Vector3(cx, cy, cz),
        rewardTB: 260,
        fuelBonus: 15,
        oreId: 'amethyst_ore',
        oreTons: 16,
        progress: 0,
        harvested: false,
      });
    }
  }

  function syncRoverPoseToTerrain(dt) {
    const hCenter = getH(roverState.x, roverState.z);
    roverState.y = hCenter;
    rover.root.position.set(roverState.x, hCenter, roverState.z);

    // Sample 4 corners around rover heading for authentic terrain pitch & roll alignment
    const sinY = Math.sin(roverState.yaw), cosY = Math.cos(roverState.yaw);
    const fwdX = -sinY, fwdZ = -cosY;
    const rightX = cosY, rightZ = -sinY;

    const hFront = getH(roverState.x + fwdX * 2.4, roverState.z + fwdZ * 2.4);
    const hBack = getH(roverState.x - fwdX * 2.4, roverState.z - fwdZ * 2.4);
    const hRight = getH(roverState.x + rightX * 1.8, roverState.z + rightZ * 1.8);
    const hLeft = getH(roverState.x - rightX * 1.8, roverState.z - rightZ * 1.8);

    const pitch = Math.atan2(hFront - hBack, 4.8);
    const roll = Math.atan2(hLeft - hRight, 3.6);
    rover.root.rotation.set(pitch, roverState.yaw, roll, 'YXZ');

    // Conform each of the 6 wheels individually to local ground micro-undulations!
    for (const w of rover.wheels) {
      const wx = roverState.x + rightX * w.localX - fwdX * w.localZ;
      const wz = roverState.z + rightZ * w.localX - fwdZ * w.localZ;
      const groundH = getH(wx, wz);
      const localGroundDelta = THREE.MathUtils.clamp(groundH - hCenter, -0.55, 0.55);
      w.suspGroup.position.y = w.radius + localGroundDelta * 0.55;
      w.spinHub.rotation.x = roverState.wheelSpin;
    }

    roverHeadLight.position.set(roverState.x + fwdX * 3.8, hCenter + 2.2, roverState.z + fwdZ * 3.8);
  }

  function findBestSurfaceSite() {
    let best = null, bestDist = Infinity;
    for (const s of sites) {
      const d = Math.hypot(s.groundPos.x - roverState.x, s.groundPos.z - roverState.z);
      const eff = s.harvested ? d + 35 : d;
      if (eff < bestDist) { bestDist = eff; best = s; }
    }
    return best;
  }

  function harvestSiteReward(site) {
    if (!site || site.harvested) return;
    site.harvested = true;
    roverState.samplesCollected = Math.min(3, sites.filter((s) => s.harvested).length);
    campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + site.fuelBonus);
    if (site.oreId) campaign.addOreToCargo?.(site.oreId, site.oreTons);
    const tb = recordExpeditionDiscovery(
      campaign,
      site.id,
      `[SURFACE] ${site.name}`,
      `Sampled on ${currentPlanetInfo.name} (${currentPlanetInfo.gravityG})`,
      site.rewardTB,
      true
    );
    const bonusTB = tb > 0 ? tb : site.rewardTB;
    if (tb === 0) campaign.surveyDataTB += site.rewardTB;
    audio?.playDiscoveryChime?.();
    hud?.showToast?.(`SURFACE CORE EXTRACTED · +${bonusTB} TB · +${site.fuelBonus} D₂ FUEL`);
  }

  const tmpMuzzleWorld = new THREE.Vector3();
  const tmpBeamDelta = new THREE.Vector3();
  const tmpCamTarget = new THREE.Vector3();
  const tmpCamPos = new THREE.Vector3();

  return {
    get isActive() { return active; },
    get scene() { return scene; },
    get camera() { return camera; },
    get currentPlanet() { return currentPlanetInfo; },
    get roverState() { return roverState; },
    get sites() { return sites; },

    findLandablePlanet(shipPos, sectorRuntime, maxSurfaceAltitude = 520) {
      if (!sectorRuntime?.planets) return null;
      let best = null, bestAlt = Infinity;
      for (const pObj of sectorRuntime.planets) {
        const p = pObj.data;
        if (p.kind === 'singularity') continue;
        const centerDist = shipPos.distanceTo(pObj.root.position);
        const surfAlt = centerDist - p.radius;
        if (surfAlt <= maxSurfaceAltitude && surfAlt < bestAlt) {
          bestAlt = surfAlt;
          best = { obj: pObj, data: p, altitude: Math.max(0, Math.round(surfAlt)) };
        }
      }
      return best;
    },

    enterSurface(planetData = null, customSeedOffset = 0) {
      const pName = planetData?.name || 'Vesper Cryo-Ridge Moon';
      const grav = planetData?.radius > 300 ? '0.92G' : '0.38G';
      currentPlanetInfo = {
        id: planetData?.id || 'site_vesper_moon',
        name: pName,
        shortHudName: pName.split(' ').slice(0, 2).join(' ').toUpperCase(),
        gravityG: grav,
        worldPos: planetData?.position ? [...planetData.position] : [-650, -36, 155],
        minSafe: (planetData?.radius || 145) + 18,
      };
      planetSeed = seed + customSeedOffset + (currentPlanetInfo.id.charCodeAt(5) || 7) * 197;
      rebuildSurfaceSiteGeometry();

      roverState.x = 1.6;
      roverState.z = -14.8;
      roverState.yaw = -0.22;
      roverState.speed = 0;
      roverState.wheelSpin = 0;
      roverState.camYawOffset = 0.0;
      roverState.camPitch = 0.20;
      roverState.camDist = 11.4;
      roverState.drillActive = false;
      roverState.seismicActive = false;
      roverState.samplesCollected = 0;

      syncRoverPoseToTerrain(1.0);
      const totalYaw = roverState.yaw + roverState.camYawOffset;
      camera.position.set(
        roverState.x + Math.sin(totalYaw) * roverState.camDist,
        roverState.y + 4.2,
        roverState.z + Math.cos(totalYaw) * roverState.camDist
      );
      camera.lookAt(roverState.x, roverState.y + 2.4, roverState.z - 14);
      active = true;
    },

    exitToOrbit() {
      if (!active) return null;
      active = false;
      drillBeamOuter.visible = false;
      drillBeamCore.visible = false;
      sparkPoints.visible = false;
      seismicRing.visible = false;
      drillImpactLight.intensity = 0;
      if (onReturnToOrbit) onReturnToOrbit(currentPlanetInfo);
      return currentPlanetInfo;
    },

    triggerSeismicScan() {
      if (!active) return false;
      roverState.seismicActive = true;
      roverState.seismicTimer = 0;
      seismicRing.visible = true;
      seismicRing.position.set(roverState.x, roverState.y + 0.45, roverState.z);
      audio?.playScanPulse?.();
      const target = findBestSurfaceSite();
      if (target && !target.harvested) {
        harvestSiteReward(target);
      } else {
        campaign.surveyDataTB += 140;
        hud?.showToast?.(`SEISMIC STRATIGRAPHY PULSE · +140 TB SUBGLACIAL DATA`);
      }
      return true;
    },

    onMouseLook(dx, dy) {
      if (!active) return;
      roverState.camYawOffset -= dx * 0.0032;
      roverState.camPitch = THREE.MathUtils.clamp(roverState.camPitch + dy * 0.0026, 0.04, 0.72);
    },

    onWheelZoom(deltaY) {
      if (!active) return;
      roverState.camDist = THREE.MathUtils.clamp(roverState.camDist + Math.sign(deltaY) * 1.1, 6.8, 22.0);
    },

    setSize(w, h) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },

    stageShowcaseShot() {
      // Hero 52-degree 3/4 broadside profile in center-foreground (100% clear of DISCOVERY LOG & flight bar!):
      // Shows ALL 6 ribbed alloy wheels + glowing cab visor + dorsal turret drilling Precursor Spire,
      // full parked .glb ESV ASTRAEA ring-surveyor on left snow shelf, crystal outcrop on right,
      // jagged dark-basalt/snow peaks across horizon, and colossal warm-golden ringed Saturnian giant in upper sky!
      roverState.x = -2.2;
      roverState.z = -20.2;
      roverState.yaw = -0.94;
      roverState.speed = 14.2;
      roverState.samplesCollected = 2;
      syncRoverPoseToTerrain(1.0);

      roverState.drillActive = true;
      roverState.drillTarget = sites[0];
      roverState.seismicActive = true;
      roverState.seismicTimer = 0.28;

      camera.position.set(-1.4, roverState.y + 4.55, -6.2);
      camera.lookAt(0.2, roverState.y + 5.2, -34.0);
      camera.updateMatrixWorld(true);
    },

    update(dt, elapsed, input, forceShowcaseCamera = false) {
      if (!active) return;

      // 1. Rover WASD driving & steering
      const fwdIn = (input.keys.has('KeyW') || input.keys.has('ArrowUp') ? 1 : 0) - (input.keys.has('KeyS') || input.keys.has('ArrowDown') ? 1 : 0);
      const steerIn = (input.keys.has('KeyA') || input.keys.has('ArrowLeft') ? 1 : 0) - (input.keys.has('KeyD') || input.keys.has('ArrowRight') ? 1 : 0);

      if (!forceShowcaseCamera) {
        const targetSpeed = fwdIn * 24.0;
        roverState.speed = THREE.MathUtils.lerp(roverState.speed, targetSpeed, Math.min(1, dt * (fwdIn !== 0 ? 4.5 : 6.0)));
        if (Math.abs(steerIn) > 0.01) {
          const turnDir = roverState.speed >= -0.5 ? 1 : -1;
          roverState.yaw += steerIn * turnDir * 1.45 * dt;
        }
        roverState.x = THREE.MathUtils.clamp(roverState.x - Math.sin(roverState.yaw) * roverState.speed * dt, -180, 180);
        roverState.z = THREE.MathUtils.clamp(roverState.z - Math.cos(roverState.yaw) * roverState.speed * dt, -210, 140);
        roverState.wheelSpin -= (roverState.speed * dt) / 0.84;
        syncRoverPoseToTerrain(dt);
      }

      rover.radarPivot.rotation.y = elapsed * 1.85;
      if (skyGiantRig) skyGiantRig.update(dt, elapsed);
      for (let i = 0; i < obeliskRings.length; i++) {
        obeliskRings[i].rotation.z += dt * (i === 0 ? 0.65 : -0.48);
        obeliskRings[i].rotation.y += dt * 0.35;
      }
      for (const gj of geyserJets) {
        const pulse = 1.0 + 0.14 * Math.sin(elapsed * 4.6 + gj.phase);
        gj.mesh.scale.set(1.0 + 0.08 * Math.cos(elapsed * 3.8 + gj.phase), pulse, 1.0 + 0.08 * Math.sin(elapsed * 3.8));
      }
      if (orbitingDrone) {
        const shipX = -14.8, shipZ = -36.5, baseH = getH(shipX, shipZ);
        const da = elapsed * 0.65 + 0.9;
        orbitingDrone.position.set(shipX + Math.cos(da) * 8.0 + 3.0, baseH + 9.2 + Math.sin(elapsed * 1.9) * 0.6, shipZ + Math.sin(da) * 6.0 + 3.0);
        orbitingDrone.rotation.y = Math.PI - da;
      }

      // Passive fuel regeneration near Deuterium Geyser
      if (sites[1] && Math.hypot(roverState.x - sites[1].groundPos.x, roverState.z - sites[1].groundPos.z) < 22) {
        campaign.fuel = Math.min(campaign.shipSpec.maxFuel, campaign.fuel + 3.2 * dt);
      }

      // 2. Aim Dorsal Turret & Fire Thermal Core-Drill Laser Beam on LMB
      const bestSite = roverState.drillTarget && forceShowcaseCamera ? roverState.drillTarget : findBestSurfaceSite();
      const siteDist = bestSite ? Math.hypot(bestSite.groundPos.x - roverState.x, bestSite.groundPos.z - roverState.z) : Infinity;

      if (bestSite) {
        const worldAng = Math.atan2(-(bestSite.pos.x - roverState.x), -(bestSite.pos.z - roverState.z));
        rover.turretYaw.rotation.y = worldAng - roverState.yaw;
        const dy = bestSite.pos.y - (roverState.y + 2.6);
        rover.turretPitch.rotation.x = THREE.MathUtils.clamp(Math.atan2(dy, Math.max(1, siteDist)), -0.35, 0.65);
      }

      const firing = Boolean((forceShowcaseCamera && roverState.drillActive) || (input.lmbHeld && bestSite && siteDist <= 68));
      if (firing && bestSite) {
        rover.root.updateMatrixWorld(true);
        rover.muzzleNode.getWorldPosition(tmpMuzzleWorld);
        tmpBeamDelta.copy(bestSite.pos).sub(tmpMuzzleWorld);
        const beamLen = Math.max(0.5, tmpBeamDelta.length());

        drillBeamOuter.visible = true;
        drillBeamCore.visible = true;
        drillBeamOuter.position.copy(tmpMuzzleWorld);
        drillBeamCore.position.copy(tmpMuzzleWorld);
        drillBeamOuter.lookAt(bestSite.pos);
        drillBeamCore.lookAt(bestSite.pos);
        const flicker = 1.0 + 0.16 * Math.sin(elapsed * 42.0);
        drillBeamOuter.scale.set(0.16 * flicker, 0.16 * flicker, beamLen);
        drillBeamCore.scale.set(0.065 * flicker, 0.065 * flicker, beamLen);

        drillImpactLight.position.copy(bestSite.pos);
        drillImpactLight.intensity = 4.2 * flicker;

        sparkPoints.visible = true;
        const spAttr = sparkGeo.attributes.position;
        for (let i = 0; i < SPARK_COUNT; i++) {
          sparkLife[i] -= dt;
          if (sparkLife[i] <= 0) {
            sparkLife[i] = 0.18 + (i % 7) * 0.055;
            spAttr.setXYZ(i, bestSite.pos.x, bestSite.pos.y, bestSite.pos.z);
            const a = i * 2.399 + elapsed * 7.0;
            const spd = 4.5 + (i % 5) * 2.2;
            sparkVel[i].set(Math.cos(a) * spd, 2.5 + (i % 4) * 2.1, Math.sin(a) * spd);
          } else {
            const px = spAttr.getX(i) + sparkVel[i].x * dt;
            const py = spAttr.getY(i) + sparkVel[i].y * dt;
            const pz = spAttr.getZ(i) + sparkVel[i].z * dt;
            sparkVel[i].y -= 11.5 * dt;
            spAttr.setXYZ(i, px, py, pz);
          }
        }
        spAttr.needsUpdate = true;

        if (!forceShowcaseCamera && !bestSite.harvested) {
          bestSite.progress += dt * 0.92;
          if (bestSite.progress >= 1.0) harvestSiteReward(bestSite);
        }
      } else {
        drillBeamOuter.visible = false;
        drillBeamCore.visible = false;
        sparkPoints.visible = false;
        drillImpactLight.intensity = 0;
      }

      // 3. Expanding 3D Seismic Scan Ring
      if (roverState.seismicActive) {
        roverState.seismicTimer += dt;
        const p = roverState.seismicTimer / 1.45;
        if (p >= 1.0 && !forceShowcaseCamera) {
          roverState.seismicActive = false;
          seismicRing.visible = false;
        } else {
          const rad = 2.5 + Math.min(1, p) * 76.0;
          seismicRing.visible = true;
          seismicRing.position.set(roverState.x, roverState.y + 0.55, roverState.z);
          seismicRing.scale.set(rad, rad, 1);
          seismicRing.material.opacity = (1.0 - Math.min(0.88, p)) * 0.62;
        }
      }

      // 4. Drifting Cryo-Snow Particles around Rover
      const snPos = snowGeo.attributes.position;
      for (let i = 0; i < SNOW_COUNT; i++) {
        let sx = snPos.getX(i) + 6.8 * dt;
        let sy = snPos.getY(i) - 2.6 * dt;
        let sz = snPos.getZ(i) + 2.2 * dt;
        if (sx - roverState.x > 75) sx -= 150;
        if (sx - roverState.x < -75) sx += 150;
        if (sz - roverState.z > 65) sz -= 130;
        if (sz - roverState.z < -65) sz += 130;
        if (sy < roverState.y + 0.3) sy = roverState.y + 24.0;
        snPos.setXYZ(i, sx, sy, sz);
      }
      snPos.needsUpdate = true;

      // 5. Third-Person Rover Chase Camera
      if (!forceShowcaseCamera) {
        const totalYaw = roverState.yaw + roverState.camYawOffset;
        const hd = roverState.camDist * Math.cos(roverState.camPitch);
        const desiredY = Math.max(
          getH(roverState.x + Math.sin(totalYaw) * hd, roverState.z + Math.cos(totalYaw) * hd) + 1.6,
          roverState.y + 2.4 + Math.sin(roverState.camPitch) * roverState.camDist
        );
        tmpCamPos.set(
          roverState.x + Math.sin(totalYaw) * hd,
          desiredY,
          roverState.z + Math.cos(totalYaw) * hd
        );
        camera.position.lerp(tmpCamPos, Math.min(1, dt * 10.0));
        tmpCamTarget.set(
          roverState.x - Math.sin(roverState.yaw) * 7.5,
          roverState.y + 2.9,
          roverState.z - Math.cos(roverState.yaw) * 7.5
        );
        camera.lookAt(tmpCamTarget);
      }

      // 6. Dedicated Pure-English Surface Expedition HUD Sync
      if (hud?.updateSurfaceRoverHud) {
        const promptTarget = bestSite ? bestSite.shortPrompt : 'GLACIER CORE';
        const promptStr = `[F] SEISMIC CORE SCAN (+280 TB) · [LMB] DRILL ${promptTarget} · [T] LAUNCH TO ORBIT`;
        hud.updateSurfaceRoverHud(campaign, currentPlanetInfo, roverState, sites, bestSite, Math.round(siteDist), promptStr);
      }
    },
  };
}

function buildArticulatedRoverAssembly() {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const matTitanium = new THREE.MeshStandardMaterial({ color: 0xd8e4f0, metalness: 0.62, roughness: 0.30 });
  const matDarkChassis = new THREE.MeshStandardMaterial({ color: 0x1e2835, metalness: 0.70, roughness: 0.42 });
  const matHazardGold = new THREE.MeshStandardMaterial({ color: 0xefa634, metalness: 0.48, roughness: 0.34 });
  const matTireAlloy = new THREE.MeshStandardMaterial({ color: 0x171f29, metalness: 0.55, roughness: 0.55 });
  const matCleat = new THREE.MeshStandardMaterial({ color: 0x8ea4ba, metalness: 0.78, roughness: 0.28 });
  const matCanopy = new THREE.MeshStandardMaterial({
    color: 0x164a66,
    emissive: new THREE.Color(0x38d6ff),
    emissiveIntensity: 0.95,
    metalness: 0.85,
    roughness: 0.12,
  });
  const matGlowCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 1.55, 2.05), toneMapped: false });
  const matGlowAmber = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 0.72, 0.20), toneMapped: false });

  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.46, 5.4), matDarkChassis);
  spine.position.set(0, 0.96, 0.05);
  bodyPivot.add(spine);

  const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 1.35), matHazardGold);
  skidPlate.position.set(0, 0.92, -2.42);
  skidPlate.rotation.x = 0.22;
  bodyPivot.add(skidPlate);

  const foreCab = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.12, 2.35), matTitanium);
  foreCab.position.set(0, 1.62, -1.25);
  bodyPivot.add(foreCab);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.24, 1.95), matDarkChassis);
  cabRoof.position.set(0, 2.26, -1.18);
  bodyPivot.add(cabRoof);

  const noseHood = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.72, 1.05), matTitanium);
  noseHood.position.set(0, 1.34, -2.55);
  noseHood.rotation.x = 0.26;
  bodyPivot.add(noseHood);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.52, 0.92), matCanopy);
  visor.position.set(0, 1.78, -2.08);
  visor.rotation.x = -0.18;
  bodyPivot.add(visor);

  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 4.75), matHazardGold);
    stripe.position.set(sx * 1.28, 1.32, 0.02);
    bodyPivot.add(stripe);

    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 5.25), matDarkChassis);
    fender.position.set(sx * 1.64, 1.54, 0.0);
    bodyPivot.add(fender);
  }

  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.68, 2.45), matTitanium);
  rearDeck.position.set(0, 1.44, 1.32);
  bodyPivot.add(rearDeck);

  for (const sx of [-0.66, 0.66]) {
    const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.28, 16), matDarkChassis);
    rtg.rotation.x = Math.PI / 2;
    rtg.position.set(sx, 1.96, 1.62);
    bodyPivot.add(rtg);
    const rtgCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.32, 14), matGlowAmber);
    rtgCore.rotation.x = Math.PI / 2;
    rtgCore.position.copy(rtg.position);
    bodyPivot.add(rtgCore);
  }
  for (let c = -1; c <= 1; c++) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.72, 12), matGlowCyan);
    pod.position.set(c * 0.52, 2.02, 0.56);
    bodyPivot.add(pod);
  }

  const coneGeo = new THREE.ConeGeometry(1.85, 10.5, 18, 1, true);
  coneGeo.translate(0, -5.25, 0);
  coneGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.65, 1.45, 1.85),
    transparent: true,
    opacity: 0.11,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  for (const sx of [-0.82, 0.82]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.14), matGlowCyan);
    lamp.position.set(sx, 1.36, -3.05);
    bodyPivot.add(lamp);
    const beamCone = new THREE.Mesh(coneGeo, coneMat);
    beamCone.position.set(sx, 1.34, -3.10);
    beamCone.rotation.x = -0.09;
    bodyPivot.add(beamCone);

    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.10), matGlowAmber);
    tailLamp.position.set(sx, 1.48, 2.56);
    bodyPivot.add(tailLamp);
  }

  const radarPivot = new THREE.Group();
  radarPivot.position.set(-0.68, 2.42, -0.58);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.12, 0.22, 18), matTitanium);
  dish.rotation.x = 0.55;
  radarPivot.add(dish);
  const dishTip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), matGlowCyan);
  dishTip.position.set(0, 0.22, -0.14);
  radarPivot.add(dishTip);
  bodyPivot.add(radarPivot);

  const turretYaw = new THREE.Group();
  turretYaw.position.set(0.52, 2.38, -0.92);
  bodyPivot.add(turretYaw);
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.28, 16), matDarkChassis);
  turretYaw.add(turretBase);

  const turretPitch = new THREE.Group();
  turretPitch.position.y = 0.24;
  turretYaw.add(turretPitch);
  const turretHead = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.86), matHazardGold);
  turretPitch.add(turretHead);
  for (const bx of [-0.15, 0.15]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.15, 12), matCleat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0.02, -0.72);
    turretPitch.add(barrel);
  }
  const muzzleNode = new THREE.Object3D();
  muzzleNode.position.set(0, 0.02, -1.32);
  turretPitch.add(muzzleNode);

  const wheels = [];
  const wheelZ = [-2.12, 0.0, 2.12];
  const wheelRadius = 0.84;
  for (let row = 0; row < 3; row++) {
    for (const side of [-1, 1]) {
      const suspGroup = new THREE.Group();
      suspGroup.position.set(side * 1.88, wheelRadius, wheelZ[row]);
      root.add(suspGroup);

      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.22), matDarkChassis);
      strut.position.set(-side * 0.38, 0.34, 0);
      strut.rotation.z = side * 0.42;
      suspGroup.add(strut);

      const spinHub = new THREE.Group();
      suspGroup.add(spinHub);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.56, 24), matTireAlloy);
      tire.rotation.z = Math.PI / 2;
      spinHub.add(tire);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.56, 0.60, 16), matTitanium);
      rim.rotation.z = Math.PI / 2;
      spinHub.add(rim);

      const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.64, 12), matHazardGold);
      hubCap.rotation.z = Math.PI / 2;
      spinHub.add(hubCap);

      for (let g = 0; g < 8; g++) {
        const ang = (g / 8) * Math.PI * 2;
        const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.11), matCleat);
        cleat.position.set(0, Math.cos(ang) * (wheelRadius + 0.02), Math.sin(ang) * (wheelRadius + 0.02));
        cleat.rotation.x = -ang;
        spinHub.add(cleat);
      }

      wheels.push({ suspGroup, spinHub, localX: side * 1.88, localZ: wheelZ[row], radius: wheelRadius });
    }
  }

  return { root, bodyPivot, wheels, radarPivot, turretYaw, turretPitch, muzzleNode };
}
