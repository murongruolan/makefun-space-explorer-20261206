// Deterministic ?shot= showcase staging helper for real 1280x800 WebGL browser screenshots.
import * as THREE from 'three';

export function parseShotQueryParams() {
  const params = new URLSearchParams(window.location.search), shot = params.get('shot') || '';
  return { shot, seed: Number(params.get('seed') || 20261206) || 20261206, isShotMode: Boolean(shot) };
}

export function applyDeterministicShotStaging(shotName, api) {
  if (!shotName || !api) return false;
  const { campaign, flight, input, droneBay, scanner, starChart, callouts, recordDiscovery, stepSim } = api;

  if (shotName === 'cover' || shotName === 'start' || shotName === 'briefing') {
    campaign.unlockedGates.add('gate_alpha_to_1');
    ['sat_cryo_01', 'sat_cryo_02'].forEach((s) => campaign.repairedRelayIds.add(s));
    campaign.discoveredSiteIds.add('site_wreck_vanguard');
    api.selectShip('astraea'); api.loadSector(0); api.setCockpit?.(false); api.setBriefing?.(false);
    const rt = api.getSectorRuntime();
    rt.stargates[0]?.ignite();
    if (rt.stargates[0]) rt.stargates[0].root.position.set(18, 66, -520);
    if (rt.megastructures[0]) rt.megastructures[0].root.position.set(-340, -38, -320);
    if (rt.satellites[0]) rt.satellites[0].root.position.set(-260, -18, -180);
    if (rt.resourceNodes[1]) rt.resourceNodes[1].root.position.set(-162, 18, -225);
    if (rt.resourceNodes[0]) rt.resourceNodes[0].root.position.set(192, 22, -375);
    [2, 3, 4].forEach((k) => { if (rt.resourceNodes[k]) { rt.resourceNodes[k].data.remaining = 0; rt.resourceNodes[k].root.visible = false; } });
    campaign.elapsedSeconds = 365.65;
    recordDiscovery(campaign, 'sat_cryo_01', 'Relay Sat-01 Borealis', 'Synced Sector I star-chart & Gate Alpha key', 120, true);
    recordDiscovery(campaign, 'site_gate_alpha', 'Astral Stargate Alpha', 'Fluid vortex open to Sector II (2.0x Data)', 130, true);
    recordDiscovery(campaign, 'site_vesper_moon', 'Vesper Slingshot Well', 'Calibrated +48 m/s orbital gravity assist', 95, false);
    recordDiscovery(campaign, 'site_kaelen_iv', 'Kaelen-IV Ice Giant', 'Mapped Cryo-Deuterium ring plumes', 110, false);
    campaign.surveyDataTB = 1675; campaign.fuel = 118;
    // Place ESV Astraea in lower-left velvet-dark starry sky with holographic ecliptic compass & drift vector arc
    if (rt.resourceNodes[1]) scanner.scannedIds?.add(rt.resourceNodes[1].data.id);
    if (rt.resourceNodes[0]) scanner.scannedIds?.add(rt.resourceNodes[0].data.id);
    flight.position.set(-84, -22, 54); flight.yaw = -0.06; flight.pitch = 0.04; flight.velocity.set(16, 0, -68);
    flight.inertialDrift = true; flight.compassEnabled = true;
    flight.orbitActive = true; flight.orbitYaw = -0.01; flight.orbitPitch = 0.14; flight.camBias = [7.6, 1.85, 0.86];
    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position);
    stepSim(0.5);
    for (let i = 0; i < 18; i++) stepSim(1 / 30);
    input.keys.delete('KeyW');
    input.keys.add('KeyA');
    for (let i = 0; i < 7; i++) stepSim(1 / 30);
    if (shotName === 'briefing') api.setBriefing?.(true);
    return true;
  }

  if (shotName === 'overdrive') {
    campaign.unlockedGates.add('gate_alpha_to_1');
    ['sat_cryo_01', 'sat_cryo_02'].forEach((s) => campaign.repairedRelayIds.add(s));
    api.selectShip('astraea'); api.loadSector(0); api.setCockpit?.(false);
    const rt = api.getSectorRuntime();
    rt.stargates[0]?.ignite();
    if (rt.stargates[0]) rt.stargates[0].root.position.set(48, 62, -640);
    if (rt.satellites[0]) { rt.satellites[0].root.position.set(-215, 28, -295); scanner.scannedIds?.add(rt.satellites[0].data.id); }
    if (rt.resourceNodes[1]) { rt.resourceNodes[1].root.position.set(-148, -26, -245); scanner.scannedIds?.add(rt.resourceNodes[1].data.id); }
    [0, 2, 3, 4].forEach((k) => { if (rt.resourceNodes[k]) { rt.resourceNodes[k].data.remaining = 0; rt.resourceNodes[k].root.visible = false; } });
    campaign.elapsedSeconds = 428.0;
    recordDiscovery(campaign, 'sat_cryo_01', 'Relay Sat-01 Borealis', 'Synced Sector I star-chart & Gate Alpha key', 120, true);
    recordDiscovery(campaign, 'site_gate_alpha', 'Astral Stargate Alpha', 'Fluid vortex open to Sector II (2.0x Data)', 130, true);
    recordDiscovery(campaign, 'site_kaelen_iv', 'Kaelen-IV Ice Giant', 'Mapped Cryo-Deuterium ring plumes', 110, false);
    campaign.surveyDataTB = 2140; campaign.fuel = 124;
    // Start well clear of Meridian Ark (>400m) & Stargate (>480m) so Phase Overdrive stays 100% engaged at 490+ m/s!
    flight.position.set(-96, -20, 62); flight.yaw = -0.02; flight.pitch = 0.04; flight.velocity.set(98, 4, -446);
    flight.inertialDrift = true; flight.compassEnabled = true; flight.phaseCap = 82;
    flight.orbitActive = true; flight.orbitYaw = 0.12; flight.orbitPitch = 0.18; flight.camBias = [5.8, 1.55, 0.92];
    droneBay.toggleDeploy(true, flight.position);
    stepSim(0.5); // Snap chase camera cleanly to initial vessel offset
    api.engageOverdrive?.();
    flight.overdriveVisual = 1.0;
    flight.yaw = -0.32; // Uncoupled drift yaw so cyan Heading & amber Prograde vectors + slip sector arc open wide!
    for (let i = 0; i < 6; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'cockpit') {
    campaign.unlockedGates.add('gate_alpha_to_1');
    campaign.repairedRelayIds.add('sat_cryo_01');
    api.selectShip('astraea'); api.loadSector(0); api.setCockpit?.(true);
    const rt = api.getSectorRuntime();
    rt.stargates[0]?.ignite();
    if (rt.stargates[0]) rt.stargates[0].root.position.set(-48, 42, -510);
    if (rt.megastructures[0]) rt.megastructures[0].root.visible = false;
    if (rt.satellites[0]) rt.satellites[0].root.position.set(18, 52, -235);
    if (rt.resourceNodes[1]) rt.resourceNodes[1].root.position.set(84, 28, -215);
    [0, 2, 3, 4].forEach((k) => { if (rt.resourceNodes[k]) { rt.resourceNodes[k].data.remaining = 0; rt.resourceNodes[k].root.visible = false; } });
    campaign.elapsedSeconds = 412.4;
    recordDiscovery(campaign, 'site_kaelen_iv', 'Kaelen-IV Ice Giant', 'Mapped Cryo-Deuterium ring plumes', 110, false);
    recordDiscovery(campaign, 'sat_cryo_01', 'Relay Sat-01 Borealis', 'Synced Sector I star-chart & Gate Alpha key', 120, true);
    recordDiscovery(campaign, 'site_gate_alpha', 'Astral Stargate Alpha', 'Conduit phase-locked to Sector II', 130, true);
    campaign.surveyDataTB = 1890; campaign.fuel = 119;
    flight.position.set(-18, 4, 24); flight.yaw = -0.12; flight.pitch = 0.05; flight.velocity.set(18, -3.5, -66);
    flight.inertialDrift = true; flight.phaseCap = 92; flight.phaseRechargeFast = true;
    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position);
    scanner.emitHolographicScanWave(flight.position, campaign.shipSpec);
    for (let i = 0; i < 15; i++) stepSim(1 / 30);
    input.keys.add('KeyA');
    for (let i = 0; i < 4; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'chart' || shotName === 'play') {
    ['ramscoop', 'slingshot_nav'].forEach((u) => campaign.upgrades.add(u));
    ['gate_alpha_to_1', 'gate_beta_to_2'].forEach((g) => campaign.unlockedGates.add(g));
    campaign.repairedRelayIds.add('sat_neb_1');
    ['site_kaelen_iv', 'site_vesper_moon', 'sat_cryo_01', 'site_gate_alpha', 'site_nyx_prime', 'site_dyson_relay_ring', 'sat_neb_1'].forEach((id) => campaign.discoveredSiteIds.add(id));
    campaign.surveyDataTB = 1920; campaign.elapsedSeconds = 540;
    api.selectShip('astraea'); api.loadSector(1); api.setCockpit?.(false);
    flight.position.set(-48, 12, 82); flight.yaw = -0.04; campaign.fuel = 108;
    campaign.waypointTarget = { sectorIndex: 1, name: 'Astral Stargate Beta → Amber Singularity', position: [-58, 18, -565] };
    starChart.toggle(true, 1);
    for (let i = 0; i < 8; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'station') {
    campaign.upgrades.add('ramscoop');
    api.selectShip('swiftwing'); api.loadSector(0); api.setCockpit?.(false);
    const rt = api.getSectorRuntime();
    if (rt.satellites[0]) rt.satellites[0].root.position.set(-165, -24, 345);
    campaign.elapsedSeconds = 215;
    recordDiscovery(campaign, 'site_wreck_vanguard', 'Probe Wreck Vanguard-04', 'Salvaged deep-space flight recorder', 150, true);
    campaign.surveyDataTB = 960; campaign.fuel = 94;
    flight.position.set(-252, 22, 515); flight.yaw = 0.25; flight.pitch = 0.02; flight.velocity.set(-14, 1.0, -48);
    flight.inertialDrift = true; flight.compassEnabled = true;
    flight.orbitActive = true; flight.orbitYaw = -0.08; flight.orbitPitch = 0.13; flight.camBias = [-3.6, 1.45, 0.84];
    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position);
    stepSim(0.5);
    for (let i = 0; i < 18; i++) stepSim(1 / 30);
    input.keys.add('KeyD');
    for (let i = 0; i < 5; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'singularity' || shotName === 'end') {
    ['ramscoop', 'drone_overclock', 'corona_carapace'].forEach((u) => campaign.upgrades.add(u));
    api.selectShip('heliopause'); api.loadSector(2); api.setCockpit?.(false);
    const rt = api.getSectorRuntime();
    if (rt.megastructures[0]) rt.megastructures[0].root.position.set(-138, 36, -485);
    if (rt.resourceNodes[0]) rt.resourceNodes[0].root.position.set(68, -14, -215);
    [1, 2, 3, 4].forEach((k) => { if (rt.resourceNodes[k]) { rt.resourceNodes[k].data.remaining = 0; rt.resourceNodes[k].root.visible = false; } });
    campaign.elapsedSeconds = 890;
    ['site_kaelen_iv', 'site_vesper_moon', 'sat_cryo_01', 'site_gate_alpha', 'site_nyx_prime', 'site_dyson_relay_ring', 'sat_neb_1', 'site_gate_beta', 'sat_sing_01'].forEach((id) => campaign.discoveredSiteIds.add(id));
    recordDiscovery(campaign, 'site_pyre_ix', 'Pyre-IX Magma World', 'Mapped volcanic crust fissures', 340, false);
    recordDiscovery(campaign, 'site_amber_singularity', 'Helios-Omega Singularity', 'Sampled relativistic Doppler Hawking disk', 460, true);
    recordDiscovery(campaign, 'site_prime_vault', 'Prime Precursor Vault', 'Unlocked Omega Astrolabe Archive!', 650, true);
    rt.planets.forEach((p) => { p.data.discovered = true; });
    rt.megastructures.forEach((m) => { m.data.discovered = true; });
    campaign.surveyDataTB = 3640; campaign.fuel = 156; campaign.hull = 164;
    flight.position.set(22, -12, -32); flight.yaw = -0.11; flight.pitch = 0.03; flight.velocity.set(12, 0, -56);
    flight.inertialDrift = true; flight.compassEnabled = true;
    flight.orbitActive = true; flight.orbitYaw = -0.05; flight.orbitPitch = 0.13; flight.camBias = [-4.2, 1.55, 0.84];
    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position);
    scanner.emitHolographicScanWave(flight.position, campaign.shipSpec);
    stepSim(0.5);
    for (let i = 0; i < 16; i++) stepSim(1 / 30);
    callouts?.spawn(new THREE.Vector3(-120, 62, -460), '+650 TB · OMEGA ASTROLABE ARCHIVE UNLOCKED', 'gold');
    input.keys.add('KeyA');
    for (let i = 0; i < 4; i++) stepSim(1 / 30);
    droneBay.clearSectorTransient();
    droneBay.toggleDeploy(true, flight.position);
    stepSim(1 / 60);
    return true;
  }
  return false;
}
