import runtime from './expansionRuntime.json';
import type { StripDef } from './levels';

export interface ExpansionAsset {
  id: string;
  level: number;
  layer: string;
  family: string;
  canvas: [number, number];
  pivot: [number, number];
  file: string;
  animations: { id: string; fps: number; frames: string[] }[];
}

interface Sector {
  id: string;
  name: string;
  from: number;
  to: number;
  density: 'alta' | 'media' | 'respiracion' | 'transicion';
  art: Partial<Record<string, string[]>>;
}

export interface AmbientCue {
  id: string;
  action: 'patrol' | 'settle' | 'reveal';
  anchor: string;
  every: [number, number];
}

interface LevelExpansion { sectors: Sector[]; events: AmbientCue[] }
const data = runtime as unknown as { assets: ExpansionAsset[]; levels: Record<number, LevelExpansion> };
export const EXPANSION_ASSETS = data.assets;
export const EXPANSION_BY_ID = new Map(EXPANSION_ASSETS.map(a => [a.id,a]));

interface Placement {
  id: string;
  sector: string;
  worldX: number;
  strip: StripDef;
}

const STAGING: Record<string, { band: StripDef['band']; sf: number; depth: number; y: number; alpha: number }> = {
  sky: { band: 'far', sf: .10, depth: -112.5, y: 345, alpha: .36 },
  landscape: { band: 'far', sf: .23, depth: -104.5, y: 676, alpha: .68 },
  architecture: { band: 'mid', sf: .97, depth: -51.4, y: 757, alpha: .86 },
  objects: { band: 'edge', sf: 1, depth: -50, y: 779, alpha: .86 },
  destruction: { band: 'edge', sf: 1, depth: -49.9, y: 783, alpha: .75 },
  anomalies: { band: 'far', sf: .35, depth: -96.4, y: 586, alpha: .43 },
};

const LOW_GROUPS = new Set(['architecture','landscape','objects']);
const ARENA_OPACITY = { sky: .27, landscape: .46, anomalies: .23 };
const STREET_VEHICLE_SCALE: Partial<Record<string, number>> = {
  vw2_1_objects_ambulancia: 3,
  vw2_1_objects_patrulla: 2.4,
  vw2_1_objects_moto: 1.35,
};

export function expansionCues(level: number): AmbientCue[] {
  return data.levels[level]?.events ?? [];
}

export function sectorAt(level: number, progress: number): string | null {
  return data.levels[level]?.sectors.find((sector) => progress >= sector.from && (progress < sector.to || sector.to === 1))?.id ?? null;
}

function cleanArea(x: number, zones: [number, number][]): boolean {
  return zones.some(([left,right]) => x >= left && x <= right);
}

export function expansionLayout(level: number, width: number, reduced: boolean, zones: [number, number][]): Placement[] {
  const plan = data.levels[level];
  if (!plan) return [];
  const result: Placement[] = [];
  const eventAnchors = new Set(plan.events.map(cue => cue.anchor));
  for (const sector of plan.sectors) {
    const left = sector.from * width;
    const length = (sector.to - sector.from) * width;
    for (const [group, all] of Object.entries(sector.art)) {
      const base = STAGING[group];
      if (!base || !all) continue;
      const selected = reduced
        ? all.filter((id,index) => eventAnchors.has(id) || (index === 0 && LOW_GROUPS.has(group)))
        : all;
      const far = base.band === 'far';
      selected.forEach((id,index) => {
        const offset = group === 'architecture' ? .09 : group === 'objects' ? .22 : group === 'destruction' ? .36 : .15;
        const posed = left + length * ((index + .6) / (selected.length + 1) + offset);
        const visibleX = [posed, posed - length * .13, posed - length * .26, posed + length * .14]
          .find(x => x > left + 72 && x < left + length - 48 && (far || !cleanArea(x,zones)));
        const worldX = visibleX ?? posed;
        const clean = cleanArea(worldX,zones);
        const quiet = sector.density === 'respiracion' || sector.density === 'transicion';
        const distant = visibleX === undefined;
        const alpha = distant ? (eventAnchors.has(id) ? .34 : .21)
          : clean ? ARENA_OPACITY[group as keyof typeof ARENA_OPACITY] ?? .23
          : base.alpha * (quiet ? .74 : 1) * (group === 'architecture' && level > 1 ? .6 : 1);
        // N2–N6: el medio plano va detrás de la escenografía pintada (-42…-17) y bajo el velo (-8), con la misma
        // atmósfera que el arte pintado. Delante de él tapaba los decorados principales (auditoría de composición).
        // Calle de Ceniza monta su panorámica principal a -77. Las fachadas suplementarias van al fondo.
        const depth = base.band === 'mid' ? (level === 1 ? -78 : -45.95)
          : level === 2 && group === 'landscape' ? -100.6
          : level === 2 && group === 'anomalies' ? -99.5 : base.depth;
        const parkedScale = distant ? undefined : STREET_VEHICLE_SCALE[id];
        const scale = parkedScale ?? 1;
        const y = parkedScale ? 752 : group === 'landscape' ? base.y + (index%2)*38 : base.y;
        result.push({
          id, sector: sector.id, worldX,
          strip: { ...base, ids:[id], alpha, depth, y, spacing:[0,0], scale:[scale,scale],
            ...(distant ? { band:'far',sf:.32,depth:level === 2 ? -99.5 : -96.2,y:548 } as const : {}),
            anim: group === 'anomalies' && level >= 5 ? 'bob' : undefined },
        });
      });
    }
  }
  return result;
}

export function expansionPreload(level: number, reduced: boolean): ExpansionAsset[] {
  if (!reduced) return EXPANSION_ASSETS.filter(asset => asset.level === level);
  const needed = new Set(expansionLayout(level,22000,true,[]).map(row => row.id));
  for (const cue of expansionCues(level)) needed.add(cue.anchor);
  for (const sector of data.levels[level]?.sectors ?? []) {
    for (const id of sector.art.actors ?? []) {
      needed.add(id);
      const animation = EXPANSION_BY_ID.get(id)?.animations[0];
      if (animation) {
        for (const frame of animation.frames.filter((_,index) => index % 2 === 0)) needed.add(frame);
      }
    }
  }
  return EXPANSION_ASSETS.filter(asset => asset.level === level && needed.has(asset.id));
}

export function actorsForSector(level: number, progress: number): ExpansionAsset[] {
  const plan = data.levels[level];
  if (!plan) return [];
  const current = sectorAt(level,progress);
  const groups = plan.sectors.find(sector => sector.id === current)?.art.actors ?? [];
  const choices = groups.length ? groups : plan.sectors.flatMap(sector => sector.art.actors ?? []);
  return choices.map(id => EXPANSION_BY_ID.get(id)!).filter(Boolean);
}

export type Mood = 'exploration' | 'combat' | 'catastrophe';
export function ambientMood(fighting: boolean, boss: { phase: number; defeated: boolean } | null | undefined, divineMs: number): Mood {
  if (divineMs > 0 || (boss && !boss.defeated && boss.phase >= 2)) return 'catastrophe';
  return fighting ? 'combat' : 'exploration';
}
