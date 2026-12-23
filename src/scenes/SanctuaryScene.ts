import Phaser from 'phaser';
import { THEMES, interfaceTexture, queueInterfaceImages } from '../ui/InterfaceArt';
import { GAME_H, GAME_W } from '../config/gameConfig';
import { audio } from '../core/audioHooks';
import { flow, session } from '../flow/session';
import { body, imp, makeLogo, MenuList, UI } from '../ui/ArcadeUI';
import { CityBackdrop } from '../ui/CityBackdrop';
import { registerSceneBack } from '../mobile/backNav';
import { loadout, SLOTS } from '../progression/loadout';
import { BLESSINGS, MARKS, blessingById, markById } from '../progression/data';
import { shop } from '../progression/shop';
import { relics, RELIC_SLOTS } from '../progression/relics';
import type { BlessingId } from '../progression/types';

type Page = 'main' | 'mark' | 'blessings' | 'shop' | 'relics';

/**
 * SANTUARIO — el "hub" entre niveles del encargo (sección 18): NO es un mundo
 * abierto, sólo una pantalla donde se monta la BUILD y se gastan fragmentos.
 *
 * Reutiliza MenuList, así que funciona con teclado, mando y táctil sin código
 * nuevo. Cada página se dibuja reiniciando la escena (igual que PauseScene),
 * que es lo más simple y evita listas fantasma.
 */
export class SanctuaryScene extends Phaser.Scene {
  private bg!: CityBackdrop;
  private menu!: MenuList;
  private page: Page = 'main';
  private info!: Phaser.GameObjects.Text;

  constructor() { super('Sanctuary'); }

  preload(): void { queueInterfaceImages(this, ['coin']); }

  create(data: { page?: Page }): void {
    flow.busy = false;
    this.page = data?.page ?? 'main';
    this.cameras.main.fadeIn(300, 0, 0, 0);
    audio.ambient('menu'); audio.music('menu');
    this.bg = new CityBackdrop(this, { dim: 0.55, lamp: false });
    this.add.image(0, 0, interfaceTexture('sanctuary')).setOrigin(0).setDisplaySize(GAME_W, GAME_H).setDepth(700).setAlpha(.92);
    this.add.image(GAME_W / 2, 232, interfaceTexture('plaque')).setDisplaySize(650, 82).setDepth(900).setTint(THEMES[session.char].accent);
    makeLogo(this, GAME_W / 2, 120, 0.42);

    const titles: Record<Page, string> = { main: 'SANTUARIO', mark: 'MARCA DIVINA', blessings: 'BENDICIONES', shop: 'TIENDA', relics: 'RELIQUIAS' };
    this.add.text(GAME_W / 2, 230, titles[this.page], imp(62, UI.bone, 8, 4)).setOrigin(0.5).setDepth(1000);
    // moneda, siempre visible
    this.add.image(GAME_W - 365, 236, interfaceTexture('coin')).setDepth(1000).setDisplaySize(39, 39);
    this.add.text(GAME_W - 70, 236, `${loadout.shards} FRAGMENTOS`, imp(30, UI.goldHex, 5, 2)).setOrigin(1, 0.5).setDepth(1000);
    // build actual, siempre visible
    this.add.text(70, 236, `${session.char}  ·  ${loadout.describe(session.char)}`, body(20, UI.steelHex)).setOrigin(0, 0.5).setDepth(1000);

    // Anclado por ABAJO: la lista de descripciones crece hacia arriba y nunca
    // se come la línea de ayuda, tenga 1 línea o 7.
    this.info = this.add.text(GAME_W / 2, GAME_H - 86, '', { ...body(22, '#d0d4de'), align: 'center', wordWrap: { width: 1300 } }).setOrigin(0.5, 1).setDepth(1000);

    if (this.page === 'main') this.buildMain();
    else if (this.page === 'mark') this.buildMark();
    else if (this.page === 'blessings') this.buildBlessings();
    else if (this.page === 'relics') this.buildRelics();
    else this.buildShop();

    this.add.text(GAME_W / 2, GAME_H - 54, '↑↓ elegir  ·  ENTER aceptar  ·  ESC volver', body(20, UI.dimHex)).setOrigin(0.5).setDepth(1000);
    registerSceneBack(this, () => { this.back(); return true; });
    this.input.keyboard?.on('keydown-ESC', () => this.back());
  }

  private back(): void {
    this.menu?.lock();
    if (this.page === 'main') { audio.play('menuBack'); flow.go(this, 'Menu', undefined, 260); }
    else this.open('main');
  }
  private open(page: Page): void { this.menu.lock(); audio.play('menuConfirm'); this.scene.restart({ page }); }

  // ------------------------------------------------------------------ páginas
  private buildMain(): void {
    const l = loadout.for(session.char);
    const items = [
      { label: 'MARCA DIVINA', sub: l.mark ? markById(l.mark)?.name ?? '' : 'ninguna equipada', onSelect: () => this.open('mark') },
      { label: 'BENDICIONES', sub: `${l.blessings.length} / ${SLOTS.blessings}`, onSelect: () => this.open('blessings') },
      { label: 'RELIQUIAS', sub: relics.pending.length ? `¡${relics.pending.length} POR ELEGIR!` : `${relics.list.length} / ${RELIC_SLOTS}`, onSelect: () => this.open('relics') },
      { label: 'ÁRBOL DE KIBA', onSelect: () => { this.menu.lock(); flow.go(this, 'Vividity', undefined, 220); } },
      { label: 'TIENDA', sub: `${shop.available().length} disponibles`, onSelect: () => this.open('shop') },
      { label: 'VOLVER', onSelect: () => this.back() },
    ];
    this.menu = new MenuList(this, GAME_W / 2 - 400, 330, items, { size: 46, gap: 74, width: 800, onBack: () => this.back() });
    this.info.setText('Tu build: 1 MARCA + 2 BENDICIONES. Se aplica al empezar el siguiente nivel.');
  }

  private buildMark(): void {
    const l = loadout.for(session.char);
    const disponibles = loadout.marksAvailable;
    const items = [
      { label: 'SIN MARCA', sub: l.mark ? '' : 'EQUIPADA', onSelect: () => { loadout.equipMark(session.char, null); this.open('mark'); } },
      ...disponibles.map((m) => ({
        label: m.name,
        sub: l.mark === m.id ? 'EQUIPADA' : m.sourceGod,
        onSelect: () => { loadout.equipMark(session.char, m.id); this.open('mark'); },
      })),
      { label: 'VOLVER', onSelect: () => this.open('main') },
    ];
    this.menu = new MenuList(this, GAME_W / 2 - 430, 320, items, { size: 40, gap: 74, width: 860, onBack: () => this.open('main') });
    this.info.setText(disponibles.length ? disponibles.map((m) => `${m.name}: ${m.desc}`).join('\n') : 'No tienes marcas. Consíguelas en la TIENDA.');
  }

  private buildBlessings(): void {
    const l = loadout.for(session.char);
    const disponibles = loadout.blessingsAvailable;
    const items = [
      ...disponibles.map((b) => {
        const puesta = l.blessings.includes(b.id);
        return {
          label: `${puesta ? '◆' : '◇'}  ${b.name}`,
          sub: puesta ? 'EQUIPADA' : l.blessings.length >= SLOTS.blessings ? 'sin huecos' : b.sourceGod,
          onSelect: () => {
            const ok = loadout.toggleBlessing(session.char, b.id as BlessingId);
            if (!ok) { audio.play('menuBack'); this.info.setText(`Sólo caben ${SLOTS.blessings} bendiciones. Quita una antes.`); return; }
            this.open('blessings');
          },
        };
      }),
      { label: 'VOLVER', onSelect: () => this.open('main') },
    ];
    this.menu = new MenuList(this, GAME_W / 2 - 430, 310, items, { size: 38, gap: 66, width: 860, onBack: () => this.open('main') });
    this.info.setText(disponibles.length ? disponibles.map((b) => `${b.name}: ${b.desc}`).join('\n') : 'No tienes bendiciones. Consíguelas en la TIENDA.');
  }

  /**
   * RELIQUIAS de la partida en curso. No se compran: se ofrecen al superar un
   * nivel. Con los 3 huecos llenos hay que CAMBIAR una por otra — el límite es
   * la gracia del sistema, así que la pantalla no deja saltárselo.
   */
  private buildRelics(): void {
    const oferta = relics.pending;
    const items: { label: string; sub?: string; onSelect: () => void }[] = [];

    if (oferta.length) {
      for (const r of oferta) {
        items.push({
          label: r.name,
          sub: relics.full ? 'cambiar por…' : r.rarity.toUpperCase(),
          onSelect: () => {
            if (!relics.full) {
              const err = relics.take(r.id);
              if (err) { audio.play('menuBack'); this.info.setText(`No se pudo coger: ${err}`); return; }
              relics.clearOffer(); audio.play('pickup'); this.open('relics'); return;
            }
            // huecos llenos: hay que soltar una, así que se elige cuál
            this.swapFrom = r.id; audio.play('menuConfirm'); this.open('relics');
          },
        });
      }
      items.push({ label: 'DEJARLAS', sub: 'renuncias a la oferta', onSelect: () => { relics.clearOffer(); this.open('relics'); } });
    }

    if (this.swapFrom) {
      items.length = 0;
      for (const r of relics.list) {
        items.push({
          label: `${r.icon}  ${r.name}`, sub: 'soltar esta',
          onSelect: () => {
            const err = relics.swap(r.id, this.swapFrom as string);
            this.swapFrom = null;
            if (err) { audio.play('menuBack'); this.info.setText(`No se pudo cambiar: ${err}`); return; }
            relics.clearOffer(); audio.play('pickup'); this.open('relics');
          },
        });
      }
      items.push({ label: 'CANCELAR', onSelect: () => { this.swapFrom = null; this.open('relics'); } });
    } else if (!oferta.length) {
      for (const r of relics.list) items.push({ label: `${r.icon}  ${r.name}`, sub: r.rarity.toUpperCase(), onSelect: () => this.open('relics') });
    }

    items.push({ label: 'VOLVER', onSelect: () => { this.swapFrom = null; this.open('main'); } });
    this.menu = new MenuList(this, GAME_W / 2 - 430, 310, items, { size: 38, gap: 66, width: 860, onBack: () => this.open('main') });

    const detalle = (this.swapFrom ? relics.list : oferta.length ? oferta : relics.list).map((r) => `${r.name}: ${r.desc}`).join('\n');
    this.info.setText(this.swapFrom
      ? 'Llevas las 3. Elige cuál sueltas:\n' + detalle
      : oferta.length
        ? `Elige UNA. Las reliquias duran lo que dure la partida.\n${detalle}`
        : relics.list.length
          ? `Reliquias de esta partida (${relics.list.length}/${RELIC_SLOTS}). Se ofrecen al superar un nivel.\n${detalle}`
          : 'Aún no tienes reliquias. Se ofrecen al superar un nivel.');
  }
  private swapFrom: string | null = null;

  private buildShop(): void {
    const disponibles = shop.available();
    const items = [
      ...disponibles.map((it) => ({
        label: `${it.icon}  ${it.name}`,
        sub: `✦ ${it.price}`,
        disabled: loadout.shards < it.price,
        onSelect: () => {
          const err = shop.buy(it.id);
          if (err) { audio.play('menuBack'); this.info.setText(`No se pudo comprar: ${err}`); return; }
          audio.play('pickup');
          this.open('shop');
        },
      })),
      { label: 'VOLVER', onSelect: () => this.open('main') },
    ];
    this.menu = new MenuList(this, GAME_W / 2 - 430, 310, items, { size: 38, gap: 66, width: 860, onBack: () => this.open('main') });
    this.info.setText(disponibles.length
      ? 'Los fragmentos se ganan jugando: enemigos, jefes, score y rango final.\n' + disponibles.map((i) => `${i.name}: ${i.desc}`).join('\n')
      : 'Lo tienes todo. Los fragmentos se acumulan para futuros desbloqueos.');
  }

  update(t: number, dt: number): void { this.bg.update(t, dt); this.menu?.update(); }
}

/** Para que el menú pueda listar lo que hay sin importar el catálogo entero. */
export const sanctuaryCounts = () => ({ marcas: MARKS.length, bendiciones: BLESSINGS.length, enTienda: shop.available().length });
void blessingById;
