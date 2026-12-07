// v3.2 Open-Horizon Free Exploration Mode, Uncharted Deep-Space Frontier Generator (Sector IV+),
// Celestial Spectroscopic Survey Codex & [P] Observatory Free-Cam Controller.

import * as THREE from 'three';
import { ORE_TYPES, PLAYABLE_SHIPS, STAR_SECTORS } from '../config.js';
import { createSeededRng } from '../rng.js';
import { makeDroneUnit } from '../discoveries.js';

export const FRONTIER_ARCHETYPES = [
  {
    code: 'FRONTIER-IV',
    shortName: 'BINARY CORONA REACH',
    name: 'SECTOR IV · HELIOS-TWIN BINARY CORONA',
    skyThemeIndex: 2,
    dataMultiplier: 4.0,
    oreId: 'amber_ore',
    fogColor: 0x180905,
    phenomenon: 'Close-orbiting relativistic accretion binary & magma shepherd world',
  },
  {
    code: 'FRONTIER-V',
    shortName: 'DIAMOND RING NEBULA',
    name: 'SECTOR V · BOREALIS DIAMOND RING NEBULA',
    skyThemeIndex: 0,
    dataMultiplier: 4.2,
    oreId: 'cryo_ore',
    fogColor: 0x041226,
    phenomenon: 'Cryo-diamond ringed super-giant & twin geyser shepherd moons',
  },
  {
    code: 'FRONTIER-VI',
    shortName: 'DYSON RELIC ARCHIVE',
    name: 'SECTOR VI · ORIONIS DYSON RELIC ARCHIVE',
    skyThemeIndex: 1,
    dataMultiplier: 4.5,
    oreId: 'amethyst_ore',
    fogColor: 0x120624,
    phenomenon: 'Nested Precursor Dyson Relay rings & bioluminescent crystal world',
  },
  {
    code: 'FRONTIER-VII',
    shortName: 'VELA MAGNETAR ABYSS',
    name: 'SECTOR VII · VELA MAGNETAR PULSAR ABYSS',
    skyThemeIndex: 2,
    dataMultiplier: 5.0,
    oreId: 'amber_ore',
    fogColor: 0x160708,
    phenomenon: 'High-spin pulsar magnetar jets, Precursor Vault & noble-metal veins',
  },
];

// Synthesize authentic astrophysical spectral profile for any celestial body, ring, belt or Precursor relic
export function buildSpectralCodexEntry(kind, objData, sectorIndex) {
  const id = objData.id || objData.beltId || objData.name;
  let spectralClass = ' Deep-Space Anomaly';
  let temperature = '62 K (-211 °C)';
  let composition = '74% Silicate · 19% Water Ice · 7% Trace Metals';
  let orbitalParams = 'Eccentricity 0.042 · Escape Δv 8.4 km/s';
  let fieldSummary = 'High-albedo orbital body cataloged by shipboard spectrometer.';

  if (objData.kind === 'gas_giant') {
    spectralClass = 'Sudarsky Class II Cryo-Gas Giant + 68-Band Cassini Ring';
    temperature = '92 K (-181 °C) Cloud Tops · 48 K Ice Ring';
    composition = '81.2% H₂ · 16.4% He · 1.9% CH₄ · 0.5% HD Deuterium Ice';
    orbitalParams = `Radius ${objData.radius}u · Ring Span ${objData.ringOuter}u · Slingshot Well ${objData.slingshotRadius}m`;
    fieldSummary = 'Cassini ring division exhibits zero-shadow solar eclipse geometry and rich cryo-deuterium plumes.';
  } else if (objData.kind === 'crystal_planet') {
    spectralClass = 'Silicate-Amethyst Magnetospheric Super-Earth';
    temperature = '168 K (-105 °C) Equatorial Crust';
    composition = '54% Quartz-Amethyst Lattice · 29% Fe-Ni Core · 17% Ionized Ar/Ne Haze';
    orbitalParams = `Radius ${objData.radius}u · Magnetosphere ${objData.slingshotRadius}m`;
    fieldSummary = 'Piezoelectric amethyst crust resonates with ambient nebula ion shear, creating natural slingshot corridors.';
  } else if (objData.kind === 'singularity') {
    spectralClass = 'Kerr-Newman Relativistic Accretion Singularity & Bipolar Pulsar';
    temperature = '2.4 × 10⁷ K Inner Accretion Disk · Doppler Beamed';
    composition = 'Degenerate Event Horizon · Relativistic Electron-Positron Plasma Jet';
    orbitalParams = `Horizon ${objData.radius}u · Accretion Disk ${objData.accretionOuter}u · Gravity ${objData.gravityStrength} G-eq`;
    fieldSummary = 'Extreme frame-dragging enables high-delta-V relativistic slingshots along the outer photon-sphere margin.';
  } else if (objData.kind === 'volcanic_world') {
    spectralClass = 'Tidal-Heated Ultramafic Magma Exoplanet';
    temperature = '1,480 K (1,207 °C) Basaltic Fissures';
    composition = '58% Molten Basalt · 26% Siderophile Fe/Ir · 16% SO₂ Volcanic Plume';
    orbitalParams = `Radius ${objData.radius}u · Tidal Slingshot ${objData.slingshotRadius}m`;
    fieldSummary = 'Gravitational tidal flexing from the nearby singularity sustains global glowing lava rift networks.';
  } else if (objData.kind === 'icy_moon') {
    spectralClass = 'Subsurface-Ocean Cryovolcanic Shepherd Moon';
    temperature = '76 K (-197 °C) Nitrogen-Water Ice Crust';
    composition = '68% Crystalline H₂O Ice · 22% Silicate Core · 10% NH₃ Hydrates';
    orbitalParams = `Radius ${objData.radius}u · Orbital Assist Well ${objData.slingshotRadius}m`;
    fieldSummary = 'Tidal fractures vent purified deuterium frost into the parent giant’s outer ring plane.';
  } else if (kind === 'belt') {
    const isCryo = objData.oreId === 'cryo_ore';
    const isAme = objData.oreId === 'amethyst_ore';
    spectralClass = isCryo ? 'C-Type Cryo-Hydrate Rich Asteroid Cluster'
      : isAme ? 'X-Type Rare-Earth Amethyst Vein Cluster'
      : 'M-Type Superheavy Helios-Gold Asteroid Cluster';
    temperature = isCryo ? '58 K (-215 °C)' : isAme ? '118 K (-155 °C)' : '390 K (+117 °C)';
    composition = isCryo ? '61% H₂O/D₂O Ice · 27% Carbonaceous Chondrite · 12% Cobalt'
      : isAme ? '49% Doped SiO₂ Crystal · 33% Platinum-Group · 18% Ni-Fe'
      : '44% Auric-Iridium Lattice · 38% Hyper-Dense Silicate · 18% Helium-3';
    orbitalParams = `6 Primary Veins + ${objData.rockletCount || 54} Companion Micro-Planetesimals`;
    fieldSummary = 'High-grade crystalline seams confirmed viable for dual-beam particle extraction and autonomous mining pods.';
  } else if (kind === 'megastructure') {
    spectralClass = 'Type-III Kardashev Precursor Metamaterial Megastructure';
    temperature = '2.73 K Cosmic Microwave Equilibrium ( internal core 4,200 K )';
    composition = 'Neutron-Doped Carbon-Obsidian Hull · Phase-Locked Cherenkov Conduits';
    orbitalParams = `Span ${objData.radius * 2}m · Non-Keplerian Station-Keeping`;
    fieldSummary = 'Harmonic glyph lattice stores multi-sector astrometric star-bridge keys and ancient telemetry archives.';
  }

  return {
    id,
    name: objData.name || 'Uncharted Deep-Space Object',
    sectorIndex,
    sectorTag: sectorIndex >= 3 ? `FRONTIER S-${sectorIndex + 1}` : `SECTOR ${sectorIndex + 1}`,
    spectralClass,
    temperature,
    composition,
    orbitalParams,
    fieldSummary,
  };
}

// Deterministic Uncharted Deep-Space Frontier Sector Generator (Sector IV, V, VI, VII...)
export function generateUnchartedFrontierSector(sectorIndex = 3, globalSeed = 20261206, campaign = null) {
  const archIdx = Math.max(0, sectorIndex - 3) % FRONTIER_ARCHETYPES.length;
  const arch = FRONTIER_ARCHETYPES[archIdx];
  const cycleTier = Math.floor(Math.max(0, sectorIndex - 3) / FRONTIER_ARCHETYPES.length);
  const coordLabel = cycleTier > 0 ? `${arch.name} [TIER ${cycleTier + 1}]` : arch.name;

  const rng = createSeededRng(globalSeed + (sectorIndex + 11) * 104729);
  const discoveredIds = campaign ? campaign.discoveredSiteIds : new Set();
  const oreMeta = ORE_TYPES[arch.oreId] || ORE_TYPES.amber_ore;

  const meta = {
    index: sectorIndex,
    id: `uncharted_${sectorIndex}`,
    name: coordLabel,
    shortName: arch.shortName,
    skyThemeIndex: arch.skyThemeIndex,
    dataMultiplier: arch.dataMultiplier,
    oreId: arch.oreId,
    fogColor: arch.fogColor,
    description: arch.phenomenon,
    isUnchartedFrontier: true,
  };

  const layout = {
    sectorIndex,
    meta,
    spawnPos: [0, 18, 310],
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

  // Primary & Companion Wonder Celestials per Frontier Archetype
  if (archIdx === 0) {
    // Binary Corona: Accretion Singularity + Ringed Volcanic Companion
    const singId = `site_frontier_${sectorIndex}_sing`;
    const compId = `site_frontier_${sectorIndex}_pyre`;
    layout.planets.push(
      {
        id: singId,
        name: `Cygnus-${sectorIndex}A Binary Singularity`,
        kind: 'singularity',
        position: [480, 74, -920],
        radius: 175,
        accretionOuter: 650,
        slingshotRadius: 790,
        gravityStrength: 88,
        baseColor: '#ff9e38',
        bandColor: '#fff2c2',
        atmosphereColor: 0xff8c2a,
        dataValue: 520,
        discoveryNote: 'Cataloged binary accretion Hawking spectrum in Uncharted Frontier!',
        discovered: discoveredIds.has(singId),
      },
      {
        id: compId,
        name: `Cygnus-${sectorIndex}B Ringed Magma Giant`,
        kind: 'volcanic_world',
        position: [-860, -32, -520],
        radius: 265,
        ringInner: 360,
        ringOuter: 610,
        ringTilt: [0.28, 0.24, -0.32],
        phaseLightDir: [0.76, 0.32, 0.56],
        slingshotRadius: 580,
        gravityStrength: 62,
        oceanColor: '#180c08',
        baseColor: '#4a2618',
        bandColor: '#b85c32',
        atmosphereColor: 0xff6e2e,
        dataValue: 420,
        discoveryNote: 'Surveyed tidally stripped silicate ring around binary magma giant!',
        discovered: discoveredIds.has(compId),
      }
    );
  } else if (archIdx === 1) {
    // Diamond Ring Nebula: Ringed Ice Super-Giant + Twin Shepherd Moons
    const p1 = `site_frontier_${sectorIndex}_halcyon`;
    const p2 = `site_frontier_${sectorIndex}_shepherd`;
    layout.planets.push(
      {
        id: p1,
        name: `Halcyon-${sectorIndex} Diamond-Ring Supergiant`,
        kind: 'gas_giant',
        position: [-1480, 165, -620],
        radius: 440,
        ringInner: 575,
        ringOuter: 990,
        ringTilt: [0.35, -0.26, 0.30],
        phaseLightDir: [-0.78, 0.34, 0.52],
        slingshotRadius: 880,
        gravityStrength: 68,
        oceanColor: '#122c44',
        baseColor: '#3d769c',
        bandColor: '#c8ecff',
        atmosphereColor: 0x56d8ff,
        dataValue: 480,
        discoveryNote: 'Measured 68-band cryo-diamond Cassini ring refraction!',
        discovered: discoveredIds.has(p1),
      },
      {
        id: p2,
        name: `borealis-${sectorIndex} Shepherd Ice World`,
        kind: 'icy_moon',
        position: [620, -28, -480],
        radius: 168,
        slingshotRadius: 410,
        gravityStrength: 48,
        oceanColor: '#1b354c',
        baseColor: '#6888a4',
        craterColor: '#d2e8f8',
        atmosphereColor: 0x74dcff,
        dataValue: 360,
        discoveryNote: 'Logged subsurface ocean geyser plumes on shepherd moon!',
        discovered: discoveredIds.has(p2),
      }
    );
  } else if (archIdx === 2) {
    // Dyson Relic Archive: Ringed Amethyst Super-Earth + Dyson Relay Ring
    const p1 = `site_frontier_${sectorIndex}_lyra`;
    layout.planets.push({
      id: p1,
      name: `Lyra-${sectorIndex} Bioluminescent Ringed World`,
      kind: 'crystal_planet',
      position: [820, 92, -880],
      radius: 350,
      ringInner: 465,
      ringOuter: 780,
      ringTilt: [0.34, 0.28, -0.30],
      phaseLightDir: [0.78, 0.32, 0.53],
      slingshotRadius: 700,
      gravityStrength: 60,
      oceanColor: '#1a1132',
      baseColor: '#523882',
      bandColor: '#cbb4f6',
      atmosphereColor: 0xb282ff,
      dataValue: 490,
      discoveryNote: 'Recorded crystalline ring harmonic emissions in deep nebula!',
      discovered: discoveredIds.has(p1),
    });
  } else {
    // Magnetar Pulsar Abyss
    const p1 = `site_frontier_${sectorIndex}_vela`;
    layout.planets.push({
      id: p1,
      name: `Vela-${sectorIndex} Magnetar Pulsar Core`,
      kind: 'singularity',
      position: [-420, 88, -900],
      radius: 168,
      accretionOuter: 640,
      slingshotRadius: 780,
      gravityStrength: 94,
      baseColor: '#ffaa42',
      bandColor: '#fff6d6',
      atmosphereColor: 0xff9436,
      dataValue: 580,
      discoveryNote: 'Sampled ultra-intense magnetar dipole plasma harmonics!',
      discovered: discoveredIds.has(p1),
    });
  }

  // Colossal Precursor Wonder Landmark in every Uncharted Frontier
  const megaId = `site_frontier_${sectorIndex}_relic`;
  layout.megastructures.push({
    id: megaId,
    name: archIdx % 2 === 0 ? `Uncharted Dyson Arc Ω-${sectorIndex}` : `Precursor Astrolabe Spire Ω-${sectorIndex}`,
    kind: archIdx % 2 === 0 ? 'dyson_ring' : 'prime_vault',
    position: [rng.range(-190, -85), rng.range(18, 36), -420],
    radius: 215,
    dataValue: 540,
    fuelReward: 50,
    discoveryNote: `Decoded Uncharted Frontier ${arch.code} Precursor astrometric monolith!`,
    discovered: discoveredIds.has(megaId),
  });

  // Two active Stargates: Return Home to Meridian Ark (Sector 0) + Deeper Uncharted Frontier Jump (sectorIndex + 1)!
  layout.stargates.push(
    {
      id: `gate_frontier_${sectorIndex}_home`,
      siteId: `site_frontier_${sectorIndex}_home`,
      name: 'Sanctuary Conduit → Sector I Meridian Ark',
      targetSector: 0,
      position: [-165, 14, 435],
      rotationY: Math.PI - 0.24,
      active: true,
      requiredRelays: 0,
      dataValue: 100,
      discoveryNote: 'Direct wormhole lock back to Meridian Ark Sanctuary.',
      discovered: true,
    },
    {
      id: `gate_frontier_${sectorIndex}_next`,
      siteId: `site_frontier_${sectorIndex}_next`,
      name: `Deep-Horizon Conduit → Uncharted Sector ${sectorIndex + 2}`,
      targetSector: sectorIndex + 1,
      position: [64, 24, -560],
      rotationY: -0.18,
      active: true,
      requiredRelays: 0,
      dataValue: 260,
      discoveryNote: 'Open-Horizon conduit locked onto deeper uncharted coordinates!',
      discovered: true,
    }
  );

  // Deep-Space Anomaly Relay Beacons
  for (let i = 0; i < 2; i++) {
    const sid = `sat_frontier_${sectorIndex}_${i + 1}`;
    layout.satellites.push({
      id: sid,
      name: `Deep-Space Spectral Buoy ${arch.code}-${i + 1}`,
      position: [i === 0 ? -128 : 168, rng.range(-10, 22), -165 - i * 95],
      repaired: Boolean(campaign?.repairedRelayIds?.has(sid)),
      dataValue: 260,
      fuelReward: 36,
      discoveryNote: `Synced ${arch.code} deep-space spectral buoy telemetry!`,
    });
  }

  // Deuterium Plumes + Rich Frontier Asteroid Belts
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    layout.resourceNodes.push({
      id: `res_frontier_${sectorIndex}_${i}`,
      name: 'Deep-Space Deuterium Geyser Plume',
      kind: 'plume',
      color: 0x5ef8ff,
      position: [Math.cos(a) * 195, rng.range(-12, 20), -180 + Math.sin(a) * 150],
      fuelYield: 42,
      dataYield: 140,
      remaining: 1.0,
    });
  }

  for (let b = 0; b < 2; b++) {
    const cx = b === 0 ? -145 : 175;
    const cz = b === 0 ? -95 : -245;
    const rocks = [];
    for (let r = 0; r < 6; r++) {
      const ang = (r / 6) * Math.PI * 2 + rng.range(-0.22, 0.22);
      const rad = r === 0 ? 14 : rng.range(32, 72);
      rocks.push({
        id: `belt_fr_${sectorIndex}_${b}_rk_${r}`,
        beltId: `belt_fr_${sectorIndex}_${b}`,
        name: `${oreMeta.shortName} #${r + 1}`,
        oreId: arch.oreId,
        oreName: oreMeta.name,
        shortName: oreMeta.shortName,
        unitPrice: oreMeta.unitPrice,
        color: oreMeta.color,
        position: [cx + Math.cos(ang) * rad, 14 + rng.range(-10, 10), cz + Math.sin(ang) * rad * 0.82],
        radius: rng.range(12.0, 16.0),
        maxTons: 40,
        remainingTons: 40,
      });
    }
    layout.asteroidBelts.push({
      id: `belt_fr_${sectorIndex}_${b}`,
      name: `${arch.code} ${oreMeta.shortName} Belt ${b === 0 ? 'Alpha' : 'Beta'}`,
      oreId: arch.oreId,
      color: oreMeta.color,
      position: [cx, 14, cz],
      rockletCount: 56,
      rocks,
    });
  }

  // Neutral Deep-Space Patrol Vessels (passive unless provoked in Free Exploration Mode!)
  layout.enemies.push(
    { id: `fr_patrol_${sectorIndex}_1`, name: `Nomad Scout Ω-${sectorIndex}1`, faction: 'sentinel', position: [165, 24, -235], hp: 210, maxHp: 210, dps: 16, rewardCR: 260, rewardTB: 110 },
    { id: `fr_patrol_${sectorIndex}_2`, name: `Vault Watcher Ω-${sectorIndex}2`, faction: 'sentinel', position: [-135, 28, -365], hp: 230, maxHp: 230, dps: 17, rewardCR: 280, rewardTB: 120 }
  );

  return layout;
}

export function createFreeExplorationController({ campaign, notifyToast, setTopBanner, audio, callouts }) {
  if (!campaign.celestialCodex) campaign.celestialCodex = new Map();
  if (campaign.freeExplorationUnlocked === undefined) campaign.freeExplorationUnlocked = false;
  if (campaign.freeExplorationMode === undefined) campaign.freeExplorationMode = false;
  if (campaign.nextFrontierIndex === undefined) campaign.nextFrontierIndex = 3;

  let observatoryActive = false;
  let milestoneChecked = false;
  let savedCampaignFleet = null;

  function grantFreeExplorationLoadout() {
    if (!savedCampaignFleet) {
      savedCampaignFleet = {
        ownedShips: new Set(campaign.ownedShips),
        hangarDrones: campaign.hangarDrones.map((d) => ({ ...d })),
      };
    }
    for (const shipId of Object.keys(PLAYABLE_SHIPS)) {
      campaign.ownedShips.add(shipId);
    }
    // Ensure warehouse has plenty of all 3 drone classes for free experimentation
    for (const dType of ['mining', 'combat', 'repair']) {
      const count = campaign.hangarDrones.filter((d) => d.type === dType).length
        + campaign.equippedDrones.filter((d) => d.type === dType).length;
      for (let k = count; k < 3; k++) {
        campaign.hangarDrones.push(makeDroneUnit(dType));
      }
    }
    campaign.restoreAllAtStation();
  }

  function restoreCampaignLoadout() {
    if (savedCampaignFleet) {
      campaign.ownedShips = new Set(savedCampaignFleet.ownedShips);
      savedCampaignFleet = null;
    }
  }

  return {
    get isFreeMode() { return Boolean(campaign.freeExplorationMode); },
    get isUnlocked() { return Boolean(campaign.freeExplorationUnlocked); },
    get isObservatoryMode() { return observatoryActive; },
    setMode(enableFree, silent = false) {
      const next = typeof enableFree === 'boolean' ? enableFree : !campaign.freeExplorationMode;
      campaign.freeExplorationMode = next;
      if (next) {
        campaign.freeExplorationUnlocked = true;
        grantFreeExplorationLoadout();
        if (!silent) {
          audio?.playDiscoveryChime?.();
          notifyToast?.('OPEN-HORIZON FREE EXPLORATION ACTIVE · ALL 4 VESSELS & DRONES UNLOCKED · PEACEFUL SURVEY & SECTOR IV+ JUMPS READY', 3800);
        }
      } else {
        restoreCampaignLoadout();
        if (!silent) {
          notifyToast?.('CAMPAIGN EXPEDITION MODE RESTORED · STANDARD ECONOMY & COMBAT RULES ACTIVE', 2800);
        }
      }
      return next;
    },
    toggleObservatoryCam(flight, hud, forceFlag) {
      observatoryActive = typeof forceFlag === 'boolean' ? forceFlag : !observatoryActive;
      hud?.setObservatoryMode?.(observatoryActive);
      if (observatoryActive) {
        flight.orbitActive = true;
        notifyToast?.('OBSERVATORY FREE-CAM [P] ACTIVE · DRAG MOUSE TO ORBIT 360° · WHEEL ZOOM · [P] RESTORE HUD', 2200);
      } else {
        flight.orbitActive = false;
        flight.orbitYaw = 0;
      }
      return observatoryActive;
    },
    checkNaturalMilestoneUnlock() {
      if (campaign.freeExplorationUnlocked || milestoneChecked) return false;
      const hitMilestone = campaign.discoveredSiteIds.size >= 6
        || campaign.discoveredSiteIds.has('site_amber_singularity')
        || campaign.discoveredSiteIds.has('site_prime_vault')
        || campaign.ownedShips.has('astraea')
        || campaign.ownedShips.has('heliopause');
      if (hitMilestone) {
        milestoneChecked = true;
        campaign.freeExplorationUnlocked = true;
        audio?.playDiscoveryChime?.();
        setTopBanner?.('★ EXPEDITION MILESTONE ACHIEVED · OPEN-HORIZON FREE EXPLORATION UNLOCKED');
        setTimeout(() => setTopBanner?.(''), 4200);
        return true;
      }
      return false;
    },
    findSpectralSurveyCandidate(shipPos, sectorRuntime) {
      if (!sectorRuntime) return null;
      // Check planets, asteroid belts & megastructures for spectroscopic survey
      for (const p of sectorRuntime.planets) {
        const d = shipPos.distanceTo(p.root.position);
        const surveyR = (p.data.slingshotRadius || p.data.radius * 2.1) + 95;
        if (d <= surveyR && !campaign.celestialCodex.has(p.data.id)) {
          return {
            kind: 'planet',
            obj: p,
            data: p.data,
            pos: p.root.position,
            prompt: `[F] SPECTRAL SURVEY ${p.data.name.toUpperCase()} (+CELESTIAL CODEX)`,
          };
        }
      }
      for (const belt of (sectorRuntime.asteroidBelts || [])) {
        const bPos = new THREE.Vector3().fromArray(belt.data.position);
        if (shipPos.distanceTo(bPos) <= 185 && !campaign.celestialCodex.has(belt.data.id)) {
          return {
            kind: 'belt',
            obj: belt,
            data: belt.data,
            pos: bPos,
            prompt: `[F] SPECTRAL SURVEY ${belt.data.name.toUpperCase()} LATTICE (+CODEX)`,
          };
        }
      }
      for (const m of sectorRuntime.megastructures) {
        if (shipPos.distanceTo(m.root.position) <= m.data.radius + 115 && !campaign.celestialCodex.has(m.data.id)) {
          return {
            kind: 'megastructure',
            obj: m,
            data: m.data,
            pos: m.root.position,
            prompt: `[F] SPECTRAL SURVEY ${m.data.name.toUpperCase()} RELIC (+CODEX)`,
          };
        }
      }
      return null;
    },
    performSpectralSurvey(candidate, sectorIndex) {
      if (!candidate) return null;
      const entry = buildSpectralCodexEntry(candidate.kind, candidate.data, sectorIndex);
      campaign.celestialCodex.set(entry.id, entry);
      const bonusTB = Math.round(95 * (STAR_SECTORS[sectorIndex]?.dataMultiplier || 4.0));
      campaign.surveyDataTB += bonusTB;
      if (candidate.data.id) campaign.discoveredSiteIds.add(candidate.data.id);
      audio?.playDiscoveryChime?.();
      callouts?.spawn(candidate.pos, `SPECTRAL CODEX +${bonusTB} TB · ${entry.name}`, 'gold');
      notifyToast?.(`CODEX LOGGED [${entry.name}]: ${entry.spectralClass} · ${entry.temperature}`, 3600);
      return entry;
    },
    stepAutonomy(dt) {
      this.checkNaturalMilestoneUnlock();
      if (!campaign.freeExplorationMode) return;
      // Self-sustaining Deuterium & Nanite regeneration in Open-Horizon Free Exploration Mode!
      const spec = campaign.shipSpec;
      if (campaign.fuel < spec.maxFuel) {
        campaign.fuel = Math.min(spec.maxFuel, campaign.fuel + 16.0 * dt);
      }
      if ((campaign.shield ?? 0) < spec.maxShield) {
        campaign.shield = Math.min(spec.maxShield, (campaign.shield || 0) + 22.0 * dt);
      }
      if (campaign.hull < spec.maxHull) {
        campaign.hull = Math.min(spec.maxHull, campaign.hull + 14.0 * dt);
      }
    },
  };
}
