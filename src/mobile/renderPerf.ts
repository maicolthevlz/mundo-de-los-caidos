import Phaser from 'phaser';

/**
 * Rendimiento del renderizador en móviles modestos (medido en un Redmi A2: 1,84 GB de RAM, WebView 159, Canvas).
 *
 * 1. Profundidad: Phaser pide reordenar la lista de visualización ENTERA (2 500 objetos en el nivel 1) cada vez que
 *    se asigna `depth`, aunque el valor no cambie, y los props lo reasignan en cada tick. Ahora solo si cambia.
 * 2. Recorte por cámara (solo Canvas): el renderizador Canvas de Phaser dibuja todo lo visible aunque esté fuera de
 *    pantalla. El nivel 1 mide más de 23 000 px y unas 680 de ~830 imágenes del mundo se dibujaban fuera de cámara.
 *    Se descartan imágenes, sprites, tilesprites y rectángulos cuyo contorno (con margen, factor de scroll, volteo y
 *    rotación) no toca la vista. Contenedores, gráficos y texto se dibujan siempre, como antes.
 * 3. Resolución del lienzo (solo Canvas en Android): el juego es 1920×1080 lógico, pero FIT lo muestra a menos
 *    píxeles físicos (1280×720 en una pantalla de 720 px de alto). Se dibuja directamente a esa resolución en vez de
 *    dibujar 1920×1080 y que el compositor lo reduzca. Phaser, la entrada y el escalado siguen viendo 1920×1080.
 *
 * Medido en el Redmi A2, nivel 1: 11 → 18 FPS de mediana, memoria gráfica 241 → 185 MB.
 */

const CULL_MARGIN = 256;
const CULLED = new Set(['Image', 'Sprite', 'TileSprite', 'Rectangle']);

interface Cullable {
  type: string; x: number; y: number; rotation: number; originX: number; originY: number;
  scrollFactorX: number; scrollFactorY: number; displayWidth: number; displayHeight: number;
  willRender(c: Phaser.Cameras.Scene2D.Camera): boolean;
}

/** true si el objeto queda seguro fuera de la vista de la cámara. */
export function offCamera(o: Cullable, cam: Phaser.Cameras.Scene2D.Camera, margin = CULL_MARGIN): boolean {
  if (!CULLED.has(o.type)) return false;
  let w = o.displayWidth, h = o.displayHeight;
  if (!w || !h) return false;
  w = Math.abs(w); h = Math.abs(h);
  const v = cam.worldView;
  const x = o.x + cam.scrollX * (1 - o.scrollFactorX), y = o.y + cam.scrollY * (1 - o.scrollFactorY);
  let ax: number, ay: number;
  if (o.rotation) ax = ay = Math.hypot(w, h);
  else { ax = Math.max(o.originX, 1 - o.originX) * w; ay = Math.max(o.originY, 1 - o.originY) * h; }
  // Con NaN todas las comparaciones son falsas: se dibuja (nunca se oculta por error).
  return x + ax < v.x - margin || x - ax > v.right + margin || y + ay < v.y - margin || y - ay > v.bottom + margin;
}

let depthPatched = false;
/** El setter de `depth` vive copiado en el prototipo de cada clase de GameObject (mixins de Phaser). */
function patchDepth(): void {
  if (depthPatched) return;
  depthPatched = true;
  const seen = new Set<object>();
  for (const value of Object.values(Phaser.GameObjects)) {
    const proto = (value as { prototype?: object })?.prototype;
    if (!proto || seen.has(proto)) continue;
    seen.add(proto);
    const d = Object.getOwnPropertyDescriptor(proto, 'depth');
    if (!d?.set || !d.get) continue;
    const set = d.set;
    Object.defineProperty(proto, 'depth', {
      ...d,
      set(this: { _depth: number }, v: number) { if (v !== this._depth) set.call(this, v); },
    });
  }
}

let cullPatched = false;
function patchCulling(): void {
  if (cullPatched) return;
  cullPatched = true;
  const proto = Phaser.Cameras.Scene2D.CameraManager.prototype as unknown as {
    getVisibleChildren(children: Cullable[], camera: Phaser.Cameras.Scene2D.Camera): Cullable[];
  };
  proto.getVisibleChildren = function (children, camera) {
    return children.filter(o => o.willRender(camera) && !offCamera(o, camera));
  };
}

/** Antes de crear el juego. `canvas`: el juego usará el renderizador Canvas. */
export function installRenderPerf(canvas: boolean): void {
  patchDepth();
  if (canvas) patchCulling();
}

/** Escala de dibujo para que el lienzo tenga los píxeles físicos que muestra la pantalla (≤ 1). */
export function physicalCanvasScale(gameW: number, gameH: number): number {
  const d = window.devicePixelRatio || 1;
  const long = Math.max(screen.width, screen.height) * d, short = Math.min(screen.width, screen.height) * d;
  const shown = Math.min(long, short * gameW / gameH);
  const s = Math.round(Math.min(gameW, shown)) / gameW;
  return s > 0.3 && s < 0.95 ? s : 1;
}

/**
 * Lienzo a resolución física con el renderizador Canvas: `canvas.width/height` siguen devolviendo el tamaño lógico
 * (Phaser, ScaleManager y la entrada no cambian) y el `setTransform` del contexto del juego aplica la escala.
 */
export function scaleCanvasBackingStore(game: Phaser.Game, s: number): boolean {
  const r = game.renderer as Phaser.Renderer.Canvas.CanvasRenderer;
  if (s >= 1 || game.config.renderType !== Phaser.CANVAS || !r?.gameContext) return false;
  const c = game.canvas, x = r.gameContext;
  const st = CanvasRenderingContext2D.prototype.setTransform as unknown as (this: CanvasRenderingContext2D, ...m: number[]) => void;
  const W = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width')!;
  const H = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'height')!;
  const w0 = W.get!.call(c) as number, h0 = H.get!.call(c) as number;
  x.setTransform = function (this: CanvasRenderingContext2D, a?: number | DOMMatrix2DInit, b?: number, cc?: number, d?: number, e?: number, f?: number) {
    if (typeof a === 'object') return st.call(this, (a.a ?? 1) * s, (a.b ?? 0) * s, (a.c ?? 0) * s, (a.d ?? 1) * s, (a.e ?? 0) * s, (a.f ?? 0) * s);
    return st.call(this, a! * s, b! * s, cc! * s, d! * s, e! * s, f! * s);
  } as CanvasRenderingContext2D['setTransform'];
  x.resetTransform = function (this: CanvasRenderingContext2D) { st.call(this, s, 0, 0, s, 0, 0); };
  Object.defineProperty(c, 'width', { configurable: true, get() { return Math.round(W.get!.call(this) / s); }, set(v: number) { W.set!.call(this, Math.round(v * s)); } });
  Object.defineProperty(c, 'height', { configurable: true, get() { return Math.round(H.get!.call(this) / s); }, set(v: number) { H.set!.call(this, Math.round(v * s)); } });
  c.width = w0; c.height = h0;
  return true;
}
