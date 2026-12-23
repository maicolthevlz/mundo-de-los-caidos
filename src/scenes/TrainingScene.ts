import Phaser from 'phaser';
import { audio } from '../core/audioHooks';
import { FLOOR, GAME_H, GAME_W } from '../config/gameConfig';
import { Dummy } from '../entities/Dummy';
import { bus, HELP } from '../ui/debugBus';
import { WorldScene } from './WorldScene';
import { Atmosphere } from '../world/Atmosphere';
import {preloadMobileCombat} from '../mobile/combatAssets';

/**
 * Sala de entrenamiento (Fases 1-2): sala vacía para jugar solo con Kiba. F2 añade el dummy
 * de combate, F4 un matón. Regla en el suelo (cada 100 px) para ajustar alcance a ojo.
 */
export class TrainingScene extends WorldScene {
  private dummy: Dummy | null = null;

  constructor() { super('Training'); }

  preload(): void { preloadMobileCombat(this, 0); }

  create(): void {
    audio.music('training');
    audio.ambient(null);
    this.worldW = GAME_W;
    this.initBase();
    this.cam.minX = this.cam.maxX = 0;

    this.add.tileSprite(0, 0, GAME_W, 720, 'trainwall').setOrigin(0).setDepth(-20);
    this.add.tileSprite(0, 720, GAME_W, GAME_H - 720 + 100, 'trainfloor').setOrigin(0).setDepth(-19);
    this.add.rectangle(0, 720, GAME_W, 6, 0x6c7388).setOrigin(0).setDepth(-18);
    const ruler = this.add.graphics().setDepth(-17);
    ruler.lineStyle(2, 0x8a93aa, 0.6);
    for (let x = 0; x <= GAME_W; x += 100) {
      ruler.lineBetween(x, FLOOR.bottom + 20, x, FLOOR.bottom + (x % 500 === 0 ? 46 : 34));
      if (x % 200 === 0) this.add.text(x + 4, FLOOR.bottom + 24, `${x}`, { fontFamily: 'monospace', fontSize: '16px', color: '#8a93aa' }).setDepth(-17);
    }
    this.add.text(GAME_W / 2, 150, 'SALA DE ENTRENAMIENTO', { fontFamily: 'Impact, sans-serif', fontSize: '64px', color: '#2c3140' }).setOrigin(0.5).setDepth(-19);

    this.atmo = new Atmosphere(this, this.effects, { ash: false });
    this.spawnKiba(560, 900);

    const kb = this.input.keyboard!;
    kb.on('keydown-F2', (e: KeyboardEvent) => { e.preventDefault(); this.toggleDummy(); });
    kb.on('keydown-F4', (e: KeyboardEvent) => { e.preventDefault(); this.addEnemy('demon', GAME_W - 200, 860 + Math.random() * 100); });
    kb.on('keydown-F8', (e: KeyboardEvent) => { e.preventDefault(); this.addEnemy('stalker', GAME_W - 200, 860 + Math.random() * 100); });
    kb.on('keydown-R', () => { this.kiba.reset(560, 900); this.dummy?.destroy(); if (this.dummy) { this.fighters.splice(this.fighters.indexOf(this.dummy), 1); this.dummy = null; this.toggleDummy(); } });
    kb.on('keydown-ESC', () => this.openPause());

    bus.title = 'KIBA';
    bus.help = HELP + ' · F2 poste · F4 Demon · F8 Stalker · H golpe ligero · G fuerte · N derribo · R reset · F3 nivel';
    bus.info = 'FASE 1 · SALA DE ENTRENAMIENTO';
  }

  private toggleDummy(): void {
    if (this.dummy) {
      const i = this.fighters.indexOf(this.dummy);
      if (i >= 0) this.fighters.splice(i, 1);
      this.dummy.destroy();
      this.dummy = null;
      bus.info = 'FASE 1 · SALA DE ENTRENAMIENTO';
    } else {
      this.dummy = new Dummy(this.ctx, 1000, 900);
      this.fighters.push(this.dummy);
      bus.info = 'FASE 2 · COMBAT DUMMY';
    }
  }

  protected switchScene(): void {
    this.scene.start('Level');
  }
}

