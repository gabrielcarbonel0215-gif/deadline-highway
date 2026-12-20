import { describe, expect, it } from 'vitest';
import { MIN_CORRIDOR_WIDTH } from '../core/Constants';
import { AIDirector, hasReachableSafeCorridor } from '../systems/AIDirector';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('AIDirector Corridor Solver', () => {
  it('guarantees at least one >= 5.2m reachable safe corridor across 1,000 consecutive rows', () => {
    const director = new AIDirector(seededRng(2026));
    let prevSafeX = 0;

    for (let i = 0; i < 1000; i++) {
      const dist = i * 48;
      const phase = i % 3 === 0 ? 'PEAK' : i % 3 === 1 ? 'BUILDUP' : 'BREATHER';
      const row = director.generateObstacleRow(dist, phase, 0.8);
      const check = hasReachableSafeCorridor(row, prevSafeX, 8.5, MIN_CORRIDOR_WIDTH);

      expect(check.maxWidth).toBeGreaterThanOrEqual(MIN_CORRIDOR_WIDTH);
      expect(check.ok).toBe(true);
      prevSafeX = check.bestSafeX;
    }
  });
});
