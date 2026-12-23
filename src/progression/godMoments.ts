import type { WorldCtx } from '../core/Fighter';
import type { SfxKind } from '../core/Sfx';
import type { WorldEvent } from '../world/living/types';

// =====================================================================
//  GodMomentSystem (sección 22 del encargo) — el "momento dios".
//
//  Cuando un jefe cambia de fase ya ocurrían cosas (rugido, onda, nombre de
//  fase). Lo que faltaba era que ese instante se SINTIERA distinto para cada
//  dios: su frase, su color, su cámara y su sonido.
//
//  Es una capa de PRESENTACIÓN: no toca daño, vida ni estados. Si un jefe no
//  tiene momento definido, el cambio de fase sigue funcionando igual que antes.
//  Todos los jefes (Boss genérico y Hércules) ya emiten BOSS_PHASE, así que
//  basta con escuchar ese evento en un único sitio.
// =====================================================================

export interface GodMomentDef {
  /** id del jefe, tal cual lo trae su def (`zeus`, `hercules`, …). */
  boss: string;
  /** Fase en la que entra (2 = primer cambio). */
  phase: number;
  /** Frase del dios. Sin frase, sólo hay fogonazo. */
  line: string;
  /** Color del texto. */
  color: string;
  /** Color del fogonazo/aura. */
  aura: number;
  sfx?: SfxKind;
  /** Cámara lenta: [frames, escala de tiempo]. */
  slow?: [number, number];
  /** Sacudida: [amplitud, frames]. */
  shake?: [number, number];
  /** Anillos de suelo concéntricos. */
  rings?: number;
  /** Distorsión de pantalla (0 = ninguna). */
  warp?: number;
  /** Viñeta: cierra el encuadre un instante. */
  vignette?: number;
}

/**
 * Tope duro de la capa: por muy largo que se defina un momento, el jugador NO
 * pierde el control más de esto. Un "momento dios" es un golpe de efecto, no
 * una cinemática — y menos aún en un beat 'em up con varios enemigos vivos.
 */
export const GOD_MOMENT_CAP = {
  slowScale: 0.22,
  cooldownMs: 1500,
  /**
   * Tope en TIEMPO REAL, no en frames. A 0.22× de escala, 44 frames de
   * simulación son 3,4 segundos de reloj: una eternidad con enemigos vivos
   * alrededor. Medido así, todos los momentos duran lo mismo de verdad.
   */
  realMs: 1800,
} as const;

/** Frames de simulación que caben en el tope real a esa escala de tiempo. */
const framesDentroDelTope = (scale: number): number => Math.round((GOD_MOMENT_CAP.realMs / 1000) * 60 * scale);

export const GOD_MOMENTS: readonly GodMomentDef[] = [
  // ---- HÉRCULES: la furia. Se rompe a sí mismo para pegar más fuerte.
  { boss: 'hercules', phase: 2, line: '¡NO ERES NADA, CRÍO!', color: '#ff7a5a', aura: 0xff5a30,
    sfx: 'herculesDemon', slow: [34, 0.30], shake: [18, 26], rings: 3, warp: 0.9, vignette: 0.42 },

  // ---- ZEUS: dos cambios (phaseAt [0.6, 0.25]), cada uno más alto y más frío.
  { boss: 'zeus', phase: 2, line: '¿ESO ES TODO, MORTAL?', color: '#bfe4ff', aura: 0x6fc0ff,
    sfx: 'zeusPhase', slow: [30, 0.28], shake: [15, 24], rings: 2, warp: 0.8, vignette: 0.38 },
  { boss: 'zeus', phase: 3, line: 'SOY EL TRUENO.', color: '#ffffff', aura: 0xeaf4ff,
    sfx: 'zeusLightning', slow: [44, 0.22], shake: [24, 34], rings: 4, warp: 1.3, vignette: 0.52 },

  // ---- THOR: no habla mucho; el martillo sí. Dos cambios ([0.55, 0.22]).
  { boss: 'thor', phase: 2, line: '¡MJÖLNIR DESPIERTA!', color: '#cfe8ff', aura: 0x8fd0ff,
    sfx: 'bossIntro', slow: [32, 0.28], shake: [19, 26], rings: 3, warp: 1.0, vignette: 0.40 },
  { boss: 'thor', phase: 3, line: '¡QUE CAIGA EL CIELO!', color: '#eaf4ff', aura: 0xbfe4ff,
    sfx: 'distantThunder', slow: [40, 0.24], shake: [23, 32], rings: 4, warp: 1.2, vignette: 0.48 },

  // ---- Jefes menores: un cambio cada uno, más corto (no frenan el ritmo).
  { boss: 'herald', phase: 2, line: '¡LOS MONOLITOS RESPONDEN!', color: '#cfe8ff', aura: 0x8fd0ff,
    sfx: 'bossIntro', slow: [20, 0.38], shake: [13, 18], rings: 2, warp: 0.6, vignette: 0.30 },
  { boss: 'custodian', phase: 2, line: '¡POR EL OLIMPO!', color: '#ffe6a8', aura: 0xffd966,
    sfx: 'divineHum', slow: [20, 0.38], shake: [13, 18], rings: 2, warp: 0.6, vignette: 0.30 },

  // ---- NIVEL 4 · INFIERNO
  // Azael no ruge: baja la voz. Su momento es más frío que el de los dioses.
  { boss: 'azael', phase: 2, line: 'NO ERES MI OBJETIVO… PERO ESTORBAS.', color: '#ffe6a8', aura: 0xffd98a,
    sfx: 'azaelPhase', slow: [28, 0.30], shake: [12, 20], rings: 2, warp: 0.7, vignette: 0.44 },
  { boss: 'gatekeeper', phase: 2, line: '¡NADIE SALE!', color: '#ffb070', aura: 0xff8a3a,
    sfx: 'gateGroan', slow: [20, 0.38], shake: [15, 20], rings: 2, warp: 0.6, vignette: 0.32 },
  { boss: 'susanoo', phase: 2, line: '¡OCHO NUBES SE ALZAN!', color: '#9fe6d8', aura: 0x4fd6c0,
    sfx: 'susanooPhase', slow: [30, 0.30], shake: [16, 24], rings: 2, warp: 0.9, vignette: 0.36 },
  { boss: 'susanoo', phase: 3, line: 'ESTE FILO PARTIÓ A UNA SERPIENTE.', color: '#e8fff8', aura: 0x7ff0dc,
    sfx: 'susanooStorm', slow: [36, 0.26], shake: [21, 30], rings: 3, warp: 1.1, vignette: 0.44 },

  // ---- NIVEL 5 y MINI 6: listos para cuando esos jefes entren en el juego.
  { boss: 'buda', phase: 2, line: 'TU IRA TE PESA.', color: '#ffe6b8', aura: 0xffcf80,
    sfx: 'budaPhase', slow: [40, 0.24], shake: [6, 14], rings: 1, warp: 0.4, vignette: 0.50 },
  { boss: 'buda', phase: 3, line: 'ABRE LOS OJOS.', color: '#ffffff', aura: 0xffe6b8,
    sfx: 'budaPhase', slow: [44, 0.22], shake: [4, 12], rings: 1, warp: 0.3, vignette: 0.58 },
  { boss: 'azaelFinal', phase: 2, line: 'ESTO… NO ES MÍO.', color: '#ffd0a0', aura: 0xffd98a,
    sfx: 'originPhase', slow: [34, 0.26], shake: [20, 28], rings: 3, warp: 1.2, vignette: 0.50 },
  { boss: 'azaelFinal', phase: 3, line: 'NO PUEDO SOLTARLO.', color: '#ffffff', aura: 0xfff0d0,
    sfx: 'originRift', slow: [42, 0.22], shake: [26, 36], rings: 4, warp: 1.4, vignette: 0.60 },
];

/** Contexto mínimo que necesita el sistema (lo cumple WorldScene). */
type Ctx = WorldCtx & { slowmo?(frames: number, scale: number): void };

class GodMomentSystem {
  private lastMs = -1e9;
  /** Último momento disparado (depuración / QA). */
  last: string | null = null;
  fired = 0;

  reset(): void { this.lastMs = -1e9; this.last = null; this.fired = 0; }

  /** Busca el momento de un jefe/fase concretos. */
  find(boss: string, phase: number): GodMomentDef | null {
    // Se comparan AMBOS lados en minúsculas: los ids de jefe son camelCase
    // ('azaelFinal'), así que bajar sólo el de entrada no casaba nunca.
    const id = boss.toLowerCase();
    return GOD_MOMENTS.find((m) => m.boss.toLowerCase() === id && m.phase === phase) ?? null;
  }

  /**
   * Engánchalo al bus de eventos del mundo. Devuelve true si disparó algo,
   * para que la escena sepa que hubo momento (y QA pueda comprobarlo).
   */
  onWorldEvent(ev: WorldEvent, w: Ctx): boolean {
    if (ev.kind !== 'BOSS_PHASE') return false;
    const src = ev.source as { def?: { id?: string } } | undefined;
    const id = src?.def?.id??ev.sourceId;
    if (!id) return false;
    return this.play(id, ev.phase ?? 0, ev.x, ev.y, w);
  }

  /** Dispara el momento. Separado de onWorldEvent para poder probarlo solo. */
  play(boss: string, phase: number, x: number, y: number, w: Ctx): boolean {
    const def = this.find(boss, phase);
    if (!def) return false;
    // Dos cambios de fase seguidos (jefe reventado a bombazos) NO encadenan dos
    // cámaras lentas: la segunda se queda sin el parón y sólo deja el fogonazo.
    const now = performance.now();
    const seguido = now - this.lastMs < GOD_MOMENT_CAP.cooldownMs;
    this.lastMs = now; this.last = `${boss}:${phase}`; this.fired++;

    if (def.line) w.effects.damageText(x, y - 560, def.line, def.color);
    // Calm and wind identities must not inherit the electric/physical burst.
    if(boss==='buda'){
      w.effects.tintGlow(x,y-180,320,def.aura,500,.12,y+2);
      w.screen.pulseVignette(.18,300);return true;
    }
    if(boss==='susanoo'){
      w.effects.chainTrail(x-320,y-100,x+320,y-120,180,def.aura);
      w.cam.impulse(1.5,0,4);w.screen.aberration(.0015,140);return true;
    }
    w.effects.tintGlow(x, y - 180, 900, def.aura, 620, 0.42, y + 2);
    for (let i = 0; i < (def.rings ?? 1); i++) w.effects.groundRing(x, y, 320 + i * 240, 520 + i * 120, boss === 'thor' || boss === 'zeus' ? 'electric' : 'divine');
    if(boss==='thor'||boss==='zeus')w.effects.arcs(x, y - 140, 5, 230, 0);
    if (def.sfx) w.sfx.play(def.sfx);

    const [sa, sf] = def.shake ?? [12, 18];
    w.cam.hit(sa, sf, 0);
    w.cam.punchZoom(0.05, 5, 6, 22);
    if (def.warp) w.screen.wave(x, y - 200, def.warp, 520);
    if (def.vignette) w.screen.pulseVignette(def.vignette, 560);
    w.screen.aberration(0.0018 * (def.warp ?? 1), 420);

    if (def.slow && !seguido) {
      const [f, s] = def.slow;
      const escala = Math.max(s, GOD_MOMENT_CAP.slowScale);
      w.slowmo?.(Math.min(f, framesDentroDelTope(escala)), escala);
    }
    return true;
  }

  debug(): string { return `GOD MOMENTS: ${this.fired} (último ${this.last ?? '—'})`; }
}

export const godMoments = new GodMomentSystem();
