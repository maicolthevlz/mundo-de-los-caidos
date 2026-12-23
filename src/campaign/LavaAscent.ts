import Phaser from 'phaser';
import type { EnemyId } from '../config/enemyDefs';
import type { HitData } from '../config/types';
import type { Fighter } from '../core/Fighter';
import { GAME_H, GAME_W } from '../config/gameConfig';
import { artKey } from './art/provisional';
import { drawCampaignCel, finalArt, frameKey } from './art/loader';
import type { CampaignLayer, LivePlatform } from './CampaignLayer';
import type { ElevatorHost } from './ElevatorRide';

// =====================================================================
//  Operación Campaña Legendaria · N4 §49 · GRAN ESCAPE DE LAVA ASCENDENTE.
//
//  Un pozo vertical: la lava sube desde abajo y consume lo que alcanza. Cada
//  plataforma reacciona a su contacto en orden — se CALIENTA (tinte), se
//  AGRIETA (tile incandescente), se HUNDE con la lava, ARDE (brasas) y se
//  FRAGMENTA (escombros) hasta desaparecer: nunca se limita a perder opacidad.
//  La velocidad depende del tramo y de la distancia al protagonista (presión
//  constante sin injusticia). Las zonas seguras congelan la lava hasta resolver
//  su mecanismo. Tocar la lava = daño fuerte y reinicio del tramo; si no queda
//  vida, la muerte normal (continuar desde el checkpoint del escape).
// =====================================================================

export interface LavaStage {
  id: string; label: string;
  /** Plataforma de reinicio del tramo (y desde la que empieza). */
  restart: string;
  /** Velocidad base de la lava (px/s). */
  speed: number;
  /** Zona segura: la lava espera bajo esta plataforma hasta que se resuelva el acertijo. */
  holdUntil?: { puzzle: string; under: string };
  spawns?: { kind: EnemyId; on: string; delay?: number }[];
  eruptions?: { x: number; period: number; phase?: number }[];
}
export interface LavaAscentDef {
  id: string; x0: number; x1: number; camX: number;
  /** El protagonista dispara la secuencia al cruzar esta x (sin enemigos vivos). */
  trigger: number;
  /** Plataformas del pozo (se muestran al empezar; se ocultan al terminar). */
  platforms: string[];
  /** Plataforma de salida (llegar = escape). */
  exit: string;
  /** Punto de suelo donde sigue el nivel al salir. */
  exitX: number;
  /** Zona de cámara vertical que activa. */
  cameraZone: string;
  /** Foso de lava del pozo (activo solo durante la secuencia). */
  pit: string;
  /** Nivel inicial de la lava (por debajo del suelo del pozo). */
  startLava: number;
  stages: LavaStage[];
  /** Tema visual: lava (por defecto) o vacío (la realidad se desintegra). */
  theme?: 'lava' | 'void';
  /** Rótulo de arranque. */
  intro?: string;
}

type Phase = 'idle' | 'intro' | 'climb' | 'fail' | 'escape' | 'done';
const REF_Y = 900; // profundidad de referencia del pozo (centro de la banda de las plataformas)
const LAVA_SURFACE = 'lava_flow';

export class LavaAscent {
  phase: Phase = 'idle';
  lava: number;
  private t = 0;
  private stage = 0;
  private best = 0;
  private sinkT = new Map<string, number>();
  private jets: { x: number; period: number; phase: number; img: Phaser.GameObjects.Image; hit: boolean; state: string }[] = [];
  private shaft: Phaser.GameObjects.TileSprite | null = null;
  private surf: Phaser.GameObjects.TileSprite | null = null;
  private animateSurface = false;
  private body: Phaser.GameObjects.Graphics | null = null;
  private glow: Phaser.GameObjects.Graphics | null = null;
  private spawned = new Set<string>();
  private deadHold = false;
  /** Tiempo de juego de la secuencia (ms, reloj de simulación). */
  private elapsed = 0;
  private hidden: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; f: Fighter }[] = [];
  readonly log: string[] = [];
  /** Métricas reales del recorrido (para el informe; no afectan al juego). */
  readonly metrics = { startedAt: 0, endedAt: 0, fails: 0, stageTimes: [] as number[], hpLost: 0 };

  constructor(private host: ElevatorHost & { fighters: Fighter[]; checkpoint: (id: string) => void; hurt: (dmg: number, lethal: boolean) => void },
    private layer: CampaignLayer, readonly def: LavaAscentDef, done: boolean) {
    this.lava = def.startLava;
    for (const id of def.platforms) { const p = layer.platform(id); if (p) layer.remove(p, false); layer.dormant.add(id); }
    if (done) this.phase = 'done';
  }

  get active(): boolean { return this.phase === 'intro' || this.phase === 'climb' || this.phase === 'fail' || this.phase === 'escape'; }

  tick(dtMs: number): boolean {
    const k = this.host.player(), d = this.def;
    if (this.phase === 'done') return false;
    if (this.phase === 'idle') {
      if (k.x >= d.trigger && k.x <= d.x1 && this.host.enemiesAlive() === 0 && !(this.host as { encounterActive?: () => boolean }).encounterActive?.() && !k.dead) this.start();
      return false;
    }
    this.t += dtMs; this.elapsed += dtMs;
    this.render(dtMs);
    if (this.phase === 'intro') { if (this.t > 2200) { this.phase = 'climb'; this.t = 0; this.host.banner(d.stages[0].label); this.metrics.stageTimes.push(0); } return false; }
    if (this.phase === 'fail') { if (this.t > 900) this.restartStage(); return false; }
    if (this.phase === 'escape') { if (this.t > 1700) { this.finish(); return true; } return false; }
    // ---- escalada
    // Muerte (sin vida tras tocar la lava u otro daño): la lava se congela; al reaparecer, se reinicia el tramo.
    if (k.dead) { this.deadHold = true; return false; }
    if (this.deadHold) { this.deadHold = false; this.restartStage(); return false; }
    const abs = k.z + k.baseZ;
    this.best = Math.max(this.best, k.baseZ);
    this.advanceStage();
    const st = d.stages[this.stage];
    let speed = st.speed * Math.max(0.55, Math.min(1.7, (abs - this.lava) / 360));
    if (st.holdUntil && !this.layer.solved.has(st.holdUntil.puzzle)) {
      const under = this.layer.platform(st.holdUntil.under);
      if (under && this.lava >= under.def.top - 240) speed = 0; // zona segura: la lava espera
    }
    this.lava += speed * dtMs / 1000;
    this.consume(dtMs);
    this.eruptions(dtMs, k);
    this.burnEnemies();
    if (!k.dead && abs < this.lava + 6) this.fail();
    const exit = this.layer.platform(d.exit);
    if (exit && k.z <= 0 && Math.abs(k.baseZ - exit.top) < 4) this.escape();
    return false;
  }

  private start(): void {
    const s = this.host.scene, d = this.def;
    this.phase = 'intro'; this.t = 0; this.elapsed = 0; this.metrics.startedAt = 0; this.log.push('inicio');
    this.host.checkpoint(d.id);
    this.host.lockCamera(d.camX);
    const zone = this.layer.camZones.find((z) => z.id === d.cameraZone); if (zone) zone.off = false;
    for (const id of d.platforms) { this.layer.dormant.delete(id); const p = this.layer.platform(id); if (p && (!p.def.hidden || this.layer.unlocked.has(id))) this.layer.show(p); }
    for (const pit of this.layer.pits) if (pit.def.id === d.pit) pit.def.off = false;
    // Lo que hay en el suelo del pozo (altar, brasero) sigue siendo obstáculo y la lava lo cubre al subir.
    const voidT = d.theme === 'void';
    this.shaft = s.add.tileSprite(0, 0, GAME_W, GAME_H, artKey(voidT ? 'voidshaft_wall' : 'hellshaft_wall')).setOrigin(0).setScrollFactor(0).setDepth(755).setAlpha(0);
    this.glow = s.add.graphics().setDepth(756);
    this.body = s.add.graphics().setDepth(5000);
    const id = voidT ? 'void_flow' : LAVA_SURFACE;
    const frames = finalArt(id)?.frames ?? [];
    this.animateSurface = !!frames.length && frames.every((_, index) => s.textures.exists(frameKey(id, index)));
    const legacyLava = !voidT && !this.animateSurface && s.textures.exists('arcade_v2_lava-superficie-a');
    const surfaceKey = legacyLava ? 'arcade_v2_lava-superficie-a' : artKey(id);
    this.surf = s.add.tileSprite(d.camX - 40, 0, GAME_W + 80, 90, surfaceKey).setOrigin(0, 0.5).setDepth(5001);
    if (legacyLava) this.surf.setTileScale(0.42);
    s.tweens.add({ targets: this.shaft, alpha: 1, duration: 1200 });
    this.host.banner(d.intro ?? '¡EL POZO SE INUNDA DE LAVA! · SUBE');
    this.host.ctx.cam.hit(6, 18, 0); this.host.ctx.sfx.play('infernalRumble');
    for (const st of d.stages) for (const j of st.eruptions ?? [])
      this.jets.push({ x: j.x, period: j.period, phase: j.phase ?? 0, img: s.add.image(j.x, 0, artKey('lava_jet')).setOrigin(0.5, 1).setDepth(5002).setVisible(false), hit: false, state: 'idle' });
  }

  private advanceStage(): void {
    const d = this.def;
    while (this.stage + 1 < d.stages.length) {
      const next = this.layer.platform(d.stages[this.stage + 1].restart);
      if (!next || this.best < next.def.top - 2) break;
      this.stage++;
      this.metrics.stageTimes.push(Math.round(this.elapsed / 100) / 10);
      this.host.banner(d.stages[this.stage].label); this.log.push(`tramo:${d.stages[this.stage].id}`);
      // Respiro: la zona segura que abre cada tramo devuelve algo de vida (una sola vez por tramo).
      const k = this.host.player();
      if (!k.dead) { const gain = Math.min(25, k.maxHp - k.hp); if (gain > 0) { k.hp += gain; this.host.ctx.effects.damageText(k.x, k.y - k.baseZ - 320, `+${gain}`, '#9dff9a'); this.host.ctx.sfx.play('heal'); this.log.push(`respiro:+${gain}`); } }
    }
    const st = d.stages[this.stage];
    for (const sp of st.spawns ?? []) {
      const key = `${st.id}:${sp.on}:${sp.kind}`;
      if (this.spawned.has(key)) continue;
      this.spawned.add(key);
      this.host.scene.time.delayedCall(sp.delay ?? 0, () => {
        const p = this.layer.platform(sp.on); if (!p || !p.active || this.phase !== 'climb') return;
        const e = this.host.spawn(sp.kind, p.x + p.def.w / 2, (p.y0 + p.y1) / 2, 'smoke');
        e.baseZ = e.prevBaseZ = p.top; this.log.push(`enemigo:${sp.kind}@${sp.on}`);
      });
    }
  }

  /** Las plataformas que alcanza la lava: calor → grietas → hundimiento + brasas → fragmentos → desaparición. */
  private consume(dtMs: number): void {
    const e = this.host.ctx.effects;
    for (const id of this.def.platforms) {
      const p = this.layer.platform(id); if (!p || !p.active) continue;
      const gap = p.def.top - this.lava;
      if (gap > 150) { if (!this.sinkT.has(id)) this.layer.skin(p, 'normal'); continue; }
      const vd = this.def.theme === 'void', hue = vd ? 0xa070ff : 0xff7a4a;
      if (gap > 60) { this.layer.skin(p, 'hot', 1 - (gap - 60) / 90, hue); continue; }
      this.layer.skin(p, vd ? 'hot' : 'cracked', 1, hue);
      if (gap > 12) { if (Math.random() < 0.08) e.dust(p.x + Math.random() * p.def.w, p.y1 - p.top, 1, 20); continue; }
      const t = (this.sinkT.get(id) ?? 0) + dtMs; this.sinkT.set(id, t);
      this.layer.setTop(p, Math.min(p.top, this.lava - 4)); // se hunde con la lava
      if (Math.random() < 0.35) this.host.ctx.effects.parts.emit({ tex: 'fx_spark', x: p.x + Math.random() * p.def.w, y: p.y1 - p.top - 6, vx: (Math.random() - 0.5) * 60, vy: -120 - Math.random() * 160, grav: -40, ms: 700, s0: 0.5, s1: 0.1, a0: 1, a1: 0, tint: 0xffa040, add: true, depth: 5003 }); // combustión: brasas
      if (t > 1100) { this.layer.remove(p, true); this.sinkT.delete(id); this.host.ctx.sfx.play('woodBreak'); this.log.push(`consumida:${id}`); }
    }
  }

  private eruptions(dtMs: number, k: Fighter): void {
    for (const j of this.jets) {
      const st = this.def.stages[this.stage];
      const mine = (st.eruptions ?? []).some((q) => q.x === j.x);
      if (!mine) { j.img.setVisible(false); j.state = 'idle'; continue; }
      const c = ((this.t + j.phase) % j.period) / j.period;
      const warn = c > 0.62 && c < 0.8, burst = c >= 0.8;
      const surfY = REF_Y - this.lava;
      if (warn) { if (j.state !== 'warn') { j.state = 'warn'; j.hit = false; this.host.ctx.sfx.play('tell'); } this.glow?.fillStyle(0xffe08a, 0.25 + 0.25 * Math.sin(this.t / 60)).fillEllipse(j.x, surfY, 120, 26); }
      if (burst) {
        if (j.state !== 'burst') { j.state = 'burst'; this.host.ctx.sfx.play('explode'); this.host.ctx.cam.hit(2, 6, 0); }
        const q = (c - 0.8) / 0.2, h = 560 * Math.sin(Math.PI * Math.min(1, q * 1.2));
        drawCampaignCel(j.img, 'lava_jet', q, 'progress');
        j.img.setVisible(true).setPosition(j.x, surfY + 20).setDisplaySize(110, Math.max(10, h));
        const abs = k.z + k.baseZ;
        if (!j.hit && !k.dead && Math.abs(k.x - j.x) < 58 && abs >= this.lava - 10 && abs <= this.lava + h - 40 && k.invuln <= 0) {
          j.hit = true;
          // Tambaleo sin derribo ni empuje fuera de la plataforma: un error no debe encadenar un segundo castigo.
          const hit: HitData = { damage: 10, hitstun: 22, hitstop: 5, knockbackX: 60, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: 4, frames: 8 },
            dir: k.x >= j.x ? 1 : -1, px: k.x, py: 120, attackId: 'LAVA_JET', radial: true };
          k.receiveHit(hit, k); this.log.push('erupcion:golpe');
        }
      } else { j.img.setVisible(false); if (!warn) j.state = 'idle'; }
    }
  }

  private burnEnemies(): void {
    for (const f of this.host.fighters) {
      if (f.team !== 'enemy' || f.dead) continue;
      if (f.z + f.baseZ < this.lava + 4 && f.x > this.def.x0 - 100 && f.x < this.def.x1 + 100) {
        f.hp = 0; f.dead = true; (f as Fighter & { removeMe?: boolean }).removeMe = true;
        this.host.ctx.effects.dust(f.x, REF_Y - this.lava, 8, 80); this.log.push('enemigo:ardido');
      }
    }
  }

  private fail(): void {
    const k = this.host.player();
    this.metrics.fails++; this.log.push(`fallo:tramo${this.stage}`);
    const LAVA_DMG = 20;
    const lethal = k.hp <= LAVA_DMG;
    this.metrics.hpLost += Math.min(k.hp, LAVA_DMG);
    this.host.hurt(LAVA_DMG, lethal);
    this.host.ctx.sfx.play('explode'); this.host.ctx.cam.hit(6, 12, 0);
    if (lethal) { this.phase = 'climb'; return; } // muerte normal: continuar reanuda en el checkpoint del escape
    this.phase = 'fail'; this.t = 0;
    this.host.scene.cameras.main.flash(260, 255, 120, 40);
  }

  /** Reinicio del tramo: plataformas restauradas por encima de la lava y protagonista en la de reinicio. */
  private restartStage(): void {
    const d = this.def, st = d.stages[this.stage], k = this.host.player();
    const rp = this.layer.platform(st.restart)!;
    this.lava = rp.def.top - 420;
    for (const id of d.platforms) { const p = this.layer.platform(id); if (p && (!p.def.hidden || this.layer.unlocked.has(id)) && p.def.top > this.lava + 30 && !p.active) this.layer.show(p); }
    this.layer.show(rp);
    k.x = k.prevX = rp.def.x + rp.def.w / 2; k.y = k.prevY = (rp.def.y0 + rp.def.y1) / 2;
    k.baseZ = k.prevBaseZ = rp.def.top; k.z = k.prevZ = 0; k.vx = k.vy = k.vz = 0; k.invuln = Math.max(k.invuln, 90);
    this.sinkT.clear();
    // Los enemigos del tramo vuelven a su nido: el reinicio no hereda una pelea a medias.
    for (const f of this.host.fighters) if (f.team === 'enemy' && !f.dead && f.x > d.x0 - 100 && f.x < d.x1 + 100) { f.hp = 0; f.dead = true; (f as Fighter & { removeMe?: boolean }).removeMe = true; }
    for (const key of [...this.spawned]) if (key.startsWith(`${st.id}:`)) this.spawned.delete(key);
    this.phase = 'climb'; this.t = 0; this.log.push(`reinicio:${st.id}`);
  }

  private escape(): void {
    this.phase = 'escape'; this.t = 0; this.metrics.endedAt = Math.round(this.elapsed / 100) / 10; this.log.push('escape'); // segundos de juego
    this.host.banner('¡ESCAPASTE DEL POZO!'); this.host.ctx.sfx.play('victory');
  }

  private finish(): void {
    const s = this.host.scene, d = this.def, k = this.host.player();
    s.cameras.main.fadeOut(350, 0, 0, 0);
    s.time.delayedCall(360, () => {
      for (const id of d.platforms) { const p = this.layer.platform(id); if (p) this.layer.remove(p, false); this.layer.dormant.add(id); }
      const zone = this.layer.camZones.find((z) => z.id === d.cameraZone); if (zone) zone.off = true;
      for (const pit of this.layer.pits) if (pit.def.id === d.pit) pit.def.off = true;
      k.x = k.prevX = d.exitX; k.y = k.prevY = 900; k.baseZ = k.prevBaseZ = 0; k.z = k.prevZ = 0; k.vx = k.vy = k.vz = 0;
      this.host.ctx.cam.verticalTarget = null;
      this.host.lockCamera(null);
      for (const h of this.hidden) { if (!h.f.dead) { h.img.setVisible(true); h.shadow.setVisible(true); } }
      this.hidden = [];
      this.cleanup();
      s.cameras.main.fadeIn(450, 0, 0, 0);
    });
    this.phase = 'done'; this.log.push('fin');
  }

  private render(dtMs: number): void {
    const cam = this.host.scene.cameras.main, d = this.def;
    if (this.shaft) { this.shaft.tilePositionY = cam.scrollY * 0.55; this.shaft.tilePositionX = cam.scrollX * 0.2; }
    const surfY = REF_Y - this.lava;
    this.glow?.clear();
    const gc = this.def.theme === 'void' ? 0x8a6aff : 0xff5a1a;
    if (this.glow && this.phase !== 'idle') this.glow.fillGradientStyle(gc, gc, gc, gc, 0, 0, 0.35, 0.35).fillRect(d.camX - 40, surfY - 380, GAME_W + 80, 380);
    if (this.surf) {
      if (this.animateSurface) drawCampaignCel(this.surf, d.theme === 'void' ? 'void_flow' : LAVA_SURFACE, this.elapsed);
      this.surf.setY(surfY);
      this.surf.tilePositionX += dtMs * 0.03;
    }
    const vd = this.def.theme === 'void';
    if (this.body) { this.body.clear(); this.body.fillGradientStyle(vd ? 0x3a2470 : 0xd2420f, vd ? 0x3a2470 : 0xd2420f, vd ? 0x08051a : 0x5a0f05, vd ? 0x08051a : 0x5a0f05, 1).fillRect(d.camX - 40, surfY + 30, GAME_W + 80, Math.max(0, cam.scrollY + GAME_H + 40 - (surfY + 30))); }
  }

  private cleanup(): void {
    this.shaft?.destroy(); this.shaft = null; this.surf?.destroy(); this.surf = null;
    this.body?.destroy(); this.body = null; this.glow?.destroy(); this.glow = null;
    for (const j of this.jets) j.img.destroy(); this.jets = [];
  }

  state(): object {
    return { id: this.def.id, phase: this.phase, lava: Math.round(this.lava), stage: this.def.stages[this.stage]?.id, best: Math.round(this.best), metrics: this.metrics, log: this.log.slice(-60) };
  }

  destroy(): void { this.cleanup(); }
}
