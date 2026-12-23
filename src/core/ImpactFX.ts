import { HitData } from '../config/types';
import { WorldCtx } from './Fighter';
import { quality } from '../config/quality';

/**
 * JERARQUÍA DE EFECTOS de un impacto (BASIC → HEAVY → FINISHER → SUPER). Un solo sitio: añadir un nivel o cambiar la
 * intensidad = editar aquí. El hitstop, el shake base, las chispas y el flash de la víctima ya salen de config/feedback.ts.
 *
 *  light/medium : nada extra (chispas + luz mínima que ya pone Effects.spark)
 *  heavy        : impulso de cámara pequeño + polvo
 *  finisher     : microzoom 3 %, impulso, onda de choque, luz grande, cae un rayo azul si es eléctrico (aberración leve)
 *  super        : lo orquesta SuperFX (zoom mayor, aberración, distorsión, flash) — aquí solo el remate por golpe
 */
export function hitFeedback(w: WorldCtx, h: HitData, x: number, y: number, h0: number, layeredStrike=false): void {
  const e = w.effects, py = y - h0, blue = !!h.fxBlue, dir = h.dir;
  if (h.super) {
    if (h.level === 'finisher') {
      w.cam.punchZoom(0.06, 3, 6, 22); w.cam.impulse(dir, 0, 9);
      e.shockwave(x, py, 2.2, blue ? 0x9fd8ff : 0xffffff, y);
      w.screen.aberration(0.012, 260); w.screen.wave(screenX(w, x), screenY(w, py), 0.05, 420);
      e.light(x, py, 640, 0.9, 380, h.metal?0xb876a4:0xbfe4ff);
    } else {
      w.cam.impulse(dir, 0, 2.5);
      e.light(x, py, 300, 0.55, 200, 0x9fd8ff);
    }
    return;
  }
  if (h.level === 'heavy') {
    w.cam.impulse(dir, 0, 2.5);
    if(!layeredStrike)e.light(x, py, 250, 0.55, 220, blue ? 0x9fd8ff : 0xfff0d0);
  } else if (h.level === 'finisher') {
    w.cam.punchZoom(0.015, 3, 3, 12); w.cam.impulse(dir, 0, 3);
    if(layeredStrike)return;
    e.shockwave(x, py, 1.1, blue ? 0x9fd8ff : 0xfff0d0, y);
    e.light(x, py, 380, 0.75, 280, blue ? 0xbfe4ff : 0xfff0d0);
    if (blue && quality.level !== 'low') { w.screen.aberration(0.006, 150); e.arcs(x, py, 6, 90, dir > 0 ? 0 : Math.PI, 2.6); e.glow(x, py, 300, 220, 0.7); }
  }
}

function screenX(w: WorldCtx, x: number): number { const c = w.scene.cameras.main; return (x - c.scrollX - c.width / 2) * c.zoom + c.width / 2; }
function screenY(w: WorldCtx, y: number): number { const c = w.scene.cameras.main; return (y - c.scrollY - c.height / 2) * c.zoom + c.height / 2; }
