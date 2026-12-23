import type {EnvironmentParameters} from './types';
/** Levels 4/5 are reusable presentation profiles, not new playable stages. */
export const ENVIRONMENT_PROFILES:Record<number,EnvironmentParameters>={
 0:{windStrength:0,rainIntensity:0,ashIntensity:0,heat:0,divineEnergy:0},
 1:{windStrength:.2,rainIntensity:0,ashIntensity:.45,heat:.15,divineEnergy:0},
 2:{windStrength:.65,rainIntensity:.5,ashIntensity:0,heat:0,divineEnergy:.1},
 3:{windStrength:.4,rainIntensity:0,ashIntensity:0,heat:0,divineEnergy:.7},
 4:{windStrength:.35,rainIntensity:0,ashIntensity:.7,heat:1,divineEnergy:0},
 5:{windStrength:.1,rainIntensity:0,ashIntensity:0,heat:0,divineEnergy:.35},
};
export function environmentAt(level:number,x:number):EnvironmentParameters {
 const p=ENVIRONMENT_PROFILES[level]??ENVIRONMENT_PROFILES[0];
 if(level===1&&x>=13000&&x<16200)return {...p,heat:.65,ashIntensity:.2};
 if(level===1&&x>=9900&&x<13000)return {...p,windStrength:.08,ashIntensity:0};
 if(level===2&&x>=15800)return {...p,windStrength:.95,rainIntensity:.85};
 return p;
}
