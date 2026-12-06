// Interactive [M] 3-Sector Astrometric Stargate & Slingshot Chart with deep nebula + blackbody stellar backdrop.
import { PLAYABLE_SHIPS, SHIP_UPGRADES, STAR_SECTORS } from './config.js';
import { createSeededRng, fbmNoise2D } from './rng.js';
import { generateStarSectorLayout } from './sectorGen.js';
import { TOTAL_DISCOVERY_SITES } from './discoveries.js';

const chartBackdropCache = new Map();

function getNebulaChartBackdrop(w, h, sectorIndex, seed) {
  const key = `${w}x${h}_${sectorIndex}`;
  if (chartBackdropCache.has(key)) return chartBackdropCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  const pal = [
    [[2, 5, 10], [18, 52, 74], [32, 82, 105]],
    [[4, 2, 8], [42, 20, 66], [76, 36, 92]],
    [[6, 3, 2], [58, 26, 12], [94, 48, 20]],
  ][sectorIndex] || [[2, 5, 10], [18, 52, 74], [32, 82, 105]];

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
  for (let i = 0; i < 650; i++) {
    const sx = rng.range(0, w), sy = rng.range(0, h), rVal = rng.next();
    g.fillStyle = tints[i % 5];
    g.globalAlpha = rVal > 0.93 ? rng.range(0.55, 0.95) : rng.range(0.08, 0.34);
    const sz = rVal > 0.96 ? 1.8 : 0.95;
    g.fillRect(sx, sy, sz, sz);
  }
  g.globalAlpha = 1.0;
  chartBackdropCache.set(key, c);
  return c;
}

export function createTacticalStarChartController(canvasEl, modalEl, hudOverlayEl, seed = 20261206) {
  let open = false, inspectedSector = 0, clickTargets = [], latestCampaign = null;
  const ctx = canvasEl ? canvasEl.getContext('2d') : null;
  canvasEl?.addEventListener('click', (ev) => {
    if (!open || !latestCampaign) return;
    const rect = canvasEl.getBoundingClientRect(), mx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * canvasEl.width, my = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * canvasEl.height;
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
    setInspectedSector(idx) { inspectedSector = idx; },
    toggle(forceState, currentSector = 0) {
      open = typeof forceState === 'boolean' ? forceState : !open;
      if (open) inspectedSector = currentSector;
      modalEl?.classList.toggle('hidden', !open); hudOverlayEl?.classList.toggle('hidden', open);
      return open;
    },
    renderTacticalStarChart(campaign, flight, sectorRuntime) {
      if (!open || !ctx || !canvasEl) return;
      latestCampaign = campaign; clickTargets = [];
      const w = canvasEl.width, h = canvasEl.height;
      ctx.drawImage(getNebulaChartBackdrop(w, h, inspectedSector, seed), 0, 0);
      ctx.strokeStyle = 'rgba(180, 210, 235, 0.06)'; ctx.lineWidth = 1;
      for (let x = 56; x < w; x += 56) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 56; y < h; y += 56) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      const drawLabel = (str, x, y, col = '#e8eef5', size = 11.5, bold = true) => { ctx.fillStyle = col; ctx.font = `${bold ? '700 ' : ''}${size}px "Segoe UI", sans-serif`; ctx.fillText(str, x, y); };

      const tabCenters = [188, 444, 700], tabY = 52;
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(tabCenters[0], tabY); ctx.lineTo(tabCenters[2], tabY); ctx.stroke();
      ctx.setLineDash([]); ctx.textAlign = 'center';

      for (let i = 0; i < STAR_SECTORS.length; i++) {
        const s = STAR_SECTORS[i], cx = tabCenters[i], isInspected = inspectedSector === i, isHere = campaign.currentSector === i;
        ctx.fillStyle = isInspected ? 'rgba(16, 38, 56, 0.86)' : 'rgba(6, 12, 20, 0.82)';
        ctx.strokeStyle = isInspected ? '#6fd8e6' : isHere ? '#f2b45a' : 'rgba(180, 210, 235, 0.25)';
        ctx.lineWidth = isInspected ? 1.5 : 1;
        ctx.beginPath(); ctx.roundRect(cx - 114, tabY - 30, 228, 60, 3); ctx.fill(); ctx.stroke();
        drawLabel(`SECTOR ${i + 1} · ${s.shortName}`, cx, tabY - 6, '#e8eef5', 12);
        drawLabel(`${s.dataMultiplier.toFixed(1)}× DATA${isHere ? ' · VESSEL PRESENT' : ' · STARGATE CONDUIT'}`, cx, tabY + 14, isHere ? '#6fd8e6' : '#f2b45a', 10.5);
        clickTargets.push({ kind: 'sector_tab', sectorIndex: i, x: cx, y: tabY, r: 95 });
      }

      const mapX = 20, mapY = 92, mapW = 816, mapH = 504, originX = mapX + mapW * 0.52, originY = mapY + mapH * 0.64, worldScale = 0.25;
      const comp = (v) => Math.sign(v) * (Math.abs(v) <= 680 ? Math.abs(v) : 680 + (Math.abs(v) - 680) * 0.42);
      ctx.fillStyle = 'rgba(4, 8, 14, 0.42)'; ctx.strokeStyle = 'rgba(180, 210, 235, 0.24)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 3); ctx.fill(); ctx.stroke();

      const viewLayout = inspectedSector === campaign.currentSector ? sectorRuntime.layout : generateStarSectorLayout(inspectedSector, seed, campaign);
      const toMap = (wx, wz) => [Math.max(mapX + 26, Math.min(mapX + mapW - 26, originX + comp(wx) * worldScale)), Math.max(mapY + 26, Math.min(mapY + mapH - 26, originY + comp(wz) * worldScale))];

      ctx.save(); ctx.beginPath(); ctx.rect(mapX + 2, mapY + 2, mapW - 4, mapH - 4); ctx.clip();
      for (const hObj of viewLayout.hazards) {
        const [hx, hy] = toMap(hObj.position[0], hObj.position[2]);
        ctx.fillStyle = 'rgba(242, 180, 90, 0.08)';
        ctx.strokeStyle = 'rgba(242, 180, 90, 0.36)';
        ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(hx, hy, Math.min(88, hObj.radius * worldScale * 0.52), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      }
      for (const p of viewLayout.planets) {
        const [px, py] = toMap(p.position[0], p.position[2]), pr = Math.min(44, Math.max(13, p.radius * worldScale * 0.32)), sr = Math.min(82, (p.slingshotRadius || p.radius * 1.8) * worldScale * 0.40);
        ctx.strokeStyle = p.kind === 'singularity' ? 'rgba(242, 180, 90, 0.48)' : 'rgba(111, 216, 230, 0.42)';
        ctx.lineWidth = 1.1; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(px, py, sr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = p.baseColor || '#385d78'; ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(232, 238, 245, 0.65)'; ctx.lineWidth = 1.2; ctx.stroke();
        drawLabel(p.name, px, py + pr + 14, '#e8eef5', 11.5); drawLabel('GRAVITY SLINGSHOT WELL', px, py + pr + 26, '#8fa3b8', 9.5);
        clickTargets.push({ kind: 'waypoint', name: p.name, worldPos: p.position, x: px, y: py, r: sr });
      }
      for (const res of viewLayout.resourceNodes) {
        const [rx, ry] = toMap(res.position[0], res.position[2]);
        ctx.fillStyle = res.kind === 'plume' ? '#6fd8e6' : '#f2b45a'; ctx.beginPath(); ctx.arc(rx, ry, 3.8, 0, Math.PI * 2); ctx.fill();
      }
      for (const m of viewLayout.megastructures) {
        const [mx, my] = toMap(m.position[0], m.position[2]);
        ctx.strokeStyle = '#f2b45a'; ctx.lineWidth = 1.5; ctx.strokeRect(mx - 6, my - 6, 12, 12);
        drawLabel(m.discovered ? m.name : `ANOMALY · ${m.name}`, mx, my - 11, '#f2b45a', 11);
        clickTargets.push({ kind: 'waypoint', name: m.name, worldPos: m.position, x: mx, y: my, r: 20 });
      }
      for (const sat of viewLayout.satellites) {
        const [sx, sy] = toMap(sat.position[0], sat.position[2]);
        ctx.fillStyle = sat.repaired ? '#6fd8e6' : '#f2b45a'; ctx.beginPath(); ctx.arc(sx, sy, 4.5, 0, Math.PI * 2); ctx.fill();
        drawLabel(`${sat.name} [${sat.repaired ? 'ONLINE' : 'OFFLINE'}]`, sx, sy - 9, '#cbd6e2', 10.5);
        clickTargets.push({ kind: 'waypoint', name: sat.name, worldPos: sat.position, x: sx, y: sy, r: 18 });
      }
      if (viewLayout.station) {
        const [bx, by] = toMap(viewLayout.station.position[0], viewLayout.station.position[2]);
        ctx.fillStyle = '#e8eef5'; ctx.fillRect(bx - 5, by - 5, 10, 10);
        ctx.strokeStyle = '#6fd8e6'; ctx.lineWidth = 1.4; ctx.strokeRect(bx - 9, by - 9, 18, 18);
        drawLabel('THE MERIDIAN ARK [HOME HUB]', bx, by + 21, '#6fd8e6', 11);
        clickTargets.push({ kind: 'waypoint', name: viewLayout.station.name, worldPos: viewLayout.station.position, x: bx, y: by, r: 24 });
      }
      for (const gate of viewLayout.stargates) {
        const [gx, gy] = toMap(gate.position[0], gate.position[2]);
        ctx.strokeStyle = gate.active ? '#6fd8e6' : '#f2b45a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(gx, gy, 9, 0, Math.PI * 2); ctx.stroke();
        drawLabel(gate.name, gx, gy - 14, gate.active ? '#e8eef5' : '#f2b45a', 11.5);
        clickTargets.push({ kind: 'waypoint', name: gate.name, worldPos: gate.position, x: gx, y: gy, r: 24 });
      }
      if (inspectedSector === campaign.currentSector) {
        const [vx, vy] = toMap(flight.position.x, flight.position.z);
        const fuelRangePx = (campaign.fuel / Math.max(0.5, campaign.shipSpec.fuelBurnRate)) * 42 * worldScale;
        ctx.strokeStyle = 'rgba(242, 180, 90, 0.36)'; ctx.fillStyle = 'rgba(242, 180, 90, 0.04)'; ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(vx, vy, Math.min(280, fuelRangePx), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        if (campaign.waypointTarget && campaign.waypointTarget.sectorIndex === inspectedSector) {
          const [wx, wy] = toMap(campaign.waypointTarget.position[0], campaign.waypointTarget.position[2]);
          ctx.strokeStyle = '#6fd8e6'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(wx, wy); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.save(); ctx.translate(vx, vy); ctx.rotate(-flight.yaw);
        ctx.fillStyle = '#e8eef5'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6.5); ctx.lineTo(-5.5, 6.5); ctx.closePath(); ctx.fill();
        ctx.restore();
        drawLabel(`${campaign.shipSpec.name} · FUEL ENVELOPE`, vx, vy + 19, '#f2b45a', 10.5);
      }
      ctx.restore();

      const sideX = 852, sideW = w - sideX - 18;
      ctx.fillStyle = 'rgba(6, 10, 16, 0.78)'; ctx.strokeStyle = 'rgba(180, 210, 235, 0.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(sideX, mapY, sideW, mapH, 3); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'left';
      drawLabel('FLEET HANGAR ROSTER (ARK DOCK)', sideX + 14, mapY + 24, '#6fd8e6', 11.5);
      let curY = mapY + 38;
      Object.values(PLAYABLE_SHIPS).forEach((sp) => {
        const active = sp.id === campaign.shipId;
        ctx.fillStyle = active ? 'rgba(16, 36, 52, 0.82)' : 'rgba(10, 16, 24, 0.68)';
        ctx.strokeStyle = active ? '#6fd8e6' : 'rgba(180, 210, 235, 0.18)';
        ctx.beginPath(); ctx.roundRect(sideX + 12, curY, sideW - 24, 70, 3); ctx.fill(); ctx.stroke();
        drawLabel(`[${sp.keyHint}] ${sp.name}${active ? ' ★' : ''}`, sideX + 20, curY + 20, '#e8eef5', 12);
        drawLabel(`${sp.role} · ${sp.maxDrones} DRONES · ${sp.maxSpeed} m/s`, sideX + 20, curY + 38, '#f2b45a', 10.5);
        drawLabel(sp.perkText.slice(0, 44) + '…', sideX + 20, curY + 55, '#8fa3b8', 10.5, false);
        curY += 74;
      });
      curY += 8; drawLabel(`EXPEDITION ARCHIVE · ${campaign.discoveredSiteIds.size}/${TOTAL_DISCOVERY_SITES} SITES`, sideX + 14, curY, '#6fd8e6', 11.5);
      curY += 19; drawLabel(`SURVEY DATA: ${campaign.surveyDataTB.toLocaleString('en-US')} TB · CYCLE ${campaign.cycle.toFixed(1)}`, sideX + 14, curY, '#f2b45a', 12);
      curY += 19;
      SHIP_UPGRADES.forEach((u) => {
        const has = campaign.upgrades.has(u.id);
        drawLabel(`${has ? '✔' : '○'} ${u.name} (${u.costTB} TB)`, sideX + 16, curY, has ? '#6fd8e6' : '#8fa3b8', 11);
        curY += 19;
      });
      if (campaign.waypointTarget) drawLabel(`NAV BEACON: ${campaign.waypointTarget.name.slice(0, 34)}`, sideX + 14, mapY + mapH - 12, '#f2b45a', 10.5);

      // Embedded Bottom Expedition Protocol Banner (visible directly inside 3-sector-chart.jpg!)
      const barY = mapY + mapH + 10, barW = w - 38, barH = 34;
      ctx.fillStyle = 'rgba(8, 22, 36, 0.90)';
      ctx.strokeStyle = 'rgba(111, 216, 230, 0.46)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(mapX, barY, barW, barH, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f2b45a';
      ctx.fillRect(mapX, barY, 5, barH);
      drawLabel('EXPEDITION PROTOCOL:', mapX + 14, barY + 21, '#f2b45a', 11.5);
      drawLabel('[SPACE/R] Pulse-Scan & Laser Drones  →  Repair Relay to Ignite Stargate [F]  →  Ride Slingshot Wells (2.5× Cap)  →  [F] Dock at Ark: 3 Vessels [1/2/3] & Unlock Vault', mapX + 162, barY + 21, '#e8eef5', 11, false);
    },
  };
}
