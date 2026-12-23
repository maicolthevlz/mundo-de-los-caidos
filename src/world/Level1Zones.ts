import Phaser from 'phaser';
import { quality } from '../config/quality';
import { GAME_H, GAME_W } from '../config/gameConfig';
import { BUILDING_PARALLAX, BUILDING_SCALE, EnvMeta, envKey, FAR_PARALLAX, GROUND_SX, GROUND_SY, SIDEWALK_SX, STREET } from './envConfig';
import { CalleDeCeniza } from './CalleDeCeniza';
import { L1 } from './level1';
import { makeZoneTextures, rng } from './zoneTextures';
import {NATIVE_ENV,nativeImage,nativeKey} from './definitive/catalog';
import {HERCULES_ARENA} from '../apocalypse/HerculesSetpiece';

// =====================================================================
//  ZONAS NUEVAS DEL NIVEL 1 (después del tramo de calle original, que NO se toca):
//  CALLEJÓN → puerta de mantenimiento → DESCENSO → ALCANTARILLADO → SUBIDA → SUPERFICIE DESTRUIDA → ARENA FINAL.
//  Todo el arte de estas zonas es TEMP_ procedural (ver zoneTextures.ts). Mismo plano de suelo y misma escala de
//  personajes/props en todas las zonas: solo cambia el decorado.
//  Los muros interiores son de altura completa (tapan cielo/edificios de la calle) y llevan jambas físicas en
//  cada transición: la ruta se recorre andando, sin teletransportes (solo un parpadeo breve al cruzar el umbral).
// =====================================================================
const WALL_TOP = -140;
const WALL_BASE = 745; // línea donde el muro toca el suelo

interface Flick { img: Phaser.GameObjects.Image; base: number; seed: number; broken: boolean }
interface Vent { x: number; y: number; next: number; every: [number, number]; big?: boolean }
interface Fire { x: number; y: number; next: number; s: number }

export class Level1Zones {
  private flick: Flick[] = [];
  private vents: Vent[] = [];
  private fires: Fire[] = [];
  private water: Phaser.GameObjects.TileSprite[] = [];
  /** Charcos (zonas mojadas donde los personajes se reflejan). */
  readonly wet: { x0: number; x1: number; y0: number; y1: number }[] = [];
  private grade!: Phaser.GameObjects.Rectangle;
  private alarm!: Phaser.GameObjects.Rectangle;
  private alarmOn = false;
  private t = 0;

  /** Claves de color de ambiente por x de mundo (centro de pantalla): [x, color, alpha]. */
  private static readonly GRADE: [number, number, number][] = [
    [0, 0x000000, 0], [5400, 0x000000, 0], [6200, 0x10143a, 0.22], [8000, 0x0c1030, 0.3],
    [8700, 0x04060e, 0.34], [9800, 0x020308, 0.5], [10600, 0x061018, 0.3], [12800, 0x0a0a18, 0.32],
    [13400, 0x1a1008, 0.26], [15000, 0x1a0c08, 0.3], [16300, 0x1a0e08, 0.22], [16700, 0x2a1008, 0.14], [17600, 0x2a1008, 0.12], [18400, 0x300e06, 0.2],
    [20800, 0x2a0a14, 0.22], [21800, 0x240a38, 0.24], [23220, 0x240a38, 0.24],
  ];

  constructor(private scene: Phaser.Scene, private meta: EnvMeta, private street: CalleDeCeniza) {
    makeZoneTextures(scene);
    this.alley();
    this.descent();
    this.sewer();
    this.exitStairs();
    this.ruins();
    this.arena();
    this.overlays();
  }

  /** Suelo largo en tramos de ≤1900 px (textura máxima segura) con fundido entre tramos (como la calle original). */
  private longSegment(base: string, xs: number, xe: number, y: number, h: number, ids: string[], sx: number, sy: number, seed: number, tint: number, depth: number, firstFade: number): void {
    const CH = 1900, FD = 380;
    for (let i = 0, cx = xs; cx < xe; i++, cx += CH) {
      const x0 = i === 0 ? cx : cx - FD;
      this.street.segment(`${base}_${i}`, x0, Math.min(xe, cx + CH), y, h, ids, sx, sy, i === 0 ? firstFade : FD, seed + i * 31, tint, depth);
    }
  }

  private img(key: string, x: number, y: number, depth: number, ox = 0.5, oy = 1) {
    return this.scene.add.image(x, y, key).setOrigin(ox, oy).setDepth(depth);
  }
  private envImg(id: string, x: number, y: number, depth: number) { return this.scene.add.image(x, y, envKey(id)).setDepth(depth); }
  private tile(key: string, x: number, y: number, w: number, h: number, depth: number, tint = 0xffffff) {
    return this.scene.add.tileSprite(x, y, w, h, key).setOrigin(0, 0).setDepth(depth).setTint(tint);
  }
  private rect(x: number, y: number, w: number, h: number, color: number, a: number, depth: number, add = false) {
    const r = this.scene.add.rectangle(x, y, w, h, color, a).setOrigin(0, 0).setDepth(depth);
    if (add) r.setBlendMode(Phaser.BlendModes.ADD);
    return r;
  }
  /** Degradado horizontal (negro→transparente) sobre un rango de mundo. */
  private hgrad(x0: number, x1: number, y0: number, y1: number, color: number, a: number, depth: number, flip = false, add = false) {
    const im = this.scene.add.image(x0, y0, 'TEMP_hgrad').setOrigin(0, 0).setDisplaySize(x1 - x0, y1 - y0).setTint(color).setAlpha(a).setDepth(depth).setFlipX(flip);
    if (add) im.setBlendMode(Phaser.BlendModes.ADD);
    return im;
  }
  private vgrad(x0: number, x1: number, y0: number, y1: number, color: number, a: number, depth: number, flip = false) {
    return this.scene.add.image(x0, y0, 'TEMP_vgrad').setOrigin(0, 0).setDisplaySize(x1 - x0, y1 - y0).setTint(color).setAlpha(a).setDepth(depth).setFlipY(flip);
  }
  private glow(x: number, y: number, size: number, color: number, a: number, depth: number) {
    return this.scene.add.image(x, y, 'TEMP_blob').setDisplaySize(size, size).setTint(color).setAlpha(a).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
  }
  /** Foco de fuego: brasa fija (resplandor ADD que parpadea) + llamas/humo emitidos en update(). */
  private addFire(x: number, y: number, s: number, seed: number): void {
    this.fires.push({ x, y, next: seed % 500, s });
    const g = this.glow(x, y - 30 * s, 300 * s, 0xff7a2a, 0.5, 8800);
    this.flick.push({ img: g, base: 0.5, seed: 200 + seed, broken: false });
    const g2 = this.glow(x, y - 20 * s, 120 * s, 0xffe0a0, 0.55, 8801);
    this.flick.push({ img: g2, base: 0.55, seed: 300 + seed, broken: false });
  }
  private lamp(x: number, y: number, depth: number, broken = false, color = 0xfff0b0, seed = 1) {
    const l = this.img('l1_lamp', x, y, depth - 0.1, 0.5, 0);
    if (broken) l.setTint(0x666a74);
    const g = this.glow(x, y + 78, 260, color, broken ? 0.0 : 0.55, depth - 0.2);
    const cone = this.scene.add.image(x, y + 84, 'TEMP_cone').setOrigin(0.5, 0).setDisplaySize(420, 640).setTint(color).setAlpha(broken ? 0 : 0.34).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth - 0.3);
    this.flick.push({ img: g, base: broken ? 0 : 0.55, seed, broken });
    this.flick.push({ img: cone, base: broken ? 0 : 0.34, seed, broken });
  }
  /** Mancha de luz en el suelo (ADD) bajo una lámpara. */
  private floorPool(x: number, y: number, w: number, color = 0xfff0b0, a = 0.22) {
    this.scene.add.image(x, y, 'TEMP_puddle').setDisplaySize(w, w * 0.22).setTint(color).setAlpha(a).setBlendMode(Phaser.BlendModes.ADD).setDepth(11);
  }
  private threshold(x: number, w = 34) {
    if(NATIVE_ENV.complete&&this.scene.textures.exists(nativeKey('column'))){const f=NATIVE_ENV.frames.column;nativeImage(this.scene,'column',x+w/2,WALL_BASE,80).setScale((WALL_BASE-WALL_TOP)/(f.h-28)).setDepth(-74.1);}
  }
  /** Alpha-composite an existing PNG tile at an exit: a mask, not new drawn scenery. */
  private exitBlend(key:string,x:number,y:number,width:number,height:number,texture:string,tint:number,depth:number,phase:number,sy=1):void {
    if(this.scene.textures.exists(key))this.scene.textures.remove(key);
    const tex=this.scene.textures.createCanvas(key,width,height)!,c=tex.getContext(),im=this.scene.textures.get(texture).getSourceImage() as HTMLImageElement;
    c.save();c.scale(1,sy);const offset=phase%im.width;c.translate(-offset,0);c.fillStyle=c.createPattern(im,'repeat')!;c.fillRect(offset,0,width,height/sy);c.restore();
    const g=c.createLinearGradient(0,0,width,0);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(1,'rgba(255,255,255,0)');c.globalCompositeOperation='destination-in';c.fillStyle=g;c.fillRect(0,0,width,height);tex.refresh();
    this.scene.add.image(x,y,key).setOrigin(0).setTint(tint).setDepth(depth);
  }

  // =================================================================== CALLEJÓN
  private alley(): void {
    const s = this.scene, [x0, x1] = L1.alley, r = rng(5);
    const W = x1 - x0;
    // muro de ladrillo de altura completa (borde izquierdo = esquina del edificio: tapa el parallax de la calle)
    this.tile('l1_brick', x0, WALL_TOP, W, 700 - WALL_TOP, -78, 0x8f7f94);
    this.vgrad(x0, x1, WALL_TOP, 420, 0x04040c, 0.85, -77);
    this.rect(x0 - 6, WALL_TOP, 46, 700 - WALL_TOP, 0x1a1420, 1, -77); // pilastra de la esquina
    this.rect(x0 + 40, WALL_TOP, 8, 700 - WALL_TOP, 0x5a4a62, 0.7, -77);
    this.hgrad(x0 + 48, x0 + 380, WALL_TOP, 700, 0x05050c, 0.55, -76.9); // sombra de la esquina sobre el muro
    // ventanas: dos plantas, mezcla de encendidas/oscuras/tapiadas
    for (let x = x0 + 130; x < x1 - 480; x += 210 + r() * 80) {
      for (const y of [230, 470]) {
        const roll = r();
        const key = roll < 0.22 ? 'l1_win_lit' : roll < 0.6 ? 'l1_win_dark' : 'l1_win_board';
        this.img(key, x + r() * 30, y, -76, 0.5, 0.5);
        if (key === 'l1_win_lit') this.glow(x + 8, y + 40, 300, 0xffa840, 0.3, -75.9);
      }
    }
    // tuberías verticales y cajas de aire
    for (const x of [x0 + 520, x0 + 1210, x0 + 1900, x0 + 2300]) {
      const p = s.add.tileSprite(x, WALL_TOP,30,700-WALL_TOP,'TEMP_pipe_v').setOrigin(0.5, 0).setDepth(-75).setTint(0x6a6070);
      void p;
    }
    // escaleras de incendios
    for (const x of [x0 + 380, x0 + 1480, x0 + 2200]) this.img('l1_fireescape', x, 700, -74, 0.5, 1).setAlpha(0.95).setTint(0xb8b0c8);
    // Existing illustrated cable replaces the rectangle clothesline.
    if(s.textures.exists(nativeKey('cable'))){const f=NATIVE_ENV.frames.cable;nativeImage(s,'cable',x0+970,300,200).setOrigin(f.px/f.w,14/f.h).setDepth(-73.5);}
    // neón parpadeante
    const neon = this.img('l1_neon', x0 + 1750, 440, -73, 0.5, 0.5);
    this.flick.push({ img: neon, base: 1, seed: 7, broken: false });
    this.glow(x0 + 1750, 440, 420, 0xff3aa0, 0.28, -72.9);
    // mobiliario del callejón (detrás de la banda jugable → el personaje pasa por delante)
    this.img('l1_dumpster', x0 + 900, 756, 756);
    this.img('l1_dumpster', x0 + 1960, 758, 758).setFlipX(true);
    this.img('TEMP_crate', x0 + 330, 754, 754, 0.5, 1).setScale(0.9);
    this.img('TEMP_crate', x0 + 420, 756, 756, 0.5, 1).setScale(0.9);
    this.img('TEMP_crate', x0 + 375, 666, 700, 0.5, 1).setScale(0.8).setAngle(-4);
    this.img('l1_bags', x0 + 1400, 758, 758).setScale(1.2);
    this.img('l1_bags', x0 + 2080, 760, 760).setScale(1.0).setFlipX(true);
    // suelo: asfalto oscuro agrietado que se funde con la calle, base de muro oscura y charcos
    this.longSegment('alley_floor', x0, x1 + 380, 700, 410, ['asphalt_dark', 'asphalt_cracked_heavy', 'asphalt_used'], GROUND_SX, GROUND_SY, 4242, 0x6a6a88, -59, 380);
    this.scene.add.image(x0, 700, 'basegrad').setOrigin(0, 1).setDisplaySize(W, 96).setDepth(-58);
    for (let i = 0; i < 9; i++) { const px = x0 + 200 + r() * (W - 400), py = 800 + r() * 230, pw = 190 + r() * 150; this.scene.add.image(px, py, 'TEMP_puddle').setDisplaySize(pw, 60).setAlpha(0.7).setDepth(9); this.wet.push({ x0: px - pw * 0.38, x1: px + pw * 0.38, y0: py - 10, y1: py + 10 }); }
    for (let i = 0; i < 6; i++) {
      const id = ['debris_brick_01', 'debris_concrete_small_01', 'debris_metal_scrap_01', 'overlay_dirt_01', 'overlay_ash_small_01'][i % 5];
      if (this.street.has(id)) this.envImg(id, x0 + 150 + r() * (W - 300), 790 + r() * 250, 10).setScale(GROUND_SX * (id.startsWith('debris') ? 0.6 : 1), GROUND_SY * (id.startsWith('debris') ? 0.6 : 1));
    }
    // PUERTA DE MANTENIMIENTO (final del callejón)
    this.img('l1_door', L1.door, WALL_BASE, -72, 0.5, 1);
    this.glow(L1.door, 560, 420, 0xff3a2a, 0.22, -71.9);
    const red = this.glow(L1.door - 110, 300, 190, 0xff2a1a, 0.7, -71.8);
    this.flick.push({ img: red, base: 0.7, seed: 99, broken: false });
    this.hgrad(x1 - 200, x1, WALL_TOP, 700, 0x000000, 0.55, -71.5); // el callejón se oscurece hacia la puerta
  }

  // =================================================================== DESCENSO (escaleras hacia abajo)
  private descent(): void {
    const s = this.scene, [x0, x1] = L1.descent, W = x1 - x0;
    this.tile('l1_concrete', x0, WALL_TOP, W, WALL_BASE - WALL_TOP, -78, 0x8a929e);
    this.hgrad(x0, x1, WALL_TOP, WALL_BASE, 0x000000, 0.78, -77);
    this.vgrad(x0, x1, WALL_TOP, 360, 0x000000, 0.6, -76.9);
    // jamba de la puerta (el umbral físico entre callejón y subsuelo)
    this.rect(x0 - 20, WALL_TOP, 52, WALL_BASE - WALL_TOP, 0x20242c, 1, -76);
    this.rect(x0 + 32, WALL_TOP, 10, WALL_BASE - WALL_TOP, 0x6a7280, 0.6, -76);
    this.threshold(x0 - 16);
    // escalera vista de perfil, bajando hacia la derecha (pasamanos + peldaños + tramo de descanso)
    if(NATIVE_ENV.complete&&s.textures.exists(nativeKey('stairs'))){nativeImage(s,'stairs',x0+W/2,744,Math.min(1280,W-180)).setFlipX(true).setDepth(-74);}
    else {
    const g = s.add.graphics().setDepth(-74);
    const stepsRun = 64, rise = 28, n = 21;
    for (let i = 0; i < n; i++) {
      const sx = x0 + 120 + i * stepsRun, sy = 170 + i * rise;
      g.fillStyle(0x1b1f26, 1); g.fillPoints([new Phaser.Geom.Point(sx, sy), new Phaser.Geom.Point(sx + stepsRun, sy), new Phaser.Geom.Point(sx + stepsRun, sy + 120), new Phaser.Geom.Point(sx, sy + 120 - rise)], true);
      g.fillStyle(0x727b88, 1); g.fillRect(sx, sy - 5, stepsRun, 8);
      g.fillStyle(0x0c0e12, 0.8); g.fillRect(sx + stepsRun - 3, sy + 3, 3, rise);
    }
    g.lineStyle(7, 0x0d0f14, 1); g.beginPath(); g.moveTo(x0 + 120, 70); g.lineTo(x0 + 120 + n * stepsRun, 70 + n * rise); g.strokePath();
    g.lineStyle(3, 0x4a525e, 1); g.beginPath(); g.moveTo(x0 + 120, 74); g.lineTo(x0 + 120 + n * stepsRun, 74 + n * rise); g.strokePath();
    for (let i = 0; i <= n; i += 3) { g.lineStyle(5, 0x0d0f14, 1); g.beginPath(); g.moveTo(x0 + 120 + i * stepsRun, 70 + i * rise); g.lineTo(x0 + 120 + i * stepsRun, 170 + i * rise); g.strokePath(); }
    }
    // luces de emergencia rojas
    for (const [dx, y] of [[300, 120], [760, 220], [1220, 330]] as [number, number][]) {
      const lx = x0 + dx;
      const l = this.glow(lx, y, 230, 0xff2a1a, 0.5, -73.9); this.flick.push({ img: l, base: 0.5, seed: dx, broken: false });
      this.scene.add.rectangle(lx, y, 26, 18, 0xff5a40).setDepth(-73.8);
      this.scene.add.image(lx, y + 8, 'TEMP_cone').setOrigin(0.5, 0).setDisplaySize(300, 520).setTint(0xff3020).setAlpha(0.2).setBlendMode(Phaser.BlendModes.ADD).setDepth(-73.85);
    }
    // suelo: hormigón con escalones en perspectiva (tramos inclinados que se oscurecen)
    this.tile('l1_floor', x0, WALL_BASE, W + 20, 1110 - WALL_BASE, -59, 0x6a727e).setTileScale(1, 0.62);
    const f = s.add.graphics().setDepth(-58.6);
    for (let x = x0 + 80; x < x1 - 40; x += 112) {
      f.fillStyle(0x000000, 0.28); f.fillPoints([new Phaser.Geom.Point(x, WALL_BASE), new Phaser.Geom.Point(x + 22, WALL_BASE), new Phaser.Geom.Point(x - 46, 1110), new Phaser.Geom.Point(x - 68, 1110)], true);
      f.fillStyle(0xaab4c4, 0.18); f.fillPoints([new Phaser.Geom.Point(x + 22, WALL_BASE), new Phaser.Geom.Point(x + 28, WALL_BASE), new Phaser.Geom.Point(x - 40, 1110), new Phaser.Geom.Point(x - 46, 1110)], true);
    }
    this.hgrad(x0, x1, WALL_BASE, 1110, 0x000000, 0.7, -58.5);
    this.scene.add.image(x0, WALL_BASE, 'basegrad').setOrigin(0, 1).setDisplaySize(W, 70).setDepth(-58);
    this.hgrad(x1 - 160, x1 + 40, WALL_TOP, 1110, 0x000000, 0.4, -57); // fondo del descenso → ya es sótano
  }

  // =================================================================== ALCANTARILLADO
  private sewer(): void {
    const s = this.scene, [x0, x1] = L1.sewer, W = x1 - x0, r = rng(909);
    this.tile('l1_concrete', x0, WALL_TOP, W, WALL_BASE - WALL_TOP, -78, 0x7e8794);
    this.vgrad(x0, x1, WALL_TOP, 330, 0x000000, 0.72, -77);   // bóveda oscura
    this.vgrad(x0, x1, 560, WALL_BASE, 0x000000, 0.35, -76.95, true); // pie de muro sombreado
    // costillas estructurales cada ~640 px (ritmo de la bóveda)
    for (let x = x0 + 260; x < x1 - 120; x += 640) {
      const w = 74;
      this.tile('l1_concrete', x, WALL_TOP, w, WALL_BASE - WALL_TOP, -76.5, 0x59616c);
      this.hgrad(x, x + w, WALL_TOP, WALL_BASE, 0x000000, 0.55, -76.4);
      this.rect(x - 4, WALL_TOP, 6, WALL_BASE - WALL_TOP, 0x0a0c10, 0.8, -76.3);
    }
    // tuberías horizontales (3 niveles) + remates y válvulas
    const pipes: [number, number, number, number][] = [[28, 64, 0x6a7a8a, 0], [92, 40, 0x7a5a48, 0], [150, 52, 0x4a6a64, 0]];
    for (const [y, h, tint] of pipes.map((p) => [p[0], p[1], p[2]])) {
      this.tile('TEMP_pipe_h',x0,y,x1-x0,h,-75,tint).setTileScale(1,h/48);
    }
    for (const x of [x0+700,x0+2100,x0+2780]) { // risers also referenced by the animated valves
      s.add.tileSprite(x,150,34,WALL_BASE-150,'TEMP_pipe_v').setOrigin(0.5,0).setDepth(-74.5).setTint(0x7a8490);
    }
    // Feed the actual destructible leaking outlet at (11300,790), rather than leaving a capped cylinder isolated.
    s.add.tileSprite(11300,150,34,400,'TEMP_pipe_v').setOrigin(.5,0).setDepth(-74.5).setTint(0x7a8490);
    // placas, manchas y compuertas por sub-área
    for (const [dx,y,id] of [[520,400,'junction_box'],[1360,450,'grate'],[1780,360,'grate'],[2920,440,'junction_box']] as [number,number,string][]) {
      const x=x0+dx;
      if(NATIVE_ENV.complete&&s.textures.exists(nativeKey(id)))nativeImage(s,id,x,y+40,id==='junction_box'?90:120).setDepth(-74.3);
    }
    // nichos con cajas y barriles decorativos
    for (let x = x0 + 700; x < x1 - 300; x += 900 + r() * 700) {
      this.img('TEMP_crate', x, 752, 752, 0.5, 1).setScale(1.0);
      this.img('TEMP_crate', x + 112, 754, 754, 0.5, 1).setScale(0.9).setAngle(r() * 6 - 3);
      if (r() < 0.5) this.img('TEMP_crate', x + 56, 650, 700, 0.5, 1).setScale(0.8).setAngle(r() * 8 - 4);
    }
    // lámparas industriales (algunas rotas) con cono + mancha de luz en el suelo
    let li = 0;
    for (let x = x0 + 360; x < x1 - 100; x += 560 + r() * 320) {
      const broken = r() < 0.16;
      this.lamp(x, 150, -73, broken, li % 5 === 3 ? 0xffb070 : 0xe8f2ff, 31 + li);
      if (!broken) this.floorPool(x + 30, 930, 520, li % 5 === 3 ? 0xffb070 : 0xe0f0ff, 0.2);
      li++;
    }
    // suelo: hormigón en perspectiva + rejillas + charcos
    this.tile('l1_floor', x0, WALL_BASE, W, 1110 - WALL_BASE, -59, 0x707a86).setTileScale(1, 0.62);
    this.scene.add.image(x0, WALL_BASE, 'basegrad').setOrigin(0, 1).setDisplaySize(W, 80).setDepth(-58);
    for (let x = x0 + 300; x < x1 - 200; x += 700 + r() * 600) this.scene.add.image(x, 800 + r() * 220, 'l1_grate').setDepth(8).setAlpha(0.95).setScale(1.0, 0.55);
    for (let i = 0; i < 24; i++) { const px = x0 + 200 + r() * (W - 400), py = 790 + r() * 240, pw = 180 + r() * 220; s.add.image(px, py, 'TEMP_puddle').setDisplaySize(pw, 56).setAlpha(0.85).setDepth(9); this.wet.push({ x0: px - pw * 0.38, x1: px + pw * 0.38, y0: py - 10, y1: py + 10 }); }
    // CANAL de agua (cámara de válvulas y tramo central): franja baja tras la banda jugable
    for (const [a, b] of [[x0 + 1050, x0 + 2250], [x0 + 2450, x0 + 2950]]) {
      const w = this.tile('TEMP_water', a, 1020, b - a, 100, 7, 0x86b4c0); w.setTileScale(1, 0.8); this.water.push(w);
      s.add.rectangle(a, 1016, b - a, 10, 0x2c323c).setOrigin(0, 0).setDepth(8);
      s.add.rectangle(a, 1016, b - a, 3, 0x8a93a0).setOrigin(0, 0).setDepth(8.1);
    }
    // vapor: respiraderos (periódicos) y el gran escape de la cámara de válvulas
    for (const [x, y, big] of [[x0 + 700, 560, false], [x0 + 2100, 600, true], [x0 + 2780, 540, false]] as [number, number, boolean][]) {
      this.vents.push({ x, y, next: r() * 1500, every: big ? [300, 700] : [900, 1800], big });
      this.img('TEMP_valve', x, y + 24, -74.2, 0.5, 0.5).setScale(0.45);
    }
    this.threshold(x0 - 12);
  }

  // =================================================================== SUBIDA (escaleras hacia arriba → luz del exterior)
  private exitStairs(): void {
    const s = this.scene, [x0, x1] = L1.exitStairs, W = x1 - x0;
    this.tile('l1_concrete', x0, WALL_TOP, W, WALL_BASE - WALL_TOP, -78, 0x8a929e);
    this.hgrad(x0, x1, WALL_TOP, WALL_BASE, 0x000000, 0.72, -77, true); // oscuro a la izquierda → claro a la derecha
    this.exitBlend('l1_exit_wall_blend',x1,WALL_TOP,380,WALL_BASE-WALL_TOP,'l1_concrete',0x8a929e,-78,W);
    this.vgrad(x0, x1, WALL_TOP, 360, 0x000000, 0.5, -76.9);
    // escalera subiendo hacia la derecha
    if(NATIVE_ENV.complete&&s.textures.exists(nativeKey('stairs'))){nativeImage(s,'stairs',x0+W/2,744,Math.min(1280,W-160)).setDepth(-74);}
    else {
    const g = s.add.graphics().setDepth(-74);
    const run = 60, rise = 26, n = 22;
    for (let i = 0; i < n; i++) {
      const sx = x0 + 100 + i * run, sy = 700 - i * rise;
      g.fillStyle(0x1b1f26, 1); g.fillPoints([new Phaser.Geom.Point(sx, sy), new Phaser.Geom.Point(sx + run, sy), new Phaser.Geom.Point(sx + run, sy + 130), new Phaser.Geom.Point(sx, sy + 130)], true);
      g.fillStyle(0x8a93a0, 1); g.fillRect(sx, sy - 4, run, 8);
    }
    g.lineStyle(7, 0x0d0f14, 1); g.beginPath(); g.moveTo(x0 + 100, 610); g.lineTo(x0 + 100 + n * run, 610 - n * rise); g.strokePath();
    for (let i = 0; i <= n; i += 3) { g.lineStyle(5, 0x0d0f14, 1); g.beginPath(); g.moveTo(x0 + 100 + i * run, 610 - i * rise); g.lineTo(x0 + 100 + i * run, 700 - i * rise); g.strokePath(); }
    }
    // luz cálida del exterior (humo naranja) y rayos
    this.hgrad(x0 + W * 0.45, x1, WALL_TOP, WALL_BASE, 0xff7a30, 0.55, -73, false, true);
    this.lamp(x0 + 480, 140, -73, false, 0xe8f2ff, 71);
    this.lamp(x0 + 1000, 150, -73, true, 0xe8f2ff, 72);
    // suelo: mismo hormigón; tramos de peldaño
    this.tile('l1_floor', x0, WALL_BASE, W, 1110 - WALL_BASE, -59, 0x7a828e).setTileScale(1, 0.62);
    this.exitBlend('l1_exit_floor_blend',x1,WALL_BASE,380,1110-WALL_BASE,'l1_floor',0x7a828e,-59,W,.62);
    const f = s.add.graphics().setDepth(-58.6);
    for (let x = x0 + 120; x < x1 - 60; x += 112) {
      f.fillStyle(0x000000, 0.25); f.fillPoints([new Phaser.Geom.Point(x, WALL_BASE), new Phaser.Geom.Point(x + 22, WALL_BASE), new Phaser.Geom.Point(x - 46, 1110), new Phaser.Geom.Point(x - 68, 1110)], true);
      f.fillStyle(0xffd0a0, 0.14); f.fillPoints([new Phaser.Geom.Point(x + 22, WALL_BASE), new Phaser.Geom.Point(x + 28, WALL_BASE), new Phaser.Geom.Point(x - 40, 1110), new Phaser.Geom.Point(x - 46, 1110)], true);
    }
    this.hgrad(x0, x1, WALL_BASE, 1110, 0x000000, 0.55, -58.5, true);
    this.scene.add.image(x0, WALL_BASE, 'basegrad').setOrigin(0, 1).setDisplaySize(W, 70).setDepth(-58);
    // puerta de salida: hueco luminoso con humo
    this.img('l1_exitdoor', x1 - 150, WALL_BASE, -72, 0.5, 1);
    this.glow(x1 - 150, 560, 700, 0xff9040, 0.5, -71.9);
    this.threshold(x1 - 8);
  }

  // =================================================================== SUPERFICIE DESTRUIDA
  private ruins(): void {
    const s = this.scene, [x0, x1] = L1.ruins, r = rng(1313);
    // parallax: cielo/skyline lejano + edificios cercanos, colocados para cubrir TODO el scroll de la zona (+ la subida)
    const sA = x0 - 2200, sB = HERCULES_ARENA.end - GAME_W;    // the same native street continues through the colossus encounter
    const order = ['partial_collapse_10', 'brutalist_08', 'fireescape_apartments_07', 'artdeco_09', 'corner_market_06', 'partial_collapse_10', 'brutalist_08'];
    // lejano (sf .4)
    let fx = FAR_PARALLAX * sA - 160, i = 3;
    while (fx < FAR_PARALLAX * sB + GAME_W + 200) {
      const id = order[i++ % order.length];
      const m = this.meta['bld_' + id];
      const sc = 0.5 / (m.t ?? 1) * (0.85 + 0.3 * ((i * 53) % 10) / 10);
      s.add.image(fx, STREET.buildingBase - 12, envKey('bld_' + id)).setOrigin(0, 1).setScale(sc).setScrollFactor(FAR_PARALLAX, 1).setDepth(-95).setTint(0x3a2a48).setAlpha(0.95).setFlipX(i % 2 === 0);
      fx += m.w * sc * 0.82;
    }
    s.add.rectangle(FAR_PARALLAX * sA - 200, STREET.buildingBase - 230, FAR_PARALLAX * (sB - sA) + GAME_W + 600, 250, 0x5a2a30, 0.34).setOrigin(0).setScrollFactor(FAR_PARALLAX, 1).setDepth(-94);
    // cercano (sf .82): orden distinto al de la calle, espejados y más quemados; huecos con montones de escombro
    let x = BUILDING_PARALLAX * sA - 100, k = 0;
    while (x < BUILDING_PARALLAX * sB + GAME_W + 300) {
      const id = order[(k * 3 + 1) % order.length];
      const m = this.meta['bld_' + id];
      const sc = BUILDING_SCALE / (m.t ?? 1);
      const w = (m.w / (m.t ?? 1)) * BUILDING_SCALE;
      const flip = k % 2 === 1;
      const ox = (m.px ?? m.w / 2) / m.w;
      const heat = 0xc0a0a0 - 0x101010 * (k % 3);
      s.add.image(x + w / 2, STREET.buildingBase, envKey('bld_' + id)).setOrigin(flip ? 1 - ox : ox, 1).setScale(sc * (flip ? -1 : 1), sc).setScrollFactor(BUILDING_PARALLAX, 1).setDepth(-80).setTint(heat);
      s.add.image(x + w / 2, STREET.buildingBase + 6, 'basegrad').setOrigin(0.5, 1).setDisplaySize(w * 1.02, 70).setScrollFactor(BUILDING_PARALLAX, 1).setDepth(-79);
      x += w - 20;
      if (k % 3 === 2) { // montón de escombros entre edificios (edificio colapsado)
        s.add.image(x + 100, STREET.buildingBase + 8, 'l1_rubble').setOrigin(0.5, 1).setScale(1.5, 1.2).setScrollFactor(BUILDING_PARALLAX, 1).setDepth(-79.5).setTint(0x8a7a8a);
        x += 380;
      }
      k++;
    }
    // humo y fuego de fondo (columnas en mundo, parallax suave)
    for (let i2 = 0; i2 < 9; i2++) {
      const wx = x0 + 200 + i2 * 430 + r() * 140;
      s.add.image(wx * BUILDING_PARALLAX + 80, 500, 'TEMP_smoke').setOrigin(0.5, 1).setScale(3.2, 3.8).setAlpha(0.5).setScrollFactor(BUILDING_PARALLAX, 1).setDepth(-79.3);
    }
    // suelo: carretera destruida + acera + bordillo roto (misma maquinaria que la calle, material más dañado)
    const xs = x0, xe = HERCULES_ARENA.end + 400;
    this.longSegment('ruin_road', xs, xe, STREET.roadTop, STREET.roadBottom - STREET.roadTop, ['asphalt_invasion', 'asphalt_cracked_heavy', 'asphalt_dark'], GROUND_SX, GROUND_SY, 7001, 0x8a7aa0, -60.5, 0);
    this.longSegment('ruin_side', xs, xe, STREET.sidewalkTop, STREET.curbBottom - STREET.sidewalkTop, ['sidewalk_destroyed_patch', 'sidewalk_cracked_patch', 'sidewalk_used'], SIDEWALK_SX, SIDEWALK_SX * 0.55, 7002, 0x8a82a4, -62.5, 0);
    const cm = this.meta['curb_destroyed'], cs = 748 / cm.w;
    for (let cx = xs; cx < xe; cx += 742) {
      const flip = r() < 0.5, kind = r() < 0.7 ? 'destroyed' : 'damaged';
      const im = s.add.image(cx, STREET.curbBottom + 2, envKey('curb_' + kind)).setOrigin(0, 1).setScale(cs * (flip ? -1 : 1), cs * 0.55).setDepth(-58).setTint(0x8e84ac);
      if (flip) im.x += 748;
    }
    // la calle vuelve a "aparecer" desde la puerta: fundido desde el umbral de la subida
    this.hgrad(x0 - 200, x0 + 120, WALL_TOP, 1110, 0x000000, 0.0, -57);
    const put = (id: string, px: number, py: number, a: number, kk: number, flip = false) => {
      if (!this.street.has(id)) return;
      const k2 = id.startsWith('debris') ? kk * 0.6 : kk;
      this.envImg(id, px, py, 10 + (py - 760) * 0.01).setScale(GROUND_SX * k2 * (flip ? -1 : 1), GROUND_SY * k2).setAlpha(a);
    };
    const scatter = (a0: number, a1: number, ids: string[], n: number, y0 = 800, y1 = 1040, al0 = 0.55, al1 = 0.9, k0 = 1, k1 = 1.7) => {
      for (let q = 0; q < n; q++) put(ids[Math.floor(r() * ids.length)], a0 + r() * (a1 - a0), y0 + r() * (y1 - y0), al0 + r() * (al1 - al0), k0 + r() * (k1 - k0), r() < 0.5);
    };
    // MUCHO MÁS DAÑO que la calle: grietas grandes, quemaduras, cráteres, escombros densos, ceniza espesa
    scatter(x0, x1, ['overlay_crack_large_01', 'overlay_crack_large_02', 'overlay_crack_medium_02'], 26, 805, 1040, 0.7, 1, 1.1, 1.6);
    scatter(x0, x1, ['overlay_burn_01', 'overlay_burn_02', 'overlay_burn_03'], 20, 810, 1030, 0.6, 0.95, 1.3, 2.0);
    scatter(x0, x1, ['overlay_ash_large_01', 'overlay_ash_medium_01'], 22, 790, 1050, 0.6, 0.95, 1.3, 2.3);
    for (const px of [17900, 18350, 18800, 19300, 19800, 20250, 20700]) put(r() < 0.5 ? 'decal_pothole_large_01' : 'decal_impact_large_01', px, 840 + r() * 190, 0.95, 1.1 + r() * 0.3, r() < 0.5);
    scatter(x0, x1, ['debris_brick_01', 'debris_metal_scrap_01', 'debris_concrete_medium_01', 'debris_concrete_small_01', 'debris_stone_01'], 46, 930, 1070, 0.9, 1, 0.9, 1.3);
    // Actual destructible cars own this street. Duplicate background sedans and their unbound fire were removed.
    // fuegos sueltos y farolas rotas
    for (const [fx2, fy] of [[18420, 770], [19560, 772], [20600, 770]] as [number, number][]) this.addFire(fx2, fy, .85, Math.round(fx2));
    // edificio parcialmente derrumbado en primer plano lateral (losa caída + escombros al borde de la acera)
    s.add.image(18420, 770, 'l1_rubble').setOrigin(0.5, 1).setScale(1.6, 1.3).setDepth(765).setTint(0xb0a4b8);
    s.add.image(19560, 772, 'l1_rubble').setOrigin(0.5, 1).setScale(1.3, 1.1).setDepth(768).setTint(0xb0a4b8).setFlipX(true);
    s.add.image(20600, 770, 'l1_rubble').setOrigin(0.5, 1).setScale(1.5, 1.2).setDepth(766).setTint(0xb0a4b8);
  }

  // =================================================================== ARENA FINAL
  private arena(): void {
    const s = this.scene, [x0, x1] = L1.arena, r = rng(4004);
    // grietas incandescentes violetas en el suelo (la invasión se filtra desde abajo)
    for (let i = 0; i < 7; i++) s.add.image(x0 + 180 + i * 260 + r() * 80, 830 + r() * 190, 'TEMP_crackglow').setScale(1.0 + r() * 0.8, 0.5).setDepth(11).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.65).setFlipX(r() < 0.5);
    for (let i = 0; i < 4; i++) { const g2 = this.glow(x0 + 300 + i * 450, 930 + r() * 60, 520, 0x7a3aff, 0.22, 11.5); this.flick.push({ img: g2, base: 0.22, seed: 600 + i, broken: false }); }
    // anillo de escombros y fuego en los bordes de la arena (delimita sin muros)
    for (const x of [x0 + 40, x0 + 700, x0 + 1250, x1 - 60]) s.add.image(x, 776, 'l1_rubble').setOrigin(0.5, 1).setScale(1.2, 1.0).setDepth(770).setTint(0xb0a4b8);
    for (const [fx, fy] of [[x0 + 40, 776], [x1 - 60, 776]] as [number, number][]) this.addFire(fx, fy, .9, Math.round(fx));
    // humo pesado de fondo
    for (let i = 0; i < 6; i++) s.add.image((x0 + 100 + i * 340) * BUILDING_PARALLAX + 80, 520, 'TEMP_smoke').setOrigin(0.5, 1).setScale(3.4, 4.2).setAlpha(0.6).setScrollFactor(BUILDING_PARALLAX, 1).setDepth(-79.2);
  }

  // =================================================================== overlays de ambiente
  private overlays(): void {
    this.grade = this.scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0).setOrigin(0).setScrollFactor(0).setDepth(19400);
    this.alarm = this.scene.add.rectangle(0, 0, GAME_W, GAME_H, 0xff1a1a, 0).setOrigin(0).setScrollFactor(0).setDepth(19410).setBlendMode(Phaser.BlendModes.ADD);
  }

  /** Final liberado: haz de luz + cartel SALIDA en el extremo derecho de la arena. */
  releaseExit(): void {
    const x = L1.worldW - 130;
    const beam = this.scene.add.image(x, 1010, 'TEMP_vgrad').setOrigin(0.5, 1).setDisplaySize(260, 760).setTint(0x7affc8).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(30).setFlipY(true);
    const sign = this.scene.add.text(x, 330, 'SALIDA ▶', { fontFamily: 'Impact, sans-serif', fontSize: '54px', color: '#b8ffe0', stroke: '#06302a', strokeThickness: 8 }).setOrigin(0.5).setDepth(31).setAlpha(0);
    this.scene.tweens.add({ targets: [beam, sign], alpha: 1, duration: 500 });
    this.scene.tweens.add({ targets: beam, alpha: 0.55, duration: 700, yoyo: true, repeat: -1, delay: 500 });
    this.glow(x, 940, 420, 0x5affb0, 0.5, 29);
  }

  setAlarm(on: boolean): void { this.alarmOn = on; }

  /** Pool de partículas compartido (lo asigna la escena). */
  fx!: import('../core/Effects').Effects;

  private puff(x: number, y: number, kind: 'steam' | 'smoke' | 'flame' | 'spark', s = 1): void {
    const B = Phaser.Math.Between;
    if (!this.fx || (kind !== 'flame' && Math.random() > quality.q.ambient) || (kind === 'flame' && Math.random() > Math.min(1, quality.q.ambient + 0.35))) return;
    const P = this.fx.parts;
    if (kind === 'steam') P.emit({ tex: 'TEMP_blob', x, y, vx: B(-30, 30), vy: -B(40, 90) * 0.6, ms: 2160, s0: 0.8 * s, s1: 3.2 * s, a0: 0.2, a1: 0, tint: 0xcfe6ee, depth: 8900, windK: 0.35 });
    else if (kind === 'smoke') P.emit({ tex: 'TEMP_smoke', x, y, vx: B(-10, 24), vy: -B(30, 60), ms: 4000, s0: 0.8 * s, s1: 2.4 * s, a0: 0.45, a1: 0, tint: 0x4a4452, depth: 8900, origin: [0.5, 1], windK: 0.55 });
    else if (kind === 'flame') P.emit({ tex: 'TEMP_flame', x, y, vx: B(-10, 10), vy: -B(20, 55), ms: 770, s0: 0.95 * s, s1: 0.35 * s, a0: 0.9, a1: 0, add: true, depth: 9000, origin: [0.5, 1], windK: 0.25 });
    else P.emit({ tex: 'TEMP_blob', x, y, vx: B(-60, 60), vy: -B(80, 180), grav: 120, ms: 1000, s0: 0.07, s1: 0.03, a0: 0.9, a1: 0, tint: 0xffa040, add: true, depth: 9000, windK: 0.3 });
  }

  /** scroll = scrollX de cámara; dtMs = delta de render. */
  update(scrollX: number, dtMs: number): void {
    this.t += dtMs;
    const dt = dtMs / 1000;
    const cx = scrollX + GAME_W / 2;
    // ambiente (color por zona) interpolado según el centro de pantalla
    const G = Level1Zones.GRADE;
    let i = 0; while (i < G.length - 2 && cx > G[i + 1][0]) i++;
    const a = G[i], b = G[i + 1], k = Phaser.Math.Clamp((cx - a[0]) / (b[0] - a[0]), 0, 1);
    const ca = Phaser.Display.Color.IntegerToColor(a[1]), cb = Phaser.Display.Color.IntegerToColor(b[1]);
    const col = Phaser.Display.Color.Interpolate.ColorWithColor(ca, cb, 1, k);
    this.grade.setFillStyle(Phaser.Display.Color.GetColor(col.r, col.g, col.b), a[2] + (b[2] - a[2]) * k);
    // bajo tierra: sin ceniza ni cielo
    const inside = Phaser.Math.Clamp((cx - (L1.descent[0] - 100)) / 600, 0, 1) * Phaser.Math.Clamp((L1.ruins[0] + 200 - cx) / 600, 0, 1);
    this.street.indoor = inside;
    this.street.riftBoost = Phaser.Math.Clamp((cx - (L1.arena[0] - 600)) / 900, 0, 1) * 0.14;
    // alarma de encuentro (pulso rojo)
    this.alarm.setAlpha(this.alarmOn ? 0.05 + 0.05 * Math.sin(this.t / 160) : 0);
    // parpadeo de lámparas / neón
    for (const f of this.flick) {
      if (f.broken) { f.img.setAlpha(f.base * (Math.random() < 0.02 ? 0.5 : 0)); continue; }
      const n = Math.sin(this.t / 90 + f.seed) * Math.sin(this.t / 230 + f.seed * 3);
      f.img.setAlpha(f.base * (n > 0.86 ? 0.45 : 0.92 + 0.08 * n));
    }
    // agua en movimiento
    for (const w of this.water) w.tilePositionX = (this.t / 28) % 256;
    // emisores solo si están cerca de pantalla
    const L = scrollX - 300, Rr = scrollX + GAME_W + 300;
    for (const v of this.vents) {
      if (v.x < L || v.x > Rr) continue;
      v.next -= dtMs;
      if (v.next <= 0) { const n = v.big ? 7 : 4; for (let q = 0; q < n; q++) this.puff(v.x + Phaser.Math.Between(-14, 14), v.y + q * 6, 'steam', v.big ? 1.3 : 0.9); v.next = Phaser.Math.Between(v.every[0], v.every[1]); }
    }
    for (const f of this.fires) {
      if (f.x < L || f.x > Rr) continue;
      f.next -= dtMs;
      if (f.next <= 0) {
        this.puff(f.x + Phaser.Math.Between(-18, 18), f.y, 'flame', f.s);
        if (Math.random() < 0.5) this.puff(f.x, f.y - 40, 'smoke', f.s);
        if (Math.random() < 0.18) this.puff(f.x, f.y - 20, 'spark');
        f.next = Phaser.Math.Between(40, 90);
      }
    }
  }

  destroy(): void { /* las partículas viven en el pool de Effects */ }
}
