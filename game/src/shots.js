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
    campaign.ownedShips.add('astraea');
    api.selectShip('astraea'); api.loadSector(0); api.setCockpit?.(false); api.setBriefing?.(false);
    const rt = api.getSectorRuntime();
    rt.stargates[0]?.ignite();
    if (rt.stargates[0]) rt.stargates[0].root.position.set(18, 66, -520);
    if (rt.megastructures[0]) rt.megastructures[0].root.position.set(-340, -38, -320);
    if (rt.satellites[0]) rt.satellites[0].root.position.set(-260, -18, -180);
    if (rt.resourceNodes[1]) rt.resourceNodes[1].root.position.set(-162, 18, -225);
    if (rt.resourceNodes[0]) rt.resourceNodes[0].root.position.set(192, 22, -375);
    if (rt.resourceNodes[2]) { rt.resourceNodes[2].data.remaining = 0; rt.resourceNodes[2].root.visible = false; }
    campaign.elapsedSeconds = 365.65;
    recordDiscovery(campaign, 'sat_cryo_01', 'Relay Sat-01 Borealis', 'Synced Sector I star-chart & Gate Alpha key', 120, true);
    recordDiscovery(campaign, 'site_gate_alpha', 'Astral Stargate Alpha', 'Fluid vortex open to Sector II (2.0x Data)', 130, true);
    recordDiscovery(campaign, 'site_vesper_moon', 'Vesper Slingshot Well', 'Calibrated +48 m/s orbital gravity assist', 95, false);
    recordDiscovery(campaign, 'site_kaelen_iv', 'Kaelen-IV Ice Giant', 'Mapped Cryo-Deuterium ring plumes', 110, false);
    campaign.surveyDataTB = 1675; campaign.creditsCR = 680; campaign.fuel = 118;
    if (rt.resourceNodes[1]) scanner.scannedIds?.add(rt.resourceNodes[1].data.id);
    if (rt.resourceNodes[0]) scanner.scannedIds?.add(rt.resourceNodes[0].data.id);
    flight.position.set(-84, -22, 54); flight.yaw = -0.06; flight.pitch = 0.04; flight.velocity.set(16, 0, -68);
    flight.inertialDrift = true; flight.compassEnabled = true;
    flight.orbitActive = true; flight.orbitYaw = -0.01; flight.orbitPitch = 0.14; flight.camBias = [7.6, 1.85, 0.86];
    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position, campaign);
    stepSim(0.5);
    for (let i = 0; i < 18; i++) stepSim(1 / 30);
    input.keys.delete('KeyW');
    input.keys.add('KeyA');
    for (let i = 0; i < 7; i++) stepSim(1 / 30);
    if (shotName === 'briefing') api.setBriefing?.(true);
    return true;
  }

  if (shotName === 'hangar' || shotName === 'fitting') {
    campaign.ownedShips.add('astraea');
    campaign.creditsCR = 820;
    campaign.surveyDataTB = 1480;
    campaign.cargoHold.cryo_ore = 24;
    api.selectShip('astraea');
    api.loadSector(0);
    api.enterHangar?.(shotName === 'fitting' ? 'fitting' : 'hangar');
    if (shotName === 'hangar') {
      // Zoom close so hovering ship is razor-sharp while 100m hangar cavern walls exhibit creamy DOF bokeh!
      for (let i = 0; i < 4; i++) api.hangarScene?.onWheelZoom(-1);
    }
    for (let i = 0; i < 20; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'mining') {
    campaign.creditsCR = 540;
    api.selectShip('excavator');
    api.loadSector(0);
    api.setCockpit?.(false);
    const rt = api.getSectorRuntime();
    const belt = rt.asteroidBelts?.[0];
    // Hide companion rocklet cloud overlap right behind camera & frame Excavator carving glowing ore rock!
    const targetRock = belt?.rocks?.[0];
    if (targetRock) {
      targetRock.root.position.set(-178, 12, 18);
      const rp = targetRock.root.position;
      flight.position.set(rp.x + 14, rp.y + 4, rp.z + 44);
      const dx = rp.x - flight.position.x, dy = rp.y - flight.position.y, dz = rp.z - flight.position.z;
      flight.yaw = Math.atan2(-dx, -dz);
      flight.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    }
    flight.velocity.set(-3, 0, -10);
    flight.orbitActive = true;
    flight.orbitYaw = 0.48;
    flight.orbitPitch = 0.22;
    flight.camBias = [2.6, 1.2, 0.88];
    droneBay.toggleDeploy(true, flight.position, campaign);
    input.lmbHeld = true;
    stepSim(0.5);
    for (let i = 0; i < 32; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'overdrive') {
    campaign.unlockedGates.add('gate_alpha_to_1');
    ['sat_cryo_01', 'sat_cryo_02'].forEach((s) => campaign.repairedRelayIds.add(s));
    campaign.ownedShips.add('astraea');
    api.selectShip('astraea'); api.loadSector(0); api.setCockpit?.(false);
    const rt = api.getSectorRuntime();
    rt.stargates[0]?.ignite();
    if (rt.stargates[0]) rt.stargates[0].root.position.set(48, 62, -640);
    if (rt.satellites[0]) { rt.satellites[0].root.position.set(-215, 28, -295); scanner.scannedIds?.add(rt.satellites[0].data.id); }
    campaign.elapsedSeconds = 428.0;
    recordDiscovery(campaign, 'sat_cryo_01', 'Relay Sat-01 Borealis', 'Synced Sector I star-chart & Gate Alpha key', 120, true);
    recordDiscovery(campaign, 'site_gate_alpha', 'Astral Stargate Alpha', 'Fluid vortex open to Sector II (2.0x Data)', 130, true);
    recordDiscovery(campaign, 'site_kaelen_iv', 'Kaelen-IV Ice Giant', 'Mapped Cryo-Deuterium ring plumes', 110, false);
    campaign.surveyDataTB = 2140; campaign.creditsCR = 920; campaign.fuel = 124;
    flight.position.set(-96, -20, 62); flight.yaw = -0.02; flight.pitch = 0.04; flight.velocity.set(98, 4, -446);
    flight.inertialDrift = true; flight.compassEnabled = true; flight.phaseCap = 82;
    flight.orbitActive = true; flight.orbitYaw = 0.12; flight.orbitPitch = 0.18; flight.camBias = [5.8, 1.55, 0.92];
    droneBay.toggleDeploy(true, flight.position, campaign);
    stepSim(0.5);
    api.engageOverdrive?.();
    flight.overdriveVisual = 1.0;
    flight.yaw = -0.32;
    for (let i = 0; i < 14; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'cockpit') {
    campaign.unlockedGates.add('gate_alpha_to_1');
    campaign.repairedRelayIds.add('sat_cryo_01');
    campaign.ownedShips.add('astraea');
    api.selectShip('astraea'); api.loadSector(0); api.setCockpit?.(true);
    const rt = api.getSectorRuntime();
    rt.stargates[0]?.ignite();
    if (rt.stargates[0]) rt.stargates[0].root.position.set(-48, 42, -510);
    if (rt.megastructures[0]) rt.megastructures[0].root.visible = false;
    if (rt.satellites[0]) rt.satellites[0].root.position.set(18, 52, -235);
    if (rt.resourceNodes[0]) { rt.resourceNodes[0].data.remaining = 0; rt.resourceNodes[0].root.visible = false; }
    if (rt.resourceNodes[2]) { rt.resourceNodes[2].data.remaining = 0; rt.resourceNodes[2].root.visible = false; }
    if (rt.asteroidBelts[1]) rt.asteroidBelts[1].root.visible = false;
    campaign.elapsedSeconds = 412.4;
    recordDiscovery(campaign, 'site_kaelen_iv', 'Kaelen-IV Ice Giant', 'Mapped Cryo-Deuterium ring plumes', 110, false);
    recordDiscovery(campaign, 'sat_cryo_01', 'Relay Sat-01 Borealis', 'Synced Sector I star-chart & Gate Alpha key', 120, true);
    recordDiscovery(campaign, 'site_gate_alpha', 'Astral Stargate Alpha', 'Conduit phase-locked to Sector II', 130, true);
    campaign.surveyDataTB = 1890; campaign.creditsCR = 760; campaign.fuel = 119;
    flight.position.set(-18, 4, 24); flight.yaw = -0.12; flight.pitch = 0.05; flight.velocity.set(18, -3.5, -66);
    flight.inertialDrift = true; flight.phaseCap = 92; flight.phaseRechargeFast = true;
    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position, campaign);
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
    campaign.ownedShips.add('astraea');
    campaign.surveyDataTB = 1920; campaign.creditsCR = 980; campaign.elapsedSeconds = 540;
    api.selectShip('astraea'); api.loadSector(1); api.setCockpit?.(false);
    flight.position.set(-148, 28, 36); flight.yaw = -0.04; campaign.fuel = 108;
    campaign.waypointTarget = { sectorIndex: 1, name: 'Astral Stargate Beta → Amber Singularity', position: [-58, 18, -565] };
    starChart.setViewAngles?.(-0.46, 0.58, 1.06);
    starChart.toggle(true, 1);
    for (let i = 0; i < 8; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'singularity' || shotName === 'end') {
    ['ramscoop', 'drone_overclock', 'corona_carapace'].forEach((u) => campaign.upgrades.add(u));
    campaign.ownedShips.add('heliopause');
    api.selectShip('heliopause'); api.loadSector(2); api.setCockpit?.(false);
    const rt = api.getSectorRuntime();
    if (rt.megastructures[0]) rt.megastructures[0].root.position.set(-138, 36, -485);
    campaign.elapsedSeconds = 890;
    ['site_kaelen_iv', 'site_vesper_moon', 'sat_cryo_01', 'site_gate_alpha', 'site_nyx_prime', 'site_dyson_relay_ring', 'sat_neb_1', 'site_gate_beta', 'sat_sing_01'].forEach((id) => campaign.discoveredSiteIds.add(id));
    recordDiscovery(campaign, 'site_pyre_ix', 'Pyre-IX Magma World', 'Mapped volcanic crust fissures', 340, false);
    recordDiscovery(campaign, 'site_amber_singularity', 'Helios-Omega Singularity', 'Sampled relativistic Doppler Hawking disk', 460, true);
    recordDiscovery(campaign, 'site_prime_vault', 'Prime Precursor Vault', 'Unlocked Omega Astrolabe Archive!', 650, true);
    rt.planets.forEach((p) => { p.data.discovered = true; });
    rt.megastructures.forEach((m) => { m.data.discovered = true; });
    campaign.surveyDataTB = 3640; campaign.creditsCR = 1850; campaign.fuel = 156; campaign.hull = 210; campaign.shield = 168;
    flight.position.set(22, -12, -32); flight.yaw = -0.11; flight.pitch = 0.03; flight.velocity.set(12, 0, -56);
    flight.inertialDrift = true; flight.compassEnabled = true;
    flight.orbitActive = true; flight.orbitYaw = -0.05; flight.orbitPitch = 0.13; flight.camBias = [-4.2, 1.55, 0.84];
    // Trigger yellow hexagonal honeycomb shield flare from thermal corona / sentinel skirmish!
    flight.lastShieldHitSeq = 1;
    flight.lastHitWorldPos.set(60, 12, -120);
    input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position, campaign);
    scanner.emitHolographicScanWave(flight.position, campaign.shipSpec);
    stepSim(0.5);
    for (let i = 0; i < 14; i++) stepSim(1 / 30);
    api.shieldRig?.()?.triggerHit(new THREE.Vector3(60, 12, -120));
    stepSim(0.18);
    callouts?.spawn(new THREE.Vector3(-120, 62, -460), '+650 TB · OMEGA ASTROLABE ARCHIVE UNLOCKED', 'gold');
    stepSim(1 / 60);
    return true;
  }
  return false;
}
