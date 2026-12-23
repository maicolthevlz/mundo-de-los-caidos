import type Phaser from 'phaser';
import { GAME_W } from '../config/gameConfig';
import { ease } from './PrologueDirector';
import type { Box, ComicLayer, ComicPage, ComicPanel, ComicText, Point } from './motionComicTypes';
import type { PrologueAsset, PrologueManifest } from './types';

const PAPER = 0xe0d4ba;
const INK = 0x100f12;
const PANEL_SHAPE: readonly Point[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const lerp = (from: number, to: number, progress: number) => from + (to - from) * progress;
const visibility = (time: number, at = 0, until = Infinity, speed = 340) =>
  ease((time - at) / speed) * ease((until - time) / speed);

/** Recorta la viñeta por el trazo que la abre, en las coordenadas de su caja. */
function diagonalReveal(points: { x: number; y: number }[], box: Box, progress: number) {
  if (progress >= 1) return points;
  const [left, top, width, height] = box;
  const distance = ({ x, y }: { x: number; y: number }) =>
    (x - left) / width - .35 * (y - top) / height + .35 - 1.35 * progress;
  return points.flatMap((end, i) => {
    const start = points[(i + points.length - 1) % points.length];
    const a = distance(start), b = distance(end);
    const clipped: { x: number; y: number }[] = [];
    if ((a <= 0) !== (b <= 0)) {
      const t = a / (a - b);
      clipped.push({ x: lerp(start.x, end.x, t), y: lerp(start.y, end.y, t) });
    }
    if (b <= 0) clipped.push(end);
    return clipped;
  });
}

interface LayerView { spec: ComicLayer; asset: PrologueAsset; image: Phaser.GameObjects.Image; }
interface PanelView {
  spec: ComicPanel;
  bounds: Box;
  revealed: number;
  mask: Phaser.GameObjects.Graphics;
  clip: Phaser.Display.Masks.GeometryMask;
  content: Phaser.GameObjects.Container;
  edge: Phaser.GameObjects.Graphics;
  layers: LayerView[];
}
export interface ComicView {
  page: ComicPage; time: number;
  panels: PanelView[];
  lettering: { spec: ComicText; root: Phaser.GameObjects.Container }[];
}

/** Cada viñeta posee su propia máscara, cámara y registro de capas. */
export class MotionComicStage {
  constructor(private readonly scene: Phaser.Scene, private readonly manifest: PrologueManifest) {}

  create(page: ComicPage, depth: number): ComicView {
    const panels = page.panels.map((spec, i): PanelView => {
      const z = depth + i * 3;
      const mask = this.scene.make.graphics({ add: false } as Phaser.Types.GameObjects.Graphics.Options);
      const clip = mask.createGeometryMask();
      const content = this.scene.add.container(0, 0).setDepth(z).setMask(clip);
      const backdrop = this.scene.add.rectangle(0, 0, 6000, 5000, spec.backdrop ?? INK).setOrigin(.5);
      content.add(backdrop);
      const edge = this.scene.add.graphics().setDepth(z + 1);
      const layers = [...spec.layers].sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0)).map(layer => {
        const asset = this.manifest.assets[layer.asset];
        const image = this.scene.add.image(0, 0, asset.frames[0].key);
        if (layer.overflow) image.setDepth(z + 2);
        else content.add(image);
        return { spec: layer, asset, image };
      });
      return { spec, bounds: spec.box, revealed: 0, mask, clip, content, edge, layers };
    });
    const lettering = (page.text ?? []).map((spec, i) => ({ spec,
      root: this.letter(spec).setDepth(depth + page.panels.length * 3 + i) }));
    return { page, time: 0, panels, lettering };
  }

  private letter(spec: ComicText): Phaser.GameObjects.Container {
    const [x, y] = spec.position;
    const root = this.scene.add.container(x, y).setAngle(spec.angle ?? 0);
    const shape = this.scene.add.graphics();
    const isTitle = spec.kind === 'title' || spec.kind === 'sound';
    const isCaption = spec.kind === 'caption';
    const dark = ['demonic', 'supernatural'].includes(spec.kind);
    const fill = dark ? 0x252131 : PAPER;
    const thought = spec.kind === 'thought';
    const inset = thought ? 63 : 25;
    const text = this.scene.add.text(isTitle ? 0 : inset, isTitle ? 0 : spec.speaker ? 53 : thought ? 36 : 22, spec.text, {
      fontFamily: isTitle ? 'Impact, Arial Black, sans-serif' : 'Georgia, serif',
      fontStyle: spec.kind === 'whisper' ? 'italic' : undefined,
      fontSize: spec.kind === 'title' ? '108px' : spec.kind === 'sound' ? '64px' : '43px',
      color: isTitle || dark ? '#f5ead5' : '#1a1617',
      stroke: isTitle ? '#100f12' : undefined,
      strokeThickness: isTitle ? 9 : 0,
      lineSpacing: 5,
      align: thought ? 'center' : 'left',
      wordWrap: { width: spec.width - (isTitle ? 0 : inset * 2), useAdvancedWrap: true },
    });
    if (!isTitle) {
      const width = Math.min(spec.width, Math.max(220, text.width + inset * 2));
      const height = text.y + text.height + (thought ? 38 : 20);
      if (thought) text.setX((width - text.width) / 2);
      const radius = isCaption ? 0 : 25;
      shape.fillStyle(fill).lineStyle(spec.kind === 'whisper' ? 2 : 5, spec.kind === 'divine' ? 0xa4803b : INK);
      if (spec.tail && !isCaption) {
        const [tx, ty] = [spec.tail[0] - x, spec.tail[1] - y];
        const edge = tx > width / 2 ? width - 4 : 4;
        if (spec.kind === 'thought') {
          const cx = width / 2, cy = height / 2;
          const radius = Math.hypot((tx - cx) / cx, (ty - cy) / cy);
          const from = 1 / Math.max(1, radius);
          for (const [i, portion] of [.2, .45, .72].entries()) {
            const t = lerp(from, 1, portion);
            shape.fillCircle(lerp(cx, tx, t), lerp(cy, ty, t), 12 - i * 3);
            shape.strokeCircle(lerp(cx, tx, t), lerp(cy, ty, t), 12 - i * 3);
          }
        } else {
          shape.fillTriangle(edge, height * .36, edge, height * .68, tx, ty);
          shape.lineBetween(edge, height * .36, tx, ty).lineBetween(tx, ty, edge, height * .68);
        }
      }
      if (spec.kind === 'shout' || spec.kind === 'demonic') {
        const points = [[0, 14], [width * .3, 0], [width * .62, 14], [width - 13, 0],
          [width, height * .35], [width - 8, height], [width * .6, height - 9], [14, height], [0, height * .61]]
          .map(([px, py]) => ({ x: px, y: py }));
        shape.fillPoints(points, true).strokePoints(points, true);
      } else if (thought) {
        shape.fillEllipse(width / 2, height / 2, width, height)
          .strokeEllipse(width / 2, height / 2, width, height);
      } else {
        shape.fillRoundedRect(0, 0, width, height, radius).strokeRoundedRect(0, 0, width, height, radius);
      }
      if (isCaption) shape.fillStyle(0x944f44).fillRect(0, 0, 8, height);
      if (spec.speaker) root.add(this.scene.add.text(25, 13, spec.speaker, {
        fontFamily: 'Arial, sans-serif', fontStyle: 'bold', fontSize: '25px', color: dark ? '#f5ead5' : '#733b36',
      }));
    }
    root.addAt(shape, 0);
    root.add(text);
    return root;
  }

  render(view: ComicView, time: number, fade: number, offset = 0): void {
    view.time = time;
    const progress = ease(time / view.page.duration);
    for (const panel of view.panels) {
      const p = panel.spec;
      const enter = ease((time - (p.at ?? 0)) / 480);
      const alpha = fade * visibility(time, p.at ?? -480, p.until, 480);
      const slide = (1 - enter) * (p.appear === 'left' ? -200 : p.appear === 'right' ? 200 : 0);
      const change = p.resize ? ease((time - p.resize.at) / p.resize.duration) : 0;
      const to = p.resize?.to ?? p.box;
      const box = p.box.map((n, i) => lerp(n, to[i], change)) as unknown as Box;
      const [left, top, width, height] = box;
      const x = left + slide + offset;
      const y = top;
      panel.bounds = [x, y, width, height];
      panel.revealed = enter;
      const visible = alpha > .001;
      panel.content.setPosition(x, y).setVisible(visible).setAlpha(alpha);
      panel.edge.setVisible(visible);
      for (const layer of panel.layers) layer.image.setVisible(visible);
      if (!visible) continue;

      const outline = (p.shape ?? PANEL_SHAPE).map(([px, py], i) => ({
        x: x + lerp(px, PANEL_SHAPE[i]?.[0] ?? px, change) * width,
        y: y + lerp(py, PANEL_SHAPE[i]?.[1] ?? py, change) * height,
      }));
      const points = p.appear === 'diagonal' ? diagonalReveal(outline, [x, y, width, height], enter) : outline;
      if (points.length < 3) {
        panel.mask.clear();
        panel.edge.clear();
        for (const layer of panel.layers) if (layer.spec.overflow) layer.image.setVisible(false);
        continue;
      }
      panel.mask.clear().fillStyle(0xffffff).fillPoints(points, true);
      panel.edge.clear();
      if (p.border !== false) {
        panel.edge.lineStyle(view.page.paper ? 10 : 16, INK, alpha).strokePoints(points, true);
        if (!view.page.paper) panel.edge.lineStyle(3, PAPER, alpha).strokePoints(points, true);
      }
      for (const { spec, asset, image } of panel.layers) {
        const layerTime = time - (spec.motionAt ?? spec.at ?? 0);
        const frames = spec.frames;
        let index = 0;
        if (frames) {
          const duration = frames.reduce((sum, hold) => sum + hold, 0);
          let phase = Math.max(0, layerTime);
          if (spec.loop) phase %= duration;
          while (index < frames.length - 1 && phase >= frames[index]) phase -= frames[index++];
        }
        const frame = asset.frames[index];
        if (image.texture.key !== frame.key) image.setTexture(frame.key);
        const panning = spec.parallax ?? 0;
        const zoom = 1 + ((p.camera?.zoom ?? 1) - 1) * panning * progress;
        const expansion = p.resize?.keepScale ? 1 : Math.max(width / p.box[2], height / p.box[3]);
        const lx = (spec.anchor[0] - p.box[2] / 2) * expansion + width / 2
          + ((p.camera?.pan[0] ?? 0) * panning + (spec.drift?.[0] ?? 0)) * progress;
        const ly = (spec.anchor[1] - p.box[3] / 2) * expansion + height / 2
          + ((p.camera?.pan[1] ?? 0) * panning + (spec.drift?.[1] ?? 0)) * progress;
        const baseScale = spec.size / (spec.fit === 'width' ? asset.referenceWidth : asset.referenceHeight);
        const opacity = (spec.alpha ?? 1) * (spec.cut
          ? Number(time >= (spec.at ?? 0) && time < (spec.until ?? Infinity))
          : visibility(time, spec.at ?? -250, spec.until, 250));
        image.setOrigin(frame.px / frame.w, frame.py / frame.h).setScale(baseScale * expansion * zoom)
          .setPosition(spec.overflow ? lx + x : lx, spec.overflow ? ly + y : ly)
          .setAlpha(opacity * (spec.overflow ? alpha : 1));
      }
    }
    for (const { spec, root } of view.lettering) {
      root.setX(spec.position[0] + offset).setAlpha(fade * visibility(time, spec.at, spec.until, 280));
    }
  }

  place(view: ComicView, depth: number): void {
    view.panels.forEach((panel, i) => {
      const z = depth + i * 3;
      panel.content.setDepth(z);
      panel.edge.setDepth(z + 1);
      for (const layer of panel.layers) if (layer.spec.overflow) layer.image.setDepth(z + 2);
    });
    view.lettering.forEach(({ root }, i) => root.setDepth(depth + view.panels.length * 3 + i));
  }

  transition(cover: Phaser.GameObjects.Graphics, kind: ComicPage['transition'], progress: number): void {
    cover.clear();
    if (progress >= 1 || !['ink', 'silhouette', 'energy'].includes(kind)) return;
    const width = kind === 'ink' ? 1380 : 680;
    const x = -width - 300 + (GAME_W + width + 560) * progress;
    const color = kind === 'energy' ? 0x296989 : INK;
    cover.fillStyle(color).fillPoints([
      { x, y: 0 }, { x: x + width, y: 0 }, { x: x + width - 170, y: 300 },
      { x: x + width + 155, y: 455 }, { x: x + width - 90, y: 815 },
      { x: x + width - 260, y: 990 }, { x: x - 250, y: 990 },
      { x: x - 80, y: 670 }, { x: x - 255, y: 489 }, { x: x - 30, y: 255 },
    ], true);
  }

  destroy(view: ComicView): void {
    for (const panel of view.panels) {
      for (const { spec, image } of panel.layers) if (spec.overflow) image.destroy();
      panel.content.clearMask();
      panel.content.destroy(true);
      panel.clip.destroy();
      panel.mask.destroy();
      panel.edge.destroy();
    }
    for (const { root } of view.lettering) root.destroy(true);
  }
}
