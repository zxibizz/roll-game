// Cut paper: a sheet with its shadow, grain and lit edge; the name of the game.
// Everything is in the pixels of the canvas it is drawn on; u is how many of them make one CSS px.
export const SH = '60,70,80';

export function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w)); cv.height = Math.max(1, Math.ceil(h));
  return cv;
}

// the grain: specks and fibres, the same every time
let tile = null;
export function grain(g, u) {
  if (!tile) {
    tile = canvas(256, 256);
    const x = tile.getContext('2d');
    let s = 5;
    const R = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647;
    for (let i = 0; i < 6500; i++) { x.fillStyle = R() < 0.5 ? `rgba(60,40,20,${R() * 0.08})` : `rgba(255,255,255,${R() * 0.17})`; x.fillRect(R() * 256, R() * 256, 1 + R() * 1.6, 1 + R()); }
    x.lineWidth = 0.8;
    for (let i = 0; i < 80; i++) {
      const a = R() * 256, b = R() * 256;
      x.strokeStyle = R() < 0.5 ? 'rgba(60,40,20,.05)' : 'rgba(255,255,255,.13)';
      x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 6, b + 4, a + R() * 16 - 4, b + R() * 14 - 7); x.stroke();
    }
  }
  const p = g.createPattern(tile, 'repeat');
  p.setTransform(new DOMMatrix([u / 2, 0, 0, u / 2, 0, 0]));
  return p;
}

// a sheet lying z above what is under it: a soft shadow and a tight one (dark — how dark), the colour, the grain, the cut edge
export function sheet(g, P, color, z, u, edge = 0.45, dark = 1) {
  g.save();
  g.fillStyle = color;
  for (const [b, o, a] of [[z * 2.4, z, 0.3 * dark], [z * 0.5, z * 0.3, 0.27 * dark]]) {
    g.shadowColor = `rgba(${SH},${a})`; g.shadowBlur = b * u; g.shadowOffsetX = (o * u) / 4; g.shadowOffsetY = o * u;
    g.fill(P);
  }
  g.shadowColor = 'transparent';
  g.fill(P);
  g.fillStyle = grain(g, u); g.fill(P);
  g.clip(P);
  g.lineWidth = 0.8 * u;
  g.translate(0, -0.35 * u); g.strokeStyle = 'rgba(40,20,20,.16)'; g.stroke(P);
  g.translate(0.1 * u, 0.8 * u); g.strokeStyle = `rgba(255,255,255,${edge})`; g.stroke(P);
  g.restore();
}

// the name in letters of coloured paper on a cream sheet; size and family — from the heading's style
export function nameCanvas(cv, text, size, family, u, colors) {
  const g = cv.getContext('2d'), s = size * u, font = `900 ${s}px ${family}`, chars = [...text], pad = s * 0.27;
  g.font = font;
  const ws = chars.map((ch) => g.measureText(ch).width + s * 0.01), w = ws.reduce((a, b) => a + b, 0);
  cv.width = Math.ceil(w + pad * 2); cv.height = Math.ceil(s * 1.5);
  cv.style.width = cv.width / u + 'px'; cv.style.height = cv.height / u + 'px';
  const run = (c, f) => { let x = pad; chars.forEach((ch, i) => { c.save(); c.translate(x + ws[i] / 2, s * (i % 2 ? 1.05 : 1)); c.rotate(i % 2 ? 0.035 : -0.04); f(ch, -ws[i] / 2, i); c.restore(); x += ws[i]; }); };
  // the sheet on a canvas of its own: one shadow for the whole of it
  const under = canvas(cv.width, cv.height), low = under.getContext('2d');
  low.font = font; low.lineJoin = 'round'; low.lineWidth = s * 0.3; low.strokeStyle = low.fillStyle = '#fffdf6';
  run(low, (ch, x) => { low.strokeText(ch, x, 0); low.fillText(ch, x, 0); });
  g.font = font;
  g.save(); g.shadowColor = `rgba(${SH},.36)`; g.shadowBlur = s * 0.1; g.shadowOffsetY = s * 0.06; g.drawImage(under, 0, 0); g.restore();
  run(g, (ch, x, i) => {
    g.save(); g.shadowColor = `rgba(${SH},.4)`; g.shadowBlur = s * 0.04; g.shadowOffsetY = s * 0.03; g.fillStyle = colors[i % colors.length]; g.fillText(ch, x, 0); g.restore();
    g.fillStyle = grain(g, u); g.fillText(ch, x, 0);
  });
}
