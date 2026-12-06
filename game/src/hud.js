// High-contrast Expedition HUD, Live Orbital Gravity Radar & Meridian Ark Hangar / Ship-Switch UI.

import * as THREE from 'three';
import { GAME_CONFIG, PLAYABLE_SHIPS, SHIP_UPGRADES } from './config.js';
import { TOTAL_DISCOVERY_SITES } from './discoveries.js';

const tmpHudProj = new THREE.Vector3();

export function createExpeditionHudController(callbacks) {
  const $ = (id) => document.getElementById(id);
  const elShipName = $('hud-ship-name'), elShipRole = $('hud-ship-role'), elFuelText = $('hud-fuel-text'), elFuelFill = $('hud-fuel-fill');
  const elHullText = $('hud-hull-text'), elHullFill = $('hud-hull-fill'), elDataValue = $('hud-data-value'), elCycleValue = $('hud-cycle-value');
  const elPillDrones = $('pill-drones'), elPillDrift = $('pill-drift'), elPillSlingshot = $('pill-slingshot');
  const elSectorName = $('hud-sector-name'), elSectorMult = $('hud-sector-mult'), elWaypoint = $('hud-waypoint-info');
  const radarCanvas = $('radar-canvas'), radarCtx = radarCanvas ? radarCanvas.getContext('2d') : null;
  const elLogCount = $('hud-log-count'), elLogList = $('discovery-list'), elContextPrompt = $('context-prompt');
  const elSpeedValue = $('hud-speed-value'), elThrottleLabel = $('hud-throttle-label'), elTargetReadout = $('hud-target-readout');
  const elPhaseLabel = $('hud-phase-label'), elPhasePct = $('hud-phase-pct'), elPhaseFill = $('hud-phase-fill'), elPhaseCluster = elPhaseFill?.closest('.phase-cluster');
  const elStationModal = $('station-modal'), elStationBalance = $('station-data-balance'), elShipCards = $('ship-cards-list');
  const elUpgradeCards = $('upgrade-cards-list'), btnUndock = $('btn-undock'), elOverlay = $('hud-overlay');
  const elBriefingModal = $('briefing-modal'), btnCloseBriefing = $('btn-close-briefing');

  const reticleEls = [];
  if (elOverlay) {
    for (let i = 0; i < 4; i++) { const r = document.createElement('div'); r.className = 'scan-reticle hidden'; elOverlay.appendChild(r); reticleEls.push(r); }
  }
  let dockedOpen = false, briefingOpen = false, lastLogFingerprint = '';
  btnUndock?.addEventListener('click', () => callbacks.onCloseStation?.());
  btnCloseBriefing?.addEventListener('click', () => callbacks.onCloseBriefing?.());

  function rebuildStationCards(campaign) {
    if (!elShipCards || !elUpgradeCards) return;
    elStationBalance.textContent = `AVAILABLE DATA: ${campaign.surveyDataTB.toLocaleString('en-US')} TB`;
    elShipCards.innerHTML = ''; elUpgradeCards.innerHTML = '';
    Object.values(PLAYABLE_SHIPS).forEach((spec) => {
      const cur = campaign.shipId === spec.id, card = document.createElement('div');
      card.className = `hangar-card${cur ? ' active' : ''}`;
      card.innerHTML = `<div><h4>[${spec.keyHint}] ${spec.name} · ${spec.role}</h4><p>${spec.perkText}</p></div><button class="btn-small" ${cur ? 'disabled' : ''}>${cur ? 'ACTIVE' : 'BOARD'}</button>`;
      card.addEventListener('click', () => { if (!cur) callbacks.onSelectShip?.(spec.id); });
      elShipCards.appendChild(card);
    });
    SHIP_UPGRADES.forEach((upg) => {
      const owned = campaign.upgrades.has(upg.id), ok = campaign.surveyDataTB >= upg.costTB, card = document.createElement('div');
      card.className = `hangar-card${owned ? ' active' : ''}`;
      card.innerHTML = `<div><h4>${upg.name} (${upg.costTB} TB)</h4><p>${upg.summary}</p></div><button class="btn-small" ${owned || !ok ? 'disabled' : ''}>${owned ? 'INSTALLED' : 'INSTALL'}</button>`;
      card.addEventListener('click', () => { if (!owned && ok) callbacks.onBuyUpgrade?.(upg.id); });
      elUpgradeCards.appendChild(card);
    });
  }

  function renderMiniGravityRadar(flight, sectorRuntime) {
    if (!radarCtx || !radarCanvas) return;
    const w = radarCanvas.width, h = radarCanvas.height, cx = w * 0.5, cy = h * 0.5;
    radarCtx.clearRect(0, 0, w, h);
    radarCtx.strokeStyle = 'rgba(180, 210, 235, 0.16)'; radarCtx.lineWidth = 1;
    for (const rFrac of [0.36, 0.7, 0.96]) { radarCtx.beginPath(); radarCtx.arc(cx, cy, cx * rFrac, 0, Math.PI * 2); radarCtx.stroke(); }
    radarCtx.strokeStyle = 'rgba(111, 216, 230, 0.28)';
    radarCtx.beginPath(); radarCtx.moveTo(cx - 20, cy - 30); radarCtx.lineTo(cx, cy); radarCtx.lineTo(cx + 20, cy - 30); radarCtx.stroke();
    const cosY = Math.cos(flight.yaw), sinY = Math.sin(flight.yaw), scale = (cx - 8) / 960;
    const projectBlip = (wx, wz) => {
      const dx = wx - flight.position.x, dz = wz - flight.position.z, px = cx + (dx * cosY - dz * sinY) * scale, py = cy + (dx * sinY + dz * cosY) * scale, d = Math.hypot(px - cx, py - cy);
      return d > cx - 6 ? [cx + ((px - cx) * (cx - 6)) / d, cy + ((py - cy) * (cx - 6)) / d] : [px, py];
    };
    const drawDot = (wx, wz, rad, fill, stroke = false) => {
      const [bx, by] = projectBlip(wx, wz);
      radarCtx.beginPath(); radarCtx.arc(bx, by, rad, 0, Math.PI * 2);
      if (stroke) { radarCtx.strokeStyle = fill; radarCtx.lineWidth = 1.5; radarCtx.stroke(); } else { radarCtx.fillStyle = fill; radarCtx.fill(); }
    };
    for (const p of sectorRuntime.planets) drawDot(p.data.position[0], p.data.position[2], 4.2, p.data.kind === 'singularity' ? '#f2b45a' : '#6fd8e6');
    if (sectorRuntime.station) { const [sx, sy] = projectBlip(sectorRuntime.station.data.position[0], sectorRuntime.station.data.position[2]); radarCtx.fillStyle = '#e8eef5'; radarCtx.fillRect(sx - 3, sy - 3, 6, 6); }
    for (const sat of sectorRuntime.satellites) drawDot(sat.data.position[0], sat.data.position[2], 2.8, sat.data.repaired ? '#6fd8e6' : '#f2b45a');
    for (const gate of sectorRuntime.stargates) drawDot(gate.data.position[0], gate.data.position[2], 4.8, gate.data.active ? '#6fd8e6' : '#f2b45a', true);
    radarCtx.fillStyle = '#e8eef5'; radarCtx.beginPath(); radarCtx.moveTo(cx, cy - 4); radarCtx.lineTo(cx + 3, cy + 3.5); radarCtx.lineTo(cx - 3, cy + 3.5); radarCtx.closePath(); radarCtx.fill();
  }

  const cornerPanels = [$('hud-vessel-panel'), $('hud-radar-panel'), $('hud-log-panel')];
  const elFlightReadout = document.querySelector('#hud-flight-bar .flight-readout');
  const elControlsStrip = document.querySelector('#hud-flight-bar .controls-strip');
  let inCockpitView = false;

  return {
    get isStationOpen() { return dockedOpen; },
    get isBriefingOpen() { return briefingOpen; },
    setBriefingOpen(open) {
      briefingOpen = typeof open === 'boolean' ? open : !briefingOpen;
      elBriefingModal?.classList.toggle('hidden', !briefingOpen);
      return briefingOpen;
    },
    setCockpitMode(inCockpit) {
      inCockpitView = Boolean(inCockpit);
      cornerPanels.forEach((p) => p?.classList.toggle('hidden', inCockpitView));
      elFlightReadout?.classList.toggle('hidden', inCockpitView);
      elControlsStrip?.classList.toggle('hidden', inCockpitView);
    },
    setStationModalOpen(open, campaign) { dockedOpen = open; elStationModal?.classList.toggle('hidden', !open); if (open && campaign) rebuildStationCards(campaign); },
    refreshStationCards: rebuildStationCards,
    updateExpeditionHud(campaign, flight, sectorRuntime, droneBay, contextText, nearestTargetText) {
      const spec = campaign.shipSpec, fuelPct = Math.round((campaign.fuel / spec.maxFuel) * 100), hullPct = Math.round((campaign.hull / spec.maxHull) * 100);
      elShipName.textContent = spec.name; elShipRole.textContent = spec.role;
      elFuelText.textContent = `${fuelPct}% · ${flight.fuelNetRate >= 0 ? '+' : ''}${flight.fuelNetRate.toFixed(1)}/s`;
      elFuelFill.style.width = `${Math.max(0, Math.min(100, fuelPct))}%`;
      elFuelFill.classList.toggle('low', fuelPct < 25);
      elHullText.textContent = flight.inHazardName ? `${hullPct}% · THERMAL ALERT` : `${hullPct}% · NOMINAL`;
      elHullFill.style.width = `${Math.max(0, Math.min(100, hullPct))}%`;

      elDataValue.textContent = `${campaign.surveyDataTB.toLocaleString('en-US')} TB`;
      elCycleValue.textContent = `CYCLE ${campaign.cycle.toFixed(1)}`;
      elPillDrones.textContent = droneBay.isDeployed ? `DRONES ACTIVE ×${droneBay.activeCount}` : 'DRONES STANDBY [R]';
      elPillDrones.className = droneBay.isDeployed ? 'pill' : 'pill pill-dim';
      elPillDrift.textContent = flight.inertialDrift ? 'UNCOUPLED DRIFT [0 DAMP]' : 'NEWTONIAN INERTIA';
      elPillDrift.className = flight.inertialDrift ? 'pill pill-gold' : 'pill pill-dim';
      elPillSlingshot.className = flight.slingshotMultiplier > 1.06 ? 'pill pill-gold' : 'pill pill-hidden';
      if (flight.slingshotMultiplier > 1.06) elPillSlingshot.textContent = `SLINGSHOT ×${flight.slingshotMultiplier.toFixed(2)}`;

      const secMeta = sectorRuntime.layout.meta;
      elSectorName.textContent = secMeta.name;
      elSectorMult.textContent = `${secMeta.dataMultiplier.toFixed(1)}× SURVEY DATA`;

      const gate = sectorRuntime.stargates[sectorRuntime.stargates.length - 1];
      if (gate) {
        const gDist = Math.round(flight.position.distanceTo(gate.root.position));
        const rdy = sectorRuntime.satellites.some((s) => s.data.repaired) || campaign.surveyDataTB >= 120;
        elWaypoint.textContent = gate.data.active ? `${gate.data.name.split('→')[0].trim()} · ${gDist}m` : rdy ? `GATE READY [F] (${gDist}m)` : `GATE LOCKED · REPAIR RELAY (${gDist}m)`;
      }
      elSpeedValue.textContent = `${Math.round(flight.speed)}`;
      const phasePct = Math.max(0, Math.min(100, Math.round(flight.phaseCap ?? 100)));
      if (elPhasePct) elPhasePct.textContent = `${phasePct}%`;
      if (elPhaseFill) elPhaseFill.style.width = `${phasePct}%`;
      if (elPhaseLabel) {
        elPhaseLabel.textContent = flight.phaseOverdrive ? 'OVERDRIVE' : flight.phaseProximityCut > 0 ? 'SAFE CUT' : flight.phaseRechargeFast && phasePct < 100 ? 'PHASE ×2.5' : 'PHASE CAP';
      }
      elPhaseCluster?.classList.toggle('active', Boolean(flight.phaseOverdrive));
      elPhaseCluster?.classList.toggle('fast', Boolean(!flight.phaseOverdrive && flight.phaseRechargeFast && phasePct < 100));
      elThrottleLabel.textContent = flight.phaseOverdrive ? 'PHASE OVERDRIVE 3.4×' : flight.boosting ? 'THRUST BOOST' : `THR ${Math.round(Math.min(1, flight.throttle) * 100)}%`;
      elTargetReadout.textContent = nearestTargetText;
      elContextPrompt.textContent = contextText || '';
      elContextPrompt.classList.toggle('hidden', !contextText);

      const fp = `${campaign.discoveredSiteIds.size}:${campaign.discoveryLog[0]?.title || ''}:${campaign.discoveryLog.length}`;
      if (fp !== lastLogFingerprint && elLogList) {
        lastLogFingerprint = fp;
        elLogCount.textContent = `${campaign.discoveredSiteIds.size} / ${TOTAL_DISCOVERY_SITES} SITES`;
        elLogList.innerHTML = campaign.discoveryLog.slice(0, 4).map((e) => `<li class="discovery-item${e.major ? ' major' : ''}"><b>[C${e.cycle}] ${e.title}:</b> ${e.detail}</li>`).join('');
      }
      renderMiniGravityRadar(flight, sectorRuntime);
    },
    renderScanLockReticles(activeLocks, shipPos, camera) {
      for (let i = 0; i < reticleEls.length; i++) {
        const el = reticleEls[i], lock = activeLocks[i];
        if (!lock) { el.classList.add('hidden'); continue; }
        tmpHudProj.copy(lock.pos).project(camera);
        if (tmpHudProj.z > 1 || Math.abs(tmpHudProj.x) > 0.92 || Math.abs(tmpHudProj.y) > 0.86) { el.classList.add('hidden'); continue; }
        const sx = (tmpHudProj.x * 0.5 + 0.5) * window.innerWidth, sy = (-tmpHudProj.y * 0.5 + 0.5) * window.innerHeight;
        if (!inCockpitView && ((sx < 310 && sy < 230) || (sx > window.innerWidth - 335 && sy > window.innerHeight - 220))) { el.classList.add('hidden'); continue; }
        if (inCockpitView && (sy > window.innerHeight * 0.58 || sy < 72)) { el.classList.add('hidden'); continue; }
        el.classList.remove('hidden');
        el.style.left = `${sx.toFixed(0)}px`; el.style.top = `${sy.toFixed(0)}px`;
        el.innerHTML = `<span class="ret-box"></span><span class="ret-txt">${lock.label} · ${Math.round(shipPos.distanceTo(lock.pos))}m · <em>${lock.yieldTag}</em></span>`;
      }
    },
  };
}
