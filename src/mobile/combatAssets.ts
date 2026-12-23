import type Phaser from 'phaser';

export const MOBILE_COMBAT_ASSETS = 'mobileCombatAssets';
export const MOBILE_KIBA_STYLES = 'mobileKibaStyles';
export const MOBILE_HERO_PREVIEWS = 'mobileHeroPreviews';
export const MOBILE_LEVEL1_WARMUP = 'mobileLevel1Warmup';

const chapterBosses: Record<string, number> = {
  hercules:1, thor:2, herald:2, zeus:3, custodian:3,
  gatekeeper:4, susanoo:4, ascended:5, buda:5,
};

export function needsMobileFrame(pack: string, character: string, level: number): boolean {
  if (level === 0) return true;
  if (pack.startsWith('sorenc_')) return character === 'SOREN';
  if (pack.startsWith('prod_luna_luna_')) return character === 'LUNA';
  if (pack.startsWith('prod_azael_')) return character === 'AZAEL' || level === 4 || level === 6;
  if ((pack.startsWith('l1m_') || pack.startsWith('l1x_')) && level !== 1) return pack.startsWith('l1x_fx_');
  const match = /^(?:divine_boss_|x_)?(hercules|thor|herald|zeus|custodian|gatekeeper|susanoo|ascended|buda)(?:_|$)/.exec(pack);
  return !match || chapterBosses[match[1]] === level;
}

export function preloadMobileCombat(scene: Phaser.Scene, level: number, enemies?: ReadonlySet<string>): void {
  const queue = scene.registry.get(MOBILE_COMBAT_ASSETS) as ((scene: Phaser.Scene, level: number, enemies?: ReadonlySet<string>) => void) | undefined;
  if (!queue) return;
  queue(scene, level, enemies);
  showProgress(scene, 'CARGANDO COMBATE');
}

export function preloadMobileKibaStyles(scene: Phaser.Scene): void {
  const queue = scene.registry.get(MOBILE_KIBA_STYLES) as ((scene: Phaser.Scene) => void) | undefined;
  if (!queue) return;
  queue(scene);
  showProgress(scene, 'CARGANDO POSTURAS DE KIBA');
}

function showProgress(scene: Phaser.Scene, title: string): void {
  if (scene.load.list.size === 0) return;

  const w = scene.scale.width, h = scene.scale.height;
  scene.cameras.main.setBackgroundColor(0x080b13);
  const label = scene.add.text(w / 2, h / 2 - 32, title, { fontFamily:'Arial, sans-serif', fontSize:'30px', color:'#e4ecff' }).setOrigin(.5);
  const track = scene.add.rectangle(w / 2, h / 2 + 14, 362, 10, 0x263044);
  const fill = scene.add.rectangle(w / 2 - 180, h / 2 + 14, 1, 6, 0x74cfff).setOrigin(0,.5);
  const progress = (value: number) => fill.setSize(Math.max(1, 360 * value), 6);
  scene.load.on('progress', progress);
  scene.load.once('complete', () => {
    scene.load.off('progress', progress);
    label.destroy(); track.destroy(); fill.destroy();
  });
}
