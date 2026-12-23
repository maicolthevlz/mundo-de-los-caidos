/** Physical pushboxes stay independent of hurtboxes, hands, weapons and VFX. */
export interface Body {
  x:number;y:number;z?:number;bodyR:number;team:string;
  prevX?:number;prevY?:number;prevZ?:number;
  bodyHalfW?:number;bodyHalfD?:number;bodyHeight?:number;
  bodySolid():boolean;
}
export interface BodyLimits {minX:number;maxX:number;minY:number;maxY:number;blocked?:(x:number,y:number)=>boolean}
export const BODY_GAP=6;
export const BODY_DEPTH=90;
const EPS=1e-7;
export const opposingBodies=(a:Body,b:Body)=>a!==b&&((a.team==='player'&&b.team==='enemy')||(a.team==='enemy'&&b.team==='player'));
const collidingTeam=(b:Body)=>b.team==='player'||b.team==='enemy';
export const bodyWidth=(b:Body)=>b.bodyHalfW??b.bodyR;
export const bodyDepth=(b:Body)=>b.bodyHalfD??42;
export const contactX=(a:Body,b:Body)=>bodyWidth(a)+bodyWidth(b)+BODY_GAP;
export const contactY=(a:Body,b:Body)=>bodyDepth(a)+bodyDepth(b)+BODY_GAP;
export function solidPair(a:Body,b:Body):boolean {
  if(!opposingBodies(a,b)||!a.bodySolid()||!b.bodySolid())return false;
  const az=a.z??0,bz=b.z??0;
  return az+(a.bodyHeight??300)>bz+EPS&&bz+(b.bodyHeight??300)>az+EPS;
}
export function bodiesOverlap(a:Body,b:Body):boolean {
  return solidPair(a,b)&&Math.abs(a.x-b.x)<contactX(a,b)-EPS&&Math.abs(a.y-b.y)<contactY(a,b)-EPS;
}
export const bodyBounds=(b:Body)=>({x0:b.x-bodyWidth(b),x1:b.x+bodyWidth(b),y0:b.y-bodyDepth(b),y1:b.y+bodyDepth(b)});
/** A pair can have valid tick endpoints yet intersect while rounding a corner.
 * In that rare case render the resolved positions instead of blending through. */
export function bodyInterpolationSafe(fs:readonly Body[],alpha:number):boolean {
  // Solo un par jugador/enemigo puede solaparse (opposingBodies): los ~80 props neutrales no cuentan.
  const view=fs.filter(collidingTeam).map(b=>{
    const px=b.prevX??b.x,py=b.prevY??b.y,pz=b.prevZ??b.z??0;
    return {x:px+(b.x-px)*alpha,y:py+(b.y-py)*alpha,z:pz+((b.z??0)-pz)*alpha,
      bodyR:b.bodyR,bodyHalfW:b.bodyHalfW,bodyHalfD:b.bodyHalfD,bodyHeight:b.bodyHeight,
      team:b.team,bodySolid:()=>b.bodySolid()};
  });
  for(let i=0;i<view.length;i++)for(let j=i+1;j<view.length;j++)if(bodiesOverlap(view[i],view[j]))return false;
  return true;
}
/** Used before and after entity ticks, including newly solid get-up/spawn poses. */
export function separateSolidBodies(all:readonly (Body&{nudge(dx:number,dy:number):void})[]):void {
  // Mismo orden y mismos pares que recorrer la lista entera: los neutrales nunca forman pareja.
  const fs=all.filter(collidingTeam);
  for(let pass=0;pass<4;pass++){
    let overlap=false;
    for(let i=0;i<fs.length;i++)for(let j=i+1;j<fs.length;j++){
      const a=fs[i],b=fs[j];if(!bodiesOverlap(a,b))continue;
      overlap=true;
      const player=a.team==='player'?a:b,enemy=a.team==='enemy'?a:b;
      enemy.nudge(0,0);if(bodiesOverlap(player,enemy))player.nudge(0,0);
    }
    if(!overlap)break;
  }
}
interface Point {x:number;y:number}
function valid(p:Point,limits?:BodyLimits):boolean {
  return !limits||(p.x>=limits.minX-EPS&&p.x<=limits.maxX+EPS&&p.y>=limits.minY-EPS&&p.y<=limits.maxY+EPS&&!limits.blocked?.(p.x,p.y));
}
/** Recover invalid spawns/materialisation before producing any motion. */
function recover(actor:Body,others:readonly Body[],limits?:BodyLimits):Point {
  let p={x:actor.x,y:actor.y};
  const peers=others.filter(b=>solidPair(actor,b));
  const overlaps=(q:Point,b:Body)=>Math.abs(q.x-b.x)<contactX(actor,b)-EPS&&Math.abs(q.y-b.y)<contactY(actor,b)-EPS;
  const touching=peers.filter(b=>overlaps(p,b));
  if(touching.length){
    const xs=[p.x],ys=[p.y];
    for(const b of peers){xs.push(b.x-contactX(actor,b),b.x+contactX(actor,b));ys.push(b.y-contactY(actor,b),b.y+contactY(actor,b));}
    if(limits){xs.push(limits.minX,limits.maxX);ys.push(limits.minY,limits.maxY);}
    const candidates=xs.flatMap(x=>ys.map(y=>({x,y})));
    const previous={x:actor.prevX??actor.x,y:actor.prevY??actor.y};
    const score=(q:Point)=>{
      let cost=Math.abs(q.x-p.x)+Math.abs(q.y-p.y);
      for(const b of touching){
        const bx=b.prevX??b.x,by=b.prevY??b.y;
        if(Math.abs(previous.x-bx)>=contactX(actor,b)-EPS&&(q.x-b.x)*(previous.x-bx)<-EPS)cost+=100000;
        if(Math.abs(previous.y-by)>=contactY(actor,b)-EPS&&(q.y-b.y)*(previous.y-by)<-EPS)cost+=100000;
      }
      return cost;
    };
    const allowed=candidates.filter(q=>valid(q,limits)&&!peers.some(b=>overlaps(q,b))).sort((a,b)=>score(a)-score(b));
    if(allowed.length)p=allowed[0];
  }
  return p;
}
function slab(at:number,delta:number,lo:number,hi:number):[number,number]|null {
  if(Math.abs(delta)<EPS)return at>lo+EPS&&at<hi-EPS?[-Infinity,Infinity]:null;
  const a=(lo-at)/delta,b=(hi-at)/delta;return [Math.min(a,b),Math.max(a,b)];
}
/** Continuous 2D sweep with sliding; diagonals cannot cut across a corner. */
export function sweepBodyMove(actor:Body,others:readonly Body[],desired:Point,limits?:BodyLimits):Point&{recoveryX:number;recoveryY:number;blockedX:boolean;blockedY:boolean} {
  if(!actor.bodySolid())return {...desired,recoveryX:0,recoveryY:0,blockedX:false,blockedY:false};
  const start=recover(actor,others,limits),rx=start.x-actor.x,ry=start.y-actor.y;
  const tx=limits?Math.max(limits.minX,Math.min(limits.maxX,desired.x+rx)):desired.x+rx;
  const ty=limits?Math.max(limits.minY,Math.min(limits.maxY,desired.y+ry)):desired.y+ry;
  let p={...start},dx=tx-start.x,dy=ty-start.y,blockedX=false,blockedY=false;
  for(let pass=0;pass<4&&(Math.abs(dx)>EPS||Math.abs(dy)>EPS);pass++){
    let time=1,hit=false,nx=false,ny=false;
    for(const b of others){
      if(!solidPair(actor,b))continue;
      const sx=slab(p.x,dx,b.x-contactX(actor,b),b.x+contactX(actor,b));
      const sy=slab(p.y,dy,b.y-contactY(actor,b),b.y+contactY(actor,b));if(!sx||!sy)continue;
      const enter=Math.max(sx[0],sy[0]),exit=Math.min(sx[1],sy[1]);
      if(enter < -EPS||enter>1+EPS||exit<=Math.max(0,enter)+EPS)continue;
      const t=Math.max(0,enter);if(t>time+EPS)continue;
      const xNormal=sx[0]>=sy[0]-EPS,yNormal=sy[0]>=sx[0]-EPS;
      if(t<time-EPS){nx=xNormal;ny=yNormal;}else{nx||=xNormal;ny||=yNormal;}
      time=t;hit=true;
    }
    p.x+=dx*time;p.y+=dy*time;
    if(!hit)break;
    dx*=1-time;dy*=1-time;
    if(nx){dx=0;blockedX=true;}if(ny){dy=0;blockedY=true;}
  }
  if(!valid(p,limits))p={...start};
  return {...p,recoveryX:rx,recoveryY:ry,blockedX,blockedY};
}

