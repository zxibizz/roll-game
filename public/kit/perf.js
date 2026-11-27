// ?perf in the address: a strip at the bottom of the canvas with the last two seconds of frames (a bar each: the gap
// since the last one; green under 20 ms, yellow under 34, red above; the dark part is the script's own work) and the
// worst frame of the last ten seconds with what happened in it — to be read off a screenshot from a phone. Every
// frame also goes into window.__frames for a test script to read. Headless Chrome draws in software: its times say
// nothing about a phone.
export const perfOn = typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf');

export function perfStrip() {
  if (!perfOn) return null;
  const log = (window.__frames = []);
  let evs = [], prev = null;
  return {
    // something worth seeing next to a slow frame ('land', 'gen 12ms'…)
    event(...e) { evs.push(...e); },
    // the whole log, for a game's own uses (a test bot flag, say)
    log,
    // after the frame: t — its timestamp, work — the script's milliseconds in it; extra — the game's own fields for
    // its scripts (say, { upd, drw })
    frame(t, work, extra = null) {
      log.push({ gap: prev == null ? 0 : t - prev, work, evs, at: t, ...extra });
      if (log.length > 3600) log.splice(0, 600);
      evs = []; prev = t;
    },
    draw(ctx, W, H, dpr, label = '') {
      const n = 120, from = Math.max(0, log.length - n), bw = W / n, base = H - 4 * dpr, k = 2 * dpr;   // 2 px a millisecond
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, base - 70 * k, W, 70 * k + 4 * dpr);
      for (let i = from; i < log.length; i++) {
        const fr = log[i], x = (i - from) * bw, g = Math.min(70, fr.gap), w = Math.min(70, fr.work);
        ctx.fillStyle = fr.gap < 20 ? '#3c3' : fr.gap < 34 ? '#ec3' : '#e33'; ctx.fillRect(x, base - g * k, bw - 1, g * k);
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x, base - w * k, bw - 1, w * k);
      }
      let worst = null;
      const gaps = [], now = log.length ? log[log.length - 1].at : 0;
      for (let i = log.length - 1; i >= 0 && now - log[i].at < 10000; i--) {
        gaps.push(log[i].gap);
        if (!worst || log[i].gap > worst.gap) worst = { ...log[i], prev: log[i - 1] };
      }
      gaps.sort((a, b) => a - b);
      const q = (p) => (gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(p * gaps.length))].toFixed(0) : '-');
      ctx.fillStyle = '#fff'; ctx.font = `${11 * dpr}px system-ui, sans-serif`; ctx.textBaseline = 'top';
      ctx.fillText(`${label} ${W}x${H}  10s: p50 ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)} max ${q(1)} ms`, 4 * dpr, base - 70 * k + 3 * dpr);
      if (worst) {
        const ev = [...(worst.prev ? worst.prev.evs : []), '|', ...worst.evs].join(' ');
        ctx.fillText(`worst ${worst.gap.toFixed(0)} ms: js ${worst.work.toFixed(1)}; ${ev}`, 4 * dpr, base - 70 * k + 17 * dpr);
      }
      ctx.restore();
    },
  };
}
