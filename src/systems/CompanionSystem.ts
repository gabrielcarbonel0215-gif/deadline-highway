import type { ClingSide, PlayerState, ZombieData } from '../core/Types';

export type CompanionMode = 'idle' | 'drive' | 'repair' | 'shoot' | 'nitro';

export interface CompanionState {
  mode: CompanionMode;
  harpoonCooldown: number;
  damagePauseTimer: number;
  repairAccum: number;
  weldSparkTimer: number;
  shootAnimTimer: number;
  manualRepairTimer: number;
  aimYaw: number;
  targetSide: ClingSide | null;
  totalHealed: number;
  harpoonKills: number;
}

export interface CompanionStepResult {
  healedHp: number;
  emitWeldSpark: boolean;
  harpoonShot: {
    zombie: ZombieData;
    killed: boolean;
    damage: number;
    side: ClingSide;
  } | null;
}

const HARPOON_COOLDOWN_SEC = 6.5;
const HARPOON_MIN_CLING_SEC = 1.1;
const HARPOON_DAMAGE = 42;
const HARPOON_STUN_SEC = 0.9;
const DAMAGE_PAUSE_SEC = 2.2;
const MANUAL_REPAIR_BURST_SEC = 1.4;
const AUTO_REPAIR_THRESHOLD = 0.88;

export function createCompanionState(): CompanionState {
  return {
    mode: 'drive',
    harpoonCooldown: 0,
    damagePauseTimer: 0,
    repairAccum: 0,
    weldSparkTimer: 0,
    shootAnimTimer: 0,
    manualRepairTimer: 0,
    aimYaw: 0,
    targetSide: null,
    totalHealed: 0,
    harpoonKills: 0,
  };
}

export function notifyCompanionDamage(state: CompanionState): void {
  state.damagePauseTimer = DAMAGE_PAUSE_SEC;
}

export function notifyCompanionManualRepair(state: CompanionState): void {
  state.manualRepairTimer = MANUAL_REPAIR_BURST_SEC;
  state.damagePauseTimer = 0;
}

function getAimYawForSide(side: ClingSide): number {
  if (side === 'left') return 1.15;
  if (side === 'right') return -1.15;
  return 0;
}

/**
 * Pure gameplay update for the Mad Max-style wasteland mechanic riding on the vehicle.
 * - Field welding: steadily repairs armor below 88% when not recently crashed or near rollover.
 * - Harpoon assist: targets clinging zombies (>= 1.1s), dealing 42 armor-piercing damage + 0.9s stun.
 */
export function stepCompanionSystem(
  state: CompanionState,
  player: PlayerState,
  zombies: ZombieData[],
  dt: number
): CompanionStepResult {
  const result: CompanionStepResult = {
    healedHp: 0,
    emitWeldSpark: false,
    harpoonShot: null,
  };

  if (state.harpoonCooldown > 0) state.harpoonCooldown = Math.max(0, state.harpoonCooldown - dt);
  if (state.damagePauseTimer > 0) state.damagePauseTimer = Math.max(0, state.damagePauseTimer - dt);
  if (state.shootAnimTimer > 0) state.shootAnimTimer = Math.max(0, state.shootAnimTimer - dt);
  if (state.manualRepairTimer > 0) state.manualRepairTimer = Math.max(0, state.manualRepairTimer - dt);

  // 1. Track highest-priority clinging zombie (so head swivels toward threat even on cooldown)
  let watchTarget: ZombieData | null = null;
  let watchScore = -Infinity;
  let fireTarget: ZombieData | null = null;
  let fireScore = -Infinity;

  for (const z of zombies) {
    if (!z.active || z.state !== 'CLINGING') continue;
    const score = z.weight * 25 + z.clingTime * 10 + (z.archetype === 'volatile' ? 35 : 0);
    if (score > watchScore) {
      watchScore = score;
      watchTarget = z;
    }
    if (z.clingTime >= HARPOON_MIN_CLING_SEC && score > fireScore) {
      fireScore = score;
      fireTarget = z;
    }
  }

  if (watchTarget) {
    state.targetSide = watchTarget.side;
    state.aimYaw = getAimYawForSide(watchTarget.side);
  } else {
    state.targetSide = null;
    state.aimYaw = 0;
  }

  // 2. Auto-fire scrap harpoon when ready and a zombie has been clinging >= 1.1s
  if (fireTarget && state.harpoonCooldown <= 0) {
    fireTarget.hp -= HARPOON_DAMAGE;
    fireTarget.hitFlash = 1.0;
    fireTarget.stunTimer = Math.max(fireTarget.stunTimer, HARPOON_STUN_SEC);
    const killed = fireTarget.hp <= 0;

    state.harpoonCooldown = HARPOON_COOLDOWN_SEC;
    state.shootAnimTimer = 0.55;
    state.aimYaw = getAimYawForSide(fireTarget.side);
    state.targetSide = fireTarget.side;
    if (killed) state.harpoonKills += 1;

    result.harpoonShot = {
      zombie: fireTarget,
      killed,
      damage: HARPOON_DAMAGE,
      side: fireTarget.side,
    };
  }

  // 3. Auto-repair welding (passive field welding when hull < 88% and stable)
  const canPassiveRepair =
    player.armor > 0 &&
    player.armor < player.maxArmor * AUTO_REPAIR_THRESHOLD &&
    state.damagePauseTimer <= 0 &&
    Math.abs(player.stability) < 0.85;

  const isPassiveWelding = canPassiveRepair && state.shootAnimTimer <= 0;
  const isManualWelding = state.manualRepairTimer > 0;

  if (canPassiveRepair) {
    const rate = player.clingingCount === 0 ? 4.4 : 3.2;
    state.repairAccum += rate * dt;
    const whole = Math.floor(state.repairAccum);
    if (whole >= 1) {
      state.repairAccum -= whole;
      const before = player.armor;
      const maxCap = Math.min(player.maxArmor, player.maxArmor * AUTO_REPAIR_THRESHOLD);
      // Avoid overshooting past maxArmor while allowing clean tick toward 88%
      player.armor = Math.min(player.maxArmor, Math.max(before, Math.min(Math.ceil(maxCap), before + whole)));
      const gained = Math.max(0, Math.round(player.armor - before));
      if (gained > 0) {
        result.healedHp = gained;
        state.totalHealed += gained;
      }
    }
  } else {
    state.repairAccum = 0;
  }

  // Emit welding sparks intermittently during active repair or manual burst
  if (isPassiveWelding || isManualWelding) {
    const sparkInterval = isManualWelding ? 0.09 : 0.18;
    state.weldSparkTimer += dt;
    if (state.weldSparkTimer >= sparkInterval) {
      state.weldSparkTimer = 0;
      result.emitWeldSpark = true;
    }
  } else {
    state.weldSparkTimer = 0;
  }

  // 4. Visual animation mode priority
  if (state.shootAnimTimer > 0) {
    state.mode = 'shoot';
  } else if (player.nitroActive) {
    state.mode = 'nitro';
  } else if (isPassiveWelding || isManualWelding) {
    state.mode = 'repair';
  } else {
    state.mode = 'drive';
  }

  return result;
}
