// v2.2 First-Person Spacecraft Bridge: PMREM cabin reflections, narrow hydraulic A-pillars, U-shaped hooded MFDs,
// central 3D spherical Holo-Radar, live HOTAS Stick/Throttle, 1024x640 vector Pitch-Ladder HUD & GLB hot-swap.
import * as THREE from 'three';
import { TOTAL_DISCOVERY_SITES } from '../discoveries.js';
import { MODEL_REGISTRY, getRegisteredGlbClone } from '../modelRegistry.js';

const MAX_HOLO_BLIPS = 16;

function buildProceduralCabinEnv(renderer, scene) {
  if (!renderer) return;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(12, 24, 16);
    const pos = skyGeo.attributes.position, cols = new Float32Array(pos.count * 3);
    const cTop = new THREE.Color(0x36628c), cMid = new THREE.Color(0x28384a), cBot = new THREE.Color(0x1b4254);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) / 12;
      if (ny >= 0) tmp.copy(cMid).lerp(cTop, Math.pow(ny, 0.7));
      else tmp.copy(cMid).lerp(cBot, Math.min(1, -ny * 1.4));
      cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    envScene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

    // Specular overhead cabin light strips & warm/cyan lower console bounce pads for metallic bevel highlights
    const addGlowPad = (w, h, colHex, x, y, z, rx = 0, ry = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: colHex, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); envScene.add(m);
    };
    addGlowPad(6.5, 0.9, 0x9ce8ff, -3.2, 5.5, -2.5, Math.PI / 2, 0);
    addGlowPad(6.5, 0.9, 0x9ce8ff, 3.2, 5.5, -2.5, Math.PI / 2, 0);
    addGlowPad(5.0, 2.5, 0x3ac8e8, -3.2, -3.2, -4.5, -0.6, 0.4);
    addGlowPad(5.0, 2.5, 0x3ac8e8, 3.2, -3.2, -4.5, -0.6, -0.4);
    addGlowPad(3.6, 2.2, 0xf2a852, 0, -3.5, -4.2, -0.7, 0);

    const rt = pmrem.fromScene(envScene, 0.045);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.96;
    pmrem.dispose();
  } catch {}
}

function makeCircleLine(radius, segs, hex, opacity, axis = 'xy') {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2, c = Math.cos(a) * radius, s = Math.sin(a) * radius;
    if (axis === 'xz') pts.push(c, 0, s);
    else if (axis === 'yz') pts.push(0, c, s);
    else pts.push(c, s, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineLoop(g, new THREE.LineBasicMaterial({
    color: hex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
}

export function createBridgeCockpitRig(renderer = null) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.04, 28);
  buildProceduralCabinEnv(renderer, scene);

  // Multi-point interior fill lighting calibrated for baked cockpit_interior.glb rubber boots, throttle rails & A-pillars
  const hemi = new THREE.HemisphereLight(0x74b2dc, 0x263446, 0.88);
  const sunBounce = new THREE.DirectionalLight(0xfff2de, 1.18);
  sunBounce.position.set(-2.5, 2.2, 1.4);
  const rimFill = new THREE.DirectionalLight(0x58b4e6, 0.62);
  rimFill.position.set(2.2, 1.4, 1.8);
  const cabinFlood = new THREE.PointLight(0x7cd8f5, 0.72, 3.6, 1.35);
  cabinFlood.position.set(0, 0.42, -0.28);
  const portConsoleGlow = new THREE.PointLight(0x4ad2ea, 0.48, 1.8, 1.45);
  portConsoleGlow.position.set(-0.44, -0.18, -0.58);
  const stbdConsoleGlow = new THREE.PointLight(0x4ad2ea, 0.48, 1.8, 1.45);
  stbdConsoleGlow.position.set(0.44, -0.18, -0.58);
  const holoWellGlow = new THREE.PointLight(0xffb458, 0.54, 1.5, 1.45);
  holoWellGlow.position.set(0, -0.24, -0.66);
  scene.add(hemi, sunBounce, rimFill, cabinFlood, portConsoleGlow, stbdConsoleGlow, holoWellGlow);

  const rig = new THREE.Group();
  scene.add(rig);
  const proceduralShell = new THREE.Group();
  rig.add(proceduralShell);

  // Calibrated dark-titanium & brushed alloy PBR materials (#283442 - #3b4a5c, metalness 0.44, roughness 0.42)
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x283442, metalness: 0.44, roughness: 0.44 });
  const bevelMat = new THREE.MeshStandardMaterial({ color: 0x39485a, metalness: 0.44, roughness: 0.38 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x56697e, metalness: 0.58, roughness: 0.30 });
  const coamingMat = new THREE.MeshStandardMaterial({ color: 0x1d2632, metalness: 0.28, roughness: 0.62 });
  const clampMat = new THREE.MeshStandardMaterial({ color: 0x8a6d46, metalness: 0.56, roughness: 0.34 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x181f28, metalness: 0.18, roughness: 0.74 });
  const ledCyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 2.15, 2.45), toneMapped: false });
  const ledAmberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.35, 1.55, 0.48), toneMapped: false });
  const ledVioletMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 1.05, 2.85), toneMapped: false });

  const addP = (parent, geo, mat, pos, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.fromArray(pos);
    m.rotation.set(rot[0], rot[1], rot[2]);
    parent.add(m);
    return m;
  };

  // 1. U-Shaped Wrap-Around Glare-Shield Coaming & Open Central Sunken Holo-Well (strictly behind MFD z!)
  for (const s of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(s * 0.385, -0.184, -0.84);
    wing.rotation.set(0.05, -s * 0.30, -s * 0.02);
    addP(wing, new THREE.BoxGeometry(0.53, 0.020, 0.11), coamingMat, [0, 0, -0.02]);
    addP(wing, new THREE.BoxGeometry(0.53, 0.008, 0.018), bevelMat, [0, 0.008, 0.036]);
    addP(wing, new THREE.BoxGeometry(0.55, 0.24, 0.024), strutMat, [0, -0.13, -0.095], [-0.14, 0, 0]);
    proceduralShell.add(wing);
  }
  // Open U-notch central sunken well pedestal (sits strictly below y=-0.35 so 3D Holo-Radar sphere is 100% unobstructed!)
  addP(proceduralShell, new THREE.BoxGeometry(0.38, 0.14, 0.16), strutMat, [0, -0.428, -0.78]);
  addP(proceduralShell, new THREE.BoxGeometry(0.36, 0.010, 0.022), bevelMat, [0, -0.356, -0.702]);

  // Circular metallic holo-emitter dish inside open central well
  const wellX = 0, wellY = -0.352, wellZ = -0.77;
  addP(proceduralShell, new THREE.CylinderGeometry(0.098, 0.112, 0.018, 32), bevelMat, [wellX, wellY, wellZ]);
  addP(proceduralShell, new THREE.CylinderGeometry(0.078, 0.082, 0.008, 32), coamingMat, [wellX, wellY + 0.010, wellZ]);
  addP(proceduralShell, new THREE.TorusGeometry(0.080, 0.0032, 8, 40), ledCyanMat, [wellX, wellY + 0.015, wellZ], [Math.PI / 2, 0, 0]);
  addP(proceduralShell, new THREE.TorusGeometry(0.044, 0.0024, 8, 32), ledAmberMat, [wellX, wellY + 0.015, wellZ], [Math.PI / 2, 0, 0]);

  // 2. Streamlined Narrow Multi-Bevel Metallic A-Pillars + Hydraulic Conduits, Clamps, Rivets & Quarter-Windows
  for (const s of [-1, 1]) {
    const pillar = new THREE.Group();
    pillar.position.set(s * 0.675, 0.145, -0.82);
    pillar.rotation.set(0.11, -s * 0.24, -s * 0.26); // Flares outward & upward, opening wide forward + side triangle windows!

    // Multi-chamfered titanium structural spine (40% narrower than v2.1)
    addP(pillar, new THREE.BoxGeometry(0.036, 0.78, 0.056), strutMat, [0, 0, 0]);
    addP(pillar, new THREE.BoxGeometry(0.016, 0.76, 0.034), bevelMat, [-s * 0.021, 0, 0.012], [0, s * 0.35, 0]);
    addP(pillar, new THREE.BoxGeometry(0.014, 0.76, 0.028), bevelMat, [s * 0.020, 0, 0.008], [0, -s * 0.30, 0]);

    // Twin cylindrical hydraulic/coolant conduits along inner edge + 4 machined clamps
    addP(pillar, new THREE.CylinderGeometry(0.0055, 0.0055, 0.70, 12), pipeMat, [-s * 0.033, 0, 0.022]);
    addP(pillar, new THREE.CylinderGeometry(0.0038, 0.0038, 0.68, 10), pipeMat, [-s * 0.026, 0, 0.031]);
    for (const cy of [-0.24, -0.08, 0.09, 0.25]) {
      addP(pillar, new THREE.BoxGeometry(0.024, 0.013, 0.022), clampMat, [-s * 0.028, cy, 0.024]);
    }
    // Recessed rivet studs + micro ice-cyan / warm-amber status light strips
    for (let r = 0; r < 6; r++) {
      addP(pillar, new THREE.CylinderGeometry(0.0024, 0.0024, 0.005, 8), pipeMat, [0, -0.22 + r * 0.088, 0.029], [Math.PI / 2, 0, 0]);
    }
    addP(pillar, new THREE.BoxGeometry(0.0032, 0.065, 0.004), ledCyanMat, [-s * 0.015, -0.02, 0.030]);
    addP(pillar, new THREE.BoxGeometry(0.0032, 0.036, 0.004), ledAmberMat, [-s * 0.015, -0.14, 0.030]);

    // Upper gusset & outer quarter-window framing rib
    addP(pillar, new THREE.BoxGeometry(0.18, 0.028, 0.044), bevelMat, [-s * 0.08, 0.36, -0.005], [0, 0, s * 0.24]);
    proceduralShell.add(pillar);

    // Outer quarter-window frame strut (frames port/starboard side view cleanly)
    addP(proceduralShell, new THREE.BoxGeometry(0.032, 0.76, 0.048), strutMat, [s * 1.06, 0.10, -0.68], [0.06, -s * 0.52, -s * 0.16]);
    addP(proceduralShell, new THREE.BoxGeometry(0.36, 0.026, 0.055), bevelMat, [s * 0.84, -0.195, -0.75], [0.05, -s * 0.38, -s * 0.05]);
  }

  // Sculpted overhead canopy arch & central optical sensor housing
  addP(proceduralShell, new THREE.BoxGeometry(1.66, 0.044, 0.095), strutMat, [0, 0.485, -0.80], [-0.16, 0, 0]);
  addP(proceduralShell, new THREE.BoxGeometry(1.58, 0.014, 0.026), bevelMat, [0, 0.462, -0.755], [-0.12, 0, 0]);
  addP(proceduralShell, new THREE.BoxGeometry(0.26, 0.034, 0.085), bevelMat, [0, 0.448, -0.77], [-0.10, 0, 0]);
  addP(proceduralShell, new THREE.BoxGeometry(0.095, 0.004, 0.006), ledCyanMat, [0, 0.431, -0.73]);

  // 3. Central 3D Translucent Wireframe Spherical Holo-Radar (HOLO_RADAR_PIVOT)
  let holoRadarPivot = new THREE.Group();
  holoRadarPivot.name = 'HOLO_RADAR_PIVOT';
  holoRadarPivot.position.set(0, -0.244, -0.77);
  rig.add(holoRadarPivot);

  const holoGlobe = new THREE.Group();
  const HR = 0.078;
  // Tinted smoked-glass core + subtle volumetric shell so 3D wireframe radar stays razor-sharp against bright planets/hulls
  holoGlobe.add(new THREE.Mesh(
    new THREE.SphereGeometry(HR * 0.985, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0x030c14, transparent: true, opacity: 0.62, depthWrite: false })
  ));
  holoGlobe.add(new THREE.Mesh(
    new THREE.SphereGeometry(HR, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0x3ad8ee, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false })
  ));
  holoGlobe.add(makeCircleLine(HR, 56, 0x5ce6d8, 0.30, 'xy'));
  holoGlobe.add(makeCircleLine(HR, 56, 0x5ce6d8, 0.24, 'yz'));
  const merDiag = makeCircleLine(HR, 56, 0x5ce6d8, 0.16, 'xy'); merDiag.rotation.y = Math.PI / 4; holoGlobe.add(merDiag);
  const latUp = makeCircleLine(HR * 0.72, 44, 0x5ce6d8, 0.16, 'xz'); latUp.position.y = HR * 0.68; holoGlobe.add(latUp);
  const latDn = makeCircleLine(HR * 0.72, 44, 0x5ce6d8, 0.16, 'xz'); latDn.position.y = -HR * 0.68; holoGlobe.add(latDn);
  // Amber-gold ecliptic grid disc + inner range ring + crosshairs
  holoGlobe.add(makeCircleLine(HR, 64, 0xffb347, 0.42, 'xz'));
  holoGlobe.add(makeCircleLine(HR * 0.52, 48, 0xffb347, 0.24, 'xz'));
  const crossGeo = new THREE.BufferGeometry();
  crossGeo.setAttribute('position', new THREE.Float32BufferAttribute([-HR, 0, 0, HR, 0, 0, 0, 0, -HR, 0, 0, HR, 0, -HR * 0.88, 0, 0, HR * 0.88, 0], 3));
  holoGlobe.add(new THREE.LineSegments(crossGeo, new THREE.LineBasicMaterial({ color: 0x5ce6d8, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })));

  // Center micro own-ship wireframe dart
  const ownDartGeo = new THREE.BufferGeometry();
  ownDartGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.015, -0.009, 0, 0.010, -0.009, 0, 0.010, 0, 0, 0.005,
    0, 0, 0.005, 0.009, 0, 0.010, 0.009, 0, 0.010, 0, 0, -0.015,
    0, 0.005, 0.003, 0, 0, -0.015,
  ], 3));
  holoGlobe.add(new THREE.LineSegments(ownDartGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, toneMapped: false })));

  // Dynamic 3D radar contact stalks & glowing pips inside the sphere
  const hStalkPos = new Float32Array(MAX_HOLO_BLIPS * 6), hStalkCol = new Float32Array(MAX_HOLO_BLIPS * 6);
  const hStalkGeo = new THREE.BufferGeometry();
  hStalkGeo.setAttribute('position', new THREE.BufferAttribute(hStalkPos, 3));
  hStalkGeo.setAttribute('color', new THREE.BufferAttribute(hStalkCol, 3));
  const hStalkLines = new THREE.LineSegments(hStalkGeo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  holoGlobe.add(hStalkLines);

  const blipGeo = new THREE.OctahedronGeometry(0.0046, 0);
  const blipCyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.3, 2.5), toneMapped: false });
  const blipGoldMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.65, 0.45), toneMapped: false });
  const blipWhiteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.4, 2.6), toneMapped: false });
  const holoBlips = [];
  for (let i = 0; i < MAX_HOLO_BLIPS; i++) {
    const bm = new THREE.Mesh(blipGeo, blipCyanMat);
    bm.visible = false;
    holoGlobe.add(bm);
    holoBlips.push(bm);
  }
  holoRadarPivot.add(holoGlobe);

  // 4. Four Inward-Folded Hooded MFD Instrument Towers (MFD_L1, MFD_L2, MFD_R1, MFD_R2) + Backlit Pushbuttons
  function makeHoodedMfd(name, cw, ch, w3d, h3d, pos, rot, btnLabels) {
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const tower = new THREE.Group();
    tower.position.fromArray(pos);
    tower.rotation.set(rot[0], rot[1], rot[2]);

    // Thick chamfered metallic housing & deep anti-glare sun hood (bezel back at z=-0.009 so screen at z=+0.004 is 100% clear!)
    addP(tower, new THREE.BoxGeometry(w3d + 0.024, h3d + 0.034, 0.022), strutMat, [0, -0.004, -0.018]);
    addP(tower, new THREE.BoxGeometry(w3d + 0.014, h3d + 0.024, 0.008), bevelMat, [0, -0.004, -0.007]);
    // Projecting top & side sun-visor hood
    addP(tower, new THREE.BoxGeometry(w3d + 0.026, 0.008, 0.034), coamingMat, [0, h3d * 0.5 + 0.008, 0.012], [0.08, 0, 0]);
    for (const s of [-1, 1]) {
      addP(tower, new THREE.BoxGeometry(0.008, h3d + 0.016, 0.028), coamingMat, [s * (w3d * 0.5 + 0.009), 0.002, 0.010]);
    }
    // Lower physical backlit pushbutton chin + amber/cyan LED beads
    const chinY = -h3d * 0.5 - 0.011;
    for (let b = 0; b < 4; b++) {
      const bx = (-1.5 + b) * (w3d * 0.22);
      addP(tower, new THREE.BoxGeometry(w3d * 0.16, 0.009, 0.008), bevelMat, [bx, chinY, 0.006]);
      addP(tower, new THREE.BoxGeometry(w3d * 0.11, 0.0025, 0.003), b === 3 ? ledAmberMat : ledCyanMat, [bx, chinY, 0.011]);
    }
    addP(tower, new THREE.SphereGeometry(0.0026, 8, 8), ledAmberMat, [-w3d * 0.45, chinY, 0.009]);
    addP(tower, new THREE.SphereGeometry(0.0026, 8, 8), ledCyanMat, [w3d * 0.45, chinY, 0.009]);

    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w3d, h3d),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
    );
    screenMesh.position.z = 0.004;
    screenMesh.name = name;
    tower.add(screenMesh);
    proceduralShell.add(tower);
    return { name, canvas, ctx, tex, screenMesh, btnLabels };
  }

  // Match .glb layout: MFD_L1 / MFD_R1 are inner primary wide screens (±0.242), MFD_L2 / MFD_R2 are outer aux screens (±0.476)
  const mfdL1 = makeHoodedMfd('MFD_L1', 512, 368, 0.214, 0.146, [-0.242, -0.254, -0.84], [-0.14, 0.22, 0.015], ['PWR', 'FUEL', 'HULL', 'DIAG']);
  const mfdL2 = makeHoodedMfd('MFD_L2', 480, 368, 0.192, 0.140, [-0.476, -0.272, -0.815], [-0.13, 0.45, 0.03], ['CAP', 'DRFT', 'SLNG', 'OVD']);
  const mfdR1 = makeHoodedMfd('MFD_R1', 512, 368, 0.214, 0.146, [0.242, -0.254, -0.84], [-0.14, -0.22, -0.015], ['SCN', 'DRN', 'CARG', 'SYNC']);
  const mfdR2 = makeHoodedMfd('MFD_R2', 480, 368, 0.192, 0.140, [0.476, -0.272, -0.815], [-0.13, -0.45, -0.03], ['LOG', 'GATE', 'NAV', 'ARCH']);
  const allMfds = [mfdL1, mfdL2, mfdR1, mfdR2];

  // 5. Dynamic Physical HOTAS Controls: Right-Hand Flight Stick (STICK_PIVOT) & Left-Hand Dual Throttle (THROTTLE_SLIDE)
  const stickBase = new THREE.Group();
  stickBase.position.set(0.128, -0.386, -0.65);
  addP(stickBase, new THREE.CylinderGeometry(0.032, 0.038, 0.014, 20), bevelMat, [0, 0, 0]);
  for (let k = 0; k < 3; k++) {
    addP(stickBase, new THREE.TorusGeometry(0.024 - k * 0.0035, 0.0045, 8, 20), bootMat, [0, 0.009 + k * 0.0065, 0], [Math.PI / 2, 0, 0]);
  }
  let stickPivot = new THREE.Group();
  stickPivot.name = 'STICK_PIVOT';
  stickPivot.position.set(0, 0.022, 0);
  addP(stickPivot, new THREE.CylinderGeometry(0.010, 0.013, 0.072, 14), strutMat, [0, 0.036, 0], [0.12, 0, 0.05]);
  addP(stickPivot, new THREE.BoxGeometry(0.024, 0.020, 0.030), bevelMat, [0, 0.074, -0.006], [0.18, 0, 0]);
  addP(stickPivot, new THREE.CylinderGeometry(0.005, 0.006, 0.006, 10), clampMat, [-0.006, 0.086, -0.006]);
  addP(stickPivot, new THREE.BoxGeometry(0.006, 0.003, 0.004), ledCyanMat, [0.006, 0.084, 0.008]);
  stickBase.add(stickPivot);
  proceduralShell.add(stickBase);

  const throttleBase = new THREE.Group();
  throttleBase.position.set(-0.128, -0.382, -0.65);
  addP(throttleBase, new THREE.BoxGeometry(0.064, 0.016, 0.086), strutMat, [0, 0, 0]);
  addP(throttleBase, new THREE.BoxGeometry(0.004, 0.003, 0.068), ledCyanMat, [-0.024, 0.009, 0]);
  addP(throttleBase, new THREE.BoxGeometry(0.004, 0.003, 0.068), ledCyanMat, [0.024, 0.009, 0]);
  let throttleSlide = new THREE.Group();
  throttleSlide.name = 'THROTTLE_SLIDE';
  throttleSlide.position.set(0, 0.010, 0.018);
  for (const s of [-1, 1]) {
    addP(throttleSlide, new THREE.BoxGeometry(0.008, 0.040, 0.014), pipeMat, [s * 0.013, 0.020, 0], [-0.22, 0, 0]);
    addP(throttleSlide, new THREE.CylinderGeometry(0.010, 0.010, 0.026, 14), bevelMat, [s * 0.015, 0.042, -0.006], [0, 0, Math.PI / 2]);
  }
  const thrLedMesh = addP(throttleSlide, new THREE.BoxGeometry(0.036, 0.0035, 0.005), ledAmberMat, [0, 0.052, -0.004]);
  throttleBase.add(throttleSlide);
  proceduralShell.add(throttleBase);

  // 6. Wide-FOV 1024x640 Ultra-Fine Cyan Vector Avionics HUD Combiner (#5ce6d8)
  const sightC = document.createElement('canvas'); sightC.width = 1024; sightC.height = 640;
  const sightCtx = sightC.getContext('2d');
  const sightTex = new THREE.CanvasTexture(sightC);
  sightTex.colorSpace = THREE.SRGBColorSpace;
  const combinerGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.60, 0.35),
    new THREE.MeshBasicMaterial({ map: sightTex, transparent: true, opacity: 0.90, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  );
  combinerGlass.position.set(0, 0.055, -0.78);
  combinerGlass.rotation.set(-0.02, 0, 0);
  rig.add(combinerGlass);

  // Precision Avionics MFD Canvas Renderer (dark grid + CRT scanlines + vessel wireframe + vernier tick scales)
  function drawAvionicsBackdrop(ctx, w, h, title, rightCode, btnLabels) {
    ctx.fillStyle = '#040910';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(78, 178, 200, 0.085)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 38); ctx.lineTo(x, h - 30); ctx.stroke(); }
    for (let y = 56; y < h - 30; y += 32) { ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(w - 8, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 40; y < h - 28; y += 4) ctx.fillRect(4, y, w - 8, 1.5);

    ctx.strokeStyle = 'rgba(92, 230, 216, 0.58)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = 'rgba(12, 34, 48, 0.82)';
    ctx.fillRect(5, 5, w - 10, 34);
    ctx.fillStyle = '#5ce6d8';
    ctx.font = '800 18px "Segoe UI", Consolas, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 14, 28);
    if (rightCode) {
      ctx.fillStyle = '#ffb347';
      ctx.textAlign = 'right';
      ctx.fillText(rightCode, w - 14, 28);
    }
    if (btnLabels) {
      ctx.fillStyle = 'rgba(10, 24, 36, 0.90)';
      ctx.fillRect(5, h - 27, w - 10, 22);
      ctx.font = '700 13px Consolas, "Segoe UI", monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < btnLabels.length; i++) {
        const bx = (w * (i + 0.5)) / btnLabels.length;
        ctx.strokeStyle = 'rgba(92, 230, 216, 0.35)';
        ctx.strokeRect(bx - 34, h - 25, 68, 18);
        ctx.fillStyle = i === 3 ? '#ffb347' : '#8ceee4';
        ctx.fillText(btnLabels[i], bx, h - 11);
      }
    }
  }

  function drawTopDownShipSchematic(ctx, shipId, cx, cy, hullPct) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = hullPct < 35 ? '#ff6a52' : '#5ce6d8';
    ctx.fillStyle = 'rgba(22, 78, 96, 0.24)';
    ctx.lineWidth = 2.0;

    ctx.beginPath();
    if (shipId === 'swiftwing') {
      // Forward-swept razor interceptor wireframe
      ctx.moveTo(0, -76); ctx.lineTo(14, -22); ctx.lineTo(54, -46); ctx.lineTo(48, -12);
      ctx.lineTo(20, 32); ctx.lineTo(24, 66); ctx.lineTo(-24, 66); ctx.lineTo(-20, 32);
      ctx.lineTo(-48, -12); ctx.lineTo(-54, -46); ctx.lineTo(-14, -22); ctx.closePath();
    } else if (shipId === 'excavator') {
      // Industrial twin-mandible mining barge + 4 ore silos wireframe
      ctx.moveTo(-26, -74); ctx.lineTo(-12, -74); ctx.lineTo(-10, -40); ctx.lineTo(10, -40);
      ctx.lineTo(12, -74); ctx.lineTo(26, -74); ctx.lineTo(34, -32); ctx.lineTo(42, 46);
      ctx.lineTo(30, 70); ctx.lineTo(-30, 70); ctx.lineTo(-42, 46); ctx.lineTo(-34, -32); ctx.closePath();
    } else if (shipId === 'heliopause') {
      // Twin-prong armored drone carrier wireframe
      ctx.moveTo(-22, -74); ctx.lineTo(-8, -74); ctx.lineTo(-8, -46); ctx.lineTo(8, -46);
      ctx.lineTo(8, -74); ctx.lineTo(22, -74); ctx.lineTo(38, -28); ctx.lineTo(40, 56);
      ctx.lineTo(28, 72); ctx.lineTo(-28, 72); ctx.lineTo(-40, 56); ctx.lineTo(-38, -28); ctx.closePath();
    } else {
      // ESV Astraea: slender keel + offset port cantilevered open-truss halo
      ctx.moveTo(0, -78); ctx.lineTo(15, -38); ctx.lineTo(18, 22); ctx.lineTo(38, 52);
      ctx.lineTo(22, 70); ctx.lineTo(-22, 70); ctx.lineTo(-36, 52); ctx.lineTo(-18, 22); ctx.lineTo(-15, -38); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();

    if (shipId === 'astraea' || !shipId) {
      ctx.beginPath(); ctx.arc(-34, -10, 26, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(-34, -10, 19, 0, Math.PI * 2); ctx.stroke();
    } else if (shipId === 'excavator') {
      for (const sy of [-12, 18]) {
        for (const sx of [-24, 24]) {
          ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    // Internal longitudinal spine & glowing aft plasma core pips
    ctx.strokeStyle = 'rgba(92, 230, 216, 0.42)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, -64); ctx.lineTo(0, 62); ctx.stroke();
    ctx.fillStyle = '#ffb347';
    const pipXs = shipId === 'excavator' ? [-20, -7, 7, 20] : shipId === 'heliopause' ? [-16, 0, 16] : [-10, 10];
    for (const nx of pipXs) {
      ctx.beginPath(); ctx.arc(nx, 68, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawSegmentedTickBar(ctx, x, y, w, h, pct, segs, colActive, colHigh = null) {
    const sw = (w - (segs - 1) * 3) / segs;
    const litCount = Math.round((Math.max(0, Math.min(100, pct)) / 100) * segs);
    for (let i = 0; i < segs; i++) {
      const sx = x + i * (sw + 3);
      if (i < litCount) {
        ctx.fillStyle = colHigh && i >= segs * 0.7 ? colHigh : colActive;
        ctx.fillRect(sx, y, sw, h);
      } else {
        ctx.fillStyle = 'rgba(20, 40, 56, 0.72)';
        ctx.fillRect(sx, y, sw, h);
      }
    }
    // Fine vernier tick comb above bar
    ctx.strokeStyle = 'rgba(140, 200, 218, 0.45)'; ctx.lineWidth = 1;
    for (let t = 0; t <= 10; t++) {
      const tx = x + (w * t) / 10;
      ctx.beginPath(); ctx.moveTo(tx, y - (t % 5 === 0 ? 6 : 3)); ctx.lineTo(tx, y - 1); ctx.stroke();
    }
  }

  function redrawAllMfds(campaign, flight, sectorRuntime, droneBay) {
    const spec = campaign.shipSpec;
    const fuelPct = Math.round((campaign.fuel / spec.maxFuel) * 100);
    const hullPct = Math.round((campaign.hull / spec.maxHull) * 100);
    const shieldPct = Math.round(((campaign.shield ?? spec.maxShield) / Math.max(1, spec.maxShield || 100)) * 100);
    const phasePct = Math.round(flight.phaseCap ?? 100);

    // MFD_L1: Vessel Top-Down Wireframe Health + Shield/Armor + Precision Deuterium Scale
    {
      const { ctx, canvas, tex, btnLabels } = mfdL1;
      drawAvionicsBackdrop(ctx, canvas.width, canvas.height, 'VESSEL · PROPULSION', spec.hullCode || 'ESV-01', btnLabels);
      drawTopDownShipSchematic(ctx, campaign.shipId, 112, 162, hullPct);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd85e'; ctx.font = '800 15px Consolas, monospace';
      ctx.fillText(`SHD ${shieldPct}%`, 112, 268);
      ctx.fillStyle = flight.inHazardName || hullPct < 35 ? '#ff6a52' : '#5ce6d8';
      ctx.font = '900 28px "Segoe UI", sans-serif';
      ctx.fillText(`ARM ${hullPct}%`, 112, 300);
      ctx.font = '700 12px Consolas, monospace';
      ctx.fillText(flight.inHazardName ? 'THERMAL WARN' : shieldPct > 0 ? 'HONEYCOMB SHD' : 'SHIELD DOWN', 112, 322);

      // Right column: Deuterium Reserve + Net Flow + Vernier Tick Scale
      ctx.strokeStyle = 'rgba(92, 230, 216, 0.24)'; ctx.beginPath(); ctx.moveTo(214, 52); ctx.lineTo(214, 330); ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8cb6c8'; ctx.font = '700 16px "Segoe UI", sans-serif';
      ctx.fillText('DEUTERIUM RESERVE', 232, 74);
      ctx.fillStyle = fuelPct < 25 ? '#ff6a52' : '#ffb347';
      ctx.font = '900 54px "Segoe UI", sans-serif';
      ctx.fillText(`${fuelPct}%`, 232, 132);
      ctx.fillStyle = '#e8f4fa'; ctx.font = '800 22px Consolas, monospace';
      ctx.fillText(`${flight.fuelNetRate >= 0 ? '+' : ''}${flight.fuelNetRate.toFixed(1)}/s`, 382, 128);
      drawSegmentedTickBar(ctx, 232, 152, 258, 16, fuelPct, 18, fuelPct < 25 ? '#ff6a52' : '#ffb347');

      ctx.fillStyle = '#8cb6c8'; ctx.font = '700 15px "Segoe UI", sans-serif';
      ctx.fillText('SPECIFIC IMPULSE / THRUST', 232, 206);
      ctx.fillStyle = '#5ce6d8'; ctx.font = '900 34px "Segoe UI", sans-serif';
      ctx.fillText(`${Math.round(Math.min(1.85, flight.throttle) * 100)}%`, 232, 246);
      ctx.fillStyle = '#c8dce8'; ctx.font = '700 16px Consolas, monospace';
      ctx.fillText(`${spec.thrust} kN · ${Math.round(flight.speed)} m/s`, 332, 244);
      drawSegmentedTickBar(ctx, 232, 266, 258, 14, Math.min(100, flight.throttle * 100), 18, '#5ce6d8', '#ffb347');
      tex.needsUpdate = true;
    }

    // MFD_L2: Phase Capacitor Vernier & Newtonian Flight Annunciators
    {
      const { ctx, canvas, tex, btnLabels } = mfdL2;
      drawAvionicsBackdrop(ctx, canvas.width, canvas.height, 'PHASE · DYNAMICS', flight.phaseOverdrive ? 'OVD 3.4×' : 'SUBLIGHT', btnLabels);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8cb6c8'; ctx.font = '700 16px "Segoe UI", sans-serif';
      ctx.fillText('PHASE CAPACITOR CHARGE [B]', 20, 74);
      ctx.fillStyle = flight.phaseOverdrive ? '#c6a4ff' : '#5ce6d8';
      ctx.font = '900 56px "Segoe UI", sans-serif';
      ctx.fillText(`${phasePct}%`, 20, 134);
      const pTag = flight.phaseOverdrive ? 'CHERENKOV OVD' : flight.phaseProximityCut > 0 ? 'PROX SAFE CUT' : flight.phaseRechargeFast && phasePct < 100 ? '×2.5 WELL CHG' : 'CAP READY';
      ctx.fillStyle = flight.phaseRechargeFast ? '#ffb347' : '#d8eaf4';
      ctx.font = '800 19px Consolas, monospace';
      ctx.fillText(pTag, 192, 128);
      drawSegmentedTickBar(ctx, 20, 154, 440, 18, phasePct, 22, '#5ce6d8', '#b08eff');

      // 2x2 Precision Aerospace Flight Annunciator Matrix
      const tiles = [
        ['INERTIA MODE', flight.inertialDrift ? 'UNCOUPLED [0]' : 'COUPLED 0.045', flight.inertialDrift ? '#ffb347' : '#5ce6d8'],
        ['GRAV ASSIST', flight.slingshotMultiplier > 1.05 ? `×${flight.slingshotMultiplier.toFixed(2)} ACTIVE` : 'STANDBY', flight.slingshotMultiplier > 1.05 ? '#ffb347' : '#7a9fb2'],
        ['RECHARGE BUS', flight.phaseRechargeFast ? '23.8%/s FAST' : '9.5%/s BASE', flight.phaseRechargeFast ? '#ffb347' : '#5ce6d8'],
        ['VELOCITY VEC', `${Math.round(flight.speed)} m/s`, '#e8f4fa'],
      ];
      for (let i = 0; i < 4; i++) {
        const tx = 20 + (i % 2) * 224, ty = 192 + Math.floor(i / 2) * 68;
        ctx.fillStyle = 'rgba(10, 26, 38, 0.84)'; ctx.fillRect(tx, ty, 214, 58);
        ctx.strokeStyle = 'rgba(92, 230, 216, 0.32)'; ctx.strokeRect(tx, ty, 214, 58);
        ctx.fillStyle = '#7fa6ba'; ctx.font = '700 13px "Segoe UI", sans-serif';
        ctx.fillText(tiles[i][0], tx + 10, ty + 20);
        ctx.fillStyle = tiles[i][2]; ctx.font = '800 19px Consolas, "Segoe UI", sans-serif';
        ctx.fillText(tiles[i][1], tx + 10, ty + 46);
      }
      tex.needsUpdate = true;
    }

    // MFD_R1: Credits / Cargo / Survey TB & 3-Class Bandwidth Drone Slots
    {
      const { ctx, canvas, tex, btnLabels } = mfdR1;
      const eq = campaign.equippedDrones || [];
      const bwUsed = campaign.usedBandwidth ? campaign.usedBandwidth() : 0;
      const bwMax = spec.droneBandwidth || 50;
      const cargoUsed = campaign.cargoUsedTons ? Math.round(campaign.cargoUsedTons()) : 0;
      drawAvionicsBackdrop(ctx, canvas.width, canvas.height, 'CARGO · DRONE LINK', `${bwUsed}/${bwMax} Mb`, btnLabels);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8cb6c8'; ctx.font = '700 14px "Segoe UI", sans-serif';
      ctx.fillText('CREDITS / SURVEY TELEMETRY', 20, 68);
      ctx.fillStyle = '#ffd86b'; ctx.font = '900 36px "Segoe UI", sans-serif';
      ctx.fillText(`${Math.round(campaign.creditsCR || 0).toLocaleString('en-US')} CR`, 20, 108);
      ctx.fillStyle = '#5ce6d8'; ctx.font = '800 22px Consolas, monospace';
      ctx.fillText(`${campaign.surveyDataTB.toLocaleString('en-US')} TB`, 260, 106);
      ctx.fillStyle = '#d8eaf4'; ctx.font = '700 15px Consolas, monospace';
      ctx.fillText(`HOLD: ${cargoUsed} / ${spec.cargoCapacity || 60} t`, 20, 136);

      ctx.fillStyle = '#8cb6c8'; ctx.font = '700 14px "Segoe UI", sans-serif';
      ctx.fillText(`DRONE BAY [R]/[G] · ${droneBay.isDeployed ? 'DEPLOYED' : 'STOWED'}`, 20, 168);
      const maxSlots = spec.maxDrones || 5;
      for (let d = 0; d < 5; d++) {
        const dx = 18 + d * 95, dy = 182, slotItem = eq[d], avail = d < maxSlots;
        const live = Boolean(slotItem && droneBay.isDeployed);
        ctx.fillStyle = live ? 'rgba(16, 56, 68, 0.88)' : 'rgba(10, 22, 32, 0.75)';
        ctx.fillRect(dx, dy, 88, 76);
        ctx.strokeStyle = live ? '#5ce6d8' : avail ? 'rgba(92, 230, 216, 0.28)' : 'rgba(80, 100, 115, 0.16)';
        ctx.strokeRect(dx, dy, 88, 76);
        const tag = slotItem ? slotItem.type.slice(0, 3).toUpperCase() : avail ? 'EMPTY' : 'LOCK';
        ctx.fillStyle = slotItem ? '#5ce6d8' : '#587486';
        ctx.font = '800 14px Consolas, monospace';
        ctx.fillText(tag, dx + 8, dy + 24);
        const hpPct = slotItem ? Math.round((slotItem.hp / Math.max(1, slotItem.maxHp)) * 100) : 0;
        ctx.fillStyle = slotItem ? (hpPct < 40 ? '#ff6a52' : '#ffb347') : '#435866';
        ctx.font = '700 13px Consolas, monospace';
        ctx.fillText(slotItem ? `HP ${hpPct}%` : '--', dx + 8, dy + 52);
      }
      const lockTxt = droneBay.lockedLabel ? `TARGET: ${droneBay.lockedLabel}` : 'HOLD [G]+CLICK TARGET (<=450m)';
      ctx.fillStyle = '#d8eaf4'; ctx.font = '700 15px Consolas, monospace';
      ctx.fillText(lockTxt.slice(0, 38), 20, 294);
      drawSegmentedTickBar(ctx, 20, 310, 440, 10, (campaign.discoveredSiteIds.size / TOTAL_DISCOVERY_SITES) * 100, 15, '#5ce6d8', '#ffb347');
      tex.needsUpdate = true;
    }

    // MFD_R2: Astrometric Discovery Log & Gate Relay Sync
    {
      const { ctx, canvas, tex, btnLabels } = mfdR2;
      const rw = canvas.width;
      drawAvionicsBackdrop(ctx, rw, canvas.height, 'ASTROMETRIC LOG', `${campaign.discoveredSiteIds.size}/${TOTAL_DISCOVERY_SITES}`, btnLabels);
      ctx.textAlign = 'left';
      const entries = campaign.discoveryLog.slice(0, 3);
      let y = 52;
      for (const e of entries) {
        ctx.fillStyle = e.major ? 'rgba(38, 28, 12, 0.86)' : 'rgba(10, 24, 38, 0.86)';
        ctx.fillRect(14, y, rw - 28, 76);
        ctx.strokeStyle = e.major ? 'rgba(255, 179, 71, 0.45)' : 'rgba(92, 230, 216, 0.28)';
        ctx.strokeRect(14, y, rw - 28, 76);
        ctx.fillStyle = e.major ? '#ffb347' : '#5ce6d8';
        ctx.fillRect(14, y, 5, 76);
        ctx.font = '800 18px "Segoe UI", sans-serif';
        ctx.fillText(`[C${e.cycle}] ${e.title.slice(0, 28)}`, 28, y + 28);
        ctx.fillStyle = '#cfe2ee';
        ctx.font = '600 15px "Segoe UI", sans-serif';
        ctx.fillText(e.detail.slice(0, 41), 28, y + 56);
        y += 84;
      }
      const gate = sectorRuntime?.stargates?.[sectorRuntime.stargates.length - 1];
      const gTxt = gate ? (gate.data.active ? 'CONDUIT PHASE-LOCKED · TRANSIT READY' : 'CONDUIT DORMANT · SYNC RELAY [F]') : 'SANCTUARY ORBIT';
      ctx.fillStyle = gate?.data?.active ? '#5ce6d8' : '#ffb347';
      ctx.font = '800 14px Consolas, monospace';
      ctx.fillText(gTxt, 16, 324);
      tex.needsUpdate = true;
    }
  }

  let active = false, refreshTimer = 99, mountedGlbShell = false;
  let thrBaseZ = throttleSlide.position.z;
  const tmpInvQ = new THREE.Quaternion(), tmpSunLocal = new THREE.Vector3(), tmpVelLocal = new THREE.Vector3();
  const holoContacts = [];

  // Hot-swap integration for ./assets/models/cockpit_interior.glb (1:1 eye-frustum coordinates)
  function syncExternalCockpitShell() {
    if (mountedGlbShell || MODEL_REGISTRY.cockpit_interior?.source !== 'glb') return;
    const glbShell = getRegisteredGlbClone('cockpit_interior');
    if (!glbShell) return;
    mountedGlbShell = true;
    proceduralShell.visible = false;
    rig.add(glbShell);
    for (const mfd of allMfds) {
      const target = glbShell.getObjectByName(mfd.name);
      if (target) {
        mfd.tex.flipY = false;
        mfd.tex.needsUpdate = true;
        const screenMat = new THREE.MeshBasicMaterial({ map: mfd.tex, toneMapped: false });
        target.traverse((c) => { if (c.isMesh) c.material = screenMat; });
      }
    }
    const glbHolo = glbShell.getObjectByName('HOLO_RADAR_PIVOT');
    if (glbHolo) {
      glbHolo.add(holoGlobe);
      holoGlobe.position.set(0, 0.062, 0);
      holoRadarPivot = glbHolo;
    }
    const glbStick = glbShell.getObjectByName('STICK_PIVOT');
    if (glbStick) stickPivot = glbStick;
    const glbThr = glbShell.getObjectByName('THROTTLE_SLIDE');
    if (glbThr) {
      throttleSlide = glbThr;
      thrBaseZ = throttleSlide.position.z;
    }
  }

  // Updates the 3D Spherical Holo-Radar contacts & elevation stalks inside HOLO_RADAR_PIVOT
  function updateHoloRadar3D(flight, sectorRuntime) {
    holoGlobe.rotation.set(flight.pitch * 0.65, flight.yaw, -flight.visualRoll * 0.55, 'YXZ');
    holoContacts.length = 0;
    const rangeMax = 1150;
    const pushBlip = (pos, kind) => {
      const dx = pos[0] - flight.position.x, dy = pos[1] - flight.position.y, dz = pos[2] - flight.position.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 2) holoContacts.push({ dx, dy, dz, d, kind });
    };
    if (sectorRuntime) {
      if (sectorRuntime.station) pushBlip(sectorRuntime.station.data.position, 'white');
      for (const gate of sectorRuntime.stargates) pushBlip(gate.data.position, gate.data.active ? 'cyan' : 'gold');
      for (const sat of sectorRuntime.satellites) pushBlip(sat.data.position, sat.data.repaired ? 'cyan' : 'gold');
      for (const mega of sectorRuntime.megastructures) pushBlip(mega.data.position, 'gold');
      for (const p of sectorRuntime.planets) pushBlip(p.data.position, p.data.kind === 'singularity' ? 'gold' : 'cyan');
      for (const r of sectorRuntime.resourceNodes) if (r.data.remaining > 0.1) pushBlip(r.data.position, 'cyan');
    }
    holoContacts.sort((a, b) => a.d - b.d);

    const cosY = Math.cos(flight.yaw), sinY = Math.sin(flight.yaw);
    // Counter-rotate holoGlobe yaw so forward -Z always points straight ahead (-Z) in pilot frame while pitching/rolling in 3D!
    holoGlobe.rotation.set(-flight.pitch * 0.75, 0, flight.visualRoll * 0.65, 'YXZ');

    for (let i = 0; i < MAX_HOLO_BLIPS; i++) {
      const c = holoContacts[i], bm = holoBlips[i], b = i * 6;
      if (!c) {
        bm.visible = false;
        hStalkPos[b + 1] = hStalkPos[b + 4] = -999;
        continue;
      }
      // Rotate world delta into ship-heading-stabilized ecliptic coordinates
      const rx = c.dx * cosY - c.dz * sinY;
      const rz = c.dx * sinY + c.dz * cosY;
      const scale = (HR * 0.90) / rangeMax;
      let px = rx * scale, py = THREE.MathUtils.clamp(c.dy * scale * 1.35, -HR * 0.78, HR * 0.78), pz = rz * scale;
      const r3 = Math.hypot(px, py, pz);
      if (r3 > HR * 0.90) { const k = (HR * 0.90) / r3; px *= k; py *= k; pz *= k; }

      bm.visible = true;
      bm.position.set(px, py, pz);
      bm.material = c.kind === 'gold' ? blipGoldMat : c.kind === 'white' ? blipWhiteMat : blipCyanMat;

      hStalkPos[b] = px; hStalkPos[b + 1] = 0; hStalkPos[b + 2] = pz;
      hStalkPos[b + 3] = px; hStalkPos[b + 4] = py; hStalkPos[b + 5] = pz;
      const cr = c.kind === 'gold' ? 1.0 : 0.36, cg = c.kind === 'gold' ? 0.70 : 0.90, cb = c.kind === 'gold' ? 0.28 : 0.85;
      hStalkCol[b] = hStalkCol[b + 3] = cr; hStalkCol[b + 1] = hStalkCol[b + 4] = cg; hStalkCol[b + 2] = hStalkCol[b + 5] = cb;
    }
    hStalkGeo.attributes.position.needsUpdate = true;
    hStalkGeo.attributes.color.needsUpdate = true;
  }

  // Wide-FOV 1024x640 Ultra-Fine #5ce6d8 Vector HUD (Pitch Ladder, Heading Tape, Speed Scale, Thrust/Cap Tape & Prograde [O])
  function drawCombinerSight(flight) {
    const g = sightCtx, W = 1024, H = 640, cx = 512, cy = 324;
    g.clearRect(0, 0, W, H);
    const hudCyan = 'rgba(92, 230, 216, 0.72)';
    const hudDim = 'rgba(92, 230, 216, 0.40)';

    // 1. Top Horizontal Heading Compass Tape (000 - 359 deg)
    const hdgDeg = (((-THREE.MathUtils.radToDeg(flight.yaw)) % 360) + 360) % 360;
    g.save();
    g.beginPath(); g.rect(312, 30, 400, 48); g.clip();
    g.strokeStyle = hudCyan; g.fillStyle = hudCyan; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(312, 62); g.lineTo(712, 62); g.stroke();
    const pxPerDeg = 5.2;
    const baseDeg = Math.floor(hdgDeg / 5) * 5;
    for (let d = baseDeg - 45; d <= baseDeg + 45; d += 5) {
      const x = cx + (d - hdgDeg) * pxPerDeg;
      const normD = ((d % 360) + 360) % 360;
      const major = normD % 10 === 0;
      g.beginPath(); g.moveTo(x, 62); g.lineTo(x, major ? 50 : 56); g.stroke();
      if (normD % 30 === 0) {
        g.font = '700 14px Consolas, "Segoe UI", monospace'; g.textAlign = 'center';
        g.fillText(String(normD).padStart(3, '0'), x, 45);
      }
    }
    g.restore();
    // Heading lubber caret & digital box
    g.strokeStyle = hudCyan; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(cx - 6, 72); g.lineTo(cx, 64); g.lineTo(cx + 6, 72); g.stroke();
    g.fillStyle = 'rgba(4, 14, 22, 0.55)'; g.fillRect(cx - 34, 74, 68, 22);
    g.strokeRect(cx - 34, 74, 68, 22);
    g.fillStyle = '#7ef6ea'; g.font = '800 15px Consolas, monospace'; g.textAlign = 'center';
    g.fillText(`${String(Math.round(hdgDeg) % 360).padStart(3, '0')}°`, cx, 90);

    // 2. Center Attitude Pitch Ladder (+20 / +10 / 0 / -10 / -20 deg, rolls & pitches live with vessel!)
    g.save();
    g.beginPath(); g.arc(cx, cy, 168, 0, Math.PI * 2); g.clip();
    g.translate(cx, cy);
    g.rotate(flight.visualRoll * 0.65);
    const pitchDeg = THREE.MathUtils.radToDeg(flight.pitch);
    const pxPerPitch = 7.4;
    g.strokeStyle = hudDim; g.fillStyle = hudCyan; g.lineWidth = 1.4;
    g.font = '700 13px Consolas, monospace';

    for (let p = -30; p <= 30; p += 10) {
      const py = (pitchDeg - p) * pxPerPitch;
      if (Math.abs(py) > 165) continue;
      if (p === 0) {
        // Horizon line
        g.strokeStyle = hudCyan;
        g.beginPath();
        g.moveTo(-128, py); g.lineTo(-42, py); g.lineTo(-42, py + 7);
        g.moveTo(42, py); g.lineTo(128, py); g.lineTo(128, py); g.moveTo(42, py); g.lineTo(42, py + 7);
        g.stroke();
      } else {
        g.strokeStyle = hudDim;
        g.save();
        if (p < 0) g.setLineDash([7, 5]);
        const tip = p > 0 ? 8 : -8;
        g.beginPath();
        g.moveTo(-82, py + tip); g.lineTo(-82, py); g.lineTo(-36, py);
        g.moveTo(36, py); g.lineTo(82, py); g.lineTo(82, py + tip);
        g.stroke();
        g.restore();
        g.textAlign = 'right'; g.fillText(`${p > 0 ? '+' : ''}${p}`, -88, py + 4);
        g.textAlign = 'left'; g.fillText(`${p > 0 ? '+' : ''}${p}`, 88, py + 4);
      }
    }
    g.restore();

    // Fixed Center Spacecraft Boresight Watermark (-v-)
    g.strokeStyle = '#5ce6d8'; g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(cx - 26, cy); g.lineTo(cx - 10, cy); g.lineTo(cx - 5, cy + 6);
    g.moveTo(cx + 26, cy); g.lineTo(cx + 10, cy); g.lineTo(cx + 5, cy + 6);
    g.stroke();
    g.fillStyle = '#5ce6d8'; g.beginPath(); g.arc(cx, cy, 2.2, 0, Math.PI * 2); g.fill();

    // 3. Left Vertical Thrust & Phase-Capacitor Vernier Tape
    const lx = 196, ty0 = 172, ty1 = 476, thH = ty1 - ty0;
    g.strokeStyle = hudCyan; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(lx, ty0); g.lineTo(lx, ty1); g.stroke();
    for (let i = 0; i <= 10; i++) {
      const y = ty1 - (i / 10) * thH;
      g.beginPath(); g.moveTo(lx - (i % 5 === 0 ? 12 : 6), y); g.lineTo(lx, y); g.stroke();
    }
    const thrFrac = Math.max(0, Math.min(1, flight.throttle));
    const thrY = ty1 - thrFrac * thH;
    g.fillStyle = '#5ce6d8';
    g.beginPath(); g.moveTo(lx + 2, thrY); g.lineTo(lx + 11, thrY - 5); g.lineTo(lx + 11, thrY + 5); g.closePath(); g.fill();
    g.font = '800 15px Consolas, monospace'; g.textAlign = 'right';
    g.fillText(flight.phaseOverdrive ? 'OVD 3.4×' : `THR ${Math.round(thrFrac * 100)}%`, lx - 16, thrY + 5);

    // Parallel slender Phase-Capacitor vertical bar
    const capH = thH * Math.max(0, Math.min(1, (flight.phaseCap ?? 100) / 100));
    g.strokeStyle = 'rgba(92, 230, 216, 0.32)'; g.strokeRect(lx - 26, ty0, 6, thH);
    g.fillStyle = flight.phaseOverdrive ? '#c49eff' : '#5ce6d8';
    g.fillRect(lx - 25, ty1 - capH, 4, capH);
    g.fillStyle = hudCyan; g.font = '700 13px Consolas, monospace'; g.textAlign = 'center';
    g.fillText('CAP', lx - 23, ty1 + 18);

    // 4. Right Vertical Scrolling Velocity Scale (m/s)
    const rx = 828, spd = flight.speed;
    g.save();
    g.beginPath(); g.rect(rx - 4, ty0, 96, thH); g.clip();
    g.strokeStyle = hudCyan; g.fillStyle = hudCyan; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(rx, ty0); g.lineTo(rx, ty1); g.stroke();
    const pxPerMs = 2.2, baseSpd = Math.floor(spd / 10) * 10;
    g.font = '700 13px Consolas, monospace'; g.textAlign = 'left';
    for (let v = baseSpd - 80; v <= baseSpd + 80; v += 10) {
      if (v < 0) continue;
      const y = cy - (v - spd) * pxPerMs;
      const maj = v % 20 === 0;
      g.beginPath(); g.moveTo(rx, y); g.lineTo(rx + (maj ? 12 : 6), y); g.stroke();
      if (maj && Math.abs(y - cy) > 22) g.fillText(`${v}`, rx + 16, y + 4);
    }
    g.restore();
    // Boxed velocity digital readout at cy
    g.fillStyle = 'rgba(4, 14, 22, 0.68)'; g.fillRect(rx + 6, cy - 15, 92, 30);
    g.strokeStyle = '#5ce6d8'; g.lineWidth = 1.6; g.strokeRect(rx + 6, cy - 15, 92, 30);
    g.fillStyle = '#e8fbff'; g.font = '800 19px Consolas, "Segoe UI", monospace'; g.textAlign = 'right';
    g.fillText(`${Math.round(spd)}`, rx + 66, cy + 6);
    g.fillStyle = '#5ce6d8'; g.font = '700 12px Consolas, monospace'; g.textAlign = 'left';
    g.fillText('m/s', rx + 70, cy + 5);

    // 5. Dynamic Amber Prograde Flight-Path Marker PROGRADE [O]
    if (spd > 2.0) {
      tmpVelLocal.copy(flight.velocity).divideScalar(spd).applyQuaternion(tmpInvQ);
      const retro = tmpVelLocal.z > 0.05;
      const fwdZ = Math.max(0.12, Math.abs(tmpVelLocal.z));
      const fx = THREE.MathUtils.clamp(cx + Math.atan2(tmpVelLocal.x, fwdZ) * 620, 236, 788);
      const fy = THREE.MathUtils.clamp(cy - Math.atan2(tmpVelLocal.y, Math.hypot(tmpVelLocal.x, fwdZ)) * 560, 118, 520);
      const sep = Math.hypot(fx - cx, fy - cy);

      if (sep > 18) {
        g.save();
        g.setLineDash([6, 6]);
        g.strokeStyle = 'rgba(255, 179, 71, 0.55)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(fx, fy); g.stroke();
        g.restore();
      }
      g.strokeStyle = '#ffb347'; g.lineWidth = 2.2;
      g.beginPath(); g.arc(fx, fy, 13, 0, Math.PI * 2); g.stroke();
      g.beginPath();
      g.moveTo(fx - 28, fy); g.lineTo(fx - 13, fy);
      g.moveTo(fx + 13, fy); g.lineTo(fx + 28, fy);
      g.moveTo(fx, fy - 13); g.lineTo(fx, fy - 25);
      g.moveTo(fx - 26, fy - 16); g.lineTo(fx - 33, fy - 16); g.lineTo(fx - 33, fy + 16); g.lineTo(fx - 26, fy + 16);
      g.moveTo(fx + 26, fy - 16); g.lineTo(fx + 33, fy - 16); g.lineTo(fx + 33, fy + 16); g.lineTo(fx + 26, fy + 16);
      if (retro) {
        g.moveTo(fx - 8, fy - 8); g.lineTo(fx + 8, fy + 8);
        g.moveTo(fx + 8, fy - 8); g.lineTo(fx - 8, fy + 8);
      }
      g.stroke();
      if (retro || sep > 22) {
        g.fillStyle = '#ffb347'; g.font = '800 15px Consolas, "Segoe UI", sans-serif'; g.textAlign = 'center';
        g.fillText(retro ? 'RETRO DRIFT' : 'PROGRADE [O]', fx, fy + 34);
      }
    }
    sightTex.needsUpdate = true;
  }

  return {
    scene,
    camera,
    get isActive() { return active; },
    setActive(flag) {
      active = typeof flag === 'boolean' ? flag : !active;
      if (active) { syncExternalCockpitShell(); refreshTimer = 99; }
      return active;
    },
    forceRefresh(campaign, flight, sectorRuntime, droneBay, mainCamera) {
      syncExternalCockpitShell();
      if (mainCamera) tmpInvQ.copy(mainCamera.quaternion).invert();
      else tmpInvQ.setFromEuler(new THREE.Euler(flight.pitch, flight.yaw, -flight.visualRoll * 0.45, 'YXZ')).invert();
      updateHoloRadar3D(flight, sectorRuntime);
      redrawAllMfds(campaign, flight, sectorRuntime, droneBay);
      drawCombinerSight(flight);
      refreshTimer = 0;
    },
    update(mainCamera, sunWorldDir, campaign, flight, sectorRuntime, droneBay, dt) {
      if (!active) return;
      syncExternalCockpitShell();
      if (camera.aspect !== mainCamera.aspect) {
        camera.aspect = mainCamera.aspect;
        camera.updateProjectionMatrix();
      }
      // Subtle inertial G-sway on cockpit frame
      rig.position.x = THREE.MathUtils.lerp(rig.position.x, -flight.yawInput * 0.011, Math.min(1, dt * 8));
      rig.position.y = THREE.MathUtils.lerp(rig.position.y, -flight.pitchInput * 0.009, Math.min(1, dt * 8));
      rig.rotation.z = THREE.MathUtils.lerp(rig.rotation.z, -flight.yawInput * 0.014, Math.min(1, dt * 8));

      // Live physical HOTAS Stick & Dual-Throttle articulation (relative to thrBaseZ so .glb throttle stays on rail!)
      stickPivot.rotation.x = THREE.MathUtils.lerp(stickPivot.rotation.x, -flight.pitchInput * 0.28, Math.min(1, dt * 14));
      stickPivot.rotation.z = THREE.MathUtils.lerp(stickPivot.rotation.z, -flight.yawInput * 0.30, Math.min(1, dt * 14));
      const thrNorm = Math.max(0, Math.min(1.4, flight.throttle));
      throttleSlide.position.z = THREE.MathUtils.lerp(throttleSlide.position.z, thrBaseZ + 0.015 - thrNorm * 0.042, Math.min(1, dt * 12));
      if (!mountedGlbShell) {
        throttleSlide.rotation.x = THREE.MathUtils.lerp(throttleSlide.rotation.x, -thrNorm * 0.18, Math.min(1, dt * 12));
        thrLedMesh.material = flight.phaseOverdrive ? ledVioletMat : thrNorm > 0.08 ? ledCyanMat : ledAmberMat;
      }

      tmpInvQ.copy(mainCamera.quaternion).invert();
      tmpSunLocal.copy(sunWorldDir).applyQuaternion(tmpInvQ);
      sunBounce.position.copy(tmpSunLocal).multiplyScalar(4.0);

      updateHoloRadar3D(flight, sectorRuntime);
      combinerGlass.visible = true;
      drawCombinerSight(flight);
      refreshTimer += dt;
      if (refreshTimer >= 0.2) {
        refreshTimer = 0;
        redrawAllMfds(campaign, flight, sectorRuntime, droneBay);
      }
    },
  };
}
