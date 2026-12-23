import { HitData } from '../config/types';
import { victimHitstopFrames } from '../config/feedback';

// =====================================================================
//  FÍSICA DE COMBATE (un solo sitio para tunear). Unidades: px, px/s, frames @60 Hz.
// =====================================================================
export const COMBAT = {
  /** Anti stun-lock: tras N golpes seguidos (dentro de la ventana) el enemigo cae. */
  chain: { limit: 7, window: 55 },
  /** Escalado de daño en combos largos (evita daño infinito con repeticiones). */
  scaling: { start: 5, perHit: 0.06, min: 0.55 },
  /** Lanzamientos / combos aéreos. */
  juggle: {
    max: 5,                // golpes en el aire antes de forzar caída
    vzScale: 0.8,          // cada golpe aéreo lanza un 20 % menos
    airHitLift: 230,       // pequeño rebote aéreo cuando el golpe no lanza (mantiene el combo)
    // Lanzamiento legible: un enemigo NORMAL sube ~210 px (por encima de la cabeza
    // de Kiba, a la altura de su salto) y tarda ~0,9 s en volver al suelo. Antes
    // subía ~125 px: el juggle ocurría a la altura del pecho y no se leía como aéreo.
    gravity: 2050,         // gravedad al estar lanzado
    gravityPerHit: 240,    // +gravedad por cada golpe aéreo (cae cada vez más rápido)
    maxAirFrames: 120,     // tope absoluto de tiempo en el aire en hitstun
    overtimeGravityMul: 2.4,
    launchMul: 1.45,       // multiplica kbY de los lanzamientos
    downLaunchMul: 1.4,    // multiplica kbY al derribar
    minDownVz: 360,
    /** Remate descendente (AIR_SLAM): velocidad con la que se clava contra el suelo. */
    slamVz: -1150,
    /** Descarga eléctrica en el aire: frames en que la gravedad se reduce (el rayo "sostiene" el cuerpo). */
    shockHold: 9, shockGravityMul: 0.35,
    /**
     * PERSECUCIÓN AÉREA. El salto de persecución calcula la velocidad necesaria para
     * llegar a la altura del enemigo lanzado (antes se limitaba al salto normal y Kiba
     * golpeaba ~150 px por debajo del cuerpo). Durante los golpes aéreos un muelle
     * acotado mantiene a Kiba a la altura del rival: suspendidos juntos, caen juntos
     * cuando la gravedad del juggle (que crece con cada golpe) gana.
     */
    pursuit: {
      maxVz: 1320,        // tope del salto de persecución (px/s)
      minVz: 680,
      below: 30,          // Kiba busca quedar este margen por debajo del rival (la patada sube)
      gain: 7,            // rigidez del muelle de altura (1/s)
      maxTrack: 720,      // velocidad vertical máxima que el muelle puede imponer
      accel: 5200,        // aceleración máxima de corrección (px/s²)
      leadFrames: 6,      // anticipa la trayectoria del rival
    },
  },
  /**
   * MASA SIMULADA por clase. lift = altura de lanzamiento, grav = gravedad propia,
   * kb = empuje horizontal, bounce = rebote al chocar contra el suelo.
   * Un acechador ligero vuela alto y lejos; un acorazado apenas despega y cae a plomo.
   */
  mass: {
    LIGHT:  { lift: 1.12, grav: 0.9,  kb: 1.18, bounce: 1.15 },
    NORMAL: { lift: 1,    grav: 1,    kb: 1,    bounce: 1 },
    HEAVY:  { lift: 0.74, grav: 1.18, kb: 0.72, bounce: 0.7 },
    GIANT:  { lift: 0.45, grav: 1.4,  kb: 0.45, bounce: 0.45 },
    DIVINE: { lift: 0.55, grav: 1.3,  kb: 0.5,  bounce: 0.5 },
  } as Record<'LIGHT' | 'NORMAL' | 'HEAVY' | 'GIANT' | 'DIVINE', { lift: number; grav: number; kb: number; bounce: number }>,
  /** Rebotes. */
  bounce: {
    groundMinImpact: 330, groundVzMul: 0.42, groundVxMul: 0.7,
    wallMinSpeed: 260, wallVxMul: 0.5, wallPop: 300, wallDamage: 3, wallHitstop: 5,
  },
  /** Cuerpos lanzados que golpean a otros ("bolos"). */
  bowling: { minSpeed: 300, damage: 4, hitstun: 24, kbX: 380, kbY: 220, cooldownFrames: 30 },
  /** Ataques a enemigos tumbados: ventana extra en el suelo, golpes máximos por caída (anti-spam). */
  ground: { extra: 16, maxHits: 1, minTimer: 6 },
  /** Enemigos lanzados (agarres): ventana tras el lanzamiento en la que cuentan como proyectil, daño a objetos del escenario. */
  thrown: { frames: 90, propDamageMul: 1, propMinSpeed: 280 },
  /** Cámara lenta al rematar al último enemigo / con un finisher. */
  slowmo: { frames: 26, scale: 0.4 },
  /** Armadura de super-armor: daño reducido mientras ataca. */
  armorDamageMul: 0.7,
};

/** Hitstop de la víctima (atacante usa `attackerHitstop`). Valores en config/feedback.ts. */
export function victimHitstop(h: HitData, scale: number, kill: boolean): number {
  return victimHitstopFrames(h, scale, kill);
}

/** Multiplicador de daño según la longitud del combo. */
export function comboScaling(chain: number): number {
  const s = COMBAT.scaling;
  return Math.max(s.min, 1 - Math.max(0, chain - s.start) * s.perHit);
}
