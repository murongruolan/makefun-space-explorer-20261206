// v3.0 Expedition HUD, Drone Telemetry Panel, 4-Tab Station Service Sidebar & Circular Ring 3D Drag-and-Drop Fitting UI.
import * as THREE from 'three';
import { ORE_TYPES, DRONE_TYPES, PLAYABLE_SHIPS, SHIP_UPGRADES } from './config.js';
import { TOTAL_DISCOVERY_SITES } from './discoveries.js';

export function createExpeditionHudController(callbacks) {
  const tmpHudProj = new THREE.Vector3();
  const $ = (id) => document.getElementById(id);
  const elShipName = $('hud-ship-name'), elShipRole = $('hud-ship-role');
  const elShieldText = $('hud-shield-text'), elShieldFill = $('hud-shield-fill');
  const elHullText = $('hud-hull-text'), elHullFill = $('hud-hull-fill');
  const elFuelText = $('hud-fuel-text'), elFuelFill = $('hud-fuel-fill');
  const elCrValue = $('hud-cr-value'), elDataValue = $('hud-data-value');
  const elCargoValue = $('hud-cargo-value'), elBwValue = $('hud-bw-value');
  const elPillFreeMode = $('pill-freemode');
  const elPillDrones = $('pill-drones'), elPillDrift = $('pill-drift'), elPillSlingshot = $('pill-slingshot');
  const elDroneCount = $('hud-drone-count'), elDroneTarget = $('hud-drone-target');
  const elCodexToast = $('hud-codex-toast'), elCodexCount = $('hud-codex-count'), elCodexBody = $('hud-codex-body');
  const elObservatoryBadge = $('observatory-badge');

  const elSectorName = $('hud-sector-name'), elSectorMult = $('hud-sector-mult'), elWaypoint = $('hud-waypoint-info');
  const radarCanvas = $('radar-canvas'), radarCtx = radarCanvas ? radarCanvas.getContext('2d') : null;
  const elLogCount = $('hud-log-count'), elLogList = $('discovery-list'), elContextPrompt = $('context-prompt');
  const elSpeedValue = $('hud-speed-value'), elThrottleLabel = $('hud-throttle-label'), elTargetReadout = $('hud-target-readout');
  const elPhaseLabel = $('hud-phase-label'), elPhasePct = $('hud-phase-pct'), elPhaseFill = $('hud-phase-fill');
  const elPhaseCluster = elPhaseFill?.closest('.phase-cluster');
  const elOverlay = $('hud-overlay');
  const elStakesBar = $('hud-stakes-bar'), elStakesRisk = $('stakes-risk-pill');
  const elStakesOptA = $('stakes-choice-a'), elStakesOptB = $('stakes-choice-b');
  const fmtWindow = (sec) => {
    const s = Math.max(0, Math.round(sec ?? 900));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  // Top banner, screen fade, cutscene skip & toast stack
  const elTopBanner = $('top-guidance-banner');
  const elScreenFade = $('screen-fade');
  const elSkipHint = $('cutscene-skip-hint');
  const elToastStack = $('toast-stack');
  const elDroneAimCursor = $('drone-aim-cursor');

  // Station Sidebar & 3-Column Circular Fitting UI
  const elStationModal = $('station-modal');
  const elStationSidebar = $('station-sidebar');
  const elStationTabBody = $('station-tab-body');
  const elStCrVal = $('st-cr-val'), elStTbVal = $('st-tb-val'), elStCargoVal = $('st-cargo-val');
  const elFittingOverlay = $('fitting-overlay');
  const elWarehouseList = $('fitting-warehouse-list'), elWarehouseCount = $('fit-warehouse-count');
  const elFittingRingDrop = $('fitting-ring-dropzone'), elFittingRingCanvas = $('fitting-ring-canvas');
  const elFitTopPill = $('fit-ring-top-pill'), elFitBotPill = $('fit-ring-bot-pill');
  const elFittingSlotNodes = $('fitting-slot-nodes'), elFittingStatsBody = $('fitting-stats-body');
  const ringCtx = elFittingRingCanvas ? elFittingRingCanvas.getContext('2d') : null;

  const elCockpitScanCard = $('cockpit-scan-card'), elCscanGain = $('cscan-gain');
  const elCscanTitle = $('cscan-title'), elCscanComp = $('cscan-comp'), elCscanClue = $('cscan-clue');
  const elCscanWave = $('cockpit-scan-wave'), cscanCtx = elCscanWave ? elCscanWave.getContext('2d') : null;

  const btnUndock = $('btn-undock'), btnUndockFit = $('btn-undock-fit');
  const btnStationFreeMode = $('btn-station-freemode');
  const btnSurfaceLaunch = $('btn-surface-launch');
  const elBriefingModal = $('briefing-modal'), btnCloseBriefing = $('btn-close-briefing');

  const reticleEls = [];
  if (elOverlay) {
    for (let i = 0; i < 4; i++) {
      const r = document.createElement('div');
      r.className = 'scan-reticle hidden';
      elOverlay.appendChild(r);
      reticleEls.push(r);
    }
  }

  let dockedOpen = false;
  let briefingOpen = false;
  let activeStationTab = 'hangar'; // 'hangar' | 'market' | 'fitting' | 'tech'
  let lastCampaignRef = null;
  let lastLogFingerprint = '';
  let dragPayload = null; // { source: 'warehouse'|'ring', uid }

  btnUndock?.addEventListener('click', () => callbacks.onCloseStation?.());
  btnUndockFit?.addEventListener('click', () => callbacks.onCloseStation?.());
  btnCloseBriefing?.addEventListener('click', () => callbacks.onCloseBriefing?.());
  btnStationFreeMode?.addEventListener('click', () => callbacks.onToggleFreeMode?.());
  btnSurfaceLaunch?.addEventListener('click', () => callbacks.onLaunchFromSurface?.());

  document.querySelectorAll('.st-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab') || 'hangar';
      switchStationTab(tab);
    });
  });

  // Drag-and-drop listeners on Center Tactical Ring (install from warehouse) & Left Warehouse (uninstall from ring)
  elFittingRingDrop?.addEventListener('dragover', (e) => { e.preventDefault(); });
  elFittingRingDrop?.addEventListener('drop', (e) => {
    e.preventDefault();
    if (dragPayload?.source === 'warehouse' && lastCampaignRef) {
      callbacks.onInstallDrone?.(dragPayload.uid);
      dragPayload = null;
    }
  });
  elWarehouseList?.addEventListener('dragover', (e) => { e.preventDefault(); });
  elWarehouseList?.addEventListener('drop', (e) => {
    e.preventDefault();
    if (dragPayload?.source === 'ring' && lastCampaignRef) {
      callbacks.onUninstallDrone?.(dragPayload.uid);
      dragPayload = null;
    }
  });

  function showToast(msg, durationMs = 2700) {
    if (!elToastStack || !msg) return;
    const item = document.createElement('div');
    item.className = 'toast-msg';
    item.textContent = msg;
    elToastStack.appendChild(item);
    while (elToastStack.children.length > 4) elToastStack.removeChild(elToastStack.firstChild);
    setTimeout(() => {
      item.style.opacity = '0';
      setTimeout(() => item.remove(), 260);
    }, durationMs);
  }

  function switchStationTab(tabName) {
    activeStationTab = tabName;
    document.querySelectorAll('.st-tab').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabName);
    });
    const isFit = tabName === 'fitting';
    elStationSidebar?.classList.toggle('hidden', isFit);
    elFittingOverlay?.classList.toggle('hidden', !isFit);
    callbacks.onFittingModeChange?.(isFit);
    if (lastCampaignRef) rebuildStationUI(lastCampaignRef);
  }

  function drawFittingTacticalRing(campaign) {
    if (!ringCtx || !elFittingRingCanvas) return;
    const w = elFittingRingCanvas.width, h = elFittingRingCanvas.height;
    const cx = w * 0.5, cy = h * 0.5;
    ringCtx.clearRect(0, 0, w, h);

    const spec = campaign.shipSpec;
    const bwUsed = campaign.usedBandwidth();
    const bwMax = spec.droneBandwidth || 50;
    const bwFrac = Math.min(1, bwUsed / Math.max(1, bwMax));
    const shdFrac = Math.min(1, (campaign.shield ?? spec.maxShield) / Math.max(1, spec.maxShield));

    // Outer technical ring & degree ticks
    ringCtx.strokeStyle = 'rgba(140, 195, 225, 0.24)';
    ringCtx.lineWidth = 1.5;
    ringCtx.beginPath(); ringCtx.arc(cx, cy, 152, 0, Math.PI * 2); ringCtx.stroke();
    ringCtx.beginPath(); ringCtx.arc(cx, cy, 126, 0, Math.PI * 2); ringCtx.stroke();

    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r0 = i % 4 === 0 ? 145 : 149;
      ringCtx.beginPath();
      ringCtx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ringCtx.lineTo(cx + Math.cos(a) * 153, cy + Math.sin(a) * 153);
      ringCtx.stroke();
    }

    // Left semicircle gauge: Drone Bandwidth Load (Cyan -> Amber)
    const startL = Math.PI * 0.62, span = Math.PI * 0.76;
    ringCtx.strokeStyle = 'rgba(20, 42, 60, 0.85)';
    ringCtx.lineWidth = 8;
    ringCtx.beginPath(); ringCtx.arc(cx, cy, 138, startL, startL + span); ringCtx.stroke();
    ringCtx.strokeStyle = bwFrac > 0.9 ? '#f2b45a' : '#5ce6d8';
    ringCtx.beginPath(); ringCtx.arc(cx, cy, 138, startL, startL + span * bwFrac); ringCtx.stroke();

    // Right semicircle gauge: Honeycomb Shield Capacity (Golden Yellow)
    const startR = -Math.PI * 0.38;
    ringCtx.strokeStyle = 'rgba(20, 42, 60, 0.85)';
    ringCtx.beginPath(); ringCtx.arc(cx, cy, 138, startR, startR + span); ringCtx.stroke();
    ringCtx.strokeStyle = '#ffd55e';
    ringCtx.beginPath(); ringCtx.arc(cx, cy, 138, startR, startR + span * shdFrac); ringCtx.stroke();

    if (elFitTopPill) elFitTopPill.textContent = `BANDWIDTH ${bwUsed} / ${bwMax} Mbit/s`;
    if (elFitBotPill) elFitBotPill.textContent = `${spec.name} · ${spec.maxDrones} SLOTS`;
  }

  function drawSpectrometerWaveform(phase = 0.0, palette = 'violet') {
    if (!cscanCtx || !elCscanWave) return;
    const w = elCscanWave.width, h = elCscanWave.height;
    cscanCtx.clearRect(0, 0, w, h);
    cscanCtx.strokeStyle = 'rgba(110, 210, 238, 0.14)';
    cscanCtx.lineWidth = 1;
    for (let x = 24; x < w; x += 32) { cscanCtx.beginPath(); cscanCtx.moveTo(x, 0); cscanCtx.lineTo(x, h); cscanCtx.stroke(); }
    for (let y = 11; y < h; y += 11) { cscanCtx.beginPath(); cscanCtx.moveTo(0, y); cscanCtx.lineTo(w, y); cscanCtx.stroke(); }

    const peaks = [
      [0.16, 0.72, 0.035, 'SiO₂'],
      [0.39, 0.90, 0.042, 'Pt-Ir'],
      [0.64, 0.66, 0.032, 'D₂'],
      [0.84, 0.85, 0.038, 'Φ-KEY'],
    ];
    const grad = cscanCtx.createLinearGradient(0, 0, w, 0);
    if (palette === 'violet') {
      grad.addColorStop(0.0, '#62f2ff');
      grad.addColorStop(0.45, '#d484ff');
      grad.addColorStop(1.0, '#ffd468');
    } else {
      grad.addColorStop(0.0, '#5ef0ff');
      grad.addColorStop(0.55, '#7af5c8');
      grad.addColorStop(1.0, '#ffd268');
    }

    cscanCtx.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const u = x / w;
      let amp = 0.08 + 0.05 * Math.sin(u * 38 + phase);
      for (const [pk, ph, pw] of peaks) {
        amp += ph * Math.exp(-Math.pow((u - pk) / pw, 2));
      }
      const py = h - 4 - Math.min(h - 9, amp * (h - 10));
      if (x === 0) cscanCtx.moveTo(x, py); else cscanCtx.lineTo(x, py);
    }
    cscanCtx.strokeStyle = grad;
    cscanCtx.lineWidth = 2.2;
    cscanCtx.stroke();

    cscanCtx.lineTo(w, h - 2); cscanCtx.lineTo(0, h - 2); cscanCtx.closePath();
    const fillG = cscanCtx.createLinearGradient(0, 4, 0, h);
    fillG.addColorStop(0, palette === 'violet' ? 'rgba(202, 126, 255, 0.34)' : 'rgba(98, 240, 255, 0.30)');
    fillG.addColorStop(1, 'rgba(8, 20, 34, 0.02)');
    cscanCtx.fillStyle = fillG;
    cscanCtx.fill();

    cscanCtx.font = '700 8.5px Consolas, "Segoe UI", monospace';
    cscanCtx.fillStyle = '#d8f2ff';
    cscanCtx.textAlign = 'center';
    for (const [pk, , , tag] of peaks) {
      cscanCtx.fillText(tag, pk * w, 10);
    }
  }

  function rebuildFittingView(campaign) {
    drawFittingTacticalRing(campaign);
    const spec = campaign.shipSpec;

    // 1. Left Warehouse Drone List
    if (elWarehouseCount) elWarehouseCount.textContent = `${campaign.hangarDrones.length} UNITS`;
    if (elWarehouseList) {
      elWarehouseList.innerHTML = '';
      if (campaign.hangarDrones.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'fit-stat-group';
        empty.innerHTML = `<p style="font-size:11px;color:#8fa3b8">No spare drones in station warehouse. Visit <b>[MARKET]</b> to requisition Mining, Combat, or Repair drones.</p>`;
        elWarehouseList.appendChild(empty);
      } else {
        campaign.hangarDrones.forEach((d) => {
          const meta = DRONE_TYPES[d.type] || DRONE_TYPES.combat;
          const card = document.createElement('div');
          card.className = 'drone-item-card';
          card.draggable = true;
          card.innerHTML = `<div><h5>${meta.name}</h5><p>BW ${meta.bandwidth} Mbit · HP ${Math.round(d.hp)}/${meta.maxHp}</p></div><button class="btn-small">EQUIP +</button>`;
          card.addEventListener('dragstart', () => { dragPayload = { source: 'warehouse', uid: d.uid }; });
          card.querySelector('button')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            callbacks.onInstallDrone?.(d.uid);
          });
          elWarehouseList.appendChild(card);
        });
      }
    }

    // 2. Center Orbital Ring Drone Slots
    if (elFittingSlotNodes) {
      elFittingSlotNodes.innerHTML = '';
      const maxSlots = spec.maxDrones || 3;
      for (let i = 0; i < maxSlots; i++) {
        const ang = -Math.PI / 2 + (i / maxSlots) * Math.PI * 2;
        const rx = 195 + Math.cos(ang) * 152;
        const ry = 195 + Math.sin(ang) * 152;
        const eq = campaign.equippedDrones[i];
        const node = document.createElement('div');
        node.className = `ring-slot${eq ? ' filled' : ''}`;
        node.style.left = `${rx.toFixed(1)}px`;
        node.style.top = `${ry.toFixed(1)}px`;
        if (eq) {
          const meta = DRONE_TYPES[eq.type] || DRONE_TYPES.combat;
          node.draggable = true;
          node.innerHTML = `<span class="s-tag">${meta.shortName}</span><span class="s-bw">${meta.bandwidth} Mb · UNFIT</span>`;
          node.addEventListener('dragstart', () => { dragPayload = { source: 'ring', uid: eq.uid }; });
          node.addEventListener('click', () => callbacks.onUninstallDrone?.(eq.uid));
        } else {
          node.innerHTML = `<span class="s-tag" style="color:#6c879c">EMPTY #${i + 1}</span><span class="s-bw" style="color:#5c7488">DRAG TO FIT</span>`;
        }
        elFittingSlotNodes.appendChild(node);
      }
    }

    // 3. Right Vessel Tactical Telemetry Column
    if (elFittingStatsBody) {
      const bwUsed = campaign.usedBandwidth();
      const cargoUsed = Math.round(campaign.cargoUsedTons());
      elFittingStatsBody.innerHTML = `
        <div class="fit-stat-group">
          <h4>OFFENSE</h4>
          <div class="fit-kv"><span>Primary Weapon</span><b>${spec.weaponLabel}</b></div>
          <div class="fit-kv"><span>LMB Mode</span><b>${spec.id === 'excavator' ? 'Twin Particle Mining Beams' : 'Direct-Aim Shipboard Guns'}</b></div>
        </div>
        <div class="fit-stat-group">
          <h4>DEFENSE MATRIX</h4>
          <div class="fit-kv"><span>Hex Honeycomb Shield</span><b class="accent-gold">${Math.round(spec.maxShield)} SHD</b></div>
          <div class="fit-kv"><span>Structural Hull Armor</span><b class="accent-cyan">${Math.round(spec.maxHull)} ARM</b></div>
          <div class="fit-kv"><span>Corona Thermal Rating</span><b>${spec.thermalShieldMult.toFixed(2)}×</b></div>
        </div>
        <div class="fit-stat-group">
          <h4>NAVIGATION &amp; HOLD</h4>
          <div class="fit-kv"><span>Cruise / [B] Overdrive</span><b>${spec.maxSpeed} / ${Math.round(spec.maxSpeed * 3.4)} m/s</b></div>
          <div class="fit-kv"><span>Main Thruster Output</span><b>${spec.thrust} kN</b></div>
          <div class="fit-kv"><span>Ore Cargo Hold</span><b>${cargoUsed} / ${spec.cargoCapacity} t</b></div>
        </div>
        <div class="fit-stat-group">
          <h4>DRONE BANDWIDTH</h4>
          <div class="fit-kv"><span>Bandwidth Load</span><b class="accent-cyan">${bwUsed} / ${spec.droneBandwidth} Mbit/s</b></div>
          <div class="fit-kv"><span>Active Hardpoints</span><b>${campaign.equippedDrones.length} / ${spec.maxDrones} SLOTS</b></div>
          <div class="fit-kv"><span>Command Link Range</span><b>450 m ([G] + LMB)</b></div>
        </div>
        <div class="fit-stat-group">
          <h4>STATION ACCOUNT</h4>
          <div class="fit-kv"><span>Station Credits</span><b class="accent-gold">${Math.round(campaign.creditsCR).toLocaleString('en-US')} CR</b></div>
          <div class="fit-kv"><span>Survey Telemetry</span><b class="accent-cyan">${campaign.surveyDataTB.toLocaleString('en-US')} TB</b></div>
        </div>
      `;
    }
  }

  function rebuildStationUI(campaign) {
    lastCampaignRef = campaign;
    const spec = campaign.shipSpec;
    if (elStCrVal) elStCrVal.textContent = `${Math.round(campaign.creditsCR).toLocaleString('en-US')} CR`;
    if (elStTbVal) elStTbVal.textContent = `${campaign.surveyDataTB.toLocaleString('en-US')} TB`;
    if (elStCargoVal) elStCargoVal.textContent = `HOLD ${Math.round(campaign.cargoUsedTons())}/${spec.cargoCapacity}t`;
    if (btnStationFreeMode) {
      const isFree = Boolean(campaign.freeExplorationMode);
      btnStationFreeMode.classList.toggle('free-active', isFree);
      btnStationFreeMode.textContent = isFree
        ? '★ FREE EXPLORE: ACTIVE (ALL SHIPS · AUTO-REGEN)'
        : 'MODE: CAMPAIGN ⇄ FREE EXPLORE';
    }

    if (activeStationTab === 'fitting') {
      rebuildFittingView(campaign);
      return;
    }
    if (!elStationTabBody) return;
    elStationTabBody.innerHTML = '';

    if (activeStationTab === 'hangar') {
      const title = document.createElement('div');
      title.className = 'station-section-label';
      title.textContent = 'ORBITAL FLEET BAY · SELECT VESSEL FOR HANGAR REVEAL';
      elStationTabBody.appendChild(title);

      Object.values(PLAYABLE_SHIPS).forEach((s) => {
        const owned = campaign.ownedShips.has(s.id) || s.priceCR === 0;
        const cur = campaign.shipId === s.id;
        const card = document.createElement('div');
        card.className = `hangar-card${cur ? ' active' : ''}${!owned ? ' locked-ship' : ''}`;
        const btnTxt = cur
          ? 'ACTIVE VESSEL'
          : owned
            ? (s.priceCR === 0 && !campaign.ownedShips.has(s.id) ? 'CLAIM FREE' : 'BOARD SHIP')
            : `UNLOCK · ${s.priceCR.toLocaleString('en-US')} CR`;
        card.innerHTML = `
          <div>
            <h4>${s.name} · ${s.role}</h4>
            <p>${s.perkText}</p>
            <p style="color:#6fd8e6;margin-top:2px">BW ${s.droneBandwidth} Mb (${s.maxDrones} Slots) · Hold ${s.cargoCapacity}t · Shield ${s.maxShield}</p>
          </div>
          <button class="btn-small${!owned ? ' gold' : ''}" ${cur ? 'disabled' : ''}>${btnTxt}</button>
        `;
        card.addEventListener('click', () => {
          if (cur) return;
          if (!owned) {
            switchStationTab('market');
            showToast(`${s.name} not yet unlocked — opened [MARKET] Shipyard`);
            return;
          }
          callbacks.onSelectShip?.(s.id);
        });
        elStationTabBody.appendChild(card);
      });
    } else if (activeStationTab === 'market') {
      // 1. Ore Exchange
      const oreHdr = document.createElement('div');
      oreHdr.className = 'station-section-label';
      oreHdr.textContent = 'ORE EXCHANGE · SELL MINED ORE FOR CREDITS (CR)';
      elStationTabBody.appendChild(oreHdr);

      const totalTons = campaign.cargoUsedTons();
      if (totalTons > 0.05) {
        const sellAllBtn = document.createElement('button');
        sellAllBtn.className = 'btn-primary';
        sellAllBtn.style.width = '100%';
        sellAllBtn.textContent = `SELL ALL CARGO ORE (${totalTons.toFixed(1)} t)`;
        sellAllBtn.addEventListener('click', () => callbacks.onSellOre?.('ALL'));
        elStationTabBody.appendChild(sellAllBtn);
      }

      Object.values(ORE_TYPES).forEach((ore) => {
        const have = campaign.cargoHold[ore.id] || 0;
        const row = document.createElement('div');
        row.className = 'hangar-card';
        row.innerHTML = `
          <div>
            <h4>${ore.name} (${ore.unitPrice} CR / t)</h4>
            <p>In Cargo Hold: <b>${have.toFixed(1)} t</b> · Value ${Math.round(have * ore.unitPrice)} CR</p>
          </div>
          <button class="btn-small gold" ${have <= 0.05 ? 'disabled' : ''}>SELL</button>
        `;
        row.querySelector('button')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (have > 0.05) callbacks.onSellOre?.(ore.id);
        });
        elStationTabBody.appendChild(row);
      });

      // 2. Shipyard Market
      const shipHdr = document.createElement('div');
      shipHdr.className = 'station-section-label';
      shipHdr.textContent = 'ORBITAL SHIPYARD · INCLUDES 0 CR MINING BARGE';
      elStationTabBody.appendChild(shipHdr);

      Object.values(PLAYABLE_SHIPS).forEach((s) => {
        const owned = campaign.ownedShips.has(s.id);
        const canAfford = campaign.creditsCR >= s.priceCR;
        const row = document.createElement('div');
        row.className = `hangar-card${owned ? ' active' : ''}`;
        const priceLabel = s.priceCR === 0 ? '0 CR · FREE' : `${s.priceCR.toLocaleString('en-US')} CR`;
        row.innerHTML = `
          <div>
            <h4>${s.name} (${priceLabel})</h4>
            <p>${s.perkText}</p>
          </div>
          <button class="btn-small${owned ? '' : ' gold'}" ${(!owned && !canAfford) || (owned && campaign.shipId === s.id) ? 'disabled' : ''}>
            ${owned ? (campaign.shipId === s.id ? 'ACTIVE' : 'BOARD') : (s.priceCR === 0 ? 'CLAIM FREE' : 'UNLOCK')}
          </button>
        `;
        row.querySelector('button')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (owned) callbacks.onSelectShip?.(s.id);
          else callbacks.onBuyShip?.(s.id);
        });
        elStationTabBody.appendChild(row);
      });

      // 3. Drone Depot
      const drnHdr = document.createElement('div');
      drnHdr.className = 'station-section-label';
      drnHdr.textContent = 'DRONE ARMORY · REQUISITION TO STATION WAREHOUSE';
      elStationTabBody.appendChild(drnHdr);

      Object.values(DRONE_TYPES).forEach((dt) => {
        const ok = campaign.creditsCR >= dt.priceCR;
        const row = document.createElement('div');
        row.className = 'hangar-card';
        row.innerHTML = `
          <div>
            <h4>${dt.name} (${dt.priceCR} CR · ${dt.bandwidth} Mbit)</h4>
            <p>${dt.summary}</p>
          </div>
          <button class="btn-small gold" ${!ok ? 'disabled' : ''}>BUY +1</button>
        `;
        row.querySelector('button')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (ok) callbacks.onBuyDrone?.(dt.id);
        });
        elStationTabBody.appendChild(row);
      });
    } else if (activeStationTab === 'tech') {
      const techHdr = document.createElement('div');
      techHdr.className = 'station-section-label';
      techHdr.textContent = 'PRECURSOR TECH MATRIX · UNLOCK WITH SURVEY DATA (TB)';
      elStationTabBody.appendChild(techHdr);

      SHIP_UPGRADES.forEach((upg) => {
        const owned = campaign.upgrades.has(upg.id);
        const ok = campaign.surveyDataTB >= upg.costTB;
        const card = document.createElement('div');
        card.className = `hangar-card${owned ? ' active' : ''}`;
        card.innerHTML = `
          <div>
            <h4>${upg.name} (${upg.costTB} TB)</h4>
            <p>${upg.summary}</p>
          </div>
          <button class="btn-small" ${owned || !ok ? 'disabled' : ''}>${owned ? 'INSTALLED' : 'RESEARCH'}</button>
        `;
        card.addEventListener('click', () => {
          if (!owned && ok) callbacks.onBuyUpgrade?.(upg.id);
        });
        elStationTabBody.appendChild(card);
      });
    } else if (activeStationTab === 'codex') {
      const codexHdr = document.createElement('div');
      codexHdr.className = 'station-section-label';
      const codexEntries = campaign.celestialCodex ? [...campaign.celestialCodex.values()] : [];
      codexHdr.textContent = `CELESTIAL SURVEY CODEX (${codexEntries.length} CATALOGED)`;
      elStationTabBody.appendChild(codexHdr);

      const jumpBtn = document.createElement('button');
      jumpBtn.className = 'btn-primary';
      jumpBtn.style.width = '100%';
      jumpBtn.textContent = '★ UNDOCK & JUMP TO UNCHARTED FRONTIER (SECTOR IV+)';
      jumpBtn.addEventListener('click', () => callbacks.onJumpUnchartedFromStation?.());
      elStationTabBody.appendChild(jumpBtn);

      if (codexEntries.length === 0) {
        const tip = document.createElement('div');
        tip.className = 'fit-stat-group';
        tip.innerHTML = `<p style="font-size:11px;color:#9ab2c6">Approach any planet, Cassini ring, rich ore belt, or Precursor megastructure and press <b>[F]</b> to log its spectral class, temperature, and composition.</p>`;
        elStationTabBody.appendChild(tip);
      } else {
        codexEntries.slice().reverse().forEach((ce) => {
          const item = document.createElement('div');
          item.className = 'fit-stat-group';
          item.innerHTML = `
            <h4>[${ce.sectorTag}] ${ce.name}</h4>
            <div class="fit-kv"><span>Spectral Class</span><b>${ce.spectralClass}</b></div>
            <div class="fit-kv"><span>Temperature</span><b class="accent-gold">${ce.temperature}</b></div>
            <div class="fit-kv"><span>Composition</span><b>${ce.composition}</b></div>
            <p style="font-size:10.5px;color:#8fa8bc;margin-top:3px">${ce.fieldSummary}</p>
          `;
          elStationTabBody.appendChild(item);
        });
      }
    }
  }

  function renderMiniGravityRadar(flight, sectorRuntime, combatSystem = null) {
    if (!radarCtx || !radarCanvas) return;
    const w = radarCanvas.width, h = radarCanvas.height, cx = w * 0.5, cy = h * 0.5;
    radarCtx.clearRect(0, 0, w, h);
    radarCtx.strokeStyle = 'rgba(180, 210, 235, 0.16)'; radarCtx.lineWidth = 1;
    for (const rFrac of [0.36, 0.7, 0.96]) { radarCtx.beginPath(); radarCtx.arc(cx, cy, cx * rFrac, 0, Math.PI * 2); radarCtx.stroke(); }
    radarCtx.strokeStyle = 'rgba(111, 216, 230, 0.28)';
    radarCtx.beginPath(); radarCtx.moveTo(cx - 20, cy - 30); radarCtx.lineTo(cx, cy); radarCtx.lineTo(cx + 20, cy - 30); radarCtx.stroke();

    const cosY = Math.cos(flight.yaw), sinY = Math.sin(flight.yaw), scale = (cx - 8) / 960;
    const projectBlip = (wx, wz) => {
      const dx = wx - flight.position.x, dz = wz - flight.position.z;
      const px = cx + (dx * cosY - dz * sinY) * scale, py = cy + (dx * sinY + dz * cosY) * scale;
      const d = Math.hypot(px - cx, py - cy);
      return d > cx - 6 ? [cx + ((px - cx) * (cx - 6)) / d, cy + ((py - cy) * (cx - 6)) / d] : [px, py];
    };
    const drawDot = (wx, wz, rad, fill, stroke = false) => {
      const [bx, by] = projectBlip(wx, wz);
      radarCtx.beginPath(); radarCtx.arc(bx, by, rad, 0, Math.PI * 2);
      if (stroke) { radarCtx.strokeStyle = fill; radarCtx.lineWidth = 1.5; radarCtx.stroke(); }
      else { radarCtx.fillStyle = fill; radarCtx.fill(); }
    };
    for (const p of sectorRuntime.planets) drawDot(p.data.position[0], p.data.position[2], 4.2, p.data.kind === 'singularity' ? '#f2b45a' : '#6fd8e6');
    for (const belt of (sectorRuntime.asteroidBelts || [])) drawDot(belt.data.position[0], belt.data.position[2], 3.4, '#7af5c8');
    if (sectorRuntime.station) {
      const [sx, sy] = projectBlip(sectorRuntime.station.data.position[0], sectorRuntime.station.data.position[2]);
      radarCtx.fillStyle = '#e8eef5'; radarCtx.fillRect(sx - 3, sy - 3, 6, 6);
    }
    for (const sat of sectorRuntime.satellites) drawDot(sat.data.position[0], sat.data.position[2], 2.8, sat.data.repaired ? '#6fd8e6' : '#f2b45a');
    for (const gate of sectorRuntime.stargates) drawDot(gate.data.position[0], gate.data.position[2], 4.8, gate.data.active ? '#6fd8e6' : '#f2b45a', true);
    if (combatSystem?.getEnemies) {
      for (const e of combatSystem.getEnemies()) {
        if (!e.dead) drawDot(e.root.position.x, e.root.position.z, 2.8, '#ff4d5e');
      }
    }
    radarCtx.fillStyle = '#e8eef5';
    radarCtx.beginPath(); radarCtx.moveTo(cx, cy - 4); radarCtx.lineTo(cx + 3, cy + 3.5); radarCtx.lineTo(cx - 3, cy + 3.5); radarCtx.closePath(); radarCtx.fill();
  }

  const cornerPanels = [$('hud-vessel-panel'), $('hud-drone-panel'), $('hud-radar-panel'), $('hud-log-panel')];
  const elFlightReadout = document.querySelector('#hud-flight-bar .flight-readout');
  const elControlsStrip = document.querySelector('#hud-flight-bar .controls-strip');
  let inCockpitView = false;
  let inObservatoryMode = false;
  let obsBadgeTimer = null;
  let lastCodexCount = -1;
  let cockpitScanPinned = false;
  let cockpitScanLastKey = '';

  function setCockpitScanAnswer({ title, gain, comp, clue, palette = 'violet', phase = 0.6, pin = false }) {
    if (elCscanTitle && title) elCscanTitle.textContent = title;
    if (elCscanGain && gain) elCscanGain.textContent = gain;
    if (elCscanComp && comp) elCscanComp.textContent = comp;
    if (elCscanClue && clue) elCscanClue.textContent = clue;
    drawSpectrometerWaveform(phase, palette);
    cockpitScanPinned = Boolean(pin);
    elCockpitScanCard?.classList.toggle('hidden', !inCockpitView);
  }

  return {
    get isStationOpen() { return dockedOpen; },
    get isBriefingOpen() { return briefingOpen; },
    get activeStationTab() { return activeStationTab; },
    showToast,
    switchStationTab,
    setCockpitScanAnswer,
    setObservatoryMode(flag) {
      inObservatoryMode = Boolean(flag);
      elOverlay?.classList.toggle('hidden', dockedOpen || inObservatoryMode);
      if (elObservatoryBadge) {
        if (obsBadgeTimer) clearTimeout(obsBadgeTimer);
        if (inObservatoryMode) {
          elObservatoryBadge.classList.remove('hidden');
          elObservatoryBadge.style.opacity = '1';
          obsBadgeTimer = setTimeout(() => { elObservatoryBadge.style.opacity = '0'; }, 2100);
        } else {
          elObservatoryBadge.classList.add('hidden');
        }
      }
    },
    setTopBanner(text) {
      if (!elTopBanner) return;
      elTopBanner.textContent = text || '';
      elTopBanner.classList.toggle('hidden', !text);
    },
    setScreenFade(alpha) {
      if (!elScreenFade) return;
      elScreenFade.style.opacity = `${Math.max(0, Math.min(1, alpha)).toFixed(3)}`;
    },
    setCutsceneSkipVisible(vis) {
      elSkipHint?.classList.toggle('hidden', !vis);
    },
    setDroneAimCursor(vis, x, y) {
      if (!elDroneAimCursor) return;
      elDroneAimCursor.classList.toggle('hidden', !vis);
      if (vis && x !== undefined && y !== undefined) {
        elDroneAimCursor.style.left = `${x}px`;
        elDroneAimCursor.style.top = `${y}px`;
      }
    },
    setBriefingOpen(open) {
      briefingOpen = typeof open === 'boolean' ? open : !briefingOpen;
      elBriefingModal?.classList.toggle('hidden', !briefingOpen);
      return briefingOpen;
    },
    setCockpitMode(inCockpit) {
      inCockpitView = Boolean(inCockpit);
      elStakesBar?.classList.toggle('hidden', inCockpitView);
      cornerPanels.forEach((p) => p?.classList.toggle('hidden', inCockpitView));
      if (elCodexToast) elCodexToast.classList.toggle('hidden', inCockpitView || !(lastCampaignRef?.celestialCodex?.size > 0));
      if (elCockpitScanCard && !inCockpitView) elCockpitScanCard.classList.add('hidden');
      elFlightReadout?.classList.toggle('hidden', inCockpitView);
      elControlsStrip?.classList.toggle('hidden', inCockpitView);
    },
    setStationModalOpen(open, campaign, cutsceneActive = false) {
      dockedOpen = open;
      elOverlay?.classList.toggle('hidden', open);
      elStationModal?.classList.toggle('hidden', !open || cutsceneActive);
      if (open && campaign) {
        lastCampaignRef = campaign;
        if (!cutsceneActive) switchStationTab(activeStationTab);
      }
    },
    setStationCutsceneUiHidden(hidden) {
      if (!dockedOpen) return;
      elStationModal?.classList.toggle('hidden', Boolean(hidden));
    },
    refreshStationCards: rebuildStationUI,
    updateSurfaceRoverHud(campaign, planetInfo, roverState, sites, bestSite, siteDist, contextText) {
      const spec = campaign.shipSpec;
      const fuelPct = Math.round((campaign.fuel / Math.max(1, spec.maxFuel)) * 100);
      btnSurfaceLaunch?.classList.remove('hidden');
      elStakesBar?.classList.remove('hidden');
      if (elStakesRisk) {
        const unb = Math.round(campaign.unbankedDataTB || 0).toLocaleString('en-US');
        const batCost = Math.max(8, Math.min(28, Math.round((Number.isFinite(siteDist) ? siteDist : 16) * 0.35 + 6)));
        const shortTarget = bestSite ? bestSite.shortPrompt.replace('PRECURSOR ', '') : 'CORE';
        elStakesRisk.textContent = `SURFACE WINDOW ${fmtWindow(campaign.expeditionWindowSec)} · UNBANKED: ${unb} TB AT RISK`;
        elStakesOptA.textContent = `[F/LMB] DRILL ${shortTarget} (+${bestSite?.rewardTB || 280} TB · -${batCost}% BAT)`;
        elStakesOptB.textContent = '[T] LAUNCH & BANK (+25%)';
      }

      elShipName.textContent = 'ESV MULE-9';
      elShipRole.textContent = 'SURFACE ROVER';
      if (elShieldText) elShieldText.textContent = '100% · THERMAL SHELL';
      if (elShieldFill) elShieldFill.style.width = '100%';
      elHullText.textContent = '100% · 6×6 CHASSIS';
      elHullFill.style.width = '100%';
      elHullFill.classList.remove('low');
      elFuelText.textContent = `${fuelPct}% · RTG +0.8/s`;
      elFuelFill.style.width = `${Math.max(0, Math.min(100, fuelPct))}%`;
      elFuelFill.classList.remove('low');

      if (elCrValue) elCrValue.textContent = `${Math.round(campaign.creditsCR || 0).toLocaleString('en-US')} CR`;
      elDataValue.textContent = `${campaign.surveyDataTB.toLocaleString('en-US')} TB`;
      if (elCargoValue) elCargoValue.textContent = `${Math.round(campaign.cargoUsedTons())} / ${spec.cargoCapacity} t`;
      if (elBwValue) elBwValue.textContent = `${roverState.samplesCollected} / 3 SAMPLES`;

      if (elDroneCount) elDroneCount.textContent = `${roverState.samplesCollected} / 3 CORES`;
      if (elDroneTarget) elDroneTarget.textContent = `${planetInfo.shortHudName || 'VESPER CRYO-RIDGE'} · ${planetInfo.gravityG}`;

      elPillDrones.textContent = 'THERMAL DRILL [LMB]';
      elPillDrones.className = 'pill pill-gold';
      elPillDrift.textContent = '6×6 ROCKER-BOGIE';
      elPillDrift.className = 'pill';
      elPillSlingshot.className = 'pill pill-hidden';

      elSectorName.textContent = `${planetInfo.shortHudName || 'VESPER CRYO-RIDGE'} · ${planetInfo.gravityG}`;
      elSectorMult.textContent = 'SURFACE EXPEDITION';
      elWaypoint.textContent = bestSite
        ? `${bestSite.name.split(' ').slice(0, 3).join(' ')} · ${siteDist}m`
        : 'ORBITAL ASCENT READY [T]';

      elSpeedValue.textContent = `${Math.round(Math.abs(roverState.speed))}`;
      if (elPhaseLabel) elPhaseLabel.textContent = 'CORE DRILL';
      if (elPhasePct) elPhasePct.textContent = '100%';
      if (elPhaseFill) elPhaseFill.style.width = '100%';
      elThrottleLabel.textContent = roverState.drillActive ? 'DRILL ACTIVE' : 'ROVER 6×6';
      elTargetReadout.textContent = 'WASD DRIVE · LMB DRILL · [F] SCAN · [T] ORBIT';
      elContextPrompt.textContent = contextText || '';
      elContextPrompt.classList.toggle('hidden', !contextText);

      const fp = `surf:${campaign.discoveredSiteIds.size}:${campaign.discoveryLog[0]?.title || ''}:${campaign.discoveryLog.length}`;
      if (fp !== lastLogFingerprint && elLogList) {
        lastLogFingerprint = fp;
        elLogCount.textContent = `${campaign.discoveredSiteIds.size} / ${TOTAL_DISCOVERY_SITES} SITES`;
        elLogList.innerHTML = campaign.discoveryLog.slice(0, 4).map((e) => `<li class="discovery-item${e.major ? ' major' : ''}"><b>[C${e.cycle}] ${e.title}:</b> ${e.detail}</li>`).join('');
      }

      if (radarCtx && radarCanvas) {
        const w = radarCanvas.width, h = radarCanvas.height, cx = w * 0.5, cy = h * 0.5, rad = w * 0.44;
        radarCtx.clearRect(0, 0, w, h);
        radarCtx.strokeStyle = 'rgba(111, 216, 230, 0.25)';
        radarCtx.lineWidth = 1;
        for (const f of [0.38, 0.72, 1.0]) { radarCtx.beginPath(); radarCtx.arc(cx, cy, rad * f, 0, Math.PI * 2); radarCtx.stroke(); }
        const cosR = Math.cos(-roverState.yaw), sinR = Math.sin(-roverState.yaw);
        const plotPt = (wx, wz, col, sz = 3.5, ring = false) => {
          const dx = (wx - roverState.x) / 65, dz = (wz - roverState.z) / 65;
          const rx = dx * cosR - dz * sinR, rz = dx * sinR + dz * cosR;
          const px = cx + Math.max(-0.92, Math.min(0.92, rx)) * rad;
          const py = cy + Math.max(-0.92, Math.min(0.92, rz)) * rad;
          radarCtx.fillStyle = col;
          radarCtx.strokeStyle = col;
          radarCtx.beginPath(); radarCtx.arc(px, py, sz, 0, Math.PI * 2);
          if (ring) { radarCtx.lineWidth = 1.6; radarCtx.stroke(); } else radarCtx.fill();
        };
        plotPt(-19.5, -24.0, '#72ecff', 4.2, true);
        for (const s of (sites || [])) {
          plotPt(s.groundPos.x, s.groundPos.z, s.kind === 'obelisk' ? '#ffd268' : s.kind === 'geyser' ? '#64f4ff' : '#9effdf', 3.6, s.harvested);
        }
        radarCtx.fillStyle = '#ffffff';
        radarCtx.beginPath();
        radarCtx.moveTo(cx, cy - 4.5); radarCtx.lineTo(cx + 3.5, cy + 3.5); radarCtx.lineTo(cx - 3.5, cy + 3.5);
        radarCtx.closePath(); radarCtx.fill();
      }
    },
    updateExpeditionHud(campaign, flight, sectorRuntime, droneBay, contextText, nearestTargetText, combatSystem = null) {
      btnSurfaceLaunch?.classList.add('hidden');
      elStakesBar?.classList.toggle('hidden', Boolean(inCockpitView));
      const spec = campaign.shipSpec;
      if (elStakesRisk && !inCockpitView) {
        let nearPlanet = null, bestSurfD = Infinity;
        for (const pObj of (sectorRuntime.planets || [])) {
          if (pObj.data.kind === 'singularity') continue;
          const sd = Math.max(15, flight.position.distanceTo(pObj.root.position) - pObj.data.radius);
          if (sd < bestSurfD) { bestSurfD = sd; nearPlanet = pObj.data; }
        }
        const pShort = (nearPlanet?.name || 'VESPER').split(' ')[0].toUpperCase();
        const landFuel = Math.max(7, Math.min(36, Math.round(((Number.isFinite(bestSurfD) ? bestSurfD : 380) / 88) * spec.fuelBurnRate * 2.1 + 7)));
        const homeAnchor = sectorRuntime.station?.root?.position || sectorRuntime.stargates?.[0]?.root?.position || flight.position;
        const homeDist = flight.position.distanceTo(homeAnchor);
        const homeFuel = Math.max(5, Math.min(28, Math.round((homeDist / 108) * spec.fuelBurnRate * 1.7 + 4)));
        const unb = Math.round(campaign.unbankedDataTB || 0).toLocaleString('en-US');
        elStakesRisk.textContent = `WINDOW ${fmtWindow(campaign.expeditionWindowSec)} · UNBANKED: ${unb} TB AT RISK`;
        elStakesOptA.textContent = `[E] LAND ${pShort} (+280 TB · -${landFuel} FUEL)`;
        elStakesOptB.textContent = `${sectorRuntime.station ? '[ARK] DOCK & BANK' : '[GATE] RETURN & BANK'} (+25% · -${homeFuel} FUEL)`;
      }
      const shdPct = Math.round(((campaign.shield ?? spec.maxShield) / Math.max(1, spec.maxShield || 100)) * 100);
      const hullPct = Math.round((campaign.hull / spec.maxHull) * 100);
      const fuelPct = Math.round((campaign.fuel / spec.maxFuel) * 100);

      elShipName.textContent = spec.name;
      elShipRole.textContent = spec.role;

      if (elShieldText) elShieldText.textContent = `${shdPct}% · ${Math.round(campaign.shield ?? spec.maxShield)} SHD`;
      if (elShieldFill) elShieldFill.style.width = `${Math.max(0, Math.min(100, shdPct))}%`;

      elHullText.textContent = flight.inHazardName ? `${hullPct}% · THERMAL ALERT` : `${hullPct}% · ${Math.round(campaign.hull)} ARM`;
      elHullFill.style.width = `${Math.max(0, Math.min(100, hullPct))}%`;
      elHullFill.classList.toggle('low', hullPct < 35);

      elFuelText.textContent = `${fuelPct}% · ${flight.fuelNetRate >= 0 ? '+' : ''}${flight.fuelNetRate.toFixed(1)}/s`;
      elFuelFill.style.width = `${Math.max(0, Math.min(100, fuelPct))}%`;
      elFuelFill.classList.toggle('low', fuelPct < 25);

      if (elCrValue) elCrValue.textContent = `${Math.round(campaign.creditsCR || 0).toLocaleString('en-US')} CR`;
      elDataValue.textContent = `${campaign.surveyDataTB.toLocaleString('en-US')} TB`;
      if (elCargoValue) elCargoValue.textContent = `${Math.round(campaign.cargoUsedTons())} / ${spec.cargoCapacity} t`;
      if (elBwValue) elBwValue.textContent = `${campaign.usedBandwidth()} / ${spec.droneBandwidth} Mb`;

      const dSum = droneBay.getHudSummary ? droneBay.getHudSummary(flight.position, campaign) : null;
      if (dSum) {
        if (elDroneCount) elDroneCount.textContent = `${dSum.activeCount} / ${dSum.totalEquipped} ACTIVE`;
        if (elDroneTarget) {
          elDroneTarget.textContent = dSum.deployed
            ? (dSum.targetDist !== null ? `${dSum.targetName} · ${dSum.targetDist}m / 450m` : `${dSum.targetName} · [G]+CLICK`)
            : (dSum.totalEquipped > 0 ? 'STOWED · PRESS [R] TO DEPLOY' : 'NO DRONES · DOCK TO FIT');
        }
      }

      if (elPillFreeMode) {
        const codexN = campaign.celestialCodex ? campaign.celestialCodex.size : 0;
        elPillFreeMode.className = campaign.freeExplorationMode ? 'pill pill-gold' : 'pill pill-hidden';
        if (campaign.freeExplorationMode) elPillFreeMode.textContent = `FREE EXPLORE · CODEX ${codexN}`;
      }
      if (elCodexToast && campaign.celestialCodex) {
        const cSize = campaign.celestialCodex.size;
        elCodexToast.classList.toggle('hidden', cSize === 0 || inCockpitView);
        if (cSize > 0 && cSize !== lastCodexCount) {
          lastCodexCount = cSize;
          const latest = [...campaign.celestialCodex.values()][cSize - 1];
          if (elCodexCount) elCodexCount.textContent = `${cSize} MAPPED`;
          if (elCodexBody && latest) {
            elCodexBody.innerHTML = `<b>${latest.name}</b> · ${latest.temperature}<br/>${latest.composition}`;
          }
        }
      }

      elPillDrones.textContent = droneBay.isDeployed ? `DRONES ×${droneBay.activeCount} [G+CLICK]` : 'DRONES [R]';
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
        // Strictly require sector relay repair to unlock stargate (120 TB bypass exploit removed!)
        const rdy = sectorRuntime.satellites.some((s) => s.data.repaired);
        elWaypoint.textContent = gate.data.active
          ? `${gate.data.name.split('→')[0].trim()} · ${gDist}m`
          : rdy ? `GATE READY [F] (${gDist}m)` : `GATE LOCKED · REPAIR RELAY (${gDist}m)`;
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
      renderMiniGravityRadar(flight, sectorRuntime, combatSystem);
    },
    renderScanLockReticles(activeLocks, shipPos, camera) {
      if (inCockpitView && elCockpitScanCard && !cockpitScanPinned) {
        if (activeLocks && activeLocks.length > 0) {
          const lead = activeLocks[0];
          const key = `${lead.label}:${lead.yieldTag}`;
          if (key !== cockpitScanLastKey) {
            cockpitScanLastKey = key;
            setCockpitScanAnswer({
              title: lead.label.toUpperCase(),
              gain: lead.yieldTag || '+185 TB',
              comp: `RANGE ${Math.round(shipPos.distanceTo(lead.pos))}m · SPECTRAL LOCK CONFIRMED`,
              clue: '★ TELEMETRY SYNCED TO ASTROMETRIC LOG',
              palette: lastCampaignRef?.currentSector === 1 ? 'violet' : 'cyan',
              phase: shipPos.x * 0.05,
              pin: false,
            });
          }
          elCockpitScanCard.classList.remove('hidden');
        } else {
          elCockpitScanCard.classList.add('hidden');
        }
      }
      for (let i = 0; i < reticleEls.length; i++) {
        const el = reticleEls[i], lock = activeLocks[i];
        if (!lock) { el.classList.add('hidden'); continue; }
        tmpHudProj.copy(lock.pos).project(camera);
        if (tmpHudProj.z > 1 || Math.abs(tmpHudProj.x) > 0.92 || Math.abs(tmpHudProj.y) > 0.86) { el.classList.add('hidden'); continue; }
        const sx = (tmpHudProj.x * 0.5 + 0.5) * window.innerWidth, sy = (-tmpHudProj.y * 0.5 + 0.5) * window.innerHeight;
        if (!inCockpitView && ((sx < 318 && sy < 310) || (sx > window.innerWidth - 335 && sy > window.innerHeight - 220))) { el.classList.add('hidden'); continue; }
        if (inCockpitView && (sy > window.innerHeight * 0.58 || sy < 72)) { el.classList.add('hidden'); continue; }
        el.classList.remove('hidden');
        el.style.left = `${sx.toFixed(0)}px`; el.style.top = `${sy.toFixed(0)}px`;
        el.innerHTML = `<span class="ret-box"></span><span class="ret-txt">${lock.label} · ${Math.round(shipPos.distanceTo(lock.pos))}m · <em>${lock.yieldTag}</em></span>`;
      }
    },
  };
}
