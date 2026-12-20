import { describe, expect, it } from 'vitest';
import { AIDirector, findOpenCorridors } from '../systems/AIDirector';

describe('Repair kit spawning', () => {
  it('guarantees repair_kit spawns inside the safe corridor when armor is low', () => {
    const director = new AIDirector(() => 0.42);
    director.reset();

    let repairSpawns = 0;
    for (let d = 100; d <= 650; d += 50) {
      const row = director.generateObstacleRow(d, 'PEAK', 0.35);
      const kit = row.find((o) => o.isRepair);
      if (kit) {
        repairSpawns++;
        // Verify repair kit does not block corridors
        const corridors = findOpenCorridors(row);
        expect(corridors.some((c) => kit.x >= c.minX && kit.x <= c.maxX)).toBe(true);
      }
    }

    expect(repairSpawns).toBeGreaterThanOrEqual(3);
  });

  it('spawns repair kits periodically even at healthy armor', () => {
    const director = new AIDirector(() => 0.5);
    director.reset();

    let repairSpawns = 0;
    for (let d = 100; d <= 900; d += 60) {
      const row = director.generateObstacleRow(d, 'BUILDUP', 0.9);
      if (row.some((o) => o.type === 'repair_kit' && o.isRepair)) {
        repairSpawns++;
      }
    }

    expect(repairSpawns).toBeGreaterThanOrEqual(3);
  });
});
