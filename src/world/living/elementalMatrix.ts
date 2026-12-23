import type { HitData } from '../../config/types';
import type { Fighter } from '../../core/Fighter';

// =====================================================================
//  MATRIZ ELEMENTO × MATERIAL (Cataclismo Vivo II, fase 3)
//
//  Qué pasa cuando un golpe de cierto elemento toca un material. Es la ÚNICA
//  tabla: la consumen los destructibles en el punto de contacto real del golpe
//  (DestructibleProp.hitFx). No cambia daño ni estados: toda celda activa hoy es
//  VISUAL. Las que tendrían consecuencias jugables quedan marcadas y apagadas.
//
//  Clases:  visual · fisica (empuje/escombro ambiental) · jugable (aprobada)
//           experimental (implementable, apagada) · incompatible (no reacciona)
//           pendiente (necesita arte o un material que aún no existe en runtime)
// =====================================================================

export type Element = 'electric' | 'fire' | 'metal' | 'divine' | 'void' | 'earth' | 'time' | 'ice' | 'plain';
export type Material = 'metal' | 'wood' | 'stone' | 'glass' | 'water' | 'ice' | 'ash' | 'marble' | 'flesh';
export type CellClass = 'visual' | 'fisica' | 'jugable' | 'experimental' | 'incompatible' | 'pendiente';
/** Respuesta visual que sabe ejecutar el consumidor (DestructibleProp.elementalFx). */
export type Response = 'arcs' | 'ember' | 'heat' | 'sparksWhite' | 'shards' | 'motesGold' | 'motesViolet' | 'dust' | 'none';
export interface Cell { cls: CellClass; fx: Response; note: string }

const C = (cls: CellClass, fx: Response, note: string): Cell => ({ cls, fx, note });
const NONE = C('incompatible', 'none', 'sin reacción propia');

export const ELEMENT_MATERIAL: Record<Element, Partial<Record<Material, Cell>>> = {
  electric: {
    metal: C('visual', 'arcs', 'descarga: arcos azules y parpadeo de luz en el punto de contacto'),
    glass: C('visual', 'arcs', 'chispa fría en cristal (farolas, paneles)'),
    water: C('experimental', 'arcs', 'electrificar charcos causaría daño en área: apagado hasta aprobar balance'),
    wood: NONE, stone: NONE,
  },
  fire: {
    wood: C('visual', 'ember', 'combustión visual: brasas y llama corta; sin quemar el objeto por sí solo'),
    metal: C('visual', 'heat', 'calor: luz anaranjada breve sobre la chapa'),
    ice: C('pendiente', 'none', 'vapor: no hay destructibles de hielo en runtime todavía'),
    stone: NONE, glass: NONE,
  },
  metal: {
    metal: C('visual', 'sparksWhite', 'cadena contra chapa: chispas blancas direccionales'),
    glass: C('visual', 'shards', 'cristal extra que sale en la dirección del golpe'),
    wood: C('fisica', 'dust', 'astillas y polvo'), stone: C('fisica', 'dust', 'polvo mineral'),
  },
  divine: { metal: C('visual', 'motesGold', 'fragmentos luminosos'), stone: C('visual', 'motesGold', 'polvo dorado'), wood: C('visual', 'motesGold', 'fragmentos luminosos'), glass: C('visual', 'motesGold', 'destello') },
  void: { metal: C('visual', 'motesViolet', 'residuo del vacío'), stone: C('visual', 'motesViolet', 'residuo del vacío'), wood: C('visual', 'motesViolet', 'residuo del vacío'), glass: C('visual', 'motesViolet', 'residuo del vacío') },
  earth: { metal: C('fisica', 'dust', 'masa: polvo y escombro'), stone: C('fisica', 'dust', 'masa: polvo mineral'), wood: C('fisica', 'dust', 'astillas'), glass: C('fisica', 'shards', 'cristal') },
  time: { metal: C('pendiente', 'none', 'suspensión de fragmentos: necesita reloj de partículas por zona'), stone: C('pendiente', 'none', 'ídem'), wood: C('pendiente', 'none', 'ídem') },
  ice: { metal: C('pendiente', 'none', 'escarcha: no hay ataques de hielo de jugador'), water: C('pendiente', 'none', 'congelar charcos: experimental futuro') },
  plain: { glass: C('fisica', 'shards', 'cristal'), wood: C('fisica', 'dust', 'astillas'), stone: C('fisica', 'dust', 'polvo') },
};

/** Material de un destructible por familia (lo que ya distinguía impactMaterial, más cristal). */
export function propMaterial(family: string): Material {
  if (/streetlamp|panel|sign/.test(family)) return 'glass';
  if (/wood|crate_wood|barricade|log|cart|totem/.test(family)) return 'wood';
  if (/marble|statue|column|altar|amphora|urn|planter|bench/.test(family)) return 'stone';
  if (/crystal/.test(family)) return 'glass';
  return 'metal';
}

/** Elemento del golpe: lo declara el propio golpe y, si no, el personaje que lo da. */
export function hitElement(h: HitData, from: Fighter): Element {
  if (h.fxBlue || h.vfxElement === 'electric') return 'electric';
  if (h.fire || h.vfxElement === 'fire') return 'fire';
  // La cadena (metal) manda sobre el halo del vacío de Soren: contra chapa debe sonar y
  // verse como metal; el residuo del vacío queda para sus técnicas sin cadena.
  if (h.metal) return 'metal';
  if (h.vfxElement === 'divine') return 'divine';
  if (h.vfxElement === 'void') return 'void';
  if (h.claw) return 'earth';
  const c = (from as Fighter & { cfg?: { id?: string; fx?: string }; isWolf?: boolean }).cfg;
  if ((from as { isWolf?: boolean }).isWolf) return 'earth';
  if (c?.id === 'AZAEL') return 'divine';
  if (c?.fx === 'electric' || c?.fx === 'fire' || c?.fx === 'metal') return c.fx as Element;
  return 'plain';
}

export const cellFor = (el: Element, mat: Material): Cell => ELEMENT_MATERIAL[el]?.[mat] ?? NONE;
/** Registro acotado de reacciones resueltas (QA). */
export const elementalLog: { el: Element; mat: Material; fx: Response; cls: CellClass }[] = [];
export function logReaction(el: Element, mat: Material, c: Cell): void { elementalLog.push({ el, mat, fx: c.fx, cls: c.cls }); if (elementalLog.length > 60) elementalLog.shift(); }
