import type { Box, HitData, HitLevel } from '../config/types';
import type { ActiveHit, Fighter, WorldCtx } from './Fighter';
import {ENEMY_PROFILES} from './EnemyProductionFx';
import {FX} from './FxSequences';
import type {MandoFx} from './FxPlayer';

// =====================================================================
//  ONDAS DE CHOQUE — un frente de energía que RECORRE el suelo alejándose
//  de quien lo lanza. Es la pieza que faltaba para los ataques de "mucho
//  rango": los pulsos existentes (BMove.pulse) son un radio fijo alrededor
//  del jefe, así que nunca alcanzan al jugador lejos.
//
//  Lo usan Hércules y los dioses (Zeus, Thor, Heraldo) desde SUS DATOS; la
//  lógica vive aquí una sola vez.
//
//  Reglas de diseño del proyecto que respeta:
//   · se lee antes de golpear (el aviso lo pone el propio movimiento con su
//     tellAt; aquí el frente se ve venir porque viaja y deja rastro);
//   · golpea UNA vez a cada objetivo (usa el hitList del atacante);
//   · no atraviesa la pantalla instantáneamente: avanza a velocidad fija,
//     de modo que se puede saltar o esquivar en profundidad (eje Y).
// =====================================================================

export interface WaveSpec {
  /** Frame del movimiento en el que nace la onda. */
  at: number;
  /** px por frame de simulación (60 Hz). 14–22 se lee bien; >30 es injusto. */
  speed: number;
  /** Alcance total en px antes de disiparse. */
  range: number;
  /** Grosor del frente (px). Cuanto más ancho, más fácil de acertar. */
  w?: number;
  /** Altura del frente (px sobre el suelo). */
  h?: number;
  dmg: number;
  kb?: number;
  kbY?: number;
  stun?: number;
  knockdown?: boolean;
  level?: HitLevel;
  /** Profundidad alcanzada a cada lado del eje Y (el escenario es 2.5D). */
  depth?: number;
  tint?: number;
  /** Lanza una onda a CADA lado (ataques de impacto central). */
  both?: boolean;
  /** Se va apagando con la distancia (daño y tamaño). 0 = constante. */
  falloff?: number;
  attackId?: string;
  /** Owner already emitted the floor-contact world event. Keep the travelling wave. */
  presentationHandled?:boolean;
}

interface WaveInst {
  fx?:MandoFx;
  visualHeight?:number;
  x0: number; y: number; dir: 1 | -1;
  dist: number;
  spec: WaveSpec;
  /** Para el rastro visual: cada cuántos px deja un anillo. */
  nextFx: number;
}

const DEFAULTS = { w: 150, h: 230, kb: 520, kbY: 0, stun: 28, depth: 150, tint: 0xffe49a, falloff: 0.35 };

/**
 * Gestor de ondas de un luchador. Se crea una instancia por jefe; `tick` se
 * llama cada frame de simulación y devuelve las hitboxes vivas para que el
 * dueño las publique en `extraHits`.
 */
export class ShockwaveRunner {
  private waves: WaveInst[] = [];

  constructor(private world: WorldCtx, private owner: Fighter) {}

  get active(): boolean { return this.waves.length > 0; }

  /** Lanza la onda (o las dos, si `both`). Limpia la lista de golpeados del dueño. */
  spawn(spec: WaveSpec, x: number, y: number, dir: 1 | -1): void {
    this.owner.hitList.clear();
    const dirs: (1 | -1)[] = spec.both ? [1, -1] : [dir];
    const id=(this.owner as Fighter&{def?:{id:string}}).def?.id??'';
    const family=ENEMY_PROFILES[id]?.projectile;
    for (const d of dirs){
      const height=spec.h??DEFAULTS.h;
      const fx=family&&this.world.fx?.disponible(family)?this.world.fx.play(family,x,y-height/2,{phase:'loop',facing:d,depth:y+5,maxLoops:Math.ceil(spec.range/spec.speed/9)+1,maxDurationMs:spec.range/spec.speed*1000/60+300,scale:height/(FX[family].altoDeseado??height)}):undefined;
      this.waves.push({ x0:x,y,dir:d,dist:0,spec,nextFx:0,fx,visualHeight:height });
    }
    const w = this.world;
    const tint = spec.tint ?? DEFAULTS.tint;
    if(spec.presentationHandled&&w.hasMicroReactions)return;
    w.effects.shock(x, y, 1.5);
    w.effects.groundRing(x, y, 150, 420, (this.owner as { waveElement?: import('./Effects').WaveElement }).waveElement ?? 'earth');
    w.effects.dust(x, y, 9, 170);
    w.effects.shockwave(x, y - 40, 1.6, tint, y);
    w.cam.hit(10, 13, 0);
    w.sfx.play('thud');
  }

  clear(): void { for(const wave of this.waves)wave.fx?.parar();this.waves.length = 0; }

  /**
   * Avanza las ondas y devuelve sus cajas activas. El dueño hace:
   *   this.extraHits.push(...this.waveRunner.tick());
   */
  tick(): ActiveHit[] {
    if (!this.waves.length) return [];
    const w = this.world, out: ActiveHit[] = [];
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const v = this.waves[i];
      const s = v.spec;
      v.dist += s.speed;
      if (v.dist > s.range) { v.fx?.soltar();this.waves.splice(i, 1); continue; }

      const k = 1 - (s.falloff ?? DEFAULTS.falloff) * (v.dist / s.range);   // se apaga con la distancia
      const cx = v.x0 + v.dir * v.dist;
      const half = ((s.w ?? DEFAULTS.w) * k) / 2;
      const tint = s.tint ?? DEFAULTS.tint;
      v.fx?.mover(cx,v.y-(v.visualHeight??DEFAULTS.h)/2);

      // RASTRO: el frente tiene que leerse como un poder, no como una chispa.
      // Cada ~55 px deja anillo doble, columna de energía, polvo y esquirlas.
      if (!v.fx?.vivo&&v.dist >= v.nextFx) {
        v.nextFx = v.dist + 55;
        w.effects.groundRing(cx, v.y, 150 * k, 340, (this.owner as { waveElement?: import('./Effects').WaveElement }).waveElement ?? 'earth');
        w.effects.groundRing(cx, v.y, 80 * k, 240, (this.owner as { waveElement?: import('./Effects').WaveElement }).waveElement ?? 'earth');
        w.effects.tintGlow(cx, v.y - 60, 330 * k, tint, 260, 0.55, v.y + 2);
        w.effects.dust(cx, v.y, 4, 120);
        // columna vertical: da altura al frente (si no, parece sólo una mancha en el suelo)
        const P = w.effects.parts;
        for (let n = 0; n < 3; n++) {
          P.emit({ tex: 'fx_glow', x: cx + (Math.random() - 0.5) * half, y: v.y - Math.random() * 180 * k,
            vy: -(120 + Math.random() * 200), ms: 320, s0: 0.55 * k, s1: 0.05, a0: 0.75, a1: 0,
            tint, add: true, depth: v.y + 3 });
        }
        for (let n = 0; n < 2; n++) {
          P.emit({ tex: 'fx_px', x: cx + (Math.random() - 0.5) * half * 1.4, y: v.y - 10,
            vx: v.dir * (60 + Math.random() * 180), vy: -(140 + Math.random() * 260), grav: 820,
            ms: 620, w: 5, h: 5, s0: 1, s1: 0.3, a0: 1, a1: 0, tint, add: true, depth: v.y + 2 });
        }
      }
      // arcos eléctricos en la cresta, sólo de vez en cuando (coste bajo)
      if (!v.fx?.vivo&&v.dist % 170 < s.speed) w.effects.arcs(cx, v.y - 90 * k, 3, 110 * k, 0, Math.PI * 2);

      const box: Box = { x0: cx - half, x1: cx + half, b: 0, t: (s.h ?? DEFAULTS.h) * k };
      const hit: HitData = {
        damage: Math.max(1, Math.round(s.dmg * k)),
        hitstun: s.stun ?? DEFAULTS.stun,
        hitstop: 7,
        knockbackX: (s.kb ?? DEFAULTS.kb) * k,
        knockbackY: s.kbY ?? DEFAULTS.kbY,
        knockdown: !!s.knockdown,
        level: s.level ?? 'heavy',
        shake: { amp: 5, frames: 7 },
        dir: v.dir,
        px: cx,
        py: 110,
        attackId: s.attackId ?? 'SHOCKWAVE',
        radial: true,
      };
      // el frente alcanza en profundidad a ambos lados del eje Y del dueño
      out.push({ box, hit, y: v.y });
      void (s.depth ?? DEFAULTS.depth);
    }
    return out;
  }
}
