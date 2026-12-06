// Hand-authored HDR HalfFloatType 4-level Gaussian Bloom + Depth-of-Field (Hangar Zoom Bokeh) + ACES Filmic + sRGB postfx.
import * as THREE from 'three';

const FULLSCREEN_VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

export function createHdrPostPipeline(renderer) {
  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadMesh = new THREE.Mesh(quadGeo, null);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);

  const mkRT = (w, h, withDepth = false) => {
    const rt = new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: withDepth,
      stencilBuffer: false,
    });
    if (withDepth) {
      rt.depthTexture = new THREE.DepthTexture(Math.max(2, w), Math.max(2, h));
      rt.depthTexture.type = THREE.UnsignedIntType;
    }
    return rt;
  };

  let baseW = 1, baseH = 1, ssScale = 1.25;
  let sceneRT = null, dofPingRT = null, dofBlurRT = null;
  const downRTs = [], pingRTs = [];
  const LEVELS = 4;

  function allocateTargets(width, height, dpr) {
    ssScale = dpr >= 1.5 ? 1.0 : 1.25;
    baseW = Math.max(2, Math.round(width * dpr * ssScale));
    baseH = Math.max(2, Math.round(height * dpr * ssScale));
    sceneRT?.depthTexture?.dispose();
    sceneRT?.dispose();
    sceneRT = mkRT(baseW, baseH, true);

    dofPingRT?.dispose();
    dofBlurRT?.dispose();
    dofPingRT = mkRT(Math.round(baseW * 0.5), Math.round(baseH * 0.5), false);
    dofBlurRT = mkRT(Math.round(baseW * 0.5), Math.round(baseH * 0.5), false);

    for (let i = 0; i < LEVELS; i++) {
      downRTs[i]?.dispose();
      pingRTs[i]?.dispose();
      const div = 2 << i;
      downRTs[i] = mkRT(Math.round(baseW / div), Math.round(baseH / div), false);
      pingRTs[i] = mkRT(Math.round(baseW / div), Math.round(baseH / div), false);
    }
  }

  // Soft-knee luminance bright-pass threshold (> 1.0, knee 0.32)
  const brightMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uTex: { value: null }, uThreshold: { value: 1.0 }, uKnee: { value: 0.32 } },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      varying vec2 vUv; uniform sampler2D uTex; uniform float uThreshold, uKnee;
      void main(){
        vec3 c = max(vec3(0.0), texture2D(uTex, vUv).rgb);
        c = min(c, vec3(14.0));
        float br = max(c.r, max(c.g, c.b));
        float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
        soft = (soft * soft) / (4.0 * uKnee + 1e-4);
        float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
        gl_FragColor = vec4(c * contrib, 1.0);
      }`,
  });

  // Separable 9-tap Gaussian blur shader
  const blurMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uTex: { value: null }, uStep: { value: new THREE.Vector2() } },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep;
      void main(){
        vec3 s = texture2D(uTex, vUv).rgb * 0.227027;
        s += (texture2D(uTex, vUv + uStep * 1.384615).rgb + texture2D(uTex, vUv - uStep * 1.384615).rgb) * 0.316216;
        s += (texture2D(uTex, vUv + uStep * 3.230769).rgb + texture2D(uTex, vUv - uStep * 3.230769).rgb) * 0.070270;
        gl_FragColor = vec4(s, 1.0);
      }`,
  });

  // Final HDR Composite: sceneHdr (with Depth-of-Field far bokeh when zoomed in hangar) + Bloom -> ACES -> Vignette -> Grain -> sRGB
  const compositeMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      uScene: { value: null },
      uDofBlur: { value: null },
      uDepth: { value: null },
      uB0: { value: null }, uB1: { value: null }, uB2: { value: null }, uB3: { value: null },
      uBloomStrength: { value: 0.72 },
      uExposure: { value: 1.08 },
      uTime: { value: 0 },
      uDofStrength: { value: 0.0 },
      uFocusDist: { value: 16.0 },
      uFocusRange: { value: 14.0 },
      uCamNear: { value: 0.5 },
      uCamFar: { value: 4500.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D uScene, uDofBlur, uDepth, uB0, uB1, uB2, uB3;
      uniform float uBloomStrength, uExposure, uTime;
      uniform float uDofStrength, uFocusDist, uFocusRange, uCamNear, uCamFar;

      vec3 acesFilmic(vec3 x){
        return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }
      vec3 linearToSrgb(vec3 c){
        return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
      }
      float linearizeDepth(float d) {
        return (uCamNear * uCamFar) / max(1e-4, uCamFar - d * (uCamFar - uCamNear));
      }

      void main(){
        vec3 hdr = max(vec3(0.0), texture2D(uScene, vUv).rgb);
        if (uDofStrength > 0.005) {
          float rawD = texture2D(uDepth, vUv).r;
          float viewZ = linearizeDepth(rawD);
          // Near ship & pad around uFocusDist stay tack-sharp; distant 100m hangar walls melt into soft bokeh!
          float farCoc = smoothstep(uFocusDist + uFocusRange * 0.45, uFocusDist + uFocusRange * 2.6, viewZ);
          float nearCoc = smoothstep(uFocusDist * 0.48, uFocusDist * 0.18, viewZ) * 0.65;
          float coc = clamp(max(farCoc, nearCoc) * uDofStrength, 0.0, 1.0);
          vec3 blurred = max(vec3(0.0), texture2D(uDofBlur, vUv).rgb);
          hdr = mix(hdr, blurred, coc);
        }

        vec3 bloom = texture2D(uB0, vUv).rgb * 0.32
                   + texture2D(uB1, vUv).rgb * 0.30
                   + texture2D(uB2, vUv).rgb * 0.22
                   + texture2D(uB3, vUv).rgb * 0.18;
        vec3 combined = (hdr + bloom * uBloomStrength) * uExposure;
        vec3 mapped = acesFilmic(combined);
        vec2 vc = vUv - 0.5;
        mapped *= 1.0 - 0.14 * clamp(dot(vc, vc) * 2.15, 0.0, 1.15);
        vec3 srgb = linearToSrgb(mapped);
        float grain = (fract(sin(dot(gl_FragCoord.xy + fract(uTime * 0.37) * 97.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 185.0;
        gl_FragColor = vec4(clamp(srgb + grain, 0.0, 1.0), 1.0);
      }`,
  });

  allocateTargets(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));

  return {
    setSize(width, height) {
      allocateTargets(width, height, Math.min(window.devicePixelRatio || 1, 2));
    },
    render(skyLayer, mainScene, mainCamera, elapsed = 0, cockpitRig = null, dofOpts = null) {
      renderer.toneMapping = THREE.NoToneMapping;

      renderer.setRenderTarget(sceneRT);
      renderer.autoClear = true;
      if (skyLayer && !dofOpts?.skipSky) {
        renderer.render(skyLayer.skyScene, skyLayer.skyCamera);
        renderer.autoClear = false;
        renderer.clearDepth();
      }
      renderer.render(mainScene, mainCamera);

      if (cockpitRig && cockpitRig.isActive && !dofOpts?.skipSky) {
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(cockpitRig.scene, cockpitRig.camera);
      }

      // Optional Hangar Depth-of-Field Color Bokeh Pass (2-iteration separable blur for creamy far-wall bokeh)
      const dofStrength = dofOpts?.dofStrength || 0.0;
      if (dofStrength > 0.005) {
        quadMesh.material = blurMat;
        const dw = dofBlurRT.width, dh = dofBlurRT.height;
        const spread = 1.15 + dofStrength * 1.65;

        blurMat.uniforms.uTex.value = sceneRT.texture;
        blurMat.uniforms.uStep.value.set(spread / dw, 0);
        renderer.setRenderTarget(dofPingRT);
        renderer.render(quadScene, quadCam);

        blurMat.uniforms.uTex.value = dofPingRT.texture;
        blurMat.uniforms.uStep.value.set(0, spread / dh);
        renderer.setRenderTarget(dofBlurRT);
        renderer.render(quadScene, quadCam);

        // Second pass for smooth artifact-free lens bokeh
        blurMat.uniforms.uTex.value = dofBlurRT.texture;
        blurMat.uniforms.uStep.value.set((spread * 1.45) / dw, 0);
        renderer.setRenderTarget(dofPingRT);
        renderer.render(quadScene, quadCam);

        blurMat.uniforms.uTex.value = dofPingRT.texture;
        blurMat.uniforms.uStep.value.set(0, (spread * 1.45) / dh);
        renderer.setRenderTarget(dofBlurRT);
        renderer.render(quadScene, quadCam);
      }

      // Pass 1: Extract HDR > 1.0 into downRTs[0]
      quadMesh.material = brightMat;
      brightMat.uniforms.uTex.value = sceneRT.texture;
      renderer.setRenderTarget(downRTs[0]);
      renderer.render(quadScene, quadCam);

      // Pass 2: 4-level separable 9-tap Gaussian blur pyramid
      quadMesh.material = blurMat;
      for (let i = 0; i < LEVELS; i++) {
        const srcTex = i === 0 ? downRTs[0].texture : downRTs[i - 1].texture;
        const w = downRTs[i].width, h = downRTs[i].height;

        blurMat.uniforms.uTex.value = srcTex;
        blurMat.uniforms.uStep.value.set(1.0 / w, 0);
        renderer.setRenderTarget(pingRTs[i]);
        renderer.render(quadScene, quadCam);

        blurMat.uniforms.uTex.value = pingRTs[i].texture;
        blurMat.uniforms.uStep.value.set(0, 1.0 / h);
        renderer.setRenderTarget(downRTs[i]);
        renderer.render(quadScene, quadCam);
      }

      // Pass 3: Final HDR + DOF + Bloom + ACES + Vignette + Grain + sRGB
      quadMesh.material = compositeMat;
      compositeMat.uniforms.uScene.value = sceneRT.texture;
      compositeMat.uniforms.uDofBlur.value = dofBlurRT.texture;
      compositeMat.uniforms.uDepth.value = sceneRT.depthTexture;
      compositeMat.uniforms.uB0.value = downRTs[0].texture;
      compositeMat.uniforms.uB1.value = downRTs[1].texture;
      compositeMat.uniforms.uB2.value = downRTs[2].texture;
      compositeMat.uniforms.uB3.value = downRTs[3].texture;
      compositeMat.uniforms.uTime.value = elapsed;
      compositeMat.uniforms.uDofStrength.value = dofStrength;
      compositeMat.uniforms.uFocusDist.value = dofOpts?.focusDist || 16.0;
      compositeMat.uniforms.uFocusRange.value = dofOpts?.focusRange || 14.0;
      compositeMat.uniforms.uCamNear.value = mainCamera.near;
      compositeMat.uniforms.uCamFar.value = mainCamera.far;

      renderer.setRenderTarget(null);
      renderer.autoClear = true;
      renderer.render(quadScene, quadCam);
    },
  };
}
