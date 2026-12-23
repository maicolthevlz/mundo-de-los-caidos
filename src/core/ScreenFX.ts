import Phaser from 'phaser';
import { quality } from '../config/quality';
import { GAME_W, GAME_H } from '../config/gameConfig';

/**
 * POST-FX de pantalla, TODO opcional y barato:
 *  - viñeta sutil (1 imagen, alpha animado; sube en boss / super).
 *  - aberración cromática + distorsión radial (UN post-pipeline que SOLO está enganchado a la cámara mientras hay un efecto activo;
 *    desactivado en calidad LOW).
 *  - bajada de saturación (ColorMatrix de cámara, también solo mientras dura).
 * Reutilizable: cualquier sistema llama a `aberration()`, `wave()` o `desaturate()`.
 */
const FRAG = `
precision mediump float;
uniform sampler2D uMainSampler;
uniform float uAb;      // px de separación RGB (en UV)
uniform vec3 uWave;     // radio, fuerza, grosor
uniform vec2 uC;        // centro de la onda (UV)
varying vec2 outTexCoord;
void main() {
  vec2 uv = outTexCoord;
  vec2 d = uv - uC; d.x *= 1.7778;
  float r = length(d);
  float ring = exp(-pow((r - uWave.x) / max(uWave.z, 0.001), 2.0)) * uWave.y;
  vec2 dir = d / max(r, 0.0001); dir.x /= 1.7778;
  uv -= dir * ring;
  vec2 off = (uv - 0.5) * uAb;
  vec4 c = texture2D(uMainSampler, uv);
  float rr = texture2D(uMainSampler, uv + off).r;
  float bb = texture2D(uMainSampler, uv - off).b;
  gl_FragColor = vec4(rr, c.g, bb, c.a);
}`;

export class ImpactPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  ab = 0; wave = [0, 0, 0.05]; center = [0.5, 0.5];
  constructor(game: Phaser.Game) { super({ game, name: 'ImpactFX', fragShader: FRAG }); }
  onPreRender(): void {
    this.set1f('uAb', this.ab);
    this.set3f('uWave', this.wave[0], this.wave[1], this.wave[2]);
    this.set2f('uC', this.center[0], this.center[1]);
  }
}

export class ScreenFX {
  private vig: Phaser.GameObjects.Image;
  private vigBase = 0.2; private vigTarget = 0.2; private vigNow = 0.2;
  private abT = 0; private abMs = 0; private abAmp = 0;
  private waveT = 0; private waveMs = 0; private wavePow = 0; private wx = 0.5; private wy = 0.5;
  private pipe: ImpactPipeline | null = null;
  private cm: Phaser.FX.ColorMatrix | null = null;
  private sat = { t: 0, in: 0, hold: 0, out: 0, amt: 0 };
  private webgl: boolean;

  constructor(private scene: Phaser.Scene) {
    this.webgl = scene.game.renderer.type === Phaser.WEBGL;
    if (!scene.textures.exists('fx_vignette')) {
      const c = scene.textures.createCanvas('fx_vignette', 256, 144)!;
      const g = c.context, gr = g.createRadialGradient(128, 72, 40, 128, 72, 150);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.62, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.85)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 144); c.refresh();
    }
    this.vig = scene.add.image(GAME_W / 2, GAME_H / 2, 'fx_vignette').setDisplaySize(GAME_W, GAME_H).setScrollFactor(0).setDepth(29000).setAlpha(this.vigNow);
    if (this.webgl) {
      const pm = (scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer).pipelines;
      if (!pm.getPostPipeline('ImpactFX')) pm.addPostPipeline('ImpactFX', ImpactPipeline);
    }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  /** Viñeta base (gameplay ≈0.2) y objetivo temporal (boss ≈0.34, super ≈0.45). */
  setVignette(base: number): void { this.vigBase = base; this.vigTarget = base; }
  /** Sube la viñeta a `to` y la suelta sola pasados `holdMs` (nunca se queda colgada si el super se interrumpe). */
  pulseVignette(to: number, holdMs: number): void { this.vigTarget = to; this.vigHold = holdMs; }
  releaseVignette(): void { this.vigTarget = this.vigBase; this.vigHold = 0; }
  private vigHold = 0;

  /** Aberración cromática breve (supers / bosses / impactos extremos). Desactivada en LOW. */
  aberration(amount: number, ms: number): void {
    if (!this.webgl || quality.level === 'low') return;
    this.abAmp = Math.max(this.abAmp * (this.abT < this.abMs ? 1 : 0), amount * (quality.level === 'medium' ? 0.7 : 1)); this.abT = 0; this.abMs = ms;
    this.hook();
  }
  /** Onda radial de distorsión centrada en un punto de PANTALLA (px). Desactivada en LOW. */
  wave(sx: number, sy: number, power: number, ms: number): void {
    if (!this.webgl || quality.level === 'low') return;
    this.wx = sx / GAME_W; this.wy = 1 - sy / GAME_H; this.wavePow = power * (quality.level === 'medium' ? 0.7 : 1); this.waveT = 0; this.waveMs = ms;
    this.hook();
  }
  /** Baja la saturación del escenario y la devuelve gradualmente (amt 0..1). */
  desaturate(amt: number, inMs: number, holdMs: number, outMs: number): void {
    if (!this.webgl) return;
    if (!this.cm) this.cm = this.scene.cameras.main.postFX.addColorMatrix();
    this.sat = { t: 0, in: inMs, hold: holdMs, out: outMs, amt: amt * (quality.level === 'low' ? 0.6 : 1) };
  }

  private hook(): void {
    const cam = this.scene.cameras.main;
    if (!this.pipe) { cam.setPostPipeline('ImpactFX'); this.pipe = cam.getPostPipeline('ImpactFX') as ImpactPipeline; }
  }
  private unhook(): void {
    if (this.pipe) { this.scene.cameras.main.removePostPipeline('ImpactFX'); this.pipe = null; }
  }

  update(dtMs: number): void {
    if (this.vigHold > 0 && (this.vigHold -= dtMs) <= 0) this.vigTarget = this.vigBase;
    this.vigNow += (this.vigTarget - this.vigNow) * Math.min(1, dtMs / 220);
    this.vig.setAlpha(quality.level === 'low' ? this.vigNow * 0.7 : this.vigNow);
    if (this.pipe) {
      let on = false;
      if (this.abAmp > 0) { this.abT += dtMs; const k = this.abT / this.abMs; if (k >= 1) { this.abAmp = 0; this.pipe.ab = 0; } else { this.pipe.ab = this.abAmp * (1 - k) * (1 - k); on = true; } }
      if (this.wavePow > 0) {
        this.waveT += dtMs; const k = this.waveT / this.waveMs;
        if (k >= 1) { this.wavePow = 0; this.pipe.wave[1] = 0; } else { this.pipe.wave = [k * 0.75, this.wavePow * (1 - k), 0.05 + k * 0.05]; this.pipe.center = [this.wx, this.wy]; on = true; }
      }
      if (!on) this.unhook();
    }
    if (this.cm && this.sat.amt > 0) {
      const s = this.sat; s.t += dtMs;
      const k = s.t < s.in ? s.t / s.in : s.t < s.in + s.hold ? 1 : 1 - (s.t - s.in - s.hold) / s.out;
      this.cm.reset(); if (k > 0) this.cm.saturate(-s.amt * Math.min(1, k)); // saturate(-1) = gris
      if (s.t >= s.in + s.hold + s.out) { this.scene.cameras.main.postFX.remove(this.cm as unknown as Phaser.FX.Controller); this.cm = null; s.amt = 0; }
    }
  }

  private destroy(): void { this.unhook(); this.cm = null; }
}
