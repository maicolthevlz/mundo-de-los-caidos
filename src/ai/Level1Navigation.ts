export interface NavPoint {x:number;y:number}
export interface NavBounds {minX:number;maxX:number;minY:number;maxY:number}
export type NavRecovery='RECALCULATE'|'ALTERNATE'|'RELEASE'|'RELOCATE';
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const distance=(a:NavPoint,b:NavPoint)=>Math.hypot(a.x-b.x,(a.y-b.y)*1.4);
/** Bounded floor routing. Combat collision remains authoritative; this only supplies steering targets. */
export function clearFloor(a:NavPoint,b:NavPoint,blocked:(x:number,y:number)=>boolean):boolean {
 const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/16));
 for(let i=1;i<=n;i++){const t=i/n;if(blocked(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;}return true;
}
export function nearestFloor(p:NavPoint,b:NavBounds,blocked:(x:number,y:number)=>boolean,radius=220):NavPoint|null {
 const q={x:clamp(p.x,b.minX,b.maxX),y:clamp(p.y,b.minY,b.maxY)};if(!blocked(q.x,q.y))return q;
 for(let r=24;r<=radius;r+=24){let best:NavPoint|null=null,score=Infinity;for(let i=0;i<16;i++){
  const a=i*Math.PI/8,n={x:clamp(q.x+Math.cos(a)*r,b.minX,b.maxX),y:clamp(q.y+Math.sin(a)*r,b.minY,b.maxY)};
  const d=distance(n,q);if(!blocked(n.x,n.y)&&d<score){score=d;best=n;}
 }if(best)return best;}return null;
}
export function floorPath(start:NavPoint,target:NavPoint,b:NavBounds,blocked:(x:number,y:number)=>boolean):NavPoint[] {
 const end=nearestFloor(target,b,blocked);if(!end)return [];
 if(clearFloor(start,end,blocked))return [end];
 const nx=Math.min(70,Math.max(2,Math.ceil((b.maxX-b.minX)/48)+1)),ny=Math.min(16,Math.max(2,Math.ceil((b.maxY-b.minY)/32)+1));
 const points:NavPoint[]=[],valid:boolean[]=[];
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const p={x:b.minX+x/(nx-1)*(b.maxX-b.minX),y:b.minY+y/(ny-1)*(b.maxY-b.minY)};points.push(p);valid.push(!blocked(p.x,p.y));}
 let first=-1,last=-1,ds=Infinity,de=Infinity;
 for(let i=0;i<points.length;i++)if(valid[i]){const s=distance(points[i],start),e=distance(points[i],end);if(s<ds&&clearFloor(start,points[i],blocked)){first=i;ds=s;}if(e<de&&clearFloor(points[i],end,blocked)){last=i;de=e;}}
 if(first<0||last<0)return [];
 const open=new Set([first]),g=new Map([[first,0]]),parent=new Map<number,number>();let expanded=0;
 while(open.size&&expanded++<1120){let at=-1,best=Infinity;for(const i of open){const f=g.get(i)!+distance(points[i],points[last]);if(f<best){at=i;best=f;}}
  if(at===last){const path=[end,points[at]];while(parent.has(at)){at=parent.get(at)!;path.push(points[at]);}path.reverse();return path;}
  open.delete(at);const x=at%nx,y=Math.floor(at/nx);
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){
   const xx=x+dx,yy=y+dy;if(xx<0||xx>=nx||yy<0||yy>=ny)continue;const n=yy*nx+xx;
   if(!valid[n]||!clearFloor(points[at],points[n],blocked))continue;const cost=g.get(at)!+distance(points[at],points[n]);
   if(cost<(g.get(n)??Infinity)){g.set(n,cost);parent.set(n,at);open.add(n);}
  }
 }return [];
}
/** Measured progress, not animation time. Hitstop/control locks never count as navigation failure. */
export class Level1Navigation {
 private path:NavPoint[]=[];private goal:NavPoint|null=null;private until=0;private tickNo=0;
 private previous:NavPoint|null=null;private wanted=false;private moved=0;private samples=0;
 private stuck=0;private outside=0;private stage=0;
 remainingDistance=Infinity;
 readonly recoveries:Record<NavRecovery,number>={RECALCULATE:0,ALTERNATE:0,RELEASE:0,RELOCATE:0};
 invalidate():void {this.until=0;this.path=[];}
 next(p:NavPoint,goal:NavPoint,b:NavBounds,blocked:(x:number,y:number)=>boolean):NavPoint {
  const end=nearestFloor(goal,b,blocked);this.remainingDistance=end?distance(p,end):Infinity;this.wanted=this.remainingDistance>65;if(!end)return p;
  if(clearFloor(p,end,blocked)){this.path=[];return end;}
  if(!this.path.length||this.tickNo>=this.until||!this.goal||distance(this.goal,end)>90){this.path=floorPath(p,end,b,blocked);this.goal=end;this.until=this.tickNo+24;}
  while(this.path.length>1&&distance(p,this.path[0])<24)this.path.shift();
  return this.path[0]??p;
 }
 observe(p:NavPoint,b:NavBounds,eligible:boolean,blocked:(x:number,y:number)=>boolean):NavRecovery|null {
  this.tickNo++;
  const off=p.x<b.minX-35||p.x>b.maxX+35;
  if(!eligible){this.previous={...p};this.moved=0;this.samples=0;this.stuck=0;this.outside=0;this.stage=0;this.wanted=false;return null;}
  if(this.previous)this.moved+=Math.hypot(p.x-this.previous.x,p.y-this.previous.y);
  this.previous={...p};this.samples++;
  if(off)this.outside++;else this.outside=0;
  if(this.samples>=30){if(this.wanted&&this.moved<10)this.stuck+=30;else if(this.moved>=10){this.stuck=0;this.stage=0;}this.moved=0;this.samples=0;}
  const elapsed=Math.max(this.stuck,this.outside);
  let result:NavRecovery|null=null;
  if(elapsed>=600&&(off||blocked(p.x,p.y))&&this.stage<4){this.stage=4;result='RELOCATE';}
  else if(elapsed>=300&&this.stage<3){this.stage=3;result='RELEASE';}
  else if(elapsed>=180&&this.stage<2){this.stage=2;result='ALTERNATE';}
  else if(elapsed>=90&&this.stage<1){this.stage=1;result='RECALCULATE';}
  if(result){this.recoveries[result]++;this.invalidate();}return result;
 }
 resetProgress():void {this.previous=null;this.stuck=this.outside=this.stage=this.samples=this.moved=0;this.wanted=false;this.invalidate();}
 retryRelocation():void {this.stage=3;this.stuck=Math.min(this.stuck,540);this.outside=Math.min(this.outside,540);}
 get snapshot(){return {stuckFrames:this.stuck,outsideFrames:this.outside,pathPoints:this.path.length,recoveries:{...this.recoveries}};}
}
