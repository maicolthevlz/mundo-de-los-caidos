import Phaser from 'phaser';
import { Fighter, type WorldCtx } from '../core/Fighter';
import type { Box, HitData } from '../config/types';
import { artKey } from './art/provisional';
import { showCampaignState } from './art/loader';
import type { MechanismDef } from './types';

/**
 * Mecanismo de campaña. Es un luchador NEUTRAL que solo acepta golpes del jugador: se activa con CUALQUIER ataque,
 * así que funciona igual con todos los protagonistas y no exige poderes de nadie. Es indestructible (salvo el muro
 * secreto, cuyo «romperse» ES su activación): un acertijo nunca puede quedar imposible por golpear lo que no toca.
 *
 * Tipos:
 *  - valve / lever: 2 posiciones (cerrado/abierto).
 *  - crystal (color), statue (orientación), mirror (ángulo), rune (símbolo): N posiciones que CICLAN con cada golpe;
 *    está «correcto» cuando su posición es `target`. Un dial en el suelo muestra la posición (legible en calidad mínima).
 *  - wall: muro rompible; `positions - 1` golpes lo derriban (no cicla).
 */
const COLORS = [0x8fa4c0, 0x6fc0ff, 0xffb347, 0xc08cff, 0x8affb0];
const SPRITE: Record<string, { key: string; ox: number; oy: number }> = {
  crystal: { key: 'crystal_pylon', ox: 70 / 140, oy: 254 / 260 },
  statue: { key: 'statue_hero', ox: 100 / 200, oy: 372 / 380 },
  mirror: { key: 'mirror_stand', ox: 80 / 160, oy: 292 / 300 },
  rune: { key: 'rune_stone', ox: 80 / 160, oy: 214 / 220 },
  wall: { key: 'secret_wall', ox: 120 / 240, oy: 354 / 360 },
};

export class Mechanism extends Fighter {
  on = false;
  pos = 0;
  readonly positions: number;
  readonly target: number;
  readonly base: Phaser.GameObjects.Image;
  readonly part: Phaser.GameObjects.Image;
  readonly lamp: Phaser.GameObjects.Image;
  private readonly dial: Phaser.GameObjects.Graphics | null = null;
  private spin = 0;
  private cool = 0;
  /** Oculto (su plataforma aún no existe o la consumió la lava): ni se ve ni se puede golpear. */
  shown = true;
  setShown(v: boolean): void { this.shown = v; for (const o of [this.base, this.part, this.lamp, this.shadow, this.dial]) o?.setVisible(v && !(this.def.kind === 'wall' && this.on)); }
  /** Lo llama la capa de campaña cuando cambia de estado. */
  onToggle: (m: Mechanism) => void = () => {};

  constructor(world: WorldCtx, readonly def: MechanismDef, baseZ: number) {
    super(world, 'neutral', '__DEFAULT', def.x, def.y, def.kind === 'valve' ? 150 : def.kind === 'wall' ? 240 : 140);
    this.baseZ = this.prevBaseZ = baseZ;
    this.hitDepth = def.kind === 'wall' ? 140 : 70;
    this.positions = def.positions ?? (def.kind === 'wall' ? 4 : 2);
    this.target = def.target ?? this.positions - 1;
    this.pos = def.start ?? 0;
    const s = world.scene, gy = def.y - baseZ;
    if (def.kind === 'valve') {
      this.base = s.add.image(def.x, gy, artKey('valve_base')).setOrigin(85 / 170, 224 / 230);
      this.part = s.add.image(def.x, gy - (224 - 70), artKey('valve_wheel'));
      this.lamp = s.add.image(def.x, gy - (224 - 150) - 46, artKey('lamp_off')).setScale(0.7);
    } else if (def.kind === 'lever') {
      this.base = s.add.image(def.x, gy, artKey('lever_base')).setOrigin(0.5, 116 / 120);
      this.part = s.add.image(def.x, gy - (116 - 54), artKey('lever_handle')).setOrigin(0.5, 140 / 150).setAngle(-35);
      this.lamp = s.add.image(def.x + 52, gy - 96, artKey('lamp_off')).setScale(0.6);
    } else {
      const sp = SPRITE[def.kind];
      this.dial = s.add.graphics().setDepth(def.y - 1.2);
      this.base = s.add.image(def.x, gy, artKey(sp.key)).setOrigin(sp.ox, sp.oy);
      this.part = this.base; // pieza única que gira/tiñe
      this.lamp = s.add.image(def.x + 70, gy - 40, artKey('lamp_off')).setScale(0.55);
    }
    for (const o of [this.base, this.part, this.lamp]) o.setDepth(def.y - 1);
    if (this.part !== this.base) this.part.setDepth(def.y - 0.5);
    this.lamp.setDepth(def.y - 0.4);
    if (baseZ > 0) this.shadow.setPosition(def.x, gy);
    this.on = this.pos === this.target;
    this.paint(false);
  }

  getHurtbox(): Box | null {
    const w = this.def.kind === 'wall' ? 110 : 60, h = this.def.kind === 'statue' || this.def.kind === 'wall' ? 340 : 200;
    return { x0: this.x - w, x1: this.x + w, b: this.baseZ, t: this.baseZ + h };
  }
  softBody(): boolean { return false; }
  debugLines(): string[] { return [`MECANISMO ${this.def.id} ${this.pos}/${this.positions} ${this.on ? 'OK' : ''}`]; }
  acceptsHitFrom(a: Fighter): boolean { return a.team === 'player'; }
  canBeHit(): boolean { return this.cool <= 0 && this.shown && !(this.def.kind === 'wall' && this.on); }

  receiveHit(_h: HitData, from: Fighter): boolean {
    this.cool = this.def.kind === 'wall' ? 14 : 24;
    const dir: 1 | -1 = from.x < this.x ? 1 : -1;
    if (this.def.kind === 'wall') this.setPos(Math.min(this.positions - 1, this.pos + 1), true, dir);
    else if (this.positions === 2) this.setPos(this.pos === this.target ? 1 - this.target : this.target, true, dir);
    else this.setPos((this.pos + 1) % this.positions, true, dir);
    this.onToggle(this);
    return true;
  }

  /** Compatibilidad: encender (= posición objetivo) o apagar. */
  set(on: boolean, fx: boolean, dir: 1 | -1 = 1): void {
    this.setPos(on ? this.target : this.def.kind === 'wall' ? 0 : (this.target === 0 ? 1 : 0), fx, dir);
  }

  setPos(pos: number, fx: boolean, dir: 1 | -1 = 1): void {
    this.pos = pos; this.on = pos === this.target;
    this.paint(fx, dir);
  }

  private paint(fx: boolean, dir: 1 | -1 = 1): void {
    const sc = this.world.scene, k = this.def.kind;
    this.lamp.setTexture(artKey(this.on ? 'lamp_on' : 'lamp_off'));
    const sprite = SPRITE[k];
    const painted = !!sprite && showCampaignState(this.base, sprite.key, this.pos);
    if (k === 'valve') {
      this.spin = fx ? (this.on ? 1 : -1) * 540 : 0;
      if (!fx) this.part.setAngle(this.on ? 90 : 0);
    } else if (k === 'lever') {
      const to = this.on ? 35 : -35;
      if (fx) sc.tweens.add({ targets: this.part, angle: to, duration: 180, ease: 'Back.Out' }); else this.part.setAngle(to);
    } else if (k === 'crystal') {
      if (painted) this.base.clearTint(); else this.base.setTint(COLORS[this.pos % COLORS.length]);
    } else if (k === 'statue' || k === 'mirror') {
      // giro: volteo + ligera inclinación según el cuadrante (la flecha del dial da la orientación exacta)
      const a = this.pos / this.positions;
      this.base.setFlipX(!painted && a >= 0.5).setAngle(k === 'mirror' ? (this.pos % 4) * 12 - 18 : 0);
    } else if (k === 'rune') {
      if (painted) this.base.clearTint(); else this.base.setTint(COLORS[(this.pos + 1) % COLORS.length]);
    } else if (k === 'wall') {
      const d = this.pos / (this.positions - 1);
      if (painted) this.base.clearTint();
      else this.base.setTint(Phaser.Display.Color.GetColor(255, Math.round(255 - d * 90), Math.round(255 - d * 110)));
      if (this.on) {
        if (fx) { for (let i = 0; i < 6; i++) this.world.effects.debris(this.x + (i - 3) * 30, this.y - this.baseZ - 40 * (i % 3), i % 2 ? 1 : -1, 2); this.world.cam.hit(4, 10, 0); this.world.sfx.play('wall'); }
        this.base.setVisible(false); this.lamp.setVisible(false); this.dial?.setVisible(false);
      } else if (fx) sc.tweens.add({ targets: this.base, x: this.x + 5 * dir, duration: 50, yoyo: true, repeat: 2 });
    }
    this.drawDial();
    if (fx) {
      this.world.sfx.play(k === 'valve' ? 'machinery' : k === 'lever' ? 'chainPull' : k === 'crystal' ? 'electricCharge' : k === 'wall' ? 'woodBreak' : 'tick');
      this.world.effects.spark(this.x + 30 * dir, this.y, this.baseZ + 140, 'light', dir, k === 'crystal' || k === 'mirror', false, k !== 'crystal');
    }
  }

  /** Dial bajo la pieza: un punto por posición, el activo resaltado; en oro si es la posición correcta. */
  private drawDial(): void {
    const g = this.dial; if (!g || this.def.kind === 'wall') return;
    const cx = this.x, cy = this.y - this.baseZ + 8, R = 58, n = this.positions;
    g.clear().fillStyle(0x05060a, 0.55).fillEllipse(cx, cy, R * 2.3, R * 0.7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2, on = i === this.pos;
      g.fillStyle(on ? (this.on ? 0xffd54a : COLORS[(i + 1) % COLORS.length]) : 0x4a4e5a, on ? 1 : 0.8)
        .fillCircle(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.3, on ? 9 : 5);
    }
    const a = (this.pos / n) * Math.PI * 2 - Math.PI / 2;
    g.lineStyle(5, this.on ? 0xffd54a : 0xece6dc, 1).lineBetween(cx, cy, cx + Math.cos(a) * R * 0.85, cy + Math.sin(a) * R * 0.26);
  }

  tick(): void {
    this.savePrev();
    if (this.cool > 0) this.cool--;
    if (this.spin !== 0) {
      const step = Math.sign(this.spin) * Math.min(Math.abs(this.spin), 18);
      this.part.angle += step; this.spin -= step;
      if (this.spin === 0 && this.def.kind === 'valve') this.world.sfx.play('steam');
    }
  }

  render(_alpha: number): void {
    this.shadow.setPosition(this.x, this.y - this.baseZ).setAlpha(this.def.kind === 'wall' && this.on ? 0 : 0.4);
  }

  destroy(): void {
    this.base.destroy(); if (this.part !== this.base) this.part.destroy(); this.lamp.destroy(); this.dial?.destroy();
    super.destroy();
  }
}
