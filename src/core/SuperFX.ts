import { WorldCtx } from './Fighter';
import { quality } from '../config/quality';
import { GAME_W } from '../config/gameConfig';

/**
 * SECUENCIA VISUAL DE SUPER (todo procedural, nada horneado en el sprite). Data-driven: cada super tiene su SuperFXSpec y la
 * secuencia se dispara por FRAME del movimiento (sim a 60 Hz → respeta hitstop/slow-mo y no deja temporizadores sueltos).
 * Todo lo que "dura" (viñeta, zoom, saturación) se auto-libera en ScreenFX/CameraRig: si el super se interrumpe, la pantalla vuelve sola.
 *
 *  begin   → carga: escenario se oscurece, pierde saturación, la viñeta sube.
 *  charge  → destellos azules crecientes sobre Kiba (rim light) y respuesta del ambiente.
 *  open    → abre brazos: primer gran flash + zoom.
 *  strike  → cada rayo: flash corto + luz de ambiente parpadeando azul/blanco + cámara.
 *  climax  → onda de choque, aberración, distorsión, flash fuerte.
 */
export interface SuperFXSpec {
  vignette: number; vignetteMs: number;
  desat: number; desatIn: number; desatHold: number; desatOut: number;
  dim: [alpha: number, holdMs: number];
  zoom: { amt: number; inF: number; holdF: number; outF: number };
  openAt: number;            // frame en que "abre los brazos" (primer gran flash)
  strikeAt: number[];        // frames de cada oleada de rayos
  climaxAt: number;
}

export const SUPER_FX: Record<string, SuperFXSpec> = {
  WRATH_OF_THE_STORM: { vignette: 0.46, vignetteMs: 2600, desat: 0.5, desatIn: 280, desatHold: 1300, desatOut: 900, dim: [0.45, 420], zoom: { amt: 0.05, inF: 26, holdF: 40, outF: 34 }, openAt: 24, strikeAt: [34, 46, 58], climaxAt: 72 },
  LIGHTNING_EXECUTION: { vignette: 0.38, vignetteMs: 1500, desat: 0.35, desatIn: 160, desatHold: 700, desatOut: 600, dim: [0.4, 230], zoom: { amt: 0.035, inF: 10, holdF: 18, outF: 20 }, openAt: 0, strikeAt: [], climaxAt: -1 },
};

const BLUE_L = 0x9fd8ff;

export function superBegin(w: WorldCtx, id: string, kx: number, ky: number): void {
  const s = SUPER_FX[id]; if (!s) return;
  w.screen.pulseVignette(s.vignette, s.vignetteMs);
  w.screen.desaturate(s.desat, s.desatIn, s.desatHold, s.desatOut);
  w.effects.dim(s.dim[0], s.dim[1]);
  w.cam.punchZoom(s.zoom.amt, s.zoom.inF, s.zoom.holdF, s.zoom.outF);
  w.effects.light(kx, ky - 120, 420, 0.5, 600, BLUE_L);
}

/** Llamar cada frame del super con el frame actual `f` y la posición de Kiba. */
export function superBeat(w: WorldCtx, id: string, f: number, kx: number, ky: number): void {
  const s = SUPER_FX[id]; if (!s) return;
  const e = w.effects, cam = w.scene.cameras.main;
  const sx = (kx - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2, sy = ky - cam.scrollY - 140;
  // carga: la electricidad ilumina a Kiba cada vez más (rim light)
  if (f < s.openAt && f % 5 === 0) e.light(kx, ky - 120, 200 + f * 9, 0.28 + f * 0.012, 200, BLUE_L);
  if (f === s.openAt && s.openAt > 0) {
    e.flash(0.32, 140); e.shockwave(kx, ky - 120, 1.3, BLUE_L, ky);
    w.screen.aberration(0.008, 180); w.cam.impulse(0, -1, 6);
  }
  if (s.strikeAt.includes(f)) {
    e.flash(0.22, 110);
    w.screen.aberration(0.007, 140);
    // el ambiente parpadea azul/blanco: luces repartidas por la vista que también leen reflejos y atmósfera
    const n = quality.n(4);
    for (let i = 0; i < n; i++) e.light(cam.scrollX + Math.random() * GAME_W, ky - 60 - Math.random() * 280, 360 + Math.random() * 240, 0.32, 160 + Math.random() * 120, i % 2 ? 0xffffff : BLUE_L);
    w.cam.impulse(Math.random() < 0.5 ? -1 : 1, 0, 3);
  }
  if (f === s.climaxAt) {
    w.screen.aberration(0.02, 320); w.screen.wave(sx, sy, 0.06, 520);
    e.shockwave(kx, ky - 100, 2.8, 0xffffff, ky);
    for (let i = 0; i < quality.n(5); i++) e.light(cam.scrollX + (i + 0.5) / 5 * GAME_W, ky - 200, 480, 0.55, 380, i % 2 ? 0xffffff : BLUE_L);
    w.cam.punchZoom(0.07, 3, 6, 26);
  }
}
