import {
  LANE_CENTERS,
  MIN_CORRIDOR_WIDTH,
  ROAD_HALF_WIDTH,
  getBiomeForDistance,
} from '../core/Constants';
import type {
  BiomeConfig,
  DirectorPhase,
  ObstacleType,
  ZombieArchetype,
} from '../core/Types';

export interface ObstacleBlueprint {
  type: ObstacleType;
  x: number;
  width: number;
  length: number;
  height: number;
  destructible: boolean;
  explosive: boolean;
  scrapable: boolean;
  isSupply: boolean;
  isRepair?: boolean;
}

export interface CorridorInterval {
  minX: number;
  maxX: number;
}

export interface DirectorDecision {
  phase: DirectorPhase;
  biome: BiomeConfig;
  biomeIndex: number;
  zombieInterval: number;
  zombieBatchSize: number;
  obstacleInterval: number;
  intensity: number; // 0..1
}

const OBSTACLE_DIMS: Record<ObstacleType, { w: number; l: number; h: number }> = {
  sedan: { w: 2.1, l: 4.5, h: 1.45 },
  police: { w: 2.15, l: 4.7, h: 1.55 },
  bus: { w: 2.55, l: 9.8, h: 2.95 },
  barricade: { w: 2.6, l: 1.05, h: 1.15 },
  burning_car: { w: 2.15, l: 4.6, h: 1.5 },
  barrel: { w: 0.9, l: 0.9, h: 1.15 },
  supply: { w: 1.35, l: 1.35, h: 1.1 },
  repair_kit: { w: 1.35, l: 1.15, h: 0.95 },
};

/**
 * Pure corridor solver invariant:
 * Given a row of obstacle blueprints, returns the largest contiguous drivable gap
 * across x in [-ROAD_HALF_WIDTH, +ROAD_HALF_WIDTH].
 */
export function findOpenCorridors(obstacles: Pick<ObstacleBlueprint, 'x' | 'width' | 'isSupply' | 'isRepair' | 'explosive'>[]): CorridorInterval[] {
  const blocked: CorridorInterval[] = [];
  for (const o of obstacles) {
    if (o.isSupply || o.isRepair) continue; // supplies & repair kits never block the player
    blocked.push({
      minX: o.x - o.width * 0.5,
      maxX: o.x + o.width * 0.5,
    });
  }

  blocked.sort((a, b) => a.minX - b.minX);

  // Merge overlapping blocked intervals
  const merged: CorridorInterval[] = [];
  for (const b of blocked) {
    const prev = merged[merged.length - 1];
    if (prev && b.minX <= prev.maxX + 0.01) {
      prev.maxX = Math.max(prev.maxX, b.maxX);
    } else {
      merged.push({ ...b });
    }
  }

  // Invert to get free corridors
  const free: CorridorInterval[] = [];
  let cursor = -ROAD_HALF_WIDTH;
  for (const b of merged) {
    if (b.minX > cursor) {
      free.push({ minX: cursor, maxX: Math.min(ROAD_HALF_WIDTH, b.minX) });
    }
    cursor = Math.max(cursor, b.maxX);
  }
  if (cursor < ROAD_HALF_WIDTH) {
    free.push({ minX: cursor, maxX: ROAD_HALF_WIDTH });
  }
  return free;
}

export function hasReachableSafeCorridor(
  obstacles: Pick<ObstacleBlueprint, 'x' | 'width' | 'isSupply' | 'isRepair' | 'explosive'>[],
  prevSafeX: number,
  maxLateralShift: number,
  minWidth: number = MIN_CORRIDOR_WIDTH
): { ok: boolean; bestSafeX: number; maxWidth: number } {
  const free = findOpenCorridors(obstacles);
  let maxWidth = 0;
  let bestSafeX = prevSafeX;
  let ok = false;

  for (const seg of free) {
    const w = seg.maxX - seg.minX;
    if (w > maxWidth) maxWidth = w;
    if (w < minWidth) continue;

    // Safe center band within this corridor
    const halfMargin = minWidth * 0.5;
    const minCenter = seg.minX + halfMargin;
    const maxCenter = seg.maxX - halfMargin;
    const reachableX = Math.max(minCenter, Math.min(maxCenter, prevSafeX));

    if (Math.abs(reachableX - prevSafeX) <= maxLateralShift) {
      if (!ok || Math.abs(reachableX - prevSafeX) < Math.abs(bestSafeX - prevSafeX)) {
        bestSafeX = reachableX;
        ok = true;
      }
    }
  }

  if (!ok) {
    // fallback: center of widest corridor
    const widest = free.reduce((a, b) => ((b.maxX - b.minX) > (a.maxX - a.minX) ? b : a), {
      minX: -ROAD_HALF_WIDTH,
      maxX: ROAD_HALF_WIDTH,
    });
    bestSafeX = (widest.minX + widest.maxX) * 0.5;
  }

  return { ok, bestSafeX, maxWidth };
}

export class AIDirector {
  private cycleTime = 0;
  private lastSafeX = 0;
  private lastSupplyDist = 0;
  private lastRepairDist = 0;
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  reset(): void {
    this.cycleTime = 0;
    this.lastSafeX = 0;
    this.lastSupplyDist = 0;
    this.lastRepairDist = 0;
  }

  getLastSafeX(): number {
    return this.lastSafeX;
  }

  update(dt: number, distance: number, armorRatio: number): DirectorDecision {
    this.cycleTime += dt;
    const { biome, index } = getBiomeForDistance(distance);

    // 42-second Left-4-Dead style pacing cycle:
    // 0..18s BUILDUP, 18..33s PEAK, 33..42s BREATHER
    const mod = this.cycleTime % 42;
    let phase: DirectorPhase = 'BUILDUP';
    let intensity = 0.55;

    if (mod >= 18 && mod < 33) {
      phase = 'PEAK';
      intensity = 0.92;
    } else if (mod >= 33) {
      phase = 'BREATHER';
      intensity = 0.3;
    }

    // Mercy damping if player armor is critically low
    if (armorRatio < 0.28) {
      intensity *= 0.72;
    }

    // Progressive escalation with distance
    const distScale = Math.min(1.65, 1 + distance / 3400);
    const zombieInterval = Math.max(0.85, (phase === 'PEAK' ? 1.55 : phase === 'BUILDUP' ? 2.4 : 3.6) / Math.sqrt(distScale));
    const zombieBatchSize = phase === 'PEAK' ? (distance > 1200 ? 3 : 2) : (this.rng() < 0.35 * distScale ? 2 : 1);
    const obstacleInterval = Math.max(0.72, (phase === 'PEAK' ? 1.08 : phase === 'BUILDUP' ? 1.38 : 1.75) / Math.pow(distScale, 0.45));

    return {
      phase,
      biome,
      biomeIndex: index,
      zombieInterval,
      zombieBatchSize,
      obstacleInterval,
      intensity: Math.min(1, intensity * distScale),
    };
  }

  pickZombieArchetype(distance: number, phase: DirectorPhase): ZombieArchetype {
    const r = this.rng();
    const isLate = distance > 2000;
    const isMid = distance > 700;

    if (phase === 'BREATHER') {
      return r < 0.75 ? 'runner' : 'leaper';
    }

    if (isLate) {
      if (r < 0.28) return 'runner';
      if (r < 0.48) return 'leaper';
      if (r < 0.67) return 'brute';
      if (r < 0.84) return 'riot';
      return 'volatile';
    }
    if (isMid) {
      if (r < 0.4) return 'runner';
      if (r < 0.62) return 'leaper';
      if (r < 0.78) return 'brute';
      if (r < 0.9) return 'volatile';
      return 'riot';
    }
    if (r < 0.62) return 'runner';
    if (r < 0.84) return 'leaper';
    if (r < 0.95) return 'brute';
    return 'volatile';
  }

  /**
   * Generates a guaranteed-solvable row of obstacles across the 4 highway lanes.
   */
  generateObstacleRow(distance: number, phase: DirectorPhase, armorRatio: number): ObstacleBlueprint[] {
    const { index: biomeIdx } = getBiomeForDistance(distance);
    const candidates: ObstacleBlueprint[] = [];

    // Guaranteed corridor: pick a safe lane reachable from lastSafeX
    const laneIndices = [0, 1, 2, 3];
    const maxShift = 6.2; // comfortably reachable between rows
    const reachableLanes = laneIndices.filter(
      (i) => Math.abs(LANE_CENTERS[i] - this.lastSafeX) <= maxShift
    );
    const safeLane =
      reachableLanes.length > 0
        ? reachableLanes[Math.floor(this.rng() * reachableLanes.length)]
        : 1;

    // Pick a contiguous 2-lane safe gap if possible (guarantees >= 5.2m corridor!)
    const safeNeighbor =
      safeLane === 0
        ? 1
        : safeLane === 3
          ? 2
          : this.rng() < 0.5
            ? safeLane - 1
            : safeLane + 1;

    const reservedFree = new Set<number>([safeLane, safeNeighbor]);

    // Determine how many blocking lanes to populate (0..2, never blocking reservedFree)
    const blockPool = laneIndices.filter((i) => !reservedFree.has(i));
    const maxBlocks = phase === 'BREATHER' ? 1 : blockPool.length;
    const desiredBlocks = Math.min(
      maxBlocks,
      phase === 'PEAK' ? (this.rng() < 0.7 ? 2 : 1) : (this.rng() < 0.45 ? 2 : 1)
    );

    // Shuffle blockPool
    for (let i = blockPool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [blockPool[i], blockPool[j]] = [blockPool[j], blockPool[i]];
    }

    for (let i = 0; i < desiredBlocks; i++) {
      const laneIdx = blockPool[i];
      const jitter = (this.rng() - 0.5) * 0.45;
      const type = this.pickObstacleType(biomeIdx, phase);
      const dims = OBSTACLE_DIMS[type];
      candidates.push({
        type,
        x: LANE_CENTERS[laneIdx] + jitter,
        width: dims.w,
        length: dims.l,
        height: dims.h,
        destructible: type === 'barricade' || type === 'barrel',
        explosive: type === 'barrel',
        scrapable: type !== 'barrel' && type !== 'supply' && type !== 'repair_kit',
        isSupply: false,
      });
    }

    // Frequent repair kit spawn in the guaranteed safe lane (faster when damaged!)
    const repairSpacing = armorRatio < 0.55 ? 150 : 230;
    const spawnRepair =
      distance >= repairSpacing * 0.7 && distance - this.lastRepairDist >= repairSpacing;

    // Occasionally place an explosive barrel or supply crate inside the open gap
    const spawnSupply =
      !spawnRepair &&
      distance - this.lastSupplyDist > (armorRatio < 0.45 ? 360 : 580) &&
      (phase === 'BREATHER' || this.rng() < 0.35);

    if (spawnRepair) {
      this.lastRepairDist = distance;
      const dims = OBSTACLE_DIMS.repair_kit;
      candidates.push({
        type: 'repair_kit',
        x: LANE_CENTERS[safeLane],
        width: dims.w,
        length: dims.l,
        height: dims.h,
        destructible: false,
        explosive: false,
        scrapable: false,
        isSupply: false,
        isRepair: true,
      });
    } else if (spawnSupply) {
      this.lastSupplyDist = distance;
      const dims = OBSTACLE_DIMS.supply;
      candidates.push({
        type: 'supply',
        x: LANE_CENTERS[safeLane],
        width: dims.w,
        length: dims.l,
        height: dims.h,
        destructible: false,
        explosive: false,
        scrapable: false,
        isSupply: true,
      });
    } else if (this.rng() < 0.22 && phase !== 'BREATHER') {
      // Optional explosive barrel placed on the edge of the safe lane so player can shoot it!
      const edgeX = (LANE_CENTERS[safeLane] + LANE_CENTERS[safeNeighbor]) * 0.5 + (this.rng() < 0.5 ? -1.4 : 1.4);
      const testList = [
        ...candidates,
        {
          type: 'barrel' as const,
          x: edgeX,
          width: OBSTACLE_DIMS.barrel.w,
          length: OBSTACLE_DIMS.barrel.l,
          height: OBSTACLE_DIMS.barrel.h,
          destructible: true,
          explosive: true,
          scrapable: false,
          isSupply: false,
        },
      ];
      if (hasReachableSafeCorridor(testList, this.lastSafeX, maxShift + 2.0).ok) {
        candidates.push(testList[testList.length - 1]);
      }
    }

    // Enforce mathematical corridor invariant
    let check = hasReachableSafeCorridor(candidates, this.lastSafeX, maxShift + 2.0);
    while (!check.ok && candidates.length > 0) {
      // Remove non-pickup obstacles until guaranteed solvable
      const idx = candidates.findIndex((c) => !c.isSupply && !c.isRepair);
      if (idx === -1) break;
      candidates.splice(idx, 1);
      check = hasReachableSafeCorridor(candidates, this.lastSafeX, maxShift + 2.0);
    }

    this.lastSafeX = check.bestSafeX;
    return candidates;
  }

  private pickObstacleType(biomeIdx: number, phase: DirectorPhase): ObstacleType {
    const r = this.rng();
    if (biomeIdx >= 2 && r < 0.26) return 'burning_car';
    if (r < 0.28) return 'sedan';
    if (r < 0.48) return 'police';
    if (r < 0.72) return 'barricade';
    if (r < 0.9 && phase !== 'BREATHER') return 'bus';
    return 'burning_car';
  }
}
