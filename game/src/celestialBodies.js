// Celestial bodies: 3D-normal realistic planets, relativistic Doppler singularities, craggy ore veins & subtle field arcs.
import * as THREE from 'three';
import { createSeededRng, fbmNoise2D } from './rng.js';
import { createRadialGlowSprite } from './shipMesh.js';
import { createRealisticPlanetAssembly } from './render/planetShader.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from './modelRegistry.js';

export function buildCelestialBodyMesh(spec, seed = 2026, sunDir = null) {
  const root = new THREE.Group();
  root.position.fromArray(spec.position);
  let accretionUniforms = null, planetRig = null, pulsarPivot = null;

  if (spec.kind === 'singularity') {
    const ehRadius = spec.radius;
    const outer = spec.accretionOuter || 600;
    root.add(new THREE.Mesh(new THREE.SphereGeometry(ehRadius, 56, 40), new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false })));

    // 1. Equatorial relativistic Doppler-beamed accretion disk (front half crosses shadow; back half occluded by black sphere)
    accretionUniforms = {
      uTime: { value: 0 },
      uEhRadius: { value: ehRadius },
      uDiskNormal: { value: new THREE.Vector3(0, 1, 0) },
    };
    const diskMat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: accretionUniforms,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        varying vec2 vUv; uniform float uTime;
        float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float r = length(vUv);
          if (r < 0.285 || r > 1.0) discard;
          float ang = atan(vUv.y, vUv.x);
          float swirl = n2(vec2(r * 20.0, ang * 3.5 - r * 15.0 + uTime * 1.85)) * 0.62
                      + n2(vec2(r * 42.0, ang * 7.0 - r * 26.0 + uTime * 3.1)) * 0.38;
          float ringlets = 0.72 + 0.28 * sin(r * 86.0 - swirl * 4.2);
          float doppler = 0.32 + 1.62 * pow(0.5 + 0.5 * cos(ang + 0.45), 1.85);
          float innerHot = smoothstep(0.54, 0.29, r);
          float radialEnv = smoothstep(0.285, 0.335, r) * (1.0 - smoothstep(0.52, 1.0, r));
          vec3 col = mix(vec3(0.52, 0.10, 0.02), vec3(1.15, 0.52, 0.11), smoothstep(0.94, 0.42, r));
          col = mix(col, vec3(2.45, 2.05, 1.48), innerHot * (0.45 + 0.55 * clamp(doppler * 0.52, 0.0, 1.0)));
          float alpha = radialEnv * (0.38 + 0.62 * swirl) * ringlets;
          gl_FragColor = vec4(col * doppler, clamp(alpha, 0.0, 0.96));
        }`,
    });
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(outer * 2, outer * 2), diskMat);
    disk.rotation.set(Math.PI / 2 - 0.30, 0, 0.18);
    accretionUniforms.uDiskNormal.value.set(0, 0, 1).applyEuler(disk.rotation).normalize();
    root.add(disk);

    // 2. View-aligned gravitational Einstein lens halo + razor-thin platinum Photon Ring (zero flat-plane intersection crease!)
    const einsteinMat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: accretionUniforms,
      vertexShader: `
        varying vec2 vP;
        uniform float uEhRadius;
        uniform vec3 uDiskNormal;
        void main(){
          vec3 cPos = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float dist = length(cPos);
          vec3 dirFromEye = cPos / max(dist, 0.001);
          vec3 diskNView = normalize(mat3(modelViewMatrix) * uDiskNormal);
          vec3 rightAxis = cross(diskNView, dirFromEye);
          float rLen = length(rightAxis);
          rightAxis = rLen > 1e-4 ? (rightAxis / rLen) : vec3(1.0, 0.0, 0.0);
          vec3 upAxis = cross(dirFromEye, rightAxis);
          float dShift = min(uEhRadius * 0.34, dist * 0.25);
          float tanCone = uEhRadius / sqrt(max(1.0, dist * dist - uEhRadius * uEhRadius));
          float rOnPlane = max(1.0, (dist - dShift) * tanCone);
          vP = position.xy / rOnPlane;
          vec3 wp = cPos - dirFromEye * dShift + rightAxis * position.x + upAxis * position.y;
          gl_Position = projectionMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vP;
        uniform float uTime;
        float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float r = length(vP);
          if (r < 0.994 || r > 2.55) discard;
          float ang = atan(vP.y, vP.x);
          // Approaching side Doppler boost seamlessly matches 3D equatorial disk
          float doppler = 0.38 + 1.52 * pow(0.5 + 0.5 * cos(vP.x * 0.75 - 0.55), 1.75);

          // Razor-sharp 360-degree platinum-gold n=1 Photon Ring hugging the pure-black event horizon shadow
          float photonCore = exp(-pow((r - 1.015) / 0.016, 2.0));
          float photonHalo = exp(-pow((r - 1.038) / 0.048, 2.0)) * 0.34;
          vec3 photonCol = mix(vec3(1.65, 0.88, 0.32), vec3(3.45, 3.05, 2.50), clamp(doppler * 0.56, 0.0, 1.0));
          vec3 emit = photonCol * (photonCore + photonHalo);

          // Gravitationally warped upper & lower Einstein accretion arches bending smoothly over/under the black shadow
          float poleMask = pow(abs(sin(ang)), 1.32);
          float asym = vP.y >= 0.0 ? 1.0 : 0.76;
          float span = 1.03 + 0.92 * asym * poleMask;
          float archEnv = smoothstep(0.998, 1.045, r) * exp(-pow(max(0.0, r - 1.045) / max(0.07, span - 1.01), 1.78)) * poleMask;
          float flow = n2(vec2(r * 13.5, ang * 4.0 - uTime * 1.65)) * 0.64 + n2(vec2(r * 28.0, ang * 8.0 + uTime * 2.4)) * 0.36;
          float hotInner = smoothstep(1.52, 1.03, r);
          vec3 archCol = mix(vec3(0.56, 0.11, 0.02), vec3(1.18, 0.54, 0.12), smoothstep(1.95, 1.16, r));
          archCol = mix(archCol, vec3(2.35, 1.92, 1.35), hotInner * 0.72);
          emit += archCol * archEnv * (0.46 + 0.54 * flow) * doppler * 1.08;

          float alpha = clamp(photonCore + photonHalo + archEnv * 0.92, 0.0, 0.98);
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(emit, alpha);
        }`,
    });
    const einsteinHalo = new THREE.Mesh(new THREE.PlaneGeometry(outer * 1.85, outer * 1.85), einsteinMat);
    einsteinHalo.frustumCulled = false;
    root.add(einsteinHalo);

    pulsarPivot = new THREE.Group();
    const pulsarBody = new THREE.Group(), jetMat = createSoftBeamMaterial(0x3bd8ff, 0xe8ffff, 0.36);
    pulsarBody.position.set(outer * 0.72, 92, -64);
    pulsarBody.add(new THREE.Mesh(new THREE.SphereGeometry(12, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.4, 2.8), toneMapped: false })));
    for (const dir of [-1, 1]) {
      for (const rotY of [0, Math.PI / 2]) {
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(24, 240), jetMat);
        beam.position.y = dir * 118; beam.rotation.y = rotY; if (dir < 0) beam.rotation.z = Math.PI;
        pulsarBody.add(beam);
      }
    }
    pulsarPivot.userData.jetMat = jetMat;
    pulsarPivot.add(pulsarBody);
    root.add(pulsarPivot);
  } else {
    planetRig = createRealisticPlanetAssembly(spec, sunDir || new THREE.Vector3(-0.42, 0.25, -0.87), seed + Math.floor(spec.radius * 13));
    root.add(planetRig.group);
  }

  const slingshotRing = spec.slingshotRadius ? createSlingshotCorridorRing(spec.slingshotRadius, spec.kind === 'singularity' ? 0xffb84a : 0x52eeff) : null;
  if (slingshotRing) root.add(slingshotRing);

  return {
    root, data: spec,
    update(dt, elapsed, shipPos = null) {
      if (planetRig) planetRig.update(dt, elapsed);
      if (accretionUniforms) accretionUniforms.uTime.value = elapsed;
      if (pulsarPivot) {
        pulsarPivot.rotation.y += dt * 0.24;
        if (pulsarPivot.userData.jetMat) pulsarPivot.userData.jetMat.uniforms.uTime.value = elapsed;
      }
      if (slingshotRing) {
        slingshotRing.rotation.y -= dt * 0.08;
        const dist = shipPos ? shipPos.distanceTo(root.position) : 99999;
        const nearBoost = dist < spec.slingshotRadius * 1.4 ? (1.0 - dist / (spec.slingshotRadius * 1.4)) * 0.15 : 0;
        slingshotRing.material.opacity = THREE.MathUtils.lerp(slingshotRing.material.opacity, 0.035 + nearBoost, Math.min(1, dt * 4));
      }
    },
  };
}

let rockBumpTex = null;
function getRockBumpTexture() {
  if (rockBumpTex) return rockBumpTex;
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), img = g.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const n = fbmNoise2D(x * 0.06, y * 0.06, 4, 919);
      const v = Math.round(n * 255), i = (y * s + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  rockBumpTex = new THREE.CanvasTexture(c);
  rockBumpTex.wrapS = rockBumpTex.wrapT = THREE.RepeatWrapping;
  return rockBumpTex;
}

function evalAsteroidDisp(nx, ny, nz, seedVal) {
  const n1 = fbmNoise2D(nx * 2.3 + nz * 1.7, ny * 2.3 - nx * 1.4, 4, seedVal);
  const n2 = fbmNoise2D(ny * 4.6 - nz * 2.1, nx * 4.6 + ny * 1.9, 3, seedVal + 31);
  const crater = Math.max(0, fbmNoise2D(nx * 5.8 - ny * 1.8, nz * 5.8 + nx * 1.5, 2, seedVal + 73) - 0.58) * 0.48;
  return { disp: 0.78 + n1 * 0.36 + n2 * 0.12 - crater, shade: 0.68 + 0.46 * n1 - crater * 0.45 };
}

function buildCraggyAsteroidGeo(radius, seedVal) {
  // Indexed high-res sphere + analytical 3D gradient normals => 100% smooth organic rock, zero flat triangles or seams!
  const geo = new THREE.SphereGeometry(radius, 56, 40);
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const eps = 0.025;
  const p0 = new THREE.Vector3(), px = new THREE.Vector3(), py = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), alt = new THREE.Vector3(1, 0, 0);

  const surfacePt = (dir, out) => {
    const { disp } = evalAsteroidDisp(dir.x, dir.y, dir.z, seedVal);
    return out.set(dir.x * radius * disp * 1.24, dir.y * radius * disp * 0.78, dir.z * radius * disp * 1.08);
  };

  for (let i = 0; i < pos.count; i++) {
    const dir = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const { shade } = evalAsteroidDisp(dir.x, dir.y, dir.z, seedVal);
    surfacePt(dir, p0);
    pos.setXYZ(i, p0.x, p0.y, p0.z);

    t1.crossVectors(dir, Math.abs(dir.y) < 0.9 ? up : alt).normalize();
    t2.crossVectors(dir, t1).normalize();
    surfacePt(dir.clone().addScaledVector(t1, eps).normalize(), px).sub(p0);
    surfacePt(dir.clone().addScaledVector(t2, eps).normalize(), py).sub(p0);
    const sn = new THREE.Vector3().crossVectors(py, px).normalize();
    if (sn.dot(dir) < 0) sn.negate();
    nrm.setXYZ(i, sn.x, sn.y, sn.z);

    colors[i * 3] = shade; colors[i * 3 + 1] = shade * 1.02; colors[i * 3 + 2] = shade * 1.06;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function buildPointedCrystalGeo(radius, height) {
  return new THREE.LatheGeometry([
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(radius * 0.92, height * 0.16),
    new THREE.Vector2(radius, height * 0.58),
    new THREE.Vector2(0, height),
  ], 6);
}

export function buildResourceNodeMesh(nodeSpec, seed = 77) {
  const seedVal = seed + nodeSpec.id.length * 91 + nodeSpec.id.charCodeAt(nodeSpec.id.length - 1) * 37;
  const rng = createSeededRng(seedVal);
  const root = new THREE.Group();
  root.position.fromArray(nodeSpec.position);

  const isWarm = nodeSpec.color === 0xffaa38, isViolet = nodeSpec.color === 0xc866ff || nodeSpec.color === 0xe956ff;
  // High-subdivision smooth-normal dark basalt/slate boulder (flatShading: false!)
  const rockMat = new THREE.MeshStandardMaterial({
    color: isWarm ? 0x45352d : isViolet ? 0x362f45 : 0x34414f,
    vertexColors: true,
    bumpMap: getRockBumpTexture(), bumpScale: 0.45,
    roughness: 0.86, metalness: 0.14, flatShading: false,
  });
  const rockMesh = new THREE.Mesh(buildCraggyAsteroidGeo(14.5, seedVal), rockMat);
  rockMesh.rotation.set(rng.range(-0.4, 0.4), rng.range(0, 3.1), rng.range(-0.3, 0.3));
  root.add(rockMesh);

  const puffs = [];
  let plumeMat = null;
  if (nodeSpec.kind === 'plume') {
    plumeMat = createSoftBeamMaterial(0x28b8e8, 0xb8f8ff, 0.32);
    for (let i = 0; i < 2; i++) {
      const gGroup = new THREE.Group();
      gGroup.rotation.set(rng.range(-0.14, 0.14), (i / 2) * Math.PI, (i - 0.5) * 0.18);
      for (const ry of [0, Math.PI / 2]) {
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(11 + i * 3, 34 + i * 6), plumeMat);
        sheet.position.y = 18 + i * 2; sheet.rotation.y = ry; gGroup.add(sheet);
      }
      root.add(gGroup);
    }
    for (let p = 0; p < 6; p++) {
      const sp = createRadialGlowSprite(0x68eeff, 9 + (p % 3) * 4, 11 + (p % 3) * 4, 0.22);
      sp.userData = { phase: p / 6, xOff: rng.range(-3.0, 3.0), zOff: rng.range(-3.0, 3.0) };
      root.add(sp); puffs.push(sp);
    }
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x82eeff, emissive: 0x2cb8e8, emissiveIntensity: 1.55, roughness: 0.18, transparent: true, opacity: 0.88, flatShading: true });
    for (let k = 0; k < 5; k++) {
      const cr = new THREE.Mesh(buildPointedCrystalGeo(1.05, rng.range(4.6, 7.0)), ventMat), a = (k / 5) * Math.PI * 2 + 0.4;
      cr.position.set(Math.cos(a) * 3.8, 6.6, Math.sin(a) * 3.8); cr.rotation.set(Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3);
      root.add(cr);
    }
  } else {
    // Recessed 15%-25% high-emissive translucent crystal vein emerging from boulder crevice
    const baseCol = new THREE.Color(nodeSpec.color);
    const shardMat = new THREE.MeshStandardMaterial({
      color: baseCol.clone().lerp(new THREE.Color(0xffffff), 0.25),
      emissive: baseCol, emissiveIntensity: 1.68,
      roughness: 0.14, metalness: 0.15, transparent: true, opacity: 0.88, flatShading: true,
    });
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + rng.range(-0.25, 0.25);
      const h = i === 0 ? 10.2 : rng.range(5.2, 8.4);
      const spire = new THREE.Mesh(buildPointedCrystalGeo(h * 0.15, h), shardMat);
      const rad = i === 0 ? 0.4 : rng.range(2.6, 5.4), tilt = i === 0 ? 0.14 : rng.range(0.26, 0.56);
      spire.position.set(Math.cos(ang) * rad, 6.8 + rng.range(-0.8, 1.2), Math.sin(ang) * rad);
      spire.rotation.set(Math.sin(ang) * tilt, ang, -Math.cos(ang) * tilt);
      root.add(spire);
    }
    const veinGlow = createRadialGlowSprite(nodeSpec.color, 15, 15, 0.34);
    veinGlow.position.set(0, 9.5, 0);
    root.add(veinGlow);
  }

  return {
    root, data: nodeSpec,
    update(dt, elapsed) {
      root.rotation.y += dt * 0.12;
      if (plumeMat) plumeMat.uniforms.uTime.value = elapsed;
      for (const sp of puffs) {
        const u = (sp.userData.phase + elapsed * 0.36) % 1;
        sp.position.set(sp.userData.xOff * (0.4 + u), 7 + u * 28, sp.userData.zOff * (0.4 + u));
        const sc = 7 + u * 14; sp.scale.set(sc, sc * 1.25, 1);
        sp.material.opacity = Math.sin(u * Math.PI) * 0.22;
      }
      root.scale.setScalar(0.48 + 0.52 * Math.max(0.15, nodeSpec.remaining));
    },
  };
}

export function buildHazardFieldMesh(hazardSpec) {
  const root = new THREE.Group(), isIon = hazardSpec.kind === 'ion_storm';
  root.position.fromArray(hazardSpec.position);
  const mat = new THREE.MeshBasicMaterial({
    color: isIon ? 0x9b4dff : 0xff7228, transparent: true, opacity: 0.03,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, wireframe: isIon,
  });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(hazardSpec.radius, 2), mat);
  root.add(shell);
  return {
    root, data: hazardSpec,
    update(dt, elapsed, shipPos = null) {
      shell.rotation.y += dt * 0.12; shell.rotation.x -= dt * 0.06;
      const dist = shipPos ? shipPos.distanceTo(root.position) : 99999;
      const near = dist < hazardSpec.radius * 1.5 ? (1.0 - dist / (hazardSpec.radius * 1.5)) * 0.12 : 0;
      mat.opacity = 0.025 + near + 0.015 * Math.sin(elapsed * 2.8);
    },
  };
}

// Rich Asteroid Ore Belt Cluster: multiple large mineable ore boulders + InstancedMesh companion rocklet cloud
export function buildAsteroidBeltCluster(beltSpec, globalSeed = 20261206) {
  const root = new THREE.Group();
  let seedVal = globalSeed;
  for (let i = 0; i < beltSpec.id.length; i++) seedVal = (seedVal * 33 + beltSpec.id.charCodeAt(i)) >>> 0;
  const rng = createSeededRng(seedVal);

  const oreCol = new THREE.Color(beltSpec.color || 0x56ecff);
  const isWarm = beltSpec.oreId === 'amber_ore';
  const isViolet = beltSpec.oreId === 'amethyst_ore';

  // 1. Companion floating rocklets rendered via single InstancedMesh (rich asteroid belt atmosphere)
  const count = beltSpec.rockletCount || 52;
  const rockletGeo = buildCraggyAsteroidGeo(1.0, seedVal ^ 0x13579bdf);
  const rockletMat = new THREE.MeshStandardMaterial({
    color: isWarm ? 0x523e32 : isViolet ? 0x3e3552 : 0x3d4c5c,
    vertexColors: true,
    bumpMap: getRockBumpTexture(),
    bumpScale: 0.32,
    roughness: 0.85,
    metalness: 0.16,
  });
  const instMesh = new THREE.InstancedMesh(rockletGeo, rockletMat, count);
  instMesh.position.fromArray(beltSpec.position);
  const rockletStates = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const rad = rng.range(16, 108);
    const yOff = rng.range(-24, 24);
    const sc = rng.range(0.85, 3.8);
    const st = {
      ang,
      rad,
      yOff,
      sc: [sc * rng.range(0.8, 1.25), sc * rng.range(0.7, 1.15), sc * rng.range(0.8, 1.3)],
      orbitSpd: rng.range(-0.025, 0.025),
      rx: rng.range(0, 6.28),
      ry: rng.range(0, 6.28),
      spinX: rng.range(-0.28, 0.28),
      spinY: rng.range(-0.32, 0.32),
    };
    rockletStates.push(st);
    dummy.position.set(Math.cos(ang) * rad, yOff, Math.sin(ang) * rad * 0.82);
    dummy.rotation.set(st.rx, st.ry, 0);
    dummy.scale.fromArray(st.sc);
    dummy.updateMatrix();
    instMesh.setMatrixAt(i, dummy.matrix);
  }
  instMesh.instanceMatrix.needsUpdate = true;
  root.add(instMesh);

  // 2. Large Mineable Ore Boulders (with asteroid_ore .glb hot-swap support + glowing crystal veins + molten crater decal)
  const rockMat = new THREE.MeshStandardMaterial({
    color: isWarm ? 0x4a372c : isViolet ? 0x392f4a : 0x354454,
    vertexColors: true,
    bumpMap: getRockBumpTexture(),
    bumpScale: 0.52,
    roughness: 0.84,
    metalness: 0.18,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: oreCol.clone().lerp(new THREE.Color(0xffffff), 0.28),
    emissive: oreCol,
    emissiveIntensity: 1.75,
    roughness: 0.16,
    metalness: 0.20,
    transparent: true,
    opacity: 0.92,
    flatShading: true,
  });

  const mineableRocks = [];
  const veinHexByOre = { cryo_ore: 0x48e5ff, amethyst_ore: 0xb86bff, amber_ore: 0xffb23f };
  const targetVeinHex = veinHexByOre[beltSpec.oreId] || beltSpec.color || 0x48e5ff;
  const targetVeinCol = new THREE.Color(targetVeinHex);

  for (let rIdx = 0; rIdx < beltSpec.rocks.length; rIdx++) {
    const rSpec = beltSpec.rocks[rIdx];
    const rGroup = new THREE.Group();
    rGroup.position.fromArray(rSpec.position);

    const visualBody = new THREE.Group();
    const glbClone = MODEL_REGISTRY.asteroid_ore?.source === 'glb' ? getRegisteredGlbClone('asteroid_ore') : null;
    let mainBoulderMesh = null;
    const veinMaterials = [];

    if (glbClone) {
      // Scale 26m normalized asteroid_ore.glb by individual rock radius & slight organic variance
      const randFactor = rng.range(0.88, 1.16);
      glbClone.scale.multiplyScalar(((rSpec.radius * 2.0) / 26.0) * randFactor);
      glbClone.rotation.set(rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28));
      glbClone.traverse((c) => {
        if (!c.isMesh) return;
        if (!mainBoulderMesh) mainBoulderMesh = c;
        if (c.material && /ore_vein/i.test(c.material.name || '')) {
          const clonedVein = c.material.clone();
          clonedVein.color.copy(targetVeinCol).lerp(new THREE.Color(0xffffff), 0.18);
          clonedVein.emissive.copy(targetVeinCol);
          clonedVein.emissiveIntensity = 1.95;
          c.material = clonedVein;
          veinMaterials.push(clonedVein);
        }
      });
      visualBody.add(glbClone);
    } else {
      mainBoulderMesh = new THREE.Mesh(buildCraggyAsteroidGeo(rSpec.radius, seedVal + (rIdx + 1) * 997), rockMat);
      visualBody.add(mainBoulderMesh);
      for (let k = 0; k < 8; k++) {
        const theta = (k / 8) * Math.PI * 2 + rng.range(-0.25, 0.25);
        const phi = rng.range(-0.65, 0.75);
        const h = rng.range(rSpec.radius * 0.34, rSpec.radius * 0.62);
        const crystal = new THREE.Mesh(buildPointedCrystalGeo(h * 0.18, h), seamMat);
        const nx = Math.cos(theta) * Math.cos(phi), ny = Math.sin(phi), nz = Math.sin(theta) * Math.cos(phi);
        crystal.position.set(nx * rSpec.radius * 0.64, ny * rSpec.radius * 0.64, nz * rSpec.radius * 0.64);
        crystal.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, ny, nz).normalize());
        visualBody.add(crystal);
      }
    }
    const coreGlow = createRadialGlowSprite(targetVeinHex, rSpec.radius * 1.25, rSpec.radius * 1.25, 0.20);
    visualBody.add(coreGlow);
    rGroup.add(visualBody);

    // Subtle warm-cyan molten spot when cut by Excavator dual mining beams (never overblown white!)
    const moltenSpot = new THREE.Group();
    const craterDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.65, 18),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.92, 0.35), transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
    const craterCore = new THREE.Mesh(
      new THREE.CircleGeometry(0.78, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 1.85, 2.45), transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
    craterCore.position.z = 0.03;
    const heatHalo = createRadialGlowSprite(targetVeinHex, 5.2, 5.2, 0.55);
    heatHalo.material.toneMapped = false;
    moltenSpot.add(craterDisc, craterCore, heatHalo);
    moltenSpot.visible = false;
    rGroup.add(moltenSpot);

    root.add(rGroup);

    const spinVec = [rng.range(-0.05, 0.05), rng.range(-0.08, 0.08), rng.range(-0.04, 0.04)];
    let moltenHeat = 0;

    const rockObj = {
      id: rSpec.id,
      beltId: beltSpec.id,
      name: rSpec.name,
      oreId: rSpec.oreId,
      oreName: rSpec.oreName,
      shortName: rSpec.shortName,
      unitPrice: rSpec.unitPrice,
      color: targetVeinHex,
      root: rGroup,
      visualBody,
      colliderMesh: mainBoulderMesh || visualBody,
      radius: rSpec.radius,
      maxTons: rSpec.maxTons,
      remainingTons: rSpec.remainingTons,
      depleted: false,
      setMoltenHit(worldHitPos, worldNormal, dt) {
        moltenHeat = Math.min(1.0, moltenHeat + dt * 5.5);
        moltenSpot.visible = true;
        rGroup.updateMatrixWorld(true);
        const localPos = rGroup.worldToLocal(worldHitPos.clone());
        moltenSpot.position.copy(localPos);
        const targetWorld = worldHitPos.clone().add(worldNormal);
        moltenSpot.lookAt(targetWorld);
      },
      update(dt, elapsed) {
        if (this.depleted) {
          rGroup.visible = false;
          return;
        }
        visualBody.rotation.x += spinVec[0] * dt;
        visualBody.rotation.y += spinVec[1] * dt;
        visualBody.rotation.z += spinVec[2] * dt;
        const frac = Math.max(0, this.remainingTons / Math.max(1, this.maxTons));
        visualBody.scale.setScalar(0.62 + 0.38 * frac);
        for (const vm of veinMaterials) {
          vm.emissiveIntensity = 0.16 + 1.85 * frac;
        }
        coreGlow.material.opacity = 0.04 + 0.18 * frac;
        if (moltenHeat > 0) {
          moltenHeat = Math.max(0, moltenHeat - dt * 1.85);
          moltenSpot.visible = moltenHeat > 0.02;
          const flick = 0.90 + 0.12 * Math.sin(elapsed * 42.0);
          moltenSpot.scale.setScalar((0.65 + 0.45 * moltenHeat) * flick);
          craterDisc.material.opacity = 0.58 * moltenHeat;
          craterCore.material.opacity = 0.68 * moltenHeat;
          heatHalo.material.opacity = 0.52 * moltenHeat;
        }
      },
    };
    if (mainBoulderMesh) mainBoulderMesh.userData.mineableRock = rockObj;
    visualBody.userData.mineableRock = rockObj;
    mineableRocks.push(rockObj);
  }

  let instUpdateAcc = 0;
  return {
    root,
    data: beltSpec,
    rocks: mineableRocks,
    update(dt, elapsed) {
      for (const rk of mineableRocks) rk.update(dt, elapsed);
      instUpdateAcc += dt;
      if (instUpdateAcc >= 0.033) {
        const stepDt = instUpdateAcc;
        instUpdateAcc = 0;
        for (let i = 0; i < count; i++) {
          const st = rockletStates[i];
          st.ang += st.orbitSpd * stepDt;
          st.rx += st.spinX * stepDt;
          st.ry += st.spinY * stepDt;
          dummy.position.set(Math.cos(st.ang) * st.rad, st.yOff, Math.sin(st.ang) * st.rad * 0.82);
          dummy.rotation.set(st.rx, st.ry, 0);
          dummy.scale.fromArray(st.sc);
          dummy.updateMatrix();
          instMesh.setMatrixAt(i, dummy.matrix);
        }
        instMesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

function createSlingshotCorridorRing(slingshotRadius, tintHex = 0x56eeff) {
  const pts = [];
  for (let i = 0; i < 64; i += 2) {
    for (let s = 0; s < 2; s++) {
      const a0 = ((i + s * 0.45) / 64) * Math.PI * 2, a1 = ((i + (s + 1) * 0.45) / 64) * Math.PI * 2;
      pts.push(Math.cos(a0) * slingshotRadius, 0, Math.sin(a0) * slingshotRadius, Math.cos(a1) * slingshotRadius, 0, Math.sin(a1) * slingshotRadius);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
    color: tintHex, transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
}

function createSoftBeamMaterial(hexTop, hexCore, maxAlpha = 0.38) {
  return new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uColA: { value: new THREE.Color(hexTop) }, uColB: { value: new THREE.Color(hexCore) }, uAlpha: { value: maxAlpha }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uColA,uColB; uniform float uAlpha,uTime; void main(){ float across=1.0-abs(vUv.x*2.0-1.0), radial=pow(clamp(across,0.0,1.0),2.4), ends=smoothstep(0.0,0.22,vUv.y)*(1.0-smoothstep(0.55,1.0,vUv.y)), wisp=0.80+0.20*sin(vUv.y*18.0-uTime*4.2+vUv.x*6.28); gl_FragColor=vec4(mix(uColA,uColB,pow(across,2.0))*0.95,radial*ends*wisp*uAlpha); }`,
  });
}
