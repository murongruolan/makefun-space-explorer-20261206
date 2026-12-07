// VFX #1: Segmented Heavy Industrial Truss Stargate (236m), 4 Giant Emitter Arms, Starry Vortex & Scale Buoys.
import * as THREE from 'three';
import { createRadialGlowSprite, sharedShipRimUniform } from './render/glbLoader.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from './modelRegistry.js';

export function createStargateEventHorizonShader(initialActive = true) {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uActivation: { value: initialActive ? 1.0 : 0.0 } },
    vertexShader: `varying vec2 vC; void main(){ vC=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vC; uniform float uTime, uActivation;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float v=0.0,a=0.52; for(int i=0;i<4;i++){ v+=a*n2(p); p*=2.14; a*=0.5; } return v; }
      void main(){
        float r = length(vC);
        if (r > 1.0 || uActivation < 0.02) discard;
        float tw = atan(vC.y, vC.x) + (1.12 - r) * 4.4 - uTime * 0.95;
        vec2 pu = vec2(cos(tw), sin(tw)) * (r * 3.8) + vec2(uTime * 0.16, -uTime * 0.12);
        float sA = fbm(pu * 2.2), sB = fbm(pu * 5.0 - vec2(uTime * 0.35));
        float rip = sin(r * 36.0 - uTime * 3.4 + sA * 4.2) * 0.5 + 0.5;
        float rim = smoothstep(0.80, 0.99, r);
        float eye = smoothstep(0.22, 0.0, r);
        // Subtle refracted micro-stars inside gravitational aperture
        float star = smoothstep(0.965, 0.995, n2(pu * 18.0));
        vec3 col = mix(vec3(0.01, 0.04, 0.09), vec3(0.08, 0.42, 0.66), clamp(sA * 0.62 + rip * 0.22, 0.0, 1.0));
        col += vec3(0.38, 0.86, 1.08) * (rim * 0.72 + eye * 0.28 + sB * 0.12) + vec3(0.9, 0.96, 1.0) * star * 0.55;
        float alpha = (1.0 - smoothstep(0.96, 1.0, r)) * (0.05 + 0.44 * rim + 0.14 * sA + 0.08 * eye) * uActivation;
        gl_FragColor = vec4(col * uActivation, alpha);
      }`,
  });
}

function addRim(mat, key) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = sharedShipRimUniform;
    shader.fragmentShader = `uniform vec3 uRimColor;\n` + shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `gl_FragColor.rgb += uRimColor * pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 3.6) * 0.52;\n#include <tonemapping_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `gate_${key}`;
  return mat;
}

export function buildAstralConduitStargate(gateSpec) {
  const R = 118, root = new THREE.Group();
  root.position.fromArray(gateSpec.position);
  root.rotation.y = gateSpec.rotationY || 0;

  const glbClone = MODEL_REGISTRY.stargate?.source === 'glb' ? getRegisteredGlbClone('stargate') : null;
  const armorMat = addRim(new THREE.MeshStandardMaterial({ color: 0x3b434e, metalness: 0.80, roughness: 0.36 }), 'armor');
  const darkSteelMat = addRim(new THREE.MeshStandardMaterial({ color: 0x1e232a, metalness: 0.86, roughness: 0.32 }), 'steel');
  const bronzeMat = addRim(new THREE.MeshStandardMaterial({ color: 0x9c7840, metalness: 0.86, roughness: 0.28 }), 'bronze');
  const maintStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 1.0), toneMapped: false });
  const warnBeaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.2, 0.15), toneMapped: false });
  const focalGlowMat = new THREE.MeshBasicMaterial({
    color: gateSpec.active ? new THREE.Color(0.9, 2.8, 3.5) : new THREE.Color(2.2, 0.7, 0.2), toneMapped: false,
  });

  const focalCoords = [];
  const warnSprites = [];
  const tipHalos = [];
  if (glbClone) {
    root.add(glbClone);
    glbClone.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    const tmpW = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const emNode = glbClone.getObjectByName(`EMITTER_${i}`);
      let lx, ly, lz = 0;
      if (emNode) {
        const pLocal = root.worldToLocal(emNode.getWorldPosition(tmpW.set(0, 0, 0)));
        lx = pLocal.x; ly = pLocal.y; lz = pLocal.z;
      } else {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        lx = Math.cos(ang) * 70.0; ly = Math.sin(ang) * 70.0;
      }
      const tipHalo = createRadialGlowSprite(gateSpec.active ? 0x56eeff : 0xff8630, 18, 18, 0.78);
      tipHalo.position.set(lx, ly, lz);
      root.add(tipHalo);
      tipHalos.push(tipHalo);
      focalCoords.push([lx, ly]);
    }
  } else {
    // Skeletal carrier truss rings (twin forward/aft structural rails + cross-bracing)
    for (const zOff of [-6.5, 6.5]) {
      const railOut = new THREE.Mesh(new THREE.TorusGeometry(R * 1.11, 1.6, 8, 72), darkSteelMat);
      const railIn = new THREE.Mesh(new THREE.TorusGeometry(R * 0.95, 1.4, 8, 72), darkSteelMat);
      railOut.position.z = railIn.position.z = zOff;
      root.add(railOut, railIn);
    }

    // 18 Segmented Industrial Armor Blocks with visible inter-segment gaps, truss ribs & maintenance lights
    const SEGMENTS = 18;
    for (let i = 0; i < SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2;
      const seg = new THREE.Group();
      seg.position.set(Math.cos(a) * R * 1.03, Math.sin(a) * R * 1.03, 0);
      seg.rotation.z = a;

      const blk = new THREE.Mesh(new THREE.BoxGeometry(15.5, 31.0, 15.0), i % 3 === 0 ? darkSteelMat : armorMat);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(5.5, 26.0, 17.5), i % 3 === 0 ? bronzeMat : darkSteelMat);
      cap.position.x = 7.2;
      const trussStrut = new THREE.Mesh(new THREE.BoxGeometry(19.0, 3.2, 11.0), darkSteelMat);
      trussStrut.position.y = 17.2;
      seg.add(blk, cap, trussStrut);

      const mLight = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9.5, 1.8), maintStripMat);
      mLight.position.set(-7.9, 0, (i % 2 === 0 ? 1 : -1) * 3.2);
      seg.add(mLight);

      if (i % 3 === 0) {
        for (let f = -1; f <= 1; f++) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(11.0, 1.4, 12.0), darkSteelMat);
          fin.position.set(13.5, f * 6.5, 0);
          seg.add(fin);
        }
      }
      root.add(seg);
    }

    for (const side of [-1, 1]) {
      const pyl = new THREE.Group();
      pyl.position.set(side * R * 1.16, 0, 0);
      pyl.add(new THREE.Mesh(new THREE.BoxGeometry(22, 74, 28), darkSteelMat));
      const rib = new THREE.Mesh(new THREE.BoxGeometry(26, 18, 32), armorMat);
      pyl.add(rib);
      root.add(pyl);
    }

    // 4 Massive Inward-Pointing Emitter Cantilever Arms (procedural fallback only)
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const arm = new THREE.Group();
      arm.position.set(Math.cos(ang) * R * 1.01, Math.sin(ang) * R * 1.01, 0);
      arm.rotation.z = ang - Math.PI / 2;

      const baseHousing = new THREE.Mesh(new THREE.BoxGeometry(15.0, 20.0, 19.0), darkSteelMat);
      baseHousing.position.y = -5.0;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(8.6, 30.0, 11.0), armorMat);
      shaft.position.y = -22.0;
      const collar = new THREE.Mesh(new THREE.BoxGeometry(11.0, 5.5, 13.0), bronzeMat);
      collar.position.y = -34.0;
      const focalTip = new THREE.Mesh(new THREE.OctahedronGeometry(3.5, 1), focalGlowMat);
      focalTip.position.y = -40.5;
      const tipHalo = createRadialGlowSprite(gateSpec.active ? 0x56eeff : 0xff8630, 18, 18, 0.75);
      tipHalo.position.y = -40.5;
      tipHalos.push(tipHalo);

      const warnOrb = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), warnBeaconMat);
      warnOrb.position.set(0, -10.0, 10.2);
      const warnGlow = createRadialGlowSprite(0xff2a2a, 10.5, 10.5, 0.82);
      warnGlow.position.copy(warnOrb.position);
      warnSprites.push({ glow: warnGlow, phase: i * 0.8 });

      arm.add(baseHousing, shaft, collar, focalTip, tipHalo, warnOrb, warnGlow);
      root.add(arm);
      focalCoords.push([Math.cos(ang) * (R * 1.01 - 40.5), Math.sin(ang) * (R * 1.01 - 40.5)]);
    }
  }

  // 2 Micro Navigation Scale Buoys stationed ahead of aperture (unmistakable 236m colossal scale cues!)
  const buoyGlows = [];
  for (const side of [-1, 1]) {
    const buoy = new THREE.Group();
    buoy.position.set(side * (R * 1.18), -R * 0.28, 56);
    buoy.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 4.8, 6), armorMat));
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 0.35), bronzeMat);
    crossBar.position.y = 1.6;
    const bHex = side < 0 ? 0xff3b3b : 0x38ff88;
    const bSp = createRadialGlowSprite(bHex, 5.5, 5.5, 0.82);
    bSp.position.y = 2.8;
    buoy.add(crossBar, bSp);
    root.add(buoy);
    buoyGlows.push(bSp);
  }

  const horizonMat = createStargateEventHorizonShader(gateSpec.active);
  const horizonRadius = glbClone ? 99.5 : R * 0.95;
  root.add(new THREE.Mesh(new THREE.CircleGeometry(horizonRadius, 72), horizonMat));

  // Restrained focal electrical arcs from the 4 giant emitter arms
  const segs = 6, boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * segs * 6), 3));
  const lightningMesh = new THREE.LineSegments(boltGeo, new THREE.LineBasicMaterial({
    color: 0x8ef6ff, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending,
  }));
  lightningMesh.visible = gateSpec.active;
  const gateLight = new THREE.PointLight(gateSpec.active ? 0x4ee8ff : 0xff7828, gateSpec.active ? 2.2 : 0.5, 420, 1.4);
  root.add(lightningMesh, gateLight);

  let activation = gateSpec.active ? 1.0 : 0.0;
  return {
    root, data: gateSpec, apertureRadius: glbClone ? 99.0 : R * 0.86,
    ignite() {
      gateSpec.active = true;
      focalGlowMat.color.setRGB(0.9, 2.8, 3.5);
      for (const th of tipHalos) th.material.color.setHex(0x56eeff);
      gateLight.color.setHex(0x4ee8ff); gateLight.intensity = 2.4;
      lightningMesh.visible = true;
    },
    update(dt, elapsed) {
      activation = THREE.MathUtils.lerp(activation, gateSpec.active ? 1.0 : 0.0, Math.min(1, dt * 3.5));
      horizonMat.uniforms.uTime.value = elapsed;
      horizonMat.uniforms.uActivation.value = activation;

      for (const w of warnSprites) {
        w.glow.material.opacity = 0.22 + 0.68 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 2.8 + w.phase), 3.0);
      }
      buoyGlows.forEach((b, idx) => {
        b.material.opacity = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 3.6 + idx * 1.5));
      });

      if (gateSpec.active) {
        lightningMesh.visible = true;
        const arr = boltGeo.attributes.position.array;
        let ptr = 0;
        for (let b = 0; b < 4; b++) {
          const [sx, sy] = focalCoords[b];
          const ta = (b / 4) * Math.PI * 2 + Math.sin(elapsed * 2.1 + b) * 0.5;
          const tr = 14 + 18 * (0.5 + 0.5 * Math.sin(elapsed * 3.8 + b * 1.7));
          const ex = Math.cos(ta) * tr, ey = Math.sin(ta) * tr;
          let px = sx, py = sy, pz = 0;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs, jit = s < segs ? (1 - Math.abs(t - 0.5)) * 6.5 : 0;
            const nx = sx + (ex - sx) * t + Math.sin(elapsed * 29 + b * 7.3 + s * 3.1) * jit;
            const ny = sy + (ey - sy) * t + Math.cos(elapsed * 25 + b * 5.1 + s * 4.7) * jit;
            const nz = Math.sin(elapsed * 21 + b + s) * jit * 0.45;
            arr[ptr++] = px; arr[ptr++] = py; arr[ptr++] = pz;
            arr[ptr++] = nx; arr[ptr++] = ny; arr[ptr++] = nz;
            px = nx; py = ny; pz = nz;
          }
        }
        boltGeo.attributes.position.needsUpdate = true;
      }
    },
  };
}

export function createWarpJumpTunnel() {
  const n = 160, pos = new Float32Array(n * 6), col = new Float32Array(n * 6), seeds = [];
  for (let i = 0; i < n; i++) {
    seeds.push({ ang: (i / n) * Math.PI * 2 + (i % 7) * 0.13, rad: 4 + (i % 11) * 2.1, zOff: -((i * 19) % 180) });
    const c = i % 3 === 0 ? [0.75, 0.55, 1.0] : [0.35, 0.92, 1.0];
    for (let v = 0; v < 2; v++) { const k = (i * 2 + v) * 3; col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2]; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.visible = false; mesh.frustumCulled = false;
  return {
    mesh,
    update(camera, progress, elapsed) {
      if (progress <= 0) { mesh.visible = false; return; }
      mesh.visible = true;
      mesh.position.copy(camera.position); mesh.quaternion.copy(camera.quaternion);
      const env = Math.sin(progress * Math.PI), len = 22 + 54 * env, arr = geo.attributes.position.array;
      mat.opacity = 0.88 * env;
      for (let i = 0; i < n; i++) {
        const s = seeds[i], z = -180 + ((s.zOff + elapsed * 460) % 190);
        const x = Math.cos(s.ang + elapsed * 1.4) * s.rad, y = Math.sin(s.ang + elapsed * 1.4) * s.rad, b = i * 6;
        arr[b] = x; arr[b + 1] = y; arr[b + 2] = z; arr[b + 3] = x; arr[b + 4] = y; arr[b + 5] = z + len;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
