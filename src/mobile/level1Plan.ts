import { ENCOUNTERS_L1 } from '../data/encounters.l1';
import type { EnemyId } from '../config/enemyDefs';

export const L1_SECTOR_ASSETS = 'l1SectorAssets';

const l1Owners = new Set<string>(['hercules', ...ENCOUNTERS_L1.flatMap(e => e.waves.flatMap(w => w.spawns.map(s => s.kind)))]);

export function level1PackOwner(pack: string): string | undefined {
  if (pack === 'b3_hercules') return 'hercules';
  const owner = pack.replace(/^(?:divine_boss_|l1[mxr]_|x_)/, '').split('_')[0];
  return l1Owners.has(owner) ? owner : undefined;
}

export function level1WaveEnemies(encounter: number, wave = 0): EnemyId[] {
  const e = ENCOUNTERS_L1[encounter];
  if (!e) return [];
  return e.boss ? [e.boss] : [...new Set(e.waves[wave]?.spawns.map(s => s.kind))];
}
