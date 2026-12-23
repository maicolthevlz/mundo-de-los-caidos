import { socketMundo, manoFiable, altoTextura, type SocketName } from './Sockets';
import Phaser from 'phaser';
import { FrameDef } from '../config/kibaFrames';
import { comodidad } from '../config/comfort';
import { quality } from '../config/quality';

/** Desplazamiento rígido e iluminación de una pose dibujada. */
export interface Fx {
  ox: number; // px pantalla (en espacio del personaje: + = hacia delante)
  oy: number;
  groundContact?: boolean;
  rot: number; // grados (+ = inclinar hacia delante)
  tint: number | null; // flash de color sólido
  alpha: number;
  /** Tinte multiplicativo (variantes de enemigo: élite/jefe sin arte propio). */
  mul?: number;
  /** Color de la luz suave sobre el dibujo actual durante guardia o reposo. */
  restLight?: number;
}

export const newFx = (): Fx => ({ ox: 0, oy: 0, rot: 0, tint: null, alpha: 1 });

interface Pose {
  def: FrameDef;
  fx: Fx;
  scale: number;
}

// Contact uses the painted contour, including poses cropped on only one side.
const contactRows = new WeakMap<Phaser.Textures.Texture, [number, number, number][]>();
function opaqueRows(texture: Phaser.Textures.Texture): readonly [number, number, number][] {
  const cached = contactRows.get(texture);
  if (cached) return cached;
  if (typeof document === 'undefined' || !document.createElement) return [];
  const artwork = texture.getSourceImage();
  if (!(artwork instanceof HTMLImageElement || artwork instanceof HTMLCanvasElement)) return [];
  const canvas = document.createElement('canvas');
  canvas.width = artwork.width;
  canvas.height = artwork.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(artwork, 0, 0);
  const { width, height } = canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const rows: [number, number, number][] = [];
  for (let y = 0; y < height; y++) {
    let left = 0;
    let right = width - 1;
    const row = y * width * 4 + 3;
    while (left < width && pixels[row + left * 4] < 96) left++;
    if (left === width) continue;
    while (pixels[row + right * 4] < 96) right--;
    rows.push([y + 1, left, right + 1]);
  }
  contactRows.set(texture, rows);
  return rows;
}

/**
 * Capa de render de un personaje. Mantiene el sprite principal anclado por los PIES y un
 * "ghost" con la pose anterior que se desvanece unos frames: suaviza el cambio brusco
 * entre poses clave sin inventar dibujos nuevos.
 */
export class SpriteRig {
  readonly main: Phaser.GameObjects.Image;
  readonly ghost: Phaser.GameObjects.Image;
  private cur: Pose | null = null;
  private curId = '';
  private ghostPose: Pose | null = null;
  private ghostLife = 0;
  private ghostMax = 1;
  private ghostBase = 0.6;
  private dissolve = false;
  private reflectedLight?: Phaser.GameObjects.Image;
  private idleLightPhase?: number;

  constructor(scene: Phaser.Scene, tex: string) {
    SpriteRig.liveAfter = 0; // un tween muerto con la escena no debe dejar el contador bloqueado
    this.ghost = scene.add.image(0, 0, tex).setVisible(false);
    this.main = scene.add.image(0, 0, tex);
  }

  /** Cambia de pose. `blend` = frames de crossfade con la pose anterior (0 = corte seco). */
  setFrame(id: string, def: FrameDef, blend: number, dissolve = false, bodyScale = 1): void {
    const scale = def.scale * bodyScale;
    if(this.dissolve&&!dissolve){this.ghostLife=0;this.ghostPose=null;this.ghost.setVisible(false);}
    this.dissolve=dissolve;
    if (id === this.curId) {
      if (this.cur) { this.cur.def = def; this.cur.scale = scale; }
      return;
    }
    if (this.cur && blend > 0) {
      this.ghostPose = { def: this.cur.def, fx: { ...this.cur.fx }, scale: this.cur.scale };
      this.ghostLife = blend;
      this.ghostMax = blend;
      this.ghost.setTexture(this.cur.def.tex).setVisible(true);
    }
    this.curId = id;
    this.main.setTexture(def.tex);
    this.cur = { def, fx: this.cur ? this.cur.fx : newFx(), scale };
  }

  /** Corte limpio (cambio de personaje): sin ghost ni pose previa. */
  reset(): void {
    this.dissolve = false;
    this.dissolve=false;
    this.ghostLife = 0; this.ghostPose = null; this.ghost.setVisible(false);
    this.cur = null; this.curId = '';
    this.reflectedLight?.setVisible(false);
  }

  get frameId(): string {
    return this.curId;
  }

  /** Avanza el fade del ghost (llamar una vez por tick de sim sin hitstop). */
  tick(): void {
    if (this.ghostLife > 0) {
      this.ghostLife--;
      if (this.ghostLife <= 0) {
        this.ghost.setVisible(false);
        this.ghostPose = null;
      }
    }
  }

  /** Posiciona. (ax, ay) = punto de apoyo en pantalla. */
  apply(ax: number, ay: number, facing: number, fx: Fx, depth: number): void {
    if (!this.cur) return;
    this.cur.fx = fx;
    const fading=this.ghostPose&&this.ghostLife>0?this.ghostBase*(this.ghostLife/this.ghostMax):0;
    this.place(this.main, this.cur, ax, ay, facing, this.dissolve?1-fading:1);
    this.main.setDepth(depth);
    this.drawRestLight(fx, ax, depth);
    if (this.ghostPose && this.ghostLife > 0) {
      const a = this.ghostBase * (this.ghostLife / this.ghostMax);
      this.place(this.ghost, this.ghostPose, ax, ay, facing, a);
      this.ghost.setDepth(depth - 0.01);
    }
  }

  private drawRestLight(fx: Fx, x: number, depth: number): void {
    const m = this.main;
    const view = m.scene?.cameras?.main?.worldView;
    if (fx.restLight === undefined || fx.tint !== null || fx.alpha <= 0 || !quality.q.lights || comodidad.destellos === 0
        || (view && view.width > 0 && (m.x < view.x - 180 || m.x > view.right + 180))) {
      this.reflectedLight?.setVisible(false);
      return;
    }
    const light = this.reflectedLight ??= m.scene.add.image(0,0,m.texture.key)
      .setBlendMode(Phaser.BlendModes.ADD);
    if (light.texture.key !== m.texture.key) light.setTexture(m.texture.key);
    if (this.idleLightPhase === undefined) this.idleLightPhase = x * .039;
    const t = (m.scene.time?.now ?? 0) / 1000;
    // Two slow rhythms desynchronise reflected highlights between characters.
    const breath = .5 + .5*Math.sin(t*2.7 + this.idleLightPhase);
    const shimmer = .5 + .5*Math.sin(t*5.1 - this.idleLightPhase*1.3);
    const opacity = (.045 + .11*breath + .035*shimmer) * comodidad.destellos;
    light.setPosition(m.x,m.y).setOrigin(m.originX,m.originY).setScale(m.scaleX,m.scaleY).setAngle(m.angle)
      .setDepth(depth+.001).setTint(fx.restLight).setAlpha(m.alpha*opacity).setVisible(true);
  }

  /**
   * Punto de anclaje del FRAME QUE SE ESTA DIBUJANDO, en coordenadas de mundo.
   * Lo resuelve el rig porque es quien conoce la pose activa y su transformada;
   * pedirselo a otro sitio obligaria a duplicar la cuenta de `place` y a que
   * las dos versiones se desincronizaran en cuanto una cambie.
   * Devuelve null si ese frame no tiene medido ese punto: el que llama decide
   * que hacer, aqui no se inventa una posicion.
   */
  socket(n: SocketName, ax: number, ay: number, facing: number): { x: number; y: number } | null {
    const p = this.cur;
    if (!p || !this.curId) return null;
    const d = p.def;
    // Mismos sumandos que place(): el socket viaja con el sprite, no al lado.
    const bx = ax + facing * (p.fx.ox + (d.offX ?? 0));
    const by = ay + this.offsetY(p, this.main.texture);
    const textureId = d.tex.startsWith('g_') ? d.tex.slice(2) : this.curId;
    return socketMundo(textureId, n, bx, by, facing, d.pivotX, d.pivotY,
      p.scale, p.scale, facing * p.fx.rot * Math.PI / 180);
  }

  /** ¿La mano de la pose actual se midio sobre la luz del dibujo (fiable)? */
  manoDeConfianza(): boolean { const id=this.cur?.def.tex; return !!id && manoFiable(id.startsWith('g_')?id.slice(2):this.curId); }

  /** Altura del dibujo actual EN PX DE MUNDO: escala un FX al cuerpo real. */
  altoDibujo(): number | null {
    const p = this.cur;
    if (!p || !this.curId) return null;
    const h = altoTextura(p.def.tex.startsWith('g_')?p.def.tex.slice(2):this.curId);
    return h === null ? null : h * p.scale;
  }

  private place(img: Phaser.GameObjects.Image, p: Pose, ax: number, ay: number, facing: number, mulAlpha: number): void {
    const d = p.def;
    const f = p.fx;
    const frame = img.frame;
    const density = d.rasterDensity ?? 1;
    const densityY = d.rasterDensityY ?? density;
    img.setOrigin(d.pivotX * density / frame.realWidth, d.pivotY * densityY / frame.realHeight);
    img.setPosition(ax + facing * (f.ox + (d.offX ?? 0)), ay + this.offsetY(p, img.texture));
    img.setScale(facing * p.scale / density, p.scale / densityY);
    img.setAngle(facing * f.rot);
    img.setAlpha(f.alpha * mulAlpha);
    if (f.tint !== null) img.setTintFill(f.tint);
    else if (f.mul !== undefined) img.setTint(f.mul);
    else img.clearTint();
  }

  private offsetY(pose: Pose, texture: Phaser.Textures.Texture): number {
    const { def, fx, scale } = pose;
    const offset = fx.oy + (def.offY ?? 0);
    if (!fx.groundContact || fx.rot === 0) return offset;
    const angle = fx.rot * Math.PI / 180;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const edges = opaqueRows(texture);
    const density = def.rasterDensity ?? 1;
    const densityY = def.rasterDensityY ?? density;
    let bottom = 0;
    for (const [y, left, right] of edges) {
      const x = sin > 0 ? right : left;
      bottom = Math.max(bottom, (x / density - def.pivotX) * sin + (y / densityY - def.pivotY) * cos);
    }
    return offset - bottom * scale;
  }

  private static liveAfter = 0;

  /** Copia estática de la pose actual que se desvanece (estela / afterimage), teñida de color. */
  afterimage(tint: number, alpha: number, ms: number, depthOffset = -0.02): void {
    if (!this.cur || !this.main.visible || SpriteRig.liveAfter >= 14) return; // tope global: sin explosión de objetos
    const m = this.main;
    SpriteRig.liveAfter++;
    const img = m.scene.add.image(m.x, m.y, m.texture.key, m.frame.name as string)
      .setOrigin(m.originX, m.originY).setScale(m.scaleX, m.scaleY).setAngle(m.angle)
      .setDepth(m.depth + depthOffset).setAlpha(alpha).setTintFill(tint).setBlendMode(Phaser.BlendModes.ADD);
    m.scene.tweens.add({ targets: img, alpha: 0, duration: ms, ease: 'Quad.easeOut', onComplete: () => { img.destroy(); SpriteRig.liveAfter--; } });
  }

  setVisible(v: boolean): void {
    this.main.setVisible(v);
    if (!v) { this.ghost.setVisible(false); this.reflectedLight?.setVisible(false); }
  }

  destroy(): void {
    this.main.destroy();
    this.ghost.destroy();
    this.reflectedLight?.destroy();
  }
}
