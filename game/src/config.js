// Master configuration for HELIOPAUSE: THE THREE GATES — ships, star sectors, upgrades & flight constants.

export const GAME_CONFIG = {
  title: 'HELIOPAUSE: THE THREE GATES', defaultSeed: 20261206, sectorBoundaryRadius: 2800,
  cycleSeconds: 45, scanCooldown: 3.2, scanMaxRadius: 720, scanExpandSpeed: 420,
  dockDistance: 245, gateActivateDistance: 225, gateTransitRadius: 94, droneHarvestRange: 250,
};

export const PLAYABLE_SHIPS = {
  swiftwing: {
    id: 'swiftwing', name: 'ESV SWIFTWING', role: 'INTERCEPTOR SCOUT', keyHint: '1', unlockCostTB: 0, length: 6.6, hullCode: 'ESV-01', proportions: { w: 0.37, h: 0.16, l: 1.0 },
    maxSpeed: 158, thrust: 116, turnRate: 2.35, maxFuel: 110, fuelBurnRate: 1.25, slingshotBonus: 1.5, scanRadiusMult: 1.0, dataYieldMult: 1.0, maxDrones: 2, maxHull: 100, thermalShieldMult: 1.0,
    palette: { primary: '#bfc6ce', secondary: '#232830', trim: '#4ea8bd', emissive: '#ffd9a0', plumeIdle: 0x2ab8e6, plumeFull: 0x6cecff, plumeBoost: 0x9cd8ff },
    perkText: 'Forward-swept quad-ion scout: +50% Gravity-Slingshot delta-V, highest agility & -25% fuel burn.',
  },
  astraea: {
    id: 'astraea', name: 'ESV ASTRAEA', role: 'RING-SURVEYOR', keyHint: '2', unlockCostTB: 0, length: 7.4, hullCode: 'ESV-02', proportions: { w: 0.37, h: 0.34, l: 1.0 },
    maxSpeed: 134, thrust: 96, turnRate: 1.92, maxFuel: 135, fuelBurnRate: 1.5, slingshotBonus: 1.18, scanRadiusMult: 1.65, dataYieldMult: 1.3, maxDrones: 2, maxHull: 120, thermalShieldMult: 1.15,
    palette: { primary: '#c2c9d1', secondary: '#232830', trim: '#c49344', emissive: '#ffd9a0', plumeIdle: 0x2cb4e8, plumeFull: 0x66e8ff, plumeBoost: 0x98ccff },
    perkText: 'Cantilevered truss-halo flagship: +65% 3D Pulse-Scan radius & +30% Precursor Survey Data.',
  },
  heliopause: {
    id: 'heliopause', name: 'ESV HELIOPAUSE', role: 'DRONE CARRIER', keyHint: '3', unlockCostTB: 0, length: 8.4, hullCode: 'ESV-03', proportions: { w: 0.36, h: 0.30, l: 1.0 },
    maxSpeed: 116, thrust: 86, turnRate: 1.52, maxFuel: 185, fuelBurnRate: 1.72, slingshotBonus: 1.1, scanRadiusMult: 1.2, dataYieldMult: 1.15, maxDrones: 4, maxHull: 175, thermalShieldMult: 1.85,
    palette: { primary: '#4a525d', secondary: '#20252c', trim: '#cc823a', emissive: '#ffd9a0', plumeIdle: 0x33b8ee, plumeFull: 0x6af0ff, plumeBoost: 0xffaa58 },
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
