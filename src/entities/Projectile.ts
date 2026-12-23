import Phaser from 'phaser';
import { Fighter, WorldCtx } from '../core/Fighter';
import { Box, HitData } from '../config/types';
import { tex } from '../world/zoneTextures';
import {TACTICAL_ART} from '../config/tacticalArt';
import {texKey} from '../config/kibaFrames';
import {playTacticalEffect} from './TacticalEffect';
import {FX} from '../core/FxSequences';
import { energyEffect, energySparks, enemyEnergyRamp, rgbEnergy, type EnergyRamp } from '../vfx/ReactiveEnergy';
import { phase4Rim } from '../vfx/Phase4Fx';

/**
 * Proyectil enemigo (orbe del Acólito, TEMP_orb). Es un Fighter de equipo 'enemy' sin cuerpo propio:
 * su activeHit viaja cada tick; el jugador puede DESTRUIRLO a golpes (hurtbox pequeña), esquivarlo saltando
 * o moviéndose en profundidad. Se elimina al impactar, al salir del rango o al romperse.
 */
export class Projectile extends Fighter {
  removeMe = false;
  private img: Phaser.GameObjects.Image;
  private halo: Phaser.GameObjects.Image;
  private t = 0;
  private life = 150;
  private spent = false;
  /** Mando del FX animado: viaja con el proyectil y salta a impacto al conectar. */
  private fxH?: import('../core/FxPlayer').MandoFx;
  private layered?: EnergyRamp;
  private energyFlight?: ReturnType<typeof energyEffect>;

  constructor(world: WorldCtx, x: number, y: number, z: number, private dir: 1 | -1, private speed: number, private dmg: number, private owner: Fighter, private opts: { tint?: number; size?: number; life?: number; kb?: number; blue?: boolean; label?: string; statuses?:HitData['statuses']; effect?:string;
    /** Familia de FX animado con fases spawn/loop/impact. */ fx?: string;
    /** Bando del proyectil. Por defecto 'enemy'; los poderes del jugador usan 'player'. */ team?: 'player' | 'enemy';
    fire?: boolean } = {}) {
    super(world, opts.team ?? 'enemy', 'shadow', x, y, 40);
    const raster=opts.effect&&TACTICAL_ART?.effects[opts.effect];
    if(!raster)Projectile.textures(world.scene);
    this.z = z; this.prevZ = z; this.facing = dir;
    this.rig.setVisible(false);
    this.shadow.setAlpha(0.35);
    this.life = opts.life ?? 150;
    this.halo = world.scene.add.image(x, y - z, 'fx_glow').setTint(opts.tint ?? 0xb070ff).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(150 * (opts.size ?? 1), 150 * (opts.size ?? 1)).setAlpha(0.8);
    this.img = world.scene.add.image(x, y - z, raster?texKey(raster.frames[0]):'TEMP_orb').setScale(0.9 * (opts.size ?? 1));
    if(!raster)this.img.setTint(opts.tint??0xffffff);else this.halo.setVisible(false);
    this.hitDepth = 36;
    this.hp = this.maxHp = 1;
    // El FX animado viaja PEGADO al proyectil: su animacion interna sigue
    // mientras la fisica lo desplaza, que es lo que lo distingue de arrastrar
    // una imagen. El orbe procedural se apaga para no duplicar el dibujo.
    const id=(owner as Fighter&{def?:{id:string}}).def?.id ?? opts.fx ?? '';
    const ramp=opts.team==='player' ? opts.blue?'kiba':opts.fire?'allyFire':undefined : enemyEnergyRamp(id);
    if (ramp) {
      this.energyFlight=energyEffect(world,{shape:'orb',ramp,anchor:()=>this.spent?null:{x:this.x,y:this.y-this.z},
        depth:y+40,facing:dir,start:5,end:9,loop:()=>!this.spent,size:(opts.size??1)*1.48});
      if(this.energyFlight){
        this.layered=ramp;
        this.img.setVisible(false);this.halo.setVisible(false);
      }
    }
    if (!this.layered && opts.fx && FX[opts.fx]?.phases?.loop) {
      this.fxH = world.fx?.attach(opts.fx, this, {
        phase: 'loop', anchor: 'center', scale: opts.size ?? 1, depth: y + 40,
        maxDurationMs: (this.life + 120) * 1000 / 60,
      });
      if (this.fxH?.vivo) { this.img.setVisible(false); this.halo.setVisible(false); }
    }
    this.world.sfx.play('projectileCast');
  }

  static textures(s: Phaser.Scene): void {
    tex(s, 'TEMP_orb', 64, 64, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#d9a8ff'); g.addColorStop(0.75, '#7a3ad8'); g.addColorStop(1, 'rgba(60,10,120,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
  }

  getHurtbox(): Box | null { return this.spent ? null : { x0: this.x - 26, x1: this.x + 26, b: this.z - 26, t: this.z + 26 }; }
  canBeHit(): boolean { return !this.spent; }
  softBody(): boolean { return false; }
  acceptsHitFrom(a: Fighter): boolean { return a.team !== this.team; }

  tick(): void {
    this.savePrev();
    this.activeHit = null;
    this.t++;
    if (this.spent) { this.removeMe = true; return; }
    this.x += this.dir * this.speed / 60;
    if (--this.life <= 0 || this.x < this.world.minX() - 300 || this.x > this.world.maxX() + 300) {
      this.spent = true;
      this.fxH?.mover(this.x, this.y - this.z);
      this.fxH?.soltar(); // miss: dissipation only, never the contact explosion
      if(this.layered){
        const point={x:this.x,y:this.y-this.z};
        energyEffect(this.world,{shape:'orb',ramp:this.layered,anchor:()=>point,depth:this.y+22,start:9,size:1.3});
      }
      return;
    }
    if(this.layered&&this.t%3===0) this.world.effects.parts.emit({tex:'fx_glow',x:this.x,y:this.y-this.z,
      vx:-this.dir*68,ms:235,s0:.32,s1:.025,a0:.48,a1:0,add:true,depth:this.y+32,
      tintRamp:[rgbEnergy(this.layered,1),rgbEnergy(this.layered,2),rgbEnergy(this.layered,4)]});
    if (!this.layered&&!this.opts.effect&&this.t % 3 === 0) this.world.effects.parts.emit({ tex: 'fx_glow', x: this.x, y: this.y - this.z, ms: 260, s0: 0.28, s1: 0.05, a0: 0.5, a1: 0, tint: this.opts.tint ?? 0xa860ff, add: true, depth: this.y + 1 });
    const box: Box = { x0: this.x - 24, x1: this.x + 24, b: this.z - 30, t: this.z + 30 };
    const hit: HitData = {
      damage: this.dmg, hitstun: 20, hitstop: 4, knockbackX: this.opts.kb ?? 220, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: 2, frames: 5 },
      dir: this.dir, px: this.x, py: this.z, attackId: this.team === 'player' ? this.opts.label ?? 'ORB' : 'ORB', fxBlue: !!this.opts.blue||this.opts.effect==='electric',fire:this.opts.effect==='fire'||!!this.opts.fire,statuses:this.opts.statuses,
    };
    this.activeHit = { box, hit };
  }

  get source(): Fighter { return this.owner; }

  onHitConnected(target?:Fighter,hit?:HitData): void {
    if(target&&hit&&this.layered) phase4Rim(target,rgbEnergy(this.layered,1),160,-hit.dir);
    this.burst(hit?{x:hit.px,y:this.y-hit.py}:undefined);
  }
  get ownImpactFx():boolean{return !!this.layered||!!this.fxH?.vivo&&!!this.opts.fx&&!!FX[this.opts.fx]?.phases?.impact;}

  receiveHit(_h: HitData, _from: Fighter): boolean {
    if (this.spent) return false;
    this.world.effects.damageText(this.x, this.y - this.z - 40, this.opts.label ?? 'DESVIADO', '#d9b0ff');
    this.burst();
    return true;
  }

  private burst(contact?:{x:number;y:number}): void {
    this.spent = true; this.dead = false;
    if(this.layered){
      this.energyFlight?.cancel();
      const point=contact??{x:this.x,y:this.y-this.z};
      energyEffect(this.world,{shape:'burst',ramp:this.layered,anchor:()=>point,depth:this.y+25,start:3,size:1.08});
      energySparks(this.world,point,this.y+27,this.layered,11);
      this.world.effects.light(point.x,point.y,215,.52,170,rgbEnergy(this.layered,2));
      this.world.sfx.play('projectileBreak');
      return;
    }
    // Continuidad visual: el mismo efecto pasa de viaje a impacto. No se borra
    // el proyectil para luego dibujar una explosion aparte.
    if (this.fxH?.vivo) {
      this.fxH.mover(this.x, this.y - this.z);
      this.fxH.impacto();
      // ...y encima el RESIDUO: brasas, escombro y polvo con su propio
      // retraso. El salto a la fase de impacto da la explosion, pero sin
      // nada detras el efecto se corta en seco y vuelve a parecer una
      // estampa. La receta cierra el ciclo (contacto -> residuo -> disipa).
      // Solo RESIDUO: el nucleo de la explosion ya lo pone la fase `impact`
      // del propio proyectil, con su mismo dibujo y su mismo color. Lanzar
      // aqui una receta completa anadia un segundo fogonazo de otro tono.
      const receta = this.opts.fire||this.opts.effect==='fire'||this.opts.effect==='cursedfire' ? 'residuo_fuego' : this.opts.blue ? 'residuo_electrico' : 'residuo_vacio';
      if (!this.opts.fx?.startsWith('prod_enemy_')&&this.world.fx?.recetaDisponible(receta)) {
        this.world.fx.receta(receta, this.x, this.y - this.z,
          { scale: 0.85, facing: this.dir, depth: this.y + 22, delay: 40,groundY:this.y });
      }
      this.world.sfx.play('projectileBreak');
      return;
    }
    if(this.opts.effect){playTacticalEffect(this.world,this.opts.effect,this.x,this.y-this.z,150,22,undefined,false,true);this.world.sfx.play('projectileBreak');return;}
    this.world.effects.tintGlow(this.x, this.y - this.z, 200, this.opts.tint ?? 0xb070ff, 260, 0.7, this.y + 2);
    for (let i = 0; i < 8; i++) this.world.effects.parts.emit({ tex: 'fx_px', x: this.x, y: this.y - this.z, vx: Phaser.Math.Between(-260, 260), vy: Phaser.Math.Between(-260, 120), grav: 500, ms: 420, w: 4, h: 4, a0: 1, a1: 0, tint: this.opts.tint ?? 0xd9a8ff, add: true, depth: this.y + 2 });
    this.world.sfx.play('projectileBreak');
  }

  render(alpha: number): void {
    const x = this.prevX + (this.x - this.prevX) * alpha;
    const y = this.y - this.z;
    const k = 0.9 + Math.sin(this.t * 0.5) * 0.12;
    const conFx = !!this.energyFlight?.alive || !!this.fxH?.vivo;
    this.img.setPosition(x, y).setDepth(this.y + 40).setScale(k).setVisible(!this.spent && !conFx);
    this.halo.setPosition(x, y).setDepth(this.y + 39).setVisible(!this.spent && !conFx);
    const a=this.opts.effect&&TACTICAL_ART?.effects[this.opts.effect];
    if(a){const id=a.frames[this.t<6?0:1+Math.floor(this.t/6)%2],f=TACTICAL_ART!.frames[id];this.img.setTexture(texKey(id)).setOrigin(f.px/f.w,f.py/f.h).setScale(120*(this.opts.size??1)/a.referenceWidth).setFlipX(this.dir<0);this.halo.setVisible(false);}
    this.shadow.setPosition(x, this.y).setVisible(!this.spent);
  }

  debugLines(): string[] { return []; }
  destroy(): void {
    // Scene changes / manual removal must not leave an attached travel loop.
    // A detached contact explosion is owned by FxPlayer and finishes normally.
    if (!this.spent) this.fxH?.parar();
    this.energyFlight?.cancel();
    this.img.destroy(); this.halo.destroy(); super.destroy();
  }
}
