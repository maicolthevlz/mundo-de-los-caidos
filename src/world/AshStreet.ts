import Phaser from 'phaser';
import { comodidad } from '../config/comfort';
import { FlickeringLight } from './ambient/FlickeringLight';
import { ASH_STREET_END, ASH_STREET_MARKET, ASH_STREET_STEAM_DRAIN, STREET, envKey, type EnvMeta } from './envConfig';

const FACADE_ART = ['ash_workshop', 'ash_market', 'ash_service'];
const SURFACE_ART = ['ash_surface_west', 'ash_surface_center', 'ash_surface_east'];
const SURFACE_BLEND_WORLD = 275;

export class AshStreet {
  readonly ready: boolean;
  readonly blendStart = ASH_STREET_END - SURFACE_BLEND_WORLD;
  private fixture?: FlickeringLight;
  private cable?: Phaser.GameObjects.Image;
  private cableScale = 1;
  private elapsed = 0;

  constructor(private scene: Phaser.Scene, private meta: EnvMeta) {
    this.ready = [...FACADE_ART, ...SURFACE_ART, 'ash_goods', 'ash_cable', 'ash_drain']
      .every((id) => meta[id] && scene.textures.exists(envKey(id)));
    if (!this.ready) return;

    this.placeStrip(FACADE_ART, STREET.buildingBase - 856, 856, -77);
    this.placeStrip(SURFACE_ART, STREET.sidewalkTop, STREET.roadBottom - STREET.sidewalkTop, -56);

    this.decal('ash_drain', 930, 778, 135, -54).setAlpha(.91);
    const drain = ASH_STREET_STEAM_DRAIN;
    this.decal('ash_drain', drain.x, drain.y, 108, -54).setAlpha(.86);
    this.decal('ash_goods', 1820, 731, 310, 731);
    scene.add.image(1810, 728, 'shadow').setDisplaySize(165, 29).setAlpha(.46).setDepth(730);
    this.cable = this.decal('ash_cable', 785, 226, 515, -76);
    this.cableScale = this.cable.scaleY;

    const { x, y } = ASH_STREET_MARKET;
    const lamp = this.light(x, y, 130, 126, -75);
    const threshold = this.light(x - 26, 679, 322, 144, -55);
    const spill = this.light(x - 46, 750, 255, 52, -53);
    this.fixture = new FlickeringLight([
      { img: lamp, base: .24 },
      { img: threshold, base: .18 },
      { img: spill, base: .12 },
    ], 'buzz', 24, .79);
  }

  private placeStrip(ids: string[], y: number, height: number, depth: number): void {
    const scale = ASH_STREET_END / ids.reduce((width, id) => width + this.meta[id].w, 0);
    let x = 0;
    for (const id of ids) {
      const width = this.meta[id].w * scale;
      this.scene.add.image(x, y, envKey(id)).setOrigin(0).setDisplaySize(width, height).setDepth(depth);
      x += width;
    }
  }

  private decal(id: string, x: number, y: number, width: number, depth: number): Phaser.GameObjects.Image {
    const m = this.meta[id];
    return this.scene.add.image(x, y, envKey(id))
      .setOrigin((m.px ?? 0) / m.w, (m.py ?? 0) / m.h).setScale(width / m.w).setDepth(depth);
  }

  private light(x: number, y: number, width: number, height: number, depth: number): Phaser.GameObjects.Image {
    return this.scene.add.image(x, y, 'fx_glow').setDisplaySize(width, height)
      .setTint(0xffad59).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
  }

  update(scrollX: number, delta: number): void {
    if (!this.ready || scrollX > ASH_STREET_END + 250) return;
    this.elapsed += delta;
    if (this.cable) this.cable.scaleY = this.cableScale * (1 + Math.sin(this.elapsed * .0018) * .034);
    this.fixture?.update(this.elapsed * comodidad.destellos, delta);
  }
}
