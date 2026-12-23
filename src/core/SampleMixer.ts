import type { HitLevel } from '../config/types';
import type { SfxKind, AmbientKind, HitFamily } from './Sfx';
import { AUDIO_CUES, AUDIO_AMBIENTS, type AudioCue } from '../config/audioCatalog';
import { isAndroidApp } from '../mobile/device';
import { VIVID_CUE_URLS } from '../vividity/art';
const vividCues: Record<string, AudioCue> = Object.fromEntries(Object.keys(VIVID_CUE_URLS).map(key =>
  [key, { files: [key], volume: .73, cooldownMs: 70 }]
));

const mobileMenuCues = ['menuMove','menuConfirm','menuBack'];
const mobileCombatCues = ['whoosh','whoosh_heavy','impact_light','impact_medium','impact_heavy',
  'impact_finisher','footstep','jump','landSoft','flashPunch','flashKick'];
const filesFor = (cues: string[]) => [...new Set(cues.flatMap(key => AUDIO_CUES[key]?.files ?? []))];

type Lane = 'action' | 'detail' | 'ui';
interface Voice { source: AudioBufferSourceNode; gain: GainNode; lane: Lane; key: string; priority: number; started: number; ends: number }
/** Repetitive electronic fixtures are intentionally silent. */
export const SILENT_CUES = new Set(['lightBuzz', 'divineHum']);
const NOTICES = /^(menu|tick$|coin$|pickup$|heal$|energyPickup$|secretFound$|checkpoint$|comboMilestone$|multiKill$|superReady$|energyEmpty$|victory$|lifeLost$|gameOver$|logoHit$|alarm$|tell$)/;
const DETAILS = /^(footstep|jump$|landSoft$|steam$|machinery$|distant|olympusWind$|templeRumble$)/;
const ENVIRONMENT = /^(steam|machinery|distant|olympusWind|templeRumble)/;
const priority = (key: string): number => key.startsWith('vv_') ? 85 : /bossIntro|zeusIntro|herculesDemon|superClimax|wolfHowl/.test(key) ? 100
  : /flashPunch|voltImpact|wolfCrush|chainFinisher|herculesSlam|thorHammer|seismicSlam/.test(key) ? 90
  : /flashKick|thunderKick/.test(key) ? 80 : key.startsWith('impact_') ? 75
  : /whoosh|Claw|jump|footstep/.test(key) ? 20 : 50;

/** One foreground effect at a time; UI and quiet details never form a crowd mix. */
/** Fundido entre el ambiente de una zona y el de la siguiente (s). */
const AMBIENT_XFADE_S = 1.1;
/** Rampa suave de un parámetro de audio (si el entorno no tiene automatización, asigna directo). */
function glide(p: AudioParam, value: number, at: number, tc: number): void {
  if (tc > 0 && typeof p.setTargetAtTime === 'function') p.setTargetAtTime(value, at, tc);
  else if (typeof p.setValueAtTime === 'function') p.setValueAtTime(value, at);
  else p.value = value;
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private _volume = .72;
  private _muted = false;
  private suspended = false;
  private ambientPaused = false;
  private ambientDuck=1;private detailDuck=1;
  setDucking(ambient:number,detail:number):void {this.ambientDuck=Math.max(.15,Math.min(1,ambient));this.detailDuck=Math.max(.15,Math.min(1,detail));if(this.bed)this.bed.gain.gain.value=this.ambientPaused?0:this.ambientDuck;}
  private destroyed = false;
  private unlock = () => this.ensure();
  private samples = new Map<string, AudioBuffer>();
  private encoded = new Map<string, Promise<ArrayBuffer | null>>();
  private decoding = new Map<string, Promise<void>>();
  private voices = new Map<AudioBufferSourceNode, Voice>();
  private variants = new Map<string, number>();
  private last = new Map<string, number>();
  private laneLast = new Map<Lane, number>();
  private ambientWanted: AmbientKind | null = null;
  private bed: {kind: AmbientKind; recorded: true; gain: GainNode; source: AudioBufferSourceNode; stop: () => void; fadeOut: () => void} | null = null;
  get debugState(){return {effects:this.voices.size,ambient:this.ambientWanted,muted:this._muted,suspended:this.suspended};}

  constructor() {
    window.addEventListener('pointerdown', this.unlock);
    window.addEventListener('keydown', this.unlock);
  }
  destroy():void {
    this.destroyed=true;this.stopVoices();this.bed?.stop();this.bed=null;
    window.removeEventListener('pointerdown',this.unlock);window.removeEventListener('keydown',this.unlock);
    void this.ctx?.close().catch(()=>{});this.samples.clear();
  }
  get volume(): number { return this._volume; }
  set volume(value: number) { this._volume = Number.isFinite(value) ? Math.max(0, Math.min(1,value)) : this._volume; this.updateVolume(); }
  get muted(): boolean { return this._muted; }
  set muted(value: boolean) { this._muted = value; if(value)this.stopVoices(); this.updateVolume(); }
  private updateVolume(): void { if(this.out)this.out.gain.value = this._muted ? 0 : .42*this._volume; }
  private files(): string[] { return [...new Set([...Object.values(AUDIO_CUES).flatMap(c=>c.files),...Object.keys(vividCues),...Object.values(AUDIO_AMBIENTS).map(c=>c.file)])]; }
  private fetchSample(file: string): Promise<ArrayBuffer | null> {
    if(!this.encoded.has(file))this.encoded.set(file,fetch(VIVID_CUE_URLS[file] ?? `${import.meta.env.BASE_URL}assets/audio/${file}`).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null));
    return this.encoded.get(file)!;
  }
  private decodeFile(file: string): Promise<void> {
    const context = this.ctx;
    if (!context || this.samples.has(file)) return Promise.resolve();
    if (!this.decoding.has(file)) this.decoding.set(file,this.fetchSample(file).then(async data => {
      if(!data||this.destroyed)return;
      const sample=await context.decodeAudioData(data.slice(0));
      if(!this.destroyed)this.samples.set(file,sample);
      if(isAndroidApp())this.encoded.delete(file);
    }).catch(()=>{}));
    return this.decoding.get(file)!;
  }
  async preload(): Promise<void> {
    if (isAndroidApp()) {
      const files = filesFor(mobileCombatCues);
      // Decode a few at a time, leaving the renderer room during the first fight.
      for (let i=0;i<files.length&&!this.destroyed;i+=3) {
        const group=files.slice(i,i+3);
        if(this.ctx)await Promise.all(group.map(file=>this.decodeFile(file)));
        else await Promise.all(group.map(file=>this.fetchSample(file)));
      }
      return;
    }
    await Promise.all(this.files().map(file=>this.fetchSample(file)));
    if(this.ctx)await this.decode();
  }
  private async decode(): Promise<void> {
    await Promise.all(this.files().map(file=>this.decodeFile(file)));
    if(!this.suspended&&this.ambientWanted&&!this.bed)this.ambient(this.ambientWanted);
  }
  loadSample(key:string,url:string):void {
    if(!this.ensure())return;
    void fetch(url).then(r=>r.ok?r.arrayBuffer():null).then(async data=>{if(data&&this.ctx)this.samples.set(key,await this.ctx.decodeAudioData(data));}).catch(()=>{});
  }
  /** El ÚNICO AudioContext del juego (lo crea al primer uso). La música lo comparte para su filtro de tono. */
  sharedContext(): AudioContext | null { return this.ensure() ? this.ctx : null; }
  private ensure(): boolean {
    if(this.suspended||this.destroyed)return false;
    if(!this.ctx){
      const AC=window.AudioContext||(window as unknown as {webkitAudioContext:typeof AudioContext}).webkitAudioContext;
      if(!AC)return false;
      this.ctx=new AC();this.out=this.ctx.createGain();this.updateVolume();
      const lowpass=this.ctx.createBiquadFilter();lowpass.type='lowpass';lowpass.frequency.value=3200;lowpass.Q.value=.5;
      const limiter=this.ctx.createDynamicsCompressor();limiter.threshold.value=-12;limiter.knee.value=8;limiter.ratio.value=12;
      limiter.attack.value=.003;limiter.release.value=.18;
      this.out.connect(lowpass).connect(limiter).connect(this.ctx.destination);
      if(isAndroidApp())for(const file of filesFor(mobileMenuCues))void this.decodeFile(file);
      else void this.decode();
    }
    if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{});
    return true;
  }
  private stop(v:Voice):void {
    if(!this.voices.delete(v.source))return;
    const t=this.ctx!.currentTime;
    v.gain.gain.cancelScheduledValues(t);v.gain.gain.setValueAtTime(Math.max(.00001,v.gain.gain.value),t);
    v.gain.gain.linearRampToValueAtTime(0,t+.008);
    try{v.source.stop(t+.01);}catch{}
  }
  stopVoices():void { for(const v of [...this.voices.values()])this.stop(v); }
  private playSample(key:string,gain=1,pitch=1,laneOverride?:Lane):void {
    if(this.muted||SILENT_CUES.has(key)||!this.ensure())return;
    const cue=AUDIO_CUES[key] ?? vividCues[key];if(!cue)return;
    const now=performance.now();
    const lane:Lane=laneOverride??(NOTICES.test(key)?'ui':DETAILS.test(key)?'detail':'action');
    const cooldown=Math.max(cue.cooldownMs??45,ENVIRONMENT.test(key)?3500:0);
    if(now-(this.last.get(key)??-1e9)<cooldown)return;
    for(const v of [...this.voices.values()])if(v.ends<=now)this.stop(v);
    const action=[...this.voices.values()].find(v=>v.lane==='action');
    if(lane==='detail'&&action)return;
    if(lane==='ui'&&action&&/tick|comboMilestone|multiKill|energyEmpty/.test(key))return;
    const old=[...this.voices.values()].find(v=>v.lane===lane),p=priority(key);
    if(old&&((now-old.started<40&&p<=old.priority)||(p<old.priority&&now-old.started<160)))return;
    const available=[...new Set(cue.files)].filter(file=>this.samples.has(file));
    const direct=this.samples.get(key);
    if(!direct&&!available.length){
      if(isAndroidApp())for(const file of cue.files)void this.decodeFile(file);
      return;
    }
    if(isAndroidApp()&&available.length<cue.files.length)for(const file of cue.files)void this.decodeFile(file);
    let index=Math.floor(Math.random()*available.length);
    if(available.length>1&&this.variants.get(key)===index)index=(index+1)%available.length;
    const buffer=direct??this.samples.get(available[index])!;
    if(old)this.stop(old);
    if(lane==='action')for(const v of [...this.voices.values()])if(v.lane==='detail')this.stop(v);
    if(this.voices.size>=2){const weakest=[...this.voices.values()].sort((a,b)=>a.priority-b.priority)[0];if(weakest.priority>p)return;this.stop(weakest);}
    const c=this.ctx!,t=c.currentTime,s=c.createBufferSource(),g=c.createGain();s.buffer=buffer;s.playbackRate.value=Math.max(.75,Math.min(1.1,pitch))*(.98+Math.random()*.04);
    const level=Math.min(.65,cue.volume)*gain*(lane==='detail'?.4*this.detailDuck:lane==='ui'?.65:1);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.004);
    const maxSeconds=key.startsWith('vv_')?1.3:lane==='detail'?.25:lane==='ui'?.65:/bossIntro|herculesDemon|wolfHowl|superClimax/.test(key)?.65:.38;
    const length=Math.min(buffer.duration??.25,maxSeconds);
    g.gain.setValueAtTime(level,t+Math.max(.006,length-.018));g.gain.linearRampToValueAtTime(0,t+length);
    const v:Voice={source:s,gain:g,lane,key,priority:p,started:now,ends:now+length*1000};
    s.connect(g).connect(this.out!);this.voices.set(s,v);this.last.set(key,now);this.laneLast.set(lane,now);this.variants.set(key,index);
    s.onended=()=>{this.voices.delete(s);s.disconnect();g.disconnect();};s.start(t);s.stop(t+length+.005);
  }
  play(kind:SfxKind):void { this.playSample(kind); }
  /** Short environmental replies always yield to an existing foreground action. */
  playDetail(kind:SfxKind,gain=.25):void {this.playSample(kind,Math.max(0,Math.min(.35,gain)),1,'detail');}
  playMass(kind:SfxKind,mass:import('../world/living/ImpactResponseSystem').MassClass):void {this.playSample(kind,1,mass==='GIANT'?.8:mass==='DIVINE'?.85:mass==='HEAVY'?.9:1);}
  swing(level:HitLevel,_family:HitFamily):void { this.playSample(level==='heavy'||level==='finisher'?'whoosh_heavy':'whoosh',.4); }
  hit(level:HitLevel,_family:HitFamily,material:import('../world/living/types').ImpactMaterial='flesh'):void { this.playSample(material==='flesh'?'impact_'+level:'impact_'+material,.8); }
  step():void { this.play(this.ambientWanted==='sewer'?'footstepWet':this.ambientWanted==='factory'?'footstepMetal':this.ambientWanted==='wind'||this.ambientWanted==='olympus'?'footstepStone':'footstep'); }
  setSuspended(value:boolean):void {
    this.suspended=value;
    if(value){this.stopVoices();void this.ctx?.suspend().catch(()=>{});}
    else {if(this.ctx?.state==='suspended')void this.ctx.resume().catch(()=>{});if(this.ambientWanted&&!this.bed)this.ambient(this.ambientWanted);}
  }
  setAmbientPaused(value:boolean):void { this.ambientPaused=value;if(this.bed)this.bed.gain.gain.value=value?0:this.ambientDuck; }
  ambient(kind:AmbientKind|null):void {
    this.ambientWanted=kind;if(this.bed?.kind===kind)return;
    // Continuidad sonora entre zonas: el ambiente anterior se funde mientras entra el nuevo
    // (antes se cortaba en seco al cruzar el umbral).
    this.bed?.fadeOut();this.bed=null;
    if(!kind||!this.ensure())return;
    const def=AUDIO_AMBIENTS[kind],buffer=def?this.samples.get(def.file):null;
    if(!buffer){
      if(def&&isAndroidApp())void this.decodeFile(def.file).then(()=>{
        if(!this.suspended&&!this.destroyed&&this.ambientWanted===kind&&!this.bed&&this.samples.has(def.file))this.ambient(kind);
      });
      return;
    }
    const c=this.ctx!,s=c.createBufferSource(),g=c.createGain(),level=c.createGain(),xf=c.createGain();
    s.buffer=buffer;s.loop=true;level.gain.value=Math.min(.12,def.volume);g.gain.value=this.ambientPaused?0:this.ambientDuck;
    const t=c.currentTime;glide(xf.gain,.0001,t,0);glide(xf.gain,1,t,AMBIENT_XFADE_S/3);
    s.connect(level).connect(g).connect(xf).connect(this.out!);s.start();
    const stop=()=>{g.gain.value=0;try{s.stop();}catch{}s.disconnect();g.disconnect();level.disconnect();xf.disconnect();};
    this.bed={kind,recorded:true,gain:g,source:s,stop,fadeOut:()=>{
      const now=c.currentTime;xf.gain.cancelScheduledValues?.(now);glide(xf.gain,Math.max(.0001,xf.gain.value),now,0);
      glide(xf.gain,0,now,AMBIENT_XFADE_S/3);setTimeout(stop,AMBIENT_XFADE_S*1000+200);
    }};
  }
}
