// =====================================================================
//  INTERRUPTOR DEL MODO DESARROLLO.
//
//  Separa de forma explicita lo que ve el JUGADOR de lo que necesita quien
//  desarrolla. Con esto apagado, el laboratorio no se construye siquiera:
//  no hay panel, no hay teclas robadas y no hay objetos extra en la escena.
//
//  Se enciende en desarrollo (servidor de Vite) o anadiendo ?lab=1 a la URL,
//  nunca por defecto en una build publicada.
// =====================================================================
const porUrl = (): boolean => {
  try { return new URLSearchParams(location.search).get('lab') === '1'; }
  catch { return false; }
};

export const LAB_ACTIVO: boolean = (import.meta.env?.DEV ?? false) || porUrl();

// =====================================================================
//  QA: STAGE SELECT abierto sin terminar la campaña (niveles 1–6).
//  Ponlo en false antes de publicar la build final.
// =====================================================================
export const QA_DESBLOQUEAR_NIVELES = true;
