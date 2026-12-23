const ready=new Set<string>();
export const productionPlayableReady=(id:string)=>ready.has(id);
export const markProductionPlayableReady=(id:string)=>ready.add(id);
