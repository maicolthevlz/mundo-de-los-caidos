import Phaser from 'phaser';

export type LightMode = 'steady' | 'buzz' | 'fail' | 'broken' | 'pulse' | 'blink' | 'strobe';
type Part = { img: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle; base: number };

const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * FlickeringLight — REUTILIZABLE. Agrupa los elementos luminosos de una luminaria (halo, cono, mancha de suelo)
 * y los modula con un patrón propio por lámpara (semilla distinta = ritmos distintos).
 *  - steady: casi fija (leve respiración)       - buzz: zumbido con caídas bruscas ocasionales
 *  - fail: se apaga y enciende a tirones por ciclos   - broken: apagada (chispea de vez en cuando si se configura)
 *  - pulse: latido lento (emergencia)            - blink: parpadeo regular (baliza)   - strobe: rápido (alarma)
 * `explode()` la rompe en caliente (evento de sector); `restore()` la enciende. `onBuzz` es el gancho de sonido.
 */
export class FlickeringLight {
  mode: LightMode;
  private k = 1;
  private lastDip = false;
  onBuzz?: () => void;
  /** Chispas ocasionales cuando está rota (el consumidor las dibuja). */
  onSpark?: () => void;
  private sparkT = 0;
  private parts: Part[] = [];
  private impulseMs=0;
  impulse(ms=350):void {if(this.mode!=='broken')this.impulseMs=Math.max(this.impulseMs,ms);}

  constructor(parts: Part[], mode: LightMode = 'buzz', private seed = 1, private speed = 1) {
    this.mode = mode;
    this.parts = parts;
    this.apply(mode === 'broken' ? 0 : 1);
  }
  add(img: Part['img'], base: number): void { this.parts.push({ img, base }); }

  private apply(k: number): void { this.k = k; for (const p of this.parts) p.img.setAlpha(p.base * k); }

  update(tMs: number, dtMs = 16): void {
    const t = tMs * 0.001 * this.speed, s = this.seed;
    let k = 1;
    switch (this.mode) {
      case 'steady': k = 0.93 + 0.07 * Math.sin(t * 1.7 + s); break;
      case 'buzz': {
        const slot = Math.floor(t * 22 + s * 7);
        const dip = hash(slot + s * 13) > 0.965 || (Math.sin(t * 0.7 + s * 3) > 0.985);
        k = (0.86 + 0.14 * hash(slot * 1.3 + s)) * (dip ? 0.18 : 1);
        if (dip && !this.lastDip) this.onBuzz?.();
        this.lastDip = dip;
        break;
      }
      case 'fail': {
        const c = (t + s * 4.1) % 6.5;
        if (c < 3.2) k = 0.9;
        else if (c < 4.2) k = hash(Math.floor(c * 18) + s) > 0.5 ? 0.85 : 0.05;
        else if (c < 5.4) k = 0;
        else k = hash(Math.floor(c * 14) + s) > 0.35 ? 0.9 : 0.1;
        break;
      }
      case 'pulse': k = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.1 + s), 2); break;
      case 'blink': k = ((t * 1.1 + s) % 1) < 0.18 ? 1 : 0.06; break;
      case 'strobe': k = ((t * 3.2 + s) % 1) < 0.5 ? 1 : 0.1; break;
      case 'broken':
        k = 0;
        if (this.onSpark && (this.sparkT -= dtMs) <= 0) { this.sparkT = 2200 + hash(Math.floor(t) + s) * 4200; this.onSpark(); }
        break;
    }
    if(this.impulseMs>0){this.impulseMs=Math.max(0,this.impulseMs-dtMs);k*=.4+.6*Math.abs(Math.sin(this.impulseMs/65));}
    if (Math.abs(k - this.k) > 0.004) this.apply(k);
  }

  explode(): void { this.mode = 'broken'; this.apply(1); this.sparkT = 600; }
  restore(mode: LightMode = 'buzz'): void { this.mode = mode; }
}
