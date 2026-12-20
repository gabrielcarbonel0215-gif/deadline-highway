import { describe, expect, it } from 'vitest';
import { VEHICLES, ZOMBIES } from '../core/Constants';
import type { PlayerState, ZombieData } from '../core/Types';
import {
  createCompanionState,
  notifyCompanionDamage,
  notifyCompanionManualRepair,
  stepCompanionSystem,
} from '../systems/CompanionSystem';
import { deriveVehicleStats } from '../systems/PhysicsSystem';

function makePlayer(armorRatio = 1): PlayerState {
  const stats = deriveVehicleStats(VEHICLES.interceptor, {
    armor: 1,
    engine: 1,
    handling: 1,
    nitro: 1,
  });
  return {
    x: 0,
    vx: 0,
    speed: 36,
    targetSpeed: 40,
    roll: 0,
    rollVel: 0,
    pitch: 0,
    pitchVel: 0,
    heading: 0,
    rearSlip: 0,
    yaw: 0,
    yawVel: 0,
    driftAngle: 0,
    suspY: 0,
    suspVel: 0,
    steerAngle: 0,
    stability: 0,
    rolloverTimer: 0,
    armor: Math.round(stats.maxArmor * armorRatio),
    maxArmor: stats.maxArmor,
    repairKits: 1,
    repairCooldown: 0,
    nitro: stats.nitroCap,
    nitroCap: stats.nitroCap,
    nitroActive: false,
    ammo: 140,
    magAmmo: 15,
    magSize: 15,
    reloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    invulnTimer: 0,
    hitstopTimer: 0,
    damageFlash: 0,
    combo: 0,
    comboTimer: 0,
    distance: 0,
    score: 0,
    scrapEarned: 0,
    kills: 0,
    scrapeKills: 0,
    nearMisses: 0,
    suppliesCollected: 0,
    maxCombo: 0,
    maxSpeedKmh: 0,
    leftWeight: 0,
    rightWeight: 0,
    hoodWeight: 0,
    clingingCount: 0,
  };
}

function makeClinger(id: number, archetype: ZombieData['archetype'], side: ZombieData['side'], clingTime: number): ZombieData {
  return {
    id,
    archetype,
    state: 'CLINGING',
    side,
    slot: 0,
    x: side === 'left' ? -1.1 : side === 'right' ? 1.1 : 0,
    y: 0.2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    hp: ZOMBIES[archetype].hp,
    maxHp: ZOMBIES[archetype].hp,
    weight: ZOMBIES[archetype].weight,
    stunTimer: 0,
    hitFlash: 0,
    animPhase: 0,
    clingTime,
    active: true,
    facingYaw: 0,
    crouchTimer: 0,
    leapStartX: 0,
    leapStartY: 0,
    leapStartZ: 0,
    leapTargetX: 0,
    leapElapsed: 0,
    leapDuration: 0.36,
    leapPeakY: 1.3,
    missed: false,
  };
}

describe('CompanionSystem (El Mecánico)', () => {
  it('stays in drive mode at full armor with no clinging zombies', () => {
    const comp = createCompanionState();
    const player = makePlayer(1.0);
    const res = stepCompanionSystem(comp, player, [], 1 / 60);
    expect(comp.mode).toBe('drive');
    expect(res.healedHp).toBe(0);
    expect(res.harpoonShot).toBeNull();
    expect(res.emitWeldSpark).toBe(false);
  });

  it('pauses passive welding after crash damage, then steadily repairs below 88%', () => {
    const comp = createCompanionState();
    const player = makePlayer(0.5);
    const startArmor = player.armor;

    notifyCompanionDamage(comp);
    let sawSparkPaused = false;
    for (let i = 0; i < 60; i++) {
      const r = stepCompanionSystem(comp, player, [], 1 / 60);
      if (r.emitWeldSpark) sawSparkPaused = true;
    }
    expect(player.armor).toBe(startArmor);
    expect(sawSparkPaused).toBe(false);

    // Advance past 2.2s damage pause so welding engages
    let sawSpark = false;
    for (let i = 0; i < 240; i++) {
      const r = stepCompanionSystem(comp, player, [], 1 / 60);
      if (r.emitWeldSpark) sawSpark = true;
    }
    expect(player.armor).toBeGreaterThan(startArmor + 10);
    expect(sawSpark).toBe(true);
    expect(comp.mode).toBe('repair');

    // Manual repair burst clears pause immediately
    notifyCompanionDamage(comp);
    notifyCompanionManualRepair(comp);
    const manualRes = stepCompanionSystem(comp, player, [], 1 / 60);
    expect(comp.mode).toBe('repair');
    expect(manualRes.healedHp).toBeGreaterThanOrEqual(0);
  });

  it('fires scrap harpoon at clinging zombies >= 1.1s, stuns/kills, and enforces 6.5s cooldown', () => {
    const comp = createCompanionState();
    const player = makePlayer(1.0);
    const freshRunner = makeClinger(1, 'runner', 'left', 0.4);

    // Too soon (< 1.1s): tracks target side but does not fire yet
    const early = stepCompanionSystem(comp, player, [freshRunner], 1 / 60);
    expect(early.harpoonShot).toBeNull();
    expect(comp.targetSide).toBe('left');
    expect(comp.aimYaw).toBeGreaterThan(0.5);

    // Ready to fire (>= 1.1s)
    freshRunner.clingTime = 1.25;
    const shot = stepCompanionSystem(comp, player, [freshRunner], 1 / 60);
    expect(shot.harpoonShot).not.toBeNull();
    expect(shot.harpoonShot?.damage).toBe(42);
    expect(shot.harpoonShot?.side).toBe('left');
    expect(freshRunner.stunTimer).toBeGreaterThanOrEqual(0.9);
    expect(comp.mode).toBe('shoot');

    // Cooldown prevents immediate second shot even with a Brute clinging
    const brute = makeClinger(2, 'brute', 'right', 2.0);
    const duringCd = stepCompanionSystem(comp, player, [brute], 1 / 60);
    expect(duringCd.harpoonShot).toBeNull();
    expect(comp.harpoonCooldown).toBeGreaterThan(6.0);
  });
});
