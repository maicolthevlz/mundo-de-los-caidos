// =====================================================================
//  COMODIDAD VISUAL
//
//  POR QUE EXISTE
//  La espectacularidad no puede costarle la partida a quien le molesta el
//  movimiento de camara o los destellos. Antes habia un `FEEL.shakeScale`,
//  pero solo lo multiplicaban 7 puntos de llamada de los muchos que sacuden
//  la camara: el ajuste practicamente no hacia nada y, ademas, era inalcanzable
//  sin una tecla de depuracion.
//
//  Aqui el factor se aplica UNA sola vez y en el sitio por el que pasan todas
//  las sacudidas (CameraRig.hit) y todos los fogonazos (Effects.flash), asi
//  que cubre el juego entero y no se puede aplicar dos veces por descuido.
//
//  Se guarda en el navegador. Si el almacenamiento falla (ventana privada,
//  datos bloqueados) se usan los valores por defecto sin romper nada.
// =====================================================================

const CLAVE = 'caidos.comodidad.v1';

export interface Comodidad {
  /** 0 = camara fija · 1 = intensidad completa. */
  sacudida: number;
  /** 0 = sin fogonazos a pantalla · 1 = intensidad completa. */
  destellos: number;
}

/** Pasos que ofrece el menu. Incluye 0 a proposito: apagarlo del todo. */
export const PASOS = [0, 0.25, 0.5, 0.75, 1] as const;

const POR_DEFECTO: Comodidad = { sacudida: 1, destellos: 1 };

function leer(): Comodidad {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) || '');
    return {
      sacudida: typeof v?.sacudida === 'number' ? Math.max(0, Math.min(1, v.sacudida)) : 1,
      destellos: typeof v?.destellos === 'number' ? Math.max(0, Math.min(1, v.destellos)) : 1,
    };
  } catch { return { ...POR_DEFECTO }; }
}

export const comodidad: Comodidad = leer();

function guardar(): void {
  try { localStorage.setItem(CLAVE, JSON.stringify(comodidad)); } catch { /* sin persistencia: da igual */ }
}

/** Avanza al siguiente paso y vuelve al principio. Devuelve el nuevo valor. */
export function ciclar(campo: keyof Comodidad): number {
  const i = PASOS.findIndex((p) => p > comodidad[campo] + 0.01);
  comodidad[campo] = i >= 0 ? PASOS[i] : PASOS[0];
  guardar();
  return comodidad[campo];
}

/** Texto para el menu: 'COMPLETA', '75%'… 'NINGUNA'. */
export const etiqueta = (v: number): string =>
  v <= 0 ? 'NINGUNA' : v >= 1 ? 'COMPLETA' : `${Math.round(v * 100)}%`;
