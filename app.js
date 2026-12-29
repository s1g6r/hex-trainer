/* Screens, sound, saving, and the link between the games and the devices. */
{
  const $ = id => document.getElementById(id), C = window.Core;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const KEY = 'hex-trainer-v1';
  let S = C.defaults();
  try { S = C.clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  /* ---------- devices ----------
     Every message between the app and the hardware goes through here.
     To use real tiles and a real sleeve, replace send() with a Bluetooth write
     and call receive() when a device reports something. */
  const Device = {
    log: [],
    note(dir, who, what) { this.log.unshift({ dir, who, what }); this.log.length = Math.min(8, this.log.length); if (view === 'setup') drawLog(); },
    send(who, type, data = {}) {
      const id = who.slice(5);
      if (type === 'light') { scene && scene.light(id, data.color); const b = pad(id); if (b) { b.dataset.on = 1; b.style.setProperty('--c', data.color); if (data.stop) { b.dataset.stop = 1; b.textContent = '\u00d7'; } label(b); } }
      if (type === 'off') { scene && scene.light(id, null); const b = pad(id); if (b) { delete b.dataset.on; delete b.dataset.stop; b.textContent = ''; label(b); } }
      this.note('to', this.nick(who), type === 'light' ? (data.stop ? 'light up, marked X' : 'light up') : type === 'off' ? 'light off' : 'set resistance to ' + data.level);
    },
    receive(who, type, data = {}) {
      const id = who.slice(5);
      if (type === 'press') {
        this.note('from', this.nick(who), 'pressed' + (data.force ? ', force ' + data.force + ' N' : ', force not measured'));
        scene && scene.press(id, view === 'today' || (game && game.lit === id) ? lightHex() : null);
        if (game && !paused && !counting && game.press) game.press(id, data.force || null);
        else if (view === 'setup') editTile(id);
        else if (view === 'today') menuPick(id);
        else if (!game && view !== 'play') { scene && scene.light(id, lightHex()); tone(420, .12); setTimeout(() => !game && scene && scene.light(id, null), 420); }
      }
      if (type === 'angle' && game && game.move) { if (!this.seen || performance.now() - this.seen > 900) { this.seen = performance.now(); this.note('from', 'sleeve', C.JOINTS[S.joint].name.toLowerCase() + ' at ' + data.deg + '\u00b0'); } }
    },
    nick: who => who === 'sleeve' ? 'sleeve' : 'tile ' + (S.layout.indexOf(who.slice(5)) + 1)
  };
  const lightHex = () => C.LIGHTS.find(l => l.id === S.light).hex;

  /* ---------- stage ---------- */
  let view = 'today', game = null, paused = false, counting = false, queue = [], chosen = { game: 'catch', level: 1 }, run = 0, last = null, lastNews = [];
  let scene = null;
  try { scene = window.makeScene && makeScene($('stage'), calm); } catch (e) { scene = null; console.warn('3D scene unavailable:', e); }
  window.hexScene = scene;
  if (!scene) { document.body.classList.add('flat'); $('stage').querySelector('canvas')?.remove(); }
  const pad = id => $('pads').querySelector('[data-k="' + id + '"]');
  /* Home: the tiles on the rug are the menu. */
  const MENU = { '0,0': 'start', '0,-1': 'catch', '1,-1': 'lift', '1,0': 'power', '0,1': 'repeat', '-1,1': 'choose', '-1,0': 'progress' };
  let fresh = [];
  const menuInfo = k => { const id = MENU[k]; if (id === 'start') return { title: 'Start today\u2019s session', note: openGames().length + ' short games, with a break before each one', on: true, text: 'Start' }; if (id === 'progress') return { title: 'Progress', note: 'How your speed and strength are changing', text: 'Progress' }; const G = C.GAMES[id], open = C.isOpen(S, id); return { title: open ? G.name : G.name + ' is locked', note: open ? G.trains : 'Opens after ' + C.GAMES[G.after].name + ' level 1', text: G.name, dots: S.done[id], off: !open }; };
  const menuLabels = () => { const o = {}; Object.keys(MENU).forEach(k => { const m = menuInfo(k); o[k] = { text: m.text, on: !!m.on, off: !!m.off }; if (m.dots != null) o[k].dots = m.dots; if (fresh.includes(MENU[k])) o[k].fresh = true; }); return o; };
  const caption = k => { const m = k && menuInfo(k), p = $('pick'); p.children[0].textContent = m ? m.title : 'Press Start, or pick a game'; p.children[1].textContent = m ? m.note : 'Tiles and sleeve are simulated on screen until the real ones are built'; if (scene) scene.hover(k || null); };
  let picking = false;
  function menuPick(k) { if (picking) return; const id = MENU[k]; caption(k); if (id !== 'start' && id !== 'progress' && !C.isOpen(S, id)) return tone(196, .2); picking = true; if (scene) scene.light(k, lightHex()); tone(523, .1); tone(784, .22); setTimeout(() => { picking = false; if (view !== 'today') return; if (id === 'start') { queue = openGames(); nextInQueue(); } else if (id === 'progress') go('progress'); else { queue = []; chosen = { game: id, level: levelOf(id) }; show('intro', 1); } }, calm ? 0 : 420); }
  const label = b => {
    const n = S.layout.indexOf(b.dataset.k) + 1;
    if (view === 'today') { const m = menuInfo(b.dataset.k); b.setAttribute('aria-label', m.title + '. ' + m.note + (m.dots ? '. ' + m.dots + ' of 5 levels passed' : '')); if (!scene) b.textContent = m.text; return; }
    b.setAttribute('aria-label', view === 'setup' ? (n ? 'Remove tile ' + n : 'Add a tile here') : 'Tile ' + n + (b.dataset.stop ? ', lit, marked X, leave it' : b.dataset.on ? ', lit' : ''));
  };
  function drawPads() {
    const cells = view === 'today' ? ['0,-1', '1,-1', '-1,0', '0,0', '1,0', '-1,1', '0,1'] : view === 'setup' ? C.CELLS : S.layout;
    if (scene) view === 'today' ? scene.setLayout(cells, [], menuLabels()) : scene.setLayout(S.layout, view === 'setup' ? C.CELLS.filter(c => !S.layout.includes(c)) : []);
    const box = $('pads'); box.replaceChildren(...cells.map(k => { const b = document.createElement('button'); b.className = 'pad'; b.dataset.k = k; label(b); return b; }));
    placePads();
  }
  function placePads() {
    const kind = stageKind(); $('pads').hidden = kind === 'limb'; if (kind === 'limb') return;
    const set = (b, x, y, w, h) => { b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.width = w + 'px'; b.style.height = h + 'px'; };
    if (scene) return scene.spots().forEach(s => { const b = pad(s.key); if (b) set(b, s.x, s.y, s.w, s.h); });
    const r = safeRect(), u = Math.min(r.w / 9.4, r.h / 8.6);
    $('pads').childNodes.forEach(b => { const [q, w] = b.dataset.k.split(',').map(Number), n = S.place === 'wall' && S.size === 'small' ? .72 : 1; set(b, r.x + r.w / 2 + u * 1.8 * (q + w / 2) - u * .85 * n, r.y + r.h / 2 + u * 1.56 * w - u * .95 * n, u * 1.7 * n, u * 1.9 * n); if (view === 'setup') b.style.opacity = S.layout.includes(b.dataset.k) ? 1 : .35; });
  }
  addEventListener('resize', () => { if (scene) scene.setSafe(safeRect()); });
  if (scene) scene.onMove = placePads; else new ResizeObserver(placePads).observe($('stage'));
  $('pads').addEventListener('pointerdown', e => { const b = e.target.closest('.pad'); if (!b || e.button) return; e.preventDefault(); b._t = performance.now(); Device.receive('tile:' + b.dataset.k, 'press', {}); });
  $('pads').addEventListener('click', e => { const b = e.target.closest('.pad'); if (b && e.detail === 0) Device.receive('tile:' + b.dataset.k, 'press', {}); });
  ['pointerover', 'focusin'].forEach(n => $('pads').addEventListener(n, e => { const b = e.target.closest('.pad'); if (b && view === 'today') caption(b.dataset.k); }));
  ['pointerleave', 'focusout'].forEach(n => $('pads').addEventListener(n, () => view === 'today' && caption(null)));
  const stageKind = () => view === 'today' ? 'floor' : (['intro', 'play', 'result'].includes(view) && chosen.game === 'lift') ? 'limb' : (['intro', 'play', 'result'].includes(view) && chosen.game === 'power') ? (S.joint === 'knee' ? 'floor' : 'table') : S.place;
  const safeRect = () => { const st = $('stage').getBoundingClientRect(), wide = innerWidth >= 900, hd = document.querySelector('header').offsetHeight, lift = chosen.game === 'lift'; if (view === 'play') return { x: 0, y: st.height * (lift ? .1 : chosen.game === 'power' ? .08 : .15), w: st.width, h: st.height * (lift ? .55 : chosen.game === 'power' ? .62 : .64) }; if (view === 'today') return { x: 0, y: hd * (wide ? .9 : 1.05), w: st.width, h: st.height - hd - (wide ? 108 : 150) }; if (wide) { const w = Math.min(560, innerWidth * .46); return { x: w, y: hd, w: st.width - w, h: st.height - hd - 24 }; } return { x: 0, y: hd, w: st.width, h: st.height - hd - 16 }; };
  const editSay = t => { const x = $('edit'); x.replaceChildren(h('span', { textContent: t })); const st = safeRect(); x.style.left = st.x + 'px'; x.style.width = st.w + 'px'; };
  function setStage() {
    const k = stageKind();
    if (scene) {
      scene.setLimb({ joint: S.joint, side: S.side, resist: S.resist }); const near = chosen.game === 'power' && ['play', 'intro', 'result'].includes(view) ? 'link' : view === 'play' || view === 'setup' ? 'close' : 'far'; scene.setMode(k, near);
      scene.setSize(k === 'wall' && S.size === 'small' ? .72 : 1); scene.sway = view !== 'play'; scene.setMood(view === 'play' ? 1 : 0); scene.setSafe(safeRect()); scene.setPad(view === 'play' ? 1.06 : view === 'today' ? 1.02 : k === 'wall' ? 1.35 : 1.1);
      scene.setWord(view === 'today' ? new Date().toLocaleDateString('en-US', { weekday: 'long' }) : view === 'result' && last ? (last.pass ? 'Passed' : last.hits + '/' + last.total) : null);
      scene.dark();
    }
    drawPads();
    $('edit').hidden = view !== 'setup'; if (view === 'setup') editSay(S.layout.length + ' tiles. Tap a space to add or remove one.');
  }

  /* ---------- sound ---------- */
  let ac;
  function tone(f, len = .16, type = 'sine', vol = .16) {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02);
    } catch (e) {}
  }
  const chime = up => (up ? [523, 659, 784] : [440, 392]).forEach((f, i) => setTimeout(() => tone(f, .28), i * 110));

  /* ---------- screens ---------- */
  const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
  function show(v, focus) {
    view = v; document.body.dataset.view = v; document.body.classList.toggle('play', v === 'play');
    ['today', 'intro', 'result', 'progress', 'setup'].forEach(n => $('v-' + n).hidden = n !== v);
    document.querySelectorAll('nav a').forEach(a => { const on = a.hash === '#' + (v === 'progress' || v === 'setup' ? v : 'today'); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    ({ today, intro, result, progress, setup })[v]?.();
    if (v !== 'progress') setStage();
    if (focus && v !== 'play') { $('panel').scrollTop = 0; $('panel').focus({ preventScroll: true }); if (innerWidth < 900) scrollTo(0, 0); }
  }
  const levelOf = g => C.topLevel(S, g);
  const openGames = () => C.ORDER.filter(g => C.isOpen(S, g));

  function today() { caption(null); setTimeout(() => (fresh = []), 0); }
  function nextInQueue() { const g = queue.shift(); if (!g) return go('today'); chosen = { game: g, level: levelOf(g) }; show('intro', 1); }

  const safety = () => {
    if (chosen.game === 'lift') return ['Sit in a sturdy chair with your feet flat.', 'Put the sleeve on your ' + S.side + ' ' + S.joint + '. Move slowly and keep breathing.'];
    if (chosen.game === 'power') return ['Stay seated for this one. Never stand up or step with the band attached.', S.joint === 'knee' ? 'Put the tiles on the floor in front of your chair, where your foot can reach.' : 'Put the tiles on a table, where your hand can reach.'];
    return S.place === 'floor' ? ['Take the sleeve off before you stand.', 'Stand behind a sturdy chair and keep one hand on it.'] : S.place === 'table' ? ['Sit close to the table in a sturdy chair.', 'Take the sleeve off, and reach only as far as feels easy.'] : ['Take the sleeve off if you are standing.', 'Stay close enough to reach every tile without leaning.'];
  };
  function opts(list, value, set, extra = {}) {
    return h('div', { className: 'pickrow' }, ...list.map(([v, name, off]) => { const b = h('button', { className: 'opt', disabled: !!off }, ...(extra[v] ? [extra[v]] : []), name); b.setAttribute('aria-pressed', v === value); b.onclick = () => set(v); return b; }));
  }
  function intro() {
    const G = C.GAMES[chosen.game], cfg = G.levels[chosen.level - 1], top = levelOf(chosen.game), start = h('button', { className: 'big', textContent: 'Start round' });
    start.onclick = begin;
    const what = G.kind === 'sleeve' ? cfg.reps + ' lifts, holding each for ' + cfg.hold + (cfg.hold === 1 ? ' second.' : ' seconds.') : chosen.game === 'repeat' ? 'Up to ' + cfg.len + ' tiles in a row.' : cfg.count + ' lights on ' + Math.min(cfg.tiles, S.layout.length) + ' tiles.';
    const levels = opts([1, 2, 3, 4, 5].map(n => [n, String(n), n > top]), chosen.level, n => { chosen.level = n; intro(); }); levels.classList.add('levels');
    const back = h('button', { className: 'alt', textContent: 'Back' }); back.onclick = () => go('today');
    const s = $('v-intro'); s.className = 'wrapset'; s.style.gap = '28px';
    s.replaceChildren(h('div', {}, h('h1', { textContent: G.name }), h('p', { className: 'lede', textContent: G.trains, style: 'margin-top:8px' })),
      h('p', { textContent: G.how, style: 'font-size:23px;line-height:1.4' }), h('div', { className: 'safe' }, ...safety().map(t => h('p', { textContent: t }))),
      h('div', { className: 'set' }, h('h2', { textContent: 'Level' }), levels, h('p', { textContent: what })),
      h('div', { className: 'acts' }, start, back));
    if (chosen.game === 'lift' && scene) scene.setLimb({ joint: S.joint, side: S.side, resist: S.resist, p: .12, center: .68, width: cfg.width, fill: 0, inside: false });
  }

  /* ---------- playing ---------- */
  const say = t => $('say').textContent = t;
  const plain = () => S.band === 'plain';
  function meter(level) {
    $('bars').replaceChildren(...Array.from({ length: 10 }, (_, i) => { const b = h('i', { className: i < level ? 'y' : '' }); b.style.setProperty('--n', i); return b; }));
    $('band').textContent = plain() ? C.bandFor(level) + ' band' : 'Resistance ' + level + ' of 10';
  }
  const count = () => { if (!game) return; const n = game.game === 'lift' ? Math.min(game.rep, game.total) : game.game === 'repeat' ? game.len : game.shown || 0; $('count').textContent = game.game === 'repeat' ? n + ' tiles' : game.game === 'lift' ? 'Lift ' + n : game.hits + ' of ' + game.total; };
  function onEvent(t, d) {
    if (t === 'light') { Device.send('tile:' + d.id, 'light', { color: d.stop ? '#ff4a2b' : lightHex(), stop: d.stop }); tone(d.show ? 330 + 70 * game.tiles.indexOf(d.id) : 392, .1, 'sine', .07); if (game && !d.show && game.shown === 1) say(''); }
    if (['hit', 'miss', 'wrong', 'left', 'dark'].includes(t)) Device.send('tile:' + d.id, 'off');
    if (t === 'hit') { if (scene) { scene.light(d.id, lightHex()); setTimeout(() => game !== null && game.lit !== d.id && scene.light(d.id, null), 130); } tone(game.game === 'repeat' ? 330 + 70 * game.tiles.indexOf(d.id) : 660, .14); if (d.ms) say((d.ms / 1000).toFixed(2) + ' seconds'); if (game.game === 'power' && scene) { const id = d.id, was = game.resist, g = game; setTimeout(() => scene.link(id, Math.sign((g.resist || was) - was)), 0); } }
    if (t === 'miss') { say('Too late. The next one stays lit longer.'); tone(196, .2); }
    if (t === 'left') { say('Right, you left it.'); tone(587, .12); }
    if (t === 'stray') { say('Look for the lit tile.'); tone(220, .1); }
    if (t === 'wrong') { say(game.game === 'choose' ? 'That one had an X. Leave those.' : 'Not that one. Watch it again.'); tone(196, .25); }
    if (t === 'watch') say('Watch');
    if (t === 'go') say('Your turn');
    if (t === 'rep') { say('Raise slowly to the yellow band'); if (scene) scene.setLimb({ center: d.center, width: d.width, fill: 0, inside: false }); }
    if (t === 'repdone') { say('Good. Lower slowly.'); tone(660, .2); }
    if (t === 'repmiss') { say('Rest a moment and lower slowly.'); tone(220, .2); }
    if (t === 'resist') {
      if (!plain()) { Device.send('sleeve', 'resistance', { level: d.level }); const wait = scene && !calm && chosen.game === 'power' && d.why !== 'Missed one' ? 600 : 0; setTimeout(() => { meter(d.level); if (scene) { scene.setLimb({ resist: d.level }); if (!wait) scene.hit(d.up ? 1 : -1); } }, wait); $('meter').classList.remove('bump'); void $('meter').offsetWidth; $('meter').classList.add('bump'); say(d.why + (d.up ? '. Resistance goes up.' : '. Resistance eases off.')); tone(d.up ? 740 : 294, .22, 'triangle'); }
    }
    if (t === 'done') return finish(d);
    count();
  }
  function begin() {
    const G = C.GAMES[chosen.game]; const my = ++run; paused = false; game = null;
    show('play'); setHold(false);
    $('meter').hidden = G.kind === 'tiles'; $('hold').hidden = chosen.game !== 'lift'; meter(S.resist);
    $('sub').textContent = G.name + ', level ' + chosen.level; $('count').textContent = 'Ready'; say(safety()[0]); $('pause').hidden = true; $('pauseBtn').hidden = false;
    const make = () => {
      const base = { level: chosen.level, resist: S.resist, motor: !plain(), emit: (t, d) => { if (my === run) onEvent(t, d); } };
      const early = []; let ready = false; const emit = base.emit; base.emit = (t, d) => ready ? emit(t, d) : early.push([t, d]);
      game = chosen.game === 'lift' ? new C.LiftGame(base) : new C.TileGame(Object.assign(base, { game: chosen.game, layout: S.layout, window: S.window }));
      ready = true; say(''); early.forEach(a => emit(...a));
      if (scene && game.tiles) scene.only(game.tiles); count();
      if (chosen.game === 'lift') $('hold').focus({ preventScroll: true });
    };
    counting = true; let n = 3; $('ready').hidden = false;
    const step = () => { if (my !== run) return; if (paused) return setTimeout(step, 200); if (!n) { $('ready').hidden = true; counting = false; tone(784, .3); return make(); } $('ready').textContent = n; if (scene) scene.setWord(null); n--; tone(523, .12); setTimeout(step, 800); };
    step(); if (calm) $('ready').style.textShadow = 'none';
  }
  function finish(r) {
    run++; game = null; setHold(false); if (scene) scene.only(null);
    lastNews = C.applyResult(S, r); last = r; fresh = C.ORDER.filter(g => lastNews.includes('New game: ' + C.GAMES[g].name)).concat(fresh); save(); show('result', 1);
  }
  function stop(to = 'today') { run++; game = null; counting = false; paused = false; setHold(false); $('ready').hidden = true; $('pause').hidden = true; if (scene) scene.only(null); if (view === 'play') show(to, 1); }
  const pauseIt = () => { if (view !== 'play' || paused) return; paused = true; setHold(false); $('pause').hidden = false; $('resume').focus(); };
  const resume = () => { paused = false; $('pause').hidden = true; if (chosen.game === 'lift') $('hold').focus({ preventScroll: true }); };
  $('pauseBtn').onclick = pauseIt; $('resume').onclick = resume; $('quit').onclick = () => { queue = []; stop(); };
  document.addEventListener('visibilitychange', () => document.hidden && pauseIt());

  let holding = false;
  function setHold(v) { holding = v; $('hold').classList.toggle('down', v); if (game && game.game === 'lift') game.holding = v; }
  $('hold').addEventListener('pointerdown', e => { e.preventDefault(); try { $('hold').setPointerCapture(e.pointerId); } catch (x) {} setHold(true); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => $('hold').addEventListener(n, () => setHold(false)));
  $('hold').addEventListener('contextmenu', e => e.preventDefault()); $('hold').addEventListener('blur', () => setHold(false));
  addEventListener('keydown', e => {
    if (view !== 'play') return;
    if (e.key === 'Escape') { e.preventDefault(); return paused ? resume() : pauseIt(); }
    if (paused) { if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === $('resume') ? $('quit') : $('resume')).focus(); } return; }
    if (e.repeat) { if (e.key === ' ' && chosen.game === 'lift') e.preventDefault(); return; }
    if (chosen.game === 'lift' && (e.key === ' ' || (e.key === 'Enter' && document.activeElement === $('hold')))) { if (document.activeElement === $('pauseBtn')) return; e.preventDefault(); setHold(true); }
    else if (/^[1-9]$/.test(e.key) && S.layout[e.key - 1]) Device.receive('tile:' + S.layout[e.key - 1], 'press', {});
  });
  addEventListener('keyup', e => { if (chosen.game === 'lift' && (e.key === ' ' || e.key === 'Enter')) setHold(false); });

  function result() {
    const r = last, G = r && C.GAMES[r.game], s = $('v-result'); if (!r) return;
    const facts = [], sec = ms => (ms / 1000).toFixed(2) + ' s';
    if (r.avg) facts.push(['Average time to press', sec(r.avg)], ['Fastest', sec(r.best)]);
    if (r.steady != null) facts.push(['Time held steady in the band', r.steady + '%']);
    if (r.resistTo) facts.push(plain() ? ['Band for next time', C.bandFor(r.resistTo)] : ['Resistance', r.resistFrom === r.resistTo ? String(r.resistTo) : r.resistFrom + ' to ' + r.resistTo]);
    let change = '';
    if (r.game === 'catch' || r.game === 'choose') { const a = (r.windowFrom / 1000).toFixed(1), b = (r.windowTo / 1000).toFixed(1); change = a === b ? 'Lights will stay on for ' + b + ' seconds next time.' : 'Next time, lights stay on for ' + b + ' seconds instead of ' + a + '.'; }
    else if (r.resistTo) change = r.resistTo > r.resistFrom ? (plain() ? 'You are ready for more pull.' : 'You handled more pull, so next time starts there.') : r.resistTo < r.resistFrom ? 'Next time starts with an easier pull.' : 'The pull stays the same next time.';
    const feel = h('div', { className: 'set' }, h('h2', { textContent: 'How did that feel?' }), opts([['easy', 'Too easy'], ['right', 'About right'], ['hard', 'Too hard']], r.feel, f => { if (r.feel) return; r.feel = f; S.history[S.history.length - 1].feel = f; C.applyFeel(S, r, f); save(); result(); }));
    if (r.feel) { feel.replaceChildren(h('p', { textContent: r.feel === 'right' ? 'Good. The next round stays at this pace.' : r.feel === 'hard' ? 'Thanks. The next round will be gentler.' : 'Thanks. The next round will be a little harder.', style: 'font-size:20px;color:var(--text);font-weight:600' })); }
    const unit = r.game === 'lift' ? 'lifts' : r.game === 'repeat' ? 'patterns' : 'tiles';
    const next = h('button', { className: 'big' }), again = h('button', { className: 'alt', textContent: 'Play again' }), done = h('button', { className: 'alt', textContent: 'Finish' });
    if (queue.length) { next.textContent = 'Next: ' + C.GAMES[queue[0]].name; next.onclick = nextInQueue; done.textContent = 'Stop for today'; }
    else { next.textContent = 'Finish'; next.onclick = () => go('today'); }
    done.onclick = () => { queue = []; go('today'); }; again.onclick = () => show('intro', 1);
    s.className = 'wrapset'; s.style.gap = '28px';
    s.replaceChildren(h('div', {}, h('h1', { textContent: r.pass ? 'Level ' + r.level + ' passed' : 'Round finished' }), h('p', { className: 'lede', style: 'margin-top:8px', textContent: r.pass ? change : 'Get 80% to pass this level. ' + change })),
      h('p', { className: 'score', id: 'score' }, h('span', { textContent: r.shown ? r.hits : 0 }), h('small', { textContent: 'of ' + r.total + ' ' + unit })),
      lastNews.length ? h('div', { className: 'news' }, ...lastNews.map(t => h('p', { textContent: t }))) : null,
      facts.length ? h('dl', { className: 'facts' }, ...facts.map(([a, b]) => h('div', {}, h('dt', { textContent: a }), h('dd', { textContent: b })))) : null,
      feel, h('div', { className: 'acts' }, next, again, queue.length ? done : null));
    if (!r.shown) { r.shown = true; const el = $('score').firstChild; if (calm) el.textContent = r.hits; else for (let i = 1; i <= r.hits; i++) setTimeout(() => { if (!el.isConnected) return; el.textContent = i; tone(330 + i * 22, .06, 'sine', .06); }, 250 + i * Math.min(80, 900 / r.hits)); if (r.pass) setTimeout(() => { if (view === 'result' && scene) scene.celebrate(lightHex()); chime(true); }, calm ? 0 : 1250); }
  }

  /* ---------- progress ---------- */
  let sample = false;
  function progress() {
    const s = $('v-progress'), real = S.history.filter(x => !x.sample), H = sample ? C.sampleHistory() : real, days = new Set(H.map(x => new Date(x.at).toDateString())).size;
    const btn = h('button', { className: 'alt', textContent: sample ? 'Hide sample month' : 'Show a sample month' }); btn.onclick = () => { sample = !sample; progress(); };
    const head = h('div', { style: 'display:flex;flex-wrap:wrap;gap:16px;justify-content:space-between;align-items:flex-start' }, h('div', {}, h('h1', { textContent: 'Progress' }), h('p', { className: 'lede', style: 'margin-top:8px', textContent: sample ? 'Sample data, invented to show what a month looks like. Nobody has done this training.' : real.length ? 'Saved on this device only.' : 'Your first round will show up here.' })), btn);
    if (!H.length) return s.replaceChildren(head);
    const day = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const tot = h('div', { className: 'tot' }, ...[[H.length, H.length === 1 ? 'round' : 'rounds'], [days, days === 1 ? 'active day' : 'active days'], ...(sample ? [] : [[C.passed(S), 'levels passed']])].map(([n, t]) => h('div', {}, h('b', { textContent: n }), t)));
    const speed = H.filter(x => x.game === 'catch' && x.avg).map(x => ({ at: x.at, y: x.avg / 1000 })), pull = H.filter(x => x.resistTo).map(x => ({ at: x.at, y: x.resistTo }));
    const charts = h('div', { className: 'charts' }), defs = [['Time to press a lit tile', 'Catch, average seconds per round. Lower is quicker.', speed, v => v.toFixed(2) + ' s', false], ['Resistance you finished on', 'Lift and Power, from 1 to 10.', pull, v => String(v), true]];
    const rows = H.slice(-20).reverse().map(x => h('tr', {}, ...[day(x.at), C.GAMES[x.game].name + ' ' + x.level, x.hits + ' of ' + x.total, x.avg ? (x.avg / 1000).toFixed(2) + ' s' : '\u2013', x.resistTo || '\u2013'].map(t => h('td', { textContent: t }))));
    const table = h('details', {}, h('summary', { textContent: 'See the last rounds as a table' }), h('table', {}, h('thead', {}, h('tr', {}, ...['Day', 'Game', 'Score', 'Time', 'Pull'].map(t => h('th', { textContent: t })))), h('tbody', {}, ...rows)));
    s.replaceChildren(head, tot, charts, table);
    defs.forEach(([title, note, pts, fmt, fixed]) => { const c = h('div', { className: 'chart' }, h('h2', { textContent: title }), h('p', { className: 'fine', textContent: pts.length > 1 ? note : pts.length ? 'One round so far: ' + fmt(pts[0].y) + '. The line starts with your second.' : 'No rounds yet.' })); charts.append(c); if (pts.length > 1) line(c, pts, fmt, fixed, day, title); });
  }
  function line(box, pts, fmt, fixed, day, title) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); box.append(svg);
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', title + ': from ' + fmt(pts[0].y) + ' to ' + fmt(pts[pts.length - 1].y));
    const tip = h('div', { className: 'tip', hidden: true }); box.append(tip);
    const el = (n, a, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; svg.append(e); return e; };
    const draw = () => {
      const W = svg.clientWidth, Ht = 260; if (!W) return; svg.replaceChildren(); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Ht);
      const ys = pts.map(p => p.y), step = fixed ? 2 : [.1, .2, .5, 1].find(s => (Math.max(...ys) - Math.min(...ys)) / s <= 4) || 1;
      const lo = fixed ? 0 : Math.floor(Math.min(...ys) / step - .3) * step, hi = fixed ? 10 : Math.ceil(Math.max(...ys) / step + .3) * step;
      const l = 40, r = 62, t = 14, b = 34, X = i => l + (W - l - r) * i / (pts.length - 1), Y = v => t + (Ht - t - b) * (1 - (v - lo) / (hi - lo));
      for (let v = lo; v <= hi + 1e-6; v += step) { el('line', { x1: l, x2: W - r, y1: Y(v), y2: Y(v), stroke: 'rgba(200,212,255,.18)' }); el('text', { x: l - 10, y: Y(v) + 5, 'text-anchor': 'end' }, fixed ? v : v.toFixed(1)); }
      el('text', { x: l, y: Ht - 8 }, day(pts[0].at)); el('text', { x: W - r, y: Ht - 8, 'text-anchor': 'end' }, day(pts[pts.length - 1].at));
      el('polyline', { points: pts.map((p, i) => X(i) + ',' + Y(p.y)).join(' '), fill: 'none', stroke: '#ffd21f', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      const e = pts.length - 1; el('circle', { cx: X(e), cy: Y(ys[e]), r: 6, fill: '#ffd21f', stroke: '#0b1022', 'stroke-width': 2 }); el('text', { x: X(e) + 12, y: Y(ys[e]) + 6, class: 'now' }, fmt(ys[e]));
      const cur = el('line', { y1: t, y2: Ht - b, stroke: '#fff', 'stroke-width': 1.5, visibility: 'hidden' }), dot = el('circle', { r: 6, fill: '#fff', stroke: '#0b1022', 'stroke-width': 2, visibility: 'hidden' });
      svg.onpointermove = ev => { const x = ev.clientX - svg.getBoundingClientRect().left, i = C.clamp(Math.round((x - l) / (W - l - r) * e), 0, e); cur.setAttribute('x1', X(i)); cur.setAttribute('x2', X(i)); dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(ys[i])); [cur, dot].forEach(n => n.setAttribute('visibility', 'visible')); tip.hidden = false; tip.textContent = day(pts[i].at) + ': ' + fmt(ys[i]); tip.style.top = svg.offsetTop + Math.max(0, Y(ys[i]) - 50) + 'px'; tip.style.left = C.clamp(X(i) - tip.offsetWidth / 2, 0, W - tip.offsetWidth) + 'px'; };
      svg.onpointerleave = () => { tip.hidden = true; [cur, dot].forEach(n => n.setAttribute('visibility', 'hidden')); };
    };
    const ro = new ResizeObserver(draw); ro.observe(svg);
  }

  /* ---------- setup ---------- */
  function editTile(id) {
    const i = S.layout.indexOf(id);
    if (i >= 0) { if (S.layout.length <= 3) return editSay('Keep at least 3 tiles.'); S.layout.splice(i, 1); }
    else { if (S.layout.length >= 12) return editSay('12 tiles is the most for now.'); S.layout.push(id); }
    save(); tone(i >= 0 ? 330 : 523, .12); const f = document.activeElement?.dataset?.k; setStage(); if (f) pad(f)?.focus();
  }
  function drawLog() { const l = $('log'); if (l) l.replaceChildren(...(Device.log.length ? Device.log.map(m => h('li', {}, h('b', { textContent: m.dir === 'to' ? 'App to ' + m.who : m.who[0].toUpperCase() + m.who.slice(1) + ' to app' }), ': ' + m.what)) : [h('li', { textContent: 'Play a round and the messages show up here.' })])); }
  let armed = false;
  function setup() {
    const put = k => v => { S[k] = v; save(); const y = $('panel').scrollTop; setup(); setStage(); $('panel').scrollTop = y; };
    const block = (title, note, ...kids) => h('div', { className: 'set' }, h('h2', { textContent: title }), ...kids, note ? h('p', { textContent: note }) : null);
    const sw = {}; C.LIGHTS.forEach(l => { sw[l.id] = h('span', { className: 'swatch' }); sw[l.id].style.background = l.hex; sw[l.id].style.filter = 'drop-shadow(0 0 0 #0f1b4c)'; });
    const flower = h('button', { className: 'alt', textContent: 'Reset to 7 tiles' }); flower.onclick = () => { S.layout = C.FLOWER.slice(); save(); setStage(); };
    const wipe = h('button', { className: 'alt', textContent: armed ? 'Yes, erase everything' : 'Erase all progress' }); wipe.onclick = () => { if (!armed) { armed = true; return put('sound')(S.sound); } armed = false; S = C.defaults(); save(); put('sound')(true); };
    const s = $('v-setup'); s.className = 'wrapset';
    s.replaceChildren(h('h1', { textContent: 'Setup' }),
      block('Tiles go on the', S.place === 'table' ? 'The gentlest way to play: sitting down, using your hands.' : S.place === 'wall' ? 'Trains reach and aim.' : 'Trains balance and stepping. Leave a foot-width between tiles.', opts([['floor', 'Floor'], ['table', 'Table'], ['wall', 'Wall']], S.place, put('place')), S.place === 'wall' ? opts([['large', 'Large tiles'], ['small', 'Small tiles, harder to hit']], S.size, put('size')) : null, h('div', {}, flower)),
      block('Sleeve goes on the', null, opts([['knee', 'Knee'], ['elbow', 'Elbow']], S.joint, put('joint')), opts([['left', 'Left'], ['right', 'Right']], S.side, put('side'))),
      block('Resistance', plain() ? 'Lowest cost: no motor. After each round the app says which band to use next.' : 'The motor only tightens or loosens the band. It never moves your arm or leg.', opts([['motor', 'Motor adjusts it'], ['plain', 'I change the band']], S.band, put('band'))),
      block('Tile light', 'Passing levels opens more.', opts(C.LIGHTS.map(l => [l.id, C.lightOpen(S, l) ? l.name : l.name + ' at ' + l.need + ' levels', !C.lightOpen(S, l)]), S.light, put('light'), sw)),
      block('Sound', null, opts([[true, 'On'], [false, 'Off']], S.sound, put('sound'))),
      block('Open every level', 'For showing the app to someone. Your own progress stays as it is.', opts([[false, 'No'], [true, 'Yes']], S.demo, put('demo'))),
      block('Messages to the hardware', 'Real tiles and a real sleeve will trade these same messages over Bluetooth.', h('ul', { className: 'log', id: 'log' })),
      h('div', {}, wipe));
    armed = armed && wipe.textContent.startsWith('Yes'); drawLog();
  }

  /* ---------- moving between screens ---------- */
  function go(v) { if (location.hash !== '#' + v) location.hash = v; else show(v, 1); }
  const route = first => { const v = location.hash.slice(1); if (view === 'play') stop(); show(['progress', 'setup'].includes(v) ? v : 'today', !first); };
  addEventListener('hashchange', () => { queue = []; route(false); });

  let demo = 0, prev = performance.now(), idle = 0, spot = 0;
  function loop(now) {
    const dt = Math.min(100, now - prev); prev = now;
    if (game && !paused) {
      if (game.game === 'lift') {
        game.simulate(dt); game.tick(dt);
        if (game) { const p = game.p, inside = game.phase === 'up' && game.inZone(), fill = Math.min(1, game.held / game.cfg.hold); Device.receive('sleeve', 'angle', { deg: C.degrees(S.joint, p) }); $('sub').textContent = C.degrees(S.joint, p) + '\u00b0 at the ' + S.joint; if (scene) scene.setLimb({ p, inside, fill }); if (inside && fill < 1) say('Hold it there'); else if (game.phase === 'up' && game.reached && !inside) say(p > game.center ? 'A little lower' : 'A little higher'); }
      } else game.tick(dt);
    } else if (view === 'today' && scene && !calm && !picking) {
      idle += dt; if (idle > 3600) { idle = 0; const k = ['0,-1', '1,-1', '1,0'][spot++ % 3]; scene.ripple('0,0', lightHex(), 1.3); setTimeout(() => view === 'today' && scene.link('0,0', 1), 120); }
    } else if (view === 'intro' && chosen.game === 'power' && scene && !calm) {
      idle += dt; if (idle > 1900) { idle = 0; const k = S.layout[spot++ % S.layout.length]; scene.light(k, lightHex()); setTimeout(() => { if (view !== 'intro') return; scene.press(k, lightHex()); scene.light(k, null); const up = spot % 4 !== 0; demo = C.clamp((demo || 3) + (up ? 1 : -2), 2, 9); scene.link(k, up ? 1 : -1); setTimeout(() => view === 'intro' && scene.setLimb({ resist: demo }), 600); }, 620); }
    } else if (view === 'intro' && chosen.game === 'lift' && scene && !calm) {
      idle += dt; scene.setLimb({ p: .34 - .3 * Math.cos(idle / 1500) });
    }
    if (scene && view !== 'progress') scene.frame(dt);
    requestAnimationFrame(loop);
  }

  const boot = d => { if (d && d.S) S = C.clean(d.S); route(true); requestAnimationFrame(loop); };
  window.claude?.hot?.snapshot(() => ({ S }));
  if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
}
