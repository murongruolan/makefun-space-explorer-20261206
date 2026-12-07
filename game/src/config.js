// Master configuration for HELIOPAUSE: THE THREE GATES v3.0 — 4 vessels, 3 drone classes, ore market, combat & sectors.

export const GAME_CONFIG = {
  title: 'HELIOPAUSE: THE THREE GATES', defaultSeed: 20261206, sectorBoundaryRadius: 2800,
  cycleSeconds: 45, scanCooldown: 3.2, scanMaxRadius: 720, scanExpandSpeed: 420,
  dockDistance: 255, gateActivateDistance: 225, gateTransitRadius: 94,
  droneControlRange: 450, shieldRechargeDelay: 4.5, miningCollectRadius: 30,
};

export const ORE_TYPES = {
  cryo_ore: { id: 'cryo_ore', name: 'Cryo-Ice Ore', shortName: 'Cryo-Ice Ore', sectorIndex: 0, priceCR: 15, unitPrice: 15, color: 0x58ccff },
  amethyst_ore: { id: 'amethyst_ore', name: 'Amethyst Crystal Ore', shortName: 'Amethyst Ore', sectorIndex: 1, priceCR: 38, unitPrice: 38, color: 0xc866ff },
  amber_ore: { id: 'amber_ore', name: 'Helios Gold-Ore', shortName: 'Helios Gold-Ore', sectorIndex: 2, priceCR: 85, unitPrice: 85, color: 0xffaa38 },
};

export const DRONE_TYPES = {
  mining: {
    id: 'mining', name: 'Mining Drone', shortName: 'Mining Drone',
    bandwidth: 25, maxHp: 70, oreCapTons: 8, orePodCapacity: 8, costCR: 60, priceCR: 60, color: 0x38d8ff,
    summary: '25 Mbit · 8t Pod · Precision laser extraction & autonomous cargo shuttle',
  },
  combat: {
    id: 'combat', name: 'Combat Drone', shortName: 'Combat Drone',
    bandwidth: 15, maxHp: 90, dps: 24, costCR: 75, priceCR: 75, color: 0xff6848,
    summary: '15 Mbit · 24 DPS · High-agility escort & automatic threat interception',
  },
  repair: {
    id: 'repair', name: 'Repair Drone', shortName: 'Repair Drone',
    bandwidth: 10, maxHp: 60, healShield: 7.5, healHull: 4.5, costCR: 55, priceCR: 55, color: 0x2eff98,
    summary: '10 Mbit · Continuous emerald nanite beam restoring shield & hull armor',
  },
};

export const PLAYABLE_SHIPS = {
  swiftwing: {
    id: 'swiftwing', name: 'ESV SWIFTWING', role: 'INTERCEPTOR SCOUT', keyHint: '1', costCR: 0, priceCR: 0, length: 18.5, hullCode: 'ESV-01',
    proportions: { w: 0.37, h: 0.16, l: 1.0 },
    maxSpeed: 162, thrust: 118, turnRate: 2.35, maxFuel: 115, fuelBurnRate: 1.2,
    maxShield: 115, maxHull: 105, cargoCapTons: 48, cargoCapacity: 48, bandwidthMbit: 70, droneBandwidth: 70, maxDroneSlots: 5, maxDrones: 5,
    weaponType: 'pulse_cannon', weaponName: 'Twin Ion Pulse Cannon', weaponLabel: 'Twin Ion Pulse Cannon (48 DPS)', weaponDps: 48,
    slingshotBonus: 1.5, scanRadiusMult: 1.1, dataYieldMult: 1.0, thermalShieldMult: 1.0,
    palette: { primary: '#bfc6ce', secondary: '#232830', trim: '#4ea8bd', emissive: '#ffd9a0', plumeIdle: 0x2268d8, plumeFull: 0x72ecff, plumeBoost: 0x9cd8ff },
    perkText: 'High-velocity recon interceptor: Twin Ion Pulse Cannons + 70 Mbit drone bus (up to 5 drones).',
  },
  excavator: {
    id: 'excavator', name: 'ESV EXCAVATOR', role: 'MINING BARGE', keyHint: '2', costCR: 0, priceCR: 0, length: 26.0, hullCode: 'ESV-04',
    proportions: { w: 0.40, h: 0.28, l: 1.0 },
    maxSpeed: 122, thrust: 92, turnRate: 1.68, maxFuel: 160, fuelBurnRate: 1.35,
    maxShield: 155, maxHull: 160, cargoCapTons: 180, cargoCapacity: 180, bandwidthMbit: 50, droneBandwidth: 50, maxDroneSlots: 3, maxDrones: 3,
    weaponType: 'mining_beam', weaponName: 'Blue Particle Mining Beam', weaponLabel: 'Blue Particle Mining Beam (0 Overheat)', weaponDps: 0,
    slingshotBonus: 1.12, scanRadiusMult: 1.25, dataYieldMult: 1.1, thermalShieldMult: 1.3,
    palette: { primary: '#9aa4ae', secondary: '#252b33', trim: '#d6922e', emissive: '#ffd9a0', plumeIdle: 0x2268d8, plumeFull: 0x72ecff, plumeBoost: 0x98dcff },
    perkText: 'Free industrial mining barge (0 CR): Zero-overheat Twin Particle Mining Beams + 180t hold + 50 Mbit bus.',
  },
  astraea: {
    id: 'astraea', name: 'ESV ASTRAEA', role: 'RING-SURVEYOR', keyHint: '3', costCR: 450, priceCR: 450, length: 24.0, hullCode: 'ESV-02',
    proportions: { w: 0.37, h: 0.34, l: 1.0 },
    maxSpeed: 138, thrust: 98, turnRate: 1.92, maxFuel: 140, fuelBurnRate: 1.45,
    maxShield: 150, maxHull: 130, cargoCapTons: 80, cargoCapacity: 80, bandwidthMbit: 50, droneBandwidth: 50, maxDroneSlots: 3, maxDrones: 3,
    weaponType: 'phase_laser', weaponName: 'Coherent Phase Laser', weaponLabel: 'Coherent Phase Laser (96 DPS)', weaponDps: 56,
    slingshotBonus: 1.2, scanRadiusMult: 1.65, dataYieldMult: 1.35, thermalShieldMult: 1.2,
    palette: { primary: '#c2c9d1', secondary: '#232830', trim: '#c49344', emissive: '#ffd9a0', plumeIdle: 0x2268d8, plumeFull: 0x72ecff, plumeBoost: 0x98ccff },
    perkText: 'Cantilevered-ring survey frigate (450 CR): Coherent Phase Laser + 65% scan radius & +35% survey yield.',
  },
  heliopause: {
    id: 'heliopause', name: 'ESV HELIOPAUSE', role: 'DRONE CARRIER', keyHint: '4', costCR: 1100, priceCR: 1100, length: 34.0, hullCode: 'ESV-03',
    proportions: { w: 0.36, h: 0.30, l: 1.0 },
    maxSpeed: 118, thrust: 88, turnRate: 1.55, maxFuel: 190, fuelBurnRate: 1.65,
    maxShield: 240, maxHull: 210, cargoCapTons: 125, cargoCapacity: 125, bandwidthMbit: 70, droneBandwidth: 70, maxDroneSlots: 5, maxDrones: 5,
    weaponType: 'heavy_salvo', weaponName: 'Heavy Plasma + Seeker Missiles', weaponLabel: 'Heavy Plasma + Seeker Missiles', weaponDps: 84,
    slingshotBonus: 1.1, scanRadiusMult: 1.25, dataYieldMult: 1.2, thermalShieldMult: 1.85,
    palette: { primary: '#4a525d', secondary: '#20252c', trim: '#cc823a', emissive: '#ffd9a0', plumeIdle: 0x2268d8, plumeFull: 0x72ecff, plumeBoost: 0x9adfff },
    perkText: 'Heavy 6-nozzle expedition carrier (1,100 CR): Heavy Plasma + Seeker Missiles + 70 Mbit 5-drone wing.',
  },
};

export const SHIP_UPGRADES = [
  { id: 'ramscoop', name: 'Cryo-Ion Ramscoop Array', costTB: 180, summary: '+120% passive Deuterium scoop in Ice Rings & Violet Nebula clouds.' },
  { id: 'slingshot_nav', name: 'Gravimetric Slingshot Computer', costTB: 240, summary: '+45% planetary gravity-assist speed boost & +25% max cruise velocity.' },
  { id: 'drone_overclock', name: 'Autonomous Drone Swarm Uplink', costTB: 300, summary: '+35% drone mining yield, laser repair speed & combat fire rate.' },
  { id: 'corona_carapace', name: 'Precursor Phase-Thermal Shield', costTB: 380, summary: 'Blocks 75% of Ion Storm & Sector III Singularity thermal drain + 25% max shield.' },
];

export const STAR_SECTORS = [
  {
    index: 0, id: 'cryo_veil', name: 'SECTOR I · THE CRYO-VEIL REACH', shortName: 'CRYO-VEIL REACH', dataMultiplier: 1.0, oreId: 'cryo_ore',
    skyTop: '#041229', skyMid: '#0b2c52', skyNebulaA: '#1698c9', skyNebulaB: '#2856a8', ambientColor: 0x5c84b4, sunColor: 0xe8f6ff,
    sunDirection: [0.65, 0.48, 0.58], fogColor: 0x051126,
    description: 'Sanctuary orbit around ringed ice giant Kaelen-IV, rich in Cryo-Ice Asteroid Belts & Outlaw Scouts.',
  },
  {
    index: 1, id: 'violet_nebula', name: 'SECTOR II · THE VIOLET SHARD NEBULA', shortName: 'VIOLET SHARD NEBULA', dataMultiplier: 2.0, oreId: 'amethyst_ore',
    skyTop: '#140628', skyMid: '#2d0f4e', skyNebulaA: '#c636b8', skyNebulaB: '#4f3dff', ambientColor: 0x8462ba, sunColor: 0xffd8ff,
    sunDirection: [-0.54, 0.52, 0.66], fogColor: 0x130626,
    description: 'Luminous magenta-violet nebula housing Amethyst Ore Belts, Corsair Raiders & a broken Dyson Ring.',
  },
  {
    index: 2, id: 'amber_singularity', name: 'SECTOR III · THE AMBER SINGULARITY', shortName: 'AMBER SINGULARITY', dataMultiplier: 3.5, oreId: 'amber_ore',
    skyTop: '#1c0904', skyMid: '#3d1507', skyNebulaA: '#ff8a24', skyNebulaB: '#c92a2a', ambientColor: 0xa66a46, sunColor: 0xffcfa0,
    sunDirection: [0.22, 0.62, -0.75], fogColor: 0x190804,
    description: 'Binary accretion singularity & Helios God-Ore Belts guarded by Precursor Sentinels & Prime Vault.',
  },
];
