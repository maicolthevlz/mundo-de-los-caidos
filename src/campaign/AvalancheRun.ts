import Phaser from 'phaser';
import type { HitData } from '../config/types';
import type { Fighter } from '../core/Fighter';
import { GAME_H } from '../config/gameConfig';
import { artKey } from './art/provisional';
import { drawCampaignCel } from './art/loader';
import type { CampaignLayer } from './CampaignLayer';
import type { ElevatorHost } from './ElevatorRide';

// =====================================================================
//  Operación Campaña Legendaria · N2 · LA AVALANCHA (persecución horizontal).
//
//  Un frente de nieve baja por la ladera detrás del protagonista. Corre por
//  tramos con grietas de hielo y bloques que caen (anunciados por su sombra);
//  los combates del camino son REFUGIOS: mientras quedan enemigos, la
//  avalancha choca contra las rocas y espera (nunca se suman presión y pelea).
//  El frente ajusta su velocidad a la distancia (presión constante, sin
//  injusticia). Si te alcanza: daño y te escupe hacia delante; si no queda
//  vida, la muerte normal (se reanuda desde el checkpoint de la avalancha).
// =====================================================================

export interface AvalancheStage { id: string; label: string; from: number; speed: number }
export interface AvalancheDef {
  id: string;
  /** Inicio del recorrido (el frente arranca por detrás) y meta. */
  x0: number; x1: number;
  /** El protagonista la dispara al cruzar esta x (sin enemigos vivos). */
  trigger: number;
  stages: AvalancheStage[];
  /** Bloques de hielo: cada cuánto cae uno delante del protagonista (ms). */
  boulderEvery?: number;
  intro?: string;
}

type Phase = 'idle' | 'intro' | 'run' | 'escape' | 'done';
const CATCH_DMG = 18;
const BOULDER_DMG = 12;

export class AvalancheRun {
  phase: Phase = 'idle';
  wall = 0;
  private t = 0;
  private stage = 0;
  private elapsed = 0;
  private sheltered = false;
  private shelterGrace = 0;
  private catchCool = 0;
  private boulderT = 0;
  private deadHold = false;
  private rumbleT = 0;
  private body: Phaser.GameObjects.Graphics | null = null;
  private front: Phaser.GameObjects.TileSprite | null = null;
  private boulders: { x: number; y: number; t: number; img: Phaser.GameObjects.Image; warn: Phaser.GameObjects.Graphics }[] = [];
  readonly log: string[] = [];
  readonly metrics = { startedAt: 0, endedAt: 0, catches: 0, boulderHits: 0, shelters: 0, stageTimes: [] as number[], hpLost: 0 };

  constructor(private host: ElevatorHost & { fighters: Fighter[]; checkpoint: (id: string) => void; hurt: (dmg: number, lethal: boolean) => void; encounterActive?: () => boolean },
    private layer: CampaignLayer, readonly def: AvalancheDef, done: boolean) {
    if (done) this.phase = 'done';
    void this.layer;
  }

  get active(): boolean { return this.phase === 'intro' || this.phase === 'run' || this.phase === 'escape'; }

  tick(dtMs: number): boolean {
    const k = this.host.player(), d = this.def;
    if (this.phase === 'done') return false;
    if (this.phase === 'idle') {
      if (k.x >= d.trigger && k.x <= d.x1 && this.host.enemiesAlive() === 0 && !this.host.encounterActive?.() && !k.dead) this.start();
      return false;
    }
    this.t += dtMs; this.elapsed += dtMs;
    this.render(dtMs);
    if (this.phase === 'intro') {
      this.wall += 60 * dtMs / 1000; // asoma por la ladera
      if (this.t > 2400) { this.phase = 'run'; this.t = 0; this.host.banner(d.stages[0].label); this.metrics.stageTimes.push(0); }
      return false;
    }
    if (this.phase === 'escape') {
      if (this.body) this.body.setAlpha(Math.max(0, 1 - this.t / 1500));
      if (this.front) this.front.setAlpha(Math.max(0, 1 - this.t / 1500));
      if (this.t > 1600) { this.finish(); return true; }
      return false;
    }
    // ---- carrera
    if (k.dead) { this.deadHold = true; return false; }
    if (this.deadHold) { this.deadHold = false; this.wall = Math.min(this.wall, k.x - 900); this.log.push(`reaparece:${Math.round(k.x)}:${Math.round(this.wall)}`); }
    this.advanceStage(k);
    const st = d.stages[this.stage];
    // Refugio: hay enemigos vivos o un encuentro del nivel en curso (entre oleadas la cuenta baja a 0 un instante).
    const enemies = this.host.enemiesAlive();
    if (enemies > 0 || this.host.encounterActive?.()) {
      if (!this.sheltered) {
        this.sheltered = true; this.metrics.shelters++; this.host.banner('¡REFUGIO! · LA AVALANCHA CHOCA CONTRA LAS ROCAS'); this.log.push(`refugio:${Math.round(this.wall)}:${Math.round(this.host.ctx.cam.scrollX)}:${Math.round(k.x)}`);
        // Se estrella contra las rocas por DETRÁS de la arena: los que entran por la izquierda pelean, no quedan sepultados.
        this.wall = Math.min(this.wall, this.host.ctx.cam.scrollX - 420);
        this.host.ctx.cam.hit(7, 22, 0); this.host.ctx.sfx.play('wall');
      }
    } else if (this.sheltered) {
      this.sheltered = false; this.shelterGrace = 1800; this.wall = Math.min(this.wall, k.x - 650);
      this.host.banner('¡SIGUE CORRIENDO!'); this.host.ctx.sfx.play('distantThunder'); this.log.push('sale-refugio');
    }
    if (this.shelterGrace > 0) this.shelterGrace -= dtMs;
    const gap = k.x - this.wall;
    let speed = this.sheltered ? 0 : this.shelterGrace > 0 ? st.speed * 0.35 : st.speed * Math.max(0.6, Math.min(1.8, gap / 520));
    if (gap > 1100 && !this.sheltered) speed = st.speed * (this.shelterGrace > 0 ? 1 : 2.4); // nunca queda fuera de juego: se acerca rápido si te alejas mucho
    this.wall += speed * dtMs / 1000;
    if (!this.sheltered) this.bury();
    if (!this.sheltered) this.boulderTick(dtMs, k);
    this.updateBoulders(dtMs, k);
    if (this.catchCool > 0) this.catchCool -= dtMs;
    if (!k.dead && !this.sheltered && k.x < this.wall + 20 && this.catchCool <= 0) this.caught(k);
    this.rumbleT -= dtMs;
    if (this.rumbleT <= 0 && !this.sheltered) { this.rumbleT = 2600; this.host.ctx.sfx.play('infernalRumble'); this.host.ctx.cam.hit(2, 20, 0); }
    if (k.x >= d.x1 && !k.dead) this.escape();
    return false;
  }

  private start(): void {
    const s = this.host.scene, d = this.def, k = this.host.player();
    this.phase = 'intro'; this.t = 0; this.elapsed = 0; this.log.push('inicio');
    this.wall = Math.min(d.x0, k.x) - 1100;
    this.host.checkpoint(d.id);
    this.body = s.add.graphics().setDepth(4990);
    this.front = s.add.tileSprite(0, 0, 360, GAME_H + 200, artKey('avalanche_front')).setOrigin(0.62, 0).setDepth(4991);
    this.host.banner(d.intro ?? '¡AVALANCHA! · ¡CORRE!');
    this.host.ctx.cam.hit(8, 26, 0); this.host.ctx.sfx.play('infernalRumble');
  }

  private advanceStage(k: Fighter): void {
    const d = this.def;
    while (this.stage + 1 < d.stages.length && k.x >= d.stages[this.stage + 1].from) {
      this.stage++;
      this.metrics.stageTimes.push(Math.round(this.elapsed / 100) / 10);
      this.host.banner(d.stages[this.stage].label); this.log.push(`tramo:${d.stages[this.stage].id}`);
    }
  }

  /** Lo que alcanza el frente queda sepultado (enemigos incluidos). */
  private bury(): void {
    for (const f of this.host.fighters) {
      if (f.team !== 'enemy' || f.dead) continue;
      if (f.x < this.wall - 10 && f.x > this.def.x0 - 2000) {
        f.hp = 0; f.dead = true; (f as Fighter & { removeMe?: boolean }).removeMe = true;
        this.host.ctx.effects.dust(f.x, f.y, 10, 90); this.log.push('enemigo:sepultado');
      }
    }
  }

  private caught(k: Fighter): void {
    this.metrics.catches++; this.catchCool = 2400; this.log.push('alcanzado');
    const lethal = k.hp <= CATCH_DMG;
    this.metrics.hpLost += Math.min(k.hp, CATCH_DMG);
    this.host.hurt(CATCH_DMG, lethal);
    this.host.scene.cameras.main.flash(240, 230, 240, 255);
    this.host.ctx.cam.hit(6, 14, 0); this.host.ctx.sfx.play('explode');
    if (lethal) return;
    // La nieve te escupe hacia delante (sin caer en una grieta: se busca suelo firme) y el frente retrocede.
    let nx = k.x + 320;
    for (let i = 0; i < 8 && this.layer.floorAt(nx, k.y, 0) < -100; i++) nx += 60;
    k.x = k.prevX = nx; k.z = k.prevZ = 0; k.vx = k.vz = 0; k.invuln = Math.max(k.invuln, 75);
    this.wall = k.x - 640;
  }

  private boulderTick(dtMs: number, k: Fighter): void {
    this.boulderT += dtMs;
    const every = this.def.boulderEvery ?? 2300;
    if (this.boulderT < every) return;
    this.boulderT = 0;
    const s = this.host.scene;
    // Cae donde ESTARÁS en ~1 s (lectura de la sombra): correr a ciegas no basta, hay que mirar el suelo.
    const x = k.x + Math.max(0, k.vx) * 0.95 + 160 + Math.random() * 220, y = Math.max(800, Math.min(990, k.y + (Math.random() - 0.5) * 140));
    if (this.layer.floorAt(x, y, 0) < -100) return; // nunca sobre una grieta
    const warn = s.add.graphics().setDepth(y - 2);
    const img = s.add.image(x, y - 900, artKey('ice_boulder')).setOrigin(0.5, 0.85).setDepth(y + 1).setAngle(Math.random() * 360);
    this.boulders.push({ x, y, t: 0, img, warn });
    this.host.ctx.sfx.play('tell');
  }

  private updateBoulders(dtMs: number, k: Fighter): void {
    const FALL = 1000;
    for (const b of [...this.boulders]) {
      b.t += dtMs;
      const q = Math.min(1, b.t / FALL);
      drawCampaignCel(b.img, 'ice_boulder', q, 'progress');
      b.warn.clear().fillStyle(0x0b1830, 0.25 + 0.35 * q).fillEllipse(b.x, b.y, 60 + 80 * q, 18 + 18 * q).lineStyle(3, 0xbfe4ff, 0.5 + 0.5 * Math.sin(b.t / 50)).strokeEllipse(b.x, b.y, 150, 38);
      b.img.setY(b.y - 900 * (1 - q * q)).setAngle(b.img.angle + dtMs * 0.2);
      if (q < 1) continue;
      // impacto: estalla en fragmentos de hielo
      this.host.ctx.effects.debris(b.x, b.y - 30, 1, 3); this.host.ctx.effects.debris(b.x, b.y - 30, -1, 3);
      this.host.ctx.effects.dust(b.x, b.y, 8, 70); this.host.ctx.cam.hit(3, 8, 0); this.host.ctx.sfx.play('wall');
      if (!k.dead && Math.abs(k.x - b.x) < 78 && Math.abs(k.y - b.y) < 44 && k.z + k.baseZ < 130 && k.invuln <= 0) {
        const hit: HitData = { damage: BOULDER_DMG, hitstun: 20, hitstop: 5, knockbackX: 70, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: 4, frames: 8 },
          dir: k.x >= b.x ? 1 : -1, px: b.x, py: 120, attackId: 'ICE_BOULDER', radial: true };
        k.receiveHit(hit, k); this.metrics.boulderHits++; this.log.push('bloque:golpe');
      }
      for (const f of this.host.fighters) if (f.team === 'enemy' && !f.dead && Math.abs(f.x - b.x) < 78 && Math.abs(f.y - b.y) < 44) { f.hp = Math.max(0, f.hp - 30); if (f.hp === 0) { f.dead = true; (f as Fighter & { removeMe?: boolean }).removeMe = true; } }
      b.img.destroy(); b.warn.destroy(); this.boulders.splice(this.boulders.indexOf(b), 1);
    }
  }

  private escape(): void {
    this.phase = 'escape'; this.t = 0; this.metrics.endedAt = Math.round(this.elapsed / 100) / 10; this.log.push('escape');
    this.host.banner('¡SOBREVIVISTE A LA AVALANCHA!'); this.host.ctx.sfx.play('victory');
    for (const b of this.boulders) { b.img.destroy(); b.warn.destroy(); } this.boulders = [];
  }

  private finish(): void { this.cleanup(); this.phase = 'done'; this.log.push('fin'); }

  private render(dtMs: number): void {
    const cam = this.host.scene.cameras.main;
    const left = cam.scrollX - 60, top = cam.scrollY - 100, h = GAME_H + 200;
    if (this.body) {
      this.body.clear();
      if (this.wall > left) {
        const w = Math.max(0, this.wall - left - 40);
        this.body.fillGradientStyle(0xdfe9f8, 0xeef4fd, 0xa8bedb, 0xc9d8ec, 0.97).fillRect(left, top, w, h);
        // nubes de nieve que ruedan dentro del frente (volumen, no un plano)
        const t = this.elapsed / 1000;
        for (let i = 0; i < 12; i++) {
          const yy = top + ((i * 97 + t * 160) % h), xx = this.wall - 150 - (i % 4) * 90 + Math.sin(t * 2 + i) * 20, rr = 70 + (i % 3) * 30;
          if (xx < left - rr) continue;
          this.body.fillStyle(0x8ea6c8, 0.22).fillCircle(xx + 14, yy + 18, rr).fillStyle(0xf8fbff, 0.55).fillCircle(xx, yy, rr);
        }
        // ventisca delante del frente: arranca bajo las bolas (opacas) y se desvanece hacia la derecha, sin bordes duros
        this.body.fillGradientStyle(0xffffff, 0xffffff, 0xffffff, 0xffffff, 0.32, 0, 0.32, 0).fillRect(this.wall - 20, top, 420, h);
      }
    }
    if (this.front) {
      drawCampaignCel(this.front, 'avalanche_front', this.elapsed);
      this.front.setPosition(this.wall, top);
      this.front.tilePositionY -= dtMs * 0.5;
      this.front.tilePositionX += dtMs * 0.05;
      this.front.setVisible(this.wall > left - 200);
    }
    if (this.phase === 'run' && Math.random() < 0.5 && this.wall > left) {
      const y = cam.scrollY + Math.random() * GAME_H;
      this.host.ctx.effects.parts.emit({ tex: 'fx_spark', x: this.wall + 20, y, vx: 260 + Math.random() * 220, vy: (Math.random() - 0.3) * 80, grav: 40, ms: 900, s0: 0.9, s1: 0.3, a0: 0.9, a1: 0, tint: 0xf2f8ff, add: false, depth: 4992 });
    }
  }

  private cleanup(): void {
    this.body?.destroy(); this.body = null; this.front?.destroy(); this.front = null;
    for (const b of this.boulders) { b.img.destroy(); b.warn.destroy(); } this.boulders = [];
  }

  state(): object {
    return { id: this.def.id, phase: this.phase, wall: Math.round(this.wall), stage: this.def.stages[this.stage]?.id, sheltered: this.sheltered, metrics: this.metrics, log: this.log.slice(-60) };
  }

  destroy(): void { this.cleanup(); }
}
