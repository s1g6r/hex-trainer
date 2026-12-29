/* The camera, the light and the film stock.
   Every frame is drawn many times with the camera, the lights and the clock nudged a little, then averaged.
   That gives real motion blur, focus blur, soft shadows and smooth edges.
   Units: 1 = 10 cm. y is up, the floor is y = 0. Everything must be a pure function of time. */
{
  const T = THREE, F = window.Film = { T, W: 1080, H: 1920, FPS: 30, DUR: 30, demos: {}, shots: [], shutter: 0.5, progress: null };
  /* ---------- small tools everyone shares ---------- */
  F.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  F.lerp = (a, b, k) => a + (b - a) * k;
  F.ramp = (t, a, b) => F.clamp((t - a) / (b - a));                         // 0..1 between two times
  F.smooth = x => { x = F.clamp(x); return x * x * (3 - 2 * x); };
  F.out = (x, p = 3) => 1 - Math.pow(1 - F.clamp(x), p);                     // fast start, soft landing
  F.in = (x, p = 3) => Math.pow(F.clamp(x), p);
  F.inout = (x, p = 3) => { x = F.clamp(x); return x < 0.5 ? Math.pow(2 * x, p) / 2 : 1 - Math.pow(2 - 2 * x, p) / 2; };
  F.spring = (x, f = 3, d = 5) => x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(f * 2 * Math.PI * x);  // overshoot then settle, x in seconds
  F.bump = (t, at, up = 0.03, down = 0.3) => t < at - up ? 0 : t < at ? (t - at + up) / up : Math.exp(-(t - at) / down * 3);  // hit and decay
  F.rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  F.col = h => new T.Color(h);
  F.mat = (h, rough = 0.6, o = {}) => new T.MeshPhysicalMaterial(Object.assign({ color: h, roughness: rough, metalness: 0 }, o));
  F.mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.set(x, y, z); return o; };
  F.paint = (w, h, fn, { srgb = true, repeat = null } = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); } return t; };
  /* rounded hexagon, flat side facing +z / -z like the app's tiles (a corner points to +z). R = centre to corner */
  F.hexShape = (R, round = 0.17, hole) => {
    const make = (R, S) => { const p = Array.from({ length: 6 }, (_, i) => new T.Vector2(Math.cos(i * Math.PI / 3 + Math.PI / 6) * R, Math.sin(i * Math.PI / 3 + Math.PI / 6) * R)); p.forEach((q, i) => { const a = q.clone().lerp(p[(i + 5) % 6], round), b = q.clone().lerp(p[(i + 1) % 6], round); if (i) S.lineTo(a.x, a.y); else S.moveTo(a.x, a.y); S.quadraticCurveTo(q.x, q.y, b.x, b.y); }); S.closePath(); return S; };
    const s = make(R, new T.Shape()); if (hole) s.holes.push(make(hole, new T.Path())); return s;
  };
  F.slab = (shape, h, bevel = 0.03, seg = 8) => { const g = new T.ExtrudeGeometry(shape, { depth: Math.max(0.001, h - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 16 }); g.translate(0, 0, bevel); g.rotateX(-Math.PI / 2); return g; };  // sits on y=0, h tall
  F.pill = (w, h, d, r, bevel = 0.05) => { const s = new T.Shape(), x = w / 2 - r, y = h / 2 - r; s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, 1.5 * Math.PI); s.absarc(x, -y, r, 1.5 * Math.PI, 2 * Math.PI); const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.001, d - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 8, curveSegments: 20 }); g.translate(0, 0, -(d - bevel * 2) / 2); return g; };

  /* ---------- picture ---------- */
  let gl, world, cam, rtScene, rtSum, bloomRT = [], streakRT = [], quad, qcam, mats = {}, typeC, typeX, typeT, key, dome, rim, envs = {}, sheetC;
  const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const pass = (fs, u, o = {}) => new T.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: 'varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false }, o));
  const run = (m, to) => { quad.material = m; gl.setRenderTarget(to); gl.render(quad.parent, qcam); };
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const disc = (a, b) => { const r = Math.sqrt(a), p = b * Math.PI * 2; return [r * Math.cos(p), r * Math.sin(p)]; };

  F.makeEnv = list => { /* [[colour, [x,y,z], [w,h,d], strength], ...] boxes of light around the origin */
    const e = new T.Scene(), g = new T.BoxGeometry(1, 1, 1); list.forEach(([h, p, s, k]) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(h).multiplyScalar(k), side: T.DoubleSide })); m.position.set(...p); m.scale.set(...s); e.add(m); });
    const pm = new T.PMREMGenerator(gl), t = pm.fromScene(e, 0.015).texture; pm.dispose(); return t;
  };
  F.init = async () => {
    const cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;inset:0;margin:auto;height:100vh;display:block'; document.body.append(cv); F.canvas = cv;
    gl = F.gl = new T.WebGLRenderer({ canvas: cv, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); gl.setPixelRatio(1); gl.toneMapping = T.NoToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.getContext().getExtension('EXT_color_buffer_float'); gl.getContext().getExtension('EXT_float_blend');
    world = F.world = new T.Scene(); cam = F.cam = new T.PerspectiveCamera(35, 1, 0.3, 400);
    quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; new T.Scene().add(quad); qcam = new T.Camera();
    const sun = () => { const l = new T.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; world.add(l, l.target); return l; };
    key = sun(); dome = sun(); rim = sun();
    envs.night = F.makeEnv([['#1a2036', [0, 0, 0], [40, 24, 40], 0.35], ['#cfe0ff', [-14, 5, -6], [0.4, 9, 8], 7], ['#ffb76a', [13, 4, -6], [3, 3, 3], 9], ['#fff2df', [2, 11.6, 4], [9, 0.2, 2.4], 6], ['#2a1c12', [0, -11.8, 0], [40, 0.2, 40], 0.5]]);
    envs.studio = F.makeEnv([['#0a0c12', [0, 0, 0], [40, 24, 40], 0.3], ['#ffffff', [-13, 5, 2], [0.4, 12, 3], 10], ['#ffffff', [13, 6, -4], [0.4, 12, 1.4], 9], ['#ffffff', [0, 11.6, -2], [10, 0.2, 3], 7], ['#ffd21f', [6, -6, 10], [4, 1, 0.4], 2]]);
    F.envs = envs; F.size(F.W, F.H);
    mats.add = pass('uniform sampler2D a;uniform float k;void main(){gl_FragColor=vec4(min(texture2D(a,v).rgb,vec3(60.))*k,1.);}', { a: { value: null }, k: { value: 1 } }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation, transparent: true });
    const T13 = 'vec3 s(vec2 o){return texture2D(a,v+o*p).rgb;}vec3 down(){vec3 A=s(vec2(-2,2)),B=s(vec2(0,2)),C=s(vec2(2,2)),D=s(vec2(-2,0)),E=s(vec2(0)),G=s(vec2(2,0)),H=s(vec2(-2,-2)),I=s(vec2(0,-2)),J=s(vec2(2,-2)),K=s(vec2(-1,1)),L=s(vec2(1,1)),M=s(vec2(-1,-1)),N=s(vec2(1,-1));return E*.125+(A+C+H+J)*.03125+(B+D+G+I)*.0625+(K+L+M+N)*.125;}';
    mats.pre = pass('uniform sampler2D a,ty;uniform vec2 p;uniform float th,tg;' + T13 + 'void main(){vec3 c=down();float l=max(c.r,max(c.g,c.b));float q=clamp(l-th+.35,0.,.7);q=q*q/1.4;c*=max(q,l-th)/max(l,1e-4);vec4 t=texture2D(ty,v);c+=pow(t.rgb/max(t.a,1e-3),vec3(2.2))*t.a*tg;gl_FragColor=vec4(c,1.);}', { a: { value: null }, ty: { value: typeT }, p: { value: new T.Vector2() }, th: { value: 1 }, tg: { value: 0 } });
    mats.down = pass('uniform sampler2D a;uniform vec2 p;' + T13 + 'void main(){gl_FragColor=vec4(down(),1.);}', { a: { value: null }, p: { value: new T.Vector2() } });
    mats.up = pass('uniform sampler2D a;uniform vec2 p;uniform float k;vec3 s(vec2 o){return texture2D(a,v+o*p).rgb;}void main(){vec3 c=s(vec2(0))*4.+(s(vec2(1,0))+s(vec2(-1,0))+s(vec2(0,1))+s(vec2(0,-1)))*2.+s(vec2(1,1))+s(vec2(-1,1))+s(vec2(1,-1))+s(vec2(-1,-1));gl_FragColor=vec4(c/16.*k,1.);}', { a: { value: null }, p: { value: new T.Vector2() }, k: { value: 1 } }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation, transparent: true });
    mats.out = pass(`uniform sampler2D a,b,ty;uniform float ex,bl,gr,vi,sa,ca,fade,seed,warm,sk,pu;uniform vec3 lift,fl;uniform sampler2D st;
      float h(vec2 q){vec3 p=fract(vec3(q.xyx)*.1031+seed);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
      vec3 aces(vec3 c){const mat3 m=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),n=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=m*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);return clamp(n*c,0.,1.);}
      void main(){vec2 d=v-.5;vec2 w=v-d*pu*(1.-dot(d,d));vec3 c=vec3(texture2D(a,w+d*ca).r,texture2D(a,w).g,texture2D(a,w-d*ca).b);c+=texture2D(b,w).rgb*bl+texture2D(st,w).rgb*sk*vec3(1.,.86,.62);c*=ex;c+=fl;
        float r=length(d*vec2(.8,1.));c*=1.-smoothstep(.3,.95,r)*vi;c=aces(c*1.35);c=pow(c,vec3(1./2.2));
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sa);c+=lift*(1.-smoothstep(0.,.45,l));c=mix(c,c*vec3(1.+warm,1.,1.-warm),smoothstep(.3,.9,l));
        vec4 t=texture2D(ty,v);c=mix(c,t.rgb/max(t.a,1e-3),t.a);
        c+=(h(gl_FragCoord.xy)+h(gl_FragCoord.xy+17.3)-1.)*gr*(1.-.55*l);c*=fade;gl_FragColor=vec4(clamp(c,0.,1.),1.);}`,
      { a: { value: null }, b: { value: null }, ty: { value: typeT }, ex: { value: 1 }, bl: { value: 0.07 }, gr: { value: 0.035 }, vi: { value: 0.55 }, sa: { value: 1.06 }, ca: { value: 0.0012 }, fade: { value: 1 }, seed: { value: 0 }, warm: { value: 0.03 }, lift: { value: new T.Vector3(0.006, 0.009, 0.02) }, sk: { value: 0 }, pu: { value: 0 }, fl: { value: new T.Vector3() }, st: { value: null } });
    mats.wide = pass('uniform sampler2D a;uniform float p;void main(){vec3 c=vec3(0.);float w=0.;for(int i=-12;i<=12;i++){float k=exp(-float(i*i)/50.);c+=max(texture2D(a,v+vec2(float(i)*p,0.)).rgb,0.)*k;w+=k;}gl_FragColor=vec4(c/w,1.);}', { a: { value: null }, p: { value: 0 } });
    if (F.build) await F.build();
  };
  F.size = (w, h) => {
    F.W = w; F.H = h; gl.setSize(w, h, false); [rtScene, rtSum, ...bloomRT, ...streakRT].forEach(r => r && r.dispose());
    rtScene = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, colorSpace: T.LinearSRGBColorSpace }); rtSum = new T.WebGLRenderTarget(w, h, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
    try { gl.getContext().getExtension('OES_texture_float_linear') && (rtSum.texture.minFilter = rtSum.texture.magFilter = T.LinearFilter); } catch (e) {}
    bloomRT = []; for (let i = 0, a = w, b = h; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bloomRT.push(new T.WebGLRenderTarget(a, b, { type: T.HalfFloatType, depthBuffer: false })); }
    streakRT = [0, 1].map(() => new T.WebGLRenderTarget(w >> 2, h >> 2, { type: T.HalfFloatType, depthBuffer: false }));
    if (!typeC) { typeC = document.createElement('canvas'); typeX = typeC.getContext('2d'); } typeC.width = w; typeC.height = h; if (typeT) typeT.dispose(); typeT = new T.CanvasTexture(typeC); typeT.premultiplyAlpha = true; typeT.generateMipmaps = false; typeT.minFilter = T.LinearFilter;
    if (mats.pre) { mats.pre.uniforms.ty.value = mats.out.uniforms.ty.value = typeT; }
  };

  /* A look says how a shot is lit and finished. Shots return one from look(t); missing parts use these.
     key/rim: { at:[x,y,z] direction the light comes from, color, power, size (softness, 0 hard .. 1 huge) }
     dome: soft light from all of the sky with real contact shadows. box: [x,y,z,radius] the area that needs shadows. */
  const BASE = { env: 'night', envPower: 1, bg: '#05070d', fog: null, box: [0, 0, 0, 12], key: { at: [5, 9, 6], color: '#ffd9ae', power: 3, size: 0.18 }, dome: { color: '#7f96d8', power: 1.1 }, rim: { at: [-7, 5, -8], color: '#8fb0ff', power: 2.2, size: 0.1 }, exposure: 1, bloom: 0.07, threshold: 1, grain: 0.035, vignette: 0.55, saturation: 1.06, warm: 0.03, fade: 1, typeGlow: 0, ca: 0.0012, flash: null, streak: 0.02, punch: 0 };
  F.BASE = BASE;
  let envScale = -1; const baseEnv = new WeakMap(), setEnv = k => { world.traverse(o => o.material && [].concat(o.material).forEach(m => { if (m.envMapIntensity == null) return; if (!baseEnv.has(m)) baseEnv.set(m, m.envMapIntensity); m.envMapIntensity = baseEnv.get(m) * k; })); envScale = k; };
  const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3();
  function lamp(l, s, box, a, b) {
    l.visible = !!(s && s.power > 0.001); if (!l.visible) return; v1.set(...s.at).normalize(); v2.set(0, 1, 0); if (Math.abs(v1.y) > 0.95) v2.set(1, 0, 0); v3.crossVectors(v1, v2).normalize(); v2.crossVectors(v3, v1); const [x, y] = disc(a, b), z = s.size == null ? 0.15 : s.size; v1.addScaledVector(v3, x * z).addScaledVector(v2, y * z).normalize(); place(l, v1, s, box);
  }
  function place(l, dir, s, box) { l.color.set(s.color || '#ffffff'); l.intensity = s.power; l.target.position.set(box[0], box[1], box[2]); l.position.copy(l.target.position).addScaledVector(dir, box[3] * 3); const c = l.shadow.camera, r = box[3]; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.1; c.far = r * 6; c.updateProjectionMatrix(); } l.target.updateMatrixWorld(); }

  function oneScene(scene, camAt, setAt, lookAt, t, n, dt, frame) {
    gl.setRenderTarget(rtSum); gl.setClearColor(0x000000, 1); gl.clear(); const L = Object.assign({}, BASE, lookAt(t) || {});
    world.background = L.bg ? new T.Color(L.bg) : null; world.fog = L.fog ? new T.Fog(L.fog[0], L.fog[1], L.fog[2]) : null; world.environment = envs[L.env] || L.env; if (Math.abs(envScale - L.envPower) > 1e-4) setEnv(L.envPower);
    for (let i = 0; i < n; i++) {
      const q = frame * 97 + i, s = i + 1; F.sample = n > 1 ? disc(halton(s, 2), halton(s, 3)) : [0, 0]; const tt = t + (n > 1 ? (i + halton(q + 1, 2) * 0.9) / n * dt : 0); setAt(tt); const c = camAt(tt), R = halton;
      /* camera: { at, look, fov, roll (deg), aperture (0 = all sharp, 0.1 soft, 0.3 dreamy), focus (point or distance) } */
      cam.fov = c.fov || 35; cam.aspect = F.W / F.H; cam.near = c.near || 0.3; cam.far = c.far || 400; cam.position.set(...c.at); cam.up.set(0, 1, 0); if (c.up) cam.up.set(...c.up); cam.lookAt(...c.look); if (c.roll) cam.rotateZ(c.roll * Math.PI / 180); cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      let f = c.focus == null ? c.look : c.focus; if (Array.isArray(f)) f = Math.max(0.5, -v1.set(...f).applyMatrix4(cam.matrixWorldInverse).z);
      const P = cam.projectionMatrix.elements, jx = (R(s, 2) + R(s + 7, 2) - 1) * 1.05, jy = (R(s, 3) + R(s + 7, 3) - 1) * 1.05; if (n > 1) { P[8] += jx * 2 / F.W; P[9] += jy * 2 / F.H; }
      if (c.aperture && n > 1) { const [a, b] = disc(R(s, 5), R(s, 7)), ox = a * c.aperture, oy = b * c.aperture; P[8] -= P[0] * ox / f; P[9] -= P[5] * oy / f; cam.translateX(ox); cam.translateY(oy); cam.updateMatrixWorld(); }
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      lamp(key, L.key, L.box, n > 1 ? R(s, 3) : 0, R(s, 5)); lamp(rim, L.rim, L.box, n > 1 ? R(s, 5) : 0, R(s, 2));
      dome.visible = L.dome && L.dome.power > 0.001; if (dome.visible) { const u = n > 1 ? R(s, 2) : 0.2, w = n > 1 ? R(s, 3) : 0.1, [x, z] = disc(u * 0.96, w); v1.set(x, Math.sqrt(1 - Math.min(0.96, x * x + z * z)), z); place(dome, v1, L.dome, L.box); }
      world.updateMatrixWorld(); gl.setRenderTarget(rtScene); gl.setClearColor(0x000000, 1); gl.clear(); gl.render(world, cam);
      gl.autoClear = false; mats.add.uniforms.a.value = rtScene.texture; mats.add.uniforms.k.value = 1 / n; run(mats.add, rtSum); gl.autoClear = true;
    }
    typeX.setTransform(1, 0, 0, 1, 0, 0); typeX.globalAlpha = 1; typeX.clearRect(0, 0, F.W, F.H); return L;
  }
  function develop(L, frame) {
    typeT.needsUpdate = true; const px = (m, r) => m.uniforms.p.value.set(1 / r.width, 1 / r.height);
    mats.pre.uniforms.a.value = rtSum.texture; mats.pre.uniforms.th.value = L.threshold; mats.pre.uniforms.tg.value = L.typeGlow; px(mats.pre, rtSum); run(mats.pre, bloomRT[0]);
    for (let i = 1; i < bloomRT.length; i++) { mats.down.uniforms.a.value = bloomRT[i - 1].texture; px(mats.down, bloomRT[i - 1]); run(mats.down, bloomRT[i]); }
    if (L.streak > 0.001) { mats.wide.uniforms.a.value = bloomRT[1].texture; mats.wide.uniforms.p.value = 0.012; run(mats.wide, streakRT[0]); mats.wide.uniforms.a.value = streakRT[0].texture; mats.wide.uniforms.p.value = 0.035; run(mats.wide, streakRT[1]); }
    gl.autoClear = false; for (let i = bloomRT.length - 1; i > 0; i--) { mats.up.uniforms.a.value = bloomRT[i].texture; px(mats.up, bloomRT[i]); mats.up.uniforms.k.value = 1.0; run(mats.up, bloomRT[i - 1]); } gl.autoClear = true;
    const u = mats.out.uniforms; u.a.value = rtSum.texture; u.b.value = bloomRT[0].texture; u.ex.value = L.exposure; u.bl.value = L.bloom; u.gr.value = L.grain; u.vi.value = L.vignette; u.sa.value = L.saturation; u.warm.value = L.warm; u.fade.value = L.fade; u.ca.value = L.ca; u.sk.value = L.streak; u.pu.value = L.punch; u.st.value = streakRT[1].texture; if (L.flash) { const q = new T.Color(L.flash[0]).multiplyScalar(L.flash[1]); u.fl.value.set(q.r, q.g, q.b); } else u.fl.value.set(0, 0, 0); u.seed.value = (frame * 0.6180339) % 1; run(mats.out, null); gl.setRenderTarget(null);
  }
  let shown = null; F.auto = true;
  F.shotAt = t => F.shots.find(s => t >= s.from - 1e-6 && t < s.to - 1e-6) || F.shots[F.shots.length - 1];
  /* Draw one frame. n = how many passes are averaged (1 quick, 16 preview, 64 final). */
  F.frame = (t, n = 16) => {
    const s = F.shotAt(t), frame = Math.round(t * F.FPS); if (shown !== s) { F.hideAll && F.hideAll(); s.enter && s.enter(); shown = s; envScale = -1; }
    if (n >= 48 && F.auto) { const a = s.cam(t), b = s.cam(Math.min(s.to - 1e-4, t + F.shutter / F.FPS)), d = q => { const v = q.look.map((x, i) => x - q.at[i]), l = Math.hypot(...v); return [v.map(x => x / l), l]; }, [p, m] = d(a), [q] = d(b), ang = Math.hypot(...p.map((x, i) => x - q[i])), mv = Math.hypot(...a.at.map((x, i) => x - b.at[i])) / Math.min(m, 9), px = (ang + mv) / (a.fov * Math.PI / 180) * F.H; n = Math.round(Math.min(F.maxPasses || 200, Math.max(n, px / 3))); } F.passes = n;
    const L = oneScene(world, x => s.cam(x), x => s.set && s.set(x), x => s.look ? s.look(x) : null, t, n, Math.min(F.shutter / F.FPS, Math.max(0, s.to - t - 1e-4)), frame); if (F.drawType) F.drawType(typeX, F.W, F.H, t); if (F.overlay) { typeX.setTransform(1, 0, 0, 1, 0, 0); typeX.globalAlpha = 1; F.overlay(typeX, F.W, F.H, t); } develop(L, frame);
  };
  /* Look at one part on its own: Film.demos.name = { build() returns object, set(t), cam(t), look(t), draw(ctx,W,H,t) } */
  F.demo = (name, t = 0, n = 16) => { const d = F.demos[name]; if (shown !== d) { F.hideAll && F.hideAll(); world.children.slice().forEach(o => { if (o.userData.demo) world.remove(o); }); if (d.build) { const g = d.group || (d.group = d.build()); g.userData.demo = true; g.visible = true; world.add(g); } shown = d; envScale = -1; } const L = oneScene(world, x => d.cam ? d.cam(x) : { at: [9, 7, 12], look: [0, 0, 0], fov: 28 }, x => d.set && d.set(x), x => d.look ? d.look(x) : { env: 'studio' }, t, n, F.shutter / F.FPS, Math.round(t * F.FPS)); if (d.draw) d.draw(typeX, F.W, F.H, t); develop(L, Math.round(t * F.FPS)); return 'drawn'; };
  F.sync = () => { const c = gl.getContext(), b = new Uint8Array(4); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, b); };
  /* Many moments on one page, to judge pacing. Click-free: take a screenshot after. */
  F.sheet = async (times, n = 8, cols = 7, name) => { sheetC && sheetC.remove(); const c = sheetC = document.createElement('canvas'), w = Math.floor(innerWidth / cols), h = Math.round(w * F.H / F.W); c.width = innerWidth * 2; c.height = Math.ceil(times.length / cols) * h * 2; c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;z-index:9;background:#000'; document.body.append(c); const x = c.getContext('2d'); for (let i = 0; i < times.length; i++) { name ? F.demo(name, times[i], n) : F.frame(times[i], n); x.drawImage(F.canvas, (i % cols) * w * 2, Math.floor(i / cols) * h * 2, w * 2, h * 2); x.fillStyle = '#fff'; x.font = '20px monospace'; x.fillText(times[i].toFixed(2), (i % cols) * w * 2 + 6, Math.floor(i / cols) * h * 2 + 22); await new Promise(r => setTimeout(r, 0)); } return 'ok'; };
  F.unsheet = () => sheetC && sheetC.remove();
  F.save = name => new Promise(r => { F.sync(); F.canvas.toBlob(b => { drop(b, name + '.png'); r(b.size); }); });
  const drop = (b, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  F.drop = drop;
  /* Film a stretch and save it as raw H.264. Runs on its own: watch Film.progress. */
  F.shoot = async (a, b, n, name, mbps = 60) => {
    const f0 = Math.round(a * F.FPS), f1 = Math.round(b * F.FPS), out = [], t0 = performance.now(); let bad = null; F.progress = { name, done: 0, of: f1 - f0 };
    const enc = new VideoEncoder({ output: c => { const d = new Uint8Array(c.byteLength); c.copyTo(d); out.push(d); }, error: e => (bad = e) });
    enc.configure({ codec: 'avc1.640034', width: F.W, height: F.H, bitrate: mbps * 1e6, framerate: F.FPS, latencyMode: 'quality', avc: { format: 'annexb' } });
    for (let f = f0; f < f1; f++) { if (bad || F.stop) break; F.frame(f / F.FPS, n); F.sync(); const v = new VideoFrame(F.canvas, { timestamp: (f - f0) * 1e6 / F.FPS, duration: 1e6 / F.FPS }); enc.encode(v, { keyFrame: (f - f0) % 30 === 0 }); v.close(); F.progress.done = f - f0 + 1; while (enc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 2)); await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); }
    await enc.flush(); enc.close(); F.stop = false; const blob = new Blob(out, { type: 'video/h264' }); drop(blob, name + '.h264'); F.progress = { name, done: 'saved', mb: +(blob.size / 1e6).toFixed(1), sec: +((performance.now() - t0) / 1000).toFixed(1), error: bad && bad.message }; return F.progress;
  };
}
