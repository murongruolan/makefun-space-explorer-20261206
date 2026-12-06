// Procedural & authored 3-Sector spatial layout generator: planets, slingshot wells, stations, relays, relics & stargates.

import { STAR_SECTORS } from './config.js';
import { createSeededRng } from './rng.js';

export function generateStarSectorLayout(sectorIndex, globalSeed = 20261206, campaignState = null) {
  const sectorMeta = STAR_SECTORS[sectorIndex] || STAR_SECTORS[0];
  const rng = createSeededRng(globalSeed + (sectorIndex + 1) * 7919);
  const discoveredIds = campaignState ? campaignState.discoveredSiteIds : new Set();
  const repairedIds = campaignState ? campaignState.repairedRelayIds : new Set();
  const unlockedGates = campaignState ? campaignState.unlockedGates : new Set(['gate_return_0', 'gate_return_1']);

  const layout = {
    sectorIndex, meta: sectorMeta, spawnPos: [0, 12, 240], spawnYaw: 0,
    station: null, planets: [], hazards: [], stargates: [], satellites: [], megastructures: [], resourceNodes: [],
  };

  if (sectorIndex === 0) {
    layout.spawnPos = [-92, 14, 178]; layout.spawnYaw = -0.22;
    layout.station = { id: 'site_meridian_ark', name: 'The Meridian Ark', kind: 'station', position: [-182, 8, 108], dockRadius: 128, collisionRadius: 48, discovered: true };
    layout.planets.push(
      { id: 'site_kaelen_iv', name: 'Kaelen-IV Ringed Ice Giant', kind: 'gas_giant', position: [330, 52, -590], radius: 172, ringInner: 228, ringOuter: 410, ringTilt: [0.38, -0.18, 0.28], slingshotRadius: 340, gravityStrength: 58, baseColor: '#1b8ab8', bandColor: '#7be7ff', atmosphereColor: 0x3ad8ff, dataValue: 110, discoveryNote: 'Mapped Cryo-Deuterium ring geysers (+fuel scoop corridor unlocked on chart).', discovered: discoveredIds.has('site_kaelen_iv') },
      { id: 'site_vesper_moon', name: 'Vesper Tidal Ice Moon', kind: 'icy_moon', position: [-238, -16, -235], radius: 50, slingshotRadius: 145, gravityStrength: 42, baseColor: '#8fb4d4', craterColor: '#3f5a78', atmosphereColor: 0x6cd3ff, dataValue: 95, discoveryNote: 'Calibrated Vesper slingshot tangent (+free +48 m/s orbital boost toward Gate Alpha).', discovered: discoveredIds.has('site_vesper_moon') }
    );
    layout.stargates.push({ id: 'gate_alpha_to_1', siteId: 'site_gate_alpha', name: 'Astral Stargate Alpha → Violet Nebula', targetSector: 1, position: [86, 16, -355], rotationY: -0.2, active: unlockedGates.has('gate_alpha_to_1'), requiredRelays: 1, dataValue: 130, discoveryNote: 'Astral Stargate Alpha phase-locked to Sector II (2.0× Survey Data frontier).', discovered: discoveredIds.has('site_gate_alpha') });
    layout.satellites.push(
      { id: 'sat_cryo_01', name: 'Relay Sat-01 Borealis', position: [-34, 15, -72], repaired: repairedIds.has('sat_cryo_01'), dataValue: 120, fuelReward: 24, discoveryNote: 'Relay Sat-01 restored: Sector I telemetry & Gate Alpha ignition key synced!' },
      { id: 'sat_cryo_02', name: 'Relay Sat-02 Perigee', position: [158, -6, -172], repaired: repairedIds.has('sat_cryo_02'), dataValue: 125, fuelReward: 26, discoveryNote: 'Relay Sat-02 online: revealed deep ice-ring Deuterium plumes & probe wreck.' }
    );
    layout.megastructures.push({ id: 'site_wreck_vanguard', name: 'Derelict Survey Probe Vanguard-04', kind: 'wreck', position: [-88, -12, -332], radius: 26, dataValue: 150, fuelReward: 30, discoveryNote: 'Recovered Vanguard-04 black box (+150 TB toward Ramscoop / Slingshot upgrades).', discovered: discoveredIds.has('site_wreck_vanguard') });
    [[56, 8, -148], [132, 18, -262], [-118, 4, -155], [212, 24, -338], [-28, 22, -248]].forEach((pos, idx) => {
      layout.resourceNodes.push({ id: `res_cryo_${idx}`, name: idx % 2 === 0 ? 'Cryo-Deuterium Ring Plume' : 'Azure Ice-Shard Cluster', kind: idx % 2 === 0 ? 'plume' : 'crystal', color: idx % 2 === 0 ? 0x4ef6ff : 0x58b8ff, position: [pos[0] + rng.range(-12, 12), pos[1], pos[2] + rng.range(-12, 12)], fuelYield: 28, dataYield: 45, remaining: 1.0 });
    });
  } else if (sectorIndex === 1) {
    layout.spawnPos = [0, 12, 255];
    layout.planets.push({ id: 'site_nyx_prime', name: 'Nyx-Prime Amethyst World', kind: 'crystal_planet', position: [325, 38, -410], radius: 118, ringInner: 156, ringOuter: 255, ringTilt: [-0.34, 0.24, -0.22], slingshotRadius: 245, gravityStrength: 52, baseColor: '#5c2d91', bandColor: '#ef6dff', atmosphereColor: 0xd95cff, dataValue: 190, discoveryNote: 'Charted Nyx-Prime amethyst magnetosphere (high-speed bypass around Ion Storm!).', discovered: discoveredIds.has('site_nyx_prime') });
    layout.hazards.push({ id: 'haz_ion_storm_1', name: 'Violet Ion-Shear Storm Pocket', kind: 'ion_storm', position: [36, 8, -112], radius: 118, dps: 7.5 });
    layout.megastructures.push({ id: 'site_dyson_relay_ring', name: 'Precursor Dyson Relay Arc', kind: 'dyson_ring', position: [-152, 22, -252], radius: 145, dataValue: 320, fuelReward: 38, discoveryNote: 'Decoded Precursor Dyson glyphs (+320 TB & unlocked Astral Stargate Beta!).', discovered: discoveredIds.has('site_dyson_relay_ring') });
    layout.stargates.push(
      { id: 'gate_return_0', siteId: 'site_gate_return_0', name: 'Return Conduit → Sector I Sanctuary', targetSector: 0, position: [0, 10, 338], rotationY: Math.PI, active: true, requiredRelays: 0, dataValue: 80, discoveryNote: 'Return telemetry locked to Meridian Ark sanctuary.', discovered: true },
      { id: 'gate_beta_to_2', siteId: 'site_gate_beta', name: 'Astral Stargate Beta → Amber Singularity', targetSector: 2, position: [148, 18, -428], rotationY: -0.28, active: unlockedGates.has('gate_beta_to_2'), requiredRelays: 1, dataValue: 220, discoveryNote: 'Stargate Beta energized: Singularity frontier (3.5× Data) now reachable!', discovered: discoveredIds.has('site_gate_beta') }
    );
    [[-158, 12, -88, 'Telemetry Array Lyra-1'], [182, -10, -152, 'Telemetry Array Lyra-2'], [-92, 28, -388, 'Dyson Overwatch Beacon']].forEach(([x, y, z, name], i) => {
      const id = `sat_neb_${i + 1}`;
      layout.satellites.push({ id, name, position: [x, y, z], repaired: repairedIds.has(id), dataValue: 185, fuelReward: 28, discoveryNote: `${name} synced: Nebula crystal veins & Gate Beta phase harmonics mapped.` });
    });
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + 0.35, dist = 165 + (i % 3) * 85;
      layout.resourceNodes.push({ id: `res_neb_${i}`, name: 'Bioluminescent Amethyst Cluster', kind: 'crystal', color: i % 2 === 0 ? 0xe956ff : 0x4ef6ff, position: [Math.cos(angle) * dist, rng.range(-18, 24), -140 + Math.sin(angle) * dist * 0.75], fuelYield: 32, dataYield: 95, remaining: 1.0 });
    }
  } else {
    layout.spawnPos = [-95, 16, 260]; layout.spawnYaw = 0.18;
    layout.planets.push(
      { id: 'site_amber_singularity', name: 'Helios-Omega Accretion Singularity & Pulsar', kind: 'singularity', position: [168, 34, -418], radius: 62, accretionOuter: 238, slingshotRadius: 292, gravityStrength: 86, thermalRadius: 228, baseColor: '#ff962e', bandColor: '#fff0b8', atmosphereColor: 0xff8826, dataValue: 460, discoveryNote: 'Sampled Helios-Omega event-horizon Hawking spectrum (+460 TB & extreme slingshot arc!).', discovered: discoveredIds.has('site_amber_singularity') },
      { id: 'site_pyre_ix', name: 'Pyre-IX Volcanic Magma World', kind: 'volcanic_world', position: [-255, -18, -238], radius: 78, slingshotRadius: 186, gravityStrength: 54, baseColor: '#2d1a16', bandColor: '#ff5d1c', atmosphereColor: 0xff6b2b, dataValue: 340, discoveryNote: 'Mapped Pyre-IX tectonic magma fissures (+340 TB deep-crust telemetry).', discovered: discoveredIds.has('site_pyre_ix') }
    );
    layout.hazards.push({ id: 'haz_corona_3', name: 'Singularity Relativistic Thermal Corona', kind: 'thermal_corona', position: [168, 34, -418], radius: 235, dps: 11.5 });
    layout.megastructures.push({ id: 'site_prime_vault', name: 'The Prime Precursor Astrolabe Vault', kind: 'prime_vault', position: [-48, 18, -362], radius: 95, dataValue: 650, fuelReward: 55, discoveryNote: 'UNLOCKED PRIME PRECURSOR VAULT: +650 TB Omega Archive & full 3-Gate star-bridge!', discovered: discoveredIds.has('site_prime_vault') });
    layout.stargates.push(
      { id: 'gate_return_home', siteId: 'site_gate_home', name: 'Sanctuary Conduit → Sector I Meridian Ark', targetSector: 0, position: [-148, 12, 342], rotationY: Math.PI - 0.25, active: true, requiredRelays: 0, dataValue: 120, discoveryNote: 'Direct Meridian Ark return conduit active.', discovered: true },
      { id: 'gate_return_1', siteId: 'site_gate_nebula_back', name: 'Nebula Conduit → Sector II Violet Shard', targetSector: 1, position: [196, 12, 298], rotationY: Math.PI + 0.3, active: true, requiredRelays: 0, dataValue: 120, discoveryNote: 'Sector II cross-conduit active.', discovered: true }
    );
    layout.satellites.push(
      { id: 'sat_sing_01', name: 'Horizon Grav-Buoy Omega-1', position: [-65, 14, -125], repaired: repairedIds.has('sat_sing_01'), dataValue: 290, fuelReward: 35, discoveryNote: 'Grav-Buoy Omega-1 stabilized: safe slingshot corridor plotted around Singularity!' },
      { id: 'sat_sing_02', name: 'Vault Sentinel Probe Omega-2', position: [62, 20, -245], repaired: repairedIds.has('sat_sing_02'), dataValue: 310, fuelReward: 35, discoveryNote: 'Sentinel Probe Omega-2 linked: Prime Precursor Vault harmonic seals lowered!' }
    );
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + 0.6;
      layout.resourceNodes.push({ id: `res_sing_${i}`, name: 'Solar-Amber Hyper-Crystal Vein', kind: i % 2 === 0 ? 'crystal' : 'plume', color: i % 2 === 0 ? 0xffaa38 : 0x5ef8ff, position: [-40 + Math.cos(ang) * 185, rng.range(-14, 22), -205 + Math.sin(ang) * 145], fuelYield: 40, dataYield: 165, remaining: 1.0 });
    }
  }
  return layout;
}
