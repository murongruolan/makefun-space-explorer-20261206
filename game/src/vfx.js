// VFX #2: High-HDR nozzle plasma cores, slender shock-diamond dual-layer plumes, ion filament trails & RCS puffs.
import * as THREE from 'three';
import { createRadialGlowSprite } from './shipMesh.js';

const tmpWorldPos = new THREE.Vector3(), tmpWorldQuat = new THREE.Quaternion(), tmpProj = new THREE.Vector3();
export { createRadialGlowSprite };

export function createThrusterPlumeRig(shipAssembly, worldScene) {
  const palette = shipAssembly.spec.palette, plumes = [];
  const uTime = { value: 0 }, uThrust = { value: 0.5 }, uColOuter = { value: new THREE.Color(palette.plumeFull) };

  // Slender dual-layer shock-diamond plasma cone shader (smooth axial + radial feather, zero harsh edges)
  const sheathMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uTime, uThrust, uCol: uColOuter },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vN, vV; uniform float uTime, uThrust; uniform vec3 uCol;
      void main(){
        float t = 1.0 - vUv.y;
        float axial = smoothstep(0.0, 0.08, t) * pow(max(0.0, 1.0 - t), 1.85);
        float edge = pow(abs(dot(vN, vV)), 1.35);
        float shock = 0.78 + 0.22 * cos(t * 26.0 - uTime * 34.0);
        vec3 col = mix(uCol * 1.35, vec3(2.2, 4.2, 5.2), pow(max(0.0, 1.0 - t), 3.4));
        gl_FragColor = vec4(col, axial * edge * shock * (0.42 + 0.45 * min(1.2, uThrust)));
      }`,
  });
  const needleMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 4.8, 5.8), transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const throatMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 5.2, 6.2), toneMapped: false, side: THREE.DoubleSide });

  for (const sock of shipAssembly.engineSockets) {
    // High-HDR incandescent plasma throat disc inside nozzle bell
    const throat = new THREE.Mesh(new THREE.CircleGeometry(sock.radius * 0.84, 12), throatMat);
    throat.position.copy(sock.position).add(new THREE.Vector3(0, 0, -0.01));

    const holder = new THREE.Group();
    holder.position.copy(sock.position);
    const outerGeo = new THREE.CylinderGeometry(sock.radius * 0.86, sock.radius * 0.02, 1.0, 14, 1, true);
    outerGeo.translate(0, -0.5, 0); outerGeo.rotateX(-Math.PI / 2);
    const coreGeo = new THREE.CylinderGeometry(sock.radius * 0.38, sock.radius * 0.01, 0.58, 10, 1, true);
    coreGeo.translate(0, -0.29, 0); coreGeo.rotateX(-Math.PI / 2);
    holder.add(new THREE.Mesh(outerGeo, sheathMat), new THREE.Mesh(coreGeo, needleMat));

    const rootHalo = createRadialGlowSprite(palette.plumeFull, sock.radius * 2.8, sock.radius * 2.8, 0.42);
    rootHalo.material.toneMapped = false;
    rootHalo.position.copy(sock.position).add(new THREE.Vector3(0, 0, 0.04));
    shipAssembly.root.add(throat, rootHalo, holder);
    plumes.push({ holder, sock, rootHalo });
  }

  // Slender hair-thin ion filament streaks (replaces round blue bubble spheres completely!)
  const segCount = 36, linePos = new Float32Array(segCount * 6), lineData = [];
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
  const cIdle = new THREE.Color(palette.plumeIdle), cFull = new THREE.Color(palette.plumeFull), cBoost = new THREE.Color(palette.plumeBoost);

  return {
    wakeLines,
    update(flight, dt, elapsed) {
      uTime.value = elapsed;
      const thr = Math.max(0.14, flight.throttle), flicker = 0.94 + 0.08 * Math.sin(elapsed * 48.0);
      uThrust.value = thr;
      uColOuter.value.copy(flight.boosting ? cBoost : cIdle).lerp(cFull, flight.boosting ? 0.25 : Math.min(1, thr));
      lineMat.color.copy(uColOuter.value);
      lineMat.opacity = 0.08 + 0.16 * Math.min(1, thr);

      // Slender elongated jet length (0.18L idle -> 0.62L full thrust)
      const baseLen = shipAssembly.spec.length * (0.16 + 0.46 * thr) * flicker;
      const widthScale = (0.76 + 0.26 * Math.min(1.3, thr)) * (0.97 + 0.04 * Math.cos(elapsed * 41.0));
      for (const p of plumes) {
        p.holder.scale.set(widthScale, widthScale, baseLen);
        const haloSize = p.sock.radius * (2.4 + 2.2 * Math.min(1.35, thr)) * flicker;
        p.rootHalo.scale.set(haloSize, haloSize, 1);
        p.rootHalo.material.color.copy(uColOuter.value);
        p.rootHalo.material.opacity = 0.24 + 0.32 * Math.min(1, thr);
      }

      spawnTimer += dt * (14 + thr * 42);
      shipAssembly.root.getWorldQuaternion(tmpWorldQuat);
      const aft = new THREE.Vector3(0, 0, 1).applyQuaternion(tmpWorldQuat);
      while (spawnTimer >= 1.0) {
        spawnTimer -= 1.0;
        const p = plumes[spawnCursor % plumes.length];
        p.holder.getWorldPosition(tmpWorldPos);
        const s = lineData[spawnCursor % segCount];
        const eject = 22 + thr * 38;
        s.x = tmpWorldPos.x; s.y = tmpWorldPos.y; s.z = tmpWorldPos.z;
        s.vx = flight.velocity.x * 0.45 + aft.x * eject;
        s.vy = flight.velocity.y * 0.45 + aft.y * eject;
        s.vz = flight.velocity.z * 0.45 + aft.z * eject;
        s.life = s.maxLife = 0.18 + 0.12 * Math.min(1, thr);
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
            const tail = 0.028 * (s.life / s.maxLife);
            linePos[b] = s.x; linePos[b + 1] = s.y; linePos[b + 2] = s.z;
            linePos[b + 3] = s.x - s.vx * tail; linePos[b + 4] = s.y - s.vy * tail; linePos[b + 5] = s.z - s.vz * tail;
          }
        }
      }
      lineGeo.attributes.position.needsUpdate = true;
    },
    dispose() { worldScene.remove(wakeLines); lineGeo.dispose(); lineMat.dispose(); },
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
