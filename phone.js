/* The phone, and the app running on it. The screen is drawn fresh for every frame from the time alone. */
{
  const F = Film, T = F.T, { clamp, lerp, ramp, out, smooth, spring, bump } = F, YEL = '#ffd21f', BONE = '#f3ede0', INK = '#0a0f1e', DIM = '#8d97b5';
  const W = 1000, H = 2120, FONT = '"Atkinson Hyperlegible Next",Verdana,sans-serif';
  const VAL = [3, 3.4, 3.9, 4.5, 5], PTS = VAL.map((v, i) => [90 + i * 205, 1050 - (v - 3) * 115]), AT = [22.4, 22.6, 22.8, 23.0, 23.2], UP = 23.4;
  const hexPath = (x, cx, cy, r, round = 0.16) => { const p = Array.from({ length: 6 }, (_, i) => [cx + Math.cos(i * Math.PI / 3 - Math.PI / 2) * r, cy + Math.sin(i * Math.PI / 3 - Math.PI / 2) * r]); x.beginPath(); p.forEach((q, i) => { const a = p[(i + 5) % 6], b = p[(i + 1) % 6], m = (u, v, k) => [lerp(u[0], v[0], k), lerp(u[1], v[1], k)], s = m(q, a, round), e = m(q, b, round); i ? x.lineTo(...s) : x.moveTo(...s); x.quadraticCurveTo(q[0], q[1], ...e); }); x.closePath(); };
  F.hexPath = hexPath;
  const curve = k => { /* smooth line through the points, k 0..1 along x */
    const u = clamp(k) * 4, i = Math.min(3, Math.floor(u)), f = u - i, p = j => PTS[clamp(j, 0, 4)], h = (a, b, c, d) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); return [lerp(p(i)[0], p(i + 1)[0], f), h(p(i - 1)[1], p(i)[1], p(i + 1)[1], p(i + 2)[1])]; };
  function draw(x, t) {
    const txt = (s, X, Y, z, w = 600, c = BONE, al = 'left', tr = -0.02) => { x.font = `${w} ${z}px ${FONT}`; x.fillStyle = c; x.textAlign = al; x.letterSpacing = tr * z + 'px'; x.fillText(s, X, Y); };
    x.globalAlpha = 1; const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#141c36'); g.addColorStop(1, '#0a0f1e'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const up = spring(t - UP, 2.4, 8), k = t < AT[0] ? 0.012 * ramp(t, 22.2, 22.4) : Math.max(0.012, 0) + 0.988 * AT.reduce((a, h, i) => i && t >= AT[i - 1] ? (i - 1 + F.inout(ramp(t, AT[i - 1], h), 2)) / 4 : a, 0);
    txt('Your average pull', 90, 470, 58, 600, DIM); const v = 3 + (1050 - curve(k)[1]) / 115; txt(v.toFixed(1), 84, 680, 230, 800, BONE, 'left', -0.05);
    x.globalAlpha = ramp(t, 22.15, 22.4); txt('of 10', 440, 680, 58, 600, DIM); txt('Example data', 910, 680, 46, 400, DIM, 'right', 0); x.globalAlpha = 1;
    x.strokeStyle = 'rgba(160,176,220,.16)'; x.lineWidth = 3; [770, 870, 970, 1070].forEach(y => { x.beginPath(); x.moveTo(90, y); x.lineTo(910, y); x.stroke(); });
    /* the line is the same light that ran up her leg */
    const n = 90, head = curve(k); if (k > 0) {
      const a = x.createLinearGradient(0, 790, 0, 1090); a.addColorStop(0, 'rgba(255,210,31,.30)'); a.addColorStop(1, 'rgba(255,210,31,0)'); x.fillStyle = a; x.beginPath(); x.moveTo(90, 1090); for (let i = 0; i <= n; i++) x.lineTo(...curve(k * i / n)); x.lineTo(head[0], 1090); x.fill();
      x.lineCap = x.lineJoin = 'round'; [[26, 0.18], [13, 1]].forEach(([w, o]) => { x.globalAlpha = o; x.strokeStyle = YEL; x.lineWidth = w; x.beginPath(); for (let i = 0; i <= n; i++) { const q = curve(k * i / n); i ? x.lineTo(...q) : x.moveTo(...q); } x.stroke(); }); x.globalAlpha = 1;
      const r = x.createRadialGradient(head[0], head[1], 0, head[0], head[1], 120); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(0.16, 'rgba(255,240,170,.95)'); r.addColorStop(0.3, 'rgba(255,214,60,.4)'); r.addColorStop(1, 'rgba(255,200,30,0)'); x.globalCompositeOperation = 'lighter'; x.fillStyle = r; x.fillRect(head[0] - 120, head[1] - 120, 240, 240); x.globalCompositeOperation = 'source-over';
    }
    PTS.forEach((p, i) => { const s = spring(t - AT[i], 3, 10); if (t < AT[i]) return; x.fillStyle = INK; x.beginPath(); x.arc(p[0], p[1], 24 * s, 0, 7); x.fill(); x.fillStyle = i === 4 ? '#fff6cf' : YEL; x.beginPath(); x.arc(p[0], p[1], 15 * s, 0, 7); x.fill(); });
    ['Week 1', '2', '3', '4', '5'].forEach((s, i) => txt(s, i ? PTS[i][0] : 70, 1165, 46, 600, DIM, i ? 'center' : 'left', 0));
    /* levels */
    const cy = 245; for (let i = 0; i < 5; i++) {
      const cx = 122 + i * 189, on = i < 3, nu = i === 3, s = nu ? 1 + 0.32 * bump(t, UP, 0.03, 0.35) : 1; hexPath(x, cx, cy, 98 * s); x.fillStyle = on ? YEL : '#1b2544'; x.fill();
      if (nu && t > UP) { x.save(); x.clip(); x.fillStyle = YEL; x.beginPath(); x.arc(cx, cy, 130 * clamp(up), 0, 7); x.fill(); x.restore(); const q = ramp(t, UP, UP + 0.45); x.globalAlpha = 1 - q; x.strokeStyle = YEL; x.lineWidth = 10 * (1 - q) + 1; hexPath(x, cx, cy, 98 + 90 * out(q)); x.stroke(); x.globalAlpha = 1; }
      const lit = on || (nu && t > UP + 0.04); txt(String(i + 1), cx, cy + 36, 104, 800, lit ? INK : '#5a6690', 'center', -0.03);
    }
    x.globalAlpha = ramp(t, UP, UP + 0.08); txt('Level 4 unlocked', 90, 1400, 88, 800, YEL, 'left', -0.03); x.globalAlpha = 1 - x.globalAlpha; txt('Catch the light', 90, 1400, 88, 800, BONE, 'left', -0.03); x.globalAlpha = 1;
    txt('Your sleeve and 7 tiles are connected', 90, 1480, 46, 400, DIM, 'left', -0.005);
    x.fillStyle = BONE; x.beginPath(); x.roundRect(350, 2070, 300, 12, 6); x.fill(); x.fillStyle = '#05070d'; x.beginPath(); x.arc(500, 78, 22, 0, 7); x.fill();
  }
  F.makePhone = () => {
    const g = new T.Group(), w = 4.24, h = 8.98, R = 0.62, c = document.createElement('canvas'); c.width = W; c.height = H; const X = c.getContext('2d'), tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 16; tex.generateMipmaps = true;
    const body = F.mesh(F.pill(w + 0.2, h + 0.2, 0.46, R + 0.1, 0.07), F.mat('#6b7080', 0.32, { metalness: 0.95 })); g.add(body);
    const face = F.mesh(F.pill(w + 0.08, h + 0.08, 0.06, R + 0.04, 0.03), F.mat('#020305', 0.08, { clearcoat: 1, clearcoatRoughness: 0.03 }), 0, 0, 0.225); g.add(face);
    const s = new T.Shape(), a = w / 2 - 0.07, b = h / 2 - 0.07, r = R - 0.05; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
    const sg = new T.ShapeGeometry(s, 20), P = sg.attributes.position, U = sg.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / (2 * a) + 0.5, P.getY(i) / (2 * b) + 0.5);
    const m = F.mat('#000000', 0.12, { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.95, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.5 }), scr = new T.Mesh(sg, m); scr.position.z = 0.262; g.add(scr);
    [[1.0, 0.9], [0.1, 0.55], [-0.6, 0.55]].forEach(([y, l]) => g.add(F.mesh(F.pill(0.08, l, 0.14, 0.035, 0.02), body.material, (w + 0.24) / 2, 1.6 + y, 0)));
    let last = -1; const set = ({ t = 22 } = {}) => { const f = Math.floor(t * F.FPS + 1e-3); if (f === last) return; last = f; draw(X, f / F.FPS); tex.needsUpdate = true; }; set();
    /* a point on the screen (canvas pixels) in the phone's own space */
    const at = (x, y) => new T.Vector3((x / W - 0.5) * 2 * a, (0.5 - y / H) * 2 * b, 0.27);
    return { group: g, set, at, level4: at(122 + 3 * 189, 245) };
  };
}
