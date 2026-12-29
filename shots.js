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
    const w = F.world, P = F.P = { room: make('makeRoom'), cane: make('makeCane'), old: make('makeOldBand'), dust: make('makeDust'), leg: make('makeLeg'), arm: make('makeArm'), step: make('makeStep'), hero: make('makeTile'), tiles: KEYS.map(() => make('makeTile')), puffs: KEYS.map(() => make('makePuff')) };
    P.letters = F.makeLetters ? F.makeLetters('HEX', 5.6) : { group: new T.Group(), set() {} };
    P.board = new T.Group(); P.tiles.forEach((t, i) => { const [x, z] = at(KEYS[i]); t.group.position.set(x, 0, z); P.board.add(t.group); });
    P.fx = new T.Group(); P.puffs.forEach(p => P.fx.add(p.group));
    /* lamps that belong to the lit tiles */
    P.glow = P.tiles.concat(P.hero).map(() => { const l = new T.PointLight(YEL, 0, 14, 2); w.add(l); return l; });
    /* one theatre lamp from above: a pool of light */
    P.spot = new T.SpotLight('#ffe2b8', 0, 60, 0.3, 0.75, 1.2); P.spot.castShadow = true; P.spot.shadow.mapSize.set(2048, 2048); P.spot.shadow.bias = -0.0006; P.spot.shadow.camera.near = 4; w.add(P.spot, P.spot.target);
    /* light that travels from a tile to the band: a bright bead, smeared by the shutter, with a thinning tail */
    P.bead = new T.Group(); const bg = new T.SphereGeometry(1, 20, 14); P.beads = Array.from({ length: 26 }, (_, i) => { const m = new T.Mesh(bg, new T.MeshBasicMaterial({ color: YEL, transparent: true })); m.scale.setScalar(0.13 * Math.pow(1 - i / 26, 1.3) + 0.012); P.bead.add(m); return m; }); P.beadLight = new T.PointLight(YEL, 0, 12, 2); w.add(P.beadLight);
    /* a second studio floor for the exploded view: nothing but black */
    ['room', 'cane', 'old', 'dust', 'leg', 'arm', 'step', 'hero', 'letters'].forEach(k => w.add(P[k].group)); w.add(P.board, P.fx, P.bead);
    F.hideAll = () => { ['room', 'cane', 'old', 'dust', 'leg', 'arm', 'step', 'hero', 'letters'].forEach(k => (P[k].group.visible = false)); P.board.visible = P.fx.visible = P.bead.visible = false; P.glow.forEach(l => (l.intensity = 0)); P.spot.intensity = 0; P.beadLight.intensity = 0; ['table'].forEach(k => P.room[k] && (P.room[k].visible = false)); ['floor', 'rug', 'wall', 'lamp', 'chair'].forEach(k => P.room[k] && (P.room[k].visible = true)); P.room.group.position.set(0, 0, 0); P.board.position.set(0, 0.12, 0); P.board.rotation.set(0, 0, 0); P.board.scale.setScalar(1); P.tiles.forEach((t, i) => { const [x, z] = at(KEYS[i]); t.group.position.set(x, 0, z); t.group.rotation.set(0, 0, 0); t.group.visible = true; t.group.scale.setScalar(1); }); [P.leg, P.arm, P.step, P.hero, P.letters, P.old, P.cane].forEach(o => { o.group.position.set(0, 0, 0); o.group.rotation.set(0, 0, 0); o.group.scale.setScalar(1); }); F.labelPoints = null; };
    F.hideAll();
  };
  const show = (...k) => k.forEach(n => { const p = F.P[n]; if (p && p.group) p.group.visible = true; else if (p) p.visible = true; });
  const wp = V(), glowAt = (i, obj, on, power = 9, c = YEL, h = 1.0) => { const l = F.P.glow[i]; obj.updateWorldMatrix(true, false); l.position.copy(obj.localToWorld(wp.set(F.sample[0] * 0.9, h, F.sample[1] * 0.9))); l.color.set(c); l.intensity = on * power; };
  const tile = (i, s, power = 9) => { const t = F.P.tiles[i]; t.set(Object.assign({ on: 0, press: 0 }, s)); glowAt(i, t.group, s.on || 0, power, s.color || YEL); };
  const allTiles = fn => F.P.tiles.forEach((t, i) => tile(i, fn(i)));
  const spot = (x, y, z, tx, tz, power, angle = 0.3, c = '#ffe2b8') => { const s = F.P.spot; s.position.set(x + F.sample[0] * 0.5, y, z + F.sample[1] * 0.5); s.target.position.set(tx, 0, tz); s.target.updateMatrixWorld(); s.intensity = power; s.angle = angle; s.color.set(c); };
  /* shake: a hit moves the camera, then it settles */
  const shake = (t, hits, a = 0.1) => { let x = 0, y = 0; hits.forEach(([h, k = 1]) => { const d = t - h; if (d > 0 && d < 0.6) { const e = Math.exp(-d * 11) * a * k; x += Math.sin(d * 71 + h * 9) * e; y += Math.cos(d * 83 + h * 5) * e; } }); return [x, y]; };
  const cam = (at, look, o = {}, sh = [0, 0]) => Object.assign({ at: [at[0] + sh[0], at[1] + sh[1], at[2]], look: [look[0] + sh[0] * 0.6, look[1] + sh[1] * 0.6, look[2]] }, o);
  /* the bead's path, 0..1 */
  const bead = (curve, u, c = YEL, power = 14) => { const P = F.P, on = u > 0 && u < 1.25; P.bead.visible = on; P.beadLight.intensity = 0; if (!on) return; P.beads.forEach((b, i) => { const k = clamp(inout(u, 1.7) - i * 0.011 * (1 + Math.sin(clamp(u) * Math.PI) * 1.6)); b.position.copy(curve.getPoint(k)); b.visible = k > 0.001 && k < 0.999; b.material.color.set(c).multiplyScalar(i ? 5 : 16); }); if (u < 1) { P.beadLight.position.copy(curve.getPoint(clamp(inout(u, 1.7)))); P.beadLight.color.set(c); P.beadLight.intensity = power; } };
  const NIGHT = { env: 'night', envPower: 0.55, bg: '#04060c', fog: ['#070b16', 24, 60], box: [0, 1, 0, 13], key: { at: [6, 8, 5], color: '#ffcf98', power: 1.5, size: 0.3 }, dome: { color: '#8a97c0', power: 0.5 }, rim: { at: [-6, 4.5, -9], color: '#9dbaff', power: 1.6, size: 0.15 }, exposure: 1.1, bloom: 0.08 };
  const L = o => Object.assign({}, NIGHT, o), S = F.shots = [], shot = (from, to, o) => S.push(Object.assign({ from, to }, o));

  /* 1 ---------- stakes: a cane, a pool of light, a fall ---------- */
  const caneAngle = t => { if (t < 2.45) return 0.02 * Math.sin(t * 0.9); const u = ramp(t, 2.45, 3.0), q = Math.PI / 2; if (u < 1) return q * Math.pow(u, 2.6); const b = t - 3.0; const hop = (s, d, h) => b > s && b < s + d ? h * Math.sin((b - s) / d * Math.PI) : 0; return q - hop(0, 0.22, 0.075) - hop(0.22, 0.14, 0.026); };
  shot(0, 4, {
    enter() { show('room', 'cane', 'dust'); const r = F.P.room; ['rug', 'wall', 'lamp', 'chair', 'window'].forEach(k => r[k] && (r[k].visible = false)); F.P.cane.group.rotation.y = -1.02; F.P.cane.group.position.set(-1.1, 0, -1.6); },
    set(t) { F.P.cane.set({ angle: caneAngle(t) }); F.P.dust.set({ t, amount: 0.7 }); spot(-2, 26, 3, 0, 0, 1500 * smooth(ramp(t, 0.05, 1.1)) * (1 - smooth(ramp(t, 3.35, 3.75))), 0.24); },
    cam(t) { const k = t / 4; return cam([lerp(1.6, 1.0, k), lerp(2.9, 2.1, k), lerp(25, 21.5, k)], [0, lerp(5.6, 4.6, smooth(ramp(t, 2.3, 3.3))), 0], { fov: 31, aperture: 0.12, focus: [-1, 4, -1] }, shake(t, [[3.0, 1.4], [3.22, 0.5]], 0.09)); },
    look: t => L({ key: null, rim: { at: [-5, 3, -9], color: '#8fb0ff', power: 0.5 * smooth(ramp(t, 0.2, 1.4)) * (1 - ramp(t, 3.4, 3.9)), size: 0.1 }, dome: null, envPower: 0.06 * (1 - ramp(t, 3.4, 3.9)), box: [0, 3, 0, 10], fade: smooth(ramp(t, 0, 0.35)) * (1 - ramp(t, 3.7, 3.97)) })
  });
  /* 2 ---------- the boring band ---------- */
  shot(4, 8, {
    enter() { show('room', 'old', 'dust'); const r = F.P.room; ['rug', 'lamp', 'chair', 'window'].forEach(k => r[k] && (r[k].visible = false)); },
    set(t) { const s = out(ramp(t, 6.0, 7.5), 2); F.P.old.set({ sag: s, dust: ramp(t, 5.6, 7) }); F.P.dust.set({ t, amount: 0.8 }); const flick = t > 6.8 ? 1 - 0.35 * (Math.sin(t * 61) > 0.3 ? 1 : 0) : 1; spot(5, 24, 9, 0, -1, 1500 * smooth(ramp(t, 4.0, 4.7)) * (1 - 0.35 * ramp(t, 5.8, 6.8)) * (1 - smooth(ramp(t, 6.85, 7.55))) * flick, 0.27, t < 6 ? '#ffe2b8' : '#e9e4dc'); },
    cam(t) { const k = ramp(t, 4, 7.6); return cam([lerp(3.4, 2.4, k), lerp(4.2, 5, k), lerp(25, 20.5, k)], [0, lerp(5.0, 4.4, k), 0], { fov: 31, aperture: 0.16, focus: [0, 5, 0] }); },
    look: t => L({ key: null, rim: { at: [-7, 4, -5], color: '#8fb0ff', power: 0.5 * ramp(t, 4, 4.8) * (1 - ramp(t, 6.8, 7.5)), size: 0.1 }, dome: null, envPower: 0.08 * (1 - ramp(t, 6.8, 7.5)), saturation: lerp(1.05, 0.55, ramp(t, 5.8, 7)), box: [0, 4, 0, 10], fade: t >= 7.6 ? 0 : ramp(t, 4, 4.3) })
  });
  /* 3 ---------- the question, in the dark ---------- */
  shot(8, 10, { enter() { show('dust'); }, set(t) { F.P.dust.set({ t, amount: 0.5 }); }, cam: t => cam([0, 5, 20], [0, 5, 0], { fov: 31 }), look: t => L({ key: null, dome: null, rim: null, envPower: 0, bg: '#030409', fog: null, typeGlow: 1.2, bloom: 0.1 }) });

  /* 4 ---------- the drop: seven tiles land on the beat ---------- */
  const LAND = KEYS.map((_, i) => 10 + i * 0.25), order = [0, 3, 5, 2, 4, 6, 1];                      // which tile lands on which beat
  const landAt = i => LAND[order.indexOf(i)];
  const falling = (t, i) => { const h = landAt(i), d = t - h; if (d < 0) { const u = clamp(1 + d / 0.24); return { y: 11 * (1 - Math.pow(u, 1.8)), r: (1 - u) * (i % 2 ? 0.5 : -0.5), on: u * 0.5 }; } return { y: 0.16 * Math.exp(-d * 16) * Math.abs(Math.sin(d * 26)), r: 0.05 * Math.exp(-d * 14) * Math.cos(d * 40) * (i % 2 ? 1 : -1), on: 0.16 + 0.84 * Math.exp(-d * 6.5) }; };
  const drop = {
    enter() { show('room', 'board', 'fx'); },
    set(t) {
      const P = F.P, full = out(ramp(t, 12, 12.12), 2); P.room.set({ lamp: 0.25 + 0.75 * full, window: 1 });
      P.tiles.forEach((o, i) => { const f = falling(t, i), [x, z] = at(KEYS[i]); o.group.position.set(x, f.y, z); o.group.rotation.set(f.r, 0, f.r * 0.6); o.group.visible = t > landAt(i) - 0.25; const br = t > 12.6 ? 0.86 + 0.14 * Math.cos((t - 12.6) * Math.PI * 2) : 1; tile(i, { on: o.group.visible ? lerp(f.on, br, full) : 0 }, 10); P.puffs[i].set({ x, z, t: t - landAt(i), amount: 1 }); P.puffs[i].group.visible = t > landAt(i) && t < landAt(i) + 0.9; });
    }
  };
  const hits = LAND.map((h, i) => [h, i ? 0.8 : 1.6]), dropLook = t => L({ key: { at: [5, 8, 4], color: '#ffcf98', power: 0.95 + 0.5 * ramp(t, 12, 12.1), size: 0.3 }, exposure: 1.1 + 0.35 * bump(t, 12, 0.02, 0.25) + 0.12 * bump(t, 10, 0.01, 0.12), box: [0, 1, 0, 14] });
  shot(10, 10.5, Object.assign({}, drop, { look: dropLook, cam: t => cam([1.1, 0.95, 8.6 - 0.5 * (t - 10)], [0, 0.65, 0], { fov: 33, aperture: 0.12, focus: [0, 0.4, 1.2] }, shake(t, hits, 0.12)) }));
  shot(10.5, 11, Object.assign({}, drop, { look: dropLook, cam: t => cam([-7.2 + (t - 10.5) * 1.2, 1.7, 7.2], [0.2, 0.3, 1.2], { fov: 33, aperture: 0.13, focus: [-0.6, 0.3, 2.4] }, shake(t, hits, 0.12)) }));
  shot(11, 12, Object.assign({}, drop, { look: dropLook, cam(t) { const k = inout(ramp(t, 11, 12.1), 2); return cam([lerp(5, 0.4, k), lerp(17, 25, k), lerp(13, 5.5, k)], [0, 0, lerp(0.4, 0, k)], { fov: 34, aperture: 0.1, roll: lerp(-14, 0, k) }, shake(t, hits, 0.14)); } }));
  shot(12, 14, Object.assign({}, drop, {
    enter() { drop.enter(); show('letters'); F.P.letters.group.position.set(0, 0, -8.6); },
    set(t) { drop.set(t); F.P.letters.set({ rise: ramp(t, 12.0, 13.0), glow: 0.5 * bump(t, 12.0, 0.02, 0.5) }); },
    look: dropLook, cam(t) { const k = out(ramp(t, 12, 14), 2.2); return cam([lerp(-2.2, 1.6, k), lerp(1.3, 4.6, k), lerp(17, 27.5, k)], [0, lerp(1.4, 2.4, k), -2], { fov: 33, aperture: 0.13, focus: [0, 0.3, 1.5] }, shake(t, [[12, 1.6]], 0.13)); }
  }));

  /* 5 ---------- hit the light ---------- */
  const play = (steps) => t => { const s = F.P.tiles.map(() => ({ on: 0, press: 0 })); steps.forEach(([i, from, hit]) => { if (t < from) return; const up = out(ramp(t, from, from + 0.07), 2); if (t < hit) s[i].on = Math.max(s[i].on, up); else { const d = t - hit; s[i].on = Math.max(s[i].on, 1.25 * Math.exp(-d * 5)); s[i].press = Math.max(s[i].press, d < 0.3 ? 1 : 1 - ramp(d, 0.3, 0.45)); } }); s.forEach((q, i) => tile(i, q, 10)); };
  const footAt = (t, path) => { /* path: [time landed, tile, time it lifts again] */ let p = null; for (let i = 0; i < path.length; i++) { const [a, k, b] = path[i], prev = path[i - 1]; const [x, z] = at(KEYS[k]); if (t <= b) { if (t >= a) p = { x, z, lift: 0 }; else { const from = prev ? prev[2] : a - 0.55, u = ramp(t, from, a), [px, pz] = prev ? at(KEYS[prev[1]]) : [x + 0.8, z + 4.5]; p = { x: lerp(px, x, inout(u, 2)), z: lerp(pz, z, inout(u, 2)), lift: Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.8) }; } break; } } return p; };
  const doStep = (t, path, ry = Math.PI) => { const p = footAt(t, path), g = F.P.step.group; g.visible = !!p; if (!p) return; g.position.set(p.x, 0.12 + 0.34 - (p.lift ? 0 : 0.05), p.z + 0.5); g.rotation.y = ry; F.P.step.set({ lift: p.lift, roll: 0 }); };
  const pathA = [[14.0, 5, 14.55], [15.02, 0, 15.6]];
  const playA = play([[5, 13.0, 14.0], [0, 14.5, 15.0], [3, 15.0, 15.5], [4, 15.5, 16.4]]);
  const gameSet = t => { F.P.room.set({ lamp: 1, window: 1 }); playA(t); doStep(t, pathA); F.P.puffs[5].set({ x: at('0,1')[0], z: at('0,1')[1], t: t - 14, amount: 0.4 }); };
  shot(14, 15, { enter() { show('room', 'board', 'step', 'fx'); }, set: gameSet, look: t => L({ exposure: 1.1 + 0.2 * bump(t, 14, 0.01, 0.2) }), cam: t => cam([lerp(6.4, 5.6, t - 14), 1.5, lerp(9.8, 9.0, t - 14)], [1.3, 1.15, 2.4], { fov: 35, aperture: 0.13, focus: [1.6, 0.5, 3.2] }, shake(t, [[14, 0.9]], 0.08)) });
  shot(15, 16, { enter() { show('room', 'board', 'step', 'fx'); }, set: gameSet, look: t => L({ exposure: 1.1 + 0.2 * bump(t, 15, 0.01, 0.2) }), cam: t => cam([lerp(-1.2, 0.6, t - 15), 21, 8.5], [0, 0, 0.3], { fov: 33, aperture: 0.1, roll: lerp(5, 0, t - 15) }, shake(t, [[15, 0.7]], 0.08)) });

  /* 6 ---------- the tile comes apart, one layer per beat ---------- */
  /* where the name tags point: the edge of each layer nearest its tag */
  const labels = t => { const c = F.shotAt(t).cam(t), k = F.lc || (F.lc = new T.PerspectiveCamera()); k.fov = c.fov; k.aspect = F.W / F.H; k.position.set(...c.at); k.lookAt(...c.look); k.updateProjectionMatrix(); k.updateMatrixWorld(); const O = F.P.hero.layerObjs; F.labelCues = { layer: [0, 2, 4, 5] }; F.labelPoints = Array.from({ length: 7 }, (_, i) => { const side = i === 0 || i === 4 ? -1 : 1, y = O ? O[i].getWorldPosition(wp).y + 0.18 : F.P.hero.group.position.y + 7 - i * 1.15, r = i === 4 ? 0.75 : 1.3; wp.set(side * r, y, 0.55).project(k); return { x: wp.x / 2 + 0.5, y: 0.5 - wp.y / 2 }; }); };
  const POP = [16, 16.25, 16.5, 16.75, 17, 17.25, 17.5];
  shot(16, 18, {
    enter() { show('hero', 'dust'); },
    set(t) {
      const P = F.P, back = IN(ramp(t, 17.75, 17.97), 2.4), l = POP.map(p => spring(t - p + 0.02, 2.6, 9) * (1 - back)); P.hero.set({ on: 0.75 + 0.35 * bump(t, 16, 0.01, 0.3) + 0.5 * back, press: 0, layers: l }); P.dust.set({ t, amount: 0.3 });
      P.hero.group.rotation.set(0, lerp(-0.35, 0.75, (t - 16) / 2) + back * 1.2, 0); P.hero.group.position.y = lerp(3.4, 0, l.reduce((a, b) => a + b, 0) / 7); glowAt(7, P.hero.group, 1, 4, YEL, 4);
      labels(t);
    },
    look: t => L({ env: 'studio', envPower: 0.8, bg: '#05070e', fog: null, key: { at: [6, 7, 7], color: '#fff0dc', power: 2.4, size: 0.35 }, rim: { at: [-7, 3, -6], color: '#a9c1ff', power: 3, size: 0.2 }, dome: { color: '#8a97c0', power: 0.4 }, box: [0, 3.5, 0, 6], bloom: 0.07 }),
    cam(t) { const k = (t - 16) / 2, d = lerp(17.5, 19.6, out(ramp(t, 16, 17.5), 2)), y = 3.75; return cam([lerp(2.4, -1.8, k), y + d * 0.4, d * 0.92], [0, y, 0], { fov: 29, aperture: 0.05, focus: [0, y, 0.9] }, shake(t, POP.map(p => [p, 0.4]).concat([[17.97, 1.5]]), 0.05)); }
  });

  /* 7 ---------- the press reaches the band ---------- */
  /* she sits, the sleeve is on her knee, her foot is on a tile */
  const seat = () => { const P = F.P, [x, z] = [-0.55, 0]; P.leg.group.position.set(x, 0.12 + 0.34, z); P.leg.group.rotation.y = 0; P.room.chair && (P.room.chair.visible = true); };
  const levels = [[0, 3], [19, 5], [20, 8], [21, 4]], levelAt = t => { let a = 3; levels.forEach(([h, v]) => { if (t >= h) a = lerp(a, v, spring(t - h, 2.2, 9)); }); return a; };
  const linkSet = t => {
    const P = F.P, pressAt = [18, 19.5, 20.5], land = pressAt.reduce((m, p) => Math.max(m, t >= p ? Math.exp(-(t - p) * 5) : 0), 0), lift = pressAt.reduce((m, p) => Math.max(m, Math.sin(Math.PI * ramp(t, p - 0.36, p)) * (t < p ? 1 : 0)), 0), ext = 0.85 * smooth(ramp(t, 21.05, 21.75));
    const pull = 1.0 * bump(t, 19, 0.02, 0.35) + 1.0 * bump(t, 20, 0.02, 0.35) - 0.9 * bump(t, 21, 0.02, 0.5), flash = Math.max(bump(t, 19, 0.03, 0.4), bump(t, 20, 0.03, 0.4), bump(t, 21, 0.03, 0.6));
    P.leg.set({ angle: Math.max(lift * 0.13, ext), level: levelAt(t), pull, flash, flashColor: t > 20.8 ? BONE : YEL, spin: levelAt(t) * 1.25 }); P.room.set({ lamp: 1, window: 1 });
    tile(0, { on: Math.max(land * 1.2, t < 18 ? 1 : 0, ramp(t, 19.2, 19.28) * (t < 19.5 ? 1 : 0), ramp(t, 20.2, 20.28) * (t < 20.5 ? 1 : 0)), press: land > 0.25 ? 1 : 0 }, 11);
    P.leg.group.updateWorldMatrix(true, true); const b = P.leg.anchor.getWorldPosition(V()), a = V(0.9, 0.7, 0.7), curve = new T.CatmullRomCurve3([a, V(2.6, 0.9, 2.4), V(2.0, 3.0, 2.7), b]);
    const p = t < 19.3 ? 18.1 : t < 20.4 ? 19.5 : 20.55, e = t < 19.3 ? 19 : t < 20.4 ? 20 : 21; bead(curve, ramp(t, p, e) * (t < e ? 1 : 0) + (t >= e ? 1 + (t - e) : 0), t > 20.5 ? BONE : YEL);
  };
  const linkEnter = () => { show('room', 'leg', 'board'); F.P.tiles.forEach((t, i) => (t.group.visible = i === 0)); F.P.tiles[0].group.position.set(0.35, 0, 0); seat(); };
  shot(18, 19, { enter: linkEnter, set: linkSet, look: t => L({ exposure: 1.15, box: [0, 3, 0, 9] }), cam: t => { const k = inout(t - 18, 2); return cam([lerp(7.5, 6.2, k), lerp(3.0, 4.4, k), lerp(17, 14.5, k)], [lerp(0.6, 0.1, k), lerp(2.4, 3.6, k), 0], { fov: 34, aperture: 0.14, focus: [0.4, lerp(1, 4.4, k), 1] }, shake(t, [[18, 0.7]], 0.06)); } });
  const near = () => { const P = F.P; P.leg.group.updateWorldMatrix(true, true); return P.leg.anchor.getWorldPosition(wp).toArray(); };
  shot(19, 20.5, { enter: linkEnter, set: linkSet, look: t => L({ exposure: 1.25 + 0.2 * Math.max(bump(t, 19, 0.01, 0.2), bump(t, 20, 0.01, 0.2)), box: [0, 3.5, 0, 6], key: { at: [5, 7, 8], color: '#ffd9ae', power: 2.2, size: 0.3 } }), cam: t => { const a = near(), k = (t - 19) / 1.5; return cam([a[0] + lerp(2.4, 1.3, k), a[1] + lerp(1.0, 0.4, k), a[2] + lerp(6.4, 5.4, k)], [a[0] + 0.1, a[1] - 0.3, a[2]], { fov: 27, aperture: 0.09, focus: a, near: 0.1 }, shake(t, [[19, 1], [20, 1.3]], 0.05)); } });
  shot(20.5, 22, { enter: linkEnter, set: linkSet, look: t => L({ exposure: 1.15, box: [1, 3, 0, 10] }), cam: t => { const k = inout((t - 20.5) / 1.5, 2); return cam([lerp(3.4, 5.4, k), lerp(5.6, 5.0, k), lerp(16.5, 18, k)], [lerp(0.4, 1.7, k), lerp(3.4, 3.7, k), 0], { fov: 34, aperture: 0.13, focus: [0.3, 4.2, 1] }); } });

  /* 8 ---------- floor, wall, table, knee, elbow ---------- */
  shot(22, 22.5, { enter() { show('room', 'board', 'step'); }, set(t) { F.P.room.set({ lamp: 1, window: 1 }); play([[2, 21, 22.06]])(t); doStep(t, [[22.06, 2, 23]]); }, look: () => L({ exposure: 1.15 }), cam: t => cam([-5.4 + (t - 22) * 0.8, 0.9, 9.6], [-1.6, 1.3, 2.6], { fov: 33, aperture: 0.13, focus: [-1.5, 0.5, 3.4] }, shake(t, [[22.06, 1]], 0.09)) });
  shot(22.5, 23, { enter() { show('room', 'board'); const P = F.P; ['rug', 'chair', 'lamp'].forEach(k => P.room[k] && (P.room[k].visible = false)); P.board.rotation.x = Math.PI / 2; P.board.position.set(0, 9.5, -16.95); }, set(t) { F.P.room.set({ lamp: 0.4, window: 1 }); play([[0, 21, 22.56], [1, 22.56, 22.75], [3, 22.75, 23.5]])(t); }, look: () => L({ exposure: 1.2, box: [0, 9, -16, 9], key: { at: [-7, 5, 4], color: '#ffcf98', power: 2, size: 0.3 } }), cam: t => cam([8.4 - (t - 22.5) * 1.6, 7.6, -5.5], [0.3, 9.4, -16.8], { fov: 38, aperture: 0.14, focus: [0.8, 9.4, -16.6] }) });
  shot(23, 23.5, { enter() { show('room', 'board'); const P = F.P; P.room.table && (P.room.table.visible = true); P.board.position.set(0, 7.2, 0); P.board.scale.setScalar(0.62); }, set(t) { F.P.room.set({ lamp: 1, window: 1 }); play([[5, 22, 23.06], [0, 23.06, 23.25], [6, 23.25, 24]])(t); }, look: () => L({ exposure: 1.15, box: [0, 7.5, 0, 8] }), cam: t => cam([-4.4 + (t - 23) * 1.4, 10.2, 10.6], [0, 7.4, 0], { fov: 33, aperture: 0.14, focus: [0, 7.5, 1.4] }) });
  shot(23.5, 24, { enter: linkEnter, set(t) { const P = F.P; P.room.set({ lamp: 1, window: 1 }); P.leg.set({ angle: 0.15 + 0.5 * out(ramp(t, 23.5, 24), 1.6), level: 6, pull: 0.3 * bump(t, 23.5, 0.01, 0.4), flash: bump(t, 23.55, 0.03, 0.4), flashColor: YEL, spin: t * 3 }); tile(0, { on: 0 }); }, look: () => L({ exposure: 1.2, box: [1, 3.5, 0, 8] }), cam: t => { return cam([4.4 - (t - 23.5) * 1.4, 6.6, 9.4], [0.3, 4.3, 0.4], { fov: 34, aperture: 0.12, focus: [0, 4.6, 0.9] }); } });
  shot(24, 24.5, { enter() { show('room', 'arm'); F.P.arm.group.position.set(0, 5, 0); }, set(t) { const P = F.P; P.room.set({ lamp: 1, window: 1 }); P.arm.set({ angle: 0.2 + 0.6 * out(ramp(t, 24, 24.5), 1.6), level: 6, pull: 0, flash: bump(t, 24.05, 0.03, 0.4), spin: t * 3 }); }, look: () => L({ exposure: 1.2, box: [0, 5.5, 0, 7] }), cam: t => cam([4.0 - (t - 24) * 1.2, 7.2, 10], [0, 5.4, 0], { fov: 34, aperture: 0.12, focus: [0, 5.2, 0.8] }) });

  /* 9 ---------- the name ---------- */
  shot(24.5, 28, {
    enter() { show('room', 'board', 'leg', 'fx'); F.P.leg.group.position.set(-6.2, 0.12, -7.2); F.P.leg.group.rotation.y = -0.75; },
    set(t) { const P = F.P, d = t - 24.5, wave = i => { const [x, z] = at(KEYS[i]); return Math.hypot(x, z) * 0.05; }, off = smooth(ramp(t, 26.6, 27.5)); P.room.set({ lamp: 1 - 0.9 * off, window: 1 - off }); P.leg.set({ angle: 0.12 + 0.1 * Math.sin(d), level: 5, pull: 0, flash: 0.2 * bump(t, 24.6, 0.03, 0.8), spin: 0 }); allTiles(i => ({ on: (i ? 1 : 1) * out(ramp(d, wave(i), wave(i) + 0.08), 2) * (0.9 + 0.1 * Math.cos((d - wave(i)) * Math.PI)) * (i ? 1 - smooth(ramp(t, 25.6 + i * 0.12, 26.1 + i * 0.12)) : 1 - smooth(ramp(t, 26.6, 27.2))) + (i ? 0 : 0.5 * bump(t, 26.5, 0.02, 0.3)), press: i ? 0 : bump(t, 26.5, 0.04, 0.4) })); },
    look: t => L({ exposure: 1.1 + 0.45 * bump(t, 24.5, 0.01, 0.3), fade: 1 - smooth(ramp(t, 27.1, 27.85)), box: [0, 2, -2, 15] }),
    cam: t => { const k = out(ramp(t, 24.5, 28), 1.8); return cam([lerp(1.2, -0.6, k), lerp(3.4, 7.8, k), lerp(17, 25, k)], [0, lerp(0.6, 3.6, k), lerp(0, -2, k)], { fov: 33, aperture: 0.13, focus: [0, 0.4, 1] }, shake(t, [[24.5, 1.6]], 0.14)); }
  });
}
