import { describe, expect, it } from 'vitest';
import {
  createLogicalZombieSpawn,
  getLocalClingAnchor,
  stepZombieLogic,
} from '../systems/ZombieLogic';

describe('ZombieLogic (Parabolic Leaps, Side Consistency, Dodge & Roadkill)', () => {
  it('spawns zombies far ahead along highway shoulders (never popping beside the car)', () => {
    for (let i = 0; i < 40; i++) {
      const z = createLogicalZombieSpawn({
        id: i,
        archetype: i % 5 === 0 ? 'leaper' : 'runner',
        playerX: 0,
        obstacles: [],
      });
      expect(z.z).toBeLessThanOrEqual(-90);
    }
  });

  it('always leaps from the left shoulder to the LEFT door and right to RIGHT door', () => {
    const leftZ = createLogicalZombieSpawn({
      id: 1,
      archetype: 'runner',
      playerX: 0,
      obstacles: [],
    });
    leftZ.x = -3.4;
    leftZ.z = -9.0;

    const evL = stepZombieLogic(leftZ, {
      dt: 1 / 60,
      playerX: 0,
      playerSpeed: 30,
      vehicleWidth: 2.05,
      vehicleLength: 4.55,
      nitroActive: false,
      ramPower: 0.4,
      findFreeSlot: () => 0,
    });
    expect(evL?.kind).toBe('crouch');
    expect(leftZ.side).toBe('left');

    const rightZ = createLogicalZombieSpawn({
      id: 2,
      archetype: 'runner',
      playerX: 0,
      obstacles: [],
    });
    rightZ.x = 3.4;
    rightZ.z = -9.0;
    const evR = stepZombieLogic(rightZ, {
      dt: 1 / 60,
      playerX: 0,
      playerSpeed: 30,
      vehicleWidth: 2.05,
      vehicleLength: 4.55,
      nitroActive: false,
      ramPower: 0.4,
      findFreeSlot: () => 0,
    });
    expect(evR?.kind).toBe('crouch');
    expect(rightZ.side).toBe('right');
  });

  it('follows a true parabolic arc peaking above both start and cling heights', () => {
    const z = createLogicalZombieSpawn({
      id: 3,
      archetype: 'runner',
      playerX: 0,
      obstacles: [],
    });
    z.state = 'LEAPING';
    z.side = 'right';
    z.slot = 0;
    z.leapStartX = 3.2;
    z.leapStartY = 0;
    z.leapStartZ = -8;
    z.leapTargetX = 1.16;
    z.leapElapsed = 0;
    z.leapDuration = 0.4;
    z.leapPeakY = 1.4;

    const anchor = getLocalClingAnchor('right', 0, 2.05, 4.55);
    // Advance to u = 0.5
    stepZombieLogic(z, {
      dt: 0.2,
      playerX: 0,
      playerSpeed: 30,
      vehicleWidth: 2.05,
      vehicleLength: 4.55,
      nitroActive: false,
      ramPower: 0.4,
      findFreeSlot: () => 0,
    });
    expect(z.y).toBeGreaterThan(anchor.y + 1.0);
  });

  it('misses and tumbles when player swerves sharply away during the leap (no magnetic snap)', () => {
    const z = createLogicalZombieSpawn({
      id: 4,
      archetype: 'runner',
      playerX: 0,
      obstacles: [],
    });
    z.state = 'LEAPING';
    z.side = 'right';
    z.slot = 0;
    z.leapStartX = 3.2;
    z.leapStartY = 0;
    z.leapStartZ = -7;
    z.leapTargetX = 1.16;
    z.leapElapsed = 0.3;
    z.leapDuration = 0.34;
    z.leapPeakY = 1.3;

    // Player sharply swerves to x = -4.0 during the leap!
    const ev = stepZombieLogic(z, {
      dt: 0.08,
      playerX: -4.0,
      playerSpeed: 30,
      vehicleWidth: 2.05,
      vehicleLength: 4.55,
      nitroActive: false,
      ramPower: 0.4,
      findFreeSlot: () => 0,
    });
    expect(ev?.kind).toBe('dodged');
    expect(z.state).toBe('RAGDOLL_LAUNCHED');
    expect(z.missed).toBe(true);
  });

  it('triggers roadkill on direct front bumper impact with grounded runner', () => {
    const z = createLogicalZombieSpawn({
      id: 5,
      archetype: 'runner',
      playerX: 0,
      obstacles: [],
    });
    z.x = 0.2;
    z.z = -2.4; // Right in front of bumper
    const ev = stepZombieLogic(z, {
      dt: 1 / 60,
      playerX: 0,
      playerSpeed: 32,
      vehicleWidth: 2.05,
      vehicleLength: 4.55,
      nitroActive: false,
      ramPower: 0.4,
      findFreeSlot: () => 0,
    });
    expect(ev?.kind).toBe('roadkill');
  });
});
