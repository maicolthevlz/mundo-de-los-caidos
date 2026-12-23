import type Phaser from 'phaser';
import {buildFrames,texKey,type AssetsMeta,type FrameDef} from './kibaFrames';
import {ENEMY_DEFS,type EnemyId} from './enemyDefs';
import {TACTICAL_KITS,registerTacticalSet,type TacticalKit} from '../ai/tacticalKits';
import {extendTacticalArt} from './tacticalArt';
import {ENEMY_ARCHETYPE} from '../ai/archetypes';
import type {StageDef} from '../data/stage';
import type {EnemyRole} from '../ai/roles';
import {ENEMY_PROFILES} from '../core/EnemyProductionFx';

export interface CampaignCharacter {
  name:string; level:2|3|4|5; gameplayHeight:number;
  role:'rusher'|'flanker'|'heavy'|'tank'|'support'|'ranged'|'elite';
  fx:string; animations:Record<string,{frames:string[]}>;
}
export interface CampaignManifest extends AssetsMeta {
  status:'integrated_keyframes'; characters:Record<string,CampaignCharacter>;
  parts?:AssetsMeta['frames'];
  sockets?:{frames:Record<string,Record<string,unknown>>};
}
let campaign:CampaignManifest|undefined;
const roleOf=(r:CampaignCharacter['role']):EnemyRole=>r==='rusher'?'flanker':r==='tank'?'heavy':r;

/** Art, dimensions and kits are installed together. No partial character can replace working art. */
export function configureCampaignEnemies(m:CampaignManifest):void {
  if(m.status!=='integrated_keyframes')return;
  for(const [id,c] of Object.entries(m.characters)){
    if(!ENEMY_DEFS[id as EnemyId])throw Error('Unknown campaign enemy '+id);
    for(const n of ['idle','walk','attack','special','hit','knockdown','death','getup']){
      const f=c.animations[n]?.frames;
      if(!f?.length||f.some(k=>!m.frames[k]))throw Error('Incomplete campaign animation '+id+'/'+n);
    }
  }
  campaign=m;
  const profiles:Record<string,string>={glacialJailer:'glacialRaider',runesmith:'oracle',sphinx:'guardian',talos:'infernal',ceraunophore:'oracle',kitsune:'hellknight',tengu:'shadow',fallenBodhisattva:'ascended',lotusWraith:'voidHerald',karmaWeaver:'voidHerald',echo:'ascended',voidGuardian:'guardian'};
  for(const [id,base] of Object.entries(profiles))if(m.characters[id]&&ENEMY_PROFILES[base])ENEMY_PROFILES[id]={...ENEMY_PROFILES[base]};
  if(m.characters.karmaWeaver&&ENEMY_PROFILES.karmaWeaver)ENEMY_PROFILES.karmaWeaver.zone='bestiario_campo_temporal';
  if(m.characters.priest&&ENEMY_PROFILES.priest)ENEMY_PROFILES.priest={...ENEMY_PROFILES.priest,normal:'prod_enemy_celestial_blessing',projectile:'prod_enemy_celestial_blessing'};
  // Existing tactical effects remain shared; only these enemy-specific poses change.
  extendTacticalArt({...m,status:'reviewed_and_integrated',effects:{}});
  for(const [id0,c] of Object.entries(m.characters)){
    const id=id0 as EnemyId,d=ENEMY_DEFS[id],a=c.animations;
    const role=roleOf(c.role),heavy=c.role==='heavy'||c.role==='tank';
    const width=id==='hound'?204:id==='sphinx'?250:id==='lancer'?260:heavy?164:112;
    d.name=c.name;d.tier=c.level;d.bodyHeight=c.gameplayHeight;d.role=c.role;
    d.boss=false;d.shadowW=Math.round(width*1.35);
    d.hurtbox={x:-width/2,w:width,y:6,h:Math.round(c.gameplayHeight*.91)};
    delete d.tint;delete d.bodyScale;delete d.crouch;
    d.idle=a.idle.frames[0];d.walk={frames:a.walk.frames,stride:heavy?32:28};d.hit={frames:a.hit.frames};
    const start=Math.max(d.attack.startup,heavy?30:18),active=d.attack.active;
    d.attack={...d.attack,startup:start,total:Math.max(d.attack.total,start+active+24),poses:[[0,a.attack.frames[0]],[Math.max(1,start-8),a.attack.frames[1]],[start,a.attack.frames[2]],[start+active,a.attack.frames[3]]],hitbox:{...d.attack.hitbox,h:Math.min(d.attack.hitbox.h,c.gameplayHeight*.8)}};
    if(d.rehit)d.attack.poses.push([start+d.rehit,a.attack.frames[2]],[start+d.rehit+active,a.attack.frames[3]]);
    d.attack.poses.sort((x,y)=>x[0]-y[0]);
    d.visual={campaignKeyframes:true,authoredNormal:true,knockdown:a.knockdown.frames,backward:a.knockdown.frames,getup:a.getup.frames,special:a.special.frames,specialKind:role==='ranged'||role==='support'?'ranged_attack':'special_attack',authoredAnimations:Object.fromEntries(Object.entries(a).map(([n,v])=>[n,v.frames])),impactFrame:a.attack.frames[2],guardPose:d.idle};
    if(id==='sentinel')d.visual.guardPose=a.special.frames[0];
    d.tactics={...d.tactics,role,preferredDistance:role==='support'?590:role==='ranged'?530:heavy?285:300,reactionTime:heavy?500:role==='flanker'?300:400};
    const archetype=heavy?'heavy':role==='flanker'?'rusher':role==='support'?'support':role==='ranged'?'caster':'brawler';
    ENEMY_ARCHETYPE[id]=archetype;
    // Different tools, rather than recolors or damage multipliers of the same melee soldier.
    if(role==='ranged'||role==='support'){
      d.style='ranged';d.ranged={range:[330,850],windup:38,speed:c.fx==='electric'?460:350,damage:role==='support'?5:8,recover:32,keep:330};
      d.proj={tint:c.fx==='fire'?0xff6744:c.fx==='electric'?0x78cfff:c.fx==='ward'?0xf5d786:0xbf91ec,size:1,label:c.name,effect:c.fx,statuses:c.fx==='electric'?['electrified']:c.fx==='curse'?['cursed']:[]};
    }
    if(c.role==='tank')d.guard={chance:.74,frames:44,breakAt:4,counter:true,mul:.25};
    if(id==='voidGuardian')d.guard={...d.guard!,reflectProjectiles:true};
    if(id==='fragment'){d.guard={chance:.28,frames:28,breakAt:2,mul:.45};d.dash={range:[240,470],windup:34,speed:590,dur:14,damage:7,kbX:260,recover:38,hitbox:{x:20,w:200,y:50,h:190},p:.3};}
    if(id==='damned'){d.hp=110;d.speedX=155;d.armor=true;d.slam={range:255,windup:44,radius:200,damage:11,recover:40,p:.28};}
    if(id==='lancer'){d.speedX=255;d.dash={range:[240,520],windup:36,speed:680,dur:16,damage:9,kbX:360,recover:40,hitbox:{x:20,w:260,y:40,h:220},p:.3};}
    if(id==='echo'){d.support={every:400,dur:260,mul:1.15,range:620};d.blink=undefined;}
    if(id==='runesmith')d.support={every:420,dur:280,mul:1.2,range:650};
    if(id==='glacialJailer'){d.speedX=120;d.hp=180;d.slam=undefined;d.kbMul=.3;d.armor=true;}
    if(id==='sphinx'){d.hp=150;d.speedX=205;d.pounce={range:[240,520],windup:38,vx:600,vz:600,recover:42,damage:11,kbX:380,hitbox:{x:10,w:260,y:30,h:200}};}
    if(id==='talos'){d.hp=220;d.speedX=100;d.guard=undefined;d.slam={range:280,windup:48,radius:230,damage:14,recover:46,p:.45};}
    if(id==='fallenBodhisattva'){d.hp=300;d.speedX=140;d.slam={range:300,windup:52,radius:240,damage:13,recover:48,p:.4};}
    if(id==='kitsune'){d.hp=65;d.speedX=285;d.blink={cooldown:420,dist:260};}
    if(id==='tengu'||id==='lotusWraith'){d.hp=id==='tengu'?78:68;d.swoop={hover:110,windup:40,speed:650,damage:9,kbX:330,recover:40,reach:220};}
    const kind:TacticalKit['kind']=id==='voidHerald'?'summon':id==='runesmith'||id==='echo'||id==='priest'||id==='crimsonWarlock'?'buff':id==='glacialJailer'||c.role==='tank'?'breaker':id==='sphinx'?'leap':heavy||id==='fallenBodhisattva'?'slam':role==='ranged'||role==='support'?'hex':d.swoop||d.pounce?'leap':'rush';
    const kit:TacticalKit={role:id==='voidHerald'?'summoner':archetype,kind,animation:'special',fx:c.fx,range:kind==='buff'||kind==='hex'||kind==='summon'?[300,850]:[150,430],windup:kind==='slam'||kind==='summon'?50:kind==='breaker'?40:kind==='rush'?30:40,active:kind==='rush'||kind==='leap'?14:kind==='hex'||kind==='buff'||kind==='summon'?1:5,recovery:heavy?44:34,cooldown:kind==='summon'?520:380,damage:kind==='buff'||kind==='summon'?0:heavy?13:kind==='hex'?6:8,statuses:id==='glacialJailer'?['bound','slowed']:id==='karmaWeaver'?['timeMarked']:c.fx==='frost'?['slowed']:c.fx==='electric'?['electrified']:c.fx==='curse'?['cursed']:[],reach:id==='glacialJailer'?280:230};
    if(id==='chainwarden')Object.assign(kit,{kind:'tether',range:[210,440],reach:390,windup:42,active:4,damage:5,cooldown:480,statuses:[]});
    if(id==='karmaWeaver')Object.assign(kit,{kind:'temporal',range:[300,850],active:1,damage:0,cooldown:520});
    // Replace legacy kit choices too: their old attack2/hex art belongs to a different design.
    TACTICAL_KITS[id]=kit;registerTacticalSet(id,[kit]);
  }
}

export function campaignFrames():Record<string,FrameDef>{return campaign?buildFrames(campaign):{};}
export function campaignSockets():Record<string,Record<string,unknown>>{return campaign?.sockets?.frames??{};}
export function campaignEnemyIds(def:Pick<StageDef,'encounters'>):string[]{
  const ids=new Set(def.encounters.flatMap(e=>e.waves.flatMap(w=>w.spawns.map(s=>s.kind))));
  if(ids.has('voidHerald'))ids.add('fragment');
  return [...ids].filter(id=>campaign?.characters[id]);
}
export function campaignImages(ids:Iterable<string>):[string,AssetsMeta['frames'][string]][]{
  const wanted=new Set(ids);
  return campaign?Object.entries({...campaign.frames,...campaign.parts}).filter(([,f])=>wanted.has(f.pack.replace(/^campaign_/,''))):[];
}
export function loadCampaignImages(scene:Phaser.Scene,ids:Iterable<string>):void {
  for(const [id,f] of campaignImages(ids))if(!scene.textures.exists(texKey(id)))scene.load.image(texKey(id),new URL(import.meta.env.BASE_URL+'assets/game/'+f.file,document.baseURI).href);
}
export function campaignImagesReady(scene:Phaser.Scene,ids:Iterable<string>):boolean{return campaignImages(ids).every(([id])=>scene.textures.exists(texKey(id)));}
