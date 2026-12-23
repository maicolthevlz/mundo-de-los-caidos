export type PrologueLayout='wide'|'monument'|'triptych'|'relic'|'slash'|'inset'|'boots'|'portrait'|'hero'|'echo'|'chains'|'trio'|'march'|'battle'|'title'|'arrival';
export type PrologueTransition='fade'|'light'|'slide'|'iris'|'smoke'|'lightning'|'impact';
export interface PrologueActor {asset:string;x:number;height:number;pose:'step'|'breathe'|'action';}
export interface ProloguePanel {n:number;block:string;title:string;duration:number;layout:PrologueLayout;transition:PrologueTransition;caption:string;actors:PrologueActor[];props:string[];fx:string[];}
export interface PrologueFrame {key:string;file:string;w:number;h:number;px:number;py:number;}
export interface PrologueAsset {id:string;kind:'background'|'actor'|'prop'|'fx';frames:PrologueFrame[];referenceHeight:number;referenceWidth:number;}
export interface PrologueManifest {version:number;complete:boolean;assets:Record<string,PrologueAsset>;}
