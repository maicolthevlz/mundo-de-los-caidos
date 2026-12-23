import { AssetsMeta } from './kibaFrames';
import { ENEMY_DEFS, EnemyId } from './enemyDefs';
import { configureBossArt } from './bossArt';
import { ENEMY_ARCHETYPE } from '../ai/archetypes';
import { registerTacticalSet, tacticalKitOptions } from '../ai/tacticalKits';
import { ENEMY_PROFILES } from '../core/EnemyProductionFx';

export interface RosterManifest extends AssetsMeta {
  characters: Record<string, {
    animations: Record<string, { frames: string[] }>;
    specialKind: 'pounce' | 'ranged_attack' | 'heavy_attack' | 'special_attack';
    gameplayHeight?:number;
  }>;
}

/** Only the four reviewed Level 1 classes change. Derived Level 2/3 data keep their own contracts. */
export function configureEnemyArt(meta: RosterManifest): void {
  for (const [id, art] of Object.entries(meta.characters)) {
    const d = ENEMY_DEFS[id as EnemyId];
    if(d&&art.gameplayHeight)d.bodyHeight=art.gameplayHeight;
    if (id.startsWith('hercules')||['zeus','thor','herald'].includes(id)) continue;
    if (!d) continue;
    const a = art.animations;
    if(id==='demon'){
      d.visual={knockdown:a.death.frames,special:[],specialKind:'special_attack',preserveMotion:true};
      continue;
    }
    const f = a.attack.frames;
    d.walk = { ...d.walk, frames: a.walk.frames };
    d.idle = a.walk.frames[0];
    d.hit = { frames: a.hit?.frames??[a.attack.frames[0],a.attack.frames[1],a.attack.frames[0]] };
    const start = d.attack.startup, end = start + d.attack.active;
    const poses: [number, string][] = [[0,f[0]], [Math.max(1,start-8),f[1]], [start,f[2]], [end,f[3]], [end+5,f[3]]];
    if(f.length===6)poses.splice(0,poses.length,[0,f[0]],[Math.max(1,start-8),f[1]],[start-3,f[2]],[start,f[3]],[end,f[4]],[end+6,f[5]]);
    if (d.rehit) poses.push([start+d.rehit-6,f[1]], [start+d.rehit,f[2]], [start+d.rehit+d.attack.active,f[3]]);
    d.attack = { ...d.attack, poses: poses.sort((a,b)=>a[0]-b[0]) };
    d.visual = a.death ? { knockdown: a.death.frames, special: a.special?.frames??[], specialKind: art.specialKind,impactFrame:f[f.length===6?3:2],guardPose:a.walk.frames[1] } : undefined;
    delete d.tint; delete d.bodyScale; delete d.crouch;
  }
  configureBossArt(meta);
}

/**
 * Los nórdicos de escudo y los sabuesos del roster original: el pack campaign_enemies reescribe
 * 'raider' y 'hound' con otro arte. Antes de que lo haga, se copia su configuración (arte, tiempos,
 * arquetipo, kit táctico y FX) a ids propios para que ambos convivan en el Nivel 2.
 */
export function restoreNordicLegacy(): void {
  const pairs: [EnemyId, EnemyId][] = [['raider', 'nordRaider'], ['hound', 'nordHound']];
  for (const [from, to] of pairs) {
    const src = ENEMY_DEFS[from], name = ENEMY_DEFS[to].name;
    ENEMY_DEFS[to] = { ...src, id: to, name };
    const arch = ENEMY_ARCHETYPE[from]; if (arch) ENEMY_ARCHETYPE[to] = arch;
    const kits = tacticalKitOptions(from); if (kits.length) registerTacticalSet(to, kits);
    if (ENEMY_PROFILES[from]) ENEMY_PROFILES[to] = { ...ENEMY_PROFILES[from] };
  }
}
