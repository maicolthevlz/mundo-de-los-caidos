export const CRESTS = {
  attack: 'M9 35l7-11-1-9 6-4 6 5 6-3 6 5v11L27 41l-8-1zm12-24 3 9m3-4 3 7m3-10 3 7M7 20l6 1m-2-11 4 4',
  jump: 'M7 32l17-22 17 22-17-10zm7 8 10-10 10 10m-10-29V4',
  special: 'M27 5 9 27h13l-5 16 23-28H26zm-14 9 5-5m14 28 6-6',
  super: 'M24 4l7 14 12 4-10 9-2 12-7-8-7 8-2-12L5 22l12-4zm0 14-4 9h8Z',
  grab: 'M15 32 8 19l3-6 6 10 3-16 5 1-1 13 7-11 5 3-5 12 8-4 3 4-8 11v6H17zm3 0 9 3',
  transform: 'M7 28l5-11 7 7 5-16 5 16 7-7 5 11-8 9H15zm10 4 7-7 7 7',
  overdrive: 'M24 5a19 19 0 1 1-.1 0Zm4 7-13 16h9l-4 9 14-17h-9Z',
  pause: 'M9 15l15-8 15 8v18l-15 8-15-8Zm9 2v14m12-14v14',
  coin: 'M24 5l14 7 4 16-10 14H16L6 28l4-16zm0 9 10 10-10 10-10-10Z',
  locked: 'M13 22h22v17H13zm5 0v-5c0-9 12-9 12 0v5m-6 7v4',
  available: 'M24 8l16 16-16 16L8 24zm0 8 8 8-8 8-8-8Z',
  equipped: 'M24 7l17 17-17 17L7 24zm-8 17 6 6 11-12',
} as const;

const png = new Map<string, string>();

export function glyphPng(path: string, color = '#ffffff'): string {
  const key = `${path}|${color}`;
  const cached = png.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(3, 3);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.35;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(path));
  const url = canvas.toDataURL('image/png');
  png.set(key, url);
  return url;
}

export function glyph(path: string): string {
  return `<span class="vv-glyph" aria-hidden="true" style="--glyph:url('${glyphPng(path)}')"></span>`;
}
