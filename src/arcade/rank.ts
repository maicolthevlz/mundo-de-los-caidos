// RANGO del nivel (D–S). Datos configurables: puntos por score, daño recibido, continues, tiempo.
export type Rank = 'D' | 'C' | 'B' | 'A' | 'S';
export const RANKS: Rank[] = ['D', 'C', 'B', 'A', 'S'];

export const RANK_CFG = {
  /** Score del nivel (sin bonus) que da +1 punto de rango cada umbral. */
  scoreSteps: [18000, 32000, 46000],
  /** Golpes recibidos (hazards y enemigos): ≤ n → puntos. */
  damage: [{ max: 6, pts: 1 }, { max: 16, pts: 0.5 }],
  noContinuePts: 0.5,
  /** Tiempo objetivo (s): por debajo → +0.5. */
  parSecs: 900,
  parPts: 0.5,
  livesFullPts: 0.5,
};

export interface RankInput { levelScore: number; hits: number; continues: number; secs: number; lives: number; maxLives: number }

export function computeRank(i: RankInput): { rank: Rank; points: number } {
  const C = RANK_CFG;
  let pts = C.scoreSteps.filter((t) => i.levelScore >= t).length;
  for (const d of C.damage) if (i.hits <= d.max) { pts += d.pts; break; }
  if (i.continues === 0) pts += C.noContinuePts;
  if (i.secs <= C.parSecs) pts += C.parPts;
  if (i.lives >= i.maxLives) pts += C.livesFullPts;
  const idx = Math.max(0, Math.min(4, Math.floor(pts)));
  return { rank: RANKS[idx], points: pts };
}
