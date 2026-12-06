// P2: [V] First-Person Bridge Cockpit — metallic windshield frame, combiner sight & 4 live CanvasTexture MFDs.
import * as THREE from 'three';
import { TOTAL_DISCOVERY_SITES } from '../discoveries.js';

export function createBridgeCockpitRig() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.05, 25);

  const hemi = new THREE.HemisphereLight(0x3a6e8c, 0x090d14, 0.45);
  const sunBounce = new THREE.DirectionalLight(0xfff0d8, 1.35);
  sunBounce.position.set(-2.5, 2.2, 1.4);
  const cabinLight = new THREE.PointLight(0x5ec8e8, 0.85, 3.2, 1.4);
  cabinLight.position.set(0, 0.36, -0.32);
  const warmConsoleGlow = new THREE.PointLight(0xffb866, 0.55, 2.2, 1.5);
  warmConsoleGlow.position.set(0, -0.26, -0.62);
  scene.add(hemi, sunBounce, cabinLight, warmConsoleGlow);

  const rig = new THREE.Group();
  scene.add(rig);

  const strutMat = new THREE.MeshStandardMaterial({ color: 0x1b2129, metalness: 0.82, roughness: 0.44 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2e3744, metalness: 0.78, roughness: 0.34 });
  const coamingMat = new THREE.MeshStandardMaterial({ color: 0x11151b, metalness: 0.55, roughness: 0.68 });
  const ledCyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 2.6), toneMapped: false });
  const ledAmberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.5), toneMapped: false });

  const addPart = (geo, mat, pos, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.fromArray(pos);
    m.rotation.set(rot[0], rot[1], rot[2]);
    rig.add(m);
    return m;
  };

  // 1. Sloped Lower Glare-Shield Coaming & Thin Backing Console Plate (z=-0.92, strictly behind MFDs at z=-0.83!)
  addPart(new THREE.BoxGeometry(2.35, 0.032, 0.12), coamingMat, [0, -0.158, -0.88], [0.06, 0, 0]);
  addPart(new THREE.BoxGeometry(1.98, 0.014, 0.025), trimMat, [0, -0.144, -0.82], [0.04, 0, 0]);
  addPart(new THREE.BoxGeometry(2.45, 0.36, 0.04), strutMat, [0, -0.31, -0.92], [-0.18, 0, 0]);

  // 2. Angled Port & Starboard Metallic Windshield A-Pillars + Upper Canopy Brow + Side Ribs
  for (const s of [-1, 1]) {
    addPart(new THREE.BoxGeometry(0.068, 1.16, 0.095), strutMat, [s * 0.74, 0.14, -0.92], [0.14, -s * 0.22, s * 0.27]);
    addPart(new THREE.BoxGeometry(0.024, 1.12, 0.032), trimMat, [s * 0.705, 0.14, -0.88], [0.14, -s * 0.22, s * 0.27]);
    // Secondary outer wing-window pillar
    addPart(new THREE.BoxGeometry(0.055, 1.05, 0.08), strutMat, [s * 1.16, 0.08, -0.78], [0.08, -s * 0.48, s * 0.14]);
    // Upper corner gusset brace
    addPart(new THREE.BoxGeometry(0.32, 0.055, 0.075), trimMat, [s * 0.48, 0.56, -0.92], [0, 0, -s * 0.22]);
    // Pillar status LEDs
    for (let k = 0; k < 3; k++) {
      addPart(new THREE.BoxGeometry(0.008, 0.024, 0.008), k === 0 ? ledAmberMat : ledCyanMat, [s * (0.685 - k * 0.015), -0.06 + k * 0.065, -0.855], [0.14, 0, s * 0.27]);
    }
  }
  // Overhead horizontal canopy header beam & center compass housing
  addPart(new THREE.BoxGeometry(1.95, 0.075, 0.14), strutMat, [0, 0.615, -0.92], [-0.18, 0, 0]);
  addPart(new THREE.BoxGeometry(0.34, 0.052, 0.12), trimMat, [0, 0.575, -0.89], [-0.12, 0, 0]);
  addPart(new THREE.BoxGeometry(0.14, 0.008, 0.01), ledCyanMat, [0, 0.552, -0.835]);

  // 3. Center Holographic HUD Combiner Glass & Live Sight Texture
  const sightC = document.createElement('canvas'); sightC.width = 512; sightC.height = 320;
  const sightCtx = sightC.getContext('2d');
  const sightTex = new THREE.CanvasTexture(sightC);
  sightTex.colorSpace = THREE.SRGBColorSpace;
  addPart(new THREE.BoxGeometry(0.32, 0.014, 0.03), trimMat, [0, -0.142, -0.81]);
  const combinerGlass = addPart(
    new THREE.PlaneGeometry(0.42, 0.23),
    new THREE.MeshBasicMaterial({ map: sightTex, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    [0, -0.02, -0.81], [-0.04, 0, 0]
  );

  // 4. Four High-Contrast Sloped Emissive MFD Screens (fully visible in lower 30% of viewport!)
  function makeMfdScreen(cw, ch, w3d, h3d, pos, rot) {
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    addPart(new THREE.BoxGeometry(w3d + 0.018, h3d + 0.018, 0.012), trimMat, [pos[0], pos[1], pos[2] - 0.010], rot);
    const screen = addPart(
      new THREE.PlaneGeometry(w3d, h3d),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      pos, rot
    );
    return { canvas, ctx, tex, screen };
  }

  const mfdFuel = makeMfdScreen(512, 320, 0.305, 0.21, [-0.495, -0.285, -0.83], [-0.18, 0.13, 0.02]);
  const mfdRadar = makeMfdScreen(440, 320, 0.265, 0.21, [-0.185, -0.290, -0.85], [-0.18, 0.04, 0.01]);
  const mfdData = makeMfdScreen(480, 320, 0.29, 0.21, [0.125, -0.290, -0.85], [-0.18, -0.04, -0.01]);
  const mfdLog = makeMfdScreen(600, 320, 0.345, 0.21, [0.475, -0.285, -0.83], [-0.18, -0.13, -0.02]);

  function drawMfdFrame(ctx, w, h, title, rightTag = '') {
    ctx.fillStyle = '#050b12';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(111, 216, 230, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = 'rgba(18, 42, 62, 0.72)';
    ctx.fillRect(6, 6, w - 12, 42);
    ctx.fillStyle = '#6fd8e6';
    ctx.font = '800 22px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 18, 35);
    if (rightTag) {
      ctx.fillStyle = '#f2b45a';
      ctx.textAlign = 'right';
      ctx.fillText(rightTag, w - 18, 35);
    }
  }

  function redrawAllMfds(campaign, flight, sectorRuntime, droneBay) {
    const spec = campaign.shipSpec;
    const fuelPct = Math.round((campaign.fuel / spec.maxFuel) * 100);
    const hullPct = Math.round((campaign.hull / spec.maxHull) * 100);

    // MFD 1: Propulsion, Phase Capacitor [B] & Hull
    {
      const { ctx, canvas, tex } = mfdFuel;
      const phasePct = Math.round(flight.phaseCap ?? 100);
      drawMfdFrame(ctx, canvas.width, canvas.height, 'PROPULSION · PHASE', spec.hullCode || 'ESV-02');
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8fa3b8'; ctx.font = '700 17px "Segoe UI", sans-serif';
      ctx.fillText('DEUTERIUM FUEL', 20, 74);
      ctx.fillStyle = '#f2b45a'; ctx.font = '900 38px "Segoe UI", sans-serif';
      ctx.fillText(`${fuelPct}%`, 20, 112);
      ctx.fillStyle = '#e8eef5'; ctx.font = '800 21px "Segoe UI", sans-serif';
      ctx.fillText(`${flight.fuelNetRate >= 0 ? '+' : ''}${flight.fuelNetRate.toFixed(1)}/s`, 156, 110);
      ctx.fillStyle = '#14202e'; ctx.fillRect(20, 122, 472, 16);
      ctx.fillStyle = fuelPct < 25 ? '#e65a46' : '#f2b45a';
      ctx.fillRect(20, 122, Math.round(4.72 * Math.max(0, Math.min(100, fuelPct))), 16);

      ctx.fillStyle = '#8fa3b8'; ctx.font = '700 17px "Segoe UI", sans-serif';
      ctx.fillText('PHASE CAPACITOR [B]', 20, 166);
      ctx.fillStyle = flight.phaseOverdrive ? '#b494ff' : '#6ceeff'; ctx.font = '900 36px "Segoe UI", sans-serif';
      ctx.fillText(`${phasePct}%`, 20, 202);
      ctx.fillStyle = flight.phaseOverdrive ? '#d4b8ff' : flight.phaseRechargeFast ? '#f2b45a' : '#dbe5f0';
      ctx.font = '800 19px "Segoe UI", sans-serif';
      const pStatus = flight.phaseOverdrive ? 'OVERDRIVE 3.4×' : flight.phaseProximityCut > 0 ? 'PROX SAFE CUT' : flight.phaseRechargeFast && phasePct < 100 ? '×2.5 FAST CHG' : 'SUBLIGHT READY';
      ctx.fillText(pStatus, 152, 200);
      ctx.fillStyle = '#14202e'; ctx.fillRect(20, 212, 472, 16);
      const pGrad = ctx.createLinearGradient(20, 0, 492, 0);
      pGrad.addColorStop(0, '#5eeeff'); pGrad.addColorStop(1, '#9d7aff');
      ctx.fillStyle = pGrad;
      ctx.fillRect(20, 212, Math.round(4.72 * Math.max(0, Math.min(100, phasePct))), 16);

      ctx.fillStyle = '#8fa3b8'; ctx.font = '700 17px "Segoe UI", sans-serif';
      ctx.fillText('HULL & THERMAL SHIELD', 20, 254);
      ctx.fillStyle = '#6fd8e6'; ctx.font = '900 32px "Segoe UI", sans-serif';
      ctx.fillText(`${hullPct}%`, 20, 286);
      ctx.fillStyle = '#e8eef5'; ctx.font = '700 19px "Segoe UI", sans-serif';
      ctx.fillText(flight.inHazardName ? 'THERMAL ALERT' : 'NOMINAL', 148, 284);
      ctx.fillStyle = '#14202e'; ctx.fillRect(20, 294, 472, 13);
      ctx.fillStyle = '#6fd8e6'; ctx.fillRect(20, 294, Math.round(4.72 * Math.max(0, Math.min(100, hullPct))), 13);
      tex.needsUpdate = true;
    }

    // MFD 2: Gravimetric Radar & Velocity
    {
      const { ctx, canvas, tex } = mfdRadar;
      drawMfdFrame(ctx, canvas.width, canvas.height, 'GRAV RADAR', `${Math.round(flight.speed)} m/s`);
      const cx = 220, cy = 184, R = 114;
      ctx.strokeStyle = 'rgba(180, 210, 235, 0.28)'; ctx.lineWidth = 2;
      for (const f of [0.38, 0.72, 1.0]) { ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, Math.PI * 2); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.45)';
      ctx.beginPath(); ctx.moveTo(cx - 42, cy - 68); ctx.lineTo(cx, cy); ctx.lineTo(cx + 42, cy - 68); ctx.stroke();

      const cosY = Math.cos(flight.yaw), sinY = Math.sin(flight.yaw), sc = (R - 10) / 960;
      const proj = (wx, wz) => {
        const dx = wx - flight.position.x, dz = wz - flight.position.z;
        const px = cx + (dx * cosY - dz * sinY) * sc, py = cy + (dx * sinY + dz * cosY) * sc;
        const d = Math.hypot(px - cx, py - cy);
        return d > R - 8 ? [cx + ((px - cx) * (R - 8)) / d, cy + ((py - cy) * (R - 8)) / d] : [px, py];
      };
      if (sectorRuntime) {
        for (const p of sectorRuntime.planets) {
          const [bx, by] = proj(p.data.position[0], p.data.position[2]);
          ctx.fillStyle = p.data.kind === 'singularity' ? '#f2b45a' : '#6fd8e6';
          ctx.beginPath(); ctx.arc(bx, by, 8, 0, Math.PI * 2); ctx.fill();
        }
        for (const sat of sectorRuntime.satellites) {
          const [bx, by] = proj(sat.data.position[0], sat.data.position[2]);
          ctx.fillStyle = sat.data.repaired ? '#6fd8e6' : '#f2b45a';
          ctx.beginPath(); ctx.arc(bx, by, 5.5, 0, Math.PI * 2); ctx.fill();
        }
        for (const gate of sectorRuntime.stargates) {
          const [bx, by] = proj(gate.data.position[0], gate.data.position[2]);
          ctx.strokeStyle = gate.data.active ? '#6fd8e6' : '#f2b45a'; ctx.lineWidth = 3.5;
          ctx.beginPath(); ctx.arc(bx, by, 9.5, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 6, cy + 7); ctx.lineTo(cx - 6, cy + 7); ctx.closePath(); ctx.fill();
      tex.needsUpdate = true;
    }

    // MFD 3: Survey Data Archive & Systems
    {
      const { ctx, canvas, tex } = mfdData;
      const mult = sectorRuntime?.layout?.meta?.dataMultiplier || 1.0;
      drawMfdFrame(ctx, canvas.width, canvas.height, 'SURVEY DATA', `${mult.toFixed(1)}× SEC`);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8fa3b8'; ctx.font = '700 20px "Segoe UI", sans-serif';
      ctx.fillText('COLLECTED TELEMETRY', 20, 86);
      ctx.fillStyle = '#f2b45a'; ctx.font = '900 62px "Segoe UI", sans-serif';
      ctx.fillText(`${campaign.surveyDataTB.toLocaleString('en-US')} TB`, 20, 156);

      ctx.fillStyle = '#102232'; ctx.fillRect(20, 180, 440, 54);
      ctx.strokeStyle = 'rgba(111,216,230,0.45)'; ctx.lineWidth = 2; ctx.strokeRect(20, 180, 440, 54);
      ctx.fillStyle = '#6fd8e6'; ctx.font = '800 24px "Segoe UI", sans-serif';
      ctx.fillText(droneBay.isDeployed ? `DRONES ACTIVE ×${droneBay.activeCount}` : 'DRONES STANDBY [R]', 34, 215);

      ctx.fillStyle = '#e8eef5'; ctx.font = '800 23px "Segoe UI", sans-serif';
      ctx.fillText(`CYCLE ${campaign.cycle.toFixed(1)} · ${flight.inertialDrift ? 'DRIFT ON' : 'THRUST ASSIST'}`, 20, 282);
      tex.needsUpdate = true;
    }

    // MFD 4: Live Discovery Log (Top 3 Entries)
    {
      const { ctx, canvas, tex } = mfdLog;
      drawMfdFrame(ctx, canvas.width, canvas.height, 'DISCOVERY LOG', `${campaign.discoveredSiteIds.size}/${TOTAL_DISCOVERY_SITES}`);
      ctx.textAlign = 'left';
      const entries = campaign.discoveryLog.slice(0, 3);
      let y = 64;
      for (const e of entries) {
        ctx.fillStyle = e.major ? 'rgba(42, 30, 14, 0.85)' : 'rgba(12, 24, 38, 0.85)';
        ctx.fillRect(16, y, 568, 72);
        ctx.fillStyle = e.major ? '#f2b45a' : '#6fd8e6';
        ctx.fillRect(16, y, 6, 72);
        ctx.font = '800 22px "Segoe UI", sans-serif';
        ctx.fillText(`[C${e.cycle}] ${e.title.slice(0, 28)}`, 32, y + 29);
        ctx.fillStyle = '#dbe5f0';
        ctx.font = '600 19px "Segoe UI", sans-serif';
        ctx.fillText(e.detail.slice(0, 42), 32, y + 57);
        y += 80;
      }
      tex.needsUpdate = true;
    }

    drawCombinerSight(flight);
  }

  let active = false, refreshTimer = 99;
  const tmpInvQ = new THREE.Quaternion(), tmpSunLocal = new THREE.Vector3(), tmpVelLocal = new THREE.Vector3();

  function drawCombinerSight(flight) {
    const g = sightCtx, cx = 256, cy = 148;
    g.clearRect(0, 0, 512, 320);
    g.strokeStyle = 'rgba(94, 238, 255, 0.74)'; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, 26, 0.28, Math.PI - 0.28); g.stroke();
    g.beginPath(); g.arc(cx, cy, 26, Math.PI + 0.28, Math.PI * 2 - 0.28); g.stroke();
    g.fillStyle = '#5eeeff'; g.beginPath(); g.arc(cx, cy, 3, 0, Math.PI * 2); g.fill();
    for (const dy of [-48, 48]) {
      g.beginPath(); g.moveTo(cx - 72, cy + dy); g.lineTo(cx - 38, cy + dy);
      g.moveTo(cx + 38, cy + dy); g.lineTo(cx + 72, cy + dy); g.stroke();
    }

    // Dynamic Amber Prograde Flight-Path Marker [O] (real Newtonian velocity bearing on HUD Combiner)
    if (flight.speed > 2.0) {
      tmpVelLocal.copy(flight.velocity).divideScalar(flight.speed).applyQuaternion(tmpInvQ);
      const retro = tmpVelLocal.z > 0.05;
      const fwdZ = Math.max(0.12, Math.abs(tmpVelLocal.z));
      const fx = THREE.MathUtils.clamp(cx + Math.atan2(tmpVelLocal.x, fwdZ) * 335, 76, 436);
      const fy = THREE.MathUtils.clamp(cy - Math.atan2(tmpVelLocal.y, Math.hypot(tmpVelLocal.x, fwdZ)) * 305, 42, 254);
      const sep = Math.hypot(fx - cx, fy - cy);

      if (sep > 14) {
        g.save();
        g.setLineDash([5, 5]);
        g.strokeStyle = 'rgba(255, 179, 71, 0.52)'; g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(fx, fy); g.stroke();
        g.restore();
      }
      g.strokeStyle = '#ffb347'; g.lineWidth = 2.4;
      g.beginPath(); g.arc(fx, fy, 10, 0, Math.PI * 2); g.stroke();
      g.beginPath();
      g.moveTo(fx - 21, fy); g.lineTo(fx - 10, fy);
      g.moveTo(fx + 10, fy); g.lineTo(fx + 21, fy);
      g.moveTo(fx, fy - 10); g.lineTo(fx, fy - 19);
      // [O] framing brackets
      g.moveTo(fx - 20, fy - 13); g.lineTo(fx - 25, fy - 13); g.lineTo(fx - 25, fy + 13); g.lineTo(fx - 20, fy + 13);
      g.moveTo(fx + 20, fy - 13); g.lineTo(fx + 25, fy - 13); g.lineTo(fx + 25, fy + 13); g.lineTo(fx + 20, fy + 13);
      if (retro) {
        g.moveTo(fx - 6, fy - 6); g.lineTo(fx + 6, fy + 6);
        g.moveTo(fx + 6, fy - 6); g.lineTo(fx - 6, fy + 6);
      }
      g.stroke();
      if (retro || sep > 18) {
        g.fillStyle = '#ffb347'; g.font = '700 15px "Segoe UI", sans-serif'; g.textAlign = 'center';
        g.fillText(retro ? 'RETRO DRIFT' : 'PROGRADE [O]', fx, fy + 28);
      }
    }

    g.fillStyle = '#e8eef5'; g.font = '800 20px "Segoe UI", sans-serif';
    g.textAlign = 'right'; g.fillText(`${Math.round(flight.speed)} m/s`, cx - 42, cy + 68);
    g.fillStyle = flight.phaseOverdrive ? '#c49eff' : '#ffb347'; g.textAlign = 'left';
    g.fillText(flight.phaseOverdrive ? 'OVD 3.4×' : `THR ${Math.round(Math.min(1, flight.throttle) * 100)}%`, cx + 42, cy + 68);
    sightTex.needsUpdate = true;
  }

  return {
    scene,
    camera,
    get isActive() { return active; },
    setActive(flag) {
      active = typeof flag === 'boolean' ? flag : !active;
      if (active) refreshTimer = 99;
      return active;
    },
    forceRefresh(campaign, flight, sectorRuntime, droneBay, mainCamera) {
      if (mainCamera) tmpInvQ.copy(mainCamera.quaternion).invert();
      else {
        tmpSunLocal.set(flight.pitch, flight.yaw, -flight.visualRoll * 0.45);
        tmpInvQ.setFromEuler(new THREE.Euler(flight.pitch, flight.yaw, -flight.visualRoll * 0.45, 'YXZ')).invert();
      }
      redrawAllMfds(campaign, flight, sectorRuntime, droneBay);
      refreshTimer = 0;
    },
    update(mainCamera, sunWorldDir, campaign, flight, sectorRuntime, droneBay, dt) {
      if (!active) return;
      if (camera.aspect !== mainCamera.aspect) {
        camera.aspect = mainCamera.aspect;
        camera.updateProjectionMatrix();
      }
      // Subtle G-force inertia sway on cockpit frame
      rig.position.x = THREE.MathUtils.lerp(rig.position.x, -flight.yawInput * 0.014, Math.min(1, dt * 8));
      rig.position.y = THREE.MathUtils.lerp(rig.position.y, -flight.pitchInput * 0.011, Math.min(1, dt * 8));
      rig.rotation.z = THREE.MathUtils.lerp(rig.rotation.z, -flight.yawInput * 0.018, Math.min(1, dt * 8));

      // Rotate sunlight & prograde vector into camera-local cockpit space
      tmpInvQ.copy(mainCamera.quaternion).invert();
      tmpSunLocal.copy(sunWorldDir).applyQuaternion(tmpInvQ);
      sunBounce.position.copy(tmpSunLocal).multiplyScalar(4.0);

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
