/* WCAG 2.1 contrast scan, run in the page with page.evaluate(CONTRAST_JS).
   For every visible element with its own text: the text colour against the effective background
   (the nearest ancestor with a colour, blended for transparency). AA: 4.5 to 1, or 3 to 1 for large
   text (24px, or 18.66px bold). Disabled controls are exempt, as in WCAG. Elements over a background
   image or gradient are skipped (reported in `skipped`). Also lists large areas with near-black backgrounds. */
() => {
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = c => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const blend = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  function bgOf(el) {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return { image: true };
      const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let col = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) col = blend(layers[i], col);
    return col;
  }
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const fails = [], skipped = [], dark = [];
  document.querySelectorAll('body *').forEach(el => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return;
    if (el.closest('[hidden], .sr-only, .sr, .skip, svg')) return;
    const bgc = parse(cs.backgroundColor);
    if (bgc && bgc.a > 0.9 && lum(bgc) < 0.02 && r.width * r.height > 2000) dark.push(el.tagName + '.' + el.className);
    const own = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim());
    if (!own) return;
    if (el.closest(':disabled, [aria-disabled=true]')) return;
    const bg = bgOf(el); if (bg.image) { skipped.push(el.tagName + '.' + el.className); return; }
    const fg = blend(parse(cs.color), bg), size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5, got = ratio(fg, bg);
    if (got < need - 0.01) fails.push({ el: el.tagName + '.' + String(el.className).slice(0, 40), text: el.textContent.trim().slice(0, 30), ratio: Math.round(got * 100) / 100, need, fg: cs.color, bg: 'rgb(' + [bg.r, bg.g, bg.b].map(Math.round) + ')' });
  });
  const seen = new Set();
  return { fails: fails.filter(f => { const k = f.el + f.fg + f.bg; if (seen.has(k)) return false; seen.add(k); return true; }), skipped: Array.from(new Set(skipped)).slice(0, 10), dark: Array.from(new Set(dark)) };
}
