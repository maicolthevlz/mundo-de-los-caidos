// =====================================================================
//  DifficultyConfig. NORMAL = experiencia estándar. DIFÍCIL cambia agresividad, composición de encuentros, vida y daño
//  de forma MODERADA (no "x5 de vida"). MANIAC: arquitectura lista, se desbloquea al terminar la campaña.
// =====================================================================
export type DiffId = 'NORMAL' | 'HARD' | 'MANIAC';

export interface DiffCfg {
  id: DiffId; label: string; sub: string;
  /** Vida / daño de los enemigos y daño recibido por el jugador. */
  hpMul: number; enemyDmgMul: number; dmgMul: number;
  /** Agresividad: recorta cooldowns/tiempos de posición; más atacantes simultáneos. */
  aggression: number; extraAttackers: number;
  /** Composición: refuerzos extra por oleada (fracción de la oleada, redondeada hacia arriba) y tope de simultáneos extra. */
  extraSpawns: number; extraAlive: number;
  /** Multiplicador de puntuación. */
  scoreMul: number;
  /** Se necesita haber terminado la campaña. */
  locked: boolean;
}

export const DIFFS: Record<DiffId, DiffCfg> = {
  NORMAL: { id: 'NORMAL', label: 'NORMAL', sub: 'EXPERIENCIA ESTÁNDAR', hpMul: 1, enemyDmgMul: 1, dmgMul: 1, aggression: 1, extraAttackers: 0, extraSpawns: 0, extraAlive: 0, scoreMul: 1, locked: false },
  HARD: { id: 'HARD', label: 'DIFÍCIL', sub: 'MÁS AGRESIVOS · REFUERZOS · +25% VIDA · +20% DAÑO', hpMul: 1.25, enemyDmgMul: 1.2, dmgMul: 1, aggression: 0.75, extraAttackers: 1, extraSpawns: 0.25, extraAlive: 1, scoreMul: 1.5, locked: false },
  MANIAC: { id: 'MANIAC', label: 'MANIAC', sub: 'MUCHOS ENEMIGOS · MUY AGRESIVOS · x2 PUNTOS', hpMul: 1.4, enemyDmgMul: 1.35, dmgMul: 1, aggression: 0.6, extraAttackers: 1, extraSpawns: 0.5, extraAlive: 2, scoreMul: 2, locked: true },
};

class Difficulty {
  id: DiffId = 'NORMAL';
  get cfg(): DiffCfg { return DIFFS[this.id]; }
  set(id: DiffId): void { this.id = id; }
}
export const difficulty = new Difficulty();
