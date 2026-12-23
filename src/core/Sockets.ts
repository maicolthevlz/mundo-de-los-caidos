// =====================================================================
//  PUNTOS DE ANCLAJE (SOCKETS) POR FRAME.
//
//  PROBLEMA QUE RESUELVE
//  Los efectos se colocaban con desplazamientos fijos por tecnica. Un offset
//  que cuadra en la pose 2 falla en la 5, porque la mano ya se ha movido: de
//  ahi la sensacion de poderes despegados del personaje. El tipo FrameDef ya
//  preveia un campo `hand`, pero ninguno de los 1671 frames lo traia.
//
//  QUE HAY AQUI
//  Una tabla generada por tools/extract_sockets.py con, para CADA frame, los
//  puntos en PIXELES DE TEXTURA. Al estar en el mismo espacio que usa
//  SpriteRig para dibujar, convertirlos a mundo es la misma cuenta que hace
//  el sprite, sin correcciones a ojo:
//
//      mundo.x = ax + facing * escala * (tx - pivotX)
//      mundo.y = ay          + escala * (ty - pivotY)
//
//  FIABILIDAD
//  `hand` sale de la LUZ que el propio dibujo pinta cuando el frame tiene un
//  poder cargandose (467 frames: justo los de ataque), y de la silueta en el
//  resto. `head`, `chest`, `foot` y el pivote salen de la silueta y son
//  fiables en todos. Quien pida un socket que no existe recibe null y el que
//  llama decide: nunca se inventa una posicion.
// =====================================================================

import {SOCKET_OVERRIDES} from './SocketOverrides';
export type SocketName = 'head' | 'chest' | 'hand' | 'weapon' | 'foot' | 'front';

interface SocketFrame {
  head: [number, number]; chest: [number, number]; hand: [number, number];
  weapon: [number, number]; foot: [number, number]; front: [number, number];
  top: number; bottom: number; px: number; py: number;
  /** De donde salio la mano: 'luz' (fiable) o 'silueta' (aproximada). */
  c?: string;
}

let TABLA: Record<string, SocketFrame> = {};

export function cargarSockets(datos: unknown): void {
  const d = datos as { frames?: Record<string, SocketFrame> } | undefined;
  TABLA = {...(d?.frames ?? {})};
  for (const [id,points] of Object.entries(SOCKET_OVERRIDES)) {
    if (TABLA[id]) TABLA[id] = {...TABLA[id],...points,c:points.hand?'manual':TABLA[id].c};
    // Frames sin medición automática (packs añadidos después del extractor): el punto revisado
    // a mano es la única fuente; antes se descartaba y el efecto caía en un sitio genérico.
    else TABLA[id] = {...points,c:points.hand?'manual':undefined} as unknown as SocketFrame;
  }
}

export const haySockets = (): boolean => Object.keys(TABLA).length > 0;

/** Punto en pixeles de TEXTURA, tal y como lo midio el extractor. */
export function socketTextura(frameId: string, n: SocketName): [number, number] | null {
  const f = TABLA[frameId];
  return f ? f[n] ?? null : null;
}

/** Altura real del dibujo en px de textura: sirve para escalar un FX al cuerpo. */
export function altoTextura(frameId: string): number | null {
  const f = TABLA[frameId];
  return f && f.bottom !== undefined && f.top !== undefined ? Math.max(1, f.bottom - f.top) : null;
}

/** true si la mano de ese frame se midio sobre la luz del propio dibujo. */
export function manoFiable(frameId: string): boolean {
  return TABLA[frameId]?.c === 'luz' || TABLA[frameId]?.c === 'manual';
}

/**
 * Convierte un socket a coordenadas de mundo aplicando la MISMA transformada
 * que SpriteRig.place. `pivotX/pivotY` y `escala` son los del FrameDef que se
 * esta dibujando ahora mismo, no los de la pose en la que se escribio el
 * efecto: por eso el punto sigue a la animacion.
 */
export function socketMundo(
  frameId: string, n: SocketName,
  ax: number, ay: number, facing: number,
  pivotX: number, pivotY: number, escala: number, escalaY = escala, rotacion = 0,
): { x: number; y: number } | null {
  const p = socketTextura(frameId, n);
  if (!p) return null;
  const dx = facing * escala * (p[0] - pivotX);
  const dy = escalaY * (p[1] - pivotY);
  const cos = Math.cos(rotacion), sin = Math.sin(rotacion);
  return { x: ax + dx * cos - dy * sin, y: ay + dx * sin + dy * cos };
}
