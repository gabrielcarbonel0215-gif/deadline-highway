import {
  DEFAULT_SETTINGS,
  MAX_UPGRADE_LEVEL,
  MISSION_POOL,
  SAVE_STORAGE_KEY,
  SAVE_VERSION,
  VEHICLES,
  VEHICLE_ORDER,
  WEAPONS,
  WEAPON_ORDER,
  upgradeCost,
} from '../core/Constants';
import type {
  ActiveMission,
  GameSettings,
  MissionDef,
  RunStats,
  SaveData,
  VehicleId,
  VehicleStatKey,
  VehicleUpgradeLevels,
  WeaponId,
  WeaponStatKey,
  WeaponUpgradeLevels,
} from '../core/Types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultVehicleUpgrades(): Record<VehicleId, VehicleUpgradeLevels> {
  const out = {} as Record<VehicleId, VehicleUpgradeLevels>;
  for (const id of VEHICLE_ORDER) {
    out[id] = { armor: 1, engine: 1, handling: 1, nitro: 1 };
  }
  return out;
}

function defaultWeaponUpgrades(): Record<WeaponId, WeaponUpgradeLevels> {
  const out = {} as Record<WeaponId, WeaponUpgradeLevels>;
  for (const id of WEAPON_ORDER) {
    out[id] = { damage: 1, ammo: 1, fireRate: 1 };
  }
  return out;
}

function makeActiveMission(def: MissionDef): ActiveMission {
  return { def, progress: 0, completed: false, claimed: false };
}

export function createInitialSave(): SaveData {
  return {
    version: SAVE_VERSION,
    scrap: 180,
    bestDistance: 0,
    bestScore: 0,
    totalKills: 0,
    totalScrapeKills: 0,
    totalRuns: 0,
    selectedVehicle: 'interceptor',
    selectedWeapon: 'pistol',
    unlockedVehicles: ['interceptor'],
    unlockedWeapons: ['pistol'],
    vehicleUpgrades: defaultVehicleUpgrades(),
    weaponUpgrades: defaultWeaponUpgrades(),
    missions: [
      makeActiveMission(MISSION_POOL[0]),
      makeActiveMission(MISSION_POOL[1]),
      makeActiveMission(MISSION_POOL[2]),
    ],
    missionPoolIndex: 3,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export class ProgressionSystem {
  private data: SaveData;
  private storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
    } else {
      try {
        this.storage = typeof localStorage !== 'undefined' ? localStorage : null;
      } catch {
        this.storage = null;
      }
    }
    this.data = this.load();
  }

  private load(): SaveData {
    const fallback = createInitialSave();
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (!parsed || typeof parsed !== 'object') return fallback;

      const merged: SaveData = {
        ...fallback,
        ...parsed,
        version: SAVE_VERSION,
        scrap: Math.max(0, Number(parsed.scrap) || 0),
        bestDistance: Math.max(0, Number(parsed.bestDistance) || 0),
        bestScore: Math.max(0, Number(parsed.bestScore) || 0),
        totalKills: Math.max(0, Number(parsed.totalKills) || 0),
        totalScrapeKills: Math.max(0, Number(parsed.totalScrapeKills) || 0),
        totalRuns: Math.max(0, Number(parsed.totalRuns) || 0),
        unlockedVehicles: Array.isArray(parsed.unlockedVehicles) && parsed.unlockedVehicles.length > 0
          ? Array.from(new Set(['interceptor' as VehicleId, ...parsed.unlockedVehicles.filter((v): v is VehicleId => v in VEHICLES)]))
          : ['interceptor'],
        unlockedWeapons: Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0
          ? Array.from(new Set(['pistol' as WeaponId, ...parsed.unlockedWeapons.filter((w): w is WeaponId => w in WEAPONS)]))
          : ['pistol'],
        vehicleUpgrades: { ...defaultVehicleUpgrades(), ...(parsed.vehicleUpgrades || {}) },
        weaponUpgrades: { ...defaultWeaponUpgrades(), ...(parsed.weaponUpgrades || {}) },
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        missions: Array.isArray(parsed.missions) && parsed.missions.length > 0
          ? parsed.missions
          : fallback.missions,
      };

      if (!merged.unlockedVehicles.includes(merged.selectedVehicle)) {
        merged.selectedVehicle = 'interceptor';
      }
      if (!merged.unlockedWeapons.includes(merged.selectedWeapon)) {
        merged.selectedWeapon = 'pistol';
      }

      return merged;
    } catch {
      return fallback;
    }
  }

  save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Storage full or disabled — fail silently
    }
  }

  getData(): SaveData {
    return this.data;
  }

  getSettings(): GameSettings {
    return this.data.settings;
  }

  updateSettings(patch: Partial<GameSettings>): void {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
  }

  selectVehicle(id: VehicleId): boolean {
    if (!this.data.unlockedVehicles.includes(id)) return false;
    this.data.selectedVehicle = id;
    this.save();
    return true;
  }

  buyVehicle(id: VehicleId): boolean {
    if (this.data.unlockedVehicles.includes(id)) {
      return this.selectVehicle(id);
    }
    const cost = VEHICLES[id].cost;
    if (this.data.scrap < cost) return false;
    this.data.scrap -= cost;
    this.data.unlockedVehicles.push(id);
    this.data.selectedVehicle = id;
    this.save();
    return true;
  }

  getVehicleUpgradePrice(id: VehicleId, stat: VehicleStatKey): number | null {
    const level = this.data.vehicleUpgrades[id][stat];
    if (level >= MAX_UPGRADE_LEVEL) return null;
    return upgradeCost(VEHICLES[id].upgradeCostBase, level);
  }

  upgradeVehicle(id: VehicleId, stat: VehicleStatKey): boolean {
    if (!this.data.unlockedVehicles.includes(id)) return false;
    const price = this.getVehicleUpgradePrice(id, stat);
    if (price === null || this.data.scrap < price) return false;
    this.data.scrap -= price;
    this.data.vehicleUpgrades[id][stat] += 1;
    this.save();
    return true;
  }

  selectWeapon(id: WeaponId): boolean {
    if (!this.data.unlockedWeapons.includes(id)) return false;
    this.data.selectedWeapon = id;
    this.save();
    return true;
  }

  buyWeapon(id: WeaponId): boolean {
    if (this.data.unlockedWeapons.includes(id)) {
      return this.selectWeapon(id);
    }
    const cost = WEAPONS[id].cost;
    if (this.data.scrap < cost) return false;
    this.data.scrap -= cost;
    this.data.unlockedWeapons.push(id);
    this.data.selectedWeapon = id;
    this.save();
    return true;
  }

  getWeaponUpgradePrice(id: WeaponId, stat: WeaponStatKey): number | null {
    const level = this.data.weaponUpgrades[id][stat];
    if (level >= MAX_UPGRADE_LEVEL) return null;
    return upgradeCost(WEAPONS[id].upgradeCostBase, level);
  }

  upgradeWeapon(id: WeaponId, stat: WeaponStatKey): boolean {
    if (!this.data.unlockedWeapons.includes(id)) return false;
    const price = this.getWeaponUpgradePrice(id, stat);
    if (price === null || this.data.scrap < price) return false;
    this.data.scrap -= price;
    this.data.weaponUpgrades[id][stat] += 1;
    this.save();
    return true;
  }

  getDerivedWeaponStats(id: WeaponId) {
    const base = WEAPONS[id];
    const lvl = this.data.weaponUpgrades[id];
    return {
      ...base,
      damage: Math.round(base.damage * (1 + (lvl.damage - 1) * 0.2)),
      fireRate: +(base.fireRate * (1 + (lvl.fireRate - 1) * 0.11)).toFixed(2),
      magSize: Math.round(base.magSize * (1 + (lvl.ammo - 1) * 0.14)),
      totalAmmo: Math.round(base.totalAmmo * (1 + (lvl.ammo - 1) * 0.24)),
      knockback: base.knockback * (1 + (lvl.damage - 1) * 0.08),
    };
  }

  recordRunEnd(stats: Omit<RunStats, 'newBestDistance' | 'newBestScore' | 'completedMissions'>): RunStats {
    const newBestDistance = stats.distance > this.data.bestDistance;
    const newBestScore = stats.score > this.data.bestScore;

    if (newBestDistance) this.data.bestDistance = Math.round(stats.distance);
    if (newBestScore) this.data.bestScore = Math.round(stats.score);

    this.data.scrap += stats.scrapEarned;
    this.data.totalKills += stats.kills;
    this.data.totalScrapeKills += stats.scrapeKills;
    this.data.totalRuns += 1;

    const biomeIndexMap = { sunset: 0, storm: 1, quarantine: 2, blood_dawn: 3 };
    const biomeIdx = biomeIndexMap[stats.biomeReached];

    const completedMissions: ActiveMission[] = [];
    for (const m of this.data.missions) {
      if (m.completed) continue;
      switch (m.def.type) {
        case 'distance':
          m.progress = Math.max(m.progress, Math.round(stats.distance));
          break;
        case 'kills':
          m.progress += stats.kills;
          break;
        case 'scrape_kills':
          m.progress += stats.scrapeKills;
          break;
        case 'near_miss':
          m.progress += stats.nearMisses;
          break;
        case 'supplies':
          m.progress += stats.suppliesCollected;
          break;
        case 'biome':
          m.progress = Math.max(m.progress, biomeIdx);
          break;
      }
      if (m.progress >= m.def.target) {
        m.progress = m.def.target;
        m.completed = true;
        completedMissions.push(m);
      }
    }

    this.save();
    return {
      ...stats,
      newBestDistance,
      newBestScore,
      completedMissions,
    };
  }

  claimMission(missionId: string): number {
    const idx = this.data.missions.findIndex((m) => m.def.id === missionId);
    if (idx === -1) return 0;
    const m = this.data.missions[idx];
    if (!m.completed || m.claimed) return 0;

    m.claimed = true;
    const reward = m.def.reward;
    this.data.scrap += reward;

    // Replace with next mission in pool
    const nextDef = MISSION_POOL[this.data.missionPoolIndex % MISSION_POOL.length];
    this.data.missionPoolIndex += 1;
    this.data.missions[idx] = makeActiveMission(nextDef);

    this.save();
    return reward;
  }

  addDebugScrap(amount: number): void {
    this.data.scrap += Math.max(0, Math.round(amount));
    this.save();
  }
}
