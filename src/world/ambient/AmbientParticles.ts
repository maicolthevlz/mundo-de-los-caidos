import Phaser from 'phaser';

export interface Area { x: number; y: number; w: number; h: number }
export interface AmbientSpec {
  /** Textura (fx_smoke, fx_flake, fx_glow, fx_px…). */
  key: string;
  max: number;
  /** Partículas por segundo (se limita por `max` y por la calidad gráfica `scale`). */
  rate: number;
  /** Región de aparición (en coordenadas de mundo; función para que siga a la cámara). */
  area: () => Area;
  vx: [number, number]; vy: [number, number];
  size: [number, number]; alpha: [number, number]; life: [number, number];
  tint?: number[]; add?: boolean;
  depth: number; scroll?: number;
  /** Oscilación lateral (px) y frecuencia (Hz). */
  sway?: number; swayHz?: number;
  /** Crecimiento relativo del tamaño a lo largo de la vida (1 = ×2). */
  grow?: number;
  spin?: [number, number];
  /** Cuánto le afecta el viento externo (0–1). */
  windK?: number;
  /** Parpadeo de brillo (chispas, luciérnagas de ceniza). */
  twinkle?: boolean;
  /** Aplasta la altura (anillos en el suelo, charcos). */
  squash?: number;
  /** Sale de golpe al crear (precarga) para que la pantalla no empiece vacía. */
  prewarm?: boolean;
}

/**
 * AmbientParticles — emisor ambiental REUTILIZABLE (ceniza, humo, vapor, polvo, chispas, gotas).
 * Pool fijo de imágenes, sin asignaciones por frame. Independiente de Effects/Atmosphere: sirve en menús,
 * cinemáticas y sectores. `quality` escala la cantidad vía `density`.
 */
export class AmbientParticles {
  private imgs: Phaser.GameObjects.Image[] = [];
  private x: Float32Array; private y: Float32Array; private vx: Float32Array; private vy: Float32Array;
  private age: Float32Array; private life: Float32Array; private s0: Float32Array; private a0: Float32Array;
  private ph: Float32Array; private spin: Float32Array; private alive: Uint8Array;
  private acc = 0;
  density = 1;
  on = true;
  environmentSampler?:(x:number,y:number)=>{timeScale:number;windX:number;windY:number;rainSuppression:number;electricLight:number;ambientDensity:number}|undefined;

  constructor(private scene: Phaser.Scene, private spec: AmbientSpec) {
    const n = spec.max;
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.vx = new Float32Array(n); this.vy = new Float32Array(n);
    this.age = new Float32Array(n); this.life = new Float32Array(n); this.s0 = new Float32Array(n); this.a0 = new Float32Array(n);
    this.ph = new Float32Array(n); this.spin = new Float32Array(n); this.alive = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const im = scene.add.image(0, 0, spec.key).setVisible(false).setDepth(spec.depth);
      if (spec.scroll !== undefined) im.setScrollFactor(spec.scroll, 1);
      if (spec.add) im.setBlendMode(Phaser.BlendModes.ADD);
      this.imgs.push(im);
    }
    if (spec.prewarm) for (let i = 0; i < n * 0.8; i++) this.spawn(Math.random());
  }

  private rr(r: [number, number]): number { return r[0] + Math.random() * (r[1] - r[0]); }

  private spawn(preAge = 0): void {
    const n = this.spec.max;
    let i = -1;
    for (let k = 0; k < n; k++) if (!this.alive[k]) { i = k; break; }
    if (i < 0) return;
    const sp = this.spec, a = sp.area();
    this.alive[i] = 1;
    this.life[i] = this.rr(sp.life); this.age[i] = preAge * this.life[i];
    this.vx[i] = this.rr(sp.vx); this.vy[i] = this.rr(sp.vy);
    this.x[i] = a.x + Math.random() * a.w + this.vx[i] * this.age[i];
    this.y[i] = a.y + Math.random() * a.h + this.vy[i] * this.age[i];
    this.s0[i] = this.rr(sp.size); this.a0[i] = this.rr(sp.alpha);
    this.ph[i] = Math.random() * 6.283; this.spin[i] = sp.spin ? this.rr(sp.spin) : 0;
    const im = this.imgs[i];
    im.setVisible(true);
    if (sp.tint) im.setTint(sp.tint[(Math.random() * sp.tint.length) | 0]); else im.clearTint();
  }

  update(dtMs: number, wind = 0): void {
    const dt = Math.min(dtMs, 50) / 1000, sp = this.spec;
    if (this.on) {
      const area=sp.area(),env=this.environmentSampler?.(area.x+area.w*.5,area.y+area.h*.5);
      this.acc += sp.rate * this.density * dt*(env?.timeScale??1)*(env?.ambientDensity??1);
      while (this.acc >= 1) { this.acc -= 1; this.spawn(); }
    }
    const wk = (sp.windK ?? 0) * wind;
    for (let i = 0; i < sp.max; i++) {
      if (!this.alive[i]) continue;
      const env=this.environmentSampler?.(this.x[i],this.y[i]),localDt=dt*(env?.timeScale??1);
      this.age[i] += localDt;
      if (this.age[i] >= this.life[i]) { this.alive[i] = 0; this.imgs[i].setVisible(false); continue; }
      const u = this.age[i] / this.life[i];
      this.x[i] += (this.vx[i] + wk+(env?.windX??0)*(sp.windK??.2)) * localDt; this.y[i] += (this.vy[i]+(env?.windY??0)*.2) * localDt;
      const im = this.imgs[i];
      const sway = sp.sway ? Math.sin(this.age[i] * (sp.swayHz ?? 0.8) * 6.283 + this.ph[i]) * sp.sway : 0;
      im.setPosition(this.x[i] + sway, this.y[i]);
      const fade = Math.min(1, u * 5) * (1 - u * u);
      const tw = sp.twinkle ? 0.55 + 0.45 * Math.sin(this.age[i] * 14 + this.ph[i]) : 1;
      im.setAlpha(this.a0[i] * fade * tw);
      const s = this.s0[i] * (1 + (sp.grow ?? 0) * u);
      im.setDisplaySize(s, s * (im.frame.realHeight / im.frame.realWidth) * (sp.squash ?? 1));
      if (this.spin[i]) im.rotation += this.spin[i] * localDt;
    }
  }

  burst(n: number): void { for (let i = 0; i < n; i++) this.spawn(); }
  destroy(): void { for (const i of this.imgs) i.destroy(); this.imgs.length = 0; }
}
