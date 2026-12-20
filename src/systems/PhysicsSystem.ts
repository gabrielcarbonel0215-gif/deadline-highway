import {
  NEAR_MISS_PAD,
  ROAD_HALF_WIDTH,
  ROLLOVER_GRACE_SEC,
  SCRAPE_ZONE_PAD,
  ZOMBIES,
} from '../core/Constants';
import type {
  ClingSide,
  GameOverReason,
  ObstacleData,
  PlayerState,
  VehicleConfig,
  ZombieData,
} from '../core/Types';

export interface DerivedVehicleStats {
  maxArmor: number;
  maxSpeed: number;
  handling: number;
  stability: number;
  nitroCap: number;
  ammoBonus: number;
  ramPower: number;
  width: number;
  length: number;
}

export interface PhysicsStepInput {
  steer: number;            // -1..+1
  nitro: boolean;
  brake: boolean;
  biomeSpeedMult: number;
  stats: DerivedVehicleStats;
}

export interface ScrapeHitResult {
  obstacle: ObstacleData;
  side: ClingSide;
  zombiesScraped: ZombieData[];
}

export interface CollisionStepResult {
  scrapes: ScrapeHitResult[];
  nearMisses: ObstacleData[];
  crashes: { obstacle: ObstacleData; damage: number; fatal: boolean; smashed: boolean }[];
  supplies: ObstacleData[];
  repairs: ObstacleData[];
  rolloverFatal: boolean;
  gameOverReason: GameOverReason | null;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes lateral weights from clinging zombies.
 * Left side clinging pushes vehicle toward -X (negative stability),
 * Right side clinging pushes vehicle toward +X (positive stability).
 */
export function computeZombieWeights(zombies: ZombieData[]): {
  leftWeight: number;
  rightWeight: number;
  hoodWeight: number;
  clingingCount: number;
} {
  let leftWeight = 0;
  let rightWeight = 0;
  let hoodWeight = 0;
  let clingingCount = 0;

  for (const z of zombies) {
    if (!z.active || z.state !== 'CLINGING') continue;
    clingingCount++;
    const w = z.weight || ZOMBIES[z.archetype].weight;
    if (z.side === 'left') leftWeight += w;
    else if (z.side === 'right') rightWeight += w;
    else hoodWeight += w;
  }

  return { leftWeight, rightWeight, hoodWeight, clingingCount };
}

/**
 * Fixed-timestep physics update for the player vehicle.
 * Uses world-scroll: player stays at z = 0, world scrolls toward +Z by speed * dt.
 */
export function stepPlayerPhysics(
  player: PlayerState,
  zombies: ZombieData[],
  input: PhysicsStepInput,
  dt: number
): boolean {
  const { stats } = input;
  const weights = computeZombieWeights(zombies);
  player.leftWeight = weights.leftWeight;
  player.rightWeight = weights.rightWeight;
  player.hoodWeight = weights.hoodWeight;
  player.clingingCount = weights.clingingCount;

  // Nitro activation & drain
  const wantsNitro = input.nitro && player.nitro > (player.nitroActive ? 0.05 : 0.35);
  player.nitroActive = wantsNitro;
  if (player.nitroActive) {
    player.nitro = Math.max(0, player.nitro - dt);
  } else {
    // Slow passive recharge so player always has tactical agency
    player.nitro = Math.min(stats.nitroCap, player.nitro + dt * 0.16);
  }

  // Speed calculation (base * biome, slowed slightly by heavy zombie load & hood drag)
  const weightDrag = Math.min(0.32, weights.clingingCount * 0.035 + weights.hoodWeight * 0.06);
  const baseCruise = stats.maxSpeed * input.biomeSpeedMult;
  let targetSpeed = baseCruise * (1 - weightDrag);
  if (player.nitroActive) {
    targetSpeed = Math.max(targetSpeed, baseCruise * 1.46);
  } else if (input.brake) {
    targetSpeed *= 0.62;
  }

  player.targetSpeed = targetSpeed;
  const accelRate = player.nitroActive ? 22 : input.brake ? 20 : 10;
  player.speed += (targetSpeed - player.speed) * clamp(accelRate * dt, 0, 1);

  // Lateral steering + clinging zombie drag force
  const maxLateralSpeed = 12.2 * stats.handling;
  const zombieNetPull = (weights.rightWeight - weights.leftWeight) * (1.28 / stats.stability);
  const steerForce = input.steer * maxLateralSpeed;
  const targetVx = steerForce + zombieNetPull * 0.65;
  const grip = (player.nitroActive ? 9.5 : 11.2) * (0.7 + 0.3 * stats.handling);
  player.vx += (targetVx - player.vx) * clamp(grip * dt, 0, 1);

  player.x += player.vx * dt;

  // Guardrail bounce bounds
  const limitX = ROAD_HALF_WIDTH - stats.width * 0.5 - 0.15;
  if (player.x < -limitX) {
    player.x = -limitX;
    if (player.vx < -1.5) player.vx = -player.vx * 0.35;
    else player.vx = 0;
  } else if (player.x > limitX) {
    player.x = limitX;
    if (player.vx > 1.5) player.vx = -player.vx * 0.35;
    else player.vx = 0;
  }

  // Stability & rollover torque (signature Zombie Highway mechanic)
  // Net torque: positive leans RIGHT (+Z roll inverted visually), negative leans LEFT.
  const rawZombieTorque = (weights.rightWeight - weights.leftWeight) / (3.35 * stats.stability);
  // Counter-steering gently stabilizes the vehicle
  const counterSteer = input.steer * 0.24 * stats.handling;
  // Nitro stabilizes slight lean and helps resist rollover
  const nitroStabilize = player.nitroActive ? 0.58 : 1.0;
  const targetStability = clamp((rawZombieTorque + counterSteer * 0.5) * nitroStabilize, -1.25, 1.25);

  const stabilityLerp = Math.abs(targetStability) > Math.abs(player.stability) ? 2.4 : 4.2;
  player.stability += (targetStability - player.stability) * clamp(stabilityLerp * dt, 0, 1);
  player.stability = clamp(player.stability, -1.1, 1.1);

  // Check rollover grace window
  if (Math.abs(player.stability) >= 0.98) {
    player.rolloverTimer += dt;
  } else {
    player.rolloverTimer = Math.max(0, player.rolloverTimer - dt * 1.8);
  }

  // Visual suspension roll, yaw (steering + oversteer drift), pitch & road-bump heave
  const targetRoll = -player.stability * 0.42 + input.steer * 0.11 + (player.vx / 13) * 0.08;
  const springK = 34;
  const damping = 6.8;
  const rollAccel = (targetRoll - player.roll) * springK - player.rollVel * damping;
  player.rollVel += rollAccel * dt;
  player.roll = clamp(player.roll + player.rollVel * dt, -0.78, 0.78);

  const targetYaw = clamp(
    -input.steer * 0.14 - (player.vx / Math.max(18, player.speed)) * 0.62,
    -0.28,
    0.28
  );
  const yawAccel = (targetYaw - player.yaw) * 44 - player.yawVel * 8.2;
  player.yawVel += yawAccel * dt;
  player.yaw = clamp(player.yaw + player.yawVel * dt, -0.34, 0.34);
  player.driftAngle = clamp(Math.abs(player.vx) / 10.5, 0, 1);

  const speedScale = clamp(player.speed / 35, 0.2, 1.3);
  const roadBump =
    (Math.sin(player.distance * 0.42) * 0.014 + Math.sin(player.distance * 1.15) * 0.008) *
    speedScale;
  const suspAccel = (roadBump - player.suspY) * 72 - player.suspVel * 10.5;
  player.suspVel += suspAccel * dt;
  player.suspY = clamp(player.suspY + player.suspVel * dt, -0.12, 0.14);

  const targetPitch = player.nitroActive ? -0.055 : input.brake ? 0.05 : -weights.hoodWeight * 0.02;
  player.pitch += (targetPitch - player.pitch) * clamp(7 * dt, 0, 1);

  player.steerAngle += (input.steer * 0.42 - player.steerAngle) * clamp(14 * dt, 0, 1);

  // Advance distance & score
  const distDelta = player.speed * dt;
  player.distance += distDelta;
  player.score += distDelta * (player.nitroActive ? 1.8 : 1.0) * (1 + player.combo * 0.08);
  const kmh = player.speed * 3.6;
  if (kmh > player.maxSpeedKmh) player.maxSpeedKmh = kmh;

  // Timers
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.repairCooldown > 0) player.repairCooldown = Math.max(0, player.repairCooldown - dt);
  if (player.damageFlash > 0) player.damageFlash = Math.max(0, player.damageFlash - dt * 2.4);
  if (player.comboTimer > 0) {
    player.comboTimer -= dt;
    if (player.comboTimer <= 0) player.combo = 0;
  }

  return player.rolloverTimer >= ROLLOVER_GRACE_SEC;
}

/**
 * Evaluates Crash Zone vs Scrape Zone vs Near-Miss Zone vs Supply/Repair Pickup.
 * Pure function so it can be unit tested deterministically.
 */
export function evaluateObstacleCollisions(
  player: PlayerState,
  stats: DerivedVehicleStats,
  obstacles: ObstacleData[],
  zombies: ZombieData[]
): CollisionStepResult {
  const result: CollisionStepResult = {
    scrapes: [],
    nearMisses: [],
    crashes: [],
    supplies: [],
    repairs: [],
    rolloverFatal: player.rolloverTimer >= ROLLOVER_GRACE_SEC,
    gameOverReason: player.rolloverTimer >= ROLLOVER_GRACE_SEC ? 'rollover' : null,
  };

  const pHalfW = stats.width * 0.44;
  const pHalfL = stats.length * 0.44;

  for (const obs of obstacles) {
    if (!obs.active) continue;

    const oHalfW = obs.width * 0.47;
    const oHalfL = obs.length * 0.47;

    // Z overlap check (player sits at z = 0)
    const dz = Math.abs(obs.z);
    if (dz > pHalfL + oHalfL) continue;

    const dx = obs.x - player.x;
    const absDx = Math.abs(dx);
    const crashDist = pHalfW + oHalfW;

    // Repair kit pickup (generous radius so player can grab reliably at highway speed)
    if (obs.isRepair) {
      if (absDx <= crashDist + 0.85 && !obs.hit) {
        obs.hit = true;
        obs.active = false;
        result.repairs.push(obs);
      }
      continue;
    }

    // Supply crate pickup
    if (obs.isSupply) {
      if (absDx <= crashDist + 0.65 && !obs.hit) {
        obs.hit = true;
        obs.active = false;
        result.supplies.push(obs);
      }
      continue;
    }

    // 1. Direct Crash Zone (with glancing edge-hit forgiveness)
    if (absDx < crashDist) {
      if (obs.hit) continue;
      obs.hit = true;

      // Explosive barrel explodes on impact
      if (obs.explosive) {
        obs.active = false;
        const damage = player.invulnTimer > 0 ? 0 : Math.round(22 / Math.max(0.7, stats.ramPower * 0.6 + 0.6));
        result.crashes.push({ obstacle: obs, damage, fatal: false, smashed: true });
        continue;
      }

      // Titan / Nitro can smash destructible barricades cleanly
      const canSmash = obs.destructible && (player.nitroActive || stats.ramPower >= 1.15);
      if (canSmash) {
        obs.active = false;
        const damage = Math.round(player.nitroActive ? 6 : 10);
        result.crashes.push({ obstacle: obs, damage, fatal: false, smashed: true });
        continue;
      }

      if (player.invulnTimer > 0) {
        continue;
      }

      const overlap = crashDist - absDx;
      const isGlancing = overlap < 0.42;
      const speedFactor = clamp(player.speed / 36, 0.72, 1.45);
      const baseDmg = isGlancing
        ? (obs.type === 'bus' ? 16 : 12)
        : (obs.type === 'bus' ? 44 : obs.type === 'barricade' ? 24 : 32);
      const damage = Math.round(baseDmg * speedFactor / (0.88 + stats.ramPower * 0.28));
      player.suspVel -= 1.4;
      player.yawVel += (dx > 0 ? 1 : -1) * 1.8;
      if (isGlancing) {
        // Gentle deflection nudge away from the clipped edge
        player.vx += (dx > 0 ? -1 : 1) * 4.2;
      }
      const fatal = player.armor - damage <= 0;
      result.crashes.push({ obstacle: obs, damage, fatal, smashed: false });
      continue;
    }

    // 2. Scrape Zone (signature mechanic: brush clinging zombies off on obstacle sides!)
    if (obs.scrapable && absDx <= crashDist + SCRAPE_ZONE_PAD) {
      // Obstacle is to the right of player => scrapes RIGHT-side zombies; else LEFT-side zombies
      const scrapeSide: ClingSide = dx > 0 ? 'right' : 'left';
      const scraped: ZombieData[] = [];

      for (const z of zombies) {
        if (!z.active || z.state !== 'CLINGING') continue;
        if (z.side !== scrapeSide) continue;
        if (obs.scrapedIds.has(z.id)) continue;
        obs.scrapedIds.add(z.id);
        scraped.push(z);
      }

      if (scraped.length > 0) {
        result.scrapes.push({
          obstacle: obs,
          side: scrapeSide,
          zombiesScraped: scraped,
        });
      }
    }

    // 3. Near-Miss Zone (exciting risk-reward when passing tight without crashing)
    if (!obs.nearMissed && !obs.hit && absDx <= crashDist + NEAR_MISS_PAD && obs.z > -1.0) {
      obs.nearMissed = true;
      result.nearMisses.push(obs);
    }
  }

  return result;
}

export function deriveVehicleStats(
  config: VehicleConfig,
  levels: { armor: number; engine: number; handling: number; nitro: number }
): DerivedVehicleStats {
  return {
    maxArmor: Math.round(config.baseArmor * (1 + (levels.armor - 1) * 0.2)),
    maxSpeed: config.baseMaxSpeed * (1 + (levels.engine - 1) * 0.065),
    handling: config.baseHandling * (1 + (levels.handling - 1) * 0.08),
    stability: config.baseStability * (1 + (levels.handling - 1) * 0.07),
    nitroCap: config.baseNitroCap * (1 + (levels.nitro - 1) * 0.16),
    ammoBonus: config.baseAmmoBonus,
    ramPower: config.ramPower + (levels.armor - 1) * 0.12,
    width: config.width,
    length: config.length,
  };
}
