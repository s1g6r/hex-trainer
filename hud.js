/* Live graphics: light that seems to be projected into the room, plus the few instruments that explain it.
   Film.drawHudUnder sits behind the words, Film.drawHud in front. Designed at 1080 x 1920, film seconds, a pure function of t.
   Shapes are placed in the room's own units and seen through the film's camera, so they lie on the rug, climb the wall and go behind the leg. */
{
  const F = window.Film, T = THREE, { clamp, lerp, ramp, smooth, out, inout } = F, IN = F.in;
  const FACE = '"Atkinson Hyperlegible Next"', BONE = '#f3ede0', YEL = '#ffd21f', PULL = '#ff5a35', PI = Math.PI;
  const KEYS = [[0, 0], [1, -1], [-1, 1], [1, 0], [-1, 0], [0, 1], [0, -1]], HOME = KEYS.map(([q, r]) => [3.12 * (q + r / 2), 3.12 * 0.866 * r]);
  const RUG = 0.135, TOP = 0.48, BLUR = 1 / 60;                                     // heights: the rug, the glass of a tile
  const rnd = (i, s = 1) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
  const pop = (d, f = 3.4, k = 11) => d <= 0 ? 0 : F.spring(d, f, k);
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

  /* ---------- seeing through the film's camera ---------- */
  const lens = new T.PerspectiveCamera(), mvp = new T.Matrix4(), q4 = new T.Vector4(), tmp = new T.Vector3();
  let H1 = 1920;                                                                    // picture height in 1080-wide units
  const aim = tt => { try { const s = F.shotAt(tt), c = s.cam(tt); lens.fov = c.fov || 35; lens.aspect = 1080 / H1; lens.near = 0.05; lens.position.set(...c.at); lens.up.set(...(c.up || [0, 1, 0])); lens.lookAt(...c.look); if (c.roll) lens.rotateZ(c.roll * PI / 180); lens.updateProjectionMatrix(); lens.updateMatrixWorld(); mvp.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse); return true; } catch (e) { mvp.identity(); return false; } };
  /* world point -> [x, y, how many px one unit is there] or null when it is behind the lens */
  const P = (x, y, z) => { q4.set(x, y, z, 1).applyMatrix4(mvp); if (q4.w < 0.12) return null; return [(q4.x / q4.w * 0.5 + 0.5) * 1080, (0.5 - q4.y / q4.w * 0.5) * H1, H1 / 2 / Math.tan(lens.fov * PI / 360) / q4.w]; };
  const Pv = p => P(p[0], p[1], p[2]);
  const pose = tt => { const s = F.shotAt(tt); try { F.sample = [0, 0]; s.set && s.set(tt); } catch (e) {} };
  const where = (o, x = 0, y = 0, z = 0) => { o.updateWorldMatrix(true, false); tmp.set(x, y, z).applyMatrix4(o.matrixWorld); return [tmp.x, tmp.y, tmp.z]; };

  /* ---------- things in the room that stand in front of a graphic ---------- */
  const MW = 540; let rt = null, buf, white, spare = []; const masks = new Map();
  const mask = (what, tt) => {
    const key = what.join() + Math.round(tt * 960); if (masks.has(key)) return masks.get(key); let c = null;
    try {
      const w = MW, h = Math.round(MW * H1 / 1080), gl = F.gl, W = F.world, old = [], X = new Set(what.map(n => { const o = F.P && F.P[n]; return o && (o.group || o); }).filter(o => o && o.visible)); if (!X.size) { masks.set(key, null); return null; }
      if (!rt || rt.width !== w || rt.height !== h) { rt && rt.dispose(); rt = new T.WebGLRenderTarget(w, h, { samples: 4 }); buf = new Uint8Array(w * h * 4); } white = white || new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide });
      W.children.forEach(o => { if (!X.has(o) && o.visible) { old.push(o); o.visible = false; } }); const bg = W.background, fog = W.fog, sh = gl.shadowMap.autoUpdate; W.background = null; W.fog = null; W.overrideMaterial = white; gl.shadowMap.autoUpdate = false; gl.setRenderTarget(rt); gl.setClearColor(0, 1); gl.clear(); gl.render(W, lens); gl.readRenderTargetPixels(rt, 0, 0, w, h, buf); gl.setRenderTarget(null);
      W.overrideMaterial = null; W.background = bg; W.fog = fog; gl.shadowMap.autoUpdate = sh; old.forEach(o => (o.visible = true));
      c = spare.pop() || document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data; for (let j = 0; j < h; j++) for (let i = 0, a = (h - 1 - j) * w * 4, b = j * w * 4; i < w; i++, a += 4, b += 4) d[b + 3] = buf[a]; x.putImageData(im, 0, 0);
    } catch (e) { F.hudError = 'mask ' + e.message; c = null; } masks.set(key, c); return c;
  };
  const sheets = [], sheet = i => { const c = sheets[i] || (sheets[i] = document.createElement('canvas')), W = F.W, H = F.H; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H); return x; };
  const unit = X => X.setTransform(F.W / 1080, 0, 0, F.W / 1080, 0, 0);
  /* draw something, then let the room's own objects cover it */
  let deep = 2; const behind = (X, what, tt, fn) => { const m = mask(what, tt); if (!m) return fn(X); const x = sheet(deep++); unit(x); x.save(); fn(x); x.restore(); deep--; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out'; x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, F.W, F.H); X.save(); X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1; X.globalCompositeOperation = 'source-over'; X.drawImage(x.canvas, 0, 0); X.restore(); };

  /* ---------- pens ---------- */
  const trace = (X, pts, close) => { X.beginPath(); let on = false, all = true; for (const p of pts) { if (!p) { on = all = false; continue; } on ? X.lineTo(p[0], p[1]) : X.moveTo(p[0], p[1]); on = true; } if (close && all) X.closePath(); };
  const line = (X, pts, w, c, a = 1, o = {}) => { if (a <= 0.003 || !pts.length) return; trace(X, pts, o.close); X.lineCap = o.cap || 'round'; X.lineJoin = 'round'; if (o.glow > 0.5) { X.strokeStyle = o.glowC || c; X.globalCompositeOperation = 'lighter'; for (let i = 1; i <= 7; i++) { X.lineWidth = w + o.glow * Math.pow(i / 7, 1.7); X.globalAlpha = a * 0.075 * (1 - i / 8.5); X.stroke(); } X.globalCompositeOperation = 'source-over'; } X.strokeStyle = c; X.lineWidth = w; X.globalAlpha = clamp(a); X.stroke(); };
  const dot = (X, p, r, c, a = 1) => { if (!p || a <= 0.003) return; X.globalAlpha = clamp(a); X.fillStyle = c; X.beginPath(); X.arc(p[0], p[1], r, 0, 7); X.fill(); };
  const HEX = (() => { const c = [], pts = [], rd = 0.17, mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; for (let i = 0; i < 6; i++) c.push([Math.sin(i * PI / 3), -Math.cos(i * PI / 3)]); for (let i = 0; i < 6; i++) { const q = c[i], a = mix(q, c[(i + 5) % 6], rd), b = mix(q, c[(i + 1) % 6], rd); for (let j = 0; j <= 6; j++) { const k = j / 6; pts.push(mix(mix(a, q, k), mix(q, b, k), k)); } const e = mix(c[(i + 1) % 6], q, rd); for (let j = 1; j < 6; j++) pts.push(mix(b, e, j / 6)); } return pts; })();
  const hexOn = (f, R) => HEX.map(([x, z]) => f(x * R, z * R)), hexAt = (x, z, R, y = RUG) => hexOn((a, b) => P(x + a, y, z + b), R);
  const say = (X, s, x, y, size, { w = 600, al = 0, c = BONE, a = 1, tr = -0.02 } = {}) => { X.font = `${w} ${size}px ${FACE}`; X.letterSpacing = tr * size + 'px'; X.textAlign = 'left'; X.textBaseline = 'alphabetic'; X.fillStyle = c; X.globalAlpha = clamp(a); const L = X.measureText(s).width; if (a > 0.003) X.fillText(s, x - al * L, y); X.letterSpacing = '0px'; return L; };

  /* ---------- letters as outlines, so they can lie on a floor ---------- */
  const glyphs = new Map(), glyph = ch => {
    let g = glyphs.get(ch); if (g) return g; const E = 500, pad = 40, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); x.font = `800 ${E}px ${FACE}`; const adv = x.measureText(ch).width, w = c.width = Math.ceil(adv) + pad * 2, h = c.height = 660, by = 480; x.font = `800 ${E}px ${FACE}`; x.fillText(ch, pad, by);
    const d = x.getImageData(0, 0, w, h).data, A = (i, j) => d[(j * w + i) * 4 + 3], next = new Map(), pt = new Map(), cut = (i, j, v) => { const k = 2 * (j * w + i) + v; if (!pt.has(k)) { const a = A(i, j), b = v ? A(i, j + 1) : A(i + 1, j), f = (127.5 - a) / (b - a); pt.set(k, [(i + (v ? 0 : f) + 0.5 - pad) / E, (by - (j + (v ? f : 0) + 0.5)) / E]); } return k; };
    const CASE = { 8: 'LT', 4: 'TR', 2: 'RB', 1: 'BL', 12: 'LR', 6: 'TB', 3: 'RL', 9: 'BT', 7: 'TL', 11: 'RT', 13: 'BR', 14: 'LB', 10: 'LTRB', 5: 'TRBL' };
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const s = CASE[(A(i, j) > 127 ? 8 : 0) + (A(i + 1, j) > 127 ? 4 : 0) + (A(i + 1, j + 1) > 127 ? 2 : 0) + (A(i, j + 1) > 127 ? 1 : 0)]; if (!s) continue; const e = q => q === 'T' ? cut(i, j, 0) : q === 'B' ? cut(i, j + 1, 0) : q === 'L' ? cut(i, j, 1) : cut(i + 1, j, 1); for (let q = 0; q < s.length; q += 2) next.set(e(s[q]), e(s[q + 1])); }
    const loops = []; while (next.size) { let k = next.keys().next().value; const l = []; while (next.has(k)) { l.push(pt.get(k)); const n = next.get(k); next.delete(k); k = n; } if (l.length > 20) { const n = l.length, sm = l.map((_, i) => { let a = 0, b = 0; for (let q = -2; q <= 2; q++) { const z = l[(i + q + n) % n]; a += z[0]; b += z[1]; } return [a / 5, b / 5]; }); loops.push(sm.filter((_, i) => i % 3 === 0)); } }
    glyphs.set(ch, g = { loops, w: adv / E }); return g;
  };
  /* words on any plane. o = middle of the baseline, r and u = its right and up directions, back = where its thickness goes */
  const lay = (X, s, o, r, u, size, { c = YEL, a = 1, stroke = 0, tr = -0.02, al = 0.5, back = null, side = '#a86a00', steps = 12 } = {}) => {
    if (a <= 0.003) return; const g = [...s].map(glyph), W = g.reduce((n, q) => n + q.w + tr, -tr), face = (fx, fy, fz) => { let x = -al * W; X.beginPath(); for (const q of g) { for (const l of q.loops) { let on = false; for (const p of l) { const m = (x + p[0]) * size, n = p[1] * size, z = P(o[0] + r[0] * m + u[0] * n + fx, o[1] + r[1] * m + u[1] * n + fy, o[2] + r[2] * m + u[2] * n + fz); if (!z) continue; on ? X.lineTo(z[0], z[1]) : X.moveTo(z[0], z[1]); on = true; } X.closePath(); } x += q.w + tr; } };
    X.globalAlpha = clamp(a); if (back) for (let i = steps; i > 0; i--) { face(back[0] * i / steps, back[1] * i / steps, back[2] * i / steps); X.fillStyle = side; X.fill('evenodd'); }
    face(0, 0, 0); if (stroke) { X.strokeStyle = c; X.lineWidth = stroke; X.lineJoin = 'round'; X.stroke(); } else { X.fillStyle = c; X.fill('evenodd'); }
  };
  const FLOOR_R = [1, 0, 0], FLOOR_U = [0, 0, -1];

  /* ==================== 1. ten reps, ten reps ==================== */
  const ROW = '10 reps   10 reps   3 sets   10 reps   ';
  const boring = (X, t, tt) => {
    const Z = -11, S = 2.15, PITCH = 1.9, live = 1 - smooth(ramp(tt, 5.8, 6.1)), flick = tt > 6.8 ? 1 - 0.45 * (Math.sin(tt * 61) > 0.3 ? 1 : 0) : 1, A = smooth(ramp(tt, 4.16, 4.7)) * (1 - smooth(ramp(tt, 6.95, 7.5))) * flick;
    /* distance run: steady, then a motor losing power */
    const run = tt < 5.85 ? tt - 4 : 1.85 + 0.5 * (1 - Math.pow(1 - ramp(tt, 5.85, 6.85), 2)); X.textAlign = 'left'; X.textBaseline = 'alphabetic'; X.font = `800 100px ${FACE}`; X.lineJoin = 'round';
    const adv = [...ROW].reduce((l, c, i) => { l.push(l[i] + X.measureText(c).width / 100); return l; }, [0]), L = adv[ROW.length] * S, col = new T.Color('#8d919c').lerp(new T.Color('#ffe9c4'), live).getStyle();
    for (let j = 0; j < 10; j++) {
      const y0 = 0.6 + j * PITCH, dir = j % 2 ? 1 : -1, sh = ((dir * run * 1.1 + j * 1.7) % L + L) % L;
      for (let n = -2; n <= 1; n++) for (let i = 0; i < ROW.length; i++) {
        if (ROW[i] === ' ') continue; const x = n * L + adv[i] * S + sh; if (x < -11 || x > 11) continue; const id = i + n * 40 + j * 97, u = clamp((x + 9) / 18), hang = Math.sin(PI * u);
        const g = IN(ramp(tt, 6.35 + 0.1 * rnd(j, 3), 7.5), 2.1), y = y0 - g * (1.1 * hang + 0.5 * rnd(id) + 0.035 * (9 - j)), rot = g * ((u - 0.5) * 0.7 + (rnd(id, 2) - 0.5) * 0.5);
        const a = P(x, y, Z), b = P(x + 1, y, Z), c = P(x, y + 1, Z); if (!a || !b || !c || a[0] < -260 || a[0] > 1180) continue; const k = S / 100; X.save(); X.transform((b[0] - a[0]) * k, (b[1] - a[1]) * k, -(c[0] - a[0]) * k, -(c[1] - a[1]) * k, a[0], a[1]); if (rot) X.rotate(rot);
        const quiet = 1 - 0.55 * smooth(ramp(a[1], 330, 420)) * (1 - smooth(ramp(a[1], 900, 1010))), sc = a[2] * k; X.globalAlpha = A * quiet * lerp(0.2, 0.3, live); X.strokeStyle = col; X.lineWidth = 2.4 / sc; X.strokeText(ROW[i], 0, 0); X.globalAlpha *= 0.13; X.fillStyle = col; X.fillText(ROW[i], 0, 0); X.restore();
      }
    }
  };

  /* ==================== 2. seven landings ==================== */
  const ORDER = [0, 5, 3, 2, 4, 6, 1];
  const landing = (X, t, tt) => behind(X, ['board'], tt, x => ORDER.forEach((i, n) => {
    const d = tt - 10 - n * 0.25; if (d < 0 || d > 0.55) return; const [cx, cz] = HOME[i], k = out(d / 0.5, 3.4), big = n === 0 ? 1.35 : n === 6 ? 1.7 : 1, fade = 1 - smooth(ramp(d, 0.12, 0.52));
    line(x, hexAt(cx, cz, 1.72 + 1.75 * k * big), 3, BONE, 0.9 * fade, { close: true, glow: 16 * (1 - k), glowC: YEL }); const k2 = out(ramp(d, 0.05, 0.52), 3); if (d > 0.05) line(x, hexAt(cx, cz, 1.72 + 1.1 * k2 * big), 2, YEL, 0.7 * fade, { close: true });
    for (let c = 0; c < 6; c++) { const a = c * PI / 3 + PI / 6, r0 = 1.95 + 1.95 * k * big, r1 = r0 + 0.34 * (1 - 0.7 * ramp(d, 0.1, 0.5)); line(x, [P(cx + Math.cos(a) * r0, RUG, cz + Math.sin(a) * r0), P(cx + Math.cos(a) * r1, RUG, cz + Math.sin(a) * r1)], 3, BONE, fade); }
  }));

  /* ==================== 3. the game ==================== */
  /* tile, hit, lights up, what it scores, how big that is */
  const STEPS = [[5, 14, 13.9, '+10', 1.5], [0, 15, 14.5, '\u00d72', 1.9], [3, 16, 15.4, '\u00d73', 2.3], [1, 16.5, 16.1, '\u00d74', 2.9], [6, 17, 16.6, '\u00d75', 3.8]], QUICK = [[2, 17.25], [4, 17.5]];
  const ribbon = (a, b, k0, k1, bow) => { const l = [], dx = b[0] - a[0], dz = b[1] - a[1], q = Math.hypot(dx, dz), n = 26; for (let i = 0; i <= n; i++) { const k = lerp(k0, k1, i / n), s = Math.sin(PI * k) * bow; l.push([a[0] + dx * k - dz / q * s, a[1] + dz * k + dx / q * s]); } return l; };
  const burst = (x, i, d, n, A, big) => {
    if (d < 0 || d > 0.75) return; const [cx, cz] = HOME[i]; [[0, 0.46, 2.7, 12, YEL], [0.05, 0.6, 3.6, 5, BONE], [0.11, 0.72, 4.6, 2.5, YEL]].forEach(([w, e, r, lw, c]) => { const k = ramp(d, w, e); if (k <= 0 || k >= 1) return; line(x, hexAt(cx, cz, 1.72 + r * big * out(k, 3), TOP), lw * (1 - 0.7 * k) + 1.5, c, A * (1 - k * k), { close: true, glow: lw * 3 * (1 - k), glowC: YEL }); });
    for (let q = 0; q < 26; q++) { const life = 0.34 + 0.34 * rnd(q, n + 2), g = d / life; if (g >= 1) continue; const a = q / 26 * 2 * PI + rnd(q, n + 5) * 0.3, v = 5 + 7 * rnd(q, n + 9), vy = 3 + 7 * rnd(q, n + 12), at = e => { const r = 1.5 + v * e * (1 - 0.6 * e); return P(cx + Math.cos(a) * r, Math.max(TOP, TOP + vy * e - 17 * e * e), cz + Math.sin(a) * r); }; line(x, [at(d), at(Math.max(0, d - 0.045))], lerp(6, 2, g), q % 3 ? YEL : '#fff6d6', A * (1 - g * g)); }
  };
  const play = (X, t, tt) => {
    const A = 1 - smooth(ramp(tt, 17.62, 17.8)); if (A <= 0) return;
    behind(X, ['step'], tt, x => {
      /* the streak, painted on the rug at the player's feet */
      const lv = STEPS.filter(s => s[3][0] === '\u00d7' && tt >= s[1]).pop(); if (lv) { const n = +lv[3][1], d = tt - lv[1], kick = STEPS.concat(QUICK).reduce((m, s) => tt >= s[1] ? Math.max(m, Math.exp(-(tt - s[1]) * 9)) : m, 0), S = [0, 0, 3.4, 4.0, 4.7, 5.8][n] * lerp(0.55, 1, pop(d, 3, 10)) * (1 + 0.05 * kick); behind(x, ['board'], tt, y => lay(y, lv[3], [0, RUG, 5.6 + S * 0.66], FLOOR_R, FLOOR_U, S, { c: YEL, a: A * (0.62 + 0.38 * kick) })); }
      /* the way from light to light */
      STEPS.forEach((s, n) => { if (!n) return; const p = STEPS[n - 1], go = inout(ramp(tt, Math.max(p[1] + 0.03, s[1] - 0.42), s[1]), 2.2); if (go <= 0) return; const old = smooth(ramp(tt, s[1] + 0.25, s[1] + 1.1)), a = A * (1 - 0.8 * old), l = ribbon(HOME[p[0]], HOME[s[0]], 0, go, (n % 2 ? 1 : -1) * 0.35).map(q => P(q[0], TOP, q[1])), z = l.find(q => q), w = z ? Math.max(5, z[2] * 0.075) : 8; line(x, l, w, '#fff3c4', a, { glow: w * 5, glowC: YEL }); if (go < 1) dot(x, l[l.length - 1], w * 1.5, '#fffbe8', a); });
      /* the time left, closing in */
      STEPS.concat([[4, 18.0, 17.5]]).forEach(([i, h, from]) => { if (tt < from || tt > h) return; const [cx, cz] = HOME[i], k = ramp(tt, from, h), up = out(ramp(tt, from, from + 0.08), 2), R = lerp(3.7, 1.74, Math.pow(k, 1.15)); line(x, hexAt(cx, cz, 1.74, TOP), 3, YEL, A * up * 0.8, { close: true }); line(x, hexAt(cx, cz, R, TOP), lerp(4, 9, k), BONE, A * up * lerp(0.55, 1, k), { close: true, glow: 26 * k, glowC: YEL }); for (let c = 0; c < 6; c++) { const a = c * PI / 3 - PI / 2, f = r => P(cx + Math.cos(a) * r, TOP, cz + Math.sin(a) * r); line(x, [f(R + 0.12), f(R + 0.42 * (1 - k) + 0.12)], 3, YEL, A * up * (1 - k)); } });
      STEPS.forEach(([i, h], n) => burst(x, i, tt - h, n, A, 1 + n * 0.12));
      QUICK.forEach(([i, h]) => { const d = tt - h; if (d < 0 || d > 0.4) return; const k = out(d / 0.4, 3); line(x, hexAt(...HOME[i], 1.74 + 1.5 * k, TOP), 6 * (1 - k) + 2, BONE, A * (1 - ramp(d, 0.1, 0.4)), { close: true, glow: 20 * (1 - k), glowC: YEL }); });
    });
    /* the score jumps off the tile */
    const M = lens.matrixWorld.elements, cr = [M[0], M[1], M[2]], cu = [M[4], M[5], M[6]], cb = [M[8], M[9], M[10]];
    STEPS.forEach(([i, h, , s, S], n) => { const d = tt - h, stay = n < 2 ? 0.8 : 0.46; if (d < 0 || d > stay) return; const [cx, cz] = HOME[i], k = pop(d, 3.2, 10), off = IN(ramp(d, stay - 0.16, stay), 2), z = S * k * (1 - 0.25 * off), o = add([cx + 1.0, TOP + 0.5 + 1.2 * out(d / 0.25, 3) + 1.4 * off, cz - 0.6], cb, 1.2); lay(X, s, o, cr, cu, z, { c: YEL, a: A * (1 - off), back: [-cb[0] * 0.16 * S, -0.12 * S, -cb[2] * 0.16 * S], side: '#b8740a' }); });
  };

  /* ==================== 4. press, light, pull ==================== */
  const PRESS = [20, 20.15, 20.3];
  const beatShape = u => Math.exp(-Math.pow(u / 0.012, 2)) - 0.32 * Math.exp(-Math.pow((u - 0.03) / 0.012, 2)) - 0.12 * Math.exp(-Math.pow((u + 0.028) / 0.01, 2));
  const pulse = (X, t, tt) => {
    const a = 1 - smooth(ramp(tt, 20.62, 20.9)), at = q => lerp(-40, 1120, ramp(q, 19.86, 20.56)), head = at(tt), back = head - 1080 * lerp(1, 0.35, ramp(tt, 20.4, 20.9)), Y = 1560, xs = PRESS.map(at), l = []; for (let x = back; x <= head; x += 4) { let y = 0; xs.forEach((c, i) => { y += beatShape((x - c) / 1080) * [230, 270, 330][i]; }); l.push([x, Y - y]); }
    if (l.length > 1) line(X, l, 9, YEL, a, { glow: 46 }); if (head < 1080) dot(X, l[l.length - 1], 13, '#fffbe8', a);
  };
  const PULLS = [[21, 3, 5, 0.32], [22, 5, 8, 0.32]], pullAt = tt => { let v = 3; PULLS.forEach(([h, a, b, d]) => { if (tt >= h) v = lerp(a, b, out(ramp(tt, h, h + d), 3)) + 0.3 * Math.sin(Math.max(0, tt - h - 0.1) * 26) * Math.exp(-(tt - h) * 9); }); return tt >= 23.12 ? lerp(8, 4, smooth(ramp(tt, 23.12, 23.8))) : v; };
  const speedAt = x => { let v = 0.22; [[20, 0.12, 0.62], [21.5, 0.12, 0.97]].forEach(([h, r, to]) => { if (x >= h - r) v = lerp(v, to, smooth(ramp(x, h - r, h + 0.05))); }); return x > 22.9 ? lerp(v, 0.34, smooth(ramp(x, 22.9, 23.6))) : v; };
  const gauge = (X, t, tt) => {
    const leg = F.P && F.P.leg; if (!leg || !leg.anchor) return; const A = smooth(ramp(tt, 20.9, 21.02)) * (1 - smooth(ramp(tt, 23.75, 23.95))); if (A <= 0) return; const g0 = -1, ang = v => g0 + 0.2775 - v * 0.555, f = (r, a) => Pv(where(leg.anchor, Math.cos(a) * r, Math.sin(a) * r, -0.1)), v = pullAt(tt), grow = out(ramp(tt, 20.9, 21.15), 3), arc = (r, a, b, n = 60) => Array.from({ length: n + 1 }, (_, i) => f(r, ang(lerp(a, b, i / n))));
    const c = f(0, 0), e = f(1, 0); if (!c || !e) return; const px = Math.hypot(e[0] - c[0], e[1] - c[1]), R = 0.82; line(X, arc(R, 0, 10 * grow), 2.5, BONE, A * 0.5, { cap: 'butt' }); for (let i = 0; i <= 50 * grow; i++) { const big = i % 5 === 0; line(X, [f(R + 0.05, ang(i / 5)), f(R + (big ? 0.125 : 0.085), ang(i / 5))], big ? 3.5 : 2, BONE, A * (i / 5 <= v ? 1 : 0.45)); }
    const w = Math.max(12, px * 0.05), hit = Math.max(F.bump(tt, 21, 0.01, 0.35), F.bump(tt, 22, 0.01, 0.35)); line(X, arc(R, 0, v), w, PULL, A, { cap: 'round', glow: 60 * hit }); line(X, [f(R, ang(v)), f(R + 0.2, ang(v))], 5, BONE, A);
  };
  const curves = (X, t, tt) => {
    const A = smooth(ramp(tt, 20.95, 21.15)) * (1 - smooth(ramp(tt, 23.72, 23.95))); if (A <= 0) return; const x0 = 430, x1 = 860, yb = 1690, h = 250, X_ = q => lerp(x0, x1, clamp((q - 20) / 3.9)), sp = q => yb - h * speedAt(q), pl = q => yb - h * clamp(pullAt(q) / 10 * 1.06), run = fn => { const l = []; for (let q = 20; q < tt; q += 0.02) l.push([X_(q), fn(q)]); l.push([X_(tt), fn(tt)]); return l; };
    line(X, [[x0, yb], [x1, yb]], 2.5, BONE, A * 0.35); const a = run(sp), b = run(pl), ea = a[a.length - 1], eb = b[b.length - 1]; line(X, b, 9, PULL, A, { glow: 24 }); line(X, a, 9, YEL, A, { glow: 24 });
    let ya = ea[1], yb2 = eb[1]; const gap = 52 - Math.abs(ya - yb2); if (gap > 0) { const s = ya <= yb2 ? 1 : -1; ya -= s * gap / 2; yb2 += s * gap / 2; } [[ea, ya, YEL, 'speed'], [eb, yb2, PULL, 'pull']].forEach(([e, y, c, s]) => { dot(X, e, 13, c, A); say(X, s, e[0] + 28, y + 15, 48, { c, a: A }); });
  };

  /* ==================== 5. five places ==================== */
  const five = (X, t, tt) => {
    const n = clamp(Math.floor((tt - 26) / 0.5 + 1e-4), 0, 4), d = tt - 26 - n * 0.5, z = out(ramp(d, 0, 0.13), 3.2) - 0.05 * Math.sin(ramp(d, 0.1, 0.3) * PI), p = F.P || {}; let f = null, R = 1;
    if (n < 3 && p.tiles) { const g = p.tiles[0].group; R = 2.02; f = (x, y) => Pv(where(g, x, 0.36, y)); } else { const o = n === 3 ? p.leg : p.arm; if (o && o.anchor) { R = 0.95; f = (x, y) => Pv(where(o.anchor, x, -y, -0.05)); } } if (!f) return;
    const r = R * lerp(1.55, 1, z), a = ramp(d, 0, 0.04), mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], C = q => [Math.sin(q * PI / 3), -Math.cos(q * PI / 3)]; for (let c = 0; c < 6; c++) { const q = C(c), u = mix(q, C(c - 1), 0.2), w = mix(q, C(c + 1), 0.2), pts = []; for (let i = 0; i <= 8; i++) { const m = i / 8, v = mix(mix(u, q, m), mix(q, w, m), m); pts.push(f(v[0] * r, v[1] * r)); } line(X, pts, 9, BONE, a); const e = ramp(d, 0.09, 0.16); if (e > 0) line(X, [f(q[0] * r * 1.05, q[1] * r * 1.05), f(q[0] * r * (1.05 + 0.13 * e), q[1] * r * (1.05 + 0.13 * e))], 3, YEL, 1); }
    say(X, `${n + 1}/5`, 540, 1600, 64, { al: 0.5, a, c: YEL });
  };

  /* ==================== 6. the whole thing ==================== */
  /* the same way through the room that the bead of light takes */
  let ways = null; const way = () => { const Q = F.P, V = (...a) => new T.Vector3(...a); Q.leg.group.updateWorldMatrix(true, true); const q = Q.leg.anchor.getWorldPosition(V()), a = V(0.9, 0.7, 0.9), p = Q.phone.group.position.clone().add(V(-0.2, -0.6, 0.3)); return [[a, V(0.6, 2.4, 2.2), V(-1.6, 3.4, 2.4), q], [q, V(-1.4, 7.0, 2.6), V(2.2, 7.4, 3.2), p], [p, V(3.8, 2.2, 3.4), V(2.6, 1.0, 2.2), a]].map(l => new T.CatmullRomCurve3(l)); };
  const system = (X, t, tt) => {
    const Q = F.P; if (!Q || !Q.leg || !Q.phone) return; ways = way(); const A = 1 - smooth(ramp(tt, 30.3, 30.42)), all = F.bump(tt, 30, 0.01, 0.4), LEGS = [[28.62, 29.1], [29.12, 29.6], [29.62, 30]], see = v => P(v.x, v.y, v.z);
    LEGS.forEach(([a, b], i) => { const u = inout(ramp(tt, a, b), 1.7); if (u <= 0) return; const l = Array.from({ length: 49 }, (_, j) => see(ways[i].getPoint(u * j / 48))); line(X, l, 5, YEL, A * 0.8, { glow: 24 + 50 * all }); });
    const pts = [Pv(where(Q.tiles[0].group, 0, 0.36, 0)), Pv(where(Q.leg.anchor)), Pv(where(Q.phone.group, 0, 0, 0.3))];
    [['Tiles', 28.6, 90, 1720], ['Band', 29.1, 90, 520], ['App', 29.6, 820, 560]].forEach(([s, at, x, y], i) => { const d = tt - at, o = pts[i]; if (d < -0.02 || !o) return; const k = out(ramp(d, 0, 0.2), 3), W = say(X, s, x, y, 64, { a: A * ramp(d, 0.02, 0.1) }), ly = y + (y < o[1] ? 20 : -66); line(X, [[x, ly], [x + W * k, ly], [lerp(x + W, o[0], k), lerp(ly, o[1], k)]], 3, BONE, A); dot(X, o, 10 * k, BONE, A); [d, tt - 30].forEach(e => { if (e > 0 && e < 0.5) line(X, hexOn((a, b) => [o[0] + a, o[1] + b], 30 + 130 * out(e / 0.5, 3)), 5 * (1 - e * 2) + 1, YEL, A * (1 - e * 2), { close: true }); }); });
  };

  /* ==================== 7. the name ==================== */
  const last = (X, t, tt) => behind(X, ['board'], tt, x => [[0, 13, 3], [0.09, 10.5, 3], [0.2, 8, 2]].forEach(([w, r, lw]) => { const d = tt - 30.5 - w; if (d <= 0 || d > 1.5) return; const k = out(d / 1.4, 3); line(x, hexAt(0, 0, 1.8 + r * k), lw, w ? BONE : YEL, 0.85 * (1 - smooth(ramp(d, 0.25, 1.4))), { close: true, glow: 18 * (1 - k), glowC: YEL }); }));

  /* ---------- running order ---------- */
  const UNDER = [[4.12, 7.55, boring, ['old']]], OVER = [[10, 12.1, landing], [13.9, 17.8, play], [19.86, 20.9, pulse], [20.9, 23.95, gauge], [20.95, 23.95, curves], [26, 28.5, five], [28.5, 30.5, system], [30.5, 32.2, last]];
  const FAST = [[10, 11.75], [14, 14.2], [15, 15.2], [16, 17.8], [19.86, 20.6], [21, 21.3], [22, 22.3], [26, 26.14], [26.5, 26.64], [27, 27.14], [27.5, 27.64], [28, 28.14]], WATCH = [[0, 0.5, 0], [-3, 0.5, 3], [3, 0.5, -3]];
  const go = (ctx, W, H, t, list) => {
    const on = list.filter(s => t >= s[0] - 1e-6 && t < s[1] - 1e-6); if (!on.length || !F.shots.length) return; H1 = H / W * 1080; const s = F.shotAt(t), end = Math.max(t, Math.min(t + BLUR, s.to - 1e-4));
    /* how far the picture travels while the shutter is open decides how many copies are needed */
    let far = 0; if (aim(t)) { const p = WATCH.map(Pv); aim(end); WATCH.map(Pv).forEach((q, i) => { if (q && p[i]) far = Math.max(far, Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); }); }
    const N = Math.round(clamp(far / 3, FAST.some(f => t >= f[0] && t < f[1]) ? 6 : 1, 20)), sum = N > 1 ? sheet(0) : null;
    for (let i = 0; i < N; i++) { const tt = N > 1 ? lerp(t, end, (i + 0.5) / N) : t, X = N > 1 ? sheet(1) : ctx; X.save(); unit(X); aim(tt); pose(tt); for (const [, , fn, cover] of on) { X.save(); try { cover ? behind(X, cover, tt, x => fn(x, t, tt)) : fn(X, t, tt); } catch (e) { F.hudError = fn.name + ': ' + e.message; } X.restore(); } X.restore(); if (sum) { sum.globalCompositeOperation = 'lighter'; sum.globalAlpha = 1 / N; sum.drawImage(X.canvas, 0, 0); } for (const c of masks.values()) if (c) spare.push(c); masks.clear(); }
    if (sum) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(sum.canvas, 0, 0); ctx.restore(); }
  };
  F.drawHudUnder = (ctx, W, H, t) => go(ctx, W, H, t, UNDER);
  F.drawHud = (ctx, W, H, t) => go(ctx, W, H, t, OVER);
}
