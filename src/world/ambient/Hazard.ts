import Phaser from 'phaser';
import type { Effects } from '../../core/Effects';
import type { Fighter } from '../../core/Fighter';
import type { HitData } from '../../config/types';
import { quality } from '../../config/quality';
import {FX} from '../../core/FxSequences';

export type HazardKind = 'steam' | 'electric' | 'press' | 'pipe' | 'bolt' | 'aether';

export interface HazardDef {
  fx?:string;
  id: string;
  kind: HazardKind;
  /** Centro en mundo: x y profundidad (y del suelo, banda jugable 770–1018). */
  x: number; y: number;
  /** Anchura de la zona de daño y semi-profundidad (en y). */
  w: number; d: number;
  /** Ciclo en ms: [aviso, activo, descanso]. */
  cycle: [number, number, number];
  damage: number;
  /** Desfase inicial del ciclo (ms) para que no todos estén sincronizados. */
  phase?: number;
}

export interface HazardCtx {
  fx?:import('../../core/FxPlayer').FxPlayer;
  effects: Effects;
  sfx: { play(k: 'steam' | 'zap' | 'machinery' | 'thud' | 'explode'): void };
  fighters: () => Fighter[];
  /** Notifica que el jugador fue herido por un hazard (rompe combo, cuenta daño). */
  playerHurt: (f: Fighter) => void;
  player: () => Fighter;
  shake: (amp: number, frames: number) => void;
}

export interface HazardArt {
  pressHead?: string;
  pressFloor?: string;
  warningRing?: string;
  vent?: string;
  energyColumn?: string;
}

type HState = 'rest' | 'warn' | 'active';

/**
 * Hazard — peligro ambiental REUTILIZABLE y moderado (siempre con AVISO visual/sonoro antes de dañar).
 *   steam    reja de vapor: siseo + luz → chorro vertical que quema (daño medio, empuja)
 *   electric charco electrificado: chispas azules → descarga (daño + aturdimiento)
 *   press    prensa/maquinaria: franjas de aviso + sacudida → golpe seco (daño alto, derriba)
 *   pipe     tubería rota: fuga lateral intermitente (daño bajo, empuja)
 * Hiere a jugador Y enemigos (más peligroso para quien no mira). Un mismo luchador no recibe >1 golpe por activación.
 */
export class Hazard {
  private png?:import('../../core/FxPlayer').MandoFx;
  private nativePng=false;
  state: HState = 'rest';
  private t: number;
  private hurt = new Set<Fighter>();
  private acc = 0;
  private lastTick = 0;
  private head?: Phaser.GameObjects.Image;
  private floor: Phaser.GameObjects.GameObject[] = [];
  private lamp?: Phaser.GameObjects.Image;
  /** Se desactiva (p. ej. sectores ya superados). */
  enabled = true;

  constructor(private scene: Phaser.Scene, readonly def: HazardDef, art?: HazardArt) {
    this.t = def.phase ?? 0;
    const s = scene, d = def;
    const mk = (img: Phaser.GameObjects.Image) => { this.floor.push(img); return img; };
    if (d.kind === 'steam' || d.kind === 'pipe') {
      const grate = mk(s.add.image(d.x, d.y, art?.vent ?? 'l1_grate').setDepth(8.5).setAlpha(0.95));
      if (art?.vent) grate.setDisplaySize(d.w * .86, d.d * 1.08);
      else grate.setScale(.7, .4);
      this.lamp = mk(s.add.image(d.x, d.y - 4, 'fx_glow').setDisplaySize(d.w * 1.4, d.w * 0.5).setTint(0xff8a40).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(8.6));
    } else if (d.kind === 'electric') {
      this.lamp = mk(s.add.image(d.x, d.y, 'TEMP_puddle').setDisplaySize(d.w * 1.25, d.d * 1.6).setTint(0x6fc0ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.18).setDepth(9.2));
    } else if (d.kind === 'bolt' || d.kind === 'aether') {
      // TEMP_LEVEL2/3: marca luminosa en el suelo (aviso) → columna de energía (impacto)
      const col = d.kind === 'bolt' ? 0x9fd8ff : 0xffe49a;
      this.lamp = mk(s.add.image(d.x, d.y, art?.warningRing ?? 'fx_ring').setDisplaySize(d.w * 1.25, d.d * 2.2)
        .setAlpha(0).setDepth(9.3));
      if (!art?.warningRing) this.lamp.setTint(col).setBlendMode(Phaser.BlendModes.ADD);
      const column = art?.energyColumn;
      this.head = s.add.image(d.x, d.y, column ?? 'fx_glow').setOrigin(.5, 1)
        .setDisplaySize(d.w * .55, column ? 810 : 1400).setAlpha(0).setDepth(d.y + 2);
      if (!column) this.head.setTint(col).setBlendMode(Phaser.BlendModes.ADD);
    } else {
      // prensa: marca de peligro en el suelo + cabezal que cae
      mk(s.add.image(d.x, d.y, art?.pressFloor ?? 'TEMP_hazard_stripe')
        .setDisplaySize(d.w, d.d * 2).setAlpha(art?.pressFloor ? .84 : .5).setDepth(8.4));
      this.head = s.add.image(d.x, d.y - 460, art?.pressHead ?? 'l1_factory_press').setOrigin(.5, 1).setDepth(d.y + 1);
      if (art?.pressHead) this.head.setScale(d.w / this.head.width);
      this.lamp = mk(s.add.image(d.x, d.y - 4, 'fx_glow').setDisplaySize(d.w * 1.6, d.w * 0.55).setTint(0xff3020).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(8.6));
    }
  }

  get x(): number { return this.def.x; }
  /** Fuerza un ciclo ahora mismo (evento de sector: la tubería revienta al pasar). */
  trigger(): void { if (this.state === 'rest') this.setState('warn'); }

  private setState(s: HState): void {
    if(s==='rest')this.png?.soltar();
    this.state = s; this.t = 0; this.acc = 0; this.lastTick = 0;
    if (s === 'active') this.hurt.clear();
  }

  update(dtMs: number, c: HazardCtx, nearCam: boolean): void {
    if (!this.enabled) return;
    const [warn, act, rest] = this.def.cycle;
    this.t += dtMs;
    if (this.state === 'rest' && this.t >= rest) { this.setState('warn'); this.onWarn(c); }
    else if (this.state === 'warn' && this.t >= warn) { this.setState('active'); this.onActive(c); }
    else if (this.state === 'active' && this.t >= act) { this.setState('rest'); }
    if (this.state === 'active') this.applyDamage(c);
    if (nearCam) this.visuals(dtMs, c);
  }

  private onWarn(c: HazardCtx): void { if (this.def.kind === 'electric' || this.def.kind === 'bolt') c.sfx.play('zap'); else if (this.def.kind === 'press') c.sfx.play('machinery'); else c.sfx.play('steam'); }
  private onActive(c: HazardCtx): void {
    const d = this.def;
    this.nativePng=!!d.fx&&!!c.fx?.disponible(d.fx);
    if(d.fx&&c.fx?.disponible(d.fx)){
      this.png?.parar();
      this.png=c.fx.play(d.fx,d.x,d.y,{phase:'loop',anchor:'ground',depth:d.y+3,scale:FX[d.fx]?.anchoDeseado?d.w/FX[d.fx].anchoDeseado!:1,maxLoops:d.kind==='bolt'?1:Math.ceil(d.cycle[1]/150),maxDurationMs:d.cycle[1]+300});
    }
    if (d.kind === 'bolt' || d.kind === 'aether') { c.sfx.play('zap'); c.shake(d.kind === 'bolt' ? 6 : 2, 8); if(!this.nativePng){c.effects.shock(d.x, d.y, 0.8); c.effects.arcs(d.x, d.y - 20, 8, d.w * 0.5, 0); c.effects.tintGlow(d.x, d.y - 120, d.w * 1.4, d.kind === 'bolt' ? 0x9fd8ff : 0xffe49a, 260, 0.8, d.y + 3);} }
    else if (d.kind === 'press') { c.sfx.play('thud'); c.shake(5, 10); c.effects.dust(d.x, d.y, 6, d.w * 0.4); c.effects.shock(d.x, d.y, 0.9); }
    else if (d.kind === 'electric') { c.sfx.play('zap'); c.effects.arcs(d.x, d.y - 20, 10, d.w * 0.7, 0); }
    else c.sfx.play('steam');
  }

  private box(f: Fighter): boolean {
    const d = this.def;
    return Math.abs(f.x - d.x) < d.w / 2 + 12 && Math.abs(f.y - d.y) < d.d + 14 && f.z < (d.kind === 'press' ? 120 : 260);
  }

  private applyDamage(c: HazardCtx): void {
    const d = this.def;
    if (d.damage <= 0) return; // sólo aviso visual
    // la prensa sólo daña en el golpe (primeros 160 ms); el resto de la activación es "cabezal abajo"
    if (d.kind === 'press' && this.t > 160) return;
    if (d.kind === 'bolt' && this.t > 140) return; // el rayo daña sólo en el impacto
    if (d.kind === 'aether' && this.t - this.lastTick > 700) { this.hurt.clear(); this.lastTick = this.t; } // zona de energía: daño suave y repetido
    for (const f of c.fighters()) {
      if (f.dead || this.hurt.has(f) || !this.box(f)) continue;
      if (f.team !== 'player' && f.team !== 'enemy') continue;
      const dir: 1 | -1 = f.x >= d.x ? 1 : -1;
      const heavy = d.kind === 'press';
      const hit: HitData = {
        damage: d.damage, hitstun: heavy ? 34 : 24, hitstop: 4, knockbackX: heavy ? 380 : 260, knockbackY: heavy ? 320 : d.kind === 'steam' ? 180 : 0,
        knockdown: heavy || d.kind === 'bolt', level: heavy || d.kind === 'bolt' ? 'heavy' : 'medium', shake: { amp: 3, frames: 6 }, dir, px: f.x, py: 110, attackId: 'HAZARD_' + d.id, radial: true, fxBlue: d.kind === 'electric' || d.kind === 'bolt' || d.kind === 'aether',
      };
      if (f.receiveHit(hit, f)) {
        this.hurt.add(f);
        if (f === c.player()) c.playerHurt(f);
        c.effects.damageText(f.x, f.y - 300, d.kind === 'electric' || d.kind === 'bolt' ? '¡DESCARGA!' : d.kind === 'press' ? '¡APLASTADO!' : '¡QUEMADURA!', d.kind === 'electric' ? '#9fd8ff' : '#ff9a60');
      }
    }
  }

  private visuals(dtMs: number, c: HazardCtx): void {
    const d = this.def, P = c.effects.parts, st = this.state;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    this.acc += dtMs;
    const every = st === 'active' ? 38 : 150;
    if (d.kind === 'steam' || d.kind === 'pipe') {
      const k = st === 'active' ? 1 : st === 'warn' ? 0.35 : 0;
      this.lamp?.setAlpha(st === 'warn' ? 0.2 + 0.25 * Math.sin(this.t / 55) ** 2 : st === 'active' ? 0.5 : 0);
      if (k > 0 && this.acc >= every && Math.random() < quality.q.ambient + 0.2) {
        this.acc = 0;
        const side = d.kind === 'pipe' ? 1 : 0;
        P.emit({ tex: 'fx_smoke', x: d.x + rnd(-d.w * 0.3, d.w * 0.3), y: d.y - 6, vx: rnd(-30, 30) + side * 120, vy: -rnd(150, 300) * k, ms: 800 + 500 * k, s0: 0.7 * (0.8 + k), s1: 2.1 * (0.6 + k), a0: 0.55 * k, a1: 0, tint: 0xe6f2f6, depth: d.y + 3, windK: 0.15 });
      }
    } else if (d.kind === 'electric') {
      const on = st === 'active', warn = st === 'warn';
      this.lamp?.setAlpha(on ? 0.7 + 0.3 * Math.random() : warn ? 0.18 + 0.3 * (Math.random() < 0.5 ? 1 : 0) : 0.16);
      if ((on || warn) && this.acc >= (on ? 55 : 160)) { this.acc = 0; c.effects.arcs(d.x + rnd(-d.w * 0.4, d.w * 0.4), d.y - 10, on ? 3 : 1, on ? 90 : 50, 0); }
    } else if (d.kind === 'bolt' || d.kind === 'aether') {
      const k = st === 'warn' ? Math.min(1, this.t / Math.max(1, this.def.cycle[0])) : 0;
      this.lamp?.setAlpha(st === 'warn' ? 0.25 + 0.5 * k * (Math.sin(this.t / (90 - 55 * k)) > -0.3 ? 1 : 0.3) : st === 'active'&&!this.nativePng ? 0.8 : 0);
      this.head?.setAlpha(st === 'active'&&!this.nativePng ? Math.max(0, 1 - this.t / Math.max(200, this.def.cycle[1])) : 0);
      if (st === 'active'&&!this.nativePng && this.acc >= 60) { this.acc = 0; c.effects.arcs(d.x + rnd(-d.w * 0.3, d.w * 0.3), d.y - 10, 2, 70, 0); }
    } else { // prensa
      this.lamp?.setAlpha(st === 'warn' ? 0.15 + 0.35 * (Math.sin(this.t / 70) > 0 ? 1 : 0) : 0);
      const up = d.y - 460;
      let hy = up;
      if (st === 'warn') hy = up + Math.sin(this.t / 30) * 3;
      else if (st === 'active') hy = this.t < 90 ? Phaser.Math.Linear(up, d.y - 6, this.t / 90) : d.y - 6;
      else hy = Phaser.Math.Linear(d.y - 6, up, Math.min(1, this.t / (d.cycle[2] * 0.35)));
      this.head?.setY(hy);
    }
  }

  destroy(): void { this.png?.parar();this.head?.destroy(); for (const o of this.floor) o.destroy(); }
}

/** Gestor: actualiza todos los hazards (los lejanos sólo avanzan su ciclo, sin visuales). */
export class HazardManager {
  readonly list: Hazard[] = [];
  private temporary=new Map<Hazard,number>();
  constructor(private scene: Phaser.Scene, defs: HazardDef[], private ctx: HazardCtx, art?: HazardArt) {
    for (const d of defs) this.list.push(new Hazard(scene, d, art));
  }
  update(dtMs: number, scrollX: number): void {
    for (const h of this.list) h.update(dtMs, this.ctx, h.x > scrollX - 500 && h.x < scrollX + 1920 + 500);
    for(const [hazard,left] of this.temporary){
      const remaining=left-dtMs;
      if(remaining>0){this.temporary.set(hazard,remaining);continue;}
      this.temporary.delete(hazard);const index=this.list.indexOf(hazard);if(index>=0)this.list.splice(index,1);hazard.destroy();
    }
  }
  /** Hazard temporal (tubería que revienta, etc.): se retira solo tras `lifeMs`. */
  addTemp(def: HazardDef, lifeMs: number): Hazard {
    const h = new Hazard(this.scene, def); this.list.push(h);
    this.temporary.set(h,lifeMs);
    return h;
  }
  byId(id: string): Hazard | undefined { return this.list.find((h) => h.def.id === id); }
  destroy(): void { for (const h of this.list) h.destroy(); this.list.length = 0;this.temporary.clear(); }
}
