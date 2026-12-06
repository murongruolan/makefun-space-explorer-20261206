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
  const w = 512;
  const h = 256;
  const colC = document.createElement('canvas');
  const emiC = document.createElement('canvas');
  colC.width = emiC.width = w;
  colC.height = emiC.height = h;

  const col = colC.getContext('2d');
  const emi = emiC.getContext('2d');
  const cBase = new THREE.Color(spec.baseColor || '#2678a8');
  const cBand = new THREE.Color(spec.bandColor || spec.craterColor || '#8ce8ff');

  const img = col.createImageData(w, h);
  const eImg = emi.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = (y * w + x) * 4;
      let mixFactor = 0;

      if (spec.kind === 'gas_giant' || spec.kind === 'crystal_planet') {
        const turb = fbmNoise2D(u * 8.0, v * 10.0, 4, seed);
        const lat = 0.5 + 0.5 * Math.sin(v * 24.0 + turb * 5.2);
        mixFactor = Math.max(0, Math.min(1, lat * 0.78 + turb * 0.25));
      } else {
        const n = fbmNoise2D(u * 10.0, v * 5.5, 4, seed + 55);
        mixFactor = n;
        if (spec.kind === 'volcanic_world') {
          const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
          const lava = Math.pow(Math.max(0, ridge - 0.72) / 0.28, 1.5);
          eImg.data[idx] = Math.floor(255 * lava);
          eImg.data[idx + 1] = Math.floor(96 * lava);
          eImg.data[idx + 2] = Math.floor(18 * lava);
          eImg.data[idx + 3] = 255;
        }
      }

      img.data[idx] = Math.floor((cBase.r + (cBand.r - cBase.r) * mixFactor) * 255);
      img.data[idx + 1] = Math.floor((cBase.g + (cBand.g - cBase.g) * mixFactor) * 255);
      img.data[idx + 2] = Math.floor((cBase.b + (cBand.b - cBase.b) * mixFactor) * 255);
      img.data[idx + 3] = 255;
      if (spec.kind !== 'volcanic_world') {
        eImg.data[idx + 3] = 255;
      }
    }
  }

  col.putImageData(img, 0, 0);
  emi.putImageData(eImg, 0, 0);

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emiC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;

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
  const group = new THREE.Group();
  const arcMat = new THREE.MeshBasicMaterial({ color: tintHex, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 24; i += 2) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(slingshotRadius, 1.35, 6, 10, (Math.PI * 2) / (24 * 1.35)), arcMat);
    arc.rotation.set(Math.PI / 2, 0, (i / 24) * Math.PI * 2);
    group.add(arc);
  }
  return group;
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
    disk.rotation.set(Math.PI / 2 - 0.52, 0, 0.22);
    root.add(disk);
    root.add(new THREE.Mesh(new THREE.TorusGeometry(spec.radius * 1.18, 3.6, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })));

    pulsarPivot = new THREE.Group();
    const pulsarBody = new THREE.Group();
    pulsarBody.position.set(outer * 0.78, 52, -36);
    pulsarBody.add(new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd8ffff })));
    pulsarBody.add(createRadialGlowSprite(0x66f8ff, 68, 68, 0.75));
    const jetMat = new THREE.MeshBasicMaterial({ color: 0x52f2ff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const dir of [-1, 1]) {
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 0.9, 115, 10, 1, true), jetMat);
      jet.position.y = dir * 62;
      if (dir < 0) jet.rotation.z = Math.PI;
      pulsarBody.add(jet);
    }
    pulsarPivot.add(pulsarBody);
    root.add(pulsarPivot);
    root.add(createRadialGlowSprite(0xff9630, outer * 2.35, outer * 1.45, 0.52));
    root.add(new THREE.PointLight(0xff9d42, 4.6, 950, 1.05));
  } else {
    const tex = bakePlanetTextures(spec, seed + Math.floor(spec.radius * 13));
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map,
      emissive: spec.kind === 'volcanic_world' ? new THREE.Color(0xffffff) : new THREE.Color(0x091829),
      emissiveMap: spec.kind === 'volcanic_world' ? tex.emissiveMap : null,
      emissiveIntensity: spec.kind === 'volcanic_world' ? 1.85 : 0.35,
      roughness: spec.kind === 'gas_giant' ? 0.58 : 0.78,
      metalness: 0.1,
    });
    sphereMesh = new THREE.Mesh(new THREE.SphereGeometry(spec.radius, 44, 32), mat);
    root.add(sphereMesh);
    root.add(createFresnelAtmosphereMesh(spec.radius, spec.atmosphereColor || 0x4ad8ff, 1.2));

    // Multi-band planetary ice / amethyst ring
    if (spec.ringOuter) {
      const rC = document.createElement('canvas');
      rC.width = 256;
      rC.height = 32;
      const rCtx = rC.getContext('2d');
      for (let x = 0; x < 256; x++) {
        const t = x / 256;
        const band = Math.sin(t * 38) * 0.5 + 0.5;
        const gap = t > 0.52 && t < 0.58 ? 0.08 : 1.0;
        const alpha = (0.18 + 0.58 * band) * gap * Math.sin(t * Math.PI);
        rCtx.fillStyle =
          spec.kind === 'crystal_planet'
            ? `rgba(232, 132, 255, ${alpha.toFixed(3)})`
            : `rgba(156, 238, 255, ${alpha.toFixed(3)})`;
        rCtx.fillRect(x, 0, 1, 32);
      }
      const ringTex = new THREE.CanvasTexture(rC);
      ringTex.colorSpace = THREE.SRGBColorSpace;

      const ringGeo = new THREE.RingGeometry(spec.ringInner, spec.ringOuter, 72, 1);
      const pos = ringGeo.attributes.position;
      const uv = ringGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const dist = Math.hypot(vx, vy);
        uv.setXY(i, (dist - spec.ringInner) / (spec.ringOuter - spec.ringInner), 0.5);
      }

      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          map: ringTex,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ringMesh.rotation.set(
        Math.PI / 2 + (spec.ringTilt?.[0] || 0),
        spec.ringTilt?.[1] || 0,
        spec.ringTilt?.[2] || 0
      );
      root.add(ringMesh);
    }
  }

  const slingshotRing = spec.slingshotRadius
    ? createSlingshotCorridorRing(
        spec.slingshotRadius,
        spec.kind === 'singularity' ? 0xffb84a : 0x52eeff
      )
    : null;
  if (slingshotRing) root.add(slingshotRing);

  return {
    root,
    data: spec,
    update(dt, elapsed) {
      if (sphereMesh) sphereMesh.rotation.y += dt * 0.045;
      if (accretionUniforms) accretionUniforms.uTime.value = elapsed;
      if (pulsarPivot) pulsarPivot.rotation.y += dt * 0.35;
      if (slingshotRing) slingshotRing.rotation.y -= dt * 0.14;
    },
  };
}

export function buildResourceNodeMesh(nodeSpec, seed = 77) {
  const rng = createSeededRng(seed + nodeSpec.id.length * 91), root = new THREE.Group();
  root.position.fromArray(nodeSpec.position);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(9.5, 1), new THREE.MeshStandardMaterial({ color: 0x2c394f, roughness: 0.85, metalness: 0.25 }));
  rock.scale.set(1.25, 0.85, 1.1);
  root.add(rock);

  if (nodeSpec.kind === 'plume') {
    const plumeMat = new THREE.MeshBasicMaterial({ color: 0x36dcff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const geyser = new THREE.Mesh(new THREE.CylinderGeometry(5.5 + i * 2, 1.2, 24 + i * 5, 12, 1, true), plumeMat);
      geyser.position.y = 12 + i * 2; geyser.rotation.z = (i - 1) * 0.24;
      root.add(geyser);
    }
  } else {
    const glowMat = new THREE.MeshStandardMaterial({ color: nodeSpec.color, emissive: nodeSpec.color, emissiveIntensity: 2.1, roughness: 0.16, metalness: 0.3, side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.8, rng.range(11, 19), 6, 1), glowMat), ang = (i / 6) * Math.PI * 2;
      spire.position.set(Math.cos(ang) * 6.5, rng.range(2, 7), Math.sin(ang) * 6.5);
      spire.rotation.set(rng.range(-0.5, 0.5), ang, rng.range(-0.5, 0.5));
      root.add(spire);
    }
  }
  root.add(createRadialGlowSprite(nodeSpec.color, 42, 42, 0.44));
  return {
    root, data: nodeSpec,
    update(dt, elapsed) {
      root.rotation.y += dt * 0.24;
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
