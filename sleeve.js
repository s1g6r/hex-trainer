/* The seated person's leg and arm, and the sleeve they wear.
   A limb is drawn straight along x (s = distance along it, a = angle round it, a = 0 is the front, +z is the outer side)
   and then bent by a chain of small bones, so cloth, knit and tape all bend together. */
{
  const F = Film, T = THREE, PI = Math.PI, { lerp, clamp, smooth } = F, gauss = (x, w) => Math.exp(-x * x / (w * w)), step = (a, b, x) => smooth((x - a) / (b - a));

  /* ---------- noise ---------- */
  const perm = (() => { const r = F.rng(4711), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return Uint8Array.from([...p, ...p]); })();
  const gr = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
  const n3 = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; const f = t => t * t * t * (t * (t * 6 - 15) + 10), u = f(x), v = f(y), w = f(z), p = (i, j, k) => gr(perm[(perm[(perm[(X + i) & 255] + Y + j) & 255] + Z + k) & 255], x - i, y - j, z - k);
    return lerp(lerp(lerp(p(0, 0, 0), p(1, 0, 0), u), lerp(p(0, 1, 0), p(1, 1, 0), u), v), lerp(lerp(p(0, 0, 1), p(1, 0, 1), u), lerp(p(0, 1, 1), p(1, 1, 1), u), v), w);
  };
  /* round soft ridges with wide valleys, the way heavy cloth folds */
  const ridge = n => { const v = 1 - Math.min(1, Math.abs(n) * 2.1); return v * v * (3 - 2 * v) - 0.42; };

  /* ---------- surfaces from heights ---------- */
  const tex = (w, h, data, srgb) => F.paint(w, h, x => { const im = x.createImageData(w, h); im.data.set(data); x.putImageData(im, 0, 0); }, { srgb, repeat: [1, 1] });
  const normalTex = (H, w, h, k) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, nx = -(H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * k, ny = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * k, l = 127.5 / Math.hypot(nx, ny, 1); d[i * 4] = 127.5 + nx * l; d[i * 4 + 1] = 127.5 + ny * l; d[i * 4 + 2] = 127.5 + l; d[i * 4 + 3] = 255; } return tex(w, h, d, false); };
  const greyTex = (H, w, h, f, srgb = true) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const v = f(H[i], i) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } return tex(w, h, d, srgb); };
  /* knitted V stitches, nx by ny on one tile, each a little different; rib = every so many columns sink */
  function knit(nx, ny, seed, { rib = 0, w = 1024, h = 1024, twist = 0.1, fat = 0.27, lean = 0.42 } = {}) {
    const H = new Float32Array(w * h), r = F.rng(seed), J = Float32Array.from({ length: nx * ny * 3 }, () => r() - 0.5), cs = Math.cos(lean), sn = Math.sin(lean);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w * nx, v = y / h * ny, c = Math.floor(u), rv = Math.floor(v); let best = 0;
      for (let dc = -1; dc <= 1; dc++) for (let row = rv - 1; row <= rv + 1; row++) {
        const q = (((row + ny) % ny) * nx + (c + dc + nx) % nx) * 3, py = (v - row - 0.5 - J[q + 1] * 0.07) * 0.86;
        for (let sd = -1; sd <= 1; sd += 2) { const px = u - (c + dc) - 0.5 - sd * 0.25 - J[q] * 0.05, l = -px * sd * sn + py * cs, a = px * cs + py * sn * sd, d = l * l / 0.5 + a * a / (fat * fat); if (d < 1) { const hh = Math.sqrt(1 - d) * (0.86 + J[q + 2] * 0.1) + l * 0.16 + Math.sin((l * 5 + a * sd * 9) * PI) * twist * 0.5 * (1 - d); if (hh > best) best = hh; } }
      }
      if (rib) best *= 0.42 + 0.58 * smooth(Math.sin((u / rib) % 1 * PI) * 1.7);
      H[y * w + x] = best;
    }
    return { H, w, h };
  }
  /* brushed cloth: thousands of short hairs laid over a weave */
  function fibres(w, count, len, seed, { weave = 0, thin = 1.1 } = {}) {
    const r = F.rng(seed), H = new Float32Array(w * w); let D;
    F.paint(w, w, x => { x.fillStyle = '#5a5a5a'; x.fillRect(0, 0, w, w); x.lineCap = 'round';
      if (weave) for (let i = 0; i < weave; i++) for (let j = 0; j < weave; j++) { const k = w / weave, v = (i + j) % 4 < 2 ? 128 : 58; x.fillStyle = `rgba(${v},${v},${v},.55)`; x.beginPath(); x.ellipse((i + 0.5) * k, (j + 0.5) * k, k * 0.62, k * 0.46, 0.7, 0, 7); x.fill(); }
      for (let i = 0; i < count; i++) { const v = 40 + r() * 200, a = r() * PI * 2, l = len * (0.4 + r()), px = r() * w, py = r() * w, b = (r() - 0.5) * l * 0.8; x.strokeStyle = `rgba(${v},${v},${v},${0.18 + r() * 0.4})`; x.lineWidth = thin * (0.6 + r()); for (const ox of [0, w, -w]) for (const oy of [0, w, -w]) { const X = px + ox, Y = py + oy; if (X < -l * 2 || Y < -l * 2 || X > w + l * 2 || Y > w + l * 2) continue; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * l / 2 - Math.sin(a) * b, Y + Math.sin(a) * l / 2 + Math.cos(a) * b, X + Math.cos(a) * l, Y + Math.sin(a) * l); x.stroke(); } }
      D = x.getImageData(0, 0, w, w).data; });
    for (let i = 0; i < w * w; i++) H[i] = D[i * 4] / 255; return { H, w, h: w };
  }
  const webbing = () => { const w = 512, H = new Float32Array(w * w), n = 14; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const u = x / w * n, v = y / w * n, c = Math.floor(u), k = (v + (c % 2) * 0.5) % 1, a = Math.sin((u % 1) * PI), b = Math.sin(k * PI); H[y * w + x] = Math.pow(a, 0.5) * (0.35 + 0.65 * Math.pow(b, 0.45)) + 0.05 * Math.sin((u * 3 + v * 6) * 2 * PI); } return { H, w, h: w }; };
  const speckle = (w, seed, cells) => { const H = new Float32Array(w * w), R = cells / 6.283; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const a = x / w * PI * 2, b = y / w * PI * 2, q = R * (2 + Math.cos(b)) / 2; H[y * w + x] = 0.5 + 0.5 * n3(Math.cos(a) * q * 2 + seed, Math.sin(a) * q * 2, Math.sin(b) * R + seed * 2) + 0.25 * n3(Math.cos(a) * q * 5, Math.sin(a) * q * 5 + seed, Math.sin(b) * R * 2.7); } return { H, w, h: w }; };

  let M; const mats = () => {
    if (M) return M; const N = (s, k) => normalTex(s.H, s.w, s.h, k), v2 = k => new T.Vector2(k, k), at = (t, a, b) => { const c = t.clone(); c.repeat.set(a, b); c.needsUpdate = true; return c; };
    const kn = knit(16, 20, 11), kr = knit(24, 24, 23, { rib: 4 }), kj = knit(10, 12, 37, { fat: 0.29, twist: 0.2 }), ks = knit(24, 26, 51, { rib: 4 }), wo = fibres(1024, 26000, 26, 5, { weave: 64 }), fe = fibres(1024, 42000, 38, 9, { thin: 1.4 }), wb = webbing(), sp = speckle(512, 3, 90), rg = speckle(256, 8, 6), mel = fibres(1024, 9000, 60, 77, { thin: 2.2 });
    const deep = (s, lo, hi = 1) => greyTex(s.H, s.w, s.h, h => lo + (hi - lo) * Math.pow(clamp(h), 0.8)), soft = greyTex(mel.H, 1024, 1024, (h, i) => clamp(0.74 + (h - 0.45) * 0.62 + (wo.H[i] - 0.4) * 0.22)), feltC = greyTex(fe.H, 1024, 1024, h => clamp(0.74 + (h - 0.42) * 1.1)), rough = greyTex(rg.H, 256, 256, h => clamp(0.8 + (h - 0.5) * 0.5), false);
    const nk = N(kn, 9), nr = N(kr, 8), nj = N(kj, 13), ns = N(ks, 8), nw = N(wo, 2.4), nf = N(fe, 2.6), nb = N(wb, 5), nsp = N(sp, 0.8);
    M = {
      wool: F.mat('#4b5064', 0.95, { map: soft, normalMap: nw, normalScale: v2(0.75), sheen: 1, sheenRoughness: 0.55, sheenColor: F.col('#6a769a'), envMapIntensity: 0.55 }), hairDark: F.mat('#4a5068', 0.9, { sheen: 0.7, sheenRoughness: 0.5, sheenColor: F.col('#6a769a'), side: T.DoubleSide, envMapIntensity: 0.5 }),
      hair: F.mat('#978b76', 0.9, { sheen: 0.8, sheenRoughness: 0.5, sheenColor: F.col('#e8dcc4'), side: T.DoubleSide, envMapIntensity: 0.55 }), nap: F.mat('#505872', 0.95, { sheen: 0.8, sheenRoughness: 0.5, sheenColor: F.col('#aab2cc'), side: T.DoubleSide, envMapIntensity: 0.5 }),
      nail: F.mat('#cfa08a', 0.32, { clearcoat: 0.3, clearcoatRoughness: 0.3, side: T.DoubleSide }),
      knit: F.mat('#2a3454', 0.82, { map: deep(kn, 0.3), normalMap: nk, normalScale: v2(1), sheen: 0.8, sheenRoughness: 0.5, sheenColor: F.col('#6d80bd'), envMapIntensity: 0.8 }),
      rib: F.mat('#212a47', 0.85, { map: deep(kr, 0.3), normalMap: nr, normalScale: v2(1), sheen: 0.8, sheenRoughness: 0.5, sheenColor: F.col('#6d80bd'), envMapIntensity: 0.8 }),
      sock: F.mat('#cdbf9f', 0.9, { map: deep(ks, 0.4), normalMap: ns, sheen: 1, sheenRoughness: 0.5, sheenColor: F.col('#fff0d8'), envMapIntensity: 0.6 }),
      jumper: F.mat('#c3b69c', 0.95, { map: deep(kj, 0.42), normalMap: nj, normalScale: v2(1), sheen: 1, sheenRoughness: 0.5, sheenColor: F.col('#f0e4cc'), envMapIntensity: 0.55 }),
      jumperRib: F.mat('#b8ab91', 0.95, { map: deep(ks, 0.42), normalMap: ns, normalScale: v2(1.1), sheen: 1, sheenRoughness: 0.5, sheenColor: F.col('#f0e4cc'), envMapIntensity: 0.55 }),
      felt: F.mat('#8d7a62', 0.97, { map: feltC, normalMap: nf, normalScale: v2(1.5), sheen: 0.55, sheenRoughness: 0.6, sheenColor: F.col('#cfc6b6'), envMapIntensity: 0.5 }), shoeNap: F.mat('#86745d', 0.95, { side: T.DoubleSide, envMapIntensity: 0.4 }),
      lining: F.mat('#c9bda6', 0.98, { map: feltC, normalMap: nf, sheen: 1, sheenRoughness: 0.6, sheenColor: F.col('#fff2da'), envMapIntensity: 0.5 }),
      sole: F.mat('#b5a587', 0.62, { normalMap: at(nsp, 3, 3), normalScale: v2(0.7), roughnessMap: rough, envMapIntensity: 0.7 }),
      thread: F.mat('#d8ccb2', 0.7, { sheen: 0.6, sheenColor: F.col('#ffffff') }), threadDark: F.mat('#39456d', 0.65, { sheen: 0.6, sheenColor: F.col('#8fa0d8') }),
      tape: F.mat('#18203a', 0.5, { normalMap: nsp, normalScale: v2(0.4), roughnessMap: rough, sheen: 0.2, sheenColor: F.col('#8fa0d8') }), web: F.mat('#3a4566', 0.75, { map: deep(wb, 0.35), normalMap: nb, normalScale: v2(0.9), sheen: 0.5, sheenColor: F.col('#8fa0d8') }),
      web2: F.mat('#c9bda6', 0.85, { map: deep(wb, 0.45), normalMap: nb, sheen: 0.6, sheenColor: F.col('#fff2da'), side: T.DoubleSide }),
      poly: F.mat('#1c2338', 0.5, { normalMap: nsp, normalScale: v2(0.5) }), bone: F.mat('#f3ede0', 0.56, { normalMap: at(nsp, 2, 2), normalScale: v2(0.22), roughnessMap: rough, sheen: 0.35, sheenRoughness: 0.4, sheenColor: F.col('#ffffff') }),
      alu: F.mat('#c9ccd2', 0.3, { metalness: 1, anisotropy: 0.75, roughnessMap: rough }), steel: F.mat('#a9aeb9', 0.28, { metalness: 1 }), glass: F.mat('#05070e', 0.09, { clearcoat: 1, clearcoatRoughness: 0.03, roughnessMap: rough }), pit: F.mat('#070a13', 0.7),
      skin: F.mat('#b98c74', 0.58, { normalMap: at(nsp, 3, 3), normalScale: v2(0.4), sheen: 0.4, sheenRoughness: 0.5, sheenColor: F.col('#e8a084'), vertexColors: true })
    };
    const mould = at(nsp, 1, 4); M.bandMat = () => F.mat('#ff5a35', 0.5, { normalMap: mould, normalScale: v2(0.35), clearcoat: 0.18, clearcoatRoughness: 0.4, sheen: 0.35, sheenRoughness: 0.35, sheenColor: F.col('#ffb08f'), emissive: F.col('#ff3a12'), emissiveIntensity: 0.05 });
    return M;
  };

  /* ---------- geometry helpers ---------- */
  /* a sheet of points, smooth shaded. f(u, v, out) for u, v in 0..1. closed = u wraps round. Faces point along (d/du x d/dv) */
  function grid(nu, nv, f, { closed = true, uv = (u, v) => [u, v], f2, skin } = {}) {
    const W = nu + 1, n = W * (nv + 1), g = new T.BufferGeometry(), o = [0, 0, 0];
    const fill = f => {
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { f(closed && i === nu ? 0 : i / nu, j / nv, o); P.set(o, (j * W + i) * 3); }
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (j * W + (i < nu ? i + 1 : closed ? 1 : i)) * 3, b = (j * W + (i > 0 ? i - 1 : closed ? nu - 1 : 0)) * 3, c = ((j < nv ? j + 1 : j) * W + i) * 3, d = ((j > 0 ? j - 1 : 0) * W + i) * 3, ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[d], vy = P[c + 1] - P[d + 1], vz = P[c + 2] - P[d + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z), q = (j * W + i) * 3; if (l < 1e-13) { N[q] = NaN; continue; } N[q] = x / l; N[q + 1] = y / l; N[q + 2] = z / l; }
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = (j * W + i) * 3; if (N[q] === N[q]) continue; const jj = j ? j - 1 : j + 1; let x = 0, y = 0, z = 0; for (let k = 0; k <= nu; k++) { const p = (jj * W + k) * 3; if (N[p] === N[p]) { x += N[p]; y += N[p + 1]; z += N[p + 2]; } } const l = Math.hypot(x, y, z) || 1; N[q] = x / l; N[q + 1] = y / l; N[q + 2] = z / l; }
      return [P, N];
    };
    const [P, N] = fill(f), U = new Float32Array(n * 2), I = new Uint32Array(nu * nv * 6); let k = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const c = uv(i / nu, j / nv); U[(j * W + i) * 2] = c[0]; U[(j * W + i) * 2 + 1] = c[1]; }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; I[k++] = a; I[k++] = a + 1; I[k++] = a + W; I[k++] = a + 1; I[k++] = a + W + 1; I[k++] = a + W; }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1));
    if (f2) { const [Q, O] = fill(f2); for (let i = 0; i < Q.length; i++) { Q[i] -= P[i]; O[i] -= N[i]; } g.morphTargetsRelative = true; g.morphAttributes.position = [new T.BufferAttribute(Q, 3)]; g.morphAttributes.normal = [new T.BufferAttribute(O, 3)]; }
    if (skin) skin(g); return g;
  }
  /* one geometry out of many: [[geometry, matrix], ...] */
  function join(list) {
    let nv = 0, ni = 0; const sk = list.every(([g]) => g.attributes.skinIndex), mo = list.every(([g]) => g.morphAttributes.position); list.forEach(([g]) => { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni), SI = sk && new Uint8Array(nv * 4), SW = sk && new Float32Array(nv * 4), MP = mo && new Float32Array(nv * 3), MN = mo && new Float32Array(nv * 3), m3 = new T.Matrix3(), v = new T.Vector3(); let a = 0, b = 0;
    for (const [g, m] of list) {
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = p.count; if (m) m3.getNormalMatrix(m);
      for (let i = 0; i < c; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); v.toArray(P, (a + i) * 3); v.fromBufferAttribute(n, i); if (m) v.applyMatrix3(m3).normalize(); v.toArray(N, (a + i) * 3); if (u) { U[(a + i) * 2] = u.getX(i); U[(a + i) * 2 + 1] = u.getY(i); } }
      if (sk) { SI.set(g.attributes.skinIndex.array, a * 4); SW.set(g.attributes.skinWeight.array, a * 4); } if (mo) { MP.set(g.morphAttributes.position[0].array, a * 3); MN.set(g.morphAttributes.normal[0].array, a * 3); }
      if (g.index) for (let i = 0; i < g.index.count; i++) I[b++] = g.index.getX(i) + a; else for (let i = 0; i < c; i++) I[b++] = i + a; a += c;
    }
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P, 3)); o.setAttribute('normal', new T.BufferAttribute(N, 3)); o.setAttribute('uv', new T.BufferAttribute(U, 2)); o.setIndex(new T.BufferAttribute(I, 1));
    if (sk) { o.setAttribute('skinIndex', new T.BufferAttribute(SI, 4)); o.setAttribute('skinWeight', new T.BufferAttribute(SW, 4)); } if (mo) { o.morphTargetsRelative = true; o.morphAttributes.position = [new T.BufferAttribute(MP, 3)]; o.morphAttributes.normal = [new T.BufferAttribute(MN, 3)]; } return o;
  }
  /* press all plain meshes under a group into one per material (leaves the listed ones alone) */
  function fuse(root, keep = []) {
    root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map(), gone = []; (function walk(o) { if (keep.includes(o)) return; if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh) { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push([o.geometry, inv.clone().multiply(o.matrixWorld)]); gone.push(o); } o.children.forEach(walk); })(root);
    gone.forEach(o => o.parent.remove(o)); by.forEach((l, m) => root.add(F.mesh(join(l), m))); return root;
  }
  const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = F.mesh(geo, m, x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  /* polyline with rounded corners: [[r, z, radius], ...] */
  const rounded = (pts, seg = 7, len = 0.03) => { const o = [], V = p => new T.Vector2(p[0], p[1]), line = (a, b) => { const n = Math.max(1, Math.round(a.distanceTo(b) / len)); for (let i = 0; i < n; i++) o.push(a.clone().lerp(b, i / n)); }; let from = V(pts[0]); for (let i = 1; i < pts.length - 1; i++) { const p = V(pts[i]), a = V(pts[i - 1]).sub(p), b = V(pts[i + 1]).sub(p), r = Math.min(pts[i][2] == null ? 0.008 : pts[i][2], a.length() * 0.48, b.length() * 0.48), A = p.clone().addScaledVector(a.normalize(), r), B = p.clone().addScaledVector(b.normalize(), r); line(from, A); for (let k = 0; k < seg; k++) { const t = k / seg; o.push(new T.Vector2((1 - t) ** 2 * A.x + 2 * t * (1 - t) * p.x + t * t * B.x, (1 - t) ** 2 * A.y + 2 * t * (1 - t) * p.y + t * t * B.y)); } from = B; } const L = V(pts[pts.length - 1]); line(from, L); o.push(L); return o; };
  /* turned part, axis z. List the profile from the outside bottom, up and in. */
  const turned = (pts, seg = 160, k = 1) => { const p = rounded(pts); return grid(seg, p.length - 1, (u, v, o) => { const q = p[Math.round(v * (p.length - 1))], a = u * PI * 2; o[0] = Math.cos(a) * q.x; o[1] = Math.sin(a) * q.x; o[2] = q.y; }, { uv: (u, v) => [u * 6 * k, v * k] }); };
  /* turned face with a height drawn in: h(r, a) */
  const faced = (r0, r1, nr, na, h) => grid(na, nr, (u, v, o) => { const a = u * PI * 2, r = lerp(r1, r0, v); o[0] = Math.cos(a) * r; o[1] = Math.sin(a) * r; o[2] = h(r, a); });
  const hexR = (r, a) => r * Math.cos(((a + PI / 6) % (PI / 3)) - PI / 6);

  /* ---------- a limb that bends ---------- */
  function rig({ sB, sE, sg, n = 10 }) {
    const root = new T.Group(), L = sE - sB, bones = [new T.Bone()], at = [0]; root.add(bones[0]); for (let k = 1; k <= n; k++) { const b = new T.Bone(); at.push(sB + L * (k - 0.5) / n); b.position.x = at[k] - at[k - 1]; bones[k - 1].add(b); bones.push(b); }
    const tip = new T.Group(); tip.position.x = -at[n]; bones[n].add(tip); root.updateMatrixWorld(true); const skel = new T.Skeleton(bones), morphs = [];
    const weigh = g => { const p = g.attributes.position, I = new Uint8Array(p.count * 4), W = new Float32Array(p.count * 4), sx = g.userData.s; for (let i = 0; i < p.count; i++) { const f = clamp(((sx ? sx[i] : p.getX(i)) - sB) / L) * n, a = Math.min(n, Math.floor(f)), w = f - a; I[i * 4] = a; I[i * 4 + 1] = Math.min(n, a + 1); W[i * 4] = 1 - w; W[i * 4 + 1] = w; } g.setAttribute('skinIndex', new T.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(W, 4)); };
    return { root, tip, weigh,
      wear(g, m) { if (!g.attributes.skinIndex) weigh(g); const o = new T.SkinnedMesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; root.add(o); o.updateMatrixWorld(true); o.bind(skel, new T.Matrix4()); if (g.morphAttributes.position) { o.updateMorphTargets(); morphs.push(o); } return o; },
      bend(th, straight) { for (let k = 1; k <= n; k++) bones[k].rotation.z = sg * th / n; for (const o of morphs) o.morphTargetInfluences[0] = straight; },
      /* where a point beyond the joint ends up, in the root's own axes */
      fk(th, s, y, out) { let a = 0, x = 0, q = 0; for (let k = 1; k <= n; k++) { const d = at[k] - at[k - 1]; x += Math.cos(a) * d; q += Math.sin(a) * d; a += sg * th / n; } const d = s - at[n]; out.x = x + Math.cos(a) * d - Math.sin(a) * y; out.y = q + Math.sin(a) * d + Math.cos(a) * y; return a; } };
  }
  /* round the limb: r(s, a, straight) is the surface */
  const tube = (R, r, s0, s1, nu, nv, scale = 1) => { const f = st => (u, v, o) => { const s = lerp(s0, s1, v), a = u * PI * 2, q = r(s, a, st); o[0] = s; o[1] = Math.cos(a) * q; o[2] = Math.sin(a) * q; }, c = Math.max(1, Math.round(2 * PI * r((s0 + s1) / 2, PI / 2, 0) * scale)); return grid(nu, nv, f(0), { f2: f(1), uv: (u, v) => [u * c, lerp(s0, s1, v) * scale], skin: R.weigh }); };
  /* a raised strip glued on the surface along a closed path p(t) -> [s, a] */
  const strip = (R, r, p, width, high, n, { scale = 2, nw = 22 } = {}) => {
    const S = st => (u, v, o) => { const e = 1e-3, [s, a] = p(u), [s1, a1] = p((u + e) % 1), [s0, a0] = p((u - e + 1) % 1), rr = r(s, a, st); let ds = s1 - s0, da = a1 - a0; if (da > PI) da -= 2 * PI; if (da < -PI) da += 2 * PI; da *= rr; const l = Math.hypot(ds, da) || 1, w = (v - 0.5) * width, x = Math.abs(v * 2 - 1), S = s + da / l * w, A = a - ds / l * w / rr, q = r(S, A, st) + 0.002 + high * Math.sqrt(1 - Math.pow(x, 14)) - (x > 0.98 ? 0.006 : 0); o[0] = S; o[1] = Math.cos(A) * q; o[2] = Math.sin(A) * q; };
    return grid(n, nw, S(0), { f2: S(1), uv: (u, v) => [u * Math.round(5 * scale), v * width * scale], skin: R.weigh });
  };
  /* loose hairs standing off the cloth */
  const fuzz = (R, r, s0, s1, count, len, seed, worn = [9, 9]) => {
    const q = F.rng(seed), P = [], N = [], I = [], D = [], S = [];
    for (let i = 0; i < count; i++) {
      const s = lerp(s0, s1, q()), a = q() * PI * 2, d = q() * PI * 2, l = len * (0.35 + q() * q() * 1.6), up = 0.25 + q() * 0.8, cu = (q() - 0.5) * 2.4, w = 0.0007 + q() * 0.0007, b = P.length / 3, ca = Math.cos(a), sa = Math.sin(a), A = r(s, a, 0), B = r(s, a, 1) - A; if (s > worn[0] - 0.05 && s < worn[1] + 0.05) continue;
      for (let k = 0; k < 4; k++) { const t = k / 3, h = A + l * up * Math.sin(t * 1.5) * 0.7, dd = d + cu * t, ww = w * (1 - t * 0.7); for (const sd of [-1, 1]) { const px = Math.cos(dd) * l * t - Math.sin(dd) * ww * sd, py = Math.sin(dd) * l * t + Math.cos(dd) * ww * sd; P.push(s + px, ca * h - sa * py, sa * h + ca * py); N.push(0, ca, sa); D.push(0, ca * B, sa * B); S.push(s); } if (k) I.push(b + k * 2 - 2, b + k * 2 - 1, b + k * 2, b + k * 2 - 1, b + k * 2 + 1, b + k * 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.morphTargetsRelative = true; g.morphAttributes.position = [new T.Float32BufferAttribute(D, 3)]; g.morphAttributes.normal = [new T.BufferAttribute(new Float32Array(P.length), 3)]; g.userData.s = S; R.weigh(g); return g;
  };
  /* the same for a still shape: hairs rooted on its own points */
  const nap = (g, count, len, seed) => { const q = F.rng(seed), p = g.attributes.position, n = g.attributes.normal, P = [], N = [], I = [], a = new T.Vector3(), b = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3(), v = new T.Vector3(); for (let i = 0; i < count; i++) { const k = Math.floor(q() * p.count); a.fromBufferAttribute(p, k); b.fromBufferAttribute(n, k); x.set(q() - 0.5, q() - 0.5, q() - 0.5).cross(b).normalize(); y.crossVectors(b, x); const l = len * (0.35 + q() * q() * 1.6), up = 0.25 + q() * 0.8, cu = (q() - 0.5) * 2.4, w = 0.0007 + q() * 0.0007, o = P.length / 3; for (let j = 0; j < 4; j++) { const t = j / 3; for (const s of [-1, 1]) { v.copy(a).addScaledVector(x, Math.cos(cu * t) * l * t - Math.sin(cu * t) * w * s * (1 - t * 0.7)).addScaledVector(y, Math.sin(cu * t) * l * t + Math.cos(cu * t) * w * s * (1 - t * 0.7)).addScaledVector(b, l * up * Math.sin(t * 1.5) * 0.7); P.push(v.x, v.y, v.z); N.push(b.x, b.y, b.z); } if (j) I.push(o + j * 2 - 2, o + j * 2 - 1, o + j * 2, o + j * 2 - 1, o + j * 2 + 1, o + j * 2); } } const r = new T.BufferGeometry(); r.setAttribute('position', new T.Float32BufferAttribute(P, 3)); r.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); r.setAttribute('uv', new T.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); r.setIndex(I); return r; };
  /* small stitches from a list of [point, direction, up] */
  const bead = new T.SphereGeometry(1, 8, 6);
  const stitches = (list, l, w) => { const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(); return join(list.map(([p, d, u]) => { X.set(...d).normalize(); Z.set(...u).normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); return [bead, new T.Matrix4().makeBasis(X.clone().multiplyScalar(l / 2), Y.clone().multiplyScalar(w), Z.clone().multiplyScalar(w * 0.8)).setPosition(...p)]; })); };
  const screw = () => faced(0, 0.032, 16, 48, (r, a) => 0.014 * (1 - Math.pow(r / 0.032, 6)) - 0.012 * (1 - step(0.0125, 0.015, hexR(r, a))));

  /* ---------- the sleeve: knit, straps, housing, spool, gauge, band ---------- */
  function sleeve(R, o) { /* o: r surface, s0 s1 ends, m0 m1 the flexing middle, hub and tie positions, k size of the device, cap = angle of the kneecap side */
    const m = mats(), { r, s0, s1, hub: sh, tie: st, k, m0, m1 } = o, { root, tip } = R;
    R.wear(tube(R, r, s0, m0, 240, 120, 1.25), m.knit); R.wear(tube(R, r, m0, m1, 240, 260, 1.25), m.rib); R.wear(tube(R, r, m1, s1, 240, 120, 1.25), m.knit);
    R.wear(fuzz(R, r, s0 + 0.03, s1 - 0.03, 22000, 0.022, 31), m.nap);
    /* rolled ends */
    const lip = (s, d) => { const g = grid(240, 16, (u, v, q) => { const a = u * PI * 2, b = v * PI * 1.5 - 0.3, c = r(s, a, 0) - 0.03 + Math.cos(b) * 0.032; q[0] = s + d * Math.sin(b) * 0.03; q[1] = Math.cos(a) * c; q[2] = Math.sin(a) * c; }, { uv: (u, v) => [u * 7, v * 0.12], skin: R.weigh }); if (d < 0) { const i = g.index.array, n = g.attributes.normal.array; for (let q = 0; q < i.length; q += 3) { const t = i[q]; i[q] = i[q + 1]; i[q + 1] = t; } for (let q = 0; q < n.length; q++) n[q] *= -1; } return [g]; };
    R.wear(join([lip(s0, -1), lip(s1, 1)]), m.knit);
    /* welded seams */
    const round = s => t => [s, t * PI * 2];
    R.wear(join([[strip(R, r, round(m0), 0.11 * k, 0.008, 200)], [strip(R, r, round(m1), 0.11 * k, 0.008, 200)], [strip(R, r, t => [lerp(m0, m1, 0.5) + Math.cos(t * 2 * PI) * (m1 - m0) * 0.33, o.cap + Math.sin(t * 2 * PI) * 0.8], 0.1 * k, 0.009, 220)]]), m.tape);
    R.wear(join([[strip(R, r, round(s0 + 0.13 * k), 0.028 * k, 0.006, 200)], [strip(R, r, round(s1 - 0.13 * k), 0.028 * k, 0.006, 200)]]), m.bone);
    /* webbing straps with a buckle and a loose tail */
    function strap(into, s, w, ab) {
      const g = new T.Group(), rr = a => r(s, a, 0), c = rounded([[0, -w / 2, 0], [0.026, -w / 2, 0.012], [0.026, w / 2, 0.012], [0, w / 2, 0]], 5, 0.03);
      const loop = (a0, a1, lift, tail) => { const full = a1 - a0 > 6.2; return grid(full ? 180 : 60, c.length - 1, (u, v, q) => { const a = lerp(a0, a1, u), p = c[Math.round(v * (c.length - 1))], h = rr(a) + p.x + 0.002 + lift + tail * u * u * u; q[0] = s + p.y; q[1] = Math.cos(a) * h; q[2] = Math.sin(a) * h; }, { closed: full, uv: (u, v) => [v * w * 3.2, u * (a1 - a0) * rr(0) * 3.2] }); };
      g.add(F.mesh(loop(ab, ab + PI * 2, 0, 0), m.web), F.mesh(loop(ab + 0.02, ab + 0.7, 0.03, 0.05), m.web));
      const sq = (S, x, y, w, h, r) => { S.moveTo(x - w / 2 + r, y - h / 2); S.lineTo(x + w / 2 - r, y - h / 2); S.quadraticCurveTo(x + w / 2, y - h / 2, x + w / 2, y - h / 2 + r); S.lineTo(x + w / 2, y + h / 2 - r); S.quadraticCurveTo(x + w / 2, y + h / 2, x + w / 2 - r, y + h / 2); S.lineTo(x - w / 2 + r, y + h / 2); S.quadraticCurveTo(x - w / 2, y + h / 2, x - w / 2, y + h / 2 - r); S.lineTo(x - w / 2, y - h / 2 + r); S.quadraticCurveTo(x - w / 2, y - h / 2, x - w / 2 + r, y - h / 2); return S; };
      const sH = sq(new T.Shape(), 0, 0, w + 0.12 * k, 0.24 * k, 0.05 * k); for (const y of [-0.052, 0.052]) sH.holes.push(sq(new T.Path(), 0, y * k, w + 0.01, 0.06 * k, 0.014));
      const b = F.mesh(new T.ExtrudeGeometry(sH, { depth: 0.022, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelOffset: -0.012, bevelSegments: 6, curveSegments: 10 }), m.poly), h = rr(ab) + 0.024; b.position.set(s, Math.cos(ab + 0.02) * h, Math.sin(ab + 0.02) * h); b.rotation.x = ab + 0.02 - PI / 2; g.add(b); into.add(fuse(g));
    }
    strap(root, sh, 0.34 * k, o.buckle); strap(tip, st, 0.3 * k, o.buckle);

    /* the housing. z points away from the limb */
    const hub = new T.Group(), q0 = r(sh, PI / 2, 0), hz = q0 - 0.02; hub.position.set(sh, 0, hz); hub.scale.setScalar(k); root.add(hub); const anchor = new T.Object3D(); anchor.position.z = 0.32; hub.add(anchor);
    { /* soft skirt that carries it down on to the cloth */
      const low = (x, y) => { const Y = y * k, a = Math.atan2(Math.sqrt(Math.max(0.02, q0 * q0 - Y * Y)), Y), q = r(sh + x * k, a, 0) + 0.012; return (Math.sqrt(Math.max(0.01, q * q - Y * Y)) - hz) / k; };
      hub.add(F.mesh(grid(200, 26, (u, v, q) => { const a = u * PI * 2, w = 1 - v, rr = lerp(0.55, 0.7, Math.pow(w, 0.75)), x = Math.cos(a) * rr, y = Math.sin(a) * rr; q[0] = x; q[1] = y; q[2] = lerp(low(x, y) - (w > 0.97 ? 0.02 : 0), 0.05, Math.pow(1 - smooth(w), 1.6)); }, { uv: (u, v) => [u * 8, v] }), m.tape));
      const li = []; for (let i = 0; i < 74; i++) { const a = i / 74 * PI * 2, x = Math.cos(a) * 0.668, y = Math.sin(a) * 0.668, e = 0.02, x1 = x - y * e, y1 = y + x * e, z = low(x, y), y2 = y * 1.03; li.push([[x, y, z + 0.018], [x1 - x, y1 - y, low(x1, y1) - z], [0, -(low(x, y2) - z) / (y2 - y || 1), 1]]); } hub.add(F.mesh(stitches(li, 0.04, 0.007), m.threadDark));
    }
    hub.add(F.mesh(turned([[0.5, 0.02, 0], [0.575, 0.03, 0.02], [0.575, 0.088, 0.012], [0.5, 0.092, 0]]), m.bone));
    hub.add(F.mesh(turned([[0.505, 0.06, 0], [0.505, 0.22, 0]]), m.pit));
    hub.add(F.mesh(turned([[0.5, 0.186, 0], [0.578, 0.19, 0.012], [0.583, 0.232, 0.03], [0.545, 0.3, 0.05], [0.522, 0.309, 0.003], [0.52, 0.304, 0.001], [0.515, 0.306, 0.001], [0.513, 0.313, 0.003], [0.488, 0.322, 0.012], [0.483, 0.306, 0.004], [0.47, 0.306, 0]], 200), m.bone));
    hub.add(F.mesh(turned([[0.485, 0.30, 0], [0.482, 0.311, 0.003], [0.388, 0.311, 0.003], [0.385, 0.3, 0]], 200), m.glass));
    hub.add(F.mesh(turned([[0.39, 0.3, 0], [0.389, 0.322, 0.006], [0.352, 0.324, 0.008], [0.343, 0.29, 0.01], [0.343, 0.17, 0.01], [0.1, 0.168, 0]], 200, 1.5), m.alu));
    /* spool: a machined cap over the wound band */
    const spool = new T.Group(); hub.add(spool);
    const RC = 0.236, holes = Array.from({ length: 6 }, (_, i) => [Math.cos(i * PI / 3) * 0.142, Math.sin(i * PI / 3) * 0.142]);
    spool.add(F.mesh(faced(0, RC, 210, 720, (q, a) => {
      let z = 0.318; const x = Math.cos(a) * q, y = Math.sin(a) * q, kn = 0.004 * Math.pow(Math.abs(Math.sin(a * 45)), 0.8);
      z -= 0.0007 * (0.5 + 0.5 * Math.cos(q * 2 * PI / 0.0052)) * step(0.075, 0.085, q); z -= 0.03 * Math.pow(clamp((q - (RC - 0.03 - kn)) / 0.03), 2.2); if (q > RC - 0.0005) z -= 0.1;
      z -= 0.012 * step(0.074, 0.079, q) * (1 - step(0.088, 0.093, q)); z -= 0.007 * step(0.196, 0.2, q) * (1 - step(0.204, 0.208, q));
      for (const [hx, hy] of holes) { const d = Math.hypot(x - hx, y - hy); if (d < 0.045) z -= 0.012 * (1 - step(0.03, 0.041, d)) + 0.05 * (1 - step(0.0225, 0.0265, d)); }
      z += 0.01 * (1 - step(0.062, 0.07, q)); z -= 0.045 * (1 - step(0.028, 0.032, hexR(q, a))); return z;
    }), m.alu)); add(spool, turned([[RC - 0.012, 0.19, 0], [RC - 0.012, 0.29, 0]]), m.steel);
    const bandM = m.bandMat(), coil = F.mesh(faced(0.2, 0.332, 90, 360, (q, a) => { const p = 0.0215, x = (q - 0.2 - a / (2 * PI) * p) / p, y = x - Math.floor(x); return 0.262 + 0.02 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(y * 2 - 1), 3.5))) - (q > 0.3315 ? 0.09 : 0); }), bandM); spool.add(coil); fuse(spool, [coil]);
    /* ten lights */
    const SEG = 10, sw = 0.41, seg = new T.Shape(), ra = 0.414, rb = 0.458, rm = (ra + rb) / 2, h2 = sw / 2; for (let i = 0; i <= 14; i++) { const a = lerp(-h2, h2, i / 14); seg[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rb, Math.sin(a) * rb); } seg.quadraticCurveTo(Math.cos(h2 + 0.05) * rm, Math.sin(h2 + 0.05) * rm, Math.cos(h2) * ra, Math.sin(h2) * ra); for (let i = 13; i >= 0; i--) { const a = lerp(-h2, h2, i / 14); seg.lineTo(Math.cos(a) * ra, Math.sin(a) * ra); } seg.quadraticCurveTo(Math.cos(h2 + 0.05) * rm, -Math.sin(h2 + 0.05) * rm, Math.cos(h2) * rb, -Math.sin(h2) * rb);
    const lm = F.mat('#16140e', 0.35, { emissive: F.col('#ffffff'), emissiveIntensity: 1, clearcoat: 0.6, clearcoatRoughness: 0.15 }); lm.onBeforeCompile = s => { s.vertexShader = 'varying vec2 vL;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = vec2((length(position.xy) - 0.436) / 0.027, atan(position.y, position.x) / 0.23);'); s.fragmentShader = 'varying vec2 vL;\n' + s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', 'float q = vL.x * vL.x, w = vL.y * vL.y; totalEmissiveRadiance *= vColor * (0.55 + 0.75 * (1. - q) * (1. - w * w));'); };
    const lights = new T.InstancedMesh(new T.ExtrudeGeometry(seg, { depth: 0.002, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 4, curveSegments: 6 }), lm, SEG), c = new T.Color(), mx = new T.Matrix4(); lights.frustumCulled = false; lights.receiveShadow = true; hub.add(lights);
    for (let i = 0; i < SEG; i++) { mx.makeRotationZ(o.gauge - i * 0.555).setPosition(0, 0, 0.3095); lights.setMatrixAt(i, mx); lights.setColorAt(i, c.set('#000')); }
    const glow = F.mat('#17130a', 0.4, { emissive: F.col('#ffd21f'), emissiveIntensity: 0 }); hub.add(F.mesh(join([[new T.TorusGeometry(0.3885, 0.0045, 10, 200), new T.Matrix4().makeTranslation(0, 0, 0.314)], [new T.TorusGeometry(0.508, 0.012, 10, 200), new T.Matrix4().makeTranslation(0, 0, 0.138)]]), glow));
    /* the arm that guides the band out, swinging round the housing to face the other cuff */
    const guide = new T.Group(), BZ = 0.138, sc = screw(); hub.add(guide);
    for (const y of [-1, 1]) { const g = F.pill(0.34, 0.17, 0.05, 0.05, 0.014); g.rotateX(PI / 2); add(guide, g, m.poly, 0.66, y * 0.222, BZ); add(guide, sc, m.steel, 0.765, y * 0.246, BZ, -y * PI / 2).scale.setScalar(0.9); }
    for (const z of [-0.063, 0.063]) add(guide, new T.CylinderGeometry(0.026, 0.026, 0.4, 40), m.steel, 0.765, 0, BZ + z); for (const z of [0.075, -0.07]) add(guide, F.pill(0.12, 0.44, 0.022, 0.01, 0.008), m.poly, 0.6, 0, BZ + z); fuse(guide);
    /* where it ends: a clamp that turns on a post */
    const clampG = new T.Group(), CZ = 0.085; clampG.position.set(st, 0, r(st, PI / 2, 0) + 0.02); clampG.scale.setScalar(k); tip.add(clampG);
    add(clampG, turned([[0.21, 0, 0], [0.2, 0.03, 0.012], [0.09, 0.034, 0.004], [0.088, 0.05, 0.003], [0, 0.05, 0]]), m.poly); add(clampG, F.pill(0.34, 0.46, 0.045, 0.07, 0.012), m.bone, -0.05, 0, CZ + 0.055); add(clampG, F.pill(0.34, 0.46, 0.03, 0.07, 0.012), m.bone, -0.05, 0, CZ - 0.045);
    add(clampG, faced(0, 0.075, 60, 90, (q, a) => 0.02 * (1 - Math.pow(q / 0.075, 8)) - 0.004 * step(0.05, 0.053, q) * (1 - step(0.058, 0.061, q)) - 0.014 * (1 - step(0.022, 0.026, hexR(q, a)))), m.alu, 0, 0, CZ + 0.076); for (const y of [-0.165, 0.165]) add(clampG, sc, m.steel, -0.15, y, CZ + 0.076).scale.setScalar(0.8); fuse(clampG);
    /* side hinge: two arms and a stacked pivot, riding under the band */
    const hinge = new T.Group(), armB = new T.Group(); root.add(hinge); { const z = r((m0 + m1) / 2, PI / 2, 0) + 0.012, len = (m1 - m0) * 0.5 + 0.12, ag = F.pill(len, 0.17 * k, 0.03, 0.08 * k, 0.01); add(hinge, ag, m.poly, -len / 2 + 0.05, 0, z); add(armB, ag, m.poly, len / 2 - 0.05, 0, z + 0.012); add(hinge, turned([[0.2, 0, 0], [0.2, 0.05, 0.014], [0.13, 0.056, 0.004], [0.125, 0.07, 0.008], [0.085, 0.072, 0.004], [0.08, 0.06, 0.002], [0, 0.06, 0]]), m.poly, 0, 0, z).scale.set(k, k, 0.8); add(hinge, faced(0, 0.078, 60, 120, q => 0.012 * (1 - Math.pow(q / 0.078, 10)) - 0.0006 * Math.cos(q * 1200)), m.alu, 0, 0, z + 0.05).scale.set(k, k, 1); hinge.add(armB); fuse(armB); fuse(hinge, [armB]); }

    /* the band, rebuilt whenever something moves: a flat strip with six moulded ribs along it */
    const NS = 110, prof = []; { const top = [], n = 60, edge = s => Array.from({ length: 9 }, (_, i) => { const a = (i + 0.5) / 9 * PI; return [s * (0.93 + 0.07 * Math.sin(a)), s * Math.cos(a) * 0.97]; }); for (let i = 0; i <= n; i++) { const x = lerp(-0.93, 0.93, i / n); top.push([x, 1 - (Math.abs(x) < 0.91 ? 0.26 * (1 - Math.pow(Math.abs(Math.cos(x * 5.5 * PI)), 0.7)) : 0)]); } prof.push(...top, ...edge(1), ...top.slice().reverse().map(([x]) => [x, -1]), ...edge(-1)); }
    const NP = prof.length, W = NP + 1, bg = new T.BufferGeometry(), BP = new Float32Array(W * (NS + 1) * 3), BN = new Float32Array(BP.length), BU = new Float32Array(W * (NS + 1) * 2), BI = []; for (let j = 0; j <= NS; j++) for (let i = 0; i <= NP; i++) { const a = j * W + i; BU[a * 2] = i / NP * 2; BU[a * 2 + 1] = j / NS * 3; if (j < NS && i < NP) BI.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    bg.setIndex(BI); bg.setAttribute('position', new T.BufferAttribute(BP, 3)); bg.setAttribute('normal', new T.BufferAttribute(BN, 3)); bg.setAttribute('uv', new T.BufferAttribute(BU, 2)); const band = F.mesh(bg, bandM); band.frustumCulled = false; root.add(band);
    const E = { x: 0, y: 0 }, PX = new Float32Array((NS + 1) * 3), RO = new Float32Array(NS + 1), base = F.col('#ff5a35'), pale = F.col('#ff7a52'), Y = F.col('#ffd21f'), FC = new T.Color(), z0 = hz + BZ * k, z1 = r(st, PI / 2, 0) + 0.02 + CZ * k, PZ = 1; let wa, wb, wc, wu, la, lb, lc;
    function drawBand(th, open, lv, pull, tilt) {
      const ang = R.fk(th, st, 0, E), dx = E.x - sh, dy = E.y, D = Math.hypot(dx, dy), dir = Math.atan2(dy, dx), cx = dx / D, cy = dy / D, tight = lv / 10, tug = Math.max(0, pull); guide.rotation.z = dir; clampG.rotation.z = dir - ang;
      const a0 = 0.45 * k, a1 = 0.79 * k, b1 = D - 0.24 * k, b0 = D - 0.02 * k, slack = clamp(Math.pow(1 - tight, 1.35) * (1 - 0.55 * open) - pull * 0.52, 0, 1.35), free = b1 - a1, down = cy * Math.sin(tilt) - cx * Math.cos(tilt) > 0 ? -1 : 1, nx = cy * down, ny = -cx * down; /* n = sideways, on the side that hangs down */
      const w = (0.178 - 0.022 * tight - 0.008 * tug) * k, h = (0.036 - 0.009 * tight - 0.004 * tug) * k * PZ;
      for (let j = 0; j <= NS; j++) { const d = j < 8 ? lerp(a0, a1, j / 8) : j > NS - 8 ? lerp(b1, b0, (j - NS + 8) / 8) : lerp(a1, b1, (j - 8) / (NS - 16)), t = clamp((d - a1) / free), b = Math.pow(4 * t * (1 - t), 1.6), q = b * slack * free, sag = q * 0.2 + Math.sin(t * PI * 3 + 0.6) * q * 0.035; PX[j * 3] = sh + cx * d + nx * sag; PX[j * 3 + 1] = cy * d + ny * sag; PX[j * 3 + 2] = lerp(z0, z1, smooth(t)) + q * 0.17; RO[j] = -b * slack * 0.75 * down * (1 + 0.3 * Math.sin(t * PI * 2)); }
      for (let j = 0; j <= NS; j++) {
        const a = Math.max(0, j - 1) * 3, b = Math.min(NS, j + 1) * 3; let tx = PX[b] - PX[a], ty = PX[b + 1] - PX[a + 1], tz = PX[b + 2] - PX[a + 2], l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
        const wl = Math.hypot(tx, ty), wx = -ty / wl, wy = tx / wl, ux = -tz * wy, uy = tz * wx, uz = tx * wy - ty * wx, cr = Math.cos(RO[j]), sr = Math.sin(RO[j]), Wx = wx * cr + ux * sr, Wy = wy * cr + uy * sr, Wz = uz * sr, Ux = ux * cr - wx * sr, Uy = uy * cr - wy * sr, Uz = uz * cr;
        for (let i = 0; i <= NP; i++) { const p = prof[i % NP], p0 = prof[(i + NP - 1) % NP], p1 = prof[(i + 1) % NP], x = p[0] * w, y = p[1] * h, ex = (p1[0] - p0[0]) * w, ey = (p1[1] - p0[1]) * h, el = Math.hypot(ex, ey) || 1, nX = -ey / el, nY = ex / el, q = (j * W + i) * 3; BP[q] = PX[j * 3] + Wx * x + Ux * y; BP[q + 1] = PX[j * 3 + 1] + Wy * x + Uy * y; BP[q + 2] = PX[j * 3 + 2] + Wz * x + Uz * y; BN[q] = Wx * nX + Ux * nY; BN[q + 1] = Wy * nX + Uy * nY; BN[q + 2] = Wz * nX + Uz * nY; }
      }
      bg.attributes.position.needsUpdate = bg.attributes.normal.needsUpdate = true; bandM.color.copy(base).lerp(pale, tight * 0.6 + tug * 0.3); const cs = lerp(0.9, 1, tight); coil.scale.set(cs, cs, 1);
      const e = o.sE - o.sB; hinge.position.x = o.sB + (th > 1e-3 ? e / th * Math.tan(th / 2) : e / 2); armB.rotation.z = o.sg * th; /* the hinge sits where the two halves of the limb would meet */
      hub.rotation.set(0, pull * 0.035 * cx, pull * -0.02); hub.position.x = sh + pull * 0.018 * cx; hub.position.y = pull * 0.018 * cy;
    }
    return { anchor, set(th, open, { level = 3, pull = 0, flash = 0, flashColor = '#ffd21f', spin = 0 }, tilt = 0) {
      level = clamp(level, 0, 10); pull = clamp(pull, -1, 1); if (th !== wa || level !== wb || pull !== wc || tilt !== wu) { drawBand(th, open, level, pull, tilt); wa = th; wb = level; wc = pull; wu = tilt; } spool.rotation.z = spin;
      if (level !== la || flash !== lb || flashColor !== lc) { la = level; lb = flash; if (flashColor !== lc) FC.set(lc = flashColor); for (let i = 0; i < SEG; i++) { const on = clamp(level - i); c.copy(Y).multiplyScalar(0.012 + on * 1.75); c.r += FC.r * flash * 3; c.g += FC.g * flash * 3; c.b += FC.b * flash * 3; lights.setColorAt(i, c); } lights.instanceColor.needsUpdate = true; glow.emissive.copy(FC); glow.emissiveIntensity = flash * 5; }
    } };
  }

  /* ---------- trousers ---------- */
  /* the leg in s: thigh from 0, knee bends from sB to sE, then hem and ankle */
  const LEG = { sB: 4.045, sE: 5.545, sg: -1, hem: 8.02, ankle: 8.72 }, MID = (LEG.sB + LEG.sE) / 2;
  const under = (s, a, st) => { const front = Math.cos(a); return 0.83 - 0.15 * step(1.2, 4.2, s) - 0.05 * step(5.4, 7.2, s) + gauss(s - MID, 0.62) * (1 - st) * 0.17 * Math.pow(Math.max(0, front), 1.5) + gauss(s - 6.35, 0.75) * 0.05 * (0.5 - 0.5 * front); };
  /* cloth squeezed by the sleeve: thin inside it, piled up in rolls where it comes out */
  const squeeze = (q, inner, s, ca, sa, worn, seed, size) => { const deep = Math.min(s - worn[0], worn[1] - s); if (deep > 0) return lerp(q, inner - 0.03, step(0, 0.1, deep)); const f = -deep, am = Math.exp(-f * 1.9 / size), e = s < worn[0] ? worn[0] : worn[1]; return q - 0.075 * size * Math.exp(-f * 14) + am * step(0, 0.16, f) * size * (0.05 + 0.075 * ridge(n3(ca * 0.7 + seed, sa * 0.7 + e, Math.pow(f / size + 0.05, 0.75) * 2.6 + ca * 0.5 + sa * 0.3))); };
  const trouser = (seed, worn, hem) => (s, a, st) => {
    const ca = Math.cos(a), sa = Math.sin(a), n = (f, g, o) => n3(ca * f + seed + o, sa * f + seed * 1.7, s * g + o * 3.1), inner = under(s, a, st), down = Math.max(0, -ca); let q = lerp(inner + 0.05, 0.68, step(5.6, 7.4, s) * 0.8);
    q += (0.09 * down * down + 0.03 * n(0.7, 0.5, 9)) * (1 - 0.6 * step(3.6, 4.6, s)) + 0.03 * n(1.1, 0.9, 4) + st * 0.13 * down * down * step(5.4, 6.4, s); /* cloth hangs under the limb */
    /* folds that run from the knee up to the seat */
    q += 0.075 * ridge(n3(ca * 1.2 + seed, sa * 1.2 + s * 0.5, s * 0.4 + seed)) * (0.35 + 0.65 * down) * (1 - step(3.4, 4.4, s) * 0.7) ;
    { const tw = a + s * 0.35 + seed, am = step(4.9, 6.4, s); q += am * 0.055 * ridge(n3(Math.cos(tw) * 1.5 + seed, Math.sin(tw) * 1.5, s * 0.33)) * (0.75 + 0.25 * step(0, 0.3, Math.abs(ca))); q += (1 - am) * 0.05 * ridge(n3(Math.cos(a - s * 0.5) * 1.7, Math.sin(a - s * 0.5) * 1.7 + seed, s * 0.3)); }
    /* the back of the knee crushes when bent, with folds fanning to the sides; the front pulls flat */
    if (!worn) { const w = gauss(s - MID, 0.75), back = smooth((0.35 - ca) / 1.1); q += (1 - st * 0.75) * w * back * 0.1 * ridge(n3(ca * 0.9 + seed, sa * 0.9, (s - MID) * (3.0 - 0.8 * ca) + seed * 2)) + w * 0.05 * st * ridge(n(1.2, 2.6, 7)) + 0.045 * gauss(s - MID - 1.0, 0.7) * ridge(n3(ca * 1.2, sa * 1.2 + s * 0.9, s * 1.6 + seed)); }
    else q = squeeze(q, inner, s, ca, sa, worn, seed, 1);
    /* the hem breaks over the shoe */
    const h = hem - s; if (h < 1.7) { const am = step(1.7, 0.5, h) * step(0.02, 0.22, h); q += am * 0.08 * ridge(n3(ca * 0.7 + seed * 3, sa * 0.7, s * 1.7 + ca * 0.5 + seed)) + 0.02 * step(0.3, 0, h) + 0.09 * step(0.5, 0, h) * n(1.3, 0.2, 2); }
    /* a soft pressed crease down the front, and the outer seam */
    return q + 0.02 * gauss(sa, 0.07) * step(4.9, 6, s) - 0.009 * gauss(ca + 0.02, 0.012) + 0.006 * step(0, 0.03, ca + 0.02) * (1 - step(0.09, 0.12, ca + 0.02)); };
  function dress(R, r, hem, seed, worn) {
    const m = mats(); R.wear(tube(R, r, 0, hem, 300, 520, 1), m.wool); R.wear(fuzz(R, r, 0.6, hem, worn ? 16000 : 20000, 0.04, seed, worn), m.hairDark);
    /* turned hem: over the edge and up inside */
    const inn = st => (u, v, o) => { const a = u * PI * 2, k = v * 0.7, t = Math.min(1, k / 0.05), q = r(hem - Math.max(0, k - 0.05), a, st) - 0.035 * (1 - Math.cos(t * PI)) / 2; o[0] = hem + (t < 1 ? Math.sin(t * PI) * 0.018 : 0.05 - k); o[1] = Math.cos(a) * q; o[2] = Math.sin(a) * q; };
    R.wear(grid(300, 60, inn(0), { f2: inn(1), uv: (u, v) => [u * 5, v], skin: R.weigh }), m.wool);
  }

  /* ---------- the slipper-shoe: standing on y = 0, ankle over x = 0, toes to +x, outer side +z ---------- */
  const ANKLE = 0.62, sprint = new T.CatmullRomCurve3([[-0.74, 0.02], [-0.62, 0.27], [-0.25, 0.345], [0.25, 0.36], [0.72, 0.455], [1.1, 0.5], [1.45, 0.42], [1.73, 0.2], [1.835, -0.08], [1.74, -0.33], [1.42, -0.455], [1.02, -0.45], [0.55, -0.34], [0.1, -0.29], [-0.32, -0.31], [-0.64, -0.24]].map(([x, z]) => new T.Vector3(x, 0, z)), true, 'centripetal').getSpacedPoints(240).map(p => [p.x, p.z]), spring = x => 0.13 * Math.pow(clamp((x - 1.0) / 0.85), 2) + 0.03 * Math.pow(clamp((-0.4 - x) / 0.4), 2);
  const out = (u, d, o) => { const n = 240, f = u * n, i = Math.floor(f) % n, k = f - Math.floor(f), a = sprint[i], b = sprint[(i + 1) % n], p = sprint[(i + n - 1) % n], q = sprint[(i + 2) % n], tx = lerp(b[0] - p[0], q[0] - a[0], k), tz = lerp(b[1] - p[1], q[1] - a[1], k), l = Math.hypot(tx, tz); o[0] = lerp(a[0], b[0], k) - tz / l * d; o[1] = lerp(a[1], b[1], k) + tx / l * d; return o; };
  function foot() {
    const m = mats(), g = new T.Group(), n = 240, t2 = [0, 0], c2 = [0, 0], C = [0, 0, 0];
    /* sole: rounded rubber wall with a fine groove */
    const sp = rounded([[-0.6, 0.012, 0], [-0.09, 0, 0.05], [0.005, 0.035, 0.05], [0.028, 0.1, 0.03], [0.02, 0.108, 0.002], [0.02, 0.12, 0.002], [0.03, 0.128, 0.01], [0.022, 0.225, 0.02], [-0.06, 0.232, 0]], 6, 0.03);
    g.add(F.mesh(grid(n, sp.length - 1, (u, v, o) => { const p = sp[Math.round(v * (sp.length - 1))]; out(u, Math.max(-0.2, p.x), t2); if (p.x < -0.2) { const k = clamp((-0.2 - p.x) / 0.4); t2[0] = lerp(t2[0], 0.55, k); t2[1] = lerp(t2[1], 0, k); } o[0] = t2[0]; o[1] = p.y + spring(t2[0]); o[2] = t2[1]; }, { uv: (u, v) => [u * 7, v] }), m.sole));
    /* upper: each line climbs from the welt to the collar */
    const collar = (u, o) => { out(u, 0, c2); const a = Math.atan2(c2[1], c2[0] - 0.1), c = Math.cos(a); o[0] = 0.02 + c * (0.46 + 0.1 * Math.max(0, c)); o[2] = Math.sin(a) * 0.35; o[1] = 0.86 + 0.13 * Math.max(0, -c) ** 2 - 0.02 * c + 0.07 * Math.max(0, c) ** 4; return o; };
    const upper = (u, v, o) => { out(u, -0.035, t2); collar(u, C); const x = t2[0], z = t2[1], y = 0.2 + spring(x), toe = step(0.35, 1.5, x), ax = x + (x > 1.1 ? 0.04 : 0) + (x < -0.3 ? -0.045 : 0), bx = lerp(C[0] + (x < -0.2 ? -0.02 : 0), C[0] + 0.42, toe), by = C[1] - lerp(0.3, 0.1, toe), w = 1 - v, k0 = w * w * w, k1 = 3 * w * w * v, k2 = 3 * w * v * v, k3 = v * v * v; o[0] = k0 * x + k1 * ax + k2 * bx + k3 * C[0]; o[1] = k0 * y + k1 * (y + 0.42) + k2 * by + k3 * C[1]; o[2] = k0 * z + k1 * z * 1.05 + k2 * C[2] * lerp(1.12, 1.05, toe) + k3 * C[2];
      const s = Math.sin(v * PI); o[1] += 0.022 * s * n3(o[0] * 1.8 + 7, o[1] * 2, o[2] * 2) + 0.03 * s * ridge(n3(o[0] * 2.8, o[1] * 0.8 + 3, o[2] * 0.9)) * step(0.4, 0.9, o[0]) * (1 - step(1.2, 1.5, o[0])); };
    const ug = grid(n, 90, upper, { uv: (u, v) => [u * 6, v * 1.3] }); g.add(F.mesh(ug, m.felt), F.mesh(nap(ug, 5000, 0.016, 77), m.shoeNap));
    /* a pull loop at the heel */
    { const loop = grid(12, 40, (u, v, o) => { const a = v * PI * 2, w = (u - 0.5) * 0.17; o[0] = -0.79 + 0.028 * Math.sin(a) - 0.07 * Math.max(0, Math.cos(a)) * 0 + (Math.cos(a) > 0 ? 0 : 0.03 * Math.cos(a) ** 2); o[1] = 0.86 + 0.17 * Math.cos(a); o[2] = w + 0.0; }, { closed: false, uv: (u, v) => [u * 0.55, v * 2] }); g.add(F.mesh(loop, m.web2)); }
    /* collar roll and lining */
    g.add(F.mesh(grid(n, 14, (u, v, o) => { collar(u, C); const b = v * PI * 1.9 - 0.4, nx = C[0] - 0.05, l = Math.hypot(nx, C[2]), c = Math.cos(b) * 0.05; o[0] = C[0] + nx / l * c; o[1] = C[1] + Math.sin(b) * 0.05; o[2] = C[2] + C[2] / l * c; }, { uv: (u, v) => [u * 5, v * 0.3] }), m.sock));
    g.add(F.mesh(grid(n, 12, (u, v, o) => { collar(u, C); o[0] = C[0] * (1 - 0.12 * v); o[1] = C[1] - v * 0.4; o[2] = C[2] * (1 - 0.1 * v); }, { uv: (u, v) => [u * 4, v] }), m.lining));
    { const li = [], p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0]; for (let i = 0; i < 118; i++) { const u = i / 118; upper(u, 0.075, p0); upper((u + 0.003) % 1, 0.075, p1); upper(u, 0.12, p2); const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]; li.push([p0.slice(), d, [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]]); } g.add(F.mesh(stitches(li, 0.036, 0.0075), m.thread)); }
    /* sock */
    g.add(F.mesh(grid(312, 80, (u, v, o) => { const a = -u * PI * 2, y = lerp(0.55, 2.1, v), q = 0.3 + 0.07 * step(1.0, 1.9, y) + 0.02 * ridge(n3(Math.cos(a), Math.sin(a), y * 3.2)) * step(1.9, 1.0, y) + 0.007 * Math.pow(Math.abs(Math.sin(a * 26)), 0.7); o[0] = Math.cos(a) * q * 1.1 - 0.02 + 0.03 * step(1.1, 0.7, y); o[1] = y; o[2] = Math.sin(a) * q * 0.93; }, { uv: (u, v) => [u * 3, v * 2] }), m.sock));
    return fuse(g);
  }

  /* ---------- the seated leg ---------- */
  F.makeLeg = () => {
    const group = new T.Group(), p = { x: 0, y: 0 }, WORN = [2.4, 6.92]; let K;
    const half = (worn, seed) => { const R = rig(LEG); dress(R, trouser(seed, worn, LEG.hem), LEG.hem, seed * 1000 | 0, worn || undefined); R.fk(PI / 2, LEG.ankle, 0, p); K = ANKLE - p.y; R.root.position.set(-p.x, K, 0); const f = foot(), an = new T.Group(); an.position.x = LEG.ankle; f.position.y = -ANKLE; an.add(f); R.tip.add(an); group.add(R.root); return { R, an }; };
    const main = half(WORN, 1.3), other = half(null, 4.1); other.R.root.position.z = -2.15; other.R.bend(PI / 2, 0); other.an.rotation.z = PI / 2;
    /* a knit skin over the cloth: firm, a bit thicker at the cuffs, crushed at the back of the knee */
    const m0 = 3.92, m1 = 5.72, r = (s, a, st) => { const ca = Math.cos(a), sa = Math.sin(a), x0 = s - WORN[0], x1 = WORN[1] - s, w = gauss(s - MID, 0.62); let q = under(s, a, st) + 0.018 + 0.02 * Math.max(step(m0 + 0.03, m0 - 0.03, s), step(m1 - 0.03, m1 + 0.03, s)) - 0.012 * (gauss(x0 - 0.2, 0.02) + gauss(x1 - 0.2, 0.02)) + 0.014 * (step(0.2, 0.17, x0) + step(0.2, 0.17, x1)); q += (1 - st) * w * smooth((0.25 - ca) / 1.1) * 0.055 * ridge(n3(ca * 0.8 + 3, sa * 0.8, (s - MID) * 4.2)) + 0.014 * n3(ca * 1.4, sa * 1.4 + 5, s * 1.3) + w * 0.012 * ridge(n3(ca * 2, sa * 2, s * 2.4 + 9)); for (const c of [3.12, 6.32]) q -= 0.016 * gauss(s - c, 0.2); return q; };
    const S = sleeve(main.R, { r, s0: WORN[0], s1: WORN[1], hub: 3.12, tie: 6.32, k: 0.92, m0, m1, sB: LEG.sB, sE: LEG.sE, sg: LEG.sg, cap: 0, buckle: 0.35, gauge: -1.0 });
    const set = ({ angle = 0, level = 3, pull = 0, flash = 0, flashColor, spin = 0, other: ot = true } = {}) => { const a = clamp(angle), th = lerp(PI / 2, 0.03, a); main.R.bend(th, smooth(a)); main.an.rotation.z = PI / 2 - 0.2 * Math.sin(a * PI / 2); other.R.root.visible = ot; S.set(th, a, { level, pull, flash, flashColor, spin }); };
    set(); return { group, anchor: S.anchor, set, knee: K };
  };

  /* ---------- the arm ---------- */
  /* a surface from a distance function, by surface nets */
  function sculpt(sdf, lo, hi, d) {
    const nx = Math.ceil((hi[0] - lo[0]) / d), ny = Math.ceil((hi[1] - lo[1]) / d), nz = Math.ceil((hi[2] - lo[2]) / d), D = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z), V = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], I = [], c = []; for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) D[id(x, y, z)] = sdf(lo[0] + x * d, lo[1] + y * d, lo[2] + z * d);
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) { let k = 0, sx = 0, sy = 0, sz = 0; for (let i = 0; i < 8; i++) c[i] = D[id(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2))]; for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) { const p = c[i], q = c[i | b]; if (p < 0 !== q < 0) { const t = p / (p - q); sx += (i & 1) + (b === 1 ? t : 0); sy += (i >> 1 & 1) + (b === 2 ? t : 0); sz += (i >> 2) + (b === 4 ? t : 0); k++; } } if (k) { V[id(x, y, z)] = P.length / 3; P.push(lo[0] + (x + sx / k) * d, lo[1] + (y + sy / k) * d, lo[2] + (z + sz / k) * d); } }
    const quad = (a, b, c, e, f) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; f ? I.push(a, b, c, a, c, e) : I.push(a, c, b, a, e, c); }; for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const a = D[id(x, y, z)] < 0; if (a !== D[id(x + 1, y, z)] < 0) quad(V[id(x, y - 1, z - 1)], V[id(x, y, z - 1)], V[id(x, y, z)], V[id(x, y - 1, z)], a); if (a !== D[id(x, y + 1, z)] < 0) quad(V[id(x - 1, y, z - 1)], V[id(x - 1, y, z)], V[id(x, y, z)], V[id(x, y, z - 1)], a); if (a !== D[id(x, y, z + 1)] < 0) quad(V[id(x - 1, y - 1, z)], V[id(x, y - 1, z)], V[id(x, y, z)], V[id(x - 1, y, z)], a); }
    for (let i = 0; i < P.length; i += 3) { const e = d * 0.6, x = P[i], y = P[i + 1], z = P[i + 2], a = sdf(x + e, y, z) - sdf(x - e, y, z), b = sdf(x, y + e, z) - sdf(x, y - e, z), c = sdf(x, y, z + e) - sdf(x, y, z - e), l = Math.hypot(a, b, c) || 1; N.push(a / l, b / l, c / l); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  }
  /* right hand, palm down, wrist at the origin, fingers to +x, thumb to -z */
  function hand() {
    const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; }, cone = (x, y, z, a, b, r0, r1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - lerp(r0, r1, h); };
    const bones = [[[0.9, 0.05, -0.29], [0.47, 0.27, 0.19], [0.34, 0.5, 0.26], -0.1, 0.1], [[0.96, 0.08, -0.085], [0.52, 0.32, 0.2], [0.4, 0.58, 0.3], -0.02, 0.102], [[0.91, 0.06, 0.12], [0.48, 0.3, 0.2], [0.46, 0.62, 0.32], 0.05, 0.096], [[0.8, 0.01, 0.305], [0.37, 0.21, 0.17], [0.5, 0.62, 0.32], 0.15, 0.082]].map(([j, len, bend, yaw, r]) => { let p = j, a = 0, rr = r; return len.map((l, i) => { a += bend[i]; const q = [p[0] + Math.cos(a) * Math.cos(yaw) * l, p[1] - Math.sin(a) * l, p[2] + Math.cos(a) * Math.sin(yaw) * l], r1 = rr * [0.89, 0.88, 0.84][i], s = [p, q, rr, r1]; p = q; rr = r1; return s; }); });
    const TH = [[[0.16, -0.05, -0.2], [0.5, -0.13, -0.46], 0.155, 0.125], [[0.5, -0.13, -0.46], [0.83, -0.2, -0.56], 0.118, 0.1], [[0.83, -0.2, -0.56], [1.07, -0.27, -0.545], 0.102, 0.078]];
    const sdf = (x, y, z) => {
      let f = 9; for (let i = 0; i < 4; i++) { let q = 9; for (const [a, b, r0, r1] of bones[i]) q = smin(q, cone(x, y, z, a, b, r0, r1), 0.035); for (let j = 1; j < 3; j++) { const [a, , r] = bones[i][j]; q = smin(q, Math.hypot(x - a[0], y - a[1] - r * 0.1, z - a[2]) - r * 0.92, 0.06); } f = smin(f, q, 0.012); }
      let p = Math.max(Math.hypot(y * 1.25, z * 0.88) - 0.262, x - 0.2); for (let i = 0; i < 4; i++) { const j = bones[i][0][0]; p = smin(p, cone(x, y, z, [0.1, 0.03, -0.14 + i * 0.1], [j[0] - 0.02, j[1] - 0.015, j[2]], 0.17, i === 3 ? 0.114 : 0.128), 0.16); } p = smin(p, cone(x, y, z, [0.2, -0.1, 0.25], [0.66, -0.09, 0.3], 0.12, 0.1), 0.14); p = smin(p, cone(x, y, z, [0.25, -0.12, -0.22], [0.55, -0.1, -0.3], 0.13, 0.11), 0.16);
      for (let i = 0; i < 4; i++) { const j = bones[i][0][0]; p = smin(p, Math.hypot(x - j[0], y - j[1] - 0.045, z - j[2]) - 0.092, 0.07); p = smin(p, cone(x, y, z, [0.3, 0.155, -0.07 + i * 0.055], [j[0] - 0.05, j[1] + 0.098, j[2]], 0.011, 0.016), 0.075); }
      p = smin(p, cone(x, y, z, [0.12, 0.2, 0.1], [0.45, 0.212, 0.02], 0.004, 0.006), 0.05); p = smin(p, cone(x, y, z, [0.45, 0.212, 0.02], [0.8, 0.17, 0.02], 0.006, 0.002), 0.05); p = smin(p, cone(x, y, z, [0.45, 0.212, 0.02], [0.72, 0.14, 0.2], 0.005, 0.002), 0.05);
      let t = 9; for (const [a, b, r0, r1] of TH) t = smin(t, cone(x, y, z, a, b, r0, r1), 0.05); return smin(smin(p, t, 0.13), f, 0.07) + 0.0035 * n3(x * 9, y * 9, z * 9); };
    const nails = bones.map(b => b[2]).concat([TH[2]]).map(([a, b, , r1], i) => { const X = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), Z = new T.Vector3().crossVectors(X, new T.Vector3(0, 1, i === 4 ? 0.7 : 0)).normalize(), Y = new T.Vector3().crossVectors(Z, X), v = new T.Vector3(); return [grid(20, 24, (u, w, o) => { const x = u * 2 - 1, y = w * 2 - 1, e = Math.pow(Math.abs(x), 5) + Math.pow(Math.abs(y), y < 0 ? 3 : 5), f = x * 0.85, R = r1 * 1.0 + 0.0095 - 0.014 * Math.min(1.2, e) - 0.01 * y * y; v.set(...b).addScaledVector(X, 0.012 + y * r1 * 0.72 * (1 - 0.12 * x * x)).addScaledVector(Y, Math.cos(f) * R).addScaledVector(Z, Math.sin(f) * R); v.toArray(o); }, { closed: false })]; });
    const g = sculpt(sdf, [-0.45, -1.0, -0.8], [2.0, 0.42, 0.62], 0.0165), P = g.attributes.position, n = P.count, C = new Float32Array(n * 3), U = new Float32Array(n * 2), knuck = bones.flatMap(b => b.map(q => q[0])), tips = bones.map(b => b[2][1]).concat([TH[2][1]]); for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let k = 0.18 * n3(x * 4, y * 4, z * 4); for (const q of knuck) k += 0.5 * gauss(Math.hypot(x - q[0], y - q[1] - 0.08, z - q[2]), 0.12); for (const q of tips) k += 0.8 * gauss(Math.hypot(x - q[0], y - q[1], z - q[2]), 0.15); k = clamp(k); C[i * 3] = 1; C[i * 3 + 1] = 1 - k * 0.2; C[i * 3 + 2] = 1 - k * 0.24; U[i * 2] = x + y * 0.5; U[i * 2 + 1] = z + y * 0.5; } g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2));
    const h = F.mesh(g, mats().skin); h.add(F.mesh(join(nails), mats().nail)); return h;
  }
  const ARM = { sB: 2.75, sE: 3.65, sg: 1, wrist: 5.72 };
  F.makeArm = () => {
    const m = mats(), group = new T.Group(), R = rig(ARM), mid = (ARM.sB + ARM.sE) / 2, WORN = [1.52, 4.86], p = { x: 0, y: 0 }; group.add(R.root);
    const under = (s, a, st) => 0.6 - 0.09 * step(0.6, 2.7, s) - 0.05 * step(3.6, 5.0, s) + (1 - st) * 0.1 * gauss(s - mid, 0.32) * Math.max(0, -Math.cos(a)) ** 2 + 0.03 * gauss(s - 4.1, 0.5);
    const jump = (s, a, st) => { const ca = Math.cos(a), sa = Math.sin(a), inner = under(s, a, st); let q = inner + 0.045 + 0.04 * step(4.8, 5.3, s) + 0.02 * n3(ca + 2, sa, s * 1.2) + 0.045 * ridge(n3(ca * 1.5 + s * 0.3, sa * 1.5, s + 4)); q = squeeze(q, inner, s, ca, sa, WORN, 1, 0.75); return lerp(q, 0.355, step(5.32, 5.52, s)); };
    R.wear(tube(R, jump, 0, 5.5, 280, 420, 1), m.jumper); R.wear(fuzz(R, jump, 0.5, 5.5, 26000, 0.07, 66, WORN), m.hair);
    R.wear(tube(R, (s, a) => 0.352 + 0.02 * Math.sin(clamp((s - 5.46) / 0.5) * PI) + 0.011 * Math.pow(Math.abs(Math.sin(a * 22)), 0.7) - 0.05 * Math.pow(clamp((s - 5.86) / 0.06), 2) - (s < 5.49 ? 0.03 : 0), 5.44, 5.92, 264, 60, 1.3), m.jumperRib);
    const m0 = 2.64, m1 = 3.8, r = (s, a, st) => { const ca = Math.cos(a), sa = Math.sin(a), x0 = s - WORN[0], x1 = WORN[1] - s; let q = under(s, a, st) + 0.016 + 0.014 * Math.max(step(m0 + 0.02, m0 - 0.02, s), step(m1 - 0.02, m1 + 0.02, s)) + 0.01 * (step(0.14, 0.12, x0) + step(0.14, 0.12, x1)); q += (1 - st) * gauss(s - mid, 0.4) * smooth((ca + 0.15) / 1.1) * 0.04 * ridge(n3(ca * 0.8 + 3, sa * 0.8, (s - mid) * 6)) + 0.01 * n3(ca * 1.4, sa * 1.4 + 5, s * 1.6); for (const c of [2.02, 4.42]) q -= 0.012 * gauss(s - c, 0.14); return q; };
    const S = sleeve(R, { r, s0: WORN[0], s1: WORN[1], hub: 2.02, tie: 4.42, k: 0.7, m0, m1, sB: ARM.sB, sE: ARM.sE, sg: ARM.sg, cap: PI, buckle: 2.7, gauge: -0.3 });
    const h = hand(); h.position.set(ARM.wrist + 0.1, -0.02, 0); h.rotation.z = -0.1; R.tip.add(h);
    /* the forearm lies still along +x, the upper arm swings: 0 bent square, 1 nearly straight */
    const set = ({ angle = 0, level = 3, pull = 0, flash = 0, flashColor, spin = 0 } = {}) => { const a = clamp(angle), th = lerp(PI / 2, 0.42, a), A = -th, c = Math.cos(A), s = Math.sin(A); R.bend(th, smooth(a)); R.fk(th, ARM.wrist, 0, p); R.root.rotation.z = A; R.root.position.set(2.45 - (c * p.x - s * p.y), 0.56 - (s * p.x + c * p.y), 0); S.set(th, a, { level, pull, flash, flashColor, spin }, A); };
    set(); return { group, anchor: S.anchor, set };
  };

  /* ---------- seen alone ---------- */
  const floor = g => { const f = F.mesh(new T.CircleGeometry(40, 64), F.mat('#1a1d2b', 0.7)); f.rotation.x = -PI / 2; g.add(f); return g; }, look = (box, o = {}) => () => Object.assign({ env: 'night', bg: '#070a14', box, key: { at: [4, 7, 7], color: '#ffd9ae', power: 3.2, size: 0.16 }, rim: { at: [-6, 5, -6], color: '#9db6ff', power: 3, size: 0.12 }, dome: { color: '#8ea4e0', power: 1 } }, o);
  const made = {}, demo = (name, make, set, cam, lk) => { let L; F.demos[name] = { build() { const g = made[make] = made[make] || floor(new T.Group()); L = g.part = g.part || F[make](); g.add(L.group); return g; }, set: t => L.set(set(t)), cam, look: lk, part: () => L }; };
  const swell = t => F.inout(clamp(t / 2), 2), hit = t => F.bump(t, 0.5, 0.04, 0.35) + F.bump(t, 1.25, 0.04, 0.35);
  demo('leg', 'makeLeg', t => ({ angle: 0.5 - 0.5 * Math.cos(t * PI / 2), level: lerp(1, 9, swell(t)), pull: hit(t) * 0.8, spin: swell(t) * 5 }), () => ({ at: [7, 5.6, 17], look: [-0.4, 3.0, 0], fov: 32, aperture: 0.05, focus: [-1, 4, 1] }), look([0, 3, 0, 8]));
  demo('spool', 'makeLeg', t => ({ angle: 0.04, level: lerp(3, 8, swell(t)), pull: hit(t), flash: F.bump(t, 0.5, 0.04, 0.5), spin: swell(t) * 7 }), () => ({ at: [0.2, 4.9, 5.6], look: [-1.5, 4.4, 0.95], fov: 26, aperture: 0.06, focus: [-1.7, 4.6, 1.1] }), look([-1, 3.8, 0.6, 2.6]));
  demo('cloth', 'makeLeg', t => ({ angle: 0, level: 2 }), () => ({ at: [5, 3.4, 7.5], look: [-0.1, 1.9, 0], fov: 30, aperture: 0.03, focus: [0.3, 1.6, 0.7] }), look([0, 2, 0, 5]));
  demo('hand', 'makeArm', t => ({ angle: 0, level: 4 }), () => ({ at: [6.2, 3.2, 3.4], look: [3.2, 0.5, 0], fov: 32, aperture: 0.02, focus: [3.2, 0.7, 0.1] }), look([2.5, 0.5, 0, 3]));
  demo('arm', 'makeArm', t => ({ angle: 0.5 - 0.5 * Math.cos(t * PI / 2), level: lerp(2, 8, swell(t)), pull: hit(t) * 0.7, spin: swell(t) * 5 }), () => ({ at: [6, 5, 9], look: [1.2, 1.1, 0], fov: 30, aperture: 0.04, focus: [1.6, 0.6, 0.4] }), look([1, 1, 0, 5]));
}
