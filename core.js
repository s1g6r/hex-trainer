/* Game rules, difficulty and levels. No screen code in here, so it can be tested on its own. */
(function (root) {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  const GAMES = {
    catch: {
      name: 'Catch', trains: 'Balance and quick reactions', kind: 'tiles',
      how: 'One tile lights up. Press it before the light goes out.',
      levels: [{ tiles: 3, count: 10 }, { tiles: 4, count: 12 }, { tiles: 5, count: 14 }, { tiles: 7, count: 16 }, { tiles: 99, count: 18 }]
    },
    lift: {
      name: 'Lift', trains: 'Strength and control', kind: 'sleeve',
      how: 'Raise slowly until you reach the yellow band. Stay inside it, then come back down.',
      levels: [{ reps: 4, width: 0.30, hold: 1.0 }, { reps: 5, width: 0.26, hold: 1.2 }, { reps: 6, width: 0.23, hold: 1.5 }, { reps: 7, width: 0.20, hold: 1.8 }, { reps: 8, width: 0.17, hold: 2.0 }]
    },
    power: {
      name: 'Power', trains: 'Strength and speed together', kind: 'both',
      how: 'Wear the sleeve and press each lit tile. Quick presses tighten the band, slower ones ease it off.',
      levels: [{ tiles: 3, count: 12 }, { tiles: 4, count: 14 }, { tiles: 5, count: 16 }, { tiles: 7, count: 18 }, { tiles: 99, count: 20 }]
    },
    repeat: {
      name: 'Repeat', trains: 'Memory while you move', kind: 'tiles', after: 'catch',
      how: 'Watch the tiles light up, then press them in the same order.',
      levels: [{ tiles: 4, len: 3 }, { tiles: 5, len: 4 }, { tiles: 5, len: 5 }, { tiles: 7, len: 6 }, { tiles: 99, len: 7 }]
    },
    choose: {
      name: 'Choose', trains: 'Thinking before you step', kind: 'tiles', after: 'repeat',
      how: 'Press the lit tiles, but leave any tile marked with an X.',
      levels: [{ tiles: 4, count: 12, stop: 0.25 }, { tiles: 5, count: 14, stop: 0.3 }, { tiles: 5, count: 16, stop: 0.35 }, { tiles: 7, count: 18, stop: 0.35 }, { tiles: 99, count: 20, stop: 0.4 }]
    }
  };
  const ORDER = ['catch', 'lift', 'power', 'repeat', 'choose'];

  const LIGHTS = [
    { id: 'sun', name: 'Sun', hex: '#ffd21f', need: 0 },
    { id: 'snow', name: 'Snow', hex: '#ffffff', need: 2 },
    { id: 'mint', name: 'Mint', hex: '#7dffcf', need: 5 },
    { id: 'rose', name: 'Rose', hex: '#ffa6e4', need: 9 }
  ];

  const BANDS = ['Extra light', 'Light', 'Medium', 'Heavy', 'Extra heavy'];
  const bandFor = r => BANDS[clamp(Math.ceil(r / 2) - 1, 0, 4)];

  const JOINTS = {
    knee: { name: 'Knee', from: 90, to: 178, verb: 'straighten your leg' },
    elbow: { name: 'Elbow', from: 170, to: 50, verb: 'bend your arm' }
  };
  const degrees = (joint, p) => Math.round(JOINTS[joint].from + (JOINTS[joint].to - JOINTS[joint].from) * p);

  /* Board cells use hex-grid coordinates "q,r". */
  const CELLS = [];
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2) CELLS.push(q + ',' + r);
  const FLOWER = ['0,0', '1,0', '0,1', '-1,1', '-1,0', '0,-1', '1,-1'];

  const defaults = () => ({
    v: 1, done: { catch: 0, lift: 0, power: 0, repeat: 0, choose: 0 }, window: 2400, resist: 3,
    layout: FLOWER.slice(), place: 'floor', size: 'large', joint: 'knee', side: 'right',
    band: 'motor', light: 'sun', sound: true, demo: false, history: []
  });

  const passed = S => ORDER.reduce((n, g) => n + S.done[g], 0);
  const isOpen = (S, g) => S.demo || !GAMES[g].after || S.done[GAMES[g].after] >= 1;
  const topLevel = (S, g) => S.demo ? 5 : Math.min(5, S.done[g] + 1);
  const lightOpen = (S, l) => S.demo || passed(S) >= l.need;

  /* Difficulty: a little faster after a hit, a bigger step slower after a miss. */
  const W_MIN = 700, W_MAX = 4000;
  const nextWindow = (w, hit) => clamp(w * (hit ? 0.96 : 1.16), W_MIN, W_MAX);

  /* Live link between tiles and sleeve. Compares the last two presses with this person's own
     normal, so it follows them and not an average. Force is used only when a tile reports it. */
  const BASE = 3;
  function bandStep(presses) {
    if (presses.length < BASE + 2) return 0;
    const base = presses.slice(0, BASE), last = presses.slice(-2);
    const mean = (a, k) => a.reduce((n, x) => n + x[k], 0) / a.length;
    const speed = mean(last, 'ms') / mean(base, 'ms');
    const forced = base.concat(last).every(x => x.force > 0);
    const push = forced ? mean(last, 'force') / mean(base, 'force') : 1;
    if (speed > 1.25 || push < 0.75) return -1;
    if (speed <= 1.02 && push >= 0.9) return 1;
    return 0;
  }

  function pick(list, n, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, Math.min(n, a.length));
  }

  class TileGame {
    constructor({ game, level, layout, window, resist = null, motor = true, rng = Math.random, emit = () => {} }) {
      this.resist = this.startResist = resist; this.motor = motor; this.presses = []; this.sinceStep = 0;
      this.game = game; this.level = level; this.cfg = GAMES[game].levels[level - 1];
      this.rng = rng; this.emit = emit;
      this.tiles = pick(layout, this.cfg.tiles, rng);
      this.window = this.startWindow = game === 'power' ? Math.min(W_MAX, window * 1.3) : window;
      this.hits = 0; this.shown = 0; this.times = []; this.strays = 0; this.over = false;
      this.last = null; this.lit = null; this.t = 0; this.wait = 500; this.phase = 'gap';
      if (game === 'repeat') {
        this.total = this.cfg.len; this.seq = []; this.mistakes = 0;
        for (let i = 0; i < this.cfg.len; i++) this.seq.push(this.other());
        this.len = Math.min(2, this.cfg.len); this.total = this.cfg.len - this.len + 1;
        this.watch();
      } else {
        this.total = this.cfg.count;
        if (game === 'choose') {
          const stops = Math.max(1, Math.round(this.total * this.cfg.stop));
          this.plan = pick(Array.from({ length: this.total }, (_, i) => i < stops), this.total, rng);
        }
      }
    }
    other() {
      let id; const many = this.tiles.length > 1;
      do id = this.tiles[Math.floor(this.rng() * this.tiles.length)]; while (many && id === this.last);
      return (this.last = id);
    }
    watch() { this.phase = 'watch'; this.i = 0; this.t = 0; this.wait = 800; this.on = false; this.emit('watch', { len: this.len }); }
    tick(dt) {
      if (this.over) return;
      this.t += dt;
      if (this.game === 'repeat') return this.tickRepeat();
      if (this.phase === 'gap' && this.t >= this.wait) {
        if (this.shown >= this.total) return this.finish();
        this.stop = !!(this.plan && this.plan[this.shown]);
        this.lit = this.other(); this.shown++; this.phase = 'lit'; this.t = 0;
        this.emit('light', { id: this.lit, stop: this.stop });
      } else if (this.phase === 'lit' && this.t >= this.window) {
        const id = this.lit;
        this.gap();
        if (this.stop) { this.hits++; this.emit('left', { id }); }
        else { this.window = nextWindow(this.window, false); this.emit('miss', { id }); if (this.game === 'power') this.band(-1, 'Missed one'); }
      }
    }
    gap() { this.lit = null; this.phase = 'gap'; this.t = 0; this.wait = 450; }
    tickRepeat() {
      if (this.phase !== 'watch' || this.t < this.wait) return;
      this.t = 0;
      if (this.on) { this.emit('dark', { id: this.seq[this.i] }); this.on = false; this.i++; this.wait = 260; }
      else if (this.i < this.len) { this.emit('light', { id: this.seq[this.i], show: true }); this.on = true; this.wait = 700; }
      else { this.phase = 'go'; this.i = 0; this.emit('go', { len: this.len }); }
    }
    band(d, why) {
      const to = clamp(this.resist + d, 1, 10);
      this.sinceStep = 0;
      if (to === this.resist) return;
      this.resist = to; this.emit('resist', { level: to, up: d > 0, why });
    }
    feel(ms, force) {
      this.presses.push({ ms, force }); this.sinceStep++;
      if (this.sinceStep < 2) return;
      const d = bandStep(this.presses);
      if (d) this.band(d, d > 0 ? 'Quick presses' : 'Slowing down');
    }
    press(id, force = null) {
      if (this.over) return;
      if (this.game === 'repeat') return this.pressRepeat(id);
      if (this.phase !== 'lit') return;
      if (id !== this.lit) { this.strays++; this.emit('stray', { id }); return; }
      const ms = Math.round(this.t);
      this.gap();
      if (this.stop) { this.window = nextWindow(this.window, false); this.emit('wrong', { id }); }
      else { this.hits++; this.times.push(ms); this.window = nextWindow(this.window, true); this.emit('hit', { id, ms, force }); if (this.game === 'power') this.feel(ms, force); }
    }
    pressRepeat(id) {
      if (this.phase !== 'go') return;
      if (id !== this.seq[this.i]) {
        this.mistakes++; this.emit('wrong', { id });
        if (this.mistakes >= 3) return this.finish();
        return this.watch();
      }
      this.i++; this.emit('hit', { id, ms: null });
      if (this.i < this.len) return;
      this.hits++;
      if (this.len >= this.cfg.len) return this.finish();
      this.len++; this.watch();
    }
    finish() {
      this.over = true;
      const avg = this.times.length ? Math.round(this.times.reduce((a, b) => a + b, 0) / this.times.length) : null;
      this.emit('done', {
        game: this.game, level: this.level, hits: this.hits, total: this.total,
        avg, best: this.times.length ? Math.min(...this.times) : null, strays: this.strays,
        windowFrom: Math.round(this.startWindow), windowTo: Math.round(this.window),
        ...(this.game === 'power' ? { resistFrom: this.startResist, resistTo: this.resist } : {}),
        pass: this.game === 'repeat' ? this.hits >= this.total : this.hits / this.total >= 0.8
      });
    }
  }

  /* p is how far the limb has moved: 0 is resting, 1 is fully raised. */
  class LiftGame {
    constructor({ level, resist, motor = true, rng = Math.random, emit = () => {} }) {
      this.game = 'lift'; this.level = level; this.cfg = GAMES.lift.levels[level - 1];
      this.resist = this.startResist = resist; this.motor = motor; this.rng = rng; this.emit = emit;
      this.p = 0; this.v = 0; this.holding = false; this.total = this.cfg.reps;
      this.hits = 0; this.rep = 0; this.clean = 0; this.steady = 0; this.inside = 0; this.over = false;
      this.next();
    }
    next() {
      this.rep++; this.phase = 'up'; this.t = 0; this.held = 0; this.reached = false;
      this.center = 0.55 + this.rng() * 0.27;
      this.emit('rep', { rep: this.rep, center: this.center, width: this.cfg.width });
    }
    inZone() { return Math.abs(this.p - this.center) <= this.cfg.width / 2; }
    change(d, why) {
      const r = clamp(this.resist + d, 1, 10);
      if (r === this.resist) return;
      this.resist = r; this.emit('resist', { level: r, up: d > 0, why });
    }
    /* On-screen stand-in for a real limb. A heavier band makes it slower to raise. */
    simulate(dt) {
      const s = dt / 1000, up = 0.62 / (1 + 0.09 * (this.resist - 1));
      this.v += ((this.holding ? up : -0.42) - this.v) * Math.min(1, s * 7);
      this.move(this.p + this.v * s);
      if (this.p === 0 || this.p === 1) this.v = 0;
    }
    /* The real sleeve would call this with its own angle reading. */
    move(p) { this.p = clamp(p, 0, 1); }
    tick(dt) {
      if (this.over) return;
      this.t += dt;
      if (this.phase === 'down') { if (this.p < 0.08) this.hitsOrEnd(); return; }
      const inz = this.inZone();
      if (inz) { this.reached = true; this.held += dt / 1000; this.inside += dt; }
      else this.held = Math.max(0, this.held - dt / 2000);
      if (this.reached) this.steady += dt;
      if (this.held >= this.cfg.hold) {
        this.hits++; this.phase = 'down'; this.clean++;
        this.emit('repdone', { rep: this.rep });
        if (this.clean >= 2) { this.clean = 0; this.change(1, 'Two good lifts in a row'); }
      } else if (this.t > 15000) {
        this.phase = 'down'; this.clean = 0;
        this.emit('repmiss', { rep: this.rep });
        this.change(-1, 'That one took a while');
      }
    }
    hitsOrEnd() { if (this.rep >= this.total) this.finish(); else this.next(); }
    finish() {
      this.over = true;
      this.emit('done', {
        game: 'lift', level: this.level, hits: this.hits, total: this.total,
        steady: this.steady ? Math.round(100 * this.inside / this.steady) : null,
        resistFrom: this.startResist, resistTo: this.resist, pass: this.hits / this.total >= 0.8
      });
    }
  }

  /* How the round felt beats what the numbers say. */
  function applyFeel(S, r, feel) {
    if (feel === 'right') return;
    const hard = feel === 'hard';
    if (r.windowTo && (r.game === 'catch' || r.game === 'choose')) S.window = clamp(S.window * (hard ? 1.15 : 0.92), W_MIN, W_MAX);
    if (r.resistTo) S.resist = clamp(S.resist + (hard ? -1 : 1), 1, 10);
  }

  /* Saves a finished round and says what it opened. */
  function applyResult(S, r, when = Date.now()) {
    const before = { games: ORDER.filter(g => isOpen(S, g)), lights: LIGHTS.filter(l => lightOpen(S, l)) };
    const news = [];
    if (r.pass && r.level > S.done[r.game]) {
      S.done[r.game] = r.level;
      if (r.level < 5) news.push(GAMES[r.game].name + ' level ' + (r.level + 1) + ' is open');
      else news.push('You finished every level of ' + GAMES[r.game].name);
    }
    ORDER.filter(g => isOpen(S, g) && !before.games.includes(g)).forEach(g => news.push('New game: ' + GAMES[g].name));
    LIGHTS.filter(l => lightOpen(S, l) && !before.lights.includes(l)).forEach(l => news.push('New tile light: ' + l.name));
    if (r.windowTo && (r.game === 'catch' || r.game === 'choose')) S.window = r.windowTo;
    if (r.resistTo) S.resist = r.resistTo;
    S.history.push(Object.assign({ at: when }, r));
    if (S.history.length > 300) S.history = S.history.slice(-300);
    return news;
  }

  /* Four weeks of invented rounds for showing the progress page before anyone has used it. */
  function sampleHistory(now = Date.now()) {
    let s = 7; const rng = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const out = [];
    for (let d = 27; d >= 0; d--) {
      if (rng() < 0.42) continue;
      const k = (27 - d) / 27, at = now - d * 864e5;
      const avg = Math.round(1480 - 430 * k + (rng() - 0.5) * 190);
      out.push({ at, game: 'catch', level: 1 + Math.floor(k * 3.2), hits: 9, total: 10, avg, pass: true, sample: true });
      out.push({ at: at + 2e5, game: 'lift', level: 1 + Math.floor(k * 2.5), hits: 5, total: 5, resistFrom: 2, resistTo: clamp(Math.round(2 + 4 * k + (rng() - 0.5) * 1.3), 1, 10), pass: true, sample: true });
    }
    return out;
  }

  /* Keeps saved progress usable if it was edited, cut short or saved by an older version. */
  function clean(raw) {
    const S = defaults();
    if (!raw || typeof raw !== 'object') return S;
    ORDER.forEach(g => { const n = raw.done && Number(raw.done[g]); if (n >= 0) S.done[g] = clamp(Math.floor(n), 0, 5); });
    if (raw.window > 0) S.window = clamp(+raw.window, W_MIN, W_MAX);
    if (raw.resist > 0) S.resist = clamp(Math.round(raw.resist), 1, 10);
    if (Array.isArray(raw.layout)) { const l = raw.layout.filter((c, i, a) => CELLS.includes(c) && a.indexOf(c) === i); if (l.length >= 3 && l.length <= 12) S.layout = l; }
    const one = (k, ok) => { if (ok.includes(raw[k])) S[k] = raw[k]; };
    one('place', ['floor', 'table', 'wall']); one('size', ['large', 'small']); one('joint', ['knee', 'elbow']);
    one('side', ['left', 'right']); one('band', ['motor', 'plain']); one('sound', [true, false]); one('demo', [true, false]);
    one('light', LIGHTS.map(l => l.id));
    if (!lightOpen(S, LIGHTS.find(l => l.id === S.light))) S.light = 'sun';
    if (Array.isArray(raw.history)) S.history = raw.history.filter(h => h && GAMES[h.game] && h.at > 0 && h.level >= 1).slice(-300);
    return S;
  }

  const Core = { GAMES, ORDER, LIGHTS, BANDS, bandFor, JOINTS, degrees, CELLS, FLOWER, defaults, passed, isOpen, topLevel, lightOpen, nextWindow, bandStep, TileGame, LiftGame, applyResult, applyFeel, sampleHistory, clean, clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(this);
