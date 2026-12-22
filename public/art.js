// The cut-paper pictures: obstacles, islands, walkers, flyers, pets. They lie on sheets (art/*.webp, art/map.js); each
// sheet is kept with its halves, so a far, small thing is taken from a small picture (cheap, and it doesn't shimmer).
import { SHEETS } from './art/map.js';

const FIRST = ['farm1', 'farm2', 'pets', 'move1'];   // the home screen and the first minute
export const standIn = { on: true };   // off on the home screen: a thing still on the way is not there yet, nothing can be hit by it
const spots = new Map(), levels = {}, coming = {};
for (const [sheet, things] of Object.entries(SHEETS)) for (const [name, at] of Object.entries(things)) spots.set(name, { sheet, at });

function halves(img) {
  const out = [];
  let from = img, w = img.naturalWidth, h = img.naturalHeight;
  for (let k = 0; k < 4; k++) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = Math.ceil(w); c.height = Math.ceil(h);
    g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, w, h);
    out.push(c); from = c; w /= 2; h /= 2;
  }
  return out;
}
function load(sheet) {
  return coming[sheet] ||= new Promise((ok) => {
    const img = new Image();
    let tries = 0;
    img.onload = () => { levels[sheet] = halves(img); ok(true); };
    img.onerror = () => { if (++tries < 6) setTimeout(() => { img.src = `art/${sheet}.webp?${tries}`; }, 1500 * tries); else { delete coming[sheet]; ok(false); } };
    img.src = `art/${sheet}.webp`;
  });
}
// the first sheets together, then the rest one by one, so that a run is not disturbed; `ready` hears of each
export async function loadArt(ready) {
  await Promise.all(FIRST.map((s) => load(s).then(ready)));
  for (const s of Object.keys(SHEETS)) if (!FIRST.includes(s)) { await load(s); ready(); }
}
export const loadAll = () => Promise.all(Object.keys(SHEETS).map(load));
export const hasArt = (name) => !!levels[spots.get(name)?.sheet];
export function aspect(name) { const { at } = spots.get(name); return at[3] / at[2]; }   // height to width

// a picture w wide with its top left corner at x, y; while its sheet is on the way, a plain sheet of paper instead
export function picture(g, name, x, y, w) {
  const { sheet, at } = spots.get(name), h = w * at[3] / at[2], set = levels[sheet];
  if (!set) {
    load(sheet);
    if (!standIn.on) return;
    g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w * 0.48, h * 0.5, 0, 0, 7); g.fill();
    g.fillStyle = '#b9b3a6'; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w * 0.43, h * 0.45, 0, 0, 7); g.fill();
    return;
  }
  let k = 0;
  while (k < 3 && at[2] / 2 ** (k + 1) >= w * 0.9) k++;
  const f = 2 ** k;
  g.drawImage(set[k], at[0] / f, at[1] / f, at[2] / f, at[3] / f, x, y, w, h);
}

// the same shape in one plain colour over it, `a` strong: how a far thing melts into the haze without being seen through
const hazy = new Map();
export function haze(g, name, x, y, w, rgb, a) {
  const { sheet, at } = spots.get(name), small = levels[sheet]?.[2];
  if (!small || a <= 0) return;
  const key = rgb.map((v) => Math.round(v / 6) * 6).join();
  let c = hazy.get(sheet);
  if (!c) { c = document.createElement('canvas'); c.width = small.width; c.height = small.height; hazy.set(sheet, c); }
  if (c.key !== key) {
    const h = c.getContext('2d');
    h.globalCompositeOperation = 'copy'; h.drawImage(small, 0, 0);
    h.globalCompositeOperation = 'source-in'; h.fillStyle = `rgb(${key})`; h.fillRect(0, 0, c.width, c.height);
    c.key = key;
  }
  const was = g.globalAlpha;
  g.globalAlpha = was * a; g.drawImage(c, at[0] / 4, at[1] / 4, at[2] / 4, at[3] / 4, x, y, w, w * at[3] / at[2]); g.globalAlpha = was;
}
