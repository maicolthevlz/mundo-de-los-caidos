// =====================================================================
//  FICHA OFICIAL DE ESCALA (píxeles de pantalla a 1920×1080). REGLA ABSOLUTA: la escala corporal de cada personaje es UNA sola,
//  en idle / walk / attack / hit / knockdown / get-up / especiales. La pose sólo cambia el bounding box, nunca la escala.
//  La escala se aplica en SpriteRig.place: scale = display / t  (t = remuestreo ya horneado en el PNG; display = abajo).
//  Pivote = pies (px,py de assets.json); línea de suelo = y de mundo del luchador (sombra y z-index por Y).
//  Medido sobre el frame neutro (idle/walk_1) con tools/ + assets.json. Los TEMP_ usan un multiplicador FIJO (`bodyScale`/`crouch`).
// =====================================================================
export interface ScaleSheetRow {
  id: string;
  neutralFrame: string;
  /** Altura / ancho neutrales en px de pantalla. */
  height: number; width: number;
  /** Pivote (pies) dentro del frame neutro, px de pantalla. */
  pivot: [number, number];
  /** Factor `display` (config/scaleConfig.json) y escala de textura final (display / t). */
  display: number; scale: number;
  /** Multiplicador fijo del placeholder TEMP_ sobre el arte base (1 = arte propio). */
  tempBody?: number; tempCrouch?: number;
  note?: string;
}

export const SCALE_SHEET: ScaleSheetRow[] = [
  { id: 'KIBA', neutralFrame: 'idle_1', height: 346, width: 176, pivot: [88, 341], display: 0.57, scale: 0.714 },
  { id: 'SOREN', neutralFrame: 'soren_idle_1', height: 378, width: 208, pivot: [135, 373], display: 0.246, scale: 0.714 },
  { id: 'LOBO', neutralFrame: 'wolf_walk_1', height: 395, width: 361, pivot: [149, 386], display: 0.63, scale: 0.714 },
  { id: 'demon', neutralFrame: 'demon_walk_1', height: 368, width: 190, pivot: [87, 358], display: 1.17, scale: 0.78, note: 'Demonio Básico (arte propio)' },
  { id: 'stalker', neutralFrame: 'stalker_walk_1', height: 432, width: 466, pivot: [199, 417], display: 1.3, scale: 0.867, note: 'Ash Stalker (arte propio)' },
  { id: 'brute', neutralFrame: 'demon_walk_1', height: 412, width: 213, pivot: [97, 401], display: 1.17, scale: 0.78, tempBody: 1.12, note: 'Demonio Élite — TEMP_ (demon ×1.12)' },
  { id: 'beast', neutralFrame: 'demon_walk_1', height: 272, width: 205, pivot: [94, 265], display: 1.17, scale: 0.78, tempBody: 1, tempCrouch: 0.74, note: 'Bestia Abisal — TEMP_ (demon agazapado ×0.74 en Y)' },
  // OJO: la nota anterior decía "TEMP_ (demon tintado)" y ya no era cierta.
  // El Acólito tiene arte propio (l1m_acolyte_walk_*, acolyte_hit/death/special,
  // l1x_acolyte_ember_seal_*) y no lleva tint ni bodyScale. Comprobado en el
  // laboratorio de combate leyendo su EnemyDef en caliente.
  { id: 'acolyte', neutralFrame: 'l1m_acolyte_walk_01', height: 368, width: 190, pivot: [87, 358], display: 1.17, scale: 0.78, tempBody: 1, note: 'Acólito del Cenit — arte propio' },
  { id: 'warden', neutralFrame: 'stalker_walk_1', height: 432, width: 466, pivot: [199, 417], display: 1.3, scale: 0.867, tempBody: 1, note: 'Capitán Ceniza — TEMP_ (stalker tintado)' },
  { id: 'hercules', neutralFrame: 'demon_walk_1', height: 523, width: 270, pivot: [124, 508], display: 1.17, scale: 0.78, tempBody: 1.42, note: 'Hércules — TEMP_hercules_placeholder (demon ×1.42)' },
];
