// VFX #2 & Glow Suite: Radial additive bloom sprites, multi-nozzle plasma plumes, wake stream, RCS puffs & callouts.

import * as THREE from 'three';
import { createRadialGlowSprite, getRadialGlowTexture } from './shipMesh.js';

const tmpWorldPos = new THREE.Vector3();
const tmpWorldQuat = new THREE.Quaternion();
const tmpProj = new THREE.Vector3();

export { createRadialGlowSprite };

export function createThrusterPlumeRig(shipAssembly, worldScene) {
  const palette = shipAssembly.spec.palette;
  const plumes = [];

  const outerMat = new THREE.MeshBasicMaterial({ color: palette.plumeFull, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  for (const sock of shipAssembly.engineSockets) {
    const holder = new THREE.Group();
    holder.position.copy(sock.position);
    const outerGeo = new THREE.CylinderGeometry(sock.radius * 0.98, sock.radius * 0.08, 1.0, 12, 1, true);
    outerGeo.translate(0, -0.5, 0); outerGeo.rotateX(-Math.PI / 2);
    const coreGeo = new THREE.CylinderGeometry(sock.radius * 0.52, sock.radius * 0.04, 0.72, 10, 1, true);
    coreGeo.translate(0, -0.36, 0); coreGeo.rotateX(-Math.PI / 2);
    holder.add(new THREE.Mesh(outerGeo, outerMat), new THREE.Mesh(coreGeo, coreMat));
    const rootHalo = createRadialGlowSprite(palette.plumeFull, sock.radius * 5.2, sock.radius * 5.2, 0.85);
    rootHalo.position.copy(sock.position).add(new THREE.Vector3(0, 0, 0.18));
    shipAssembly.root.add(rootHalo, holder);
    plumes.push({ holder, sock, rootHalo });
  }

  // World-space trailing plasma wake particle pool
  const wakeCount = 84;
  const wakePos = new Float32Array(wakeCount * 3);
  const wakeData = [];
  for (let i = 0; i < wakeCount; i++) {
    wakeData.push({ life: 0, maxLife: 0.45, vx: 0, vy: 0, vz: 0 });
    wakePos[i * 3 + 1] = -9999;
  }
  const wakeGeo = new THREE.BufferGeometry();
  wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
  const wakeMat = new THREE.PointsMaterial({
    map: getRadialGlowTexture(),
    color: palette.plumeFull,
    size: 5.2,
    transparent: true,
    opacity: 0.64,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wakePoints = new THREE.Points(wakeGeo, wakeMat);
  wakePoints.frustumCulled = false;
  worldScene.add(wakePoints);

  let spawnCursor = 0;
  let spawnTimer = 0;
  const cIdle = new THREE.Color(palette.plumeIdle);
  const cFull = new THREE.Color(palette.plumeFull);
  const cBoost = new THREE.Color(palette.plumeBoost);

  return {
    wakePoints,
    update(flight, dt, elapsed) {
      const thr = Math.max(0.14, flight.throttle);
      const flicker = 0.92 + 0.14 * Math.sin(elapsed * 44.0);

      if (flight.boosting) {
        outerMat.color.copy(cBoost).lerp(cFull, 0.25);
      } else {
        outerMat.color.copy(cIdle).lerp(cFull, Math.min(1, thr));
      }
      wakeMat.color.copy(outerMat.color);
      outerMat.opacity = 0.42 + 0.48 * Math.min(1, thr);

      const baseLen = shipAssembly.spec.length * (0.14 + 0.56 * thr) * flicker;
      const widthScale = (0.82 + 0.36 * Math.min(1.3, thr)) * (0.96 + 0.06 * Math.cos(elapsed * 37.0));

      for (let i = 0; i < plumes.length; i++) {
        const p = plumes[i];
        p.holder.scale.set(widthScale, widthScale, baseLen);
        const haloSize = p.sock.radius * (4.2 + 4.4 * Math.min(1.35, thr)) * flicker;
        p.rootHalo.scale.set(haloSize, haloSize, 1);
        p.rootHalo.material.color.copy(outerMat.color);
        p.rootHalo.material.opacity = 0.45 + 0.48 * Math.min(1, thr);
      }

      // Emit world-space exhaust wake particles from nozzles
      spawnTimer += dt * (18 + thr * 68);
      shipAssembly.root.getWorldQuaternion(tmpWorldQuat);
      while (spawnTimer >= 1.0) {
        spawnTimer -= 1.0;
        const p = plumes[spawnCursor % plumes.length];
        p.holder.getWorldPosition(tmpWorldPos);
        const slot = wakeData[spawnCursor % wakeCount];
        const idx = (spawnCursor % wakeCount) * 3;
        wakePos[idx] = tmpWorldPos.x;
        wakePos[idx + 1] = tmpWorldPos.y;
        wakePos[idx + 2] = tmpWorldPos.z;

        const aft = new THREE.Vector3(0, 0, 1).applyQuaternion(tmpWorldQuat);
        const ejectSpeed = 24 + thr * 46;
        slot.vx = flight.velocity.x * 0.35 + aft.x * ejectSpeed + (Math.sin(spawnCursor * 12.7) * 3.2);
        slot.vy = flight.velocity.y * 0.35 + aft.y * ejectSpeed + (Math.cos(spawnCursor * 9.1) * 3.2);
        slot.vz = flight.velocity.z * 0.35 + aft.z * ejectSpeed;
        slot.maxLife = 0.34 + 0.18 * Math.min(1, thr);
        slot.life = slot.maxLife;
        spawnCursor++;
      }

      for (let i = 0; i < wakeCount; i++) {
        const s = wakeData[i];
        const idx = i * 3;
        if (s.life > 0) {
          s.life -= dt;
          wakePos[idx] += s.vx * dt;
          wakePos[idx + 1] += s.vy * dt;
          wakePos[idx + 2] += s.vz * dt;
          if (s.life <= 0) wakePos[idx + 1] = -9999;
        }
      }
      wakeGeo.attributes.position.needsUpdate = true;
    },
    dispose() {
      worldScene.remove(wakePoints);
      wakeGeo.dispose();
      wakeMat.dispose();
    },
  };
}

export function createRcsAttitudePuffSystem(shipAssembly) {
  const puffs = [];
  const baseMat = new THREE.MeshBasicMaterial({ color: 0xd9fbff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const rcs of shipAssembly.rcsSockets) {
    const coneGeo = new THREE.CylinderGeometry(0.12, 0.65, 2.4, 8, 1, true);
    coneGeo.translate(0, 1.2, 0);
    const mesh = new THREE.Mesh(coneGeo, baseMat.clone());
    mesh.position.fromArray(rcs.pos);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(rcs.dir[0], rcs.dir[1], rcs.dir[2]).normalize());
    mesh.visible = false;
    shipAssembly.root.add(mesh);
    puffs.push({ mesh, rcs });
  }
  return {
    update(flight, elapsed) {
      const yaw = flight.yawInput, pulse = 0.76 + 0.24 * Math.sin(elapsed * 52.0);
      for (const { mesh, rcs } of puffs) {
        const isFore = rcs.pos[2] < 0;
        const active = (yaw > 0.1 && ((rcs.side > 0 && isFore) || (rcs.side < 0 && !isFore))) ||
          (yaw < -0.1 && ((rcs.side < 0 && isFore) || (rcs.side > 0 && !isFore))) ||
          (flight.braking && isFore) || (Math.abs(flight.pitchInput) > 0.2 && isFore);
        mesh.visible = active;
        if (active) { mesh.material.opacity = 0.68 * pulse; mesh.scale.set(1, 0.8 + 0.45 * pulse, 1); }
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
      el.className = tone === 'gold' ? 'callout-tag gold' : 'callout-tag';
      el.textContent = text;
      containerEl.appendChild(el);
      items.push({ el, pos: worldPos.clone(), age: 0, maxAge: 2.1 });
    },
    update(camera, dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.age += dt; it.pos.y += 6.5 * dt;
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
