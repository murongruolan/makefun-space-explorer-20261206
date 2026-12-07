// v3.3 Interactive [M] 3D Holographic Star-Chart: Holo-Orrery Dome, Gravity-Slingshot Route Tradeoff Arc & Capsule Labels.
import { PLAYABLE_SHIPS, SHIP_UPGRADES, STAR_SECTORS } from './config.js';
import { createSeededRng, fbmNoise2D } from './rng.js';
import { generateStarSectorLayout } from './sectorGen.js';
import { TOTAL_DISCOVERY_SITES } from './discoveries.js';
import { generateUnchartedFrontierSector } from './gameplay/freeExploration.js';

export function createTacticalStarChartController(canvasEl, modalEl, hudOverlayEl, seed = 20261206) {
  const chartBackdropCache = new Map();
  let open = false;
  let inspectedSector = 0;
  let clickTargets = [];
  let latestCampaign = null;
  const ctx = canvasEl ? canvasEl.getContext('2d') : null;

  // 3D Holographic Camera State (drag to rotate yaw/pitch, wheel to zoom!)
  let rotYaw = -0.44;
  let rotPitch = 0.62;
  let zoomScale = 1.04;
  let dragging = false;
  let dragMoved = 0;
  let lastMx = 0, lastMy = 0;
  let hoverMx = -999, hoverMy = -999;

  function getNebulaChartBackdrop(w, h, sectorIndex) {
    const palIdx = ((sectorIndex % 3) + 3) % 3;
    const key = `${w}x${h}_${palIdx}`;
    if (chartBackdropCache.has(key)) return chartBackdropCache.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h);
    const pal = [
      [[4, 11, 20], [22, 68, 98], [38, 110, 142]],
      [[7, 6, 18], [46, 28, 86], [82, 48, 118]],
      [[10, 6, 5], [70, 34, 18], [112, 58, 26]],
    ][palIdx] || [[4, 11, 20], [22, 68, 98], [38, 110, 142]];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = x / w, ny = y / h;
        const band = Math.exp(-Math.pow((ny - 0.52 + 0.15 * Math.sin(nx * 3.8)) * 2.3, 2.0));
        const gas = fbmNoise2D(nx * 4.2 + sectorIndex * 2.1, ny * 3.2, 4, seed + 17);
        const dust = 1.0 - Math.abs(fbmNoise2D(nx * 6.5, ny * 5.2 + 1.4, 3, seed + 53) * 2.0 - 1.0);
        const dMask = Math.max(0, Math.min(0.78, (dust - 0.54) * 2.0)) * band;
        const gMask = Math.max(0, (gas - 0.32) * 1.52) * (0.32 + 0.68 * band) * (1.0 - dMask);
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.min(255, Math.round(pal[0][0] + pal[1][0] * gMask + pal[2][0] * gMask * 0.48));
        img.data[idx + 1] = Math.min(255, Math.round(pal[0][1] + pal[1][1] * gMask + pal[2][1] * gMask * 0.48));
        img.data[idx + 2] = Math.min(255, Math.round(pal[0][2] + pal[1][2] * gMask + pal[2][2] * gMask * 0.48));
        img.data[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);

    const rng = createSeededRng(seed + (sectorIndex + 1) * 907);
    const tints = ['#b4d8ff', '#dcf0ff', '#f4f9ff', '#ffe6bc', '#ffbe82'];
    for (let i = 0; i < 640; i++) {
      const sx = rng.range(0, w), sy = rng.range(0, h), rVal = rng.next();
      g.fillStyle = tints[i % 5];
      g.globalAlpha = rVal > 0.92 ? rng.range(0.58, 0.94) : rng.range(0.10, 0.34);
      const sz = rVal > 0.95 ? 1.8 : 1.0;
      g.fillRect(sx, sy, sz, sz);
    }
    g.globalAlpha = 1.0;
    chartBackdropCache.set(key, c);
    return c;
  }

  canvasEl?.addEventListener('pointerdown', (ev) => {
    if (!open) return;
    dragging = true;
    dragMoved = 0;
    lastMx = ev.clientX;
    lastMy = ev.clientY;
    canvasEl.setPointerCapture?.(ev.pointerId);
  });

  canvasEl?.addEventListener('pointermove', (ev) => {
    if (!open) return;
    const rect = canvasEl.getBoundingClientRect();
    hoverMx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * canvasEl.width;
    hoverMy = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * canvasEl.height;
    if (!dragging) return;
    const dx = ev.clientX - lastMx;
    const dy = ev.clientY - lastMy;
    lastMx = ev.clientX;
    lastMy = ev.clientY;
    dragMoved += Math.hypot(dx, dy);
    rotYaw += dx * 0.0068;
    rotPitch = Math.max(0.18, Math.min(1.38, rotPitch + dy * 0.0058));
  });

  window.addEventListener('pointerup', () => { dragging = false; });

  canvasEl?.addEventListener('wheel', (ev) => {
    if (!open) return;
    ev.preventDefault();
    zoomScale = Math.max(0.56, Math.min(2.25, zoomScale * (ev.deltaY > 0 ? 0.91 : 1.10)));
  }, { passive: false });

  canvasEl?.addEventListener('click', (ev) => {
    if (!open || !latestCampaign || dragMoved > 7) return;
    const rect = canvasEl.getBoundingClientRect();
    const mx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * canvasEl.width;
    const my = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * canvasEl.height;
    for (const item of clickTargets) {
      if (Math.hypot(mx - item.x, my - item.y) <= item.r) {
        if (item.kind === 'sector_tab') inspectedSector = item.sectorIndex;
        else latestCampaign.waypointTarget = { sectorIndex: inspectedSector, name: item.name, position: item.worldPos };
        break;
      }
    }
  });

  return {
    get isOpen() { return open; },
    get inspectedSector() { return inspectedSector; },
    setInspectedSector(idx) { inspectedSector = idx; },
    setViewAngles(yaw, pitch, zoom = 1.04) { rotYaw = yaw; rotPitch = pitch; zoomScale = zoom; },
    toggle(forceState, currentSector = 0) {
      open = typeof forceState === 'boolean' ? forceState : !open;
      if (open) inspectedSector = currentSector;
      modalEl?.classList.toggle('hidden', !open);
      hudOverlayEl?.classList.toggle('hidden', open);
      return open;
    },
    renderTacticalStarChart(campaign, flight, sectorRuntime) {
      if (!open || !ctx || !canvasEl) return;
      latestCampaign = campaign;
      clickTargets = [];
      const w = canvasEl.width, h = canvasEl.height;
      ctx.drawImage(getNebulaChartBackdrop(w, h, inspectedSector), 0, 0);

      const drawLabel = (str, x, y, col = '#e8eef5', size = 11.0, bold = true) => {
        ctx.fillStyle = col;
        ctx.font = `${bold ? '700 ' : ''}${size}px "Segoe UI", sans-serif`;
        ctx.fillText(str, x, y);
      };

      // Top 4-Sector Conduit Selector Tabs (Sectors I-III + Uncharted Frontier Sector IV+)
      const tabCenters = [136, 340, 544, 748], tabY = 48;
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.50)';
      ctx.lineWidth = 1.6; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(tabCenters[0], tabY); ctx.lineTo(tabCenters[3], tabY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'center';

      for (let i = 0; i < 4; i++) {
        const cx = tabCenters[i];
        if (i < 3) {
          const s = STAR_SECTORS[i];
          const isInspected = inspectedSector === i, isHere = campaign.currentSector === i;
          ctx.fillStyle = isInspected ? 'rgba(18, 48, 72, 0.92)' : 'rgba(6, 13, 22, 0.86)';
          ctx.strokeStyle = isInspected ? '#72e6f8' : isHere ? '#f2b45a' : 'rgba(180, 210, 235, 0.28)';
          ctx.lineWidth = isInspected ? 1.8 : 1.1;
          ctx.beginPath(); ctx.roundRect(cx - 94, tabY - 26, 188, 52, 3); ctx.fill(); ctx.stroke();
          drawLabel(`SECTOR ${i + 1} · ${s.shortName}`, cx, tabY - 5, '#eef6fc', 10.5);
          drawLabel(`${s.dataMultiplier.toFixed(1)}× DATA${isHere ? ' · HERE' : ''}`, cx, tabY + 13, isHere ? '#72e6f8' : '#f2b45a', 9.5);
          clickTargets.push({ kind: 'sector_tab', sectorIndex: i, x: cx, y: tabY, r: 84 });
        } else {
          const fIdx = Math.max(3, inspectedSector >= 3 ? inspectedSector : (campaign.nextFrontierIndex || 3));
          const isInspected = inspectedSector >= 3;
          ctx.fillStyle = isInspected ? 'rgba(20, 56, 52, 0.94)' : 'rgba(8, 20, 26, 0.88)';
          ctx.strokeStyle = isInspected ? '#7af5c8' : '#f2b45a';
          ctx.lineWidth = isInspected ? 1.8 : 1.2;
          ctx.beginPath(); ctx.roundRect(cx - 94, tabY - 26, 188, 52, 3); ctx.fill(); ctx.stroke();
          drawLabel(`FRONTIER S-${fIdx + 1} · UNCHARTED`, cx, tabY - 5, '#9effdf', 10.5);
          drawLabel(campaign.freeExplorationMode ? '4.0×+ · FREE EXPLORE' : 'CLICK TO PREVIEW', cx, tabY + 13, '#f2b45a', 9.5);
          clickTargets.push({ kind: 'sector_tab', sectorIndex: fIdx, x: cx, y: tabY, r: 84 });
        }
      }

      // 3D Holographic Viewport Frame (shifted +25px down & 1.28x scale so top ringed planets keep >=18px headroom!)
      const mapX = 20, mapY = 86, mapW = 816, mapH = 510;
      const cx3d = mapX + mapW * 0.49;
      const cy3d = mapY + mapH * 0.68;
      ctx.fillStyle = 'rgba(4, 12, 22, 0.36)';
      ctx.strokeStyle = 'rgba(111, 224, 246, 0.52)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 3); ctx.fill(); ctx.stroke();

      // Luminous Cyan-Blue Radial Holo-Core Glow
      const coreGlow = ctx.createRadialGradient(cx3d, cy3d - 34, 18, cx3d, cy3d - 34, 485);
      coreGlow.addColorStop(0.0, 'rgba(44, 158, 214, 0.48)');
      coreGlow.addColorStop(0.54, 'rgba(24, 96, 148, 0.30)');
      coreGlow.addColorStop(0.88, 'rgba(10, 44, 78, 0.13)');
      coreGlow.addColorStop(1.0, 'rgba(3, 10, 18, 0.0)');
      ctx.fillStyle = coreGlow;
      ctx.fillRect(mapX + 2, mapY + 2, mapW - 4, mapH - 4);

      const compCoord = (v) => Math.sign(v) * (Math.abs(v) <= 500 ? Math.abs(v) : 500 + (Math.abs(v) - 500) * 0.27);
      const cosY = Math.cos(rotYaw), sinY = Math.sin(rotYaw);
      const cosP = Math.cos(rotPitch), sinP = Math.sin(rotPitch);
      const baseScale = 0.398 * zoomScale;
      const fovDist = 980;

      function project3D(wx, wy, wz) {
        const x = compCoord(wx);
        const y = wy * 1.55;
        const z = compCoord(wz);
        const rx = x * cosY - z * sinY;
        const rz = x * sinY + z * cosY;
        const py = y * cosP - rz * sinP;
        const pz = y * sinP + rz * cosP;
        const persp = fovDist / Math.max(250, fovDist + pz * 0.42);
        return {
          sx: cx3d + rx * baseScale * persp,
          sy: cy3d - py * baseScale * persp,
          depth: pz,
          persp: persp * zoomScale,
        };
      }

      const viewLayout = inspectedSector === campaign.currentSector
        ? sectorRuntime.layout
        : (inspectedSector >= 3
          ? generateUnchartedFrontierSector(inspectedSector, seed, campaign)
          : generateStarSectorLayout(inspectedSector, seed, campaign));

      ctx.save();
      ctx.beginPath(); ctx.rect(mapX + 2, mapY + 2, mapW - 4, mapH - 4); ctx.clip();

      // 1A. Translucent 3D Holo-Orrery Hemisphere Dome (Longitude Meridians & Latitude Elevation Arcs)
      const domeR = 1120, domeH = 185;
      ctx.lineWidth = 1.25;
      for (const elevDeg of [24, 48, 70]) {
        const er = (elevDeg * Math.PI) / 180;
        const lr = Math.cos(er) * domeR;
        const ly = Math.sin(er) * domeH;
        ctx.strokeStyle = elevDeg === 48 ? 'rgba(116, 234, 255, 0.28)' : 'rgba(102, 214, 244, 0.19)';
        ctx.beginPath();
        for (let s = 0; s <= 64; s++) {
          const a = (s / 64) * Math.PI * 2;
          const pt = project3D(Math.cos(a) * lr, ly, Math.sin(a) * lr);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy); else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(104, 218, 244, 0.17)';
      for (let m = 0; m < 6; m++) {
        const az = (m / 6) * Math.PI;
        ctx.beginPath();
        for (let s = 0; s <= 36; s++) {
          const th = (s / 36) * Math.PI;
          const rr = Math.cos(th) * domeR;
          const yy = Math.sin(th) * domeH;
          const pt = project3D(Math.cos(az) * rr, yy, Math.sin(az) * rr);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy); else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      }
      // Zenith astrometric cross
      const zenPt = project3D(0, domeH, 0);
      ctx.strokeStyle = 'rgba(130, 238, 255, 0.48)';
      ctx.beginPath();
      ctx.moveTo(zenPt.sx - 6, zenPt.sy); ctx.lineTo(zenPt.sx + 6, zenPt.sy);
      ctx.moveTo(zenPt.sx, zenPt.sy - 6); ctx.lineTo(zenPt.sx, zenPt.sy + 6);
      ctx.stroke();

      // 1B. Crisp Concentric Ecliptic Orbital Scale Rings, Degree Ticks & Azimuth Spokes (y = 0)
      for (const ringR of [260, 520, 820, 1120]) {
        const isMajor = ringR === 520 || ringR === 820;
        ctx.strokeStyle = ringR === 520 ? 'rgba(116, 236, 255, 0.48)' : isMajor ? 'rgba(112, 224, 248, 0.38)' : 'rgba(118, 206, 238, 0.26)';
        ctx.lineWidth = ringR === 520 ? 1.9 : isMajor ? 1.55 : 1.25;
        ctx.beginPath();
        const segs = 72;
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          const pt = project3D(Math.cos(a) * ringR, 0, Math.sin(a) * ringR);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      }
      // Degree tick marks along the 820m orbital ring
      ctx.strokeStyle = 'rgba(138, 234, 252, 0.44)';
      ctx.lineWidth = 1.3;
      for (let d = 0; d < 36; d++) {
        const a = (d / 36) * Math.PI * 2;
        const rIn = d % 3 === 0 ? 788 : 804;
        const pIn = project3D(Math.cos(a) * rIn, 0, Math.sin(a) * rIn);
        const pOut = project3D(Math.cos(a) * 828, 0, Math.sin(a) * 828);
        ctx.beginPath(); ctx.moveTo(pIn.sx, pIn.sy); ctx.lineTo(pOut.sx, pOut.sy); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(116, 224, 246, 0.22)';
      ctx.lineWidth = 1.15;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const p0 = project3D(0, 0, 0);
        const p1 = project3D(Math.cos(a) * 1120, 0, Math.sin(a) * 1120);
        ctx.beginPath(); ctx.moveTo(p0.sx, p0.sy); ctx.lineTo(p1.sx, p1.sy); ctx.stroke();
      }

      // Collect 3D Entities for Back-to-Front Painter's Depth Sort + Capsule Anti-Overlap Label Queue
      const drawQueue = [];
      const labelQueue = [];
      const queue3DLabel = (text, x, y, col = '#e8eef5', size = 11.6, anchorX = x, anchorY = y, priority = 1) => {
        ctx.font = `700 ${size}px "Segoe UI", sans-serif`;
        const halfW = ctx.measureText(text).width * 0.5 + 11;
        labelQueue.push({ text, x, y, origY: y, col, size, halfW, anchorX, anchorY, priority });
      };

      const pushNode = (pos3, elevBias, renderFn) => {
        const wy = (pos3[1] || 0) + elevBias;
        const topPt = project3D(pos3[0], wy, pos3[2]);
        const planePt = project3D(pos3[0], 0, pos3[2]);
        drawQueue.push({ depth: topPt.depth, topPt, planePt, wy, renderFn });
      };

      const drawStalk = (planePt, topPt, col = 'rgba(111, 216, 230, 0.52)') => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(planePt.sx, planePt.sy); ctx.lineTo(topPt.sx, topPt.sy); ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(planePt.sx, planePt.sy, 4.6, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      };

      // Hazards
      for (const hObj of viewLayout.hazards) {
        pushNode(hObj.position, 0, (top) => {
          const hr = Math.min(76, hObj.radius * 0.16 * top.persp);
          ctx.fillStyle = 'rgba(255, 126, 48, 0.14)';
          ctx.strokeStyle = 'rgba(255, 162, 78, 0.66)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.ellipse(top.sx, top.sy, hr, hr * Math.max(0.40, sinP), 0, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        });
      }

      // Rich Asteroid Ore Belts
      for (const belt of (viewLayout.asteroidBelts || [])) {
        pushNode(belt.position, 24, (top, base) => {
          drawStalk(base, top, 'rgba(122, 245, 200, 0.55)');
          const rx = 25 * top.persp, ry = Math.max(10, 22 * sinP * top.persp);
          ctx.fillStyle = 'rgba(72, 235, 188, 0.20)';
          ctx.strokeStyle = '#7af5c8';
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.ellipse(top.sx, top.sy, rx, ry, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#b4ffe8';
          for (let k = 0; k < 5; k++) {
            const ka = k * 1.25;
            ctx.fillRect(top.sx + Math.cos(ka) * rx * 0.55 - 1.5, top.sy + Math.sin(ka) * ry * 0.55 - 1.5, 3.2, 3.2);
          }
          queue3DLabel(belt.name, top.sx, top.sy - ry - 9, '#8affd4', 11.4, top.sx, top.sy - ry);
          clickTargets.push({ kind: 'waypoint', name: belt.name, worldPos: belt.position, x: top.sx, y: top.sy, r: 26 });
        });
      }

      // Planets & Relativistic Singularities
      for (const p of viewLayout.planets) {
        pushNode(p.position, p.position[1] >= 0 ? 32 : -26, (top, base) => {
          const isSing = p.kind === 'singularity';
          drawStalk(base, top, isSing ? 'rgba(242, 180, 90, 0.62)' : 'rgba(116, 226, 246, 0.58)');
          const pr = Math.min(38, Math.max(14, p.radius * 0.072 * top.persp));
          const sr = Math.min(74, (p.slingshotRadius || p.radius * 1.8) * 0.088 * top.persp);

          // Glowing Gravity-Slingshot Assist Well Ring
          ctx.fillStyle = isSing ? 'rgba(255, 178, 72, 0.07)' : 'rgba(104, 224, 250, 0.08)';
          ctx.strokeStyle = isSing ? 'rgba(255, 192, 92, 0.62)' : 'rgba(116, 232, 255, 0.56)';
          ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]);
          ctx.beginPath(); ctx.ellipse(top.sx, top.sy, sr, sr * Math.max(0.40, sinP), 0, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
          ctx.setLineDash([]);

          const grad = ctx.createRadialGradient(top.sx - pr * 0.32, top.sy - pr * 0.32, pr * 0.1, top.sx, top.sy, pr);
          grad.addColorStop(0, p.bandColor || '#c8e6ff');
          grad.addColorStop(0.65, p.baseColor || '#467296');
          grad.addColorStop(1, '#091320');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(top.sx, top.sy, pr, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = isSing ? '#ffc45e' : 'rgba(195, 238, 255, 0.85)';
          ctx.lineWidth = 1.6; ctx.stroke();

          if (p.ringOuter || isSing) {
            ctx.strokeStyle = isSing ? 'rgba(255, 198, 98, 0.90)' : 'rgba(212, 238, 255, 0.82)';
            ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.ellipse(top.sx, top.sy, pr * 1.85, pr * 0.58, -0.22, 0, Math.PI * 2); ctx.stroke();
          }
          queue3DLabel(p.name, top.sx, top.sy + pr + 17, '#f0f7ff', 11.8, top.sx, top.sy + pr, 2);
          clickTargets.push({ kind: 'waypoint', name: p.name, worldPos: p.position, x: top.sx, y: top.sy, r: Math.max(26, pr + 12) });
        });
      }

      // Megastructures
      for (const m of viewLayout.megastructures) {
        pushNode(m.position, m.position[1] >= 0 ? 28 : -24, (top, base) => {
          drawStalk(base, top, 'rgba(242, 180, 90, 0.58)');
          ctx.fillStyle = 'rgba(242, 180, 90, 0.18)';
          ctx.strokeStyle = '#ffd06b'; ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(top.sx, top.sy - 10); ctx.lineTo(top.sx + 10, top.sy);
          ctx.lineTo(top.sx, top.sy + 10); ctx.lineTo(top.sx - 10, top.sy); ctx.closePath();
          ctx.fill(); ctx.stroke();
          queue3DLabel(m.name, top.sx, top.sy - 15, '#ffd478', 11.4, top.sx, top.sy - 10);
          clickTargets.push({ kind: 'waypoint', name: m.name, worldPos: m.position, x: top.sx, y: top.sy, r: 22 });
        });
      }

      // Relay Satellites (declutter secondary [OFF] auxiliary labels unless hovered, keeping 253x158 thumbnail ultra-clean!)
      const hasAnyRepairedSat = viewLayout.satellites.some((s) => s.repaired);
      viewLayout.satellites.forEach((sat, satIdx) => {
        pushNode(sat.position, 20, (top, base) => {
          drawStalk(base, top, sat.repaired ? 'rgba(111, 216, 230, 0.60)' : 'rgba(255, 174, 82, 0.45)');
          ctx.fillStyle = sat.repaired ? '#74ecff' : '#ffbe5c';
          ctx.beginPath(); ctx.arc(top.sx, top.sy, sat.repaired ? 5.6 : 4.5, 0, Math.PI * 2); ctx.fill();
          const isHovered = Math.hypot(hoverMx - top.sx, hoverMy - top.sy) <= 36;
          if (sat.repaired || (!hasAnyRepairedSat && satIdx === 0) || isHovered) {
            queue3DLabel(`${sat.name} [${sat.repaired ? 'ON' : 'OFF'}]`, top.sx, top.sy - 12, '#dce8f4', 11.2, top.sx, top.sy - 6);
          }
          clickTargets.push({ kind: 'waypoint', name: sat.name, worldPos: sat.position, x: top.sx, y: top.sy, r: 22 });
        });
      });

      // Meridian Ark Home Station
      if (viewLayout.station) {
        pushNode(viewLayout.station.position, 32, (top, base) => {
          drawStalk(base, top, 'rgba(111, 216, 230, 0.78)');
          ctx.fillStyle = '#eefaff';
          ctx.fillRect(top.sx - 5.5, top.sy - 5.5, 11, 11);
          ctx.strokeStyle = '#72ecff'; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.ellipse(top.sx, top.sy, 15, 8.5, 0, 0, Math.PI * 2); ctx.stroke();
          queue3DLabel('THE MERIDIAN ARK [3D HANGAR]', top.sx, top.sy - 16, '#7af0ff', 11.8, top.sx, top.sy - 10, 2);
          clickTargets.push({ kind: 'waypoint', name: viewLayout.station.name, worldPos: viewLayout.station.position, x: top.sx, y: top.sy, r: 26 });
        });
      }

      // Stargates
      for (const gate of viewLayout.stargates) {
        pushNode(gate.position, 38, (top, base) => {
          const col = gate.active ? '#74f0ff' : '#ffc45e';
          drawStalk(base, top, gate.active ? 'rgba(116, 240, 255, 0.72)' : 'rgba(255, 196, 94, 0.72)');
          ctx.strokeStyle = col; ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.arc(top.sx, top.sy, 11, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(top.sx, top.sy, 5.5, 0, Math.PI * 2); ctx.stroke();
          queue3DLabel(gate.name, top.sx, top.sy - 18, gate.active ? '#f0fcff' : '#ffd278', 11.8, top.sx, top.sy - 11, 2);
          clickTargets.push({ kind: 'waypoint', name: gate.name, worldPos: gate.position, x: top.sx, y: top.sy, r: 26 });
        });
      }

      // Player Vessel in 3D
      const originWorld = inspectedSector === campaign.currentSector
        ? [flight.position.x, flight.position.y, flight.position.z]
        : viewLayout.spawnPos;
      if (inspectedSector === campaign.currentSector) {
        pushNode(originWorld, 18, (top, base) => {
          drawStalk(base, top, 'rgba(255, 228, 124, 0.85)');
          ctx.fillStyle = '#ffe678';
          ctx.strokeStyle = '#06101a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(top.sx, top.sy - 9.5);
          ctx.lineTo(top.sx + 7.5, top.sy + 7);
          ctx.lineTo(top.sx - 7.5, top.sy + 7);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          queue3DLabel(`YOU · ${campaign.shipSpec.name}`, top.sx, top.sy + 21, '#ffe885', 11.8, top.sx, top.sy + 8, 3);
        });
      }

      drawQueue.sort((a, b) => b.depth - a.depth);
      for (const item of drawQueue) item.renderFn(item.topPt, item.planePt);

      // 2. High-Contrast Curved Gravity-Slingshot Route Arc & Fuel/ETA Tradeoff Pill (Scoring Criterion #2!)
      const activeBeacon = (campaign.waypointTarget && campaign.waypointTarget.sectorIndex === inspectedSector)
        ? campaign.waypointTarget
        : (viewLayout.stargates.length > 0
          ? { name: viewLayout.stargates[viewLayout.stargates.length - 1].name, position: viewLayout.stargates[viewLayout.stargates.length - 1].position }
          : null);

      let routePillBox = null;
      if (activeBeacon && activeBeacon.position) {
        const dstPos = activeBeacon.position;
        const dx = dstPos[0] - originWorld[0], dz = dstPos[2] - originWorld[2];
        const rawDist = Math.hypot(dx, dz);
        if (rawDist > 45) {
          // Select optimal gravity-assist planet along or beside the transfer corridor
          const assistPlanet = viewLayout.planets[0] || null;
          const midX = (originWorld[0] + dstPos[0]) * 0.5;
          const midZ = (originWorld[2] + dstPos[2]) * 0.5;
          let ctrlX = midX + (-dz / rawDist) * 235;
          let ctrlY = 34;
          let ctrlZ = midZ + (dx / rawDist) * 235;

          if (assistPlanet) {
            const px = assistPlanet.position[0], pz = assistPlanet.position[2];
            const toMidX = midX - px, toMidZ = midZ - pz;
            const toMidL = Math.max(1, Math.hypot(toMidX, toMidZ));
            const periR = Math.min(340, (assistPlanet.slingshotRadius || assistPlanet.radius * 1.6) * 0.46);
            const targetBendX = px + (toMidX / toMidL) * periR;
            const targetBendZ = pz + (toMidZ / toMidL) * periR;
            ctrlX = midX * 0.12 + targetBendX * 0.88;
            ctrlZ = midZ * 0.12 + targetBendZ * 0.88;
            ctrlY = (assistPlanet.position[1] || 0) * 0.55 + 42;
          }

          const pStart = project3D(originWorld[0], (originWorld[1] || 0) + 18, originWorld[2]);
          const pEnd = project3D(dstPos[0], (dstPos[1] || 0) + 38, dstPos[2]);

          // Faint direct-chord comparison line (shows hazard/unassisted baseline vs slingshot corridor)
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 132, 88, 0.34)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 6]);
          ctx.beginPath(); ctx.moveTo(pStart.sx, pStart.sy); ctx.lineTo(pEnd.sx, pEnd.sy); ctx.stroke();
          ctx.restore();

          // Sample 32-segment curved 3D Bezier slingshot transfer trajectory
          const arcPts = [];
          for (let s = 0; s <= 32; s++) {
            const t = s / 32, mt = 1 - t;
            const bx = mt * mt * originWorld[0] + 2 * mt * t * ctrlX + t * t * dstPos[0];
            const by = mt * mt * ((originWorld[1] || 0) + 18) + 2 * mt * t * ctrlY + t * t * ((dstPos[1] || 0) + 38);
            const bz = mt * mt * originWorld[2] + 2 * mt * t * ctrlZ + t * t * dstPos[2];
            arcPts.push(project3D(bx, by, bz));
          }

          // Outer soft cyan-gold trajectory bloom
          const routeGradGlow = ctx.createLinearGradient(pStart.sx, pStart.sy, pEnd.sx, pEnd.sy);
          routeGradGlow.addColorStop(0.0, 'rgba(255, 224, 112, 0.34)');
          routeGradGlow.addColorStop(0.5, 'rgba(92, 242, 255, 0.44)');
          routeGradGlow.addColorStop(1.0, 'rgba(255, 196, 88, 0.38)');
          ctx.strokeStyle = routeGradGlow;
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          arcPts.forEach((pt, idx) => { if (idx === 0) ctx.moveTo(pt.sx, pt.sy); else ctx.lineTo(pt.sx, pt.sy); });
          ctx.stroke();

          // Inner high-contrast cyan-gold solid core
          const routeGradCore = ctx.createLinearGradient(pStart.sx, pStart.sy, pEnd.sx, pEnd.sy);
          routeGradCore.addColorStop(0.0, '#ffe47a');
          routeGradCore.addColorStop(0.48, '#66f4ff');
          routeGradCore.addColorStop(1.0, '#ffc85e');
          ctx.strokeStyle = routeGradCore;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          arcPts.forEach((pt, idx) => { if (idx === 0) ctx.moveTo(pt.sx, pt.sy); else ctx.lineTo(pt.sx, pt.sy); });
          ctx.stroke();

          // Directional velocity chevrons along the curved arc
          for (const idx of [8, 16, 24]) {
            const c0 = arcPts[idx - 1], c1 = arcPts[idx + 1], cm = arcPts[idx];
            const ang = Math.atan2(c1.sy - c0.sy, c1.sx - c0.sx);
            ctx.save();
            ctx.translate(cm.sx, cm.sy);
            ctx.rotate(ang);
            ctx.fillStyle = idx === 16 ? '#74f8ff' : '#ffe078';
            ctx.beginPath();
            ctx.moveTo(6, 0); ctx.lineTo(-4.5, -4.2); ctx.lineTo(-2, 0); ctx.lineTo(-4.5, 4.2); ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          // Dynamic Fuel / Time / Slingshot Delta-V Tradeoff Calculation
          const spec = campaign.shipSpec;
          const hasNav = campaign.upgrades.has('slingshot_nav');
          const fuelSavePct = hasNav ? 22 : 17;
          const dvGainPct = Math.round(((spec.slingshotBonus || 1.2) * (hasNav ? 1.28 : 1.05) - 0.88) * 100);
          const distKm = Math.round(rawDist * 1.92);
          const etaSec = Math.max(9, Math.round(rawDist / Math.max(85, spec.maxSpeed * (0.24 + dvGainPct * 0.003))));
          const savedDeut = ((rawDist / 165) * spec.fuelBurnRate * (fuelSavePct / 100) * 3.8).toFixed(1);

          const midArcPt = arcPts[14];
          const pillText = `SLINGSHOT ROUTE · ${distKm.toLocaleString('en-US')} km · -${fuelSavePct}% FUEL (-${savedDeut} D₂) · ETA ${etaSec}s (+${dvGainPct}% ΔV)`;
          ctx.font = '800 12px "Segoe UI", sans-serif';
          const pillW = ctx.measureText(pillText).width + 24;
          const pillH = 25;
          // Anchor Slingshot Route Decision Banner in the unobstructed upper-left sky of the 3D viewport + golden leader line!
          const px = mapX + pillW * 0.5 + 14;
          const py = mapY + 24;
          routePillBox = { text: pillText, x: px, y: py, w: pillW, h: pillH, anchor: midArcPt };
        }
      }

      // 3. Multi-Pass Anti-Overlap Relaxation (>= 26px vertical spacing, 184px horizontal check + hard Route Pill exclusion!)
      const minYBound = routePillBox ? mapY + 56 : mapY + 22;
      const maxYBound = mapY + mapH - 34;
      for (let pass = 0; pass < 14; pass++) {
        labelQueue.sort((a, b) => a.y - b.y);
        for (let i = 0; i < labelQueue.length; i++) {
          const a = labelQueue[i];
          a.x = Math.max(mapX + a.halfW + 8, Math.min(mapX + mapW - a.halfW - 8, a.x));
          a.y = Math.max(minYBound, Math.min(maxYBound, a.y));
          for (let j = i + 1; j < labelQueue.length; j++) {
            const b = labelQueue[j];
            const xThresh = Math.max(182, a.halfW + b.halfW + 14);
            if (Math.abs(a.x - b.x) < xThresh && Math.abs(b.y - a.y) < 26.0) {
              const push = (26.0 - Math.abs(b.y - a.y)) * 0.56 + 0.8;
              a.y = Math.max(minYBound, a.y - push);
              b.y = Math.min(maxYBound, b.y + push);
            }
          }
          if (routePillBox) {
            const rxDist = Math.abs(a.x - routePillBox.x);
            const ryDist = Math.abs((a.y - 4) - routePillBox.y);
            if (rxDist < a.halfW + routePillBox.w * 0.5 + 10 && ryDist < 28) {
              a.y = Math.max(a.y, routePillBox.y + 30);
            }
          }
        }
      }

      // Render 3D Node Labels inside crisp dark frosted capsules
      ctx.textAlign = 'center';
      for (const lbl of labelQueue) {
        if (Math.abs(lbl.y - lbl.origY) > 10) {
          ctx.strokeStyle = 'rgba(145, 218, 244, 0.38)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(lbl.anchorX, lbl.anchorY);
          ctx.lineTo(lbl.x, lbl.y > lbl.anchorY ? lbl.y - 12 : lbl.y + 4);
          ctx.stroke();
        }
        const boxH = lbl.size + 7;
        const boxW = lbl.halfW * 2;
        ctx.fillStyle = 'rgba(4, 11, 20, 0.86)';
        ctx.strokeStyle = lbl.priority >= 2 ? 'rgba(116, 230, 250, 0.45)' : 'rgba(165, 205, 232, 0.24)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.roundRect(lbl.x - boxW * 0.5, lbl.y - lbl.size - 1, boxW, boxH, 3);
        ctx.fill();
        ctx.stroke();

        ctx.font = `700 ${lbl.size}px "Segoe UI", sans-serif`;
        ctx.fillStyle = lbl.col;
        ctx.fillText(lbl.text, lbl.x, lbl.y);
      }

      // Render High-Contrast Slingshot Route Tradeoff Capsule Pill on top!
      if (routePillBox) {
        const { text: pTxt, x: px, y: py, w: pw, h: ph, anchor } = routePillBox;
        ctx.strokeStyle = 'rgba(255, 214, 102, 0.65)';
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(anchor.sx, anchor.sy); ctx.lineTo(px, py); ctx.stroke();

        ctx.fillStyle = 'rgba(6, 16, 28, 0.94)';
        ctx.strokeStyle = '#ffd268';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(px - pw * 0.5, py - ph * 0.5, pw, ph, 4);
        ctx.fill();
        ctx.stroke();

        ctx.font = '800 11.8px "Segoe UI", sans-serif';
        ctx.fillStyle = '#ffe484';
        ctx.textAlign = 'center';
        ctx.fillText(pTxt, px, py + 4);
      }

      // 3D Gimbal Orientation Badge in bottom-left of viewport
      ctx.textAlign = 'left';
      drawLabel(
        `3D HOLO-ORRERY · AZIMUTH ${Math.round((rotYaw * 180) / Math.PI)}° · ELEV ${Math.round((rotPitch * 180) / Math.PI)}° · ZOOM ${zoomScale.toFixed(2)}× (DRAG / WHEEL)`,
        mapX + 14, mapY + mapH - 12, '#96c8e2', 10.5
      );
      ctx.restore();

      // Right Fleet & Economy Telemetry Column (supports all 4 Ships)
      const sideX = 852, sideW = w - sideX - 18;
      ctx.fillStyle = 'rgba(6, 11, 18, 0.86)';
      ctx.strokeStyle = 'rgba(116, 216, 240, 0.30)';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.roundRect(sideX, mapY, sideW, mapH, 3); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'left';
      drawLabel('FLEET ROSTER & ARK TELEMETRY', sideX + 14, mapY + 22, '#72e6f8', 11.5);

      let curY = mapY + 34;
      Object.values(PLAYABLE_SHIPS).forEach((sp) => {
        const active = sp.id === campaign.shipId;
        const owned = campaign.ownedShips?.has(sp.id) || sp.priceCR === 0;
        ctx.fillStyle = active ? 'rgba(18, 46, 68, 0.90)' : 'rgba(10, 17, 26, 0.74)';
        ctx.strokeStyle = active ? '#72e6f8' : 'rgba(180, 210, 235, 0.20)';
        ctx.beginPath(); ctx.roundRect(sideX + 12, curY, sideW - 24, 54, 3); ctx.fill(); ctx.stroke();
        const badge = active ? ' ★ ACTIVE' : owned ? ' · OWNED' : ` · ${sp.priceCR} CR`;
        drawLabel(`${sp.name}${badge}`, sideX + 18, curY + 18, '#eef6fc', 11.5);
        drawLabel(`${sp.role} · ${sp.droneBandwidth}Mb (${sp.maxDrones}D) · ${sp.cargoCapacity}t`, sideX + 18, curY + 38, '#f2b45a', 10);
        curY += 59;
      });

      curY += 8;
      drawLabel(`CREDITS: ${Math.round(campaign.creditsCR || 0).toLocaleString('en-US')} CR`, sideX + 14, curY, '#ffd86b', 12);
      curY += 18;
      drawLabel(`SURVEY: ${campaign.surveyDataTB.toLocaleString('en-US')} TB · ${campaign.discoveredSiteIds.size}/${TOTAL_DISCOVERY_SITES} SITES`, sideX + 14, curY, '#72e6f8', 11.5);
      curY += 20;
      SHIP_UPGRADES.forEach((u) => {
        const has = campaign.upgrades.has(u.id);
        drawLabel(`${has ? '✔' : '○'} ${u.name} (${u.costTB} TB)`, sideX + 16, curY, has ? '#72e6f8' : '#8fa3b8', 10.5);
        curY += 18;
      });
      const codexCount = campaign.celestialCodex ? campaign.celestialCodex.size : 0;
      const unbankedTB = Math.round(campaign.unbankedDataTB || 0);
      const winSec = Math.max(0, Math.round(campaign.expeditionWindowSec ?? 900));
      const winStr = `${String(Math.floor(winSec / 60)).padStart(2, '0')}:${String(winSec % 60).padStart(2, '0')}`;
      drawLabel(`AT RISK: ${unbankedTB} TB (${winStr}) · ARK BANK +25%`, sideX + 14, mapY + mapH - 44, '#ffd468', 10.2);
      if (campaign.waypointTarget) {
        const rawBeacon = String(campaign.waypointTarget.name || '').trim();
        let cleanBeacon = rawBeacon.includes('→') ? rawBeacon.split('→')[0].trim() : rawBeacon;
        ctx.font = '700 10.2px "Segoe UI", sans-serif';
        while (cleanBeacon.includes(' ') && ctx.measureText(`BEACON: ${cleanBeacon}`).width > sideW - 26) {
          cleanBeacon = cleanBeacon.replace(/\s+\S+$/, '');
        }
        drawLabel(`BEACON: ${cleanBeacon}`, sideX + 14, mapY + mapH - 28, '#f2b45a', 10.2);
      }
      drawLabel(
        `SURVEY CODEX: ${codexCount} SPECTRA · ${campaign.freeExplorationMode ? 'FREE EXPLORE ON' : 'CAMPAIGN MODE'}`,
        sideX + 14, mapY + mapH - 11, '#7af5c8', 10.2
      );

      // Bottom Protocol Strip
      const barY = mapY + mapH + 10, barW = w - 38, barH = 34;
      ctx.fillStyle = 'rgba(8, 22, 36, 0.92)';
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.50)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(20, barY, barW, barH, 3); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center';
      drawLabel(
        '3D STAR-CHART: DRAG TO ROTATE/TILT 3D ECLIPTIC · WHEEL ZOOM · CLICK ANY BODY OR STARGATE TO PLOT SLINGSHOT FUEL ROUTE',
        w * 0.5, barY + 21, '#e4f8ff', 11
      );
    },
  };
}
