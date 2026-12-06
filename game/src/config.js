// Master configuration for HELIOPAUSE: THE THREE GATES — ships, star sectors, upgrades & flight constants.

export const GAME_CONFIG = {
  title: 'HELIOPAUSE: THE THREE GATES', defaultSeed: 20261206, sectorBoundaryRadius: 1650,
  cycleSeconds: 45, scanCooldown: 3.2, scanMaxRadius: 520, scanExpandSpeed: 290,
  dockDistance: 128, gateActivateDistance: 135, gateTransitRadius: 38, droneHarvestRange: 210,
};

export const PLAYABLE_SHIPS = {
  swiftwing: {
    id: 'swiftwing', name: 'ESV SWIFTWING', role: 'INTERCEPTOR SCOUT', keyHint: '1', unlockCostTB: 0,
    length: 14.0, proportions: { w: 1.0, h: 0.36, l: 1.0 }, maxSpeed: 158, thrust: 116, turnRate: 2.35,
    maxFuel: 110, fuelBurnRate: 1.25, slingshotBonus: 1.5, scanRadiusMult: 1.0, dataYieldMult: 1.0,
    maxDrones: 2, maxHull: 100, thermalShieldMult: 1.0,
    palette: { primary: '#d8e4f0', secondary: '#2b3d54', trim: '#29e3ff', emissive: '#42f5ff', plumeIdle: 0x26d8ff, plumeFull: 0x62fbff, plumeBoost: 0xc266ff },
    perkText: 'Forward-swept quad-ion scout: +50% Gravity-Slingshot delta-V, highest agility & -25% fuel burn.',
  },
  astraea: {
    id: 'astraea', name: 'ESV ASTRAEA', role: 'RING-SURVEYOR', keyHint: '2', unlockCostTB: 0,
    length: 15.0, proportions: { w: 0.8, h: 0.75, l: 1.0 }, maxSpeed: 134, thrust: 96, turnRate: 1.92,
    maxFuel: 135, fuelBurnRate: 1.5, slingshotBonus: 1.18, scanRadiusMult: 1.65, dataYieldMult: 1.3,
    maxDrones: 2, maxHull: 120, thermalShieldMult: 1.15,
    palette: { primary: '#eef3f9', secondary: '#1d3152', trim: '#f3be52', emissive: '#4ff2ff', plumeIdle: 0x22beff, plumeFull: 0x52f2ff, plumeBoost: 0x9e72ff },
    perkText: 'Cantilevered sensor-halo flagship: +65% 3D Pulse-Scan radius & +30% Precursor Survey Data.',
  },
  heliopause: {
    id: 'heliopause', name: 'ESV HELIOPAUSE', role: 'DRONE CARRIER', keyHint: '3', unlockCostTB: 0,
    length: 17.5, proportions: { w: 0.42, h: 0.58, l: 1.0 }, maxSpeed: 116, thrust: 86, turnRate: 1.52,
    maxFuel: 185, fuelBurnRate: 1.72, slingshotBonus: 1.1, scanRadiusMult: 1.2, dataYieldMult: 1.15,
    maxDrones: 4, maxHull: 175, thermalShieldMult: 1.85,
    palette: { primary: '#4a5668', secondary: '#232b38', trim: '#ff9d3b', emissive: '#45f0ff', plumeIdle: 0x33bbff, plumeFull: 0x6af7ff, plumeBoost: 0xff8c42 },
    perkText: 'Heavy 6-nozzle expedition cruiser: deploys 4 Autonomous Drones & +85% Singularity thermal shielding.',
  },
};

export const SHIP_UPGRADES = [
  { id: 'ramscoop', name: 'Cryo-Ion Ramscoop Array', costTB: 180, summary: '+120% passive Deuterium scoop in Ice Rings & Violet Nebula clouds, extending deep-rim range.' },
  { id: 'slingshot_nav', name: 'Gravimetric Slingshot Computer', costTB: 240, summary: '+45% planetary gravity-assist speed boost & +25% max cruise velocity across all vessels.' },
  { id: 'drone_overclock', name: 'Autonomous Drone Swarm Uplink', costTB: 300, summary: '+1 extra companion drone on every vessel & +60% laser harvesting / satellite repair speed.' },
  { id: 'corona_carapace', name: 'Precursor Phase-Thermal Shield', costTB: 380, summary: 'Blocks 75% of Ion Storm & Sector III Amber Singularity thermal drain for deep vault runs.' },
];

export const STAR_SECTORS = [
  {
    index: 0, id: 'cryo_veil', name: 'SECTOR I · THE CRYO-VEIL REACH', shortName: 'CRYO-VEIL REACH', dataMultiplier: 1.0,
    skyTop: '#041229', skyMid: '#0b2c52', skyNebulaA: '#1698c9', skyNebulaB: '#2856a8', ambientColor: 0x5c84b4, sunColor: 0xe8f6ff,
    sunDirection: [0.65, 0.48, 0.58], fogColor: 0x051126,
    description: 'Sanctuary orbit around ringed ice giant Kaelen-IV, rich in Cryo-Deuterium plumes & relay satellites.',
  },
  {
    index: 1, id: 'violet_nebula', name: 'SECTOR II · THE VIOLET SHARD NEBULA', shortName: 'VIOLET SHARD NEBULA', dataMultiplier: 2.0,
    skyTop: '#140628', skyMid: '#2d0f4e', skyNebulaA: '#c636b8', skyNebulaB: '#4f3dff', ambientColor: 0x8462ba, sunColor: 0xffd8ff,
    sunDirection: [-0.54, 0.52, 0.66], fogColor: 0x130626,
    description: 'Luminous magenta-violet nebula housing Bioluminescent Crystal clusters, Ion Storms & a broken Dyson Ring.',
  },
  {
    index: 2, id: 'amber_singularity', name: 'SECTOR III · THE AMBER SINGULARITY', shortName: 'AMBER SINGULARITY', dataMultiplier: 3.5,
    skyTop: '#1c0904', skyMid: '#3d1507', skyNebulaA: '#ff8a24', skyNebulaB: '#c92a2a', ambientColor: 0xa66a46, sunColor: 0xffcfa0,
    sunDirection: [0.22, 0.62, -0.75], fogColor: 0x190804,
    description: 'Extreme binary accretion singularity & volcanic Pyre-IX guarding the Prime Precursor Vault.',
  },
];
