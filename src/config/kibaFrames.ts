import { BOX_SCALE, KIBA_SCALE } from './gameConfig';
import SCALE from './scaleConfig.json';
import { RelBox } from './types';

// =====================================================================
//  CAPA DE ADAPTACIÓN DE SPRITES (assets v2)
//  tools/prep_assets.py limpia los PNG originales (halo, matte, sombras horneadas,
//  RGB bajo alfa 0) y los recorta a su caja útil dejando el PIVOTE (pies) por frame en
//  assets.json. Aquí solo se aplica UNA escala global por personaje:
//     display = kibaScale * norm[pack]   (norm solo compensa el tamaño del ARTE)
//     scale   = display / t              (t = remuestreo de la textura, ya horneado)
// =====================================================================

export interface FrameDef {
  tex: string; // clave de textura en Phaser
  pivotX: number; // px de la textura (punto de apoyo en el suelo)
  pivotY: number;
  scale: number;
  pack: string;
  width?: number;
  height?: number;
  rasterDensity?: number;
  rasterDensityY?: number;
  offX?: number;
  offY?: number;
  hand?: { x: number; y: number };
  portraitCrop?: { x: number; y: number; side: number };
}

export interface AssetsMeta {
  frames: Record<string, { file: string; w: number; h: number; px: number; py: number; t: number; pack: string; exactPivot?: boolean; displayScale?: number; hand?: { x: number; y: number }; hurtbox?: RelBox }>;
  packs: Record<string, { count: number; t: number; kind: 'kiba' | 'enemy' | 'wolf' | 'soren' | 'fx' }>;
}

const NORM = SCALE.norm as Record<string, number>;
const ENEMY = SCALE.enemyDisplay as Record<string, number>;

const FOOT_GAP = 5;
const GROUND_MAX = 14;

export const texKey = (id: string) => `g_${id}`;

export function buildFrames(meta: AssetsMeta): Record<string, FrameDef> {
  const out: Record<string, FrameDef> = {};
  const packScales = new Map<string, number>();
  for (const [id, f] of Object.entries(meta.frames)) {
    const kind = meta.packs[f.pack].kind;
    const display = kind === 'kiba' ? KIBA_SCALE * (NORM[f.pack] ?? NORM[f.pack.split('_')[0]] ?? 1)
      : kind === 'wolf' ? SCALE.wolfScale
      : kind === 'soren' ? SCALE.sorenScale * (SCALE.sorenNorm as Record<string, number>)[f.pack.split('_')[1]]
      : ENEMY[f.pack.split('_')[0]] ?? 1;
    const scale = f.displayScale ?? display / f.t;
    const source = f.file.slice(0, f.file.lastIndexOf('/'));
    const densityGroup = f.pack + '/' + source;
    const registeredScale = packScales.get(densityGroup);
    if (kind !== 'fx') {
      if (!Number.isFinite(scale) || scale <= 0 || registeredScale !== undefined && scale !== registeredScale) {
        throw Error('Unexpected art scale in ' + f.pack + '/' + id);
      }
      packScales.set(densityGroup, scale);
    }
    // ESTÁNDAR DE LÍNEA DE SUELO: toda pose con apoyo (pisada a 0–GROUND_MAX px del pivote) se alinea
    // para que la pisada quede SIEMPRE a FOOT_GAP px (pantalla) sobre el pivote. Las poses aéreas
    // (hueco fuera de ese rango) y los frames con polvo/impacto horneado bajo el cuerpo no se tocan.
    const gap = (f.h - f.py) * scale;
    const pivotY = !f.exactPivot && kind !== 'enemy' && gap >= 0 && gap <= GROUND_MAX ? f.h - FOOT_GAP / scale : f.py;
    out[id] = { tex: texKey(id), pivotX: f.px, pivotY, scale, pack: f.pack, width:f.w, height:f.h };
    if (f.hand) out[id].hand = f.hand;
    if (f.hurtbox) KIBA_HURTBOX[id] = f.hurtbox;
    if (id.startsWith('k_')) KIBA_HURTBOX[id] = kiba2Hurt(id, f.pack, (f.py) * scale, f.w * scale);
  }
  // Placeholder de HIT de Kiba (NO hay asset de daño): se reutiliza idle_1 con recoil procedural.
  out['hit_placeholder'] = { ...out['idle_1'] };
  return out;
}

// ---------------------------------------------------------------------
//  Animaciones en bucle (duración por frame en frames de sim @60Hz)
// ---------------------------------------------------------------------
/** Idle NUEVO de Kiba (pack kiba_idle_combat_v2): 5 frames, duraciones del manifest (≈ 617/217/200/233/233 ms). */
export const KIBA_IDLE_FRAMES = ['k_idle_1', 'k_idle_2', 'k_idle_3', 'k_idle_4', 'k_idle_5'];
export const KIBA_IDLE_DURS = [37, 13, 12, 14, 14];
export const IDLE_FRAMES = ['idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5'];
export const IDLE_FRAME_DUR = 15; // respiración tranquila (~1.25 s por ciclo)
export const WALK_FRAMES = ['walk_1', 'walk_2', 'walk_3', 'walk_4', 'walk_5'];

// ---------------------------------------------------------------------
//  HURTBOXES por pose (relativas a los pies, mirando a la derecha).
//  Definidas a escala 0.5 y reescaladas por BOX_SCALE (= KIBA_SCALE/0.5).
// ---------------------------------------------------------------------
const STAND: RelBox = { x: -42, w: 84, y: 8, h: 250 };
const raw: Record<string, RelBox> = {
  default: STAND,
  walk_1: STAND, walk_2: STAND, walk_3: STAND, walk_4: STAND, walk_5: STAND,
  jump_1: { x: -50, w: 100, y: 8, h: 185 },
  jump_2: { x: -42, w: 84, y: 8, h: 240 },
  jump_3: { x: -55, w: 110, y: 6, h: 190 },
  jump_4: { x: -48, w: 96, y: 6, h: 215 },
  jump_5: { x: -55, w: 110, y: 8, h: 160 },
  combo_1: { x: -60, w: 110, y: 8, h: 215 },
  combo_2: { x: -66, w: 120, y: 8, h: 220 },
  combo_3: { x: -48, w: 96, y: 8, h: 240 },
  combo_4: { x: -52, w: 100, y: 8, h: 235 },
  combo_5: { x: -30, w: 190, y: 8, h: 150 },
  hit_placeholder: { x: -46, w: 92, y: 8, h: 245 },
  // --- especiales: poses agachadas / aéreas
  flash_fang_1: { x: -60, w: 120, y: 8, h: 190 }, flash_fang_2: { x: -55, w: 130, y: 8, h: 200 },
  flash_fang_3: { x: -40, w: 150, y: 8, h: 205 }, flash_fang_4: { x: -40, w: 150, y: 8, h: 215 }, flash_fang_5: { x: -50, w: 120, y: 8, h: 215 },
  thunder_rising_1: { x: -60, w: 120, y: 8, h: 200 }, thunder_rising_2: { x: -50, w: 100, y: 8, h: 235 },
  thunder_rising_3: { x: -45, w: 95, y: 4, h: 240 }, thunder_rising_4: { x: -45, w: 95, y: 4, h: 240 }, thunder_rising_5: { x: -45, w: 95, y: 8, h: 240 },
  volt_breaker_1: { x: -60, w: 120, y: 8, h: 200 }, volt_breaker_2: { x: -60, w: 120, y: 8, h: 205 },
  volt_breaker_3: { x: -55, w: 110, y: 8, h: 215 }, volt_breaker_4: { x: -55, w: 110, y: 8, h: 215 }, volt_breaker_5: { x: -55, w: 110, y: 8, h: 200 },
  // --- knockdown humano (nunca golpeable en el suelo, pero la caja existe por coherencia/debug)
  kd_light_1: { x: -50, w: 104, y: 8, h: 235 }, kd_1: { x: -50, w: 104, y: 8, h: 235 }, kd_2: { x: -50, w: 104, y: 8, h: 235 },
  kd_3: { x: -62, w: 130, y: 20, h: 190 }, kd_4: { x: -80, w: 170, y: 20, h: 130 },
  kd_5: { x: -105, w: 220, y: 0, h: 70 }, kd_6: { x: -105, w: 220, y: 0, h: 70 }, kd_7: { x: -105, w: 220, y: 0, h: 60 },
  raijin_dive_1: { x: -55, w: 110, y: 8, h: 200 }, raijin_dive_2: { x: -55, w: 110, y: 8, h: 200 },
  raijin_dive_3: { x: -70, w: 140, y: 0, h: 190 }, raijin_dive_4: { x: -70, w: 140, y: 0, h: 190 }, raijin_dive_5: { x: -60, w: 120, y: 8, h: 170 },
};

export const KIBA_HURTBOX: Record<string, RelBox> = Object.fromEntries(
  Object.entries(raw).map(([k, r]) => [k, { x: r.x * BOX_SCALE, w: r.w * BOX_SCALE, y: r.y * BOX_SCALE, h: r.h * BOX_SCALE }]),
);

/** Para cajas nuevas definidas a escala 0.5. */
export const scaleBox = (r: RelBox): RelBox => ({ x: r.x * BOX_SCALE, w: r.w * BOX_SCALE, y: r.y * BOX_SCALE, h: r.h * BOX_SCALE });

/**
 * Hurtbox de los frames NUEVOS (k_*): se deriva de la silueta real (altura sobre los pies × factor).
 * Px de juego, ya en escala final (NO se multiplica por BOX_SCALE). Los packs con VFX horneado
 * (flash/thunder/volt) usan un factor menor para que la caja siga al CUERPO y no al rayo.
 */
function kiba2Hurt(id: string, pack: string, heightAbove: number, texW: number): RelBox {
  const vfx = /^k_(flash|thunder|volt)$/.test(pack);
  const lying = /^k_(kd|death)$/.test(pack) || /^k_getup$/.test(pack);
  const hMax = 300;
  const h = Math.max(46, Math.min(hMax, heightAbove * (vfx ? 0.62 : 0.88)));
  const w = lying ? Math.min(240, texW * 0.8) : h < 200 ? 128 : 100;
  void id;
  return { x: -w / 2, w, y: 9, h };
}

/** Línea de tiempo de animación: [frameId, frame de inicio][] (ordenada). Devuelve el frame vigente en `f`. */
export type Timeline = [string, number][];
export function tlPick(tl: Timeline, f: number): string {
  let id = tl[0][0];
  for (const [fid, at] of tl) { if (f >= at) id = fid; else break; }
  return id;
}
