// Saving on the device (localStorage, as JSON). Never throws: in private mode or with a full storage the game plays
// on without saving. A saved value carries the format number it was written with; a value of another format reads as
// missing (the game starts that part afresh instead of reading something it no longer understands).
const wrap = (format, value) => ({ f: format, v: value });

export function load(key, format = 1, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    const o = JSON.parse(raw);
    return o && typeof o === 'object' && o.f === format && 'v' in o ? o.v : fallback;
  } catch { return fallback; }
}

export function save(key, value, format = 1) {
  try { localStorage.setItem(key, JSON.stringify(wrap(format, value))); return true; } catch { return false; }
}

export function remove(key) {
  try { localStorage.removeItem(key); } catch { /* */ }
}

// settings: the stored object over the defaults, and only the keys the defaults have (a removed setting goes away)
export function loadSettings(key, defaults, format = 1) {
  const s = load(key, format, {}) || {};
  const out = { ...defaults };
  for (const k of Object.keys(defaults)) if (k in s && typeof s[k] === typeof defaults[k]) out[k] = s[k];
  return out;
}
