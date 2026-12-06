// Deterministic ?shot= showcase staging helper for real 1280x800 WebGL browser screenshots.

export function parseShotQueryParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot') || '';
  const seed = Number(params.get('seed') || 20261206) || 20261206;
  return { shot, seed, isShotMode: Boolean(shot) };
}

export function applyDeterministicShotStaging(shotName, api) {
  if (!shotName || !api) return false;
  const { campaign, flight, input, droneBay, scanner, starChart, recordDiscovery, stepSim } = api;

  if (shotName === 'cover' || shotName === 'start') {
    campaign.unlockedGates.add('gate_alpha_to_1');
    ['sat_cryo_01', 'sat_cryo_02'].forEach((s) => campaign.repairedRelayIds.add(s));
    campaign.discoveredSiteIds.add('site_wreck_vanguard');
    api.selectShip('astraea');
    api.loadSector(0);
    const rt = api.getSectorRuntime();
    rt.stargates[0]?.ignite();
    if (rt.resourceNodes[1]) rt.resourceNodes[1].root.position.set(22, 2, -238);
    if (rt.resourceNodes[0]) rt.resourceNodes[0].root.position.set(174, 12, -315);
    if (rt.resourceNodes[3]) rt.resourceNodes[3].root.position.set(248, 22, -372);
    [2, 4].forEach((k) => { if (rt.resourceNodes[k]) { rt.resourceNodes[k].data.remaining = 0; rt.resourceNodes[k].root.visible = false; } });

    campaign.elapsedSeconds = 365.65;
    recordDiscovery(campaign, 'sat_cryo_01', 'Relay Sat-01 Borealis', 'Synced Sector I star-chart & Gate Alpha key', 120, true);
    recordDiscovery(campaign, 'site_gate_alpha', 'Astral Stargate Alpha', 'Fluid vortex open to Sector II (2.0x Data)', 130, true);
    recordDiscovery(campaign, 'site_vesper_moon', 'Vesper Slingshot Well', 'Calibrated +48 m/s orbital gravity assist', 95, false);
    recordDiscovery(campaign, 'site_kaelen_iv', 'Kaelen-IV Ice Giant', 'Mapped Cryo-Deuterium ring plumes', 110, false);
    campaign.surveyDataTB = 1675;
    campaign.fuel = 118;

    flight.position.set(18, 15, -136); flight.yaw = -0.48; flight.pitch = 0.02; flight.velocity.set(21, 0, -48);
    flight.orbitActive = true; flight.orbitYaw = 0.07; flight.orbitPitch = 0.13; input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position);
    scanner.emitHolographicScanWave(flight.position, campaign.shipSpec);
    for (let i = 0; i < 25; i++) stepSim(1 / 30);
    input.keys.add('KeyA');
    for (let i = 0; i < 5; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'chart' || shotName === 'play') {
    ['ramscoop', 'slingshot_nav'].forEach((u) => campaign.upgrades.add(u));
    ['gate_alpha_to_1', 'gate_beta_to_2'].forEach((g) => campaign.unlockedGates.add(g));
    campaign.repairedRelayIds.add('sat_neb_1');
    ['site_kaelen_iv', 'site_vesper_moon', 'sat_cryo_01', 'site_gate_alpha', 'site_nyx_prime', 'site_dyson_relay_ring', 'sat_neb_1'].forEach((id) => campaign.discoveredSiteIds.add(id));
    campaign.surveyDataTB = 1920; campaign.elapsedSeconds = 540;
    api.selectShip('astraea'); api.loadSector(1);
    flight.position.set(-48, 12, 82); flight.yaw = -0.35; campaign.fuel = 108;
    campaign.waypointTarget = { sectorIndex: 1, name: 'Astral Stargate Beta → Amber Singularity', position: [148, 18, -428] };
    starChart.toggle(true, 1);
    for (let i = 0; i < 8; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'station') {
    campaign.upgrades.add('ramscoop');
    api.selectShip('swiftwing'); api.loadSector(0);
    const rt = api.getSectorRuntime();
    if (rt.satellites[0]) rt.satellites[0].root.position.set(-122, 9, 134);
    campaign.elapsedSeconds = 215;
    recordDiscovery(campaign, 'site_wreck_vanguard', 'Probe Wreck Vanguard-04', 'Salvaged deep-space flight recorder', 150, true);
    campaign.surveyDataTB = 960; campaign.fuel = 94;
    flight.position.set(-98, -5, 234); flight.yaw = 0.44; flight.pitch = 0.03; flight.velocity.set(-19, 1.2, -39);
    flight.orbitActive = true; flight.orbitYaw = 0.08; flight.orbitPitch = 0.24; input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position);
    for (let i = 0; i < 25; i++) stepSim(1 / 30);
    input.keys.add('KeyD');
    for (let i = 0; i < 5; i++) stepSim(1 / 30);
    return true;
  }

  if (shotName === 'singularity' || shotName === 'end') {
    ['ramscoop', 'drone_overclock', 'corona_carapace'].forEach((u) => campaign.upgrades.add(u));
    api.selectShip('heliopause'); api.loadSector(2);
    const rt = api.getSectorRuntime();
    if (rt.resourceNodes[0]) rt.resourceNodes[0].root.position.set(14, 15, -218);
    campaign.elapsedSeconds = 890;
    ['site_kaelen_iv', 'site_vesper_moon', 'sat_cryo_01', 'site_gate_alpha', 'site_nyx_prime', 'site_dyson_relay_ring', 'sat_neb_1', 'site_gate_beta', 'sat_sing_01'].forEach((id) => campaign.discoveredSiteIds.add(id));
    recordDiscovery(campaign, 'site_pyre_ix', 'Pyre-IX Magma World', 'Mapped volcanic crust fissures', 340, false);
    recordDiscovery(campaign, 'site_amber_singularity', 'Helios-Omega Singularity', 'Sampled relativistic Hawking disk', 460, true);
    recordDiscovery(campaign, 'site_prime_vault', 'Prime Precursor Vault', 'Unlocked Omega Astrolabe Archive!', 650, true);
    rt.planets.forEach((p) => { p.data.discovered = true; });
    rt.megastructures.forEach((m) => { m.data.discovered = true; });
    campaign.surveyDataTB = 3640; campaign.fuel = 148; campaign.hull = 152;
    flight.position.set(34, 24, -88); flight.yaw = -0.24; flight.pitch = -0.02; flight.velocity.set(12, 0, -52);
    flight.orbitActive = true; flight.orbitYaw = 0.08; flight.orbitPitch = 0.14; input.keys.add('KeyW');
    droneBay.toggleDeploy(true, flight.position);
    scanner.emitHolographicScanWave(flight.position, campaign.shipSpec);
    for (let i = 0; i < 24; i++) stepSim(1 / 30);
    input.keys.add('KeyA');
    for (let i = 0; i < 5; i++) stepSim(1 / 30);
    return true;
  }
  return false;
}
