import registry from './propScaleRegistry.json';
import type { EnvMeta } from '../world/envConfig';

/**
 * Operación Escala Maestra · fuente única de la escala de los destructibles.
 * `propScaleRegistry.json` lo genera tools/qa_pulido/scale_registry.py a partir de los PNG publicados y de la
 * caja de juego de cada familia (alto visible = alto de la caja; ancho ≤ 1.4× la caja). Corrige el
 * pixelScale=0.5 fijo con el que se publicaron N3–N5 sin tocar los PNG ni las hitboxes. Una escala por
 * familia y nivel, idéntica en los 5 estados.
 */
const PROP_SCALE = (registry as { props: Record<string, { pixelScale: number }> }).props;

export function propPixelScale(meta: EnvMeta[string] | undefined, fallback: number): number {
  const key = meta?.textureKey;
  return (key ? PROP_SCALE[key]?.pixelScale : undefined) ?? meta?.pixelScale ?? fallback;
}
