/* Every word in the film and how it moves, plus the plaster letters that stand in the room.
   Designed at 1080 x 1920. Times are film seconds. Everything is a pure function of t.
   The director can nudge things without editing this file:
     Film.typeShift = { hit: [dx, dy], ... }   moves a card (names are the keys of CARDS)
     Film.labelCues = { at: [4 times], out: [4 times], layer: [4 layer numbers] }  */
{
  const F = window.Film, T = THREE, { clamp, lerp, ramp, smooth, out, inout } = F;
  const FACE = '"Atkinson Hyperlegible Next"', BONE = [243, 237, 224], YEL = [255, 210, 31], rgb = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`, mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const L0 = 90, R0 = 990;                                   // the words never leave these edges
  /* ---------- setting type, one letter at a time ---------- */
  const ruler = document.createElement('canvas').getContext('2d'), memo = new Map();
  /* spacing set by eye on top of the font's own, in thousandths of the size */
  const HAND = { '1 ': -40, ' i': -20, 'n ': -20, ' 4': -45, 'r 6': 0, 'fa': -6, 'ry': -8, 'y ': -20, 'r.': -26, 'e.': -4, 'r,': -20, 't,': -6, 'rc': -6, 'ci': 4, 'xe': -8, 'Ex': -6, 'x ': -10, ' T': -30, 'Tr': -34, 'Ta': -40, 'Wa': -26, 'Wh': -4, 'ex': -12, 'Fl': -4, 'Kn': -6, 'We': -20, "t'": -10, "'s": -6, 't\u2019': -10, '\u2019s': -8, 'g.': -4, 'ow': -4, 'wn': -4, 'w ': -20, 'f.': -14, 'ff': -4, 'li': 4, 'il': 4, 'll': 6, 'it': 2, 'ti': 2 };
  const M = (s, w) => { const k = w + s; let v = memo.get(k); if (!v) { ruler.font = `${w} 1000px ${FACE}`; ruler.fontKerning = 'normal'; const m = ruler.measureText(s); v = { w: m.width / 1000, l: -m.actualBoundingBoxLeft / 1000, r: m.actualBoundingBoxRight / 1000 }; memo.set(k, v); } return v; };
  /* where each letter's ink starts and ends on every row, so no two letters ever touch */
  const edges = new Map(), edge = (c, w) => { const k = w + c; let v = edges.get(k); if (v) return v; const q = document.createElement('canvas'), W = 420, H = 300, Z = 200, x = (q.width = W, q.height = H, q.getContext('2d', { willReadFrequently: true })); x.font = `${w} ${Z}px ${FACE}`; x.fillText(c, 100, 210); const d = x.getImageData(0, 0, W, H).data, l = [], r = []; for (let j = 0; j < H; j++) { let a = 9, b = -9; for (let i = 0; i < W; i++) if (d[(j * W + i) * 4 + 3] > 100) { if (a === 9) a = (i - 100) / Z; b = (i + 1 - 100) / Z; } l.push(a); r.push(b); } v = { l, r }; edges.set(k, v); return v; };
  const gap = (a, b, w) => { const A = edge(a, w), B = edge(b, w); let g = 9; for (let j = 4; j < A.r.length - 4; j++) for (let q = -4; q <= 4; q += 2) g = Math.min(g, B.l[j + q] - A.r[j]); return g; };
  const lines = new Map();
  /* a line at size 1: letters with x from the ink's left edge, and the ink's width */
  const set = (s, w = 800, tr = -0.035) => {
    const k = w + '|' + tr + '|' + s; let L = lines.get(k); if (L) return L; const g = []; let x = 0;
    for (let i = 0; i < s.length; i++) { const c = s[i], p = s[i - 1]; if (i) x += M(p + c, w).w - M(p, w).w - M(c, w).w + (HAND[p + c] || 0) / 1000; const m = M(c, w), z = g[g.length - 1]; if (i && c !== ' ' && p !== ' ') x = Math.max(x, z.x + (tr < -0.03 ? 0.024 : 0.03) - gap(p, c, w)); if (c !== ' ') g.push({ c, x, w: m.w, i: g.length }); x += m.w + (c === ' ' ? tr * 1.6 : tr); }
    const a = g[0].x + M(g[0].c, w).l, z = g[g.length - 1]; g.forEach(q => { q.x -= a; }); L = { g, width: z.x + M(z.c, w).r, w, n: g.length }; g.forEach(q => { q.u = (q.x + q.w / 2) / L.width; }); lines.set(k, L); return L;
  };
  const fit = (s, width, w, tr) => width / set(s, w, tr).width;       // the size that makes a line exactly this wide
  let base = 1;                                                       // share of light this pass adds (motion blur)
  const m = { x: 0, y: 0, r: 0, sx: 1, sy: 1, k: 0, a: 1, c: null, px: 0.5, py: 0 };
  /* draw a line. x,y = left (or centre / right) of the ink on the baseline. move(m, letter) bends one letter: shift, turn, stretch, lean, fade */
  const say = (X, s, x, y, size, { w = 800, tr, al = 0, a = 1, c = BONE, move } = {}) => {
    if (a <= 0.002) return; const L = set(s, w, tr); x -= al * L.width * size; X.font = `${w} ${size}px ${FACE}`; X.textBaseline = 'alphabetic'; X.textAlign = 'left'; X.fontKerning = 'none'; X.textRendering = 'geometricPrecision';
    for (const g of L.g) {
      m.x = m.y = m.r = m.k = 0; m.sx = m.sy = m.a = 1; m.c = c; m.px = 0.5; m.py = 0; if (move) move(m, g, L); const A = a * m.a * base; if (A <= 0.002) continue;
      const ox = m.px * g.w * size, oy = m.py * size; X.save(); X.globalAlpha = Math.min(1, A); X.fillStyle = rgb(m.c); X.translate(x + g.x * size + ox + m.x, y + oy + m.y); if (m.r) X.rotate(m.r); if (m.k) X.transform(1, 0, m.k, 1, 0, 0); if (m.sx !== 1 || m.sy !== 1) X.scale(m.sx, m.sy); X.fillText(g.c, -ox, -oy); X.restore();
    }
  };
  const about = (X, x, y, s, r, fn) => { X.save(); X.translate(x, y); if (r) X.rotate(r); X.scale(s, s); X.translate(-x, -y); fn(); X.restore(); };
  const settle = (t, at, f = 7, d = 13) => t < at ? 0 : Math.exp(-d * (t - at)) * Math.cos(f * 6.2832 * (t - at));   // 1 at the hit, rings down to 0
  const rnd = (i, s = 1) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

  /* ---------- the hexagon of light ---------- */
  const HEX = (() => { const c = [], pts = [], R = 0.17; for (let i = 0; i < 6; i++) c.push([Math.cos(i * Math.PI / 3 - Math.PI / 2), Math.sin(i * Math.PI / 3 - Math.PI / 2)]); const at = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
    for (let i = 0; i < 6; i++) { const q = c[i], b = at(q, c[(i + 1) % 6], R), a = at(q, c[(i + 5) % 6], R), n = 10; for (let j = i ? 0 : n / 2; j <= n; j++) { const k = j / n; pts.push(at(at(a, q, k), at(q, b, k), k)); } const e = at(c[(i + 1) % 6], q, R); for (let j = 1; j < 24; j++) pts.push(at(b, e, j / 24)); }
    { const q = c[0], a = at(q, c[5], R), b = at(q, c[1], R); for (let j = 0; j <= 5; j++) { const k = j / 10; pts.push(at(at(a, q, k), at(q, b, k), k)); } }
    let s = 0; return pts.map((p, i) => { if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return [p[0], p[1], s]; }); })();
  const ROUND = HEX[HEX.length - 1][2];
  const pointAt = d => { let i = 1; while (i < HEX.length - 1 && HEX[i][2] < d) i++; const a = HEX[i - 1], b = HEX[i], k = clamp((d - a[2]) / (b[2] - a[2] || 1)); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; };
  F.drawHex = (X, W, H, p, cx, cy, r, alpha = 1, thick = r / 515) => {
    p = clamp(p); if (p <= 0 || alpha <= 0.002) return; const end = p * ROUND, tip = pointAt(end), hot = 1 - smooth(ramp(p, 0.95, 1)), closed = p > 0.9995, th = Math.max(0.35, thick);
    X.save(); X.globalCompositeOperation = 'lighter'; X.lineJoin = 'round'; X.lineCap = closed ? 'butt' : 'round'; X.translate(cx, cy);
    X.beginPath(); for (let i = 0; i < HEX.length && HEX[i][2] < end; i++) i ? X.lineTo(HEX[i][0] * r, HEX[i][1] * r) : X.moveTo(HEX[0][0] * r, HEX[0][1] * r); if (closed) X.closePath(); else X.lineTo(tip[0] * r, tip[1] * r);
    /* light spilling off the line: many wide faint strokes add up to a smooth falloff */
    for (let i = 0; i < 18; i++) { const k = i / 17; X.lineWidth = (7 + 190 * Math.pow(k, 2.1)) * th; X.globalAlpha = alpha * base * 0.085 * Math.pow(1 - k * 0.93, 1.5); X.strokeStyle = i < 5 ? '#ffd84a' : '#ffc21a'; X.stroke(); }
    X.globalCompositeOperation = base < 1 ? 'lighter' : 'source-over'; X.globalAlpha = alpha * base; X.lineWidth = 6.5 * th; X.strokeStyle = '#ffd634'; X.stroke(); X.globalAlpha = alpha * base * (base < 1 ? 0.3 : 0.75); X.lineWidth = 2.4 * th; X.strokeStyle = '#fff1b0'; X.stroke();
    /* the stretch just drawn is still white hot */
    if (hot > 0.01) {
      X.lineCap = 'round'; const tail = 0.5; for (let i = 0; i < 26; i++) { const a = end - tail * (1 - i / 26), b = end - tail * (1 - (i + 1) / 26); if (b <= 0) continue; const k = Math.pow((i + 1) / 26, 2.4) * hot, A = pointAt(Math.max(0, a)), B = pointAt(b); X.globalAlpha = alpha * base * k * 0.8; X.lineWidth = (3 + 6 * k) * th; X.strokeStyle = '#fff8dc'; X.beginPath(); X.moveTo(A[0] * r, A[1] * r); X.lineTo(B[0] * r, B[1] * r); X.stroke(); }
      const x = tip[0] * r, y = tip[1] * r, R = 130 * th, g = X.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(255,252,235,1)'); g.addColorStop(0.055, 'rgba(255,246,205,.95)'); g.addColorStop(0.12, 'rgba(255,222,90,.42)'); g.addColorStop(0.32, 'rgba(255,200,40,.13)'); g.addColorStop(0.62, 'rgba(255,190,30,.035)'); g.addColorStop(1, 'rgba(255,190,30,0)'); X.globalCompositeOperation = 'lighter'; X.globalAlpha = alpha * base * hot; X.fillStyle = g; X.fillRect(x - R, y - R, R * 2, R * 2);
    }
    X.restore();
  };

  /* ---------- the cards ---------- */
  const LAB = { at: [16.25, 16.75, 17.25, 17.5], out: [17.63, 17.63, 17.63, 17.88], layer: [0, 2, 4, 5] };
  /* names hang from the outer edges in short lines, clear of the part. up: the words sit on their line, otherwise they hang under it */
  const label = (X, t, i, side, words, up, dy, move, W, H, k0) => {
    const C = Object.assign({}, LAB, F.labelCues || {}), at = C.at[i], off = C.out[i], t0 = Math.max(16, at - 0.1); if (t < t0 || t > off + 0.1) return; const P = F.labelPoints, l = C.layer[i], q = P && P[l] && isFinite(P[l].x) && isFinite(P[l].y) ? P[l] : { x: 0.5, y: 0.2 + l * 0.095 };
    const S = 56, lh = 58, tr = -0.022, w = Math.max(...words.map(s => set(s, 600, tr).width * S)), x = (q.x * W - k0.x) / k0.s, y = (q.y * H - k0.y) / k0.s, end = side ? R0 : L0, near = side ? end - w : end + w, Y = clamp(y + dy, up ? 250 + words.length * lh : 250, up ? 1490 : 1470 - words.length * lh), go = out(ramp(t, t0, Math.max(at, t0 + 0.05)), 2), a = 1 - ramp(t, off, off + 0.1);
    X.save(); X.globalAlpha = a * base; X.strokeStyle = X.fillStyle = rgb(BONE); X.lineWidth = 2.5; X.lineCap = X.lineJoin = 'round';
    /* the hairline starts on the part and runs out to its name */
    X.beginPath(); X.arc(x, y, 7 * out(ramp(t, t0, t0 + 0.05), 2), 0, 7); X.fill(); const sg = side ? 1 : -1, jn = side ? clamp(x + Math.abs(Y - y) * 0.7, near, end) : clamp(x - Math.abs(Y - y) * 0.7, end, near), d1 = Math.hypot(jn - x, Y - y) || 1, d2 = Math.max(Math.abs(end - jn), Math.abs(near - jn)), d = (d1 + d2) * go, k1 = Math.min(1, d / d1), e = Math.max(0, d - d1); X.beginPath(); X.moveTo(x, y); X.lineTo(lerp(x, jn, k1), lerp(y, Y, k1)); X.stroke(); if (e) { X.beginPath(); X.moveTo(jn - sg * Math.min(e, Math.abs(near - jn)), Y); X.lineTo(jn + sg * Math.min(e, Math.abs(end - jn)), Y); X.stroke(); } X.restore();
    words.forEach((s, j) => say(X, s, end, up ? Y - 18 - (words.length - 1 - j) * lh : Y + 54 + j * lh, S, { w: 600, tr, al: side, a: a * ramp(t, at - 0.034, at), move: move && ((m, g, L) => move(m, g, L, j)) }));
  };
  const CARDS = {
    /* the lamp hits the words and they are simply there; then still, and gone before the cane lands */
    fall: { from: 0, to: 2.92, draw(X, t) {
      const y = -8 * ramp(t, 0, 2.9) + 16 * F.in(ramp(t, 2.45, 2.9), 2), off = 1 - smooth(ramp(t, 2.5, 2.88)), S = fit('people over 65', 900), on = (a, d) => ramp(t, a, a + d) * off, hot = a => mix(BONE, [255, 255, 250], Math.exp(-Math.max(0, t - a) * 9)), z = 0.988 + 0.012 * ramp(t, 0, 2.9);
      about(X, 540, 760, z, 0, () => { say(X, '1 in 4', L0, 640 + y, fit('1 in 4', 896), { a: on(0, 0.066), c: hot(0.06) }); say(X, 'people over 65', L0, 806 + y, S, { a: on(0.66, 0.08), c: hot(0.7) }); say(X, 'fall every year.', L0, 930 + y, S, { a: on(1.36, 0.08), c: hot(1.4) }); say(X, 'CDC', L0 + 2, 1010 + y, 38, { w: 600, tr: 0.01, a: on(1.4, 0.2) * 0.8 }); }); } },
    /* the first word is leaning; the second comes up under it and sets it straight */
    helps: { from: 4.1, to: 5.92, fast: [[4.4, 4.75]], draw(X, t) {
      const S = fit('Exercise', 900), up = ramp(t, 4.42, 4.6), k = up < 1 ? 0 : 1, lift = t < 4.6 ? 0 : 1 - settle(t, 4.6, 3.2, 9), a = 1 - smooth(ramp(t, 5.68, 5.9)), lean = -0.03 * (1 - lift);
      X.save(); X.translate(990, 640); X.rotate(lean); X.translate(-990, -640); say(X, 'Exercise', L0, 640 - 6 * settle(t, 4.6, 3.2, 12), S, { a: a * smooth(ramp(t, 4.12, 4.3)) }); X.restore();
      say(X, 'helps.', L0, 640 + S * 0.93 + (k ? 0 : 210 * (1 - F.in(up, 1.4))) + 6 * (k ? 1 - settle(t, 4.6, 3.2, 9) : 0) - 6, S, { a: a * smooth(ramp(t, 4.42, 4.52)) }); } },
    /* arrives with no effort at all, then the power goes */
    boring: { from: 5.98, to: 7.62, draw(X, t) {
      const S = fit('boring.', 900), die = smooth(ramp(t, 7.12, 7.58)), a = ramp(t, 5.98, 6.04), grey = mix(BONE, [120, 122, 132], smooth(ramp(t, 6.8, 7.35)));
      say(X, 'But it\u2019s', L0, 610 + 26 * F.in(ramp(t, 6.95, 7.6), 2), S, { a: a * (1 - smooth(ramp(t, 6.9, 7.45))), c: mix(BONE, grey, 0.8) });
      say(X, 'boring.', L0, 610 + S * 0.93, S, { a: a * (1 - die), c: grey, move: (m, g) => { const r = rnd(g.i + 1), d = 6.8 + 0.2 * rnd(g.i + 1, 2), k = F.in(ramp(t, d, d + 0.78), 1.9), hang = Math.sin(Math.PI * g.u); m.y = S * k * (0.16 + 0.5 * hang + 0.16 * r); m.r = k * ((g.u - 0.5) * -0.75 + (r - 0.5) * 0.34); m.sy = 1 - 0.1 * k; m.px = g.u < 0.5 ? 0.15 : 0.85; } }); } },
    /* the light runs a third of the way round on each pluck, tightens, locks, and holds dead still until the real tile takes its place */
    ring: { from: 8, to: 9.8, draw(X, t, W, H) {
      const h = F.hexNow(t), k = ramp(t, 9.05, 9.45), run = a => out(ramp(t, a, a + 0.34), 3) / 3, go = 1 - smooth(ramp(t, 9.76, 9.8)), f = t < 9.38 ? 0 : t < 9.52 ? F.in(ramp(t, 9.38, 9.52), 2) : 1 - smooth(ramp(t, 9.52, 9.76));
      F.drawHex(X, W, H, run(8) + run(8.5) + run(9), h.x, h.y, h.r, go * (0.88 + 0.12 * k), lerp(1, 1.25, k));
      /* the words go up in light here */
      if (f > 0.003) { const R = 330, g = X.createRadialGradient(h.x, h.y, 0, h.x, h.y, R); g.addColorStop(0, 'rgba(255,248,220,.95)'); g.addColorStop(0.07, 'rgba(255,238,170,.62)'); g.addColorStop(0.2, 'rgba(255,214,80,.26)'); g.addColorStop(0.45, 'rgba(255,200,40,.08)'); g.addColorStop(0.75, 'rgba(255,195,30,.018)'); g.addColorStop(1, 'rgba(255,190,30,0)'); X.globalCompositeOperation = 'lighter'; X.globalAlpha = f; X.fillStyle = g; X.fillRect(h.x - R, h.y - R, R * 2, R * 2); } } },
    /* three plucks: each line is a plucked string; then the lines are drawn into the middle one after another */
    game: { from: 7.98, to: 9.56, fast: [[7.98, 8.2], [8.5, 8.7], [9, 9.56]], draw(X, t) {
      const h = F.hexNow(t), z = h.r / 515, S = 154, a = b => ramp(t, b - 0.02, b + 0.02), W0 = [255, 246, 205];
      const line = (s, y, size, at, amp, g0, g1, col) => {
        const L = set(s), e = t < at ? 0 : Math.exp(-7.5 * (t - at)) * Math.sin(6.2832 * 6.5 * (t - at) + 1.25), w = L.width * size;
        say(X, s, 540, y, size, { al: 0.5, a: a(at), move: (m, g) => { const k = F.in(ramp(t, g0 + 0.05 * Math.abs(g.u - 0.5), g1), 2.3), gx = (g.u - 0.5) * w, gy = y - size * 0.3 - 900; m.y = -amp * e * Math.sin(Math.PI * (0.12 + 0.76 * g.u)) - gy * k; m.x = -gx * k; m.r = -amp * e * 0.0016 * Math.cos(Math.PI * g.u) + (g.u - 0.5) * 1.6 * k; m.py = -0.3; m.sx = m.sy = 1 - 0.86 * k; m.c = mix(col, W0, smooth(k * 1.6)); m.a = 1 - F.in(ramp(k, 0.45, 1), 1.5); } });
      };
      X.save(); X.translate(h.x, h.y); X.scale(z, z); X.translate(-540, -900); line('What if it', 756, S, 8, 30, 9.16, 9.42, BONE); line('was a', 902, S, 8.5, 30, 9.21, 9.46, BONE); line('game?', 1112, 240, 9, 40, 9.29, 9.54, YEL); X.restore(); } },
    /* the word is there, unlit, until the press */
    hit: { from: 13.98, to: 15.6, fast: [[13.98, 14.14]], draw(X, t) {
      const on = F.lightCue || 14.5, S = fit('Hit the', 900), B = fit('light.', 900), a = 1 - smooth(ramp(t, 15.4, 15.58)), k = settle(t, 14, 6, 16), lit = ramp(t, on - 0.017, on), kick = settle(t, on, 6, 15), flash = lit * Math.exp(-Math.max(0, t - on) * 7), dark = ramp(t, 15.36, 15.42);
      about(X, 540, 640, 1 + 0.07 * k, 0, () => say(X, 'Hit the', L0, 520 + 14 * k, S, { a: a * ramp(t, 13.98, 14) }));
      about(X, 540, 720, 1 - 0.028 * kick, 0, () => say(X, 'light.', L0, 520 + B * 0.815, B, { a: a * ramp(t, 13.98, 14) * lerp(0.2, 1, lit * (1 - dark * 0.7)), c: mix(mix(BONE, YEL, lit), [255, 250, 226], flash) })); } },
    /* small and exact */
    parts: { from: 16.1, to: 18, fast: [[17.38, 17.54]], draw(X, t, W, H, k) {
      const C = (F.labelCues && F.labelCues.at) || LAB.at;
      label(X, t, 0, 0, ['Glass top'], 0, 30, (m, g) => { m.a = ramp(t, C[0] - 0.03 + g.u * 0.08, C[0] + g.u * 0.08); }, W, H, k);                          // wiped on, left to right
      label(X, t, 1, 1, ['Feels', 'how hard,', 'how fast'], 1, -62, (m) => { m.y = 9 * settle(t, C[1], 5, 14); }, W, H, k);                                  // gives a little when touched
      label(X, t, 2, 0, ['Battery'], 1, -10, (m, g) => { m.a = lerp(0.25, 1, ramp(t, C[2] + g.u * 0.13 - 0.03, C[2] + g.u * 0.13)); }, W, H, k);              // charges up
      label(X, t, 3, 1, ['Magnets', 'snap them', 'together'], 1, -84, (m, g, L, j) => { const v = t < C[3] ? 1 - ramp(t, C[3] - 0.1, C[3]) : 0; m.x = (g.u - 0.5) * (v * 90 - 5 * settle(t, C[3], 9, 20)); m.y = (j - 1) * 30 * v; }, W, H, k); } },  // the letters jump together
    /* thrown in, then the band takes up the slack. two lines, high in the frame, clear of the bead */
    fast: { from: 18.1, to: 20.45, fast: [[18.1, 18.4], [18.86, 19.2]], draw(X, t) {
      const S = fit('and it pulls harder.', 900), S1 = S, a = 1 - smooth(ramp(t, 20.26, 20.43)), y0 = 240 + S1 * 0.72, y1 = y0 + S * 0.98, hold = smooth(ramp(t, 19.1, 20.2)), wob = (at, f, d) => Math.sin(f * (t - at)) * Math.exp(-d * (t - at)), slack = t < 19 ? 1 - F.in(ramp(t, 18.87, 19), 1.7) : -0.12 * wob(19, 44, 12);
      say(X, 'Press fast,', L0, y0, S1, { a, move: (m, g) => { const at = 18.22 + (1 - g.u) * 0.03, v = 1 - ramp(t, at - 0.11, at); m.x = v > 0 ? -1080 * v : 24 * wob(at, 38, 15); m.k = v > 0 ? -0.22 : 0.12 * wob(at, 38, 15); m.a = v >= 1 ? 0 : 1; } });
      say(X, 'and it pulls harder.', L0, y1, S, { a: a * ramp(t, 18.88, 18.96), move: (m, g, L) => { const h = clamp((g.i - (L.g.length - 8)) / 7); m.x = slack * 85 * g.u - 16 * hold * h; if (h > 0) { m.x += Math.sin(t * 190 + g.i) * 0.8 * hold; m.sx = 1 - 0.03 * hold; } } }); } },
    /* the same place, let go: spacing loosens, nothing hits */
    slow: { from: 20.92, to: 21.92, draw(X, t) {
      const S = fit('and it pulls harder.', 900), S1 = S, k = out(ramp(t, 20.94, 21.9), 2.4), a = smooth(ramp(t, 20.93, 21.05)) * (1 - smooth(ramp(t, 21.76, 21.9))), y0 = 240 + S1 * 0.72, y1 = y0 + S * 0.98, mv = (m, g) => { m.x = 38 * k * g.u; };
      say(X, 'Slow down,', L0, y0 + 8 * k, S1, { a, move: mv }); say(X, 'and it eases off.', L0, y1 + 15 * k, S, { a, move: mv }); } },
    /* climbs into place a letter at a time, like steps */
    up: { from: 21.98, to: 23.7, fast: [[21.98, 22.3], [22.46, 22.8]], draw(X, t) {
      const S = fit('and it pulls harder.', 900), y0 = 240 + S * 0.72, a = 1 - smooth(ramp(t, 23.5, 23.68)), climb = at => (m, g) => { const b = at - 0.02 + g.u * 0.14, k = ramp(t, b - 0.1, b); m.y = k < 1 ? 74 * (1 - out(k, 1.5)) : -9 * Math.sin(30 * (t - b)) * Math.exp(-13 * (t - b)); m.a = clamp(k * 2.2); };
      say(X, 'Levels go up', L0, y0, S, { a, move: climb(22.1) }); say(X, 'as you do.', L0, y0 + S * 1.06, S, { a, move: climb(22.6) }); } },
    /* instruments: how quick each press was, and how hard the band is pulling */
    react1: react(14, 0.6), react2: react(15, 0.4),
    level1: level(18.9, 20.45, [[19, 3, 5], [20, 5, 8]], 0.2), level2: level(20.94, 21.85, [[21, 8, 4]], 0.5),
    floor: beat('Floor', 24), wall: beat('Wall', 24.5), table: beat('Table', 25), knee: beat('Knee', 25.5), elbow: beat('Elbow', 26),
    /* rides the camera back from the lens and locks together the way the tiles do */
    end: later(2, { from: 24.56, to: 27.92, fast: [[24.56, 24.92]], draw(X, t) {
      const S = fit('Trainer', 900), B = fit('Hex', 900), a = 1 - smooth(ramp(t, 27.4, 27.88)), fly = Math.pow(1 - ramp(t, 24.56, 24.75), 1.6), ring = t < 24.75 ? 0 : Math.sin(6.2832 * 6 * (t - 24.75)) * Math.exp(-17 * (t - 24.75)), near = smooth(ramp(t, 24.56, 24.67)), snap = (n, dy) => (m, g) => { m.x = (g.u - 0.5) * (260 * fly - 42 * ring); m.y = dy * (3 * fly - ring); };
      const z = 0.986 + 0.014 * ramp(t, 24.5, 27.9), y = 244 + B * 0.668; about(X, 540, 860, z * (1 + 1.5 * fly), 0, () => {
        say(X, 'Hex', L0, y, B, { a: a * near, move: snap(3, -22) }); say(X, 'Trainer', L0, y + S * 0.86, S, { a: a * near, move: snap(7, 22) });
        const k = out(ramp(t, 25.3, 25.62), 3), T1 = fit('Strength and balance,', 900, 600, -0.028), yy = y + S * 0.86 + 150; say(X, 'Strength and balance,', L0, yy + 14 * (1 - k), T1, { w: 600, tr: -0.028, a: a * smooth(ramp(t, 25.3, 25.48)) }); say(X, 'as a game.', L0, yy + T1 * 1.02 + 14 * (1 - k), T1, { w: 600, tr: -0.028, a: a * smooth(ramp(t, 25.4, 25.58)) });
        say(X, 'Concept design by our UIC SHARP team', L0 + 1, yy + T1 * 1.02 + 104, 44, { w: 400, tr: -0.012, a: a * smooth(ramp(t, 26.42, 26.7)) * 0.86 }); }); } }),
  };
  /* five words, one place, one size: only the word changes. A single frame of punch on the cut */
  function beat(word, at) { return { from: at - 0.001, to: at + 0.499, draw(X, t) { const S = Math.min(...['Floor', 'Wall', 'Table', 'Knee', 'Elbow'].map(w => fit(w, 850))), k = t < at + 0.032 ? 1.06 : 1; about(X, 540, 1488 - S * 0.33, k, 0, () => say(X, word, 540, 1488, S, { al: 0.5 })); } }; }
  function later(d, c) { const draw = c.draw; return Object.assign(c, { from: c.from + d, to: c.to + d, fast: (c.fast || []).map(f => [f[0] + d, f[1] + d]), draw: (X, t, ...r) => draw.call(c, X, t - d, ...r) }); }
  /* figures that all take the same width, so a running number does not jitter */
  function digits(X, s, x, y, size, a, al = 0, w = 600) {
    const D = Math.max(...'0123456789'.split('').map(c => M(c, w).w)) * 0.97, cell = c => c === ' ' ? 0.14 : c >= '0' && c <= '9' ? D : M(c, w).w, W = [...s].reduce((n, c) => n + cell(c), 0) * size; x -= al * W; X.font = `${w} ${size}px ${FACE}`; X.textAlign = 'left'; X.textBaseline = 'alphabetic'; X.textRendering = 'geometricPrecision'; X.fillStyle = rgb(BONE); X.globalAlpha = clamp(a * base); for (const c of s) { if (c !== ' ') X.fillText(c, x + (cell(c) - M(c, w).w) / 2 * size, y); x += cell(c) * size; } return W;
  }
  /* a press: a ring snaps out from the point of contact and the time counts up beside it */
  function react(at, val) { return { from: at, to: at + 0.76, draw(X, t, W, H, k0) {
    const P = F.readPoint, q = P && isFinite(P.x) && isFinite(P.y) ? P : { x: 0.72, y: 0.62 }, x = clamp((q.x * W - k0.x) / k0.s, 60, 1020), y = clamp((q.y * H - k0.y) / k0.s, 300, 1500), d = t - at, a = 1 - ramp(d, 0.66, 0.75), R = 24 + 96 * out(ramp(d, 0, 0.2), 3), n = val * out(ramp(d, 0, 0.15), 1.4);
    const word = 'to react', w = Math.max(set(word, 600, -0.01).width * 34, 200), side = x + 120 + 34 + w < R0 ? 1 : -1, x0 = x + side * R, x1 = x + side * 154, Y = clamp(y, 1040, 1420);
    X.strokeStyle = rgb(BONE); X.lineCap = 'round'; X.lineWidth = 3; X.globalAlpha = a * base * lerp(1, 0.55, ramp(d, 0.1, 0.4)); X.beginPath(); X.arc(x, y, R, 0, 7); X.stroke(); { const k = ramp(d, 0.02, 0.32); if (k < 1) { X.lineWidth = 2; X.globalAlpha = a * base * 0.6 * (1 - k); X.beginPath(); X.arc(x, y, 24 + 190 * out(k, 2.4), 0, 7); X.stroke(); } }
    const g = out(ramp(d, 0.03, 0.15), 2), sl = Math.atan2(Y - y, x1 - x), sx = x + Math.cos(sl) * R, sy = y + Math.sin(sl) * R; X.lineWidth = 2.5; X.globalAlpha = a * base; X.beginPath(); X.moveTo(sx, sy); X.lineTo(lerp(sx, x1, g), lerp(sy, Y, g)); X.stroke(); X.beginPath(); X.moveTo(x1, Y - 62 * g); X.lineTo(x1, Y + 62 * g); X.stroke();
    const tx = x1 + side * 20, al = side > 0 ? 0 : 1, b = a * ramp(d, 0, 0.04); digits(X, n.toFixed(1) + ' s', tx, Y + 8, 84, b, al); say(X, word, tx, Y + 56, 34, { w: 600, tr: -0.01, al, a: b * ramp(d, 0.05, 0.12) }); } }; }
  /* a counter wheel: the figures roll past, one above the other */
  function level(from, to, turns, dur) { return { from, to: to + 0.001, fast: turns.map(q => [q[0] - 0.02, q[0] + dur + 0.05]), draw(X, t) {
    let v = turns[0][1]; for (const [at, a, b] of turns) if (t >= at) { const k = ramp(t, at, at + dur); v = lerp(a, b, dur > 0.3 ? inout(k, 1.8) : out(k, 2.2)) + (dur > 0.3 ? 0 : 0.09 * Math.sin(26 * Math.max(0, t - at - dur)) * Math.exp(-12 * Math.max(0, t - at - dur))); }
    const S = 230, y = 1430, a = smooth(ramp(t, from, from + 0.08)) * (1 - smooth(ramp(t, to - 0.14, to - 0.01))), w = Math.max(...'0123456789'.split('').map(c => M(c, 800).w)) * S;
    X.save(); X.beginPath(); X.rect(L0 - 20, y - S * 0.8, w + 40, S * 0.86); X.clip(); for (let n = 0; n <= 10; n++) { const d = n - v, o = 1 - smooth(Math.abs(d) * 1.15); if (o <= 0.003) continue; const c = String(n), sq = Math.cos(clamp(Math.abs(d)) * 1.1); X.save(); X.translate(L0 + w / 2 - 8, y - S * 0.33 + d * S * 0.62); X.scale(1, sq); X.font = `800 ${S}px ${FACE}`; X.textAlign = 'center'; X.textBaseline = 'alphabetic'; X.fillStyle = rgb(BONE); X.globalAlpha = a * o * base; X.fillText(c, 0, S * 0.33); X.restore(); } X.restore();
    say(X, 'band level', L0, y + 54, 38, { w: 600, tr: -0.01, a }); } }; }
  /* where the drawn hexagon is, for the cut to the real tile: centre and centre-to-corner, in 1080 x 1920 pixels. Still from 9.45 on */
  F.hexNow = t => { const k = F.in(ramp(t, 9.05, 9.45), 1.7), q = k < 1 ? k * k * 3 : 0; return { x: 540 + Math.sin(t * 131) * q, y: 900 + Math.sin(t * 173 + 1) * q, r: lerp(515, 400, k) }; };
  F.typeCards = CARDS;
  let layer = null; const k0 = { s: 1, x: 0, y: 0 };
  F.drawType = (X, W, H, t) => {
    let any = false; for (const n in CARDS) if (t >= CARDS[n].from && t < CARDS[n].to) any = true; if (!any) return;
    /* 1080 wide in portrait; if the frame is squarer or wide, the block of words is centred and shrunk to fit the height */
    k0.s = Math.min(W / 1080, H / 1400); k0.x = (W - 1080 * k0.s) / 2; k0.y = H / W > 1.6 ? 0 : H / 2 - 865 * k0.s;
    const show = (c, n, C, tt) => { const d = F.typeShift && F.typeShift[n] || [0, 0]; c.setTransform(k0.s, 0, 0, k0.s, k0.x + d[0] * k0.s, k0.y + d[1] * k0.s); C.draw(c, tt, W, H, k0); };
    for (const n in CARDS) {
      const C = CARDS[n]; if (t < C.from || t >= C.to) continue; X.save(); base = 1;
      if (!(C.fast && C.fast.some(f => t + 1 / 60 > f[0] && t < f[1]))) show(X, n, C, t);
      else { /* many faint copies across the time the shutter is open, added up on their own sheet */
        if (!layer) layer = document.createElement('canvas'); if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; } const c = layer.getContext('2d', { colorType: 'float16' }); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.save(); c.globalCompositeOperation = 'lighter'; const N = 16; base = 1 / N; for (let i = 0; i < N; i++) { const tt = t + i / N / 60; if (tt >= C.from && tt < C.to) show(c, n, C, tt); } base = 1; c.restore(); X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1; X.drawImage(layer, 0, 0);
      }
      X.restore();
    }
  };

  /* ---------- plaster letters that stand in the room ---------- */
  const EM = 1000, STEP = 0.003, SOFT = 0.0085, EDGE = 0.008;
  /* follow the edge of a letter drawn big, then round its corners the way cast plaster is round */
  const trace = ch => {
    const pad = 60, w = Math.ceil(M(ch, 800).w * EM) + pad * 2, h = 1300, by = 960, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.font = `800 ${EM}px ${FACE}`; x.fillText(ch, pad, by); const d = x.getImageData(0, 0, w, h).data, A = (i, j) => d[(j * w + i) * 4 + 3], next = new Map(), P = new Map(), e = (i, j, v) => 2 * (j * w + i) + v;
    const cut = (i, j, v) => { const k = e(i, j, v); if (!P.has(k)) { const a = A(i, j), b = v ? A(i, j + 1) : A(i + 1, j), f = (127.5 - a) / (b - a); P.set(k, [(i + (v ? 0 : f) + 0.5 - pad) / EM, (by - (j + (v ? f : 0) + 0.5)) / EM]); } return k; };
    const CASE = { 8: 'LT', 4: 'TR', 2: 'RB', 1: 'BL', 12: 'LR', 6: 'TB', 3: 'RL', 9: 'BT', 7: 'TL', 11: 'RT', 13: 'BR', 14: 'LB', 10: 'LTRB', 5: 'TRBL' };
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const n = (A(i, j) > 127 ? 8 : 0) + (A(i + 1, j) > 127 ? 4 : 0) + (A(i + 1, j + 1) > 127 ? 2 : 0) + (A(i, j + 1) > 127 ? 1 : 0), s = CASE[n]; if (!s) continue; const E = q => q === 'T' ? cut(i, j, 0) : q === 'B' ? cut(i, j + 1, 0) : q === 'L' ? cut(i, j, 1) : cut(i + 1, j, 1); for (let q = 0; q < s.length; q += 2) next.set(E(s[q]), E(s[q + 1])); }
    const loops = []; while (next.size) { let k = next.keys().next().value; const l = []; while (next.has(k)) { l.push(P.get(k)); const n = next.get(k); next.delete(k); k = n; } if (l.length > 40) loops.push(l); }
    return loops.map(l => {
      const s = [0]; for (let i = 1; i <= l.length; i++) { const a = l[i - 1], b = l[i % l.length]; s.push(s[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); } const len = s[l.length], n = Math.round(len / STEP), r = []; for (let i = 0, j = 0; i < n; i++) { const q = i / n * len; while (s[j + 1] < q) j++; const a = l[j], b = l[(j + 1) % l.length], f = (q - s[j]) / (s[j + 1] - s[j] || 1); r.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]); }
      const sg = SOFT / STEP, K = Math.ceil(sg * 3), ker = []; let sum = 0; for (let i = -K; i <= K; i++) { const v = Math.exp(-i * i / (2 * sg * sg)); ker.push(v); sum += v; }
      const p = r.map((_, i) => { let a = 0, b = 0; for (let q = -K; q <= K; q++) { const z = r[(i + q + n) % n], v = ker[q + K]; a += z[0] * v; b += z[1] * v; } return [a / sum, b / sum]; });
      let area = 0; p.forEach((a, i) => { const b = p[(i + 1) % n], z = p[(i + n - 1) % n], dx = b[0] - z[0], dy = b[1] - z[1], q = Math.hypot(dx, dy) || 1; a[2] = dy / q; a[3] = -dx / q; area += a[0] * b[1] - b[0] * a[1]; }); p.area = area; return p;
    });
  };
  const solids = new Map(), inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
  /* drop points that sit on a straight run, so the flat faces fill cleanly */
  const thin = l => { let s = 0, best = 1e9; l.forEach((p, i) => { if (p.x + p.y < best) { best = p.x + p.y; s = i; } }); l = [...l.slice(s), ...l.slice(0, s)]; const keep = [0], off = (p, a, b) => Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1); let a = 0; for (let j = 2; j < l.length; j++) { let bad = false; for (let i = a + 1; i < j && !bad; i++) bad = off(l[i], l[a], l[j]) > 3e-5; if (bad) { a = j - 1; keep.push(a); } } keep.push(l.length - 1); return keep.map(i => l[i]); };
  const solid = (ch, S, D) => {
    const key = ch + S + '|' + D; if (solids.has(key)) return solids.get(key); const loops = trace(ch), pos = [], nor = [], uv = [], idx = [], z2 = D / 2, B = EDGE, SEG = 6, put = (x, y, z, nx, ny, nz, u, v) => { pos.push(x * S, y * S, z * S); nor.push(nx, ny, nz); uv.push(u / 0.55, v / 0.55); return pos.length / 3 - 1; };
    const rows = []; for (let i = 0; i <= SEG; i++) { const a = (1 - i / SEG) * Math.PI / 2; rows.push([B * (1 - Math.cos(a)), z2 - B * (1 - Math.sin(a)), Math.cos(a), Math.sin(a)]); } for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI / 2; rows.push([B * (1 - Math.cos(a)), -z2 + B * (1 - Math.sin(a)), Math.cos(a), -Math.sin(a)]); }
    for (const l of loops) { const n = l.length, st = pos.length / 3; for (const [o, z, c, s] of rows) for (let i = 0; i <= n; i++) { const p = l[i % n]; put(p[0] - p[2] * o, p[1] - p[3] * o, z, p[2] * c, p[3] * c, s, i * STEP, z + 0.31); } for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = st + r * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
    for (const o of loops.filter(l => l.area > 0)) { const hs = loops.filter(l => l.area < 0 && inside(l[0], o)), V = l => thin(l.map(p => new T.Vector2(p[0] - p[2] * (B - 2e-4), p[1] - p[3] * (B - 2e-4)))), all = [V(o), ...hs.map(V)], tri = T.ShapeUtils.triangulateShape(all[0], all.slice(1)), flat = all.flat(); for (const s of [1, -1]) { const st = pos.length / 3; flat.forEach(p => put(p.x, p.y, z2 * s, 0, 0, s, p.x, p.y)); tri.forEach(([a, b, c]) => s > 0 ? idx.push(st + a, st + b, st + c) : idx.push(st + a, st + c, st + b)); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); solids.set(key, g); return g;
  };
  let skin = null; const plaster = () => {
    if (skin) return skin; const wrap = (x, w, a, b, r, fn) => { for (const i of [-w, 0, w]) for (const j of [-w, 0, w]) if (a + i > -r && a + i < w + r && b + j > -r && b + j < w + r) fn(a + i, b + j); };
    const blobs = (x, w, R, n, r0, r1, lo, hi, al) => { for (let i = 0; i < n; i++) { const a = R() * w, b = R() * w, r = lerp(r0, r1, R() * R()), v = R() < 0.5 ? lo : hi, q = al * (0.4 + 0.6 * R()), sq = 0.45 + 0.55 * R(), an = R() * 3.14; wrap(x, w, a, b, r, (p, z) => { x.save(); x.translate(p, z); x.rotate(an); x.scale(1, sq); const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${v},${q})`); g.addColorStop(1, `rgba(${v},0)`); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2); x.restore(); }); } };
    const relief = F.paint(1024, 1024, (x, w) => { const R = F.rng(71); x.fillStyle = '#808080'; x.fillRect(0, 0, w, w); blobs(x, w, R, 260, 60, 260, '88,88,88', '168,168,168', 0.34); blobs(x, w, R, 1500, 10, 46, '92,92,92', '164,164,164', 0.42); x.lineCap = 'round'; for (let i = 0; i < 90; i++) { const a = R() * w, b = R() * w, r = 160 + R() * 420, s = R() * 6.3, l = 0.2 + R() * 0.5; x.strokeStyle = R() < 0.5 ? 'rgba(170,170,170,.10)' : 'rgba(90,90,90,.10)'; x.lineWidth = 1 + R() * 5; wrap(x, w, a, b, r, (p, q) => { x.beginPath(); x.arc(p, q, r, s, s + l); x.stroke(); }); } blobs(x, w, R, 9000, 1.2, 4, '92,92,92', '160,160,160', 0.3); for (let i = 0; i < 150; i++) { const a = R() * w, b = R() * w, r = 0.8 + 2.6 * R() * R(); wrap(x, w, a, b, 6, (p, q) => { x.fillStyle = 'rgba(0,0,0,.9)'; x.beginPath(); x.ellipse(p, q, r, r * (0.6 + 0.4 * R()), R() * 3, 0, 7); x.fill(); }); } }, { srgb: false, repeat: [1, 1] });
    const tone = F.paint(1024, 1024, (x, w) => { const R = F.rng(33); x.fillStyle = '#f4eee2'; x.fillRect(0, 0, w, w); blobs(x, w, R, 240, 50, 300, '222,212,194', '250,246,238', 0.22); blobs(x, w, R, 1800, 6, 30, '226,216,200', '250,246,238', 0.16); }, { repeat: [1, 1] });
    return skin = { relief, tone };
  };
  F.makeLetters = (text, height = 6) => {
    const { relief, tone } = plaster(), group = new T.Group(), S = height / 0.668, D = 0.2, L = set(text, 800, -0.012), U = { glowK: { value: 0 }, glowH: { value: height } };
    const mat = F.mat('#ffffff', 0.86, { map: tone, bumpMap: relief, bumpScale: 0.55, roughnessMap: null, sheen: 0.25, sheenRoughness: 0.9, sheenColor: new T.Color('#fff4e2') });
    /* glow: yellow light from the tiles at their feet. It falls on faces that look down at it and dies away with height */
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 vP0,vN0;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP0=position;vN0=normal;'); s.fragmentShader = 'varying vec3 vP0,vN0;uniform float glowK,glowH;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{vec3 n0=normalize(vN0);vec2 l=vec2(.03,.4)-vP0.yz/glowH;float d2=dot(l,l)+.012;float k=max(dot(n0.yz,l),0.)/(d2+.05)*.2*exp(-vP0.y/glowH*1.6)+.018/(d2+.1);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.64,.05)*k*glowK;}'); };
    const parts = L.g.map(g => { const o = F.mesh(solid(g.c, S, D), mat, (g.x - L.width / 2) * S, 0, 0); o.userData.lean = (rnd(g.i + 3) - 0.5) * 0.05; o.userData.turn = (rnd(g.i + 5) - 0.5) * 0.07; group.add(o); return o; });
    const n = parts.length, span = 0.56;
    const api = { group, width: L.width * S, depth: D * S, set({ rise = 1, glow = 0 } = {}) { U.glowK.value = glow; for (let i = 0; i < n; i++) { const o = parts[i], a = n > 1 ? (1 - span) * i / (n - 1) : 0, x = ramp(rise, a, a + span), e = x < 1 ? inout(x, 2.3) : 1, up = e + 0.012 * Math.sin(Math.PI * ramp(x, 0.72, 1)); o.visible = x > 0; o.position.y = -height * 1.06 * (1 - up); o.rotation.z = o.userData.lean * (1 - e); o.rotation.y = o.userData.turn * (1 - e); } } }; api.set({ rise: 0, glow: 0 }); return api;
  };

  /* ---------- to look at them alone ---------- */
  F.demos.type = { build() { return new T.Group(); }, cam: () => ({ at: [0, 0, 10], look: [0, 0, 0], fov: 30 }), look: () => ({ bg: '#0d1424', typeGlow: 0 }), draw: (X, W, H, t) => F.drawType(X, W, H, t) };
  F.demos.letters = { build() { const g = new T.Group(), wood = F.mat('#2a1c14', 0.42); g.add(F.mesh(new T.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), wood)); this.l = F.makeLetters('HEX', 6); g.add(this.l.group); this.t = F.mat('#ffd21f', 0.25, { clearcoat: 1 }); this.t.emissive.set('#ffc414'); for (let i = -1; i < 2; i++) g.add(F.mesh(F.slab(F.hexShape(1.7), 0.34, 0.07), i ? F.mat('#10131f', 0.25, { clearcoat: 1 }) : this.t, i * 3.12, 0, 4.2)); return g; },
    set(t) { const k = ramp(t, 1.4, 1.7); this.l.set({ rise: ramp(t, 0, 1.5), glow: k }); this.t.emissiveIntensity = 0.05 + 2.4 * k; }, cam: t => ({ at: [-7 + t * 1.2, 2.1, 19], look: [0, 3.1, 0], fov: 40, aperture: 0.12, focus: [0, 3, 1] }), look: () => ({ env: 'night', box: [0, 2, 0, 11] }) };
}
