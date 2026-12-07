// Unified 3D-normal planetary shader: terrestrial/ice/volcanic relief, drifting cloud shell, warm terminator,
// night-side magma/colony lights, sunlit atmospheric limb scattering & eclipse-shadowed planetary rings.
import * as THREE from 'three';

const NOISE_GLSL = `
  float ph3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float pn3(vec3 x){
    vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(
      mix(mix(ph3(i),ph3(i+vec3(1,0,0)),f.x),mix(ph3(i+vec3(0,1,0)),ph3(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(ph3(i+vec3(0,0,1)),ph3(i+vec3(1,0,1)),f.x),mix(ph3(i+vec3(0,1,1)),ph3(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float pfbm(vec3 p){
    float v=0.0, a=0.52;
    for(int i=0;i<5;i++){ v+=a*pn3(p); p=p*2.06+vec3(7.3,-4.1,9.7); a*=0.5; }
    return v;
  }
  float pfbm3(vec3 p){
    float v=0.0, a=0.54;
    for(int i=0;i<3;i++){ v+=a*pn3(p); p=p*2.12+vec3(5.1,-3.7,8.3); a*=0.5; }
    return v;
  }
`;

const EMPTY_RING_TEX = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
EMPTY_RING_TEX.needsUpdate = true;

let ringGapTexCache = new Map();

function hash1D(x) {
  const s = Math.sin(x * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function noise1D(x) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash1D(i) * (1 - u) + hash1D(i + 1) * u;
}
function fbm1D(x, oct = 5) {
  let v = 0, a = 0.52, freq = 1.0;
  for (let i = 0; i < oct; i++) { v += a * noise1D(x * freq); freq *= 2.13; a *= 0.5; }
  return v;
}

function getMultiGapRingTexture(tintA, tintB, key) {
  if (ringGapTexCache.has(key)) return ringGapTexCache.get(key);
  const w = 2048, c = document.createElement('canvas'); c.width = w; c.height = 4;
  const g = c.getContext('2d'), cInner = new THREE.Color(tintA), cOuter = new THREE.Color(tintB);
  const cWarmDust = new THREE.Color(tintB).lerp(new THREE.Color('#e6d2b5'), 0.48);
  const seedOff = (key.charCodeAt(0) || 7) * 19.3;

  // 68 deterministic non-uniform ice/dust ringlets of varying center, width & optical depth (zero uniform sine coil!)
  const ringlets = [];
  for (let i = 0; i < 68; i++) {
    const u = hash1D(i * 3.71 + seedOff);
    const width = 0.0014 + Math.pow(hash1D(i * 7.13 + seedOff), 2.2) * 0.0115;
    const weight = 0.05 + hash1D(i * 11.3 + seedOff) * 0.24;
    ringlets.push({ center: 0.03 + u * 0.91, invW: 1.0 / width, weight });
  }

  for (let x = 0; x < w; x++) {
    const t = x / w;
    // Multi-scale 1D FBM + fine micro-striation
    const macro = fbm1D(t * 14.0 + seedOff, 4);
    const meso = fbm1D(t * 68.0 + seedOff * 1.7, 4);
    const micro = fbm1D(t * 265.0 + seedOff * 2.3, 3);
    let filamentSum = 0;
    for (let k = 0; k < ringlets.length; k++) {
      const d = (t - ringlets[k].center) * ringlets[k].invW;
      if (Math.abs(d) < 2.6) filamentSum += Math.exp(-d * d) * ringlets[k].weight;
    }

    // Regional Saturnian optical depth envelope: C-ring (gossamer) -> B-ring (dense) -> Cassini -> A-ring -> Encke -> F-ring
    let zone = 0.0;
    if (t < 0.205) {
      zone = 0.05 + 0.14 * smoothstepJS(0.01, 0.19, t) * (0.4 + 0.6 * meso);
    } else if (t < 0.528) {
      zone = 0.20 + 0.30 * macro + 0.16 * filamentSum;
      if (t > 0.312 && t < 0.321) zone *= 0.12; // Maxwell-type narrow division
      if (t > 0.438 && t < 0.445) zone *= 0.18;
    } else if (t < 0.606) {
      // Wide dark Cassini Division with faint hairline Huygens ringlet
      const huygens = Math.exp(-Math.pow((t - 0.562) / 0.0028, 2.0)) * 0.16;
      zone = 0.008 + huygens;
    } else if (t < 0.932) {
      zone = 0.13 + 0.21 * meso + 0.11 * filamentSum;
      if (t > 0.804 && t < 0.824) zone *= 0.03; // Crisp Encke Gap
      if (t > 0.908 && t < 0.915) zone *= 0.06; // Keeler micro-gap
    } else if (t > 0.958 && t < 0.974) {
      zone = Math.exp(-Math.pow((t - 0.966) / 0.0042, 2.0)) * 0.25; // Narrow shepherd F-ring
    }

    const innerFeather = smoothstepJS(0.0, 0.035, t), outerFeather = smoothstepJS(1.0, 0.975, t);
    let alpha = zone * (0.68 + 0.32 * micro) * innerFeather * outerFeather;
    alpha = alpha < 0.012 ? alpha : Math.max(0.04, Math.min(0.54, alpha));

    // Subtle cool-slate C-ring -> warm-dust B-ring -> icy-cyan outer A-ring chromatic shift
    const col = cInner.clone();
    if (t >= 0.205 && t < 0.53) col.lerp(cWarmDust, 0.45 + 0.45 * macro);
    else if (t >= 0.60) col.lerp(cOuter, 0.55 + 0.40 * micro);
    else col.lerp(cOuter, 0.22 * meso);

    const r = Math.round(col.r * 255), gr = Math.round(col.g * 255), b = Math.round(col.b * 255);
    g.fillStyle = `rgba(${r},${gr},${b},${alpha.toFixed(4)})`;
    g.fillRect(x, 0, 1, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  ringGapTexCache.set(key, tex);
  return tex;
}

function smoothstepJS(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function createRealisticPlanetAssembly(spec, sunDir, seed = 101) {
  const group = new THREE.Group();
  const radius = spec.radius;
  const isGas = spec.kind === 'gas_giant' || spec.kind === 'super_gas';
  const isVolcanic = spec.kind === 'volcanic_world';
  const isCrystal = spec.kind === 'crystal_planet';
  const sunVec = (spec.phaseLightDir ? new THREE.Vector3().fromArray(spec.phaseLightDir) : sunDir.clone()).normalize();
  const ringSunVec = sunDir.clone().normalize();

  const cLow = new THREE.Color(spec.oceanColor || (isGas ? '#14324a' : isVolcanic ? '#170f0d' : isCrystal ? '#201538' : '#1b354d'));
  const cMid = new THREE.Color(spec.baseColor || (isGas ? '#4d7a96' : isVolcanic ? '#38251e' : isCrystal ? '#4a356e' : '#5e768c'));
  const cHigh = new THREE.Color(spec.bandColor || spec.craterColor || (isGas ? '#c8dce8' : isVolcanic ? '#694433' : '#c5d6e6'));
  const cAtmo = new THREE.Color(spec.atmosphereColor || 0x5ab8ff);
  const atmoInt = spec.atmoIntensity ?? 0.92;

  const uTime = { value: 0 };
  const uSun = { value: sunVec };

  // 1. Main Planetary Sphere: Cassini Anisotropic Zonal Jets, Spiral Storm Vortex, Ring Cast Shadow & 3D Relief
  const surfMat = new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: {
      uSunDir: uSun, uTime, uSeed: { value: (seed % 97) * 1.37 + radius * 0.001 },
      uColLow: { value: cLow }, uColMid: { value: cMid }, uColHigh: { value: cHigh }, uAtmoCol: { value: cAtmo },
      uMode: { value: isGas ? 1.0 : isVolcanic ? 2.0 : isCrystal ? 3.0 : 0.0 },
      uHasClouds: { value: spec.hasClouds === false || isVolcanic ? 0.0 : (isGas ? 0.0 : 1.0) },
      uAtmoInt: { value: atmoInt },
      uHasRing: { value: 0.0 },
      uRingInner: { value: 1.0 },
      uRingOuter: { value: 2.0 },
      uRingNormal: { value: new THREE.Vector3(0, 1, 0) },
      uRingMap: { value: EMPTY_RING_TEX },
    },
    vertexShader: `
      varying vec3 vObjN, vWorldN, vWorldPos, vRelPos;
      varying mat3 vMat3;
      void main(){
        vObjN = normalize(position);
        vMat3 = mat3(modelMatrix);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 wc = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vWorldPos = wp.xyz;
        vRelPos = wp.xyz - wc;
        vWorldN = normalize(vMat3 * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec3 vObjN, vWorldN, vWorldPos, vRelPos;
      varying mat3 vMat3;
      uniform vec3 uSunDir, uColLow, uColMid, uColHigh, uAtmoCol, uRingNormal;
      uniform float uTime, uSeed, uMode, uHasClouds, uAtmoInt, uHasRing, uRingInner, uRingOuter;
      uniform sampler2D uRingMap;
      ${NOISE_GLSL}

      // Logarithmic-spiral anticyclonic storm oval + Rossby wake wave-train (warm convective core, zero black ink holes!)
      vec3 evalStormVortex(float lon, float lat, vec2 ctr, vec2 invR, float spinDir){
        float dLon = atan(sin(lon - ctr.x), cos(lon - ctr.x));
        float dLat = lat - ctr.y;
        vec2 q = vec2(dLon * invR.x, dLat * invR.y);
        float r2 = dot(q, q);
        float sH = 0.0, sWall = 0.0, sAmberCore = 0.0;
        if (r2 < 3.1) {
          float rad = sqrt(r2);
          float ang = atan(q.y, q.x) + spinDir * 3.6 * exp(-r2 * 1.95);
          float arm2 = 0.5 + 0.5 * cos(ang * 2.0 - rad * 10.5);
          float arm4 = 0.5 + 0.5 * sin(ang * 4.0 - rad * 16.0);
          float eyeRing = exp(-pow((rad - 0.48) / 0.22, 2.0));
          float innerEye = exp(-r2 * 11.5);
          float spiralArms = exp(-r2 * 1.25) * smoothstep(0.12, 0.42, rad) * (arm2 * 0.68 + arm4 * 0.32);
          sAmberCore = clamp(innerEye * 0.92 + exp(-r2 * 2.2) * (1.0 - arm2) * 0.30, 0.0, 1.0);
          sWall = clamp(eyeRing * (0.62 + 0.38 * arm2) + spiralArms * 0.74, 0.0, 1.0);
          sH = spiralArms * 0.32 + eyeRing * 0.38 - innerEye * 0.16;
        }
        float wLon = dLon * spinDir;
        if (wLon > 0.04 && wLon < 0.95 && abs(dLat) < 0.15) {
          float wEnv = exp(-wLon * 3.0) * exp(-pow(dLat / 0.058, 2.0));
          float wOsc = 0.5 + 0.5 * sin(wLon * 36.0 + sin(dLat * 54.0) * 1.5);
          sH += wEnv * (wOsc - 0.35) * 0.28;
          sWall += wEnv * wOsc * 0.26;
        }
        return vec3(sH, sWall, sAmberCore);
      }

      // Cassini-grade anisotropic zonal jet shear + Kelvin-Helmholtz festoons + 48x-135x silk cirrus filaments
      vec4 evalGasAtmosphere(vec3 n){
        float lat = asin(clamp(n.y, -0.999, 0.999));
        float lon = atan(n.x, n.z);
        float jet = sin(lat * 20.0 + uSeed * 0.35) + 0.45 * sin(lat * 46.0 + 1.2) + 0.20 * cos(lat * 76.0 - 0.5);
        float shear = jet * 0.27 + uTime * 0.0035;
        float cs = cos(shear), sn = sin(shear);
        vec2 xzS = vec2(n.x * cs - n.z * sn, n.x * sn + n.z * cs);

        // 1.1x longitudinal vs 7.4x latitudinal stretch eliminates isotropic cotton blobs completely
        vec3 pAniso = vec3(xzS.x * 1.12, lat * 7.4, xzS.y * 1.12);
        float wMeso = pfbm3(pAniso * 2.25 + vec3(uSeed, 0.0, -uSeed * 0.6));
        float wEddy = pfbm3(pAniso * 5.2 + vec3(wMeso * 1.9, jet * 0.55, uSeed * 0.8));

        float latW = lat + (wMeso - 0.5) * 0.088 + (wEddy - 0.5) * 0.038;
        float zMacro = 0.5 + 0.5 * sin(latW * 18.5 + sin(latW * 6.5 + 0.7) * 1.35);
        float zMeso  = 0.5 + 0.5 * cos(latW * 45.0 - wMeso * 3.9 + jet * 0.85);
        float zRibbon = 0.5 + 0.5 * sin(latW * 94.0 + wEddy * 5.0 - jet * 1.55);

        // High-frequency 48x-135x stretched silk cirrus micro-filaments
        vec3 pSilk = vec3(xzS.x * 1.24, latW * 9.0, xzS.y * 1.24);
        float f48  = pn3(pSilk * 15.5 + vec3(wEddy * 3.2, wMeso * 2.1, uSeed));
        float f135 = pn3(pSilk * 34.0 - vec3(wMeso * 4.0, wEddy * 2.8, -uSeed));
        float silk = f48 * 0.64 + f135 * 0.36;

        // Festoon curls concentrated along shear zones between dark belts and bright zones
        float shearEdge = 1.0 - abs(zMacro * 2.0 - 1.0);
        float festoon = (wEddy - 0.48) * shearEdge * 0.36;

        // Primary Great Anticyclonic Spiral Oval + gentle northern convective plume eddy (away from dark terminator pit!)
        vec3 stA = evalStormVortex(lon, lat, vec2(-0.24, -0.22), vec2(4.7, 9.0), 1.0);
        vec3 stB = evalStormVortex(lon, lat, vec2(0.46, 0.17), vec2(6.6, 12.2), -1.0);
        float stormH = stA.x + stB.x * 0.65;
        float eyeWall = clamp(stA.y + stB.y * 0.75, 0.0, 1.0);
        float amberCore = clamp(stA.z + stB.z * 0.45, 0.0, 1.0);

        float polarDark = smoothstep(1.42, 0.86, abs(lat));
        float hRaw = (zMacro * 0.40 + zMeso * 0.24 + zRibbon * 0.14 + silk * 0.18 + festoon * 0.72) * (0.58 + 0.42 * polarDark) + stormH * 0.22;
        float hSoft = 0.50 + (hRaw - 0.50) * 0.54;
        return vec4(clamp(hSoft, 0.20, 0.86), silk, eyeWall * 0.62, amberCore * 0.55);
      }

      float heightField(vec3 n){
        if (uMode > 0.5 && uMode < 1.5) return evalGasAtmosphere(n).x;
        vec3 p = n * 3.8 + vec3(uSeed);
        vec3 q = vec3(pfbm(p), pfbm(p + vec3(4.2, 1.8, -2.5)), pfbm(p + vec3(-3.1, 5.4, 2.1)));
        return pfbm(p * 1.45 + q * 1.15);
      }

      void main(){
        vec3 rawN = normalize(vWorldN);
        vec3 N = rawN;
        vec3 oN = normalize(vObjN);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float rawNdotL = dot(rawN, L);
        float muV = clamp(dot(rawN, V), 0.0, 1.0);
        bool isGasMode = (uMode > 0.5 && uMode < 1.5);
        vec4 gasData = isGasMode ? evalGasAtmosphere(oN) : vec4(0.0);
        float h = isGasMode ? gasData.x : heightField(oN);

        // Object-space 3D finite-difference relief (ultra-subtle <=0.14 matte cloud undulation on gas giants, crisp relief on rocky moons)
        vec3 ot1 = normalize(cross(oN, abs(oN.y) < 0.9 ? vec3(0,1,0) : vec3(1,0,0)));
        vec3 ot2 = cross(oN, ot1);
        float eps = isGasMode ? 0.0042 : 0.008;
        float hx = heightField(normalize(oN + ot1 * eps)) - h;
        float hy = heightField(normalize(oN + ot2 * eps)) - h;
        float bumpScale = isGasMode
          ? (0.14 * smoothstep(0.10, 0.42, muV) * smoothstep(0.08, 0.36, rawNdotL))
          : 15.0;
        N = normalize(rawN - normalize(vMat3 * (ot1 * hx + ot2 * hy + 1e-6)) * length(vec2(hx, hy)) * bumpScale);

        float NdotL = dot(N, L);
        float day = isGasMode ? smoothstep(-0.04, 0.22, rawNdotL) : smoothstep(-0.06, 0.16, NdotL);
        float term = exp(-pow((rawNdotL - 0.02) / 0.13, 2.0)) * smoothstep(-0.20, 0.10, NdotL);

        vec3 albedo;
        if (isGasMode) {
          // Converged matte atmospheric haze palette (peak <= 0.58, zero harsh white zebra bands, zero dark spots)
          float latBand = asin(clamp(oN.y, -0.999, 0.999));
          float eqWarmth = exp(-pow(latBand * 1.95, 2.0));
          float altWarmBand = (0.5 + 0.5 * cos(latBand * 12.5 + 0.35)) * smoothstep(1.18, 0.35, abs(latBand));
          float warmMix = clamp(eqWarmth * 0.52 + altWarmBand * 0.34, 0.0, 0.78);

          vec3 cDeepBelt  = mix(uColLow, uColMid, 0.24) * 0.86;
          vec3 cSlateJet  = mix(uColLow, uColMid, 0.62);
          vec3 cTaupeBelt = mix(uColMid, vec3(0.52, 0.43, 0.33), 0.44 + 0.14 * eqWarmth);
          vec3 cHazeCream = mix(uColHigh * 0.76, vec3(0.60, 0.55, 0.47), 0.48);
          vec3 cSoftSilk  = mix(uColHigh * 0.80, vec3(0.63, 0.59, 0.53), 0.52);

          albedo = mix(cDeepBelt, cSlateJet, smoothstep(0.20, 0.40, h));
          albedo = mix(albedo, mix(uColMid * 0.92, cTaupeBelt, warmMix), smoothstep(0.36, 0.56, h));
          albedo = mix(albedo, mix(mix(uColMid, uColHigh * 0.76, 0.50), cHazeCream, warmMix * 0.72), smoothstep(0.52, 0.72, h));
          albedo = mix(albedo, mix(uColHigh * 0.78, cSoftSilk, 0.45 + 0.32 * warmMix), smoothstep(0.68, 0.86, h));

          vec3 cStormEye = mix(cSlateJet * 1.04, vec3(0.50, 0.39, 0.28), 0.46);
          albedo = mix(albedo, cStormEye, gasData.w * 0.42);
          float cirrusMask = clamp(smoothstep(0.68, 0.88, h) * (0.40 + 0.60 * gasData.y) + gasData.z * 0.55, 0.0, 1.0);
          albedo = mix(albedo, cSoftSilk, cirrusMask * 0.50);
          albedo = min(albedo, vec3(0.58));
        } else {
          albedo = mix(uColLow, uColMid, smoothstep(0.26, 0.56, h));
          albedo = mix(albedo, uColHigh, smoothstep(0.56, 0.85, h));
        }

        if (uHasClouds > 0.5) {
          float cl = pfbm(oN * 4.6 + vec3(uTime * 0.007 + uSeed, -0.02, 0.03));
          albedo *= 1.0 - 0.42 * smoothstep(0.52, 0.78, cl);
        }

        // Real-time Ring-onto-Planet Cast Shadow (samples 68-ringlet optical depth & Cassini Division sunlit gap!)
        float ringShadow = 1.0;
        if (uHasRing > 0.5 && rawNdotL > -0.03) {
          float rDenom = dot(L, uRingNormal);
          if (abs(rDenom) > 1e-4) {
            float tHit = -dot(vRelPos, uRingNormal) / rDenom;
            if (tHit > 0.0) {
              float rHit = length(vRelPos + L * tHit);
              if (rHit > uRingInner && rHit < uRingOuter) {
                float rUv = (rHit - uRingInner) / (uRingOuter - uRingInner);
                float rOpt = texture2D(uRingMap, vec2(rUv, 0.5)).a;
                ringShadow = 1.0 - clamp(rOpt * 1.72, 0.0, 0.86);
              }
            }
          }
        }

        vec3 H = normalize(L + V);
        float specMask = isGasMode ? 0.0 : (uMode < 0.5 ? (1.0 - smoothstep(0.32, 0.46, h)) * 0.45 : (uMode > 2.5 ? 0.24 : 0.05));
        float spec = pow(max(0.0, dot(N, H)), 42.0) * specMask * day * ringShadow;

        float nightFloor = isGasMode ? 0.0008 : 0.0018;
        float diffCurve = isGasMode ? pow(max(0.0, NdotL), 0.94) : max(0.0, NdotL);
        vec3 lit = albedo * (nightFloor + 0.92 * diffCurve * day * ringShadow) + vec3(1.0, 0.95, 0.88) * spec;

        if (isGasMode) {
          // Physical Minnaert/Eddington atmospheric limb darkening + subtle same-hue Rayleigh scattering haze
          lit *= mix(0.45, 1.0, pow(muV, 0.42));
          vec3 sameHueHaze = mix(uColMid, uAtmoCol, 0.34) * 0.44;
          float hazeWeight = (1.0 - pow(muV, 0.68)) * 0.30 * smoothstep(-0.02, 0.42, rawNdotL);
          lit = mix(lit, sameHueHaze * (0.25 + 0.75 * max(0.0, rawNdotL)) * ringShadow, hazeWeight);
        } else {
          lit += vec3(0.85, 0.42, 0.16) * term * 0.16 * (0.4 + 0.6 * albedo) * (0.35 + 0.65 * ringShadow);
        }

        // Ultra-tight same-hue limb scatter (zero harsh neon outline, nightside stays <= 0.0015 deep-space black)
        float innerLimb = pow(1.0 - muV, 6.8);
        float sunLimb = smoothstep(0.0, 0.55, rawNdotL);
        vec3 limbHue = mix(uColMid, uAtmoCol, 0.42);
        lit += limbHue * innerLimb * sunLimb * (isGasMode ? 0.14 : min(0.26, 0.28 * uAtmoInt));

        // Night-side emissive lava fissures or sparse outpost light clusters
        float night = smoothstep(0.06, -0.22, rawNdotL);
        if (uMode > 1.5 && uMode < 2.5) {
          float warp = pfbm(oN * 6.5 + vec3(uSeed));
          float crack = 1.0 - abs(pn3(oN * 32.0 + warp * 3.8 + vec3(uSeed)) * 2.0 - 1.0);
          float crack2 = 1.0 - abs(pn3(oN * 64.0 - warp * 2.4) * 2.0 - 1.0);
          float lava = pow(smoothstep(0.86, 0.985, crack * 0.72 + crack2 * 0.28), 2.8) * (0.28 + 0.72 * night);
          lit += vec3(2.2, 0.56, 0.08) * lava;
        } else if (uMode < 0.5 || uMode > 2.5) {
          float city = smoothstep(0.85, 0.95, pn3(oN * 26.0 + vec3(uSeed * 2.0))) * smoothstep(0.42, 0.65, h);
          lit += vec3(1.35, 0.95, 0.52) * city * night * 0.62;
        }

        gl_FragColor = vec4(min(lit, vec3(2.4)), 1.0);
      }`,
  });
  const sphereMesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), surfMat);
  group.add(sphereMesh);

  // 2. Drifting Cloud Shell (x1.012) for Terrestrial / Ice Worlds
  let cloudMesh = null;
  if (!isGas && !isVolcanic && spec.hasClouds !== false) {
    const cloudMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uSunDir: uSun, uTime, uSeed: { value: (seed % 97) * 1.37 + radius * 0.001 } },
      vertexShader: `varying vec3 vObjN, vWorldN; void main(){ vObjN=normalize(position); vWorldN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vObjN, vWorldN; uniform vec3 uSunDir; uniform float uTime, uSeed;
        ${NOISE_GLSL}
        void main(){
          float cl = pfbm(vObjN * 4.6 + vec3(uTime * 0.007 + uSeed, 0.0, 0.0));
          float alpha = smoothstep(0.51, 0.80, cl) * 0.58;
          if (alpha < 0.01) discard;
          float ndl = dot(normalize(vWorldN), normalize(uSunDir));
          float lit = 0.018 + 0.95 * smoothstep(-0.08, 0.35, ndl);
          vec3 col = mix(vec3(0.85, 0.45, 0.22), vec3(0.92, 0.96, 1.0), smoothstep(-0.04, 0.22, ndl)) * lit;
          gl_FragColor = vec4(col * 0.88, alpha);
        }`,
    });
    cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.012, 48, 36), cloudMat);
    group.add(cloudMesh);
  }

  // 3. Sun-Side Thin Atmospheric Haze Corona (x1.022, same-hue soft fade — zero harsh neon rim!)
  const cAtmoMatched = cMid.clone().lerp(cAtmo, 0.42);
  const atmoMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uColor: { value: cAtmoMatched }, uSunDir: uSun, uIntensity: { value: atmoInt } },
    vertexShader: `
      varying vec3 vWorldN, vWorldPos;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec3 vWorldN, vWorldPos; uniform vec3 uColor, uSunDir; uniform float uIntensity;
      void main(){
        vec3 N = normalize(vWorldN);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = clamp(dot(-N, V), 0.0, 1.0);
        float corona = pow(clamp(NdotV / 0.205, 0.0, 1.0), 3.4);
        float ndl = dot(N, normalize(uSunDir));
        float sunMask = smoothstep(0.0, 0.58, ndl);
        float peak = min(0.22, 0.24 * uIntensity);
        gl_FragColor = vec4(uColor * corona * sunMask * peak, corona * sunMask * 0.24);
      }`,
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.022, 56, 40), atmoMat));

  // 4. Multi-Gap Planetary Ring with Real-Time Planet Sphere Eclipse Shadow!
  let ringMesh = null;
  if (spec.ringOuter) {
    const ringTex = getMultiGapRingTexture(
      spec.ringColorA || (isCrystal ? '#8b5ec4' : '#7ba6bf'),
      spec.ringColorB || (isCrystal ? '#e0c6ff' : '#d8ecf8'),
      `${spec.id || spec.kind}`
    );
    const ringGeo = new THREE.RingGeometry(spec.ringInner, spec.ringOuter, 128, 1);
    const pos = ringGeo.attributes.position, uv = ringGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - spec.ringInner) / (spec.ringOuter - spec.ringInner), 0.5);
    }
    const ringMat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
      uniforms: {
        uMap: { value: ringTex }, uSunDir: { value: spec.phaseLightDir ? sunVec : ringSunVec },
        uPlanetCenter: { value: new THREE.Vector3() }, uPlanetRadius: { value: radius },
      },
      vertexShader: `
        varying vec2 vUv; varying vec3 vWorldPos;
        void main(){
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        varying vec2 vUv; varying vec3 vWorldPos;
        uniform sampler2D uMap; uniform vec3 uSunDir, uPlanetCenter; uniform float uPlanetRadius;
        void main(){
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.005) discard;
          vec3 rel = vWorldPos - uPlanetCenter;
          vec3 L = normalize(uSunDir);
          float along = dot(rel, L);
          float perp = length(rel - L * along);
          float shadow = along < 0.0 ? mix(0.002, 1.0, smoothstep(uPlanetRadius * 0.992, uPlanetRadius * 1.032, perp)) : 1.0;
          gl_FragColor = vec4(tex.rgb * 0.78 * shadow, tex.a);
        }`,
    });
    ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.set(Math.PI / 2 + (spec.ringTilt?.[0] || 0), spec.ringTilt?.[1] || 0, spec.ringTilt?.[2] || 0);
    group.add(ringMesh);

    const ringNormal = new THREE.Vector3(0, 0, 1).applyEuler(ringMesh.rotation).normalize();
    surfMat.uniforms.uHasRing.value = 1.0;
    surfMat.uniforms.uRingInner.value = spec.ringInner;
    surfMat.uniforms.uRingOuter.value = spec.ringOuter;
    surfMat.uniforms.uRingNormal.value.copy(ringNormal);
    surfMat.uniforms.uRingMap.value = ringTex;
  }

  const tmpWorldCenter = new THREE.Vector3();
  return {
    group,
    sphereMesh,
    update(dt, elapsed) {
      uTime.value = elapsed;
      sphereMesh.rotation.y += dt * (spec.spinRate ?? 0.022);
      if (cloudMesh) cloudMesh.rotation.y += dt * ((spec.spinRate ?? 0.022) * 1.35);
      if (ringMesh) {
        group.getWorldPosition(tmpWorldCenter);
        ringMesh.material.uniforms.uPlanetCenter.value.copy(tmpWorldCenter);
      }
    },
  };
}
