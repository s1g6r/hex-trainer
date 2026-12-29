/* Direction: what stands where, what moves when, where the camera is. */
{
  const F = Film, { T, clamp, lerp, ramp, smooth, out, inout, spring, bump, mat, mesh } = F, IN = F.in;
  const V = (...a) => new T.Vector3(...a), mix = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
  const YEL = '#ffd21f', BONE = '#fff1d6';
  const at = k => { const [q, r] = k.split(',').map(Number); return [3.12 * (q + r / 2), 3.12 * 0.866 * r]; };
  const KEYS = ['0,0', '1,-1', '-1,1', '1,0', '-1,0', '0,1', '0,-1'];
  /* stand-ins so the film runs before every part is in */
  const stub = {
    makeTile: () => { const g = new T.Group(), m = mat('#0c1222', 0.2, { clearcoat: 1, emissive: YEL, emissiveIntensity: 0 }), o = mesh(F.slab(F.hexShape(1.7), 0.34, 0.06), m); g.add(o); return { group: g, set: s => (m.emissiveIntensity = (s.on || 0) * 1.2) }; },
    makeLeg: () => { const g = new T.Group(), a = new T.Object3D(); g.add(a); g.add(mesh(new T.BoxGeometry(4, 1.2, 1.2), mat('#33405f'), -2, 4.5, 0)); const s = mesh(new T.BoxGeometry(1, 4.5, 1), mat('#33405f'), 0, 2.2, 0); g.add(s); return { group: g, anchor: a, set() {} }; },
    makeStep: () => { const g = new T.Group(), b = mesh(new T.BoxGeometry(1, 5, 2.4), mat('#33405f'), 0, 2.5, 0); g.add(b); return { group: g, set: s => (b.position.y = 2.5 + (s.lift || 0) * 1.6) }; },
    makeRoom: () => { const g = new T.Group(), floor = mesh(new T.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), mat('#2c1d13', 0.4)), rug = mesh(new T.CylinderGeometry(7.5, 7.6, 0.12, 90), mat('#b5a58a', 1), 0, 0.06, 0), wall = mesh(new T.PlaneGeometry(90, 40), mat('#16203d', 1), 0, 20, -17), lamp = new T.Group(), table = new T.Group(), chair = new T.Group(); g.add(floor, rug, wall, lamp, table, chair); return { group: g, floor, rug, wall, lamp, table, chair, set() {} }; },
    makeCane: () => { const g = new T.Group(), c = new T.Group(); c.add(mesh(new T.CylinderGeometry(0.11, 0.09, 9, 24), mat('#3a2013', 0.4), 0, 4.5, 0)); g.add(c); return { group: g, set: s => (c.rotation.z = -s.angle) }; },
    makeOldBand: () => { const g = new T.Group(); g.add(mesh(new T.TorusGeometry(2, 0.1, 12, 60), mat('#777'), 0, 6, 0)); return { group: g, set() {} }; }
  };
  const make = n => { try { return F[n] ? F[n]() : stub[n] ? stub[n]() : { group: new T.Group(), set() {} }; } catch (e) { console.error(n, e); F.broken = (F.broken || []).concat(n + ': ' + e.message); return stub[n] ? stub[n]() : { group: new T.Group(), set() {} }; } };
  F.stubs = () => Object.keys(stub).filter(n => !F[n]);

  F.build = async () => {
    const w = F.world, P = F.P = { room: make('makeRoom'), cane: make('makeCane'), canes: [0, 1, 2].map(() => make('makeCane')), old: make('makeOldBand'), dust: make('makeDust'), leg: make('makeLeg'), arm: make('makeArm'), step: make('makeStep'), step2: make('makeStep'), hero: make('makeTile'), phone: make('makePhone'), field: make('makeField'), tiles: KEYS.map(() => make('makeTile')), puffs: KEYS.map(() => make('makePuff')) };
    P.letters = F.makeLetters ? F.makeLetters('HEX', 5.6) : { group: new T.Group(), set() {} };
    P.board = new T.Group(); P.tiles.forEach((t, i) => { const [x, z] = at(KEYS[i]); t.group.position.set(x, 0, z); P.board.add(t.group); });
    P.fx = new T.Group(); P.puffs.forEach(p => P.fx.add(p.group));
    /* lamps that belong to the lit tiles */
    P.glow = P.tiles.concat(P.hero).map(() => { const l = new T.PointLight(YEL, 0, 14, 2); w.add(l); return l; });
    /* one theatre lamp from above: a pool of light */
    P.spot = new T.SpotLight('#ffe2b8', 0, 60, 0.3, 0.75, 1.2); P.spot.castShadow = true; P.spot.shadow.mapSize.set(2048, 2048); P.spot.shadow.bias = -0.0006; P.spot.shadow.camera.near = 4; w.add(P.spot, P.spot.target);
    /* light that travels from a tile to the band: a bright bead, smeared by the shutter, with a thinning tail */
    P.bead = new T.Group(); const bg = new T.SphereGeometry(1, 20, 14); P.beads = Array.from({ length: 110 }, (_, i) => { const m = new T.Mesh(bg, new T.MeshBasicMaterial({ color: YEL, transparent: true })); m.scale.setScalar(0.12 * Math.pow(1 - i / 110, 1.5) + 0.008); P.bead.add(m); return m; }); P.beadLight = new T.PointLight(YEL, 0, 12, 2); w.add(P.beadLight);
    P.ember = new T.Group(); [[0.055, 26], [0.1, 1.2]].forEach(([q, k], i) => { const m = new T.Mesh(bg, new T.MeshBasicMaterial({ color: new T.Color(YEL).multiplyScalar(k), transparent: true, opacity: i ? 0.25 : 1, depthWrite: !i })); m.scale.setScalar(q); P.ember.add(m); }); w.add(P.ember);
    ['room', 'cane', 'old', 'dust', 'leg', 'arm', 'step', 'step2', 'hero', 'phone', 'letters'].forEach(k => w.add(P[k].group)); P.row = new T.Group(); P.canes.forEach(c => P.row.add(c.group)); w.add(P.board, P.fx, P.bead, P.row, P.field.group);
    F.hideAll = () => { ['room', 'cane', 'old', 'dust', 'leg', 'arm', 'step', 'step2', 'hero', 'phone', 'letters'].forEach(k => (P[k].group.visible = false)); P.board.visible = P.fx.visible = P.bead.visible = P.row.visible = P.field.group.visible = false; P.glow.forEach(l => (l.intensity = 0)); P.spot.intensity = 0; P.beadLight.intensity = 0; ['table'].forEach(k => P.room[k] && (P.room[k].visible = false)); ['floor', 'rug', 'wall', 'lamp', 'chair', 'plant'].forEach(k => P.room[k] && (P.room[k].visible = true)); P.ember.visible = false; if (P.lampX != null) P.room.lamp.position.x = P.lampX; P.room.group.position.set(0, 0, 0); P.board.position.set(0, 0.12, 0); P.board.rotation.set(0, 0, 0); P.board.scale.setScalar(1); P.tiles.forEach((t, i) => { const [x, z] = at(KEYS[i]); t.group.position.set(x, 0, z); t.group.rotation.set(0, 0, 0); t.group.visible = true; t.group.scale.setScalar(1); }); [P.leg, P.arm, P.step, P.step2, P.hero, P.phone, P.letters, P.old, P.cane].forEach(o => { o.group.position.set(0, 0, 0); o.group.rotation.set(0, 0, 0); o.group.scale.setScalar(1); }); F.labelPoints = null; };
    /* the honeycomb foot sits inside the frame's shadow: no need to draw it three more times */
    P.board.traverse(o => { if (o.isMesh && (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) > 300000) o.castShadow = false; });
    F.hideAll();
  };
  const show = (...k) => k.forEach(n => { const p = F.P[n]; if (p && p.group) p.group.visible = true; else if (p) p.visible = true; });
  const AMBER = new T.Color(), AMB0 = new T.Color('#ff8a12'), AMB1 = new T.Color('#ffc61a');       // dim glass goes amber, never olive
  const wp = V(), glowAt = (i, obj, on, power = 9, c = YEL, h = 1.0) => { const l = F.P.glow[i]; obj.updateWorldMatrix(true, false); l.position.copy(obj.localToWorld(wp.set(F.sample[0] * 0.9, h, F.sample[1] * 0.9))); l.color.set(c); l.intensity = on * power; };
  const tile = (i, s, power = 9, c = YEL) => { const t = F.P.tiles[i]; const o = s.on || 0; t.set(Object.assign({ press: 0 }, s, { color: s.color || AMBER.lerpColors(AMB0, AMB1, clamp(o * 1.15)).getStyle(), on: o * 1.4 })); glowAt(i, t.group, s.on || 0, power, c); };
  const allTiles = fn => F.P.tiles.forEach((t, i) => tile(i, fn(i), 11, '#ffbf3f'));
  const spot = (x, y, z, tx, tz, power, angle = 0.3, c = '#ffe2b8') => { const s = F.P.spot; s.position.set(x + F.sample[0] * 0.5, y, z + F.sample[1] * 0.5); s.target.position.set(tx, 0, tz); s.target.updateMatrixWorld(); s.intensity = power; s.angle = angle; s.color.set(c); };
  /* shake: a hit moves the camera, then it settles */
  const shake = (t, hits, a = 0.1) => { let x = 0, y = 0; hits.forEach(([h, k = 1]) => { const d = t - h; if (d > 0 && d < 0.6) { const e = Math.exp(-d * 11) * a * k; x += Math.sin(d * 71 + h * 9) * e; y += Math.cos(d * 83 + h * 5) * e; } }); return [x, y]; };
  const cam = (at, look, o = {}, sh = [0, 0]) => Object.assign({ at: [at[0] + sh[0], at[1] + sh[1], at[2]], look: [look[0] + sh[0] * 0.6, look[1] + sh[1] * 0.6, look[2]] }, o);
  /* the bead's path, 0..1 */
  const bead = (curve, u, c = YEL, power = 14) => { const P = F.P, on = u > 0 && u < 1.6, die = u > 1 ? Math.pow(1 - (u - 1) / 0.6, 2.2) : 1; P.bead.visible = on; P.beadLight.intensity = 0; if (!on) return; P.beads.forEach((b, i) => { const k = clamp(inout(u, 1.7) - i * 0.0019 * (1 + Math.sin(clamp(u) * Math.PI) * 1.8)); b.position.copy(curve.getPoint(k)); b.visible = k > 0.001 && (k < 0.999 || (u > 1 && i < 14)); b.material.color.set(c).multiplyScalar((2 + 14 * Math.pow(1 - i / 110, 3)) * die); b.material.opacity = Math.min(1, die * 1.5); }); if (u < 1) { P.beadLight.position.copy(curve.getPoint(clamp(inout(u, 1.7)))); P.beadLight.color.set(c); P.beadLight.intensity = power; } };
  const ember = (p, k) => { const P = F.P; P.ember.visible = k > 0.01; P.beadLight.intensity = 0; if (k <= 0.01) return; P.ember.position.set(...p); P.ember.scale.setScalar(0.35 + 0.65 * k); P.beadLight.position.set(...p); P.beadLight.color.set('#ffb63a'); P.beadLight.intensity = 5 * k; };
  const NIGHT = { env: 'night', envPower: 0.55, bg: '#04060c', fog: ['#070b16', 24, 60], box: [0, 1, 0, 13], key: { at: [6, 8, 5], color: '#ffcf98', power: 1.5, size: 0.3 }, dome: { color: '#8a97c0', power: 0.5 }, rim: { at: [-6, 4.5, -9], color: '#9dbaff', power: 1.6, size: 0.15 }, exposure: 1.1, bloom: 0.08 };
  const L = o => Object.assign({}, NIGHT, o), S = F.shots = [], shot = (from, to, o) => S.push(Object.assign({ from, to }, o));

  /* 1 ---------- stakes: a cane, a pool of light, a fall ---------- */
  const HIT = 1.5, caneAngle = t => { const q = Math.PI / 2; if (t < 0.92) return 0.05 * Math.sin(t * 7.2 + 0.6) * (0.5 + t); const a0 = 0.05 * Math.sin(0.92 * 7.2 + 0.6) * 1.42, u = ramp(t, 0.92, HIT); if (u < 1) return lerp(a0, q, Math.pow(u, 2.5)); const b = t - HIT, hop = (s, d, h) => b > s && b < s + d ? h * Math.sin((b - s) / d * Math.PI) : 0; return q - hop(0, 0.22, 0.085) - hop(0.22, 0.14, 0.03); };
  shot(0, 4, {
    enter() { show('room', 'cane', 'dust'); const r = F.P.room; ['rug', 'wall', 'lamp', 'chair', 'window'].forEach(k => r[k] && (r[k].visible = false)); F.P.cane.group.rotation.y = -1.5; F.P.cane.group.position.set(0.95, 0, -1.6); F.P.row.visible = true; F.P.canes.forEach((c, i) => { c.group.position.set([-2.85, -0.95, 2.85][i], 0, -1.6 - [0, 0.15, 0.1][i]); c.group.rotation.y = [-0.5, -0.75, -0.6][i]; }); },
    set(t) { F.P.cane.set({ angle: caneAngle(t) }); F.P.canes.forEach((c, i) => c.set({ angle: 0.03 * Math.sin(t * (6.1 + i * 0.7) + i * 2) * Math.exp(-Math.max(0, t - 0.1) * 0.7) + 0.05 * Math.exp(-Math.max(0, t - HIT) * 3.2) * Math.sin((t - HIT) * 17 + i) * (t > HIT ? 1 : 0) })); { const u = ramp(t, HIT, 4.0), q = out(u, 2.2); ember([lerp(2.6, -0.6, q) + 0.4 * Math.sin(t * 2.3) * u, 0.35 + 2.6 * q + 0.7 * Math.sin(Math.PI * Math.min(1, u * 3)), lerp(5.4, 4.2, q)], t < HIT ? 0 : 0.6 + 0.6 * Math.exp(-u * 8) + 0.15 * u); } F.P.dust.set({ t, amount: 0.7 }); spot(-1 + 6.5 * Math.sin(t * 2.6 - 0.4) * Math.exp(-t * 0.16), 24, 5 + 1.5 * Math.cos(t * 2.6), 1.1 * Math.sin(t * 2.6 - 0.4), 0.4, 1500 * (t < 0.055 ? 1 : t < 0.11 ? 0.25 : 1) * (1 - 0.62 * smooth(ramp(t, 1.72, 1.86))) * (1 - smooth(ramp(t, 3.5, 3.85))), 0.24); },
    cam(t) { const k = t / 4, f = IN(ramp(t, 0.92, HIT), 2.2), g = smooth(ramp(t, HIT, 4)); return cam([lerp(1.8, 1.2, k) - 1.9 * g, lerp(3.4, 1.5, f) + 0.9 * g, 30 - 1.6 * t * (1 - f) - 2.4 * f - 8.5 * g], [0.2, lerp(7.4, 6.7, f) - 1.6 * g, 0], { fov: 31, roll: -5 * f * (1 - g), aperture: 0.12, focus: mix([-1, 4, -1], [1.4, 0.3, 3], f) }, shake(t, [[HIT, 2.2], [HIT + 0.22, 0.6]], 0.11)); },
    look: t => L({ key: null, rim: { at: [-5, 3, -9], color: '#8fb0ff', power: 0.5 * (1 - ramp(t, 3.4, 3.9)), size: 0.1 }, dome: null, envPower: 0.06 * (1 - ramp(t, 3.4, 3.9)), box: [0, 3, 0, 10],  })
  });
  /* 2 ---------- the boring band ---------- */
  shot(4, 8, {
    enter() { show('room', 'old', 'dust'); const r = F.P.room; ['rug', 'lamp', 'chair', 'plant'].forEach(k => r[k] && (r[k].visible = false)); r.set({ lamp: 0, window: 0.12 }); },
    set(t) { const s = out(ramp(t, 5.85, 7.4), 2); F.P.old.set({ sag: s, dust: ramp(t, 5.6, 7) }); { const u = inout(ramp(t, 4, 5.85), 1.6), d = IN(ramp(t, 6.0, 7.4), 2.2); ember([lerp(-0.6, 0.45, u) + 0.9 * Math.sin(u * Math.PI) * -1 + 0.25 * d, lerp(2.95, 2.55, u) + 0.8 * Math.sin(u * Math.PI) - 2.4 * d, lerp(4.2, 0.5, u)], (t > 7.5 ? 0 : 1) * (0.85 + 0.15 * Math.sin(t * 11)) * (1 - 0.75 * ramp(t, 5.9, 7.4))); } F.P.dust.set({ t, amount: 0.8 }); const flick = t > 6.8 ? 1 - 0.35 * (Math.sin(t * 61) > 0.3 ? 1 : 0) : 1; spot(5, 24, 9, 0, -1, 1050 * smooth(ramp(t, 4.1, 4.5)) * (1 - 0.35 * ramp(t, 5.8, 6.8)) * (1 - smooth(ramp(t, 6.85, 7.55))) * flick, 0.27, t < 5.85 ? '#ffd9a0' : '#e4e2de'); },
    cam(t) { const k = ramp(t, 4, 7.6); return cam([lerp(8.5, -3.5, smooth(k)), lerp(3.6, 4.6, k), lerp(25, 21, k)], [0, lerp(6.2, 5.8, k), 0], { fov: 31, aperture: 0.16, focus: [0, 5, 0] }); },
    look: t => L({ key: null, rim: { at: [-7, 4, -5], color: '#8fb0ff', power: 0.5 * ramp(t, 4, 4.8) * (1 - ramp(t, 6.8, 7.5)), size: 0.1 }, dome: null, envPower: 0.08 * (1 - ramp(t, 6.8, 7.5)), saturation: lerp(1.08, 0.2, smooth(ramp(t, 5.8, 6.3))), box: [0, 4, 0, 10], fade: t >= 7.6 ? 0 : 1 })
  });


  /* ---------- moving the camera between marks ----------
     keys: [time, { at, look, fov, roll, up, focus, aperture }, how it travels there]. High powers hang on the mark and whip in between. */
  const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  const EASE = { whip: x => inout(x, 4.2), glide: x => inout(x, 2.2), soft: x => smooth(x), land: x => out(x, 3.4), dive: x => IN(x, 3), line: x => x };
  const ride = (t, keys, sh = [0, 0]) => {
    let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++; const [a, A] = keys[i], [b, B, e] = keys[i + 1] || keys[i], k = (EASE[e] || EASE.glide)(ramp(t, a, b)), g = (n, d) => { const x = A[n] == null ? d : A[n], y = B[n] == null ? d : B[n]; return Array.isArray(x) || Array.isArray(y) ? mix(x || y, y || x, k) : x == null ? y : y == null ? x : lerp(x, y, k); };
    const at = g('at'), look = g('look'), drift = Math.sin(t * 1.3) * 0.03; at[0] += drift; at[1] += Math.cos(t * 1.1) * 0.02; return cam(at, look, { fov: g('fov', 33), roll: g('roll', 0), up: nrm(g('up', [0, 1, 0])), aperture: g('aperture', 0.12), focus: g('focus', look) }, sh);
  };
  const LY = '#ffbf3f';                                   // the colour the lit glass throws on the room: warmer than the glass, so wool doesn't turn green
  const hitLook = (t, list, o) => { let e = 0; list.forEach(([h, k = 1]) => (e += k * bump(t, h, 0.008, 0.16))); return L(Object.assign({}, o, { exposure: (o.exposure || 1.12) * (1 + 0.16 * e), ca: 0.0012 + 0.0042 * Math.min(1.2, e), punch: 0.035 * Math.min(1.3, e), streak: 0.02 + 0.1 * Math.min(1.3, e) })); };

  /* 4 ---------- the drawn hexagon is the tile; it falls and the camera falls with it ---------- */
  const order = [0, 5, 3, 2, 4, 6, 1], LAND = order.map((_, i) => 10 + i * 0.25), landAt = i => LAND[order.indexOf(i)], hits = LAND.map((h, i) => [h, i ? 0.7 : 1.5]);
  const HIGH = 24, HX = () => F.hexNow ? F.hexNow(9.6) : { x: 540, y: 900, r: 400 };
  const falling = (t, i) => {
    const h = landAt(i), d = t - h; if (!i && t < 10) { const u = ramp(t, 9.76, 10); return { y: HIGH * (1 - Math.pow(u, 1.7)), r: 0, on: 0.16 + 0.5 * ramp(t, 9.5, 9.76) + 0.5 * u, see: 1 }; }
    if (d < 0) { const u = clamp(1 + d / 0.2); return { y: 12 * (1 - Math.pow(u, 1.8)), r: (1 - u) * (i % 2 ? 0.6 : -0.6), on: 0.3 + u * 0.5, see: d > -0.2 }; }
    return { y: 0.2 * Math.exp(-d * 17) * Math.abs(Math.sin(d * 25)), r: 0.06 * Math.exp(-d * 13) * Math.cos(d * 40) * (i % 2 ? 1 : -1), on: 0.72 + 0.7 * Math.exp(-d * 7), see: 1 };
  };
  const dropSet = t => {
    const P = F.P, full = out(ramp(t, 12, 12.1), 2), gone = t > 13.4, seen = smooth(ramp(t, 9.76, 9.98)); P.room.set({ lamp: (0.85 + 0.15 * full) * seen, window: seen }); P.room.chair && (P.room.chair.visible = gone);
    P.letters.group.visible = false; P.letters.group.position.set(0.2, 0, -7.5); P.letters.group.scale.setScalar(0.65); P.letters.set({ rise: ramp(t, 12.0, 12.95) * (1 - IN(ramp(t, 13.55, 13.86), 2)), glow: 0.35 * bump(t, 12.0, 0.02, 0.5) });
    const lit = !gone ? full : 0;
    P.tiles.forEach((o, i) => { const f = falling(t, i), [x, z] = at(KEYS[i]); o.group.position.set(x, f.y, z); o.group.rotation.set(f.r, 0, f.r * 0.6); o.group.visible = !!f.see; const br = t > 12.4 ? 0.92 + 0.12 * Math.cos((t - 12.5) * Math.PI * 4) : 1.1; let on = f.see ? lerp(f.on, br, lit) : 0; if (t > 13.5) on = i === 5 ? 1.1 : on * (1 - smooth(ramp(t, 13.5 + i * 0.03, 13.7 + i * 0.03))); tile(i, { on }, 11, LY); P.puffs[i].set({ x, z, t: t - landAt(i), amount: 1 }); P.puffs[i].group.visible = t > landAt(i) && t < landAt(i) + 0.9; });
  };
  const dropCam = t => {
    const h = HX(), fov = 33, k = Math.tan(fov * Math.PI / 360), dist = 1.52 / (h.r / 960 * k), off = (960 - h.y) / 960 * k * dist, top = y => ({ at: [0, y + 0.3 + dist, off + 0.001], look: [0, y + 0.3, off], up: [0, 0, -1], fov, aperture: 0.02 });
    if (t < 9.76) return ride(t, [[9.4, top(HIGH)], [9.76, top(HIGH), 'line']]);
    return ride(t, [[9.76, top(HIGH)], [10.0, { at: [-1.6, 2.0, 9.6], look: [0.5, 1.6, -3], up: [0, 1, -0.02], aperture: 0.12, focus: [0, 0.4, 1.3] }, 'dive'], [10.2, { at: [-1.4, 1.9, 9.2], look: [0.5, 1.6, -3], focus: [0, 0.4, 1.3] }, 'line'],
      [10.5, { at: [6.4, 2.6, 10.2], look: [-1.2, 1.5, -3], roll: 5, focus: [0, 0.4, 2.6] }, 'whip'], [10.7, { at: [6.0, 2.5, 10], look: [-1.2, 1.5, -3], roll: 5, focus: [0, 0.4, 2.6] }, 'line'],
      [11.0, { at: [-6.0, 4.4, 11.4], look: [0.8, 0.9, -1.6], roll: -6, focus: [-0.6, 0.4, 1.6] }, 'whip'], [11.2, { at: [-5.6, 4.5, 11.2], look: [0.8, 0.9, -1.6], roll: -6, focus: [-0.6, 0.4, 1.6] }, 'line'],
      [11.5, { at: [0.4, 23.5, 3.4], look: [0, 0, 0.1], roll: -24, aperture: 0.08 }, 'whip'], [11.75, { at: [0.2, 24, 3.2], look: [0, 0, 0], roll: -10, aperture: 0.08 }, 'line'],
      [12.0, { at: [-1.4, 1.25, 13], look: [0, 1.7, -2], focus: [0, 0.4, 2.5] }, 'whip'], [13.5, { at: [2.6, 16, 14], look: [1.2, 0.2, 2.4], focus: [1, 0.4, 2] }, 'land'], [14.02, { at: [6.5, 1.35, 9.4], look: [1.5, 1.35, 2.7], fov: 35, focus: [1.6, 0.5, 3.4], aperture: 0.13 }, 'whip'], [14.8, { at: [5.9, 1.4, 8.8], look: [1.4, 1.35, 2.5], fov: 35, focus: [1.6, 0.5, 3.2], aperture: 0.13 }, 'line']], shake(t, hits.concat([[12, 1.6]]), 0.11));
  };
  /* 3 ---------- the question, in the dark; the real glass wakes up under the drawn line ---------- */
  shot(8, 9.4, { enter() { show('dust'); }, set(t) { F.P.dust.set({ t, amount: 0.5 }); }, cam: t => cam([0, 5, 20], [0, 5, 0], { fov: 31 }), look: t => L({ key: null, dome: null, rim: null, envPower: 0, bg: '#030409', fog: null, typeGlow: 1.2, bloom: 0.1, streak: 0.05 }) });
  shot(9.4, 9.76, { enter() { show('board'); }, set(t) { dropSet(t); }, cam: dropCam, look: t => L({ key: { at: [6, 5, 5], color: '#ffd7a6', power: 1.6 * smooth(ramp(t, 9.5, 9.76)), size: 0.3 }, rim: { at: [-7, 3, -5], color: '#9dbaff', power: 2 * smooth(ramp(t, 9.45, 9.7)), size: 0.2 }, dome: null, envPower: 0.6 * smooth(ramp(t, 9.45, 9.76)), bg: '#030409', fog: null, typeGlow: 1.2, bloom: 0.1, streak: 0.05, box: [0, HIGH, 0, 4] }) });
  shot(9.76, 12, { enter() { show('room', 'board', 'fx'); }, set: dropSet, cam: dropCam, look: t => hitLook(t, hits.concat([[12, 1.7]]), { envPower: 0.6 - 0.05 * ramp(t, 9.76, 10), dome: { color: '#8a97c0', power: 0.5 * smooth(ramp(t, 9.76, 9.98)) }, key: { at: [5, 8, 4], color: '#ffcf98', power: (0.95 + 0.5 * ramp(t, 12, 12.1)) * smooth(ramp(t, 9.76, 9.98)), size: 0.3 }, box: t < 10 ? [0, lerp(HIGH, 0, Math.pow(ramp(t, 9.76, 10), 1.7)), 0, 14] : [0, 1, -1, 14], fog: ['#070b16', 34, 75] }) });

  /* 4b ---------- the camera rockets up: hundreds of tiles ---------- */
  shot(12, 13.7, { enter() { if (F.fieldCam) F.P.field.group.visible = true; else show('room', 'board'); }, set: t => { if (F.fieldCam) F.P.field.set({ t: t - 12 }); else dropSet(t); }, cam: t => { if (!F.fieldCam) return dropCam(t); const c = F.fieldCam(t - 12), z = shake(t, [[12, 1.4]], 0.1); return Object.assign({}, c, { at: [c.at[0] + z[0], c.at[1] + z[1], c.at[2]] }); }, look: t => F.fieldLook ? F.fieldLook(t - 12) : L({ box: [0, 1, 0, 14] }) });

  /* 5 ---------- hit the light, then dive into it ---------- */
  const play = steps => t => { const s = F.P.tiles.map(() => ({ on: 0, press: 0 })); steps.forEach(([i, from, hit]) => { if (t < from) return; const up = out(ramp(t, from, from + 0.07), 2); if (t < hit) s[i].on = Math.max(s[i].on, up); else { const d = t - hit; s[i].on = Math.max(s[i].on, 1.35 * Math.exp(-d * 5)); s[i].press = Math.max(s[i].press, d < 0.3 ? 1 : 1 - ramp(d, 0.3, 0.45)); } }); s.forEach((q, i) => tile(i, q, 11, LY)); };
  const spotOf = k => Array.isArray(k) ? k : at(KEYS[k]);
  const footAt = (t, path) => { for (let i = 0; i < path.length; i++) { const [a, k, b] = path[i], prev = path[i - 1], [x, z] = spotOf(k); if (t < a) { const from = Math.max(prev ? prev[2] : -99, a - 0.5), u = ramp(t, from, a), [px, pz] = prev ? spotOf(prev[1]) : [x + 0.6, z + 4.2]; if (t < from) return { x: px, z: pz, lift: 0, on: prev && !Array.isArray(prev[1]) }; return { x: lerp(px, x, inout(u, 2)), z: lerp(pz, z, inout(u, 2)), lift: Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.8), on: true }; } if (t <= b) return { x, z, lift: 0, on: !Array.isArray(k) }; if (i === path.length - 1) { const u = ramp(t, b, b + 0.4); return { x: x + 1.2 * u, z: z + 5 * IN(u, 1.6), lift: smooth(u * 1.4), on: true }; } } return null; };
  const putFoot = (o, p, mirror, ry = Math.PI) => { const g = o.group; g.visible = !!p; if (!p) return; g.scale.x = mirror ? -1 : 1; g.position.set(p.x + (mirror ? -0.1 : 0.1), 0.12 + (p.on ? 0.34 : 0) - (p.lift || !p.on ? 0 : 0.05), p.z - 0.45); g.rotation.y = ry; o.set({ lift: p.lift, roll: 0 }); };
  const doStep = (t, path) => { putFoot(F.P.step, footAt(t, path)); putFoot(F.P.step2, footAt(t, pathB), true); };
  const pathA = [[14.0, 5, 15.5], [16.0, 3, 16.55], [17.0, 6, 17.25]], pathB = [[13.0, [-0.9, 5.6], 14.5], [15.0, 0, 16.02], [16.5, 1, 17.2]], DIVE = 4;
  const playA = play([[5, 13.0, 14.0], [0, 14.2, 15.0], [3, 15.4, 16.0], [1, 16.1, 16.5], [6, 16.6, 17.0], [2, 17.25, 17.45], [DIVE, 17.5, 18.4]]);
  const gameSet = t => { F.P.room.set({ lamp: 1, window: 1 }); F.P.room.chair && (F.P.room.chair.visible = true); playA(t); doStep(t, pathA); const [x, z] = at('0,1'); F.P.puffs[5].set({ x, z, t: t - 14, amount: 0.4 }); };
  const gameCam = t => {
    if (t < 14.62) return dropCam(t); const [x, z] = at(KEYS[DIVE]), a = dropCam(14.62);
    return ride(t, [[14.62, a], [15.0, { at: [-6.2, 7.4, 13.4], look: [0.1, 1.5, -0.6], roll: 4, aperture: 0.1, focus: [0, 0.5, 0.6] }, 'whip'], [15.6, { at: [-5.0, 7.0, 13.6], look: [0.3, 1.4, -0.6], roll: 3, aperture: 0.1, focus: [0.4, 0.5, 0.4] }, 'soft'], [16.0, { at: [8.2, 6.6, 13.4], look: [2.1, 1.4, -0.6], roll: -5, aperture: 0.1, focus: [3.1, 0.5, 0] }, 'whip'], [16.3, { at: [6.6, 6.2, 13.6], look: [1.7, 1.3, -1.0], roll: -4, aperture: 0.1, focus: [2.4, 0.5, -1] }, 'line'], [16.98, { at: [-6.6, 5.4, 13.6], look: [-0.9, 1.3, -1.4], roll: 5, aperture: 0.1, focus: [-1, 0.5, -2] }, 'glide'], [17.2, { at: [-6.8, 5.8, 13.4], look: [-0.9, 1.2, -1.2], roll: 5, aperture: 0.1, focus: [-1, 0.5, -1] }, 'line'], [17.5, { at: [-1.6, 17, 7.4], look: [-0.8, 0.2, -0.6], roll: 2, aperture: 0.1 }, 'whip'], [18.0, { at: [x, 0.72, z + 0.02], look: [x, 0.3, z], up: [0, 0, -1], fov: 40, aperture: 0.02 }, 'dive']], shake(t, [[15, 0.8], [16, 0.9], [16.5, 1.0], [17, 1.3]], 0.08));
  };
  shot(13.7, 18, { enter() { show('room', 'board', 'step', 'step2', 'fx'); }, set: t => { if (t < 14) { dropSet(t); doStep(t, pathA); } else gameSet(t); }, cam: gameCam, look: t => hitLook(t, [[14, 1.1], [15, 0.8], [16, 0.9], [16.5, 1.0], [17, 1.3], [17.25, 0.4], [17.5, 0.5]], { box: [0, 1, 0, 14]}) });

  /* 6 ---------- inside: it bursts apart, one layer per beat ---------- */
  const labels = t => { const c = burstCam(t), k = F.lc || (F.lc = new T.PerspectiveCamera()); k.fov = c.fov; k.aspect = F.W / F.H; k.position.set(...c.at); k.up.set(...(c.up || [0, 1, 0])); k.lookAt(...c.look); k.updateProjectionMatrix(); k.updateMatrixWorld(); const O = F.P.hero.layerObjs; F.labelCues = { at: [16.4, 16.85, 17.34], out: [17.72, 17.72, 17.72] };  F.labelPoints = Array.from({ length: 7 }, (_, i) => { const side = i === 0 || i === 4 ? -1 : 1, y = O ? O[i].getWorldPosition(wp).y + 0.18 : F.P.hero.group.position.y + 7 - i * 1.15, r = i === 4 ? 0.75 : 1.3; wp.set(side * r, y, 0.55).project(k); return { x: wp.x / 2 + 0.5, y: 0.5 - wp.y / 2 }; }); };
  const LATER = S.length, POP = [16, 16.25, 16.5, 16.75, 17, 17.25, 17.5], shut = t => IN(ramp(t, 17.73, 17.97), 2.6);
  /* the frame it ends on is the frame the next shot starts on: same tile, same place, new world */
  const REL = [1.9, 3.3, 9.2];
  shot(16, 18, {
    enter() { show('hero', 'dust'); },
    set(t) {
      const P = F.P, back = shut(t), GAP = [1.2, 1.25, 1.2, 1.2, 1.08, 1.02], kick = 1 + 0.035 * bump(t, 17.5, 0.02, 0.35), op = GAP.map((g, i) => g * spring(t - POP[i] + 0.02, 2.4, 8.5) * (1 - back) * kick), tall = [0, 1, 2, 3, 4, 5].map(i => op.slice(i).reduce((a, b) => a + b, 0)), FULL = [6.95, 5.75, 4.5, 3.3, 2.1, 1.02], l = tall.map((h, i) => h / FULL[i]).concat(0); P.hero.set({ on: 0.8 + 0.4 * bump(t, 16, 0.01, 0.4) + 0.5 * back, press: 0, layers: l }); if (P.hero.layerObjs) [2, 3, 4].forEach(i => { if (op[i - 1] < 0.12) P.hero.layerObjs[i].visible = false; }); P.dust.set({ t, amount: 0.3 });
      P.hero.group.rotation.set(0, lerp(-0.45, 0.62, smooth((t - 16) / 1.8)) * (1 - back) + back * Math.PI / 3 * 2, 0); P.hero.group.position.y = (3.55 - tall[0] / 2) * (1 - back); glowAt(7, P.hero.group, 1, 4, LY, 4); labels(t);
    },
    look: t => hitLook(t, POP.map((p, i) => [p, i ? 0.35 : 1.2]), { env: 'studio', envPower: 0.8, bg: '#05070e', fog: null, key: { at: [6, 7, 7], color: '#fff0dc', power: 2.4, size: 0.35 }, rim: { at: [-7, 3, -6], color: '#a9c1ff', power: 3, size: 0.2 }, dome: { color: '#8a97c0', power: 0.4 }, box: [0, 3.5, 0, 6], exposure: 1.12}),
    cam: t => burstCam(t)
  });
  const burstCam = t => { const y = 3.75, d = 19.4; return ride(t, [[16, { at: [0, 5.1, 0.03], look: [0, 3.6, 0], up: [0, 0, -1], fov: 40, aperture: 0.01 }], [16.45, { at: [4.2, y + 8.6, 14.6], look: [0.8, y + 0.4, 0], up: [0, 1, -0.05], fov: 29, aperture: 0.05, focus: [0, y, 0.9] }, 'land'], [17.7, { at: [-1.2, y + d * 0.38, d * 0.94], look: [0.95, y, 0], fov: 29, aperture: 0.05, focus: [0, y, 0.9] }, 'soft'], [18, { at: REL, look: [0, 0.35, 0], fov: 33, aperture: 0.1 }, 'whip']], shake(t, POP.map(p => [p, 0.35]).concat([[17.96, 1.5]]), 0.05)); };

  /* 7 ---------- chase the light into the band ---------- */
  const levels = [[19, 5], [20, 8], [21, 4]], levelAt = t => { let a = 3; levels.forEach(([h, v]) => { if (t >= h) a = lerp(a, v, h === 21 ? smooth(ramp(t, 21.12, 21.8)) : out(ramp(t, h, h + 0.32), 3)); }); return a; };
  const TX = 0.35, LX = -1.05, TAP = 0.1, linkEnter = () => { show('room', 'leg', 'board'); F.P.tiles.forEach((t, i) => (t.group.visible = i === 0)); F.P.tiles[0].group.position.set(TX, 0, 0); F.P.leg.group.position.set(LX, 0.12, 0); };
  const HUB = () => { const P = F.P; P.leg.group.updateWorldMatrix(true, true); const b = P.leg.anchor.getWorldPosition(V()); b.y -= P.leg.group.position.y - 0.12; return b; };
  const trail = () => { const b = HUB(); return new T.CatmullRomCurve3([V(TX + 0.7, 0.75, 0.8), V(2.4, 0.85, 2.2), V(1.7, 2.3, 2.7), V(b.x + 1.5, b.y - 1.3, b.z + 1.0), V(b.x + 0.4, b.y - 0.35, b.z + 0.3), b]); };
  const linkSet = t => {
    const P = F.P, on = [18, 18.15, 18.3, 19.5, 20.5], land = on.reduce((m, p) => Math.max(m, t >= p ? Math.exp(-(t - p) * (p < 18.3 ? 14 : 5)) : 0), 0), lift = on.slice(1).reduce((m, p) => Math.max(m, t < p ? Math.sin(Math.PI * ramp(t, p - (p < 19 ? 0.13 : 0.34), p)) * (p < 19 ? 1.5 : 1) : 0), 0), up = (t > 18.4 && t < 20.5 ? 0.24 : 0.62) * Math.min(1, lift) * (t < 20.95 ? 1 : 0) + 0.75 * smooth(ramp(t, 20.72, 21.1)) * (1 - smooth(ramp(t, 21.12, 21.78)));
    P.leg.group.position.y = 0.12 + up; P.leg.set({ flat: 0.85, angle: TAP + 0.05 * up, level: levelAt(t), pull: bump(t, 19, 0.02, 0.35) + 1.2 * bump(t, 20, 0.02, 0.35) - 0.35 * smooth(ramp(t, 21.15, 21.5)) * (1 - ramp(t, 21.6, 21.9)), flash: 0.6 * Math.max(bump(t, 19, 0.03, 0.22), bump(t, 20, 0.03, 0.22)), flashColor: t > 20.8 ? BONE : YEL, spin: levelAt(t) * 3.2 }); P.room.set({ lamp: 1, window: 1 });
    tile(0, { on: Math.max(land * 1.35, ramp(t, 19.2, 19.28) * (t < 19.5 ? 1 : 0), ramp(t, 20.2, 20.28) * (t < 20.5 ? 1 : 0), 0.95 * ramp(t, 21.05, 21.15)), press: land > 0.25 || t > 21.7 ? 1 : 0 }, 11, LY);
    const w = t < 19.3 ? [18.34, 19] : [19.52, 20]; bead(trail(), t < w[1] ? ramp(t, w[0], w[1]) : 1 + (t - w[1]) * 3, t > 20.4 ? BONE : YEL);
  };
  const linkCam = t => {
    const b = HUB().toArray(), sh = shake(t, [[18, 1.1], [18.15, 1.2], [18.3, 1.5], [19, 1.2], [20, 1.7]], 0.06), h = (x, y, z) => [b[0] + x, b[1] + y, b[2] + z];
    if (t < 19) { /* behind the bead, a step late, closing in */
      const k = clamp(inout(ramp(t - 0.04, 18.34, 19), 1.7)), p = trail().getPoint(k), a = smooth(ramp(t, 18.32, 18.6)), z = smooth(ramp(t, 18.6, 19)); const near = [p.x + lerp(2.6, 1.9, z), p.y + lerp(0.9, 0.35, z), p.z + lerp(6.2, 6.0, z)], look = [lerp(p.x, b[0] + 0.75, z), lerp(p.y, b[1] - 0.1, z), lerp(p.z, b[2], z)];
      return cam(mix([TX + REL[0], 0.12 + REL[1], REL[2]], near, a), mix([TX, 0.47, 0], look, a), { fov: lerp(33, 30, z), roll: 7 * Math.sin(a * Math.PI) - 4 * Math.sin(z * Math.PI), aperture: 0.09, focus: look }, sh);
    }
    return ride(t, [[19, { at: h(1.9, 0.35, 6.0), look: h(0.75, -0.1, 0), fov: 30, aperture: 0.08, focus: b }], [19.7, { at: h(1.4, 0.25, 5.8), look: h(0.7, -0.1, 0), fov: 30, aperture: 0.08, focus: b }, 'line'], [20, { at: h(-0.9, 0.9, 5.2), look: h(0.45, 0.15, 0), fov: 28, roll: -4, aperture: 0.08, focus: b }, 'whip'], [20.5, { at: h(-0.6, 0.8, 5.0), look: h(0.45, 0.15, 0), fov: 28, roll: -4, aperture: 0.08, focus: b }, 'line'], [21, { at: [2.6, 4.6, 17], look: [-0.6, 3.6, 0], fov: 34, aperture: 0.13, focus: [-1.4, 2.6, 1] }, 'whip'], [21.82, { at: [1.6, 4.2, 15.6], look: [-0.7, 3.4, 0], fov: 34, aperture: 0.13, focus: [-1.0, 2, 1] }, 'soft'], [22, { at: [1.0, 4.4, 15.4], look: [-11, 4.4, 0], fov: 34, aperture: 0.13, focus: [-4, 4, 0] }, 'dive']], sh);
  };
  shot(18, 22, { enter: linkEnter, set: linkSet, cam: linkCam, look: t => { const m = smooth(ramp(t, 18.6, 19)) * (1 - smooth(ramp(t, 20.6, 20.9))); return hitLook(t, [[18, 1.0], [18.15, 0.8], [18.3, 1.0], [19, 0.9], [20, 1.2], [21, 0.3]], { exposure: 1.15 + 0.1 * m, box: [0.6, 3.2, 0, lerp(10, 6.5, m)], key: { at: [5, 7, 8], color: '#ffd4a2', power: 1.6 + 0.7 * m, size: 0.3 } }); } });

  const phoneEnter = () => { show('room', 'phone', 'board'); F.P.phone.group.position.set(0, 1.95, 6.2); };
  shot(22, 24, {
    enter: phoneEnter,
    set(t) { const P = F.P; P.room.set({ lamp: 1, window: 1 }); P.phone.set({ t }); const k = ramp(t, 22, 24); P.phone.group.rotation.set(-0.06 + 0.03 * k, lerp(-0.34, 0.1, out(ramp(t, 22, 22.7), 3)) + 0.05 * k, 0.015); allTiles(i => ({ on: i === 0 ? 0.35 : 0 })); },
    look: t => hitLook(t, [[23.4, 0.7]], { exposure: 1.12, box: [0, 4, 6, 9], key: { at: [5, 6, 7], color: '#ffd4a2', power: 1.5, size: 0.3 } }),
    cam: t => ride(t, [[22, { at: [2.6, 5.0, 20.4], look: [9, 5.0, 6], aperture: 0.12, focus: [3, 5, 6.4] }], [22.3, { at: [-1.2, 5.0, 20.2], look: [0, 5.15, 6], focus: [0, 5, 6.4], aperture: 0.1 }, 'land'], [23.4, { at: [0.4, 4.9, 19.0], look: [0.05, 5.0, 6], focus: [0, 5, 6.4], aperture: 0.1 }, 'line'], [24, { at: [0.9, 5.0, 15.6], look: [0.6, 5.0, 6], focus: [0, 5, 6.4], aperture: 0.1 }, 'dive']], shake(t, [[23.4, 0.6]], 0.05))
  });
  const PHONE_END = S.length;

  /* 8 ---------- one tile, three worlds; one spool, two joints ---------- */
  const LOCK = t => { const k = ramp(t, 22, 23.5); return [lerp(3.2, -2.4, k), lerp(12.8, 11.2, k), lerp(9.6, 8.6, k)]; };
  const locked = t => { const b = F.P.board; b.updateWorldMatrix(true, false); const o = LOCK(t), w = p => b.localToWorld(V(...p)).toArray(), up = V(0, 0, -1).transformDirection(b.matrixWorld).toArray(); return cam(w(o), w([0, 0.2, 0]), { fov: 33, up, roll: (t < 22.5 ? 26 : t < 23 ? -34 : 30) * Math.pow(1 - ramp(t, t < 22.5 ? 22 : t < 23 ? 22.5 : 23, (t < 22.5 ? 22 : t < 23 ? 22.5 : 23) + 0.2), 3), aperture: 0.13 * b.scale.x, focus: w([0, 0.3, 0.5]) }, [0, 0]); };
  const beat = (h, more) => t => { F.P.room.set({ lamp: 1, window: 1 }); const d = t - h; F.P.tiles.forEach((o, i) => { o.group.visible = i < 3; }); F.P.tiles.forEach((o, i) => tile(i, i ? { on: 0 } : { on: 0.55 + 0.9 * Math.exp(-Math.max(0, d - 0.03) * 7), press: d < 0.22 ? 1 : 1 - ramp(d, 0.22, 0.34) }, 11 * F.P.board.scale.x ** 2, LY)); more && more(t); };
  shot(22, 22.5, { enter() { show('room', 'board'); }, set: beat(22), cam: locked, look: t => hitLook(t, [[22, 1]], { box: [0, 1, 0, 12] }) });
  shot(22.5, 23, { enter() { show('room', 'board'); const P = F.P; ['rug', 'chair', 'plant', 'lamp'].forEach(k => P.room[k] && (P.room[k].visible = false)); P.board.rotation.x = Math.PI / 2; P.board.position.set(0.4, 11.6, -16.9); }, set: t => { beat(22.5)(t); F.P.room.set({ lamp: 1, window: 1, pool: [1, -14, 60, 90, 1] }); }, cam: locked, look: t => hitLook(t, [[22.5, 1]], { exposure: 1.35, box: [0.4, 11, -16, 10], key: { at: [-8, 5, 4], color: '#ffd9b0', power: 8, size: 0.25 }, dome: { color: '#8a97c0', power: 2.4 }, fog: null }) });
  shot(23, 23.5, { enter() { show('room', 'board'); const P = F.P; P.room.table && (P.room.table.visible = true); P.board.position.set(0, 7.2, 0); P.board.scale.setScalar(0.62); }, set: beat(23), cam: locked, look: t => hitLook(t, [[23, 1]], { box: [0, 7.5, 0, 8] }) });
  const hubCam = (who, y) => t => { const P = F.P[who]; P.group.updateWorldMatrix(true, true); const b = P.anchor.getWorldPosition(V()).toArray(), k = ramp(t, 23.5, 24.5); const q = who === 'arm' ? 0.64 : 1; const e = t < 24 ? 23.5 : 24; return cam([b[0] + lerp(3.6, 1.0, k) * q, b[1] + 1.5 * q, b[2] + lerp(12.2, 10.8, k) * q], [b[0], b[1] - 0.1, b[2]], { fov: 33, roll: (t < 24 ? -28 : 32) * Math.pow(1 - ramp(t, e, e + 0.2), 3), aperture: 0.12, focus: b }); };
  shot(23.5, 24, { enter() { show('room', 'leg'); F.P.leg.group.position.set(-0.55, 0.12, 0); }, set(t) { const P = F.P; P.room.set({ lamp: 1, window: 1 }); P.leg.set({ angle: 0.1 + 0.6 * out(ramp(t, 23.5, 24), 1.6), level: 6, pull: 0.5 * bump(t, 23.5, 0.01, 0.4), flash: bump(t, 23.5, 0.01, 0.4), flashColor: YEL, spin: t * 3 }); }, cam: hubCam('leg'), look: t => hitLook(t, [[23.5, 1]], { exposure: 1.2, box: [1, 3.5, 0, 8], key: { at: [5, 7, 8], color: '#ffd4a2', power: 1.9, size: 0.3 } }) });
  shot(24, 24.5, { enter() { show('room', 'arm'); F.P.arm.group.position.set(0, 5, 0); }, set(t) { const P = F.P; P.room.set({ lamp: 1, window: 1 }); P.arm.set({ angle: 0.15 + 0.6 * out(ramp(t, 24, 24.5), 1.6), level: 6, pull: 0.5 * bump(t, 24, 0.01, 0.4), flash: bump(t, 24, 0.01, 0.4), flashColor: YEL, spin: t * 3 }); }, cam: hubCam('arm'), look: t => hitLook(t, [[24, 1]], { exposure: 1.2, box: [0, 5.5, 0, 7], key: { at: [5, 7, 8], color: '#ffd4a2', power: 1.9, size: 0.3 } }) });

  /* 8b ---------- everything together (written in final time) ---------- */
  const NAME = S.length + 1;
  shot(28.5, 30.5, {
    now: true,
    enter() { show('room', 'leg', 'board', 'phone'); const P = F.P; if (P.room.lamp) { P.lampX = P.lampX == null ? P.room.lamp.position.x : P.lampX; P.room.lamp.position.x = P.lampX - 5.4; } P.tiles.forEach((o, i) => (o.group.visible = ![4, 6].includes(i))); P.leg.group.position.set(-1.42, 0.12, 0); P.phone.group.scale.setScalar(0.5); },
    set(t) {
      const P = F.P, b1 = bump(t, 28.6, 0.03, 0.4), b2 = bump(t, 29.1, 0.03, 0.45), all = bump(t, 30, 0.03, 0.6); P.room.set({ lamp: 1, window: 1 });
      P.leg.set({ flat: 0.85, angle: 0.1, level: 6, pull: 0.5 * (b2 + all), flash: Math.min(1, b2 + all), flashColor: YEL, spin: 4 + 2.2 * out(ramp(t, 29.1, 29.5)) + 2.2 * out(ramp(t, 30, 30.4)) });
      P.phone.set({ t: 23.62 }); P.phone.group.position.set(3.75, 5.3 + 0.08 * Math.sin(t * 2.4), 2.6); P.phone.group.rotation.set(-0.04, lerp(-0.9, -0.3, out(ramp(t, 28.5, 29.2), 3)), 0.02);
      P.tiles.forEach((o, i) => tile(i, { on: i ? 0.3 * all : 0.95 + 0.4 * (b1 + all), press: i ? 0 : 1 }, 11, LY));
      P.leg.group.updateWorldMatrix(true, true); const q = P.leg.anchor.getWorldPosition(V()), a = V(0.9, 0.7, 0.9), p = P.phone.group.position.clone().add(V(-0.2, -0.6, 0.3));
      const seg = t < 29.1 ? [a, V(0.6, 2.4, 2.2), V(-1.6, 3.4, 2.4), q, 28.62, 29.1] : t < 29.6 ? [q, V(-1.4, 7.0, 2.6), V(2.2, 7.4, 3.2), p, 29.12, 29.6] : [p, V(3.8, 2.2, 3.4), V(2.6, 1.0, 2.2), a, 29.62, 30.0]; bead(new T.CatmullRomCurve3(seg.slice(0, 4)), t < 30 ? ramp(t, seg[4], seg[5]) : 1 + (t - 30) * 3, YEL, 9);
    },
    cam(t) { const P = F.P; P.leg.group.updateWorldMatrix(true, true); const b = P.leg.anchor.getWorldPosition(V()).toArray(); return ride(t, [[28.5, { at: [b[0] + 1.0, b[1] + 1.5, b[2] + 10.8], look: [b[0], b[1] - 0.1, b[2]], fov: 33, focus: b, aperture: 0.12 }], [29.05, { at: [1.9, 6.6, 30.5], look: [0.55, 3.8, 0], fov: 33, focus: [0, 3, 1.4], aperture: 0.09 }, 'glide'], [30.3, { at: [1.2, 6.1, 29], look: [0.55, 3.8, 0], fov: 33, focus: [0, 3, 1.4], aperture: 0.09 }, 'line'], [30.5, { at: [0.6, 4.0, 15], look: [0.1, 0.6, 0], fov: 33, focus: [0, 0.5, 0], aperture: 0.06 }, 'dive']], shake(t, [[30, 0.6]], 0.05)); },
    look: t => hitLook(t, [[30, 0.7]], { exposure: 1.15, box: [0.5, 3.5, 0, 11] })
  });

  /* 9 ---------- the name ---------- */
  shot(24.5, 28, {
    enter() { show('room', 'board', 'step'); },
    set(t) { const P = F.P, d = t - 24.5, wave = i => { const [x, z] = at(KEYS[i]); return Math.hypot(x, z) * 0.05; }, off = smooth(ramp(t, 26.3, 27.6)); P.room.set({ lamp: 1 - 0.75 * off, window: 1 - 0.7 * off }); allTiles(i => ({ on: 1.15 * out(ramp(d, wave(i), wave(i) + 0.08), 2) * (0.92 + 0.08 * Math.cos((d - wave(i)) * Math.PI * 2)) * (i ? 1 - smooth(ramp(t, 25.9 + i * 0.13, 26.3 + i * 0.13)) : 1) * (t < 26.5 ? 1 : 0) + (t < 26.5 ? 0 : (0.95 + 0.4 * Math.exp(-(t - 26.5) * 5)) * out(ramp(t, 26.5 + wave(i) * 1.6, 26.6 + wave(i) * 1.6), 2)), press: i ? 0 : t > 26.5 ? 1 : 0 })); const f = t < 25.95 ? null : footAt(t, [[26.5, 0, 99]]); putFoot(P.step, f && { x: f.x - (1 - ramp(t, 25.95, 26.5)) * 1.2, z: f.z, lift: f.lift, on: true }); },
    look: t => hitLook(t, [[24.5, 1.8], [26.5, 0.3]], { fade: 1 - smooth(ramp(t, 27.8, 27.96)), box: [0, 2, -2, 15], fog: ['#070b16', 34, 75]}),
    cam: t => ride(t, [[24.5, { at: [0.3, 2.0, 1.6], look: [0, 0.2, 0], fov: 40, up: [0, 1, -0.4], aperture: 0.03 }], [25.4, { at: [1.6, 6.2, 23], look: [0, 3.9, -2], fov: 33, aperture: 0.13, focus: [0, 0.4, 1] }, 'land'], [28, { at: [-0.8, 7.4, 26], look: [0, 4.4, -2], fov: 33, aperture: 0.13, focus: [0, 0.4, 1] }, 'line']], shake(t, [[24.5, 1.6]], 0.12))
  });

  /* The later shots were written on an earlier clock; move them to final time. */
  const move = (q, d) => { const { set, cam: c, look } = q; q.from += d; q.to += d; q.set = t => set(t - d); q.cam = t => c(t - d); q.look = t => look(t - d); };
  S.forEach((q, i) => { if (i < LATER || q.now) return; move(q, i < PHONE_END ? 2 : i < NAME ? 4 : 6); });
  const typeClock = t => t < 16 ? t : t < 18 ? null : t < 28.5 ? t - 2 : t < 30.5 ? null : t - 4;
  const pj = new T.PerspectiveCamera(), aimAt = t => { const c = F.shotAt(t).cam(t); pj.fov = c.fov || 35; pj.aspect = F.W / F.H; pj.position.set(...c.at); pj.up.set(...(c.up || [0, 1, 0])); pj.lookAt(...c.look); if (c.roll) pj.rotateZ(c.roll * Math.PI / 180); pj.updateProjectionMatrix(); pj.updateMatrixWorld(); return c; };
  const pt = p => { const d = p.distanceTo(pj.position); p.project(pj); return { x: p.x / 2 + 0.5, y: 0.5 - p.y / 2, d }; }, radius = (R, d) => R / d / Math.tan(pj.fov * Math.PI / 360) / 2;
  const measure = t => { /* where things are on screen, for the graphics */
    const P = F.P, h = F.hud = {}, o = (g, dy = 0.34) => { g.updateWorldMatrix(true, false); return pt(g.localToWorld(V(0, dy, 0))); }; aimAt(t); F.floor = (x, z, y = 0.14) => { const q = pt(V(x, y, z)); return { x: q.x, y: q.y }; };
    if (P.board.visible) { h.tiles = P.tiles.map(q => { const a = o(q.group); return { x: a.x, y: a.y, r: radius(1.7 * P.board.scale.x, a.d) }; }); h.main = h.tiles[0]; } else if (P.hero.group.visible) { const a = o(P.hero.group); h.main = { x: a.x, y: a.y, r: radius(1.7, a.d) }; }
    if (P.step.group.visible) { const a = o(P.step.group, 0.2); h.foot = { x: a.x, y: a.y }; }
    const wear = P.leg.group.visible ? P.leg : P.arm.group.visible ? P.arm : null; if (wear) { wear.group.updateWorldMatrix(true, true); const w = wear.anchor.getWorldPosition(V()), a = pt(w.clone()); h.spool = { x: a.x, y: a.y, r: radius(wear === P.leg ? 0.62 : 0.47, a.d) }; const c = pt(w.clone().add(V(2.3, -2.2, 0.1))); h.clamp = { x: c.x, y: c.y }; }
    if (P.phone.group.visible) { const a = o(P.phone.group, 0); h.phone = { x: a.x, y: a.y, r: radius(4.5 * P.phone.group.scale.x, a.d) }; }
  };
  const words = F.drawType; F.drawType = (x, W, H, t) => { measure(t); const clean = f => { if (!f) return; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); f(); x.restore(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }; clean(F.drawHudUnder && (() => F.drawHudUnder(x, W, H, t))); const m = typeClock(t); if (m != null && words) clean(() => words(x, W, H, m)); clean(F.drawHud && (() => F.drawHud(x, W, H, t))); };
  /* yellow swells out of a hexagon until it is the whole picture, then a hexagon opens onto the next place */
  F.overlay = (x, W, H, t) => {
    const iris = (a, d, y = 0.5) => { if (t < a || t >= a + d) return; const k = out(ramp(t, a - 0.02, a + d), 2); x.fillStyle = YEL; F.hexPath(x, W / 2, H * y, lerp(90, H * 0.95, k)); x.rect(-5, -5, W + 10, H + 10); x.fill('evenodd'); };
    const fill = (a, b) => { if (t < a || t >= b) return; x.globalAlpha = IN(ramp(t, a, b - 0.03), 1.6); x.fillStyle = YEL; x.fillRect(0, 0, W, H); x.globalAlpha = 1; };
    const swell = (a, b, p, r0) => { if (t < a || t >= b) return; const k = IN(ramp(t, a, b - 0.03), 2.5); x.fillStyle = YEL; x.globalAlpha = Math.min(1, k * 30); F.hexPath(x, lerp(p.x * W, W / 2, k), lerp(p.y * H, H / 2, k), lerp(r0, H * 0.95, k)); x.fill(); x.globalAlpha = 1; };
    fill(17.84, 18); iris(18, 0.24);
    if (t >= 25.7 && t < 26) { const g = F.P.phone.group; g.updateWorldMatrix(true, false); aimAt(t); swell(25.7, 26, pt(g.localToWorld(F.P.phone.level4.clone())), 60); } iris(26, 0.2);
    if (t >= 30.28 && t < 30.5) { aimAt(t); swell(30.28, 30.5, pt(V(0, 0.5, 0)), 40); } iris(30.5, 0.22, 0.56);
  };
  F.readPoint = { x: -1, y: -1 };                                 // the ring at each press is drawn on the floor by the graphics layer
}
