import { describe, expect, it } from 'vitest';
import { AIDirector } from '../systems/AIDirector';

describe('AIDirector Pacing & Biomes', () => {
  it('transitions smoothly across all 4 biomes by distance', () => {
    const dir = new AIDirector();
    expect(dir.update(0.1, 0, 1.0).biome.id).toBe('sunset');
    expect(dir.update(0.1, 1250, 1.0).biome.id).toBe('storm');
    expect(dir.update(0.1, 2500, 1.0).biome.id).toBe('quarantine');
    expect(dir.update(0.1, 3800, 1.0).biome.id).toBe('blood_dawn');
  });

  it('cycles through BUILDUP, PEAK, and BREATHER pacing phases', () => {
    const dir = new AIDirector();
    const phases = new Set<string>();
    for (let t = 0; t < 44; t += 2) {
      phases.add(dir.update(2, 600, 0.9).phase);
    }
    expect(phases.has('BUILDUP')).toBe(true);
    expect(phases.has('PEAK')).toBe(true);
    expect(phases.has('BREATHER')).toBe(true);
  });
});
