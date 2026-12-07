// Domain-warped 3D FBM deep-space nebula, ridged dark dust lanes, 36k blackbody stars & anamorphic solar flare.
import * as THREE from 'three';
import { createSeededRng } from '../rng.js';

const SECTOR_SKY_THEMES = [
  {
    bgBase: '#020408', nebPrimary: '#0d293d', nebSecondary: '#183f54', dustTint: '#010205',
    coreWarm: '#b87338', coreCool: '#6ec4c8',
    sunColor: '#fff1d8', sunDir: [-0.52, 0.28, -0.806], galTilt: [0.42, 0.84, -0.34],
    rimColor: 0x2c688a, hemiSky: 0x1b425c, sunIntensity: 3.65,
  },
  {
    bgBase: '#030207', nebPrimary: '#201036', nebSecondary: '#3b1947', dustTint: '#020105',
    coreWarm: '#b5627d', coreCool: '#66a8c4',
    sunColor: '#dce6ff', sunDir: [0.56, 0.31, -0.768], galTilt: [-0.48, 0.81, 0.33],
    rimColor: 0x56388a, hemiSky: 0x2e1b4d, sunIntensity: 3.45,
  },
  {
    bgBase: '#040201', nebPrimary: '#2e1308', nebSecondary: '#4a220e', dustTint: '#020101',
    coreWarm: '#c47432', coreCool: '#8c4320',
    sunColor: '#ffb478', sunDir: [-0.48, 0.28, -0.83], galTilt: [0.31, 0.88, 0.36],
    rimColor: 0x8a441e, hemiSky: 0x47200e, sunIntensity: 3.85,
  },
];

let flareStreakTex = null, hexGhostTex = null, starCrossTex = null;

function getAnamorphicStreakTex() {
  if (flareStreakTex) return flareStreakTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const g = c.getContext('2d'), img = g.createImageData(512, 64);
  for (let y = 0; y < 64; y++) {
    const vy = Math.abs((y + 0.5) / 32 - 1);
    const coreY = Math.exp(-vy * vy * 92.0), haloY = Math.exp(-vy * vy * 12.0);
    for (let x = 0; x < 512; x++) {
      const vx = Math.abs((x + 0.5) / 256 - 1);
      const fx = Math.pow(Math.max(0, 1 - vx), 2.2);
      const a = Math.min(1, (coreY * 0.95 + haloY * 0.18) * fx);
      const i = (y * 512 + x) * 4;
      img.data[i] = 195; img.data[i + 1] = 236; img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  flareStreakTex = new THREE.CanvasTexture(c);
  return flareStreakTex;
}

function getHexGhostTex() {
  if (hexGhostTex) return hexGhostTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  const grad = g.createRadialGradient(0, 0, 8, 0, 0, 56);
  grad.addColorStop(0, 'rgba(180,225,255,0.22)');
  grad.addColorStop(0.75, 'rgba(120,195,255,0.45)');
  grad.addColorStop(1, 'rgba(80,160,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    if (i === 0) g.moveTo(Math.cos(a) * 54, Math.sin(a) * 54);
    else g.lineTo(Math.cos(a) * 54, Math.sin(a) * 54);
  }
  g.closePath(); g.fill();
  hexGhostTex = new THREE.CanvasTexture(c);
  return hexGhostTex;
}

function getStarCrossTex() {
  if (starCrossTex) return starCrossTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = (x - 63.5) / 63.5, dy = (y - 63.5) / 63.5, r = Math.hypot(dx, dy);
      const core = Math.exp(-r * r * 26.0);
      const spX = Math.exp(-dy * dy * 180.0) * Math.pow(Math.max(0, 1 - Math.abs(dx)), 2.2);
      const spY = Math.exp(-dx * dx * 180.0) * Math.pow(Math.max(0, 1 - Math.abs(dy)), 2.2);
      const v = Math.min(1, core + (spX + spY) * 0.55);
      const i = (y * 128 + x) * 4;
      img.data[i] = 240; img.data[i + 1] = 248; img.data[i + 2] = 255; img.data[i + 3] = Math.round(v * 255);
    }
  }
  g.putImageData(img, 0, 0);
  starCrossTex = new THREE.CanvasTexture(c);
  return starCrossTex;
}

export function getSectorSkyTheme(sectorIndex) {
  return SECTOR_SKY_THEMES[sectorIndex] || SECTOR_SKY_THEMES[0];
}

export function buildDeepNebulaAndStars(sectorIndex = 0, seed = 20261206) {
  const theme = getSectorSkyTheme(sectorIndex);
  const rng = createSeededRng(seed + (sectorIndex + 1) * 6151);
  const group = new THREE.Group();
  const galNorm = new THREE.Vector3().fromArray(theme.galTilt).normalize();
  const sunDir = new THREE.Vector3().fromArray(theme.sunDir).normalize();

  // 1. Domain-warped 5-octave emission nebula + localized backlit star-forming cores + 0.92 ridged dark dust extinction
  const nebMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: {
      uBg: { value: new THREE.Color(theme.bgBase) },
      uNebA: { value: new THREE.Color(theme.nebPrimary) },
      uNebB: { value: new THREE.Color(theme.nebSecondary) },
      uDust: { value: new THREE.Color(theme.dustTint) },
      uCoreWarm: { value: new THREE.Color(theme.coreWarm || '#b87338') },
      uCoreCool: { value: new THREE.Color(theme.coreCool || '#6ec4c8') },
      uGalN: { value: galNorm },
      uSunDir: { value: sunDir },
      uSunCol: { value: new THREE.Color(theme.sunColor) },
      uSeed: { value: sectorIndex * 4.3 + 1.7 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uBg, uNebA, uNebB, uDust, uCoreWarm, uCoreCool, uGalN, uSunDir, uSunCol;
      uniform float uSeed;
      float h3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){
        vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(
          mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      float fbm(vec3 p){
        float v=0.0, a=0.5;
        for(int i=0;i<5;i++){ v+=a*n3(p); p=p*2.04+vec3(13.1,-7.4,5.2); a*=0.5; }
        return v;
      }
      float ridged(vec3 p){
        float v=0.0, a=0.52, w=1.0;
        for(int i=0;i<5;i++){
          float r=1.0-abs(n3(p)*2.0-1.0);
          r=r*r*w; w=clamp(r*1.8,0.0,1.0);
          v+=r*a; p=p*2.12+vec3(-4.2,8.7,3.1); a*=0.5;
        }
        return v;
      }
      void main(){
        vec3 d=normalize(vDir);
        float plane=exp(-pow(abs(dot(d,uGalN))*2.45,1.38));
        vec3 sp=d*2.3+vec3(uSeed,-uSeed*0.6,uSeed*0.35);
        vec3 warp=vec3(fbm(sp),fbm(sp+vec3(5.2,1.3,2.8)),fbm(sp+vec3(1.7,9.2,4.1)));
        float gasA=fbm(sp*1.25+warp*1.55);
        float gasB=fbm(sp*2.45-warp*1.15);
        vec3 col=uBg;
        col+=uNebA*smoothstep(0.40,0.88,gasA)*(0.08+0.58*plane);
        col+=uNebB*smoothstep(0.46,0.90,gasB)*(0.06+0.46*plane);

        // Localized backlit star-forming cloud cavities (warm amber inner cavity -> cool mint-cyan ionized rim)
        float coreField=clamp(gasA*gasB*1.58+gasA*0.18,0.0,1.08);
        float core=pow(smoothstep(0.45,0.84,coreField),2.05)*plane;
        vec3 coreEmit=mix(uCoreCool,uCoreWarm,smoothstep(0.42,0.70,gasB));
        col+=coreEmit*core*0.86;

        // Sharp foreground multi-frequency ridged dark interstellar dust filaments cutting across backlit cores
        float dustMacro=ridged(sp*1.85+warp*0.85);
        float dustFine=ridged(sp*3.85+warp*1.25);
        float dustLane=clamp(smoothstep(0.45,0.78,dustMacro)*0.50+smoothstep(0.51,0.79,dustFine)*0.78,0.0,1.0)*(0.26+0.74*plane);
        col=mix(col,uDust,dustLane*0.93);
        col=min(col,vec3(0.58));
        float sunCos=max(0.0,dot(d,uSunDir));
        col+=uSunCol*(pow(sunCos,3200.0)*14.0+pow(sunCos,360.0)*0.32+pow(sunCos,18.0)*0.022);
        gl_FragColor=vec4(col,1.0);
      }`,
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(900000, 48, 32), nebMat));

  // 2. 38,000 Power-Law Blackbody Pinpoint Stars (94%+ ultra-fine dust pinpoints, zero snowflake bloat)
  const starCount = 38000;
  const pos = new Float32Array(starCount * 3);
  const col = new Float32Array(starCount * 3);
  const mag = new Float32Array(starCount);
  const blackbody = [
    new THREE.Color('#afcfff'), new THREE.Color('#dae8ff'),
    new THREE.Color('#f5f7ff'), new THREE.Color('#ffe5bd'), new THREE.Color('#ffb578'),
  ];
  const brightAnchors = [];
  for (let i = 0; i < starCount; i++) {
    let u = rng.range(-1, 1);
    if (i % 3 !== 0) u = Math.tanh(u * 1.45) * 0.52;
    const th = rng.range(0, Math.PI * 2), s = Math.sqrt(Math.max(0, 1 - u * u)), R = 820000;
    const vx = s * Math.cos(th), vy = u, vz = s * Math.sin(th);
    pos[i * 3] = vx * R; pos[i * 3 + 1] = vy * R; pos[i * 3 + 2] = vz * R;
    const rVal = rng.next();
    const isBright = rVal > 0.945;
    const pLaw = isBright ? Math.pow((rVal - 0.945) / 0.055, 2.5) : 0.0;
    mag[i] = isBright ? (1.15 + pLaw * 1.75) : (0.58 + rVal * 0.42);
    const c = blackbody[Math.min(4, Math.floor(Math.pow(rng.next(), 1.25) * 5))];
    const lum = isBright ? (0.36 + pLaw * 1.28) : (0.045 + Math.pow(rVal, 2.4) * 0.19);
    col[i * 3] = c.r * lum; col[i * 3 + 1] = c.g * lum; col[i * 3 + 2] = c.b * lum;
    if (brightAnchors.length < 14 && pLaw > 0.72) {
      brightAnchors.push({ dir: new THREE.Vector3(vx, vy, vz), color: c.clone(), scale: 8200 + pLaw * 9200 });
    }
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  starGeo.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
  const starMat = new THREE.ShaderMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    uniforms: { uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) } },
    vertexShader: `attribute float aMag; varying vec3 vCol; uniform float uDpr; void main(){ vCol=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize=aMag*uDpr; }`,
    fragmentShader: `varying vec3 vCol; void main(){ vec2 p=gl_PointCoord*2.0-1.0; float r2=dot(p,p); if(r2>1.0) discard; float a=exp(-r2*7.2); gl_FragColor=vec4(vCol,a); }`,
  });
  group.add(new THREE.Points(starGeo, starMat));

  // 14 delicate 4-spike diffraction stars
  const crossTex = getStarCrossTex();
  for (const b of brightAnchors) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: crossTex, color: b.color, transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    sp.position.copy(b.dir).multiplyScalar(790000);
    sp.scale.set(b.scale, b.scale, 1);
    group.add(sp);
  }

  // 3. Primary Sun HDR Core + Horizontal Anamorphic Streak + 3 Subtle Hex Ghosts
  const sunWorldPos = sunDir.clone().multiplyScalar(760000);
  const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({
    map: crossTex, color: new THREE.Color(theme.sunColor).multiplyScalar(3.6),
    transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  sunCore.position.copy(sunWorldPos);
  sunCore.scale.set(64000, 64000, 1);

  const anamorphicStreak = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getAnamorphicStreakTex(), color: new THREE.Color(0xbceaff).lerp(new THREE.Color(theme.sunColor), 0.25).multiplyScalar(2.35),
    transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  anamorphicStreak.position.copy(sunWorldPos);
  anamorphicStreak.scale.set(820000, 12500, 1);
  group.add(sunCore, anamorphicStreak);

  const ghosts = [];
  const ghostTex = getHexGhostTex();
  for (const [frac, sz, op, hex] of [[0.45, 34000, 0.08, 0x7ac8ff], [-0.28, 52000, 0.06, 0xffcfa0], [-0.72, 78000, 0.05, 0x8ad8ff]]) {
    const gs = new THREE.Sprite(new THREE.SpriteMaterial({
      map: ghostTex, color: hex, transparent: true, opacity: op,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
    }));
    gs.scale.set(sz, sz, 1);
    group.add(gs);
    ghosts.push({ sprite: gs, frac, baseOp: op });
  }

  const tmpProj = new THREE.Vector3(), tmpViewFwd = new THREE.Vector3();
  let flareVis = 1.0;

  return {
    group,
    sunDir,
    theme,
    updateFlare(skyCam, occluders = [], dt = 0.016) {
      skyCam.getWorldDirection(tmpViewFwd);
      const facing = tmpViewFwd.dot(sunDir);
      let targetVis = facing > 0.08 ? THREE.MathUtils.smoothstep(facing, 0.08, 0.32) : 0;
      if (targetVis > 0) {
        for (let i = 0; i < occluders.length; i++) {
          const occ = occluders[i];
          const dLen = occ.dir.length();
          if (dLen > 0.001) {
            const cosAng = sunDir.dot(occ.dir) / dLen;
            const angRad = Math.acos(THREE.MathUtils.clamp(cosAng, -1, 1));
            const occAng = Math.asin(THREE.MathUtils.clamp(occ.radius / dLen, 0, 0.98));
            if (angRad < occAng * 1.08) { targetVis = 0; break; }
          }
        }
      }
      flareVis = THREE.MathUtils.lerp(flareVis, targetVis, Math.min(1, dt * 8));
      anamorphicStreak.material.opacity = 0.44 * flareVis;
      sunCore.material.opacity = 0.25 + 0.7 * flareVis;

      tmpProj.copy(sunWorldPos).project(skyCam);
      for (const g of ghosts) {
        g.sprite.visible = flareVis > 0.02;
        if (!g.sprite.visible) continue;
        const gx = tmpProj.x * g.frac, gy = tmpProj.y * g.frac;
        g.sprite.position.set(gx, gy, 0.5).unproject(skyCam).normalize().multiplyScalar(650000);
        g.sprite.material.opacity = g.baseOp * flareVis;
      }
    },
  };
}
