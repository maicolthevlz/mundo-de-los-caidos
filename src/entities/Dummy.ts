import { Fighter, WorldCtx } from '../core/Fighter';
import { FEEL } from '../config/gameConfig';
import { Box, HitData } from '../config/types';
import { FrameDef } from '../config/kibaFrames';
import { newFx } from '../core/SpriteRig';
import { COMBAT, victimHitstop } from '../core/combatPhysics';

export const POST_DEF: FrameDef = { tex: 'dummy', pivotX: 110, pivotY: 462, scale: 0.78, pack: 'post' };

const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

/**
 * Dummy de combate (Fase 2): inmóvil, aguanta todo. Muestra por pantalla el daño, hitstop,
 * knockback y combo de cada golpe para ajustar alcance/timing. Vuelve a su sitio tras ser empujado.
 */
export class Dummy extends Fighter {
  homeX: number; homeY: number;
  hitstunLeft = 0;
  comboHits = 0;
  comboTimer = 0;
  totalDamage = 0;
  lastHit: HitData | null = null;
  downTimer = 0;
  private wob = 0;
  private flash = 0;

  constructor(world: WorldCtx, x: number, y: number) {
    super(world, 'enemy', 'dummy', x, y, 150);
    this.homeX = x; this.homeY = y;
    this.facing = -1;
    this.hp = this.maxHp = 9999;
    this.rig.setFrame('dummy', { ...POST_DEF, tex: 'dummy' }, 0);
    this.visual();
  }

  canBeHit(): boolean {
    return this.downTimer <= 0;
  }

  getHurtbox(): Box | null {
    if (this.downTimer > 0) return null;
    return this.toWorld({ x: -44, w: 88, y: 6, h: 300 });
  }

  tick(): void {
    this.savePrev();
    this.activeHit = null;
    this.rig.tick();
    if (this.flash > 0) this.flash--;
    if (this.hitstop > 0) { this.hitstop--; this.jitter ^= 1; this.visual(); return; }
    if (this.comboTimer > 0 && --this.comboTimer === 0) { this.comboHits = 0; this.totalDamage = 0; }

    if (this.z > 0 || this.vz > 0) {
      this.vz -= COMBAT.juggle.gravity / 60;
      this.z += this.vz / 60;
      if (this.z <= 0) { this.z = 0; this.vz = 0; this.world.effects.dust(this.x, (this.y - this.baseZ), 5, 50); this.world.effects.shock(this.x, (this.y - this.baseZ), 0.7); }
    }
    this.vx = approach(this.vx, 0, 2400 / 60);
    this.move(1 / 60);

    if (this.downTimer > 0) {
      if (this.z === 0 && --this.downTimer === 0) this.hitstunLeft = 0;
    } else if (this.hitstunLeft > 0) {
      this.hitstunLeft--;
    } else {
      // vuelve suavemente a su sitio (para poder probar el alcance una y otra vez)
      this.x += (this.homeX - this.x) * 0.06;
      this.y += (this.homeY - this.y) * 0.06;
    }
    this.wob *= 0.86;
    this.visual();
  }

  receiveHit(h: HitData, _from: Fighter): boolean {
    if (!this.canBeHit()) return false;
    this.lastHit = h;
    this.totalDamage += h.damage;
    this.comboHits++;
    this.comboTimer = 75;
    this.hitstop = victimHitstop(h, FEEL.hitstopScale, false);
    this.hitstunLeft = h.hitstun;
    this.facing = h.dir > 0 ? -1 : 1;
    this.vx = h.dir * h.knockbackX;
    this.wob = 1;
    this.flash = 3;
    if (h.knockbackY > 0) this.vz = h.knockbackY * (h.knockdown ? COMBAT.juggle.downLaunchMul : COMBAT.juggle.launchMul);
    if (h.knockdown) this.downTimer = 46;
    this.world.effects.damageText(this.x, this.y - this.z - 270, `${h.damage}`, h.level === 'finisher' ? '#7fd4ff' : '#ffe14d');
    return true;
  }

  debugLines(): string[] {
    const h = this.lastHit;
    return [
      `DUMMY  combo ${this.comboHits}  dmg total ${this.totalDamage}`,
      h ? `ÚLTIMO ${h.attackId} dmg ${h.damage} stun ${h.hitstun} stop ${h.hitstop} kb ${h.knockbackX}/${h.knockbackY}` : 'ÚLTIMO -',
    ];
  }

  private visual(): void {
    const fx = newFx();
    if (this.downTimer > 0) {
      const t = Math.min(1, (46 - this.downTimer) / 8);
      fx.rot = -88 * (this.z > 0 ? 0.5 : t);
    } else {
      fx.rot = -22 * this.wob * (this.hitstunLeft > 0 ? 1 : 0.5) + Math.sin(this.wob * 18) * 2;
      fx.ox = -8 * this.wob;
    }
    if (this.flash > 0) fx.tint = 0xffffff;
    this.fx = fx;
  }
}
