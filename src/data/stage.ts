import { EnemyId } from '../config/enemyDefs';
import { EntryKind } from '../config/types';
import type { PropSpawn } from '../world/envConfig';
import type { SectorDef } from '../world/sectors';
import type { StageTheme } from '../world/StageBackdrop';
import type { BossId, EncounterData, WaveSpawn } from './encounters.l1';

/** Datos que definen un nivel completo para StageScene (niveles 2 y 3). Cero lógica: sólo datos. */
export interface StageTrigger { id: string; x: number; banner: string; fade?: [number, number, number] }
export interface StageDef {
  id: number;
  /** Clave de escena Phaser ('Level2'…). */
  key: string;
  name: string;
  /** Texto de la barra de información. */
  hud: string;
  worldW: number;
  startX: number;
  sectors: SectorDef[];
  encounters: EncounterData[];
  props: PropSpawn[];
  theme: StageTheme;
  triggers: StageTrigger[];
  /** Nombre + subtítulo de cada jefe (cut-in de presentación). */
  bosses: Partial<Record<BossId, { name: string; sub: string }>>;
  /** Historia que se reproduce tras los resultados (id en STORIES). */
  next: string;
  /** Texto del banner de entrada. */
  banner: string;
  /** Texto de resultados: bonus de limpieza. */
  clearBonus: number;
  /** Eventos del escenario que el jefe dispara en sus fases (nombre de stageFx) [intro, fase2, fase3, colapso]. */
  bossFx: { intro?: string; p2?: string; p3?: string; collapse?: string };
  /** Eventos del escenario cuando se despeja cada encuentro (id → señales). Opcional. */
  wind: [number, number][];
}

export const mkE = (kind: EnemyId, entry: EntryKind = 'edge', side: 'L' | 'R' = 'R', at = 0, extra: Partial<WaveSpawn> = {}): WaveSpawn => ({ kind, entry, side, at, ...extra });
export type { BossId, EncounterData };
