import { describe, expect, it } from 'vitest';
import { ProgressionSystem, type StorageLike } from '../systems/ProgressionSystem';

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('ProgressionSystem', () => {
  it('persists upgrades, vehicle unlocks, and mission claims across reload', () => {
    const store = memoryStorage();
    const prog = new ProgressionSystem(store);
    prog.addDebugScrap(1500);

    expect(prog.buyVehicle('nomad')).toBe(true);
    expect(prog.getData().selectedVehicle).toBe('nomad');

    const beforeArmor = prog.getData().vehicleUpgrades.nomad.armor;
    expect(prog.upgradeVehicle('nomad', 'armor')).toBe(true);
    expect(prog.getData().vehicleUpgrades.nomad.armor).toBe(beforeArmor + 1);

    const summary = prog.recordRunEnd({
      distance: 1350,
      score: 4800,
      scrapEarned: 320,
      kills: 18,
      scrapeKills: 4,
      nearMisses: 6,
      suppliesCollected: 2,
      maxCombo: 7,
      maxSpeedKmh: 192,
      biomeReached: 'storm',
      reason: 'wrecked',
      durationSec: 52,
    });

    expect(summary.newBestDistance).toBe(true);
    expect(summary.completedMissions.length).toBeGreaterThanOrEqual(2);

    const firstDone = summary.completedMissions[0].def.id;
    const reward = prog.claimMission(firstDone);
    expect(reward).toBeGreaterThan(0);

    // Reload from same storage and verify persistence
    const reloaded = new ProgressionSystem(store);
    expect(reloaded.getData().selectedVehicle).toBe('nomad');
    expect(reloaded.getData().bestDistance).toBe(1350);
    expect(reloaded.getData().vehicleUpgrades.nomad.armor).toBe(beforeArmor + 1);
  });
});
