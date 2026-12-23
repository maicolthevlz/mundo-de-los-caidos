import type Phaser from 'phaser';
import type { CharId } from '../config/characters';

export type InterfaceTheme = CharId | 'STORM' | 'WOLF';
export type TouchAction = 'attack' | 'jump' | 'special' | 'super' | 'grab' | 'transform' | 'overdrive' | 'pause';

export const THEMES = {
  KIBA: { accent: 0x7dd9ff, health: 0xf46b65, energy: 0x47c9ff, special: 'native-flash-fang', super: 'native-lightning-execution' },
  SOREN: { accent: 0xf08c8e, health: 0xdd555d, energy: 0xea7b86, special: 'native-void-chain-pull', super: 'super' },
  BRANN: { accent: 0xf6b968, health: 0xd47648, energy: 0xef9b5a, special: 'native-seismic-slam', super: 'super' },
  LUNA: { accent: 0xf29bd1, health: 0xdd6089, energy: 0xd984e4, special: 'native-luna-ember', super: 'native-luna-inferno' },
  AZAEL: { accent: 0xc29eff, health: 0xd571ae, energy: 0xa98af1, special: 'native-azael-void-slash', super: 'native-azael-judgment' },
  STORM: { accent: 0xffdb8c, health: 0xe78d5e, energy: 0xffca67, special: 'skill-edict', super: 'skill-cataclysm' },
  WOLF: { accent: 0xd1e9f8, health: 0xc0667a, energy: 0x9ad5ec, special: 'native-wolf-howl', super: 'super' },
} satisfies Record<InterfaceTheme, { accent: number; health: number; energy: number; special: string; super: string }>;

const panels = ['rim', 'gimbal', 'knob', 'plaque', 'locked', 'available', 'equipped', 'coin', 'channel', 'fill', 'halo', 'combo'] as const;
const actions: TouchAction[] = ['attack', 'jump', 'special', 'super', 'grab', 'transform', 'overdrive', 'pause'];
const nativeSkills = [
  'flash-fang', 'thunder-rising', 'volt-breaker', 'raijin-dive', 'lightning-execution', 'wrath-of-the-storm',
  'void-chain-pull', 'crimson-maelstrom', 'seismic-slam', 'luna-ember', 'luna-chrono', 'luna-inferno',
  'azael-void-slash', 'azael-rift', 'azael-judgment', 'wolf-howl',
];
export const nativeIcon = (move: string) => 'native-' + move.toLowerCase().replace(/_/g, '-');

export const interfaceUrl = (id: string) =>
  new URL(import.meta.env.BASE_URL + 'assets/ui/remake/' + id + '.png', document.baseURI).href;
export const interfaceTexture = (id: string) => 'remake_' + id;
export const portraitTexture = (theme: InterfaceTheme) => interfaceTexture('portrait-' + theme.toLowerCase());
export const themeHex = (color: number) => '#' + color.toString(16).padStart(6, '0');

export function queueInterfaceImages(scene: Phaser.Scene, ids: readonly string[]): void {
  for (const id of ids) {
    const key = interfaceTexture(id);
    if (!scene.textures.exists(key)) scene.load.image(key, interfaceUrl(id));
  }
}

export function queueInterface(scene: Phaser.Scene, skills: readonly { id: string }[]): void {
  queueInterfaceImages(scene, [...panels, ...actions, 'sanctuary', ...skills.map(skill => 'skill-' + skill.id),
    ...nativeSkills.map(id => 'native-' + id),
    ...Object.keys(THEMES).map(theme => 'portrait-' + theme.toLowerCase())]);
}

export function touchArt(theme: InterfaceTheme, action: TouchAction, skill?: string): string {
  if (skill) return 'skill-' + skill;
  if (action === 'special' || action === 'super') return THEMES[theme][action];
  return action;
}

export function interfaceIcon(id: string, className = 'ui-art'): string {
  return '<img class="' + className + '" src="' + interfaceUrl(id) + '" alt="" draggable="false">';
}
