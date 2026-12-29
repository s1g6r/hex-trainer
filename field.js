/* The field: an endless dark floor of light-up hexagons that rise and spell GAME ON.
   Film.makeField() -> { group, set({ t }) }, Film.fieldCam(t), Film.fieldLook(t).  t = seconds since the chord at 12.0, 0..2.
   Everything a tile does is worked out in the vertex shader from its place, its seed and the clock. */
{
  const F = Film, T = F.T, { lerp, clamp, ramp, smooth, out } = F, SP = 3.12, ROW = SP * Math.sqrt(3) / 2, AP = 1.7 * Math.sqrt(3) / 2;

  /* ---------- the letters, drawn on the honeycomb ----------
     A letter gives, for row k of 13, the stretches [from, to) that are lit, in tiles. Every slope is half a tile per row, the only slope this floor can draw cleanly. */
  const cut = (k, H, c) => Math.max(0, (c - Math.min(k, H - 1 - k)) * 0.5);
  const G = [6, (k, H) => { const i = cut(k, H, 2); return k < 2 || k > H - 3 ? [[i, 6 - i]] : k < 6 ? [[i, 2 + i]] : k < 8 ? [[0, 2], [3, 6]] : [[i, 2 + i], [4 - i, 6 - i]]; }];
  const A = [6, k => { const i = Math.max(0, (3 - k) * 0.5); return k < 2 || k === 7 || k === 8 ? [[i, 6 - i]] : [[i, i + 2], [4 - i, 6 - i]]; }];
  const M = [8, k => { const a = k * 0.5 + 0.5, r = [[0, 2], [6, 8]]; if (a < 4) r.push([a, Math.min(a + 2, 4)], [Math.max(6 - a, 4), 8 - a]); return r; }];
  const E = [5, (k, H) => k < 2 || k > H - 3 ? [[0, 5]] : k === 6 || k === 7 ? [[0, 4]] : [[0, 2]]];
  const O = [13, k => { const y = Math.abs(k - 6), h = (13 - y) / 2, r = (7 - y) / 2; return y < 4 ? [[6.5 - h, 6.5 - r], [6.5 + r, 6.5 + h]] : [[6.5 - h, 6.5 + h]]; }];
  const N = [12, k => [[0, 3], [9, 12], [Math.max(0, k * 0.5 + 1.5), Math.min(12, k * 0.5 + 4.5)]]];
  const letters = new Map(), write = (list, x, r0, gap, id) => list.forEach(([w, f]) => { for (let k = 0; k < 13; k++) { const r = r0 + k, o = (r & 1) * 0.5; f(k, 13).forEach(([a, b]) => { for (let c = Math.ceil(x + a - o - 1e-6); c + o < x + b - 1e-6; c++) letters.set(r + ',' + Math.round((c + o) * 2), id); }); } x += w + gap; id++; });
  write([G, A, M, E], -7, -22, 1, 1); write([O, N], -6.5, -6, 1.5, 5);               // the heart of the O is where the seven real tiles lie
  const MID = [6.75 * SP, 1.5, -8 * ROW];
  letters.set('0,0', 7); [[0, 2], [0, -2], [1, -1], [-1, 1], [-1, -1]].forEach(([r, x]) => letters.set(r + ',' + x, 7)); letters.set('1,1', 8);

  /* ---------- one tile ---------- */
  const tileGeo = seg => {
    const ring = d => { const o = [], R = 1.7 - d / 0.8660254, q = Math.max(0.05, 0.34 - d), c = R - q / 0.8660254; for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; for (let j = 0; j <= seg; j++) { const b = a + (j / seg - 0.5) * Math.PI / 3; o.push([Math.cos(a) * c + Math.cos(b) * q, Math.sin(a) * c + Math.sin(b) * q, Math.cos(b), Math.sin(b)]); } } return o; };
    const P = [], N = [], I = [], n = 6 * (seg + 1), put = (d, y, nr, ny) => { const b = P.length / 3; ring(d).forEach(v => { P.push(v[0], y, v[1]); N.push(v[2] * nr, ny, v[3] * nr); }); return b; }, join = (a, b) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(a + i, b + i, a + j, a + j, b + i, b + j); } };
    const s0 = put(0, 0, 1, 0), s1 = put(0, 0.27, 1, 0), b1 = put(0.02, 0.32, 0.71, 0.71), b2 = put(0.07, 0.34, 0, 1), c0 = put(0.13, 0.34, 0, 1); join(s0, s1); join(s1, b1); join(b1, b2); join(b2, c0);
    const c = P.length / 3; P.push(0, 0.34, 0); N.push(0, 1, 0); for (let i = 0; i < n; i++) I.push(c0 + i, c, c0 + (i + 1) % n);
    const f = P.length / 3; P.push(0, -0.01, 0); N.push(0, 1, 0); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; P.push(Math.cos(a) * 1.802, -0.01, Math.sin(a) * 1.802); N.push(0, 1, 0); } for (let i = 0; i < 6; i++) I.push(f + 1 + i, f, f + 1 + (i + 1) % 6);   // the floor under it
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  };

  /* ---------- what every tile does ---------- */
  const MOVE = `
    attribute vec4 aI; attribute float aN; uniform float uT;
    float pulse(float x,float up,float dn){return x<=0.?0.:smoothstep(0.,up,x)*exp(-max(x-up,0.)/dn);}
    /* place, seed, letter (0 = floor, 1-4 GAME, 5-6 ON, 7 the first tiles, 8 the one the foot will press) -> height, light */
    vec2 tile(vec2 p,float s,float id){
      float d=length(p),far=exp(-d/170.),h=0.,l=0.;
      float arr=pow(d/340.,.625), a=uT-arr-s*.014, live=smoothstep(.0,.25,a)*(1.-smoothstep(1.45,1.7,uT));
      float w1=pulse(a,.022,.045), w2=pulse(uT-.5-d/210.-s*.02,.03,.05), w3=pulse(uT-1.-d/170.-s*.02,.035,.06);
      float near=smoothstep(2.,16.,d);
      h+=near*(5.2*w1+2.6*w2+2.2*w3); l+=far*(1.35*w1*mix(.5,1.,near)+.55*w2+.4*w3);
      h+=live*near*(1.7*s*s+1.1*(1.+sin(d*.27-uT*8.5+s*.5))*.5+.8*(1.+sin(p.x*.13+p.y*.21+uT*4.))*.5);
      float off=1.47+.3*(1.-sqrt(clamp(d/95.,0.,1.)))+s*.03, q=smoothstep(off,off+.09,uT);
      if(id>.5&&id<6.5){
        float t0=id<4.5?.23+.0019*(p.x+22.):.37+.0013*(p.x+20.), x=uT-t0-s*.035, r=x>0.?1.-exp(-10.*x)*cos(x*15.):0.;
        h=mix(h,(id<4.5?5.2:6.4)*r+.7*h+1.6*w2*step(id,4.5)+2.4*w3,smoothstep(0.,.05,x))*(1.-q); l=(l*.9*smoothstep(.5,.7,uT)+smoothstep(0.,.05,x)*(1.+1.1*exp(-max(x,0.)*9.)))*(1.-q);
      }
      float in1=exp(-pow((uT-off)/.03,2.))*near; l+=in1*.6*far; h+=in1*1.6;
      if(id<.5&&s>.978){ vec2 m=abs(p-vec2(21.,-20.)); l+=step(1.,max(m.x/52.,m.y/44.))*live*far*(.35+.35*sin(uT*7.+s*900.))*.9; }
      if(id>6.5){ float e=1.05+.9*exp(-uT*8.); l=e*(1.-smoothstep(.12,.42,uT)); l+=.09; l=max(l,id>7.5?1.1*smoothstep(1.5,1.7,uT):1.3*exp(-pow((uT-1.79)/.05,2.))); h=0.; }
      return vec2(h,l);
    }
    vec3 place(vec3 p,vec2 s){ vec3 o=p; if(p.y>.05){ o.y+=s.x; o.y+=dot(p.xz,vec2(fract(aI.z*17.3)-.5,fract(aI.z*41.7)-.5))*.018; } o.xz+=aI.xy; return o; }
  `;
  const VERT = MOVE + `varying vec3 vP,vN3; varying vec4 vS; varying vec3 vA,vB,vHA,vHB; varying float vSeed;
    float bit(float n,float k){return mod(floor(n/pow(4.,k)+.001),4.);}`;
  const FRAG = `
    varying vec3 vP,vN3; varying vec4 vS; varying vec3 vA,vB,vHA,vHB; varying float vSeed;
    float hx(vec2 p){p=abs(p);return max(p.x,p.x*.5+p.y*.8660254);}
    /* blue below zero: the film stock pulls bright yellow towards cream, this holds it at gold */
    vec3 hue(float l){vec3 c=mix(vec3(1.,.17,-.012),vec3(1.,.47,-.05),smoothstep(.1,.95,l));return mix(c,vec3(1.,.72,.2),smoothstep(1.4,2.6,l));}
  `;
  const LIGHT = `{
    vec3 e=vec3(0.); float l=vS.y, ed=${AP.toFixed(5)}-hx(vP.xz), top=smoothstep(.5,.9,vN3.y)*step(.05,vP.y); vec3 c=hue(l);
    float L[6]; L[0]=vA.x;L[1]=vA.y;L[2]=vA.z;L[3]=vB.x;L[4]=vB.y;L[5]=vB.z; float Hn[6]; Hn[0]=vHA.x;Hn[1]=vHA.y;Hn[2]=vHA.z;Hn[3]=vHB.x;Hn[4]=vHB.y;Hn[5]=vHB.z;
    if(top>.01){
      float rr=dot(vP.xz,vP.xz), glass=smoothstep(.1,.16,ed), line=exp(-pow((ed-.085)/.022,2.));
      vec3 c2=mix(hue(l*.62),c,exp(-rr/1.1)); e+=top*c2*l*(glass*(.4+1.05*exp(-rr/.75))+line*.25)*(.8+.4*fract(vSeed*5.3)); e+=top*glass*vec3(1.,.66,.16)*(.3*l*l+pow(max(l-.9,0.),2.))*exp(-rr/.28);
      e+=top*line*vec3(.10,.17,.34)*.35*(1.-min(l,1.));
      for(int k=0;k<6;k++){ float a=float(k)*1.0471976, dk=${AP.toFixed(5)}-dot(vP.xz,vec2(cos(a),sin(a))), up=smoothstep(-.6,1.2,Hn[k]-vS.x); e+=top*hue(L[k]*.5)*L[k]*(.05+.3*up)*exp(-dk*1.5)*(1.-min(l,1.)*.7); }
    } else if(vP.y<.0){
      for(int k=0;k<6;k++){ float a=float(k)*1.0471976, dk=1.56-dot(vP.xz,vec2(cos(a),sin(a))); e+=hue(L[k]*.4)*L[k]*.4*exp(-dk*3.)*exp(-min(vS.x,Hn[k])*1.2); } e+=hue(l*.5)*l*.3*exp(-vS.x*1.2);
    } else {
      float a=atan(vN3.z,vN3.x), k0=floor(a/1.0471976+.5), ak=k0*1.0471976; int k=int(mod(k0+6.,6.)); float u=abs(dot(vP.xz,vec2(-sin(ak),cos(ak)))), dy=max(vS.z-vS.w,0.), cn=.85-u;
      float edge=exp(-pow((cn-.05)/.045,2.));
      float Lk=L[k], hk=Hn[k]+.34, open=mix(.12,1.,smoothstep(-.3,.9,vS.w-hk));
      e+=mix(vec3(1.,.15,-.012),c,exp(-dy*5.)*.8)*l*open*(.02+.085*exp(-dy*.6)+edge*.42*exp(-dy*.35)+.5*exp(-pow((dy-.06)/.035,2.)));
      e+=hue(Lk*.5)*Lk*.28*(vS.w>hk?exp((hk-vS.w)*.7):.3*exp((vS.w-hk)*1.5));
      e+=vec3(.10,.17,.34)*.12*edge*(1.-min(l,1.));
    }
    outgoingLight*=1.-.85*smoothstep(.0,.5,l); outgoingLight+=e*1.15; }`;
  const patch = (m, U, depth) => { m.onBeforeCompile = s => {
    s.uniforms.uT = U.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (depth ? MOVE : VERT)).replace('#include <begin_vertex>', 'vec2 st=tile(aI.xy,aI.z,aI.w); vec3 transformed=place(position,st);' + (depth ? '' : `
      vP=position; vN3=normal; vSeed=aI.z; vS=vec4(st,transformed.y>.05?st.x+.34:0.,transformed.y);
      vec2 n0[6]; for(int k=0;k<6;k++){ float a=float(k)*1.0471976, b=bit(aN,float(k)), id=b<.5?0.:b<1.5?(aI.y<-22.?2.5:5.5):b<2.5?7.:8.; n0[k]=tile(aI.xy+3.12*vec2(cos(a),sin(a)),.5,id); }
      vA=vec3(n0[0].y,n0[1].y,n0[2].y); vB=vec3(n0[3].y,n0[4].y,n0[5].y); vHA=vec3(n0[0].x,n0[1].x,n0[2].x); vHB=vec3(n0[3].x,n0[4].x,n0[5].x);`));
    if (depth) return;
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal; if(position.y>.05&&normal.y>.5) { float q=length(aI.xy); vec2 g=normalize(aI.xy+.01)*cos(q*.27-uT*8.5+aI.z*.5)+.6*vec2(.53,.85)*cos(aI.x*.13+aI.y*.21+uT*4.); objectNormal=normalize(normal+vec3(fract(aI.z*17.3)-.5,0.,fract(aI.z*41.7)-.5)*(q<8.?.04:.06)-vec3(g.x,0.,g.y)*.075*smoothstep(6.,20.,q)); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=vP.y<0.?.9:vN3.y>.9?mix(.3,.13+.12*fract(vSeed*7.7),step(.12,' + AP.toFixed(5) + '-hx(vP.xz))):.32;')
      .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('( NUM_POINT_LIGHTS > 0 )', '( 0 > 1 )')).replace('#include <opaque_fragment>', LIGHT + '\n#include <opaque_fragment>');
  }; m.customProgramCacheKey = () => 'field' + (depth ? 'd' : 'c'); return m; };

  F.makeField = () => {
    const group = new T.Group(), U = { uT: { value: 0 } }, r = F.rng(4711), near = [], far = [];
    for (let i = -84; i <= 34; i++) for (let c = -56; c <= 70; c++) {
      const x2 = 2 * c + (i & 1), x = x2 / 2 * SP, z = i * ROW, seed = r(), dx = (x - MID[0]) / 150, dz = (z + 30) / (z < -30 ? 205 : 120); if (dx * dx + dz * dz > 1) continue;
      const id = letters.get(i + ',' + x2) || 0; let n = 0; [[0, 2], [1, 1], [1, -1], [0, -2], [-1, -1], [-1, 1]].forEach(([a, b], k) => { const q = letters.get((i + a) + ',' + (x2 + b)) || 0; n += Math.pow(4, k) * (q === 8 ? 3 : q === 7 ? 2 : q ? 1 : 0); });
      (Math.hypot(x, z) < 18 ? near : far).push([x, z, seed, id, n]);
    }
    const mat = patch(F.mat('#10182c', 0.2, { ior: 1.52 }), U), dep = patch(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), U, true);
    [[near, 6], [far, 2]].forEach(([L, seg]) => { const g = tileGeo(seg); g.instanceCount = L.length; g.setAttribute('aI', new T.InstancedBufferAttribute(new Float32Array(L.flatMap(v => v.slice(0, 4))), 4)); g.setAttribute('aN', new T.InstancedBufferAttribute(new Float32Array(L.map(v => v[4])), 1)); const m = new T.Mesh(g, mat); m.customDepthMaterial = dep; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); });
    /* what the glass sees overhead: long light bars, so tilting tiles catch them one after another */
    F.fieldEnv = F.fieldEnv || F.makeEnv([['#10182e', [0, 0, 0], [60, 40, 60], 0.1], ['#a9c6ff', [0, 13, -10], [34, 0.3, 1.3], 11], ['#cfe0ff', [0, 13, -5.2], [34, 0.3, 0.8], 8], ['#ffc98a', [5, 13, -1.6], [16, 0.3, 0.6], 9], ['#8fb0ff', [0, 11, -17], [40, 1, 0.3], 7], ['#6f92e0', [-20, 7, -4], [0.3, 5, 16], 4], ['#ffb76a', [18, 5, -8], [0.3, 3, 4], 5]]);
    group.position.y = 0.12; group.userData.count = near.length + far.length;
    return { group, set({ t }) { U.uT.value = t; } };
  };

  /* ---------- the camera: rocket up, hang, dive home ----------
     The eye rides a straight line between the marks and its height changes by ratio, so the climb feels steady at every size. */
  const S0 = { D: Math.hypot(0.2, 24, 3.2), e: Math.asin(24 / Math.hypot(0.2, 24, 3.2)), a: Math.atan2(0.2, 3.2), L: [0, 0, 0], fov: 33 }, S2 = { D: Math.hypot(5, 6.7), e: 0, a: Math.atan2(5, 6.7), L: [1.5, 1.35, 2.7], fov: 35 }, DH = 222, FH = 46, EH = 1.075;
  const pose = t => {
    const up = 1 - Math.pow(1 - Math.pow(ramp(t, 0.0, 0.72), 1.5), 3.4), q = ramp(t, 1.46, 1.92), dn = 1 - Math.pow(1 - Math.pow(q, 2.6), 1.6), h = ramp(t, 0.3, 1.6);
    const dh = DH * (1.03 - 0.06 * h), ah = lerp(-0.1, 0.09, smooth(h)), eh = EH - 0.05 * h;
    if (dn <= 0) { const D = Math.exp(lerp(Math.log(S0.D), Math.log(dh), up)), k = (D - S0.D) / (dh - S0.D); return { D, e: lerp(S0.e, eh, smooth(up)), a: lerp(S0.a, ah, up), L: MID.map((m, i) => lerp(S0.L[i], m, k)), fov: lerp(S0.fov, FH, smooth(up)) }; }
    const D = Math.exp(lerp(Math.log(dh), Math.log(S2.D), dn)), k = (D - S2.D) / (dh - S2.D); return { D, e: lerp(eh, S2.e, F.inout(dn, 2.4)), a: lerp(ah, S2.a, smooth(dn)), L: MID.map((m, i) => lerp(S2.L[i], m, k)), fov: lerp(FH, S2.fov, dn) };
  };
  F.fieldCam = t => { const p = pose(t), c = Math.cos(p.e) * p.D; return { at: [p.L[0] + c * Math.sin(p.a), p.L[1] + Math.sin(p.e) * p.D, p.L[2] + c * Math.cos(p.a)], look: p.L, fov: p.fov, up: [0, 1, 0], roll: 0, near: Math.max(0.3, p.D * 0.05), far: p.D * 6 + 60, aperture: 0.08 + p.D * 0.002, focus: p.D }; };
  F.fieldLook = t => {
    const p = pose(t), away = smooth(ramp(t, 1.6, 1.86)), hit = F.bump(t, 0, 0.001, 0.22), hit2 = F.bump(t, 0.5, 0.01, 0.2), R = Math.max(14, p.D * 0.46);
    return { env: F.fieldEnv || 'night', envPower: lerp(0.32, 0.12, away), bg: '#04060c', fog: ['#070c1a', p.D * 1.0, p.D * 1.85 + 16], box: [p.L[0], 1, p.L[2] - p.D * 0.06, R], key: { at: [6, 4.6, -4], color: '#ffd9ae', power: 1.7 * (1 - 0.6 * away), size: 0.2 }, rim: { at: [-7, 4, -7], color: '#9dbaff', power: 2.2 * (1 - 0.96 * away), size: 0.14 }, dome: { color: '#8a97c0', power: 0.3 },
      exposure: 1.1 * (1 + 0.35 * hit + 0.1 * hit2), bloom: 0.075, streak: 0.02 + 0.1 * hit + 0.05 * hit2, ca: 0.0012 + 0.005 * hit + 0.002 * hit2, punch: 0.05 * hit + 0.02 * hit2, vignette: 0.5 };
  };
  F.demos.field = { build() { this.o = F.makeField(); return this.o.group; }, set(t) { this.o.set({ t }); }, cam: F.fieldCam, look: F.fieldLook };
}
