/* Live graphics: light that seems to be projected into the room, plus the few instruments that explain it.
   Film.drawHudUnder sits behind the words, Film.drawHud in front. Designed at 1080 x 1920, film seconds, a pure function of t.
   Shapes are placed in the room's own units and seen through the film's camera, so they lie on the rug, climb the wall and go behind the leg. */
{
  const F = window.Film, T = THREE, { clamp, lerp, ramp, smooth, out, inout } = F, IN = F.in;
  const FACE = '"Atkinson Hyperlegible Next"', BONE = '#f3ede0', INK = '#070a14', YEL = '#ffd21f', PULL = '#ff5a35', PI = Math.PI;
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

  /* lines and words that have to read over anything get a dark edge of their own */
  const cased = (X, s, x, y, size, o = {}) => { X.font = `${o.w || 600} ${size}px ${FACE}`; X.letterSpacing = (o.tr == null ? -0.02 : o.tr) * size + 'px'; X.textAlign = 'left'; X.textBaseline = 'alphabetic'; X.lineJoin = 'round'; X.strokeStyle = INK; for (const [w, k] of [[26, 0.16], [18, 0.22], [11, 0.4]]) { X.lineWidth = w; X.globalAlpha = clamp((o.a == null ? 1 : o.a) * k); X.strokeText(s, x, y); } return say(X, s, x, y, size, o); };
  const caseLine = (X, l, w, a) => { for (const [e, k] of [[40, 0.12], [28, 0.18], [18, 0.34], [10, 0.5]]) line(X, l, w + e, INK, a * k); };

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
        const quiet = 1 - 0.62 * smooth(ramp(a[1], 330, 420)) * (1 - smooth(ramp(a[1], 900, 1010))), sc = a[2] * k; X.globalAlpha = A * quiet * lerp(0.46, 0.56, live); X.strokeStyle = col; X.lineWidth = 2.6 / sc; X.strokeText(ROW[i], 0, 0); X.globalAlpha *= 0.13; X.fillStyle = col; X.fillText(ROW[i], 0, 0); X.restore();
      }
    }
  };

  /* ==================== 2. seven landings ==================== */
  const ORDER = [0, 5, 3, 2, 4, 6, 1];
  const landing = (X, t, tt) => behind(X, ['board'], tt, x => ORDER.forEach((i, n) => {
    const d = tt - 10 - n * 0.25; if (d < 0 || d > 0.55) return; const [cx, cz] = HOME[i], k = out(d / 0.5, 3.4), big = n === 0 ? 1.35 : n === 6 ? 1.7 : 1, fade = 1 - smooth(ramp(d, 0.12, 0.52));
    line(x, hexAt(cx, cz, 1.72 + 1.6 * k * big), 13 - 10 * k, YEL, fade, { close: true, glow: 60 * (1 - k), glowC: YEL }); const k2 = out(ramp(d, 0.05, 0.52), 3); if (d > 0.05) line(x, hexAt(cx, cz, 1.72 + 1.15 * k2 * big), 3, '#fffdf4', fade, { close: true });
    for (let c = 0; c < 6; c++) { const a = c * PI / 3 + PI / 6, r0 = 1.95 + 1.95 * k * big, r1 = r0 + 0.34 * (1 - 0.7 * ramp(d, 0.1, 0.5)); line(x, [P(cx + Math.cos(a) * r0, RUG, cz + Math.sin(a) * r0), P(cx + Math.cos(a) * r1, RUG, cz + Math.sin(a) * r1)], 6, YEL, fade); }
  }));

  /* ==================== 3. the game ==================== */
  /* tile, hit, lights up, what it trains, its size, where it hangs, when it goes, which way it turns */
  const STEPS = [[5, 14, 13.9, 'Reaction', 214, 540, 1010, 14.72, -0.16], [0, 15, 14.2, 'Balance', 236, 540, 860, 15.8, 0.16], [3, 16, 15.4, 'Strength', 214, 540, 800, 17.56, -0.14], [1, 16.5, 16.1], [6, 17, 16.6]], QUICK = [[2, 17.25], [4, 17.5]];
  const ribbon = (a, b, k0, k1, bow) => { const l = [], dx = b[0] - a[0], dz = b[1] - a[1], q = Math.hypot(dx, dz), n = 26; for (let i = 0; i <= n; i++) { const k = lerp(k0, k1, i / n), s = Math.sin(PI * k) * bow; l.push([a[0] + dx * k - dz / q * s, a[1] + dz * k + dx / q * s]); } return l; };
  /* a plane that faces the lens, one hand's reach away: solid figures live on it */
  const NEAR = 9, facing = (x, y, yaw) => { const M = lens.matrixWorld.elements, r = [M[0], M[1], M[2]], u = [M[4], M[5], M[6]], b = [M[8], M[9], M[10]], ppu = H1 / 2 / Math.tan(lens.fov * PI / 360) / NEAR, e = lens.position, o = [0, 1, 2].map(i => [e.x, e.y, e.z][i] - b[i] * NEAR + r[i] * (x - 540) / ppu - u[i] * (y - H1 / 2) / ppu), c = Math.cos(yaw), s = Math.sin(yaw); return { o, ppu, r: [0, 1, 2].map(i => r[i] * c + b[i] * s), u, b: [0, 1, 2].map(i => b[i] * c - r[i] * s) }; };
  const wide = (s, tr = -0.02) => [...s].reduce((n, c) => n + glyph(c).w + tr, -tr);
  const solid = (X, s, em, x, y, yaw, a, hot) => { if (em < 4 || a <= 0.003) return; const half = wide(s) * em / 2 * 1.06; x = half > 470 ? 540 : clamp(x, 66 + half, 1014 - half); const f = facing(x, y + em * 0.33, yaw), S = em / f.ppu, D = 0.2 * S; lay(X, s, f.o, f.r, f.u, S, { c: new T.Color(YEL).lerp(new T.Color('#fff8d8'), clamp(hot)).getStyle(), a, back: [0, 1, 2].map(i => -f.b[i] * D - f.u[i] * D * 0.32), side: '#b06c06', steps: 18 }); };
  /* the last one breaks into the shape everything here is made of */
  const pieces = new Map(), piecesOf = (s, R = 0.043) => { let l = pieces.get(s); if (l) return l; l = []; const W = wide(s), g = [...s].map(glyph), inside = (p, q) => { let c = false; for (const l of q.loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; }; let x0 = -W / 2; g.forEach(q => { for (let j = -6; j < 1 / R; j++) for (let i = -1; i < 0.8 / R; i++) { const p = [(i + (j % 2 ? 0.5 : 0)) * R * 1.732, j * R * 1.5]; if (inside(p, q)) l.push([x0 + p[0], p[1]]); } x0 += q.w - 0.02; }); pieces.set(s, l); return l; };
  const shards = (X, s, em, x, y, yaw, e) => {
    if (e > 0.46) return; const E = 780, z = em / E, f = facing(x, y - em * 0.33 + E * 0.33, yaw), S = E / f.ppu, k = out(e / 0.4, 2), a = 1, rush = Math.pow(e / 0.44, 1.9); piecesOf(s, 0.052).forEach(([m0, n0], i) => { const m = m0 * z, n = n0 * z;
      const v = 0.7 + 1.5 * rnd(i, 4), dx = m + (rnd(i, 5) - 0.5) * 0.15, dy = n - 0.33 * z + (rnd(i, 6) - 0.5) * 0.15, px = m + dx * v * k * 1.5, py = n + dy * v * k * 1.9 - 0.9 * e * e, pz = (0.2 + 0.6 * rnd(i, 7)) * k + (0.6 + 4.2 * rnd(i, 10)) * rush, an = rnd(i, 8) * 6.28, tilt = e * (6 + 16 * rnd(i, 9)), R = 0.047 * (1 + 0.8 * k + 0.7 * rush), ca = Math.cos(an), sa = Math.sin(an), ct = Math.cos(tilt), st = Math.sin(tilt);
      const pt = (hx, hy) => { const q = hx * ca + hy * sa, w = -hx * sa + hy * ca, X1 = (q * ct * ca - w * sa), Y1 = (q * ct * sa + w * ca), Z1 = q * st, A = (px + X1) * S, B = (py + Y1) * S, C = (pz + Z1) * S; return P(f.o[0] + f.r[0] * A + f.u[0] * B + f.b[0] * C, f.o[1] + f.r[1] * A + f.u[1] * B + f.b[1] * C, f.o[2] + f.r[2] * A + f.u[2] * B + f.b[2] * C); }, l = Array.from({ length: 6 }, (_, c) => pt(Math.sin(c * PI / 3) * R, Math.cos(c * PI / 3) * R)); if (l.some(q => !q)) return; trace(X, l, true); X.globalAlpha = a; X.fillStyle = Math.abs(ct) > 0.55 ? (i % 4 ? YEL : '#ffe88a') : '#b06c06'; X.fill();
    });
  };
  const burst = (x, i, d, n, A, big) => {
    if (d < 0 || d > 0.75) return; const [cx, cz] = HOME[i]; [[0, 0.4, 1.9, 13, YEL], [0.05, 0.5, 2.6, 6, BONE], [0.11, 0.58, 3.2, 3, YEL]].forEach(([w, e, r, lw, c]) => { const k = ramp(d, w, e); if (k <= 0 || k >= 1) return; line(x, hexAt(cx, cz, 1.72 + r * big * out(k, 3), TOP), lw * (1 - 0.7 * k) + 1.5, c, A * (1 - k * k), { close: true, glow: lw * 3 * (1 - k), glowC: YEL }); });
    for (let q = 0; q < 26; q++) { const life = 0.34 + 0.34 * rnd(q, n + 2), g = d / life; if (g >= 1) continue; const a = q / 26 * 2 * PI + rnd(q, n + 5) * 0.3, v = 5 + 7 * rnd(q, n + 9), vy = 3 + 7 * rnd(q, n + 12), at = e => { const r = 1.5 + v * e * (1 - 0.6 * e); return P(cx + Math.cos(a) * r, Math.max(TOP, TOP + vy * e - 17 * e * e), cz + Math.sin(a) * r); }; line(x, [at(d), at(Math.max(0, d - 0.045))], lerp(6, 2, g), q % 3 ? YEL : '#fff6d6', A * (1 - g * g)); }
  };
  const play = (X, t, tt) => {
    const A = 1 - smooth(ramp(tt, 17.7, 17.95));
    behind(X, ['step', 'step2'], tt, x => {
      /* the way from light to light */
      STEPS.forEach((s, n) => { if (!n) return; const p = STEPS[n - 1], go = inout(ramp(tt, Math.max(p[1] + 0.03, s[1] - 0.42), s[1]), 2.2); if (go <= 0) return; const old = smooth(ramp(tt, s[1] + 0.25, s[1] + 1.1)), a = A * (1 - 0.8 * old), l = ribbon(HOME[p[0]], HOME[s[0]], 0, go, (n % 2 ? 1 : -1) * 0.35).map(q => P(q[0], TOP, q[1])), z = l.find(q => q), w = z ? Math.max(5, z[2] * 0.075) : 8; line(x, l, w, '#fff3c4', a, { glow: w * 5, glowC: YEL }); if (go < 1) dot(x, l[l.length - 1], w * 1.5, '#fffbe8', a); });
      /* the time left, closing in */
      STEPS.concat([[4, 18.0, 17.5]]).forEach(([i, h, from]) => { if (tt < from || tt > h) return; const [cx, cz] = HOME[i], k = ramp(tt, from, h), up = out(ramp(tt, from, from + 0.08), 2), R = lerp(3.7, 1.74, Math.pow(k, 1.15)); line(x, hexAt(cx, cz, 1.74, TOP), 3, YEL, A * up * 0.8, { close: true }); line(x, hexAt(cx, cz, R, TOP), lerp(4, 9, k), BONE, A * up * lerp(0.55, 1, k), { close: true, glow: 26 * k, glowC: YEL }); for (let c = 0; c < 6; c++) { const a = c * PI / 3 - PI / 2, f = r => P(cx + Math.cos(a) * r, TOP, cz + Math.sin(a) * r); line(x, [f(R + 0.12), f(R + 0.42 * (1 - k) + 0.12)], 3, YEL, A * up * (1 - k)); } });
      STEPS.forEach(([i, h], n) => burst(x, i, tt - h, n, A, 1 + n * 0.08));
      QUICK.forEach(([i, h]) => { const d = tt - h; if (d < 0 || d > 0.4) return; const k = out(d / 0.4, 3); line(x, hexAt(...HOME[i], 1.74 + 1.5 * k, TOP), 6 * (1 - k) + 2, BONE, A * (1 - ramp(d, 0.1, 0.4)), { close: true, glow: 20 * (1 - k), glowC: YEL }); });
    });
    /* the word jumps off the tile, solid, and hangs beside the leg */
    STEPS.forEach(([i, h, , s, em, tx, ty, end, yaw], n) => { if (!s) return; const d = tt - h + 0.032; if (d < 0) return; const from = P(HOME[i][0], TOP + 0.4, HOME[i][1]) || [tx, ty]; if (tt < end) { const k = Math.min(1.07, pop(d, 4, 13)), g = out(d / 0.13, 2.4), off = n === 2 ? 0 : IN(ramp(tt, end - 0.12, end), 2), z = em * (n === 2 ? 0.8 + 0.1 * pop(tt - 16.5, 4, 13) + 0.1 * pop(tt - 17, 4, 13) : 1) * k * (1 - 0.55 * off) * (1 + 0.03 * ramp(tt, h, end)); solid(X, s, z, lerp(from[0], tx, g), lerp(from[1], ty, g) - 70 * off, yaw * (1 + 2.2 * Math.exp(-d * 9)) * Math.cos(d * 9 * Math.exp(-d * 3)) , 1 - off, Math.max(Math.exp(-d * 10), n === 2 && tt >= 16.5 ? Math.exp(-(tt - 16.5) * 10) : 0, n === 2 && tt >= 17 ? Math.exp(-(tt - 17) * 10) : 0)); } else if (n === 2) shards(X, s, em * 1.03, tx, ty, yaw, tt - end); });
  };

  /* ==================== 4. press, light, pull ==================== */
  /* three blows: each one drives a bar up, higher than the last; then the bars are sucked into the light that leaves the tile */
  const BLOWS = [[20, 128, 20.35], [20.15, 212, 20.375], [20.3, 296, 20.4]], bars = (X, t, tt) => {
    const Y = 1556, W = 124, aimP = Pv([1.05, 0.75, 0.8]) || [600, 1100];
    BLOWS.forEach(([h, tall, go], i) => {
      const d = tt - h + 0.02; if (d <= 0 || tt > go + 0.15) return; const x0 = 90 + i * 152, up = pop(d, 5.2, 17), H = Math.max(W * 0.5, tall * up), fat = 1 + 0.16 * Math.exp(-d * 16), hot = Math.exp(-d * 20), R = 34, w = W * fat, x = x0 + W / 2 - w / 2;
      const rect = (ox, oy) => { const l = [], c = [[x + w - R, Y - H + R, -PI / 2], [x + w - R, Y - R, 0], [x + R, Y - R, PI / 2], [x + R, Y - H + R, PI]]; c.forEach(([cx, cy, a0]) => { for (let j = 0; j <= 8; j++) l.push([cx + Math.cos(a0 + j / 8 * PI / 2) * R + ox, cy + Math.sin(a0 + j / 8 * PI / 2) * R + oy]); });
        return tt < go ? l : l.map(q => { const k = IN(ramp(tt, go + 0.045 * (q[1] - (Y - H)) / H, go + 0.1 + 0.045 * (q[1] - (Y - H)) / H), 1.9); return [lerp(q[0], aimP[0], k), lerp(q[1], aimP[1], k)]; }); };
      const face = (l, c) => { trace(X, l, true); X.globalAlpha = 1; X.fillStyle = c; X.fill(); }; for (let j = 14; j > 0; j--) face(rect(j * 1.5, j * 1.0), '#b06c06'); face(rect(0, 0), new T.Color(YEL).lerp(new T.Color('#fff8d8'), clamp(hot + ramp(tt, go, go + 0.1))).getStyle());
    });
    cased(X, 'press force', 90 + 3 * 152 + 22, Y - 6, 54, { a: smooth(ramp(tt, 20.02, 20.1)) * (1 - ramp(tt, 20.36, 20.44)) });
  };
  const PULLS = [[21, 3, 5, 0.32], [22, 5, 8, 0.32]], pullAt = tt => { let v = 3; PULLS.forEach(([h, a, b, d]) => { if (tt >= h) v = lerp(a, b, out(ramp(tt, h, h + d), 3)) + 0.3 * Math.sin(Math.max(0, tt - h - 0.1) * 26) * Math.exp(-(tt - h) * 9); }); return tt >= 23.12 ? lerp(8, 4, smooth(ramp(tt, 23.12, 23.8))) : v; };
  /* both as a share of the height of the drawing: speed leads, pull comes after it and catches up */
  const speedAt = x => { let v = 0.12; [[20, 0.14, 0.55], [21.5, 0.16, 0.98]].forEach(([h, r, to]) => { if (x >= h - r) v = lerp(v, to, smooth(ramp(x, h - r, h + 0.06))); }); return x > 22.85 ? lerp(v, 0.16, smooth(ramp(x, 22.95, 23.45))) : v; };
  const pullH = x => { const v = pullAt(x); return v < 5 ? lerp(0.12, 0.55, (v - 3) / 2) : lerp(0.55, 0.98, (v - 5) / 3); }, slackH = x => lerp(0.98, 0.16, smooth(ramp(x, 23.12, 23.8)));
  const gauge = (X, t, tt) => {
    const leg = F.P && F.P.leg; if (!leg || !leg.anchor) return; const A = smooth(ramp(tt, 20.9, 21.02)) * (1 - smooth(ramp(tt, 23.75, 23.95))); if (A <= 0) return; const g0 = -1, ang = v => g0 + 0.2775 - v * 0.555, f = (r, a) => { const q = Pv(where(leg.anchor, Math.cos(a) * r, Math.sin(a) * r, -0.1)); return q && r && tt < 22.55 && q[0] < 440 && q[1] > 1255 ? null : q; }, v = pullAt(tt), grow = out(ramp(tt, 20.9, 21.15), 3), arc = (r, a, b, n = 60) => Array.from({ length: n + 1 }, (_, i) => f(r, ang(lerp(a, b, i / n))));
    const c = f(0, 0), px = c ? c[2] : 300, R = 0.705; line(X, arc(R, 0, 10 * grow), 2.5, BONE, A * 0.5, { cap: 'butt' }); for (let i = 0; i <= 50 * grow; i++) { const big = i % 5 === 0; line(X, [f(R + 0.05, ang(i / 5)), f(R + (big ? 0.125 : 0.085), ang(i / 5))], big ? 3.5 : 2, BONE, A * (i / 5 <= v ? 1 : 0.45)); }
    const w = Math.max(12, px * 0.05), hit = Math.max(F.bump(tt, 21, 0.01, 0.35), F.bump(tt, 22, 0.01, 0.35)); line(X, arc(R, 0, v), w, PULL, A, { cap: 'round', glow: 60 * hit }); line(X, [f(R, ang(v)), f(R + 0.16, ang(v))], 6, BONE, A);
  };
  const plot = (X, A, x0, x1, yb, h, tt, span, from, fast, pull, size) => {
    const px = q => x1 - (tt - q) / span * (x1 - x0), run = (fn, dy) => { const l = []; for (let q = Math.max(from, tt - span); q < tt; q += span / 90) l.push([px(q), yb - h * fn(q) + dy]); l.push([x1, yb - h * fn(tt) + dy]); return l; }, a = run(fast, -7), b = run(pull, 7), ea = a[a.length - 1], eb = b[b.length - 1];
    caseLine(X, b, 15, A); caseLine(X, a, 15, A); line(X, b, 15, PULL, A, { glow: 34 }); line(X, a, 15, YEL, A, { glow: 34 });
    let ya = ea[1], y2 = eb[1]; const s = tt < 22.8 ? 1 : -1, gap = size * 1.05 - (y2 - ya) * s; if (gap > 0) { ya -= s * gap / 2; y2 += s * gap / 2; } [[ea, ya, YEL, 'speed'], [eb, y2, PULL, 'pull']].forEach(([e, y, c, s]) => { dot(X, e, 19, c, A); cased(X, s, x1 + 34, y + size * 0.3, size, { c, a: A, w: 800 }); });
  };
  const curves = (X, t, tt) => { const A = smooth(ramp(tt, 20.95, 21.12)) * (1 - smooth(ramp(tt, 23.72, 23.95))), m = inout(ramp(tt, 22.62, 23.02), 2.2), g = (a, b) => lerp(a, b, m); plot(X, A, g(420, 664), g(838, 868), g(1640, 1290), g(270, 230), tt, g(1.25, 0.95), 19.6, speedAt, x => x < 23.1 ? pullH(x) : slackH(x), g(58, 50)); };

  /* ==================== 5. five places ==================== */
  const five = (X, t, tt) => {
    const n = clamp(Math.floor((tt - 26) / 0.5 + 1e-4), 0, 4), d = tt - 26 - n * 0.5, z = out(ramp(d, 0, 0.13), 3.2) - 0.05 * Math.sin(ramp(d, 0.1, 0.3) * PI), p = F.P || {}; let f = null, R = 1;
    if (n < 3 && p.tiles) { const g = p.tiles[0].group; R = 2.02; f = (x, y) => Pv(where(g, x, 0.36, y)); } else { const o = n === 3 ? p.leg : p.arm; if (o && o.anchor) { R = 0.95; f = (x, y) => Pv(where(o.anchor, x, -y, -0.05)); } } if (!f) return;
    const r = R * lerp(1.55, 1, z), a = ramp(d, 0, 0.04), C = q => [Math.sin(q * PI / 3), -Math.cos(q * PI / 3)], ang = [0, 0, 1, 0, 0][n] * PI / 3 * (1 - out(ramp(d, 0, 0.24), 3)), rot = (x, y) => [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)], put = (x, y) => { const v = rot(x, y); return f(v[0], v[1]); }, hex = (x, y, q, lw, c, al, glow = 0) => line(X, hexOn((u, v) => f(x + u, y + v), q), lw, c, al, { close: true, glow, glowC: YEL });
    /* the corners that hold it: the same in every place */
    for (let c = 0; c < 6; c++) { const q = C(c), e = [C(c - 1), C(c + 1)], on = (v, k) => [lerp(q[0], v[0], k), lerp(q[1], v[1], k)], pts = [on(e[0], 0.3)]; for (let i = 0; i <= 8; i++) { const m = i / 8, u = on(e[0], 0.11), w = on(e[1], 0.11); pts.push([lerp(lerp(u[0], q[0], m), lerp(q[0], w[0], m), m), lerp(lerp(u[1], q[1], m), lerp(q[1], w[1], m), m)]); } pts.push(on(e[1], 0.3)); line(X, pts.map(v => put(v[0] * r, v[1] * r)), 9, BONE, a); }
    /* and one flourish that belongs to each */
    if (n === 0) [0.02, 0.09, 0.16].forEach((w, i) => { const k = ramp(d, w, w + 0.3); if (k > 0 && k < 1) hex(0, 0, R * lerp(1.05, 2.6, out(k, 2.6)), 6 - 1.5 * i, i ? BONE : YEL, 1 - k * k, 24 * (1 - k)); });                                  // floor: ripples run out over the rug
    if (n === 1) C && [3, 2, 4, 1, 5, 0].forEach((q, i) => { const w = 0.03 + i * 0.035, k = ramp(d, w, w + 0.1), v = [Math.cos(q * PI / 3 + PI / 2) * 3.62, Math.sin(q * PI / 3 + PI / 2) * 3.62]; const u = [Math.cos(q * PI / 3) * 3.62, Math.sin(q * PI / 3) * 3.62]; if (k > 0) hex(u[0], u[1], 1.72 * lerp(0.6, 1, out(k, 3)), 4, i % 2 ? BONE : YEL, k * (1 - smooth(ramp(d, 0.3, 0.48)))); });   // wall: a honeycomb climbs around it
    if (n === 2) { const l = hexOn((u, v) => [u, v], R * 1.17), k = out(ramp(d, 0.02, 0.3), 2.2), m = Math.max(2, Math.ceil(k * l.length)), b = Math.floor(l.length * IN(ramp(d, 0.16, 0.46), 2)); if (m > b + 1) line(X, l.concat([l[0]]).slice(b, m + 1).map(v => f(v[0], v[1])), 7, YEL, 1, { glow: 26 }); }                                         // table: one line runs once round the edge
    if (n > 2) { const o = f(0, 0), e = f(1, 0); if (o && e) { const u = Math.hypot(e[0] - o[0], e[1] - o[1]), th = n === 3 ? 0.55 : 0.54; for (let i = 0; i < 6; i++) { const w = 0.02 + i * 0.035, k = ramp(d, w, w + 0.4); if (k <= 0 || k >= 1) continue; const m = u * (0.8 + 1.7 * out(k, 2.4)), q = u * 0.13; line(X, hexOn((a, b) => [o[0] + Math.cos(th) * m + a, o[1] + Math.sin(th) * m + b], q), 6, i % 2 ? BONE : YEL, Math.sin(PI * Math.min(1, k * 1.3)), { close: true, glow: 18, glowC: YEL }); } } }   // knee, elbow: links pay out along the band
  };

  /* ==================== 6. the whole thing ==================== */
  /* the same way through the room that the bead of light takes */
  const way = () => { const Q = F.P, V = (...a) => new T.Vector3(...a); Q.leg.group.updateWorldMatrix(true, true); Q.phone.group.updateWorldMatrix(true, false); const q = Q.leg.anchor.getWorldPosition(V()), a = V(0.9, 0.7, 0.9), on = (x, y) => Q.phone.group.localToWorld(V(x, y, 0.2)), e1 = on(-2.2, -3.1), e2 = on(0.2, -4.6); return [[a, V(0.6, 2.4, 2.2), V(-1.6, 3.4, 2.4), q], [q, V(-1.0, 6.5, 2.6), V(1.5, 6.0, 2.8), e1], [e2, e2.clone().add(V(0, -1.5, 0.3)), V(2.7, 1.0, 2.2), a]]; };
  F.systemWays = way;                                              // the bead of light in the room can follow the same three legs
  const system = (X, t, tt) => {
    const Q = F.P; if (!Q || !Q.leg || !Q.phone) return; const ways = way().map(l => new T.CatmullRomCurve3(l)), A = 1 - smooth(ramp(tt, 30.3, 30.4)), all = F.bump(tt, 30, 0.02, 0.5), LEGS = [[28.62, 29.1], [29.12, 29.6], [29.68, 30]], see = v => P(v.x, v.y, v.z);
    LEGS.forEach(([a, b], i) => {
      const u = inout(ramp(tt, a, b), 1.7); if (u <= 0) return; const at = k => see(ways[i].getPoint(clamp(k))), l = Array.from({ length: 61 }, (_, j) => at(u * j / 60)); line(X, l, 7 + 7 * all, YEL, A * lerp(0.85, 1, all), { glow: 30 + 60 * all });
      /* the head is fat and hot and thins out behind itself */
      if (tt < b + 0.06) { const o = 1 - ramp(tt, b, b + 0.06); for (let j = 0; j < 22; j++) { const k = j / 22, q = at(u - 0.42 * (1 - k)), w = at(u - 0.42 * (1 - k - 1 / 22)); if (u - 0.42 * (1 - k - 1 / 22) > 0) line(X, [q, w], 6 + 26 * k * k, j > 15 ? '#fff3c4' : YEL, A * o * (0.25 + 0.75 * k), { glow: 34 * k, glowC: YEL }); } dot(X, at(u), 20, '#fffdf2', A * o); }
    });
    /* on the phone the light runs round the rim and never crosses the glass */
    { const g = Q.phone.group, w = 2.22, h = 4.59, r = 0.72, l = [], c = [[-w + r, h - r, PI], [w - r, h - r, PI / 2], [w - r, -h + r, 0], [-w + r, -h + r, -PI / 2]], pt = (x, y) => Pv(where(g, x, y, 0.2)), k = ramp(tt, 29.6, 29.76); if (k > 0) { l.push([-w, -3.1]); c.forEach(([x, y, a]) => { for (let j = 0; j <= 8; j++) l.push([x + Math.cos(a - j / 8 * PI / 2) * r, y + Math.sin(a - j / 8 * PI / 2) * r]); }); l.push([-w, -3.1]); const d = [0]; l.forEach((q, i) => i && d.push(d[i - 1] + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]))); const end = d[d.length - 1] * k, o = []; l.forEach((q, i) => { if (d[i] <= end) o.push(pt(q[0], q[1])); else if (d[i - 1] < end) { const m = (end - d[i - 1]) / (d[i] - d[i - 1]); o.push(pt(lerp(l[i - 1][0], q[0], m), lerp(l[i - 1][1], q[1], m))); } }); line(X, o, 7 + 7 * all, YEL, A * lerp(0.85, 1, Math.max(all, 1 - ramp(tt, 29.76, 30))), { glow: 34 + 60 * all, close: k >= 1 }); if (k < 1) dot(X, o[o.length - 1], 18, '#fffdf2', A); } }
    const pts = [Pv(where(Q.tiles[0].group, 0, 0.36, 0)), Pv(where(Q.leg.anchor)), null];
    [['Tiles', 28.6, 90, 1556, 0, 0, -96], ['Band', 29.1, 90, 392, 0, 0, 34], ['App', 29.6, 1000, 330, 1, 0, 0]].forEach(([s, at, x, y, al], i) => {
      const d = tt - at, o = pts[i]; if (d < 0) return; const k = pop(d, 3, 12), S = 104 * (1 + 0.1 * all), c = new T.Color(BONE).lerp(new T.Color(YEL), clamp(Math.max(Math.exp(-d * 5), all * 1.6))).getStyle(); X.save(); X.translate(x, y); X.scale(lerp(0.6, 1, k), lerp(0.6, 1, k)); say(X, s, 0, 0, S, { w: 800, al, tr: -0.03, a: A * ramp(d, 0, 0.05), c }); X.restore();
      if (o) [d, tt - 30].forEach(e => { if (e > 0 && e < 0.5) line(X, hexOn((a, b) => [o[0] + a, o[1] + b * (i ? 1 : 0.35)], 40 + (i ? 150 : 330) * out(e / 0.5, 3)), 7 * (1 - e * 2) + 1, YEL, A * (1 - e * 2), { close: true, glow: 30 * (1 - e * 2) }); });
    });
  };

  /* ==================== 7. the name ==================== */
  const last = (X, t, tt) => behind(X, ['board'], tt, x => [[0, 13, 3], [0.09, 10.5, 3], [0.2, 8, 2]].forEach(([w, r, lw]) => { const d = tt - 30.5 - w; if (d <= 0 || d > 1.5) return; const k = out(d / 1.4, 3); line(x, hexAt(0, 0, 1.8 + r * k), lw, w ? BONE : YEL, 0.85 * (1 - smooth(ramp(d, 0.25, 1.4))), { close: true, glow: 18 * (1 - k), glowC: YEL }); }));

  /* the last tap is answered by one ring that runs out over the rug */
  const reply = (X, t, tt) => behind(X, ['board', 'step', 'leg'], tt, x => { const d = (tt - 32.5) / 0.7; if (d <= 0 || d >= 1) return; const k = out(d, 1.7), a = 1 - smooth(ramp(d, 0.55, 1)); line(x, hexAt(0, 0, 1.8 + 7.6 * k), lerp(12, 5, k), YEL, a, { close: true, glow: 60 * (1 - 0.6 * k) }); });

  /* ---------- running order ---------- */
  const UNDER = [[4.12, 7.55, boring, ['old']], [20.9, 23.95, gauge], [26, 28.5, five], [32.5, 33.21, reply]], OVER = [[10, 12.1, landing], [13.9, 18, play], [20, 20.56, bars], [20.95, 23.95, curves], [28.5, 30.5, system], [30.5, 32.2, last]];
  const FAST = [[10, 11.75], [14, 14.2], [15, 15.2], [16, 18], [19.95, 20.6], [21, 21.3], [22, 22.3], [26, 26.14], [26.5, 26.64], [27, 27.14], [27.5, 27.64], [28, 28.14]], HITS = [14, 15, 16, 16.5, 17, 17.56, 20, 20.15, 20.3, 26, 26.5, 27, 27.5, 28], WATCH = [[0, 0.5, 0], [-3, 0.5, 3], [3, 0.5, -3]];
  const go = (ctx, W, H, t, list) => {
    const on = list.filter(s => t >= s[0] - 1e-6 && t < s[1] - 1e-6); if (!on.length || !F.shots.length) return; H1 = H / W * 1080; const s = F.shotAt(t), end = Math.max(t, Math.min(t + BLUR, s.to - 1e-4));
    /* how far the picture travels while the shutter is open decides how many copies are needed */
    let far = 0; if (aim(t)) { const p = WATCH.map(Pv); aim(end); WATCH.map(Pv).forEach((q, i) => { if (q && p[i]) far = Math.max(far, Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); }); }
    const N = Math.round(clamp(far / 3, HITS.some(h => t > h - 0.06 && t < h + 0.05) ? 16 : FAST.some(f => t >= f[0] && t < f[1]) ? 12 : 1, 20)), sum = N > 1 ? sheet(0) : null;
    for (let i = 0; i < N; i++) { const tt = N > 1 ? lerp(t, end, (i + 0.5) / N) : t, X = N > 1 ? sheet(1) : ctx; X.save(); unit(X); aim(tt); pose(tt); for (const [, , fn, cover] of on) { X.save(); try { cover ? behind(X, cover, tt, x => fn(x, t, tt)) : fn(X, t, tt); } catch (e) { F.hudError = fn.name + ': ' + e.message; } X.restore(); } X.restore(); if (sum) { sum.globalCompositeOperation = 'lighter'; sum.globalAlpha = 1 / N; sum.drawImage(X.canvas, 0, 0); } for (const c of masks.values()) if (c) spare.push(c); masks.clear(); }
    if (sum) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(sum.canvas, 0, 0); ctx.restore(); }
  };
  /* calm dark ground under the chart and the number, behind every word */
  const ground = (x, W, H, t) => { const o = 0.8 * smooth(ramp(t, 20.95, 21.15)) * (1 - smooth(ramp(t, 22.55, 22.95))); if (o < 0.01) return; const q = x.createLinearGradient(0, H * 0.59, 0, H * 0.78); q.addColorStop(0, 'rgba(6,9,20,0)'); q.addColorStop(0.45, `rgba(6,9,20,${0.45 * o})`); q.addColorStop(1, `rgba(6,9,20,${o})`); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = q; x.fillRect(0, H * 0.59, W, H * 0.41); x.restore(); };
  F.drawHudUnder = (ctx, W, H, t) => { ground(ctx, W, H, t); go(ctx, W, H, t, UNDER); };
  F.drawHud = (ctx, W, H, t) => go(ctx, W, H, t, OVER);
}
