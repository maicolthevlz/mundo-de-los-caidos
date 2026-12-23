import Phaser from 'phaser';

// =====================================================================
//  Texturas procedurales: matón (placeholder ORIGINAL), dummy, FX, fondos y props.
//  Todo generado en runtime: sin assets externos aparte de los de Kiba.
// =====================================================================

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

interface Palette { skin: number; vest: number; pants: number; shoes: number; band: number; line: number }
interface Pose { lean: number; headDx: number; backLeg: [number, number]; frontLeg: [number, number]; backArm: [number, number]; frontArm: [number, number] }

function limb(g: Phaser.GameObjects.Graphics, x: number, y: number, len: number, ang: number, w: number, color: number, line: number): [number, number] {
  const a = Phaser.Math.DegToRad(ang);
  const ex = x + Math.sin(a) * len, ey = y + Math.cos(a) * len;
  g.lineStyle(w + 7, line, 1).lineBetween(x, y, ex, ey);
  g.fillStyle(line, 1).fillCircle(x, y, (w + 7) / 2).fillCircle(ex, ey, (w + 7) / 2);
  g.lineStyle(w, color, 1).lineBetween(x, y, ex, ey);
  g.fillStyle(color, 1).fillCircle(x, y, w / 2).fillCircle(ex, ey, w / 2);
  return [ex, ey];
}

function drawFigure(g: Phaser.GameObjects.Graphics, p: Pose, pal: Palette, target = false): void {
  const hipX = 150, hipY = 252;
  const legs = (angs: [number, number], shade: number) => {
    const k = limb(g, hipX, hipY, 78, angs[0], 36, shade, pal.line);
    const f = limb(g, k[0], k[1], 78, angs[1], 32, shade, pal.line);
    g.fillStyle(pal.line, 1).fillEllipse(f[0] + 12, f[1] + 2, 64, 30);
    g.fillStyle(pal.shoes, 1).fillEllipse(f[0] + 12, f[1] + 1, 56, 24);
  };
  const arm = (sx: number, sy: number, angs: [number, number], col: number) => {
    const e = limb(g, sx, sy, 58, angs[0], 26, col, pal.line);
    const h = limb(g, e[0], e[1], 52, angs[1], 23, col, pal.line);
    g.fillStyle(pal.line, 1).fillCircle(h[0], h[1], 18);
    g.fillStyle(pal.skin, 1).fillCircle(h[0], h[1], 14);
  };
  const shX = hipX + p.lean, shY = 158;
  arm(shX - 6, shY + 6, p.backArm, 0x9a6a4a);
  legs(p.backLeg, shade(pal.pants, -14));
  // torso
  g.fillStyle(pal.line, 1).fillPoints([
    new Phaser.Geom.Point(hipX - 38, hipY + 6), new Phaser.Geom.Point(hipX + 38, hipY + 6),
    new Phaser.Geom.Point(shX + 46, shY), new Phaser.Geom.Point(shX - 46, shY),
  ], true);
  g.fillStyle(pal.vest, 1).fillPoints([
    new Phaser.Geom.Point(hipX - 32, hipY), new Phaser.Geom.Point(hipX + 32, hipY),
    new Phaser.Geom.Point(shX + 40, shY + 5), new Phaser.Geom.Point(shX - 40, shY + 5),
  ], true);
  g.fillStyle(pal.skin, 1).fillTriangle(shX - 14, shY + 5, shX + 14, shY + 5, shX, shY + 50);
  g.fillStyle(pal.pants, 1).fillRect(hipX - 36, hipY - 6, 72, 18);
  g.fillStyle(0xd9b54a, 1).fillRect(hipX - 8, hipY - 6, 16, 18);
  if (target) {
    for (const [r, c] of [[26, 0xcc2222], [17, 0xffffff], [8, 0xcc2222]] as const) g.fillStyle(c, 1).fillCircle(shX, shY + 56, r);
  }
  legs(p.frontLeg, pal.pants);
  // cabeza
  const hx = shX + p.headDx, hy = 112;
  g.fillStyle(pal.line, 1).fillCircle(hx, hy, 38);
  g.fillStyle(pal.skin, 1).fillCircle(hx, hy, 33);
  g.fillStyle(pal.band, 1).fillRect(hx - 33, hy - 16, 66, 11);
  g.fillStyle(0x111111, 1).fillRect(hx + 8, hy - 2, 16, 5).fillRect(hx - 6, hy + 20, 22, 4);
  arm(shX + 8, shY + 6, p.frontArm, pal.skin);
}

function shade(c: number, d: number): number {
  const col = Phaser.Display.Color.IntegerToColor(c);
  const f = (v: number) => Math.max(0, Math.min(255, v + d));
  return Phaser.Display.Color.GetColor(f(col.red), f(col.green), f(col.blue));
}

const THUG_PAL: Palette = { skin: 0xc68a62, vest: 0xb8432a, pants: 0x2d3b4e, shoes: 0x15161a, band: 0xe7e2d0, line: 0x0a0a0d };
const DUMMY_PAL: Palette = { skin: 0x9aa0aa, vest: 0x6c727e, pants: 0x4a4f59, shoes: 0x20232a, band: 0x3a3e47, line: 0x0a0a0d };

const POSES: Record<string, Pose> = {
  idle: { lean: 0, headDx: 2, backLeg: [-9, -4], frontLeg: [10, 4], backArm: [14, 124], frontArm: [34, 142] },
  walk1: { lean: 4, headDx: 4, backLeg: [-24, -34], frontLeg: [28, 10], backArm: [42, 80], frontArm: [-24, 40] },
  walk2: { lean: 4, headDx: 4, backLeg: [22, 8], frontLeg: [-22, -32], backArm: [-22, 36], frontArm: [40, 84] },
  wind: { lean: -12, headDx: -4, backLeg: [-18, -10], frontLeg: [14, 6], backArm: [30, 130], frontArm: [-52, -112] },
  strike: { lean: 16, headDx: 8, backLeg: [-26, -22], frontLeg: [36, 8], backArm: [-8, 100], frontArm: [86, 92] },
  hit: { lean: -24, headDx: -16, backLeg: [-14, -6], frontLeg: [8, 12], backArm: [-34, -64], frontArm: [-20, -86] },
};

export function generateTextures(scene: Phaser.Scene): void {
  const make = (key: string, w: number, h: number, fn: (g: Phaser.GameObjects.Graphics) => void) => {
    const g = scene.add.graphics();
    fn(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };

  // --- poste de entrenamiento (sustituye al muñeco humano: NO es un enemigo)
  make('dummy', 220, 480, (g) => {
    g.fillStyle(0x0a0a0d, 1).fillEllipse(110, 462, 150, 34);
    g.fillStyle(0x3a3f4b, 1).fillEllipse(110, 459, 140, 28);
    g.fillStyle(0x0a0a0d, 1).fillRoundedRect(76, 70, 68, 392, 24);
    g.fillStyle(0x6d4f3a, 1).fillRoundedRect(82, 76, 56, 380, 20);
    g.fillStyle(0x8c6a4e, 1).fillRoundedRect(90, 80, 18, 372, 9);
    for (const y of [150, 250, 350]) g.fillStyle(0x2a2118, 1).fillRect(80, y, 60, 8);
    for (const [r, c] of [[44, 0xcc2222], [30, 0xffffff], [16, 0xcc2222]] as const) g.fillStyle(c, 1).fillCircle(110, 200, r);
    g.fillStyle(0x0a0a0d, 1).fillRoundedRect(70, 44, 80, 44, 16);
    g.fillStyle(0x4a4f59, 1).fillRoundedRect(75, 48, 70, 36, 13);
  });

  // --- sombra
  make('shadow', 128, 32, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle(0x000000, 0.12);
      g.fillEllipse(64, 16, 128 - i * 12, 32 - i * 3);
    }
  });

  // --- FX
  make('fx_spark', 128, 128, (g) => {
    const pts: Phaser.Geom.Point[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = i % 2 === 0 ? 62 : 16;
      pts.push(new Phaser.Geom.Point(64 + Math.cos(a) * r, 64 + Math.sin(a) * r));
    }
    g.fillStyle(0xffffff, 0.35).fillCircle(64, 64, 40);
    g.fillStyle(0xffffff, 1).fillPoints(pts, true);
    g.fillStyle(0xffffff, 1).fillCircle(64, 64, 14);
  });
  make('fx_ring', 128, 128, (g) => { g.lineStyle(7, 0xffffff, 1).strokeCircle(64, 64, 56); });
  make('fx_bolt', 64, 20, (g) => {
    g.lineStyle(5, 0xffffff, 1).beginPath().moveTo(2, 10).lineTo(18, 3).lineTo(30, 15).lineTo(46, 5).lineTo(62, 10).strokePath();
  });
  make('fx_slash', 96, 14, (g) => { g.fillStyle(0xffffff, 1).fillTriangle(0, 7, 90, 0, 90, 14).fillStyle(0xffffff, 1).fillTriangle(0, 7, 96, 7, 60, 2); });
  // --- FX eléctricos (siempre se tiñen de azul al usarse)
  make('fx_glow', 128, 128, (g) => { for (let i = 0; i < 16; i++) g.fillStyle(0xffffff, 0.07).fillCircle(64, 64, 62 - i * 3.6); });
  make('fx_streak', 256, 32, (g) => {
    for (let i = 0; i < 10; i++) g.fillStyle(0xffffff, 0.12 + i * 0.01).fillEllipse(128, 16, 256 - i * 22, 30 - i * 2.6);
    g.fillStyle(0xffffff, 0.9).fillEllipse(150, 16, 150, 3.5);
  });
  make('fx_boltv', 128, 1024, (g) => {
    const r = rng(77);
    const pts: [number, number][] = [[64, 0]];
    let x = 64;
    for (let y = 60; y < 1000; y += 52 + r() * 44) { x = Math.max(24, Math.min(104, x + (r() - 0.5) * 70)); pts.push([x, y]); }
    pts.push([64, 1020]);
    const draw = (w: number, c: number, a: number) => {
      g.lineStyle(w, c, a).beginPath().moveTo(pts[0][0], pts[0][1]);
      for (const [px, py] of pts) g.lineTo(px, py);
      g.strokePath();
    };
    draw(34, 0xffffff, 0.12); draw(20, 0xffffff, 0.22); draw(9, 0xffffff, 0.6); draw(3.5, 0xffffff, 1);
    for (let i = 3; i < pts.length - 2; i += 3) { // ramificaciones
      g.lineStyle(4, 0xffffff, 0.8).lineBetween(pts[i][0], pts[i][1], pts[i][0] + (r() < 0.5 ? -1 : 1) * (30 + r() * 24), pts[i][1] + 50 + r() * 40);
    }
  });
  make('fx_px', 8, 8, (g) => { g.fillStyle(0xffffff, 1).fillRect(0, 0, 8, 8); });
  make('fx_flake', 16, 16, (g) => { g.fillStyle(0xffffff, 1).fillEllipse(8, 8, 14, 7); });
  make('fx_smoke', 96, 96, (g) => { for (let i = 0; i < 10; i++) g.fillStyle(0xffffff, 0.09).fillCircle(48 + Math.sin(i * 2.1) * 6, 48 + Math.cos(i * 1.7) * 6, 46 - i * 4); });
  make('fx_shock', 128, 128, (g) => { g.lineStyle(10, 0xffffff, 0.9).strokeCircle(64, 64, 54); g.lineStyle(4, 0xffffff, 0.5).strokeCircle(64, 64, 40); });
  make('fx_dust', 64, 64, (g) => { for (let i = 0; i < 6; i++) g.fillStyle(0xcfc6b8, 0.18).fillCircle(32, 32, 30 - i * 4.5); });

  // --- fondos del nivel (calle urbana destruida, atardecer)
  make('sky', 64, 1080, (g) => {
    g.fillGradientStyle(0x1a1030, 0x1a1030, 0xc4552f, 0xc4552f, 1).fillRect(0, 0, 64, 1080);
  });
  make('far', 1024, 560, (g) => {
    const r = rng(7);
    g.fillStyle(0x2a1a3a, 1);
    for (let x = 0; x < 1024;) {
      const w = 60 + r() * 90, h = 160 + r() * 330;
      g.fillRect(x, 560 - h, Math.min(w, 1024 - x), h);
      g.fillStyle(0xe0884a, 0.5);
      for (let k = 0; k < 7; k++) g.fillRect(x + 8 + r() * (w - 20), 560 - h + 20 + r() * (h - 40), 7, 9);
      g.fillStyle(0x2a1a3a, 1);
      x += w + 6;
    }
  });
  make('mid', 1280, 640, (g) => {
    const r = rng(21);
    for (let x = 0; x < 1280;) {
      const w = 190 + r() * 150, h = 280 + r() * 280;
      const ww = Math.min(w, 1280 - x);
      g.fillStyle(0x15101f, 1).fillRect(x, 640 - h, ww, h);
      // borde roto
      g.fillStyle(0x15101f, 1);
      for (let k = 0; k < ww; k += 30) g.fillRect(x + k, 640 - h - r() * 36, 30, 36);
      // ventanas
      for (let wy = 640 - h + 30; wy < 600; wy += 64) {
        for (let wx = x + 16; wx < x + ww - 36; wx += 52) {
          const lit = r() > 0.78;
          g.fillStyle(lit ? 0xffa14a : 0x0b0812, lit ? 0.85 : 1).fillRect(wx, wy, 30, 40);
        }
      }
      x += ww + 10;
    }
  });
  make('asphalt', 512, 320, (g) => {
    const r = rng(5);
    g.fillStyle(0x3a3a44, 1).fillRect(0, 0, 512, 320);
    for (let i = 0; i < 380; i++) {
      g.fillStyle(r() > 0.5 ? 0x45454f : 0x2f2f38, 0.6).fillRect(r() * 512, r() * 320, 2 + r() * 6, 2 + r() * 4);
    }
    g.lineStyle(3, 0x1f1f26, 0.8);
    for (let i = 0; i < 4; i++) {
      let cx = r() * 512, cy = r() * 320;
      g.beginPath().moveTo(cx, cy);
      for (let k = 0; k < 5; k++) { cx += (r() - 0.5) * 70; cy += (r() - 0.5) * 40; g.lineTo(Math.max(0, Math.min(512, cx)), Math.max(0, Math.min(320, cy))); }
      g.strokePath();
    }
    g.fillStyle(0xd9c25a, 0.8).fillRect(0, 150, 120, 10).fillRect(256, 150, 120, 10);
  });
  make('sidewalk', 256, 90, (g) => {
    g.fillStyle(0x5a5a66, 1).fillRect(0, 0, 256, 90);
    g.fillStyle(0x4a4a55, 1).fillRect(0, 0, 256, 6).fillRect(0, 84, 256, 6);
    g.lineStyle(2, 0x3c3c46, 1).lineBetween(128, 6, 128, 84);
  });
  make('trainfloor', 256, 256, (g) => {
    g.fillStyle(0x23252d, 1).fillRect(0, 0, 256, 256);
    g.lineStyle(2, 0x343845, 1);
    for (let i = 0; i <= 256; i += 64) { g.lineBetween(i, 0, i, 256); g.lineBetween(0, i, 256, i); }
  });
  make('trainwall', 256, 640, (g) => {
    g.fillStyle(0x1a1c24, 1).fillRect(0, 0, 256, 640);
    g.fillStyle(0x262a36, 1);
    for (let y = 0; y < 640; y += 128) g.fillRect(0, y, 256, 6);
    g.fillStyle(0x2f3442, 1).fillRect(0, 0, 8, 640).fillRect(248, 0, 8, 640);
  });

  // --- props (decorativos con profundidad)
  make('prop_barrel', 120, 160, (g) => {
    g.fillStyle(0x0a0a0d, 1).fillRoundedRect(8, 8, 104, 148, 14);
    g.fillStyle(0x7a3b22, 1).fillRoundedRect(14, 12, 92, 140, 12);
    g.fillStyle(0x4b2412, 1).fillRect(14, 40, 92, 10).fillRect(14, 110, 92, 10);
    g.fillStyle(0xe8a13a, 0.9).fillRect(40, 70, 40, 26);
  });
  make('prop_crate', 160, 150, (g) => {
    g.fillStyle(0x0a0a0d, 1).fillRect(4, 4, 152, 142);
    g.fillStyle(0x6b5232, 1).fillRect(10, 10, 140, 130);
    g.lineStyle(8, 0x4d391f, 1).strokeRect(14, 14, 132, 122).lineBetween(14, 14, 146, 136).lineBetween(146, 14, 14, 136);
  });
  make('prop_dumpster', 300, 190, (g) => {
    g.fillStyle(0x0a0a0d, 1).fillRoundedRect(4, 24, 292, 162, 8);
    g.fillStyle(0x2f5a46, 1).fillRoundedRect(10, 30, 280, 150, 6);
    g.fillStyle(0x1f3d30, 1).fillRect(10, 30, 280, 22).fillRect(10, 110, 280, 8);
    g.fillStyle(0x0a0a0d, 1).fillRect(20, 6, 260, 24);
    g.fillStyle(0xb8a23a, 0.8).fillRect(60, 130, 70, 14);
  });
  make('prop_lamp', 90, 520, (g) => {
    g.fillStyle(0x0a0a0d, 1).fillRect(36, 40, 18, 470).fillRect(20, 24, 60, 22);
    g.fillStyle(0x4a4e59, 1).fillRect(40, 44, 10, 460).fillRect(24, 28, 52, 14);
    g.fillStyle(0xffd27a, 0.9).fillRect(26, 40, 48, 8);
  });
  make('prop_car', 520, 220, (g) => {
    g.fillStyle(0x0a0a0d, 1).fillRoundedRect(6, 70, 508, 112, 18).fillRoundedRect(110, 20, 260, 70, 22);
    g.fillStyle(0x5a2328, 1).fillRoundedRect(14, 78, 492, 96, 14);
    g.fillStyle(0x45181c, 1).fillRoundedRect(118, 28, 244, 60, 18);
    g.fillStyle(0x151a22, 1).fillRect(132, 38, 100, 40).fillRect(246, 38, 100, 40);
    g.fillStyle(0x0a0a0d, 1).fillCircle(120, 182, 36).fillCircle(400, 182, 36);
    g.fillStyle(0x2c2c33, 1).fillCircle(120, 182, 26).fillCircle(400, 182, 26);
  });
  make('prop_rubble', 260, 90, (g) => {
    const r = rng(3);
    for (let i = 0; i < 16; i++) {
      const w = 22 + r() * 50, h = 14 + r() * 36, x = r() * 210, y = 90 - h - r() * 14;
      g.fillStyle(0x0a0a0d, 1).fillRect(x - 3, y - 3, w + 6, h + 6);
      g.fillStyle(i % 3 === 0 ? 0x6a5a52 : 0x4a4752, 1).fillRect(x, y, w, h);
    }
  });
}
