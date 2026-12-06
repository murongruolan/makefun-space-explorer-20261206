// VFX #1: Astral Conduit Stargates — custom GLSL swirling Event-Horizon fluid shader, 12-prong lightning & Warp Tunnel.

import * as THREE from 'three';
import { createRadialGlowSprite } from './shipMesh.js';

export function createStargateEventHorizonShader(initialActive = true) {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uActivation: { value: initialActive ? 1.0 : 0.08 } },
    vertexShader: `varying vec2 vC; void main(){ vC=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vC; uniform float uTime, uActivation;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);
      }
      float fbm(vec2 p){ float v=0.0,a=0.52; for(int i=0;i<4;i++){ v+=a*n2(p); p*=2.12; a*=0.5; } return v; }
      void main(){
        float r=length(vC); if(r>1.0) discard;
        float tw=atan(vC.y,vC.x)+(1.15-r)*5.6-uTime*2.25;
        vec2 pu=vec2(cos(tw),sin(tw))*(r*3.4)+vec2(uTime*0.38,-uTime*0.28);
        float sA=fbm(pu*1.8), sB=fbm(pu*3.6-vec2(uTime*0.7));
        float rip=sin(r*24.0-uTime*6.4+sA*4.5)*0.5+0.5;
        vec3 col=mix(vec3(0.28,0.14,0.86),vec3(0.18,0.94,1.0),clamp(sA*0.8+rip*0.35,0.0,1.0));
        col=mix(col,vec3(0.92,0.99,1.0),smoothstep(0.42,0.0,r)*0.78+smoothstep(0.84,0.98,r)*0.65)+vec3(0.35,0.85,1.0)*sB*0.45;
        float alpha=(1.0-smoothstep(0.92,1.0,r))*(0.14+0.78*uActivation)*(0.68+0.32*sA);
        gl_FragColor=vec4(col*(0.35+1.15*uActivation),alpha);
      }`,
  });
}

export function buildAstralConduitStargate(gateSpec) {
  const R = 42, root = new THREE.Group();
  root.position.fromArray(gateSpec.position);
  root.rotation.y = gateSpec.rotationY || 0;

  const armorMat = new THREE.MeshStandardMaterial({ color: 0x263852, metalness: 0.84, roughness: 0.28, side: THREE.DoubleSide });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xe6ab42, emissive: 0x4b2d05, emissiveIntensity: 0.55, metalness: 0.9, roughness: 0.22, side: THREE.DoubleSide });
  const prongGlowMat = new THREE.MeshBasicMaterial({ color: gateSpec.active ? 0x64f7ff : 0xff9238 });

  root.add(new THREE.Mesh(new THREE.TorusGeometry(R * 1.08, 4.4, 12, 48), armorMat));
  root.add(new THREE.Mesh(new THREE.TorusGeometry(R * 0.99, 1.6, 10, 48), goldTrimMat));
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(7.5, 28, 12), armorMat);
    pylon.position.set(side * R * 1.14, 0, 0);
    root.add(pylon);
  }

  const prongTipCoords = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2, pg = new THREE.Group();
    pg.position.set(Math.cos(ang) * R * 1.04, Math.sin(ang) * R * 1.04, 0);
    pg.rotation.z = ang + Math.PI / 2;
    const claw = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 2.3, 10.5, 6, 1), goldTrimMat);
    claw.position.y = -4.2;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.35, 8, 8), prongGlowMat);
    tip.position.y = -9.4;
    pg.add(claw, tip);
    root.add(pg);
    prongTipCoords.push([Math.cos(ang) * (R - 8.5), Math.sin(ang) * (R - 8.5)]);
  }

  const horizonMat = createStargateEventHorizonShader(gateSpec.active);
  root.add(new THREE.Mesh(new THREE.CircleGeometry(R * 0.97, 56), horizonMat));

  const segs = 5, boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * segs * 6), 3));
  const lightningMesh = new THREE.LineSegments(boltGeo, new THREE.LineBasicMaterial({ color: 0x92fbff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
  lightningMesh.visible = gateSpec.active;
  root.add(lightningMesh);

  const gateLight = new THREE.PointLight(gateSpec.active ? 0x4ef2ff : 0xff8a30, gateSpec.active ? 3.8 : 1.3, 300, 1.35);
  const coreBloom = createRadialGlowSprite(gateSpec.active ? 0x52f4ff : 0xff9438, gateSpec.active ? R * 2.55 : R * 1.1, gateSpec.active ? R * 2.55 : R * 1.1, gateSpec.active ? 0.52 : 0.22);
  root.add(gateLight, coreBloom);

  let activation = gateSpec.active ? 1.0 : 0.1;
  return {
    root, data: gateSpec, apertureRadius: R * 0.88,
    ignite() {
      gateSpec.active = true;
      prongGlowMat.color.setHex(0x64f7ff);
      gateLight.color.setHex(0x4ef2ff); gateLight.intensity = 4.0;
      coreBloom.material.color.setHex(0x52f4ff);
      lightningMesh.visible = true;
    },
    update(dt, elapsed) {
      activation = THREE.MathUtils.lerp(activation, gateSpec.active ? 1.0 : 0.12, Math.min(1, dt * 3.5));
      horizonMat.uniforms.uTime.value = elapsed;
      horizonMat.uniforms.uActivation.value = activation;
      const bs = R * (1.05 + 1.55 * activation) * (0.96 + 0.05 * Math.sin(elapsed * 4.2));
      coreBloom.scale.set(bs, bs, 1);
      coreBloom.material.opacity = 0.18 + 0.36 * activation;

      if (gateSpec.active) {
        lightningMesh.visible = true;
        const arr = boltGeo.attributes.position.array;
        let ptr = 0;
        for (let b = 0; b < 12; b++) {
          const [sx, sy] = prongTipCoords[b];
          const ta = (b / 12) * Math.PI * 2 + Math.sin(elapsed * 2.3 + b) * 0.45;
          const tr = 8 + 14 * (0.5 + 0.5 * Math.sin(elapsed * 4.1 + b * 1.7));
          const ex = Math.cos(ta) * tr, ey = Math.sin(ta) * tr;
          let px = sx, py = sy, pz = 0;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs, jit = s < segs ? (1 - Math.abs(t - 0.5)) * 4.2 : 0;
            const nx = sx + (ex - sx) * t + Math.sin(elapsed * 31 + b * 7.3 + s * 3.1) * jit;
            const ny = sy + (ey - sy) * t + Math.cos(elapsed * 27 + b * 5.1 + s * 4.7) * jit;
            const nz = Math.sin(elapsed * 23 + b + s) * jit * 0.55;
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
    seeds.push({ ang: (i / n) * Math.PI * 2 + (i % 7) * 0.13, rad: 6 + (i % 11) * 3.2, zOff: -((i * 19) % 180) });
    const c = i % 3 === 0 ? [0.75, 0.5, 1.0] : [0.35, 0.95, 1.0];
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
      mat.opacity = 0.92 * env;
      for (let i = 0; i < n; i++) {
        const s = seeds[i], z = -180 + ((s.zOff + elapsed * 460) % 190);
        const x = Math.cos(s.ang + elapsed * 1.4) * s.rad, y = Math.sin(s.ang + elapsed * 1.4) * s.rad, b = i * 6;
        arr[b] = x; arr[b + 1] = y; arr[b + 2] = z; arr[b + 3] = x; arr[b + 4] = y; arr[b + 5] = z + len;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
