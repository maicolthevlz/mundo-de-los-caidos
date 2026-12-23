export type MusicState='exploration'|'encounter'|'highIntensity'|'elite'|'boss'|'bossPhaseFinal';
export interface MusicContext {intensity:number;encounter:boolean;elite:boolean;bossId?:string;bossPhase?:number;finalPhase?:boolean;blocked?:boolean}
interface MusicOutput {music(id:string):void;setPresentationGain(value:number):void;setMusicTone?(open:number,bright?:number):void}
const GAINS:Record<MusicState,number>={exploration:.68,encounter:.83,highIntensity:.96,elite:1,boss:.94,bossPhaseFinal:1};
/** Tono por estado: apertura del filtro (0 apagada → 1 abierta) y brillo de agudos (dB). Explorar suena lejano; pelear, encima. */
const TONE:Record<MusicState,[number,number]>={exploration:[0,0],encounter:[.6,0],highIntensity:[1,2.5],elite:[1,2],boss:[1,1],bossPhaseFinal:[1,4]};
/** Hysteresis + minimum dwell; uses the existing single-track fade mixer. */
export class AdaptiveMusicSystem {
 state:MusicState='exploration';private candidate:MusicState='exploration';private candidateMs=0;private dwell=8000;private gain=1;private sentGain=1;
 constructor(private output:MusicOutput,private level:number){}
 update(c:MusicContext,dt:number):void {
  if(c.blocked)return;
  this.dwell+=dt;
  const boss=!!c.bossId;
  const desired:MusicState=boss?(c.finalPhase?'bossPhaseFinal':'boss'):c.elite?'elite':c.intensity>(this.state==='highIntensity'?.48:.7)?'highIntensity':c.encounter?'encounter':'exploration';
  if(desired!==this.candidate){this.candidate=desired;this.candidateMs=0;}else this.candidateMs+=dt;
  const urgent=boss&&this.state!=='boss'&&this.state!=='bossPhaseFinal';
  if(desired!==this.state&&(urgent||this.candidateMs>=2000&&this.dwell>=8000)){
   this.state=desired;this.dwell=0;
   const track=boss?(c.bossId==='hercules'?(c.finalPhase?'herculesDemon':'herculesBoss'):c.bossId==='zeus'?'zeusBoss':'thorBoss'):desired==='elite'?'miniboss':`lvl${this.level}`;
   this.output.music(track);
  }
  // el tono responde antes que el cambio de pista: en cuanto empieza un encuentro, la música se abre
  const tone=TONE[boss||c.elite?this.state:desired];
  if(tone[0]!==this.sentTone[0]||tone[1]!==this.sentTone[1]){this.sentTone=tone;this.output.setMusicTone?.(tone[0],tone[1]);}
  this.gain+=(GAINS[this.state]-this.gain)*(1-Math.exp(-dt/1800));
  if(Math.abs(this.gain-this.sentGain)>.005){this.sentGain=this.gain;this.output.setPresentationGain(this.gain);}
 }
 private sentTone:[number,number]=[-1,-1];
 destroy():void {this.output.setPresentationGain(1);this.output.setMusicTone?.(1,0);}
}
