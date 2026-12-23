// =====================================================================
//  CONFIGURACIÓN CENTRAL DE LOS CONTROLES TÁCTILES.
//  Todo lo ajustable del pad vive AQUÍ (tamaños, posición, transparencia,
//  vibración, joystick flotante, auto-hide, debug). Se guarda en
//  localStorage y se puede tocar en caliente desde la consola:
//     __mobile.cfg.buttonSize = 1.2 ; __mobile.apply()
//  Los valores son MULTIPLICADORES (1 = tamaño de referencia) salvo los
//  que indican unidades.
// =====================================================================

export type EnabledMode = 'auto' | 'on' | 'off';

export interface MobileControlsCfg {
  /** 'auto' = sólo en entorno táctil/móvil · 'on' = forzar · 'off' = nunca. */
  enabled: EnabledMode;
  /** Opacidad base del pad en reposo (0–1). Al tocar sube a 1 brevemente. */
  opacity: number;
  /** Escala global del pad (afecta a joystick y botones a la vez). */
  scale: number;
  /** Escala del joystick (sobre `scale`). */
  joystickSize: number;
  /** Escala de los botones de acción (sobre `scale`). */
  buttonSize: number;
  /** Separación entre botones del grupo derecho (1 = diseño base). */
  spacing: number;
  /** Margen extra respecto a bordes/safe-area, en fracción del lado corto. */
  margin: number;
  /** Vibración muy corta en botones/impactos fuertes. */
  haptics: boolean;
  /** El joystick aparece bajo el pulgar dentro de su región (si false: fijo). */
  floatingJoystick: boolean;
  /** Zona muerta del joystick (fracción del radio). Pequeña a propósito. */
  deadzone: number;
  /** Doble toque lateral del joystick = carrera. */
  dashOnDoubleTap: boolean;
  /** Ventana del doble toque táctil (ms). Algo más amplia que la de teclado:
   *  el dedo es menos preciso que una tecla y la carrera no debe costar rabietas. */
  dashTapMs: number;
  /** Botón de agarre/arma (O/E en teclado). */
  showGrab: boolean;
  /** Botón de transformación (T en teclado; sólo lo usa Kiba). */
  showTransform: boolean;
  /** Tras N ms sin tocar, el pad baja de opacidad (nunca se oculta del todo). */
  autoHide: boolean;
  autoHideMs: number;
  autoHideOpacity: number;
  /** Overlay de depuración: hit areas, dedos, safe area, coordenadas. */
  debug: boolean;
}

const DEFAULTS: MobileControlsCfg = {
  enabled: 'auto',
  opacity: 0.6,
  scale: 1,
  joystickSize: 1,
  buttonSize: 1,
  spacing: 1,
  margin: 1,
  haptics: true,
  floatingJoystick: true,
  deadzone: 0.14,
  dashOnDoubleTap: true,
  dashTapMs: 320,
  showGrab: true,
  showTransform: true,
  autoHide: true,
  autoHideMs: 7000,
  autoHideOpacity: 0.32,
  debug: false,
};

const KEY = 'emdlc.mobileControls.v1';

function load(): MobileControlsCfg {
  const cfg = { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<MobileControlsCfg>;
      for (const k of Object.keys(DEFAULTS) as (keyof MobileControlsCfg)[]) {
        if (saved[k] !== undefined && typeof saved[k] === typeof DEFAULTS[k]) (cfg as Record<string, unknown>)[k] = saved[k];
      }
    }
  } catch { /* almacenamiento no disponible: valores por defecto */ }
  // Atajos por URL para probar en escritorio: ?touch=1 fuerza el pad, ?touch=0 lo apaga, ?padDebug=1 el overlay.
  try {
    const q = new URLSearchParams(location.search);
    const t = q.get('touch');
    if (t === '1' || t === 'on') cfg.enabled = 'on';
    if (t === '0' || t === 'off') cfg.enabled = 'off';
    if (q.get('padDebug') === '1') cfg.debug = true;
  } catch { /* sin location */ }
  return cfg;
}

export const mobileControls: MobileControlsCfg = load();

export function saveMobileCfg(): void {
  try { localStorage.setItem(KEY, JSON.stringify(mobileControls)); } catch { /* ignore */ }
}

export function resetMobileCfg(): void {
  Object.assign(mobileControls, DEFAULTS);
  saveMobileCfg();
}

/** Clamp de seguridad: evita que un valor guardado absurdo deje el pad inusable. */
export function sanitizeMobileCfg(): void {
  const c = mobileControls;
  const lim = (v: number, lo: number, hi: number, d: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  c.opacity = lim(c.opacity, 0.2, 1, DEFAULTS.opacity);
  c.scale = lim(c.scale, 0.65, 1.6, DEFAULTS.scale);
  c.joystickSize = lim(c.joystickSize, 0.6, 1.8, DEFAULTS.joystickSize);
  c.buttonSize = lim(c.buttonSize, 0.6, 1.8, DEFAULTS.buttonSize);
  c.spacing = lim(c.spacing, 0.75, 1.5, DEFAULTS.spacing);
  c.margin = lim(c.margin, 0.3, 2.2, DEFAULTS.margin);
  c.deadzone = lim(c.deadzone, 0.02, 0.4, DEFAULTS.deadzone);
  c.dashTapMs = lim(c.dashTapMs, 140, 700, DEFAULTS.dashTapMs);
  c.autoHideMs = lim(c.autoHideMs, 1500, 60000, DEFAULTS.autoHideMs);
  c.autoHideOpacity = lim(c.autoHideOpacity, 0.1, 1, DEFAULTS.autoHideOpacity);
}
