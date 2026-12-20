import { describe, expect, it } from 'vitest';
import { VEHICLES, ZOMBIES } from '../core/Constants';
import type { ObstacleData, PlayerState, ZombieData } from '../core/Types';
import {
  computeZombieWeights,
  deriveVehicleStats,
  evaluateObstacleCollisions,
  stepPlayerPhysics,
} from '../systems/PhysicsSystem';

function makePlayer(): PlayerState {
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
    armor: stats.maxArmor,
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

function makeZombie(id: number, archetype: ZombieData['archetype'], side: ZombieData['side']): ZombieData {
  return {
    id,
    archetype,
    state: 'CLINGING',
    side,
    slot: 0,
    x: side === 'left' ? -1.2 : 1.2,
    y: 0.1,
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
    clingTime: 0,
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

describe('PhysicsSystem', () => {
  const stats = deriveVehicleStats(VEHICLES.interceptor, {
    armor: 1,
    engine: 1,
    handling: 1,
    nitro: 1,
  });

  it('weights Brutes much heavier than Runners for rollover torque', () => {
    const runnerWeights = computeZombieWeights([makeZombie(1, 'runner', 'right')]);
    const bruteWeights = computeZombieWeights([makeZombie(2, 'brute', 'right')]);
    expect(bruteWeights.rightWeight).toBeGreaterThan(runnerWeights.rightWeight * 2);
  });

  it('triggers rollover fatal state when heavy asymmetric load persists', () => {
    const player = makePlayer();
    const heavyRight = [
      makeZombie(1, 'brute', 'right'),
      makeZombie(2, 'brute', 'right'),
      makeZombie(3, 'riot', 'right'),
    ];
    let flipped = false;
    for (let i = 0; i < 180; i++) {
      if (
        stepPlayerPhysics(
          player,
          heavyRight,
          { steer: 0, nitro: false, brake: false, biomeSpeedMult: 1, stats },
          1 / 60
        )
      ) {
        flipped = true;
        break;
      }
    }
    expect(flipped).toBe(true);
    expect(player.stability).toBeGreaterThan(0.95);
  });

  it('scrapes clinging zombies when brushing obstacle Scrape Zone without crashing', () => {
    const player = makePlayer();
    const rightZ = makeZombie(10, 'runner', 'right');
    const obstacle: ObstacleData = {
      id: 1,
      type: 'bus',
      x: 2.65, // crashDist is ~0.9 + 1.2 = 2.1; 2.65 is cleanly inside Scrape Zone!
      z: 0,
      width: 2.55,
      length: 9.8,
      height: 2.95,
      destructible: false,
      explosive: false,
      scrapable: true,
      isSupply: false,
      color: '#555',
      active: true,
      scrapedIds: new Set(),
      nearMissed: false,
      hit: false,
    };

    const res = evaluateObstacleCollisions(player, stats, [obstacle], [rightZ]);
    expect(res.crashes.length).toBe(0);
    expect(res.scrapes.length).toBe(1);
    expect(res.scrapes[0].side).toBe('right');
    expect(res.scrapes[0].zombiesScraped[0].id).toBe(10);
  });

  it('registers direct crash damage inside Crash Zone', () => {
    const player = makePlayer();
    const obstacle: ObstacleData = {
      id: 2,
      type: 'sedan',
      x: 0.4,
      z: 0,
      width: 2.1,
      length: 4.5,
      height: 1.45,
      destructible: false,
      explosive: false,
      scrapable: true,
      isSupply: false,
      color: '#555',
      active: true,
      scrapedIds: new Set(),
      nearMissed: false,
      hit: false,
    };

    const res = evaluateObstacleCollisions(player, stats, [obstacle], []);
    expect(res.crashes.length).toBe(1);
    expect(res.crashes[0].damage).toBeGreaterThan(20);
  });

  it('reduces damage and nudges vehicle on glancing edge clip', () => {
    const pDirect = makePlayer();
    const pGlance = makePlayer();
    const makeSedan = (x: number): ObstacleData => ({
      id: 3,
      type: 'sedan',
      x,
      z: 0,
      width: 2.1,
      length: 4.5,
      height: 1.45,
      destructible: false,
      explosive: false,
      scrapable: true,
      isSupply: false,
      color: '#555',
      active: true,
      scrapedIds: new Set(),
      nearMissed: false,
      hit: false,
    });

    const direct = evaluateObstacleCollisions(pDirect, stats, [makeSedan(0.1)], []);
    // crashDist = 2.0*0.44 + 2.1*0.47 = 1.867 => x=1.65 gives overlap ~0.217 (< 0.42 glancing)
    const glance = evaluateObstacleCollisions(pGlance, stats, [makeSedan(1.65)], []);

    expect(direct.crashes.length).toBe(1);
    expect(glance.crashes.length).toBe(1);
    expect(glance.crashes[0].damage).toBeLessThan(direct.crashes[0].damage * 0.55);
    expect(pGlance.vx).toBeLessThan(0);
  });

  it('collects repair_kit pickup with generous lane radius', () => {
    const player = makePlayer();
    const kit: ObstacleData = {
      id: 4,
      type: 'repair_kit',
      x: 1.9,
      z: 0,
      width: 1.35,
      length: 1.15,
      height: 0.95,
      destructible: false,
      explosive: false,
      scrapable: false,
      isSupply: false,
      isRepair: true,
      color: '#fff',
      active: true,
      scrapedIds: new Set(),
      nearMissed: false,
      hit: false,
    };

    const res = evaluateObstacleCollisions(player, stats, [kit], []);
    expect(res.repairs.length).toBe(1);
    expect(res.crashes.length).toBe(0);
    expect(kit.active).toBe(false);
  });

  it('produces dynamic heading yaw, drift angle, and suspension heave when steering', () => {
    const player = makePlayer();
    let maxSuspDelta = 0;
    let maxDrift = 0;
    let maxYaw = 0;
    for (let i = 0; i < 30; i++) {
      stepPlayerPhysics(
        player,
        [],
        { steer: 1, nitro: false, brake: false, biomeSpeedMult: 1, stats },
        1 / 60
      );
      if (Math.abs(player.suspY) > maxSuspDelta) {
        maxSuspDelta = Math.abs(player.suspY);
      }
      if (player.driftAngle > maxDrift) maxDrift = player.driftAngle;
      if (Math.abs(player.yaw) > maxYaw) maxYaw = Math.abs(player.yaw);
    }
    expect(maxYaw).toBeGreaterThan(0.05);
    expect(maxDrift).toBeGreaterThan(0.3);
    expect(maxSuspDelta).toBeGreaterThan(0.002);
  });

  it('pivots front heading before lateral velocity catches up (rear follow inertia)', () => {
    const player = makePlayer();
    for (let i = 0; i < 4; i++) {
      stepPlayerPhysics(
        player,
        [],
        { steer: 1, nitro: false, brake: false, biomeSpeedMult: 1, stats },
        1 / 60
      );
    }
    const travelAngle = -Math.atan2(player.vx, Math.max(18, player.speed));
    // Steering right => heading negative, leading ahead of travelAngle
    expect(player.heading).toBeLessThan(-0.08);
    expect(Math.abs(player.heading)).toBeGreaterThan(Math.abs(travelAngle) + 0.02);
    expect(Math.abs(player.rearSlip)).toBeGreaterThan(0.02);
  });

  it('exhibits underdamped body roll overshoot after releasing steering', () => {
    const player = makePlayer();
    for (let i = 0; i < 18; i++) {
      stepPlayerPhysics(
        player,
        [],
        { steer: 1, nitro: false, brake: false, biomeSpeedMult: 1, stats },
        1 / 60
      );
    }
    const peakSign = Math.sign(player.roll);
    expect(Math.abs(player.roll)).toBeGreaterThan(0.04);
    expect(Math.abs(player.roll)).toBeLessThan(0.13);

    let crossedOpposite = false;
    for (let i = 0; i < 60; i++) {
      stepPlayerPhysics(
        player,
        [],
        { steer: 0, nitro: false, brake: false, biomeSpeedMult: 1, stats },
        1 / 60
      );
      if (Math.sign(player.roll) === -peakSign && Math.abs(player.roll) > 0.01) {
        crossedOpposite = true;
      }
    }
    expect(crossedOpposite).toBe(true);
  });

  it('maintains planted yaw-first turn ratio (yaw >> roll) and never floats chassis off tires', () => {
    const player = makePlayer();
    let maxYaw = 0;
    let maxRoll = 0;
    let maxSuspY = -Infinity;
    for (let i = 0; i < 30; i++) {
      stepPlayerPhysics(
        player,
        [],
        { steer: 1, nitro: false, brake: false, biomeSpeedMult: 1, stats },
        1 / 60
      );
      if (Math.abs(player.yaw) > maxYaw) maxYaw = Math.abs(player.yaw);
      if (Math.abs(player.roll) > maxRoll) maxRoll = Math.abs(player.roll);
      if (player.suspY > maxSuspY) maxSuspY = player.suspY;
    }
    expect(maxYaw).toBeGreaterThan(0.28);
    expect(maxRoll).toBeLessThan(0.12);
    expect(maxYaw).toBeGreaterThan(maxRoll * 2.5);
    expect(maxSuspY).toBeLessThanOrEqual(0.06);
    expect(Math.abs(player.stability)).toBeLessThan(0.001);
  });

  it('achieves weighty muscle-car lane-change agility (crosses 3.5m lane in < 0.72s)', () => {
    const player = makePlayer();
    player.speed = Math.round(stats.maxSpeed * 0.94);
    let maxRoll = 0;
    let timeToCross = Infinity;
    for (let i = 1; i <= 60; i++) {
      stepPlayerPhysics(
        player,
        [],
        { steer: 1, nitro: false, brake: false, biomeSpeedMult: 1, stats },
        1 / 60
      );
      if (Math.abs(player.roll) > maxRoll) maxRoll = Math.abs(player.roll);
      if (player.x >= 3.5) {
        timeToCross = i / 60;
        break;
      }
    }
    expect(timeToCross).toBeLessThan(0.72);
    expect(maxRoll).toBeLessThan(0.12);
  });

  it('squats rear on Nitro (+pitch) and dives nose on braking/crash (-pitch & -suspY)', () => {
    const pNitro = makePlayer();
    for (let i = 0; i < 20; i++) {
      stepPlayerPhysics(
        pNitro,
        [],
        { steer: 0, nitro: true, brake: false, biomeSpeedMult: 1, stats },
        1 / 60
      );
    }
    expect(pNitro.pitch).toBeGreaterThan(0.04);

    const pBrake = makePlayer();
    for (let i = 0; i < 20; i++) {
      stepPlayerPhysics(
        pBrake,
        [],
        { steer: 0, nitro: false, brake: true, biomeSpeedMult: 1, stats },
        1 / 60
      );
    }
    expect(pBrake.pitch).toBeLessThan(-0.04);

    // Direct crash injects strong downward suspension compression & nose dive
    const pCrash = makePlayer();
    const sedan: ObstacleData = {
      id: 99,
      type: 'sedan',
      x: 0.1,
      z: 0,
      width: 2.1,
      length: 4.5,
      height: 1.45,
      destructible: false,
      explosive: false,
      scrapable: true,
      isSupply: false,
      color: '#444',
      active: true,
      scrapedIds: new Set(),
      nearMissed: false,
      hit: false,
    };
    evaluateObstacleCollisions(pCrash, stats, [sedan], []);
    for (let i = 0; i < 6; i++) {
      stepPlayerPhysics(
        pCrash,
        [],
        { steer: 0, nitro: false, brake: false, biomeSpeedMult: 1, stats },
        1 / 60
      );
    }
    expect(pCrash.suspY).toBeLessThan(-0.02);
    expect(pCrash.pitch).toBeLessThan(-0.04);
  });

  it('physically separates player from heavy bus (no ghosting even while invulnerable)', () => {
    const player = makePlayer();
    player.x = 0.9;
    player.invulnTimer = 0.5;
    const bus: ObstacleData = {
      id: 101,
      type: 'bus',
      x: 1.5,
      z: 0,
      width: 2.55,
      length: 9.8,
      height: 2.95,
      destructible: false,
      explosive: false,
      scrapable: true,
      isSupply: false,
      color: '#555',
      active: true,
      scrapedIds: new Set(),
      nearMissed: false,
      hit: true,
    };

    const res = evaluateObstacleCollisions(player, stats, [bus], []);
    // Player must be pushed cleanly out to the left of the bus and emit side grind sparks
    expect(player.x).toBeLessThan(0.9);
    expect(res.sideGrinds.length).toBeGreaterThan(0);
    expect(res.crashes.length).toBe(0);
  });

  it('knocks and spins abandoned sedans out of path on direct slam', () => {
    const player = makePlayer();
    player.x = 0.1;
    const sedan: ObstacleData = {
      id: 102,
      type: 'sedan',
      x: 0.45,
      z: 0,
      width: 2.1,
      length: 4.5,
      height: 1.45,
      destructible: false,
      explosive: false,
      scrapable: true,
      isSupply: false,
      color: '#444',
      active: true,
      scrapedIds: new Set(),
      nearMissed: false,
      hit: false,
    };

    const res = evaluateObstacleCollisions(player, stats, [sedan], []);
    expect(res.crashes.length).toBe(1);
    expect(sedan.knocked).toBe(true);
    expect(Math.abs(sedan.vx ?? 0)).toBeGreaterThan(4);
    expect(sedan.vy ?? 0).toBeGreaterThan(2);
    expect(Math.abs(sedan.spinVel ?? 0)).toBeGreaterThan(1);
  });
});
