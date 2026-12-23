// =====================================================================
//  SAFE AREA — notch, cámara frontal, esquinas redondeadas y barra de
//  navegación de Android. Dos fuentes, de más fiable a menos:
//    1) nativa: MainActivity publica los insets reales en window.__insets
//       (WindowInsetsCompat: display cutout + system bars), ya en px CSS.
//    2) CSS: env(safe-area-inset-*) leído con una sonda (necesita
//       viewport-fit=cover + windowLayoutInDisplayCutoutMode shortEdges).
//  El layout del pad SIEMPRE añade además su propio margen de comodidad,
//  así que un 0 en los insets nunca pega los controles al borde.
// =====================================================================

export interface Insets { left: number; top: number; right: number; bottom: number }

interface NativeInsets { left: number; top: number; right: number; bottom: number }

const ZERO: Insets = { left: 0, top: 0, right: 0, bottom: 0 };

let probe: HTMLDivElement | null = null;
let cached: Insets = { ...ZERO };

function makeProbe(): HTMLDivElement {
  const d = document.createElement('div');
  d.id = 'safe-area-probe';
  d.style.cssText = [
    'position:fixed', 'left:0', 'top:0', 'width:0', 'height:0',
    'visibility:hidden', 'pointer-events:none',
    'padding-left:env(safe-area-inset-left,0px)',
    'padding-top:env(safe-area-inset-top,0px)',
    'padding-right:env(safe-area-inset-right,0px)',
    'padding-bottom:env(safe-area-inset-bottom,0px)',
  ].join(';');
  document.body.appendChild(d);
  return d;
}

function fromCss(): Insets {
  if (!probe) probe = makeProbe();
  const s = getComputedStyle(probe);
  const n = (v: string) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
  return { left: n(s.paddingLeft), top: n(s.paddingTop), right: n(s.paddingRight), bottom: n(s.paddingBottom) };
}

function fromNative(): Insets | null {
  const i = (window as unknown as { __insets?: NativeInsets }).__insets;
  if (!i || typeof i.left !== 'number') return null;
  const ok = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 400 ? v : 0);
  return { left: ok(i.left), top: ok(i.top), right: ok(i.right), bottom: ok(i.bottom) };
}

/** Recalcula (llamar en resize / orientationchange / cuando llega el aviso nativo). */
export function refreshInsets(): Insets {
  const native = fromNative();
  const css = fromCss();
  // se toma el mayor de ambas fuentes: si una falla, la otra cubre
  cached = native
    ? { left: Math.max(native.left, css.left), top: Math.max(native.top, css.top), right: Math.max(native.right, css.right), bottom: Math.max(native.bottom, css.bottom) }
    : css;
  return cached;
}

export const insets = (): Insets => cached;

let onChange: (() => void) | null = null;

export function initSafeArea(cb: () => void): void {
  onChange = cb;
  refreshInsets();
  // El puente nativo llama a esta función cuando cambian los insets (rotación, barra, multiventana).
  (window as unknown as { __onInsets?: () => void }).__onInsets = () => { refreshInsets(); onChange?.(); };
}

export function notifyInsetsChanged(): void { refreshInsets(); onChange?.(); }
