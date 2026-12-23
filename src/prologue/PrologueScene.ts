import Phaser from 'phaser';
import manifestData from './assets.json';
import type {PrologueManifest,ProloguePanel} from './types';
import {PrologueDirector,PROLOGUE_PANELS,PROLOGUE_TRANSITION_MS,panelAssetIds,ease} from './PrologueDirector';
import {PrologueAssetCache} from './PrologueAssetCache';
import {prologueTexturePort} from './PrologueTexturePort';
import {PrologueStage,type PrologueView} from './PrologueStage';
import {audio} from '../core/audioHooks';
import type {SfxKind} from '../core/Sfx';
import {flow,session} from '../flow/session';
import {registerSceneBack} from '../mobile/backNav';
import {MOBILE_LEVEL1_WARMUP} from '../mobile/combatAssets';

const manifest=manifestData as PrologueManifest;
/** Official 30-panel opening: authored PNG layers, a bounded texture window and a reversible clock. */
export class PrologueScene extends Phaser.Scene {
 private director!:PrologueDirector;private assetWindow!:PrologueAssetCache;private stage!:PrologueStage;
 private current?:PrologueView;private outgoing?:PrologueView;private transition=0;private born=0;
 private finishing=false;private exitTime=0;private handedOff=false;private waiting=0;
 private shade!:Phaser.GameObjects.Rectangle;private loading!:Phaser.GameObjects.Text;private retry!:Phaser.GameObjects.Text;
 private pauseLabel!:Phaser.GameObjects.Text;private indexLabel!:Phaser.GameObjects.Text;
 private flash!:Phaser.GameObjects.Rectangle;private wipe!:Phaser.GameObjects.Image;private fired=new Set<string>();
 private qaApi?:object;
 private warmupStarted=false;
 constructor(){super('Prologue');}
 create(data?:{panel?:number}):void {
  flow.busy=false;session.level=1;session.checkpoint=null;session.carry=null;
  this.director=new PrologueDirector();this.stage=new PrologueStage(this,manifest);
  this.assetWindow=new PrologueAssetCache(prologueTexturePort(this,manifest));
  this.warmupStarted=false;
  this.current=undefined;this.outgoing=undefined;this.transition=0;this.finishing=false;this.exitTime=0;this.handedOff=false;this.waiting=0;this.fired=new Set();this.born=this.time.now;
  const q=new URLSearchParams(location.search),qa=q.get('qa')==='1';
  const panel=data?.panel??(qa?Number(q.get('panel')??1):1);
  if(Number.isInteger(panel)&&panel>=1&&panel<=30)this.director.seek(panel);
  this.cameras.main.setBackgroundColor(0x03050a);
  this.add.rectangle(0,0,1920,68,0x03050a).setOrigin(0).setDepth(1000);
  this.add.rectangle(0,998,1920,82,0x03050a).setOrigin(0).setDepth(1000);
  this.flash=this.add.rectangle(0,0,1920,1080,0xd7eaff,0).setOrigin(0).setDepth(700);
  // This texture is assigned only after the shared smoke PNG is ready.
  this.wipe=this.add.image(-2000,540,'__WHITE').setVisible(false).setDepth(800);
  this.shade=this.add.rectangle(0,0,1920,1080,0x03050a,1).setOrigin(0).setDepth(900);
  this.loading=this.add.text(960,480,'CARGANDO PRÓLOGO…',{fontFamily:'Arial, sans-serif',fontSize:'34px',color:'#d6d5d1',align:'center'}).setOrigin(.5).setDepth(1100);
  this.retry=this.add.text(960,570,'REINTENTAR',{fontFamily:'Arial, sans-serif',fontSize:'30px',color:'#f2d19a',backgroundColor:'#222630',padding:{x:30,y:18}}).setOrigin(.5).setDepth(1100).setInteractive({useHandCursor:true}).setVisible(false).on('pointerdown',()=>this.assetWindow.retry());
  this.pauseLabel=this.button(1370,'PAUSA',()=>this.togglePause());
  this.button(1655,'SALTAR',()=>this.finish());
  this.indexLabel=this.add.text(46,1039,'',{fontFamily:'Arial, sans-serif',fontSize:'22px',color:'#b6b3b0'}).setOrigin(0,.5).setDepth(1100);
  if(!qa)this.indexLabel.setText('ESPACIO: PAUSA   ·   → AVANZAR');
  const keyboard=this.input.keyboard;
  keyboard?.on('keydown-SPACE',(e:KeyboardEvent)=>{if(!e.repeat){e.preventDefault();this.togglePause();}});
  keyboard?.on('keydown-RIGHT',()=>this.jump(Math.min(30,this.director.panel.n+1)));
  keyboard?.on('keydown-LEFT',()=>this.jump(Math.max(1,this.director.panel.n-1)));
  keyboard?.on('keydown-ENTER',()=>{if(this.director.panel.n===30)this.finish();else this.jump(this.director.panel.n+1);});
  keyboard?.on('keydown-ESC',()=>this.finish());keyboard?.on('keydown-R',()=>this.assetWindow.retry());
  registerSceneBack(this,()=>{this.finish();return true;});
  audio.setPaused(false);audio.music('story');audio.ambient('void');
  if(qa){
   const api=this.qaApi={panel:(n:number)=>this.jump(n),pause:()=>{this.director.paused=true;audio.setPaused(true);},play:()=>{this.director.paused=false;audio.setPaused(false);},finish:()=>this.finish(),snapshot:()=>this.debugSnapshot};
   Object.assign(window,{__prologueQa:api});
  }
  this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
   // The display list is already torn down here: touching this.wipe (setTexture) threw and
   // aborted the scene queue, so 'Level' never started (black screen after SALTAR).
   if(this.current)this.stage.destroy(this.current);if(this.outgoing)this.stage.destroy(this.outgoing);
   this.current=this.outgoing=undefined;this.assetWindow.destroy();audio.setPaused(false);audio.ambient(null);
   const target=window as Window&{__prologueQa?:object};if(target.__prologueQa===this.qaApi)delete target.__prologueQa;
  });
 }
 private button(x:number,label:string,fn:()=>void):Phaser.GameObjects.Text {
  const box=this.add.rectangle(x,1039,250,72,0x171c26,.95).setStrokeStyle(1,0x8a7f6c,.55).setDepth(1100).setInteractive({useHandCursor:true});box.on('pointerdown',fn);
  return this.add.text(x,1039,label,{fontFamily:'Arial, sans-serif',fontSize:'27px',color:'#ebe5d8'}).setOrigin(.5).setDepth(1101);
 }
 private keys(panel:ProloguePanel):string[]{return panelAssetIds(panel).flatMap(id=>manifest.assets[id]?.frames.map(f=>f.key)??[]);}
 private required():string[]{
  const panels=[this.director.panel,PROLOGUE_PANELS[this.director.index+1],this.current?.panel,this.outgoing?.panel].filter(Boolean) as ProloguePanel[];
  return [...new Set(panels.flatMap(p=>this.keys(p)))];
 }
 private completePanel(panel:ProloguePanel):boolean{return panelAssetIds(panel).every(id=>!!manifest.assets[id])&&this.assetWindow.ready(this.keys(panel));}
 private jump(n:number):void {if(this.finishing)return;this.director.seek(n);this.waiting=0;}
 private togglePause():void {if(this.finishing)return;audio.setPaused(this.director.togglePause());this.pauseLabel.setText(this.director.paused?'REANUDAR':'PAUSA');}
 private finish():void {
  if(this.finishing||this.time.now-this.born<350)return;
  this.finishing=true;this.exitTime=0;audio.setPaused(false);this.loading.setVisible(false);this.retry.setVisible(false);
 }
 private installPanel():void {
  if(this.outgoing)this.stage.destroy(this.outgoing);
  this.outgoing=this.current;this.current=this.stage.create(this.director.panel);this.transition=this.director.paused?PROLOGUE_TRANSITION_MS:0;this.fired.clear();
  const n=this.director.panel.n;audio.ambient(n<8?'void':n<22?'wind':'hell');
 }
 private sounds():void {
  const n=this.director.panel.n,t=this.director.elapsed;
  const events:[number,SfxKind][]=[];
  if(n===2||n===5||n===6)events.push([700,'divineHum']);
  if(n===9||n===13)events.push([500,'distantThunder']);
  if(n===10||n===12)events.push([650,'explode']);
  if(n===15||n===16)events.push([650,'electricCharge']);if(n===17)events.push([1000,'wolfGrowl']);
  if(n===18||n===20)events.push([500,'chainRattle']);if(n===21)events.push([830,'chainCast']);
  if(n===22||n===25)events.push([800,'voidChime']);if(n===24)events.push([600,'distantFire']);
  if(n===28)events.push([900,'bossIntro']);if(n===29)events.push([850,'logoHit']);
  for(const [at,sound] of events){const id=at+':'+sound;if(t>=at&&!this.fired.has(id)){this.fired.add(id);audio.play(sound);}}
 }
 private transitionFx():void {
  const p=this.director.panel,e=Math.min(1,this.transition/PROLOGUE_TRANSITION_MS),bump=Math.sin(e*Math.PI);
  this.flash.setAlpha(['light','lightning','impact','iris'].includes(p.transition)?bump*(p.transition==='lightning'?.26:.15):0);
  const smoke=manifest.assets.fx_smoke;
  if(p.transition==='smoke'&&e<1&&smoke&&this.assetWindow.ready(smoke.frames.map(f=>f.key))){
   const f=smoke.frames[Math.min(3,Math.floor(e*4))];
   this.wipe.setTexture(f.key).setOrigin(.5).setDisplaySize(2300,1500).setPosition(-1350+e*4600,570).setAlpha(bump*.95).setVisible(true);
  }else this.wipe.setVisible(false);
 }
 update(_time:number,rawDt:number):void {
  const dt=Math.max(0,Math.min(rawDt,120));
  if(this.finishing){
   this.exitTime+=dt;this.shade.setAlpha(ease(this.exitTime/440));
   if(this.exitTime>=450&&!this.handedOff){
    if(this.warmupStarted&&this.load.isLoading()){
     const done=this.load.totalComplete+this.load.totalFailed;
     this.loading.setText('PREPARANDO CALLE DE CENIZA · '+Math.floor(100*done/Math.max(1,this.load.totalToLoad))+'%').setVisible(true);
     return;
    }
    this.handedOff=true;this.scene.start('Level',{fromPrologue:true});
   }return;
  }
  this.assetWindow.ensure(this.required());
  const currentReady=manifest.complete&&this.completePanel(this.director.panel);
  const next=PROLOGUE_PANELS[this.director.index+1];
  const blockedNext=!this.director.paused&&next&&this.director.elapsed+dt>=this.director.panel.duration&&!this.completePanel(next);
  const blocked=!currentReady||!!blockedNext;
  const lostCurrent=this.current?.panel.n===this.director.panel.n&&!currentReady;
  if(this.current)this.current.root.setVisible(!lostCurrent);
  if(blocked)this.wipe.setVisible(false);
  if(blocked)this.waiting+=dt;else this.waiting=0;
  const failed=this.assetWindow.failed(this.required())||!manifest.complete;
  this.loading.setVisible(blocked&&(!this.current||lostCurrent||this.waiting>600));
  this.loading.setText(failed?'NO SE PUDO CARGAR EL PRÓLOGO':'CARGANDO PRÓLOGO…');this.retry.setVisible(blocked&&failed);
  this.shade.setAlpha(!this.current||lostCurrent?1:blocked&&failed?.78:0);
  if(!currentReady)return;
  if(this.current?.panel.n!==this.director.panel.n)this.installPanel();
  if(!this.warmupStarted&&this.director.elapsed>1000&&this.registry.has(MOBILE_LEVEL1_WARMUP)
    &&new URLSearchParams(location.search).get('qa')!=='1'){
   this.warmupStarted=true;
   this.registry.get(MOBILE_LEVEL1_WARMUP)(this);
   if(this.load.list.size)this.load.start();
  }
  if(!blocked&&this.director.advance(dt))this.installPanel();
  if(this.director.finished){this.finish();return;}
  if(!this.director.paused&&!blocked)this.transition+=dt;
  const fade=this.transition/PROLOGUE_TRANSITION_MS;
  if(this.outgoing){this.stage.render(this.outgoing,this.outgoing.time,fade,true);if(fade>=1){this.stage.destroy(this.outgoing);this.outgoing=undefined;}}
  if(this.current)this.stage.render(this.current,this.director.elapsed,fade);
  this.transitionFx();this.sounds();
  this.pauseLabel.setText(this.director.paused?'REANUDAR':'PAUSA');
  if(new URLSearchParams(location.search).get('qa')==='1')this.indexLabel.setText(this.director.panel.n+' / 30 · '+this.director.panel.block+' · ← → viñetas · ESPACIO pausa');
 }
 get debugSnapshot(){return {panel:this.director.panel.n,title:this.director.panel.title,elapsed:this.director.elapsed,paused:this.director.paused,finished:this.director.finished,finishing:this.finishing,assets:this.assetWindow.debug,layers:this.current?.layers.length??0,format:'layered-png-motion-comic'};}
}
