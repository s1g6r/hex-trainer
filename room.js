/* The evening room: smoked-glass tiles on a wool rug, and a seated person wearing the sleeve.
   Returns null if the device can't draw 3D; the app then uses flat tiles. */
window.makeScene = function (host, calm) {
  const T = window.THREE;
  if (!T) return null;
  let gl;
  try { gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  let dirty = true, mode = 'floor', ratio = Math.min(1.75, devicePixelRatio || 1);
  gl.setPixelRatio(ratio); gl.outputEncoding = T.sRGBEncoding;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.domElement.setAttribute('aria-hidden', 'true'); host.prepend(gl.domElement);

  const col = h => new T.Color(h).convertSRGBToLinear();
  const mat = (h, rough = 0.7, more = {}) => new T.MeshStandardMaterial(Object.assign({ color: col(h), roughness: rough, metalness: 0 }, more));
  const cast = m => { m.castShadow = m.receiveShadow = true; return m; };
  const add = (to, geo, m, x = 0, y = 0, z = 0) => { const o = cast(new T.Mesh(geo, m)); o.position.set(x, y, z); to.add(o); return o; };
  const put = (to, o, x, y, z) => { o.position.set(x, y, z); to.add(o); return o; };
  let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const paint = (w, h, fn, srgb = true, wrap) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    if (wrap) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...wrap); } return t;
  };
  const glowMat = (c, o, map) => new T.MeshBasicMaterial({ color: col(c), map: map || null, transparent: true, opacity: o, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
  const litC = new T.Color(), INK = col('#0a0f22'), WHITE = new T.Color(1, 1, 1), GAUGE = col('#ffd21f'), DIM = col('#2b3557');

  const world = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 1.4, 75);
  world.background = col('#0a0f22'); world.fog = new T.Fog(col('#10182f'), 26, 62);

  /* Light from all round, so glass and floor have something to reflect. */
  {
    const env = new T.Scene(), box = new T.BoxGeometry(1, 1, 1);
    const g = (h, p, s, k) => { const m = new T.Mesh(box, new T.MeshBasicMaterial({ color: col(h).multiplyScalar(k), side: T.DoubleSide })); m.position.set(...p); m.scale.set(...s); env.add(m); };
    g('#26345f', [0, 0, 0], [20, 14, 20], 0.5); g('#9db4ff', [-8, 2, -3], [0.2, 5, 5], 7); g('#ffbf73', [7, 3, -4], [1.6, 1.6, 1.6], 12); g('#ffe9cc', [2, 6.8, 2], [5, 0.1, 2], 3); g('#5a3a24', [0, -6.9, 0], [20, 0.1, 20], 0.6);
    const pm = new T.PMREMGenerator(gl); world.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
  }
  const soft = paint(128, 128, x => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.42)'); g.addColorStop(0.65, 'rgba(255,255,255,.09)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });

  /* ---------- room ---------- */
  const WALL = -7.4, room = new T.Group(); world.add(room);
  const planks = bump => (x, w, h) => {
    seed = 21; const n = 7, bw = w / n;
    for (let i = 0; i < n; i++) {
      let y = -rnd() * 500;
      while (y < h) {
        const len = 420 + rnd() * 460, l = 17 + rnd() * 9, v = 120 + Math.floor(rnd() * 12);
        x.fillStyle = bump ? `rgb(${v},${v},${v})` : `hsl(${20 + rnd() * 6} ${34 + rnd() * 10}% ${l}%)`; x.fillRect(i * bw, y, bw, len);
        for (let k = 0; k < 44; k++) {
          const dark = rnd() < 0.7; x.strokeStyle = bump ? `rgba(60,60,60,${0.1 + rnd() * 0.25})` : dark ? `rgba(18,8,2,${0.1 + rnd() * 0.3})` : `rgba(190,130,80,${0.04 + rnd() * 0.1})`;
          x.lineWidth = 0.5 + rnd() * 2; const gx = i * bw + rnd() * bw, d = (rnd() - 0.5) * 26; x.beginPath(); x.moveTo(gx, y); x.bezierCurveTo(gx + d, y + len / 3, gx - d, y + len / 1.5, gx + d / 2, y + len); x.stroke();
        }
        x.fillStyle = bump ? '#000' : 'rgba(6,3,1,.85)'; x.fillRect(i * bw, y + len - 2, bw, 3); y += len;
      }
      x.fillStyle = bump ? '#000' : 'rgba(6,3,1,.85)'; x.fillRect(i * bw, 0, 3, h);
    }
  };
  const wood = paint(1024, 1024, planks(false), true, [5, 5]), woodB = paint(1024, 1024, planks(true), false, [5, 5]);
  const floor = new T.Mesh(new T.PlaneGeometry(70, 70), new T.MeshStandardMaterial({ map: wood, bumpMap: woodB, bumpScale: 0.02, roughness: 0.34 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; room.add(floor);
  const plaster = paint(512, 512, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); for (let i = 0; i < 12000; i++) { const g = 105 + rnd() * 46; x.fillStyle = `rgba(${g},${g},${g},.3)`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 1 + rnd() * 11, 0.8 + rnd() * 2.6, rnd() * 3, 0, 7); x.fill(); } }, false, [9, 4]);
  const wall = new T.Mesh(new T.PlaneGeometry(70, 32), mat('#3a4c84', 0.95, { bumpMap: plaster, bumpScale: 0.05, envMapIntensity: 0.5 })); wall.position.set(0, 16, WALL); wall.receiveShadow = true; room.add(wall);
  add(room, new T.BoxGeometry(70, 0.8, 0.16), mat('#2a375f', 0.55), 0, 0.4, WALL + 0.08);

  /* wool rug */
  const loops = bump => (x, w) => {
    seed = 5; const c = w / 2; x.fillStyle = bump ? '#444' : '#8e7c60'; x.fillRect(0, 0, w, w);
    for (let i = 0; i < 90000; i++) {
      const px = rnd() * w, py = rnd() * w, d = Math.hypot(px - c, py - c), band = d > 474 ? 0 : d > 438 ? 1 : d > 428 ? 2 : 0, l = rnd();
      x.fillStyle = bump ? `rgba(${150 + l * 105},${150 + l * 105},${150 + l * 105},.75)` : band === 1 ? `hsl(${222 + l * 6} 42% ${18 + l * 13}%)` : band === 2 ? `hsl(12 62% ${38 + l * 16}%)` : `hsl(${36 + l * 6} ${22 + l * 10}% ${50 + l * 24}%)`;
      x.beginPath(); x.ellipse(px, py, 3.1, 1.9, rnd() * 3.14, 0, 7); x.fill();
    }
  };
  const rugMat = new T.MeshStandardMaterial({ map: paint(1024, 1024, loops(false)), bumpMap: paint(1024, 1024, loops(true), false), bumpScale: 0.05, roughness: 1, envMapIntensity: 0.2, color: col('#a59a8b') });
  const rug = new T.Mesh(new T.CylinderGeometry(6.3, 6.36, 0.12, 120), [mat('#8a7a60', 1), rugMat, mat('#111111')]); rug.position.y = 0.06; rug.receiveShadow = true; room.add(rug);

  function pill(w, h, d, r, m, bevel = 0.05) {
    const s = new T.Shape(), x = w / 2 - r, y = h / 2 - r;
    s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, 1.5 * Math.PI); s.absarc(x, -y, r, 1.5 * Math.PI, 2 * Math.PI);
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.01, d - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 14 }); g.translate(0, 0, -(d - bevel * 2) / 2);
    return cast(new T.Mesh(g, m));
  }

  /* window at dusk, with its light falling into the room */
  const view = paint(512, 640, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1f3a86'); g.addColorStop(0.5, '#7d86c9'); g.addColorStop(0.74, '#f0a98a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    [['#4d5795', 455, 40], ['#2c3568', 505, 50], ['#141a38', 560, 34]].forEach(([c, y, a], k) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 6) x.lineTo(i, y + Math.sin(i / (70 + k * 22) + k * 2) * a * 0.5 + Math.sin(i / 19 + k) * 6); x.lineTo(w, h); x.fill(); });
    for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(255,214,140,${0.5 + rnd() * 0.5})`; x.fillRect(rnd() * w, 566 + rnd() * 56, 3, 4); }
  });
  const win = new T.Group(); win.position.set(-9.6, 6.6, WALL); room.add(win);
  const pane = new T.Mesh(new T.PlaneGeometry(4.2, 5.6), new T.MeshBasicMaterial({ map: view })); pane.position.z = 0.04; win.add(pane);
  const frame = mat('#1c2542', 0.5); [[0, 2.85, 4.7, 0.26], [0, -2.85, 4.9, 0.3], [-2.2, 0, 0.26, 5.7], [2.2, 0, 0.26, 5.7], [0, 0, 0.13, 5.6], [0, 0.6, 4.2, 0.13]].forEach(([x, y, w, h]) => add(win, new T.BoxGeometry(w, h, 0.26), frame, x, y, 0.12));
  add(win, new T.BoxGeometry(5.2, 0.18, 0.8), frame, 0, -3.04, 0.38);
  const shaftTex = paint(64, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const e = x.createLinearGradient(0, 0, w, 0); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(0.3, 'rgba(0,0,0,0)'); e.addColorStop(0.7, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = e; x.fillRect(0, 0, w, h);
  });
  const shafts = [0, 1, 2].map(i => { const m = new T.Mesh(new T.PlaneGeometry(2.2 + i * 0.5, 13), glowMat('#8fa8ff', 0.1, shaftTex)); m.position.set(-6.4 + i * 0.7, 4.2, WALL + 2.4 + i * 0.9); m.rotation.set(-0.5, 0.35, 0.72); room.add(m); return m; });

  /* lamp */
  const lamp = new T.Group(); lamp.position.set(8.6, 0, -5.2); room.add(lamp); const brass = mat('#a8793a', 0.28, { metalness: 0.9 });
  add(lamp, new T.CylinderGeometry(0.85, 0.95, 0.14, 48), brass, 0, 0.07); add(lamp, new T.CylinderGeometry(0.055, 0.055, 6.4, 16), brass, 0, 3.2);
  const linen = paint(256, 256, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 3) { x.fillStyle = `rgba(150,110,60,${rnd() * 0.28})`; x.fillRect(i, 0, 1.4, 256); x.fillStyle = `rgba(150,110,60,${rnd() * 0.24})`; x.fillRect(0, i, 256, 1.4); } }, true, [3, 1]);
  const shadeMat = mat('#e9c48e', 0.95, { map: linen, emissive: col('#ff9d42'), emissiveMap: linen, side: T.DoubleSide });
  const shade = new T.Mesh(new T.CylinderGeometry(0.8, 1.4, 1.8, 48, 1, true), shadeMat); shade.position.y = 6.6; lamp.add(shade);
  const halo = new T.Sprite(new T.SpriteMaterial({ map: soft, color: col('#ff9a40'), transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false })); halo.position.set(8.6, 6.5, -5.4); halo.scale.set(11, 11, 1); room.add(halo);
  const lampLight = new T.PointLight(col('#ffa24d'), 3, 22, 1.7); lampLight.position.set(7.6, 6.2, -4.2); room.add(lampLight);
  /* plant, mostly a shape against the lamp */
  const plant = new T.Group(); plant.position.set(11.4, 0, -4.4); room.add(plant); add(plant, new T.CylinderGeometry(0.95, 0.7, 1.6, 40), mat('#6b4636', 0.8), 0, 0.8);
  {
    const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.42, 0.9, 0, 2.6); s.quadraticCurveTo(-0.42, 0.9, 0, 0);
    const g = new T.ShapeGeometry(s, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow(p.getY(i) / 2.6, 2) * 0.95 - Math.abs(p.getX(i)) * 0.25); g.computeVertexNormals();
    const leaf = [mat('#1f4a3a', 0.5, { side: T.DoubleSide }), mat('#2d6349', 0.5, { side: T.DoubleSide })];
    for (let i = 0; i < 26; i++) { const l = cast(new T.Mesh(g, leaf[i % 2])), a = i * 2.4, up = i / 26; put(plant, l, Math.cos(a) * 0.18, 1.5 + up * 0.6, Math.sin(a) * 0.18); l.rotation.order = 'YXZ'; l.rotation.set(1.05 - up * 0.85, a, 0); l.scale.setScalar(0.9 + up * 0.7); }
  }

  /* ---------- giant letters standing on the floor ---------- */
  let word = null, wordH = 0.3, signY = 0, signRise = 1; const wc = document.createElement('canvas'); wc.width = 2048; wc.height = 640; const wt = new T.CanvasTexture(wc); wt.anisotropy = 8;
  const sign = new T.Group(); room.add(sign); const signGeo = new T.PlaneGeometry(1, 0.3125);
  const face = new T.MeshStandardMaterial({ color: col('#e8dfcf'), alphaMap: wt, alphaTest: 0.5, roughness: 0.8, envMapIntensity: 0.6, emissive: col('#ffd21f'), emissiveIntensity: 0 });
  const edge = new T.MeshStandardMaterial({ color: col('#7d7566'), alphaMap: wt, alphaTest: 0.5, roughness: 0.9, envMapIntensity: 0.4 });
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, alphaMap: wt, alphaTest: 0.5 });
  for (let i = 0; i < 9; i++) { const m = new T.Mesh(signGeo, i === 8 ? face : edge); m.position.z = i * 0.055; m.receiveShadow = i === 8; if (i === 0) { m.castShadow = true; m.customDepthMaterial = depth; } sign.add(m); }
  function drawWord() {
    const x = wc.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 640);
    if (word) { let s = 780; const f = () => (x.font = `800 ${s}px "Atkinson Hyperlegible Next","Atkinson Hyperlegible",Verdana,sans-serif`); f(); while (x.measureText(word).width > 2010 || s * 0.7 > 610) { s -= 8; f(); } x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(word, 1024, 636); wordH = s * 0.7 / 2048; }
    wt.needsUpdate = true; dirty = true;
  }
  document.fonts && document.fonts.load('800 100px "Atkinson Hyperlegible Next"').then(drawWord).catch(() => {});

  /* ---------- light ---------- */
  const sky = new T.HemisphereLight(col('#8ea6f0'), col('#5a3a22'), 0.4); world.add(sky);
  const key = new T.DirectionalLight(col('#ffd3a1'), 2); key.position.set(6.5, 10, 6.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 11, bottom: -10, near: 1, far: 36 }); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; world.add(key);
  const rim = new T.DirectionalLight(col('#7f9dff'), 1.5); rim.position.set(-9, 7, -6); world.add(rim);
  const spill = [0, 1, 2].map(() => { const l = new T.PointLight(0xffffff, 0, 8, 1.6); world.add(l); return l; });
  let mood = 0, moodTo = 0, party = 0;

  /* dust in the light, and sparks for wins */
  const cloud = (n, c, sizeOf, o) => { const p = new Float32Array(n * 3), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.Points(g, new T.PointsMaterial({ map: soft, color: col(c), size: sizeOf, transparent: true, opacity: o, depthWrite: false, blending: T.AdditiveBlending })); m.frustumCulled = false; world.add(m); return { p, m, g }; };
  const N = 150, dust = cloud(N, '#ffcf94', 0.075, 0.55), ds = []; for (let i = 0; i < N; i++) { dust.p[i * 3] = (rnd() - 0.5) * 20; dust.p[i * 3 + 1] = rnd() * 7.5; dust.p[i * 3 + 2] = -6 + rnd() * 12; ds.push(0.1 + rnd() * 0.3); }
  const SN = 130, sparks = cloud(SN, '#ffc93a', 0.24, 0), sv = Array.from({ length: SN }, () => ({ x: 0, y: 0, z: 0, life: 0 }));

  /* ---------- tiles ---------- */
  const board = new T.Group(); world.add(board);
  function hexShape(R, round, hole) {
    const make = (R, S) => { const pts = Array.from({ length: 6 }, (_, i) => new T.Vector2(Math.cos(i * Math.PI / 3 + Math.PI / 6) * R, Math.sin(i * Math.PI / 3 + Math.PI / 6) * R)); pts.forEach((p, i) => { const a = p.clone().lerp(pts[(i + 5) % 6], round), b = p.clone().lerp(pts[(i + 1) % 6], round); if (i) S.lineTo(a.x, a.y); else S.moveTo(a.x, a.y); S.quadraticCurveTo(p.x, p.y, b.x, b.y); }); S.closePath(); return S; };
    const s = make(R, new T.Shape()); if (hole) s.holes.push(make(hole, new T.Path())); return s;
  }
  const slab = (R, h, b, hole) => { const g = new T.ExtrudeGeometry(hexShape(R, 0.17, hole), { depth: h, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 6, curveSegments: 8 }); g.rotateX(-Math.PI / 2); return g; };
  const bodyGeo = slab(0.88, 0.1, 0.05), capGeo = slab(0.7, 0.05, 0.045), lineGeo = slab(0.8, 0.012, 0, 0.765), ringGeo = new T.ShapeGeometry(hexShape(1, 0.17, 0.93), 8); ringGeo.rotateX(-Math.PI / 2);
  { const p = capGeo.attributes.position, u = capGeo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 1.5 + 0.5, -p.getZ(i) / 1.5 + 0.5); }
  const grit = paint(256, 256, x => { for (let i = 0; i < 256; i += 2) for (let j = 0; j < 256; j += 2) { const v = 140 + rnd() * 90; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, j, 2, 2); } }, false, [3, 3]);
  const bodyMat = mat('#29314d', 0.62, { bumpMap: grit, bumpScale: 0.004, envMapIntensity: 0.9 });
  const lens = paint(256, 256, x => { const g = x.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#d8d8d8'); g.addColorStop(1, '#8d8d8d'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); });
  const OFF = col('#0d1428'), GHOST = col('#7f93d6'), LINE = col('#9db3ff'), S3 = Math.sqrt(3), tiles = new Map(); let size = 1;
  const at = k => { const [q, r] = k.split(',').map(Number), d = 1.12; return [S3 * d * (q + r / 2), 1.5 * d * r]; };
  const legend = l => paint(512, 512, x => {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; let s = 126; const f = () => (x.font = `800 ${s}px "Atkinson Hyperlegible Next","Atkinson Hyperlegible",Verdana,sans-serif`); f(); while (x.measureText(l.text).width > 408) { s -= 4; f(); }
    x.fillText(l.text, 256, l.dots == null ? 262 : 232);
    if (l.dots != null) for (let i = 0; i < 5; i++) { x.beginPath(); for (let k = 0; k < 6; k++) x.lineTo(164 + i * 46 + Math.cos(k * Math.PI / 3 + 0.5236) * 16, 338 + Math.sin(k * Math.PI / 3 + 0.5236) * 16); x.closePath(); x.globalAlpha = i < l.dots ? 1 : 0.28; x.fill(); }
  });
  function addTile(k, ghost, l) {
    const g = new T.Group(), [x, z] = at(k); g.position.set(x, 0, z);
    const cap = cast(new T.Mesh(capGeo, new T.MeshPhysicalMaterial({ color: OFF.clone(), roughness: 0.42, clearcoat: ghost ? 0 : 1, clearcoatRoughness: 0.16, envMapIntensity: 0.9, emissive: 0x000000, emissiveMap: lens, transparent: ghost, opacity: ghost ? 0.4 : 1 }))); cap.position.y = ghost ? 0 : 0.16; cap.castShadow = !ghost; g.add(cap);
    const t = { key: k, g, cap, ghost, l, on: 0, want: 0, hover: 0, hot: false, color: col('#ffd21f'), press: 0, pv: 0, show: calm ? 1 : 0, dim: false };
    if (!ghost) {
      const b = cast(new T.Mesh(bodyGeo, bodyMat)); b.position.y = 0.05; t.line = new T.Mesh(lineGeo, new T.MeshBasicMaterial({ color: LINE.clone() })); t.line.position.y = 0.197; g.add(b, t.line);
      t.glow = new T.Mesh(new T.PlaneGeometry(5, 5), glowMat('#ffd21f', 0, soft)); t.glow.rotation.x = -Math.PI / 2; t.glow.position.y = 0.03; g.add(t.glow);
      if (l) { t.leg = new T.Mesh(new T.PlaneGeometry(1.34, 1.34), new T.MeshBasicMaterial({ map: legend(l), transparent: true, depthWrite: false })); t.leg.rotation.x = -Math.PI / 2; t.leg.renderOrder = 2; g.add(t.leg); if (l.fresh && !calm) t.show = -1.4; }
    }
    board.add(g); tiles.set(k, t);
  }
  let layoutKey = '', wasMenu = false;
  function setLayout(cells, ghosts = [], labels = null) {
    const k = cells.join('|') + '#' + ghosts.join('|') + '#' + JSON.stringify(labels); if (k === layoutKey) return; layoutKey = k; const had = new Map(tiles), swap = !!labels !== wasMenu; wasMenu = !!labels;
    tiles.forEach(t => { board.remove(t.g); t.cap.material.dispose(); if (t.leg) { t.leg.material.map.dispose(); t.leg.material.dispose(); } }); tiles.clear();
    cells.forEach(c => { const l = labels && labels[c]; addTile(c, false, l); if (had.has(c) && !(l && l.fresh)) tiles.get(c).show = swap ? 1 : had.get(c).show; }); ghosts.forEach(c => { addTile(c, true); tiles.get(c).show = 1; }); if (swap) stand(); dirty = true;
  }
  document.fonts && document.fonts.load('800 100px "Atkinson Hyperlegible Next"').then(() => tiles.forEach(t => { if (t.leg) { t.leg.material.map.dispose(); t.leg.material.map = legend(t.l); } })).catch(() => {});
  const light = (k, c) => { const t = tiles.get(k); if (!t) return; if (c) { t.color.copy(col(c)); t.want = 1; } else t.want = 0; };
  /* rings that spread over the rug from a press */
  const rings = Array.from({ length: 8 }, () => { const m = new T.Mesh(ringGeo, glowMat('#ffd21f', 0)); m.visible = false; board.add(m); return { m, t: 9 }; }); let ringI = 0;
  const ripple = (k, c, big = 1) => { const t = tiles.get(k); if (!t || calm) return; const r = rings[ringI++ % rings.length]; r.m.position.set(t.g.position.x, 0.035 + ringI % 8 * 0.002, t.g.position.z); r.m.material.color.copy(col(c)); r.t = 0; r.big = big; r.m.visible = true; };
  const press = (k, c) => { const t = tiles.get(k); if (t) { t.pv = -6; if (c) ripple(k, c); } };
  const dark = () => tiles.forEach(t => (t.want = 0));
  const only = ks => tiles.forEach(t => (t.dim = !!ks && !ks.includes(t.key)));

  /* table */
  const table = new T.Group(); world.add(table); const TOP = 2.55, tw = wood.clone(), tb = woodB.clone(); [tw, tb].forEach(t => { t.needsUpdate = true; t.repeat.set(0.75, 0.75); });
  const oak = mat('#3a2418', 0.4), grain = new T.MeshStandardMaterial({ map: tw, bumpMap: tb, bumpScale: 0.01, color: new T.Color(1.9, 1.7, 1.5), roughness: 0.32, envMapIntensity: 0.9 });
  add(table, new T.CylinderGeometry(4.6, 4.5, 0.22, 96), [oak, grain, oak], 0, TOP - 0.11); add(table, new T.CylinderGeometry(0.42, 0.55, 2.2, 32), oak, 0, 1.2); add(table, new T.CylinderGeometry(1.7, 1.9, 0.18, 48), oak, 0, 0.1);

  /* ---------- the person, seated, facing +x. The near arm and leg wear the sleeve. ---------- */
  const knitB = paint(128, 128, x => { x.fillStyle = '#333'; x.fillRect(0, 0, 128, 128); x.lineCap = 'round'; x.lineWidth = 6; x.strokeStyle = '#ddd'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const a = i * 16 + 8, b = j * 16; x.beginPath(); x.moveTo(a - 5, b); x.lineTo(a, b + 12); x.lineTo(a + 5, b); x.stroke(); } }, false, [16, 15]);
  const twillB = paint(64, 64, x => { x.fillStyle = '#666'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#ccc'; x.lineWidth = 3.4; for (let i = -64; i < 128; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 32, 64); x.stroke(); } }, false, [22, 14]);
  const wovenB = paint(64, 64, x => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = (i + j) % 2 ? 200 : 90; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i * 8, j * 8, 7, 7); } }, false, [9, 9]);
  const hairB = paint(256, 64, x => { x.fillStyle = '#777'; x.fillRect(0, 0, 256, 64); for (let i = 0; i < 420; i++) { const v = 60 + rnd() * 190, a = rnd() * 256; x.strokeStyle = `rgba(${v},${v},${v},.6)`; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + (rnd() - 0.5) * 14, 64); x.stroke(); } }, false, [2, 1]);
  const M = {
    skin: mat('#a86f50', 0.6), lipc: mat('#74412f', 0.7), knit: mat('#b09c7c', 1, { bumpMap: knitB, bumpScale: 0.012, envMapIntensity: 0.4 }), rib: mat('#97845f', 1, { bumpMap: twillB, bumpScale: 0.014, envMapIntensity: 0.4 }), trousers: mat('#2b3557', 0.95, { bumpMap: twillB, bumpScale: 0.014, envMapIntensity: 0.45 }),
    hair: mat('#c9c6c8', 0.6, { bumpMap: hairB, bumpScale: 0.03 }), dark: mat('#15182b', 0.3), shoe: mat('#aaa294', 0.6, { bumpMap: wovenB, bumpScale: 0.006 }), sole: mat('#c4beb2', 0.5), cuff: mat('#141a30', 0.8, { bumpMap: wovenB, bumpScale: 0.012, side: T.DoubleSide }), strap: mat('#b9c0d8', 0.7, { bumpMap: wovenB, bumpScale: 0.01, side: T.DoubleSide }),
    body: mat('#eef0f6', 0.34), metal: mat('#9aa3b8', 0.25, { metalness: 0.95 }), band: mat('#ff5a35', 0.42, { emissive: col('#ff4a20'), emissiveIntensity: 0.15 }), cloth: mat('#7a3f35', 1, { bumpMap: wovenB, bumpScale: 0.03, envMapIntensity: 0.35 }), leg: mat('#2f1d13', 0.4), rim: mat('#8a6430', 0.3, { metalness: 0.8 })
  };
  function bone(len, r0, r1, m, bulge = 0.04) {
    const p = []; for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 - i * Math.PI / 16; p.push(new T.Vector2(Math.cos(a) * r0 + 1e-4, Math.sin(a) * r0)); }
    for (let i = 1; i < 14; i++) { const k = i / 14; p.push(new T.Vector2(r0 + (r1 - r0) * k + Math.sin(k * Math.PI) * bulge, -len * k)); }
    for (let i = 0; i <= 8; i++) { const a = -i * Math.PI / 16; p.push(new T.Vector2(Math.cos(a) * r1 + 1e-4, -len + Math.sin(a) * r1)); }
    return cast(new T.Mesh(new T.LatheGeometry(p.reverse(), 40), m));
  }
  const ball = (r, m, sx = 1, sy = 1, sz = 1) => { const o = cast(new T.Mesh(new T.SphereGeometry(r, 32, 24), m)); o.scale.set(sx, sy, sz); return o; };
  const HIP = 2.05, seat = new T.Group(); world.add(seat);
  put(seat, pill(2.3, 0.42, 2.2, 0.19, M.cloth, 0.1), 0.32, HIP - 0.62, 0); put(seat, pill(0.42, 2.5, 2.2, 0.19, M.cloth, 0.1), -0.8, HIP + 0.85, 0).rotation.z = 0.1;
  [[-0.68, 0.85], [-0.68, -0.85], [1.25, 0.85], [1.25, -0.85]].forEach(([x, z]) => add(seat, new T.CylinderGeometry(0.11, 0.07, HIP - 0.78, 16), M.leg, x, (HIP - 0.78) / 2, z));
  const her = new T.Group(), head = new T.Group(); her.position.y = HIP; seat.add(her);
  {
    const pr = [[0.02, -0.34], [0.5, -0.3], [0.64, 0], [0.6, 0.5], [0.57, 1.0], [0.62, 1.45], [0.55, 1.8], [0.34, 1.98], [0.2, 2.06], [0.01, 2.08]].map(a => new T.Vector2(...a)), t = cast(new T.Mesh(new T.LatheGeometry(new T.SplineCurve(pr).getPoints(44), 44), M.knit)); t.scale.set(0.72, 1, 1.06); t.rotation.z = -0.03; put(her, t, -0.14, 0, 0);
    const c = cast(new T.Mesh(new T.TorusGeometry(0.22, 0.085, 16, 36), M.rib)); c.rotation.set(Math.PI / 2, 0.2, 0); put(her, c, -0.1, 2.05, 0); put(her, bone(0.34, 0.17, 0.18, M.skin, 0), -0.08, 2.4, 0).rotation.z = 0.12;
    put(her, head, 0.02, 2.78, 0); put(head, ball(0.4, M.skin, 0.94, 1.12, 0.84), 0, 0, 0); put(head, ball(0.19, M.skin, 1, 0.75, 1.1), 0.12, -0.27, 0); put(head, ball(0.07, M.lipc, 0.35, 0.16, 1), 0.33, -0.22, 0); put(head, ball(0.435, M.hair, 1.0, 1.03, 0.94), -0.1, 0.11, 0); put(head, ball(0.2, M.hair, 1, 0.9, 1), -0.42, 0.34, 0); put(head, ball(0.05, M.skin, 1.3, 1.5, 0.9), 0.39, -0.05, 0);
    [-1, 1].forEach(s => { put(head, ball(0.075, M.skin, 0.7, 1.25, 0.5), -0.01, -0.03, s * 0.345); put(head, new T.Mesh(new T.TorusGeometry(0.095, 0.011, 10, 36), M.rim), 0.365, 0.03, s * 0.135).rotation.y = Math.PI / 2 - s * 0.35; put(head, ball(0.026, M.dark, 0.6, 0.8, 1), 0.345, 0.02, s * 0.13); put(head, new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 0.36, 8), M.rim), 0.18, 0.05, s * 0.3).rotation.z = Math.PI / 2; });
  }
  const LEN = { thigh: 1.55, shin: 1.5, upper: 1.05, fore: 0.95 }, parts = {};
  const torus = (r, t, m) => { const c = cast(new T.Mesh(new T.TorusGeometry(r, t, 14, 36), m)); c.rotation.x = Math.PI / 2; return c; };
  function shoeOn(g) { put(g, pill(0.92, 0.3, 0.4, 0.14, M.shoe, 0.08), 0.18, -LEN.shin - 0.15, 0); put(g, pill(0.98, 0.1, 0.42, 0.045, M.sole, 0.03), 0.18, -LEN.shin - 0.33, 0); [0, 1, 2].forEach(i => put(g, pill(0.05, 0.03, 0.26, 0.012, M.trousers, 0.008), 0.2 + i * 0.12, -LEN.shin + 0.012 - i * 0.012, 0)); put(g, torus(0.2, 0.05, M.trousers), 0, -LEN.shin + 0.1, 0); }
  function handOn(g) {
    const y = -LEN.fore; put(g, pill(0.15, 0.3, 0.27, 0.07, M.skin, 0.05), 0.01, y - 0.17, 0);
    for (let i = 0; i < 4; i++) { const z = -0.105 + i * 0.07; put(g, bone(0.13, 0.036, 0.033, M.skin, 0), 0.02, y - 0.32, z).rotation.z = 0.35; put(g, bone(0.1, 0.033, 0.027, M.skin, 0), 0.02 + Math.sin(0.35) * 0.13, y - 0.32 - Math.cos(0.35) * 0.13, z).rotation.z = 0.95; }
    put(g, bone(0.17, 0.042, 0.034, M.skin, 0), 0.08, y - 0.1, 0.1).rotation.set(-0.3, 0, 0.75); put(g, torus(0.155, 0.055, M.rib), 0, y + 0.05, 0);
  }
  [1, -1].forEach(s => {
    const hip = new T.Group(); hip.rotation.z = Math.PI / 2; hip.add(bone(LEN.thigh, 0.36, 0.27, M.trousers)); put(her, hip, 0.1, 0, s * 0.36);
    const knee = new T.Group(); knee.add(bone(LEN.shin, 0.265, 0.18, M.trousers)); shoeOn(knee); put(her, knee, 0.1 + LEN.thigh, 0, s * 0.36);
    const sh = new T.Group(); sh.rotation.set(s * -0.08, 0, 0.12); sh.add(bone(LEN.upper, 0.24, 0.18, M.knit, 0.02)); put(her, sh, -0.18, 1.64, s * 0.62);
    const elb = new T.Group(); elb.add(bone(LEN.fore, 0.18, 0.135, M.knit, 0.02)); handOn(elb); put(her, elb, -0.18 + Math.sin(0.12) * LEN.upper, 1.64 - LEN.upper, s * 0.7); parts[s] = { knee, el: elb };
  });

  /* ---------- the sleeve ---------- */
  const device = new T.Group(); her.add(device); const heart = new T.Object3D(), gauge = [];
  let fixed, moving, band, spool, zoneMesh, fillMesh, arc, needle, R = 2, L = { joint: null, p: 0.05, center: 0.6, width: 0.2, resist: 3, fill: 0, inside: false, side: 'right' }, zoneKey = '', bandKey = '', pull = 0, pullV = 0, flash = 0, spin = 0, spinTo = 0, flashCol = col('#ffd21f');
  const SPAN = { knee: [3, 86], elbow: [22, 138] }, theta = p => (SPAN[L.joint][0] + (SPAN[L.joint][1] - SPAN[L.joint][0]) * p) * Math.PI / 180;
  const flat = (c, o) => new T.MeshBasicMaterial({ color: col(c), transparent: true, opacity: o, side: T.DoubleSide, depthWrite: false });
  const ring = (a, b, r0, r1, m) => new T.Mesh(new T.RingGeometry(r0, r1, 64, 1, a - Math.PI / 2, Math.max(0.001, b - a)), m);
  const wrap = (y0, y1, r0, r1) => {
    const g = new T.Group(), h = y0 - y1, m = (y0 + y1) / 2; put(g, cast(new T.Mesh(new T.CylinderGeometry(r0, r1, h, 48, 1, true), M.cuff)), 0, m, 0); put(g, torus(r0, 0.026, M.cuff), 0, y0, 0); put(g, torus(r1, 0.026, M.cuff), 0, y1, 0);
    [0.24, -0.24].forEach(o => put(g, cast(new T.Mesh(new T.CylinderGeometry((r0 + r1) / 2 + 0.02 + o * (r0 - r1), (r0 + r1) / 2 + 0.02 + o * (r0 - r1), h * 0.17, 48, 1, true), M.strap)), 0, m + o * h, 0)); return g;
  };
  function wear(joint) {
    while (device.children.length) device.remove(device.children[0]); L.joint = joint; zoneKey = bandKey = ''; zoneMesh = fillMesh = band = null; gauge.length = 0;
    const knee = joint === 'knee', j = knee ? parts[1].knee : parts[1].el; device.position.copy(j.position); fixed = new T.Group(); moving = new T.Group(); fixed.rotation.z = knee ? -Math.PI / 2 : Math.PI; device.add(fixed, moving);
    const a = knee ? 0.3 : 0.205; fixed.add(wrap(-0.32, -0.98, a * 1.07, a * (knee ? 1.22 : 1.14))); moving.add(wrap(-0.32, knee ? -0.92 : -0.74, a * 1.03, a * (knee ? 0.96 : 0.92)));
    const hub = new T.Group(); hub.position.set(0, -0.65, a * 1.3); hub.scale.setScalar(knee ? 1.22 : 0.95); fixed.add(hub); hub.add(heart);
    const disc = (r, h, m) => { const o = cast(new T.Mesh(new T.CylinderGeometry(r, r * 1.03, h, 56), m)); o.rotation.x = Math.PI / 2; return o; };
    put(hub, disc(0.33, 0.2, M.body), 0, 0, 0); put(hub, disc(0.3, 0.03, M.cuff), 0, 0, 0.105); spool = new T.Group(); put(hub, spool, 0, 0, 0.13); spool.add(disc(0.12, 0.05, M.metal));
    for (let i = 0; i < 6; i++) { const n = new T.Mesh(new T.BoxGeometry(0.022, 0.075, 0.062), M.cuff); n.position.set(Math.cos(i * Math.PI / 3) * 0.07, Math.sin(i * Math.PI / 3) * 0.07, 0); n.rotation.z = i * Math.PI / 3 + Math.PI / 2; spool.add(n); }
    for (let i = 0; i < 10; i++) { const s = new T.Mesh(new T.RingGeometry(0.185, 0.262, 8, 1, Math.PI * 1.25 - (i + 1) * Math.PI * 0.15 + 0.035, Math.PI * 0.15 - 0.07), new T.MeshBasicMaterial({ color: 0x000000 })); s.position.z = 0.124; s.rotation.z = knee ? Math.PI / 2 : Math.PI; hub.add(s); gauge.push(s); }
    put(device, disc(0.14, 0.1, M.metal), 0, 0, a * 1.14); [fixed, moving].forEach(g => put(g, pill(0.1, 0.5, 0.05, 0.045, M.metal, 0.012), 0, -0.22, a * 1.16));
    R = (knee ? LEN.shin : LEN.fore) + (knee ? 0.76 : 0.74); arc = ring(theta(0), theta(1), R, R + 0.05, flat('#ffffff', 0.4)); needle = new T.Mesh(new T.CircleGeometry(0.1, 40), flat('#ffffff', 1)); device.add(arc, needle);
  }
  function drawBand(th) {
    const k = th.toFixed(3) + L.resist + L.joint + pull.toFixed(3); if (k === bandKey) return; bandKey = k; if (band) { device.remove(band); band.geometry.dispose(); }
    const knee = L.joint === 'knee', out = knee ? 0.4 : 0.29, y = knee ? 0.84 : 0.64, z = knee ? 0.3 : 0.2, rot = (px, py) => new T.Vector3(px * Math.cos(th) - py * Math.sin(th), px * Math.sin(th) + py * Math.cos(th), z);
    const A = knee ? new T.Vector3(-y, -out, z) : new T.Vector3(-out, y, z), B = rot(-out, -y), C = knee ? A.clone().add(B).multiplyScalar(0.5) : rot(-out, 0).add(new T.Vector3(-out, 0, 0)).multiplyScalar(0.58), sag = (10 - L.resist) * 0.016 - pull * 0.14; C.z = z; if (knee) { C.x -= sag * 0.6; C.y -= sag; } else C.x -= sag;
    band = cast(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([A, C, B]), 26, Math.max(0.03, 0.05 + L.resist * 0.0065 + pull * 0.03), 14), M.band)); device.add(band);
  }
  function setLimb(o) {
    const j = o.joint || L.joint || 'knee'; if (j !== L.joint) { wear(j); dirty = true; } const sd = L.side, was = L.resist; Object.assign(L, o); if (sd !== L.side) dirty = true; if (o.resist != null && o.resist !== was) spinTo += (o.resist - was) * 1.05; seat.scale.x = L.side === 'left' ? -1 : 1;
    const knee = L.joint === 'knee', rest = mode === 'table' ? 1.6 : 0.62, th = !knee && mode !== 'limb' ? rest : theta(L.p); moving.rotation.z = th; parts[1].knee.rotation.z = knee ? th : 0.05; parts[-1].knee.rotation.z = 0.05; parts[1].el.rotation.z = knee ? (mode === 'limb' ? 0.4 : rest) : th; parts[-1].el.rotation.z = rest;
    needle.position.set(Math.sin(th) * (R + 0.025), -Math.cos(th) * (R + 0.025), 0.5); arc.position.z = 0.46;
    const zk = [L.center, L.width, L.fill.toFixed(2), L.inside, L.joint].join();
    if (zk !== zoneKey) {
      zoneKey = zk; [zoneMesh, fillMesh].forEach(m => { if (m) { device.remove(m); m.geometry.dispose(); m.material.dispose(); } }); const a = theta(Math.max(0, L.center - L.width / 2)), b = theta(Math.min(1, L.center + L.width / 2));
      zoneMesh = ring(a, b, R - 0.1, R + 0.15, flat('#ffd21f', L.inside ? 1 : 0.7)); if (L.inside) zoneMesh.material.color.multiplyScalar(2.2); fillMesh = ring(a, a + (b - a) * L.fill, R + 0.22, R + 0.3, flat('#ffffff', 1)); fillMesh.material.color.multiplyScalar(1.6); zoneMesh.position.z = fillMesh.position.z = 0.48; zoneMesh.visible = fillMesh.visible = mode === 'limb'; device.add(zoneMesh, fillMesh);
    }
    drawBand(th);
  }
  setLimb({ joint: 'knee', p: 0.05 });

  /* ---------- energy that runs from a tile to the sleeve ---------- */
  const TR = 22, pulses = Array.from({ length: 4 }, () => { const g = new T.Group(), dots = []; for (let i = 0; i < TR; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: soft, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); g.add(s); dots.push(s); } g.visible = false; world.add(g); return { g, dots, t: 9 }; }); let pulseI = 0;
  function hit(how) { flash = 1; flashCol = col(how < 0 ? '#7fb0ff' : '#ffd21f'); pullV += how < 0 ? -2.2 : how > 0 ? 5 : 1.6; }
  function link(k, how) { /* how: 1 tighter, -1 looser, 0 no change */
    const t = tiles.get(k); if (!t) return; if (calm) return hit(how); world.updateMatrixWorld(true);
    const a = board.localToWorld(new T.Vector3(t.g.position.x, 0.35, t.g.position.z)), b = heart.getWorldPosition(new T.Vector3()), m = a.clone().lerp(b, 0.42), n = a.clone().lerp(b, 0.82); m.y = Math.max(0.5, a.y + 0.15); n.y = (a.y + b.y) / 2;
    const p = pulses[pulseI++ % 4]; p.curve = new T.CatmullRomCurve3([a, m, n, b]); p.t = 0; p.how = how; p.g.visible = true; const c = col(how < 0 ? '#7fb0ff' : how > 0 ? '#ffb01f' : '#ffe9b0'); p.dots.forEach((d, i) => { d.material.color.copy(c).multiplyScalar(i ? 1.6 : 4); d.scale.setScalar(i ? 0.42 * (1 - i / TR) + 0.06 : 0.6); });
  }

  /* ---------- camera ---------- */
  let near = 'far', W = 1, H = 1, safe = null, el = 17, az = 0, pad = 1.1, first = true, wake = calm ? 9 : 0, opened = false;
  const cur = { pos: new T.Vector3(0, 8, 14), look: new T.Vector3(), ox: 0, oy: 0 }, goal = { pos: new T.Vector3(), look: new T.Vector3(), ox: 0, oy: 0 }, tilt = { x: 0, y: 0, tx: 0, ty: 0 }, v = new T.Vector3();
  function stand() { /* where things sit for each way of playing */
    const m = mode, k = L.side === 'left' ? -1 : 1; table.visible = m === 'table'; board.visible = m !== 'limb'; seat.visible = near !== 'close' || m === 'limb' || m === 'table'; setLimb(m === 'limb' ? {} : { p: 0.05 }); [arc, needle, zoneMesh, fillMesh].forEach(x => (x.visible = m === 'limb'));
    board.rotation.x = m === 'wall' ? Math.PI / 2 : 0; board.scale.setScalar(m === 'table' ? 0.62 : m === 'wall' ? 0.8 : wasMenu ? 1.26 : 1); if (m === 'wall') board.position.set(0, 5.4, WALL + 0.02); else board.position.set(near === 'link' && m === 'floor' ? 1.3 * k : 0, m === 'table' ? TOP : 0.12, 0.4);
    if (m === 'limb') { seat.position.set(-0.6 * k, 0.12, -0.6); seat.rotation.y = -0.16 * k; } else if (m === 'table') { seat.position.set(0, 0, -4.55); seat.rotation.y = -Math.PI / 2 * k; } else if (near === 'link') { seat.position.set(-3.5 * k, 0.12, -2.1); seat.rotation.y = -0.6 * k; } else { seat.position.set(-4.6 * k, 0.1, -2.9); seat.rotation.y = -0.66 * k; }
  }
  function placeSign() { /* as wide as the view allows, and always standing behind everything */
    const wide = Math.min(1, (safe ? safe.w : W) / H / 1.45), m = mode, hMax = m === 'limb' ? 2.6 : 4.4; let s = (m === 'limb' ? 7.4 : 11.6) * Math.max(m === 'limb' ? 0.6 : 0.5, wide); if (wordH * s > hMax) s = hMax / wordH;
    sign.scale.set(s, s, 1); signY = s * 0.15625 + 0.02; const k = L.side === 'left' ? -1 : 1; sign.position.set(m === 'limb' ? 2.6 * k : m === 'table' ? 0 : 2.5 * wide * wide * k + (wide < 0.7 ? 1.1 * k : 0), signY, m === 'table' ? WALL + 0.35 : -5.6); sign.visible = !!word && near === 'far' && m !== 'wall' && !(m === 'limb' && L.joint === 'elbow'); lamp.position.x = halo.position.x = 8.9 * k; lampLight.position.x = 7.9 * k; plant.position.x = 11.7 * k; win.position.x = -9.6 * k;
  }
  function boxOf() {
    const o = []; if (mode === 'limb') { const knee = L.joint === 'knee', xs = knee ? [-0.7, 3.9] : [-1.2, 2.1], ys = knee ? [0.1, 3.5] : [1.5, 3.9]; xs.forEach(x => ys.forEach(y => o.push(seat.localToWorld(new T.Vector3(x, y, 0))))); return o; }
    tiles.forEach(t => { const { x, z } = t.g.position; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; o.push(board.localToWorld(new T.Vector3(x + Math.cos(a) * 0.95, 0.15, z + Math.sin(a) * 0.95))); } });
    if (near === 'link' && mode === 'floor') { const k = L.side === 'left' ? -1 : 1; o.push(new T.Vector3(-3.7 * k, 3.1, -2.1)); } if (near === 'link' && mode === 'table') o.push(new T.Vector3(-1.2, 3.5, -4.4), new T.Vector3(1.2, 3.5, -4.4));
    if (near === 'far' && mode !== 'wall') { const portrait = (safe ? safe.w : W) < H * 0.9, w = mode === 'table' ? 3.2 : portrait ? 3.4 : 6.6; o.push(new T.Vector3(-w, 5.2, -4.8), new T.Vector3(w, 4.4, -5)); } return o;
  }
  function aim(pos, look, ox, oy) { cam.position.copy(pos); cam.lookAt(look); if (Math.abs(ox) + Math.abs(oy) > 0.01) cam.setViewOffset(W, H, -ox, -oy, W, H); else cam.clearViewOffset(); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); }
  function place() {
    placeSign(); world.updateMatrixWorld(true); const pts = boxOf(); if (!pts.length) return; const s = safe || { x: 0, y: 0, w: W, h: H }, b = new T.Box3().setFromPoints(pts); b.getCenter(goal.look); 
    const e = el * Math.PI / 180, a = az * Math.PI / 180, dir = new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); let lo = 3, hi = 80;
    for (let i = 0; i < 16; i++) { const d = (lo + hi) / 2; aim(v.copy(goal.look).addScaledVector(dir, d).clone(), goal.look, 0, 0); let m = 0; pts.forEach(p => { v.copy(p).project(cam); m = Math.max(m, Math.abs(v.x) * W / s.w, Math.abs(v.y) * H / s.h); }); if (m * pad > 1 || !isFinite(m)) lo = d; else hi = d; }
    goal.pos.copy(goal.look).addScaledVector(dir, hi); goal.ox = s.x + s.w / 2 - W / 2; goal.oy = s.y + s.h / 2 - H / 2;
    if (first || calm) { cur.pos.copy(goal.pos); cur.look.copy(goal.look); cur.ox = goal.ox; cur.oy = goal.oy; first = false; if (!opened && !calm) { opened = true; cur.pos.set(1.1, 1.5, 4.6); cur.look.set(0, 0.25, 0.3); } }
  }
  function setMode(m, n = 'far') {
    const ch = m !== mode; mode = m; near = n; stand(); el = m === 'wall' ? 3 : m === 'limb' ? 6 : n === 'link' ? 29 : m === 'table' ? (n === 'close' ? 48 : 22) : n === 'close' ? 47 : 25; az = m === 'limb' ? (L.side === 'left' ? 12 : -12) : n === 'link' && m === 'floor' ? (L.side === 'left' ? 8 : -8) : 0;
    if (ch && !calm) tiles.forEach(t => (t.show = Math.min(t.show, 0))); dirty = true;
  }

  /* ---------- picture finishing: glow, colour, grain ---------- */
  let composer = null, bloom = null, finish = null;
  try {
    const opt = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: T.HalfFloatType }, rt = gl.capabilities.isWebGL2 ? new T.WebGLMultisampleRenderTarget(4, 4, opt) : new T.WebGLRenderTarget(4, 4, opt);
    composer = new T.EffectComposer(gl, rt); composer.addPass(new T.RenderPass(world, cam)); bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), 0.5, 0.5, 1.0); composer.addPass(bloom);
    finish = new T.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uE: { value: 1 }, uA: { value: 1.6 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform float uT,uE,uA;varying vec2 vUv;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+uT)*43758.5453);}
        vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
        void main(){vec3 c=texture2D(tDiffuse,vUv).rgb*uE;float l=dot(c,vec3(.2126,.7152,.0722));
          c+=vec3(.0035,.0055,.013)*(1.-smoothstep(0.,.25,l));c=aces(c);c=mix(c,c*vec3(1.05,1.,.93),smoothstep(.35,.9,l));
          vec2 q=(vUv-.5)*vec2(min(uA,1.4),1.);c*=1.-smoothstep(.35,1.05,length(q))*.6;c=pow(c,vec3(1./2.2));c+=(h(gl_FragCoord.xy)-.5)*.028;gl_FragColor=vec4(c,1.);}`
    }); composer.addPass(finish);
  } catch (e) { composer = null; gl.toneMapping = T.ACESFilmicToneMapping; }
  function fit() { gl.setPixelRatio(ratio); gl.setSize(W, H, false); if (composer) { composer.setPixelRatio(ratio); composer.setSize(W, H); bloom.setSize(W * ratio / 2, H * ratio / 2); finish.uniforms.uA.value = W / H; } }
  function resize() { const r = host.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; W = r.width; H = r.height; cam.aspect = W / H; fit(); first = true; dirty = true; }
  new ResizeObserver(resize).observe(host); resize();
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; tilt.tx = e.clientX / innerWidth * 2 - 1; tilt.ty = e.clientY / innerHeight * 2 - 1; });
  /* Where each tile sits on screen, so a real button can cover it. */
  function spots() {
    const o = []; tiles.forEach(t => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; board.localToWorld(v.set(t.g.position.x + Math.cos(a) * 0.97 * size, 0.18, t.g.position.z + Math.sin(a) * 0.97 * size)).project(cam); const X = (v.x + 1) / 2 * W, Y = (1 - v.y) / 2 * H; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } o.push({ key: t.key, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); }); return o;
  }

  function celebrate(c = '#ffd21f') { /* light runs out from the middle, sparks lift, the lamp swells */
    party = 1; if (calm) return;
    [...tiles.values()].filter(t => !t.ghost).forEach(t => setTimeout(() => { light(t.key, c); press(t.key, c); setTimeout(() => light(t.key, null), 620); }, 260 + Math.hypot(t.g.position.x, t.g.position.z) * 105));
    const o = mode === 'limb' ? device.getWorldPosition(new T.Vector3()) : board.localToWorld(new T.Vector3(0, 0.2, 0));
    sv.forEach((s, i) => { const a = rnd() * 6.28, r = rnd() * 2.6; sparks.p[i * 3] = o.x + Math.cos(a) * r; sparks.p[i * 3 + 1] = o.y; sparks.p[i * 3 + 2] = o.z + Math.sin(a) * r; s.x = Math.cos(a) * 0.5; s.z = Math.sin(a) * 0.5; s.y = 2 + rnd() * 4.2; s.life = 1.4 + rnd() * 1.5; });
  }

  let time = 0, slow = 0, frames = 0, low = 0;
  const api = {
    sway: true, setLayout, light, press, ripple, dark, only, setMode, setLimb, spots, link, hit, celebrate, onMove: null,
    hover(k) { tiles.forEach(t => (t.hot = t.key === k)); },
    setSize(s) { if (s !== size) { size = s; dirty = true; } }, setPad(p) { if (p !== pad) { pad = p; dirty = true; } },
    setSafe(r) { const f = r => r && [r.x, r.y, r.w, r.h].map(Math.round).join(); if (f(r) !== f(safe)) { safe = r; dirty = true; } },
    setMood(m) { moodTo = m; if (calm) mood = m; }, setWord(w) { w = w ? String(w) : null; if ((w && w.toUpperCase()) !== word) { word = w && w.toUpperCase(); drawWord(); signRise = calm ? 1 : 0; } }, info: () => ({ calls: gl.info.render.calls, ratio, low, bloom: !!composer }),
    frame(dt, skip) {
      const s = Math.min(0.05, dt / 1000); time += s; wake += s;
      /* Drop detail step by step on slow tablets so play stays smooth. */
      if (!skip && dt < 99) { slow += dt; if (++frames === 80) { if (slow / 80 > 27) { low++; if (ratio > 1) { ratio = Math.max(1, ratio * 0.72); fit(); } else if (key.castShadow && low > 2) key.castShadow = false; else if (composer && low > 3) { composer = null; gl.toneMapping = T.ACESFilmicToneMapping; world.traverse(o => o.material && [].concat(o.material).forEach(m => (m.needsUpdate = true))); } } slow = frames = 0; } }
      if (dirty) { place(); dirty = false; api.moving = true; }
      const k = calm ? 1 : 1 - Math.exp(-s * (wake < 3.4 ? 1.35 : 4.6)), far = cur.pos.distanceTo(goal.pos) + Math.abs(cur.ox - goal.ox) / 40 + Math.abs(cur.oy - goal.oy) / 40; cur.pos.lerp(goal.pos, k); cur.look.lerp(goal.look, k); cur.ox += (goal.ox - cur.ox) * k; cur.oy += (goal.oy - cur.oy) * k;
      const want = api.sway && !calm ? 1 : 0; tilt.x += (tilt.tx * want - tilt.x) * s * 2.4; tilt.y += (tilt.ty * want - tilt.y) * s * 2.4; const pos = cur.pos.clone(); pos.x += tilt.x * 1.1; pos.y -= tilt.y * 0.4; aim(pos, cur.look, cur.ox, cur.oy);
      if ((far > 0.004 || Math.abs(tilt.x) > 0.002 || api.moving) && api.onMove) { api.moving = false; api.onMove(); }

      mood += (moodTo - mood) * Math.min(1, s * 2.4); party = Math.max(0, party - s * 0.45); const d = 1 - mood, wk = Math.min(1, wake / 2.2);
      key.intensity = 0.6 + 0.75 * d; sky.intensity = 0.24 + 0.14 * d; rim.intensity = 1.5 - 0.3 * mood; lampLight.intensity = 3.2 + 0.8 * mood + party * 5; shadeMat.emissiveIntensity = 0.95 + party * 1.4; halo.material.opacity = 0.2 + 0.08 * mood + party * 0.3; face.emissiveIntensity = party * 0.5; shafts.forEach((m, i) => (m.material.opacity = 0.075 + Math.sin(time * 0.3 + i * 2) * 0.02));
      if (finish) { finish.uniforms.uE.value = (1.16 - 0.04 * mood) * (0.12 + 0.88 * wk * wk); finish.uniforms.uT.value = calm ? 0 : time % 7; }
      signRise = Math.min(1, signRise + s * 1.5); sign.position.y = signY - Math.pow(1 - signRise, 3) * 4.6;

      let i = 0; const lit = [];
      tiles.forEach(t => {
        t.show = Math.min(1, t.show + s * 1.9); const e = Math.max(0, Math.min(1, t.show * 1.55 - i++ * 0.045)), fall = 1 - Math.pow(1 - e, 3); t.g.scale.setScalar(Math.max(0.001, Math.min(1, e * 3)) * size);
        if (!t.ghost) { const y = (1 - fall) * 2.6; if (t.g.position.y > 0.02 && y <= 0.02) { t.pv = -3; if (t.l && t.l.fresh) { t.l.fresh = false; ripple(t.key, '#ffd21f', 1.5); } } t.g.position.y = y; }
        const always = t.l && t.l.on ? 0.92 + Math.sin(time * 2) * 0.08 : 0, target = Math.max(t.want, always); t.on += (target - t.on) * Math.min(1, s * (target > t.on ? 24 : 7)); t.hover += ((t.hot ? 1 : 0) - t.hover) * Math.min(1, s * 12);
        t.pv += (-t.press * 260 - t.pv * 19) * s; t.press = Math.max(-0.085, Math.min(0.05, t.press + t.pv * s)); if (!t.ghost) t.cap.position.y = 0.16 + t.press + t.hover * 0.025;
        const m = t.cap.material; m.color.copy(t.ghost ? GHOST : OFF).multiplyScalar(t.dim ? 0.5 : 1); if (t.on > 0.05) m.emissive.copy(t.color); else m.emissive.copy(LINE); m.emissiveIntensity = t.on > 0.05 ? t.on * 1.75 : t.ghost || t.dim ? 0 : t.hover * 0.16 + 0.012;
        if (t.line) { t.line.material.color.copy(LINE).multiplyScalar(t.dim ? 0.05 : t.l && t.l.off ? 0.06 : 0.3 + t.hover * 0.9).lerp(litC.copy(t.color).multiplyScalar(2.4), t.on); t.glow.material.color.copy(t.color); t.glow.material.opacity = t.on * (0.2 + 0.14 * mood); }
        if (t.leg) { t.leg.position.y = t.cap.position.y + 0.1; t.leg.material.color.copy(t.on > 0.3 ? INK : WHITE).multiplyScalar(t.on > 0.3 ? 1 : t.l.off ? 0.28 : 1.15 + t.hover * 0.9); }
        if (t.on > 0.02) lit.push(t);
      });
      lit.sort((a, b) => b.on - a.on); spill.forEach((l, n) => { const t = lit[n]; l.intensity = t ? t.on * (2.1 + 0.9 * mood) : 0; if (t) { l.color.copy(t.color); board.localToWorld(l.position.set(t.g.position.x, 1.1, t.g.position.z)); } });
      rings.forEach(r => { if (r.t < 1) { r.t += s * 1.25; const e = 1 - Math.pow(1 - Math.min(1, r.t), 3), g = 1 + e * 2.3 * r.big; r.m.scale.set(g, 1, g); r.m.material.opacity = Math.pow(1 - Math.min(1, r.t), 1.6) * 1.3; } else r.m.visible = false; });

      pulses.forEach(p => { if (!p.g.visible) return; const was = p.t; p.t += s / 0.62; p.dots.forEach((q, n) => { const u = p.t - n * 0.022, e = u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u); q.position.copy(p.curve.getPoint(e)); q.material.opacity = u <= 0 || u >= 1 ? 0 : 1 - n / TR; }); if (was < 1 && p.t >= 1) hit(p.how); if (p.t > 1.6) p.g.visible = false; });
      flash = Math.max(0, flash - s * 1.7); pullV += (-pull * 150 - pullV * 9) * s; pull = Math.max(-0.6, Math.min(1, pull + pullV * s)); if (Math.abs(pull) < 0.002 && Math.abs(pullV) < 0.02) pull = 0; spin += (spinTo - spin) * Math.min(1, s * 7); spool.rotation.z = -spin; if (seat.visible) drawBand(moving.rotation.z);
      M.band.emissiveIntensity = 0.12 + L.resist * 0.03 + flash * 1.6; gauge.forEach((g, n) => { const on = n < L.resist; g.material.color.copy(on ? GAUGE : DIM).multiplyScalar(on ? 1.3 + flash * 2.4 : 1); if (flash > 0.02 && on) g.material.color.lerp(litC.copy(flashCol).multiplyScalar(3), flash * 0.6); });
      if (!calm) {
        for (let n = 0; n < N; n++) { dust.p[n * 3 + 1] -= ds[n] * s * 0.22; dust.p[n * 3] += Math.sin(time * 0.3 + n) * s * 0.06; if (dust.p[n * 3 + 1] < 0.1) dust.p[n * 3 + 1] = 7.5; } dust.g.attributes.position.needsUpdate = true;
        let live = 0; sv.forEach((q, n) => { if (q.life <= 0) { sparks.p[n * 3 + 1] = -50; return; } live = Math.max(live, q.life); q.life -= s; q.y -= 3.1 * s; sparks.p[n * 3] += q.x * s; sparks.p[n * 3 + 1] += q.y * s; sparks.p[n * 3 + 2] += q.z * s; if (sparks.p[n * 3 + 1] < 0.15 && q.y < 0) q.life = 0; }); sparks.g.attributes.position.needsUpdate = true; sparks.m.material.opacity = Math.min(1, live);
        her.scale.y = 1 + Math.sin(time * 1.7) * 0.004; head.rotation.z = -0.34 + Math.sin(time * 0.7) * 0.03; head.rotation.y = Math.sin(time * 0.4) * 0.12;
      } else head.rotation.z = -0.34;
      if (skip) return; if (composer) composer.render(); else gl.render(world, cam);
    }
  };
  stand(); return api;
};
