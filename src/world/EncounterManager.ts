import { FLOOR, GAME_W } from '../config/gameConfig';
import { EnemyId } from '../config/enemyDefs';
import { EntryKind } from '../config/types';
import type { Enemy } from '../entities/Enemy';
import { BossId, EncounterData, WaveSpawn } from '../data/encounters.l1';
import { ENEMY_DEFS } from '../config/enemyDefs';
import { difficulty } from '../arcade/difficulty';
import { EncounterDirector,EncounterMember } from './living/EncounterDirector';

/** Lo mínimo que el director necesita de un jefe (Hércules, Thor, Zeus, minijefes). */
export interface BossLike { defeated: boolean }

/** Lo que el director de encuentros necesita de la escena (desacopla la lógica de LevelScene). */
export interface EncounterHost {
  scrollX(): number;
  /** Límites de cámara. */
  lockCamera(x: number | null): void;
  setCamMax(x: number): void;
  playerX(): number; playerDead(): boolean;
  enemiesAlive(): number; enemiesLingering(): boolean;
  activeEnemies?():EncounterMember[];
  onEncounterState?(locked:boolean,id:string):void;
  canStartWave?(encounter: number, wave: number): boolean;
  spawnEnemy(kind: EnemyId, x: number, y: number, entry: EntryKind, hp?: number): Enemy;
  spawnBoss(kind: BossId): BossLike;
  setMaxAttackers(n: number): void;
  event(id: string): void;
  alarm(on: boolean): void;
  /** Fin del nivel tras la derrota del jefe final (sólo si el encuentro es `final`). */
  banner(text: string, frames: number): void;
  popup(text: string, color: string): void;
  addScore(n: number): void;
  damageTaken(): number;
  sfx(k: 'pickup' | 'alarm'): void;
  setArrow(on: boolean): void;
  releaseExit(): void;
  /** Un encuentro quedó despejado (guardar checkpoint, etc.). */
  onCleared(enc: EncounterData): void;
  /** Se acabó el nivel (boss derrotado). */
  onBossDefeated(): void;
  onBossIntro(boss: BossLike): void;
  onBossPhase2(): void;
  onBossDying(): void;
}

export type EPhase = 'WALK' | 'WAVE' | 'BETWEEN' | 'BOSS' | 'EXIT' | 'DONE';

/** EnemySpawner: posición de entrada según el tipo. */
export function entryPoint(entry: EntryKind, side: 'L' | 'R', scroll: number, sx?: number): { x: number; y: number } {
  const yRand = FLOOR.top + 30 + Math.random() * (FLOOR.bottom - FLOOR.top - 60);
  switch (entry) {
    case 'door': case 'smoke': case 'drop': case 'rise': case 'special': case 'smash': return { x: scroll + (sx ?? 400 + Math.random() * 1100), y: yRand };
    case 'behind': return { x: side === 'R' ? scroll + GAME_W + 120 : scroll - 120, y: FLOOR.top + 20 + Math.random() * 40 };
    default: return { x: side === 'R' ? scroll + GAME_W + 120 : scroll - 120, y: yRand };
  }
}

/**
 * EncounterManager — director de encuentros DATA-DRIVEN. Recibe ENCOUNTERS_L1 y gobierna:
 * WALK (camina hasta el siguiente bloqueo) → WAVE (oleada con cola y tope de simultáneos) → BETWEEN → … → desbloqueo con "GO →",
 * o BOSS (controlador del jefe) → EXIT. No conoce Phaser: sólo el host.
 */
export class EncounterManager {
  readonly admission=new EncounterDirector();
  phase: EPhase = 'WALK';
  idx = 0;
  waveIdx = 0;
  boss: BossLike | null = null;
  private queue: (WaveSpawn & { t: number })[] = [];
  private waveT = 0;
  private clearT = 0;
  private betweenT = 0;
  private dmgAtStage = 0;
  private bossStart = 0;
  private goT = 0;

  constructor(private host: EncounterHost, readonly data: EncounterData[]) {}

  get current(): EncounterData | undefined { return this.data[this.idx]; }

  reset(idx = 0): void {
    this.host.onEncounterState?.(false,this.current?.id??'');
    this.phase = 'WALK'; this.idx = idx; this.waveIdx = 0; this.queue = []; this.waveT = 0; this.clearT = 0; this.betweenT = 0; this.boss = null;
    const e = this.current;
    this.host.setCamMax(e ? e.at : -1);
  }

  update(damageTaken: number): void {
    const sc = this.host.scrollX();
    if (this.goT > 0 && --this.goT === 0) this.host.setArrow(true);
    switch (this.phase) {
      case 'WALK': {
        const e = this.current;
        if (e && sc >= e.at - 2 && this.host.canStartWave?.(this.idx, 0) !== false) this.begin(e, damageTaken);
        break;
      }
      case 'WAVE': this.tickWave(); break;
      case 'BETWEEN': if (--this.betweenT <= 0 && this.host.canStartWave?.(this.idx, this.waveIdx) !== false) this.startWave(); break;
      case 'BOSS': this.tickBoss(); break;
      default: break;
    }
  }

  private begin(e: EncounterData, damageTaken: number): void {
    this.host.lockCamera(this.host.scrollX());
    this.host.onEncounterState?.(true,e.id);
    this.waveIdx = 0; this.dmgAtStage = damageTaken;
    this.host.setArrow(false);
    if (e.alarm) { this.host.alarm(true); this.host.sfx('alarm'); }
    for (const ev of e.events ?? []) this.host.event(ev);
    if (e.boss) { this.startBoss(e); return; }
    this.startWave();
  }

  private startWave(): void {
    const e = this.current!, w = e.waves[this.waveIdx];
    this.phase = 'WAVE'; this.waveT = 0; this.clearT = 0;
    this.queue = w.spawns.map((s) => ({ ...s, t: s.at ?? 0 }));
    this.admission.configure(w.policy,(w.maxAlive??4)+difficulty.cfg.extraAlive);
    // dificultad: refuerzos extra de enemigos comunes (no élites) — cambia la COMPOSICIÓN, no solo los números
    const D = difficulty.cfg;
    if (D.extraSpawns > 0) {
      const base = w.spawns.filter((s) => (ENEMY_DEFS[s.kind]?.hp ?? 999) < 100);
      const n = Math.ceil(w.spawns.length * D.extraSpawns);
      for (let i = 0; base.length && i < n; i++) { const b = base[i % base.length]; this.queue.push({ ...b, at: undefined, t: 40 + i * 45, x: undefined }); }
      this.queue.sort((a, b) => a.t - b.t);
    }
    for (const ev of w.events ?? []) this.host.event(ev);
    this.host.setMaxAttackers(Math.min(3, Math.max(2, (w.maxAlive ?? 4) - 1)));
    this.host.banner(w.label ?? (e.waves.length > 1 ? `OLEADA ${this.waveIdx + 1}` : 'OLEADA 1'), 90);
  }

  private tickWave(): void {
    const e = this.current!, w = e.waves[this.waveIdx];
    this.waveT++;
    const cap = (w.maxAlive ?? 4) + difficulty.cfg.extraAlive;
    // sale de la cola respetando el tope de simultáneos (los refuerzos entran al caer otros)
    while (this.queue.length && this.queue[0].t <= this.waveT && this.host.enemiesAlive() < cap) {
      const live=this.host.activeEnemies?.();
      const index=live?this.queue.findIndex(q=>q.t<=this.waveT&&this.admission.canSpawn(q.kind,live,this.waveT)):0;
      if(index<0)break;
      const q = this.queue.splice(index,1)[0];
      const p = entryPoint(q.entry ?? 'edge', q.side ?? 'R', this.host.scrollX(), q.x);
      this.host.spawnEnemy(q.kind, p.x, p.y, q.entry ?? 'edge', q.hp);
      this.admission.admitted(this.waveT);
    }
    const alive = this.host.enemiesAlive();
    if (this.queue.length === 0 && alive === 0 && !this.host.playerDead()) {
      const delay=Math.max(20,Math.min(300,w.policy?.waveRules?.clearDelayFrames??50));
      if ((++this.clearT > delay && !this.host.enemiesLingering()) || this.clearT > delay+90) this.waveCleared();
    }
  }

  private waveCleared(): void {
    const e = this.current!;
    this.host.addScore(300);
    this.host.popup('OLEADA COMPLETA +300', '#9fffb0');
    if (this.waveIdx + 1 < e.waves.length) { const delay=e.waves[this.waveIdx].policy?.waveRules?.betweenFrames??80;this.waveIdx++; this.phase = 'BETWEEN'; this.betweenT = Math.max(20,Math.min(300,delay)); return; }
    this.encounterCleared(e, true);
  }

  private encounterCleared(e: EncounterData, bonus: boolean): void {
    if (bonus && this.host.damageTaken() === this.dmgAtStage) { this.host.addScore(1000); this.host.popup('SIN DAÑO +1000', '#ffe14d'); }
    this.host.alarm(false);
    for (const ev of e.onClear ?? []) this.host.event(ev);
    this.host.onCleared(e);
    this.idx++;
    const next = this.data[this.idx];
    this.host.setCamMax(next ? next.at : -1);
    this.host.lockCamera(null);
    this.host.onEncounterState?.(false,e.id);
    this.phase = 'WALK';
    this.host.sfx('pickup');
    this.host.banner('GO →', 55); // aviso mínimo; la flecha lo recuerda
    this.goT = 20;
  }

  // ---------------------------------------------------------------- boss
  private startBoss(e: EncounterData): void {
    this.phase = 'BOSS'; this.bossStart = 0;
    this.boss = this.host.spawnBoss(e.boss!);
    this.host.setMaxAttackers(2);
    this.host.onBossIntro(this.boss);
  }
  private tickBoss(): void {
    this.bossStart++;
    if (this.boss?.defeated && this.current?.mini) { this.encounterCleared(this.current, false); this.boss = null; return; }
    if (this.boss?.defeated) { this.host.onEncounterState?.(false,this.current?.id??''); this.host.alarm(false); this.host.onBossDefeated(); this.phase = 'EXIT'; this.host.releaseExit(); this.host.setCamMax(-1); this.host.setArrow(true); }
  }

  // ---------------------------------------------------------------- QA
  /** Salta a un encuentro (sólo pruebas / checkpoint). */
  warpTo(idx: number): void { this.reset(idx); this.host.lockCamera(null); }
}
