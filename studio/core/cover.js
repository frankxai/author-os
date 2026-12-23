// Draws a book cover on a canvas: the author's title, a look, and a scene grown from the title itself.
export const LOOKS = {
  night: { name: 'Night', sky: ['#07080e', '#16204a', '#5b4690'], glow: '#f0d9a8', far: '#4a4a86', near: '#05060b', ink: '#f6efe4' },
  ember: { name: 'Ember', sky: ['#13070a', '#5a1620', '#e2673a'], glow: '#ffd08a', far: '#8f2f2b', near: '#0d0507', ink: '#fff0e0' },
  moss: { name: 'Moss', sky: ['#07130f', '#1d4a3d', '#b6b26a'], glow: '#f5efb8', far: '#3c6f55', near: '#040b08', ink: '#f4f2e2' },
  frost: { name: 'Frost', sky: ['#0a1622', '#2d5f7f', '#cfe3e6'], glow: '#ffffff', far: '#6d9bb1', near: '#071019', ink: '#ffffff' },
  dawn: { name: 'Dawn', sky: ['#31486e', '#c98a92', '#f8dfc0'], glow: '#fff6e2', far: '#b27f8c', near: '#2a2440', ink: '#ffffff' }
};
export const SCENES = { ridge: 'Mountains', eclipse: 'Eclipse', tide: 'Tide' };

function random(seed) {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.codePointAt(0), 16777619);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`; };
const fade = (hex, k) => `rgba(${rgb(hex).join(',')},${k})`;

// Midpoint displacement gives ridges that look eroded instead of drawn with a wave.
function ridge(r, rough) {
  let pts = [r(), r()];
  for (let step = 1; pts.length < 260; step *= rough) pts = pts.flatMap((p, i) => i === pts.length - 1 ? [p] : [p, (p + pts[i + 1]) / 2 + (r() - .5) * step]);
  const lo = Math.min(...pts), hi = Math.max(...pts);
  return pts.map(p => (p - lo) / (hi - lo || 1));
}
export function lines(ctx, text, width) {
  const words = text.split(/\s+/).filter(Boolean), out = [];
  for (const w of words) { const next = out.length ? `${out.at(-1)} ${w}` : w; if (out.length && ctx.measureText(next).width <= width) out[out.length - 1] = next; else out.push(w); }
  return out;
}
export function drawCover(canvas, { title, author = '', look = 'night', scene = 'ridge', art = null, width = 1600 }) {
  const c = LOOKS[look] || LOOKS.night, W = canvas.width = width, H = canvas.height = Math.round(width * 1.6), x = canvas.getContext('2d'), r = random(`${title}|${scene}`), u = W / 1600;
  const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, c.sky[0]); sky.addColorStop(.46, c.sky[1]); sky.addColorStop(.86, c.sky[2]); sky.addColorStop(1, c.sky[1]);
  x.fillStyle = sky; x.fillRect(0, 0, W, H);
  if (art) {
    const k = Math.max(W / art.width, H / art.height); x.drawImage(art, (W - art.width * k) / 2, (H - art.height * k) / 2, art.width * k, art.height * k);
    const shade = x.createLinearGradient(0, 0, 0, H); shade.addColorStop(0, fade(c.sky[0], .82)); shade.addColorStop(.42, fade(c.sky[0], .12)); shade.addColorStop(.7, fade(c.near, .05)); shade.addColorStop(1, fade(c.near, .86));
    x.fillStyle = shade; x.fillRect(0, 0, W, H);
  } else {
    const cx = W * (.3 + r() * .4), cy = H * (scene === 'eclipse' ? .56 : .5), R = W * (scene === 'eclipse' ? .27 : .085 + r() * .05);
    x.fillStyle = c.ink;
    for (let i = 0; i < 340; i++) { const y = r() ** 1.7 * H * .62; x.globalAlpha = (.12 + r() * .7) * (1 - y / (H * .68)); x.beginPath(); x.arc(r() * W, y, (r() ** 5 * 3.4 + .7) * u, 0, 7); x.fill(); }
    x.globalAlpha = 1;
    const halo = x.createRadialGradient(cx, cy, R * .4, cx, cy, R * (scene === 'eclipse' ? 3.1 : 8)); halo.addColorStop(0, fade(c.glow, scene === 'eclipse' ? .95 : .7)); halo.addColorStop(.24, fade(c.glow, .32)); halo.addColorStop(1, fade(c.glow, 0));
    x.fillStyle = halo; x.fillRect(0, 0, W, H);
    if (scene === 'eclipse') {
      x.save(); x.translate(cx, cy);
      for (let i = 0; i < 190; i++) { const a = r() * 6.283, long = R * (1.06 + r() ** 3 * 1.1); x.strokeStyle = fade(c.glow, .035 + r() * .1); x.lineWidth = (1 + r() * 5) * u; x.beginPath(); x.moveTo(Math.cos(a) * R * .98, Math.sin(a) * R * .98); x.lineTo(Math.cos(a + .05) * long, Math.sin(a + .05) * long); x.stroke(); }
      const disc = x.createRadialGradient(-R * .3, -R * .3, R * .1, 0, 0, R); disc.addColorStop(0, mix(c.sky[0], c.sky[1], .35)); disc.addColorStop(1, c.near); x.fillStyle = disc; x.beginPath(); x.arc(0, 0, R, 0, 7); x.fill();
      x.strokeStyle = c.glow; x.lineWidth = 5 * u; x.shadowColor = c.glow; x.shadowBlur = 40 * u; x.beginPath(); x.arc(0, 0, R, 0, 7); x.stroke();
      x.fillStyle = '#fff'; const b = -.9 + r() * .8; x.shadowBlur = 90 * u; x.beginPath(); x.arc(Math.cos(b) * R, Math.sin(b) * R, 15 * u, 0, 7); x.fill(); x.restore();
    } else { x.fillStyle = mix(c.glow, '#ffffff', .35); x.shadowColor = c.glow; x.shadowBlur = 80 * u; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.shadowBlur = 0; }
    const water = scene === 'tide', layers = water ? 2 : scene === 'eclipse' ? 3 : 6, from = scene === 'ridge' ? .56 : scene === 'tide' ? .575 : .8;
    for (let i = 0; i < layers; i++) {
      const d = layers === 1 ? 1 : i / (layers - 1), top = H * (from + d * (water ? .025 : .3 * (scene === 'ridge' ? 1 : .42))), tall = H * (water ? .035 : .1 + d * .06), pts = ridge(r, .56 - d * .05);
      const g = x.createLinearGradient(0, top - tall * .6, 0, top + tall * 1.8), tone = mix(c.far, c.near, water ? .35 + d * .4 : d ** .8);
      g.addColorStop(0, tone); g.addColorStop(1, mix(c.sky[2], c.near, .12 + d * .88)); x.fillStyle = g;
      x.beginPath(); x.moveTo(0, H); pts.forEach((p, j) => x.lineTo(j / (pts.length - 1) * W, top - p * tall)); x.lineTo(W, H); x.fill();
    }
    if (water) {
      const y0 = H * .6, sea = x.createLinearGradient(0, y0, 0, H); sea.addColorStop(0, mix(c.sky[2], c.sky[1], .3)); sea.addColorStop(.5, c.sky[1]); sea.addColorStop(1, c.near); x.fillStyle = sea; x.fillRect(0, y0, W, H);
      for (let i = 0; i < 900; i++) { const d = r() ** 1.5, y = y0 + d * (H - y0), near = Math.abs(r() - .5) * 2, side = (r() - .5) * W * (.06 + d * .75), long = (14 + d * 210) * u * (.3 + r()); x.strokeStyle = fade(c.glow, (.5 - d * .42) * (1 - near * .5) * r()); x.lineWidth = (1 + d * 5) * u; x.beginPath(); x.moveTo(cx + side - long, y); x.quadraticCurveTo(cx + side, y - (2 + d * 9) * u, cx + side + long, y); x.stroke(); }
    }
  }
  const top = x.createLinearGradient(0, 0, 0, H * .5); top.addColorStop(0, fade(c.sky[0], .55)); top.addColorStop(1, fade(c.sky[0], 0)); x.fillStyle = top; x.fillRect(0, 0, W, H * .5);
  // Fine grain hides colour bands on phone screens and in print.
  const tile = canvas.ownerDocument.createElement('canvas'); tile.width = tile.height = 160; const n = tile.getContext('2d'), px = n.createImageData(160, 160); for (let i = 0; i < px.data.length; i += 4) { px.data[i] = px.data[i + 1] = px.data[i + 2] = r() * 255; px.data[i + 3] = 13; } n.putImageData(px, 0, 0); x.fillStyle = x.createPattern(tile, 'repeat'); x.fillRect(0, 0, W, H);
  const box = W * .82, face = s => `${s}px "Instrument Serif","Iowan Old Style",Palatino,Georgia,serif`;
  let size = 330 * u, rows;
  for (; size > 70 * u; size *= .95) { x.font = face(size); rows = lines(x, title, box); if (rows.length * size * .94 < H * .34 && rows.every(l => x.measureText(l).width <= box)) break; }
  x.fillStyle = c.ink; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; if ('letterSpacing' in x) x.letterSpacing = `${-size * .025}px`; x.shadowColor = fade(c.sky[0], .5); x.shadowBlur = 36 * u;
  rows.forEach((l, i) => x.fillText(l, W * .085, H * .075 + size * (.76 + i * .94)));
  if (author) { x.font = face(88 * u); if ('letterSpacing' in x) x.letterSpacing = '0px'; let name = author; while (x.measureText(name).width > box && name.length > 4) name = name.slice(0, -2); x.fillText(name, W * .09, H * .945); }
  x.shadowBlur = 0;
  return canvas;
}
