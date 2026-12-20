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
  roadWetness?: number;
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

  const prevVx = player.vx;
  const prevSpeed = player.speed;
  const wasNitro = player.nitroActive;

  // Nitro activation & drain
  const wantsNitro = input.nitro && player.nitro > (player.nitroActive ? 0.05 : 0.35);
  player.nitroActive = wantsNitro;
  if (player.nitroActive) {
    player.nitro = Math.max(0, player.nitro - dt);
  } else {
    // Slow passive recharge so player always has tactical agency
    player.nitro = Math.min(stats.nitroCap, player.nitro + dt * 0.16);
  }

  // Unmistakable V8 launch squat kick when engaging Nitro
  if (!wasNitro && player.nitroActive) {
    player.pitchVel += 2.6;
    player.suspVel -= 1.35;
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

  // Bicycle-model steering: front heading pivots FIRST, rear & lateral velocity follow with grip inertia
  const wetness = input.roadWetness ?? 0;
  const zombieNetPull = (weights.rightWeight - weights.leftWeight) * (1.28 / stats.stability);
  const maxHeading = 0.27 * clamp(stats.handling, 0.85, 1.35);
  // Right-hand rule (+Y up): steering RIGHT (steer > 0) turns -Z nose RIGHT -> heading < 0
  const targetHeading = -input.steer * maxHeading;
  const headingRate = Math.abs(input.steer) > 0.05 ? 11.5 : 8.2;
  player.heading += (targetHeading - player.heading) * clamp(headingRate * dt, 0, 1);

  const headingLatSpeed =
    -Math.sin(player.heading) *
    Math.max(38, player.speed * 1.18) *
    (0.86 + 0.14 * stats.handling);
  const targetVx = headingLatSpeed + zombieNetPull * 0.65;
  const grip = (player.nitroActive ? 6.6 : 7.6) * (1 - wetness * 0.24) * (0.72 + 0.28 * stats.handling);
  player.vx += (targetVx - player.vx) * clamp(grip * dt, 0, 1);

  player.x += player.vx * dt;

  // Guardrail bounce bounds (straightens heading & kicks suspension/roll)
  const limitX = ROAD_HALF_WIDTH - stats.width * 0.5 - 0.15;
  if (player.x < -limitX) {
    player.x = -limitX;
    player.heading *= 0.25;
    if (player.vx < -1.5) {
      player.vx = -player.vx * 0.35;
      player.suspVel -= 1.1;
      player.rollVel -= 2.2;
    } else {
      player.vx = 0;
    }
  } else if (player.x > limitX) {
    player.x = limitX;
    player.heading *= 0.25;
    if (player.vx > 1.5) {
      player.vx = -player.vx * 0.35;
      player.suspVel -= 1.1;
      player.rollVel += 2.2;
    } else {
      player.vx = 0;
    }
  }

  // Stability & rollover torque (signature Zombie Highway mechanic)
  const rawZombieTorque = (weights.rightWeight - weights.leftWeight) / (3.35 * stats.stability);
  const counterSteer = input.steer * 0.24 * stats.handling;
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

  // Rear-end slip & oversteer drift yaw (underdamped spring k=54, c=6.2 -> zeta ~ 0.42)
  const travelAngle = -Math.atan2(player.vx, Math.max(18, player.speed));
  player.rearSlip = clamp(player.heading - travelAngle, -0.32, 0.32);
  const targetYaw = clamp(player.heading + player.rearSlip * 1.35, -0.36, 0.36);
  const yawAccel = (targetYaw - player.yaw) * 54 - player.yawVel * 6.2;
  player.yawVel += yawAccel * dt;
  player.yaw = clamp(player.yaw + player.yawVel * dt, -0.4, 0.4);
  player.driftAngle = clamp(Math.abs(player.rearSlip) * 3.4 + Math.abs(player.vx) / 14, 0, 1);

  // Underdamped Body Roll with real shock-absorber overshoot (k=52, c=5.4 -> zeta ~ 0.37)
  const latAccel = clamp((player.vx - prevVx) / Math.max(0.001, dt), -36, 36);
  const targetRoll =
    -player.stability * 0.44 + input.steer * 0.14 + clamp(latAccel * 0.0065, -0.14, 0.14);
  const rollAccel = (targetRoll - player.roll) * 52 - player.rollVel * 5.4;
  player.rollVel += rollAccel * dt;
  player.roll = clamp(player.roll + player.rollVel * dt, -0.78, 0.78);

  // Underdamped Pitch (+X = nose UP / rear squat on Nitro, -X = nose dive on brake/crash)
  const longAccel = clamp((player.speed - prevSpeed) / Math.max(0.001, dt), -30, 35);
  const targetPitch =
    (player.nitroActive ? 0.095 : input.brake ? -0.088 : 0) +
    clamp(longAccel * 0.0032, -0.055, 0.065) -
    weights.hoodWeight * 0.032;
  const pitchAccel = (targetPitch - player.pitch) * 58 - player.pitchVel * 5.6;
  player.pitchVel += pitchAccel * dt;
  player.pitch = clamp(player.pitch + player.pitchVel * dt, -0.22, 0.22);

  // Underdamped vertical suspension heave (k=88, c=6.2 -> zeta ~ 0.33)
  const speedScale = clamp(player.speed / 35, 0.2, 1.3);
  const roadBump =
    (Math.sin(player.distance * 0.42) * 0.02 + Math.sin(player.distance * 1.15) * 0.011) *
    speedScale;
  const suspAccel = (roadBump - player.suspY) * 88 - player.suspVel * 6.2;
  player.suspVel += suspAccel * dt;
  player.suspY = clamp(player.suspY + player.suspVel * dt, -0.22, 0.2);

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
        player.suspVel -= 1.8;
        player.pitchVel -= 1.2;
        const damage = player.invulnTimer > 0 ? 0 : Math.round(22 / Math.max(0.7, stats.ramPower * 0.6 + 0.6));
        result.crashes.push({ obstacle: obs, damage, fatal: false, smashed: true });
        continue;
      }

      // Titan / Nitro can smash destructible barricades cleanly
      const canSmash = obs.destructible && (player.nitroActive || stats.ramPower >= 1.15);
      if (canSmash) {
        obs.active = false;
        player.suspVel -= 1.8;
        player.pitchVel -= 1.2;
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
      const sideSign = dx > 0 ? 1 : -1;
      if (isGlancing) {
        player.suspVel -= 2.1;
        player.pitchVel -= 1.4;
        player.rollVel += sideSign * 2.8;
        player.yawVel += sideSign * 1.9;
        // Gentle deflection nudge away from the clipped edge
        player.vx += -sideSign * 4.2;
      } else {
        player.suspVel -= 3.2;
        player.pitchVel -= 2.6;
        player.rollVel += sideSign * 3.8;
        player.yawVel += sideSign * 2.4;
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
