import Phaser from 'phaser';
import type { CharId } from '../config/characters';

/** Estado de la sesión de juego que viaja entre escenas (selección de personaje, nivel actual, resultados). */
export interface RunResult {
  level: number; levelName: string; score: number; kills: number; bestCombo: number; secs: number;
  lives: number; bonus: number; clear: number; lifeBonus: number; noContinue: number; total: number; high: number; newHigh: boolean;
  /** Golpes recibidos, bonus sin daño y rango (D–S). */
  damage?: number; noDamage?: number; rank?: string; continues?: number;
}

export interface Checkpoint { id: string; idx: number; scroll: number; pursuitHp?:number;
  /** Punto intermedio de la persecución: etapa ya alcanzada, vida de Hércules allí y vida al empezar (bandas). */
  pursuitMid?:{driveTime:number;hp:number;startHp:number} }
/** Estadísticas acumuladas de la campaña (para CAMPAIGN CLEAR). */
export interface CampaignStats { secs: number; score: number; bosses: string[]; ranks: string[]; char: string; kills: number }
export const session = {
  /** CAMPAÑA (flujo normal) o STAGE (Stage Select: no afecta al progreso principal). */
  mode: 'CAMPAIGN' as 'CAMPAIGN' | 'STAGE',
  /** true cuando los créditos que vienen son el cierre de la campaña. */
  campaignEnding: false,
  campaign: { secs: 0, score: 0, bosses: [], ranks: [], char: 'KIBA', kills: 0 } as CampaignStats,
  char: 'KIBA' as CharId,
  level: 1,
  /** true si se llegó por el flujo normal (menú → selección). */
  viaMenu: false,
  result: null as RunResult | null,
  /** Checkpoint del nivel en curso (sobrevive al reinicio de la escena). */
  checkpoint: null as Checkpoint | null,
  /** Acertijos de campaña resueltos en el nivel actual (se conservan al reanudar desde un checkpoint). */
  campaignSolved: [] as string[],
  /** Estadísticas que se arrastran al retomar desde un checkpoint tras un Continue. */
  carry: null as null | { continues: number; kills: number; bestCombo: number; frames: number; damage: number },
};

/** Niveles disponibles (1–3). La arquitectura admite más añadiendo entradas (ver README). */
export interface LevelEntry { id: number; name: string; scene: string; intro: string | null; /** Historia que sigue a los resultados cuando no hay nivel siguiente (gancho del siguiente arco). */ outro?: string }
export const LEVELS: LevelEntry[] = [
  { id: 1, name: 'CALLE DE CENIZA', scene: 'Level', intro: 'level1' },
  { id: 2, name: 'TIERRAS DE LA TORMENTA', scene: 'Level2', intro: 'level2' },
  { id: 3, name: 'OLIMPO CAÍDO', scene: 'Level3', intro: 'level3' },
  { id: 4, name: 'INFIERNO', scene: 'Level4', intro: 'level4' },
  { id: 5, name: 'VACÍO ETERNO', scene: 'Level5', intro: 'level5' },
  // El epílogo entra por su propia historia ('origin'), que es EL GIRO: por eso
  // su intro no es un título de nivel sino la secuencia del Fragmento.
  { id: 6, name: 'EL ORIGEN ROTO', scene: 'Level6', intro: 'level6', outro: 'ending' },
];
/** Nivel inicial elegido por URL (?level=2) — atajo de pruebas; por defecto 1. */
export const startLevel = (): number => { const n = Number(new URLSearchParams(window.location.search).get('level')); return n >= 1 && n <= LEVELS.length ? n : 1; };
export const levelById = (id: number): LevelEntry | undefined => LEVELS.find((l) => l.id === id);

export const flow = {
  busy: false,
  /** Cambio de escena con fundido (sólo para ayudar a la carga / transiciones de pantalla). */
  go(from: Phaser.Scene, key: string, data?: object, ms = 360, rgb: [number, number, number] = [0, 0, 0]): void {
    if (flow.busy) return;
    flow.busy = true;
    const cam = from.cameras.main;
    cam.fadeOut(ms, rgb[0], rgb[1], rgb[2]);
    cam.once('camerafadeoutcomplete', () => {
      flow.busy = false;
      if (from.scene.isActive('UI')) from.scene.stop('UI');
      from.scene.start(key, data);
    });
  },
};
