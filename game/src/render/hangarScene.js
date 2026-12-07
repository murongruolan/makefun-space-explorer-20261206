// v3.1 1:1 station_hangar.glb (184x152x184m) Hangar Scene, SPOTLIGHT_0..3, AIRLOCK_EXIT, Warm Amber Pad & Zoom DOF.
import * as THREE from 'three';
import { createPlayableShipAssembly } from '../shipMesh.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from '../modelRegistry.js';
import { computeFastHierarchyBox } from './glbLoader.js';

export function createStationHangarScene(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050911);
  // Low fog density (0.0010) so 85m distant industrial galleries, yellow cranes & amber windows stay crisp in wide zoom!
  scene.fog = new THREE.FogExp2(0x060b14, 0.0010);
  scene.environment = createHangarEnvTexture(renderer);
  scene.environmentIntensity = 1.15;

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 850);

  // Balanced ambient + directional + distant gallery fill lights
  const hemi = new THREE.HemisphereLight(0x9cc6f2, 0x2a241e, 0.92);
  scene.add(hemi);

  const keyDir = new THREE.DirectionalLight(0xeff6ff, 1.95);
  keyDir.position.set(24, 46, 28);
  scene.add(keyDir);

  const rimDir = new THREE.DirectionalLight(0x6ad8ff, 1.15);
  rimDir.position.set(-32, 22, -38);
  scene.add(rimDir);

  // Distant 85m gallery fill lights to illuminate industrial corridors, yellow gantry cranes & maintenance windows
  for (const [gx, gy, gz, hex] of [
    [-54, 24, -46, 0x7eb8ea],
    [54, 24, -46, 0xffc67a],
    [-54, 24, 46, 0xffc67a],
    [54, 24, 46, 0x7eb8ea],
  ]) {
    const gLight = new THREE.PointLight(hex, 1.55, 165, 1.1);
    gLight.position.set(gx, gy, gz);
    scene.add(gLight);
  }

  // Soft warm amber magnetic pad underlight at (0, -2.5, 0) — eliminates harsh cyan glare blob under ship!
  const padAmberLight = new THREE.PointLight(0xffb248, 0.95, 26, 1.35);
  padAmberLight.position.set(0, -2.5, 0);
  scene.add(padAmberLight);

  // 4 Overhead Spotlights aligned to station_hangar.glb SPOTLIGHT_0..3 ((+-8.26, 18.10, +-8.26))
  const defaultSpotCoords = [
    [8.26, 18.10, -8.26],
    [-8.26, 18.10, -8.26],
    [-8.26, 18.10, 8.26],
    [8.26, 18.10, 8.26],
  ];
  const spotBanks = defaultSpotCoords.map(([sx, sy, sz]) => {
    const light = new THREE.PointLight(0xeaf4ff, 2.55, 76, 1.25);
    light.position.set(sx, sy, sz);
    scene.add(light);
    return { light, baseIntensity: 2.55 };
  });

  // Architecture container: procedural fallback hidden automatically when station_hangar.glb is mounted!
  const architecture = new THREE.Group();
  scene.add(architecture);

  const proceduralFallback = new THREE.Group();
  {
    const steelMid = new THREE.MeshStandardMaterial({ color: 0x243140, metalness: 0.58, roughness: 0.40 });
    const amberRingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.92, 0.35), toneMapped: false });
    const padCyl = new THREE.Mesh(new THREE.CylinderGeometry(13.0, 13.8, 0.8, 48), steelMid);
    padCyl.position.set(0, -3.6, 0);
    proceduralFallback.add(padCyl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(11.6, 12.1, 64), amberRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -3.18;
    proceduralFallback.add(ring);
  }
  architecture.add(proceduralFallback);

  let glbHangarMounted = false;
  const airlockExitPos = new THREE.Vector3(0, 2.0, -52.0);

  function syncHangarGlbArchitecture() {
    if (glbHangarMounted) return;
    const glbHangar = MODEL_REGISTRY.station_hangar?.source === 'glb' ? getRegisteredGlbClone('station_hangar') : null;
    if (!glbHangar) return;
    glbHangarMounted = true;
    proceduralFallback.visible = false;
    // Keep exact 1:1 native coordinates (184 x 152.2 x 184m, pad top at y = -3.2m)
    glbHangar.position.set(0, 0, 0);
    glbHangar.scale.set(1, 1, 1);
    glbHangar.updateMatrixWorld(true);
    architecture.add(glbHangar);

    // Bind 4 overhead spotlights to SPOTLIGHT_0..3
    const tmpW = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const spNode = glbHangar.getObjectByName(`SPOTLIGHT_${i}`);
      if (spNode && spotBanks[i]) {
        spNode.getWorldPosition(tmpW);
        spotBanks[i].light.position.copy(tmpW);
      }
    }
    const exitNode = glbHangar.getObjectByName('AIRLOCK_EXIT');
    if (exitNode) exitNode.getWorldPosition(airlockExitPos);
  }
  syncHangarGlbArchitecture();

  // Active Hovering Vessel Stage + Launch Nozzle Glow / Contrails + Ship-Switch Holographic Scan Plane
  const vesselStage = new THREE.Group();
  scene.add(vesselStage);
  let activeShipAssembly = null;
  let activeShipId = '';
  let hoverBaseY = 0.0;
  let shipMidOffsetY = 0.4;
  let shipSpanMax = 24.0;

  const scanPlaneMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.55, 2.35, 3.4),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const scanPlane = new THREE.Mesh(new THREE.RingGeometry(1.2, 16.5, 40), scanPlaneMat);
  scanPlane.visible = false;
  vesselStage.add(scanPlane);

  const launchFxGroup = new THREE.Group();
  launchFxGroup.visible = false;
  vesselStage.add(launchFxGroup);

  let isActive = false;
  let fittingMode = false;
  let mode = 'idle'; // 'idle' | 'reveal' | 'undock'
  let cutsceneTime = 0;
  let undockCallback = null;

  let orbitYaw = 0.62;
  let orbitPitch = 0.18;
  let zoomDistTarget = 35.0;
  let zoomDist = 35.0;

  function rebuildHangarShip(shipSpecOrId, force = false) {
    syncHangarGlbArchitecture();
    const nextId = typeof shipSpecOrId === 'string' ? shipSpecOrId : (shipSpecOrId?.id || 'swiftwing');
    const regKey = nextId === 'excavator' ? 'ship_miner' : `ship_${nextId}`;
    const wantGlb = MODEL_REGISTRY[regKey]?.source === 'glb';

    if (!force && activeShipAssembly && activeShipId === nextId && (!wantGlb || activeShipAssembly.isGlbBacked)) {
      return;
    }
    if (activeShipAssembly) {
      vesselStage.remove(activeShipAssembly.root);
      activeShipAssembly = null;
    }
    while (launchFxGroup.children.length) launchFxGroup.remove(launchFxGroup.children[0]);

    activeShipId = nextId;
    activeShipAssembly = createPlayableShipAssembly(nextId);

    // Measure true 3D bounding box via O(1) accessor bounds (no vertex loop!)
    activeShipAssembly.root.position.set(0, 0, 0);
    activeShipAssembly.root.updateMatrixWorld(true);
    const box = computeFastHierarchyBox(activeShipAssembly.hullGroup);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    shipSpanMax = Math.max(size.x, size.z, 16.0);

    // Center X and Z inside vesselStage (essential for asymmetric ESV ASTRAEA port halo in Circular Fitting Ring!)
    activeShipAssembly.root.position.set(-center.x, 0, -center.z);
    launchFxGroup.position.set(-center.x, 0, -center.z);

    // Pad top is y = -3.2m -> keep lowest hull point ~2.65m above pad (-3.2 + 2.65 = -0.55m), breathing +-0.20m!
    hoverBaseY = -3.2 + 2.65 - box.min.y;
    shipMidOffsetY = center.y;

    vesselStage.add(activeShipAssembly.root);

    // Build launch thruster glow + slender contrail ribbons aligned to vessel's real ENGINE_0..n sockets
    for (const sock of activeShipAssembly.engineSockets) {
      const throat = new THREE.Mesh(
        new THREE.CircleGeometry(sock.radius * 0.85, 16),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 2.05, 3.4), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })
      );
      throat.position.copy(sock.position).add(new THREE.Vector3(0, 0, 0.02));
      throat.userData.kind = 'throat';

      const coneGeo = new THREE.CylinderGeometry(sock.radius * 0.82, sock.radius * 0.05, 11.5, 14, 1, true);
      coneGeo.translate(0, -5.75, 0);
      coneGeo.rotateX(-Math.PI / 2);
      const cone = new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.38, 1.85, 3.15), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
      );
      cone.position.copy(sock.position);
      cone.userData.kind = 'cone';

      const ribbonGeo = new THREE.PlaneGeometry(sock.radius * 1.1, 42);
      ribbonGeo.translate(0, -21, 0);
      ribbonGeo.rotateX(-Math.PI / 2);
      const ribbon = new THREE.Mesh(
        ribbonGeo,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.68, 2.35, 3.25), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
      );
      ribbon.position.copy(sock.position);
      ribbon.userData.kind = 'ribbon';

      launchFxGroup.add(throat, cone, ribbon);
    }
  }

  return {
    scene,
    camera,
    get isActive() { return isActive; },
    get mode() { return mode; },
    get isInCutscene() { return mode !== 'idle'; },
    setFittingMode(flag) { fittingMode = Boolean(flag); },
    refreshModelsLoaded(shipSpec) {
      syncHangarGlbArchitecture();
      if (shipSpec) rebuildHangarShip(shipSpec, true);
    },
    syncShipModel(shipSpec) {
      rebuildHangarShip(shipSpec, true);
    },
    enterHangar(shipSpec) {
      isActive = true;
      mode = 'idle';
      fittingMode = false;
      cutsceneTime = 0;
      orbitYaw = 0.62;
      orbitPitch = 0.17;
      rebuildHangarShip(shipSpec, true);
      zoomDistTarget = Math.max(33.5, shipSpanMax * 1.38);
      zoomDist = zoomDistTarget;
      vesselStage.position.set(0, hoverBaseY, 0);
      vesselStage.rotation.set(0, 0, 0);
      launchFxGroup.visible = false;
      scanPlane.visible = false;
    },
    exitHangar() {
      isActive = false;
      fittingMode = false;
      mode = 'idle';
    },
    onOrbitDrag(dx, dy) {
      if (!isActive || mode !== 'idle') return;
      orbitYaw -= dx * 0.0055;
      orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.0045, -0.05, 0.76);
    },
    onWheelZoom(deltaY) {
      if (!isActive || mode !== 'idle') return;
      const minZ = Math.max(15.5, shipSpanMax * 0.72);
      zoomDistTarget = THREE.MathUtils.clamp(zoomDistTarget + Math.sign(deltaY) * 2.8, minZ, 56.0);
    },
    startShipRevealCutscene(shipSpec) {
      rebuildHangarShip(shipSpec, true);
      mode = 'reveal';
      cutsceneTime = 0;
      vesselStage.position.set(0, hoverBaseY, 0);
      vesselStage.rotation.set(0, 0, 0);
      launchFxGroup.visible = true;
      scanPlane.visible = true;
    },
    skipRevealCutscene() {
      if (mode !== 'reveal') return;
      mode = 'idle';
      scanPlane.visible = false;
      launchFxGroup.visible = false;
      for (const sb of spotBanks) sb.light.intensity = sb.baseIntensity;
    },
    startUndockCutscene(onComplete) {
      if (mode === 'undock') return;
      mode = 'undock';
      fittingMode = false;
      cutsceneTime = 0;
      undockCallback = onComplete;
      vesselStage.position.set(0, hoverBaseY, 0);
      vesselStage.rotation.set(0, 0, 0);
      launchFxGroup.visible = true;
      scanPlane.visible = false;
    },
    setSize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    updateAndGetDof(dt, elapsed) {
      if (!isActive) return { skipSky: true, dofStrength: 0, focusDist: 28, focusRange: 18 };
      syncHangarGlbArchitecture();

      const L = activeShipAssembly?.spec?.length || 24.0;
      const bobY = -0.15 + 0.20 * (0.5 + 0.5 * Math.sin(elapsed * 1.65)); // -0.15 .. +0.05..+0.25m gentle magnetic hover
      const curHoverY = hoverBaseY + bobY;
      const lookCenterY = curHoverY + shipMidOffsetY;

      let dofStrength = 0.0;
      let focusDist = 28.0;
      let screenFade = 0.0;

      if (mode === 'reveal') {
        cutsceneTime += dt;
        const t = cutsceneTime;
        vesselStage.position.set(0, curHoverY, 0);
        vesselStage.rotation.set(0, 0, 0);

        if (t < 1.5) {
          // Shot 1 (0..1.5s): Aft dark nozzle mechanical ignition close-up
          const u = t / 1.5;
          hemi.intensity = 0.35; keyDir.intensity = 0.45;
          for (const sb of spotBanks) sb.light.intensity = 0.12;
          const throatGlow = THREE.MathUtils.smoothstep(u, 0.18, 0.92);
          for (const ch of launchFxGroup.children) {
            ch.material.opacity = ch.userData.kind === 'throat' ? throatGlow * 0.92 : ch.userData.kind === 'cone' ? throatGlow * 0.28 : 0;
          }
          scanPlane.visible = false;
          camera.position.set(3.8 - u * 1.8, lookCenterY + 0.8, L * 0.52 + 7.5);
          camera.lookAt(0, lookCenterY, L * 0.34);
          dofStrength = 0.72;
          focusDist = camera.position.distanceTo(new THREE.Vector3(0, lookCenterY, L * 0.34));
        } else if (t < 3.0) {
          // Shot 2 (1.5..3.0s): Dorsal armor spine sweep + blue holographic scan-mesh
          const u = (t - 1.5) / 1.5;
          hemi.intensity = 0.52; keyDir.intensity = 0.95;
          scanPlane.visible = true;
          const zScan = THREE.MathUtils.lerp(-L * 0.54, L * 0.54, u);
          scanPlane.position.set(0, shipMidOffsetY, zScan);
          scanPlaneMat.opacity = Math.sin(u * Math.PI) * 0.58;
          camera.position.set(L * 0.52, lookCenterY + 4.8, THREE.MathUtils.lerp(-L * 0.45, L * 0.45, u));
          camera.lookAt(0, lookCenterY, zScan * 0.42);
          dofStrength = 0.58;
          focusDist = L * 0.62;
        } else if (t < 4.5) {
          // Shot 3 (3.0..4.5s): Sequential SPOTLIGHT_0..3 banks switching on + hero wide reveal!
          const u = (t - 3.0) / 1.5;
          scanPlane.visible = false;
          launchFxGroup.visible = false;
          hemi.intensity = THREE.MathUtils.lerp(0.52, 0.92, u);
          keyDir.intensity = THREE.MathUtils.lerp(0.95, 1.95, u);
          spotBanks.forEach((sb, idx) => {
            sb.light.intensity = sb.baseIntensity * (u >= idx * 0.22 ? 1.0 : 0.12);
          });
          const endDist = Math.max(33.5, shipSpanMax * 1.38);
          const rDist = THREE.MathUtils.lerp(endDist * 0.74, endDist, u);
          const rYaw = THREE.MathUtils.lerp(0.98, 0.62, u);
          camera.position.set(Math.sin(rYaw) * rDist, lookCenterY + 5.6, Math.cos(rYaw) * rDist);
          camera.lookAt(2.8 * u, lookCenterY, 0);
          dofStrength = THREE.MathUtils.lerp(0.42, 0.08, u);
          focusDist = rDist;
        } else {
          this.skipRevealCutscene();
        }
      } else if (mode === 'undock') {
        // Launch trajectory directly out through AIRLOCK_EXIT (0, 2.0, -52.0)!
        cutsceneTime += dt;
        const t = cutsceneTime;
        hemi.intensity = 0.92; keyDir.intensity = 1.95;
        for (const sb of spotBanks) sb.light.intensity = sb.baseIntensity;

        const lift = THREE.MathUtils.smoothstep(t, 0.0, 0.78);
        const surgeFrac = t > 0.58 ? Math.pow((t - 0.58) / 1.95, 2.05) : 0.0;
        const curZ = THREE.MathUtils.lerp(0, airlockExitPos.z - 22.0, Math.min(1.35, surgeFrac));
        const curY = THREE.MathUtils.lerp(hoverBaseY, airlockExitPos.y, Math.min(1.0, lift * 0.35 + surgeFrac * 0.85));
        vesselStage.position.set(0, curY, curZ);
        vesselStage.rotation.set(lift * 0.08 * (1.0 - Math.min(1, surgeFrac)), 0, 0);

        const ig = THREE.MathUtils.smoothstep(t, 0.15, 0.75);
        const jet = THREE.MathUtils.smoothstep(t, 0.48, 1.25);
        for (const ch of launchFxGroup.children) {
          if (ch.userData.kind === 'throat') ch.material.opacity = ig * 0.95;
          else if (ch.userData.kind === 'cone') {
            ch.material.opacity = jet * 0.84;
            ch.scale.set(1, 1, 0.4 + jet * 1.4);
          } else if (ch.userData.kind === 'ribbon') {
            ch.material.opacity = jet * 0.62;
            ch.scale.set(1, 1, 0.25 + jet * 2.0);
          }
        }

        // Rear-quarter launch camera watching vessel pierce through AIRLOCK_EXIT forcefield
        camera.position.set(11.5, curY + shipMidOffsetY + 3.6, Math.max(-24.0, 24.0 + curZ * 0.42));
        camera.lookAt(0, curY + shipMidOffsetY + 0.4, curZ - 10.0);
        dofStrength = 0.12;
        focusDist = camera.position.distanceTo(vesselStage.position);
        screenFade = THREE.MathUtils.smoothstep(t, 1.92, 2.52);

        if (t >= 2.55) {
          const cb = undockCallback;
          undockCallback = null;
          this.exitHangar();
          if (cb) cb();
        }
      } else {
        // Idle Hangar Inspection OR Centered Circular 3D Fitting Ring!
        hemi.intensity = 0.92; keyDir.intensity = 1.95;
        for (const sb of spotBanks) sb.light.intensity = sb.baseIntensity;
        vesselStage.position.set(0, curHoverY, 0);
        vesselStage.rotation.set(Math.sin(elapsed * 1.1) * 0.010, 0, Math.cos(elapsed * 1.3) * 0.012);

        if (fittingMode) {
          // Proportionally frame any of the 4 vessels completely inside the 390px Circular Tactical Ring!
          orbitYaw += dt * 0.36;
          const fitDist = Math.max(26.5, shipSpanMax * 1.52);
          zoomDist = THREE.MathUtils.lerp(zoomDist, fitDist, Math.min(1, dt * 9.0));
          camera.position.set(Math.sin(orbitYaw) * zoomDist, lookCenterY + zoomDist * 0.22, Math.cos(orbitYaw) * zoomDist);
          camera.lookAt(0, lookCenterY, 0);
          dofStrength = 0.45;
          focusDist = zoomDist;
        } else {
          zoomDist = THREE.MathUtils.lerp(zoomDist, zoomDistTarget, Math.min(1, dt * 9.0));
          const hd = zoomDist * Math.cos(orbitPitch);
          // Slight horizontal lookAt offset so ship sits cleanly in the left-center viewport beside the right sidebar
          const targetX = Math.cos(orbitYaw) * (zoomDist * 0.12);
          const targetZ = -Math.sin(orbitYaw) * (zoomDist * 0.12);
          camera.position.set(
            targetX + Math.sin(orbitYaw) * hd,
            lookCenterY + Math.sin(orbitPitch) * zoomDist + 0.5,
            targetZ + Math.cos(orbitYaw) * hd
          );
          camera.lookAt(targetX, lookCenterY, targetZ);

          // Wide zoom (>=33m) -> 0.0 crisp 85m hangar galleries/cranes; Close zoom (<=18m) -> soft 0.72 background bokeh!
          dofStrength = (1.0 - THREE.MathUtils.smoothstep(zoomDist, 18.0, 33.0)) * 0.74;
          focusDist = zoomDist;
        }
      }

      return {
        skipSky: true,
        dofStrength,
        focusDist,
        focusRange: Math.max(13.0, shipSpanMax * 0.75),
        screenFade,
      };
    },
  };
}

function createHangarEnvTexture(renderer) {
  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(40, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vP;
      void main() {
        float y = vP.y;
        vec3 top = vec3(0.36, 0.56, 0.82);
        vec3 mid = vec3(0.18, 0.24, 0.32);
        vec3 floorGlow = vec3(0.32, 0.22, 0.10);
        float strip = pow(max(0.0, cos(vP.x * 8.0) * cos(vP.z * 6.0)), 8.0) * step(0.15, y);
        vec3 col = y >= 0.0 ? mix(mid, top, pow(y, 0.7)) + vec3(1.5, 1.8, 2.1) * strip : mix(mid, floorGlow, pow(-y, 0.8));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  skyGeo.dispose();
  skyMat.dispose();
  return envRT.texture;
}
