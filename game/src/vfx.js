// VFX #2 & Overdrive VFX: HDR nozzle cores, Cherenkov Lance plumes, Ignition Mach Ring, Star-Streaks & RCS puffs.
import * as THREE from 'three';
import { createRadialGlowSprite } from './shipMesh.js';
import { createSeededRng } from './rng.js';

const tmpWorldPos = new THREE.Vector3(), tmpWorldQuat = new THREE.Quaternion(), tmpProj = new THREE.Vector3();
const tmpFlowDir = new THREE.Vector3(), tmpRight = new THREE.Vector3(), tmpUpVec = new THREE.Vector3();
export { createRadialGlowSprite };

export function createThrusterPlumeRig(shipAssembly, worldScene) {
  const palette = shipAssembly.spec.palette, plumes = [], L = shipAssembly.spec.length;
  const uTime = { value: 0 }, uThrust = { value: 0.5 }, uOverdrive = { value: 0 }, uColOuter = { value: new THREE.Color(palette.plumeFull) };

  // Dual-layer shock-diamond plasma cone -> morphs into 2.4x Cherenkov cyan-white / electric-violet lance in Overdrive
  const sheathMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uTime, uThrust, uOverdrive, uCol: uColOuter },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vN, vV; uniform float uTime, uThrust, uOverdrive; uniform vec3 uCol;
      void main(){
        float t = 1.0 - vUv.y;
        float axial = smoothstep(0.0, 0.07, t) * pow(max(0.0, 1.0 - t), mix(1.85, 1.32, uOverdrive));
        float edge = pow(abs(dot(vN, vV)), mix(1.35, 1.65, uOverdrive));
        float shock = 0.76 + 0.24 * cos(t * mix(26.0, 38.0, uOverdrive) - uTime * mix(34.0, 68.0, uOverdrive));
        vec3 regCol = mix(uCol * 1.35, vec3(2.2, 4.2, 5.2), pow(max(0.0, 1.0 - t), 3.4));
        vec3 cherCol = mix(vec3(2.15, 1.05, 5.65), vec3(3.2, 5.6, 7.2), pow(max(0.0, 1.0 - t), 1.9));
        vec3 col = mix(regCol, cherCol, uOverdrive);
        gl_FragColor = vec4(col, axial * edge * shock * (0.42 + 0.48 * min(1.35, uThrust) + 0.22 * uOverdrive));
      }`,
  });
  const needleMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 4.8, 5.8), transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const throatMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 5.2, 6.2), toneMapped: false, side: THREE.DoubleSide });

  let aftZ = L * 0.42;
  for (const sock of shipAssembly.engineSockets) {
    aftZ = Math.max(aftZ, sock.position.z);
    const throat = new THREE.Mesh(new THREE.CircleGeometry(sock.radius * 0.84, 12), throatMat);
    throat.position.copy(sock.position).add(new THREE.Vector3(0, 0, -0.01));

    const holder = new THREE.Group();
    holder.position.copy(sock.position);
    const outerGeo = new THREE.CylinderGeometry(sock.radius * 0.86, sock.radius * 0.02, 1.0, 14, 1, true);
    outerGeo.translate(0, -0.5, 0); outerGeo.rotateX(-Math.PI / 2);
    const coreGeo = new THREE.CylinderGeometry(sock.radius * 0.38, sock.radius * 0.01, 0.62, 10, 1, true);
    coreGeo.translate(0, -0.31, 0); coreGeo.rotateX(-Math.PI / 2);
    holder.add(new THREE.Mesh(outerGeo, sheathMat), new THREE.Mesh(coreGeo, needleMat));

    const rootHalo = createRadialGlowSprite(palette.plumeFull, sock.radius * 2.8, sock.radius * 2.8, 0.42);
    rootHalo.material.toneMapped = false;
    rootHalo.position.copy(sock.position).add(new THREE.Vector3(0, 0, 0.04));
    shipAssembly.root.add(throat, rootHalo, holder);
    plumes.push({ holder, sock, rootHalo });
  }

  // Ignition Coherent Mach Shock Ring (crisp thin double-harmonic ring around aft propulsion section)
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
        vec3 col = mix(vec3(1.5, 1.0, 4.2), vec3(2.2, 4.4, 6.2), mainRing);
        gl_FragColor = vec4(col, (mainRing + innerWave) * fade * 0.78);
      }`,
  });
  const machMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), machMat);
  machMesh.visible = false;
  worldScene.add(machMesh);
  const machOffset = new THREE.Vector3();
  let machAge = 99, machMaxAge = 0.56, lastIgniteSeq = 0, odBlend = 0;

  // Slender hair-thin ion filament streaks
  const segCount = 40, linePos = new Float32Array(segCount * 6), lineData = [];
  for (let i = 0; i < segCount; i++) {
    lineData.push({ life: 0, maxLife: 0.24, x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0 });
    linePos[i * 6 + 1] = linePos[i * 6 + 4] = -9999;
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: palette.plumeFull, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const wakeLines = new THREE.LineSegments(lineGeo, lineMat);
  wakeLines.frustumCulled = false;
  worldScene.add(wakeLines);

  let spawnCursor = 0, spawnTimer = 0;
  const cIdle = new THREE.Color(palette.plumeIdle), cFull = new THREE.Color(palette.plumeFull);
  const cBoost = new THREE.Color(palette.plumeBoost), cCherenkov = new THREE.Color(0x9a78ff);
  const cNeedleNorm = new THREE.Color(2.4, 4.8, 5.8), cNeedleOd = new THREE.Color(3.2, 4.6, 7.4);

  return {
    wakeLines,
    triggerMachRing(flight) {
      shipAssembly.root.updateMatrixWorld(true);
      shipAssembly.root.getWorldQuaternion(tmpWorldQuat);
      machOffset.set(0, 0, aftZ + 0.25);
      machMesh.quaternion.copy(tmpWorldQuat);
      machMesh.scale.setScalar(L * 0.65);
      machAge = 0;
      machMesh.visible = true;
    },
    update(flight, dt, elapsed) {
      uTime.value = elapsed;
      if ((flight.phaseIgniteSeq || 0) !== lastIgniteSeq) {
        lastIgniteSeq = flight.phaseIgniteSeq || 0;
        this.triggerMachRing(flight);
      }
      odBlend = THREE.MathUtils.lerp(odBlend, flight.phaseOverdrive ? 1.0 : 0.0, Math.min(1, dt * 11.0));
      uOverdrive.value = odBlend;

      if (machAge < machMaxAge) {
        machAge += dt;
        const p = Math.min(1, machAge / machMaxAge);
        machUniforms.uProg.value = p;
        shipAssembly.root.getWorldQuaternion(tmpWorldQuat);
        tmpWorldPos.set(0, 0, aftZ + 0.25 + p * L * 0.55).applyQuaternion(tmpWorldQuat).add(flight.position);
        machMesh.position.copy(tmpWorldPos);
        machMesh.quaternion.copy(tmpWorldQuat);
        const ringScale = L * (0.65 + 1.95 * (1.0 - Math.pow(1.0 - p, 2.1)));
        machMesh.scale.setScalar(ringScale);
        machMesh.visible = !flight.cockpitMode && p < 1.0;
      } else {
        machMesh.visible = false;
      }

      const thr = Math.max(0.14, flight.throttle), flicker = 0.94 + 0.08 * Math.sin(elapsed * 48.0);
      uThrust.value = thr;
      uColOuter.value.copy(flight.boosting ? cBoost : cIdle).lerp(cFull, flight.boosting ? 0.25 : Math.min(1, thr)).lerp(cCherenkov, odBlend * 0.65);
      needleMat.color.copy(cNeedleNorm).lerp(cNeedleOd, odBlend);
      lineMat.color.copy(uColOuter.value);
      lineMat.opacity = 0.08 + 0.18 * Math.min(1, thr) + 0.18 * odBlend;

      // Cherenkov Lance Plume: focuses radially and elongates to 2.4x during Phase Overdrive
      const baseLen = L * (0.16 + 0.46 * Math.min(1.15, thr)) * (1.0 + 1.40 * odBlend) * flicker;
      const widthScale = (0.76 + 0.26 * Math.min(1.3, thr)) * (1.0 - 0.18 * odBlend) * (0.97 + 0.04 * Math.cos(elapsed * 41.0));
      for (const p of plumes) {
        p.holder.visible = !flight.cockpitMode;
        p.rootHalo.visible = !flight.cockpitMode;
        p.holder.scale.set(widthScale, widthScale, baseLen);
        const haloSize = p.sock.radius * (2.4 + 2.2 * Math.min(1.35, thr) + 1.6 * odBlend) * flicker;
        p.rootHalo.scale.set(haloSize, haloSize, 1);
        p.rootHalo.material.color.copy(uColOuter.value);
        p.rootHalo.material.opacity = 0.24 + 0.32 * Math.min(1, thr) + 0.22 * odBlend;
      }

      spawnTimer += dt * (14 + thr * 42 + odBlend * 36);
      shipAssembly.root.getWorldQuaternion(tmpWorldQuat);
      const aft = new THREE.Vector3(0, 0, 1).applyQuaternion(tmpWorldQuat);
      while (spawnTimer >= 1.0) {
        spawnTimer -= 1.0;
        const p = plumes[spawnCursor % plumes.length];
        p.holder.getWorldPosition(tmpWorldPos);
        const s = lineData[spawnCursor % segCount];
        const eject = 22 + thr * 38 + odBlend * 65;
        s.x = tmpWorldPos.x; s.y = tmpWorldPos.y; s.z = tmpWorldPos.z;
        s.vx = flight.velocity.x * 0.45 + aft.x * eject;
        s.vy = flight.velocity.y * 0.45 + aft.y * eject;
        s.vz = flight.velocity.z * 0.45 + aft.z * eject;
        s.life = s.maxLife = 0.18 + 0.12 * Math.min(1, thr) + 0.08 * odBlend;
        spawnCursor++;
      }
      for (let i = 0; i < segCount; i++) {
        const s = lineData[i], b = i * 6;
        if (s.life > 0) {
          s.life -= dt;
          s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
          if (s.life <= 0) {
            linePos[b + 1] = linePos[b + 4] = -9999;
          } else {
            const tail = (0.028 + 0.022 * odBlend) * (s.life / s.maxLife);
            linePos[b] = s.x; linePos[b + 1] = s.y; linePos[b + 2] = s.z;
            linePos[b + 3] = s.x - s.vx * tail; linePos[b + 4] = s.y - s.vy * tail; linePos[b + 5] = s.z - s.vz * tail;
          }
        }
      }
      lineGeo.attributes.position.needsUpdate = true;
    },
    dispose() {
      worldScene.remove(wakeLines, machMesh);
      lineGeo.dispose(); lineMat.dispose();
      machMesh.geometry.dispose(); machMat.dispose();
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
    const cHead = i % 3 === 0 ? [1.45, 1.75, 3.35] : [1.55, 2.85, 3.65];
    const cTail = [0.35, 0.25, 1.05];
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
        const active = (yaw > 0.1 && ((rcs.side > 0 && isFore) || (rcs.side < 0 && !isFore))) || (yaw < -0.1 && ((rcs.side < 0 && isFore) || (rcs.side > 0 && !isFore))) || (flight.braking && isFore) || (Math.abs(flight.pitchInput) > 0.2 && isFore);
        mesh.visible = active;
        if (active) { mesh.material.opacity = 0.52 * pulse; mesh.scale.set(1, 0.8 + 0.4 * pulse, 1); }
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
