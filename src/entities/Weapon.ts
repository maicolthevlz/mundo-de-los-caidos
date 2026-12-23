import Phaser from 'phaser';
import type { Fighter, WorldCtx } from '../core/Fighter';
import type { HitData } from '../config/types';
import { WEAPONS, WeaponDef, WeaponId } from '../data/weapons';
import {NATIVE_ENV,nativeKey} from '../world/definitive/catalog';

// =====================================================================
//  WeaponSystem: texturas TEMP_wpn_*, PickupWeapon (en el suelo) y ThrownWeapon (proyectil). El arma EQUIPADA vive en Kiba
//  (`weapon`) y se dibuja con `WeaponSprite`. No hay inventario: una arma a la vez.
// =====================================================================
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function makeWeaponTextures(scene: Phaser.Scene): void {
  for (const d of Object.values(WEAPONS)) {
    const key = 'TEMP_wpn_' + d.id;
    if (scene.textures.exists(key)) continue;
    const W = d.len + 20, H = Math.max(40, d.thick + 24);
    const t = scene.textures.createCanvas(key, W, H)!; const c = t.getContext();
    c.lineJoin = 'round'; c.lineCap = 'round';
    const cy = H / 2, th = d.thick;
    const body = hex(d.color), acc = hex(d.accent);
    c.strokeStyle = '#141018'; c.fillStyle = body;
    if (d.kind === 'rock') {
      c.beginPath(); c.moveTo(14, cy + 6); c.lineTo(22, cy - 18); c.lineTo(42, cy - 22); c.lineTo(56, cy - 6); c.lineTo(52, cy + 14); c.lineTo(30, cy + 22); c.closePath();
      c.fill(); c.lineWidth = 5; c.stroke(); c.fillStyle = acc; c.beginPath(); c.moveTo(24, cy - 12); c.lineTo(40, cy - 16); c.lineTo(36, cy - 2); c.closePath(); c.fill();
    } else if (d.kind === 'blade') {
      c.fillStyle = hex(0x3a2a20); c.fillRect(6, cy - 6, 52, 12); c.lineWidth = 4; c.strokeRect(6, cy - 6, 52, 12);
      c.fillStyle = acc; c.fillRect(58, cy - th * 0.9, 9, th * 1.8); c.strokeRect(58, cy - th * 0.9, 9, th * 1.8);
      c.beginPath(); c.moveTo(67, cy - th * 0.45); c.lineTo(d.len - 24, cy - th * 0.45); c.lineTo(d.len + 14, cy); c.lineTo(d.len - 24, cy + th * 0.45); c.lineTo(67, cy + th * 0.45); c.closePath();
      c.fillStyle = body; c.fill(); c.lineWidth = 4; c.stroke();
      c.beginPath(); c.moveTo(70, cy); c.lineTo(d.len - 6, cy); c.lineWidth = 3; c.strokeStyle = acc; c.stroke();
    } else if (d.kind === 'spear') {
      c.beginPath(); c.moveTo(8, cy); c.lineTo(d.len - 40, cy); c.lineWidth = th * 0.6 + 4; c.strokeStyle = '#141018'; c.stroke();
      c.beginPath(); c.moveTo(8, cy); c.lineTo(d.len - 40, cy); c.lineWidth = th * 0.6; c.strokeStyle = body; c.stroke();
      c.beginPath(); c.moveTo(d.len - 46, cy - th * 0.7); c.lineTo(d.len + 16, cy); c.lineTo(d.len - 46, cy + th * 0.7); c.closePath(); c.fillStyle = acc; c.fill(); c.lineWidth = 4; c.strokeStyle = '#141018'; c.stroke();
    } else if (d.id === 'bone') {
      c.beginPath(); c.moveTo(14, cy); c.lineTo(d.len - 10, cy); c.lineWidth = th * 0.7 + 4; c.strokeStyle = '#141018'; c.stroke();
      c.beginPath(); c.moveTo(14, cy); c.lineTo(d.len - 10, cy); c.lineWidth = th * 0.7; c.strokeStyle = body; c.stroke();
      for (const x of [12, d.len - 8]) { c.beginPath(); c.arc(x, cy - th * 0.45, th * 0.5, 0, 7); c.arc(x, cy + th * 0.45, th * 0.5, 0, 7); c.fillStyle = body; c.fill(); c.lineWidth = 4; c.strokeStyle = '#141018'; c.stroke(); }
    } else if (d.id === 'statue_shard') {
      c.beginPath(); c.moveTo(10, cy + th * 0.4); c.lineTo(30, cy - th * 0.5); c.lineTo(d.len * 0.7, cy - th * 0.35); c.lineTo(d.len, cy + th * 0.1); c.lineTo(d.len * 0.8, cy + th * 0.5); c.closePath();
      c.fillStyle = body; c.fill(); c.lineWidth = 5; c.stroke(); c.beginPath(); c.moveTo(34, cy - th * 0.3); c.lineTo(d.len * 0.6, cy - th * 0.2); c.lineWidth = 4; c.strokeStyle = acc; c.stroke();
    } else if (d.id === 'prism') {
      c.beginPath(); c.moveTo(10, cy); c.lineTo(d.len * 0.5, cy - th * 0.55); c.lineTo(d.len, cy); c.lineTo(d.len * 0.5, cy + th * 0.55); c.closePath();
      c.fillStyle = body; c.fill(); c.lineWidth = 4; c.stroke(); c.beginPath(); c.moveTo(10, cy); c.lineTo(d.len, cy); c.moveTo(d.len * 0.5, cy - th * 0.55); c.lineTo(d.len * 0.5, cy + th * 0.55); c.lineWidth = 3; c.strokeStyle = acc; c.stroke();
    } else { // blunt: tubo, bate, barra, tronco, arma rúnica
      c.beginPath(); c.moveTo(10, cy); c.lineTo(d.len - 6, cy); c.lineWidth = th + 5; c.strokeStyle = '#141018'; c.stroke();
      c.beginPath(); c.moveTo(10, cy); c.lineTo(d.len - 6, cy); c.lineWidth = th; c.strokeStyle = body; c.stroke();
      c.beginPath(); c.moveTo(14, cy - th * 0.22); c.lineTo(d.len - 10, cy - th * 0.22); c.lineWidth = Math.max(2, th * 0.22); c.strokeStyle = acc; c.stroke();
      if (d.id === 'bat') { c.beginPath(); c.arc(8, cy, th * 0.7, 0, 7); c.fillStyle = body; c.fill(); c.lineWidth = 3; c.strokeStyle = '#141018'; c.stroke(); }
      if (d.id === 'rune_arm') { c.strokeStyle = acc; c.lineWidth = 3; for (let x = 50; x < d.len - 20; x += 36) { c.beginPath(); c.moveTo(x, cy - th * 0.3); c.lineTo(x + 10, cy + th * 0.3); c.lineTo(x + 18, cy - th * 0.3); c.stroke(); } }
    }
    t.refresh();
  }
}

/** Sprite del arma equipada: se coloca por la mano del personaje y gira durante el golpe. */
export class WeaponSprite {
  readonly img: Phaser.GameObjects.Image;
  readonly glow: Phaser.GameObjects.Image | null;
  private artScale=1;
  constructor(scene: Phaser.Scene, readonly def: WeaponDef) {
    const id='weapon_'+def.id,f=NATIVE_ENV.frames[id],native=!!f&&scene.textures.exists(nativeKey(id));
    this.img = scene.add.image(0, 0, native?nativeKey(id):'TEMP_wpn_' + def.id);
    if(native){this.artScale=def.len/(f.w-28);this.img.setOrigin(f.px/f.w,f.py/f.h);}else this.img.setOrigin(.07,.5);
    this.glow = def.glow ? scene.add.image(0, 0, 'fx_glow').setTint(def.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.6).setDisplaySize(def.len * 0.9, def.len * 0.9) : null;
  }
  place(x: number, y: number, angleDeg: number, facing: number, depth: number, alpha = 1): void {
    this.img.setPosition(x, y).setScale(facing*this.artScale,this.artScale).setAngle(facing * angleDeg).setDepth(depth).setAlpha(alpha).setVisible(true);
    if (this.glow) {
      const a = (angleDeg * Math.PI) / 180, r = this.def.len * 0.55;
      this.glow.setPosition(x + facing * Math.cos(a) * r, y + Math.sin(a) * r).setDepth(depth - 0.1).setVisible(true).setAlpha(0.35 + 0.15 * Math.sin(performance.now() / 120));
    }
  }
  hide(): void { this.img.setVisible(false); this.glow?.setVisible(false); }
  destroy(): void { this.img.destroy(); this.glow?.destroy(); }
}

/** Arma en el suelo: se recoge con AGARRAR (O) estando encima. Sin inventario. */
export class WeaponPickup {
  x: number; y: number; z = 0; vx: number; vz = 420; age = 0; removeMe = false;
  readonly sprite: WeaponSprite; readonly shadow: Phaser.GameObjects.Image; readonly hint: Phaser.GameObjects.Text;
  readonly def: WeaponDef;
  get grip() { return {x:this.x - this.def.len * .45, y:this.y - this.z - 8}; }
  constructor(scene: Phaser.Scene, readonly id: WeaponId, x: number, y: number, vx = 0, public dur?: number) {
    this.def = WEAPONS[id]; this.x = x; this.y = y; this.vx = vx; this.dur = dur ?? this.def.dur;
    this.sprite = new WeaponSprite(scene, this.def);
    this.shadow = scene.add.image(x, y, 'shadow').setDepth(499).setAlpha(0.4).setDisplaySize(this.def.len * 0.8, 26);
    this.hint = scene.add.text(x, y - 80, `[O] ${this.def.name}`, { fontFamily: 'Impact, sans-serif', fontSize: '26px', color: '#ffe9a8', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5).setDepth(9000).setVisible(false);
  }
  tick(px: number, py: number): boolean {
    this.age++;
    if (this.z > 0 || this.vz > 0) { this.vz -= 2200 / 60; this.z += this.vz / 60; this.x += this.vx / 60; this.vx *= 0.97; if (this.z <= 0) { this.z = 0; this.vz = this.vz < -160 ? -this.vz * 0.3 : 0; } }
    const {x,y} = this.grip;
    this.sprite.place(x, y, -8, 1, this.y + 1);
    this.shadow.setPosition(this.x, this.y);
    const near = this.near(px, py);
    this.hint.setVisible(near).setPosition(this.x, this.y - this.def.len * 0.25 - 60 + Math.sin(this.age / 8) * 4).setDepth(9000);
    if (this.age > 60 * 30) this.removeMe = true; // desaparece tras 30 s
    return near;
  }
  near(px: number, py: number): boolean { return this.age > 20 && this.z === 0 && Math.abs(this.x - px) < 110 && Math.abs(this.y - py) < 50; }
  destroy(): void { this.sprite.destroy(); this.shadow.destroy(); this.hint.destroy(); }
}

/** Arma lanzada: vuela recta, gira, daña al primer enemigo y se rompe (o cae si le queda durabilidad). */
export class ThrownWeapon {
  x: number; y: number; z: number; vx: number; vz = 140; ang = 0; age = 0; removeMe = false;
  private hit = new Set<Fighter>();
  readonly sprite: WeaponSprite;
  constructor(private w: WorldCtx, readonly def: WeaponDef, x: number, y: number, z: number, readonly dir: 1 | -1, readonly dmg: number, readonly dur: number, speed = 1250) {
    this.x = x; this.y = y; this.z = z; this.vx = dir * speed;
    this.sprite = new WeaponSprite(w.scene, def);
  }
  /** Devuelve 'land' si debe quedar como pickup (con durabilidad restante). */
  tick(onHit: (f: Fighter, hit: HitData) => boolean): 'fly' | 'break' | 'land' {
    this.age++;
    this.x += this.vx / 60; this.vz -= 1400 / 60; this.z = Math.max(0, this.z + this.vz / 60);
    // A spear leads with its point. Clubs and blades turn around the grip.
    this.ang = this.def.kind === 'spear' ? Math.atan2(-this.vz,Math.abs(this.vx))*180/Math.PI
      : this.ang + Math.min(23, 1800/Math.max(1,this.def.len));
    this.sprite.place(this.x, this.y - this.z - 60, this.ang, this.dir, this.y + 2);
    if (this.def.glow && this.age % 3 === 0) this.w.effects.parts.emit({ tex: 'fx_glow', x: this.x, y: this.y - this.z - 60, ms: 200, s0: 0.22, s1: 0.04, a0: 0.35, a1: 0, tint: this.def.glow, add: true, depth: this.y + 1 });
    const height = this.z + 60;
    const angle = this.ang * Math.PI / 180;
    const dx = this.dir * Math.cos(angle) * this.def.len;
    const dz = -Math.sin(angle) * this.def.len;
    const pad = Math.max(5, this.def.thick * .5);
    for (const f of this.w.fighters) {
      if (f.team === 'player' || this.hit.has(f) || !f.canBeHit() || !f.acceptsHitFrom({ team: 'player' } as Fighter)) continue;
      const hb = f.getHurtbox();
      if (!hb || Math.abs(f.y - this.y) > 46) continue;
      if (this.x + Math.max(0,dx) + pad < hb.x0 || this.x + Math.min(0,dx) - pad > hb.x1
          || height + Math.max(0,dz) + pad < hb.b || height + Math.min(0,dz) - pad > hb.t) continue;
      // Clip the drawn shaft against both axes of the expanded hurtbox.
      let enter=0, leave=1;
      for (const [origin,delta,lo,hi] of [[this.x,dx,hb.x0-pad,hb.x1+pad],[height,dz,hb.b-pad,hb.t+pad]]) {
        if (Math.abs(delta)<.001) continue;
        const a=(lo-origin)/delta,b=(hi-origin)/delta;
        enter=Math.max(enter,Math.min(a,b)); leave=Math.min(leave,Math.max(a,b));
      }
      if (enter <= leave) {
        this.hit.add(f);
        const hd: HitData = { damage: this.dmg, hitstun: 30, hitstop: 6, knockbackX: 420, knockbackY: 200, knockdown: this.def.kind === 'rock' || this.dmg >= 12, level: 'heavy', shake: { amp: 4, frames: 7 }, dir: this.dir, px: this.x + dx * enter, py: height + dz * enter, attackId: 'THROWN_' + this.def.id };
        if (onHit(f, hd)) return this.def.kind === 'rock' || this.dur <= 3 ? 'break' : 'land';
      }
    }
    if (this.z <= 0 && this.age > 4) return this.def.kind === 'rock' ? 'break' : 'land';
    if (this.age > 90) return 'land';
    return 'fly';
  }
  destroy(): void { this.sprite.destroy(); }
}
