import Phaser from 'phaser';
import { FLOOR } from '../../config/gameConfig';
import { quality } from '../../config/quality';

/**
 * GOTEO EN ZONAS SUBTERRÁNEAS.
 *
 * Puntos fijos del techo (deterministas) que sueltan gotas con su propio ritmo. La gota se
 * alarga al caer, golpea el suelo mojado en su fila de profundidad y deja una salpicadura de
 * gotitas y una onda que se abre y se apaga. Un goteo cercano suena muy bajo. Pool fijo de
 * gotas, salpicaduras y ondas; solo funcionan los puntos cerca de la cámara.
 */
export interface DripConfig { ranges: [number, number][]; spots: number; period: [number, number]; tint: number }

interface Spot { x: number; y: number; next: number }
interface Drop { img: Phaser.GameObjects.Image; y: number; z: number; vz: number; live: boolean; x: number }
interface Ring { img: Phaser.GameObjects.Image; t: number; live: boolean }
interface Bead { img: Phaser.GameObjects.Image; x: number; y: number; z: number; vx: number; vz: number; live: boolean }

const D = { gravity: 2100, startZ: 760, margin: 200, ringMs: 520, beads: 4, soundCooldown: 1400 };

export class CeilingDrips {
  private spots: Spot[] = [];
  private drops: Drop[] = [];
  private rings: Ring[] = [];
  private beads: Bead[] = [];
  private t = 0;
  private lastSound = -1e9;

  constructor(private scene: Phaser.Scene, private cfg: DripConfig, private sound?: () => void) {
    CeilingDrips.textures(scene);
    let seed = 13;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const n = quality.level === 'low' ? 0.5 : 1;
    for (const [x0, x1] of cfg.ranges) {
      const count = Math.round((x1 - x0) / 1000 * cfg.spots * n);
      for (let i = 0; i < count; i++) this.spots.push({ x: x0 + rnd() * (x1 - x0), y: FLOOR.top + 20 + rnd() * (FLOOR.bottom - FLOOR.top - 30), next: rnd() * cfg.period[1] });
    }
    const add = (key: string) => scene.add.image(0, 0, key).setVisible(false);
    for (let i = 0; i < 8; i++) this.drops.push({ img: add('drip_drop').setTint(cfg.tint), y: 0, z: 0, vz: 0, live: false, x: 0 });
    for (let i = 0; i < 8; i++) this.rings.push({ img: add('drip_ring').setBlendMode(Phaser.BlendModes.ADD), t: 0, live: false });
    for (let i = 0; i < 24; i++) this.beads.push({ img: add('drip_drop').setTint(cfg.tint).setScale(0.45), x: 0, y: 0, z: 0, vx: 0, vz: 0, live: false });
  }

  update(dtMs: number, viewX: number, viewW: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    this.t += dt;
    const lo = viewX - D.margin, hi = viewX + viewW + D.margin;
    for (const s of this.spots) {
      if (s.x < lo || s.x > hi || this.t < s.next) continue;
      s.next = this.t + this.cfg.period[0] + Math.random() * (this.cfg.period[1] - this.cfg.period[0]);
      const d = this.drops.find((q) => !q.live);
      if (d) { d.live = true; d.x = s.x; d.y = s.y; d.z = D.startZ; d.vz = 0; d.img.setVisible(true); }
    }
    for (const d of this.drops) {
      if (!d.live) continue;
      d.vz -= D.gravity * dt; d.z += d.vz * dt;
      if (d.z <= 0) { d.live = false; d.img.setVisible(false); this.splash(d.x, d.y, viewX, viewW); continue; }
      // se estira con la velocidad (lectura de caída), nunca más de 3 veces su largo
      d.img.setPosition(d.x, d.y - d.z).setScale(0.8, Math.min(3, 1 + -d.vz / 900)).setDepth(d.y + 0.5).setAlpha(0.85);
    }
    for (const r of this.rings) {
      if (!r.live) continue;
      r.t += dtMs; const k = r.t / D.ringMs;
      if (k >= 1) { r.live = false; r.img.setVisible(false); continue; }
      r.img.setScale(0.3 + 1.1 * k, (0.3 + 1.1 * k) * 0.32).setAlpha(0.5 * (1 - k));
    }
    for (const b of this.beads) {
      if (!b.live) continue;
      b.vz -= D.gravity * 0.8 * dt; b.z += b.vz * dt; b.x += b.vx * dt;
      if (b.z <= 0) { b.live = false; b.img.setVisible(false); continue; }
      b.img.setPosition(b.x, b.y - b.z).setDepth(b.y + 0.5);
    }
  }

  private splash(x: number, y: number, viewX: number, viewW: number): void {
    const r = this.rings.find((q) => !q.live);
    if (r) { r.live = true; r.t = 0; r.img.setPosition(x, y).setDepth(y - 0.3).setVisible(true); }
    for (let i = 0; i < D.beads; i++) {
      const b = this.beads.find((q) => !q.live); if (!b) break;
      b.live = true; b.x = x; b.y = y; b.z = 1; b.vz = 160 + Math.random() * 140; b.vx = (Math.random() - 0.5) * 180; b.img.setVisible(true);
    }
    const centre = viewX + viewW / 2;
    if (this.sound && Math.abs(x - centre) < viewW * 0.35 && this.t * 1000 - this.lastSound > D.soundCooldown) { this.lastSound = this.t * 1000; this.sound(); }
  }

  destroy(): void { for (const o of [...this.drops, ...this.rings, ...this.beads]) o.img.destroy(); this.spots = []; }

  /** Gota con brillo (lágrima vertical) y onda fina; dibujadas a 2x. */
  private static textures(scene: Phaser.Scene): void {
    if (scene.textures.exists('drip_drop')) return;
    const c = document.createElement('canvas'); c.width = 8; c.height = 14;
    const g = c.getContext('2d')!;
    g.beginPath(); g.moveTo(4, 0); g.quadraticCurveTo(8, 9, 4, 13.5); g.quadraticCurveTo(0, 9, 4, 0); g.fillStyle = 'rgba(190,215,230,.9)'; g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(3, 6, 1.4, 3);
    scene.textures.addCanvas('drip_drop', c);
    const r = document.createElement('canvas'); r.width = 64; r.height = 64;
    const h = r.getContext('2d')!; h.beginPath(); h.arc(32, 32, 28, 0, 6.283); h.lineWidth = 3; h.strokeStyle = 'rgba(170,205,225,.9)'; h.stroke();
    h.beginPath(); h.arc(32, 32, 20, 0, 6.283); h.lineWidth = 1.5; h.strokeStyle = 'rgba(170,205,225,.45)'; h.stroke();
    scene.textures.addCanvas('drip_ring', r);
  }
}
