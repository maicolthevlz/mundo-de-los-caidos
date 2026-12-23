// =====================================================================
//  Puente con la carcasa Android (Capacitor). Sin plugins extra:
//  MainActivity.java llama a estas funciones del window.
//    · window.__androidBack()  → true si el JUEGO ha gestionado el Back
//      (abrir pausa, volver de un menú…). Si devuelve false, la Activity
//      manda la app al fondo; NUNCA cierra el juego de golpe.
//    · window.__onInsets()     → recalcular safe area (ver safeArea.ts).
// =====================================================================

type BackHandler = () => boolean;

const stack: BackHandler[] = [];

/** Registra un gestor de Back (el último registrado manda). */
export function pushBackHandler(fn: BackHandler): void {
  const i = stack.indexOf(fn);
  if (i >= 0) stack.splice(i, 1);
  stack.push(fn);
}

export function popBackHandler(fn: BackHandler): void {
  const i = stack.indexOf(fn);
  if (i >= 0) stack.splice(i, 1);
}

/** Lo llama MainActivity. true = gestionado aquí; false = la Activity decide. */
function handleBack(): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    try { if (stack[i]()) return true; } catch { /* un gestor roto no debe bloquear el Back */ }
  }
  return false;
}

export function initAndroidShell(): void {
  (window as unknown as { __androidBack?: () => boolean }).__androidBack = handleBack;
}
