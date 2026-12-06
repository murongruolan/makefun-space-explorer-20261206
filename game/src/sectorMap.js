// Interactive [M] 3-Sector Stargate Network & Orbital Gravity-Slingshot Trajectory Nav-Chart.

import { PLAYABLE_SHIPS, SHIP_UPGRADES, STAR_SECTORS } from './config.js';
import { generateStarSectorLayout } from './sectorGen.js';
import { TOTAL_DISCOVERY_SITES } from './discoveries.js';

export function createTacticalStarChartController(canvasEl, modalEl, hudOverlayEl, seed = 20261206) {
  let open = false, inspectedSector = 0, clickTargets = [], latestCampaign = null;
  const ctx = canvasEl ? canvasEl.getContext('2d') : null;

  canvasEl?.addEventListener('click', (ev) => {
    if (!open || !latestCampaign) return;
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
    setInspectedSector(idx) { inspectedSector = idx; },
    toggle(forceState, currentSector = 0) {
      open = typeof forceState === 'boolean' ? forceState : !open;
      if (open) inspectedSector = currentSector;
      modalEl?.classList.toggle('hidden', !open);
      hudOverlayEl?.classList.toggle('hidden', open);
      return open;
    },
    renderTacticalStarChart(campaign, flight, sectorRuntime) {
      if (!open || !ctx || !canvasEl) return;
      latestCampaign = campaign; clickTargets = [];
      const w = canvasEl.width, h = canvasEl.height;
      ctx.fillStyle = '#030a18'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(72, 194, 246, 0.11)'; ctx.lineWidth = 1;
      for (let x = 48; x < w; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 48; y < h; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

      const drawLabel = (str, x, y, col = '#ffffff', size = 12, bold = true) => {
        ctx.fillStyle = col;
        ctx.font = `${bold ? 'bold ' : ''}${size}px "Segoe UI", sans-serif`;
        ctx.fillText(str, x, y);
      };

      // 1. Top Stargate Network Overview Band (All 3 Linked Sectors)
      const tabCenters = [195, 455, 715], tabY = 58;
      ctx.strokeStyle = 'rgba(88, 238, 255, 0.75)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 5]);
      ctx.beginPath(); ctx.moveTo(tabCenters[0], tabY); ctx.lineTo(tabCenters[2], tabY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'center';

      for (let i = 0; i < STAR_SECTORS.length; i++) {
        const s = STAR_SECTORS[i], cx = tabCenters[i], isInspected = inspectedSector === i, isHere = campaign.currentSector === i;
        ctx.fillStyle = isInspected ? 'rgba(22, 86, 138, 0.88)' : 'rgba(9, 24, 48, 0.9)';
        ctx.strokeStyle = isInspected ? '#7cf7ff' : isHere ? '#ffd56b' : 'rgba(82, 178, 232, 0.5)';
        ctx.lineWidth = isInspected ? 2.5 : 1.5;
        ctx.beginPath(); ctx.roundRect(cx - 116, tabY - 34, 232, 68, 8); ctx.fill(); ctx.stroke();
        drawLabel(`SECTOR ${i + 1} · ${s.shortName}`, cx, tabY - 8, '#ffffff', 13);
        drawLabel(`${s.dataMultiplier.toFixed(1)}× DATA${isHere ? ' · VESSEL PRESENT' : ' · STARGATE LINK'}`, cx, tabY + 15, isHere ? '#7efaff' : '#ffd56b', 12);
        clickTargets.push({ kind: 'sector_tab', sectorIndex: i, x: cx, y: tabY, r: 95 });
      }

      // 2. Main Orbital Gravity-Slingshot Map Frame
      const mapX = 24, mapY = 110, mapW = 812, mapH = 518, originX = mapX + mapW * 0.5, originY = mapY + mapH * 0.62, worldScale = 0.42;
      ctx.fillStyle = 'rgba(6, 17, 36, 0.86)';
      ctx.strokeStyle = 'rgba(84, 208, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 10); ctx.fill(); ctx.stroke();

      const viewLayout = inspectedSector === campaign.currentSector ? sectorRuntime.layout : generateStarSectorLayout(inspectedSector, seed, campaign);
      const toMap = (wx, wz) => [Math.max(mapX + 26, Math.min(mapX + mapW - 26, originX + wx * worldScale)), Math.max(mapY + 26, Math.min(mapY + mapH - 26, originY + wz * worldScale))];

      ctx.save();
      ctx.beginPath(); ctx.rect(mapX + 2, mapY + 2, mapW - 4, mapH - 4); ctx.clip();

      for (const hObj of viewLayout.hazards) {
        const [hx, hy] = toMap(hObj.position[0], hObj.position[2]);
        ctx.fillStyle = hObj.kind === 'ion_storm' ? 'rgba(182, 64, 255, 0.16)' : 'rgba(255, 112, 36, 0.16)';
        ctx.strokeStyle = hObj.kind === 'ion_storm' ? 'rgba(208, 108, 255, 0.62)' : 'rgba(255, 138, 52, 0.62)';
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.arc(hx, hy, hObj.radius * worldScale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
      }

      for (const p of viewLayout.planets) {
        const [px, py] = toMap(p.position[0], p.position[2]);
        const pr = Math.max(14, p.radius * worldScale * 0.55);
        const sr = (p.slingshotRadius || p.radius * 1.8) * worldScale * 0.68;
        ctx.strokeStyle = p.kind === 'singularity' ? 'rgba(255, 182, 72, 0.72)' : 'rgba(84, 238, 255, 0.62)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([7, 5]);
        ctx.beginPath(); ctx.arc(px, py, sr, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = p.baseColor || '#2b95c8';
        ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#d8f8ff'; ctx.lineWidth = 1.5; ctx.stroke();
        drawLabel(p.name, px, py + pr + 15, '#e9f8ff', 12);
        drawLabel('SLINGSHOT BOOST WELL', px, py + pr + 28, '#7ef6ff', 10.5);
        clickTargets.push({ kind: 'waypoint', name: p.name, worldPos: p.position, x: px, y: py, r: sr });
      }

      for (const res of viewLayout.resourceNodes) {
        const [rx, ry] = toMap(res.position[0], res.position[2]);
        ctx.fillStyle = res.kind === 'plume' ? '#4ef8ff' : '#ea78ff';
        ctx.beginPath(); ctx.arc(rx, ry, 5, 0, Math.PI * 2); ctx.fill();
      }

      for (const m of viewLayout.megastructures) {
        const [mx, my] = toMap(m.position[0], m.position[2]);
        ctx.strokeStyle = '#ffd56b'; ctx.lineWidth = 2.2; ctx.strokeRect(mx - 8, my - 8, 16, 16);
        drawLabel(m.discovered ? m.name : `ANOMALY · ${m.name}`, mx, my - 13, '#ffe28a', 11.5);
        clickTargets.push({ kind: 'waypoint', name: m.name, worldPos: m.position, x: mx, y: my, r: 22 });
      }

      for (const sat of viewLayout.satellites) {
        const [sx, sy] = toMap(sat.position[0], sat.position[2]);
        ctx.fillStyle = sat.repaired ? '#46ffc2' : '#ff5858';
        ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
        drawLabel(`${sat.name} [${sat.repaired ? 'ONLINE' : 'OFFLINE'}]`, sx, sy - 10, '#d8f2ff', 11);
        clickTargets.push({ kind: 'waypoint', name: sat.name, worldPos: sat.position, x: sx, y: sy, r: 18 });
      }

      if (viewLayout.station) {
        const [bx, by] = toMap(viewLayout.station.position[0], viewLayout.station.position[2]);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(bx - 7, by - 7, 14, 14);
        ctx.strokeStyle = '#5ef6ff'; ctx.lineWidth = 2; ctx.strokeRect(bx - 11, by - 11, 22, 22);
        drawLabel('THE MERIDIAN ARK [HOME HUB]', bx, by + 24, '#92f8ff', 12);
        clickTargets.push({ kind: 'waypoint', name: viewLayout.station.name, worldPos: viewLayout.station.position, x: bx, y: by, r: 24 });
      }

      for (const gate of viewLayout.stargates) {
        const [gx, gy] = toMap(gate.position[0], gate.position[2]);
        ctx.strokeStyle = gate.active ? '#64faff' : '#ff9c38';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(gx, gy, 11, 0, Math.PI * 2); ctx.stroke();
        drawLabel(gate.name, gx, gy - 16, gate.active ? '#92fcff' : '#ffc478', 12);
        clickTargets.push({ kind: 'waypoint', name: gate.name, worldPos: gate.position, x: gx, y: gy, r: 24 });
      }

      if (inspectedSector === campaign.currentSector) {
        const [vx, vy] = toMap(flight.position.x, flight.position.z);
        const fuelRangePx = (campaign.fuel / Math.max(0.5, campaign.shipSpec.fuelBurnRate)) * 42 * worldScale;
        ctx.strokeStyle = 'rgba(74, 255, 196, 0.5)';
        ctx.fillStyle = 'rgba(42, 212, 168, 0.07)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.arc(vx, vy, Math.min(340, fuelRangePx), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);

        if (campaign.waypointTarget && campaign.waypointTarget.sectorIndex === inspectedSector) {
          const [wx, wy] = toMap(campaign.waypointTarget.position[0], campaign.waypointTarget.position[2]);
          ctx.strokeStyle = '#ffd56b'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(wx, wy); ctx.stroke();
        }
        ctx.save();
        ctx.translate(vx, vy); ctx.rotate(-flight.yaw);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
        ctx.restore();
        drawLabel(`${campaign.shipSpec.name} · FUEL RANGE`, vx, vy + 22, '#74ffd2', 11.5);
      }
      ctx.restore();

      // 3. Right Fleet & Expedition Telemetry Column
      const sideX = 854, sideW = w - sideX - 22;
      ctx.fillStyle = 'rgba(7, 20, 42, 0.92)';
      ctx.strokeStyle = 'rgba(86, 208, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(sideX, mapY, sideW, mapH, 10); ctx.fill(); ctx.stroke();

      ctx.textAlign = 'left';
      drawLabel('FLEET HANGAR ROSTER (ARK DOCK)', sideX + 16, mapY + 28, '#7ef4ff', 13);
      let curY = mapY + 44;
      Object.values(PLAYABLE_SHIPS).forEach((sp) => {
        const active = sp.id === campaign.shipId;
        ctx.fillStyle = active ? 'rgba(24, 88, 140, 0.85)' : 'rgba(12, 30, 56, 0.78)';
        ctx.strokeStyle = active ? '#7af8ff' : 'rgba(84, 168, 220, 0.35)';
        ctx.beginPath(); ctx.roundRect(sideX + 14, curY, sideW - 28, 72, 7); ctx.fill(); ctx.stroke();
        drawLabel(`[${sp.keyHint}] ${sp.name}${active ? ' ★' : ''}`, sideX + 24, curY + 21, '#ffffff', 12.5);
        drawLabel(`${sp.role} · ${sp.maxDrones} DRONES · ${sp.maxSpeed} m/s`, sideX + 24, curY + 39, '#ffd56b', 11);
        drawLabel(sp.perkText.slice(0, 44) + '…', sideX + 24, curY + 57, '#b9e2ff', 11, false);
        curY += 82;
      });

      curY += 10;
      ctx.fillStyle = '#7ef4ff';
      ctx.font = 'bold 13px "Segoe UI", sans-serif';
      ctx.fillText(`EXPEDITION STATUS · ${campaign.discoveredSiteIds.size}/${TOTAL_DISCOVERY_SITES} SITES`, sideX + 16, curY);

      curY += 22;
      ctx.fillStyle = '#ffd56b';
      ctx.font = 'bold 13px "Segoe UI", sans-serif';
      ctx.fillText(
        `SURVEY ARCHIVE: ${campaign.surveyDataTB.toLocaleString('en-US')} TB · CYCLE ${campaign.cycle.toFixed(1)}`,
        sideX + 16,
        curY
      );

      curY += 22;
      SHIP_UPGRADES.forEach((u) => {
        const has = campaign.upgrades.has(u.id);
        ctx.fillStyle = has ? '#5effc8' : '#8cb4d6';
        ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
        ctx.fillText(`${has ? '✔' : '○'} ${u.name} (${u.costTB} TB)`, sideX + 18, curY);
        curY += 21;
      });

      if (campaign.waypointTarget) {
        ctx.fillStyle = '#ffe082';
        ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
        ctx.fillText(`NAV BEACON: ${campaign.waypointTarget.name.slice(0, 32)}`, sideX + 16, mapY + mapH - 16);
      }
    },
  };
}
