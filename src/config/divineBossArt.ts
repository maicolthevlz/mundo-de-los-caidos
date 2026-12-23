import type { AssetsMeta } from './kibaFrames';
import type { HMove } from '../data/hercules';
import type { RosterManifest } from './enemyArt';

export interface DivineBossManifest extends AssetsMeta {
  clips: Record<string, {
    owner: string;
    poses: HMove['poses'];
  }>;
  characters: RosterManifest['characters'];
  sockets: Record<string, { top: number; bottom: number; c?: 'manual'; hand?: [number, number]; weapon?: [number, number] }>;
}

const clips = new Map<string, DivineBossManifest['clips'][string]>();

export function configureDivineBossArt(manifest: DivineBossManifest): void {
  clips.clear();
  for (const [move, clip] of Object.entries(manifest.clips)) clips.set(move, clip);
}

export const hasDivineBossMove = (id: string): boolean => clips.has(id);

export function divineBossPose(owner: string, move: string, tick: number): string | undefined {
  const clip = clips.get(move);
  if (clip?.owner !== owner) return;
  let current = clip.poses[0][1];
  for (const [start, frame] of clip.poses) {
    if (tick < start) break;
    current = frame;
  }
  return current;
}
