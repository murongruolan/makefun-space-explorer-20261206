// v3.0 Colossal 120m+ Megastructure Station Hangar Scene, Magnetic Levitation Pad, Zoom DOF & Cutscenes.
import * as THREE from 'three';
import { createPlayableShipAssembly, createRadialGlowSprite } from '../shipMesh.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from '../modelRegistry.js';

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
        vec3 top = vec3(0.32, 0.52, 0.78);
        vec3 mid = vec3(0.14, 0.20, 0.28);
        vec3 floorGlow = vec3(0.10, 0.42, 0.58);
        float strip = pow(max(0.0, cos(vP.x * 9.0) * cos(vP.z * 6.0)), 8.0) * step(0.15, y);
        vec3 col = y >= 0.0 ? mix(mid, top, pow(y, 0.7)) + vec3(1.6, 1.9, 2.2) * strip : mix(mid, floorGlow, pow(-y, 0.8));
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

function makeWallWindowBankTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c131d';
  ctx.fillRect(0, 0, 512, 256);
  // Structural armor seams
  ctx.strokeStyle = '#1b2838';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 512; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  for (let y = 0; y <= 256; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
  // Lit multi-deck observation windows (warm amber + cool cyan)
  for (let row = 0; row < 7; row++) {
    const wy = 14 + row * 34;
    for (let col = 0; col < 28; col++) {
      const hash = ((row * 37 + col * 19) % 11);
      if (hash < 3) continue;
      ctx.fillStyle = hash > 7 ? '#7ceeff' : '#ffd89a';
      ctx.fillRect(10 + col * 18, wy, 11, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStationHangarScene(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050911);
  scene.fog = new THREE.FogExp2(0x060c16, 0.0032);
  scene.environment = createHangarEnvTexture(renderer);
  scene.environmentIntensity = 1.05;

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.4, 650);

  // Lighting: Ambient + 3 Sequential Overhead Spotlight Banks + Magnetic Pad Cyan Uplight
  const hemi = new THREE.HemisphereLight(0x8ec5ff, 0x1a3848, 0.65);
  scene.add(hemi);

  const keyDir = new THREE.DirectionalLight(0xeaf4ff, 1.85);
  keyDir.position.set(22, 42, 26);
  scene.add(keyDir);

  const rimDir = new THREE.DirectionalLight(0x5eeeff, 1.15);
  rimDir.position.set(-28, 18, -34);
  scene.add(rimDir);

  const padUpLight = new THREE.PointLight(0x38e2ff, 3.2, 34, 1.5);
  padUpLight.position.set(0, 0.8, 0);
  scene.add(padUpLight);

  // 3 Overhead Spotlight Banks (used in sequential reveal cutscene!)
  const spotBanks = [];
  for (let i = 0; i < 3; i++) {
    const zPos = 8 - i * 8;
    const light = new THREE.PointLight(0xdff2ff, 2.4, 58, 1.4);
    light.position.set(0, 18.5, zPos);
    scene.add(light);
    const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.8, 3.4), toneMapped: false });
    const barMesh = new THREE.Mesh(new THREE.BoxGeometry(14, 0.35, 0.9), barMat);
    barMesh.position.set(0, 19.2, zPos);
    scene.add(barMesh);
    spotBanks.push({ light, barMat, baseIntensity: 2.4 });
  }

  // Build Colossal 220m x 120m x 260m Megastructure Hangar Interior (or swap station_hangar.glb)
  const architecture = new THREE.Group();
  scene.add(architecture);

  const glbHangar = MODEL_REGISTRY.station_hangar?.source === 'glb' ? getRegisteredGlbClone('station_hangar') : null;
  if (glbHangar) {
    architecture.add(glbHangar);
  } else {
    const steelDark = new THREE.MeshStandardMaterial({ color: 0x161f2b, metalness: 0.68, roughness: 0.42 });
    const steelMid = new THREE.MeshStandardMaterial({ color: 0x263445, metalness: 0.56, roughness: 0.38 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x121923, metalness: 0.62, roughness: 0.34 });
    const cyanEmit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 2.45, 3.25), toneMapped: false });
    const amberEmit = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.1, 1.95, 0.65), toneMapped: false });
    const wallWinTex = makeWallWindowBankTexture();
    const wallBankMat = new THREE.MeshStandardMaterial({
      color: 0x1d2836,
      emissive: 0xffffff,
      emissiveMap: wallWinTex,
      emissiveIntensity: 1.55,
      metalness: 0.45,
      roughness: 0.52,
    });

    // Main hangar deck floor (y = -0.35) + recessed side trenches
    const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(190, 0.7, 250), deckMat);
    mainFloor.position.set(0, -0.35, -15);
    architecture.add(mainFloor);

    // Circular Magnetic Levitation Landing Pad at (0, 0, 0) — ship hovers +3.4m above!
    const padOuter = new THREE.Mesh(new THREE.CylinderGeometry(16.8, 18.2, 0.65, 48), steelMid);
    padOuter.position.set(0, 0.15, 0);
    architecture.add(padOuter);

    const padInner = new THREE.Mesh(new THREE.CylinderGeometry(13.6, 13.6, 0.72, 48), steelDark);
    padInner.position.set(0, 0.18, 0);
    architecture.add(padInner);

    for (const r of [5.2, 9.4, 13.8, 16.4]) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.18, r + 0.18, 64),
        r > 15 ? amberEmit : cyanEmit
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.56;
      architecture.add(ring);
    }

    // Distant 95m-110m Megastructure Cavern Walls lined with multi-deck lit observation galleries!
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(240, 88), wallBankMat);
      wall.position.set(side * 96, 42, -15);
      wall.rotation.y = -side * Math.PI / 2;
      architecture.add(wall);

      // Multi-tier cantilevered walkways & beacon lights at 85m distance (creates rich DOF bokeh!)
      for (let tier = 0; tier < 3; tier++) {
        const ty = 14 + tier * 22;
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(8, 2.2, 230), steelMid);
        ledge.position.set(side * 90, ty, -15);
        architecture.add(ledge);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 220), tier === 1 ? amberEmit : cyanEmit);
        strip.position.set(side * 85.8, ty + 0.4, -15);
        architecture.add(strip);
      }

      // 6 Colossal structural rib columns & overhead gantry arches
      for (let k = -2; k <= 3; k++) {
        const kz = -k * 36;
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(7.5, 96, 6.5), steelDark);
        pillar.position.set(side * 86, 46, kz);
        architecture.add(pillar);

        const pLight = createRadialGlowSprite(k % 2 === 0 ? 0x62eeff : 0xffcb78, 9.5, 9.5, 0.85);
        pLight.material.toneMapped = false;
        pLight.position.set(side * 80, 26, kz);
        architecture.add(pLight);
      }
    }

    // Overhead vaulted truss ceiling at y = 92m + rear bulkhead at z = +105m
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(196, 4, 250), steelDark);
    ceiling.position.set(0, 92, -15);
    architecture.add(ceiling);
    for (let k = -2; k <= 3; k++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(176, 4.5, 4.5), steelMid);
      beam.position.set(0, 86, -k * 36);
      architecture.add(beam);
    }

    const rearWall = new THREE.Mesh(new THREE.PlaneGeometry(192, 92), wallBankMat);
    rearWall.position.set(0, 44, 102);
    rearWall.rotation.y = Math.PI;
    architecture.add(rearWall);

    // Forward (-Z = -132m) Colossal Glowing Airlock Forcefield Portal (74m x 40m) for Undocking Launch!
    const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(84, 48, 8), steelMid);
    portalFrame.position.set(0, 24, -134);
    architecture.add(portalFrame);

    const portalMat = new THREE.ShaderMaterial({
      transparent: true,
      toneMapped: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec2 vUv; uniform float uTime;
        void main() {
          vec2 c = abs(vUv - 0.5) * 2.0;
          float rim = smoothstep(0.68, 0.99, max(c.x, c.y));
          float scan = 0.5 + 0.5 * sin(vUv.y * 48.0 - uTime * 3.5);
          vec3 deepSpace = vec3(0.05, 0.16, 0.34);
          vec3 fieldCol = mix(deepSpace, vec3(0.65, 2.25, 3.10), rim * 0.85 + 0.12 * scan);
          gl_FragColor = vec4(fieldCol, 0.95);
        }`,
    });
    const portalScreen = new THREE.Mesh(new THREE.PlaneGeometry(72, 38), portalMat);
    portalScreen.position.set(0, 24, -129.5);
    architecture.add(portalScreen);
    architecture.userData.portalMat = portalMat;

    // Runway guide chevrons leading from landing pad toward -Z Airlock Portal
    for (let g = 1; g <= 6; g++) {
      for (const sx of [-11.5, 11.5]) {
        const guide = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 4.5), cyanEmit);
        guide.position.set(sx, 0.55, -18 - g * 16);
        architecture.add(guide);
      }
    }
  }

  // Active Hovering Vessel Holder + Launch Nozzle Glow / Contrails + Ship-Switch Holographic Scan Plane
  const vesselStage = new THREE.Group();
  scene.add(vesselStage);
  let activeShipAssembly = null;
  let activeShipId = '';

  // Holographic blue wireframe scan ring/plane for the 4.5s ship-switch reveal!
  const scanPlaneMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.55, 2.55, 3.8),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const scanPlane = new THREE.Mesh(new THREE.RingGeometry(0.5, 9.5, 36), scanPlaneMat);
  scanPlane.visible = false;
  vesselStage.add(scanPlane);

  // Launch contrail ribbons & nozzle plasma cones inside hangar during Undock Cutscene
  const launchFxGroup = new THREE.Group();
  launchFxGroup.visible = false;
  vesselStage.add(launchFxGroup);

  let isActive = false;
  let fittingMode = false;
  let mode = 'idle'; // 'idle' | 'reveal' | 'undock'
  let cutsceneTime = 0;
  let undockCallback = null;

  let orbitYaw = 0.58;
  let orbitPitch = 0.19;
  let zoomDistTarget = 18.5;
  let zoomDist = 18.5; // [9.5m close-up strong DOF .. 36.0m wide crisp background]

  function rebuildHangarShip(shipSpec) {
    if (activeShipAssembly && activeShipId === shipSpec.id) return;
    if (activeShipAssembly) vesselStage.remove(activeShipAssembly.root);
    while (launchFxGroup.children.length) launchFxGroup.remove(launchFxGroup.children[0]);

    activeShipId = shipSpec.id;
    activeShipAssembly = createPlayableShipAssembly(shipSpec);
    vesselStage.add(activeShipAssembly.root);

    // Build cold-to-pale-blue launch thruster glow + slender contrails for Undock Cutscene
    for (const sock of activeShipAssembly.engineSockets) {
      const throat = new THREE.Mesh(
        new THREE.CircleGeometry(sock.radius * 0.85, 16),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 3.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })
      );
      throat.position.copy(sock.position).add(new THREE.Vector3(0, 0, 0.02));
      throat.userData.kind = 'throat';

      const coneGeo = new THREE.CylinderGeometry(sock.radius * 0.8, sock.radius * 0.05, 8.5, 14, 1, true);
      coneGeo.translate(0, -4.25, 0);
      coneGeo.rotateX(-Math.PI / 2);
      const cone = new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 1.95, 3.25), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
      );
      cone.position.copy(sock.position);
      cone.userData.kind = 'cone';

      const ribbonGeo = new THREE.PlaneGeometry(sock.radius * 1.05, 34);
      ribbonGeo.translate(0, -17, 0);
      ribbonGeo.rotateX(-Math.PI / 2);
      const ribbon = new THREE.Mesh(
        ribbonGeo,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 2.55, 3.4), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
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
    enterHangar(shipSpec) {
      isActive = true;
      mode = 'idle';
      fittingMode = false;
      cutsceneTime = 0;
      orbitYaw = 0.58;
      orbitPitch = 0.19;
      zoomDistTarget = 18.5;
      zoomDist = 18.5;
      rebuildHangarShip(shipSpec);
      vesselStage.position.set(0, 3.4, 0);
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
      orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.0045, -0.06, 0.78);
    },
    onWheelZoom(deltaY) {
      if (!isActive || mode !== 'idle') return;
      zoomDistTarget = THREE.MathUtils.clamp(zoomDistTarget + Math.sign(deltaY) * 2.1, 9.5, 36.0);
    },
    startShipRevealCutscene(shipSpec) {
      rebuildHangarShip(shipSpec);
      mode = 'reveal';
      cutsceneTime = 0;
      vesselStage.position.set(0, 3.4, 0);
      vesselStage.rotation.set(0, 0, 0);
      launchFxGroup.visible = true;
      scanPlane.visible = true;
    },
    skipRevealCutscene() {
      if (mode !== 'reveal') return;
      mode = 'idle';
      scanPlane.visible = false;
      launchFxGroup.visible = false;
      for (const sb of spotBanks) { sb.light.intensity = sb.baseIntensity; sb.barMat.color.setRGB(2.2, 2.8, 3.4); }
    },
    startUndockCutscene(onComplete) {
      if (mode === 'undock') return;
      mode = 'undock';
      fittingMode = false;
      cutsceneTime = 0;
      undockCallback = onComplete;
      vesselStage.position.set(0, 3.4, 0);
      vesselStage.rotation.set(0, 0, 0);
      launchFxGroup.visible = true;
      scanPlane.visible = false;
    },
    setSize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    updateAndGetDof(dt, elapsed) {
      if (!isActive) return { skipSky: true, dofStrength: 0, focusDist: 18, focusRange: 14 };
      if (architecture.userData.portalMat) architecture.userData.portalMat.uniforms.uTime.value = elapsed;
      if (activeShipAssembly?.animate) activeShipAssembly.animate(elapsed, dt);

      const L = activeShipAssembly?.spec?.length || 16.0;
      let dofStrength = 0.0;
      let focusDist = 18.0;
      let screenFade = 0.0;

      if (mode === 'reveal') {
        cutsceneTime += dt;
        const t = cutsceneTime;
        vesselStage.position.set(0, 3.4 + Math.sin(elapsed * 1.8) * 0.14, 0);
        vesselStage.rotation.set(0, 0, 0);

        if (t < 1.5) {
          // Phase 1 (0..1.5s): Dark bay aft nozzle mechanical ignition close-up
          const u = t / 1.5;
          hemi.intensity = 0.22; keyDir.intensity = 0.35;
          for (const sb of spotBanks) { sb.light.intensity = 0.08; sb.barMat.color.setRGB(0.2, 0.3, 0.4); }
          const throatGlow = THREE.MathUtils.smoothstep(u, 0.18, 0.92);
          for (const ch of launchFxGroup.children) {
            ch.material.opacity = ch.userData.kind === 'throat' ? throatGlow * 0.92 : ch.userData.kind === 'cone' ? throatGlow * 0.28 : 0;
          }
          scanPlane.visible = false;
          camera.position.set(2.4 - u * 1.2, 3.6 + u * 0.5, L * 0.52 + 4.8);
          camera.lookAt(0, 3.4, L * 0.32);
          dofStrength = 0.85;
          focusDist = camera.position.distanceTo(new THREE.Vector3(0, 3.4, L * 0.32));
        } else if (t < 3.0) {
          // Phase 2 (1.5..3.0s): Dorsal armor spine sweep + blue holographic scan-mesh!
          const u = (t - 1.5) / 1.5;
          hemi.intensity = 0.38; keyDir.intensity = 0.75;
          scanPlane.visible = true;
          const zScan = THREE.MathUtils.lerp(-L * 0.55, L * 0.55, u);
          scanPlane.position.set(0, 0, zScan);
          scanPlaneMat.opacity = Math.sin(u * Math.PI) * 0.65;
          camera.position.set(L * 0.48, 6.2, THREE.MathUtils.lerp(-L * 0.45, L * 0.42, u));
          camera.lookAt(0, 3.5, zScan * 0.45);
          dofStrength = 0.68;
          focusDist = L * 0.55;
        } else if (t < 4.5) {
          // Phase 3 (3.0..4.5s): Sequential overhead spotlight banks clanging on + full hero reveal!
          const u = (t - 3.0) / 1.5;
          scanPlane.visible = false;
          launchFxGroup.visible = false;
          hemi.intensity = THREE.MathUtils.lerp(0.38, 0.65, u);
          keyDir.intensity = THREE.MathUtils.lerp(0.75, 1.85, u);
          spotBanks.forEach((sb, idx) => {
            const on = u >= idx * 0.28 ? 1.0 : 0.08;
            sb.light.intensity = sb.baseIntensity * on;
            if (on > 0.5) sb.barMat.color.setRGB(2.2, 2.8, 3.4);
          });
          const rDist = THREE.MathUtils.lerp(13.5, 18.5, u);
          const rYaw = THREE.MathUtils.lerp(0.95, 0.58, u);
          camera.position.set(Math.sin(rYaw) * rDist, 6.5, Math.cos(rYaw) * rDist);
          camera.lookAt(2.2 * u, 3.5, 0);
          dofStrength = THREE.MathUtils.lerp(0.55, 0.42, u);
          focusDist = rDist;
        } else {
          this.skipRevealCutscene();
        }
      } else if (mode === 'undock') {
        cutsceneTime += dt;
        const t = cutsceneTime;
        hemi.intensity = 0.65; keyDir.intensity = 1.85;
        for (const sb of spotBanks) sb.light.intensity = sb.baseIntensity;

        // 0..0.75s: gentle nose-up pitch + liftoff + cold metal nozzles ignite pale-blue
        // 0.75..2.5s: thrust acceleration with slender pale-cyan contrail ribbons toward -Z airlock!
        const lift = THREE.MathUtils.smoothstep(t, 0.0, 0.85);
        const surge = t > 0.65 ? Math.pow((t - 0.65) / 1.85, 2.15) * 125.0 : 0.0;
        vesselStage.position.set(0, 3.4 + lift * 2.4 + surge * 0.14, -surge);
        vesselStage.rotation.set(lift * 0.10 * (1.0 - THREE.MathUtils.smoothstep(t, 1.2, 2.2) * 0.5), 0, 0);

        const ig = THREE.MathUtils.smoothstep(t, 0.18, 0.85);
        const jet = THREE.MathUtils.smoothstep(t, 0.55, 1.35);
        for (const ch of launchFxGroup.children) {
          if (ch.userData.kind === 'throat') ch.material.opacity = ig * 0.95;
          else if (ch.userData.kind === 'cone') {
            ch.material.opacity = jet * 0.82;
            ch.scale.set(1, 1, 0.4 + jet * 1.35);
          } else if (ch.userData.kind === 'ribbon') {
            ch.material.opacity = jet * 0.58;
            ch.scale.set(1, 1, 0.2 + jet * 2.2);
          }
        }

        // Rear-quarter launch camera watching vessel soar into bright airlock portal
        camera.position.set(7.5, 5.2, 16.5 - Math.min(18, surge * 0.18));
        camera.lookAt(0, vesselStage.position.y + 0.5, vesselStage.position.z - 8.0);
        dofStrength = 0.18;
        focusDist = camera.position.distanceTo(vesselStage.position);
        screenFade = THREE.MathUtils.smoothstep(t, 1.95, 2.55);

        if (t >= 2.58) {
          const cb = undockCallback;
          undockCallback = null;
          this.exitHangar();
          if (cb) cb();
        }
      } else {
        // Normal Hangar Levitation + Mouse Orbit + Wheel Zoom Dynamic DOF (or Centered Circular Fitting Ring!)
        hemi.intensity = 0.65; keyDir.intensity = 1.85;
        for (const sb of spotBanks) { sb.light.intensity = sb.baseIntensity; sb.barMat.color.setRGB(2.2, 2.8, 3.4); }
        vesselStage.position.set(0, 3.4 + Math.sin(elapsed * 1.65) * 0.18, 0);
        vesselStage.rotation.set(Math.sin(elapsed * 1.1) * 0.012, 0, Math.cos(elapsed * 1.3) * 0.015);

        if (fittingMode) {
          // Frame the live 3D rotating ship dead-center inside the Circular Tactical Fitting Ring!
          orbitYaw += dt * 0.38;
          const fitDist = Math.max(15.5, L * 1.26);
          zoomDist = THREE.MathUtils.lerp(zoomDist, fitDist, Math.min(1, dt * 8.0));
          camera.position.set(Math.sin(orbitYaw) * zoomDist, 3.4 + zoomDist * 0.24, Math.cos(orbitYaw) * zoomDist);
          camera.lookAt(0, 3.4, 0);
          dofStrength = 0.78;
          focusDist = zoomDist;
        } else {
          zoomDist = THREE.MathUtils.lerp(zoomDist, zoomDistTarget, Math.min(1, dt * 9.0));
          const hd = zoomDist * Math.cos(orbitPitch);
          // Slight horizontal target offset (+2.2m) so levitating ship sits naturally in the open left-center viewport beside the right sidebar!
          const targetX = Math.cos(orbitYaw) * (zoomDist * 0.12);
          const targetZ = -Math.sin(orbitYaw) * (zoomDist * 0.12);
          camera.position.set(
            targetX + Math.sin(orbitYaw) * hd,
            3.4 + Math.sin(orbitPitch) * zoomDist + 0.6,
            targetZ + Math.cos(orbitYaw) * hd
          );
          camera.lookAt(targetX, 3.4, targetZ);

          // Dynamic Zoom DOF: zooming in close (9.5m) -> strong 0.95 bokeh on 100m hangar walls; zooming out wide (32m+) -> 0.0 crisp sharp cavern!
          dofStrength = 1.0 - THREE.MathUtils.smoothstep(zoomDist, 11.0, 29.5);
          dofStrength *= 0.94;
          focusDist = zoomDist;
        }
      }

      return {
        skipSky: true,
        dofStrength,
        focusDist,
        focusRange: Math.max(9.0, L * 0.75),
        screenFade,
      };
    },
  };
}
