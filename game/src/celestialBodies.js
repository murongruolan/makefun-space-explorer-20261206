// Celestial bodies, volumetric nebula skyboxes, ringed gas giants, volcanic worlds, singularities & slingshot rings.

import * as THREE from 'three';
import { createSeededRng, fbmNoise2D } from './rng.js';
import { createRadialGlowSprite, getRadialGlowTexture } from './shipMesh.js';

export function buildSectorBackdrop(sectorMeta, seed = 101) {
  const group = new THREE.Group();
  const rng = createSeededRng(seed + sectorMeta.index * 4099);

  // Volumetric Nebula Sky-Dome Shader
  const skyGeo = new THREE.SphereGeometry(3400, 36, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(sectorMeta.skyTop) }, uMid: { value: new THREE.Color(sectorMeta.skyMid) },
      uNebA: { value: new THREE.Color(sectorMeta.skyNebulaA) }, uNebB: { value: new THREE.Color(sectorMeta.skyNebulaB) },
      uSeed: { value: sectorMeta.index * 3.7 + 1.2 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uTop,uMid,uNebA,uNebB; uniform float uSeed;
      float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7))+uSeed)*43758.5453); }
      float n3(vec3 p){
        vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(
          mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      float fbm(vec3 p){ float v=0.0,a=0.52; for(int i=0;i<4;i++){ v+=a*n3(p); p*=2.08; a*=0.5; } return v; }
      void main(){
        vec3 d=normalize(vDir);
        float band=exp(-abs(d.y*2.4-0.15*sin(d.x*3.0)));
        float n1=fbm(d*3.2+vec3(uSeed,0.0,-uSeed)), n2=fbm(d*6.5-vec3(0.5,uSeed,1.1));
        vec3 col=mix(uTop,uMid,clamp(0.5+0.5*(1.0-abs(d.y)),0.0,1.0));
        col+=uNebA*smoothstep(0.42,0.85,n1)*(0.38+0.55*band)+uNebB*smoothstep(0.48,0.88,n2)*0.42;
        gl_FragColor=vec4(col,1.0);
      }`,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));

  const starCount = 2400;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const starTints = [new THREE.Color(0xffffff), new THREE.Color(0x9eeaff), new THREE.Color(0xffdfa6), new THREE.Color(0xd5b8ff)];
  for (let i = 0; i < starCount; i++) {
    const u = rng.range(-1, 1), theta = rng.range(0, Math.PI * 2), s = Math.sqrt(Math.max(0, 1 - u * u)), rad = rng.range(1850, 3100);
    positions[i * 3] = rad * s * Math.cos(theta);
    positions[i * 3 + 1] = rad * u;
    positions[i * 3 + 2] = rad * s * Math.sin(theta);
    const c = starTints[i % 4], b = rng.range(0.55, 1.0);
    colors[i * 3] = c.r * b; colors[i * 3 + 1] = c.g * b; colors[i * 3 + 2] = c.b * b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ map: getRadialGlowTexture(), size: 10.5, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })));
  return group;
}

function bakePlanetTextures(spec, seed) {
  const w = 512, h = 256, colC = document.createElement('canvas'), emiC = document.createElement('canvas');
  colC.width = emiC.width = w; colC.height = emiC.height = h;
  const col = colC.getContext('2d'), emi = emiC.getContext('2d');
  const cBase = new THREE.Color(spec.baseColor || '#2678a8'), cBand = new THREE.Color(spec.bandColor || spec.craterColor || '#8ce8ff');
  const img = col.createImageData(w, h), eImg = emi.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w, idx = (y * w + x) * 4;
      let mixFactor = 0;
      if (spec.kind === 'gas_giant' || spec.kind === 'crystal_planet') {
        const turb = fbmNoise2D(u * 8.0, v * 10.0, 4, seed), lat = 0.5 + 0.5 * Math.sin(v * 24.0 + turb * 5.2);
        mixFactor = Math.max(0, Math.min(1, lat * 0.78 + turb * 0.25));
      } else {
        const n = fbmNoise2D(u * 10.0, v * 5.5, 4, seed + 55);
        mixFactor = n;
        if (spec.kind === 'volcanic_world') {
          const lava = Math.pow(Math.max(0, (1.0 - Math.abs(n * 2.0 - 1.0)) - 0.72) / 0.28, 1.5);
          eImg.data[idx] = Math.floor(255 * lava); eImg.data[idx + 1] = Math.floor(96 * lava); eImg.data[idx + 2] = Math.floor(18 * lava); eImg.data[idx + 3] = 255;
        }
      }
      img.data[idx] = Math.floor((cBase.r + (cBand.r - cBase.r) * mixFactor) * 255);
      img.data[idx + 1] = Math.floor((cBase.g + (cBand.g - cBase.g) * mixFactor) * 255);
      img.data[idx + 2] = Math.floor((cBase.b + (cBand.b - cBase.b) * mixFactor) * 255);
      img.data[idx + 3] = 255;
      if (spec.kind !== 'volcanic_world') eImg.data[idx + 3] = 255;
    }
  }
  col.putImageData(img, 0, 0); emi.putImageData(eImg, 0, 0);
  const map = new THREE.CanvasTexture(colC), emissiveMap = new THREE.CanvasTexture(emiC);
  map.colorSpace = emissiveMap.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = emissiveMap.wrapS = THREE.RepeatWrapping;
  return { map, emissiveMap };
}

function createFresnelAtmosphereMesh(radius, colorHex, intensity = 1.15) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
    uniforms: { uColor: { value: new THREE.Color(colorHex) }, uIntensity: { value: intensity } },
    vertexShader: `varying vec3 vN,vV; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `varying vec3 vN,vV; uniform vec3 uColor; uniform float uIntensity; void main(){ float rim=pow(clamp(1.0+dot(vN,vV),0.0,1.0),2.6); gl_FragColor=vec4(uColor*rim*uIntensity,rim*0.85); }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius * 1.08, 36, 24), mat);
}

function createSlingshotCorridorRing(slingshotRadius, tintHex = 0x56eeff) {
  const pts = [];
  for (let i = 0; i < 48; i += 2) {
    for (let s = 0; s < 3; s++) {
      const a0 = ((i + s * 0.34) / 48) * Math.PI * 2, a1 = ((i + (s + 1) * 0.34) / 48) * Math.PI * 2;
      pts.push(Math.cos(a0) * slingshotRadius, 0, Math.sin(a0) * slingshotRadius, Math.cos(a1) * slingshotRadius, 0, Math.sin(a1) * slingshotRadius);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: tintHex, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
}

function createSoftBeamMaterial(hexTop, hexCore, maxAlpha = 0.46) {
  return new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColA: { value: new THREE.Color(hexTop) }, uColB: { value: new THREE.Color(hexCore) }, uAlpha: { value: maxAlpha }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uColA, uColB; uniform float uAlpha, uTime;
      void main(){
        float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float radial = pow(clamp(across, 0.0, 1.0), 2.2);
        float ends = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.58, 1.0, vUv.y));
        float wisp = 0.78 + 0.22 * sin(vUv.y * 18.0 - uTime * 4.5 + vUv.x * 6.28);
        vec3 col = mix(uColA, uColB, pow(across, 1.8));
        gl_FragColor = vec4(col, radial * ends * wisp * uAlpha);
      }`,
  });
}

export function buildCelestialBodyMesh(spec, seed = 2026) {
  const root = new THREE.Group();
  root.position.fromArray(spec.position);
  let accretionUniforms = null, sphereMesh = null, pulsarPivot = null;

  if (spec.kind === 'singularity') {
    root.add(new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 36, 28), new THREE.MeshBasicMaterial({ color: 0x020104 })));
    root.add(createFresnelAtmosphereMesh(spec.radius * 1.06, 0xffaa3b, 2.2));
    accretionUniforms = { uTime: { value: 0 } };
    const diskMat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: accretionUniforms,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        varying vec2 vUv; uniform float uTime;
        void main(){
          float r=length(vUv); if(r<0.27||r>1.0) discard;
          float ang=atan(vUv.y,vUv.x);
          float s1=sin(ang*7.0-r*22.0+uTime*3.4)*0.5+0.5, s2=sin(ang*13.0-r*34.0+uTime*5.2)*0.5+0.5;
          float rad=smoothstep(0.27,0.36,r)*(1.0-smoothstep(0.62,1.0,r));
          vec3 col=mix(vec3(1.0,0.95,0.78),vec3(1.0,0.52,0.12),smoothstep(0.3,0.62,r));
          col=mix(col,vec3(0.78,0.16,0.06),smoothstep(0.62,0.96,r));
          gl_FragColor=vec4(col*1.45,rad*(0.55+0.45*mix(s1,s2,0.45)));
        }`,
    });
    const outer = spec.accretionOuter || 235;
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(outer * 2, outer * 2), diskMat);
    disk.rotation.set(Math.PI / 2 - 0.52, 0, 0.22); root.add(disk);
    root.add(new THREE.Mesh(new THREE.TorusGeometry(spec.radius * 1.18, 3.6, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })));

    pulsarPivot = new THREE.Group();
    const pulsarBody = new THREE.Group(), jetMat = createSoftBeamMaterial(0x3bd8ff, 0xe8ffff, 0.44);
    pulsarBody.position.set(outer * 0.78, 52, -36);
    pulsarBody.add(new THREE.Mesh(new THREE.SphereGeometry(8.5, 16, 12), new THREE.MeshBasicMaterial({ color: 0xe6ffff })), createRadialGlowSprite(0x66f8ff, 68, 68, 0.72));
    for (const dir of [-1, 1]) {
      for (const rotY of [0, Math.PI / 2]) {
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(16, 138), jetMat);
        beam.position.y = dir * 68; beam.rotation.y = rotY; if (dir < 0) beam.rotation.z = Math.PI;
        pulsarBody.add(beam);
      }
      for (let p = 1; p <= 3; p++) {
        const puff = createRadialGlowSprite(0x5ef4ff, 18 + p * 7, 26 + p * 8, 0.34 - p * 0.07);
        puff.position.y = dir * (24 + p * 26); pulsarBody.add(puff);
      }
    }
    pulsarPivot.userData.jetMat = jetMat; pulsarPivot.add(pulsarBody);
    root.add(pulsarPivot, createRadialGlowSprite(0xff9630, outer * 2.35, outer * 1.45, 0.52), new THREE.PointLight(0xff9d42, 4.6, 950, 1.05));
  } else {
    const tex = bakePlanetTextures(spec, seed + Math.floor(spec.radius * 13));
    const mat = new THREE.MeshStandardMaterial({ map: tex.map, emissive: spec.kind === 'volcanic_world' ? new THREE.Color(0xffffff) : new THREE.Color(0x091829), emissiveMap: spec.kind === 'volcanic_world' ? tex.emissiveMap : null, emissiveIntensity: spec.kind === 'volcanic_world' ? 1.85 : 0.35, roughness: spec.kind === 'gas_giant' ? 0.58 : 0.78, metalness: 0.1 });
    sphereMesh = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 44, 32), mat);
    root.add(sphereMesh, createFresnelAtmosphereMesh(spec.radius, spec.atmosphereColor || 0x4ad8ff, 1.2));

    if (spec.ringOuter) {
      const rC = document.createElement('canvas'); rC.width = 256; rC.height = 32;
      const rCtx = rC.getContext('2d');
      for (let x = 0; x < 256; x++) {
        const t = x / 256, band = Math.sin(t * 38) * 0.5 + 0.5, gap = t > 0.52 && t < 0.58 ? 0.08 : 1.0;
        const alpha = (0.18 + 0.58 * band) * gap * Math.sin(t * Math.PI);
        rCtx.fillStyle = spec.kind === 'crystal_planet' ? `rgba(232,132,255,${alpha.toFixed(3)})` : `rgba(156,238,255,${alpha.toFixed(3)})`;
        rCtx.fillRect(x, 0, 1, 32);
      }
      const ringTex = new THREE.CanvasTexture(rC); ringTex.colorSpace = THREE.SRGBColorSpace;
      const ringGeo = new THREE.RingGeometry(spec.ringInner, spec.ringOuter, 72, 1);
      const pos = ringGeo.attributes.position, uv = ringGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - spec.ringInner) / (spec.ringOuter - spec.ringInner), 0.5);
      }
      const ringMesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      ringMesh.rotation.set(Math.PI / 2 + (spec.ringTilt?.[0] || 0), spec.ringTilt?.[1] || 0, spec.ringTilt?.[2] || 0);
      root.add(ringMesh);
    }
  }

  const slingshotRing = spec.slingshotRadius ? createSlingshotCorridorRing(spec.slingshotRadius, spec.kind === 'singularity' ? 0xffb84a : 0x52eeff) : null;
  if (slingshotRing) root.add(slingshotRing);

  return {
    root, data: spec,
    update(dt, elapsed) {
      if (sphereMesh) sphereMesh.rotation.y += dt * 0.045;
      if (accretionUniforms) accretionUniforms.uTime.value = elapsed;
      if (pulsarPivot) { pulsarPivot.rotation.y += dt * 0.35; if (pulsarPivot.userData.jetMat) pulsarPivot.userData.jetMat.uniforms.uTime.value = elapsed; }
      if (slingshotRing) slingshotRing.rotation.y -= dt * 0.14;
    },
  };
}

function buildCraggyAsteroidGeo(radius, rng) {
  const geo = new THREE.IcosahedronGeometry(radius, 1), pos = geo.attributes.position, cache = new Map();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), key = `${x.toFixed(2)}_${y.toFixed(2)}_${z.toFixed(2)}`;
    let mult = cache.get(key);
    if (mult === undefined) { mult = rng.range(0.72, 1.24); cache.set(key, mult); }
    pos.setXYZ(i, x * mult * 1.22, y * mult * 0.78, z * mult * 1.1);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildPointedCrystalGeo(radius, height) {
  return new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), new THREE.Vector2(radius * 0.92, height * 0.14), new THREE.Vector2(radius, height * 0.56), new THREE.Vector2(0, height)], 6);
}

export function buildResourceNodeMesh(nodeSpec, seed = 77) {
  const rng = createSeededRng(seed + nodeSpec.id.length * 91 + nodeSpec.id.charCodeAt(nodeSpec.id.length - 1) * 37), root = new THREE.Group();
  root.position.fromArray(nodeSpec.position);
  const isWarm = nodeSpec.color === 0xffaa38, isViolet = nodeSpec.color === 0xe956ff;
  const rockMat = new THREE.MeshStandardMaterial({ color: isWarm ? 0x5c3e2b : isViolet ? 0x433362 : 0x3b5576, emissive: isWarm ? 0x261306 : isViolet ? 0x190d2e : 0x10233b, emissiveIntensity: 0.68, roughness: 0.66, metalness: 0.24, flatShading: true });
  root.add(new THREE.Mesh(buildCraggyAsteroidGeo(9.2, rng), rockMat));

  const puffs = [];
  let plumeMat = null;
  if (nodeSpec.kind === 'plume') {
    plumeMat = createSoftBeamMaterial(0x28c8ff, 0xb8ffff, 0.42);
    for (let i = 0; i < 3; i++) {
      const gGroup = new THREE.Group();
      gGroup.rotation.set(rng.range(-0.18, 0.18), (i / 3) * Math.PI * 2, (i - 1) * 0.22);
      for (const ry of [0, Math.PI / 2]) {
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(11 + i * 3, 30 + i * 5), plumeMat);
        sheet.position.y = 16 + i * 2; sheet.rotation.y = ry; gGroup.add(sheet);
      }
      root.add(gGroup);
    }
    for (let p = 0; p < 8; p++) {
      const sp = createRadialGlowSprite(p % 2 === 0 ? 0x62f4ff : 0xbefbff, 10 + (p % 3) * 5, 12 + (p % 3) * 5, 0.32);
      sp.userData = { phase: p / 8, xOff: rng.range(-3.2, 3.2), zOff: rng.range(-3.2, 3.2) };
      root.add(sp); puffs.push(sp);
    }
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x7ef6ff, emissive: 0x38dcff, emissiveIntensity: 0.95, transparent: true, opacity: 0.85, flatShading: true });
    for (let k = 0; k < 4; k++) {
      const cr = new THREE.Mesh(buildPointedCrystalGeo(1.5, rng.range(7, 11)), ventMat), a = (k / 4) * Math.PI * 2 + 0.4;
      cr.position.set(Math.cos(a) * 4.2, 3.2, Math.sin(a) * 4.2); cr.rotation.set(Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35);
      root.add(cr);
    }
  } else {
    const baseCol = new THREE.Color(nodeSpec.color);
    const shardMat = new THREE.MeshStandardMaterial({ color: baseCol.clone().lerp(new THREE.Color(0xffffff), 0.22), emissive: baseCol, emissiveIntensity: 0.78, roughness: 0.14, metalness: 0.2, transparent: true, opacity: 0.88, flatShading: true, side: THREE.DoubleSide });
    const coreShard = new THREE.Mesh(buildPointedCrystalGeo(3.1, 21), shardMat);
    coreShard.position.set(0, 2.5, 0); coreShard.rotation.set(0.14, 0.4, -0.12); root.add(coreShard);
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + rng.range(-0.2, 0.2), h = i % 2 === 0 ? rng.range(13, 18.5) : rng.range(8.5, 12.5);
      const spire = new THREE.Mesh(buildPointedCrystalGeo(h * rng.range(0.14, 0.19), h), shardMat), rad = i % 2 === 0 ? 4.2 : 6.8, tilt = i % 2 === 0 ? rng.range(0.32, 0.55) : rng.range(0.55, 0.85);
      spire.position.set(Math.cos(ang) * rad, rng.range(1.2, 3.8), Math.sin(ang) * rad);
      spire.rotation.set(Math.sin(ang) * tilt, ang, -Math.cos(ang) * tilt);
      root.add(spire);
    }
  }
  root.add(createRadialGlowSprite(nodeSpec.color, 36, 36, 0.34));
  return {
    root, data: nodeSpec,
    update(dt, elapsed) {
      root.rotation.y += dt * 0.22;
      if (plumeMat) plumeMat.uniforms.uTime.value = elapsed;
      for (const sp of puffs) {
        const u = (sp.userData.phase + elapsed * 0.42) % 1;
        sp.position.set(sp.userData.xOff * (0.4 + u), 5 + u * 28, sp.userData.zOff * (0.4 + u));
        const sc = 8 + u * 16; sp.scale.set(sc, sc * 1.25, 1);
        sp.material.opacity = Math.sin(u * Math.PI) * 0.34;
      }
      root.scale.setScalar((0.45 + 0.55 * Math.max(0.15, nodeSpec.remaining)) * (0.97 + 0.03 * Math.sin(elapsed * 2.6)));
    },
  };
}

export function buildHazardFieldMesh(hazardSpec) {
  const root = new THREE.Group(), isIon = hazardSpec.kind === 'ion_storm';
  root.position.fromArray(hazardSpec.position);
  const mat = new THREE.MeshBasicMaterial({ color: isIon ? 0xb43cff : 0xff6e24, transparent: true, opacity: isIon ? 0.16 : 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, wireframe: isIon });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(hazardSpec.radius, 2), mat);
  root.add(shell);
  return { root, data: hazardSpec, update(dt, elapsed) { shell.rotation.y += dt * 0.18; shell.rotation.x -= dt * 0.09; mat.opacity = (isIon ? 0.14 : 0.06) + 0.05 * Math.sin(elapsed * 3.4); } };
}
