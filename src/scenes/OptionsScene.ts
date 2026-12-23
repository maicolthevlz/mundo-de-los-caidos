import Phaser from 'phaser';
import { comodidad, ciclar, etiqueta } from '../config/comfort';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { quality, QualityLevel } from '../config/quality';
import { audio } from '../core/audioHooks';
import { flow } from '../flow/session';
import { body, imp, makeLogo, MenuList, UI } from '../ui/ArcadeUI';
import { CityBackdrop } from '../ui/CityBackdrop';
import { registerSceneBack } from '../mobile/backNav';

const QL: Record<QualityLevel, string> = { low: 'BAJA', medium: 'MEDIA', high: 'ALTA' };

/** OPCIONES: calidad gráfica y sonido (los ajustes persisten en localStorage vía quality). */
export class OptionsScene extends Phaser.Scene {
  private bg!: CityBackdrop; private menu!: MenuList;
  constructor() { super('Options'); }
  create(): void {
    flow.busy = false;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.bg = new CityBackdrop(this, { dim: 0.5, lamp: false });
    makeLogo(this, GAME_W / 2, 150, 0.5);
    this.add.text(GAME_W / 2, 300, 'OPCIONES', imp(70, UI.bone, 8, 4)).setOrigin(0.5).setDepth(1000);
    audio.music('menu');
    const channels = ['master','music','effects'] as const;
    // COMODIDAD: quien no tolera el movimiento de camara o los destellos
    // tiene que poder bajarlos sin renunciar al juego. Se guardan solos.
    const label = () => [
      `CALIDAD GRÁFICA:  ${QL[quality.level]}`,
      `SONIDO:  ${audio.muted ? 'NO' : 'SÍ'}`,
      ...channels.map((c,i) => `${['VOLUMEN GENERAL','MÚSICA','EFECTOS'][i]}:  ${Math.round(audio.volumes[c]*100)}%`),
      `VIBRACIÓN DE CÁMARA:  ${etiqueta(comodidad.sacudida)}`,
      `DESTELLOS:  ${etiqueta(comodidad.destellos)}`,
    ];
    const iSac = 2 + channels.length, iDes = iSac + 1;
    this.menu = new MenuList(this, GAME_W / 2, 390, [
      { label: label()[0], onSelect: () => { quality.cycle(); this.menu.setLabel(0, label()[0]); } },
      { label: label()[1], onSelect: () => { audio.muted = !audio.muted; this.menu.setLabel(1, label()[1]); } },
      ...channels.map((c,i) => ({ label: label()[i+2], onSelect: () => { const values=[0,.25,.5,.75,1]; const next=values.find(v=>v>audio.volumes[c]+.01)??0; audio.setVolume(c,next); this.menu.setLabel(i+2,label()[i+2]); } })),
      { label: label()[iSac], onSelect: () => { ciclar('sacudida'); this.menu.setLabel(iSac, label()[iSac]); } },
      { label: label()[iDes], onSelect: () => { ciclar('destellos'); this.menu.setLabel(iDes, label()[iDes]); } },
      { label: 'VOLVER', onSelect: () => this.exit() },
    ], { size: 38, gap: 64, width: 900, align: 'center', onBack: () => this.exit() });
    registerSceneBack(this, () => { this.exit(); return true; });
    this.add.text(GAME_W / 2, GAME_H - 100, 'La calidad reduce partículas, reflejos y atmósfera en equipos lentos.   ·   Vibración y destellos se pueden bajar hasta NINGUNA.', body(20, UI.steelHex)).setOrigin(0.5).setDepth(1000);
  }
  private exit(): void { this.menu.lock(); flow.go(this, 'Menu', undefined, 260); }
  update(t: number, dt: number): void { this.bg.update(t, dt); this.menu.update(); }
}
