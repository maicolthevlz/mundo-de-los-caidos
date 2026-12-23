import type Phaser from 'phaser';
import {LEVELS,session,flow} from '../flow/session';
import type {WorldCtx} from '../core/Fighter';
import {ENEMY_DEFS} from '../config/enemyDefs';
import {elementalLog} from '../world/living/elementalMatrix';
import {detonate,explosionStats,explosionLog,experimentalExplosions,EXPLOSION_RULES,type ExplosionId} from '../world/living/Explosions';

/** Explicit QA sessions only: preserves the selected hero and starts a fresh stage. */
export function installQaLevels(game:Phaser.Game):void {
  if(new URLSearchParams(location.search).get('qa')!=='1')return;
  const nivel=(id:number,data?:{qaSector:string}):void=>{
    const level=LEVELS.find(l=>l.id===id);
    if(!level)throw Error('Nivel inválido: usa qa.nivel(1) hasta qa.nivel(6).');
    session.mode='STAGE';session.level=id;session.checkpoint=null;session.carry=null;session.campaignSolved=[];
    session.result=null;session.campaignEnding=false;session.viaMenu=false;flow.busy=false;
    for(const scene of game.scene.getScenes(false))game.scene.stop(scene);
    const url=new URL(location.href);url.searchParams.set('level',String(id));url.searchParams.set('scene',level.scene);
    for(const key of ['boss','phase','transform','panel','pursuit','pursuit_case','sector'])url.searchParams.delete(key);
    history.replaceState(null,'',url);
    game.scene.start(level.scene,data);
    console.info('QA · Nivel '+id+' · '+level.name+' | Alt+1…6 o qa.nivel(n)');
  };
  const intro=(panel=1):void=>{
    if(!Number.isInteger(panel)||panel<1||panel>30)throw Error('Viñeta inválida: 1–30.');
    session.mode='STAGE';session.level=1;session.checkpoint=null;session.carry=null;session.campaignSolved=[];
    session.result=null;session.campaignEnding=false;session.viaMenu=false;flow.busy=false;
    for(const scene of game.scene.getScenes(false))game.scene.stop(scene);
    game.scene.start('Prologue',{panel});
    const url=new URL(location.href);url.searchParams.delete('sector');url.searchParams.set('scene','Prologue');url.searchParams.set('level','1');url.searchParams.set('panel',String(panel));history.replaceState(null,'',url);
  };
  const jefe=(id:string,phase=1,transformacion=false):void=>{
    if(id!=='hercules'||![1,2,3].includes(phase))throw Error('Apocalipsis: qa.jefe("hercules", fase 1–3).');
    session.mode='STAGE';session.level=1;session.checkpoint=null;session.carry=null;session.campaignSolved=[];session.result=null;session.campaignEnding=false;session.viaMenu=false;flow.busy=false;
    for(const scene of game.scene.getScenes(false))game.scene.stop(scene);
    const url=new URL(location.href);url.searchParams.delete('sector');url.searchParams.delete('pursuit');url.searchParams.set('scene','Level');url.searchParams.set('level','1');url.searchParams.set('boss',id);url.searchParams.set('phase',String(phase));url.searchParams.set('transform',transformacion?'1':'0');history.replaceState(null,'',url);
    game.scene.start('Level',{apocalypsePhase:phase,transformation:transformacion});
  };
  const persecucion=(tramo='inicio'):void=>{
    if(!['inicio','salto','carro','poste','derrumbe','contraataque','emboscada','critico','final'].includes(tramo))throw Error('Tramo inválido: inicio, salto, carro, poste, derrumbe, contraataque, emboscada, critico o final.');
    session.mode='STAGE';session.level=1;session.checkpoint=null;session.carry=null;session.campaignSolved=[];session.result=null;session.campaignEnding=false;session.viaMenu=false;flow.busy=false;
    for(const scene of game.scene.getScenes(false))game.scene.stop(scene);
    const url=new URL(location.href);url.searchParams.delete('sector');for(const [key,value] of Object.entries({scene:'Level',level:'1',boss:'hercules',phase:'3',pursuit:'1',pursuit_case:tramo}))url.searchParams.set(key,value);history.replaceState(null,'',url);
    game.scene.start('Level',{pursuit:true,pursuitCase:tramo});
  };
  const estadoPersecucion=():object|null=>(game.scene.getScene('Level') as unknown as {labPursuitState():object|null}).labPursuitState();
  const sector=(id:string):void=>{
    if(!['street','alley','descent','sewer','factory','exit','ruins','arena'].includes(id))throw Error('Sector inválido. Usa qa.sector("factory").');
    nivel(1,{qaSector:id});const url=new URL(location.href);url.searchParams.set('sector',id);history.replaceState(null,'',url);
  };
  const entorno=():object|null=>(game.scene.getScene('Level') as unknown as {labEnvironmentState():object|null}).labEnvironmentState();
  const inventario=():object|null=>(game.scene.getScene('Level') as unknown as {labEnvironmentInventory():object|null}).labEnvironmentInventory();
  const ciudad=():object|null=>(game.scene.getScene('Level') as unknown as {labCityState():object|null}).labCityState();
  /** Detona un perfil de explosión a `dx` px delante del jugador en la escena activa (solo QA visual). */
  const explosion=(id:ExplosionId='vehicle',dx=420):boolean=>{
    const s=game.scene.getScenes(true).find(x=>(x as unknown as {ctx?:WorldCtx}).ctx) as unknown as {ctx:WorldCtx;kiba:{x:number;y:number;facing:number}}|undefined;
    if(!s)throw Error('No hay un nivel activo.');
    return detonate(s.ctx,id,s.kiba.x+dx*s.kiba.facing,s.kiba.y);
  };
  const explosiones=():object=>({...explosionStats,reglas:{dano:EXPLOSION_RULES.damage,cadena:EXPLOSION_RULES.chain},traza:explosionLog.slice(-12)});
  /** Enciende/apaga el daño y la cadena de explosiones (experimental, solo QA). */
  const danoExplosiones=(on=true):object=>{experimentalExplosions(on);return explosiones();};
  /**
   * Operación Escala Maestra: exporta lo que el runtime usa DE VERDAD para dibujar.
   * Fotogramas (escala, pivote, pack), definiciones de enemigos (bodyScale, frames) y los
   * destructibles del nivel activo con su escala final y el alto mostrado de cada estado.
   */
  const escalas=():object=>{
    const frames=game.registry.get('frames') as Record<string,{tex:string;pivotX:number;pivotY:number;scale:number;pack:string;width?:number}>;
    const enemies=Object.values(ENEMY_DEFS).map(d=>{const v=(d as unknown as {visual?:{authoredAnimations?:Record<string,string[]>;guardPose?:string}}).visual;
      return {id:d.id,boss:!!d.boss,bodyScale:d.bodyScale??1,crouch:d.crouch??1,walk:d.walk?.frames??[],idle:d.idle,hit:d.hit?.frames??[],attack:(d.attack?.poses??[]).map(p=>p[1]),authored:v?.authoredAnimations??{},guardPose:v?.guardPose??null};});
    const s=game.scene.getScenes(true).find(x=>(x as unknown as {ctx?:WorldCtx}).ctx) as unknown as {sys:{settings:{key:string}};fighters:{family?:string;x:number;y:number;img?:Phaser.GameObjects.Image;def?:{scale:number};meta?:Record<string,{textureKey?:string;pixelScale?:number;t?:number;w:number;h:number;px?:number;py?:number}>}[]}|undefined;
    const props=(s?.fighters??[]).filter(f=>f.family&&f.img).map(f=>{
      const st=['intact','damage1','damage2','critical','destroyed'].map(k=>{const m=f.meta?.[`prop_${f.family}_${k}`];return m?{state:k,tex:m.textureKey??`env_prop_${f.family}_${k}`,w:m.w,h:m.h,px:m.px??0,py:m.py??0,pixelScale:m.pixelScale??null,applied:(f as unknown as {baseScale?:number}).baseScale??null,t:m.t??1}:null;});
      return {family:f.family,x:Math.round(f.x),y:Math.round(f.y),scaleX:Math.abs(f.img!.scaleX),scaleY:f.img!.scaleY,defScale:f.def?.scale??null,states:st};});
    const src:Record<string,string>={};
    for(const k of game.textures.getTextureKeys()){const im=game.textures.get(k).getSourceImage() as HTMLImageElement|undefined;if(im&&'src' in im&&im.src&&!im.src.startsWith('data:'))src[k]=new URL(im.src).pathname;}
    return {scene:s?.sys.settings.key??null,frames,enemies,props,src};
  };
  /** Operación Campaña Legendaria: estado de plataformas, fosos, mecanismos y acertijos del nivel activo. */
  const campana=():object|null=>{const sc=game.scene.getScenes(true).find(x=>(x as unknown as {campaign?:unknown}).campaign!==undefined) as unknown as {campaign:{state():object}|null}|undefined;return sc?.campaign?.state()??null;};
    const lava=():void=>{
    if(!game.scene.isActive('Level4'))throw Error('Abre el nivel 4 con qa.nivel(4).');
    (game.scene.getScene('Level4') as unknown as {qaLava():void}).qaLava();
  };
  const vuelo=():void=>{
    if(!game.scene.isActive('Level3'))throw Error('Abre el nivel 3 con qa.nivel(3).');
    (game.scene.getScene('Level3') as unknown as {qaFlight():void}).qaFlight();
  };
  const coloso=():void=>{
    if(!game.scene.isActive('Level4'))throw Error('Abre el nivel 4 con qa.nivel(4).');
    (game.scene.getScene('Level4') as unknown as {qaColossus():void}).qaColossus();
  };
  Object.assign(window,{qa:{campana,nivel,intro,jefe,persecucion,estadoPersecucion,sector,entorno,inventario,ciudad,lava,vuelo,coloso,explosion,explosiones,danoExplosiones,reacciones:()=>elementalLog.slice(-20),escalas}});
  window.addEventListener('keydown',e=>{
    if(e.repeat||!e.altKey||e.ctrlKey||e.metaKey||!/^Digit[1-6]$/.test(e.code))return;
    e.preventDefault();e.stopImmediatePropagation();nivel(Number(e.code.slice(-1)));
  },{capture:true});
  session.mode='STAGE';
  console.info('QA: Alt+1…6 para cambiar de nivel. Consola: qa.nivel(5).');
}
