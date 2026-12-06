// Campaign progression, Expedition Discovery Log, ship switching & station tech upgrades.

import { PLAYABLE_SHIPS, SHIP_UPGRADES, STAR_SECTORS } from './config.js';

export const TOTAL_DISCOVERY_SITES = 15;

export function createExpeditionCampaignState(initialShipId = 'astraea') {
  const shipSpec = PLAYABLE_SHIPS[initialShipId] || PLAYABLE_SHIPS.astraea;
  return {
    shipId: shipSpec.id,
    shipSpec,
    fuel: shipSpec.maxFuel,
    hull: shipSpec.maxHull,
    surveyDataTB: 240,
    elapsedSeconds: 0,
    cycle: 1.0,
    currentSector: 0,
    upgrades: new Set(),
    discoveredSiteIds: new Set(['site_meridian_ark']),
    repairedRelayIds: new Set(),
    unlockedGates: new Set(['gate_return_0', 'gate_return_1', 'gate_return_home']),
    discoveryLog: [
      {
        cycle: '1.0',
        title: 'The Meridian Ark Sanctuary',
        detail: 'Launched expedition from twin-centrifuge orbital hub; Gate Alpha awaits relay sync.',
        major: false,
      },
    ],
    waypointTarget: null,
  };
}

export function recordExpeditionDiscovery(campaign, siteId, title, detail, rawDataTB = 0, major = false) {
  if (siteId && campaign.discoveredSiteIds.has(siteId)) return 0;
  if (siteId) campaign.discoveredSiteIds.add(siteId);

  const sectorMult = STAR_SECTORS[campaign.currentSector]?.dataMultiplier || 1.0;
  const gainedTB = Math.round(rawDataTB * sectorMult * campaign.shipSpec.dataYieldMult);
  campaign.surveyDataTB += gainedTB;

  campaign.discoveryLog.unshift({
    cycle: campaign.cycle.toFixed(1),
    title,
    detail: gainedTB > 0 ? `${detail} (+${gainedTB} TB)` : detail,
    major,
  });
  if (campaign.discoveryLog.length > 18) campaign.discoveryLog.length = 18;
  return gainedTB;
}

export function switchPlayableShipAtStation(campaign, nextShipId) {
  const spec = PLAYABLE_SHIPS[nextShipId];
  if (!spec) return false;
  campaign.shipId = spec.id;
  campaign.shipSpec = spec;
  campaign.fuel = spec.maxFuel;
  campaign.hull = spec.maxHull;
  return true;
}

export function purchaseStationUpgrade(campaign, upgradeId) {
  const upg = SHIP_UPGRADES.find((u) => u.id === upgradeId);
  if (!upg || campaign.upgrades.has(upgradeId)) return false;
  if (campaign.surveyDataTB < upg.costTB) return false;

  campaign.surveyDataTB -= upg.costTB;
  campaign.upgrades.add(upgradeId);
  recordExpeditionDiscovery(
    campaign,
    null,
    `Installed ${upg.name}`,
    upg.summary,
    0,
    true
  );
  return true;
}
