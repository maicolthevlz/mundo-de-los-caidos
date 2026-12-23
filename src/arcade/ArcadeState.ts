// =====================================================================
//  ESTADO ARCADE (vidas, score, high score, combo). Singleton sin dependencias de Phaser.
//  Todo se configura en ARCADE: el número de vidas es un parámetro, no una constante repartida.
// =====================================================================
import { difficulty } from './difficulty';
import { relics } from '../progression/relics';
export const ARCADE = {
  /** Vidas iniciales (configurable). */
  lives: 3,
  /** Invulnerabilidad al reaparecer (frames @60 Hz). */
  respawnInvuln: 150,
  /** Frames sin conectar golpe tras los que el combo se rompe. */
  comboWindow: 120,
  /** Puntos por golpe conectado (se multiplica ligeramente con el combo). */
  hitPoints: 10,
  /** Hitos de combo: cada uno da bonus la primera vez que se alcanza en ese combo. */
  comboMilestones: [{ hits: 5, pts: 200 }, { hits: 8, pts: 500 }, { hits: 12, pts: 1000 }, { hits: 20, pts: 2500 }],
  /** Multi-kill rápido: ≥2 bajas en esta ventana (frames). */
  multiKillWindow: 90,
  multiKillPts: 300,
  /** Segundos de cuenta atrás de CONTINUE. */
  continueSecs: 9,
  storageKey: 'emdlc_highscore_v1',
  /** CONTINUE retoma desde el último checkpoint (si existe) en vez de repetir todo el nivel. Configurable. */
  continueAtCheckpoint: true,
};

export type PopupFn = (text: string, color: string, x?: number, y?: number) => void;

class ArcadeState {
  lives = ARCADE.lives;
  score = 0;
  high = 0;
  combo = 0;
  bestCombo = 0;
  comboT = 0;
  continues = 0;
  damageTaken = 0;
  kills = 0;
  private comboScore = 0;
  private milestone = 0;
  private recentKills: number[] = [];
  private frame = 0;
  /** Callback de aviso flotante (lo conecta la escena). */
  popup: PopupFn = () => {};
  /** Callback del cartel de combo en HUD. */
  onComboBanner: (text: string) => void = () => {};
  onSound: (event:'comboMilestone'|'multiKill') => void = () => {};

  constructor() { this.high = this.loadHigh(); }

  private loadHigh(): number {
    try { return Number(localStorage.getItem(ARCADE.storageKey)) || 0; } catch { return 0; }
  }
  private saveHigh(): void {
    try { localStorage.setItem(ARCADE.storageKey, String(this.high)); } catch { /* sin almacenamiento: solo sesión */ }
  }

  /** Partida nueva (reinicio completo). */
  newGame(): void {
    relics.beginRun();   // las reliquias son DE LA PARTIDA: no se heredan
    this.lives = ARCADE.lives; this.score = 0; this.combo = 0; this.comboT = 0; this.bestCombo = 0; this.continues = 0;
    this.damageTaken = 0; this.kills = 0; this.comboScore = 0; this.milestone = 0; this.recentKills = []; this.frame = 0;
    this.high = Math.max(this.high, this.loadHigh());
  }

  /** CONTINUE: vuelve a ARCADE.lives vidas, el score vuelve a 0 (clásico), el high score se conserva. */
  continueGame(): void {
    this.lives = ARCADE.lives; this.score = 0; this.continues++;
    this.combo = 0; this.comboT = 0; this.comboScore = 0; this.milestone = 0;
  }

  add(pts: number): void {
    pts = Math.round(pts * difficulty.cfg.scoreMul);
    this.score += pts;
    if (this.score > this.high) { this.high = this.score; this.saveHigh(); }
  }

  /** Cada tick de sim. */
  tick(): void {
    this.frame++;
    if (this.combo > 0 && --this.comboT <= 0) this.endCombo();
  }

  /** Golpe del jugador conectado sobre un enemigo. */
  hit(): void {
    this.combo++; this.comboT = ARCADE.comboWindow;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    const pts = ARCADE.hitPoints + Math.min(40, this.combo * 2);
    this.comboScore += pts;
    this.add(pts);
    const m = ARCADE.comboMilestones[this.milestone];
    if (m && this.combo >= m.hits) {
      this.milestone++;
      this.onSound('comboMilestone');
      this.add(m.pts); this.comboScore += m.pts;
      this.onComboBanner(`${m.hits} HIT  +${m.pts}`);
    }
  }

  /** Combo roto (por tiempo o porque el jugador recibe daño). */
  endCombo(): void {
    if (this.combo >= 5) this.onComboBanner(`${this.combo} HIT · ${this.comboScore} PTS`);
    this.combo = 0; this.comboT = 0; this.comboScore = 0; this.milestone = 0;
  }

  playerHurt(): void { this.damageTaken++; this.endCombo(); }

  kill(pts: number, x: number, y: number): void {
    this.kills++;
    this.add(pts);
    this.popup(`+${pts}`, '#ffe14d', x, y);
    this.recentKills = this.recentKills.filter((f) => this.frame - f <= ARCADE.multiKillWindow);
    this.recentKills.push(this.frame);
    if (this.recentKills.length >= 2 && this.recentKills.length % 2 === 0) {
      this.add(ARCADE.multiKillPts);
      this.onSound('multiKill');
      this.popup(`MULTI-KILL +${ARCADE.multiKillPts}`, '#ff9a3a', x, y - 50);
    }
  }

  /** Pierde una vida; devuelve las restantes. */
  loseLife(): number {
    this.lives = Math.max(0, this.lives - 1);
    this.endCombo();
    return this.lives;
  }

  /** Texto de 6 dígitos como en los arcades. */
  static fmt(n: number): string { return String(Math.max(0, Math.floor(n))).padStart(6, '0'); }
}

export const arcade = new ArcadeState();
export { ArcadeState };
