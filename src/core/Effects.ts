import Phaser from 'phaser';
import { HitLevel } from '../config/types';
import { quality } from '../config/quality';
import { FEEDBACK } from '../config/feedback';
import { comodidad } from '../config/comfort';
import { Particles, PSpec } from './Particles';
import { energyEffect } from '../vfx/ReactiveEnergy';

/**
 * FX de impacto, polvo y números de daño. TODO sale de un pool de partículas (core/Particles.ts):
 * sin tweens ni add/destroy por golpe. Las cantidades se escalan con la calidad visual (config/quality.ts).
 */
const BLUE = 0x5aa9ff;
const BLUE_L = 0x9fd8ff;
const R = Phaser.Math.FloatBetween;
const B = Phaser.Math.Between;

/**
 * Identidad de una onda en el suelo. El anillo eléctrico azul era la respuesta de
 * TODOS los golpes al suelo (Hércules, Azael, Luna, enemigos, aterrizajes); ahora
 * cada evento declara su elemento. Por defecto sigue siendo eléctrico.
 */
export type WaveElement = 'electric' | 'earth' | 'metal' | 'fire' | 'divine' | 'void' | 'time' | 'infernal' | 'ice';
const WAVE: Record<WaveElement, { tint: number; light: number; add: boolean; a: number }> = {
  electric: { tint: 0x9fd8ff, light: 0x9fd8ff, add: true, a: 0.9 },
  earth: { tint: 0xd8c2a0, light: 0xffd9a8, add: false, a: 0.75 },
  metal: { tint: 0xc9ced8, light: 0xe8eef8, add: false, a: 0.75 },
  fire: { tint: 0xff9a48, light: 0xffa860, add: true, a: 0.85 },
  divine: { tint: 0xffe6a0, light: 0xfff0c8, add: true, a: 0.85 },
  void: { tint: 0xc8a0ff, light: 0xc8b0ff, add: true, a: 0.8 },
  time: { tint: 0xd8ccff, light: 0xe0d8ff, add: true, a: 0.75 },
  infernal: { tint: 0xff4a2a, light: 0xff5a3a, add: true, a: 0.85 },
  ice: { tint: 0xd8f4ff, light: 0xe8f8ff, add: true, a: 0.85 },
};

interface FloatText { t: Phaser.GameObjects.Text; life: number; ms: number; y0: number; live: boolean }

export class Effects {
  readonly parts: Particles;
  /** El ambiente se entera de impactos fuertes para empujar ceniza/humo: (x, y mundo, potencia 0..2, dirección). */
  onImpulse: ((x: number, y: number, power: number, dir: number) => void) | null = null;
  private texts: FloatText[] = [];
  private activeTexts: FloatText[] = [];
  /** Destellos de luz reactiva (los lee el ambiente): {x,y,r,a,t}. */
  readonly lights: { x: number; y: number; r: number; a: number; t: number; ms: number; color: number }[] = [];

  constructor(private scene: Phaser.Scene) {
    this.parts = new Particles(scene);
  }

  update(dtMs: number): void {
    this.parts.update(dtMs);
    for (let i = this.activeTexts.length - 1; i >= 0; i--) {
      const f = this.activeTexts[i];
      f.life += dtMs;
      const k = f.life / f.ms;
      if (k >= 1) { f.t.setVisible(false); f.live = false; this.activeTexts[i] = this.activeTexts[this.activeTexts.length - 1]; this.activeTexts.pop(); this.texts.push(f); continue; }
      f.t.setY(f.y0 - 70 * (1 - Math.pow(1 - k, 3))).setAlpha(1 - k * k);
    }
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i];
      l.t += dtMs;
      if (l.t >= l.ms) this.lights.splice(i, 1);
    }
  }

  /** Luz puntual breve (la consume la capa de iluminación reactiva del nivel). */
  light(x: number, y: number, r: number, a: number, ms: number, color = 0xaad8ff): void {
    if (!quality.q.lights) return;
    if (this.lights.length > 8) this.lights.shift();
    this.lights.push({ x, y, r, a, t: 0, ms, color });
  }

  private p(s: PSpec): void { this.parts.emit(s); }

  /**
   * Impacto: flash + anillo + líneas rápidas + partículas (+ polvo si golpea cerca del suelo).
   * Familias: plain (blanco), blue (eléctrico de Kiba), claw (Lobo, blanco cálido), metal (cadenas de Soren).
   */
  spark(x: number, y: number, h: number, level: HitLevel, dir: number, blue = false, claw = false, metal = false): void {
    if (claw) this.clawSpark(x, y, h, level, dir);
    else if (metal) this.metalSpark(x, y, h, level, dir);
    else this.baseSpark(x, y, h, level, dir, blue);
    this.impactExtras(x, y, h, level, dir, blue ? 'blue' : claw ? 'claw' : metal ? 'metal' : 'plain');
    const L = { light: 0, medium: 1, heavy: 2, finisher: 3 }[level];
    this.light(x, y - h, 160 + L * 70, 0.3 + L * 0.12, 160 + L * 40, blue ? 0x9fd8ff : metal ? 0xffb070 : 0xfff0d0);
    this.onImpulse?.(x, y - h, 0.35 + L * 0.3, dir);
  }

  private bit(x: number, y: number, color: number, vx: number, vy: number, size: number, ms: number, grav = 520, depth = 9002): void {
    this.p({ tex: 'fx_px', x, y, vx, vy, grav, ms, s0: 1, s1: 0.6, w: size, h: size * R(0.5, 1), a0: 1, a1: 0, tint: color, depth, rot: R(0, 3), spin: B(-4, 4), drag: 0.8 });
  }

  private speedLines(x: number, y: number, dir: number, n: number, color: number, len: number): void {
    for (let i = 0; i < quality.n(n); i++) {
      const a = (dir > 0 ? 0 : Math.PI) + R(-0.9, 0.9);
      const d = B(30, 80) / 0.12; // px/s para recorrer d en 120 ms
      this.p({ tex: 'fx_slash', x, y, vx: Math.cos(a) * d, vy: Math.sin(a) * d, ms: 120, s0: 1, s1: 0.4, sx: len / 96 * R(0.6, 1.1), sy: 0.35, a0: 1, a1: 0, tint: color, add: true, depth: 9003, origin: [0, 0.5], rot: a });
    }
  }

  private impactExtras(x: number, y: number, h: number, level: HitLevel, dir: number, kind: 'plain' | 'blue' | 'claw' | 'metal'): void {
    const py = y - h;
    const L = { light: 0, medium: 1, heavy: 2, finisher: 3 }[level];
    const col = { plain: 0xfff2c8, blue: 0x9fd8ff, claw: 0xfff0d8, metal: 0xffd9a0 }[kind];
    this.speedLines(x, py, dir, 3 + L * 2, col, 60 + L * 26);
    const n = quality.n(3 + L * 3);
    for (let i = 0; i < n; i++) {
      const a = (dir > 0 ? 0 : Math.PI) + R(-1.3, 1.3);
      const sp = B(120, 340) * (0.8 + L * 0.2);
      const c = kind === 'blue' ? (i % 2 ? 0x5aa9ff : 0xd8f1ff)
        : kind === 'metal' ? [0xffe2a8, 0xff9a3c, 0x8e1020, 0x140608][i % 4]
        : kind === 'claw' ? 0xfff6e8 : [0xffffff, 0xffd47a][i % 2];
      this.bit(x, py, c, Math.cos(a) * sp, Math.sin(a) * sp - 60, B(3, 5 + L), B(180, 320));
    }
    if (kind === 'blue') {
      this.arcs(x, py, 2 + L, 40 + L * 14, dir > 0 ? 0 : Math.PI, 2.2);
      // chispas que se quedan flotando un instante tras el impacto
      for (let i = 0; i < quality.n(2 + L); i++) this.bit(x + B(-20, 20), py + B(-20, 20), 0x7fc4ff, B(-40, 40), B(-90, -20), 3, 260 + 110, 80);
    }
    if (h < 70 || level === 'finisher') this.dust(x, y, 2 + L * 2, 28 + L * 10); // golpe contra el suelo
    // ceniza/polvo desprendido del cuerpo golpeado (más cuanto más fuerte)
    if (L >= 1) this.debris(x, py, dir, L);
  }

  /** Motas de polvo y ceniza que salen despedidas del punto de impacto (reacciona al golpe). */
  debris(x: number, y: number, dir: number, L: number): void {
    for (let i = 0; i < quality.n(2 + L * 2); i++) {
      this.p({ tex: 'fx_flake', x: x + B(-14, 14), y: y + B(-14, 14), vx: dir * B(40, 200) + B(-40, 40), vy: B(-140, 20), grav: 260, drag: 1.4, ms: B(500, 900),
        s0: R(0.5, 0.9), s1: 0.3, a0: 0.9, a1: 0, tint: [0x6c625a, 0x8b7d6e, 0x3a3430][i % 3], depth: 9001, rot: R(0, 6), spin: B(-9, 9), windK: 0.6,category:'debris',priority:'NORMAL' });
    }
  }

  /** Cadenas de Soren: chispas metálicas, esquirlas rojas/negras y un arco de impacto seco. */
  private metalSpark(x: number, y: number, h: number, level: HitLevel, dir: number): void {
    const size = { light: 0.55, medium: 0.8, heavy: 1.1, finisher: 1.7 }[level];
    const py = y - h;
    this.p({ tex: 'fx_spark', x: x + dir * 8, y: py, ms: 130 + size * 50, s0: size * 0.4, s1: size * 0.95, a0: 1, a1: 0, tint: 0xffc98a, add: true, depth: 9000, rot: R(-0.5, 0.5) });
    this.p({ tex: 'fx_ring', x, y: py, ms: 170, s0: size * 0.25, s1: size * 1.3, a0: 0.65, a1: 0, tint: 0xff4a4a, add: true, depth: 8999 });
  }

  /** Estela de cadena: línea fina oscura/roja que se desvanece (motion trail del golpe). */
  chainTrail(x0: number, y0: number, x1: number, y1: number, ms = 140, color = 0xff3b3b): void {
    const dx=x1-x0,dy=y1-y0,bend=Math.min(60,Math.hypot(dx,dy)*.14);let px=x0,py=y0;
    for(let i=1;i<=5;i++){const t=i/5,x=x0+dx*t,y=y0+dy*t-Math.sin(t*Math.PI)*bend;
      this.p({tex:'fx_slash',x:px,y:py,ms,s0:1,s1:1,sx:Math.hypot(x-px,y-py)/96,sy:.23,a0:.55,a1:0,tint:color,add:true,depth:9004,origin:[0,.5],rot:Math.atan2(y-py,x-px),priority:'IMPORTANT'});px=x;py=y;
    }
  }

  /** Polvo + ráfaga de esquirlas al arrastrar/estrellar (impactos pesados de Soren). */
  heavyChainImpact(x: number, y: number): void {
    this.groundRing(x, y, 120, 240, 'metal');
    this.dust(x, y, 8, 70);
    for (let i = 0; i < quality.n(8); i++) this.bit(x, y - 10, i % 2 ? 0x7a0f1a : 0x140608, B(-260, 260), B(-260, -80), 5, 380, 700);
  }

  private baseSpark(x: number, y: number, h: number, level: HitLevel, dir: number, blue = false): void {
    const size = { light: 0.55, medium: 0.8, heavy: 1.1, finisher: 1.8 }[level];
    const py = y - h;
    // físico normal: chispas blanco / amarillo / amarillo-naranja (FEEDBACK.sparkPalette); eléctrico: azul-blanco
    const pal = FEEDBACK.sparkPalette;
    const tint = blue ? (level === 'finisher' ? 0x7fc4ff : 0x9fd8ff) : pal[(Math.random() * pal.length) | 0];
    if (!blue) this.sparkVariant(x, py, level, dir, size, tint);
    this.p({ tex: 'fx_spark', x: x + dir * 10, y: py, ms: 160 + size * 60, s0: size * 0.4, s1: size, a0: 1, a1: 0, tint, add: true, depth: 9000, rot: R(0, 6.28), spin: 1.2 });
    this.p({ tex: 'fx_ring', x, y: py, ms: 200, s0: size * 0.3, s1: size * 1.6, a0: 0.8, a1: 0, tint, add: true, depth: 8999 });
    if (level === 'finisher' || level === 'heavy' || blue) {
      const n = quality.n(level === 'finisher' ? 10 : blue ? 4 : 5);
      for (let i = 0; i < n; i++) {
        const a = R(-0.9, 0.9) + (dir > 0 ? 0 : Math.PI);
        const d = B(70, 200) * (level === 'finisher' ? 1.3 : 0.8);
        const ms = B(160, 300);
        this.p({ tex: 'fx_bolt', x, y: py, vx: Math.cos(a) * d / (ms / 1000), vy: Math.sin(a) * d / (ms / 1000), drag: 2.2, ms, s0: R(0.5, 1.1), s1: 0.25, a0: 1, a1: 0, tint: BLUE, add: true, depth: 9001, rot: a });
      }
    }
  }

  /**
   * Variantes de forma (aleatorias) de la chispa física: estrella de rayos, cruz, abanico dirigido o lluvia de motas.
   * Se generan EXACTAMENTE en el punto de contacto, duran ~120–200 ms y usan el pool de partículas (sin objetos nuevos).
   */
  private sparkVariant(x: number, py: number, level: HitLevel, dir: number, size: number, tint: number): void {
    const v = (Math.random() * FEEDBACK.sparkVariants) | 0;
    const len = (46 + size * 40) / 96;
    const ray = (a: number, l: number, ms: number, col: number) => this.p({ tex: 'fx_slash', x, y: py, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, drag: 3, ms, s0: 0.5, s1: 1, sx: l, sy: 0.3, a0: 1, a1: 0, tint: col, add: true, depth: 9003, origin: [0, 0.5], rot: a });
    if (v === 0) { // estrella
      const n = quality.n(5 + (level === 'finisher' ? 3 : 0)); const a0 = R(0, 6.28);
      for (let i = 0; i < n; i++) ray(a0 + (i / n) * 6.283, len * R(0.7, 1.2), B(110, 170), i % 2 ? 0xffffff : tint);
    } else if (v === 1) { // cruz
      const a = R(-0.5, 0.5);
      ray(a, len * 1.3, 130, tint); ray(a + Math.PI, len * 1.3, 130, tint); ray(a + 1.57, len * 0.8, 110, 0xffffff); ray(a - 1.57, len * 0.8, 110, 0xffffff);
    } else if (v === 2) { // abanico en la dirección del golpe
      const n = quality.n(4 + (level === 'finisher' ? 3 : level === 'heavy' ? 1 : 0));
      for (let i = 0; i < n; i++) ray((dir > 0 ? 0 : Math.PI) + R(-0.8, 0.8), len * R(0.8, 1.5), B(120, 190), i % 2 ? 0xffffff : tint);
    } else { // lluvia de motas
      for (let i = 0; i < quality.n(5 + (level === 'finisher' ? 4 : 0)); i++) {
        const a = R(0, 6.28), sp = B(120, 300);
        this.bit(x, py, i % 2 ? 0xffffff : tint, Math.cos(a) * sp, Math.sin(a) * sp - 40, B(2.5, 4.5), B(150, 260));
      }
    }
  }

  /**
   * Estela corta de un golpe: 3 trazos alineados con la dirección del puño/pierna que se apagan en ~150 ms.
   * (x,y) = punta del golpe en mundo (y = profundidad, h = altura). Barato: solo partículas del pool.
   */
  attackTrail(x: number, y: number, h: number, dir: number, len: number, kind: 'slash' | 'electric', rot = 0): void {
    const py = y - h, base = (dir > 0 ? 0 : Math.PI) + rot * dir;
    const col = kind === 'electric' ? [0xd8f1ff, 0x7fc4ff, 0x5aa9ff] : [0xffffff, 0xfff0c8, 0xffd47a];
    const n = quality.n(3);
    for (let i = 0; i < n; i++) {
      const off = (i - 1) * 12;
      this.p({ tex: 'fx_slash', x: x - dir * len * 0.7, y: py + off, vx: dir * 140, ms: FEEDBACK.trail.ms * (1 - i * 0.12), s0: 0.8, s1: 1, sx: len / 96 * (1 - i * 0.18), sy: 0.3 + (i === 1 ? 0.1 : 0), a0: i === 1 ? 1 : 0.7, a1: 0, tint: col[i % 3], add: true, depth: 9003, origin: [0, 0.5], rot: base + (i - 1) * 0.06 });
    }
  }

  /** Impacto de zarpazo (Hombre Lobo): blanco cálido + polvo/pelo, NUNCA eléctrico. */
  private clawSpark(x: number, y: number, h: number, level: HitLevel, dir: number): void {
    const size = { light: 0.55, medium: 0.8, heavy: 1.1, finisher: 1.7 }[level];
    const py = y - h;
    this.p({ tex: 'fx_spark', x: x + dir * 10, y: py, ms: 150 + size * 60, s0: size * 0.4, s1: size, a0: 1, a1: 0, tint: 0xfff0d8, add: true, depth: 9000, rot: R(-0.4, 0.4) });
    this.p({ tex: 'fx_ring', x, y: py, ms: 190, s0: size * 0.3, s1: size * 1.5, a0: 0.7, a1: 0, tint: 0xffe2c0, add: true, depth: 8999 });
    for (let i = 0; i < quality.n(level === 'finisher' ? 5 : 3); i++) {
      const yy = py + (i - 1) * 14;
      this.p({ tex: 'fx_slash', x, y: yy, vx: dir * (50 + i * 18) / 0.19, vy: 20 / 0.19, drag: 3, ms: 190, s0: 1, s1: 1, sx: 0.9 + size * 0.3, sy: 0.45, a0: 1, a1: 0, tint: 0xfff6e8, add: true, depth: 9001, origin: [0, 0.5], rot: (dir > 0 ? -0.55 : Math.PI + 0.55) + i * 0.08 });
    }
    this.dust(x, y, level === 'finisher' ? 6 : 3, 30);
  }

  /** Estallido NEUTRO (blanco cálido) de la transformación: anillo en el suelo + resplandor. Sin azul. */
  morphBurst(x: number, y: number, h: number): void {
    this.p({ tex: 'fx_glow', x, y: y - h, ms: 360, s0: 0.9, s1: 2.6, a0: 0.95, a1: 0, tint: 0xfff4e0, add: true, depth: 9100 });
    this.p({ tex: 'fx_ring', x, y: y - 4, ms: 420, s0: 0.5, s1: 3.4, sy: 0.34, a0: 0.9, a1: 0, tint: 0xfff0d0, add: true, depth: y + 2 });
    this.dust(x, y, 8, 70);
    this.light(x, y - h, 340, 0.6, 360, 0xfff0d0);
  }

  dust(x: number, y: number, n = 4, spread = 40): void {
    for (let i = 0; i < quality.n(n); i++) {
      this.p({ tex: 'fx_dust', x: x + B(-spread, spread), y: y - 6, vx: B(-30, 30) / 0.34, vy: -B(8, 28) / 0.34, drag: 2.4, ms: B(260, 420), s0: R(0.25, 0.45), s1: R(0.5, 0.9), a0: 0.5, a1: 0, depth: y + 1, windK: 0.5 });
    }
  }

  /** Onda de choque en el suelo + polvo lateral (caídas fuertes, rebotes, derribos). */
  shock(x: number, y: number, power = 1): void {
    this.onImpulse?.(x, y - 40, 0.6 + power * 0.5, 0);
    this.p({ tex: 'fx_shock', x, y: y - 4, ms: 300, s0: 0.35 * power, s1: 1.9 * power, sy: 0.3, a0: 0.55, a1: 0, tint: 0xd9cdb8, depth: y + 2 });
    for (const sgn of [-1, 1]) {
      for (let i = 0; i < quality.n(2 + Math.round(power * 2)); i++) {
        this.p({ tex: 'fx_dust', x: x + sgn * B(10, 40), y: y - 8, vx: sgn * B(180, 420) * power, vy: -B(10, 60), drag: 3, ms: B(300, 520), s0: R(0.3, 0.5), s1: R(0.8, 1.3), a0: 0.45, a1: 0, depth: y + 1 });
      }
    }
  }

  /** Impacto contra una pared/límite: polvo y esquirlas hacia el interior, onda vertical. */
  wallImpact(x: number, y: number, z: number, side: number): void {
    const py = y - z - 130;
    this.onImpulse?.(x, py, 1.4, -side);
    this.p({ tex: 'fx_shock', x, y: py, ms: 260, s0: 0.3, s1: 1.2, sx: 0.5, a0: 0.7, a1: 0, tint: 0xffe6c0, add: true, depth: 9005 });
    for (let i = 0; i < quality.n(8); i++) {
      this.p({ tex: 'fx_dust', x, y: py + B(-80, 80), vx: -side * B(80, 320), vy: B(-80, 40), grav: 200, drag: 2, ms: B(350, 650), s0: R(0.4, 0.7), s1: R(1, 1.6), a0: 0.55, a1: 0, depth: y + 3 });
    }
    for (let i = 0; i < quality.n(7); i++) this.bit(x, py + B(-60, 60), [0x8b7d6e, 0x5a5048, 0xcfc6b8][i % 3], -side * B(60, 280), B(-220, 40), B(4, 8), B(400, 700), 900);
    this.light(x, py, 220, 0.4, 200, 0xffd9a0);
  }

  /** Aviso de ataque enemigo: destello rojizo sobre la cabeza + "!" (telegraph). */
  tell(x: number, y: number): void {
    this.p({ tex: 'fx_spark', x, y, ms: 220, s0: 0.25, s1: 0.75, a0: 1, a1: 0, tint: 0xff6a3a, add: true, depth: 9200, rot: R(0, 6.28) });
    this.p({ tex: 'fx_ring', x, y, ms: 240, s0: 0.15, s1: 0.7, a0: 0.8, a1: 0, tint: 0xff8a50, add: true, depth: 9199 });
    this.light(x, y + 120, 180, 0.3, 240, 0xff6a3a);
  }

  damageText(x: number, y: number, txt: string, color = '#ffe14d'): void {
    let f = this.texts.pop();
    if (!f) {
      const t = this.scene.add.text(0, 0, '', { fontFamily: 'Impact, Arial Black, sans-serif', fontSize: '40px', color: '#fff', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setDepth(9500);
      f = { t, life: 0, ms: 700, y0: 0, live: false };
    }
    f.t.setText(txt).setColor(color).setPosition(x, y).setAlpha(1).setVisible(true);
    f.life = 0; f.ms = 700; f.y0 = y; f.live = true;
    this.activeTexts.push(f);
  }

  // ------------------------------------------------------------------ FX eléctricos (SIEMPRE azules)

  /** Onda apoyada en el suelo (elipse) con la identidad del elemento que la causa. */
  groundRing(x: number, y: number, radius: number, ms = 260, el: WaveElement = 'electric'): void {
    const w = WAVE[el];
    this.p({ tex: 'fx_ring', x, y: y - 4, ms, s0: radius * 0.25 / 64, s1: radius * 2 / 128, sy: 0.34, a0: w.a, a1: 0, tint: w.tint, add: w.add, depth: y + 2 });
    this.light(x, y - 40, radius * 1.6, w.add ? 0.35 : 0.2, ms, w.light);
  }

  /** Resplandor azul radial (destello). */
  glow(x: number, y: number, size: number, ms = 200, alpha = 0.9, depth = 9100): void {
    this.p({ tex: 'fx_glow', x, y, ms, s0: size / 128 * 0.5, s1: size / 128, a0: alpha, a1: 0, tint: BLUE, add: true, depth });
  }

  /** Resplandor de color libre (fuego, magia, ámbar). */
  tintGlow(x: number, y: number, size: number, tint: number, ms = 240, alpha = 0.6, depth = 9100): void {
    this.p({ tex: 'fx_glow', x, y, ms, s0: size / 128 * 0.5, s1: size / 128, a0: alpha, a1: 0, tint, add: true, depth });
  }

  /** Chispas eléctricas que salen disparadas (arcos cortos). */
  arcs(x: number, y: number, n: number, dist: number, dirBias = 0, spread = Math.PI * 2, palette?: readonly [number,number]): void {
    for (let i = 0; i < quality.n(n); i++) {
      const a = (dirBias > 0 ? 0 : dirBias < 0 ? Math.PI : R(0, Math.PI * 2)) + (dirBias === 0 ? 0 : R(-spread / 2, spread / 2));
      const d = R(0.5, 1) * dist;
      const ms = B(140, 260);
      this.p({ tex: 'fx_bolt', x, y, vx: Math.cos(a) * d / (ms / 1000) * 1.6, vy: Math.sin(a) * d / (ms / 1000) * 1.6, drag: 2.6, ms, s0: R(0.6, 1.2), s1: 0.25, a0: 1, a1: 0, tint: palette ? palette[i%2] : i % 2 ? BLUE_L : BLUE, add: true, depth: 9001, rot: a });
    }
  }

  /** Líneas de velocidad horizontales azules (dash). */
  streaks(x: number, y: number, dir: number, n = 3, len = 220): void {
    for (let i = 0; i < quality.n(n); i++) {
      const sx = dir * len / 256 * R(0.7, 1.2);
      this.p({ tex: 'fx_streak', x: x - dir * B(0, 60), y: y + B(-110, 20), ms: 220, s0: 1, s1: 1.2, sx, sy: R(0.5, 0.9), a0: 0.85, a1: 0, tint: i % 2 ? BLUE_L : BLUE, add: true, depth: 9000, origin: [1, 0.5] });
    }
  }

  /** Rayo vertical que cae del cielo sobre (x, y). */
  boltStrike(x: number, y: number, tall = 900): void {
    const w = 150 * (Math.random() < 0.5 ? -1 : 1);
    this.p({ tex: 'fx_boltv', x, y, ms: 260, s0: 1, s1: 1, sx: w / 128, sy: tall / 1024, a0: 1, a1: 0, tint: BLUE_L, add: true, depth: y + 5, origin: [0.5, 1] });
    this.glow(x, y - 10, 260, 240, 0.95, y + 6);
    this.groundRing(x, y, 120, 240);
    this.arcs(x, y - 30, 6, 120, 0);
    this.dust(x, y, 4, 40);
    this.light(x, y - 200, 520, 0.8, 300, BLUE_L);
  }

  /** ONDA DE CHOQUE procedural: anillo aditivo que se expande rápido (vertical, centrado en el impacto) + elipse en el suelo. Finishers, heavy, aterrizajes, supers. */
  shockwave(x: number, y: number, power = 1, tint = 0xd9ecff, groundY = y): void {
    this.p({ tex: 'fx_ring', x, y, ms: 260, s0: 0.15, s1: 0.9 * power, a0: 0.8, a1: 0, tint, add: true, depth: 9004 });
    this.p({ tex: 'fx_ring', x, y: groundY - 4, ms: 320, s0: 0.2, s1: 1.5 * power, sy: 0.3, a0: 0.6, a1: 0, tint, add: true, depth: groundY + 3 });
    this.onImpulse?.(x, y, 0.8 + power * 0.5, 0);
  }

  /** Aterrizaje: 0 = normal (polvo pequeño), 1 = tras ataque aéreo, 2 = pesado (polvo + onda + ripple). */
  landing(x: number, y: number, power: 0 | 1 | 2, el: WaveElement = 'electric'): void {
    energyEffect({scene:this.scene},{shape:'dust',ramp:'dust',anchor:()=>({x,y:y-7}),
      depth:y+3,start:3,size:.65+.36*power});
    this.dust(x, y, 3 + power * 3, 40 + power * 24);
    if (power >= 1) this.groundRing(x, y, 60 + power * 50, 220, el);
    if (power >= 2) { this.shock(x, y, 0.8); this.shockwave(x, y - 30, 0.8, 0xffffff, y); }
  }

  /** Destello de pantalla en el color del elemento. */
  flash(alpha = 0.45, ms = 140, color = BLUE_L): void {
    // Reduccion de destellos: mismo criterio que la sacudida, un solo punto.
    // En 0 no se crea el rectangulo siquiera, en vez de dibujarlo invisible.
    const a = alpha * comodidad.destellos;
    if (a < 0.02) return;
    const r = this.scene.add.rectangle(0, 0, 1920, 1080, color, a).setOrigin(0).setScrollFactor(0).setDepth(30000).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: r, alpha: 0, duration: ms, onComplete: () => r.destroy() });
  }

  /** Oscurece el fondo (pausa dramática de los supers): sube rápido, mantiene y baja. */
  dim(alpha: number, holdMs: number): void {
    const r = this.scene.add.rectangle(0, 0, 1920, 1080, 0x02030a, 0).setOrigin(0).setScrollFactor(0).setDepth(9400);
    this.scene.tweens.add({ targets: r, alpha, duration: 120, yoyo: true, hold: holdMs, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
  }
}
