import Phaser from 'phaser';
import { artKey } from '../campaign/art/provisional';
import { drawCampaignCel, showCampaignState } from '../campaign/art/loader';

// =====================================================================
//  Operación Campaña Legendaria · §36-E LEVIATÁN CELESTIAL (vuelo, etapa E).
//  Serpiente-dragón articulada (cabeza + mandíbula + 12 segmentos que siguen
//  la trayectoria de la cabeza + aletas + cola). Ataca con el CUERPO:
//  barrido de cola, embestida, mordida (deja la cabeza expuesta), ondas y
//  orbes de tormenta. Cada ataque tiene aviso legible, impacto y recuperación.
//  Todo en coordenadas de pantalla del vuelo (capa de DragonFlight).
// =====================================================================

export interface RiderState { x: number; y: number; dodging: boolean; strike: boolean; mouth: { x: number; y: number } }
type Attack = 'sweep' | 'orbs' | 'charge' | 'bite' | 'waves';
type Phase = 'enter' | 'idle' | 'warn' | 'attack' | 'recover' | 'dying' | 'dead';

const SEGMENTS = 16, SPACING = 5;
const CYCLE: Attack[] = ['sweep', 'orbs', 'charge', 'bite', 'waves', 'charge', 'sweep', 'bite'];

export class FlightLeviathan {
  readonly maxHp = 40;
  hp = 40;
  phase: Phase = 'enter';
  attack: Attack = 'sweep';
  /** Registro para QA (ataques lanzados, golpes recibidos/dados). */
  readonly log = { attacks: 0, hitsTaken: 0, hitsDealt: 0, dodged: 0 };
  private t = 0;
  private k = 0;
  private hx = 2300; private hy = 480;
  private hist: { x: number; y: number }[] = [];
  private head: Phaser.GameObjects.Image; private jaw: Phaser.GameObjects.Image;
  private segs: Phaser.GameObjects.Image[] = []; private fins: Phaser.GameObjects.Image[] = []; private tail: Phaser.GameObjects.Image;
  private fx: Phaser.GameObjects.Graphics;
  private orbs: { x: number; y: number; vx: number; vy: number; img: Phaser.GameObjects.Image; alive: boolean; ticks: number }[] = [];
  private rings: { r: number; hit: boolean }[] = [];
  private band = 0; private sweepX = 0; private hitDone = false; private lungeTo = { x: 0, y: 0 }; private flash = 0;

  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Layer) {
    const img = (id: string) => { const i = scene.add.image(-500, -500, artKey(id)).setScrollFactor(0); layer.add(i); return i; };
    this.tail = img('leviathan_tail').setOrigin(30 / 260, 0.5);
    // De la cola a la cabeza: el segmento más cercano a la cabeza se dibuja encima (cuerpo continuo).
    const tmp: Phaser.GameObjects.Image[] = [];
    for (let i = SEGMENTS - 1; i >= 0; i--) tmp[i] = img('leviathan_segment').setScale(1.05 - i * 0.03);
    this.segs = tmp;
    for (const i of [2, 6]) this.fins.push(img('leviathan_fin').setOrigin(30 / 220, 140 / 160).setData('seg', i));
    this.jaw = img('leviathan_jaw').setOrigin(250 / 300, 30 / 120);
    this.head = img('leviathan_head').setOrigin(300 / 420, 140 / 260);
    this.fx = scene.add.graphics().setScrollFactor(0); layer.add(this.fx);
    for (let i = 0; i < SEGMENTS * SPACING + 2; i++) this.hist.push({ x: this.hx + i * 6, y: this.hy });
    this.setVisible(false);
  }

  get defeated(): boolean { return this.phase === 'dead'; }
  get active(): boolean { return this.phase !== 'dead'; }
  private setVisible(v: boolean): void { for (const o of [this.head, this.jaw, this.tail, ...this.segs, ...this.fins]) o.setVisible(v); }

  start(): void { this.phase = 'enter'; this.t = 0; this.hp = this.maxHp; this.setVisible(true); this.hx = 2300; this.hy = 460; }

  /** Un tick (60 Hz). `hurt` aplica daño al jinete; devuelve si conectó. */
  tick(r: RiderState, hurt: (dmg: number, id: string) => boolean): void {
    if (this.phase === 'dead') return;
    this.t++;
    if (this.flash > 0) this.flash--;
    const idleY = 470 + Math.sin(this.t / 50) * 170;
    switch (this.phase) {
      case 'enter': this.move(1460, idleY, 0.035); if (this.t > 120) { this.phase = 'idle'; this.t = 0; } break;
      case 'idle': this.move(1460, idleY, 0.05); if (this.t > 45) this.begin(r); break;
      case 'warn': this.warn(r); break;
      case 'attack': this.strike(r, hurt); break;
      case 'recover': this.move(1460, idleY, 0.04); if (this.t > (this.attack === 'bite' ? 80 : 40)) { this.phase = 'idle'; this.t = 0; } break;
      case 'dying': this.hy += 5; this.hx += 2; for (const s of this.segs) s.setAlpha(Math.max(0, s.alpha - 0.012)); if (this.t > 110) { this.phase = 'dead'; this.setVisible(false); this.fx.clear(); } break;
    }
    // Daño del jinete (llamarada del dragón) a la cabeza; la mordida la deja expuesta (doble).
    if (r.strike && (this.phase === 'idle' || this.phase === 'warn' || this.phase === 'recover' || this.phase === 'attack')) {
      const dx = this.hx - 120 - r.mouth.x, dy = this.hy - r.mouth.y;
      if (dx > 20 && dx < 560 && Math.abs(dy) < 140) {
        const vulnerable = this.phase === 'recover' && this.attack === 'bite';
        this.hp -= vulnerable ? 2 : 1; this.log.hitsTaken++; this.flash = 10;
        this.scene.cameras.main.shake(90, 0.003);
        if (this.hp <= 0) { this.phase = 'dying'; this.t = 0; }
      }
      for (const o of this.orbs) if (o.alive && o.x - r.mouth.x > 0 && o.x - r.mouth.x < 460 && Math.abs(o.y - r.mouth.y) < 80) { o.alive = false; o.img.setVisible(false); }
    }
    this.tickOrbs(r, hurt);
    this.draw();
  }

  private begin(r: RiderState): void {
    this.attack = CYCLE[this.k++ % CYCLE.length];
    this.phase = 'warn'; this.t = 0; this.hitDone = false; this.log.attacks++;
    this.band = r.y; this.rings = [];
  }

  private warn(r: RiderState): void {
    const a = this.attack;
    if (a === 'sweep') { this.move(1500, 260, 0.05); if (this.t < 50) this.band = r.y; if (this.t > 75) this.go(); }
    else if (a === 'charge') { this.move(1820, this.t < 45 ? r.y : this.hy, 0.12); if (this.t > 62) this.go(); }
    else if (a === 'bite') { this.move(r.x + 300, r.y, 0.07); if (this.t > 55) { this.lungeTo = { x: r.x + 70, y: r.y }; this.go(); } }
    else if (a === 'waves') { this.move(1350, 520, 0.06); if (this.t > 50) this.go(); }
    else { this.move(1500, 420, 0.06); if (this.t > 40) { this.fireOrbs(r); this.go(); } }
  }
  private go(): void { this.phase = 'attack'; this.t = 0; this.sweepX = 2050; }

  private strike(r: RiderState, hurt: (dmg: number, id: string) => boolean): void {
    const a = this.attack;
    const touch = (x: number, y: number, rx: number, ry: number, dmg: number, id: string) => {
      if (this.hitDone || Math.abs(x - r.x) > rx || Math.abs(y - r.y) > ry) return;
      this.hitDone = true;
      if (r.dodging) { this.log.dodged++; return; }
      if (hurt(dmg, id)) this.log.hitsDealt++;
    };
    if (a === 'sweep') {
      this.sweepX -= 34; touch(this.sweepX, this.band, 150, 80, 16, 'LEVIATAN_BARRIDO');
      if (this.sweepX < -300) this.end();
    } else if (a === 'charge') {
      this.hx -= 40; touch(this.hx - 120, this.hy, 140, 95, 18, 'LEVIATAN_EMBESTIDA');
      if (this.hx < -350) { this.hx = 2300; this.end(); }
    } else if (a === 'bite') {
      this.move(this.lungeTo.x, this.lungeTo.y, 0.32); if (this.t > 6) touch(this.hx - 150, this.hy + 20, 120, 90, 20, 'LEVIATAN_MORDIDA');
      if (this.t > 16) this.end();
    } else if (a === 'waves') {
      if (this.t % 26 === 1 && this.rings.length < 3) this.rings.push({ r: 40, hit: false });
      for (const g of this.rings) {
        g.r += 10;
        const d = Math.hypot(r.x - (this.hx - 120), r.y - this.hy);
        if (!g.hit && Math.abs(d - g.r) < 32) { g.hit = true; if (r.dodging) this.log.dodged++; else if (hurt(12, 'LEVIATAN_ONDA')) this.log.hitsDealt++; }
      }
      if (this.t > 130) this.end();
    } else if (this.t > 30) this.end();
  }
  private end(): void { this.phase = 'recover'; this.t = 0; }

  private fireOrbs(r: RiderState): void {
    for (let i = 0; i < 5; i++) {
      const ang = Math.atan2(r.y - this.hy, r.x - (this.hx - 150)) + (i - 2) * 0.16;
      const img = this.scene.add.image(this.hx - 150, this.hy, artKey('sky_orb')).setScrollFactor(0); this.layer.add(img);
      this.orbs.push({ x: this.hx - 150, y: this.hy, vx: Math.cos(ang) * 9, vy: Math.sin(ang) * 9, img, alive: true, ticks: 0 });
    }
  }
  private tickOrbs(r: RiderState, hurt: (dmg: number, id: string) => boolean): void {
    for (const o of this.orbs) {
      if (!o.alive) continue;
      drawCampaignCel(o.img, 'sky_orb', ++o.ticks * 1000 / 60);
      o.x += o.vx; o.y += o.vy; o.img.setPosition(o.x, o.y).setAngle(o.img.angle + 9);
      if (Math.hypot(o.x - r.x, o.y - r.y) < 60) { o.alive = false; o.img.setVisible(false); if (r.dodging) this.log.dodged++; else if (hurt(10, 'LEVIATAN_ORBE')) this.log.hitsDealt++; }
      if (o.x < -100 || o.y < -100 || o.y > 1200) { o.alive = false; o.img.setVisible(false); }
    }
    if (this.orbs.length > 20) { for (const o of this.orbs.filter((q) => !q.alive)) o.img.destroy(); this.orbs = this.orbs.filter((q) => q.alive); }
  }

  private move(x: number, y: number, k: number): void { this.hx += (x - this.hx) * k; this.hy += (y - this.hy) * k; }

  private draw(): void {
    this.hist.unshift({ x: this.hx + 120, y: this.hy + 10 }); this.hist.length = SEGMENTS * SPACING + 2;
    const headState = this.phase === 'recover' ? 3 : this.phase === 'attack' && this.attack === 'bite' ? 2 : this.phase === 'warn' ? 1 : 0;
    showCampaignState(this.head, 'leviathan_head', headState);
    this.head.setPosition(this.hx, this.hy);
    if (this.flash > 0 && this.flash % 2) this.head.setTintFill(0xffffff); else this.head.clearTint();
    const open = this.phase === 'warn' && this.attack === 'bite' ? 0.5 : this.phase === 'attack' && (this.attack === 'bite' || this.attack === 'waves') ? 0.65 : 0.08 + Math.sin(this.t / 9) * 0.04;
    this.jaw.setPosition(this.hx - 50, this.hy + 30).setRotation(-open);
    this.segs.forEach((s, i) => { const p = this.hist[Math.min(this.hist.length - 1, (i + 1) * SPACING)]; const q = this.hist[Math.min(this.hist.length - 1, (i + 1) * SPACING + 3)]; s.setPosition(p.x, p.y).setRotation(Math.atan2(p.y - q.y, p.x - q.x) * 0.9); });
    for (const f of this.fins) { const s = this.segs[f.getData('seg') as number]; f.setPosition(s.x, s.y - 60).setRotation(-0.4 + Math.sin(this.t / 12 + s.x / 200) * 0.25); }
    const last = this.hist[this.hist.length - 1];
    if (this.phase === 'attack' && this.attack === 'sweep') this.tail.setPosition(this.sweepX, this.band).setRotation(Math.sin(this.t / 3) * 0.3).setScale(1.5);
    else this.tail.setPosition(last.x + 60, last.y).setRotation(Math.sin(this.t / 14) * 0.4).setScale(1);
    // Avisos legibles (también en calidad mínima): franja del barrido, línea de embestida, punto de mordida, anillos.
    this.fx.clear();
    if (this.phase === 'warn' && this.attack === 'sweep') this.fx.fillStyle(0xffe08a, 0.14 + 0.12 * Math.sin(this.t / 4)).fillRect(0, this.band - 80, 1920, 160).lineStyle(4, 0xffe08a, 0.8).lineBetween(0, this.band, 1920, this.band);
    if (this.phase === 'warn' && this.attack === 'charge' && this.t > 30) this.fx.lineStyle(6, 0xff6a4a, 0.6 + 0.3 * Math.sin(this.t / 3)).lineBetween(this.hx - 200, this.hy, 0, this.hy);
    if (this.phase === 'warn' && this.attack === 'bite') this.fx.lineStyle(5, 0xff6a4a, 0.8).strokeCircle(this.hx - 260, this.hy, 60 + (55 - this.t));
    if (this.phase === 'recover' && this.attack === 'bite') this.fx.lineStyle(4, 0xffd27a, 0.9).strokeCircle(this.hx - 130, this.hy - 40, 70 + Math.sin(this.t / 4) * 8);
    for (const g of this.rings) this.fx.lineStyle(10, 0x9fe6ff, Math.max(0, 0.8 - g.r / 1600)).strokeCircle(this.hx - 120, this.hy, g.r);
    // Barra de vida del leviatán.
    if (this.phase !== 'dying') { this.fx.fillStyle(0x05060a, 0.85).fillRect(560, 60, 800, 22).fillStyle(0x6fc0ff, 1).fillRect(564, 64, 792 * Math.max(0, this.hp) / this.maxHp, 14); }
  }

  destroy(): void { for (const o of [this.head, this.jaw, this.tail, this.fx, ...this.segs, ...this.fins, ...this.orbs.map((q) => q.img)]) o.destroy(); }
}
