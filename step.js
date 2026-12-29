/* The stepping foot: one lower leg, right side, toes toward +z, ball of the foot at the origin.
   Everything is lofted from hand-placed outlines of a real right foot, skinned to four joints
   (toes, foot, shin). The trouser is a cloth that was hung on this leg and left to settle. */
{
  const F = Film, T = THREE, { lerp, clamp, smooth, rng } = F, PI = Math.PI;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), sstep = (a, b, x) => smooth((x - a) / (b - a)), gauss = (x, w) => Math.exp(-(x * x) / (w * w));

  /* ---------- how the leg moves: the only place the pose is decided ---------- */
  const D = PI / 180, BALL = [0, 0.07, 0.04], ANKLE = [0, 0.86, -1.13];
  const pose = (L, land = 0) => {
    const peel = sstep(0, 0.34, L), fly = clamp((L - 0.14) / 0.86);
    const foot = lerp(peel * 27 * D * (1 - 0.62 * smooth(fly)), -6 * D * smooth(L * 3) * (1 - 0.3 * L), land);       // heel up, toes a little down
    const toe = lerp(foot * sstep(0.12, 0.6, L), foot, land);                                                          // the toes stay on the tile until the foot leaves it
    return { y: 1.6 * Math.pow(smooth(fly), 0.92) + land * 0.12 * smooth(L * 3), foot, toe, shin: (15 * smooth(L) + 3 * peel) * D };
  };
  F.stepPose = pose; F.stepJoints = { BALL, ANKLE };

  /* ---------- small tools ---------- */
  const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const noise = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = a => a * a * a * (a * (a * 6 - 15) + 10), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (i, j, k) => hash(X + i, Y + j, Z + k); return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w) * 2 - 1; };
  const fbm = (x, y, z, n = 3) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; };
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  /* closed smooth loop through rows of numbers; u runs 0..1 */
  const loop = P => (u, out) => { const n = P.length, x = ((u % 1) + 1) % 1 * n, i = Math.floor(x), t = x - i, a = P[(i + n - 1) % n], b = P[i % n], c = P[(i + 1) % n], d = P[(i + 2) % n]; for (let k = 0; k < b.length; k++) out[k] = cr(a[k], b[k], c[k], d[k], t); return out; };

  /* a bag of triangles: positions, normals, uvs and joint weights */
  class Bag {
    constructor(weight) { this.p = []; this.n = []; this.t = []; this.w = []; this.i = []; this.weight = weight; }
    vert(p, n, u, v) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(u, v); return this.p.length / 3 - 1; }
    /* a sheet that closes on itself around u. at(i, j, V) fills a point; uv(i, j) -> [u, v] */
    sheet(nu, nv, at, uv) {
      const P = [], N = [], a = V(), b = V(), c = V(), w = (i, j) => j * nu + ((i % nu) + nu) % nu;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = V(); at(i, j, p); P.push(p); N.push(V()); }
      for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu; i++) { const q = [w(i, j), w(i + 1, j), w(i + 1, j + 1), w(i, j + 1)]; a.subVectors(P[q[2]], P[q[0]]); b.subVectors(P[q[3]], P[q[1]]); c.crossVectors(a, b); q.forEach(k => N[k].add(c)); }
      N.forEach(n => n.normalize()); const base = this.p.length / 3;
      for (let j = 0; j < nv; j++) for (let i = 0; i <= nu; i++) { const k = w(i, j), t = uv ? uv(i, j) : [i / nu, j / nv]; this.vert(P[k], N[k], t[0], t[1]); }
      const s = nu + 1; for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu; i++) { const k = base + j * s + i; this.i.push(k, k + 1, k + s, k + 1, k + s + 1, k + s); }
      return { P, N, nu, nv, w };
    }
    /* thread, hair: a thin tube along points, thinner at the ends */
    tube(pts, r, sides = 6, taper = 0) {
      const base = this.p.length / 3, n = pts.length, t = V(), a = V(), b = V(), p = V(), d = V();
      for (let j = 0; j < n; j++) { t.subVectors(pts[Math.min(n - 1, j + 1)], pts[Math.max(0, j - 1)]).normalize(); if (!j) { a.set(0.31, 0.87, 0.38).cross(t).normalize(); } else a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a); const k = r * (taper ? 1 - taper * j / (n - 1) : (j === 0 || j === n - 1 ? 0.55 : 1)); for (let i = 0; i <= sides; i++) { const q = i / sides * 2 * PI; d.set(0, 0, 0).addScaledVector(a, Math.cos(q)).addScaledVector(b, Math.sin(q)); this.vert(p.copy(pts[j]).addScaledVector(d, k), d, i / sides, j / (n - 1)); } }
      const s = sides + 1; for (let j = 0; j < n - 1; j++) for (let i = 0; i < sides; i++) { const k = base + j * s + i; this.i.push(k, k + 1, k + s, k + 1, k + s + 1, k + s); }
    }
    /* flat projection from the nearest side, triangle by triangle: felt has no direction, so the joins vanish */
    boxed(scale) {
      const p = [], n = [], t = [], ix = [], seen = new Map(), P = this.p, N = this.n;
      for (let f = 0; f < this.i.length; f += 3) { const q = [this.i[f], this.i[f + 1], this.i[f + 2]], m = [0, 1, 2].map(a => Math.abs(q.reduce((s, k) => s + N[k * 3 + a], 0))), ax = m[1] > m[0] * 0.9 && m[1] > m[2] * 0.9 ? 1 : m[0] > m[2] ? 0 : 2; q.forEach(k => { const id = k * 3 + ax; let v = seen.get(id); if (v == null) { v = p.length / 3; seen.set(id, v); p.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); n.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); t.push(P[k * 3 + (ax === 0 ? 2 : 0)] / scale + ax * 0.37, P[k * 3 + (ax === 1 ? 2 : 1)] / scale + ax * 0.21); } ix.push(v); }); }
      this.p = p; this.n = n; this.t = t; this.i = ix; return this;
    }
    geo() {
      const g = new T.BufferGeometry(), n = this.p.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), w = [0, 0, 0];
      for (let k = 0; k < n; k++) { this.weight(this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2], w); for (let a = 0; a < 3; a++) { si[k * 4 + a] = a; sw[k * 4 + a] = w[a]; } }
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2));
      g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setIndex(this.i); return g;
    }
  }
  const wShoe = (x, y, z, w) => { const k = sstep(-0.22, 0.32, z - (y - 0.1) * 0.15); w[0] = k; w[1] = 1 - k; w[2] = 0; };
  const wSock = (x, y, z, w) => { const k = sstep(0.72, 1.42, y + (z + 1.13) * -0.25); w[0] = 0; w[1] = 1 - k; w[2] = k; };
  const wShin = (x, y, z, w) => { w[0] = w[1] = 0; w[2] = 1; };

  /* ---------- the shape of the foot ----------
     17 stations around a right foot, from the back of the heel along the outside (-x) to the toes and home along the inside.
     F0 where the upper meets the welt, F1 / F2 pull the felt over the foot, F3 the opening. */
  const F0 = [[.03, -1.67], [-.225, -1.57], [-.335, -1.32], [-.355, -.88], [-.405, -.44], [-.46, -.07], [-.43, .27], [-.27, .56], [-.03, .74], [.19, .79], [.355, .67], [.425, .38], [.43, 0], [.335, -.48], [.275, -.93], [.31, -1.32], [.235, -1.57]].map(([x, z]) => [x, 0.14, z]);
  const F3 = [[.02, .90, -1.60], [-.17, .86, -1.545], [-.295, .755, -1.34], [-.33, .675, -1.04], [-.30, .75, -.73], [-.235, .885, -.545], [-.165, .975, -.455], [-.095, 1.025, -.41], [-.03, 1.045, -.39], [.035, 1.05, -.39], [.10, 1.035, -.41], [.17, .985, -.45], [.235, .90, -.54], [.295, .775, -.74], [.32, .70, -1.04], [.29, .77, -1.34], [.18, .865, -1.545]];
  const F1 = [[.03, .46, -1.76], [-.25, .45, -1.64], [-.38, .42, -1.34], [-.395, .40, -.88], [-.45, .39, -.42], [-.515, .39, -.05], [-.485, .40, .32], [-.30, .43, .67], [-.03, .46, .86], [.205, .48, .905], [.40, .47, .76], [.475, .47, .42], [.475, .47, 0], [.375, .47, -.48], [.315, .46, -.93], [.35, .44, -1.34], [.265, .45, -1.64]];
  const F2 = [[.02, .70, -1.60], [-.18, .67, -1.55], [-.325, .60, -1.36], [-.375, .56, -1.00], [-.39, .64, -.58], [-.385, .70, -.24], [-.33, .69, .02], [-.21, .675, .20], [-.05, .67, .27], [.09, .675, .28], [.23, .69, .22], [.33, .715, .04], [.375, .74, -.22], [.375, .68, -.58], [.355, .61, -1.00], [.33, .62, -1.36], [.20, .68, -1.55]];
  const L0 = loop(F0), L1 = loop(F1), L2 = loop(F2), L3 = loop(F3), q0 = [], q1 = [], q2 = [], q3 = [], q4 = [];
  const spring = z => 0.075 * Math.pow(clamp((z - 0.15) / 0.68, 0, 1.2), 2);
  const rim = (u, o) => { L0(u, q0); L0(u + 1e-3, q1); const dx = q1[0] - q0[0], dz = q1[2] - q0[2], l = Math.hypot(dx, dz); o.x = q0[0]; o.z = q0[2]; o.nx = -dz / l; o.nz = dx / l; return o; };
  /* even spacing by distance around the welt */
  const arc = (() => { const n = 2400, s = [0], o = {}; let px, pz, sum = 0; for (let i = 0; i <= n; i++) { rim(i / n, o); if (i) { sum += Math.hypot(o.x - px, o.z - pz); s.push(sum); } px = o.x; pz = o.z; } return { len: sum, at(d) { d = ((d % sum) + sum) % sum; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (s[m] > d) b = m; else a = m; } return (a + (d - s[a]) / (s[b] - s[a])) / n; } }; })();
  const upper = (u, v, p) => { L0(u, q0); L1(u, q1); L2(u, q2); L3(u, q3); const m = 1 - v, a = m * m * m, b = 3 * m * m * v, c = 3 * m * v * v, d = v * v * v; p.set(a * q0[0] + b * q1[0] + c * q2[0] + d * q3[0], a * q0[1] + b * q1[1] + c * q2[1] + d * q3[1], a * q0[2] + b * q1[2] + c * q2[2] + d * q3[2]); return p; };
  const e1 = V(), e2 = V(), e3 = V();
  /* felt surface with its thickness, dents and the soft creases behind the toes; off lifts a point clear of the felt */
  const felt = (u, v, p, off = 0) => {
    upper(u, v, p); upper(u + 1e-3, v, e1).sub(p); upper(u, v < 0.5 ? v + 1e-3 : v - 1e-3, e2).sub(p); if (v >= 0.5) e2.negate(); e3.crossVectors(e1, e2).normalize();
    const x = p.x, y = p.y, z = p.z, top = sstep(0.42, 0.72, y); let h = 0.02 * fbm(x * 2.1 + 4, y * 2.1, z * 2.1, 2) + 0.006 * fbm(x * 9, y * 9 + 2, z * 9, 2);
    h -= top * (0.022 * gauss(z - 0.06 - 0.1 * x - 0.03 * Math.sin(x * 7), 0.05) + 0.016 * gauss(z + 0.12 - 0.07 * x + 0.02 * Math.sin(x * 9 + 1), 0.045)) * (1 - gauss(x - 0.05, 0.12) * 0.35);
    const du = Math.min(u, 1 - u); h += 0.016 * (1 - sstep(0.018, 0.0225, du));                                                               // strip over the heel seam
    p.y += spring(z) * (1 - v); return p.addScaledVector(e3, h + off);
  };

  function shoe() {
    const up = new Bag(wShoe), sole = new Bag(wShoe), thread = new Bag(wShoe), o = {}, a = V(), b = V(), c = V(), n = V(), R = rng(71);
    /* upper: 80 rows of felt, a rounded cut edge, then the inside */
    const nu = 340, nv = 84, lip = 9, inn = 10, r = 0.036, sheet = up.sheet(nu, nv + lip + inn, (i, j, p) => {
      const u = i / nu; if (j < nv) { felt(u, Math.pow(j / (nv - 1), 0.92), p); return; }
      felt(u, 1, p); felt(u, 0.97, a); b.subVectors(p, a).normalize(); felt(u + 2e-3, 1, a).sub(p); n.crossVectors(a, b).normalize(); const k = Math.min(1, (j - nv + 1) / lip) * PI, dn = Math.max(0, j - nv - lip + 1) * 0.035; p.addScaledVector(n, r * (Math.cos(k) - 1)).addScaledVector(b, r * Math.sin(k) * 0.9 - dn);
      const wob = 0.008 * noise(u * 26, 3, 1) + 0.006 * noise(u * 61, 7, 1); p.y += wob;
    });
    /* welt: a folded felt strip the upper is sewn to */
    const weltP = [[-.05, .108], [.03, .108], [.052, .112], [.063, .122], [.064, .136], [.055, .149], [.04, .1545], [.026, .1525], [.012, .1555], [-.03, .16]], solP = [[-.1, .0], [-.02, .0], [.018, .002], [.036, .010], [.043, .022], [.044, .036], [.044, .05], [.0415, .056], [.0415, .062], [.044, .068], [.044, .09], [.04, .102], [.03, .109], [-.04, .109]], nw = 900;
    const ring = (bag, prof, fn) => bag.sheet(nw, prof.length, (i, j, p) => { const s = i / nw * arc.len; rim(arc.at(s), o); let [d, y] = prof[j]; if (fn) [d, y] = fn(d, y, s, j, o); p.set(o.x + o.nx * d, y + spring(o.z), o.z + o.nz * d); }, (i, j) => [i / nw * arc.len / 0.5, prof[j][0] + prof[j][1] * 2]);
    ring(up, weltP, (d, y, s) => [d + 0.004 * noise(s * 5, 1, 2) + (d > 0.03 ? 0.0025 * noise(s * 30, 1, 5) : 0), y + 0.004 * noise(s * 4, 8, 2)]);
    const treads = Math.round(arc.len / 0.105), tp = arc.len / treads;
    ring(sole, solP, (d, y, s, j) => { if (j > 1 && j < 7) { const q = Math.abs(((s / tp) % 1) - 0.5) * 2, g = 1 - sstep(0.16, 0.3, q); return [d - 0.024 * g * (j < 6 ? 1 : 0.5), y + (j < 4 ? 0.012 * g : 0)]; } return [d + 0.0015 * noise(s * 7, y * 20, 3), y]; });
    /* underside */
    sole.sheet(200, 7, (i, j, p) => { rim(arc.at(i / 200 * arc.len), o); const k = 1 - j / 6, cx = 0.02 + 0.03 * o.z, cz = clamp(o.z, -1.3, 0.4); p.set(lerp(cx, o.x - o.nx * 0.03, 1 - k), 0.0 + spring(o.z) * (1 - k * 0.5), lerp(cz, o.z - o.nz * 0.03, 1 - k)); }, (i, j) => [i / 20, j / 6]);
    /* two-ply thread, one stitch at a time */
    const stitch = (path, len) => { for (let ply = 0; ply < 2; ply++) { const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8, h = Math.sin(t * PI), w = t * PI * 2.5 + ply * PI; path(t, h * 0.011 - 0.007 + Math.sin(w) * 0.0052, Math.cos(w) * 0.0052, c); pts.push(c.clone()); } thread.tube(pts, 0.0082, 6); } };
    const ns = Math.round(arc.len / 0.098), sp = arc.len / ns;
    for (let k = 0; k < ns; k++) { const j0 = (R() - 0.5) * 0.008, sk = (R() - 0.5) * 0.008; stitch((t, h, w, p) => { rim(arc.at((k + 0.16 + 0.68 * t) * sp + j0), o); const d = 0.027 + w + sk * (t - 0.5) * 2; p.set(o.x + o.nx * d, 0.1545 + h + spring(o.z), o.z + o.nz * d); }); }
    /* row under the opening */
    const top = (() => { const s = [0], n = 800; felt(0, 0.9, a); for (let i = 1; i <= n; i++) { felt(i / n, 0.9, b); s.push(s[i - 1] + b.distanceTo(a)); a.copy(b); } return { len: s[n], at(d) { let i = 0, j = n; d = clamp(d, 0, s[n] - 1e-5); while (j - i > 1) { const m = (i + j) >> 1; if (s[m] > d) j = m; else i = m; } return (i + (d - s[i]) / (s[j] - s[i])) / n; } }; })();
    const nt = Math.round(top.len / 0.092), ts = top.len / nt;
    const drop = u => { upper(u, 1, a); upper(u, 0.9, b); return 1 - 0.1 * 0.085 / a.distanceTo(b); };
    for (let k = 0; k < nt; k++) { const sk = (R() - 0.5) * 0.008; stitch((t, h, w, p) => { const u = top.at((k + 0.18 + 0.64 * t) * ts), v = drop(u); felt(u, v + (w + sk * (t - 0.5)) * 0.8, p, h + 0.002); }); }
    /* heel strip, both edges */
    for (const sd of [-1, 1]) for (let k = 0; k < 7; k++) stitch((t, h, w, p) => felt(sd * (0.0135 + w * 0.12) + 1, 0.05 + (k + 0.18 + 0.64 * t) * 0.115, p, h + 0.002));
    return { up, sole, thread, sheet };
  }

  /* ---------- sock ---------- */
  function sock() {
    const bag = new Bag(wSock), nu = 60 * 9, nv = 230, P = [], sheet = bag.sheet(nu, nv, (i, j, p) => {
      const u = i / nu, v = j / (nv - 1), y = v; L3(u, q3); const ax = 0, az = -1.14, th = Math.atan2(q3[0], q3[2] - (-1.0)), ct = Math.cos(th), st = Math.sin(th);
      /* foot part follows the opening from inside, then narrows to the ankle and widens to the calf */
      const h = lerp(q3[1] - 0.22, 2.9, Math.pow(v, 1.0)), k = sstep(q3[1] - 0.05, 1.52, h), rx = lerp(0.335, 0.43, sstep(1.5, 2.8, h)), rz = lerp(0.40, 0.47, sstep(1.5, 2.8, h));
      const fx = q3[0] * 0.86, fz = lerp(-1.0, q3[2], 0.93) + clamp(q3[1] - h, -0.2, 0.3) * (ct > 0 ? 0.55 * ct : 0), kk = 1 - Math.pow(1 - k, 1.7);
      p.set(lerp(fx, ax + st * rx, kk), h, lerp(fz, az + ct * rz - (h - 1.5) * 0.02, kk));
      /* ankle bones, higher on the inside */
      p.x += -0.05 * gauss(h - 0.98, 0.16) * gauss(st + 1, 0.5) + 0.05 * gauss(h - 1.08, 0.17) * gauss(st - 1, 0.5);
      const nx = st, nz = ct, sl = sstep(0.8, 1.05, h) * (1 - sstep(1.45, 1.95, h)), w = 0.35 * noise(st * 1.4 + 3, h * 1.3, ct * 1.4) + 0.12 * ct;
      const f = Math.sin((h + w * 0.55) * 30), slump = sl * (0.026 * Math.sign(f) * Math.pow(Math.abs(f), 0.8) * (0.55 + 0.45 * noise(st * 1.8, h * 3 + 9, ct * 1.8)) + 0.02);
      const rib = Math.cos(u * 60 * 2 * PI + 0.9 * noise(st * 2, h * 5, ct * 2)), ribs = 0.0115 * (rib > 0 ? Math.pow(rib, 0.6) : -Math.pow(-rib, 1.4) * 0.9);
      const d = slump + ribs + 0.01 * noise(st * 3, h * 4, ct * 3); p.x += nx * d; p.z += nz * d; p.y -= sl * 0.012 * Math.cos((h + w * 0.55) * 30);
    }, (i, j) => [i / nu * 15, j / nv * 6.4]); return { bag, sheet };
  }

  /* ---------- trouser ---------- */
  const CU = 96, CV = 150, TOP = 9;
  /* stand-in cloth until the settled one is loaded: straight leg, soft folds */
  const roughCloth = L => { const a = new Float32Array(CU * CV * 3); for (let j = 0; j < CV; j++) for (let i = 0; i < CU; i++) { const th = i / CU * 2 * PI, st = -Math.sin(th), ct = -Math.cos(th), y = lerp(1.12, TOP, Math.pow(j / (CV - 1), 1.15)); const env = (1 - sstep(1.6, 2.9, y)) * sstep(1.05, 1.5, y), f = 0.07 * env * Math.sin(y * 13 + ct * 1.4 + 2 * noise(st * 1.2, y, ct * 1.2)) + 0.05 * noise(st * 1.6, y * 0.7, ct * 1.6 + 5); const rx = lerp(0.6, 0.82, sstep(1, 7, y)) + f, rz = lerp(0.68, 0.86, sstep(1, 7, y)) + f; a.set([st * rx, y, -1.12 + ct * rz + L * 0.03 * (2.6 - y) * (y < 2.6)], (j * CU + i) * 3); } return a; };
  const unpack = d => { const b = Uint8Array.from(atob(d.data), c => c.charCodeAt(0)), s = new Int16Array(b.buffer), out = [], n = CU * CV * 3; for (let k = 0; k * n < s.length; k++) { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = s[k * n + i] * d.scale; out.push(a); } return out; };

  function trouser() {
    const poses = F.stepCloth ? unpack(F.stepCloth) : [0, 0.35, 1].map(roughCloth), MU = 4, MV = 3, nu = CU * MU, no = (CV - 1) * MV + 1, roll = 8, inn = 26, nv = no + roll + inn, bags = poses.map(() => new Bag(wShin)), th = 0.022, sheets = [];
    poses.forEach((A, k) => {
      const at = (i, j, c) => A[(clamp(j, 0, CV - 1) * CU + ((i % CU) + CU) % CU) * 3 + c], S = [], N = [], w = (i, j) => j * nu + ((i % nu) + nu) % nu, col = [0, 0, 0, 0];
      for (let j = 0; j < no; j++) { const jj = Math.min(CV - 2, Math.floor(j / MV)), tv = j / MV - jj; for (let i = 0; i < nu; i++) { const ii = Math.floor(i / MU), tu = (i % MU) / MU, p = []; for (let c = 0; c < 3; c++) { for (let m = -1; m < 3; m++) col[m + 1] = cr(at(ii - 1, jj + m, c), at(ii, jj + m, c), at(ii + 1, jj + m, c), at(ii + 2, jj + m, c), tu); p.push(cr(col[0], col[1], col[2], col[3], tv)); } S.push(V(...p)); N.push(V()); } }
      const a = V(), b = V(), c = V(), up = V();
      for (let j = 0; j < no - 1; j++) for (let i = 0; i < nu; i++) { const q = [w(i, j), w(i + 1, j), w(i + 1, j + 1), w(i, j + 1)]; a.subVectors(S[q[2]], S[q[0]]); b.subVectors(S[q[3]], S[q[1]]); c.crossVectors(a, b); q.forEach(z => N[z].add(c)); } N.forEach(n => n.normalize());
      const seam = i => { const d = m => { const x = Math.abs(i - m); return Math.min(x, nu - x); }; return [d(nu * 0.25), d(nu * 0.75)]; };
      /* rows run hem edge -> top outside; the hem rolls under and runs up inside. Sheet order: inside top ... inside hem, roll, outside hem ... top */
      sheets.push(bags[k].sheet(nu, nv, (i, j, p) => {
        if (j < inn) { const q = w(i, Math.round((inn - 1 - j) * 1.5) + 2); p.copy(S[q]).addScaledVector(N[q], -th * 2 - 0.004); return; }
        if (j < inn + roll) { const t = (j - inn + 1) / (roll + 1) * PI, q = w(i, 0); up.subVectors(S[w(i, 0)], S[w(i, 2)]).normalize(); p.copy(S[q]).addScaledVector(N[q], -th - Math.cos(t) * th).addScaledVector(up, Math.sin(t) * th); return; }
        const jj = j - inn - roll, q = w(i, jj); p.copy(S[q]); const [s1, s2] = seam(i), sm = Math.min(s1, s2), y = jj / (no - 1);
        let h = -0.013 * gauss(sm, 0.75) + 0.006 * (gauss(sm - 5, 3)); h += 0.004 * fbm(i / nu * 40, jj / 6, 2, 2); h -= 0.006 * gauss(jj - 21, 1.6) * (0.6 + 0.4 * Math.sin(i * 0.8)); p.addScaledVector(N[q], h);
      }, (i, j) => [i / nu * 6, (j - inn - roll) / no * 7.9 / 0.72]));
    });
    /* a soft closed top, never meant to be seen */
    const g = bags[0].geo(); g.morphAttributes.position = bags.slice(1).map(b => new T.Float32BufferAttribute(b.p, 3)); g.morphAttributes.normal = bags.slice(1).map(b => new T.Float32BufferAttribute(b.n, 3)); g.morphTargetsRelative = false; return { g, sheets };
  }

  /* ---------- cloth surfaces ---------- */
  const wrapStroke = (x, w, h, ax, ay, bx, by, cx, cy) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { if (Math.max(ax, cx) + ox < -8 || Math.min(ax, cx) + ox > w + 8 || Math.max(ay, cy) + oy < -8 || Math.min(ay, cy) + oy > h + 8) continue; x.beginPath(); x.moveTo(ax + ox, ay + oy); x.quadraticCurveTo(bx + ox, by + oy, cx + ox, cy + oy); x.stroke(); } };
  const fibres = (x, w, h, n, seed, len, tones, wide = 1.2, bias = null) => { const r = rng(seed); for (let i = 0; i < n; i++) { const a = bias == null ? r() * 2 * PI : bias + (r() - 0.5) * 0.9, l = len * (0.4 + r()), ax = r() * w, ay = r() * h, cx = ax + Math.cos(a) * l, cy = ay + Math.sin(a) * l, k = (r() - 0.5) * l * 0.7; x.strokeStyle = tones[Math.floor(r() * tones.length)]; x.lineWidth = wide * (0.6 + r() * 0.8); wrapStroke(x, w, h, ax, ay, (ax + cx) / 2 - Math.sin(a) * k, (ay + cy) / 2 + Math.cos(a) * k, cx, cy); } };
  const patches = (x, w, h, n, seed, rad, tone) => { const r = rng(seed); for (let i = 0; i < n; i++) { const px = r() * w, py = r() * h, q = rad * (0.5 + r()); for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, q); g.addColorStop(0, tone(r)); g.addColorStop(1, 'rgba(128,128,128,0)'); x.fillStyle = g; x.fillRect(px + ox - q, py + oy - q, q * 2, q * 2); } } };
  let M;
  const mats = () => {
    if (M) return M; const rep = { repeat: [1, 1] }, N = 1024;
    const feltC = F.paint(N, N, (x, w, h) => { x.fillStyle = '#8b867e'; x.fillRect(0, 0, w, h); patches(x, w, h, 40, 5, 150, r => r() > 0.5 ? 'rgba(160,154,144,.22)' : 'rgba(92,88,84,.22)'); fibres(x, w, h, 26000, 11, 44, ['rgba(182,175,163,.30)', 'rgba(94,90,86,.34)', 'rgba(140,134,126,.4)', 'rgba(206,198,184,.20)', 'rgba(70,68,68,.22)'], 1.5); }, rep);
    const feltB = F.paint(N, N, (x, w, h) => { x.fillStyle = '#777'; x.fillRect(0, 0, w, h); patches(x, w, h, 420, 8, 34, r => r() > 0.5 ? 'rgba(190,190,190,.35)' : 'rgba(60,60,60,.35)'); fibres(x, w, h, 24000, 13, 40, ['rgba(230,230,230,.30)', 'rgba(30,30,30,.26)', 'rgba(170,170,170,.35)'], 2.0); }, { srgb: false, ...rep });
    /* twill under a brushed nap */
    const twill = (x, w, h, lo, hi, al) => { const c = 64, s = w / c; for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) { const over = ((i + j) % 4) < 2, v = hash(i, j, 4); x.fillStyle = `rgba(${over ? hi : lo},${al * (0.6 + 0.6 * v)})`; if (over) x.fillRect(i * s + 1, j * s - s * 0.45, s - 2, s * 1.7); else x.fillRect(i * s - s * 0.45, j * s + 1, s * 1.7, s - 2); } };
    const woolC = F.paint(N, N, (x, w, h) => { x.fillStyle = '#252a39'; x.fillRect(0, 0, w, h); twill(x, w, h, '24,28,40', '52,58,76', 0.55); patches(x, w, h, 30, 3, 170, r => r() > 0.5 ? 'rgba(60,66,84,.18)' : 'rgba(18,20,30,.2)'); fibres(x, w, h, 15000, 21, 34, ['rgba(92,98,116,.28)', 'rgba(16,18,28,.36)', 'rgba(58,64,84,.4)', 'rgba(140,140,146,.12)'], 1.2, PI / 4); fibres(x, w, h, 5000, 23, 40, ['rgba(120,124,136,.16)', 'rgba(14,16,24,.25)'], 1.1); }, rep);
    const woolB = F.paint(N, N, (x, w, h) => { x.fillStyle = '#707070'; x.fillRect(0, 0, w, h); twill(x, w, h, '60,60,60', '190,190,190', 0.5); fibres(x, w, h, 14000, 25, 32, ['rgba(230,230,230,.24)', 'rgba(20,20,20,.24)', 'rgba(150,150,150,.3)'], 1.6, PI / 4); }, { srgb: false, ...rep });
    /* knit: rows of little Vs */
    const knit = (x, w, h, a, b) => { const c = 32, rws = 40, sx = w / c, sy = h / rws; x.lineCap = 'round'; for (let j = -1; j <= rws; j++) for (let i = 0; i < c; i++) for (const s of [-1, 1]) { const X = (i + 0.5) * sx, Y = j * sy, g = x.createLinearGradient(X + s * sx * 0.44, Y, X, Y + sy); g.addColorStop(0, a); g.addColorStop(1, b); x.strokeStyle = g; x.lineWidth = sx * 0.40; x.beginPath(); x.moveTo(X + s * sx * 0.32, Y - sy * 0.1); x.quadraticCurveTo(X + s * sx * 0.3, Y + sy * 0.5, X + s * sx * 0.1, Y + sy * 1.05); x.stroke(); } };
    const sockC = F.paint(N, N, (x, w, h) => { x.fillStyle = '#b9ab92'; x.fillRect(0, 0, w, h); knit(x, w, h, '#efe5d0', '#d9ccb3'); fibres(x, w, h, 9000, 31, 40, ['rgba(255,248,232,.25)', 'rgba(150,134,108,.2)'], 1.2); }, rep), sockB = F.paint(N, N, (x, w, h) => { x.fillStyle = '#222'; x.fillRect(0, 0, w, h); knit(x, w, h, '#ddd', '#888'); fibres(x, w, h, 9000, 33, 40, ['rgba(255,255,255,.18)', 'rgba(0,0,0,.18)'], 1.5); }, { srgb: false, ...rep });
    const gumB = F.paint(512, 512, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); patches(x, w, h, 900, 41, 14, r => r() > 0.5 ? 'rgba(170,170,170,.3)' : 'rgba(80,80,80,.3)'); }, { srgb: false, ...rep });
    return M = {
      felt: F.mat('#ffffff', 0.95, { map: feltC, bumpMap: feltB, bumpScale: 2.2, sheen: 0.55, sheenRoughness: 0.55, sheenColor: F.col('#cfc6b6') }),
      sole: F.mat('#b99a6c', 0.58, { bumpMap: gumB, bumpScale: 0.8, sheen: 0.1 }),
      thread: F.mat('#e6dcc6', 0.7, { sheen: 0.5, sheenRoughness: 0.5, sheenColor: F.col('#fff4dc') }),
      sock: F.mat('#ffffff', 0.95, { map: sockC, bumpMap: sockB, bumpScale: 2.5, sheen: 0.6, sheenRoughness: 0.6, sheenColor: F.col('#fff0d8') }),
      wool: F.mat('#ffffff', 0.92, { map: woolC, bumpMap: woolB, bumpScale: 1.6, sheen: 0.8, sheenRoughness: 0.5, sheenColor: F.col('#5a6684'), side: T.DoubleSide })
    };
  };

  F.makeStep = () => {
    const group = new T.Group(), m = mats(), bones = [new T.Bone(), new T.Bone(), new T.Bone()], [toe, foot, shin] = bones;
    toe.position.set(...BALL); foot.position.set(0, 0, 0); shin.position.set(ANKLE[0] - BALL[0], ANKLE[1] - BALL[1], ANKLE[2] - BALL[2]); const base = new T.Group(); group.add(base); base.add(toe, foot); foot.position.copy(toe.position); foot.add(shin); base.updateMatrixWorld(true);
    const skeleton = new T.Skeleton(bones), skin = (g, mat) => { const o = new T.SkinnedMesh(g, mat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; base.add(o); o.bind(skeleton, new T.Matrix4()); return o; };
    const s = shoe(), k = sock(), t = trouser();
    skin(s.up.boxed(0.62).geo(), m.felt); skin(s.sole.geo(), m.sole); skin(s.thread.geo(), m.thread); skin(k.bag.geo(), m.sock);
    const wool = skin(t.g, m.wool); wool.morphTargetInfluences = [0, 0]; wool.morphTargetDictionary = {};
    const set = ({ lift = 0, roll = 0, land = 0 } = {}) => {
      const L = clamp(lift), p = pose(L, land); base.position.y = p.y; base.rotation.z = roll * 6 * D; toe.rotation.x = p.toe; foot.rotation.x = p.foot; shin.rotation.x = p.shin - p.foot; shin.rotation.z = -roll * 3 * D;
      const a = clamp(L / 0.35), b = clamp((L - 0.35) / 0.65); wool.morphTargetInfluences[0] = smooth(a) * (1 - smooth(b)); wool.morphTargetInfluences[1] = smooth(b);
    };
    set({ lift: 0 }); return { group, set };
  };

  /* the shot at 14.0, on a stand-in tile */
  const liftAt = t => t < 1 ? Math.pow(Math.sin(PI * Math.pow(clamp(0.45 + t * 0.6), 0.8)), 0.8) * (t < 0.92 ? 1 : 0) : Math.pow(Math.sin(PI * Math.pow(clamp((t - 1.15) / 0.85) * 0.6, 0.8)), 0.8);
  let P;
  F.demos.step = {
    build() {
      const g = new T.Group(), step = F.makeStep(), gm = F.mat('#141a2c', 0.22, { clearcoat: 1, clearcoatRoughness: 0.12, emissive: '#ffd21f', emissiveIntensity: 1.1 }), hex = F.mesh(F.slab(F.hexShape(1.7), 0.34, 0.06), gm, 1.56, 0.12, 2.7);
      const rug = F.mesh(new T.CylinderGeometry(7.5, 7.6, 0.12, 90), F.mat('#8f8368', 1), 0, 0.06, 0), floor = F.mesh(new T.PlaneGeometry(90, 90).rotateX(-PI / 2), F.mat('#2c1d13', 0.4)), wall = F.mesh(new T.PlaneGeometry(90, 40), F.mat('#16203d', 1), 0, 20, -17), l = new T.PointLight('#ffd21f', 10, 14, 2);
      step.group.position.set(1.56, 0.41, 3.2); step.group.rotation.y = PI; g.add(step.group, hex, rug, floor, wall, l); P = { step, l, gm, g, hex, room: [rug, floor, wall] }; F.stepDemo = P; return g;
    },
    set(t) { P.step.set({ lift: P.force == null ? liftAt(t) : P.force, roll: P.roll || 0, land: P.land || 0 }); P.l.position.set(1.56 + F.sample[0] * 0.9, 1.45, 2.7 + F.sample[1] * 0.9); P.l.intensity = P.glow == null ? 10 : P.glow; P.gm.emissiveIntensity = P.glow == null ? 1.1 : P.glow / 9; },
    cam(t) { return P.cam || { at: [lerp(6.4, 5.6, clamp(t)), 1.5, lerp(9.8, 9, clamp(t))], look: [1.3, 1.15, 2.4], fov: 35, aperture: 0.13, focus: [1.6, 0.5, 3.2] }; },
    look: () => Object.assign({ env: 'night', envPower: 0.55, bg: '#04060c', fog: ['#070b16', 24, 60], box: [1, 2, 3, 8], key: { at: [6, 8, 5], color: '#ffcf98', power: 1.5, size: 0.3 }, dome: { color: '#8a97c0', power: 0.5 }, rim: { at: [-6, 4.5, -9], color: '#9dbaff', power: 1.6, size: 0.15 }, exposure: 1.1, bloom: 0.08 }, P.look)
  };
}
