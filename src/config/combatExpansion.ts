import type { AssetsMeta } from './kibaFrames';
import { ENEMY_DEFS, EnemyDef, EnemyId } from './enemyDefs';
import { WEREWOLF, WOLF_ATTACKS } from './forms';
import { WOLF_KO, KIBA_CONFIG } from './characters';
import { registerBossExtraArt } from './bossArt';

export interface ExpansionArt { animations: Record<string,{frames:string[]}>; variantOf?: string }
export interface ExpansionManifest extends AssetsMeta { characters: Record<string,ExpansionArt> }
export const COMBAT_ART: { kibaBack: string[]; wolf?: ExpansionArt } = { kibaBack: [] };
const variants: Partial<Record<EnemyId,EnemyDef>> = {};
let variantSequence = 0;

/** Mixed outfits in actual waves, with the same base stats. */
export function enemyVariant(base: EnemyDef): EnemyDef {
  const variant=variants[base.id];
  return variant && ++variantSequence % 3 === 0 ? variant : base;
}

export function configureCombatExpansion(meta: ExpansionManifest): void {
  for (const [id,c] of Object.entries(meta.characters)) {
    const a=c.animations;
    if(id==='wolf') {
      COMBAT_ART.wolf=c;WEREWOLF.walkFrames=a.walk.frames;
      WEREWOLF.jump=[a.smash.frames[0],a.claw.frames[2],a.claw.frames[2],a.claw.frames[0],a.claw.frames[0],a.smash.frames[0]];
      WEREWOLF.canSpecial=true;
      if(KIBA_CONFIG.cinematics)delete KIBA_CONFIG.cinematics.TRANSFORM_WOLF;
      const claw=a.claw.frames,smash=a.smash.frames;
      for(const [key,poses,impact] of [['ATTACK_1',claw,1],['ATTACK_2',claw,2],['ATTACK_3',smash,2]] as const){
        const d=WOLF_ATTACKS[key];d.animation=poses[impact];
        d.anim=[[poses[0],0],...(key==='ATTACK_3'?[[poses[1],Math.max(1,d.startup-4)] as [string,number]]:[]),[poses[impact],d.startup],[poses[3],d.startup+d.active]];
      }
      const hit=a.hit.frames;
      Object.assign(WOLF_KO,{light:hit[0],heavy:hit[1]??hit[0],stagger:hit[1]??hit[0],launch:hit[hit.length-1],fall:hit[hit.length-1],impact:hit[hit.length-1],settle:hit[hit.length-1],lying:hit[hit.length-1],rise:smash[0],kneel:smash[0]});
      WOLF_KO.hitSeq=hit.map((id,i)=>[id,i*3]);
      continue;
    }
    if(id==='kiba'){COMBAT_ART.kibaBack=a.backfall?.frames??[];continue;}
    if(id==='hercules'||id==='zeus'){registerBossExtraArt(id,a);continue;}
    if(c.variantOf){
      const base=ENEMY_DEFS[c.variantOf as EnemyId],f=a.attack.frames,start=base.attack.startup,end=start+base.attack.active;
      const impact=id==='demon_iron'?f[3]:f[2];
      const d:EnemyDef={...base,name:base.name+(id==='demon_iron'?' · Acorazado':' · Sudario'),walk:{...base.walk,frames:a.walk.frames},idle:a.walk.frames[0],hit:{frames:a.hit.frames},attack:{...base.attack,poses:[[0,f[0]],[Math.max(1,start-8),f[1]],[start-3,f[2]],[start,impact],[end,f[3]],[end+5,f[3]]]},visual:{knockdown:a.death.frames,special:a.special.frames,specialKind:'special_attack',impactFrame:impact}};
      d.dash={range:[250,470],windup:18,speed:620,dur:12,damage:base.attack.damage,kbX:320,recover:28,hitbox:{x:20,w:190,y:55,h:180},p:.3};
      d.visual!.getup=a.getup?.frames;
      delete d.tint;delete d.bodyScale;delete d.crouch;
      variants[base.id]=d;continue;
    }
    const d=ENEMY_DEFS[id as EnemyId];
    if(d?.visual&&a.backfall)d.visual.backward=a.backfall.frames;
  }
}
