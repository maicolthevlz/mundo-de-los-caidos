import type { Fighter } from '../../core/Fighter';
export type SurfaceMaterial = 'stone'|'metal'|'wood'|'water'|'dirt'|'ash'|'infernal';
export type ImpactMaterial = 'flesh'|'armor'|'stone'|'metal'|'wood'|'shield';
export type WorldEventKind = 'PLAYER_ELECTRIC_IMPACT'|'FIRE_IMPACT'|'CHAIN_IMPACT'|'HEAVY_IMPACT'|'WALL_IMPACT'|'GROUND_IMPACT'|'ULTIMATE_START'|'PROP_DESTROYED'|'ELITE_DEFEATED'|'BOSS_PHASE'|'ENEMY_ENTRY'|'ENCOUNTER_START'|'ENCOUNTER_CLEAR'|'IMPACT'|'FOOTSTEP'|'HEAVY_LANDING'|'DIVINE_LANDING'|'ELECTRIC_DISCHARGE'|'FIRE_BLAST'|'TIME_STOP'|'TIME_RESUME'|'TIME_SLOW'|'WIND_BLAST'|'TRANSFORMATION_START'|'TRANSFORMATION_COMPLETE'|'BOSS_CHARGE'|'ULTIMATE_WINDUP'|'ULTIMATE_IMPACT'|'TELEPORT_DEPART'|'TELEPORT_ARRIVE'|'PERFECT_DODGE';
export interface WorldEvent { kind:WorldEventKind;x:number;y:number;power?:number;radius?:number;source?:Fighter;target?:Fighter;material?:ImpactMaterial;id?:string;phase?:number;
 force?:import('./ImpactResponseSystem').ImpactForce;element?:import('./ImpactResponseSystem').ImpactElement;mass?:import('./ImpactResponseSystem').MassClass;priority?:import('./ImpactResponseSystem').ReactionPriority;sourceId?:string;contactHeight?:number;contact?:'BODY'|'GROUND'|'WALL';direction?:number;cameraHandled?:boolean;durationMs?:number;timeScale?:number;step?:number;
}
export interface EnvironmentParameters {windStrength:number;rainIntensity:number;ashIntensity:number;heat:number;divineEnergy:number}
export interface SurfaceZone {x0:number;x1:number;y0?:number;y1?:number;material:SurfaceMaterial}
