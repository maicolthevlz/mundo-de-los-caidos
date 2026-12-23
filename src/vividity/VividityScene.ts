import Phaser from 'phaser';
import { audio } from '../core/audioHooks';
import { registerSceneBack } from '../mobile/backNav';
import { loadout } from '../progression/loadout';
import { flow } from '../flow/session';
import { interfaceIcon, interfaceUrl } from '../ui/InterfaceArt';
import { vividity } from './progress';
import { BRANCHES, SKILLS, SLOT_LABELS, STYLES, skillById, type Skill } from './tree';
import { transformationPose, vividFrames } from './art';
import type { FrameDef } from '../config/kibaFrames';
import { preloadMobileKibaStyles } from '../mobile/combatAssets';
import './vividity.css';

const coordinates = (skill: Skill) => ({
  x: 10 + skill.branch * 20 + skill.lane * 4.4,
  y: 21 + skill.row * 21,
});

const stateOf = (skill: Skill) => {
  if (vividity.equipped(skill)) return 'equipped';
  if (vividity.has(skill.id)) return 'owned';
  return vividity.missing(skill).length || loadout.shards < skill.price ? 'locked' : 'available';
};

const STATE_LABEL = {
  locked: 'Bloqueada', available: 'Disponible', owned: 'Desbloqueada', equipped: 'Equipada',
} as const;

export class VividityScene extends Phaser.Scene {
  private root!: HTMLElement;
  private detail!: HTMLElement;
  private balance!: HTMLElement;
  private notice!: HTMLElement;
  private selected = SKILLS[0];
  private buttons = new Map<string, HTMLButtonElement>();
  private preview?: number;
  private ascensionDialog?: HTMLDialogElement;

  constructor() { super('Vividity'); }

  preload(): void { preloadMobileKibaStyles(this); }

  create(): void {
    flow.busy = false;
    audio.ambient('menu');
    this.buttons.clear();
    this.cameras.main.setBackgroundColor('#0a0e16');

    const root = document.createElement('section');
    root.id = 'vividity-tree';
    root.style.setProperty('--vv-sanctuary', 'url(' + interfaceUrl('sanctuary') + ')');
    root.style.setProperty('--vv-plaque', 'url(' + interfaceUrl('plaque') + ')');
    root.style.setProperty('--vv-halo', 'url(' + interfaceUrl('halo') + ')');
    root.setAttribute('aria-labelledby', 'vividity-title');
    root.innerHTML = `<div class="vv-shell">
      <header>
        <h1 id="vividity-title">Árbol de Kiba</h1>
        <button type="button" class="vv-return">Volver</button>
        <div class="vv-meta">
          <span class="vv-wallet">${interfaceIcon('coin')}<span class="vv-balance"></span></span>
          <span class="vv-progress"><span class="vv-count"></span><progress class="vv-progress-track" aria-label="Progreso del árbol"></progress></span>
          <span class="vv-style"></span>
        </div>
      </header>
      <div class="vv-body">
        <div class="vv-viewport"><div class="vv-map" aria-label="Ramas de progresión"></div></div>
        <article class="vv-detail" aria-label="Habilidad seleccionada"></article>
      </div>
      <div class="vv-notice" role="status"></div>
    </div>`;
    this.root = root;
    this.detail = root.querySelector('.vv-detail')!;
    this.balance = root.querySelector('.vv-balance')!;
    this.notice = root.querySelector('.vv-notice')!;
    const back = () => {
      root.classList.add('vv-leave');
      flow.go(this, 'Sanctuary', undefined, 180);
    };
    root.querySelector('button')!.addEventListener('click', back);
    const map = root.querySelector('.vv-map')!;
    map.innerHTML = BRANCHES.map(branch => `<div class="vv-branch" style="--branch:${branch.color}">${branch.name}</div>`).join('');
    const wires = document.createElement('canvas');
    wires.className = 'vv-wire';
    wires.setAttribute('aria-hidden', 'true');
    wires.width = 1500;
    wires.height = 900;
    const ctx = wires.getContext('2d')!;
    ctx.scale(wires.width / 100, wires.height / 100);
    ctx.globalAlpha = .55;
    ctx.lineWidth = .28;
    for (const skill of SKILLS) {
      const b = coordinates(skill);
      ctx.strokeStyle = BRANCHES[skill.branch].color;
      for (const id of skill.requires) {
        const a = coordinates(skillById(id)!);
        const middle = (a.y + b.y) / 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x, middle);
        ctx.lineTo(b.x, middle);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    map.prepend(wires);

    for (const skill of SKILLS) {
      const button = document.createElement('button');
      const { x, y } = coordinates(skill);
      button.className = 'vv-node';
      button.type = 'button';
      button.title = skill.name;
      button.style.cssText = `--x:${x}%;--y:${y}%;--branch:${BRANCHES[skill.branch].color}`;
      button.addEventListener('click', () => {
        audio.play('menuMove');
        this.selected = skill;
        this.notice.textContent = '';
        this.render();
        if (window.innerWidth <= 850) this.detail.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
      this.buttons.set(skill.id, button);
      map.append(button);
    }
    root.addEventListener('keydown', event => {
      if (this.ascensionDialog?.open) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        back();
        return;
      }
      const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!direction) return;
      event.preventDefault();
      const a = coordinates(this.selected);
      let best: Skill | undefined;
      let score = Infinity;
      for (const node of SKILLS) {
        const b = coordinates(node);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const forward = dx * direction[0] + dy * direction[1];
        if (forward <= 0) continue;
        const distance = forward + 1.9 * Math.abs(dx * direction[1] - dy * direction[0]);
        if (distance >= score) continue;
        best = node;
        score = distance;
      }
      if (!best) return;
      this.selected = best;
      this.render();
      this.buttons.get(best.id)?.focus();
      audio.play('menuMove');
    });
    document.body.append(root);
    this.render();
    this.buttons.get(this.selected.id)?.focus();
    registerSceneBack(this, () => {
      if (this.ascensionDialog?.open) this.ascensionDialog.close();
      else back();
      return true;
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.clearInterval(this.preview);
      root.remove();
      this.ascensionDialog = undefined;
    });
  }

  private render(): void {
    const skill = this.selected;
    const state = stateOf(skill);
    this.balance.textContent = `${loadout.shards} fragmentos`;
    const progress = this.root.querySelector<HTMLProgressElement>('.vv-progress-track')!;
    progress.max = SKILLS.length;
    progress.value = vividity.count;
    this.root.querySelector('.vv-count')!.textContent = `${vividity.count} / ${SKILLS.length} dominios`;
    this.root.querySelector('.vv-style')!.textContent = STYLES[vividity.style];
    for (const node of SKILLS) {
      const button = this.buttons.get(node.id)!;
      const value = stateOf(node);
      button.dataset.state = value;
      button.setAttribute('aria-label', `${node.name}. ${STATE_LABEL[value]}`);
      button.setAttribute('aria-pressed', String(node === skill));
      const marker = value === 'owned' ? 'available' : value;
      if (!button.firstElementChild) button.innerHTML = `${interfaceIcon('skill-' + node.id)}<span class="vv-state-mark"></span>`;
      const markerArt = button.querySelector('.vv-state-mark')!;
      if (markerArt.getAttribute('data-marker') !== marker) {
        markerArt.setAttribute('data-marker', marker);
        markerArt.innerHTML = interfaceIcon(marker);
      }
    }

    window.clearInterval(this.preview);
    const requirements = vividity.missing(skill).map(id => skillById(id)!.name);
    const owned = vividity.has(skill.id);
    const perk = skill.perk;
    const slot = perk.kind === 'move' ? (perk.divine ? 'Dominio Divino · ' : '') + SLOT_LABELS[perk.slot] :
      perk.kind === 'style' ? 'Postura de combate' : perk.kind === 'form' ? 'Transformar · medidor lleno' : 'Ventaja permanente';
    const action = !owned ? `Desbloquear · ${skill.price}` :
      perk.kind === 'passive' ? 'Aprendida' : vividity.equipped(skill) ? 'Desequipar' : 'Equipar';
    const cels = vividFrames(perk.kind === 'form' ? 'ascend' : perk.kind === 'style' ? perk.style + 'Idle' : skill.id);
    this.detail.style.setProperty('--branch', BRANCHES[skill.branch].color);
    this.detail.classList.remove('vv-awaken', 'vv-ascend');
    this.detail.innerHTML = `
      <div class="vv-kicker">${STATE_LABEL[state]}</div>
      <h2>${skill.name}</h2>
      <div class="vv-preview">${cels.length ? '<canvas width="480" height="300" aria-hidden="true"></canvas>' : `<span class="vv-sigil">${interfaceIcon('skill-' + skill.id)}</span>`}</div>
      <p>${skill.desc}</p>
      <p class="vv-binding">${slot}</p>
      <p class="vv-req">${requirements.length ? `Requiere ${requirements.join(' · ')}` :
        skill.requires.length ? 'Requisitos cumplidos' : 'Sin requisitos previos'}</p>
      <button type="button" class="vv-act">${action}</button>`;
    const canvas = this.detail.querySelector('canvas');
    if (canvas) {
      let i = 0;
      const density = perk.kind === 'style' ? .88 : .68;
      const next = () => this.paintFrame(canvas, cels[i++ % cels.length], density, 11);
      next();
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const frameMs = perk.kind === 'style' ? 1400 / cels.length : 74;
        this.preview = window.setInterval(next, frameMs);
      }
    }
    const button = this.detail.querySelector('button')!;
    button.disabled = owned ? perk.kind === 'passive' : state !== 'available';
    button.addEventListener('click', () => {
      let unlocked = false;
      if (owned) {
        vividity.toggle(skill);
        audio.play('menuConfirm');
        this.notice.textContent = `${skill.name} · ${vividity.equipped(skill) ? 'equipada' : 'desequipada'}`;
      } else if (vividity.unlock(skill.id)) {
        unlocked = true;
        audio.play(perk.kind === 'form' ? 'vv_ascensionUnlock' : 'secretFound');
        this.notice.textContent = `${skill.name} · desbloqueada`;
      }
      this.render();
      if (unlocked) {
        this.detail.classList.add(perk.kind === 'form' ? 'vv-ascend' : 'vv-awaken');
        const node = this.buttons.get(skill.id)!;
        node.classList.remove('vv-awaken');
        requestAnimationFrame(() => node.classList.add('vv-awaken'));
        if (perk.kind === 'form') this.showAscension(skill);
        else this.showSkillUnlock(skill);
        return;
      }
      const next = this.detail.querySelector('button')!;
      if (next.disabled) this.buttons.get(skill.id)?.focus();
      else next.focus();
    });
  }
  private paintFrame(canvas: HTMLCanvasElement, id: string, density: number, floor: number): void {
    const ctx = canvas.getContext('2d');
    const def = (this.registry.get('frames') as Record<string, FrameDef>)[id];
    if (!ctx || !def) return;
    const img = this.textures.get(def.tex).getSourceImage() as HTMLImageElement;
    const scale = def.scale * density;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, canvas.width / 2 - def.pivotX * scale, canvas.height - floor - def.pivotY * scale,
      img.width * scale, img.height * scale);
  }

  private showSkillUnlock(skill: Skill): void {
    const dialog = document.createElement('dialog');
    this.ascensionDialog = dialog;
    dialog.className = 'vv-unlock-form vv-unlock-skill';
    dialog.style.setProperty('--branch', BRANCHES[skill.branch].color);
    dialog.setAttribute('aria-labelledby', 'vv-unlock-title');
    dialog.innerHTML = `
      <div class="vv-skill-medallion" aria-hidden="true">${interfaceIcon('skill-' + skill.id)}</div>
      <p class="vv-kicker">Habilidad desbloqueada</p>
      <h2 id="vv-unlock-title">${skill.name}</h2>
      <p>${skill.desc}</p>
      <button type="button" class="vv-act" autofocus>Continuar</button>`;
    dialog.querySelector('button')!.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      this.ascensionDialog = undefined;
      dialog.remove();
      if (!this.root.isConnected) return;
      this.buttons.get(skill.id)?.focus();
    }, { once: true });
    this.root.append(dialog);
    dialog.showModal();
  }

  private showAscension(skill: Skill): void {
    const dialog = document.createElement('dialog');
    this.ascensionDialog = dialog;
    dialog.className = 'vv-unlock-form vv-unlock-ascension';
    dialog.setAttribute('aria-labelledby', 'vv-unlock-title');
    dialog.innerHTML = `
      <div class="vv-unlock-emblem" aria-hidden="true">${interfaceIcon('skill-' + skill.id)}</div>
      <h2 id="vv-unlock-title">${skill.name} despertó</h2>
      <div class="vv-unlock-art"><canvas width="620" height="405" aria-hidden="true"></canvas></div>
      <p>Llena el medidor en combate para transformar a Kiba.</p>
      <div class="vv-unlock-actions">
        <button class="vv-return" type="button">Ahora no</button>
        <button class="vv-act" type="button" autofocus>Equipar transformación</button>
      </div>`;
    const root = this.root;
    root.append(dialog);
    const canvas = dialog.querySelector('canvas')!;
    const equip = dialog.querySelector<HTMLButtonElement>('.vv-act')!;
    const dismiss = dialog.querySelector<HTMLButtonElement>('.vv-return')!;
    dismiss.addEventListener('click', () => dialog.close());
    equip.addEventListener('click', () => {
      if (!vividity.equipped(skill)) vividity.toggle(skill);
      this.notice.textContent = `${skill.name} · equipada`;
      audio.play('menuConfirm');
      dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (this.ascensionDialog === dialog) this.ascensionDialog = undefined;
      dialog.remove();
      if (!root.isConnected) return;
      this.render();
      this.detail.querySelector('button')?.focus();
    }, { once: true });
    dialog.showModal();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.paintFrame(canvas, transformationPose('ascend', 59), 1, 12);
      return;
    }
    const start = performance.now();
    let previous = '';
    const draw = (now: number) => {
      if (!dialog.open || !dialog.isConnected) return;
      const tick = Math.min(59, Math.round((now - start) * .043));
      const id = transformationPose('ascend', tick);
      if (id !== previous) this.paintFrame(canvas, id, 1, 12);
      previous = id;
      if (tick < 59) requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }
}
