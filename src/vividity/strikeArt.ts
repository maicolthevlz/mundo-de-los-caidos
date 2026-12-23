import type Phaser from 'phaser';
import type { HitData } from '../config/types';
import type { Fighter } from '../core/Fighter';
import type { MoveHost } from '../entities/KibaSpecials';

const trails = {
  wolfCounter: { art: 'fang', part: 'hand', start: 8, width: 148, height: 93, pivot: .67, color: 0xffa560, sound: 'vv_fangContact' },
  cross: { art: 'mercury', part: 'hand', start: 10, width: 234, height: 90, pivot: .76, color: 0x7dffe9, sound: 'vv_mercuryContact' },
  heaven: { art: 'heaven', part: 'hand', start: 19, width: 170, height: 208, pivot: .61, color: 0xffd991, sound: 'vv_heavenContact' },
  talon: { art: 'heel', part: 'foot', start: 11, width: 172, height: 140, pivot: .71, color: 0xff9361, sound: 'vv_heelContact' },
} as const;

type FeaturedMove = keyof typeof trails;
const contactMoves = new Map<string, FeaturedMove>([
  ['VV_WOLF_COUNTER', 'wolfCounter'], ['VV_CROSS', 'cross'], ['VV_HEAVEN', 'heaven'],
  ['VV_HEAVEN_FAN', 'heaven'], ['VV_TALON', 'talon'], ['VV_TALON_LAND', 'talon'],
]);
const texture = (art: string, frame: number) => 'vv_trace_' + art + '_' + frame;

export function queueStrikeArt(loader: Phaser.Loader.LoaderPlugin): void {
  for (const { art } of Object.values(trails)) for (let frame = 1; frame <= 8; frame++) {
    const path = import.meta.env.BASE_URL + 'assets/game/vivid-strikes/' + art + '_' + frame + '.png';
    loader.image(texture(art, frame), new URL(path, document.baseURI).href);
  }
}

/** Swings follow the authored socket, including facing changes and the attacker's hitstop. */
export function updateStrikeTrail(name: string, k: MoveHost, tick: number, anchorCel: string): void {
  if (!Object.prototype.hasOwnProperty.call(trails, name)) return;
  const spec = trails[name as FeaturedMove];
  const elapsed = tick - spec.start;
  if (elapsed < 0) return;
  if (elapsed >= 16) { clearStrikeTrail(k); return; }
  const anchor = k.socketAt?.(anchorCel, spec.part);
  const scene = k.world.scene;
  const id = texture(spec.art, 1 + Math.floor(elapsed / 2));
  if (!anchor || !scene.textures.exists(id)) return;
  let trail = k.md.strikeTrail as Phaser.GameObjects.Image | undefined;
  if (!trail) {
    trail = scene.add.image(anchor.x, anchor.y, id);
    k.md.strikeTrail = trail;
  }
  trail.setTexture(id).setPosition(anchor.x, anchor.y).setFlipX(k.facing < 0)
    .setOrigin(k.facing > 0 ? spec.pivot : 1 - spec.pivot, spec.art === 'heaven' ? .66 : .5)
    .setDepth(k.y + .2).setDisplaySize(spec.width, spec.height);
}

export function clearStrikeTrail(k: MoveHost): void {
  const trail = k.md.strikeTrail as Phaser.GameObjects.Image | undefined;
  trail?.destroy();
  delete k.md.strikeTrail;
}

/** This layer is spawned by resolved damage, so a whiff only shows the swing. */
export function strikeContact(scene: Phaser.Scene, a: Fighter, d: Fighter, hit: HitData): void {
  const name = contactMoves.get(hit.attackId);
  if (!name) return;
  const spec = trails[name];
  const id = texture(spec.art, 3);
  if (!scene.textures.exists(id)) return;
  const burst = scene.add.image(hit.px, d.y - hit.py, id)
    .setFlipX(hit.dir < 0).setDepth(d.y + .25).setDisplaySize(spec.width * .62, spec.height * .54);
  burst.setTint(spec.color);
  scene.tweens.add({
    targets: burst, alpha: 0, scaleX: burst.scaleX * 1.3, scaleY: burst.scaleY * 1.24,
    duration: 115, ease: 'Quad.easeOut', onComplete: () => burst.destroy(),
  });
  a.world.sfx.playDetail(spec.sound, .56);
}
