import { ROAD_HALF_WIDTH, ZOMBIES } from '../core/Constants';
import type { ClingSide, ObstacleData, ZombieArchetype, ZombieData } from '../core/Types';

export interface ZombieSpawnParams {
  id: number;
  archetype: ZombieArchetype;
  playerX: number;
  obstacles: Pick<ObstacleData, 'active' | 'x' | 'z' | 'length' | 'isSupply'>[];
  rng?: () => number;
}

export interface ZombieStepContext {
  dt: number;
  playerX: number;
  playerSpeed: number;
  vehicleWidth: number;
  vehicleLength: number;
  nitroActive: boolean;
  ramPower: number;
  findFreeSlot: (side: ClingSide) => number | null;
}

export interface ZombieStepEvent {
  kind: 'cling' | 'dodged' | 'roadkill' | 'despawn' | 'crouch';
  zombie: ZombieData;
}

/**
 * Pure local coordinates where a clinging zombie locks onto vehicleRig.bodyGroup.
 * Guaranteed flush against door panels / hood without floating or clipping.
 */
export function getLocalClingAnchor(
  side: ClingSide,
  slot: number,
  vehicleWidth: number,
  vehicleLength: number
): { x: number; y: number; z: number } {
  const halfW = vehicleWidth * 0.5;
  if (side === 'hood') {
    return {
      x: slot === 0 ? -0.44 : 0.44,
      y: 0.84,
      z: -vehicleLength * 0.34,
    };
  }
  const zOffsets = [-0.55, 0.25, 1.05];
  const sign = side === 'left' ? -1 : 1;
  return {
    x: sign * (halfW + 0.14),
    y: 0.22,
    z: zOffsets[slot % zOffsets.length],
  };
}

/**
 * Spawns zombies FAR ahead along the highway shoulders or emerging behind distant wrecks.
 * Never pops zombies in beside the player's car.
 */
export function createLogicalZombieSpawn(params: ZombieSpawnParams): ZombieData {
  const rng = params.rng ?? Math.random;
  const cfg = ZOMBIES[params.archetype];

  // Try spawning behind a distant active wreck 30% of the time
  const distantWrecks = params.obstacles.filter(
    (o) => o.active && !o.isSupply && o.z <= -80 && o.z >= -145
  );

  let spawnX = 0;
  let spawnZ = -96 - rng() * 28; // ALWAYS far ahead [-124, -96]
  let sideHint: ClingSide;

  if (distantWrecks.length > 0 && rng() < 0.3) {
    const wreck = distantWrecks[Math.floor(rng() * distantWrecks.length)];
    spawnX = wreck.x + (rng() < 0.5 ? -1.4 : 1.4);
    spawnZ = wreck.z - wreck.length * 0.5 - 2.0;
    sideHint = spawnX < params.playerX ? 'left' : 'right';
  } else {
    // Emerge from left or right highway shoulders running toward roadway
    const onLeft = rng() < 0.5;
    spawnX = onLeft
      ? -ROAD_HALF_WIDTH + 0.8 + rng() * 1.4
      : ROAD_HALF_WIDTH - 0.8 - rng() * 1.4;
    sideHint = onLeft ? 'left' : 'right';
  }

  // Leapers can attack from the front lane to jump onto the hood
  if (params.archetype === 'leaper' && rng() < 0.6) {
    sideHint = 'hood';
    spawnX = Math.max(-4.8, Math.min(4.8, params.playerX + (rng() - 0.5) * 4.5));
  }

  return {
    id: params.id,
    archetype: params.archetype,
    state: 'SPRINTING',
    side: sideHint,
    slot: 0,
    x: spawnX,
    y: 0,
    z: spawnZ,
    vx: 0,
    vy: 0,
    vz: 0,
    hp: cfg.hp,
    maxHp: cfg.hp,
    weight: cfg.weight,
    stunTimer: 0,
    hitFlash: 0,
    animPhase: rng() * Math.PI * 2,
    clingTime: 0,
    active: true,
    facingYaw: 0,
    crouchTimer: 0,
    leapStartX: spawnX,
    leapStartY: 0,
    leapStartZ: spawnZ,
    leapTargetX: spawnX,
    leapElapsed: 0,
    leapDuration: 0.36,
    leapPeakY: 1.4,
    missed: false,
  };
}

/**
 * Steps a single zombie with physically grounded highway motion:
 * - Natural world-scroll approach (z += (playerSpeed - zombieForwardRun) * dt)
 * - Diagonal shoulder intercept facing its true velocity vector
 * - Direct front-bumper ROADKILL check
 * - Brief CROUCH anticipation -> true parabolic LEAP arc
 * - Side consistency: left zombies ALWAYS leap to LEFT door; right ALWAYS to RIGHT door
 * - Dodgeable landing: sharp player steer during leap makes the zombie miss and tumble!
 */
export function stepZombieLogic(z: ZombieData, ctx: ZombieStepContext): ZombieStepEvent | null {
  const { dt } = ctx;
  if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt * 5);
  if (z.stunTimer > 0) z.stunTimer = Math.max(0, z.stunTimer - dt);

  const halfW = ctx.vehicleWidth * 0.5;
  const halfL = ctx.vehicleLength * 0.5;

  if (z.state === 'SPRINTING') {
    const runForward = z.stunTimer > 0 ? 1.5 : z.archetype === 'leaper' ? 7.8 : z.archetype === 'brute' ? 3.5 : 5.4;
    const approachSpeed = Math.max(6, ctx.playerSpeed - runForward);
    z.z += approachSpeed * dt;

    // Move laterally to intercept only when close enough for a readable ambush (z >= -46)
    const inAmbushRange = z.z >= -46;
    const desiredX = !inAmbushRange
      ? z.x
      : z.archetype === 'leaper' && z.side === 'hood'
        ? ctx.playerX
        : z.x <= ctx.playerX
          ? ctx.playerX - halfW - 1.25
          : ctx.playerX + halfW + 1.25;

    const dx = desiredX - z.x;
    const maxLatSpeed = z.stunTimer > 0 ? 1.4 : z.archetype === 'leaper' ? 7.6 : z.archetype === 'brute' ? 4.2 : 5.8;
    const stepX = Math.sign(dx) * Math.min(Math.abs(dx), maxLatSpeed * dt);
    z.x += stepX;

    // Orient zombie body naturally along its travel vector toward the player
    z.facingYaw = Math.atan2(dx, Math.max(2.0, -z.z));

    // Frontal ROADKILL check when car bumper rams grounded zombie dead-center
    if (z.z >= -halfL - 0.55 && z.z <= -halfL + 1.15 && Math.abs(z.x - ctx.playerX) < halfW * 0.78) {
      const canSquish =
        z.archetype === 'runner' ||
        z.archetype === 'volatile' ||
        z.archetype === 'leaper' ||
        ctx.nitroActive ||
        ctx.ramPower >= 1.15;
      if (canSquish) {
        return { kind: 'roadkill', zombie: z };
      }
    }

    // Trigger logical crouch-and-leap ONLY when genuinely in believable lunge range
    const dxCenter = z.x - ctx.playerX;
    const absDx = Math.abs(dxCenter);
    const canHoodLeap =
      z.archetype === 'leaper' && z.z >= -11.0 && z.z <= -4.5 && absDx <= 2.0;
    const canSideLeap =
      z.z >= -8.8 && z.z <= -2.2 && absDx >= halfW + 0.3 && absDx <= halfW + 3.6;

    if (canHoodLeap || canSideLeap) {
      // STRICT SIDE CONSISTENCY: never cross through the car!
      const targetSide: ClingSide = canHoodLeap
        ? 'hood'
        : dxCenter < 0
          ? 'left'
          : 'right';

      const slot = ctx.findFreeSlot(targetSide);
      if (slot !== null) {
        z.side = targetSide;
        z.slot = slot;
        z.state = 'CROUCHING';
        z.crouchTimer = z.side === 'hood' ? 0.3 : 0.26;
        z.facingYaw = Math.atan2(ctx.playerX - z.x, Math.max(0.5, -z.z));
        return { kind: 'crouch', zombie: z };
      }
    }

    if (z.z > 24) return { kind: 'despawn', zombie: z };
    return null;
  }

  if (z.state === 'CROUCHING') {
    // Keep riding the road scroll briefly while coiling legs (readable telegraph)
    z.z += Math.max(5, ctx.playerSpeed - 5.0) * dt * 0.55;
    z.facingYaw = Math.atan2(ctx.playerX - z.x, Math.max(0.5, -z.z));
    z.crouchTimer -= dt;
    if (z.crouchTimer <= 0) {
      const localAnchor = getLocalClingAnchor(z.side, z.slot, ctx.vehicleWidth, ctx.vehicleLength);
      z.state = 'LEAPING';
      z.leapStartX = z.x;
      z.leapStartY = 0;
      z.leapStartZ = z.z;
      z.leapTargetX = ctx.playerX + localAnchor.x;
      z.leapElapsed = 0;
      z.leapDuration = z.side === 'hood' ? 0.44 : 0.36;
      z.leapPeakY = z.side === 'hood' ? 1.65 : 1.15;
    }
    return null;
  }

  if (z.state === 'LEAPING') {
    const localAnchor = getLocalClingAnchor(z.side, z.slot, ctx.vehicleWidth, ctx.vehicleLength);
    z.leapElapsed += dt;
    const u = Math.min(1, z.leapElapsed / Math.max(0.05, z.leapDuration));

    // Only minimal mid-air tracking so a sharp player dodge genuinely escapes!
    const currentAnchorX = ctx.playerX + localAnchor.x;
    const trackDiff = currentAnchorX - z.leapTargetX;
    const clampedTrack = Math.sign(trackDiff) * Math.min(Math.abs(trackDiff), 0.7);
    const effectiveTargetX = z.leapTargetX + clampedTrack * 0.35;

    z.x = z.leapStartX + (effectiveTargetX - z.leapStartX) * u;
    z.z = z.leapStartZ + (localAnchor.z - z.leapStartZ) * u;
    // True parabolic arc: peaks cleanly at u = 0.5!
    const baseLineY = z.leapStartY + (localAnchor.y - z.leapStartY) * u;
    z.y = baseLineY + 4 * z.leapPeakY * u * (1 - u);
    z.facingYaw = Math.atan2(effectiveTargetX - z.leapStartX, Math.max(0.2, -(localAnchor.z - z.leapStartZ)));

    if (u >= 1) {
      const missDist = Math.abs(z.x - currentAnchorX);
      if (missDist <= 0.98) {
        z.state = 'CLINGING';
        z.clingTime = 0;
        z.missed = false;
        return { kind: 'cling', zombie: z };
      } else {
        // Player swerved out of range! Zombie misses and tumbles across the asphalt
        z.state = 'RAGDOLL_LAUNCHED';
        z.missed = true;
        z.vx = (z.x >= ctx.playerX ? 1 : -1) * 5.2;
        z.vy = 2.4;
        z.vz = 15.0;
        return { kind: 'dodged', zombie: z };
      }
    }
    return null;
  }

  if (z.state === 'RAGDOLL_LAUNCHED') {
    z.vy -= 22 * dt;
    z.x += z.vx * dt;
    z.y += z.vy * dt;
    z.z += z.vz * dt;
    if (z.y < 0.14) {
      z.y = 0.14;
      z.vy = Math.abs(z.vy) * 0.22;
    }
    if (z.z > 30 || Math.abs(z.x) > 24) {
      return { kind: 'despawn', zombie: z };
    }
  }

  return null;
}
