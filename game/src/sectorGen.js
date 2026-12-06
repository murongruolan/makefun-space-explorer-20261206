// Procedural & authored 3-Sector spatial layout generator: planets, rich asteroid ore belts, hostiles, stations, relays, relics & stargates.
import { STAR_SECTORS, ORE_TYPES } from './config.js';
import { createSeededRng } from './rng.js';

function makeOreBeltSpec(id, name, oreId, center, rockCount, rockletCount, rng) {
  const oreMeta = ORE_TYPES[oreId] || ORE_TYPES.cryo_ore;
  const rocks = [];
  for (let i = 0; i < rockCount; i++) {
    const ang = (i / rockCount) * Math.PI * 2 + rng.range(-0.28, 0.28);
    const rad = i === 0 ? rng.range(8, 20) : rng.range(30, 74);
    const rx = center[0] + Math.cos(ang) * rad;
    const ry = center[1] + rng.range(-12, 12);
    const rz = center[2] + Math.sin(ang) * rad * 0.82;
    const maxTons = Math.round(rng.range(28, 42));
    rocks.push({
      id: `${id}_rock_${i + 1}`,
      beltId: id,
      name: `${oreMeta.name} #${i + 1}`,
      oreId,
      oreName: oreMeta.name,
      shortName: oreMeta.shortName,
      unitPrice: oreMeta.unitPrice,
      color: oreMeta.color,
      position: [rx, ry, rz],
      radius: rng.range(11.5, 16.0),
      maxTons,
      remainingTons: maxTons,
    });
  }
  return {
    id,
    name,
    oreId,
    color: oreMeta.color,
    position: center,
    rockletCount,
    rocks,
  };
}

export function generateStarSectorLayout(sectorIndex, globalSeed = 20261206, campaignState = null) {
  const sectorMeta = STAR_SECTORS[sectorIndex] || STAR_SECTORS[0];
  const rng = createSeededRng(globalSeed + (sectorIndex + 1) * 7919);
  const discoveredIds = campaignState ? campaignState.discoveredSiteIds : new Set();
  const repairedIds = campaignState ? campaignState.repairedRelayIds : new Set();
  const unlockedGates = campaignState ? campaignState.unlockedGates : new Set(['gate_return_0', 'gate_return_1']);
  const layout = {
    sectorIndex,
    meta: sectorMeta,
    spawnPos: [0, 12, 240],
    spawnYaw: 0,
    station: null,
    planets: [],
    hazards: [],
    stargates: [],
    satellites: [],
    megastructures: [],
    resourceNodes: [],
    asteroidBelts: [],
    enemies: [],
  };

  if (sectorIndex === 0) {
    layout.spawnPos = [-108, 14, 215];
    layout.spawnYaw = -0.22;
    layout.station = {
      id: 'site_meridian_ark',
      name: 'The Meridian Ark',
      kind: 'station',
      position: [-335, 16, 205],
      dockRadius: 245,
      collisionRadius: 112,
      discovered: true,
    };
    layout.planets.push(
      { id: 'site_kaelen_iv', name: 'Kaelen-IV Ringed Ice Giant', kind: 'gas_giant', position: [-1920, 210, -320], radius: 470, ringInner: 610, ringOuter: 1040, ringTilt: [0.32, -0.32, 0.36], phaseLightDir: [-0.80, 0.319, 0.508], slingshotRadius: 920, gravityStrength: 64, oceanColor: '#193247', baseColor: '#4c7591', bandColor: '#bad1de', atmosphereColor: 0x5cc4ff, dataValue: 110, discoveryNote: 'Mapped Cryo-Deuterium ring geysers (+fuel scoop corridor unlocked on chart).', discovered: discoveredIds.has('site_kaelen_iv') },
      { id: 'site_vesper_moon', name: 'Vesper Tidal Ice Moon', kind: 'icy_moon', position: [-650, -36, 155], radius: 145, slingshotRadius: 360, gravityStrength: 46, oceanColor: '#1e344a', baseColor: '#667f96', craterColor: '#c2d5e6', atmosphereColor: 0x6cd3ff, dataValue: 95, discoveryNote: 'Calibrated Vesper slingshot tangent (+free +48 m/s orbital boost toward Gate Alpha).', discovered: discoveredIds.has('site_vesper_moon') }
    );
    layout.stargates.push({
      id: 'gate_alpha_to_1',
      siteId: 'site_gate_alpha',
      name: 'Astral Stargate Alpha → Violet Nebula',
      targetSector: 1,
      position: [-78, 20, -545],
      rotationY: 0.16,
      active: unlockedGates.has('gate_alpha_to_1'),
      requiredRelays: 1,
      dataValue: 130,
      discoveryNote: 'Astral Stargate Alpha phase-locked to Sector II (2.0× Survey Data frontier).',
      discovered: discoveredIds.has('site_gate_alpha'),
    });
    layout.satellites.push(
      { id: 'sat_cryo_01', name: 'Relay Sat-01 Borealis', position: [-138, 12, -135], repaired: repairedIds.has('sat_cryo_01'), dataValue: 120, fuelReward: 24, discoveryNote: 'Relay Sat-01 restored: Sector I telemetry & Gate Alpha ignition key synced!' },
      { id: 'sat_cryo_02', name: 'Relay Sat-02 Perigee', position: [178, -8, -196], repaired: repairedIds.has('sat_cryo_02'), dataValue: 125, fuelReward: 26, discoveryNote: 'Relay Sat-02 online: revealed deep ice-ring Deuterium plumes & probe wreck.' }
    );
    layout.megastructures.push({
      id: 'site_wreck_vanguard',
      name: 'Derelict Survey Probe Vanguard-04',
      kind: 'wreck',
      position: [-112, -14, -365],
      radius: 34,
      dataValue: 150,
      fuelReward: 30,
      discoveryNote: 'Recovered Vanguard-04 black box (+150 TB toward Ramscoop / Slingshot upgrades).',
      discovered: discoveredIds.has('site_wreck_vanguard'),
    });
    // Deuterium ring plumes for ramscoop recharge
    [[68, 8, -165], [156, 18, -288], [-42, 22, -268]].forEach((pos, idx) => {
      layout.resourceNodes.push({
        id: `res_cryo_${idx}`,
        name: 'Cryo-Deuterium Ring Plume',
        kind: 'plume',
        color: 0x4ef6ff,
        position: [pos[0] + rng.range(-10, 10), pos[1], pos[2] + rng.range(-10, 10)],
        fuelYield: 28,
        dataYield: 45,
        remaining: 1.0,
      });
    });
    // Rich Cryo-Ice Asteroid Ore Belts
    layout.asteroidBelts.push(
      makeOreBeltSpec('belt_cryo_alpha', 'Cryo-Ice Rich Belt Alpha', 'cryo_ore', [-198, 12, 42], 6, 54, rng),
      makeOreBeltSpec('belt_cryo_beta', 'Cryo-Ice Rich Belt Beta', 'cryo_ore', [108, 14, -195], 6, 52, rng)
    );
    // Sector I Outlaw Raiders
    layout.enemies.push(
      { id: 'raider_s0_1', name: 'Outlaw Skiff R-01', faction: 'raider', position: [-225, 22, -55], hp: 105, maxHp: 105, dps: 10, rewardCR: 95, rewardTB: 35 },
      { id: 'raider_s0_2', name: 'Outlaw Raider R-02', faction: 'raider', position: [122, 18, -205], hp: 115, maxHp: 115, dps: 11, rewardCR: 105, rewardTB: 40 },
      { id: 'raider_s0_3', name: 'Scavenger Interceptor R-03', faction: 'raider', position: [-105, 4, -345], hp: 120, maxHp: 120, dps: 12, rewardCR: 115, rewardTB: 45 }
    );
  } else if (sectorIndex === 1) {
    layout.spawnPos = [0, 12, 290];
    layout.planets.push({
      id: 'site_nyx_prime',
      name: 'Nyx-Prime Amethyst World',
      kind: 'crystal_planet',
      position: [840, 82, -920],
      radius: 340,
      ringInner: 450,
      ringOuter: 740,
      ringTilt: [0.32, 0.30, -0.34],
      phaseLightDir: [0.79, 0.31, 0.52],
      slingshotRadius: 680,
      gravityStrength: 58,
      oceanColor: '#1c1330',
      baseColor: '#4c3875',
      bandColor: '#baa6e0',
      atmosphereColor: 0xa878ff,
      dataValue: 190,
      discoveryNote: 'Charted Nyx-Prime amethyst magnetosphere (high-speed bypass around Ion Storm!).',
      discovered: discoveredIds.has('site_nyx_prime'),
    });
    layout.hazards.push({ id: 'haz_ion_storm_1', name: 'Violet Ion-Shear Storm Pocket', kind: 'ion_storm', position: [44, 8, -135], radius: 135, dps: 7.5 });
    layout.megastructures.push({
      id: 'site_dyson_relay_ring',
      name: 'Precursor Dyson Relay Arc',
      kind: 'dyson_ring',
      position: [-265, 28, -385],
      radius: 255,
      dataValue: 320,
      fuelReward: 38,
      discoveryNote: 'Decoded Precursor Dyson glyphs (+320 TB & unlocked Astral Stargate Beta!).',
      discovered: discoveredIds.has('site_dyson_relay_ring'),
    });
    layout.stargates.push(
      { id: 'gate_return_0', siteId: 'site_gate_return_0', name: 'Return Conduit → Sector I Sanctuary', targetSector: 0, position: [0, 12, 430], rotationY: Math.PI, active: true, requiredRelays: 0, dataValue: 80, discoveryNote: 'Return telemetry locked to Meridian Ark sanctuary.', discovered: true },
      { id: 'gate_beta_to_2', siteId: 'site_gate_beta', name: 'Astral Stargate Beta → Amber Singularity', targetSector: 2, position: [-58, 18, -565], rotationY: -0.26, active: unlockedGates.has('gate_beta_to_2'), requiredRelays: 1, dataValue: 220, discoveryNote: 'Stargate Beta energized: Singularity frontier (3.5× Data) now reachable!', discovered: discoveredIds.has('site_gate_beta') }
    );
    [[-168, 12, -98, 'Telemetry Array Lyra-1'], [210, -10, -145, 'Telemetry Array Lyra-2'], [165, 28, -355, 'Dyson Overwatch Beacon']].forEach(([x, y, z, name], i) => {
      const id = `sat_neb_${i + 1}`;
      layout.satellites.push({ id, name, position: [x, y, z], repaired: repairedIds.has(id), dataValue: 185, fuelReward: 28, discoveryNote: `${name} synced: Nebula crystal veins & Gate Beta phase harmonics mapped.` });
    });
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + 0.45, dist = 215;
      layout.resourceNodes.push({
        id: `res_neb_${i}`,
        name: 'Ionized Deuterium Nebula Vent',
        kind: 'plume',
        color: 0x4ef6ff,
        position: [Math.cos(angle) * dist, rng.range(-12, 18), -155 + Math.sin(angle) * dist * 0.75],
        fuelYield: 32,
        dataYield: 95,
        remaining: 1.0,
      });
    }
    layout.asteroidBelts.push(
      makeOreBeltSpec('belt_amethyst_alpha', 'Amethyst Rich Belt Alpha', 'amethyst_ore', [-142, 14, -162], 6, 56, rng),
      makeOreBeltSpec('belt_amethyst_beta', 'Amethyst Rich Belt Beta', 'amethyst_ore', [188, 10, -218], 6, 56, rng)
    );
    layout.enemies.push(
      { id: 'raider_s1_1', name: 'Corsair Fang C-01', faction: 'corsair', position: [-148, 22, -168], hp: 165, maxHp: 165, dps: 14, rewardCR: 165, rewardTB: 60 },
      { id: 'raider_s1_2', name: 'Corsair Fang C-02', faction: 'corsair', position: [192, 16, -225], hp: 165, maxHp: 165, dps: 14, rewardCR: 165, rewardTB: 60 },
      { id: 'raider_s1_3', name: 'Dyson Marauder C-03', faction: 'corsair', position: [-215, 30, -340], hp: 185, maxHp: 185, dps: 16, rewardCR: 190, rewardTB: 70 },
      { id: 'raider_s1_4', name: 'Nebula Stalker C-04', faction: 'corsair', position: [86, 18, -385], hp: 175, maxHp: 175, dps: 15, rewardCR: 175, rewardTB: 65 }
    );
  } else {
    layout.spawnPos = [-95, 16, 295];
    layout.spawnYaw = 0.18;
    layout.planets.push(
      { id: 'site_amber_singularity', name: 'Helios-Omega Accretion Singularity & Pulsar', kind: 'singularity', position: [450, 64, -910], radius: 165, accretionOuter: 620, slingshotRadius: 760, gravityStrength: 92, thermalRadius: 560, baseColor: '#ff962e', bandColor: '#fff0b8', atmosphereColor: 0xff8826, dataValue: 460, discoveryNote: 'Sampled Helios-Omega event-horizon Hawking spectrum (+460 TB & extreme slingshot arc!).', discovered: discoveredIds.has('site_amber_singularity') },
      { id: 'site_pyre_ix', name: 'Pyre-IX Volcanic Magma World', kind: 'volcanic_world', position: [-820, -45, 240], radius: 230, slingshotRadius: 510, gravityStrength: 58, oceanColor: '#140b09', baseColor: '#362019', bandColor: '#6b402d', atmosphereColor: 0xff6b2b, dataValue: 340, discoveryNote: 'Mapped Pyre-IX tectonic magma fissures (+340 TB deep-crust telemetry).', discovered: discoveredIds.has('site_pyre_ix') }
    );
    layout.hazards.push({ id: 'haz_corona_3', name: 'Singularity Relativistic Thermal Corona', kind: 'thermal_corona', position: [450, 64, -910], radius: 560, dps: 11.5 });
    layout.megastructures.push({
      id: 'site_prime_vault',
      name: 'The Prime Precursor Astrolabe Vault',
      kind: 'prime_vault',
      position: [-72, 22, -455],
      radius: 205,
      dataValue: 650,
      fuelReward: 55,
      discoveryNote: 'UNLOCKED PRIME PRECURSOR VAULT: +650 TB Omega Archive & full 3-Gate star-bridge!',
      discovered: discoveredIds.has('site_prime_vault'),
    });
    layout.stargates.push(
      { id: 'gate_return_home', siteId: 'site_gate_home', name: 'Sanctuary Conduit → Sector I Meridian Ark', targetSector: 0, position: [-168, 12, 435], rotationY: Math.PI - 0.25, active: true, requiredRelays: 0, dataValue: 120, discoveryNote: 'Direct Meridian Ark return conduit active.', discovered: true },
      { id: 'gate_return_1', siteId: 'site_gate_nebula_back', name: 'Nebula Conduit → Sector II Violet Shard', targetSector: 1, position: [216, 12, 390], rotationY: Math.PI + 0.3, active: true, requiredRelays: 0, dataValue: 120, discoveryNote: 'Sector II cross-conduit active.', discovered: true }
    );
    layout.satellites.push(
      { id: 'sat_sing_01', name: 'Horizon Grav-Buoy Omega-1', position: [-72, 14, -140], repaired: repairedIds.has('sat_sing_01'), dataValue: 290, fuelReward: 35, discoveryNote: 'Grav-Buoy Omega-1 stabilized: safe slingshot corridor plotted around Singularity!' },
      { id: 'sat_sing_02', name: 'Vault Sentinel Probe Omega-2', position: [74, 20, -268], repaired: repairedIds.has('sat_sing_02'), dataValue: 310, fuelReward: 35, discoveryNote: 'Sentinel Probe Omega-2 linked: Prime Precursor Vault harmonic seals lowered!' }
    );
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + 0.6;
      layout.resourceNodes.push({
        id: `res_sing_${i}`,
        name: 'Relativistic Plasma Plume',
        kind: 'plume',
        color: 0x5ef8ff,
        position: [-40 + Math.cos(angleOrFallback(ang)) * 205, rng.range(-14, 22), -225 + Math.sin(ang) * 160],
        fuelYield: 40,
        dataYield: 165,
        remaining: 1.0,
      });
    }
    layout.asteroidBelts.push(
      makeOreBeltSpec('belt_amber_alpha', 'Helios God-Ore Belt Alpha', 'amber_ore', [-168, 18, -198], 6, 58, rng),
      makeOreBeltSpec('belt_amber_beta', 'Helios God-Ore Belt Beta', 'amber_ore', [255, 22, -268], 6, 58, rng)
    );
    layout.enemies.push(
      { id: 'sentinel_s2_1', name: 'Precursor Sentinel Ω-01', faction: 'sentinel', position: [-126, 24, -192], hp: 235, maxHp: 235, dps: 18, rewardCR: 275, rewardTB: 105 },
      { id: 'sentinel_s2_2', name: 'Precursor Sentinel Ω-02', faction: 'sentinel', position: [132, 26, -262], hp: 235, maxHp: 235, dps: 18, rewardCR: 275, rewardTB: 105 },
      { id: 'sentinel_s2_3', name: 'Vault Warden Ω-03', faction: 'sentinel', position: [-68, 28, -415], hp: 270, maxHp: 270, dps: 21, rewardCR: 320, rewardTB: 125 },
      { id: 'sentinel_s2_4', name: 'Horizon Interceptor Ω-04', faction: 'sentinel', position: [48, 22, -355], hp: 245, maxHp: 245, dps: 19, rewardCR: 290, rewardTB: 110 }
    );
  }
  return layout;
}

function angleOrFallback(a) { return Number.isFinite(a) ? a : 0; }
