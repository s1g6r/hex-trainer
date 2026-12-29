/* The tile: smoked glass over a light, a machined frame, and everything inside it.
   Film.makeTile() -> { group, set({ on, color, press, explode, layers, spin }), layerObjs: the seven layer groups, top first }. Origin: bottom centre of the closed tile. */
{
  const F = Film, T = F.T, PI = Math.PI, AP = 1.7 * Math.sqrt(3) / 2, RND = 0.5;   // AP: centre to flat side
  const LIFT = [6.95, 5.75, 4.5, 3.3, 2.1, 1.02, 0];                                // how far each layer rises when fully open
  const GD = 0.095, GT = 0.34, GB = 0.236, CROWN = 0.012, DD = 0.225;               // glass inset, top, bottom, crown; diffuser inset

  /* ---------- shapes ---------- */
  /* rounded polygon outline, moved inwards by d. Corners given counter-clockwise in (x,z). */
  const HEX = Array.from({ length: 6 }, (_, i) => [Math.cos(i * PI / 3 + PI / 6) * 1.7, Math.sin(i * PI / 3 + PI / 6) * 1.7]);
  const outline = (P, r, seg = 14) => {
    const n = P.length, C = P.map((p, i) => {
      const a = P[(i + n - 1) % n], b = P[(i + 1) % n], e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]], l1 = Math.hypot(...e1), l2 = Math.hypot(...e2);
      const n1 = [e1[1] / l1, -e1[0] / l1], n2 = [e2[1] / l2, -e2[0] / l2], k = 1 / (1 + n1[0] * n2[0] + n1[1] * n2[1]); return { p, n1, n2, m: [(n1[0] + n2[0]) * k, (n1[1] + n2[1]) * k] };
    });
    return d => { const o = [], q = Math.max(r - d, 0.0001), s = d + q; C.forEach(c => { const x = c.p[0] - c.m[0] * s, z = c.p[1] - c.m[1] * s, a0 = Math.atan2(c.n1[1], c.n1[0]); let a1 = Math.atan2(c.n2[1], c.n2[0]); if (a1 < a0) a1 += PI * 2; for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, nx = Math.cos(a), nz = Math.sin(a); o.push([x + nx * q, z + nz * q, nx, nz]); } }); return o; };
  };
  const hexOut = outline(HEX, RND), rectOut = (w, h, r) => outline([[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]], r, 8);
  /* side view [[inset, y, corner radius], ...] with the corners rounded off */
  const prof = (p, closed) => { const o = [], n = p.length; p.forEach((c, i) => { const r = c[2] || 0, a = p[(i + n - 1) % n], b = p[(i + 1) % n]; if (!r || (!closed && (i === 0 || i === n - 1))) return o.push([c[0], c[1]]); const la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]), ka = Math.min(r, la * 0.5) / la, kb = Math.min(r, lb * 0.5) / lb, A = [c[0] + (a[0] - c[0]) * ka, c[1] + (a[1] - c[1]) * ka], B = [c[0] + (b[0] - c[0]) * kb, c[1] + (b[1] - c[1]) * kb]; for (let j = 0; j <= 6; j++) { const t = j / 6, u = 1 - t; o.push([u * u * A[0] + 2 * u * t * c[0] + t * t * B[0], u * u * A[1] + 2 * u * t * c[1] + t * t * B[1]]); } }); if (closed) o.push(o[0].slice()); return o; };
  /* sweep the side view round the outline: up the outside, then inwards over the top */
  const loft = (out, pr) => {
    const segN = [], m = pr.length; for (let j = 0; j < m - 1; j++) { const to = pr[j][0] - pr[j + 1][0], ty = pr[j + 1][1] - pr[j][1], l = Math.hypot(to, ty) || 1; segN.push([ty / l, -to / l, l]); }
    const loop = Math.hypot(pr[0][0] - pr[m - 1][0], pr[0][1] - pr[m - 1][1]) < 1e-6;
    const vn = (j, s) => { const a = segN[s], b = segN[j === s ? (j ? s - 1 : loop ? m - 2 : s) : (j < m - 1 ? s + 1 : loop ? 0 : s)]; if (a[0] * b[0] + a[1] * b[1] < 0.8) return a; const x = a[0] * a[2] + b[0] * b[2], y = a[1] * a[2] + b[1] * b[2], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const pos = [], nor = [], idx = [];
    for (let s = 0; s < m - 1; s++) { if (segN[s][2] < 1e-7) continue; const base = pos.length / 3; let k = 0; [s, s + 1].forEach(j => { const c = out(pr[j][0]), nn = vn(j, s); k = c.length; c.forEach(v => { pos.push(v[0], pr[j][1], v[1]); nor.push(v[2] * nn[0], nn[1], v[3] * nn[0]); }); }); for (let i = 0; i < k; i++) { const a = base + i, b = base + (i + 1) % k; idx.push(a, a + k, b, b, a + k, b + k); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); planar(g); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) < 0.5) u.setXY(i, (n.getX(i) * p.getZ(i) - n.getZ(i) * p.getX(i)) / 3.4 + 0.5, p.getY(i) / 3.4 + 0.5); return g;
  };
  const planar = (g, sx = 3.4, sz = 3.4) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / sx + 0.5, 0.5 - p.getZ(i) / sz); return g; };
  const planarTop = (g, sx, sz) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) >= 0.5) u.setXY(i, p.getX(i) / sx + 0.5, 0.5 - p.getZ(i) / sz); return g; };
  const at = (g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')); m.setPosition(x, y, z); return g.clone().applyMatrix4(m); };
  const fuse = L => { let n = 0, k = 0; L.forEach(g => { n += g.attributes.position.count; k += g.index ? g.index.count : g.attributes.position.count; }); const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(k); let a = 0, b = 0; L.forEach(g => { const c = g.attributes.position.count; P.set(g.attributes.position.array, a * 3); N.set(g.attributes.normal.array, a * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, a * 2); if (g.index) for (let i = 0; i < g.index.count; i++) I[b++] = g.index.array[i] + a; else for (let i = 0; i < c; i++) I[b++] = a + i; a += c; }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1)); return g; };
  const box = (w, h, d, b = 0.006, r = Math.min(w, d) * 0.12) => loft(rectOut(w, d, r), prof([[0, 0], [0, h, b], [Math.min(w, d) / 2, h]]));       // sits on y=0, rounded top
  const roundPath = (P, r, S = new T.Path()) => { const n = P.length; P.forEach((c, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]), ka = Math.min(r, la / 2) / la, kb = Math.min(r, lb / 2) / lb, A = [c[0] + (a[0] - c[0]) * ka, c[1] + (a[1] - c[1]) * ka], B = [c[0] + (b[0] - c[0]) * kb, c[1] + (b[1] - c[1]) * kb]; i ? S.lineTo(...A) : S.moveTo(...A); S.quadraticCurveTo(c[0], c[1], B[0], B[1]); }); S.closePath(); return S; };
  const hexShape = (d, seg = 10) => { const p = outline(HEX, RND, seg)(d); return new T.Shape(p.map(v => new T.Vector2(v[0], v[1]))); };
  const cut = (shape, h, b) => planar(F.slab(shape, h, b, 3));
  const wire = (pts, r, n = 40) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'catmullrom', 0.5), n, r, 8);
  const ringPos = (d, n) => { const o = hexOut(d), L = [0]; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; L.push(L[i] + Math.hypot(a[0] - b[0], a[1] - b[1])); } return Array.from({ length: n }, (_, k) => { const s = (k + 0.5) / n * L[o.length]; let i = 0; while (L[i + 1] < s) i++; const a = o[i], b = o[(i + 1) % o.length], f = (s - L[i]) / (L[i + 1] - L[i] || 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(a[3] + b[3], a[2] + b[2])]; }); };

  /* ---------- shader pieces ---------- */
  const GL = `
    varying vec3 vP,vN3,vE; uniform vec3 uG; uniform float uDy,uK; uniform mat3 normalMatrix;
    float hx(vec2 p){p=abs(p);return max(p.x,p.x*.5+p.y*.8660254);}
    float sdH(vec2 p,float a,float r){p=abs(p).yx;float R=a-r;vec3 k=vec3(-.8660254,.5,.57735027);p-=2.*min(dot(k.xy,p),0.)*k.xy;p-=vec2(clamp(p.x,-k.z*R,k.z*R),R);return length(p)*sign(p.y)-r;}
    vec4 hc(vec2 p){const vec2 s=vec2(1.,1.7320508);vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5,g=dot(a,a)<dot(b,b)?a:b;return vec4(g,p-g);}
    float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
    /* the light that comes off the diffuser at a point, 0..1 at the core */
    float glowP(vec2 p,float tight){float r=mix(length(p),hx(p)*1.06,.45);float w=mix(.78,.6,tight);return .27+.3*exp(-r*r/(w*w*2.6))+.62*exp(-r*r/(w*w*.45));}
  `;
  const noPoint = T.ShaderChunk.lights_fragment_begin.replace('( NUM_POINT_LIGHTS > 0 )', '( 0 > 1 )'), touch = { 'tile-frame': 1, 'tile-floor': 1, 'tile-foot': 1 };   // lamps above lit tiles must not streak across glossy parts
  const hook = (m, key, U, frag) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vN3,vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vN3=normal;vE=transpose(mat3(modelMatrix))*(cameraPosition-(modelMatrix*vec4(position,1.)).xyz);'); let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GL + (frag.head || '')); for (const k in frag) if (k !== 'head') f = f.replace('#include <' + k + '>', frag[k].includes('@') ? frag[k].replace('@', '#include <' + k + '>') : '#include <' + k + '>\n' + frag[k]); if (!touch[key]) f = f.replace('#include <lights_fragment_begin>', noPoint); s.fragmentShader = f; }; m.customProgramCacheKey = () => key; return m; };
  /* any part under the diffuser: lit by it, and mirrors it */
  const under = `{ vec3 N=normalize(vN3),V=normalize(vE); N=normalize(transpose(normalMatrix)*normal); float h=max(uDy-vP.y,.06),rr=dot(vP.xz,vP.xz),a2=1.7;
      float ff=a2/(a2+h*h+max(rr-.35,0.)*1.5); vec3 Lv=normalize(vec3(-vP.x*.55,h,-vP.z*.55)); float nl=max(dot(N,Lv),0.)*.9+.1*max(N.y+.4,0.);
      outgoingLight+=uG*uK*diffuseColor.rgb*(1.-metalnessFactor*.5)*ff*nl*1.7;
      vec3 R=reflect(-V,N); if(R.y>.02){ vec2 q=vP.xz+R.xz*(h/R.y); float sp=.05+roughnessFactor*min(h,2.)*.9; float m=smoothstep(sp,-sp,sdH(q,1.25,.3)); vec3 F0=mix(vec3(.045),diffuseColor.rgb,metalnessFactor); float fr=pow(clamp(1.-dot(N,V),0.,1.),5.); outgoingLight+=uG*uK*m*(.35+.65*glowP(q,0.))*(F0+(1.-F0)*fr*.7*(1.-roughnessFactor))*(1.-roughnessFactor*.55)*(1./(1.+h*.12)); }
      /* studio edge light, only when the tile is opened up: one strip behind and above, one low from the left */
      if(uE>0.){ vec2 a=normalize(V.xz+1e-5); vec3 F0=mix(vec3(.05),diffuseColor.rgb,metalnessFactor),L1=normalize(vec3(-a.x*.8,.75,-a.y*.8)),L2=normalize(vec3(a.x*.35-a.y*.95,.32,a.y*.35+a.x*.95)); float ex=mix(260.,10.,sqrt(roughnessFactor)),s1=pow(max(dot(N,normalize(L1+V)),0.),ex),s2=pow(max(dot(N,normalize(L2+V)),0.),ex*.6);
        outgoingLight+=uE*(vec3(.8,.9,1.1)*(F0*s1*1.5+diffuseColor.rgb*(1.-metalnessFactor*.85)*max(dot(N,L1),0.)*.16)+vec3(1.1,.95,.78)*(F0*s2*1.3+diffuseColor.rgb*(1.-metalnessFactor*.85)*max(dot(N,L2),0.)*.3)); } }`;

  /* ---------- everything that all tiles share, made once ---------- */
  let S = null;
  const paintSurfaces = () => {
    const tex = {};
    /* packed maps: red = height, green = roughness, blue = metal */
    tex.smudge = F.paint(1024, 1024, (c, w) => { const r = F.rng(77); c.fillStyle = 'rgb(128,30,0)'; c.fillRect(0, 0, w, w); for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * w, s = 40 + r() * 170, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, `rgba(128,${70 + r() * 40},0,.13)`); g.addColorStop(1, 'rgba(128,40,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); } for (let k = 0; k < 7; k++) { const x = 250 + r() * 520, y = 250 + r() * 520, a = r() * 6; c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 17, 24, 0, 0, 7); c.clip(); c.lineWidth = 1.3; c.strokeStyle = 'rgba(128,120,0,.32)'; for (let i = 1; i < 16; i++) { c.beginPath(); c.ellipse(2, 6, i * 2.3, i * 3.1, 0.2, 0, 7); c.stroke(); } c.restore(); } c.lineWidth = 0.7; for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(128,120,0,${0.05 + r() * 0.12})`; c.beginPath(); const x = r() * w, y = r() * w, a = r() * 6, l = 20 + r() * 140; c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l / 2 + r() * 10, y + Math.sin(a) * l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } }, { srgb: false });
    tex.brush = F.paint(2048, 2048, (c, w) => { const r = F.rng(5); c.fillStyle = 'rgb(128,95,255)'; c.fillRect(0, 0, w, w); for (let i = 0; i < 26000; i++) { const y = r() * w, x = r() * w * 1.3 - w * 0.3, l = 80 + r() * 900, k = r(); c.fillStyle = `rgba(${k > 0.5 ? 200 : 60},${60 + r() * 110 | 0},255,${0.05 + r() * 0.13})`; c.fillRect(x, y, l, 0.6 + r() * 1.3); } }, { srgb: false });
    tex.grain = F.paint(512, 512, (c, w) => { const r = F.rng(9), d = c.createImageData(w, w); for (let i = 0; i < w * w; i++) { const v = 128 + (r() + r() + r() - 1.5) * 70; d.data[i * 4] = v; d.data[i * 4 + 1] = 190 + (r() - 0.5) * 60; d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = 255; } c.putImageData(d, 0, 0); }, { srgb: false, repeat: [7, 7] });
    tex.foil = F.paint(1024, 1024, (c, w) => { const r = F.rng(31); c.fillStyle = 'rgb(128,78,255)'; c.fillRect(0, 0, w, w); const crease = (n, near, A, blur) => { c.filter = `blur(${blur}px)`; for (let i = 0; i < n; i++) { let x = r() * w, y = r() * w; const e = Math.min(x, y, w - x, w - y) / w; if (near && e > 0.05 + r() * 0.16) continue; const s = 40 + r() * (near ? 120 : 220), a = r() * 7, X = Math.cos(a) * s, Y = Math.sin(a) * s, k = 0.25 + r() * 0.5, g = c.createLinearGradient(x - Y * k, y + X * k, x + Y * k, y - X * k), v = r() > 0.5 ? 240 : 16; g.addColorStop(0, `rgba(${v},90,255,0)`); g.addColorStop(0.48, `rgba(${v},${80 + r() * 50 | 0},255,${A})`); g.addColorStop(0.56, `rgba(${256 - v},80,255,${A * 0.5})`); g.addColorStop(1, `rgba(${256 - v},80,255,0)`); c.fillStyle = g; c.beginPath(); c.moveTo(x - X, y - Y); c.lineTo(x - Y * k, y + X * k); c.lineTo(x + X, y + Y); c.lineTo(x + Y * k, y - X * k); c.fill(); } }; crease(90, 0, 0.12, 5); crease(1500, 1, 0.3, 2.2); crease(60, 0, 0.12, 2); c.filter = 'none'; }, { srgb: false });
    tex.gauge = F.paint(256, 512, (c, w, h) => { c.fillStyle = '#b9b19c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6d4d12'; c.fillStyle = '#6d4d12'; c.lineWidth = 7; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i < 13; i++) { const x = 44 + i * 14; c.lineTo(x, i % 2 ? 330 : 60); c.lineTo(x, i % 2 ? 60 : 330); } c.stroke(); c.fillRect(40, 372, 66, 84); c.fillRect(150, 372, 66, 84); c.fillRect(40, 320, 9, 60); c.fillRect(207, 320, 9, 60); c.strokeStyle = 'rgba(60,45,20,.5)'; c.lineWidth = 3; c.strokeRect(14, 24, w - 28, h - 48); });
    return tex;
  };

  /* circuit board: place the parts, then let traces wander out from every pin until they meet something */
  const planBoard = () => {
    const r = F.rng(1234), N = 220, U = 3.4 / N, grid = new Uint8Array(N * N), cell = v => Math.floor((v / 3.4 + 0.5) * N), W = i => (i + 0.5) * U - 1.7;
    const inside = (x, z, d) => { const ax = Math.abs(x), az = Math.abs(z); return Math.max(ax, ax * 0.5 + az * 0.8660254) < AP - d; };
    const mark = (x, z, w, h, v = 1) => { for (let i = cell(x - w / 2); i <= cell(x + w / 2); i++) for (let j = cell(z - h / 2); j <= cell(z + h / 2); j++) if (i >= 0 && j >= 0 && i < N && j < N) grid[j * N + i] = v; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (!inside(W(i), W(j), 0.26) ) grid[j * N + i] = 1;
    const parts = [], big = [['can', -0.46, -0.52, 0.8, 0.58], ['qfp', 0.42, 0.12, 0.46, 0.46], ['ic', -0.62, 0.32, 0.26, 0.34], ['ic', -0.62, 0.84, 0.26, 0.34], ['ic', 0.86, -0.42, 0.24, 0.3], ['coil', 0.78, 0.74, 0.25, 0.25], ['coil2', 0.42, 0.84, 0.2, 0.2], ['xtal', 0.42, -0.4, 0.22, 0.13], ['jst', -0.02, 1.16, 0.42, 0.16], ['fpc', -1.12, -0.02, 0.13, 0.52], ['jst2', 1.12, 0.12, 0.14, 0.38], ['cap', -0.12, 0.42, 0.17, 0.17], ['cap', -0.12, 0.64, 0.17, 0.17]];
    big.forEach(b => { parts.push(b); mark(b[1], b[2], b[3] + 0.02, b[4] + 0.02); });
    const screws = Array.from({ length: 6 }, (_, i) => { const a = i * PI / 3 + PI / 6; return [Math.cos(a) * 1.33, Math.sin(a) * 1.33]; }); screws.forEach(s => mark(s[0], s[1], 0.17, 0.17));
    mark(-0.1, -1.16, 0.95, 0.3);                                             // clear space for the antenna
    const smallAt = [], free = (x, z, w, h) => { for (let i = cell(x - w / 2); i <= cell(x + w / 2); i++) for (let j = cell(z - h / 2); j <= cell(z + h / 2); j++) if (grid[j * N + i]) return false; return true; };
    /* small parts in tidy rows beside the big ones */
    const rows = [[0.42, -0.2, 6, 0.075, 0], [0.42, 0.46, 6, 0.075, 0], [0.76, 0.12, 5, 0.085, 1], [0.12, 0.08, 5, 0.085, 1], [-0.62, 0.59, 4, 0.075, 0], [-0.36, 0.34, 4, 0.085, 1], [-0.36, 0.84, 4, 0.085, 1], [0.08, -0.62, 6, 0.08, 1], [0.86, -0.16, 4, 0.075, 0], [0.62, -0.6, 4, 0.08, 1], [-0.9, 0.4, 5, 0.085, 1], [-0.46, -0.13, 7, 0.08, 0], [0.62, 0.64, 3, 0.085, 1], [-0.86, -0.98 + 0.62, 0, 0.08, 1], [0.2, 0.86, 4, 0.08, 1], [0.76, -0.84, 4, 0.08, 0], [0.38, -0.8, 5, 0.08, 1]];
    rows.forEach(([x, z, n, p, v]) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * p, X = v ? x : x + o, Z = v ? z + o : z, k = r(); if (free(X, Z, v ? 0.08 : 0.05, v ? 0.05 : 0.08) && inside(X, Z, 0.3)) { smallAt.push([X, Z, v ? 0 : PI / 2, k > 0.9 ? 0 : k > 0.42 ? 1 : 2]); mark(X, Z, v ? 0.075 : 0.05, v ? 0.05 : 0.075); } } });
    /* pins */
    const pins = [], q = (x, z, dx, dz) => pins.push([x, z, dx, dz]);
    for (let i = 0; i < 12; i++) { const o = (i - 5.5) * 0.0335; q(0.42 + o, 0.12 - 0.26, 0, -1); q(0.42 + o, 0.12 + 0.26, 0, 1); q(0.42 - 0.26, 0.12 + o, -1, 0); q(0.42 + 0.26, 0.12 + o, 1, 0); }
    parts.filter(p => p[0] === 'ic').forEach(p => { for (let i = 0; i < 6; i++) { const o = (i - 2.5) * 0.05; q(p[1] - 0.16, p[2] + o, -1, 0); q(p[1] + 0.16, p[2] + o, 1, 0); } });
    for (let i = 0; i < 14; i++) q(-0.46 + (i - 6.5) * 0.05, -0.2, 0, 1); for (let i = 0; i < 9; i++) { q(-0.03, -0.52 + (i - 4) * 0.055, 1, 0); q(-0.89, -0.52 + (i - 4) * 0.055, -1, 0); }
    for (let i = 0; i < 12; i++) q(-1.02, -0.02 + (i - 5.5) * 0.04, 1, 0); for (let i = 0; i < 6; i++) q(1.02, 0.12 + (i - 2.5) * 0.055, -1, 0); for (let i = 0; i < 6; i++) q(-0.02 + (i - 2.5) * 0.06, 1.05, 0, -1);
    smallAt.forEach(s => { const c = Math.cos(s[2]), k = Math.abs(Math.sin(s[2])); q(s[0] + (c > 0.5 ? 0.055 : 0), s[1] + k * 0.055, c > 0.5 ? 1 : 0, k > 0.5 ? 1 : 0); q(s[0] - (c > 0.5 ? 0.055 : 0), s[1] - k * 0.055, c > 0.5 ? -1 : 0, k > 0.5 ? -1 : 0); });
    for (let i = 0; i < 260; i++) { const x = (r() - 0.5) * 2.7, z = (r() - 0.5) * 3, a = Math.floor(r() * 8) * PI / 4; if (free(x, z, 0.04, 0.04)) q(x, z, Math.round(Math.cos(a)), Math.round(Math.sin(a))); }
    const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], traces = [];
    pins.forEach((p, n) => { let i = cell(p[0]), j = cell(p[1]), d = D.findIndex(e => e[0] === p[2] && e[1] === p[3]); const path = [[p[0], p[1]]], group = F.rng(1 + Math.floor(n / 6) * 97 + 3), turn = group() > 0.5 ? 1 : 7, first = 2 + Math.floor(group() * 5); let left = first, len = 0, leg = 0, goal = 14 + Math.floor(r() * 60); const ok = (a, b) => a > 0 && b > 0 && a < N && b < N && !grid[b * N + a]; const mine = [];
      while (len < goal) { if (left <= 0) { leg++; const nd = (d + (leg % 2 ? turn : 8 - turn)) % 8; d = nd; left = 5 + Math.floor(group() * 16); path.push([W(i), W(j)]); } let [a, b] = D[d]; if (!ok(i + a, j + b) || (a && b && (!ok(i + a, j) && !ok(i, j + b)))) { const alt = [(d + 1) % 8, (d + 7) % 8].find(e => ok(i + D[e][0], j + D[e][1])); if (alt == null || len < 1) break; path.push([W(i), W(j)]); d = alt;[a, b] = D[d]; left = 4 + Math.floor(r() * 10); } i += a; j += b; mine.push(j * N + i); len++; left--; }
      mine.forEach(k => grid[k] = 1); path.push([W(i), W(j)]); if (len > 3) traces.push({ path, wide: r() > 0.93 }); });
    return { parts, smallAt, screws, traces };
  };
  const paintBoard = B => {
    const Q = 2048, X = v => (v / 3.4 + 0.5) * Q, L = v => v / 3.4 * Q;
    const draw = (c, kind) => { /* kind 0 = colour, 1 = packed height/roughness/metal */
      const col = (a, b) => kind ? b : a, mask = col('#10224f', 'rgb(110,88,0)'), gold = col('#f0b54a', 'rgb(190,72,255)'), sunk = col('#25427f', 'rgb(170,82,0)'), silk = col('#cfc8b6', 'rgb(150,170,0)'); c.fillStyle = mask; c.fillRect(0, 0, Q, Q); c.lineCap = c.lineJoin = 'round';
      const r = F.rng(8); c.fillStyle = col('#142a5e', 'rgb(135,86,0)');   // copper pour under the solder mask
      [[-1.3, 0.1, 0.8, 1.2], [0.1, -1.5, 1.2, 0.75], [0.55, 0.3, 0.8, 1.1], [-0.5, 0.7, 0.7, 0.8], [0.05, -0.35, 0.25, 0.7]].forEach(a => { c.beginPath(); c.roundRect(X(a[0]), X(a[1]), L(a[2]), L(a[3]), 30); c.fill(); });
      const line = (t, w, s) => { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); t.path.forEach((p, i) => i ? c.lineTo(X(p[0]), X(p[1])) : c.moveTo(X(p[0]), X(p[1]))); c.stroke(); };
      B.traces.forEach((t, i) => { t.gold = i % 5 < 3; line(t, t.wide ? 15 : 9, mask); }); B.traces.forEach(t => line(t, t.wide ? 10 : 4.4, t.gold ? gold : sunk));
      B.traces.forEach(t => { const p = t.path[t.path.length - 1]; c.fillStyle = gold; c.beginPath(); c.arc(X(p[0]), X(p[1]), 7.4, 0, 7); c.fill(); c.fillStyle = col('#05070d', 'rgb(20,160,0)'); c.beginPath(); c.arc(X(p[0]), X(p[1]), 3.1, 0, 7); c.fill(); });
      /* antenna */
      c.strokeStyle = gold; c.lineWidth = 13; c.lineJoin = 'miter'; c.beginPath(); c.moveTo(X(-0.46), X(-0.84)); c.lineTo(X(-0.46), X(-1.02)); for (let i = 0; i < 9; i++) { const x = -0.46 + i * 0.085; c.lineTo(X(x), X(i % 2 ? -1.06 : -1.24)); c.lineTo(X(x + 0.085), X(i % 2 ? -1.06 : -1.24)); } c.stroke(); c.lineJoin = 'round';
      /* pads and outlines */
      const pad = (x, z, w, h) => { c.fillStyle = gold; c.beginPath(); c.roundRect(X(x - w / 2), X(z - h / 2), L(w), L(h), 5); c.fill(); };
      B.smallAt.forEach(s => { const v = Math.cos(s[2]) > 0.5; [-1, 1].forEach(k => pad(s[0] + (v ? k * 0.03 : 0), s[1] + (v ? 0 : k * 0.03), v ? 0.03 : 0.036, v ? 0.036 : 0.03)); });
      B.parts.forEach(p => { const [k, x, z, w, h] = p; c.strokeStyle = silk; c.lineWidth = 3.2; if (k === 'can') { pad(x, z, w + 0.05, h + 0.05); return; } if (k === 'ic') for (let i = 0; i < 6; i++) { const o = (i - 2.5) * 0.05; pad(x - w * 0.62, z + o, 0.06, 0.03); pad(x + w * 0.62, z + o, 0.06, 0.03); } if (k === 'qfp') for (let i = 0; i < 12; i++) { const o = (i - 5.5) * 0.0335; pad(x + o, z - 0.255, 0.02, 0.05); pad(x + o, z + 0.255, 0.02, 0.05); pad(x - 0.255, z + o, 0.05, 0.02); pad(x + 0.255, z + o, 0.05, 0.02); } const m = k === 'qfp' ? 0.1 : k === 'ic' ? 0.14 : 0.05; c.beginPath(); c.roundRect(X(x - w / 2 - m / 2), X(z - h / 2 - (k === 'ic' ? 0.02 : m / 2)), L(w + m), L(h + (k === 'ic' ? 0.04 : m)), 6); c.stroke(); c.fillStyle = silk; c.beginPath(); c.arc(X(x - w / 2 - m / 2 - 0.02), X(z - h / 2 - 0.02), 4.5, 0, 7); c.fill(); });
      B.screws.forEach(s => { c.fillStyle = gold; c.beginPath(); c.arc(X(s[0]), X(s[1]), L(0.075), 0, 7); c.fill(); });
      c.strokeStyle = gold; c.lineWidth = L(0.028); c.beginPath(); hexOut(0.175).forEach((p, i) => i ? c.lineTo(X(p[0]), X(p[1])) : c.moveTo(X(p[0]), X(p[1]))); c.closePath(); c.stroke();
      ringPos(0.175, 90).forEach(p => { c.fillStyle = col('#05070d', 'rgb(20,160,0)'); c.beginPath(); c.arc(X(p[0]), X(p[1]), 3.4, 0, 7); c.fill(); });
      if (!kind) for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(190,205,240,${r() * 0.05})`; c.fillRect(r() * Q, r() * Q, 1 + r() * 2, 1 + r() * 2); }
    };
    return [F.paint(Q, Q, c => draw(c, 0)), F.paint(Q, Q, c => draw(c, 1), { srgb: false })];
  };

  const build = () => {
    const G = {}, tex = paintSurfaces(), B = planBoard(), [bc, bm] = paintBoard(B); tex.board = bc; tex.boardM = bm;
    const crown = d => GT - CROWN * Math.pow(1 - Math.min(1, d / (AP - GD)), 2), flat = AP - 1e-4;
    /* screw: round head with a six-sided socket */
    const head = new T.Shape(); head.absarc(0, 0, 0.034, 0, PI * 2); const soc = new T.Path(); for (let i = 0; i < 6; i++) { const a = i * PI / 3; i ? soc.lineTo(Math.cos(a) * 0.016, Math.sin(a) * 0.016) : soc.moveTo(0.016, 0); } soc.closePath(); head.holes.push(soc);
    const screw = fuse([F.slab(head, 0.022, 0.005, 3), new T.CylinderGeometry(0.02, 0.02, 0.004, 12).translate(0, 0.004, 0), new T.RingGeometry(0.036, 0.058, 28).rotateX(-PI / 2).translate(0, 0.001, 0)]);

    /* 1 glass: soft lower edge, polished chamfer, slight crown */
    { const p = [[AP - GD, GB], [0.022, GB], [0.006, GB + 0.006], [0, GB + 0.016], [0, crown(0) - 0.02], [0.0015, crown(0) - 0.0165], [0.018, crown(0.018) - 0.0012], [0.0215, crown(0.0215)]]; for (let i = 1; i <= 16; i++) { const d = 0.0215 + (AP - GD - 0.0215) * Math.pow(i / 16, 1.4); p.push([d, crown(d)]); } const o = d => hexOut(Math.min(flat, d + GD)); G.glass = loft(o, p); 
      const c = 0.055, w = 0.0105; G.line = loft(o, [[c - w, crown(c) - 0.003], [c - w, crown(c) + 0.0002], [c - w * 0.55, crown(c) + 0.0016], [c, crown(c) + 0.002], [c + w * 0.55, crown(c) + 0.0016], [c + w, crown(c) + 0.0002], [c + w, crown(c) - 0.003]]); }
    /* 2 diffuser over a ring of lights */
    G.diff = loft(hexOut, prof([[flat, 0.215], [DD, 0.215, 0.008], [DD, 0.249, 0.01], [flat, 0.249]]));
    { const ring = new T.Shape(hexOut(0.088).map(v => new T.Vector2(v[0], v[1]))); ring.holes.push(new T.Path(hexOut(0.29).reverse().map(v => new T.Vector2(v[0], v[1])))); G.carrier = cut(ring, 0.012, 0.003).translate(0, 0.192, 0);
      const L = ringPos(0.16, 42), pk = box(0.052, 0.022, 0.07, 0.003, 0.006), wd = box(0.034, 0.003, 0.05, 0.001, 0.012), pd = box(0.022, 0.0016, 0.05, 0.0005, 0.003), res = box(0.022, 0.012, 0.04, 0.002, 0.003); G.ledPk = fuse(L.map(p => at(pk, p[0], 0.204, p[1], -p[2]))); G.ledWin = fuse(L.map(p => at(wd, p[0], 0.2255, p[1], -p[2]))); G.ledPad = fuse(ringPos(0.22, 84).map(p => at(pd, p[0], 0.2038, p[1], -p[2])).concat(ringPos(0.262, 126).map(p => at(box(0.018, 0.0016, 0.034, 0.0005, 0.003), p[0], 0.2038, p[1], -p[2])))); G.ledRes = fuse(ringPos(0.262, 21).map(p => at(res, p[0], 0.205, p[1], -p[2]))); }
    ['diff', 'carrier', 'ledPk', 'ledWin', 'ledPad', 'ledRes'].forEach(k => G[k].translate(0, -0.024, 0));
    /* 3 force plate: a spider with four sprung arms */
    { const s = hexShape(0.115), half = 0.15, hexR = a => { let m = 0; for (let i = 0; i < 6; i++) m = Math.max(m, Math.cos(a - i * PI / 3)); return (AP - 0.36) / m; };
      for (let k = 0; k < 4; k++) { const th = k * PI / 2, P = [], arm = sgn => { const a = th + sgn * PI / 4, u = [Math.cos(a), Math.sin(a)], n = [u[1] * sgn, -u[0] * sgn], p = f => [u[0] * f + n[0] * half, u[1] * f + n[1] * half]; let f = 1; for (let i = 0; i < 40; i++) { const q = p(f), l = Math.hypot(...q); f += (hexR(Math.atan2(q[1], q[0])) - l) * 0.7; } return [p(0.62), p(f)]; };
        const A = arm(1), C = arm(-1), cs = [0, 1, 2, 3, 4, 5].map(i => i * PI / 3 + PI / 6).filter(a => Math.cos(a - th) > 0.75).sort((x, y) => Math.sin(y - th) - Math.sin(x - th)).map(a => [Math.cos(a) * hexR(a), Math.sin(a) * hexR(a)]); P.push(C[0], A[0], A[1], ...cs, C[1]); s.holes.push(roundPath(P, 0.13)); }
      const hole = (x, y, r) => { const p = new T.Path(); p.absarc(x, y, r, 0, PI * 2, true); s.holes.push(p); }; hole(0, 0, 0.13); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; hole(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.035); }
      G.plate = cut(s, 0.036, 0.007).translate(0, 0.182, 0);
      const arms = [0, 1, 2, 3].map(k => PI / 4 + k * PI / 2), pl = new T.PlaneGeometry(0.2, 0.36).rotateX(-PI / 2); G.gauge = fuse(arms.map(a => at(pl, Math.cos(a) * 0.86, 0.2195, Math.sin(a) * 0.86, -a - PI / 2)));
      G.plateScrews = fuse([].concat(ringPos(0.2, 12).map(p => at(screw, p[0], 0.218, p[1], p[2])), [0, 1, 2, 3].map(i => at(screw, Math.cos(i * PI / 2) * 0.43, 0.218, Math.sin(i * PI / 2) * 0.43)), [at(loft(rectOut(0.34, 0.34, 0.169), prof([[0, 0], [0, 0.026, 0.006], [0.04, 0.026, 0.004], [0.052, 0.012], [0.169, 0.012]])), 0, 0.216, 0)]));
      const wr = [[], []]; arms.forEach((a, k) => { const u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]], P = (f, w, y) => [u[0] * f + n[0] * w, y, u[1] * f + n[1] * w]; [-1, 1].forEach((q, i) => wr[i].push(wire([P(0.735, q * 0.042, 0.222), P(0.7, q * 0.045, 0.238), P(0.6, q * 0.05 + 0.02, 0.228), P(0.45, q * 0.03 + 0.05, 0.226), P(0.33, q * 0.02 + 0.06, 0.227), P(0.2, q * 0.016 + 0.05, 0.226), P(0.12, q * 0.016 + 0.03, 0.21), P(0.09, q * 0.016 + 0.02, 0.16)], 0.0085, 60))); }); G.wireA = fuse(wr[0]); G.wireB = fuse(wr[1]);
      const dot = new T.SphereGeometry(0.02, 14, 8).scale(1, 0.5, 1); G.solder = fuse(arms.flatMap(a => [-1, 1].map(q => at(dot, Math.cos(a) * 0.735 - Math.sin(a) * q * 0.042, 0.222, Math.sin(a) * 0.735 + Math.cos(a) * q * 0.042)))); }
    /* 4 circuit board */
    { const s = hexShape(0.125); B.screws.forEach(p => { const q = new T.Path(); q.absarc(p[0], p[1], 0.03, 0, PI * 2, true); s.holes.push(q); }); G.board = cut(s, 0.024, 0.003).translate(0, 0.142, 0);
      const y = 0.166, tin = [], blk = [], cer = [], bone = [], gold = [], leg = fuse([at(box(0.02, 0.006, 0.05, 0.002, 0.003), 0, 0, 0.018), at(box(0.02, 0.026, 0.008, 0.002, 0.002), 0, 0, -0.005), at(box(0.02, 0.006, 0.026, 0.002, 0.002), 0, 0.022, -0.014)]);
      B.parts.forEach(([k, x, z, w, h]) => {
        if (k === 'can') { tin.push(at(loft(rectOut(w, h, 0.035), prof([[0, 0], [0, 0.012, 0.002], [0.014, 0.012, 0.003], [0.014, 0.068, 0.012], [0.05, 0.068, 0.004], [0.056, 0.063, 0.004], [0.29, 0.063]])), x, y, z)); const d = new T.CircleGeometry(0.0115, 14).rotateX(-PI / 2); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) if (i > 2 || j > 2) blk.push(at(d, x + (i - 4) * 0.066, y + 0.0638, z + (j - 2) * 0.08)); }
        if (k === 'qfp') { blk.push(at(box(0.4, 0.05, 0.4, 0.007, 0.012), x, y + 0.006, z)); for (let i = 0; i < 12; i++) { const o = (i - 5.5) * 0.0335; tin.push(at(leg, x + o, y, z + 0.226), at(leg, x + o, y, z - 0.226, PI), at(leg, x + 0.226, y, z + o, PI / 2), at(leg, x - 0.226, y, z + o, -PI / 2)); } gold.push(at(new T.CircleGeometry(0.014, 18).rotateX(-PI / 2), x - 0.16, y + 0.0566, z - 0.16)); }
        if (k === 'ic') { blk.push(at(box(0.2, 0.042, h, 0.007, 0.01), x, y + 0.006, z)); for (let i = 0; i < 6; i++) { const o = (i - 2.5) * 0.05; tin.push(at(leg, x + 0.128, y, z + o, PI / 2), at(leg, x - 0.128, y, z + o, -PI / 2)); } }
        if (k === 'coil' || k === 'coil2') { blk.push(at(box(w, 0.075, h, 0.02, 0.05), x, y, z)); tin.push(at(box(0.03, 0.03, h * 0.6, 0.004, 0.004), x - w / 2, y, z), at(box(0.03, 0.03, h * 0.6, 0.004, 0.004), x + w / 2, y, z)); }
        if (k === 'xtal') tin.push(at(loft(rectOut(w, h, 0.06), prof([[0, 0], [0, 0.008, 0.002], [0.01, 0.008, 0.003], [0.01, 0.05, 0.012], [0.064, 0.05]])), x, y, z));
        if (k === 'cap') { blk.push(at(box(w, 0.014, h, 0.003, 0.02), x, y, z)); tin.push(at(loft(rectOut(0.15, 0.15, 0.0749), prof([[0, 0], [0, 0.028, 0.004], [0.007, 0.034, 0.004], [0, 0.04, 0.004], [0, 0.1, 0.012], [0.0749, 0.1]])), x, y + 0.012, z)); }
        if (k === 'jst') { bone.push(at(loft(rectOut(w, h, 0.012), prof([[0, 0], [0, 0.1, 0.006], [0.022, 0.1, 0.003], [0.022, 0.03], [0.079, 0.03]])), x, y, z)); for (let i = 0; i < 6; i++) gold.push(at(box(0.016, 0.05, 0.016, 0.004, 0.003), x + (i - 2.5) * 0.06, y + 0.03, z)); }
        if (k === 'jst2') { bone.push(at(loft(rectOut(w, h, 0.012), prof([[0, 0], [0, 0.09, 0.006], [0.022, 0.09, 0.003], [0.022, 0.03], [0.069, 0.03]])), x, y, z)); for (let i = 0; i < 5; i++) gold.push(at(box(0.016, 0.05, 0.016, 0.004, 0.003), x, y + 0.03, z + (i - 2) * 0.06)); }
        if (k === 'fpc') { bone.push(at(box(w * 0.62, 0.05, h, 0.006, 0.008), x + 0.02, y, z)); blk.push(at(box(w * 0.35, 0.04, h + 0.02, 0.008, 0.01), x - 0.04, y, z)); for (let i = 0; i < 12; i++) gold.push(at(box(0.04, 0.008, 0.018, 0.002, 0.002), x + 0.075, y, z + (i - 5.5) * 0.04)); }
      });
      const chip = [box(0.032, 0.03, 0.042, 0.004, 0.004), box(0.036, 0.022, 0.04, 0.004, 0.004), box(0.036, 0.016, 0.042, 0.003, 0.003)], end = [box(0.018, 0.031, 0.043, 0.005, 0.005), box(0.018, 0.0235, 0.041, 0.005, 0.005), box(0.016, 0.0175, 0.043, 0.004, 0.004)];
      B.smallAt.forEach(([x, z, a, k]) => { (k === 2 ? blk : cer).push(at(chip[k], x, y, z, a)); [-1, 1].forEach(q => tin.push(at(end[k], x + Math.cos(a) * q * 0.026, y, z - Math.sin(a) * q * 0.026, a))); });
      B.screws.forEach(p => tin.push(at(screw, p[0], y, p[1], p[0] * 3)));
      G.pTin = fuse(tin); G.pBlk = fuse(blk); G.pCer = fuse(cer); G.pBone = fuse(bone); G.pGold = fuse(gold); }
    /* 5 battery */
    { const w = 1.5, h = 1.72, pr = [[0, 0.092], [0.004, 0.106]]; for (let i = 0; i <= 10; i++) { const t = i / 10 * PI / 2; pr.push([0.004 + 0.034 * (1 - Math.cos(t)), 0.106 + 0.024 * Math.sin(t)]); } pr.push([0.12, 0.1325], [0.3, 0.135], [0.75, 0.136]); const bot = [[0.75, 0.076], [0.03, 0.078], [0.006, 0.084], [0, 0.092]]; const g = loft(rectOut(w, h, 0.06), bot.concat(pr.slice(1))); planarTop(g, w, h); 
      const lip = box(1.4, 0.008, 0.17, 0.002, 0.012), side = box(0.05, 0.006, 1.6, 0.002, 0.01); G.foil = fuse([at(g, 0, 0, 0.09), planarTop(at(lip, 0, 0.09, -0.845), 1.5, 1.5), planarTop(at(side, 0.755, 0.1, 0.09, 0, 0, 0.5), 1.5, 1.5), planarTop(at(side, -0.755, 0.1, 0.09, 0, 0, -0.5), 1.5, 1.5)]);
      G.tape = fuse([at(box(1.42, 0.004, 0.13, 0.001, 0.004), 0, 0.0985, -0.865), at(box(0.4, 0.003, 0.24, 0.001, 0.01), 0, 0.1352, -0.62)]);
      G.batBoard = at(box(0.74, 0.02, 0.13, 0.002, 0.008), 0, 0.096, -0.99); G.batTin = fuse([at(box(0.13, 0.006, 0.12, 0.002, 0.004), -0.24, 0.115, -0.96), at(box(0.13, 0.006, 0.12, 0.002, 0.004), 0.24, 0.115, -0.96), at(box(0.05, 0.02, 0.035, 0.003, 0.003), -0.03, 0.115, -0.985), at(box(0.05, 0.02, 0.035, 0.003, 0.003), 0.05, 0.115, -0.985)]);
      const W2 = (o, q) => wire([[q * 0.13, 0.124, -1.0], [q * 0.13 + 0.02, 0.135, -1.07], [0.3 + o, 0.13, -1.13], [0.7 + o * 0.6, 0.125, -0.98 - o], [0.93 + o, 0.12, -0.7], [0.97 + o, 0.12, -0.2], [0.95 + o, 0.125, 0.25]], 0.017, 90); G.leadA = W2(0, 1); G.leadB = W2(0.042, -1);
      G.plug = fuse([at(box(0.17, 0.07, 0.15, 0.01, 0.012), 0.97, 0.09, 0.33), at(box(0.1, 0.02, 0.05, 0.005, 0.005), 0.97, 0.16, 0.36)]); }
    /* 6 frame */
    { const ring = loft(hexOut, prof([[0.03, 0.046, 0.004], [0.004, 0.056, 0.008], [0, 0.08, 0.01], [0, 0.226, 0.012], [0.0025, 0.23, 0.002], [0.0025, 0.234, 0.002], [0, 0.238, 0.004], [0, 0.262, 0.004], [0.012, 0.274, 0.004], [0.068, 0.274, 0.004], [0.075, 0.267, 0.004], [0.075, 0.21, 0.006], [0.1, 0.21, 0.006], [0.1, 0.072, 0.012], [0.16, 0.072], [0.16, 0.046]], true));
      const fl = hexShape(0.09); for (let i = 0; i < 6; i++) { const a = i * PI / 3, u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]], P = (f, w) => [u[0] * f + n[0] * w, u[1] * f + n[1] * w]; fl.holes.push(roundPath([P(0.55, -0.2), P(1.02, -0.47), P(1.13, -0.47), P(1.13, 0.47), P(1.02, 0.47), P(0.55, 0.2)], 0.07)); } const c = new T.Path(); c.absarc(0, 0, 0.3, 0, PI * 2, true); fl.holes.push(c);
      const boss = loft(rectOut(0.17, 0.17, 0.0849), prof([[0, 0], [0, 0.075, 0.006], [0.04, 0.075, 0.006], [0.044, 0.02], [0.0849, 0.02]])), rib = box(0.05, 0.03, 0.62, 0.006, 0.01), parts = [ring, cut(fl, 0.022, 0.005).translate(0, 0.05, 0)];
      for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; parts.push(at(boss, Math.cos(a) * 1.33, 0.068, Math.sin(a) * 1.33), at(rib, Math.cos(a) * 0.92, 0.068, Math.sin(a) * 0.92, PI / 2 - a)); }
      parts.push(at(loft(outline(Array.from({ length: 24 }, (_, i) => [Math.cos(i * PI / 12) * 0.38, Math.sin(i * PI / 12) * 0.38]), 0.02, 1), prof([[0, 0], [0, 0.012, 0.004], [0.06, 0.012, 0.004], [0.06, 0]])), 0, 0.07, 0));
      const mags = [], port = [], pin = [], clip = []; for (let i = 0; i < 6; i++) { const a = i * PI / 3, x = Math.cos(a), z = Math.sin(a), r = -a; mags.push(at(box(0.07, 0.115, 0.36, 0.012, 0.012), x * (AP - 0.14), 0.074, z * (AP - 0.14), r)); [-1, 1].forEach(q => clip.push(at(box(0.09, 0.09, 0.03, 0.008, 0.006), x * (AP - 0.145) - z * q * 0.205, 0.07, z * (AP - 0.145) + x * q * 0.205, r)));
        const pl = F.pill(0.3, 0.075, 0.012, 0.0374, 0.004).rotateY(PI / 2); port.push(at(pl, x * (AP - 0.0045), 0.148, z * (AP - 0.0045), r)); const pn = new T.CylinderGeometry(0.0125, 0.0165, 0.012, 20).rotateZ(-PI / 2); [-1, 0, 1].forEach(q => pin.push(at(pn, x * (AP + 0.004) - z * q * 0.08, 0.148, z * (AP + 0.004) + x * q * 0.08, r))); }
      G.frame = fuse(parts.concat(clip)); G.mags = fuse(mags); G.port = fuse(port); G.pin = fuse(pin); }
    /* 7 rubber foot */
    { const lat = hexShape(0.1), P = 0.215; for (let q = -9; q <= 9; q++) for (let r = -9; r <= 9; r++) { const x = P * (q + r / 2), z = P * 0.8660254 * r, m = Math.max(Math.abs(x), Math.abs(x) * 0.5 + Math.abs(z) * 0.8660254); if (m > AP - 0.24) continue; lat.holes.push(roundPath(Array.from({ length: 6 }, (_, i) => { const a = -i * PI / 3 + PI / 6; return [x + Math.cos(a) * 0.106, z + Math.sin(a) * 0.106]; }), 0.02)); }
      G.foot = fuse([cut(lat, 0.036, 0.007).translate(0, 0.004, 0), loft(hexOut, prof([[0.12, 0.012, 0.01], [0.075, 0, 0.014], [0.04, 0, 0.012], [0.022, 0.014, 0.014], [0.022, 0.038, 0.004], [0.038, 0.046, 0.004], [0.095, 0.046, 0.006], [0.12, 0.036, 0.01]], true)), new T.ShapeGeometry(hexShape(0.13)).rotateX(PI / 2).translate(0, 0.02, 0), new T.ShapeGeometry(hexShape(0.13)).rotateX(-PI / 2).scale(1, 1, -1).translate(0, 0.0195, 0)]); { const g = G.foot; g; } }
    S = { G, tex };
  };

  F.makeTile = () => {
    if (!S) build(); const { G, tex } = S, U = { uOn: { value: 0 }, uC: { value: new T.Color('#ffd21f') }, uPress: { value: 0 }, uT: { value: 0.05 }, uG: { value: new T.Color(0) }, uOpen: { value: 0 }, uE: { value: 0 } }, dy = LIFT.map(() => ({ value: 1 })), group = new T.Group(), spin = new T.Group(), L = LIFT.map(() => { const g = new T.Group(); spin.add(g); return g; }); group.add(spin);
    const mats = {}, lit = (i, hex, rough, o = {}, k = 1) => hook(F.mat(hex, rough, o), i === 6 ? 'tile-foot' : 'tile-under', { uE: U.uE, uG: U.uG, uDy: dy[i], uK: { value: k } }, { head: 'uniform float uE;', opaque_fragment: under + '\n@' });
    const put = (i, g, m, cast = true, order = 0) => { const o = F.mesh(G[g], m); o.castShadow = cast; o.renderOrder = order; L[i].add(o); return o; };
    /* --- glass --- */
    const gHead = 'uniform float uOn,uPress,uT,uOpen;uniform vec3 uC;float mdot,frit;';
    const glass = hook(F.mat('#05060a', 0.05, { ior: 1.54, roughnessMap: tex.smudge, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }), 'tile-glass', Object.assign({ uDy: dy[0], uK: { value: 1 } }, U), {
      head: gHead,
      roughnessmap_fragment: `{ roughnessFactor=.035+texture2D(roughnessMap,vRoughnessMapUv).g*.16; vec4 c=hc(vP.xz/.044); float e=sdH(vP.xz,1.3772,.405); float sz=.17*smoothstep(-.17,-.42,e); mdot=vP.y>.32?smoothstep(sz,sz-.05,length(c.xy))*step(.01,sz):0.; roughnessFactor=mix(roughnessFactor,.38,mdot*.55); frit=smoothstep(-.26,-.17,e); }`,
      normal_fragment_maps: `if(vP.y>.32){ vec4 c=hc(vP.xz/.044); float e=sdH(vP.xz,1.3772,.405),sz=.17*smoothstep(-.17,-.42,e),l=length(c.xy),k=smoothstep(sz+.02,sz-.03,l)*smoothstep(sz-.13,sz,l)*step(.01,sz); normal=normalize(normal+normalMatrix*vec3(c.x,0.,c.y)/max(l,.01)*k*-.085*clamp(1.6-length(fwidth(vP.xz/.044))*2.5,0.,1.)); }`,
      opaque_fragment: `{ vec3 V=normalize(vE),N=normalize(vN3); float nv=min(abs(dot(N,V)),1.),fr=pow(clamp(1.-nv,0.,1.),5.),e=sdH(vP.xz,1.3772,.405); float tt=uT*(1.-frit*.996); tt=pow(max(tt,1e-4),1./max(sqrt(1.-(1.-nv*nv)*.38),.3)); float side=1.-smoothstep(.2,.75,abs(N.y)); tt=mix(tt,uT*.55,side*uOpen);
        vec3 C=uC*uOn; float ln=e+.055; float hal=exp(-abs(ln)*34.)*.5+exp(-abs(ln)*9.)*.13; outgoingLight+=C*hal*(vP.y>.3?1.:.4)*(1.+uPress*.5);
        { float s=(vP.y-.236)/.104,al=dot(vP.xz,vec2(-N.z,N.x)),n=vn(vec2(al*14.,s*3.)); float lines=.95*exp(-(s-.8)*(s-.8)*90.)+.5*exp(-(s-.1)*(s-.1)*160.)+.1*exp(-(s-.45)*(s-.45)*300.);
          outgoingLight+=C*side*(.1+lines+.16*n)*(1.-uOpen*.72);
          outgoingLight+=vec3(.09,.4,.33)*side*uOpen*(.12+lines*1.5+.3*n)*(.6+.4*smoothstep(-1.4,1.4,al)); 
          if(vP.y>.3){ vec2 a=normalize(V.xz+1e-5),b=vec2(-a.y,a.x); float q=dot(vP.xz,b)+dot(vP.xz,a)*.42; float w=smoothstep(-.95,-.9,q)*smoothstep(.35,-.5,q)*.9+smoothstep(.5,.53,q)*smoothstep(.72,.69,q)*.55; outgoingLight+=vec3(.72,.86,1.)*uOpen*(1.-side)*(w*.16*(1.+2.*fr)+.012); } } float ch=smoothstep(-.02,-.008,e)*(1.-side)*step(.3,vP.y); outgoingLight+=C*ch*.55*(1.-uOpen*.5)+vec3(.5,.8,.78)*ch*uOpen*.5;
        outgoingLight+=C*mdot*glowP(vP.xz,uPress)*.1*(1.-uOpen*.6);
        /* a soft window in the ceiling, so idle glass is never dead black; it slides as the camera moves */
        if(vP.y>.3){ vec3 R=reflect(-V,N); vec2 u=R.xz/max(R.y,.15)+vP.xz*.22; float a=u.x*.8+u.y*.6+.1; float w=smoothstep(-.62,-.1,a)*smoothstep(.16,.1,a)+smoothstep(.2,.24,a)*smoothstep(.36,.32,a)*.5; outgoingLight+=vec3(.55,.72,1.)*.05*w*(1.-uOpen)*(1.-side)*(1.-mdot*.5)*(1.-uOn*.7); }
        diffuseColor.a=1.-tt*(1.-fr); }\n@` });
    const back = hook(F.mat('#000000', 0.06, { ior: 1.5, side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), 'tile-back', { uDy: dy[0], uK: { value: 1 }, uG: U.uG }, { opaque_fragment: `{ float s=(vP.y-.236)/.104; outgoingLight+=vec3(.16,.42,.38)*(1.-smoothstep(.2,.75,abs(normalize(vN3).y)))*(.12+.4*exp(-(s-.8)*(s-.8)*90.)); }\n@` });
    const line = hook(F.mat('#39414f', 0.3), 'tile-line', Object.assign({ uDy: dy[0], uK: { value: 1 } }, U), { head: 'uniform float uOn,uPress;uniform vec3 uC;', opaque_fragment: `{ float e=abs(sdH(vP.xz,1.3772,.405)+.055)/.0105; outgoingLight=outgoingLight*(1.-.6*uOn)+vec3(.09,.13,.22)*(1.-uOn)+(mix(uC,vec3(1.,.88,.52),.45*(1.-e*e))*(2.9+uPress*1.4)*(.35+.65*(1.-e*e)))*uOn; }\n@` });
    const bk = put(0, 'glass', back, false, 1), gl = put(0, 'glass', glass, false, 3); put(0, 'line', line, false, 4);
    /* --- diffuser and lights --- */
    const diff = hook(F.mat('#d9dce2', 0.42, { sheen: 0.3, sheenRoughness: 0.6 }), 'tile-diff', Object.assign({ uDy: dy[1], uK: { value: 1 } }, U), { head: 'uniform float uOn,uPress,uOpen;uniform vec3 uC;',
      normal_fragment_maps: `if(vP.y>.216){ vec4 c=hc(vP.xz/.118); float ed=.5-hx(c.xy); normal=normalize(normal+normalMatrix*vec3(c.x,0.,c.y)*.3*smoothstep(.16,.02,ed)); }`,
      opaque_fragment: `{ vec4 c=hc(vP.xz/.118); float ed=.5-hx(c.xy),wall=smoothstep(.015,.085,ed),l=length(c.xy); vec2 q=mix(vP.xz,c.zw*.118,.55); float g=glowP(q,uPress),core=smoothstep(.62,1.12,g); float cell=mix(.84,1.,wall)*(.9+.14*exp(-l*l*11.)); 
        float e=sdH(vP.xz,1.2472,.275),rim=exp(e*9.)*.55; float br=(g*cell+rim*(.35+uOpen*.4))*(1.+uPress*.35);
        vec3 hot=mix(uC*mix(vec3(1.,.86,.5),vec3(1.05,.97,1.),wall),vec3(1.,.8,.3),core*.6)-vec3(0.,0.,.07*(1.-core))*max(uC.r-uC.b,0.); outgoingLight=outgoingLight*mix(.15,1.,uOpen)*mix(1.,.07,smoothstep(0.,.2,uOn))+hot*br*uOn*mix(2.7,1.75,uOpen)*(1.+core*.35)*(vP.y>.208?1.:.8); }\n@` });
    const dm = put(1, 'diff', diff), from = L[1].children.length; put(1, 'carrier', lit(1, '#0f1730', 0.38, { clearcoat: 0.4, clearcoatRoughness: 0.3 })); put(1, 'ledPk', lit(1, '#e6e2d6', 0.4)); const win = F.mat('#e9c65a', 0.3); put(1, 'ledWin', win, false); put(1, 'ledPad', lit(1, '#f0b54a', 0.3, { metalness: 1 }), false); put(1, 'ledRes', lit(1, '#15171c', 0.4), false);
    /* --- force plate --- */
    const tin = (i, k) => lit(i, '#c4c8d0', 0.26, { metalness: 1 }, k), gold = (i, k) => lit(i, '#f0b54a', 0.27, { metalness: 1 }, k), black = (i, k) => lit(i, '#101216', 0.46, { bumpMap: tex.grain, bumpScale: 0.3 }, k), bone = (i, k) => lit(i, '#e9e2d2', 0.42, {}, k), navy = (i, k) => lit(i, '#131f42', 0.36, {}, k);
    put(2, 'plate', lit(2, '#8f949f', 1, { metalness: 1, roughnessMap: tex.brush, bumpMap: tex.brush, bumpScale: 0.5, anisotropy: 0.6 }, 1.9)); put(2, 'gauge', lit(2, '#ffffff', 0.4, { map: tex.gauge, clearcoat: 0.6, clearcoatRoughness: 0.2 }), false); put(2, 'plateScrews', tin(2)); put(2, 'wireA', bone(2)); put(2, 'wireB', navy(2)); put(2, 'solder', tin(2), false);
    /* --- circuit board --- */
    put(3, 'board', lit(3, '#ffffff', 1, { map: tex.board, metalness: 1, metalnessMap: tex.boardM, roughnessMap: tex.boardM, bumpMap: tex.boardM, bumpScale: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.22 }, 1.2)); put(3, 'pTin', tin(3, 0.7)); put(3, 'pBlk', black(3, 0.7)); put(3, 'pCer', lit(3, '#8f8470', 0.5, {}, 0.7)); put(3, 'pBone', bone(3, 0.7)); put(3, 'pGold', gold(3, 0.7), false);
    /* --- battery --- */
    put(4, 'foil', lit(4, '#959aa6', 1, { metalness: 1, roughnessMap: tex.foil, bumpMap: tex.foil, bumpScale: 1.6 }, 0.5)); put(4, 'tape', lit(4, '#10182c', 0.3, {}, 0.5), false); put(4, 'batBoard', navy(4, 0.5)); put(4, 'batTin', tin(4, 0.5)); put(4, 'leadA', bone(4, 0.5)); put(4, 'leadB', lit(4, '#16181e', 0.4, {}, 0.5)); put(4, 'plug', bone(4, 0.5));
    /* --- frame and foot --- */
    put(5, 'frame', hook(F.mat('#6c717c', 1, { metalness: 0.92, roughnessMap: tex.grain, bumpMap: tex.grain, bumpScale: 0.25 }), 'tile-frame', Object.assign({ uDy: dy[5], uK: { value: 0.4 } }, U), { head: 'uniform float uOn,uOpen,uE;uniform vec3 uC;', roughnessmap_fragment: 'roughnessFactor*=.52;', opaque_fragment: under + `{ float e=sdH(vP.xz,1.4722,.5); float top=smoothstep(.2,.274,vP.y); outgoingLight+=uC*uOn*(1.-uOpen)*top*(exp(-(-.075-e)*-38.)*.3*max(vN3.y,0.)+step(e,-.066)*.5*smoothstep(.5,.0,vN3.y)); }\n@` })); put(5, 'mags', tin(5, 0.4)); put(5, 'port', lit(5, '#0b0c10', 0.35), false); put(5, 'pin', gold(5), false);
    put(6, 'foot', lit(6, '#101115', 0.8, { sheen: 0.15, sheenRoughness: 0.5, sheenColor: new T.Color('#8a94ad') }, 0.35));
    const inside = [L[2], L[3], L[4], ...L[1].children.slice(from)], ledC = new T.Color(), st = { on: 0, press: 0, explode: 0, spin: 0 };
    const set = ({ on = 0, color = '#ffd21f', press = 0, explode = 0, layers = null, spin: sp = 0 } = {}) => {
      let any = 0; for (let i = 0; i < 7; i++) { const k = layers ? layers[i] || 0 : explode; L[i].position.y = LIFT[i] * k; any = Math.max(any, Math.abs(k)); }
      const k0 = F.clamp((L[0].position.y - L[1].position.y) / 0.5), k1 = F.clamp((L[1].position.y - L[2].position.y) / 0.6), sink = 0.06 * press; L[0].position.y -= sink * (1 - k0); L[1].position.y -= sink * (1 - k1); dm.position.y = 0.2 * F.smooth(k1); dm.scale.x = dm.scale.z = 1.06 - 0.06 * k1;
      const open = any > 1e-4; inside.forEach(g => (g.visible = open)); bk.visible = open; spin.rotation.y = sp;
      U.uOn.value = on; U.uC.value.set(color); U.uPress.value = press; U.uOpen.value = k0; U.uE.value = F.clamp(any * 2); gl.scale.y = bk.scale.y = 1 + 0.4 * k0; gl.position.y = bk.position.y = -GT * 0.4 * k0; U.uG.value.copy(U.uC.value).multiplyScalar(on * 2.1); U.uT.value = F.lerp(0.035, 0.8, Math.max(F.smooth(on * 1.6), k0));
      const y = L[1].position.y + dm.position.y + 0.191; for (let i = 0; i < 7; i++) dy[i].value = y - L[i].position.y;
      win.emissive.copy(U.uC.value).lerp(ledC.set('#fff1c4'), 0.35); win.emissiveIntensity = on * 5;
    };
    set(st); return { group, set, layerObjs: L };
  };

  /* ---------- to look at it alone ---------- */
  const stage = () => { const g = new T.Group(), a = demoTile = F.makeTile(); g.add(a.group); const U = { uG: { value: new T.Color(0) }, uDy: { value: 0.5 }, uK: { value: 1 } }; demoU = U; const fl = F.mesh(new T.CircleGeometry(40, 90).rotateX(-PI / 2), hook(F.mat('#0c1120', 0.5), 'tile-floor', U, { opaque_fragment: `{ float d=max(sdH(vP.xz,1.4722,.5),0.); outgoingLight+=uG*(.028*exp(-d*1.1)+.05*exp(-d*5.))*uK; }\n@` })); fl.position.y = -0.001; fl.castShadow = false; g.add(fl); return g; };
  let demoTile, demoU; const E = F.ramp, look = { env: 'night', bg: '#04060c', box: [0, 3, 0, 7], fog: ['#04060c', 16, 60], key: { at: [4, 9, 5], color: '#ffe2bf', power: 2.6, size: 0.2 }, rim: { at: [-7, 4, -8], color: '#9db8ff', power: 3, size: 0.12 }, dome: { color: '#7f96d8', power: 0.8 } };
  F.demos.tile = { build: stage, set(t) { const on = F.smooth(E(t, 0.2, 0.9)), l = Array.from({ length: 7 }, (_, i) => F.inout(E(t, 2 + i * 0.13, 3 + i * 0.13), 3)); demoTile.set({ on, press: F.smooth(E(t, 1.2, 1.4)) * (1 - F.smooth(E(t, 1.6, 1.9))), layers: l, spin: 0.12 }); demoU.uG.value.set('#ffd21f').multiplyScalar(on * (1 - 0.92 * l[1])); },
    cam(t) { const k = F.inout(E(t, 1.8, 3.4), 3), a = 0.35 + t * 0.03; const d = F.lerp(12.5, 25, k), e = F.lerp(0.6, 0.34, k), y = F.lerp(0.15, 3.75, k); return { at: [Math.sin(a) * Math.cos(e) * d, y + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d], look: [0, y, 0], fov: 24, aperture: F.lerp(0.09, 0.12, k), focus: [0, F.lerp(0.34, y, k), k > 0.5 ? 1 : 0.8] }; }, look: () => look };
  F.demos.tileMacro = { build: stage, set(t) { const on = F.smooth(E(t, 0.1, 0.8)); demoTile.set({ on, press: F.smooth(E(t, 1.2, 1.5)) }); demoU.uG.value.set('#ffd21f').multiplyScalar(on); }, cam: t => ({ at: [2.1 + t * 0.15, 2.1, 5.4], look: [0.55, 0.3, 1.02], fov: 10, aperture: 0.1, focus: [0.6, 0.33, 1.2] }), look: () => Object.assign({}, look, { box: [0, 0, 0, 3] }) };
  /* any part up close: Film.tileView = { cam:{}, state:{}, look:{} } */
  F.tileView = {}; F.demos.tileView = { build: stage, set() { demoTile.set(F.tileView.state || {}); demoU.uG.value.set('#ffd21f').multiplyScalar(((F.tileView.state || {}).on || 0) * (1 - 0.92 * ((F.tileView.state || {}).explode || 0))); }, cam: () => F.tileView.cam || { at: [6, 5, 8], look: [0, 0.2, 0], fov: 22 }, look: () => Object.assign({}, look, F.tileView.look) };
}
