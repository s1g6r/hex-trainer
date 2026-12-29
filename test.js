const assert = require('assert'), C = require('./core.js');
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const play = (game, level, player, S = C.defaults()) => {
  let done, ev = [];
  const g = new C.TileGame({ game, level, layout: S.layout, window: S.window, resist: S.resist, rng: seeded(11 + level), emit: (t, d) => { ev.push([t, d]); if (t === 'done') done = d; } });
  let last = 0;
  for (let i = 0; i < 60000 && !done; i++) { while (last < ev.length) { player(g, ...ev[last]); last++; } g.tick(16); }
  assert(done, game + ' ' + level + ' never ended');
  return { done, ev, g };
};
const after = (g, ms, id) => { const t = g.tick.bind(g); let left = ms; const orig = g.tick; g.tick = dt => { left -= dt; if (left <= 0) { g.tick = orig; g.press(id); } t(dt); }; };

for (let l = 1; l <= 5; l++) {
  let r = play('catch', l, (g, t, d) => { if (t === 'light') after(g, 400, d.id); }).done;
  assert.equal(r.hits, r.total); assert(r.pass); assert(r.avg >= 380 && r.avg <= 430, 'avg ' + r.avg); assert(r.windowTo < r.windowFrom);
  r = play('catch', l, () => {}).done;
  assert.equal(r.hits, 0); assert(!r.pass); assert(r.windowTo > r.windowFrom && r.windowTo <= 4000);
  let q = [];
  r = play('repeat', l, (g, t, d) => { if (t === 'watch') q = []; if (t === 'light') q.push(d.id); if (t === 'go') q.slice().forEach(id => g.press(id)); }).done;
  assert(r.pass, 'repeat ' + l); assert.equal(r.hits, r.total);
  r = play('repeat', l, (g, t) => { if (t === 'go') g.press('nope'); }).done;
  assert(!r.pass);
  r = play('choose', l, (g, t, d) => { if (t === 'light' && !d.stop) after(g, 300, d.id); }).done;
  assert.equal(r.hits, r.total, 'choose perfect');
  r = play('choose', l, (g, t, d) => { if (t === 'light') after(g, 300, d.id); }).done;
  assert(r.hits < r.total, 'pressing X tiles must cost points');
}
// never the same tile twice in a row
{ const { ev } = play('catch', 3, () => {}); const ids = ev.filter(e => e[0] === 'light').map(e => e[1].id); ids.forEach((x, i) => assert(i === 0 || x !== ids[i - 1])); }

const lift = (level, ctl, resist = 3) => {
  let done; const ch = [];
  const g = new C.LiftGame({ level, resist, rng: seeded(5), emit: (t, d) => { if (t === 'done') done = d; if (t === 'resist') ch.push(d); } });
  let ms = 0; for (; ms < 400000 && !done; ms += 16) { ctl(g); g.simulate(16); g.tick(16); }
  assert(done, 'lift ended'); return { done, ch, sec: ms / 1000 };
};
for (let l = 1; l <= 5; l++) for (const r0 of [1, 3, 10]) {
  const good = lift(l, g => g.holding = g.phase === 'up' && g.p < g.center - 0.01, r0);
  assert(good.done.pass, 'lift level ' + l + ' at ' + r0 + ' is winnable'); if (r0 < 9) assert(good.done.resistTo > r0);
  if (r0 === 3) console.log('lift level', l, 'takes', good.sec.toFixed(0) + 's', 'resist', r0, '->', good.done.resistTo, 'steady', good.done.steady);
}
{ const none = lift(1, () => {}, 3); assert(!none.done.pass); assert(none.done.resistTo < 3); assert(none.done.resistTo >= 1); }

// tiles steer the band
{ const P = (...a) => a.map(([ms, force = null]) => ({ ms, force }));
  assert.equal(C.bandStep(P([600], [600], [600], [500])), 0, 'needs enough presses');
  assert.equal(C.bandStep(P([600], [600], [600], [520], [540])), 1);
  assert.equal(C.bandStep(P([600], [600], [600], [650], [650])), 0);
  assert.equal(C.bandStep(P([600], [600], [600], [900], [900])), -1);
  assert.equal(C.bandStep(P([600, 20], [600, 20], [600, 20], [560, 10], [560, 10])), -1, 'quick but weak eases off');
  assert.equal(C.bandStep(P([600, 20], [600, 20], [600, 20], [560, 21], [560, 21])), 1);
  for (let l = 1; l <= 5; l++) {
    let n = 0; let r = play('power', l, (g, t, d) => { if (t === 'light') after(g, 600, d.id); }).done; assert(r.pass && r.resistTo > 3, 'steady player goes up');
    n = 0; r = play('power', l, (g, t, d) => { if (t === 'light') after(g, 500 + 120 * n++, d.id); }).done; assert(r.resistTo <= 3, 'tiring player eases off ' + r.resistTo);
    r = play('power', l, () => {}).done; assert.equal(r.resistTo, 1);
  } }

// levels and unlocks
const S = C.defaults();
assert(!C.isOpen(S, 'repeat'));
let news = C.applyResult(S, { game: 'catch', level: 1, pass: true, hits: 10, total: 10, windowTo: 1800 });
assert.deepEqual(news, ['Catch level 2 is open', 'New game: Repeat']); assert.equal(S.window, 1800);
news = C.applyResult(S, { game: 'catch', level: 1, pass: true, hits: 10, total: 10, windowTo: 1700 }); assert.deepEqual(news, []);
news = C.applyResult(S, { game: 'lift', level: 1, pass: true, hits: 4, total: 4, resistTo: 5 }); assert(news.includes('New tile light: Snow')); assert.equal(S.resist, 5);
{ const a=C.defaults(); C.applyFeel(a,{game:'catch',windowTo:2400},'hard'); assert(a.window>2400); C.applyFeel(a,{game:'lift',resistTo:3},'easy'); assert.equal(a.resist,4); C.applyFeel(a,{game:'power',windowTo:1,resistTo:4},'hard'); assert.equal(a.resist,3); }
// bad saves
for (const bad of [null, 5, 'x', {}, { done: { catch: 99, lift: -4 }, layout: ['0,0', '0,0', '9,9'], window: -1, history: [null, { game: 'zzz' }], light: 'rose' }]) { const c = C.clean(bad); assert.equal(c.layout.length, 7); assert(c.done.catch <= 5 && c.done.lift === 0); assert.equal(c.history.length, 0); }
assert.deepEqual(C.clean(JSON.parse(JSON.stringify(S))), S);
assert(C.sampleHistory().length > 15); assert.equal(C.degrees('knee', 0), 90); assert.equal(C.degrees('elbow', 1), 50);
console.log('all rules pass');
