// Deterministic ?shot= showcase staging helper for real 1280x800 WebGL browser screenshots (v3.1 full 14 .glb suite).
import * as THREE from 'three';
import { makeDroneUnit } from './discoveries.js';

export function parseShotQueryParams() {
  const params = new URLSearchParams(window.location.search), shot = params.get('shot') || '';
  return { shot, seed: Number(params.get('seed') || 20261206) || 20261206, isShotMode: Boolean(shot) };
}

export function applyDeterministicShotStaging(shotName, api) {
  if (!shotName || !api) return false;
  const { campaign, flight, input, droneBay, scanner, starChart, callouts, recordDiscovery, stepSim } = api;
  campaign.freeExplorationUnlocked = true;

  // --- Official Competition Shot 1: Cover (Stargate + Ringed Ice Giant Cassini Eclipse + ESV ASTRAEA + .glb Drones) ---
  if (shotName === 'cover' || shotName === 'start' || shotName === 'briefing') {
    campaign.unlockedGates.add('gate_alpha_to_1');
    ['sat_cryo_01', 'sat_cryo_02'].forEach((s) => campaign.repairedRelayIds.add(s));
    campaign.discoveredSiteIds.add('site_wreck_vanguard');
    campaign.ownedShips.add('astraea');
    api.selectShip('astraea');
    api.loadSector(0);
    api.setCockpit?.(false);
    api.setBriefing?.(false);
    const rt = api.getSectorRuntime();
    rt.stargates[0]?.ignite();
    if (rt.stargates[0]) rt.stargates[0].root.position.set(18, 66, -520);
    if (rt.megastructures[0]) rt.megastructures[0].root.position.set(-340, -38, -320);
    if (rt.satellites[0]) rt.satellites[0].root.position.set(-260, -18, -180);
    if (rt.resourceNodes[1]) rt.resourceNodes[1].root.position.set(-162, 18, -225);
    if (rt.resourceNodes[0]) rt.resourceNodes[0].root.position.set(192, 22, -375);
    if (rt.resourceNodes[2]) { rt.resourceNodes[2].data.remaining = 0; rt.resourceNodes[2].root.visible = false; }
    if (rt.asteroidBelts[0]) rt.asteroidBelts[0].data.position = [-340, 14, 95];
    if (rt.asteroidBelts[1]) rt.asteroidBelts[1].root.visible = false;

    campaign.elapsedSeconds = 365.65;
    recordDiscovery(campaign, 'sat_cryo_01', 'Relay Sat-01 Borealis', 'Synced Sector I star-chart & Gate Alpha key', 120, true);
    recordDiscovery(campaign, 'site_gate_alpha', 'Astral Stargate Alpha', 'Fluid vortex open to Sector II (2.0x Data)', 130, true);
    recordDiscovery(campaign, 'site_vesper_moon', 'Vesper Slingshot Well', 'Calibrated +48 m/s orbital gravity assist', 95, false);
    recordDiscovery(campaign, 'site_kaelen_iv', 'Kaelen-IV Ice Giant', 'Mapped Cryo-Deuterium ring plumes', 110, false);
    campaign.surveyDataTB = 1675; campaign.creditsCR = 680; campaign.fuel = 118;
    campaign.unbankedDataTB = 640; campaign.expeditionWindowSec = 860;
    if (rt.resourceNodes[1]) scanner.scannedIds?.add(rt.resourceNodes[1].data.id);
    if (rt.resourceNodes[0]) scanner.scannedIds?.add(rt.resourceNodes[0].data.id);

    flight.position.set(-88, -24, 62);
    flight.yaw = -0.06;
    flight.pitch = 0.04;
    flight.velocity.set(16, 0, -68);
    flight.inertialDrift = true;
    flight.compassEnabled = true;
    flight.orbitActive = true;
    flight.orbitYaw = -0.01;
    flight.orbitPitch = 0.14;
    flight.camBias = [18.5, 4.4, 0.96];
    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position, campaign);
    stepSim(0.5);
    for (let i = 0; i < 18; i++) stepSim(1 / 30);
    input.keys.delete('KeyW');
    input.keys.add('KeyA');
    for (let i = 0; i < 6; i++) stepSim(1 / 30);
    if (shotName === 'briefing') api.setBriefing?.(true);
    return true;
  }

  // --- v3.1 Preview 1: Wide Hangar Interior (station_hangar.glb crisp 85m corridors/cranes + true ESV ASTRAEA hovering) ---
  if (shotName === 'v31_hangar_astraea' || shotName === 'hangar') {
    campaign.ownedShips.add('astraea');
    campaign.creditsCR = 820;
    campaign.surveyDataTB = 1480;
    campaign.cargoHold.cryo_ore = 24;
    api.selectShip('astraea');
    api.loadSector(0);
    api.enterHangar?.('hangar');
    // Pull back to wide zoom so 85m multi-tier industrial walls, yellow cranes & amber windows are tack-sharp!
    for (let i = 0; i < 3; i++) api.hangarScene?.onWheelZoom(1);
    for (let i = 0; i < 24; i++) stepSim(1 / 30);
    return true;
  }

  // --- v3.1 Preview 2: Circular 3D Fitting Window (true ESV EXCAVATOR ship_miner.glb + zero cyan glare + 50/50 Mb slots) ---
  if (shotName === 'v31_fitting_excavator' || shotName === 'fitting') {
    campaign.ownedShips.add('excavator');
    campaign.creditsCR = 940;
    campaign.surveyDataTB = 1620;
    campaign.cargoHold.cryo_ore = 64;
    campaign.equippedDrones = [makeDroneUnit('mining'), makeDroneUnit('combat'), makeDroneUnit('repair')];
    campaign.hangarDrones = [makeDroneUnit('mining'), makeDroneUnit('combat'), makeDroneUnit('repair')];
    api.selectShip('excavator');
    api.loadSector(0);
    api.enterHangar?.('fitting');
    for (let i = 0; i < 24; i++) stepSim(1 / 30);
    return true;
  }

  // --- v3.1 Preview 3: ESV EXCAVATOR Dual MINING_EMITTER_L/R + 3D Ore Stream + 3 .glb Drones + Soft Localized Shield ---
  if (shotName === 'v31_mining_3drones_shield' || shotName === 'mining') {
    campaign.creditsCR = 620;
    campaign.ownedShips.add('excavator');
    campaign.equippedDrones = [makeDroneUnit('mining'), makeDroneUnit('combat'), makeDroneUnit('repair')];
    api.selectShip('excavator');
    api.loadSector(0);
    api.setCockpit?.(false);
    campaign.shield = 132; // slightly below 155 maxShield so Repair Drone fires its green MUZZLE nanite beam!
    campaign.hull = 152;

    const rt = api.getSectorRuntime();
    const belt = rt.asteroidBelts?.[0];
    const targetRock = belt?.rocks?.[0];
    const enemies = api.combatSystem?.getEnemies?.() || [];
    const raider = enemies[0];

    if (targetRock) {
      targetRock.root.position.set(-182, 12, 12);
      const rp = targetRock.root.position;
      flight.position.set(rp.x + 18, rp.y + 4, rp.z + 56);
      const dx = rp.x - flight.position.x, dy = rp.y - flight.position.y, dz = rp.z - flight.position.z;
      flight.yaw = Math.atan2(-dx, -dz);
      flight.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      if (raider) {
        raider.root.position.set(flight.position.x + 42, flight.position.y + 12, flight.position.z - 38);
      }
    }

    flight.velocity.set(-2, 0, -8);
    flight.orbitActive = true;
    flight.orbitYaw = 0.52;
    flight.orbitPitch = 0.22;
    flight.camBias = [4.5, 1.8, 0.92];

    droneBay.toggleDeploy(true, flight.position, campaign);
    droneBay.setLockedTargetsDirect?.({ mineRock: targetRock, combatEnemy: raider });
    input.lmbHeld = true;
    stepSim(0.5);
    for (let i = 0; i < 34; i++) stepSim(1 / 30);
    // Trigger localized soft golden honeycomb shield right on the starboard side facing the Raider!
    if (raider) api.shieldRig?.()?.triggerHit(raider.root.position);
    stepSim(0.12);
    return true;
  }

  // --- v3.1 Preview 4: Raider Dogfight (enemy_raider.glb MUZZLE_L/R fire + station_ark.glb in frame!) ---
  if (shotName === 'v31_raider_combat' || shotName === 'station') {
    campaign.creditsCR = 740;
    api.selectShip('swiftwing');
    api.loadSector(0);
    api.setCockpit?.(false);
    campaign.shield = 96;

    const rt = api.getSectorRuntime();
    const enemies = api.combatSystem?.getEnemies?.() || [];
    const raider = enemies[0];

    // Frame Meridian Ark (at [-335, 16, 205]) in mid-background, Swiftwing in lower-left, enemy_raider.glb dogfighting ahead-right!
    flight.position.set(-235, 20, 445);
    flight.yaw = 0.34;
    flight.pitch = 0.02;
    flight.velocity.set(-18, 1.5, -58);
    flight.inertialDrift = true;
    flight.compassEnabled = true;
    flight.orbitActive = true;
    flight.orbitYaw = -0.10;
    flight.orbitPitch = 0.14;
    flight.camBias = [-6.5, 2.2, 0.92];

    if (raider) {
      raider.anchor.set(-224, 24, 396);
      raider.root.position.set(-224, 24, 396);
      raider.fireCd = 0.06;
    }

    input.keys.add('KeyW');
    input.lmbHeld = true;
    droneBay.toggleDeploy(true, flight.position, campaign);
    droneBay.setLockedTargetsDirect?.({ combatEnemy: raider });
    stepSim(0.5);
    for (let i = 0; i < 6; i++) stepSim(1 / 30);
    if (raider) {
      raider.root.position.set(-222, 25, 392);
      raider.root.lookAt(-222 - (flight.position.x + 222), 25 - (flight.position.y - 25), 392 - (flight.position.z - 392));
      api.shieldRig?.()?.triggerHit(raider.root.position);
    }
    stepSim(0.05);
    return true;
  }

  // --- Official Competition Shot 2: Cockpit in Sector II Violet Shard Nebula (1:1 Bridge + Amethyst Veins + Scan Answer Card!) ---
  if (shotName === 'cockpit') {
    ['ramscoop', 'slingshot_nav'].forEach((u) => campaign.upgrades.add(u));
    campaign.unlockedGates.add('gate_alpha_to_1');
    campaign.unlockedGates.add('gate_beta_to_2');
    campaign.repairedRelayIds.add('sat_neb_1');
    campaign.ownedShips.add('astraea');
    campaign.equippedDrones = [makeDroneUnit('mining'), makeDroneUnit('combat'), makeDroneUnit('repair')];
    api.selectShip('astraea');
    api.loadSector(1); // Sector II · Violet Shard Nebula (distinct amethyst-emerald palette!)
    api.setCockpit?.(true);

    const rt = api.getSectorRuntime();
    rt.stargates[1]?.ignite();
    // Keep foreground sector planet behind/abeam camera so ONLY colossal 1.7x half-offscreen ringed giant frames left windshield
    if (rt.planets[0]) rt.planets[0].root.position.set(1680, 120, 460);
    // Center-right midground: Precursor Dyson Relay Monolith Ring
    if (rt.megastructures[0]) rt.megastructures[0].root.position.set(64, 68, -540);
    // Center-left foreground: Glowing Amethyst Crystal Vein Asteroid + Mining Drone cutting beam!
    const belt0 = rt.asteroidBelts?.[0];
    const rock0 = belt0?.rocks?.[0];
    const rock1 = belt0?.rocks?.[1];
    if (belt0) belt0.data.position = [-195, 16, -245];
    if (rock0) rock0.root.position.set(-54, 15, -118);
    if (rock1) rock1.root.position.set(-96, 26, -158);
    if (rt.asteroidBelts?.[1]) rt.asteroidBelts[1].root.visible = false;
    // Relay Satellite beacon in center-forward view
    if (rt.satellites[0]) {
      rt.satellites[0].setRepaired(true);
      rt.satellites[0].root.position.set(16, 30, -182);
    }
    if (rt.resourceNodes[0]) rt.resourceNodes[0].root.position.set(-125, 18, -210);

    // Move corsair patrols out of foreground so peaceful spectroscopic scan is crystal clear
    const enemies = api.combatSystem?.getEnemies?.() || [];
    enemies.forEach((e, idx) => { e.root.position.set(620 + idx * 80, 40, -680); e.anchor.set(620 + idx * 80, 40, -680); });

    campaign.elapsedSeconds = 468.4;
    recordDiscovery(campaign, 'site_nyx_prime', 'Nyx-Prime Amethyst World', 'Charted piezoelectric amethyst ring well', 190, false);
    recordDiscovery(campaign, 'sat_neb_1', 'Telemetry Array Lyra-1', 'Synced Sector II crystal veins & Gate Beta key', 185, true);
    recordDiscovery(campaign, 'site_dyson_relay_ring', 'Precursor Dyson Relay Arc', 'Decoded ancient harmonic glyph lattice', 320, true);
    campaign.surveyDataTB = 2185; campaign.creditsCR = 940; campaign.fuel = 126;
    campaign.unbankedDataTB = 760; campaign.expeditionWindowSec = 710;

    flight.position.set(0, 8, 12);
    flight.yaw = 0.05;
    flight.pitch = 0.055;
    flight.velocity.set(-14, -2.5, -68);
    flight.inertialDrift = true;
    flight.phaseCap = 96;
    flight.phaseRechargeFast = true;

    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position, campaign);
    if (rock0) droneBay.setLockedTargetsDirect?.({ mineRock: rock0 });
    scanner.emitHolographicScanWave(flight.position, campaign.shipSpec);
    for (let i = 0; i < 16; i++) stepSim(1 / 30);
    input.keys.add('KeyD');
    for (let i = 0; i < 3; i++) stepSim(1 / 30);

    // Pin high-contrast Spectral Scan Answer card on upper-right cockpit canopy HUD (Criterion #3!)
    api.hud?.setCockpitScanAnswer?.({
      title: 'NYX-PRIME AMETHYST VEIN & RELAY',
      gain: '+285 TB',
      comp: '54% SiO₂-Amethyst · 29% Pt-Ir · 168 K (-105 °C)',
      clue: '★ DISCOVERY: STARGATE BETA PHASE KEY SYNCED',
      palette: 'violet',
      phase: 0.8,
      pin: true,
    });
    return true;
  }

  // --- Official Competition Shot 3: 3D Star-Chart (Luminous Holo-Orrery Dome + Curved Gravity-Slingshot Fuel Route!) ---
  if (shotName === 'chart' || shotName === 'play') {
    ['ramscoop', 'slingshot_nav'].forEach((u) => campaign.upgrades.add(u));
    ['gate_alpha_to_1', 'gate_beta_to_2'].forEach((g) => campaign.unlockedGates.add(g));
    campaign.repairedRelayIds.add('sat_neb_1');
    ['site_kaelen_iv', 'site_vesper_moon', 'sat_cryo_01', 'site_gate_alpha', 'site_nyx_prime', 'site_dyson_relay_ring', 'sat_neb_1'].forEach((id) => campaign.discoveredSiteIds.add(id));
    campaign.ownedShips.add('astraea');
    api.selectShip('astraea');
    api.loadSector(1);
    api.setCockpit?.(false);
    const rt = api.getSectorRuntime();
    if (rt.planets[0]) api.freeExplore?.performSpectralSurvey({ kind: 'planet', data: rt.planets[0].data, pos: rt.planets[0].root.position }, 1);
    if (rt.megastructures[0]) api.freeExplore?.performSpectralSurvey({ kind: 'megastructure', data: rt.megastructures[0].data, pos: rt.megastructures[0].root.position }, 1);
    callouts?.clear();
    document.getElementById('toast-stack')?.replaceChildren();

    campaign.surveyDataTB = 2240; campaign.creditsCR = 980; campaign.elapsedSeconds = 540;
    campaign.unbankedDataTB = 780; campaign.expeditionWindowSec = 685;
    flight.position.set(275, 22, 235);
    flight.yaw = -0.24;
    campaign.fuel = 116;
    campaign.waypointTarget = { sectorIndex: 1, name: 'Astral Stargate Beta → Amber Singularity', position: [-58, 18, -565] };
    starChart.setViewAngles?.(-0.36, 0.58, 0.96);
    starChart.toggle(true, 1);
    for (let i = 0; i < 8; i++) stepSim(1 / 30);
    return true;
  }

  // --- Official Competition Shot 4: Sector III Singularity, Vault, Localized Shield & Celestial Survey Codex ---
  if (shotName === 'singularity' || shotName === 'end') {
    ['ramscoop', 'drone_overclock', 'corona_carapace'].forEach((u) => campaign.upgrades.add(u));
    campaign.ownedShips.add('heliopause');
    api.selectShip('heliopause');
    api.loadSector(2);
    api.setCockpit?.(false);
    const rt = api.getSectorRuntime();
    if (rt.megastructures[0]) rt.megastructures[0].root.position.set(-152, 36, -485);
    campaign.elapsedSeconds = 890;
    ['site_kaelen_iv', 'site_vesper_moon', 'sat_cryo_01', 'site_gate_alpha', 'site_nyx_prime', 'site_dyson_relay_ring', 'sat_neb_1', 'site_gate_beta', 'sat_sing_01'].forEach((id) => campaign.discoveredSiteIds.add(id));
    recordDiscovery(campaign, 'site_pyre_ix', 'Pyre-IX Magma World', 'Mapped volcanic crust fissures', 340, false);
    recordDiscovery(campaign, 'site_amber_singularity', 'Helios-Omega Singularity', 'Sampled relativistic Doppler Hawking disk', 460, true);
    recordDiscovery(campaign, 'site_prime_vault', 'Prime Precursor Vault', 'Unlocked Omega Astrolabe Archive!', 650, true);
    rt.planets.forEach((p) => { p.data.discovered = true; });
    rt.megastructures.forEach((m) => { m.data.discovered = true; });

    // Record 3 Celestial Survey Codex entries so bottom-left Codex Card is showcased in Official Shot #4!
    if (rt.planets[1]) api.freeExplore?.performSpectralSurvey({ kind: 'planet', data: rt.planets[1].data, pos: rt.planets[1].root.position }, 2);
    if (rt.megastructures[0]) api.freeExplore?.performSpectralSurvey({ kind: 'megastructure', data: rt.megastructures[0].data, pos: rt.megastructures[0].root.position }, 2);
    if (rt.planets[0]) api.freeExplore?.performSpectralSurvey({ kind: 'planet', data: rt.planets[0].data, pos: rt.planets[0].root.position }, 2);
    callouts?.clear();
    document.getElementById('toast-stack')?.replaceChildren();

    campaign.surveyDataTB = 3640; campaign.creditsCR = 1850; campaign.fuel = 156; campaign.hull = 204; campaign.shield = 188;
    campaign.unbankedDataTB = 1140; campaign.expeditionWindowSec = 415;

    flight.position.set(34, -14, -12);
    flight.yaw = -0.11;
    flight.pitch = 0.03;
    flight.velocity.set(14, 0, -64);
    flight.inertialDrift = true;
    flight.compassEnabled = true;
    flight.orbitActive = true;
    flight.orbitYaw = -0.05;
    flight.orbitPitch = 0.13;
    flight.camBias = [-13.5, 4.6, 0.94];

    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position, campaign);
    scanner.emitHolographicScanWave(flight.position, campaign.shipSpec);
    stepSim(0.5);
    for (let i = 0; i < 14; i++) stepSim(1 / 30);
    // Localized starboard hit from Singularity Sentinel so only the starboard side shows pale-gold honeycomb cells!
    api.shieldRig?.()?.triggerHit(new THREE.Vector3(115, 16, -85));
    stepSim(0.14);
    callouts?.spawn(new THREE.Vector3(-18, 86, -460), '+650 TB · OMEGA ASTROLABE ARCHIVE UNLOCKED', 'gold');
    stepSim(1 / 60);
    return true;
  }

  // --- v3.2 Preview: Open-Horizon Free Exploration Mode (Uncharted Frontier Sector IV + Spectral Survey Codex) ---
  if (shotName === 'v32_free_exploration' || shotName === 'frontier') {
    api.freeExplore?.setMode(true, true);
    api.syncFreeModeButtons?.();
    ['ramscoop', 'slingshot_nav', 'drone_overclock'].forEach((u) => campaign.upgrades.add(u));
    campaign.equippedDrones = [makeDroneUnit('mining'), makeDroneUnit('combat'), makeDroneUnit('repair')];
    api.selectShip('astraea');
    api.loadSector(3); // Uncharted Frontier Sector IV · Helios-Twin Binary Corona!
    api.setCockpit?.(false);

    const rt = api.getSectorRuntime();
    if (rt.planets[0]) rt.planets[0].root.position.set(420, 86, -880); // Cygnus-3A Binary Singularity
    if (rt.planets[1]) rt.planets[1].root.position.set(-760, 44, -740); // Cygnus-3B Ringed Magma Giant
    if (rt.megastructures[0]) rt.megastructures[0].root.position.set(-182, 26, -470); // Uncharted Dyson Arc Ω-3
    if (rt.stargates[1]) rt.stargates[1].root.position.set(136, 38, -545); // Deep-Horizon Stargate -> Sector V

    recordDiscovery(campaign, 'site_frontier_3_pyre', 'Cygnus-3B Ringed Magma Giant', 'Surveyed tidally stripped silicate ring', 420, true);
    recordDiscovery(campaign, 'site_frontier_3_relic', 'Uncharted Dyson Arc Ω-3', 'Decoded Frontier-IV Precursor monolith', 540, true);
    recordDiscovery(campaign, 'site_frontier_3_sing', 'Cygnus-3A Binary Singularity', 'Cataloged relativistic Hawking spectrum', 520, true);

    if (rt.planets[1]) api.freeExplore?.performSpectralSurvey({ kind: 'planet', data: rt.planets[1].data, pos: rt.planets[1].root.position }, 3);
    if (rt.megastructures[0]) api.freeExplore?.performSpectralSurvey({ kind: 'megastructure', data: rt.megastructures[0].data, pos: rt.megastructures[0].root.position }, 3);
    if (rt.planets[0]) api.freeExplore?.performSpectralSurvey({ kind: 'planet', data: rt.planets[0].data, pos: rt.planets[0].root.position }, 3);
    callouts?.clear();
    document.getElementById('toast-stack')?.replaceChildren();

    campaign.elapsedSeconds = 1120;
    campaign.surveyDataTB = 4860;
    campaign.creditsCR = 2140;
    campaign.fuel = 150;

    flight.position.set(-54, -18, 52);
    flight.yaw = -0.05;
    flight.pitch = 0.04;
    flight.velocity.set(14, 0, -68);
    flight.inertialDrift = true;
    flight.compassEnabled = true;
    flight.orbitActive = true;
    flight.orbitYaw = -0.02;
    flight.orbitPitch = 0.13;
    flight.camBias = [15.5, 4.0, 0.94];

    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position, campaign);
    scanner.emitHolographicScanWave(flight.position, campaign.shipSpec);
    stepSim(0.5);
    for (let i = 0; i < 16; i++) stepSim(1 / 30);
    callouts?.spawn(new THREE.Vector3(210, 62, -490), 'SPECTRAL CODEX +380 TB · CYGNUS-3A BINARY SINGULARITY', 'gold');
    stepSim(1 / 60);
    return true;
  }

  // --- Official Competition Shot 4 (v3.7): 3D Planetary Surface Expedition (6x6 ESV MULE-9 + .glb Mothership + Sky Ringed Giant!) ---
  if (shotName === 'surface' || shotName === 'landing') {
    ['ramscoop', 'slingshot_nav', 'drone_overclock'].forEach((u) => campaign.upgrades.add(u));
    campaign.ownedShips.add('astraea');
    api.selectShip('astraea');
    api.loadSector(0);
    api.setCockpit?.(false);

    campaign.elapsedSeconds = 612;
    ['site_kaelen_iv', 'site_vesper_moon', 'sat_cryo_01', 'site_gate_alpha', 'site_nyx_prime', 'site_dyson_relay_ring'].forEach((id) => campaign.discoveredSiteIds.add(id));
    recordDiscovery(campaign, 'surf_geyser_01', '[SURFACE] Cryo-Deuterium Thermal Geyser', 'Extracted +32 D₂ fuel & subglacial ice core', 240, true);
    recordDiscovery(campaign, 'surf_outcrop_01', '[SURFACE] Subglacial Crystal Vein Outcrop', 'Drilled +16t Amethyst-Cryo lattice core', 260, true);
    recordDiscovery(campaign, 'surf_spire_01', '[SURFACE] Precursor Surface Obelisk Spire', 'Core-drilling ancient harmonic glyph spire', 280, true);

    const rt = api.getSectorRuntime();
    if (rt.planets[1]) api.freeExplore?.performSpectralSurvey({ kind: 'planet', data: rt.planets[1].data, pos: rt.planets[1].root.position }, 0);
    if (rt.planets[0]) api.freeExplore?.performSpectralSurvey({ kind: 'planet', data: rt.planets[0].data, pos: rt.planets[0].root.position }, 0);
    callouts?.clear();
    document.getElementById('toast-stack')?.replaceChildren();

    campaign.surveyDataTB = 2960;
    campaign.unbankedDataTB = 920;
    campaign.expeditionWindowSec = 525;
    campaign.creditsCR = 1280;
    campaign.fuel = 132;
    campaign.cargoHold.cryo_ore = 30;

    const vesperData = rt.planets[1]?.data || { id: 'site_vesper_moon', name: 'Vesper Cryo-Ridge', radius: 145, position: [-650, -36, 155] };
    api.planetaryLanding?.enterSurface({ ...vesperData, name: 'Vesper Cryo-Ridge' });
    api.planetaryLanding?.stageShowcaseShot();
    input.lmbHeld = true;
    for (let i = 0; i < 18; i++) stepSim(1 / 30);
    callouts?.spawn(new THREE.Vector3(8.2, 13.5, -31.5), '+280 TB · PRECURSOR SURFACE SPIRE CORE', 'gold');
    stepSim(1 / 60);
    return true;
  }

  return false;
}
