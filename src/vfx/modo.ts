// =====================================================================
//  INTERRUPTOR DE METODOLOGIA DE VFX.
//
//  'SVG_VFX'  efectos vectoriales dibujados por codigo (por defecto).
//  'PNG_VFX'  las 115 familias de atlas, intactas como respaldo.
//
//  Nada se borra: el cambio es inmediato y en caliente. Donde no haya receta
//  vectorial se usa el PNG, asi que el modo vectorial nunca deja un ataque
//  sin efecto.
//
//  Se puede forzar con ?vfx=png en la URL para comparar las dos metodologias
//  en la misma sesion sin recompilar.
// =====================================================================
export type ModoVfx = 'SVG_VFX' | 'PNG_VFX';

// Legacy vector recipes remain on disk as reference. Combat always uses the
// raster production route, including URL overrides and old laboratory callers.
export const modoVfx = (): ModoVfx => 'PNG_VFX';
export const setModoVfx = (_m: ModoVfx): void => {};
export const alternarVfx = (): ModoVfx => 'PNG_VFX';
