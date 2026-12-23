import Phaser from 'phaser';

// =====================================================================
//  Texturas PROCEDURALES de las zonas nuevas del Nivel 1. TODAS llevan prefijo TEMP_ (placeholders declarados:
//  se sustituyen por arte final cambiando solo estas claves; el layout/escala no cambia).
// =====================================================================
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

export function tex(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): void {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h)!;
  const c = t.getContext();
  c.lineJoin = 'round'; c.lineCap = 'round';
  draw(c, w, h);
  t.refresh();
  t.setFilter(Phaser.Textures.FilterMode.LINEAR);
}

const noise = (c: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, light = 255, a = 0.07) => {
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? 0 : light;
    c.fillStyle = `rgba(${v},${v},${v},${a * (0.4 + r())})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
};

export function makeZoneTextures(scene: Phaser.Scene): void {
  // ---------------- ladrillo del callejón (256², tileable)
  // ---------------- hormigón de túnel (512²): paneles con juntas, manchas y óxido
  // ---------------- tuberías (horizontal y vertical tileable)
  tex(scene, 'TEMP_pipe_h', 256, 48, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2a2f38'); g.addColorStop(0.25, '#8a929e'); g.addColorStop(0.5, '#5c6470'); g.addColorStop(1, '#1b1f27');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(0, 0, w, 3); c.fillRect(0, h - 3, w, 3);
    c.fillStyle = '#20252d'; c.fillRect(120, 0, 14, h); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(122, 4, 3, h - 8);
  });
  tex(scene, 'TEMP_pipe_v', 48, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#1b1f27'); g.addColorStop(0.3, '#8a929e'); g.addColorStop(0.55, '#5c6470'); g.addColorStop(1, '#14171d');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#20252d'; c.fillRect(0, 120, w, 14); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(4, 122, w - 8, 3);
  });
  // ---------------- agua del canal (animada por tilePosition)
  tex(scene, 'TEMP_water', 256, 128, (c, w, h) => {
    const r = rng(47);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#16303a'); g.addColorStop(1, '#0a1a22');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const y = r() * h, x = r() * w, l = 30 + r() * 90;
      c.strokeStyle = `rgba(150,220,230,${0.1 + r() * 0.18})`; c.lineWidth = 1.5 + r() * 1.5;
      c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + l / 3, y - 4, x + 2 * l / 3, y + 4, x + l, y);
      c.stroke(); c.moveTo(x - w, y); c.beginPath(); c.moveTo(x - w, y); c.bezierCurveTo(x - w + l / 3, y - 4, x - w + 2 * l / 3, y + 4, x - w + l, y); c.stroke();
    }
  });
  // ---------------- rejilla de suelo
  // ---------------- lámpara industrial enjaulada
  // ---------------- cono de luz y degradados
  tex(scene, 'TEMP_cone', 256, 512, (c, w, h) => {
    // Secondary illumination with soft transverse falloff, without a hard trapezoid edge.
    const image=c.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const t=y/h,sigma=12+t*95,edge=Math.sin(Math.PI*x/(w-1))**2;
      const alpha=.55*Math.exp(-(((x-w/2)/sigma)**2)*.5)*(1-t)**1.5*edge,i=(y*w+x)*4;
      image.data[i]=255;image.data[i+1]=240;image.data[i+2]=190;image.data[i+3]=Math.round(alpha*255);
    }c.putImageData(image,0,0);
  });
  tex(scene, 'TEMP_hgrad', 256, 8, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  tex(scene, 'TEMP_vgrad', 8, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  tex(scene, 'TEMP_blob', 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  tex(scene, 'TEMP_puddle', 256, 64, (c) => {
    const g = c.createRadialGradient(128, 32, 4, 128, 32, 128); g.addColorStop(0, 'rgba(140,170,210,0.55)'); g.addColorStop(0.7, 'rgba(90,110,150,0.25)'); g.addColorStop(1, 'rgba(90,110,150,0)');
    c.save(); c.scale(1, 0.25); c.translate(0, 96); c.fillStyle = g; c.fillRect(0, -96, 256, 256); c.restore();
  });
  // ---------------- escalera de incendios
  // ---------------- contenedor, caja, bolsas
  tex(scene, 'TEMP_crate', 128, 128, (c, w, h) => {
    c.fillStyle = '#6e4a2a'; c.fillRect(4, 4, w - 8, h - 8);
    c.strokeStyle = '#2c1a0c'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
    c.beginPath(); c.moveTo(4, 4); c.lineTo(w - 4, h - 4); c.moveTo(w - 4, 4); c.lineTo(4, h - 4); c.stroke();
    c.strokeStyle = 'rgba(255,220,170,0.15)'; c.lineWidth = 2; for (let y = 24; y < h; y += 26) { c.beginPath(); c.moveTo(8, y); c.lineTo(w - 8, y); c.stroke(); }
  });
  // ---------------- válvula (rueda)
  tex(scene, 'TEMP_valve', 96, 96, (c) => {
    c.strokeStyle = '#a52a24'; c.lineWidth = 9; c.beginPath(); c.arc(48, 48, 34, 0, 7); c.stroke();
    c.lineWidth = 7; for (let a = 0; a < 6; a++) { c.beginPath(); c.moveTo(48, 48); c.lineTo(48 + 34 * Math.cos(a * 1.047), 48 + 34 * Math.sin(a * 1.047)); c.stroke(); }
    c.beginPath(); c.arc(48, 48, 9, 0, 7); c.fillStyle = '#2a2a30'; c.fill();
  });
  // ---------------- puerta de mantenimiento (callejón → túnel)
  tex(scene, 'TEMP_plate', 320, 64, (c, w, h) => {
    c.fillStyle = '#d8d0b0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2a2a2a'; c.lineWidth = 4; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = '#1a1a1a'; c.font = 'bold 28px Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SECTOR 4 · DRENAJE', w / 2, h / 2 + 2);
  });
  // ---------------- escombros (montón poligonal para la superficie destruida)
  tex(scene, 'TEMP_flame', 128, 192, (c, w, h) => {
    const g = c.createRadialGradient(64, 150, 4, 64, 120, 90); g.addColorStop(0, 'rgba(255,240,170,0.95)'); g.addColorStop(0.35, 'rgba(255,150,40,0.7)'); g.addColorStop(1, 'rgba(200,40,0,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(64, 4); c.bezierCurveTo(110, 70, 120, 120, 64, h - 6); c.bezierCurveTo(10, 120, 20, 70, 64, 4); c.fill();
  });
  tex(scene, 'TEMP_smoke', 128, 256, (c) => {
    const g = c.createRadialGradient(64, 200, 4, 64, 120, 110); g.addColorStop(0, 'rgba(40,36,48,0.8)'); g.addColorStop(1, 'rgba(40,36,48,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 256);
  });
  tex(scene, 'TEMP_crackglow', 512, 128, (c, w, h) => {
    const r = rng(91); c.strokeStyle = '#c9a0ff'; c.lineWidth = 6; c.shadowColor = '#8a3aff'; c.shadowBlur = 18;
    c.beginPath(); let x = 0, y = h / 2; c.moveTo(x, y);
    while (x < w) { x += 24 + r() * 46; y = Phaser.Math.Clamp(y + (r() - 0.5) * 60, 14, h - 14); c.lineTo(x, y); if (r() < 0.35) { c.moveTo(x, y); c.lineTo(x + 20 + r() * 40, y + (r() - 0.5) * 70); c.moveTo(x, y); } }
    c.stroke();
  });
}
