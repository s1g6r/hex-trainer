/* The set: walnut floor, wool rug, night wall, window, lamp, armchair, side table,
   and the props that live in it (cane, tired old band, dust). 1 unit = 10 cm. */
{
  const T = THREE, F = Film, PI = Math.PI, { rng, mat, mesh, clamp, lerp, smooth } = F, V = (x, y, z) => new T.Vector3(x, y, z);

  /* ---------- surfaces are painted once on the graphics chip ---------- */
  const NOISE = `
    float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float h1(float n){return h2(vec2(n*1.37+3.1,n*.71+9.7));}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    float vp(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec2 a=mod(i,per),b=mod(i+1.,per);return mix(mix(h2(a),h2(vec2(b.x,a.y)),f.x),mix(h2(vec2(a.x,b.y)),h2(b),f.x),f.y);}
    float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s/.97;}
    float fbp(vec2 p,vec2 per){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vp(p,per);p*=2.;per*=2.;a*=.5;}return s/.985;}`;
  const WOOD = `
    /* p in units: x across the board, y along it. straight 0 = wide cathedral figure, 1 = fine straight grain */
    void wood(vec2 p,float s,float straight,out vec3 col,out float hgt,out float rgh){
      vec2 q=p;q.x+=.16*(vn(vec2(p.y*.32,s*7.3))-.5)+.035*(vn(vec2(p.y*1.5,s*3.1+4.))-.5);
      float ox=(h1(s+1.)-.5)*1.7+straight*2.4,dep=.22+.45*h1(s+2.)+1.1*(vn(vec2(p.y*.13+s*3.,1.5))-.5)+.05*vn(vec2(p.y*.9,s));
      float r=length(vec2(q.x-ox,dep))+.045*(fbm(vec2(q.x*2.6,p.y*.55)+s*11.)-.5);
      float ring=r*(10.+9.*h1(s+3.))+.9*vn(vec2(r*5.,s))+.35*vn(vec2(q.x*9.,p.y*.8)+s);float saw=fract(ring),late=smoothstep(.15,.93,saw)*(1.-smoothstep(.93,1.,saw)),yr=h1(floor(ring)+s*13.);
      float fib=fbm(vec2(q.x*46.,p.y*1.3)+s*5.),fine=vn(vec2(q.x*260.,p.y*7.)+s),broad=fbm(vec2(q.x*2.4,p.y*.22)+s*21.);
      float pore=0.;for(int k=0;k<2;k++){vec2 c=vec2(q.x*(110.+60.*float(k)),p.y*(5.+4.*float(k))+37.*float(k));c.y+=h1(floor(c.x)+s)*9.;vec2 i=floor(c),f=fract(c)-.5;float a=h2(i+s*3.7+float(k)*51.);
        float w=smoothstep(.5,.12,abs(f.x))*smoothstep(.5,.3,abs(f.y+(a-.5)*.2));pore=max(pore,w*step(.70-.22*(1.-late),a)*(.55+.45*h2(i+9.)));}
      vec3 A=vec3(.128,.074,.043),B=vec3(.036,.018,.0105),C=vec3(.086,.046,.027);
      float k=clamp(late*(.35+.65*yr)*.62+(fib-.5)*.42+(broad-.5)*.9+.04,0.,1.);
      col=mix(mix(A,C,smoothstep(0.,.45,k)),B,smoothstep(.3,1.,k));col*=.92+.16*fine;col*=mix(vec3(1.),vec3(1.12,.98,.86),vn(vec2(p.y*.4,q.x)+s*4.));
      col*=1.-.42*pore;col*=.93+.16*vn(vec2(p.y*2.2+q.x*1.4,q.x*.9)+s*8.);
      hgt=.72-.55*pore+.10*(fine-.5)+.14*(fib-.5)-.10*late;
      rgh=.29+.16*(fbm(p*vec2(1.1,.7)+s*2.)-.4)+.10*pore+.04*late+.03*(fine-.5);
    }`;
  const bake = (w, h, body, { srgb = false, wrap = T.RepeatWrapping, half = false } = {}) => {
    const gl = F.gl, rt = new T.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: wrap, wrapT: wrap, anisotropy: 16, type: half ? T.HalfFloatType : T.UnsignedByteType, colorSpace: srgb ? T.SRGBColorSpace : T.NoColorSpace });
    const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + NOISE + WOOD + body, depthTest: false, depthWrite: false }), q = new T.Mesh(new T.PlaneGeometry(2, 2), m), s = new T.Scene(); q.frustumCulled = false; s.add(q);
    const was = gl.getRenderTarget(), ac = gl.autoClear; gl.autoClear = true; gl.setRenderTarget(rt); gl.render(s, new T.Camera()); gl.setRenderTarget(was); gl.autoClear = ac; m.dispose(); q.geometry.dispose(); return rt.texture;
  };
  const once = {}, keep = (k, fn) => once[k] || (once[k] = fn());
  const tex = (t, u, v, ox = 0, oy = 0) => { const c = t.clone(); c.repeat.set(u, v); c.offset.set(ox, oy); return c; };  // unused by hero parts: their geometry carries true-scale uvs

  const TX = {
    get floor() { return keep('floor', () => { const b = 'void main(){float k=floor(v.x*6.);vec2 p=vec2((fract(v.x*6.)-.5)*1.5,v.y*9.);vec3 c;float h,r;wood(p,k*3.7+1.3,h1(k+40.)*.35,c,h,r);'; return { map: bake(4096, 4096, b + 'gl_FragColor=vec4(c,1.);}', { srgb: true, wrap: T.MirroredRepeatWrapping }), data: bake(4096, 4096, b + 'gl_FragColor=vec4(h,r,0.,1.);}', { wrap: T.MirroredRepeatWrapping }) }; }); },
    get table() { return keep('table', () => { const b = 'void main(){vec2 p=(v-.5)*10.8;float k=floor((p.x+20.)/1.9);vec2 q=vec2(fract((p.x+20.)/1.9)-.5,p.y+k*5.3);q.x*=1.9;vec3 c;float h,r;wood(q,k*5.1+2.7,.1,c,h,r);float g=smoothstep(.95,.944,abs(q.x));c*=mix(.55,1.,g)*(.9+.22*h1(k));h-=.25*(1.-g);'; return { map: bake(4096, 4096, b + 'gl_FragColor=vec4(c,1.);}', { srgb: true }), data: bake(4096, 4096, b + 'gl_FragColor=vec4(h,r,0.,1.);}') }; }); },
    get stick() { return keep('stick', () => { const b = 'void main(){vec2 p=vec2(abs(v.x-.5)*.9,v.y*10.);vec3 c;float h,r;wood(p,8.8,1.,c,h,r);'; return { map: bake(1024, 4096, b + 'gl_FragColor=vec4(c*vec3(.95,.72,.62),1.);}', { srgb: true, wrap: T.MirroredRepeatWrapping }), data: bake(1024, 4096, b + 'gl_FragColor=vec4(h,r-.04,0.,1.);}', { wrap: T.MirroredRepeatWrapping }) }; }); },
    get plaster() { return keep('plaster', () => bake(2048, 2048, 'void main(){float a=fbp(v*vec2(6.,4.),vec2(6.,4.)),b=fbp(v*vec2(22.,9.)+a*2.,vec2(22.,9.)),c=vp(v*420.,vec2(420.));gl_FragColor=vec4(.5+(a-.5)*.6+(b-.5)*.5+(c-.5)*.05,.8+(b-.5)*.35,clamp(.5+(a-.5)*1.3+(b-.5)*.5,0.,1.),1.);}')); },
    /* wool yarn seen close: strands wound round the tuft */
    get yarn() { return keep('yarn', () => bake(512, 512, 'void main(){float a=vp(vec2(v.x*22.+v.y*8.,v.y*5.),vec2(22.,5.)),b=vp(vec2(v.x*46.+v.y*12.,v.y*9.),vec2(46.,9.)),c=vp(vec2(v.x*90.+v.y*20.,v.y*12.),vec2(90.,12.));float k=a*.35+b*.4+c*.25;k=smoothstep(.2,.8,k);gl_FragColor=vec4(vec3(.42+.58*k),1.);}')); },
    /* boucle: curled loops of yarn, r = height, g = shade */
    get boucle() { return keep('boucle', () => bake(2048, 2048, `void main(){float N=26.,H=0.,S=0.;for(int L=0;L<3;L++){vec2 g=v*N+float(L)*vec2(7.3,3.1),i=floor(g),f=g-i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),c=mod(i+o,vec2(N));float a=h2(c+float(L)*31.),b=h2(c+5.+float(L)*17.);vec2 d=f-o-vec2(a,b);float t=a*6.28;d=mat2(cos(t),-sin(t),sin(t),cos(t))*d;d.y*=1.+.7*b;float R=.30+.22*a,ang=atan(d.y,d.x),w=.115,q=abs(length(d)-R)/w;if(q<1.){float z=.25*float(L)+.35*h2(c+2.)+.16*sin(ang+a*9.);float h=z+.30*sqrt(1.-q*q)+.03*sin(ang*26.+q*3.);if(h>H){H=h;S=b;}}}}
      gl_FragColor=vec4(clamp(H*.8,0.,1.),clamp(.35+H*.62+.2*(S-.5),0.,1.),0.,1.);}`)); },
    get linen() { return keep('linen', () => bake(1024, 512, 'void main(){vec2 n=vec2(150.,70.);float u=v.x*n.x*2.,w=v.y*n.y*2.;float a=.5+.5*cos(3.14159*2.*u),b=.5+.5*cos(3.14159*2.*w);float tu=vp(vec2(floor(u),v.y*9.),vec2(300.,9.)),tw=vp(vec2(v.x*14.,floor(w)),vec2(14.,140.));float slub=smoothstep(.74,1.,tu)+smoothstep(.74,1.,tw);float k=.80+.10*a*b+.12*(tu-.5)+.14*(tw-.5)-.16*slub;gl_FragColor=vec4(k,k,k,1.);}')); },
    get iron() { return keep('iron', () => bake(1024, 1024, 'void main(){float a=fbp(v*vec2(5.),vec2(5.)),b=fbp(v*vec2(19.)+a,vec2(19.)),c=vp(v*300.,vec2(300.));float chip=smoothstep(.70,.715,a*.45+b*.6+.05*c);gl_FragColor=vec4(.6-.4*chip+.10*c+.08*b,.62+.2*c+.15*chip,chip,1.);}')); },
  };

  /* ---------- small changes to the standard material ---------- */
  /* pool: the key and sky light fall off away from the middle of the set, as if hung over it. bump: bumpScale is a true height in units at any distance. */
  const POOL = { value: new T.Vector4(0, 0, 10.5, 18) }, POOLK = { value: 0.2 };
  const GLOSS = {};
  const hook = (m, { pool = true, glow, mirror, dust, flat } = {}) => {
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', `#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;`);
      let f = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + (pool ? 'uniform vec4 pool;uniform float poolK;' : '') + (glow ? 'uniform vec3 bulb;uniform float hot;' : '') + (dust ? 'uniform float dusty;' + NOISE : '') + (mirror ? 'uniform sampler2D mT;uniform vec2 mR;uniform float mS,mK;float hm(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}' : ''));
      f = f.replace('#include <bumpmap_pars_fragment>', T.ShaderChunk.bumpmap_pars_fragment.replace('normalize( dFdx( surf_pos.xyz ) )', 'dFdx( surf_pos.xyz )').replace('normalize( dFdy( surf_pos.xyz ) )', 'dFdy( surf_pos.xyz )'));
      if (flat) f = f.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
      if (pool) { s.uniforms.pool = POOL; s.uniforms.poolK = POOLK; const k = 'getDirectionalLightInfo( directionalLight, directLight );'; f = f.replace('#include <lights_fragment_begin>', 'float poolF=mix(1.,poolK,smoothstep(pool.z,pool.w,length(vWp.xz-pool.xy)));\n' + T.ShaderChunk.lights_fragment_begin.replace(k, k + ' directLight.color *= poolF;')); }
      if (glow) { s.uniforms.bulb = glow.bulb; s.uniforms.hot = glow.hot; f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {vec3 rd=normalize(vWp-cameraPosition),b=bulb-cameraPosition;float d2=dot(b,b)-pow(dot(b,rd),2.);float g=.20+.62*exp(-d2*.55)+1.25*exp(-d2*2.6);float up=vWp.y-bulb.y;g*=1.-.16*smoothstep(.4,1.7,abs(up));if(!gl_FrontFacing)g=.5+1.3*exp(-d2*.8);totalEmissiveRadiance*=g*hot;}`); }
      if (mirror) { s.uniforms.mT = mirror.mT; s.uniforms.mR = mirror.mR; s.uniforms.mS = mirror.mS; s.uniforms.mK = mirror.mK; f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {vec3 upv=(viewMatrix*vec4(0.,1.,0.,0.)).xyz,dn=(normal-nonPerturbedNormal)*.4+(nonPerturbedNormal-upv);float nv=saturate(dot(normal,normalize(vViewPosition)));vec2 g=gl_FragCoord.xy+floor(mS*vec2(911.,377.));float r1=hm(g),r2=hm(g+113.);float s1=roughnessFactor*roughnessFactor*.17*sqrt(-2.*log(r1*.98+.01));vec2 o=dn.xy+s1*vec2(cos(6.2832*r2)*max(nv,.12),sin(6.2832*r2));
        vec2 q=gl_FragCoord.xy/mR;q.x=1.-q.x;q+=vec2(o.x,-o.y)*.55;vec3 mc=min(texture2D(mT,q).rgb,vec3(9.));float fr=.045+.955*pow(1.-nv,5.)*(1.-.55*roughnessFactor);reflectedLight.indirectSpecular+=mc*fr*mK*vec3(1.,.95,.9);}`); }
      if (dust) { s.uniforms.dusty = dust; f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {vec3 dn=normalize(cross(dFdx(vWp),dFdy(vWp)));float n=vn(vWp.xz*9.+vWp.y*7.)*.5+vn(vWp.xy*31.+vWp.z*23.)*.3+vn(vWp.zy*90.+vWp.x*70.)*.2;float k=dusty*clamp(.16+.8*abs(dn.y)+(n-.5)*1.5,0.,1.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.19,.175),k*.8);roughnessFactor=mix(roughnessFactor,1.,k);}`); }
      s.fragmentShader = f;
    };
    m.customProgramCacheKey = () => ['set', pool, !!glow, !!mirror, !!dust, !!flat].join(); return m;
  };
  const sm = (h, r, o = {}, k) => hook(mat(h, r, o), k);

  /* ---------- geometry tools ---------- */
  /* surface from a function of (u,v) in 0..1, with uvs in real units */
  const grid = (nu, nv, fn, uv, flip) => { const p = [], t = [], ix = [], o = V(); for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { fn(i / nu, j / nv, o); p.push(o.x, o.y, o.z); const q = uv ? uv(i / nu, j / nv, o) : [i / nu, j / nv]; t.push(q[0], q[1]); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; flip ? ix.push(a, a + 1, b, b, a + 1, b + 1) : ix.push(a, b, a + 1, b, b + 1, a + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(t, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const lathe = (pts, n = 64) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n);
  /* a smooth profile: corners rounded by r */
  const soft = (pts, r = 0.04, n = 5) => { const o = [], a = new T.Vector2(), b = new T.Vector2(); pts.forEach((p, i) => { if (!i || i === pts.length - 1) return o.push([p[0], p[1]]); const c = new T.Vector2(...p); a.set(...pts[i - 1]).sub(c); b.set(...pts[i + 1]).sub(c); const k = Math.min(p[2] || r, a.length() * 0.49, b.length() * 0.49); a.setLength(k).add(c); b.setLength(k).add(c); for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; o.push([u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y]); } }); return o; };
  const fuseGeo = list => { let n = 0; const L = list.map(g => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; }), out = new T.BufferGeometry(); [['position', 3], ['normal', 3], ['uv', 2]].forEach(([k, s]) => { const a = new Float32Array(n * s); let o = 0; L.forEach(g => { if (g.attributes[k]) a.set(g.attributes[k].array, o); o += g.attributes.position.count * s; }); out.setAttribute(k, new T.BufferAttribute(a, s)); }); return out; };
  /* join all children that share a material */
  const fuse = g => { const by = new Map(); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(); g.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.own) { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); } }); by.forEach((L, m) => { const geo = fuseGeo(L.map(o => o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)))); L.forEach(o => o.removeFromParent()); g.add(mesh(geo, m)); }); return g; };
  const tube = (pts, r, n = 40, s = 12) => { const c = new T.CatmullRomCurve3(pts.map(p => V(...p))); return new T.TubeGeometry(c, n, r, s); };
  const lump = (x, y, z) => Math.sin(x * 1.9 + z * 1.1) * Math.sin(y * 2.3 + 1.7) * 0.5 + Math.sin(x * 4.1 + y * 3.3) * Math.sin(z * 4.7 + 0.6) * 0.3 + Math.sin(x * 8.9 - z * 7.7) * Math.sin(y * 9.3) * 0.2;

  /* ---------- the floor gives back a soft picture of the room ---------- */
  const reflecting = hide => {
    const rt = new T.WebGLRenderTarget(405, 720, { type: T.HalfFloatType, colorSpace: T.LinearSRGBColorSpace }), vc = new T.PerspectiveCamera(), u = { mT: { value: rt.texture }, mR: { value: new T.Vector2(1080, 1920) }, mS: { value: 0 }, mK: { value: 1 } }; let busy = false; vc.matrixAutoUpdate = vc.matrixWorldAutoUpdate = false;
    const see = (gl, scene, cam) => {
      u.mR.value.set(F.W, F.H); u.mS.value = Math.abs(cam.projectionMatrix.elements[8] * 7919 + cam.projectionMatrix.elements[9] * 6101 + cam.position.x * 331) % 1;
      if (busy || F.noMirror || cam.matrixWorld.elements[13] < 0.02) return; busy = true;
      const e = vc.matrixWorld.copy(cam.matrixWorld).elements; e[1] *= -1; e[5] *= -1; e[9] *= -1; e[13] *= -1; e[0] *= -1; e[1] *= -1; e[2] *= -1; vc.matrixWorldInverse.copy(vc.matrixWorld).invert(); vc.projectionMatrix.copy(cam.projectionMatrix); vc.projectionMatrix.elements[8] *= -1; vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert(); vc.near = cam.near; vc.far = cam.far;
      const was = gl.getRenderTarget(), au = gl.shadowMap.autoUpdate, ac = gl.autoClear, wa = scene.matrixWorldAutoUpdate, vis = hide().map(o => [o, o.visible]); vis.forEach(([o]) => (o.visible = false)); gl.shadowMap.autoUpdate = false; gl.autoClear = true; scene.matrixWorldAutoUpdate = false;
      gl.setRenderTarget(rt); gl.render(scene, vc);
      gl.setRenderTarget(was); gl.shadowMap.autoUpdate = au; gl.autoClear = ac; scene.matrixWorldAutoUpdate = wa; vis.forEach(([o, v]) => (o.visible = v)); busy = false;
    }; return { u, see };
  };

  /* ---------- walnut boards, each one its own piece ---------- */
  const makeFloor = (hide = [], { x0 = -21, x1 = 21, z0 = -17, z1 = 30 } = {}) => {
    const g = new T.Group(), r = rng(911), W = 1.4, pos = [], nor = [], uv = [], colr = [], ix = [], BV = 0.017; for (let i = 0; i < 9; i++) r();
    const board = (cx, za, zb) => {
      const w = W / 2 - 0.0055 - r() * 0.003, y = -0.003 - r() * 0.006, tx = (r() - 0.5) * 0.007, tz = (r() - 0.5) * 0.0022, k = Math.floor(r() * 6), off = r() * 18, flip = r() < 0.5 ? -1 : 1, tone = 0.8 + r() * 0.4, red = 0.97 + r() * 0.05, zc = (za + zb) / 2; za += 0.004; zb -= 0.004;
      const put = (x, dy, z, nx, ny, nz) => { pos.push(cx + x, y + dy, z); const l = Math.hypot(nx + tx, ny, nz + tz); nor.push((nx + tx) / l, ny / l, (nz + tz) / l); uv.push((k + 0.5 + flip * x / 1.5) / 6, (z * flip + off) / 9); colr.push(tone * red, tone, tone / red); return pos.length / 3 - 1; };
      const xs = [-1, -0.6, 0, 0.6, 1], row = [za + BV, zb - BV].map(z => xs.map(q => put(q * (w - BV), 0, z, q * 0.004, 1, 0))); for (let i = 0; i < 4; i++) ix.push(row[0][i], row[1][i], row[0][i + 1], row[1][i], row[1][i + 1], row[0][i + 1]);
      const ring = (inx, dy, ny) => [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => a ? [put(a * (w - inx), dy, za + inx, a * (1 - ny), ny, 0), put(a * (w - inx), dy, zb - inx, a * (1 - ny), ny, 0)] : [put(-(w - inx), dy, b < 0 ? za + inx : zb - inx, 0, ny, b * (1 - ny)), put(w - inx, dy, b < 0 ? za + inx : zb - inx, 0, ny, b * (1 - ny))]);
      const R = [ring(BV, 0, 1), ring(BV * 0.3, -BV * 0.3, 0.5), ring(0, -BV, 0), ring(0, -0.12, 0)]; for (let i = 0; i < 3; i++) for (let s = 0; s < 4; s++) { const [a, b] = R[i][s], [c, d] = R[i + 1][s]; if (s === 0 || s === 3) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, b, d, c); }
    };
    let n = 0; for (let x = x0 + W / 2; x < x1; x += W, n++) { let z = z0 - r() * 9; while (z < z1) { const l = 7.5 + r() * 7; if (z + l > z0) board(x, Math.max(z, z0), z + l); z += l; } }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new T.Float32BufferAttribute(colr, 3)); geo.setIndex(ix);
    const { u, see } = reflecting(() => [g, ...hide]), m = sm('#ffffff', 1, { map: TX.floor.map, bumpMap: TX.floor.data, bumpScale: 0.0013, roughnessMap: TX.floor.data, vertexColors: true, envMapIntensity: 0.4, side: T.DoubleSide }, { mirror: u });
    const top = mesh(geo, m); top.castShadow = false; top.frustumCulled = false; top.onBeforeRender = see; g.add(top); const under = mesh(new T.PlaneGeometry(60, 60).rotateX(-PI / 2), mat('#050302', 1, { envMapIntensity: 0, specularIntensity: 0 }), 0, -0.1, 4); under.castShadow = false; g.add(under); g.userData.mirror = u; return g;
  };

  /* ---------- hand-tufted wool rug: every tuft is a real twist of yarn ---------- */
  const makeRug = (R = 7.5) => {
    const g = new T.Group(), r = rng(4242), top = 0.12;
    const edge = a => R + 0.035 * Math.sin(a * 5 + 1) + 0.025 * Math.sin(a * 13 + 2.2) + 0.018 * Math.sin(a * 31);
    const under = grid(180, 8, (u, v, o) => { const a = u * 2 * PI, e = edge(a) - 0.17, k = Math.min(1, v / 0.9); o.set(Math.cos(a) * e * k, v > 0.9 ? 0.002 : 0.045, -Math.sin(a) * e * k); }); const um = mesh(under, mat('#2c241b', 1, { envMapIntensity: 0.15, side: T.DoubleSide })); um.castShadow = false; g.add(um);
    /* yarn end: two plies twisted together, cut and slightly open at the top */
    const NS = 8, ring = [[0.000, 0.030, 0.16], [0.055, 0.036, 0.42], [0.090, 0.0395, 0.74], [0.110, 0.034, 0.98], [0.1195, 0.018, 1.08]], bp = [], bn = [], bu = [], bc = [], bi = [];
    ring.forEach(([y, rad, c], j) => { for (let i = 0; i <= NS; i++) { const a = i / NS * 2 * PI, ply = 1 + 0.17 * Math.cos(2 * a - y * 26), q = rad * ply; bp.push(Math.cos(a) * q, y, Math.sin(a) * q); const up = [0.2, 0.3, 0.55, 1.5, 4][j], l = Math.hypot(1, up); bn.push(Math.cos(a) / l, up / l, Math.sin(a) / l); bu.push(i / NS * 1.0, y * 8); const cc = c * (1 - 0.22 * (0.5 - 0.5 * Math.cos(2 * a - y * 26))); bc.push(cc, cc, cc); } });
    for (let j = 0; j < ring.length - 1; j++) for (let i = 0; i < NS; i++) { const a = j * (NS + 1) + i, b = a + NS + 1; bi.push(a, b, a + 1, b, b + 1, a + 1); } { const c = bp.length / 3; bp.push(0, 0.121, 0); bn.push(0, 1, 0); bu.push(0.5, 1); bc.push(1, 1, 1); const s = (ring.length - 1) * (NS + 1); for (let i = 0; i < NS; i++) bi.push(s + i, c, s + i + 1); }
    const pack = (p, n, u, c, i) => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); q.setAttribute('color', new T.Float32BufferAttribute(c, 3)); q.setIndex(i); return q; }, bodyG = pack(bp, bn, bu, bc, bi);
    /* loose fibres that spring from the yarn ends */
    const fuzz = seed => { const q = rng(seed), p = [], n = [], u = [], c = [], ix = []; for (let i = 0; i < 9; i++) q(); for (let i = 0; i < 44; i++) { const a = q() * 2 * PI, r0 = 0.004 + q() * 0.034, d = a + (q() - 0.5) * 4.4, len = 0.022 + q() * 0.040, w = 0.0007 + q() * 0.0008, y0 = 0.120 - r0 * r0 * 19 - q() * 0.006, lift = 0.1 + q() * q() * 0.9, curl = (q() - 0.5) * 3.4; const hue = 0.75 + q() * 0.5; let x = Math.cos(a) * r0, y = y0, z = Math.sin(a) * r0, dir = d, el = lift * 1.3; const s0 = p.length / 3, S = 3; for (let k = 0; k <= S; k++) { const t = k / S, ww = w * (1 - t * 0.75), px = -Math.sin(dir), pz = Math.cos(dir); [-1, 1].forEach(s => { p.push(x + px * ww * s, y, z + pz * ww * s); const nx = px * s * 0.6, ny = 0.8, nz = pz * s * 0.6, l = Math.hypot(nx, ny, nz); n.push(nx / l, ny / l, nz / l); u.push(0.5, 0.5); const cc = (0.8 + 0.45 * t) * hue; c.push(cc, cc, cc); }); const st = len / S; x += Math.cos(dir) * Math.cos(el) * st; z += Math.sin(dir) * Math.cos(el) * st; y += Math.sin(el) * st; dir += curl / S; el -= 0.5; } for (let k = 0; k < S; k++) { const a = s0 + k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } return pack(p, n, u, c, ix); };
    const wool = { map: TX.yarn, bumpMap: TX.yarn, bumpScale: 0.004, vertexColors: true, sheen: 0.55, sheenRoughness: 0.6, sheenColor: new T.Color('#fff0d8'), envMapIntensity: 0.4, specularIntensity: 0.25 }, body = sm('#ffffff', 1, wool), hair = sm('#d8d8d8', 1, Object.assign({}, wool, { bumpMap: null, map: null, side: T.DoubleSide }), { flat: true });
    const cells = {}, S = 0.0635, C = 3.2, n2 = (x, z) => Math.sin(x * 0.8 + Math.sin(z * 0.6) * 1.3) * Math.sin(z * 0.9 + 0.4 + Math.sin(x * 0.5)) , half = Math.ceil(R / S) + 2;
    const bone = new T.Color('#d6cdba'), dark = new T.Color('#6b5f50'), q = new T.Color(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = V(), Z = V();
    for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) {
      const x = (i + (j & 1) * 0.5) * S * 1.07 + (r() - 0.5) * 0.022, z = j * S * 0.93 + (r() - 0.5) * 0.022, d = Math.hypot(x, z), a = Math.atan2(-z, x), e = edge(a) - 0.03 + (r() - 0.5) * 0.05; if (d > e) continue;
      const rim = clamp((d - e + 0.22) / 0.22), drift = n2(x, z), bd = d + 0.012 * Math.sin(a * 90) + (r() - 0.5) * 0.03, band = bd > 6.28 && bd < 6.62, line = Math.abs(bd - 6.20) < 0.045 || Math.abs(bd - 6.70) < 0.045;
      const lx = drift * 0.16 + (r() - 0.5) * 0.36 + Math.cos(a) * rim * 0.8, lz = Math.cos(x * 0.7 + z * 0.4) * 0.12 + (r() - 0.5) * 0.36 - Math.sin(a) * rim * 0.8, h = (0.93 + r() * 0.2 + 0.05 * Math.sin(x * 3.1 + Math.sin(z * 2.3)) * Math.sin(z * 2.9 + 1)) * (1 - rim * 0.28) * (line ? 0.72 : 1);
      E.set(lz, r() * 2 * PI, -lx, 'XZY'); Q.setFromEuler(E); P.set(x, 0.004, z); Z.set(0.95 + r() * 0.24, h, 0.95 + r() * 0.24); M.compose(P, Q, Z);
      q.copy(band ? dark : bone); const v = (1 + rim * 0.7) * (0.78 + r() * 0.36) * (1 + drift * 0.05) * (r() < 0.05 ? 0.78 : 1), w = (r() - 0.5) * 0.05; q.r *= v * (1 + w); q.g *= v; q.b *= v * (1 - w * 1.6); if (line) q.multiplyScalar(0.82);
      const key = Math.floor((x + 99) / C) + ',' + Math.floor((z + 99) / C); (cells[key] = cells[key] || { m: [], c: [], x: 0, z: 0 }); const k = cells[key]; k.m.push(M.clone()); k.c.push(q.clone()); k.x += x; k.z += z;
    }
    let v = 0; Object.values(cells).forEach(k => {
      const n = k.m.length; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[k.m[i], k.m[j]] = [k.m[j], k.m[i]];[k.c[i], k.c[j]] = [k.c[j], k.c[i]]; } const cx = k.x / n, cz = k.z / n;
      [[bodyG, body], [v++ % 2 ? fuzz(31) : fuzz(77), hair]].forEach(([geo, m], w) => { const o = new T.InstancedMesh(geo, m, n); k.m.forEach((q, i) => { o.setMatrixAt(i, q); o.setColorAt(i, k.c[i]); }); o.receiveShadow = true; o.castShadow = false; g.add(o); if (w) o.onBeforeRender = (gl, s, cam) => { const e = cam.matrixWorld.elements, d = Math.max(0.5, Math.hypot(e[12] - cx, e[13], e[14] - cz) - C * 0.6), ppu = F.H / 2 * cam.projectionMatrix.elements[5] / d; o.count = Math.max(1, Math.round(n * clamp((ppu - 60) / 560, 0.03, 1))); }; });
    }); g.userData.top = top; return g;
  };

  /* ---------- wall, window, curtains ---------- */
  const makeWall = () => {
    const g = new T.Group(), Zw = -17, navy = sm('#39415a', 0.92, { bumpMap: TX.plaster, bumpScale: 0.05, roughnessMap: TX.plaster, envMapIntensity: 0.22 }), pg = new T.PlaneGeometry(60, 34); { const u = pg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 6, u.getY(i) * 3.4); }
    const w = mesh(pg, navy, 0, 17, Zw); w.castShadow = false; g.add(w);
    const trim = sm('#2b3246', 0.85, { envMapIntensity: 0.4 }), prof = new T.Shape(); prof.moveTo(0, 0); prof.lineTo(0.2, 0); prof.lineTo(0.2, 0.95); prof.quadraticCurveTo(0.2, 1.08, 0.13, 1.1); prof.quadraticCurveTo(0.06, 1.13, 0.08, 1.22); prof.quadraticCurveTo(0.08, 1.32, 0, 1.34); prof.closePath(); const sk = new T.ExtrudeGeometry(prof, { depth: 60, bevelEnabled: false, curveSegments: 10 }); sk.rotateY(-PI / 2); sk.rotateY(0); sk.translate(30, 0, 0); const skm = mesh(sk, trim, 0, 0, Zw); skm.material.side = T.DoubleSide; g.add(skm);
    const win = new T.Group(); win.position.set(-6.3, 9.4, Zw); g.add(win); const pane = { value: 1 };
    const sky = new T.ShaderMaterial({ uniforms: { k: pane }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float k;' + NOISE + `void main(){float y=v.y;vec3 c=mix(vec3(.30,.20,.20),vec3(.075,.12,.26),smoothstep(.12,.55,y));c=mix(c,vec3(.022,.045,.13),smoothstep(.45,1.05,y));c*=.9+.25*fbm(v*vec2(3.,9.));
      float a=.20+.06*fbm(vec2(v.x*4.,1.))+.05*sin(v.x*5.+1.),b=.10+.12*fbm(vec2(v.x*7.+3.,5.));c=mix(c,vec3(.035,.05,.10),smoothstep(.02,-.02,y-a));c=mix(c,vec3(.010,.014,.030),smoothstep(.012,-.012,y-b));
      float tr=fbm(v*vec2(9.,11.)+4.)+.55*smoothstep(.55,1.,v.x)*smoothstep(1.,.2,y)-.2;c=mix(c,vec3(.010,.015,.030),smoothstep(.62,.72,tr));
      vec2 g=v*vec2(9.,26.);vec2 i=floor(g);float l=h2(i+3.);if(l>.80&&v.y<.17&&v.y>.03){vec2 f=fract(g)-.5;c+=vec3(1.,.56,.2)*.55*smoothstep(.34,.05,length(f*vec2(1.6,1.)));}
      gl_FragColor=vec4(c*k,1.);}` });
    const pn = new T.Mesh(new T.PlaneGeometry(6, 8.4), sky); pn.position.z = 0.03; win.add(pn); const wood2 = sm('#252a3a', 0.5, { envMapIntensity: 0.5 }), bar = (w, h, d, x, y, z = 0.14) => win.add(mesh(F.pill(w, h, d, 0.03, 0.02), wood2, x, y, z));
    bar(6.7, 0.42, 0.42, 0, 4.4); bar(6.7, 0.34, 0.42, 0, -4.36); bar(0.42, 9, 0.42, -3.14, 0); bar(0.42, 9, 0.42, 3.14, 0); bar(0.22, 8.6, 0.24, 0, 0, 0.12); bar(6.2, 0.22, 0.26, 0, 0.4, 0.13); bar(7.4, 0.2, 1.1, 0, -4.6, 0.5);
    /* linen curtains */
    const cloth = sm('#6a6152', 0.95, { side: T.DoubleSide, bumpMap: TX.linen, bumpScale: 0.01, sheen: 0.4, sheenRoughness: 0.7, sheenColor: new T.Color('#c9b79c'), envMapIntensity: 0.35 }), panel = (x0, w, sgn) => { const c = grid(260, 40, (u, v, o) => { const f = 6, a = (u + 0.035 * Math.sin(u * 13 + x0) + 0.02 * Math.sin(u * 31 + v * 1.2)) * f * 2 * PI + Math.sin(v * 2.6 + u * 7) * 0.9 * v, dp = (0.13 + 0.2 * smooth(v * 1.4)) * (0.62 + 0.38 * Math.sin(u * 17 + x0 * 3 + v * 1.5)), sw = 1 + 0.10 * v; o.set(x0 + sgn * u * w * sw + 0.05 * Math.sin(a * 2), 15.2 - v * 15.05, Zw + 0.75 + dp * Math.sin(a) + 0.12 * Math.sin(u * 9 + v * 2)); }, (u, v) => [u * 5, v * 9]); g.add(mesh(c, cloth)); }; panel(-11.2, 2.5, 1); panel(-1.35, 2.2, -1);
    const rod = sm('#7a5a30', 0.35, { metalness: 0.9 }); g.add(mesh(new T.CylinderGeometry(0.09, 0.09, 11.6, 20).rotateZ(PI / 2), rod, -6.3, 15.25, Zw + 0.75));
    const cool = new T.PointLight('#8aa0e0', 9, 24, 1.6); cool.position.set(-5.2, 9, Zw + 2.6); g.add(cool); fuse(win); g.add(pn); pn.position.set(-6.3, 9.4, Zw + 0.03); g.userData = { pane, cool, win }; return g;
  };

  /* ---------- low linen lamp ---------- */
  const makeLamp = () => {
    const g = new T.Group(), brass = sm('#4a3720', 0.55, { metalness: 0.8, envMapIntensity: 0.5 }), dk = sm('#15120f', 0.6), B = 6.55, hot = { value: 1 }, bulbAt = { value: V(0, B, 0) };
    g.add(mesh(lathe(soft([[0, 0], [1.35, 0], [1.35, 0.16], [1.1, 0.24], [0.2, 0.3], [0.1, 0.42]], 0.05), 96), dk)); g.add(mesh(lathe(soft([[0.0, 0.3], [0.13, 0.3], [0.13, 0.62], [0.065, 0.7], [0.065, 5.6], [0.14, 5.66], [0.14, 5.9], [0.2, 5.95], [0.2, 6.2], [0, 6.22]], 0.02), 40), brass));
    const y0 = 4.95, y1 = 8.35, r0 = 2.25, r1 = 1.5, shadeM = hook(mat('#cdb18a', 0.95, { map: TX.linen, bumpMap: TX.linen, bumpScale: 0.012, emissive: '#ff9a45', emissiveMap: TX.linen, emissiveIntensity: 1.55, side: T.DoubleSide, envMapIntensity: 0.3 }), { glow: { bulb: bulbAt, hot } });
    const shade = mesh(grid(128, 24, (u, v, o) => { const a = u * 2 * PI, k = v, r = lerp(r0, r1, k) + 0.02 * Math.sin(a * 12) * Math.sin(k * PI); o.set(Math.cos(a) * r, lerp(y0, y1, k), -Math.sin(a) * r); }, (u, v) => [u * 2, v]), shadeM); shade.castShadow = false; shade.userData.own = true; shade.onBeforeRender = () => bulbAt.value.setFromMatrixPosition(bulb.matrixWorld); g.add(shade);
    const hem = hook(mat('#8b6f4c', 0.9, { emissive: '#ff8a35', emissiveIntensity: 0.22 }), {}); [[y0, r0], [y1, r1]].forEach(([y, r]) => g.add(mesh(new T.TorusGeometry(r, 0.045, 10, 128).rotateX(PI / 2), hem, 0, y, 0)));
    for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + 0.4; g.add(mesh(tube([[0, 7.95, 0], [Math.cos(a) * 0.7, 8.0, Math.sin(a) * 0.7], [Math.cos(a) * r1, y1 - 0.05, Math.sin(a) * r1]], 0.025, 12, 8), brass)); } g.add(mesh(new T.CylinderGeometry(0.03, 0.03, 1.8, 10), brass, 0, 7.1, 0));
    const bm = mat('#ffffff', 0.4, { emissive: '#ffc47a', emissiveIntensity: 9 }), bulb = mesh(new T.SphereGeometry(0.36, 32, 24), bm, 0, B, 0); bulb.castShadow = false; bulb.userData.own = true; g.add(bulb);
    const chain = tube([[0.2, 6.0, 0.1], [0.32, 5.6, 0.16], [0.33, 4.3, 0.17]], 0.013, 24, 6); g.add(mesh(chain, dk)); g.add(mesh(new T.SphereGeometry(0.06, 16, 12), dk, 0.33, 4.26, 0.17));
    g.add(mesh(tube([[0, 0.12, -1.3], [0.4, 0.05, -2.0], [1.6, 0.05, -2.5], [2.6, 0.05, -3.4], [3.6, 0.05, -4.4]], 0.045, 50, 8), dk));
    const spot = (ang, ty, I, pen) => { const s = new T.SpotLight('#ffb575', I, 40, ang, pen, 1.7); s.position.set(0, B, 0); s.target.position.set(0, ty, 0); s.userData.I = I; g.add(s, s.target); return s; }, L = [spot(1.02, 0, 210, 0.3), spot(0.74, 20, 170, 0.35)], pt = new T.PointLight('#ffb070', 34, 34, 1.7); pt.position.set(0, B, 0); pt.userData.I = 34; g.add(pt); L.push(pt);
    fuse(g); g.userData = { set(k) { hot.value = k; bm.emissiveIntensity = 9 * k; hem.emissiveIntensity = 0.22 * k; L.forEach(l => (l.intensity = l.userData.I * k)); } }; return g;
  };

  /* ---------- olive tree, seen as a shape ---------- */
  const makePlant = () => {
    const g = new T.Group(), r = rng(77), bark = sm('#3a3026', 0.9, { envMapIntensity: 0.3 }), leaves = [], q = new T.Quaternion(), up = V(0, 1, 0); for (let i = 0; i < 9; i++) r();
    const grow = (p, d, len, rad, lv) => { const pts = [p.clone()], c = p.clone(), dir = d.clone(); for (let i = 0; i < 4; i++) { dir.x += (r() - 0.5) * 0.35; dir.z += (r() - 0.5) * 0.35; dir.y += 0.06 - lv * 0.03; dir.normalize(); c.addScaledVector(dir, len / 4); pts.push(c.clone()); if (lv >= 2) for (let k = 0; k < 4; k++) leaves.push([c.clone().addScaledVector(dir, -r() * len / 4), dir.clone(), r() * 6.28, r()]); } g.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, rad, 7), bark)); if (lv < 4) { const n = lv === 0 ? 4 : 3; for (let i = 0; i < n; i++) { const nd = dir.clone(), a = r() * 6.28, s = 0.55 + r() * 0.5; nd.x += Math.cos(a) * s; nd.z += Math.sin(a) * s; nd.normalize(); grow(pts[lv === 0 ? 4 : 2 + Math.floor(r() * 3)], nd, len * (0.62 + r() * 0.22), rad * 0.62, lv + 1); } } };
    grow(V(0, 1.7, 0), V(0.04, 1, 0.03).normalize(), 4.4, 0.13, 0); fuse(g);
    const lg = grid(6, 2, (u, v, o) => { const w = 0.085 * Math.sin(Math.PI * Math.pow(u, 0.8)) + 0.002; o.set((v - 0.5) * 2 * w, u * 0.62, -0.10 * u * u + Math.abs(v - 0.5) * 0.05); }), lm = sm('#4d5a3c', 0.6, { side: T.DoubleSide, envMapIntensity: 0.5 }), im = new T.InstancedMesh(lg, lm, leaves.length), M = new T.Matrix4(), S = V(), dd = V(), cc = new T.Color(); leaves.forEach(([p, d, a, s], i) => { dd.copy(d); dd.x += Math.cos(a) * 1.1; dd.z += Math.sin(a) * 1.1; dd.y += 0.1 - s * 0.5; dd.normalize(); q.setFromUnitVectors(up, dd); M.compose(p, q, S.setScalar(0.6 + s * 0.5)); im.setMatrixAt(i, M); im.setColorAt(i, cc.setScalar(0.7 + s * 0.6)); }); im.castShadow = true; g.add(im);
    g.add(mesh(lathe(soft([[0, 0.02], [0.85, 0.02], [1.12, 1.75], [1.0, 1.75], [0.95, 1.5], [0, 1.5]], 0.07), 72), sm('#57483a', 0.85, { bumpMap: TX.plaster, bumpScale: 0.03, envMapIntensity: 0.4 }))); g.add(mesh(new T.CircleGeometry(0.96, 40).rotateX(-PI / 2), mat('#0d0a07', 1), 0, 1.6, 0)); return g;
  };

  /* ---------- armchair: a curved back wrapped round a deep seat ---------- */
  const makeChair = () => {
    const g = new T.Group(), RC = 3.72, H = 0.76, zb = -0.15, zf = 2.75, straight = zf - zb, arc = PI * RC, LEN = arc + straight * 2, bou = sm('#a98f6f', 1, { map: null, bumpMap: TX.boucle, bumpScale: 0.055, sheen: 0.6, sheenRoughness: 0.55, sheenColor: new T.Color('#ffe6c4'), envMapIntensity: 0.4, specularIntensity: 0.2 });
    bou.map = TX.boucleTint = keep('boucleTint', () => bake(1024, 1024, 'void main(){gl_FragColor=vec4(1.);}'));
    const at = (s, o, n) => { if (s < straight) { o.set(-RC, 0, zf - s); n.set(-1, 0, 0); } else if (s > straight + arc) { o.set(RC, 0, zb + (s - straight - arc)); n.set(1, 0, 0); } else { const a = (s - straight) / RC; o.set(-Math.cos(a) * RC, 0, zb - Math.sin(a) * RC); n.set(-Math.cos(a), 0, -Math.sin(a)); } };
    const c = V(), n = V(); let across = 0, along = 0; g.add(mesh(grid(260, 72, (u, v, o) => {
      const s = u * LEN; at(s, c, n); const d = Math.min(s, LEN - s), cap = d < H ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - d / H, 2.4))) : 1, k = smooth((d - 1.2) / 6.2), top = lerp(6.35, 8.9, k) - (1 - cap) * 0.7, bot = 0.95, a = v * 2 * PI - PI / 2, ca = Math.cos(a), sa = Math.sin(a), e = 0.62, px = Math.sign(ca) * Math.pow(Math.abs(ca), e) * H * cap, hy = (top - bot) / 2, py = (top + bot) / 2 + Math.sign(sa) * Math.pow(Math.abs(sa), 0.36) * hy;
      { const cp = d < H ? smooth(1 - d / H) : 0, tp = smooth((Math.abs(sa) - 0.8) / 0.2); along = s + px * cp * (s < LEN / 2 ? 1 : -1); across = py + px * tp * (1 - cp); } const lean = smooth((py - 3) / 6) * 0.42, puff = 1 + 0.10 * Math.sin(clamp((py - bot) / (top - bot)) * PI); o.copy(c).addScaledVector(n, px * puff + lean); o.y = py; const l = lump(o.x, o.y, o.z) * 0.035; o.addScaledVector(n, l);
    }, (u, v) => [along / 2.4, across / 2.4], true), bou));
    const slab = (y0, y1, crown, grow, r) => grid(120, 44, (u, v, o) => { const a = u * 2 * PI, sx = Math.cos(a), sz = -Math.sin(a), ex = sz < 0 ? 2 : lerp(2, 7, smooth(sz * 2.5)), m = Math.pow(Math.pow(Math.abs(sx), ex) + Math.pow(Math.abs(sz), ex), -1 / ex), RX = 3.02 + grow, RZ = (sz > 0 ? 3.25 : 3.05) + grow; let k, y; if (v < 0.42) { k = v / 0.42; y = y1 + crown * (1 - k * k); k *= (1 - r / RX); } else if (v < 0.86) { const b = (v - 0.42) / 0.44 * PI, h = (y1 - y0) / 2; k = 1 - r / RX + Math.pow(Math.sin(b), 0.75) * r / RX; y = (y0 + y1) / 2 + Math.sign(Math.cos(b)) * Math.pow(Math.abs(Math.cos(b)), 0.55) * h; } else { k = (1 - (v - 0.86) / 0.14) * (1 - r / RX); y = y0; } o.set(sx * m * RX * k, y, sz * m * RZ * k); o.y += lump(o.x * 0.8, 3, o.z) * 0.03; }, (u, v, o) => [(o.x + o.y * 0.5) / 2.4, (o.z - o.y) / 2.4], true);
    g.add(mesh(slab(2.75, 4.18, 0.12, 0, 0.55), bou)); g.add(mesh(slab(1.0, 2.7, 0, 0.12, 0.3), bou));
    const leg = sm('#ffffff', 1, { map: TX.stick.map, roughnessMap: TX.stick.data }); [[-2.7, 2.5], [2.7, 2.5], [-2.5, -2.3], [2.5, -2.3]].forEach(([x, z]) => g.add(mesh(lathe(soft([[0, 0], [0.2, 0], [0.33, 1.1], [0, 1.1]], 0.03), 28), leg, x, 0, z)));
    fuse(g); return g;
  };

  /* ---------- round walnut side table ---------- */
  const makeTable = () => {
    const g = new T.Group(), R = 5.2, Y = 7.2, m = sm('#ffffff', 1, { map: TX.table.map, bumpMap: TX.table.data, bumpScale: 0.0018, roughnessMap: TX.table.data, envMapIntensity: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.35 });
    const flat = geo => { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, z) || 1; const k = 1 + (Y - y) / l * 0.6; u.setXY(i, x * k / 10.8 + 0.5, z * k / 10.8 + 0.5); } return geo; };
    g.add(mesh(flat(lathe(soft([[0, Y - 0.62], [3.9, Y - 0.62], [5.0, Y - 0.3], [R, Y - 0.16, 0.08], [R, Y, 0.09], [0, Y]], 0.08, 8), 192)), m));
    const fl = grid(360, 20, (u, v, o) => { const a = u * 2 * PI, r = lerp(1.15, 0.85, Math.sin(v * PI)) + 0.045 * Math.pow(Math.abs(Math.sin(a * 14)), 0.6); o.set(Math.cos(a) * r, 0.35 + v * (Y - 0.9), -Math.sin(a) * r); }, (u, v) => [u * 1.2, v * 0.65]); const leg = sm('#ffffff', 1, { map: TX.stick.map, bumpMap: TX.stick.data, bumpScale: 0.004, roughnessMap: TX.stick.data, envMapIntensity: 0.6 }); g.add(mesh(fl, leg)); { const ft = lathe(soft([[0, 0], [2.7, 0], [2.7, 0.2], [2.4, 0.34], [0, 0.4]], 0.08, 8), 128), p = ft.attributes.position, u = ft.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 10.8 + 0.3, (p.getZ(i) + p.getY(i)) / 10.8 + 0.3); g.add(mesh(ft, m)); } g.visible = false; return g;
  };

  /* where the key and sky light reach on the set: centre x,z, full inside r0, down to k by r1 */
  F.pool = (x = 0, z = 0, r0 = 10.5, r1 = 18, k = 0.2) => { POOL.value.set(x, z, r0, r1); POOLK.value = k; };

  F.makeRoom = () => {
    const group = new T.Group(), rug = makeRug(), lamp = makeLamp(), wall = makeWall(), table = makeTable(), chair = makeChair(), plant = makePlant(), floor = makeFloor([rug]);
    lamp.position.set(3.7, 0, -12.6); chair.position.set(-7, 0, -8); chair.rotation.y = 0.72; plant.position.set(8.6, 0, -13.6); group.add(floor, rug, wall, lamp, table, chair, plant);
    const set = ({ lamp: a = 1, window: b = 1 } = {}) => { lamp.userData.set(a); wall.userData.pane.value = b; wall.userData.cool.intensity = 9 * b; }; set(); return { group, floor, rug, wall, lamp, table, chair, plant, set };
  };

  /* ---------- the cane ---------- */
  F.makeCane = () => {
    const group = new T.Group(), roll = new T.Group(); group.add(roll); const RT = 0.185, SH = 8.18, RC = 0.62, wear = [], L0 = SH - 0.3, L1 = PI * RC, L2 = 0.55, LEN = L0 + L1 + L2, c = V(), d = V(), n = V();
    const at = s => { if (s < L0) { c.set(0, 0.3 + s, 0); n.set(1, 0, 0); } else if (s < L0 + L1) { const a = (s - L0) / RC; c.set(-RC + Math.cos(a) * RC, SH + Math.sin(a) * RC, 0); n.set(Math.cos(a), Math.sin(a), 0); } else { const e = s - L0 - L1; c.set(-2 * RC + 0.06 * e * e, SH - e, 0); n.set(-1, 0, 0); } };
    const geo = grid(300, 28, (u, v, o) => { const s = u * LEN, a = v * 2 * PI; at(s); let r = lerp(0.105, 0.138, smooth(s / L0)) + 0.012 * smooth((s - L0) / 0.8) + 0.0016 * Math.sin(s * 5.1 + Math.cos(a) * 2) * Math.sin(s * 1.7); const e = LEN - s; if (e < 0.13) r *= Math.sqrt(Math.max(0, 1 - Math.pow(1 - e / 0.13, 2))); o.copy(c).addScaledVector(n, Math.cos(a) * r); o.z += Math.sin(a) * r; const hand = smooth((s - L0 + 0.1) / 0.6) * (0.75 + 0.25 * Math.cos(a)), low = 1 - smooth(s / 1.3), k = 1 + hand * 0.7 + low * 0.25; wear.push(k * (1 + hand * 0.12), k, k * (1 - hand * 0.1)); }, (u, v) => [v, u * LEN / 10]); geo.setAttribute('color', new T.Float32BufferAttribute(wear, 3));
    roll.add(mesh(geo, hook(mat('#ffffff', 1, { map: TX.stick.map, bumpMap: TX.stick.data, bumpScale: 0.0018, roughnessMap: TX.stick.data, vertexColors: true, clearcoat: 0.45, clearcoatRoughness: 0.28 }), { pool: false })));
    const brass = hook(mat('#b98a45', 0.26, { metalness: 1, bumpMap: TX.plaster, bumpScale: 0.002, roughnessMap: TX.plaster }), { pool: false }); brass.roughness = 0.42;
    roll.add(mesh(lathe(soft([[0.13, 7.42], [0.158, 7.42], [0.158, 7.47], [0.149, 7.49], [0.152, 7.78], [0.163, 7.80], [0.163, 7.86], [0.13, 7.87]], 0.008), 64), brass)); roll.add(mesh(lathe(soft([[0.1, 0.62], [0.125, 0.62], [0.125, 0.80], [0.1, 0.81]], 0.008), 48), brass));
    const rub = [[0, 0], [RT - 0.02, 0], [RT, 0.03], [RT - 0.006, 0.12]]; for (let i = 0; i < 3; i++) rub.push([RT - 0.018 - i * 0.008, 0.15 + i * 0.09], [RT - 0.012 - i * 0.008, 0.21 + i * 0.09]); rub.push([0.135, 0.46], [0.13, 0.64], [0.1, 0.65]); roll.add(mesh(lathe(soft(rub, 0.012, 4), 56), mat('#161514', 0.8, { sheen: 0.3, sheenRoughness: 0.6 })));
    const set = ({ angle = 0 } = {}) => { const k = clamp(angle / (PI / 2)), rest = Math.asin((RT - 0.15) / 8.8); roll.rotation.y = PI / 2 * smooth(k * 1.1); group.rotation.z = -(angle + rest * k); const a = -group.rotation.z; group.position.y = RT * Math.sin(a) + 0.001; roll.position.x = 0; group.userData.dx = RT * (1 - Math.cos(a)); }; set(); return { group: (() => { const g = new T.Group(); g.add(group); return g; })(), set };
  };

  /* ---------- the kit people give up on ---------- */
  F.makeOldBand = () => {
    const group = new T.Group(), dusty = { value: 0 }, steel = hook(mat('#8a8d92', 0.42, { metalness: 1, bumpMap: TX.iron, bumpScale: 0.006 }), { pool: false, dust: dusty }), HY = 9, zw = -0.95;
    const board = hook(mat('#5b5145', 0.8, { map: TX.stick.map, bumpMap: TX.stick.data, bumpScale: 0.008 }), { pool: false, dust: dusty }); board.color.set('#c8bba8'); const bd = F.pill(4.2, 1.15, 0.28, 0.06, 0.04); { const p = bd.attributes.position, u = bd.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getY(i) / 0.9 + 0.5, p.getX(i) / 10); } group.add(mesh(bd, board, 0, HY + 0.15, zw));
    group.add(mesh(F.pill(0.62, 0.95, 0.07, 0.12, 0.02), steel, 0, HY + 0.12, zw + 0.17)); [0.32, -0.32].forEach(y => group.add(mesh(new T.SphereGeometry(0.085, 24, 12).scale(1, 1, 0.45), steel, 0, HY + 0.12 + y, zw + 0.21)));
    group.add(mesh(tube([[0, HY + 0.1, zw + 0.15], [0, HY + 0.02, zw + 0.45], [0, HY - 0.09, zw + 0.8], [0, HY - 0.09, zw + 1.25], [0, HY + 0.05, zw + 1.52], [0, HY + 0.32, zw + 1.6]], 0.085, 60, 20), steel)); group.add(mesh(new T.SphereGeometry(0.115, 24, 16), steel, 0, HY + 0.34, zw + 1.6));
    /* the band: a closed flat loop over the hook. s runs down one side, round the bottom and up again */
    const NU = 260, NV = 8, W = 0.62, TH = 0.035, bandM = hook(mat('#77797c', 0.78, { side: T.DoubleSide, bumpMap: TX.plaster, bumpScale: 0.012, sheen: 0.2 }), { pool: false, dust: dusty }), geo = grid(NU, NV * 2 + 1, (u, v, o) => o.set(u, v, 0), (u, v) => [v * 0.4, u * 5]), band = mesh(geo, bandM), P = geo.attributes.position, c = V(), t = V(), w = V(), nn = V(), c2 = V(); band.frustumCulled = false; group.add(band);
    const turn = (d, sag) => smooth(d * 1.25) * lerp(0.62, 1.05, sag) + 0.12 * Math.sin(d * 5) * d, mid = (u, sag, o) => { const bot = lerp(2.0, 0.42, sag), top = HY + 0.03, a = u * 2 * PI, side = -Math.cos(a / 2 * 2 - PI / 2), H = top - bot, k = 0.5 + 0.5 * Math.cos(a), y = bot + H * (k < 0.5 ? 0.5 * Math.pow(2 * k, 0.8) : 1 - 0.5 * Math.pow(2 * (1 - k), 0.8)), down = 1 - (y - bot) / H, belly = lerp(0.42, 0.62, sag) * Math.pow(Math.sin(clamp(down, 0, 1) * PI * 0.5), 0.8) * (1 - 0.1 * down) + 0.11 * (1 - down) * (1 - down); const lr = Math.sin(a); const sx = Math.sign(lr) * Math.pow(Math.abs(lr), 0.55) * belly; const limp = sag * Math.sin(down * PI); const X = -sx + limp * 0.2 * Math.sin(y * 1.5 + lr * 0.7), Zz = limp * 0.2 * Math.sin(y * 1.9 + lr), tw = turn(down, sag); o.set(X * Math.cos(tw) + Zz * Math.sin(tw), y, zw + 1.03 - X * Math.sin(tw) + Zz * Math.cos(tw)); return down; };
    let was = -1; const shape = sag => { if (sag === was) return; was = sag; const m = NV * 2 + 2; for (let i = 0; i <= NU; i++) { const u = (i % NU) / NU, d = mid(u, sag, c); mid((u + 0.002) % 1, sag, c2); t.subVectors(c2, c).normalize(); const tw = turn(d, sag); w.set(Math.sin(tw), 0, Math.cos(tw)); w.addScaledVector(t, -w.dot(t)).normalize(); nn.crossVectors(t, w); for (let j = 0; j < m; j++) { const f = j <= NV ? j / NV : 1 - (j - NV - 1) / NV, s = j <= NV ? 1 : -1, q = (f - 0.5) * 2, th = TH / 2 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(q), 9))), cup = 0.03 * q * q * sag; const ix = i * m + j; P.setXYZ(ix, c.x + w.x * q * W / 2 + nn.x * (s * th + cup), c.y + w.y * q * W / 2 + nn.y * (s * th + cup), c.z + w.z * q * W / 2 + nn.z * (s * th + cup)); } } P.needsUpdate = true; geo.computeVertexNormals(); };
    /* dumbbell */
    const iron = hook(mat('#6d7073', 0.7, { bumpMap: TX.iron, bumpScale: 0.03, roughnessMap: TX.iron, clearcoat: 0.15, clearcoatRoughness: 0.5 }), { pool: false, dust: dusty }); iron.roughness = 0.95; const chip = iron.onBeforeCompile; iron.onBeforeCompile = s => { chip(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.040,.036),texture2D(bumpMap,vBumpMapUv).b);'); }; iron.customProgramCacheKey = () => 'iron';
    const db = new T.Group(), hd = 0.72, hex = new T.ExtrudeGeometry(F.hexShape(hd, 0.12), { depth: 0.72, bevelEnabled: true, bevelSize: 0.13, bevelThickness: 0.13, bevelOffset: -0.13, bevelSegments: 6, curveSegments: 6 }); hex.translate(0, 0, -0.36); { const u = hex.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.4 + 0.2, u.getY(i) * 0.4); } hex.rotateZ(PI / 6); [-1.05, 1.05].forEach((z, i) => { const o = mesh(hex, iron, 0, 0, z); o.rotation.z = i ? PI / 3 : 0; db.add(o); }); db.add(mesh(lathe([[0.17, -0.7], [0.19, -0.5], [0.215, 0], [0.19, 0.5], [0.17, 0.7]], 40).rotateX(PI / 2), iron)); fuse(db); db.position.set(1.95, hd * Math.cos(PI / 6), 0.8); db.rotation.y = 1.2; group.add(db);
    const set = ({ sag = 0, dust = 0 } = {}) => { shape(sag); dusty.value = dust; }; set(); return { group, set };
  };

  /* ---------- dust in the lamplight ---------- */
  const dotMat = (vs, fs, u, blend) => new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: blend || T.AdditiveBlending, vertexShader: vs, fragmentShader: fs });
  F.makeDust = () => {
    const N = 340, r = rng(1234), p = new Float32Array(N * 3), s = new Float32Array(N * 4); for (let i = 0; i < 9; i++) r(); for (let i = 0; i < N; i++) { p.set([(r() - 0.5) * 20, r() * 14, (r() - 0.5) * 16], i * 3); s.set([r(), r(), r(), Math.pow(r(), 3)], i * 4); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('s', new T.BufferAttribute(s, 4)); const u = { t: { value: 0 }, k: { value: 1 }, H: { value: 1920 } };
    const m = dotMat(`attribute vec4 s;uniform float t,H,k;varying float a;void main(){vec3 q=position;q.y=mod(q.y+t*(s.x*.16-.05)+140.,14.);q.x=mod(q.x+10.+t*(s.y*.2-.06)+.5*sin(t*(.25+s.z*.3)+s.x*40.)+200.,20.)-10.;q.z=mod(q.z+8.+t*(s.z*.16-.08)+.4*sin(t*(.2+s.y*.3)+s.y*50.)+160.,16.)-8.;
      vec3 e=vec3(smoothstep(10.,8.,abs(q.x)),smoothstep(0.,1.5,q.y)*smoothstep(14.,12.,q.y),smoothstep(8.,6.5,abs(q.z)));float beam=exp(-pow((q.x*.55-(q.y-5.)*.62+q.z*.12)/2.6,2.));
      vec4 w=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*w;float px=(.010+.030*s.w)*H*.5*projectionMatrix[1][1]/-w.z;gl_PointSize=max(px,1.6);a=min(1.,px*px/2.56)*e.x*e.y*e.z*(.10+.9*beam)*(.35+.65*s.y)*(.65+.35*sin(t*(1.+2.*s.x)+s.z*30.))*k*smoothstep(1.2,2.6,-w.z);}`,
      'varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.80,.55)*a*.55*pow(max(0.,1.-d*d),1.5),1.);}', u); const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; const group = new T.Group(); group.add(o); const set = ({ t = 0, amount = 1 } = {}) => { u.t.value = t; u.k.value = amount; u.H.value = F.H; o.visible = amount > 0.001; }; return { group, set };
  };

  /* ---------- the breath of fibre when a tile lands ---------- */
  F.makePuff = () => {
    const N = 210, r = rng(555), s = new Float32Array(N * 4), k = new Float32Array(N), p = new Float32Array(N * 3); for (let i = 0; i < 9; i++) r(); for (let i = 0; i < N; i++) { s.set([(i * 0.618034 + r() * 0.04) % 1, r(), r(), r()], i * 4); k[i] = i < 64 ? 0 : i < 170 ? 1 : 2; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('s', new T.BufferAttribute(s, 4)); g.setAttribute('kind', new T.BufferAttribute(k, 1)); const u = { t: { value: 0 }, k: { value: 1 }, H: { value: 1920 } };
    const m = dotMat(`attribute vec4 s;attribute float kind;uniform float t,H,k;varying float a,kd,ro;void main(){float an=s.x*6.2832,life=clamp(t/.7,0.,1.),go=1.-exp(-t*(5.+4.*s.y));float hx=1.5+.18*cos(6.*an+3.1416);vec3 q;float R,size,al;
      if(kind<.5){R=hx+go*(.45+.6*s.y);q=vec3(cos(an)*R,.10+go*(.05+.17*s.z),sin(an)*R);size=.30+.85*go;al=.075*(1.-life)*(1.-life)*smoothstep(0.,.05,t);}
      else{float v=.5+1.3*s.y;R=hx+go*v*.8;q=vec3(cos(an+.25*s.w*go)*R,.1+(1.7*s.z*t-2.3*t*t*.8)*(.6+s.w)+.05*sin(t*14.+s.x*60.)*t,sin(an+.25*s.w*go)*R);q.y=max(q.y,.1);size=kind<1.5?.008+.016*s.w*s.w:.028+.034*s.w;al=(kind<1.5?.6:.45)*(1.-smoothstep(.35,1.,life))*smoothstep(0.,.03,t);}
      kd=kind;ro=s.w*6.28+t*(s.z-.5)*9.;vec4 w=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*w;float px=size*H*.5*projectionMatrix[1][1]/-w.z;gl_PointSize=clamp(px,1.5,900.);a=al*k*min(1.,px*px/2.25);}`,
      `varying float a,kd,ro;void main(){vec2 d=(gl_PointCoord-.5)*2.;float c=cos(ro),s=sin(ro);d=mat2(c,-s,s,c)*d;float f;if(kd<1.5){float l=length(d);f=pow(max(0.,1.-l*l),kd<.5?2.:1.2);}else{float y=d.y-.35*sin(d.x*2.4+ro);f=smoothstep(.13,.04,abs(y))*smoothstep(.95,.7,abs(d.x));}gl_FragColor=vec4(vec3(.62,.54,.42),a*f);}`, u, T.NormalBlending); const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; const group = new T.Group(); group.add(o);
    const set = ({ x = 0, z = 0, t = -1, amount = 1 } = {}) => { group.position.set(x, 0.02, z); u.t.value = t; u.k.value = amount; u.H.value = F.H; o.visible = t > 0 && t < 0.7 && amount > 0.001; }; set(); return { group, set };
  };

  /* ---------- views ---------- */
  const night = { env: 'night', envPower: 0.55, box: [0, 0, 0, 12], key: { at: [4, 9, 5], color: '#ffd2a0', power: 1.7, size: 0.2 }, dome: { color: '#7486c0', power: 0.35 }, rim: { at: [-7, 5, -8], color: '#8fa8ff', power: 0.9, size: 0.12 } }, D = F.demos;
  const standIn = (y = 0.12) => mesh(F.slab(F.hexShape(1.7), 0.34, 0.07), mat('#11141c', 0.25, { clearcoat: 0.8, clearcoatRoughness: 0.2 }), 0, y, 0);
  D.room = { build() { const g = new T.Group(); this.r = F.makeRoom(); this.d = F.makeDust(); g.add(this.r.group, this.d.group, standIn()); return g; }, set(t) { this.d.set({ t }); F.pool(); }, cam: () => ({ at: [2, 6, 22], look: [0, 2, -4], fov: 32, aperture: 0.06, focus: [0, 0.3, 0] }), look: () => night };
  D.rugLow = { build() { const g = new T.Group(); this.r = F.makeRoom(); this.p = F.makePuff(); this.d = F.makeDust(); g.add(this.r.group, this.p.group, this.d.group, standIn()); return g; }, set(t) { this.p.set({ x: 0, z: 0, t: t - 1 }); F.pool(); this.d.set({ t }); }, cam: t => ({ at: [lerp(-1.6, -1.2, t / 2), 0.82, 11.5], look: [0.35, 0.95, 0], fov: 24, aperture: 0.16, focus: [0, 0.3, 1.5] }), look: () => Object.assign({}, night, { box: [0, 0, 0, 7] }) };
  D.rugMacro = { build() { return D.rugLow.group || (D.rugLow.group = D.rugLow.build()); }, set(t) { D.rugLow.set(0); }, cam: () => ({ at: [-0.5, 0.75, 4.6], look: [0.2, 0.18, 1.4], fov: 20, aperture: 0.05, focus: [0, 0.2, 1.6] }), look: () => Object.assign({}, night, { box: [0, 0, 0, 5] }) };
  D.woodMacro = { build() { return D.rugLow.group || (D.rugLow.group = D.rugLow.build()); }, set() { D.rugLow.set(0); }, cam: () => ({ at: [2.4, 1.0, 13.2], look: [1.4, 0, 8.6], fov: 26, aperture: 0.05, focus: [1.7, 0, 9.6] }), look: () => Object.assign({}, night, { box: [0, 0, 8, 7] }) };
  D.chair = { build() { return D.rugLow.group || (D.rugLow.group = D.rugLow.build()); }, set() { D.rugLow.set(0); }, cam: () => ({ at: [3, 7, 8], look: [-6.4, 4, -8], fov: 34, aperture: 0.03 }), look: () => night };
  D.table = { build() { const g = new T.Group(), r = F.makeRoom(); r.table.visible = true; r.rug.visible = false; g.add(r.group, standIn(7.2)); return g; }, set() { F.pool(); }, cam: () => ({ at: [3, 12, 17], look: [0, 6.4, 0], fov: 30, aperture: 0.08 }), look: () => Object.assign({}, night, { box: [0, 4, 0, 11] }) };
  D.cane = { build() { const g = new T.Group(); this.c = F.makeCane(); g.add(makeFloor(), this.c.group); this.c.group.position.set(-3.4, 0, 1); return g; }, set(t) { const h = PI / 2; let a = t < 1 ? 0 : t < 1.5 ? h * Math.pow((t - 1) / 0.5, 2.3) : t < 1.68 ? h - 0.075 * Math.sin((t - 1.5) / 0.18 * PI) : t < 1.77 ? h - 0.018 * Math.sin((t - 1.68) / 0.09 * PI) : h; this.c.set({ angle: a }); F.pool(0.4, 0.6, 2.2, 10.5, 0); }, cam: () => ({ at: [-15.5, 5.6, 15], look: [0.75, 3.4, 0.4], fov: 39, aperture: 0.08, focus: [-1.5, 2, 1] }), look: () => ({ env: 'night', envPower: 0.25, box: [0, 2, 0, 10], key: { at: [3, 9, 3], color: '#ffdcb4', power: 4.2, size: 0.1 }, dome: { color: '#8f9cc4', power: 0.12 }, rim: { at: [-6, 5, -8], color: '#a9bcff', power: 2.2, size: 0.1 } }) };
  D.oldBand = { build() { const g = new T.Group(); this.b = F.makeOldBand(); const w = mesh(new T.PlaneGeometry(50, 30), sm('#2a3146', 0.95, { bumpMap: TX.plaster, bumpScale: 0.02 }), 0, 15, -1.1); g.add(makeFloor(), w, this.b.group); return g; }, set(t) { this.b.set({ sag: smooth(t / 2), dust: smooth(t / 2) }); F.pool(0, 0, 4, 14, 0.15); }, cam: () => ({ at: [5.5, 6.2, 19], look: [0.3, 5, 0], fov: 32, aperture: 0.05 }), look: () => ({ env: 'night', envPower: 0.5, box: [0, 5, 0, 9], key: { at: [-5, 7, 7], color: '#e9e2d4', power: 2, size: 0.12 }, dome: { color: '#8090b0', power: 0.4 }, rim: { at: [7, 5, 2], color: '#8fa8ff', power: 0.8, size: 0.1 } }) };
}
