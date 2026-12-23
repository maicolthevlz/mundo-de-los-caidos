import type Phaser from 'phaser';
import finalArtManifest from './finalArt.json';
import { artKey, CAMPAIGN_ART, provisionalSvg } from './provisional';

/** Entrada del manifiesto de arte definitivo (ver `_doc` en finalArt.json). */
export interface FinalArt {
  status: string;
  file?: string;
  states?: Record<string, string>;
  frames?: { file: string; ms: number }[];
  loop?: boolean;
  parts?: Record<string, string>;
}
const FINAL = Object.fromEntries(Object.entries(finalArtManifest as Record<string, unknown>).filter(([k]) => !k.startsWith('_'))) as Record<string, FinalArt>;

/** Clave de textura de un estado, fotograma o pieza de un recurso de campaña. */
export const stateKey = (id: string, state: string): string => `${artKey(id)}@${state}`;
export const frameKey = (id: string, i: number): string => `${artKey(id)}#${i}`;
export const partKey = (id: string, part: string): string => `${artKey(id)}.${part}`;

type CelTarget = Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite;
const clips = new Map<string, { frames: { key: string; end: number }[]; duration: number; loop: boolean }>();
const activeCel = new WeakMap<CelTarget, string>();
for (const [id, art] of Object.entries(FINAL)) {
  if (!art.frames?.length) continue;
  let duration = 0;
  const frames = art.frames.map(({ ms }, index) => ({ key: frameKey(id, index), end: (duration += ms) }));
  if (duration > 0) clips.set(id, { frames, duration, loop: art.loop !== false });
}

/** Actualiza el dibujo respetando el reloj de la escena o el progreso de un ataque. */
export function drawCampaignCel(target: CelTarget, id: string, time: number, unit: 'ms' | 'progress' = 'ms'): void {
  const clip = clips.get(id);
  if (!clip) return;
  const elapsed = Math.max(0, time) * (unit === 'progress' ? clip.duration : 1);
  const local = unit === 'ms' && clip.loop ? elapsed % clip.duration : elapsed;
  const key = clip.frames.find(frame => local < frame.end)?.key ?? clip.frames[clip.frames.length - 1].key;
  if (activeCel.get(target) === key || !target.scene.textures.exists(key)) return;
  target.setTexture(key);
  activeCel.set(target, key);
}

/** Selecciona una variante por posición, conservando el arte base si la variante falta. */
export function showCampaignState(image: Phaser.GameObjects.Image, id: string, position: number): boolean {
  const name = Object.keys(FINAL[id]?.states ?? {})[position];
  const key = name ? stateKey(id, name) : artKey(id);
  if (image.scene.textures.exists(key) && image.texture.key !== key) image.setTexture(key);
  return Boolean(name && image.texture.key === key);
}

/**
 * Encola todo el arte de campaña. Si `finalArt.json` declara el definitivo, se cargan sus PNG (imagen única,
 * estados, secuencia de fotogramas o piezas articuladas); si no, el SVG provisional rasterizado a su lienzo.
 * La clave base `cmp_<id>` existe SIEMPRE (definitivo: la imagen única, el primer estado/fotograma o la pieza
 * raíz), así que la lógica no distingue entre provisional y definitivo.
 */
export function loadCampaignArt(scene: Phaser.Scene, level?: number): void {
  const base = import.meta.env.BASE_URL;
  const urls: string[] = [], localTextures: string[] = [], localAnimations: string[] = [];
  // El cargador del Boot conserva su ruta de assets/game para los sprites clásicos.
  const enqueue = (key: string, file: string) => {
    localTextures.push(key);
    scene.load.image(key, new URL(base + file, document.baseURI).href);
  };
  for (const [id, c] of Object.entries(CAMPAIGN_ART)) {
    if (level !== undefined && c.level !== level) continue;
    const key = artKey(id);
    if (scene.textures.exists(key)) continue;
    const fin = FINAL[id];
    if (fin) {
      const states = Object.entries(fin.states ?? {});
      const frames = fin.frames ?? [];
      const parts = Object.entries(fin.parts ?? {});
      const main = fin.file ?? states[0]?.[1] ?? frames[0]?.file ?? parts[0]?.[1];
      if (main) {
        enqueue(key, main);
        for (const [name, file] of states) enqueue(stateKey(id, name), file);
        for (const [index, frame] of frames.entries()) enqueue(frameKey(id, index), frame.file);
        for (const [name, file] of parts) enqueue(partKey(id, name), file);
        continue;
      }
    }
    const url = URL.createObjectURL(new Blob([provisionalSvg(id)], { type: 'image/svg+xml' }));
    urls.push(url);
    localTextures.push(key);
    scene.load.svg(key, url, { width: c.canvas[0], height: c.canvas[1] });
  }
  scene.load.once('complete', () => {
    for (const u of urls.splice(0)) URL.revokeObjectURL(u);
    // Secuencias definitivas: se registran como animaciones Phaser `cmp_<id>`.
    for (const [id, fin] of Object.entries(FINAL)) if ((level === undefined || CAMPAIGN_ART[id]?.level === level) && fin.frames?.length && !scene.anims.exists(artKey(id)) && scene.textures.exists(frameKey(id, 0))) {
      scene.anims.create({ key: artKey(id), frames: fin.frames.map((fr, i) => ({ key: frameKey(id, i), duration: fr.ms })), repeat: fin.loop === false ? 0 : -1 });
      localAnimations.push(artKey(id));
    }
  });
  if (level !== undefined) scene.events.once('shutdown', () => {
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
    for (const id of localAnimations) scene.anims.remove(id);
    for (const id of localTextures) if (scene.textures.exists(id)) scene.textures.remove(id);
  });
}

/** Estado artístico efectivo de un recurso (lo que manda en runtime). */
export function artStatus(id: string): string { return FINAL[id]?.status ?? CAMPAIGN_ART[id]?.status ?? 'pending'; }
/** Entrada definitiva (si Codex ya la entregó). */
export function finalArt(id: string): FinalArt | undefined { return FINAL[id]; }
