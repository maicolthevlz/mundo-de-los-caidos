import Phaser from 'phaser';
import type { EnemyId } from '../config/enemyDefs';
import type { EntryKind } from '../config/types';
import type { Blocker, Fighter, WorldCtx } from '../core/Fighter';
import { GAME_H, GAME_W } from '../config/gameConfig';
import { artKey } from './art/provisional';

export interface ElevatorStage {
  /** Progreso de la subida (0–1) al que arranca el tramo. */
  at: number;
  /** Luz del hueco en este tramo (multiplica el arte). */
  tint: number;
  label?: string;
  /** Oleada: tipo, entrada y lado (L/R = desde los pisos laterales; T = cae desde arriba). */
  spawns: { kind: EnemyId; entry: EntryKind; side: 'L' | 'R' | 'T'; delay?: number }[];
}
export interface ElevatorDef {
  id: string;
  /** Plataforma de la cabina (x0–x1) y scroll de cámara bloqueado durante la subida. */
  x0: number; x1: number; camX: number;
  /** Kiba entra en la cabina a partir de esta x (y sin enemigos vivos). */
  trigger: number;
  /** Altura virtual recorrida (px) y duración mínima de la subida (ms). */
  height: number; durationMs: number;
  /** Cotas virtuales de los pisos que se cruzan (px): entran enemigos por ellos. */
  floors: number[];
  stages: ElevatorStage[];
}

export interface ElevatorHost {
  enemiesReady?(kinds: readonly EnemyId[]): boolean;
  scene: Phaser.Scene; ctx: WorldCtx; player: () => Fighter;
  fighters: Fighter[];
  spawn: (kind: EnemyId, x: number, y: number, entry: EntryKind) => Fighter;
  enemiesAlive: () => number;
  lockCamera: (x: number | null) => void;
  banner: (t: string) => void;
}

type Phase = 'idle' | 'closing' | 'ride' | 'arrive' | 'done';

/**
 * Operación Campaña Legendaria · ascensor industrial (N1 §13). Ilusión arcade clásica: la cabina queda fija en
 * pantalla y el hueco (paredes, forjados) se desplaza hacia abajo. Los luchadores no cambian de cota, así que el
 * combate funciona con la misma física y la misma IA. La subida espera a que se despeje cada oleada antes de
 * pasar el último piso; al llegar, el hueco se desvanece y el nivel sigue en superficie.
 */
export class ElevatorRide {
  phase: Phase = 'idle';
  climbed = 0;
  private t = 0;
  private stageIdx = 0;
  private readonly deckTop: Phaser.GameObjects.TileSprite;
  private readonly deckFront: Phaser.GameObjects.TileSprite;
  private readonly rails: Phaser.GameObjects.Image[] = [];
  private shaft: Phaser.GameObjects.TileSprite | null = null;
  private voids: Phaser.GameObjects.Graphics | null = null;
  private floorImgs: Phaser.GameObjects.TileSprite[] = [];
  private beacons: Phaser.GameObjects.Image[] = [];
  private walls: Blocker[] = [];
  private readonly passed = new Set<number>();
  /** Destructibles del nivel que quedan fuera de la cabina: se ocultan durante la subida (estarían flotando en el hueco). */
  private hidden: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image }[] = [];
  readonly log: string[] = [];

  constructor(private host: ElevatorHost, readonly def: ElevatorDef, done: boolean) {
    const s = host.scene, w = def.x1 - def.x0;
    this.deckTop = s.add.tileSprite(def.x0, 770, w, 250, artKey('plat_top_iron')).setOrigin(0, 0).setDepth(765);
    this.deckTop.tileScaleY = 250 / 128;
    this.deckFront = s.add.tileSprite(def.x0, 1018, w, 40, artKey('plat_front_iron')).setOrigin(0, 0).setDepth(1019);
    for (let x = def.x0 + 20; x < def.x1; x += 240) this.rails.push(s.add.image(x, 1022, artKey('rail_iron')).setOrigin(0.5, 146 / 150).setDepth(1030).setAlpha(0.88));
    if (done) this.phase = 'done';
  }

  get active(): boolean { return this.phase === 'closing' || this.phase === 'ride' || this.phase === 'arrive'; }

  tick(dtMs: number): boolean {
    const k = this.host.player(), d = this.def;
    if (this.phase === 'idle') {
      if (k.x >= d.trigger - 1800 && k.x <= d.x1) {
        const ready = this.host.enemiesReady?.(d.stages.flatMap(stage => stage.spawns.map(spawn => spawn.kind)));
        if (ready !== false && k.x >= d.trigger && this.host.enemiesAlive() === 0) this.start();
      }
      return false;
    }
    if (this.phase === 'done') return false;
    this.t += dtMs;
    if (this.phase === 'closing') {
      if (this.t > 1200) { this.phase = 'ride'; this.t = 0; this.host.ctx.sfx.play('machinery'); this.log.push('sube'); }
      return false;
    }
    if (this.phase === 'ride') {
      const lastFloor = Math.max(...d.floors);
      const waiting = this.climbed >= lastFloor - 40 && this.host.enemiesAlive() > 0; // no pasa el último piso con enemigos vivos
      const speed = waiting ? 0 : d.height / d.durationMs;
      const dy = speed * dtMs;
      this.climbed = Math.min(d.height, this.climbed + dy);
      if (this.shaft) this.shaft.tilePositionY -= dy;
      this.layoutFloors();
      while (this.stageIdx < d.stages.length && this.climbed / d.height >= d.stages[this.stageIdx].at) this.enterStage(d.stages[this.stageIdx++]);
      if (!waiting && this.t % 900 < dtMs) this.host.ctx.cam.hit(0.8, 3, 0); // traqueteo
      if (this.climbed >= d.height && this.host.enemiesAlive() === 0) { this.phase = 'arrive'; this.t = 0; this.arrive(); }
      return false;
    }
    if (this.phase === 'arrive' && this.t > 1500) { this.finish(); return true; }
    return false;
  }

  private start(): void {
    const s = this.host.scene, d = this.def;
    this.phase = 'closing'; this.t = 0; this.log.push('cierra');
    this.host.lockCamera(d.camX);
    this.host.banner('ASCENSOR DE CARGA · SUBIDA A SUPERFICIE');
    this.host.ctx.sfx.play('gateGroan');
    // Paredes de la cabina: nadie sale durante la subida (afectan a todos los luchadores).
    this.walls = [{ x0: d.x0 - 40, x1: d.x0 - 4, y0: -1e4, y1: 1e4, h: 1e5 }, { x0: d.x1 + 4, x1: d.x1 + 40, y0: -1e4, y1: 1e4, h: 1e5 }];
    this.host.ctx.blockers.push(...this.walls);
    for (const f of this.host.fighters) {
      const p = f as Fighter & { img?: Phaser.GameObjects.Image; family?: string };
      if (p.family && p.img && (f.x < d.x0 || f.x > d.x1) && f.x > d.camX - 300 && f.x < d.camX + GAME_W + 300) {
        p.img.setVisible(false); f.shadow.setVisible(false); this.hidden.push({ img: p.img, shadow: f.shadow });
      }
    }
    this.shaft = s.add.tileSprite(d.camX - 40, 0, GAME_W + 80, 780, artKey('shaft_wall')).setOrigin(0, 0).setDepth(760).setAlpha(0);
    // Fuera de la cabina no hay suelo: el hueco baja hasta perderse en la oscuridad.
    this.voids = s.add.graphics().setDepth(762).setAlpha(0);
    for (const [a, b] of [[d.camX - 40, d.x0], [d.x1, d.camX + GAME_W + 40]]) {
      this.voids.fillGradientStyle(0x1a1c1f, 0x1a1c1f, 0x020203, 0x020203, 1).fillRect(a, 600, b - a, GAME_H - 600 + 200);
      this.voids.fillStyle(0xd9a21b, 0.85).fillRect(a === d.camX - 40 ? b - 10 : a, 770, 10, 260);
    }
    s.tweens.add({ targets: [this.shaft, this.voids], alpha: 1, duration: 1100 });
    this.floorImgs = d.floors.map(() => s.add.tileSprite(d.camX - 40, -400, GAME_W + 80, 150, artKey('shaft_floor')).setOrigin(0, 0).setDepth(761).setVisible(false));
    this.beacons = [d.camX + 120, d.camX + GAME_W - 120].map((x) => s.add.image(x, 120, artKey('lamp_on')).setDepth(763).setTint(0xffa040).setScale(1.3));
    s.tweens.add({ targets: this.beacons, alpha: 0.25, duration: 420, yoyo: true, repeat: -1 });
  }

  private layoutFloors(): void {
    this.def.floors.forEach((fh, i) => {
      const y = 770 - (fh - this.climbed) - 150;
      const im = this.floorImgs[i];
      im.setVisible(y > -160 && y < GAME_H).setY(y);
      if (!this.passed.has(fh) && this.climbed >= fh - 60) { this.passed.add(fh); this.log.push(`piso:${fh}`); this.host.ctx.sfx.play('wall'); }
    });
  }

  private enterStage(st: ElevatorStage): void {
    this.log.push(`tramo:${st.label ?? st.at}`);
    this.shaft?.setTint(st.tint); for (const f of this.floorImgs) f.setTint(st.tint); this.deckTop.setTint(st.tint);
    if (st.label) this.host.banner(st.label);
    const d = this.def, s = this.host.scene;
    for (const sp of st.spawns) {
      s.time.delayedCall(sp.delay ?? 0, () => {
        if (this.phase !== 'ride') return;
        const y = 820 + Math.random() * 170;
        const x = sp.side === 'L' ? d.x0 + 60 : sp.side === 'R' ? d.x1 - 60 : d.x0 + 200 + Math.random() * (d.x1 - d.x0 - 400);
        this.host.spawn(sp.kind, x, y, sp.entry);
      });
    }
  }

  private arrive(): void {
    const s = this.host.scene;
    this.log.push('llega');
    this.host.banner('SUPERFICIE');
    this.host.ctx.sfx.play('gateGroan');
    this.host.ctx.cam.hit(3, 8, 0);
    if (this.shaft) s.tweens.add({ targets: [this.shaft, this.voids, ...this.floorImgs, ...this.beacons], alpha: 0, duration: 1400 });
    this.deckTop.clearTint();
  }

  private finish(): void {
    this.phase = 'done';
    const w = this.host.ctx.blockers;
    for (const b of this.walls) { const i = w.indexOf(b); if (i >= 0) w.splice(i, 1); }
    this.walls = [];
    this.host.lockCamera(null);
    for (const h of this.hidden) { h.img.setVisible(true); h.shadow.setVisible(true); }
    this.hidden = [];
    this.cleanupShaft();
    this.log.push('fin');
  }

  private cleanupShaft(): void {
    this.shaft?.destroy(); this.shaft = null; this.voids?.destroy(); this.voids = null;
    for (const f of this.floorImgs) f.destroy(); this.floorImgs = [];
    for (const b of this.beacons) { this.host.scene.tweens.killTweensOf(b); b.destroy(); } this.beacons = [];
  }

  state(): object { return { id: this.def.id, phase: this.phase, climbed: Math.round(this.climbed), stage: this.stageIdx, log: this.log }; }

  destroy(): void {
    const w = this.host.ctx.blockers;
    for (const b of this.walls) { const i = w.indexOf(b); if (i >= 0) w.splice(i, 1); }
    this.cleanupShaft();
    this.deckTop.destroy(); this.deckFront.destroy(); for (const r of this.rails) r.destroy();
  }
}
