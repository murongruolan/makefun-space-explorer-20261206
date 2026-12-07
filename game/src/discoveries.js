// Campaign progression v3.0: Credits (CR), Ore Cargo, Fleet Ownership, Bandwidth Drone Fitting & Tech Upgrades.

import { DRONE_TYPES, ORE_TYPES, PLAYABLE_SHIPS, SHIP_UPGRADES, STAR_SECTORS } from './config.js';

export const TOTAL_DISCOVERY_SITES = 15;
export const EXPEDITION_WINDOW_MAX_SEC = 900;
let nextDroneUid = 1;

// Safely archives volatile unbanked field telemetry at Meridian Ark with a 1.25x return bonus & resets expedition window
export function bankUnbankedSurveyDataAtArk(campaign, bonusMult = 1.25) {
  const raw = Math.max(0, Math.round(campaign.unbankedDataTB || 0));
  const bonusTB = raw > 0 ? Math.round(raw * Math.max(0, bonusMult - 1.0)) : 0;
  if (bonusTB > 0) campaign.surveyDataTB += bonusTB;
  campaign.unbankedDataTB = 0;
  campaign.expeditionWindowSec = EXPEDITION_WINDOW_MAX_SEC;
  campaign.fuelExhaustedGrace = 0;
  return { raw, bonusTB };
}

// Applies 50% unbanked survey data loss when 0-fuel / expired window / hull breach forces Emergency Tug Rescue
export function penalizeUnbankedDataOnRescue(campaign) {
  const raw = Math.max(0, Math.round(campaign.unbankedDataTB || 0));
  const lostTB = Math.round(raw * 0.5);
  if (lostTB > 0) campaign.surveyDataTB = Math.max(0, campaign.surveyDataTB - lostTB);
  campaign.unbankedDataTB = 0;
  campaign.expeditionWindowSec = EXPEDITION_WINDOW_MAX_SEC;
  campaign.fuelExhaustedGrace = 0;
  return { raw, lostTB };
}

export function makeDroneUnit(typeId) {
  const spec = DRONE_TYPES[typeId] || DRONE_TYPES.mining;
  return { uid: `drn_${nextDroneUid++}`, type: spec.id, hp: spec.maxHp, maxHp: spec.maxHp, bandwidth: spec.bandwidth };
}

export function getMaxShieldForCampaign(campaign) {
  return Math.round(campaign.shipSpec.maxShield * (campaign.upgrades.has('corona_carapace') ? 1.25 : 1.0));
}

export function getCargoUsedTons(campaign) {
  const c = campaign.cargoHold;
  return Math.round(((c.cryo_ore || 0) + (c.amethyst_ore || 0) + (c.amber_ore || 0)) * 10) / 10;
}

export function addOreToCargo(campaign, oreId, tons) {
  const cap = campaign.shipSpec.cargoCapTons || campaign.shipSpec.cargoCapacity || 60;
  const free = Math.max(0, cap - getCargoUsedTons(campaign));
  const added = Math.min(free, tons);
  if (added > 0.001) campaign.cargoHold[oreId] = Math.round(((campaign.cargoHold[oreId] || 0) + added) * 10) / 10;
  return added;
}

export function sellOreInMarket(campaign, oreId = null) {
  let earnedCR = 0, soldTons = 0;
  for (const [k, spec] of Object.entries(ORE_TYPES)) {
    if (oreId && k !== oreId) continue;
    const qty = Math.round((campaign.cargoHold[k] || 0) * 10) / 10;
    if (qty > 0.05) {
      earnedCR += Math.round(qty * spec.priceCR);
      soldTons += qty;
      campaign.cargoHold[k] = 0;
    }
  }
  campaign.creditsCR += earnedCR;
  return { earnedCR, soldTons };
}

export function getUsedDroneBandwidth(campaign) {
  return campaign.equippedDrones.reduce((s, d) => s + (DRONE_TYPES[d.type]?.bandwidth || 15), 0);
}

export function trimDronesToShipBandwidth(campaign) {
  const maxBw = campaign.shipSpec.bandwidthMbit, maxSlots = campaign.shipSpec.maxDroneSlots;
  while (campaign.equippedDrones.length > maxSlots || getUsedDroneBandwidth(campaign) > maxBw) {
    const popped = campaign.equippedDrones.pop();
    if (!popped) break;
    popped.hp = popped.maxHp;
    campaign.hangarDrones.push(popped);
  }
}

export function installDroneFromWarehouse(campaign, uid) {
  const idx = campaign.hangarDrones.findIndex((d) => d.uid === uid);
  if (idx < 0) return { ok: false, reason: 'not_found' };
  const unit = campaign.hangarDrones[idx];
  const bw = DRONE_TYPES[unit.type]?.bandwidth || 15;
  if (campaign.equippedDrones.length >= campaign.shipSpec.maxDroneSlots) {
    return { ok: false, reason: 'slots_full' };
  }
  if (getUsedDroneBandwidth(campaign) + bw > campaign.shipSpec.bandwidthMbit) {
    return { ok: false, reason: 'no_bandwidth' };
  }
  campaign.hangarDrones.splice(idx, 1);
  unit.hp = unit.maxHp;
  campaign.equippedDrones.push(unit);
  return { ok: true, unit };
}

export function uninstallDroneToWarehouse(campaign, uid) {
  const idx = campaign.equippedDrones.findIndex((d) => d.uid === uid);
  if (idx < 0) return false;
  const [unit] = campaign.equippedDrones.splice(idx, 1);
  unit.hp = unit.maxHp;
  campaign.hangarDrones.push(unit);
  return true;
}

export function buyDroneToWarehouse(campaign, typeId) {
  const spec = DRONE_TYPES[typeId];
  if (!spec || campaign.creditsCR < spec.costCR) return false;
  campaign.creditsCR -= spec.costCR;
  campaign.hangarDrones.push(makeDroneUnit(typeId));
  return true;
}

export function buyShipInMarket(campaign, shipId) {
  const spec = PLAYABLE_SHIPS[shipId];
  if (!spec) return false;
  if (campaign.ownedShips.has(shipId)) return true;
  if (campaign.creditsCR < spec.costCR) return false;
  campaign.creditsCR -= spec.costCR;
  campaign.ownedShips.add(shipId);
  recordExpeditionDiscovery(campaign, null, `Acquired ${spec.name}`, `Commissioned ${spec.role} into Meridian Ark fleet.`, 0, true);
  return true;
}

export function recordExpeditionDiscovery(campaign, siteId, title, detail, rawDataTB = 0, major = false) {
  if (siteId && campaign.discoveredSiteIds.has(siteId)) return 0;
  if (siteId) campaign.discoveredSiteIds.add(siteId);
  const gainedTB = Math.round(rawDataTB * (STAR_SECTORS[campaign.currentSector]?.dataMultiplier || 1.0) * campaign.shipSpec.dataYieldMult);
  campaign.surveyDataTB += gainedTB;
  if (gainedTB > 0) campaign.unbankedDataTB = (campaign.unbankedDataTB || 0) + gainedTB;
  campaign.discoveryLog.unshift({ cycle: campaign.cycle.toFixed(1), title, detail: gainedTB > 0 ? `${detail} (+${gainedTB} TB)` : detail, major });
  if (campaign.discoveryLog.length > 18) campaign.discoveryLog.length = 18;
  return gainedTB;
}

export function switchPlayableShipAtStation(campaign, nextShipId, forceFree = false) {
  const spec = PLAYABLE_SHIPS[nextShipId];
  if (!spec) return false;
  if (spec.costCR === 0) campaign.ownedShips.add(nextShipId);
  if (!forceFree && !campaign.ownedShips.has(nextShipId)) return false;
  campaign.shipId = spec.id;
  campaign.shipSpec = spec;
  campaign.fuel = spec.maxFuel;
  campaign.hull = spec.maxHull;
  campaign.shield = getMaxShieldForCampaign(campaign);
  trimDronesToShipBandwidth(campaign);
  return true;
}

export function restoreAllAtStation(campaign) {
  campaign.fuel = campaign.shipSpec.maxFuel;
  campaign.hull = campaign.shipSpec.maxHull;
  campaign.shield = getMaxShieldForCampaign(campaign);
  for (const d of campaign.equippedDrones) d.hp = d.maxHp;
  for (const d of campaign.hangarDrones) d.hp = d.maxHp;
}

export function purchaseStationUpgrade(campaign, upgradeId) {
  const upg = SHIP_UPGRADES.find((u) => u.id === upgradeId);
  if (!upg || campaign.upgrades.has(upgradeId) || campaign.surveyDataTB < upg.costTB) return false;
  campaign.surveyDataTB -= upg.costTB;
  campaign.upgrades.add(upgradeId);
  campaign.shield = getMaxShieldForCampaign(campaign);
  recordExpeditionDiscovery(campaign, null, `Installed ${upg.name}`, upg.summary, 0, true);
  return true;
}

export function createExpeditionCampaignState(initialShipId = 'swiftwing') {
  const shipSpec = PLAYABLE_SHIPS[initialShipId] || PLAYABLE_SHIPS.swiftwing;
  const state = {
    shipId: shipSpec.id,
    shipSpec,
    ownedShips: new Set(['swiftwing']),
    creditsCR: 160,
    surveyDataTB: 240,
    unbankedDataTB: 0,
    expeditionWindowSec: EXPEDITION_WINDOW_MAX_SEC,
    fuelExhaustedGrace: 0,
    fuel: shipSpec.maxFuel,
    shield: shipSpec.maxShield,
    hull: shipSpec.maxHull,
    lastHitElapsed: -99,
    cargoHold: { cryo_ore: 0, amethyst_ore: 0, amber_ore: 0 },
    // Starter drone loadout on ESV Swiftwing (1 Mining [25] + 2 Combat [30] + 1 Repair [10] = 65 / 70 Mbit)
    equippedDrones: [makeDroneUnit('mining'), makeDroneUnit('combat'), makeDroneUnit('combat'), makeDroneUnit('repair')],
    // Spare drones waiting in Meridian Ark warehouse for drag-and-drop fitting
    hangarDrones: [makeDroneUnit('mining'), makeDroneUnit('repair')],
    elapsedSeconds: 0,
    cycle: 1.0,
    currentSector: 0,
    upgrades: new Set(),
    discoveredSiteIds: new Set(['site_meridian_ark']),
    repairedRelayIds: new Set(),
    unlockedGates: new Set(['gate_return_0', 'gate_return_1', 'gate_return_home']),
    discoveryLog: [{ cycle: '1.0', title: 'The Meridian Ark Sanctuary', detail: 'Launched in ESV Swiftwing with starter drone wing; sync Relay Sat to open Gate Alpha.', major: false }],
    waypointTarget: null,
    cargoUsedTons() { return getCargoUsedTons(this); },
    cargoFreeTons() { return Math.max(0, (this.shipSpec.cargoCapTons || this.shipSpec.cargoCapacity || 60) - getCargoUsedTons(this)); },
    usedBandwidth() { return getUsedDroneBandwidth(this); },
    addOreToCargo(oreId, tons) { return addOreToCargo(this, oreId, tons); },
    sellOreInMarket(oreId = null) { return sellOreInMarket(this, oreId); },
    installDroneFromWarehouse(uid) { return installDroneFromWarehouse(this, uid); },
    uninstallDroneToWarehouse(uid) { return uninstallDroneToWarehouse(this, uid); },
    buyDroneToWarehouse(typeId) { return { ok: buyDroneToWarehouse(this, typeId) }; },
    buyShipInMarket(shipId) { return { ok: buyShipInMarket(this, shipId) }; },
    restoreAllAtStation() { restoreAllAtStation(this); },
  };
  return state;
}
