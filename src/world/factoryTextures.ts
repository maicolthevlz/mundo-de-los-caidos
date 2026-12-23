import Phaser from 'phaser';
import { rng, tex } from './zoneTextures';

// =====================================================================
//  Texturas PROCEDURALES TEMP_ de la PLANTA INDUSTRIAL y de la vida ambiental (carteles, balizas, ventilador…).
//  Placeholders declarados: se sustituyen por arte final con la misma clave y el mismo tamaño aproximado.
// =====================================================================
const steel = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, base = '#5c6470', hl = 0.25, vertical = false) => {
  const g = vertical ? c.createLinearGradient(x, 0, x + w, 0) : c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#1c2028'); g.addColorStop(0.22, base); g.addColorStop(0.45, `rgba(190,200,215,${hl + 0.35})`); g.addColorStop(0.6, base); g.addColorStop(1, '#14171d');
  c.fillStyle = g; c.fillRect(x, y, w, h);
};
const rivets = (c: CanvasRenderingContext2D, x0: number, x1: number, y: number, step = 26) => { c.fillStyle = 'rgba(0,0,0,0.55)'; for (let x = x0; x <= x1; x += step) { c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,0.16)'; c.beginPath(); c.arc(x - 1, y - 1, 1.4, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,0.55)'; } };

export function makeFactoryTextures(scene: Phaser.Scene): void {
  tex(scene, 'TEMP_hazard_stripe', 256, 64, (c, w, h) => {
    c.fillStyle = '#d9a900'; c.fillRect(0, 0, w, h); c.fillStyle = '#101010';
    for (let x = -h; x < w + h; x += 48) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 24, h); c.lineTo(x + 24 + h, 0); c.lineTo(x + h, 0); c.closePath(); c.fill(); }
  });
  tex(scene, 'TEMP_factory_rail', 256, 80, (c, w, h) => {
    c.strokeStyle = '#d9a900'; c.lineWidth = 7; c.beginPath(); c.moveTo(0, 14); c.lineTo(w, 14); c.stroke(); c.beginPath(); c.moveTo(0, 42); c.lineTo(w, 42); c.stroke();
    c.strokeStyle = '#8a6a00'; c.lineWidth = 8; for (let x = 8; x <= w; x += 128) { c.beginPath(); c.moveTo(x, 10); c.lineTo(x, h); c.stroke(); }
  });
  tex(scene, 'TEMP_factory_fan', 200, 200, (c, w, h) => {
    c.fillStyle = '#0a0c10'; c.beginPath(); c.arc(100, 100, 94, 0, 7); c.fill();
    c.fillStyle = '#5c6470'; for (let i = 0; i < 5; i++) { c.save(); c.translate(100, 100); c.rotate(i * 1.2566); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(46, -20, 82, -8); c.quadraticCurveTo(60, 26, 0, 6); c.closePath(); c.fill(); c.restore(); }
    c.fillStyle = '#2a2f38'; c.beginPath(); c.arc(100, 100, 14, 0, 7); c.fill();
  });
  tex(scene, 'TEMP_factory_fan_frame', 220, 220, (c, w, h) => {
    c.strokeStyle = '#3a404a'; c.lineWidth = 12; c.strokeRect(10, 10, 200, 200); c.strokeStyle = '#6a7380'; c.lineWidth = 3; c.strokeRect(6, 6, 208, 208);
    c.strokeStyle = 'rgba(20,24,30,0.9)'; c.lineWidth = 4; for (let k = 40; k < 200; k += 32) { c.beginPath(); c.moveTo(k, 14); c.lineTo(k, 206); c.stroke(); }
  });
  tex(scene, 'TEMP_factory_gauge', 84, 84, (c) => {
    c.fillStyle = '#d8d4c8'; c.beginPath(); c.arc(42, 42, 34, 0, 7); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 6; c.stroke();
    c.strokeStyle = '#a02020'; c.lineWidth = 6; c.beginPath(); c.arc(42, 42, 26, 0.2, 0.9); c.stroke();
    c.fillStyle = '#111'; c.beginPath(); c.arc(42, 42, 4, 0, 7); c.fill();
  });
  tex(scene, 'TEMP_factory_needle', 8, 30, (c) => { c.fillStyle = '#111'; c.fillRect(2, 0, 4, 30); });
  tex(scene, 'TEMP_factory_chain', 28, 320, (c, w, h) => {
    c.strokeStyle = '#1a1d24'; c.lineWidth = 6; for (let y = 6; y < h; y += 20) { c.beginPath(); c.ellipse(14, y + 8, 7, 10, 0, 0, 7); c.stroke(); }
    c.strokeStyle = 'rgba(160,170,185,0.4)'; c.lineWidth = 1.5; for (let y = 6; y < h; y += 20) { c.beginPath(); c.ellipse(13, y + 7, 6, 9, 0, 3.5, 5.5); c.stroke(); }
  });
  tex(scene, 'TEMP_beacon', 64, 64, (c) => {
    c.fillStyle = '#2a2f38'; c.fillRect(14, 40, 36, 18); c.fillStyle = '#e0701a'; c.beginPath(); c.arc(32, 36, 18, Math.PI, 0); c.fill(); c.fillRect(14, 36, 36, 6);
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(26, 28, 5, 8, 0.5, 0, 7); c.fill();
  });
  // ---- carteles de la ciudad (placeholders)
  tex(scene, 'TEMP_antenna', 40, 200, (c, w, h) => {
    c.strokeStyle = '#0a0a10'; c.lineWidth = 5; c.beginPath(); c.moveTo(20, h); c.lineTo(20, 8); c.stroke(); c.lineWidth = 3;
    for (let y = 30; y < h; y += 30) { c.beginPath(); c.moveTo(4, y); c.lineTo(36, y); c.stroke(); }
  });
  tex(scene, 'TEMP_paper', 24, 30, (c) => {
    const color = c.createLinearGradient(3, 1, 20, 28);
    color.addColorStop(0, '#989082');
    color.addColorStop(.55, '#777267');
    color.addColorStop(1, '#514f48');
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(3, 4); c.lineTo(16, 2); c.lineTo(21, 7); c.lineTo(20, 16);
    c.lineTo(17, 18); c.lineTo(18, 24); c.lineTo(8, 27); c.lineTo(4, 23);
    c.lineTo(5, 17); c.lineTo(2, 13); c.closePath(); c.fill();
    c.fillStyle = 'rgba(166,158,133,.55)';
    c.beginPath();
    c.moveTo(4, 15); c.lineTo(11, 10); c.lineTo(20, 15); c.lineTo(10, 13); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(64,62,56,.48)';
    c.beginPath();
    c.moveTo(6, 6); c.lineTo(14, 5);
    c.moveTo(9, 20); c.lineTo(15, 18);
    c.moveTo(8, 23); c.lineTo(12, 22);
    c.stroke();
  });
  tex(scene, 'TEMP_cable', 12, 260, (c, w, h) => { c.strokeStyle = '#0c0e12'; c.lineWidth = 5; c.beginPath(); c.moveTo(6, 0); c.quadraticCurveTo(2, h * 0.5, 6, h); c.stroke(); });
  tex(scene, 'TEMP_drop', 6, 14, (c, w, h) => { c.fillStyle = 'rgba(190,230,255,0.9)'; c.beginPath(); c.ellipse(3, 8, 2.6, 5.5, 0, 0, 7); c.fill(); });
  tex(scene, 'TEMP_drain', 170, 56, (c, w, h) => {
    c.fillStyle = '#0a0c10'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5a626e'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = '#2a3038'; for (let x = 14; x < w - 8; x += 16) c.fillRect(x, 8, 7, h - 16);
  });
}
