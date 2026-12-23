import plan from '../../assets_src/prologue/plan.json';
import type {ProloguePanel} from './types';
import {CompositionClock} from './CompositionClock';
export const PROLOGUE_PANELS:readonly ProloguePanel[]=plan.panels as ProloguePanel[];
export const PROLOGUE_DURATION=PROLOGUE_PANELS.reduce((n,p)=>n+p.duration,0);
export const PROLOGUE_TRANSITION_MS=760;
export const ease=(n:number)=>{const u=Math.max(0,Math.min(1,n));return u*u*(3-2*u);};
export function panelAssetIds(panel:ProloguePanel):string[]{
 return [...new Set(['bg'+String(panel.n).padStart(2,'0'),'fx_smoke','fx_flare',...panel.actors.map(a=>a.asset),...panel.props.map(p=>p==='chain'?'fx_chain':p),...panel.fx.map(f=>'fx_'+f)])];
}
/** The clock is renderer-independent and advances only after the scene's asset gate. */
export class PrologueDirector {
 private clock=new CompositionClock(PROLOGUE_PANELS);
 get index(){return this.clock.index;}
 get elapsed(){return this.clock.elapsed;}
 get paused(){return this.clock.paused;}
 set paused(value:boolean){this.clock.paused=value;}
 get finished(){return this.clock.finished;}
 get panel():ProloguePanel{return this.clock.current;}
 get progress():number{return (PROLOGUE_PANELS.slice(0,this.index).reduce((n,p)=>n+p.duration,0)+this.elapsed)/PROLOGUE_DURATION;}
 seek(panel:number):void {
  if(!Number.isInteger(panel)||panel<1||panel>PROLOGUE_PANELS.length)throw Error('Viñeta inválida: 1–30');
  this.clock.seek(panel-1);
 }
 advance(dt:number):boolean {
  return this.clock.advance(dt);
 }
 togglePause():boolean {return this.paused=!this.paused;}
}
/** A short authored gesture, then a held pose; atmosphere continues independently. */
export function microPose(time:number,pose:'step'|'breathe'|'action'='breathe'):{from:number;to:number;mix:number}{
 const starts=pose==='action'?[0,520,820,1180]:pose==='step'?[0,260,570,920]:[0,420,820,1260];
 let i=0;for(let n=1;n<4;n++)if(time>=starts[n])i=n;
 if(i===3)return {from:3,to:3,mix:0};
 const end=starts[i+1],mix=ease((time-(end-120))/120);
 return {from:i,to:i+1,mix};
}
