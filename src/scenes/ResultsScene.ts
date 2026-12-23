import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { ArcadeState } from '../arcade/ArcadeState';
import { audio } from '../core/audioHooks';
import { flow, levelById, RunResult, session } from '../flow/session';
import { body, imp, MenuList, UI, setPortraitCrop } from '../ui/ArcadeUI';
import { FrameDef } from '../config/kibaFrames';
import { CityBackdrop } from '../ui/CityBackdrop';
import { registerSceneBack } from '../mobile/backNav';

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** RESULTADOS: SCORE, enemigos, mejor combo, tiempo, vidas, bonus, total y high score, con conteo animado. */
export class ResultsScene extends Phaser.Scene {
  private bg!: CityBackdrop; private menu?: MenuList;
  private rows: { l: Phaser.GameObjects.Text; v: Phaser.GameObjects.Text; fmt: (n: number) => string; to: number; shown: number; at: number }[] = [];
  private t = 0; private tickT = 0;
  constructor() { super('Results'); }

  create(): void {
    flow.busy = false; this.t = 0; this.rows = [];
    const r: RunResult = session.result ?? { level: 1, levelName: 'CALLE DE CENIZA', score: 0, kills: 0, bestCombo: 0, secs: 0, lives: 0, bonus: 0, clear: 0, lifeBonus: 0, noContinue: 0, total: 0, high: 0, newHigh: false };
    this.cameras.main.fadeIn(500, 0, 0, 0);
    audio.ambient('menu');
    audio.setPaused(false); audio.music('results'); audio.play('victory');
    this.bg = new CityBackdrop(this, { dim: 0.55, lamp: false });
    const portrait = (this.registry.get('frames') as Record<string, FrameDef>)?.kiba_portrait;
    if (session.char === 'KIBA' && portrait) {
      const image = this.add.image(165, 440, portrait.tex).setDepth(1000);
      setPortraitCrop(image, 'kiba_portrait', portrait, 220);
    }
    this.add.text(GAME_W / 2, 120, 'STAGE CLEAR', imp(110, UI.bone, 10, 5)).setOrigin(0.5).setDepth(1000).setShadow(0, 0, '#ff4a10', 30, false, true).setScale(2.2).setAlpha(0);
    this.tweens.add({ targets: this.children.list[this.children.list.length - 1], scale: 1, alpha: 1, duration: 420, ease: 'Back.easeOut', onStart: () => { audio.play('logoHit'); this.cameras.main.shake(200, 0.005); } });
    this.add.text(GAME_W / 2, 200, `NIVEL ${r.level} · ${r.levelName}`, imp(40, UI.emberHex, 4, 8)).setOrigin(0.5).setDepth(1000);
    this.add.rectangle(GAME_W / 2, 250, 900, 4, UI.red).setDepth(1000);

    const num = (n: number) => String(Math.round(n));
    const defs: [string, number, (n: number) => string, number?][] = [
      ['SCORE DEL NIVEL', r.score - r.bonus, ArcadeState.fmt],
      ['ENEMIGOS DERROTADOS', r.kills, num],
      ['MEJOR COMBO', r.bestCombo, (n) => `${Math.round(n)} HITS`],
      ['TIEMPO', r.secs, (n) => fmtTime(Math.round(n))],
      ['DAÑO RECIBIDO', r.damage ?? 0, (n) => `${Math.round(n)} GOLPES`],
      ['VIDAS RESTANTES', r.lives, (n) => `×${Math.round(n)}`],
      ['BONUS (NIVEL + VIDAS' + (r.noContinue ? ' + SIN CONTINUES' : '') + (r.noDamage ? ' + SIN DAÑO' : '') + ')', r.bonus, (n) => `+${Math.round(n)}`],
      ['TOTAL', r.total, ArcadeState.fmt],
      ['HIGH SCORE', r.high, ArcadeState.fmt],
    ];
    defs.forEach(([label, to, fmt], i) => {
      const y = 300 + i * 58, big = i >= 7;
      const l = this.add.text(GAME_W / 2 - 430, y, label, imp(big ? 40 : 32, big ? UI.goldHex : UI.steelHex, 4, 3)).setOrigin(0, 0.5).setDepth(1000).setAlpha(0);
      const v = this.add.text(GAME_W / 2 + 430, y, fmt(0), imp(big ? 46 : 36, big ? UI.goldHex : UI.bone, 5, 2)).setOrigin(1, 0.5).setDepth(1000).setAlpha(0);
      this.rows.push({ l, v, fmt, to, shown: 0, at: 700 + i * 520 });
    });
    if (r.newHigh) {
      const nh = this.add.text(GAME_W / 2 + 470, 300 + 8 * 58, '¡NUEVO RÉCORD!', imp(30, UI.redHex, 4, 2)).setOrigin(0, 0.5).setDepth(1000).setAlpha(0);
      this.tweens.add({ targets: nh, alpha: { from: 0, to: 1 }, delay: 700 + 9 * 520, duration: 200, yoyo: true, repeat: -1, hold: 300 });
    }
    // RANGO (D–S): estampa grande tras el conteo
    if (r.rank) {
      const col: Record<string, string> = { S: '#ffd84a', A: '#7fffa0', B: '#7fd4ff', C: '#d0d0e0', D: '#c07070' };
      const rk = this.add.text(GAME_W - 330, 480, r.rank, imp(300, col[r.rank] ?? UI.bone, 14, 6)).setOrigin(0.5).setDepth(1000).setAlpha(0).setScale(2.4).setShadow(0, 0, '#000000', 24, true, true);
      const rl = this.add.text(GAME_W - 330, 330, 'RANGO', imp(38, UI.steelHex, 4, 4)).setOrigin(0.5).setDepth(1000).setAlpha(0);
      this.time.delayedCall(700 + 9 * 520, () => { audio.play('logoHit'); this.tweens.add({ targets: rk, alpha: 1, scale: 1, duration: 280, ease: 'Back.easeOut' }); this.tweens.add({ targets: rl, alpha: 1, duration: 300 }); this.cameras.main.shake(180, 0.004); });
    }
    const next = levelById(r.level + 1);
    this.time.delayedCall(700 + 9 * 520 + 500, () => {
      const stage = session.mode === 'STAGE';
      const items = [
        stage ? { label: 'STAGE SELECT', onSelect: () => { this.menu?.lock(); flow.go(this, 'StageSelect', undefined, 320); } }
          : { label: next ? 'SIGUIENTE NIVEL' : 'CONTINUAR', sub: next ? '' : 'LA HISTORIA SIGUE…', onSelect: () => this.cont(next?.id, levelById(r.level)?.outro) },
        { label: 'REPETIR NIVEL', onSelect: () => { this.menu?.lock(); flow.go(this, levelById(r.level)?.scene ?? 'Level', undefined, 320); } },
        { label: 'MENÚ PRINCIPAL', onSelect: () => { this.menu?.lock(); flow.go(this, 'Menu', undefined, 320); } },
      ];
      this.menu = new MenuList(this, GAME_W / 2 - 330, 900, items, { size: 38, gap: 56, width: 660 });
      this.menu.sel = 0;
    });
    this.add.text(GAME_W / 2, 1050, `Personaje: ${session.char}`, body(18, UI.dimHex)).setOrigin(0.5).setDepth(1000);
    // BACK en resultados: se ignora (no debe sacar al jugador de la pantalla de puntuación)
    registerSceneBack(this, () => true);
  }

  private cont(nextId?: number, outro?: string): void {
    this.menu?.lock();
    if (!nextId && outro) { session.campaignEnding = true; flow.go(this, 'Story', { id: outro }, 400); return; }
    if (nextId) { session.level = nextId; flow.go(this, 'Story', { id: `level${nextId}` }, 400); return; }
    const t = this.add.text(GAME_W / 2, GAME_H / 2, 'PRÓXIMAMENTE', imp(90, UI.bone, 9, 4)).setOrigin(0.5).setDepth(3000).setAlpha(0);
    const back = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.8).setOrigin(0).setDepth(2999).setAlpha(0);
    this.tweens.add({ targets: [t, back], alpha: 1, duration: 500 });
    this.time.delayedCall(2800, () => flow.go(this, 'Menu', undefined, 500));
  }

  update(time: number, dt: number): void {
    this.bg.update(time, dt); this.menu?.update();
    this.t += dt; this.tickT -= dt;
    for (const r of this.rows) {
      if (this.t < r.at) continue;
      if (r.l.alpha === 0) { r.l.setAlpha(1); r.v.setAlpha(1); audio.play('menuMove'); }
      const k = Math.min(1, (this.t - r.at) / 600);
      const v = r.to * (1 - Math.pow(1 - k, 3));
      if (v !== r.shown) { r.shown = v; r.v.setText(r.fmt(v)); if (k < 1 && this.tickT <= 0) { audio.play('tick'); this.tickT = 40; } }
    }
  }
}
