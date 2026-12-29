/* Loads the film into an empty page. base ends in '/'. */
window.boot = async (base, files) => {
  document.documentElement.innerHTML = '<head><title>Film</title></head><body style="margin:0;background:#05070d;color:#fff;font:14px sans-serif;overflow:hidden"></body>';
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;600;800&display=swap'; document.head.append(l);
  window.THREE = undefined; window.Film = undefined;
  files = files || ['three.min.js', 'engine.js', 'tile.js', 'sleeve.js', 'step.js', 'room.js', 'type.js', 'phone.js', 'field.js', 'hud.js', 'shots.js'];
  const got = await Promise.all(files.map(f => fetch(base + f).then(r => r.ok ? r.text() : null)));
  await new Promise(r => { l.onload = r; l.onerror = r; setTimeout(r, 4000); });
  await Promise.all([400, 600, 800].map(w => document.fonts.load(w + ' 100px "Atkinson Hyperlegible Next"').catch(() => {})));
  const bad = []; got.forEach((c, i) => { if (c == null) return bad.push(files[i] + ' missing'); try { (0, eval)(c + '\n//# sourceURL=' + files[i]); } catch (e) { bad.push(files[i] + ': ' + e.message); } });
  if (window.Film) await Film.init();
  return { loaded: files.length - bad.length, bad };
};
