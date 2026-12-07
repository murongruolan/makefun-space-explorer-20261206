// v3.0 Interactive [M] 3D Rotatable & Zoomable Holographic Star-Chart with 3D Ecliptic Plane & Elevation Stalks.
import { PLAYABLE_SHIPS, SHIP_UPGRADES, STAR_SECTORS } from './config.js';
import { createSeededRng, fbmNoise2D } from './rng.js';
import { generateStarSectorLayout } from './sectorGen.js';
import { TOTAL_DISCOVERY_SITES } from './discoveries.js';
import { generateUnchartedFrontierSector } from './gameplay/freeExploration.js';

const chartBackdropCache = new Map();

function getNebulaChartBackdrop(w, h, sectorIndex, seed) {
  const palIdx = ((sectorIndex % 3) + 3) % 3;
  const key = `${w}x${h}_${palIdx}`;
  if (chartBackdropCache.has(key)) return chartBackdropCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  const pal = [
    [[2, 5, 10], [16, 48, 70], [28, 78, 102]],
    [[4, 2, 8], [40, 18, 64], [74, 34, 90]],
    [[6, 3, 2], [56, 24, 12], [92, 46, 20]],
  ][palIdx] || [[2, 5, 10], [16, 48, 70], [28, 78, 102]];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = x / w, ny = y / h;
      const band = Math.exp(-Math.pow((ny - 0.52 + 0.16 * Math.sin(nx * 3.8)) * 2.6, 2.0));
      const gas = fbmNoise2D(nx * 4.2 + sectorIndex * 2.1, ny * 3.2, 4, seed + 17);
      const dust = 1.0 - Math.abs(fbmNoise2D(nx * 6.5, ny * 5.2 + 1.4, 3, seed + 53) * 2.0 - 1.0);
      const dMask = Math.max(0, Math.min(0.85, (dust - 0.52) * 2.1)) * band;
      const gMask = Math.max(0, (gas - 0.36) * 1.45) * (0.25 + 0.75 * band) * (1.0 - dMask);
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.min(255, Math.round(pal[0][0] + pal[1][0] * gMask + pal[2][0] * gMask * 0.45));
      img.data[idx + 1] = Math.min(255, Math.round(pal[0][1] + pal[1][1] * gMask + pal[2][1] * gMask * 0.45));
      img.data[idx + 2] = Math.min(255, Math.round(pal[0][2] + pal[1][2] * gMask + pal[2][2] * gMask * 0.45));
      img.data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  const rng = createSeededRng(seed + (sectorIndex + 1) * 907);
  const tints = ['#b4d2ff', '#dce9ff', '#f4f7ff', '#ffe4b8', '#ffb67a'];
  for (let i = 0; i < 620; i++) {
    const sx = rng.range(0, w), sy = rng.range(0, h), rVal = rng.next();
    g.fillStyle = tints[i % 5];
    g.globalAlpha = rVal > 0.93 ? rng.range(0.55, 0.92) : rng.range(0.08, 0.32);
    const sz = rVal > 0.96 ? 1.7 : 0.95;
    g.fillRect(sx, sy, sz, sz);
  }
  g.globalAlpha = 1.0;
  chartBackdropCache.set(key, c);
  return c;
}

export function createTacticalStarChartController(canvasEl, modalEl, hudOverlayEl, seed = 20261206) {
  let open = false;
  let inspectedSector = 0;
  let clickTargets = [];
  let latestCampaign = null;
  const ctx = canvasEl ? canvasEl.getContext('2d') : null;

  // 3D Holographic Camera State (drag to rotate yaw/pitch, wheel to zoom!)
  let rotYaw = -0.48;
  let rotPitch = 0.62;
  let zoomScale = 1.05;
  let dragging = false;
  let dragMoved = 0;
  let lastMx = 0, lastMy = 0;

  canvasEl?.addEventListener('pointerdown', (ev) => {
    if (!open) return;
    dragging = true;
    dragMoved = 0;
    lastMx = ev.clientX;
    lastMy = ev.clientY;
    canvasEl.setPointerCapture?.(ev.pointerId);
  });

  canvasEl?.addEventListener('pointermove', (ev) => {
    if (!open || !dragging) return;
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
    setViewAngles(yaw, pitch, zoom = 1.08) { rotYaw = yaw; rotPitch = pitch; zoomScale = zoom; },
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
      ctx.drawImage(getNebulaChartBackdrop(w, h, inspectedSector, seed), 0, 0);

      const drawLabel = (str, x, y, col = '#e8eef5', size = 11.0, bold = true) => {
        ctx.fillStyle = col;
        ctx.font = `${bold ? '700 ' : ''}${size}px "Segoe UI", sans-serif`;
        ctx.fillText(str, x, y);
      };

      // Top 4-Sector Conduit Selector Tabs (Sectors I-III + Uncharted Frontier Sector IV+)
      const tabCenters = [136, 340, 544, 748], tabY = 48;
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.45)';
      ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(tabCenters[0], tabY); ctx.lineTo(tabCenters[3], tabY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'center';

      for (let i = 0; i < 4; i++) {
        const cx = tabCenters[i];
        if (i < 3) {
          const s = STAR_SECTORS[i];
          const isInspected = inspectedSector === i, isHere = campaign.currentSector === i;
          ctx.fillStyle = isInspected ? 'rgba(16, 42, 62, 0.90)' : 'rgba(6, 12, 20, 0.84)';
          ctx.strokeStyle = isInspected ? '#6fd8e6' : isHere ? '#f2b45a' : 'rgba(180, 210, 235, 0.25)';
          ctx.lineWidth = isInspected ? 1.6 : 1;
          ctx.beginPath(); ctx.roundRect(cx - 94, tabY - 26, 188, 52, 3); ctx.fill(); ctx.stroke();
          drawLabel(`SECTOR ${i + 1} · ${s.shortName}`, cx, tabY - 5, '#e8eef5', 10.5);
          drawLabel(`${s.dataMultiplier.toFixed(1)}× DATA${isHere ? ' · HERE' : ''}`, cx, tabY + 13, isHere ? '#6fd8e6' : '#f2b45a', 9.5);
          clickTargets.push({ kind: 'sector_tab', sectorIndex: i, x: cx, y: tabY, r: 84 });
        } else {
          const fIdx = Math.max(3, inspectedSector >= 3 ? inspectedSector : (campaign.nextFrontierIndex || 3));
          const isInspected = inspectedSector >= 3, isHere = campaign.currentSector >= 3;
          ctx.fillStyle = isInspected ? 'rgba(20, 52, 48, 0.92)' : 'rgba(8, 18, 22, 0.86)';
          ctx.strokeStyle = isInspected ? '#7af5c8' : '#f2b45a';
          ctx.lineWidth = isInspected ? 1.6 : 1.1;
          ctx.beginPath(); ctx.roundRect(cx - 94, tabY - 26, 188, 52, 3); ctx.fill(); ctx.stroke();
          drawLabel(`FRONTIER S-${fIdx + 1} · UNCHARTED`, cx, tabY - 5, '#9effdf', 10.5);
          drawLabel(campaign.freeExplorationMode ? '4.0×+ · FREE EXPLORE' : 'CLICK TO PREVIEW', cx, tabY + 13, '#f2b45a', 9.5);
          clickTargets.push({ kind: 'sector_tab', sectorIndex: fIdx, x: cx, y: tabY, r: 84 });
        }
      }

      // 3D Holographic Viewport Frame
      const mapX = 20, mapY = 86, mapW = 816, mapH = 510;
      const cx3d = mapX + mapW * 0.50;
      const cy3d = mapY + mapH * 0.54;
      ctx.fillStyle = 'rgba(3, 8, 15, 0.52)';
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 3); ctx.fill(); ctx.stroke();

      // Non-linear radial compression so distant 1900m gas giants & inner 200m ore belts fit harmoniously in 3D
      const compCoord = (v) => Math.sign(v) * (Math.abs(v) <= 620 ? Math.abs(v) : 620 + (Math.abs(v) - 620) * 0.38);
      const cosY = Math.cos(rotYaw), sinY = Math.sin(rotYaw);
      const cosP = Math.cos(rotPitch), sinP = Math.sin(rotPitch);
      const baseScale = 0.285 * zoomScale;
      const fovDist = 920;

      function project3D(wx, wy, wz) {
        const x = compCoord(wx);
        const y = wy * 2.6; // accentuate vertical spatial elevation for clear 3D readability
        const z = compCoord(wz);
        const rx = x * cosY - z * sinY;
        const rz = x * sinY + z * cosY;
        const py = y * cosP - rz * sinP;
        const pz = y * sinP + rz * cosP;
        const persp = fovDist / Math.max(240, fovDist + pz * 0.42);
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

      // 1. Draw 3D Holographic Ecliptic Plane Disc Rings & Azimuth Spokes (y = 0)
      for (const ringR of [240, 480, 760, 1080]) {
        ctx.strokeStyle = ringR === 480 ? 'rgba(111, 216, 230, 0.24)' : 'rgba(130, 185, 220, 0.12)';
        ctx.lineWidth = ringR === 480 ? 1.3 : 1.0;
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
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.11)';
      ctx.lineWidth = 1;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const p0 = project3D(0, 0, 0);
        const p1 = project3D(Math.cos(a) * 1080, 0, Math.sin(a) * 1080);
        ctx.beginPath(); ctx.moveTo(p0.sx, p0.sy); ctx.lineTo(p1.sx, p1.sy); ctx.stroke();
      }

      // Collect 3D Entities for Back-to-Front Painter's Depth Sort + Deferred Anti-Overlap Label Queue
      const drawQueue = [];
      const labelQueue = [];
      const queue3DLabel = (text, x, y, col = '#e8eef5', size = 10.8, anchorX = x, anchorY = y) => {
        ctx.font = `700 ${size}px "Segoe UI", sans-serif`;
        const halfW = ctx.measureText(text).width * 0.5 + 8;
        labelQueue.push({ text, x, y, origY: y, col, size, halfW, anchorX, anchorY });
      };

      const pushNode = (pos3, elevBias, renderFn) => {
        const wy = (pos3[1] || 0) + elevBias;
        const topPt = project3D(pos3[0], wy, pos3[2]);
        const planePt = project3D(pos3[0], 0, pos3[2]);
        drawQueue.push({ depth: topPt.depth, topPt, planePt, wy, renderFn });
      };

      const drawStalk = (planePt, topPt, col = 'rgba(111, 216, 230, 0.42)') => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(planePt.sx, planePt.sy); ctx.lineTo(topPt.sx, topPt.sy); ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(planePt.sx, planePt.sy, 4.2, 2.0, 0, 0, Math.PI * 2); ctx.fill();
      };

      // Hazards
      for (const hObj of viewLayout.hazards) {
        pushNode(hObj.position, 0, (top) => {
          const hr = Math.min(72, hObj.radius * 0.14 * top.persp);
          ctx.fillStyle = 'rgba(255, 130, 56, 0.08)';
          ctx.strokeStyle = 'rgba(255, 152, 72, 0.42)';
          ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.ellipse(top.sx, top.sy, hr, hr * Math.max(0.38, sinP), 0, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        });
      }

      // Rich Asteroid Ore Belts
      for (const belt of (viewLayout.asteroidBelts || [])) {
        pushNode(belt.position, 26, (top, base) => {
          drawStalk(base, top, 'rgba(122, 245, 200, 0.45)');
          const rx = 24 * top.persp, ry = Math.max(9, 22 * sinP * top.persp);
          ctx.fillStyle = 'rgba(72, 230, 185, 0.14)';
          ctx.strokeStyle = '#7af5c8';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(top.sx, top.sy, rx, ry, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#a8ffe2';
          for (let k = 0; k < 5; k++) {
            const ka = k * 1.25;
            ctx.fillRect(top.sx + Math.cos(ka) * rx * 0.55 - 1.5, top.sy + Math.sin(ka) * ry * 0.55 - 1.5, 3, 3);
          }
          queue3DLabel(belt.name, top.sx, top.sy - ry - 7, '#7af5c8', 10.5, top.sx, top.sy - ry);
          clickTargets.push({ kind: 'waypoint', name: belt.name, worldPos: belt.position, x: top.sx, y: top.sy, r: 24 });
        });
      }

      // Planets & Relativistic Singularities
      for (const p of viewLayout.planets) {
        pushNode(p.position, p.position[1] >= 0 ? 38 : -32, (top, base) => {
          const isSing = p.kind === 'singularity';
          drawStalk(base, top, isSing ? 'rgba(242, 180, 90, 0.52)' : 'rgba(111, 216, 230, 0.48)');
          const pr = Math.min(36, Math.max(12, p.radius * 0.068 * top.persp));
          const sr = Math.min(68, (p.slingshotRadius || p.radius * 1.8) * 0.08 * top.persp);

          ctx.strokeStyle = isSing ? 'rgba(242, 180, 90, 0.44)' : 'rgba(111, 216, 230, 0.36)';
          ctx.lineWidth = 1.1; ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.ellipse(top.sx, top.sy, sr, sr * Math.max(0.36, sinP), 0, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);

          const grad = ctx.createRadialGradient(top.sx - pr * 0.32, top.sy - pr * 0.32, pr * 0.1, top.sx, top.sy, pr);
          grad.addColorStop(0, p.bandColor || '#b8dcff');
          grad.addColorStop(0.65, p.baseColor || '#3c6282');
          grad.addColorStop(1, '#08111c');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(top.sx, top.sy, pr, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = isSing ? '#ffb84d' : 'rgba(180, 230, 255, 0.72)';
          ctx.lineWidth = 1.3; ctx.stroke();

          if (p.ringOuter || isSing) {
            ctx.strokeStyle = isSing ? 'rgba(255, 190, 92, 0.82)' : 'rgba(200, 232, 252, 0.72)';
            ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.ellipse(top.sx, top.sy, pr * 1.85, pr * 0.56, -0.22, 0, Math.PI * 2); ctx.stroke();
          }
          queue3DLabel(p.name, top.sx, top.sy + pr + 15, '#e8eef5', 11, top.sx, top.sy + pr);
          clickTargets.push({ kind: 'waypoint', name: p.name, worldPos: p.position, x: top.sx, y: top.sy, r: Math.max(24, pr + 10) });
        });
      }

      // Megastructures
      for (const m of viewLayout.megastructures) {
        pushNode(m.position, m.position[1] >= 0 ? 30 : -28, (top, base) => {
          drawStalk(base, top, 'rgba(242, 180, 90, 0.5)');
          ctx.strokeStyle = '#f2b45a'; ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.moveTo(top.sx, top.sy - 9); ctx.lineTo(top.sx + 9, top.sy);
          ctx.lineTo(top.sx, top.sy + 9); ctx.lineTo(top.sx - 9, top.sy); ctx.closePath();
          ctx.stroke();
          queue3DLabel(m.name, top.sx, top.sy - 14, '#f2b45a', 10.5, top.sx, top.sy - 9);
          clickTargets.push({ kind: 'waypoint', name: m.name, worldPos: m.position, x: top.sx, y: top.sy, r: 20 });
        });
      }

      // Relay Satellites
      for (const sat of viewLayout.satellites) {
        pushNode(sat.position, 22, (top, base) => {
          drawStalk(base, top, sat.repaired ? 'rgba(111, 216, 230, 0.45)' : 'rgba(255, 168, 76, 0.45)');
          ctx.fillStyle = sat.repaired ? '#6fd8e6' : '#f2b45a';
          ctx.beginPath(); ctx.arc(top.sx, top.sy, 4.6, 0, Math.PI * 2); ctx.fill();
          queue3DLabel(`${sat.name} [${sat.repaired ? 'ON' : 'OFF'}]`, top.sx, top.sy - 10, '#cbd6e2', 10, top.sx, top.sy - 5);
          clickTargets.push({ kind: 'waypoint', name: sat.name, worldPos: sat.position, x: top.sx, y: top.sy, r: 18 });
        });
      }

      // Meridian Ark Home Station
      if (viewLayout.station) {
        pushNode(viewLayout.station.position, 34, (top, base) => {
          drawStalk(base, top, 'rgba(111, 216, 230, 0.72)');
          ctx.fillStyle = '#e8f8ff';
          ctx.fillRect(top.sx - 5, top.sy - 5, 10, 10);
          ctx.strokeStyle = '#6fd8e6'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.ellipse(top.sx, top.sy, 14, 8, 0, 0, Math.PI * 2); ctx.stroke();
          queue3DLabel('THE MERIDIAN ARK [3D HANGAR]', top.sx, top.sy - 15, '#6fd8e6', 11, top.sx, top.sy - 9);
          clickTargets.push({ kind: 'waypoint', name: viewLayout.station.name, worldPos: viewLayout.station.position, x: top.sx, y: top.sy, r: 24 });
        });
      }

      // Stargates
      for (const gate of viewLayout.stargates) {
        pushNode(gate.position, 42, (top, base) => {
          const col = gate.active ? '#6fd8e6' : '#f2b45a';
          drawStalk(base, top, gate.active ? 'rgba(111, 216, 230, 0.65)' : 'rgba(242, 180, 90, 0.65)');
          ctx.strokeStyle = col; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(top.sx, top.sy, 10, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(top.sx, top.sy, 5, 0, Math.PI * 2); ctx.stroke();
          queue3DLabel(gate.name, top.sx, top.sy - 16, gate.active ? '#e8f8ff' : '#f2b45a', 11, top.sx, top.sy - 10);
          clickTargets.push({ kind: 'waypoint', name: gate.name, worldPos: gate.position, x: top.sx, y: top.sy, r: 24 });
        });
      }

      // Player Vessel in 3D
      if (inspectedSector === campaign.currentSector) {
        const shipPos3 = [flight.position.x, flight.position.y, flight.position.z];
        pushNode(shipPos3, 18, (top, base) => {
          drawStalk(base, top, 'rgba(255, 226, 122, 0.78)');
          if (campaign.waypointTarget && campaign.waypointTarget.sectorIndex === inspectedSector) {
            const wp = campaign.waypointTarget.position;
            const wPt = project3D(wp[0], (wp[1] || 0) + 28, wp[2]);
            ctx.strokeStyle = '#6fd8e6'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
            ctx.beginPath(); ctx.moveTo(top.sx, top.sy); ctx.lineTo(wPt.sx, wPt.sy); ctx.stroke(); ctx.setLineDash([]);
          }
          ctx.fillStyle = '#ffe27a';
          ctx.beginPath();
          ctx.moveTo(top.sx, top.sy - 8);
          ctx.lineTo(top.sx + 6, top.sy + 6);
          ctx.lineTo(top.sx - 6, top.sy + 6);
          ctx.closePath();
          ctx.fill();
          queue3DLabel(`YOU · ${campaign.shipSpec.name}`, top.sx, top.sy + 19, '#ffe27a', 10.5, top.sx, top.sy + 7);
        });
      }

      drawQueue.sort((a, b) => b.depth - a.depth);
      for (const item of drawQueue) item.renderFn(item.topPt, item.planePt);

      // Multi-pass Y-sorted anti-overlap relaxation for 3D projected labels (dx < 135px & dy < 18px -> push apart!)
      const minYBound = mapY + 20;
      const maxYBound = mapY + mapH - 28;
      for (let pass = 0; pass < 7; pass++) {
        labelQueue.sort((a, b) => a.y - b.y);
        for (let i = 0; i < labelQueue.length; i++) {
          const a = labelQueue[i];
          a.x = Math.max(mapX + a.halfW + 6, Math.min(mapX + mapW - a.halfW - 6, a.x));
          for (let j = i + 1; j < labelQueue.length; j++) {
            const b = labelQueue[j];
            const xThresh = Math.max(134, a.halfW + b.halfW + 6);
            if (Math.abs(a.x - b.x) < xThresh && Math.abs(b.y - a.y) < 18.5) {
              const push = (18.5 - Math.abs(b.y - a.y)) * 0.55 + 0.6;
              a.y = Math.max(minYBound, a.y - push);
              b.y = Math.min(maxYBound, b.y + push);
            }
          }
        }
      }

      ctx.textAlign = 'center';
      for (const lbl of labelQueue) {
        if (Math.abs(lbl.y - lbl.origY) > 10) {
          ctx.strokeStyle = 'rgba(150, 210, 235, 0.32)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(lbl.anchorX, lbl.anchorY);
          ctx.lineTo(lbl.x, lbl.y > lbl.anchorY ? lbl.y - 10 : lbl.y + 3);
          ctx.stroke();
        }
        ctx.font = `700 ${lbl.size}px "Segoe UI", sans-serif`;
        ctx.strokeStyle = 'rgba(2, 6, 12, 0.90)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(lbl.text, lbl.x, lbl.y);
        ctx.fillStyle = lbl.col;
        ctx.fillText(lbl.text, lbl.x, lbl.y);
      }

      // 3D Gimbal Orientation Badge in bottom-left of viewport
      ctx.textAlign = 'left';
      drawLabel(
        `3D ECLIPTIC PROJECTION · AZIMUTH ${Math.round((rotYaw * 180) / Math.PI)}° · ELEV ${Math.round((rotPitch * 180) / Math.PI)}° · ZOOM ${zoomScale.toFixed(2)}× (DRAG / WHEEL)`,
        mapX + 14, mapY + mapH - 12, '#8cb8d0', 10.5
      );
      ctx.restore();

      // Right Fleet & Economy Telemetry Column (supports all 4 v3.0 Ships!)
      const sideX = 852, sideW = w - sideX - 18;
      ctx.fillStyle = 'rgba(6, 10, 16, 0.82)';
      ctx.strokeStyle = 'rgba(180, 210, 235, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(sideX, mapY, sideW, mapH, 3); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'left';
      drawLabel('FLEET ROSTER & ARK TELEMETRY', sideX + 14, mapY + 22, '#6fd8e6', 11.5);

      let curY = mapY + 34;
      Object.values(PLAYABLE_SHIPS).forEach((sp) => {
        const active = sp.id === campaign.shipId;
        const owned = campaign.ownedShips?.has(sp.id) || sp.priceCR === 0;
        ctx.fillStyle = active ? 'rgba(16, 40, 58, 0.86)' : 'rgba(10, 16, 24, 0.70)';
        ctx.strokeStyle = active ? '#6fd8e6' : 'rgba(180, 210, 235, 0.18)';
        ctx.beginPath(); ctx.roundRect(sideX + 12, curY, sideW - 24, 54, 3); ctx.fill(); ctx.stroke();
        const badge = active ? ' ★ ACTIVE' : owned ? ' · OWNED' : ` · ${sp.priceCR} CR`;
        drawLabel(`${sp.name}${badge}`, sideX + 18, curY + 18, '#e8eef5', 11.5);
        drawLabel(`${sp.role} · ${sp.droneBandwidth}Mb (${sp.maxDrones}D) · ${sp.cargoCapacity}t`, sideX + 18, curY + 38, '#f2b45a', 10);
        curY += 59;
      });

      curY += 8;
      drawLabel(`CREDITS: ${Math.round(campaign.creditsCR || 0).toLocaleString('en-US')} CR`, sideX + 14, curY, '#ffd86b', 12);
      curY += 18;
      drawLabel(`SURVEY: ${campaign.surveyDataTB.toLocaleString('en-US')} TB · ${campaign.discoveredSiteIds.size}/${TOTAL_DISCOVERY_SITES} SITES`, sideX + 14, curY, '#6fd8e6', 11.5);
      curY += 20;
      SHIP_UPGRADES.forEach((u) => {
        const has = campaign.upgrades.has(u.id);
        drawLabel(`${has ? '✔' : '○'} ${u.name} (${u.costTB} TB)`, sideX + 16, curY, has ? '#6fd8e6' : '#8fa3b8', 10.5);
        curY += 18;
      });
      const codexCount = campaign.celestialCodex ? campaign.celestialCodex.size : 0;
      if (campaign.waypointTarget) {
        drawLabel(`BEACON: ${campaign.waypointTarget.name.slice(0, 30)}`, sideX + 14, mapY + mapH - 28, '#f2b45a', 10.2);
      }
      drawLabel(
        `SURVEY CODEX: ${codexCount} SPECTRA · ${campaign.freeExplorationMode ? 'FREE EXPLORE ON' : 'CAMPAIGN MODE'}`,
        sideX + 14, mapY + mapH - 11, '#7af5c8', 10.2
      );

      // Bottom Protocol Strip
      const barY = mapY + mapH + 10, barW = w - 38, barH = 34;
      ctx.fillStyle = 'rgba(8, 22, 36, 0.90)';
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.46)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(20, barY, barW, barH, 3); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center';
      drawLabel(
        '3D STAR-CHART: DRAG MOUSE TO ROTATE/TILT 3D ECLIPTIC · SCROLL WHEEL TO ZOOM · CLICK ANY CELESTIAL, ORE BELT OR STARGATE TO LOCK BEACON',
        w * 0.5, barY + 21, '#dff6ff', 11
      );
    },
  };
}
