// =====================================================================
//  HAPTICS — vibración MUY corta y puntual. Usa la API de vibración del
//  WebView (permiso VIBRATE en el manifest); si no existe, no hace nada.
//  Reglas: nada de vibrar en bucle. Hay un "cooldown" por tipo para que
//  un combo rápido no convierta el móvil en un masajeador.
// =====================================================================

import { mobileControls } from './mobileConfig';

export type HapticKind = 'tap' | 'heavy' | 'super' | 'hurt' | 'ui';

/** ms de vibración por tipo (muy cortos a propósito). */
const MS: Record<HapticKind, number> = { tap: 8, heavy: 18, super: 34, hurt: 24, ui: 6 };
/** ms mínimos entre dos vibraciones del mismo tipo. */
const COOLDOWN: Record<HapticKind, number> = { tap: 55, heavy: 110, super: 320, hurt: 220, ui: 90 };

const last: Record<string, number> = {};
let supported: boolean | null = null;

function canVibrate(): boolean {
  if (supported === null) supported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  return supported;
}

export function haptic(kind: HapticKind): void {
  if (!mobileControls.haptics || !canVibrate()) return;
  const now = performance.now();
  if (now - (last[kind] ?? -1e9) < COOLDOWN[kind]) return;
  last[kind] = now;
  try { navigator.vibrate(MS[kind]); } catch { supported = false; }
}

/** Corta cualquier vibración en curso (pausa, cambio de escena, salida). */
export function hapticStop(): void {
  if (!canVibrate()) return;
  try { navigator.vibrate(0); } catch { /* ignore */ }
}
