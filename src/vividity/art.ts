import manifest from './frames.json';
import rush from './divineRush.json';
import type Phaser from 'phaser';
import type { FrameDef, Timeline } from '../config/kibaFrames';
import { SKILLS } from './tree';
import { CRESTS, glyphPng } from './glyphs';
import { celUrls, cueUrls } from './urls';
import {queueImageBatch} from '../mobile/imageBatch';

interface Point { x: number; y: number }
interface Sprite {
  scale: number;
  pivotX: number;
  pivotY: number;
  width: number;
  hand?: Point;
  foot?: Point;
  character: 'kiba' | 'soren';
}
const sprites = manifest.sprites as Record<string, Sprite>;
const idsByClip = new Map<string, string[]>();
const sourceOf = new Map<string, string>();
const authoredClips = new Set<string>(manifest.authoredClips);

for (const [clip, frames] of Object.entries(manifest.clips)) {
  idsByClip.set(clip, frames.map((source, index) => {
    const id = 'vv_' + clip + '_' + String(index).padStart(2, '0');
    sourceOf.set(id, source);
    return id;
  }));
}
const rushSources = rush.frames.map(({file})=>file.slice(0,-4));
const rushSourceSet = new Set(rushSources);
idsByClip.set('divineRush',rushSources.map((source,index)=>{
  const id='vv_divineRush_'+String(index).padStart(2,'0');
  sourceOf.set(id,source);
  sprites[source]={character:'kiba',width:rush.canvas[0],scale:rush.scale,pivotX:rush.pivot[0],pivotY:rush.pivot[1],
    hand:rush.frames[index].hand};
  return id;
}));

export const VIVID_CUE_URLS = Object.fromEntries(Object.entries({
  ...cueUrls, wolfCounter: cueUrls.wolf, wolfThrow: cueUrls.piledriver, divinePalm: cueUrls.divine,
  divineLift: cueUrls.heaven, stormSurge: cueUrls.cataclysm, divineRush: cueUrls.divine,
}).map(([name, url]) => ['vv_' + name, url]));

export const hasVividPlate = (name: string): boolean => authoredClips.has(name);

export function transformationPose(direction: 'ascend' | 'descend', tick: number): string {
  const ids = vividFrames(direction);
  if (paintedTiming(direction)) {
    const swap = direction === 'ascend' ? 34 : 22;
    const duration = direction === 'ascend' ? 60 : 42;
    return poseInPhase(direction, tick < swap ? 0 : 1,
      tick < swap ? tick : tick - swap, tick < swap ? swap : duration - swap, 2);
  }
  const starts = direction === 'ascend' ? [0, 8, 16, 25, 34, 40, 45, 50, 55] : [0, 5, 9, 14, 19, 22, 27, 32, 37];
  let index = 0;
  while (index + 1 < starts.length && tick >= starts[index + 1]) index++;
  return ids[index] ?? ids[ids.length - 1] ?? 'k3_idle_1';
}

interface PaintedTiming {
  minimum: number;
  contact?: number;
  beats?: readonly (readonly [tick: number, cel: number])[];
  cadence?: readonly number[];
}

const paintedClips = new Map<string, PaintedTiming>();
for (const [clip, timing] of Object.entries(manifest.denseClips)) {
  const beats = 'beats' in timing
    ? timing.beats.map(([tick, cel]): readonly [number, number] => [tick, cel])
    : undefined;
  paintedClips.set(clip, { ...timing, beats });
}

export const paintedTiming = (clip: string): PaintedTiming | undefined => paintedClips.get(clip);

export function vividFrames(name: string): string[] { return idsByClip.get(name) ?? []; }

export function celAnchor(frame: string, socket: string): Point | undefined {
  const source = sourceOf.get(frame);
  const sprite = source ? sprites[source] : undefined;
  if (!sprite) return;
  if (socket === 'foot') return sprite.foot;
  if (socket === 'hand' || socket === 'weapon') return sprite.hand;
}

export function poseAt(name: string, tick: number, total: number): string {
  const ids = vividFrames(name);
  return ids[Math.min(ids.length - 1, Math.max(0, Math.floor(tick / total * ids.length)))] ?? 'k_idle_1';
}

export function poseInPhase(name: string, phase: number, tick: number, duration: number, phases = 4): string {
  const ids = vividFrames(name);
  const first = Math.floor(ids.length * phase / phases);
  const last = Math.floor(ids.length * (phase + 1) / phases) - 1;
  const position = first + Math.floor(Math.max(0, tick) / Math.max(1, duration) * (last - first + 1));
  return ids[Math.min(last, position)] ?? ids[0];
}

export function divineReactionPose(state: string, tick: number, recovery: number, rising: boolean): string | undefined {
  const clip = vividFrames('divineReactions');
  if (!paintedTiming('divineReactions')) return;
  switch (state) {
    case 'HIT': return clip[tick < 4 ? 1 : tick < 8 ? 2 : 0];
    case 'HEAVY_HIT': return clip[tick < 3 ? 1 : 2];
    case 'KNOCKBACK': return clip[tick < 4 ? 3 : rising ? 4 : 5];
    case 'KNOCKDOWN': return clip[tick < 5 ? 6 : 7];
    case 'GROUND': case 'DEAD': return clip[7];
    case 'GET_UP': return clip[8 + Math.min(3, Math.floor(4 * tick / Math.max(1, recovery)))];
  }
}

export function sequenceTimeline(name: string, total: number, contact?: number, contactFrame?: number): Timeline {
  const ids = vividFrames(name);
  if (contact === undefined) return ids.map((id, i) => [id, Math.floor(total * i / ids.length)]);
  if (ids.length < 2) return ids.map(id => [id, 0]);
  const strike = contactFrame ?? Math.floor(ids.length * .56);
  return ids.map((id, i) => [id, i <= strike ? Math.floor(contact * i / strike) :
    contact + Math.floor((total - contact) * (i - strike) / (ids.length - strike))]);
}

const textureKey = (id: string) => 'vv_hd_' + id;

export function queueVividity(loader: Phaser.Loader.LoaderPlugin, character?: Sprite['character']): void {
  const path = loader.path;
  loader.setPath('');
  const body: [string,string][] = [];
  for (const [id, url] of Object.entries(celUrls)) if ((!character || !sprites[id] || sprites[id].character === character) && !loader.textureManager.exists(textureKey(id))) {
    if (character && sprites[id]) body.push([textureKey(id),url]);
    else loader.image(textureKey(id),url);
  }
  const rushUrl=new URL(import.meta.env.BASE_URL+'assets/game/divine-rush/',document.baseURI);
  if (character !== 'soren') for (const name of rushSources) if (!loader.textureManager.exists(textureKey(name))) {
    const url = new URL(name+'.png',rushUrl).href;
    if (character) body.push([textureKey(name),url]);
    else loader.image(textureKey(name),url);
  }
  if (character) queueImageBatch(loader,character,body);
  for (const [id, path] of [['coin', CRESTS.coin], ['special', CRESTS.special], ...SKILLS.map(skill => [skill.id, skill.glyph])]) {
    if (!loader.textureManager.exists('vv_icon_' + id)) loader.image('vv_icon_' + id, glyphPng(path, '#f8ead0'));
  }
  loader.setPath(path);
}

export function buildVividityFrames(textures: Phaser.Textures.TextureManager, built: Record<string, FrameDef>, character?: Sprite['character']): void {
  for (const [id, sprite] of Object.entries(sprites)) {
    const tex = textureKey(id);
    if (character && sprite.character !== character && !textures.exists(tex)) continue;
    if (!textures.exists(tex)) throw Error('Missing character frame ' + id);
    const texture = textures.get(tex);
    const frame = texture.get();
    const usesRushMaster=rushSourceSet.has(id);
    const [width,height]=usesRushMaster?rush.canvas:manifest.master.size;
    const [px,py]=usesRushMaster?rush.pivot:manifest.master.pivot;
    const scale=manifest.master.scale;
    const rasterDensity = frame.realWidth / width;
    if ((rasterDensity !== 1 && !(character && rasterDensity === .5)) || frame.realHeight !== height * rasterDensity || sprite.width !== width ||
        sprite.pivotX !== px || sprite.pivotY !== py || sprite.scale !== scale[sprite.character]) {
      throw Error('Character frame outside master canvas or scale ' + id);
    }
    texture.setFilter(0);
    built[tex] = { tex, pack: 'vividity-hd', ...sprite, rasterDensity };
  }
  for (const [id, source] of sourceOf) {
    const def = built[sprites[source] ? textureKey(source) : source];
    if (def) built[id] = def;
  }
  const portrait = (id: string, src: string, x: number, y: number, side: number) => {
    const sprite = built[textureKey(src)];
    if (sprite) built[id] = { ...sprite, pack: 'portrait', portraitCrop: { x, y, side } };
  };
  portrait('vv_storm_portrait', 'divineGuard', 327, 79, 136);
  portrait('vv_soren_portrait', 'sorenGuard', 329, 77, 137);
}
