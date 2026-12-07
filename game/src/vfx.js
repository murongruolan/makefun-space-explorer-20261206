// v3.0 4-State Realistic Thruster Plumes (stripe-free deep-blue -> pale-cyan particle jet) + Smooth Contrail Ribbons + Overdrive VFX.
import * as THREE from 'three';
import { createRadialGlowSprite } from './shipMesh.js';
import { createSeededRng } from './rng.js';

const tmpWorldPos = new THREE.Vector3(), tmpWorldQuat = new THREE.Quaternion(), tmpProj = new THREE.Vector3();
const tmpFlowDir = new THREE.Vector3(), tmpRight = new THREE.Vector3(), tmpUpVec = new THREE.Vector3();
const tmpTang = new THREE.Vector3(), tmpView = new THREE.Vector3(), tmpSide = new THREE.Vector3();
export { createRadialGlowSprite };

let sharedSoftDotTex = null;
function getSoftParticleTexture() {
  if (sharedSoftDotTex) return sharedSoftDotTex;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.28, 'rgba(180,235,255,0.75)');
  g.addColorStop(0.68, 'rgba(50,145,255,0.22)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  sharedSoftDotTex = new THREE.CanvasTexture(c);
  sharedSoftDotTex.colorSpace = THREE.SRGBColorSpace;
  return sharedSoftDotTex;
}

export function createThrusterPlumeRig(shipAssembly, worldScene) {
  const plumes = [], L = shipAssembly.spec.length;
  const uThrust = { value: 0.0 }, uOverdrive = { value: 0.0 }, uPlumeAlpha = { value: 0.0 };

  // Completely stripe-free smooth ionized plasma sheath: deep sapphire-blue at nozzle -> pale cyan-blue toward tail
  const sheathMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uThrust, uOverdrive, uPlumeAlpha },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN, vV;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vN, vV;
      uniform float uThrust, uOverdrive, uPlumeAlpha;
      void main() {
        float t = clamp(1.0 - vUv.y, 0.0, 1.0); // 0 = nozzle root near ship, 1 = tail tip
        float axial = smoothstep(0.0, 0.06, t) * pow(max(0.0, 1.0 - t), mix(1.65, 1.18, uOverdrive));
        float radialSoft = pow(abs(dot(vN, vV)), 1.45);
        // Deep sapphire blue near ship -> luminous pale cyan toward tip (zero horizontal shock bands!)
        vec3 deepBlue = mix(vec3(0.14, 0.46, 2.35), vec3(0.22, 0.62, 3.10), uOverdrive);
        vec3 paleCyan = mix(vec3(0.82, 2.45, 3.05), vec3(1.55, 3.85, 4.65), uOverdrive);
        vec3 col = mix(deepBlue, paleCyan, smoothstep(0.05, 0.78, t));
        float alpha = axial * radialSoft * uPlumeAlpha * (0.58 + 0.36 * min(1.2, uThrust) + 0.25 * uOverdrive);
        gl_FragColor = vec4(col, alpha);
      }`,
  });

  const coreMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uOverdrive, uPlumeAlpha },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uOverdrive, uPlumeAlpha;
      void main() {
        float t = clamp(1.0 - vUv.y, 0.0, 1.0);
        float fade = pow(max(0.0, 1.0 - t), 1.75);
        vec3 col = mix(vec3(0.28, 0.85, 3.4), vec3(1.35, 3.45, 4.25), smoothstep(0.0, 0.72, t) + 0.25 * uOverdrive);
        gl_FragColor = vec4(col, fade * uPlumeAlpha * 0.82);
      }`,
  });

  let aftZ = L * 0.42;
  for (const sock of shipAssembly.engineSockets) {
    aftZ = Math.max(aftZ, sock.position.z);
    // Inner nozzle wall glow ring/disc (lights up dimly in slow micro-motion State ②, dark in State ①)
    const throatMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.32, 0.88, 1.45), transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const throat = new THREE.Mesh(new THREE.RingGeometry(sock.radius * 0.22, sock.radius * 0.86, 18), throatMat);
    throat.position.copy(sock.position).add(new THREE.Vector3(0, 0, -0.015));
    const throatCore = new THREE.Mesh(
      new THREE.CircleGeometry(sock.radius * 0.56, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.20, 0.58, 1.65), transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
    throatCore.position.copy(sock.position).add(new THREE.Vector3(0, 0, -0.01));

    const holder = new THREE.Group();
    holder.position.copy(sock.position);
    const outerGeo = new THREE.CylinderGeometry(sock.radius * 0.84, sock.radius * 0.04, 1.0, 16, 1, true);
    outerGeo.translate(0, -0.5, 0); outerGeo.rotateX(-Math.PI / 2);
    const coreGeo = new THREE.CylinderGeometry(sock.radius * 0.42, sock.radius * 0.02, 0.68, 12, 1, true);
    coreGeo.translate(0, -0.34, 0); coreGeo.rotateX(-Math.PI / 2);
    holder.add(new THREE.Mesh(outerGeo, sheathMat), new THREE.Mesh(coreGeo, coreMat));
    holder.visible = false;

    const rootHalo = createRadialGlowSprite('#2b7bff', sock.radius * 2.6, sock.radius * 2.6, 0.0);
    rootHalo.material.toneMapped = false;
    rootHalo.position.copy(sock.position).add(new THREE.Vector3(0, 0, 0.03));
    shipAssembly.root.add(throat, throatCore, rootHalo, holder);
    plumes.push({ holder, sock, throat, throatCore, rootHalo });
  }

  // Smooth Ionized Particle Jet Stream (deep blue near nozzle -> pale cyan downstream)
  const pCount = 72;
  const pPos = new Float32Array(pCount * 3), pCol = new Float32Array(pCount * 3), pData = [];
  for (let i = 0; i < pCount; i++) {
    pData.push({ life: 0, maxLife: 0.25, x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0 });
    pPos[i * 3 + 1] = -9999;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pMat = new THREE.PointsMaterial({
    size: Math.max(0.65, L * 0.048),
    map: getSoftParticleTexture(),
    vertexColors: true,
    transparent: true,
    alphaTest: 0.01,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const exhaustParticles = new THREE.Points(pGeo, pMat);
  exhaustParticles.frustumCulled = false;
  worldScene.add(exhaustParticles);

  // Smooth Camera-Facing Contrail Ribbons along flight trajectory (1 ribbon per outer nozzle, up to 4)
  const ribbonSockets = plumes.length > 4 ? [plumes[0], plumes[1], plumes[plumes.length - 2], plumes[plumes.length - 1]] : plumes;
  const nodesPerRibbon = 46;
  const ribbons = [];
  const ribbonMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });

  for (const pl of ribbonSockets) {
    const vCount = nodesPerRibbon * 2;
    const rPos = new Float32Array(vCount * 3);
    const rCol = new Float32Array(vCount * 3);
    const indices = [];
    for (let i = 0; i < nodesPerRibbon - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    rGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
    rGeo.setIndex(indices);
    const mesh = new THREE.Mesh(rGeo, ribbonMat);
    mesh.frustumCulled = false;
    worldScene.add(mesh);

    const history = [];
    for (let i = 0; i < nodesPerRibbon; i++) {
      history.push({ x: 0, y: -9999, z: 0, age: 99, maxAge: 0.7, active: false, od: 0 });
    }
    ribbons.push({ pl, mesh, rGeo, rPos, rCol, history, sampleAcc: 0 });
  }

  // Ignition Coherent Mach Shock Ring for [B] Phase Overdrive
  const machUniforms = { uProg: { value: 1.0 } };
  const machMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: machUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uProg;
      void main(){
        float r = length(vUv);
        if (r > 1.0 || r < 0.36) discard;
        float mainRing = exp(-pow((r - 0.88) / 0.032, 2.0));
        float innerWave = 0.48 * exp(-pow((r - 0.64) / 0.024, 2.0));
        float fade = pow(max(0.0, 1.0 - uProg), 1.35);
        vec3 col = mix(vec3(0.35, 1.15, 3.8), vec3(1.6, 3.8, 5.2), mainRing);
        gl_FragColor = vec4(col, (mainRing + innerWave) * fade * 0.78);
      }`,
  });
  const machMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), machMat);
  machMesh.visible = false;
  worldScene.add(machMesh);

  let machAge = 99, machMaxAge = 0.56, lastIgniteSeq = 0, odBlend = 0;
  let plumeStateBlend = 0, throatGlowBlend = 0, pCursor = 0, pSpawnAcc = 0;

  return {
    wakeLines: exhaustParticles,
    triggerMachRing() {
      shipAssembly.root.updateMatrixWorld(true);
      shipAssembly.root.getWorldQuaternion(tmpWorldQuat);
      machMesh.quaternion.copy(tmpWorldQuat);
      machMesh.scale.setScalar(L * 0.65);
      machAge = 0;
      machMesh.visible = true;
    },
    resetTrails() {
      for (const rb of ribbons) {
        for (const n of rb.history) { n.active = false; n.age = 99; }
      }
      for (let i = 0; i < pCount; i++) { pData[i].life = 0; pPos[i * 3 + 1] = -9999; }
      pGeo.attributes.position.needsUpdate = true;
    },
    update(flight, dt, elapsed, camera = null) {
      if ((flight.phaseIgniteSeq || 0) !== lastIgniteSeq) {
        lastIgniteSeq = flight.phaseIgniteSeq || 0;
        this.triggerMachRing();
      }
      odBlend = THREE.MathUtils.lerp(odBlend, flight.phaseOverdrive ? 1.0 : 0.0, Math.min(1, dt * 10.5));
      uOverdrive.value = odBlend;

      if (machAge < machMaxAge) {
        machAge += dt;
        const p = Math.min(1, machAge / machMaxAge);
        machUniforms.uProg.value = p;
        shipAssembly.root.getWorldQuaternion(tmpWorldQuat);
        tmpWorldPos.set(0, 0, aftZ + 0.25 + p * L * 0.55).applyQuaternion(tmpWorldQuat).add(flight.position);
        machMesh.position.copy(tmpWorldPos);
        machMesh.quaternion.copy(tmpWorldQuat);
        machMesh.scale.setScalar(L * (0.65 + 1.95 * (1.0 - Math.pow(1.0 - p, 2.1))));
        machMesh.visible = !flight.cockpitMode && p < 1.0;
      } else {
        machMesh.visible = false;
      }

      // Evaluate exact 4-State Propulsion Regime:
      // State 0: Stationary or reversing -> 100% extinguished
      // State 1: Slow micro-motion -> inner nozzle wall pale-blue glow only, no external plume/contrail
      // State 2: Normal cruise -> smooth deep-blue -> pale-cyan particle plume + contrail ribbons
      // State 3: [B] Overdrive -> elongated deep-blue -> pale-cyan plume + comet-scale contrail ribbons
      const fwdSpd = flight.forwardSpeed !== undefined ? flight.forwardSpeed : flight.speed;
      const thr = flight.throttle || 0;
      const isReversing = !flight.phaseOverdrive && fwdSpd < -0.55;
      const isStopped = !flight.phaseOverdrive && !flight.thrustHeld && fwdSpd <= 0.55 && thr < 0.08;

      let targetThroat = 0.0;
      let targetPlume = 0.0;
      if (flight.phaseOverdrive) {
        targetThroat = 1.0;
        targetPlume = 1.0;
      } else if (isReversing || isStopped) {
        targetThroat = 0.0;
        targetPlume = 0.0;
      } else if (fwdSpd <= 20.0 && thr < 0.36) {
        // State 1: Slow micro-motion — inner nozzle glow only
        targetThroat = THREE.MathUtils.clamp(0.28 + (Math.max(0, fwdSpd) / 20.0) * 0.42 + thr * 0.6, 0.22, 0.68);
        targetPlume = 0.0;
      } else {
        // State 2: Normal cruise propulsion
        targetThroat = 0.92;
        targetPlume = THREE.MathUtils.clamp((Math.max(thr * 32, fwdSpd) - 14.0) / 36.0, 0.35, 1.0);
      }

      throatGlowBlend = THREE.MathUtils.lerp(throatGlowBlend, targetThroat, Math.min(1, dt * 9.5));
      plumeStateBlend = THREE.MathUtils.lerp(plumeStateBlend, targetPlume, Math.min(1, dt * 9.0));

      uThrust.value = Math.max(thr, plumeStateBlend * 0.85);
      uPlumeAlpha.value = plumeStateBlend;

      const baseLen = L * (0.18 + 0.44 * Math.min(1.2, Math.max(thr, plumeStateBlend * 0.8))) * (1.0 + 1.55 * odBlend);
      const widthScale = (0.78 + 0.24 * plumeStateBlend) * (1.0 - 0.12 * odBlend);
      for (const p of plumes) {
        const visExt = !flight.cockpitMode && plumeStateBlend > 0.025;
        p.holder.visible = visExt;
        p.rootHalo.visible = visExt;
        p.throat.visible = !flight.cockpitMode && throatGlowBlend > 0.02;
        p.throatCore.visible = !flight.cockpitMode && throatGlowBlend > 0.02;

        p.throat.material.opacity = throatGlowBlend * (0.45 + 0.45 * plumeStateBlend);
        p.throat.material.color.setRGB(0.22 + 0.35 * odBlend, 0.68 + 0.85 * plumeStateBlend, 1.55 + 1.45 * plumeStateBlend);
        p.throatCore.material.opacity = throatGlowBlend * (0.28 + 0.62 * plumeStateBlend);
        p.throatCore.material.color.setRGB(0.16, 0.52 + 0.75 * plumeStateBlend, 1.65 + 1.85 * plumeStateBlend);

        if (visExt) {
          p.holder.scale.set(widthScale, widthScale, baseLen);
          const haloSize = p.sock.radius * (2.2 + 1.9 * plumeStateBlend + 1.5 * odBlend);
          p.rootHalo.scale.set(haloSize, haloSize, 1);
          p.rootHalo.material.opacity = plumeStateBlend * (0.26 + 0.24 * odBlend);
        }
      }

      // Update stripe-free ionized particle jet stream (deep blue -> pale cyan)
      shipAssembly.root.updateMatrixWorld(true);
      shipAssembly.root.getWorldQuaternion(tmpWorldQuat);
      const aft = tmpFlowDir.set(0, 0, 1).applyQuaternion(tmpWorldQuat);
      if (plumeStateBlend > 0.08 && !flight.cockpitMode) {
        pSpawnAcc += dt * (28 + 46 * plumeStateBlend + 48 * odBlend);
        while (pSpawnAcc >= 1.0) {
          pSpawnAcc -= 1.0;
          const pl = plumes[pCursor % plumes.length];
          pl.holder.getWorldPosition(tmpWorldPos);
          const pt = pData[pCursor % pCount];
          const eject = 18 + 34 * plumeStateBlend + 68 * odBlend;
          pt.x = tmpWorldPos.x; pt.y = tmpWorldPos.y; pt.z = tmpWorldPos.z;
          pt.vx = flight.velocity.x * 0.55 + aft.x * eject;
          pt.vy = flight.velocity.y * 0.55 + aft.y * eject;
          pt.vz = flight.velocity.z * 0.55 + aft.z * eject;
          pt.life = pt.maxLife = 0.16 + 0.12 * plumeStateBlend + 0.12 * odBlend;
          pCursor++;
        }
      }
      for (let i = 0; i < pCount; i++) {
        const pt = pData[i], b = i * 3;
        if (pt.life > 0) {
          pt.life -= dt;
          pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
          if (pt.life <= 0) {
            pPos[b + 1] = -9999;
          } else {
            const u = 1.0 - pt.life / pt.maxLife; // 0 near ship -> 1 at tip
            const fade = Math.pow(1.0 - u, 1.35);
            pPos[b] = pt.x; pPos[b + 1] = pt.y; pPos[b + 2] = pt.z;
            // Deep blue (0.14, 0.45, 2.2) -> Pale cyan (0.95, 2.65, 3.25)
            pCol[b] = THREE.MathUtils.lerp(0.15, 1.05 + 0.45 * odBlend, u) * fade;
            pCol[b + 1] = THREE.MathUtils.lerp(0.48, 2.65 + 0.95 * odBlend, u) * fade;
            pCol[b + 2] = THREE.MathUtils.lerp(2.25, 3.30 + 1.10 * odBlend, u) * fade;
          }
        }
      }
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;

      // Update Smooth Pale-Cyan Contrail Ribbons (normal cruise = sleek trail, [B] Overdrive = comet-scale long ribbon)
      const emitContrail = plumeStateBlend > 0.14 && fwdSpd > 10.0;
      const sampleStep = odBlend > 0.3 ? 0.014 : 0.020;
      const maxRibbonLife = THREE.MathUtils.lerp(0.68, 1.95, odBlend);
      const camPos = camera ? camera.position : tmpProj.set(flight.position.x, flight.position.y + 8, flight.position.z + 28);

      for (const rb of ribbons) {
        rb.pl.holder.getWorldPosition(tmpWorldPos);
        rb.sampleAcc += dt;
        const hist = rb.history;

        if (rb.sampleAcc >= sampleStep) {
          rb.sampleAcc = 0;
          for (let i = nodesPerRibbon - 1; i >= 1; i--) {
            const dst = hist[i], src = hist[i - 1];
            dst.x = src.x; dst.y = src.y; dst.z = src.z;
            dst.age = src.age; dst.maxAge = src.maxAge; dst.active = src.active; dst.od = src.od;
          }
          hist[0].x = tmpWorldPos.x; hist[0].y = tmpWorldPos.y; hist[0].z = tmpWorldPos.z;
          hist[0].age = 0; hist[0].maxAge = maxRibbonLife; hist[0].active = emitContrail; hist[0].od = odBlend;
        } else {
          // Lock head node seamlessly to live nozzle socket
          hist[0].x = tmpWorldPos.x; hist[0].y = tmpWorldPos.y; hist[0].z = tmpWorldPos.z;
          hist[0].active = emitContrail; hist[0].od = odBlend;
        }

        let anyVisible = false;
        for (let i = 0; i < nodesPerRibbon; i++) {
          const n = hist[i];
          if (i > 0 && n.active) {
            n.age += dt;
            if (n.age >= n.maxAge) n.active = false;
          }
          if (n.active) anyVisible = true;
        }

        rb.mesh.visible = anyVisible && !flight.cockpitMode;
        if (!rb.mesh.visible) continue;

        const baseHalfW = rb.pl.sock.radius * (0.48 + 0.52 * odBlend);
        for (let i = 0; i < nodesPerRibbon; i++) {
          const n = hist[i], prev = hist[Math.max(0, i - 1)], next = hist[Math.min(nodesPerRibbon - 1, i + 1)];
          const vIdx = i * 6;
          if (!n.active) {
            rb.rPos[vIdx] = n.x; rb.rPos[vIdx + 1] = n.y; rb.rPos[vIdx + 2] = n.z;
            rb.rPos[vIdx + 3] = n.x; rb.rPos[vIdx + 4] = n.y; rb.rPos[vIdx + 5] = n.z;
            rb.rCol[vIdx] = rb.rCol[vIdx + 1] = rb.rCol[vIdx + 2] = 0;
            rb.rCol[vIdx + 3] = rb.rCol[vIdx + 4] = rb.rCol[vIdx + 5] = 0;
            continue;
          }
          tmpTang.set(prev.x - next.x, prev.y - next.y, prev.z - next.z);
          if (tmpTang.lengthSq() < 1e-5) tmpTang.copy(aft).multiplyScalar(-1);
          else tmpTang.normalize();

          tmpView.set(camPos.x - n.x, camPos.y - n.y, camPos.z - n.z);
          if (tmpView.lengthSq() < 1e-4) tmpView.set(0, 1, 0);
          else tmpView.normalize();

          tmpSide.crossVectors(tmpTang, tmpView);
          if (tmpSide.lengthSq() < 1e-5) tmpSide.set(1, 0, 0);
          else tmpSide.normalize();

          const lifeFrac = Math.min(1, n.age / Math.max(0.05, n.maxAge));
          const taper = (1.0 - lifeFrac * 0.72) * baseHalfW * (0.75 + 0.45 * n.od);
          rb.rPos[vIdx] = n.x + tmpSide.x * taper;
          rb.rPos[vIdx + 1] = n.y + tmpSide.y * taper;
          rb.rPos[vIdx + 2] = n.z + tmpSide.z * taper;
          rb.rPos[vIdx + 3] = n.x - tmpSide.x * taper;
          rb.rPos[vIdx + 4] = n.y - tmpSide.y * taper;
          rb.rPos[vIdx + 5] = n.z - tmpSide.z * taper;

          // Smooth deep-blue at nozzle (lifeFrac ~ 0) -> luminous pale cyan along wake -> transparent tail
          const alpha = Math.pow(Math.max(0, 1.0 - lifeFrac), 1.55) * (0.38 + 0.48 * n.od) * plumeStateBlend;
          const rC = THREE.MathUtils.lerp(0.18, 0.85 + 0.45 * n.od, Math.min(1, lifeFrac * 3.2)) * alpha;
          const gC = THREE.MathUtils.lerp(0.62, 2.25 + 0.95 * n.od, Math.min(1, lifeFrac * 2.6)) * alpha;
          const bC = THREE.MathUtils.lerp(2.10, 2.85 + 1.15 * n.od, Math.min(1, lifeFrac * 2.2)) * alpha;
          rb.rCol[vIdx] = rb.rCol[vIdx + 3] = rC;
          rb.rCol[vIdx + 1] = rb.rCol[vIdx + 4] = gC;
          rb.rCol[vIdx + 2] = rb.rCol[vIdx + 5] = bC;
        }
        rb.rGeo.attributes.position.needsUpdate = true;
        rb.rGeo.attributes.color.needsUpdate = true;
      }
    },
    dispose() {
      worldScene.remove(exhaustParticles, machMesh);
      pGeo.dispose(); pMat.dispose();
      machMesh.geometry.dispose(); machMat.dispose();
      for (const rb of ribbons) {
        worldScene.remove(rb.mesh);
        rb.rGeo.dispose();
      }
      ribbonMat.dispose();
    },
  };
}

// Peripheral Relativistic Star-Streak Tunnel (annular r=13..34m around camera sightline so center stays 100% clear)
const tmpCamDir = new THREE.Vector3();
export function createOverdriveStarStreakSystem(worldScene, seed = 20261206) {
  const count = 128, rng = createSeededRng(seed ^ 0x5f3759df);
  const posArr = new Float32Array(count * 6), colArr = new Float32Array(count * 6), streaks = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + rng.range(-0.06, 0.06), rad = rng.range(13.5, 34.0);
    streaks.push({ c: Math.cos(ang) * rad, s: Math.sin(ang) * rad, z: rng.range(10, 96), spd: rng.range(0.84, 1.32) });
    const cHead = i % 3 === 0 ? [1.15, 2.15, 3.35] : [1.35, 2.85, 3.65];
    const cTail = [0.18, 0.45, 1.35];
    const b = i * 6;
    colArr[b] = cHead[0]; colArr[b + 1] = cHead[1]; colArr[b + 2] = cHead[2];
    colArr[b + 3] = cTail[0]; colArr[b + 4] = cTail[1]; colArr[b + 5] = cTail[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  const mat = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.visible = false;
  worldScene.add(lines);

  return {
    update(camera, flight, dt) {
      const vis = flight.overdriveVisual || 0;
      if (vis <= 0.02) { lines.visible = false; return; }
      lines.visible = true;
      mat.opacity = 0.62 * vis;

      camera.getWorldDirection(tmpCamDir);
      if (flight.speed > 12) tmpFlowDir.copy(flight.velocity).divideScalar(flight.speed);
      else tmpFlowDir.copy(tmpCamDir);

      tmpUpVec.set(0, 1, 0);
      if (Math.abs(tmpCamDir.dot(tmpUpVec)) > 0.94) tmpUpVec.set(1, 0, 0);
      tmpRight.crossVectors(tmpCamDir, tmpUpVec).normalize();
      tmpUpVec.crossVectors(tmpRight, tmpCamDir).normalize();

      const travel = (260 + flight.speed * 0.68) * dt;
      const len = (5.5 + Math.min(1.2, flight.speed / 440) * 14.5) * vis;
      const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;

      for (let i = 0; i < count; i++) {
        const st = streaks[i], b = i * 6;
        st.z -= travel * st.spd;
        if (st.z < 8) st.z += 88;
        const radialScale = 0.55 + st.z * 0.018;
        const ox = cx + (tmpRight.x * st.c + tmpUpVec.x * st.s) * radialScale + tmpCamDir.x * st.z;
        const oy = cy + (tmpRight.y * st.c + tmpUpVec.y * st.s) * radialScale + tmpCamDir.y * st.z;
        const oz = cz + (tmpRight.z * st.c + tmpUpVec.z * st.s) * radialScale + tmpCamDir.z * st.z;
        posArr[b] = ox; posArr[b + 1] = oy; posArr[b + 2] = oz;
        posArr[b + 3] = ox - tmpFlowDir.x * len;
        posArr[b + 4] = oy - tmpFlowDir.y * len;
        posArr[b + 5] = oz - tmpFlowDir.z * len;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

export function createRcsAttitudePuffSystem(shipAssembly) {
  const puffs = [], sc = shipAssembly.spec.length / 15.0;
  const baseMat = new THREE.MeshBasicMaterial({ color: 0xd9fbff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const rcs of shipAssembly.rcsSockets) {
    const coneGeo = new THREE.CylinderGeometry(0.06 * sc, 0.34 * sc, 1.5 * sc, 8, 1, true); coneGeo.translate(0, 0.75 * sc, 0);
    const mesh = new THREE.Mesh(coneGeo, baseMat.clone());
    mesh.position.fromArray(rcs.pos);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(rcs.dir[0], rcs.dir[1], rcs.dir[2]).normalize());
    mesh.visible = false; shipAssembly.root.add(mesh); puffs.push({ mesh, rcs });
  }
  return {
    update(flight, elapsed) {
      const yaw = flight.yawInput, pulse = 0.76 + 0.24 * Math.sin(elapsed * 52.0);
      for (const { mesh, rcs } of puffs) {
        if (flight.cockpitMode) { mesh.visible = false; continue; }
        const isFore = rcs.pos[2] < 0;
        const active = (yaw > 0.14 && ((rcs.side > 0 && isFore) || (rcs.side < 0 && !isFore))) || (yaw < -0.14 && ((rcs.side < 0 && isFore) || (rcs.side > 0 && !isFore))) || (flight.braking && isFore) || (Math.abs(flight.pitchInput) > 0.22 && isFore);
        mesh.visible = active;
        if (active) { mesh.material.opacity = 0.48 * pulse; mesh.scale.set(1, 0.8 + 0.4 * pulse, 1); }
      }
    },
  };
}

export function createFloatingCalloutManager(containerEl) {
  const items = [];
  return {
    spawn(worldPos, text, tone = 'cyan') {
      if (!containerEl) return;
      const el = document.createElement('div');
      el.className = tone === 'gold' ? 'callout-tag gold' : 'callout-tag'; el.textContent = text;
      containerEl.appendChild(el); items.push({ el, pos: worldPos.clone(), age: 0, maxAge: 2.1 });
    },
    update(camera, dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; it.age += dt; it.pos.y += 5.2 * dt;
        if (it.age >= it.maxAge) { it.el.remove(); items.splice(i, 1); continue; }
        tmpProj.copy(it.pos).project(camera);
        if (tmpProj.z > 1) { it.el.style.display = 'none'; continue; }
        it.el.style.display = 'block';
        it.el.style.left = `${((tmpProj.x * 0.5 + 0.5) * window.innerWidth).toFixed(1)}px`;
        it.el.style.top = `${((-tmpProj.y * 0.5 + 0.5) * window.innerHeight).toFixed(1)}px`;
        it.el.style.opacity = `${Math.min(1, (1 - it.age / it.maxAge) * 1.6).toFixed(2)}`;
      }
    },
    clear() { while (items.length) items.pop().el.remove(); },
  };
}
