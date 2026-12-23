import Phaser from 'phaser';
import type { Fighter } from '../core/Fighter';
import type { HitData } from '../config/types';
import { comodidad } from '../config/comfort';
import { quality } from '../config/quality';
import palettes from './phase4Palette.json';

type Point = { x: number; y: number };
type Anchor = () => Point | null;
type Layer = typeof LAYERS[number];
type Ramp = keyof typeof palettes;
const LAYERS = ['glow', 'body', 'core', 'particles'] as const;
const CEL_MS = 1000/12;
const WIDTH = 384;
const HEIGHT = 256;
const ANCHOR = [112/WIDTH, 128/HEIGHT] as const;
const color = (ramp: Ramp, i: number) => Number('0x'+palettes[ramp][i].slice(1));
type StrikeArt = 'punch' | 'kick';
const sheet = (variant: number, role: Layer, art:StrikeArt='punch') => `phase4_${art}_${variant}_${role}`;
const legacy = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('phase4') === 'legacy';
const isElectricPunch = (id: string) => /^ATTACK_[123]$/.test(id);

export function queuePhase4Punch(loader: Phaser.Loader.LoaderPlugin): void {
  if (legacy) return;
  const previous = loader.path;
  loader.setPath('');
  const base = new URL(import.meta.env.BASE_URL+'assets/fx/phase4/', document.baseURI);
  for (const art of ['punch','kick'] as const) for (let variant=1; variant<=3; variant++) for (const layer of LAYERS) {
    loader.spritesheet(sheet(variant,layer,art), new URL(`${art}_${variant}_${layer}.png`,base).href,
      { frameWidth: WIDTH, frameHeight: HEIGHT });
  }
  loader.setPath(previous);
}

interface Drawing {
  layers: Phaser.GameObjects.Image[];
  anchor: Anchor;
  hold?: () => boolean;
  cels: readonly number[];
  stepMs: number;
  age: number;
  followMs: number;
  fixed?: Point;
  readFacing?: () => number;
  authoredFacing: number;
  angle: number;
}

interface Rim {
  actor: Fighter;
  image: Phaser.GameObjects.Image;
  expires: number;
  offset: number;
}

const mixers = new WeakMap<Phaser.Scene, Phase4Fx>();
class Phase4Fx {
  private readonly live = new Set<Drawing>();
  private readonly rims = new Map<Fighter, Rim>();
  private readonly swings = new WeakMap<Fighter, Drawing>();
  private clock = 0;
  private variant = Math.floor(Math.random()*3);
  constructor(private readonly scene: Phaser.Scene) {
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.update, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.update, this);
      for (const drawing of this.live) this.remove(drawing);
      for (const rim of this.rims.values()) rim.image.destroy();
      this.rims.clear();
      mixers.delete(scene);
    });
  }

  private update(_now: number, elapsed: number): void {
    const dt = Math.min(elapsed, 50);
    this.clock += dt;
    for (const drawing of this.live) {
      drawing.age += dt;
      const index = Math.floor(drawing.age/drawing.stepMs);
      if (index >= drawing.cels.length || drawing.hold && !drawing.hold()) {
        this.remove(drawing);
        continue;
      }
      if (drawing.age >= drawing.followMs) drawing.fixed ??= drawing.anchor() ?? undefined;
      const pos = drawing.fixed ?? drawing.anchor();
      for (const sprite of drawing.layers) {
        sprite.setVisible(!!pos);
        if (pos) sprite.setPosition(pos.x,pos.y).setFrame(drawing.cels[index]);
        if (!drawing.fixed && drawing.readFacing) {
          const facing=drawing.readFacing();
          sprite.setScale(Math.abs(sprite.scaleX)*facing,sprite.scaleY)
            .setRotation(drawing.angle*facing/drawing.authoredFacing);
        }
      }
    }
    for (const [actor, rim] of this.rims) {
      const main = actor.rig.main;
      if (!main.active || this.clock >= rim.expires) {
        rim.image.destroy();
        this.rims.delete(actor);
        continue;
      }
      rim.image.setTexture(main.texture.key,main.frame.name).setOrigin(main.originX,main.originY)
        .setScale(main.scaleX,main.scaleY).setRotation(main.rotation)
        .setPosition(main.x+rim.offset,main.y-2).setDepth(main.depth-.025)
        .setAlpha(Math.min(.62,(rim.expires-this.clock)/105)*comodidad.destellos)
        .setVisible(main.visible);
    }
  }

  private remove(drawing: Drawing): void {
    this.live.delete(drawing);
    for (const layer of drawing.layers) layer.destroy();
  }

  draw(anchor: Anchor, y: number, facing: number, cels: readonly number[], stepMs: number,
    scale: number, followMs: number, hold?: () => boolean, art:StrikeArt='punch',
    readFacing?:()=>number): Drawing | undefined {
    if (!this.scene.textures.exists(sheet(1,'body',art))) return;
    if (this.live.size >= (quality.level === 'low' ? 5 : 11)) this.remove(this.live.values().next().value!);
    this.variant = (this.variant+1+Math.floor(Math.random()*2))%3;
    const pos = anchor();
    if (!pos) return;
    const angle = (Math.random()-.5)*.16*facing;
    const size = scale*(.9+Math.random()*.2);
    const layers = LAYERS.map((layer,i) => this.scene.add.image(pos.x,pos.y,sheet(this.variant+1,layer,art),cels[0])
      .setOrigin(...ANCHOR).setScale(size*facing,size).setRotation(angle).setDepth(y+20+i*.015)
      .setName(`phase4_${art}_${layer}`)
      .setBlendMode(layer === 'body' ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
      .setAlpha(layer === 'glow' ? .84*comodidad.destellos : 1));
    const effect = { layers, anchor, hold, cels, stepMs, age: 0, followMs, readFacing, authoredFacing:facing, angle };
    this.live.add(effect);
    return effect;
  }

  swing(actor: Fighter, drawing?: Drawing): void {
    const last = this.swings.get(actor);
    if (last && this.live.has(last)) this.remove(last);
    if (drawing) this.swings.set(actor,drawing);
    else this.swings.delete(actor);
  }

  rim(actor: Fighter, tint: number, duration: number, offset: number): void {
    if (!quality.q.lights || comodidad.destellos <= 0) return;
    const current = this.rims.get(actor);
    if (current) {
      current.expires = this.clock+duration;
      current.image.setTintFill(tint);
      return;
    }
    const src = actor.rig.main;
    const image = this.scene.add.image(src.x,src.y,src.texture.key,src.frame.name).setTintFill(tint)
      .setBlendMode(Phaser.BlendModes.ADD).setName('phase4_rim');
    this.rims.set(actor,{actor,image,expires:this.clock+duration,offset});
  }
}

function mixer(actor: Fighter): Phase4Fx | undefined {
  if (legacy) return;
  const scene = actor.world.scene;
  if (!scene?.textures?.exists(sheet(1,'body')) || typeof scene.events?.on !== 'function') return;
  let fx = mixers.get(scene);
  if (!fx) {
    fx = new Phase4Fx(scene);
    mixers.set(scene,fx);
  }
  return fx;
}

export function phase4Rim(actor: Fighter, tint: number, duration: number, direction: number): void {
  mixer(actor)?.rim(actor,tint,duration,direction*2);
}

function fist(actor: Fighter): Point {
  return actor.socket('hand') ?? { x: actor.x+actor.facing*82, y: actor.y-actor.z-actor.baseZ-163 };
}

function heel(actor:Fighter):Point {
  return actor.socket('foot') ?? { x:actor.x+actor.facing*55, y:actor.y-actor.z-actor.baseZ-62 };
}

const strikeArt = (id:string):StrikeArt|undefined => id==='ATTACK_4'?'kick':isElectricPunch(id)?'punch':undefined;

export function phase4PunchCharge(actor: Fighter, id: string, startup: number, hold: () => boolean): void {
  const art=strikeArt(id);
  if (!art || startup <= 0) return;
  const fx = mixer(actor);
  if (!fx) return;
  const duration = startup*1000/60;
  const origin = () => art==='kick'?heel(actor):fist(actor);
  if(!fx.draw(origin,actor.y,actor.facing,[0,1,2],duration/3,.54,duration+1,hold,art,()=>actor.facing))return;
  const pos = origin();
  actor.world.effects.light(pos.x,pos.y,128,.35,duration,color('kiba',2));
  fx.rim(actor,color('kiba',2),duration,2*actor.facing);
}

export function phase4PunchSwing(actor: Fighter, id: string): boolean {
  const art=strikeArt(id),fx=art?mixer(actor):undefined;
  if (!fx||!art) return false;
  const drawing=fx.draw(() => art==='kick'?heel(actor):fist(actor),actor.y,actor.facing,
    [2,6,9,11],CEL_MS*.68,art==='kick'?.78:.52,42,undefined,art);
  if(!drawing)return false;
  fx.swing(actor,drawing);
  return true;
}

export function phase4PunchImpact(actor: Fighter, target: Fighter, hit: HitData, lane: number): boolean {
  const art=strikeArt(hit.attackId),fx=hit.fxBlue&&art?mixer(actor):undefined;
  if (!fx||!art) return false;
  const p = { x: hit.px, y: lane-hit.py };
  const heavy = hit.level === 'heavy' || hit.level === 'finisher';
  if(!fx.draw(() => p,target.y,hit.dir,[3,4,5,6,7,8,9,10,11],CEL_MS,heavy ? 1 : .78,0,undefined,art))return false;
  fx.swing(actor);
  fx.draw(() => target.dead ? null : target.socket('chest') ??
    {x:target.x,y:target.y-target.z-target.baseZ-110},target.y,hit.dir,[7,8,9,10],CEL_MS*.72,.24,Infinity);
  fx.rim(actor,color('kiba',2),95,2*hit.dir);
  fx.rim(target,color('kiba',1),150,-2*hit.dir);
  actor.world.effects.light(p.x,p.y,heavy ? 235 : 165,.48,104,color('kiba',2));
  if (quality.q.lights && comodidad.destellos > 0) {
    // Draw a floor reflection parallel to the playing lane. The world
    // particle pool owns its lifetime independently of attacker hitstop.
    actor.world.effects.parts.emit({tex:'fx_glow',x:p.x,y:lane-5,w:heavy?264:172,h:heavy?48:28,
      ms:heavy?230:154,s0:.65,s1:1.12,a0:(heavy?.51:.34)*comodidad.destellos,a1:0,
      tintRamp:[color('kiba',1),color('kiba',2),color('kiba',4)],add:true,
      depth:lane-.8,priority:'IMPORTANT',category:'impact'});
  }
  if (hit.level === 'finisher') actor.world.effects.flash(.07,1000/30,color('kiba',1));
  for (let i=0; i<quality.n(heavy ? 18 : 11); i++) {
    const back=i%5===0;
    const angle=(Math.random()-.5)*(art==='kick'?2.28:1.55);
    const speed=95+Math.random()*265,direction=back?-hit.dir:hit.dir;
    actor.world.effects.parts.emit({ tex:'fx_px',x:p.x,y:p.y,vx:Math.cos(angle)*speed*direction,
      vy:Math.sin(angle)*speed-(art==='kick'?80:35),grav:185,drag:.67,ms:155+Math.random()*245,
      w:3+Math.random()*6,h:2+Math.random()*2,align:true,add:true,a0:.95,a1:0,s1:.3,
      depth:target.y+26,category:'impact',priority:'IMPORTANT',
      tintRamp:i%6===0 ? [color('kiba',5),color('kiba',4)] :
        [color('kiba',0),color('kiba',2),color('kiba',3),color('kiba',4)] });
  }
  return true;
}
