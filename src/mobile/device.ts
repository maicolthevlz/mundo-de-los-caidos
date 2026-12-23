import { mobileControls } from './mobileConfig';

interface CapacitorLike { isNativePlatform?: () => boolean; getPlatform?: () => string }

const cap = (): CapacitorLike | undefined => (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;

/** Dentro del APK (Capacitor Android/iOS), no en el navegador de escritorio. */
export const isNativeApp = (): boolean => {
  const c = cap();
  try { return !!c?.isNativePlatform?.(); } catch { return false; }
};

export const nativePlatform = (): string => {
  const c = cap();
  try { return c?.getPlatform?.() ?? 'web'; } catch { return 'web'; }
};

export const isAndroidApp = (): boolean => isNativeApp() && nativePlatform() === 'android';

/**
 * Entorno táctil REAL: puntero grueso (dedo) + soporte de toques. Un portátil con
 * pantalla táctil y ratón NO cuenta (tiene puntero fino), así en PC no aparece el pad.
 */
export const isTouchEnv = (): boolean => {
  if (isNativeApp()) return true;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const noHover = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  const touch = (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  return touch && (coarse || noHover);
};

/** ¿Deben mostrarse los controles táctiles? (config manda sobre la detección). */
export const useTouchControls = (): boolean => {
  if (mobileControls.enabled === 'off') return false;
  if (mobileControls.enabled === 'on') return true;
  return isTouchEnv();
};

/** Se ha detectado teclado/ratón de verdad en esta sesión (para no estorbar en PC). */
export let sawKeyboard = false;
export function markKeyboardUsed(): void { sawKeyboard = true; }
