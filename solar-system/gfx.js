/* Solar System: Gravity Slinger — graphics. Every planet surface is painted on the GPU
   once by a noise recipe (bake), then lit per pixel with bumps, clouds and air. */
(function () {
  'use strict';
  const T = THREE;
  const G = window.GFX = {};
  const C = h => new T.Color(h), V3 = (x, y, z) => new T.Vector3(x, y, z);

  const NOISE = `
  float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
  vec3 hash3(vec3 p){ return vec3(hash(p),hash(p+17.3),hash(p+41.7)); }
  float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
  float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s*1.14; }
  float ridge(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*(1.-abs(noise(p)*2.-1.)); p=p*2.1+3.7; a*=.5; } return s; }
  float crater(vec3 p,float sc,float dens){ p*=sc; vec3 i=floor(p); float h=0.;
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 c=i+vec3(x,y,z); vec3 q=hash3(c); if(q.x>dens) continue;
      float r=.18+.3*q.y*q.y; float d=length(p-(c+.2+.6*q.zxy))/r; if(d<1.6) h+=r*(d<1.? mix(-1.,.55,smoothstep(.55,1.,d)) : .55*(1.-smoothstep(1.,1.6,d))); }
    return h; }`;

  // Each recipe supplies H (height) and COL (colour in rgb, shine in a; glow out).
  const RECIPES = {
    rock: `float H(vec3 p){ return fbm(p*3.)*.5+(crater(p,2.6,.5)*.5+crater(p+3.,6.,.5)*.26+crater(p+9.,14.,.6)*.12)*K+fbm(p*22.)*.05; }
      vec4 COL(vec3 p,float h,out float g){ g=0.; float m=smoothstep(.36,.62,fbm(p*1.7+4.)); vec3 c=mix(A,B,m); c=mix(c,D,smoothstep(.12,.5,crater(p+9.,14.,.6)+crater(p+3.,6.,.35))*.6); c*=.72+.55*fbm(p*18.); return vec4(c,0.); }`,
    earth: `float L(vec3 p){ vec3 w=p+.045*(vec3(fbm3(p*7.),fbm3(p*7.+9.),fbm3(p*7.+21.))-.5)+.014*(vec3(noise(p*34.),noise(p*34.+7.),noise(p*34.+3.))-.5); w=normalize(w);
        vec2 uv=vec2(atan(w.z,-w.x)/6.28318531,asin(clamp(w.y,-1.,1.))/3.14159265+.5); uv.x=fract(uv.x); return textureLod(uLand,uv,0.).r; }
      float H(vec3 p){ float l=smoothstep(.42,.6,L(p))*(1.-smoothstep(.8,.92,abs(p.y))); return .3+l*(.05+.75*pow(ridge(p*4.5),3.)*smoothstep(.45,.65,fbm(p*3.+2.))+.12*fbm(p*20.)); }
      vec4 COL(vec3 p,float h,out float g){ float l=L(p),land=smoothstep(.47,.53,l),lat=abs(p.y); float n=fbm(p*6.);
        vec3 sea=mix(vec3(.008,.05,.17),vec3(.02,.26,.42),smoothstep(.12,.5,l)); 
        float dry=smoothstep(.12,.0,abs(lat-.4)-.08)*smoothstep(.36,.56,fbm(p*2.6+5.)+.1);
        vec3 c=mix(vec3(.07,.24,.05),vec3(.2,.34,.09),n); c=mix(c,vec3(.68,.5,.27),dry); c=mix(c,vec3(.27,.31,.17),smoothstep(.72,.86,lat+n*.12)); c=mix(c,vec3(.4,.34,.27),smoothstep(.55,.85,h));
        c=mix(c,vec3(.95),smoothstep(.8,1.,h)); c*=.75+.5*fbm(p*30.);
        c=mix(sea,c,land); float ice=smoothstep(.9,.94,lat+(n-.5)*.14+land*.03); c=mix(c,vec3(.93,.96,1.),ice);
        g=land*(1.-ice)*(1.-dry)*smoothstep(.55,.8,noise(p*26.)*.6+noise(p*75.)*.55)*smoothstep(.8,.5,lat); return vec4(c,(1.-land)*(1.-ice)); }`,
    ocean: `float H(vec3 p){ float l=smoothstep(.55,.66,fbm(p*2.4+K*5.)); return .2+l*(.2+.6*ridge(p*6.)); }
      vec4 COL(vec3 p,float h,out float g){ float f=fbm(p*2.4+K*5.),l=smoothstep(.565,.58,f),lat=abs(p.y); vec3 deep=K>.5?vec3(.01,.16,.12):vec3(.0,.13,.3),sh=K>.5?vec3(.1,.75,.45):vec3(.05,.78,.8);
        vec3 c=mix(deep,sh,smoothstep(.44,.58,f)); vec3 ld=mix(vec3(.95,.85,.55),K>.5?vec3(.45,.25,.55):vec3(.2,.5,.2),smoothstep(.58,.63,f+.04*noise(p*20.))); ld=mix(ld,vec3(.5,.42,.35),smoothstep(.75,.95,h));
        g=l*smoothstep(.75,.95,noise(p*30.)*.6+noise(p*80.)*.5); c=mix(c,ld*(.75+.5*fbm(p*24.)),l); float ice=smoothstep(.93,.96,lat+.1*noise(p*8.)); return vec4(mix(c,vec3(.95),ice),(1.-l)*(1.-ice)); }`,
    mars: `float H(vec3 p){ float v=smoothstep(.055,.0,abs(p.y+.12+.05*sin(p.x*7.)+.05*(noise(p*12.)-.5)))*smoothstep(.1,.45,p.z)*smoothstep(.75,.35,abs(p.x)); float o=length(p-normalize(vec3(-.75,.32,.55)));
        return fbm(p*3.)*.6+crater(p,5.,.35)*.22+crater(p+5.,12.,.4)*.12+.1*fbm(p*24.)-v*.5+.6*smoothstep(.17,.02,o)-.25*smoothstep(.035,.02,o); }
      vec4 COL(vec3 p,float h,out float g){ g=0.; float n=fbm(p*2.2+1.),m=fbm(p*9.+3.); vec3 c=mix(vec3(.45,.15,.06),vec3(.83,.4,.19),smoothstep(.3,.62,n+.25*(m-.5))); c=mix(c,vec3(.2,.09,.07),smoothstep(.52,.66,fbm(p*1.9+8.)+.15*(m-.5))*.85); c=mix(c,vec3(.95,.62,.38),smoothstep(.55,.75,m)*.5);
        c*=.68+.62*fbm(p*22.); c*=.75+.45*clamp(h,0.,1.); float ice=smoothstep(.9,.925,abs(p.y)+.06*(m-.5)+(p.y>0.?.012:-.01)); return vec4(mix(c,vec3(.97,.95,.94),ice),0.); }`,
    venus: `float W(vec3 p){ vec3 q=p; q.x+=1.4*abs(p.y); float a=2.6*p.y*p.y; q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz; q=q*vec3(1.6,5.,1.6); q+=1.1*(fbm3(q*1.3)-.5); return fbm(q); }
      float H(vec3 p){ return W(p)*.22; }
      vec4 COL(vec3 p,float h,out float g){ g=0.; float w=W(p); vec3 c=mix(vec3(.62,.36,.13),vec3(.95,.76,.42),smoothstep(.28,.55,w)); c=mix(c,vec3(1.,.94,.76),smoothstep(.52,.72,w)); return vec4(c,0.); }`,
    gas: `vec3 F(vec3 p){ float t=fbm3(p*vec3(3.,9.,3.)); float y=p.y+.05*(t-.5)+.016*(fbm3(p*vec3(9.,26.,9.)+t*4.)-.5); return vec3(y,t,0.); }
      vec3 spot(vec3 p){ vec3 s=normalize(vec3(.35,-.36,.86)); vec3 e=normalize(cross(vec3(0,1,0),s)),n=cross(s,e); return vec3(dot(p,e)/.23,dot(p,n)/.12,dot(p,s)); }
      float H(vec3 p){ return fbm(p*vec3(5.,16.,5.))*.1; }
      vec4 COL(vec3 p,float h,out float g){ g=0.; vec3 sp=spot(p); float d=sp.z>0.?length(sp.xy):9.; vec3 q=p; if(K>.5&&d<2.2){ q.y+=.06*sign(sp.y)*smoothstep(2.2,.9,d)*(1.-abs(sp.y)*.3); }
        vec3 f=F(q); float y=f.x; float b=sin(y*N+sin(y*5.)*1.3)*.5+.5; float b2=noise(vec3(y*N*2.3,1.,2.)); vec3 c=mix(A,B,smoothstep(.2,.75,b)); c=mix(c,D,smoothstep(.45,.8,b2)*.7); c=mix(c,E,smoothstep(.62,.95,noise(vec3(y*N*4.1,7.,3.)))*.6);
        vec3 cq=q*vec3(7.,30.,7.); cq+=2.2*(fbm3(q*vec3(5.,14.,5.))-.5); float cu=fbm(cq); c*=.78+.44*cu; c=mix(c,E,smoothstep(.62,.78,cu)*.45); 
        if(K>.5){ float a=atan(sp.y,sp.x)+d*5.; float sw=.5+.5*sin(a*2.+fbm(p*20.)*5.); vec3 sc=mix(A,vec3(.78,.26,.14),.75); c=mix(c,E,smoothstep(1.45,1.05,d)*.55); c=mix(c,mix(sc,sc*1.35,sw),smoothstep(1.02,.86,d)); }
        c*=mix(1.,.7,smoothstep(.75,1.,abs(p.y))); return vec4(c,0.); }`,
    ice: `float H(vec3 p){ return fbm(p*vec3(3.,12.,3.))*.05; }
      vec4 COL(vec3 p,float h,out float g){ g=0.; float y=p.y+.05*(fbm3(p*vec3(2.,7.,2.))-.5); float b=.5+.5*sin(y*9.)*.6+.3*(fbm(p*vec3(3.,16.,3.))-.5); vec3 c=mix(A,B,clamp(b,0.,1.)); 
        if(K>.5){ vec3 s=normalize(vec3(-.3,-.33,.88)),e=normalize(cross(vec3(0,1,0),s)); float d=dot(p,s)>0.?length(vec2(dot(p,e)/.22,dot(p,cross(s,e))/.1)):9.; c=mix(c,A*.35,smoothstep(1.1,.6,d)); float ci=fbm(p*vec3(4.,34.,4.)+2.); c=mix(c,vec3(.95),smoothstep(.6,.74,ci)*.75*smoothstep(.75,.3,abs(p.y))); c=mix(c,vec3(1.),smoothstep(.35,.0,abs(d-1.35))*.35*step(d,1.8)); }
        else c=mix(c,vec3(.92,1.,1.),smoothstep(.55,1.,p.y)*.5); return vec4(c,0.); }`,
    lava: `float H(vec3 p){ return ridge(p*3.)*.5+fbm(p*14.)*.25; }
      vec4 COL(vec3 p,float h,out float g){ vec3 q=p+.12*(vec3(fbm3(p*4.),fbm3(p*4.+5.),fbm3(p*4.+9.))-.5); float r=1.-abs(noise(q*4.)*2.-1.),r2=1.-abs(noise(q*9.+4.)*2.-1.); g=smoothstep(.88,.99,r)+.6*smoothstep(.9,1.,r2)+.8*smoothstep(.66,.74,fbm(p*2.+9.)); g=clamp(g,0.,1.); vec3 c=mix(vec3(.07,.05,.05),vec3(.3,.17,.12),fbm(p*8.)); return vec4(mix(c,vec3(1.,.35,.05),g),0.); }`,
    desert: `float H(vec3 p){ float d=.5+.5*sin(p.y*70.+9.*fbm3(p*3.)+4.*p.x); return fbm(p*2.5)*.55+.1*d*smoothstep(.4,.6,fbm3(p*2.+6.))+crater(p,4.,.2)*.2; }
      vec4 COL(vec3 p,float h,out float g){ g=0.; float n=fbm(p*2.5),s=fbm(vec3(p.y*14.,p.xz*3.)); vec3 c=mix(vec3(.55,.27,.11),vec3(.95,.72,.38),smoothstep(.3,.6,n)); c=mix(c,vec3(1.,.88,.62),smoothstep(.5,.7,s)*.5); c=mix(c,vec3(.35,.16,.1),smoothstep(.6,.72,fbm(p*4.+3.))*.7); return vec4(c*(.75+.5*fbm(p*20.)),0.); }`,
    europa: `float V(vec3 p){ float v=0.; for(int i=0;i<5;i++){ vec3 a=normalize(hash3(vec3(i)*3.1+1.)-.5); float d=abs(dot(p,a)-.35*(hash(vec3(i)*7.)-.5)+.035*(fbm3(p*5.+float(i))-.5)); v+=smoothstep(.02,.0,d); } return v+smoothstep(.93,1.,1.-abs(noise(p*6.)*2.-1.)); }
      float H(vec3 p){ return fbm(p*5.)*.18-V(p)*.12+crater(p,7.,.12)*.12; }
      vec4 COL(vec3 p,float h,out float g){ g=0.; vec3 base=K>1.5?vec3(.93,.78,.74):K>.5?vec3(.88,.95,1.):vec3(.9,.86,.78),li=K>1.5?vec3(.55,.4,.45):K>.5?vec3(.3,.62,.85):vec3(.5,.27,.15); vec3 c=mix(base,base*.72,smoothstep(.45,.65,fbm(p*3.))); return vec4(mix(c,li,clamp(V(p),0.,1.)*.75)*(.85+.3*fbm(p*20.)),.12); }`,
    io: `float H(vec3 p){ return fbm(p*4.)*.3+crater(p,5.,.4)*.15; }
      vec4 COL(vec3 p,float h,out float g){ float n=fbm(p*3.); vec3 c=mix(vec3(.95,.8,.25),vec3(.98,.95,.65),smoothstep(.35,.6,n)); c=mix(c,vec3(.8,.38,.1),smoothstep(.55,.68,fbm(p*4.+7.))); float v=crater(p+2.,4.,.5); c=mix(c,vec3(.12,.07,.05),smoothstep(-.04,-.16,v)); g=smoothstep(-.18,-.3,v)*.8; return vec4(c*(.8+.4*fbm(p*18.)),0.); }`,
    haze: `float H(vec3 p){ return 0.; } vec4 COL(vec3 p,float h,out float g){ g=0.; return vec4(mix(A,B,smoothstep(.3,.7,fbm(p*vec3(2.,6.,2.))))*(.95+.1*p.y),0.); }`,
    pluto: `float Q(vec3 p){ vec3 s=normalize(vec3(.1,-.02,1.)),e=normalize(cross(vec3(0,1,0),s)); vec2 q=vec2(dot(p,e),dot(p,cross(s,e)))/.5; q+=.09*(vec2(fbm3(p*6.),fbm3(p*6.+4.))-.5); if(dot(p,s)<0.) return 9.; float x=abs(q.x),y=q.y+.15; float a=x*x+y*y-.5; return a*a*a-x*x*y*y*y*1.6; }
      float H(vec3 p){ float h=smoothstep(.0,.03,Q(p)); return .3+h*(.25*fbm(p*6.)+crater(p,5.,.4)*.25+.3*ridge(p*8.)*.5)-(1.-h)*.0; }
      vec4 COL(vec3 p,float h,out float g){ g=0.; float n=fbm(p*3.); vec3 c=mix(vec3(.38,.23,.15),vec3(.82,.66,.5),smoothstep(.32,.6,n)); c=mix(c,vec3(.2,.1,.07),smoothstep(.05,.0,abs(p.y+.2)-.12)*smoothstep(.4,.6,fbm(p*2.+3.))); c=mix(c,vec3(.97,.92,.84)*(.93+.1*fbm(p*14.)),1.-smoothstep(-.01,.02,Q(p))); return vec4(c*(.85+.3*fbm(p*20.)),0.); }`,
    clouds: `float H(vec3 p){ return 0.; } vec4 COL(vec3 p,float h,out float g){ g=0.; vec3 q=p*vec3(2.2,3.4,2.2); q+=1.5*(vec3(fbm3(p*3.),fbm3(p*3.+5.),fbm3(p*3.+11.))-.5); float c=fbm(q)+.16*(fbm(p*16.)-.5); c=smoothstep(.5,.72,c+.05*cos(p.y*9.)); return vec4(vec3(c),c); }`,
    sky: `float H(vec3 p){ return 0.; } vec4 COL(vec3 p,float h,out float g){ g=0.; vec3 n=normalize(vec3(.35,.8,.45)); float b=dot(p,n)+.12*(fbm(p*2.)-.5); float band=exp(-b*b*14.),core=band*exp(-2.2*(1.-dot(p,normalize(vec3(.6,-.45,.3)))));
        float cl=fbm(p*4.+1.),du=smoothstep(.42,.68,fbm(p*5.5+8.))*exp(-b*b*70.); vec3 c=A*.10; c+=mix(vec3(.32,.36,.62),vec3(.85,.62,.42),clamp(core*2.,0.,1.))*band*(.12+.42*cl*cl)*.9; c+=vec3(1.,.72,.45)*core*.22; c*=1.-.72*du; c+=A*.9*pow(fbm(p*1.7+20.),3.); c+=vec3(.5,.12,.3)*pow(smoothstep(.45,.8,fbm(p*2.6+31.)),2.)*.35; 
        return vec4(c,1.); }`,
  };

  G.init = function (canvas, lowQ) {
    const r = G.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    G.low = lowQ; r.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowQ ? 1 : 2)); r.setClearColor(0x03040a); r.autoClear = true;
    G.scene = new T.Scene(); G.cam = new T.PerspectiveCamera(42, 1, 0.1, 9000);
    G.quadS = new T.Scene(); G.quadC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); G.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); G.quad.frustumCulled = false; G.quadS.add(G.quad);
    G.sphere = new T.SphereGeometry(1, 96, 64); G.lowSphere = new T.SphereGeometry(1, 32, 20);
    G.lamp = new T.PointLight(0xfff2dc, 1.7, 0, 0); G.lamp2 = new T.PointLight(0xffffff, 0, 0, 0); G.scene.add(G.lamp, G.lamp2, new T.AmbientLight(0x5a6688, 0.75));
    G.glowTex = radial(128, [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.55)'], [0.45, 'rgba(255,255,255,.13)'], [1, 'rgba(255,255,255,0)']]);
    makeParticles();
  };
  function radial(n, stops) {
    const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    stops.forEach(s => g.addColorStop(s[0], s[1])); x.fillStyle = g; x.fillRect(0, 0, n, n); return new T.CanvasTexture(c);
  }
  let landTex = null;
  function land() {
    if (landTex) return landTex;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 512);
    x.fillStyle = '#fff'; x.filter = 'blur(5px)';
    const poly = (p, dx) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo((p[i] + 180) / 360 * 1024 + dx, (90 - p[i + 1]) / 180 * 512); x.closePath(); x.fill(); };
    DATA.LAND.forEach(p => { poly(p, 0); poly(p, 1024); poly(p, -1024); });
    x.filter = 'none'; x.globalCompositeOperation = 'destination-out'; // inland seas
    landTex = new T.CanvasTexture(c); landTex.wrapS = T.RepeatWrapping; landTex.minFilter = T.LinearFilter; landTex.generateMipmaps = false; return landTex;
  }

  const FSV = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const cache = {};
  // Paint one surface: colour+shine, and bump+glow.
  function bake(look, w) {
    const key = JSON.stringify(look) + w; if (cache[key]) return cache[key];
    const [kind, a, b, d, e, k, n] = look, isNum = v => typeof v === 'number';
    const K = isNum(a) ? a : isNum(d) ? d : isNum(e) ? e : isNum(k) ? k : 0;
    const u = { A: { value: C(isNum(a) || !a ? '#000' : a) }, B: { value: C(isNum(b) || !b ? '#000' : b) }, D: { value: C(isNum(d) || !d ? '#000' : d) }, E: { value: C(isNum(e) || !e ? '#000' : e) }, K: { value: K }, N: { value: n || 9 }, uLand: { value: kind === 'earth' ? land() : null }, uPass: { value: 0 }, px: { value: Math.PI / (w / 2) } };
    const mat = new T.ShaderMaterial({ uniforms: u, vertexShader: FSV, depthTest: false, depthWrite: false, fragmentShader: `precision highp float; varying vec2 vUv; uniform vec3 A,B,D,E; uniform float K,N,uPass,px; uniform sampler2D uLand;
      #define textureLod(t,u,l) texture2D(t,u)
      ${NOISE}
      ${RECIPES[kind]}
      void main(){ float ph=vUv.x*6.28318531,th=(1.-vUv.y)*3.14159265; vec3 p=vec3(-cos(ph)*sin(th),cos(th),sin(ph)*sin(th)); float h=H(p),g; 
        if(uPass<.5){ gl_FragColor=COL(p,h,g); return; }
        COL(p,h,g); vec3 ea=normalize(vec3(sin(ph),0.,cos(ph))),no=cross(p,ea); float s=px*1.5; vec2 gr=vec2(H(normalize(p+ea*s))-h,H(normalize(p+no*s))-h)/s; gl_FragColor=vec4(clamp(gr*.06+.5,0.,1.),g,h); }` });
    const mk = () => { const t = new T.WebGLRenderTarget(w, w / 2, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping }); t.texture.anisotropy = 8; return t; };
    const c1 = mk(), c2 = kind === 'clouds' || kind === 'sky' ? null : mk(); G.quad.material = mat;
    G.r.setRenderTarget(c1); G.r.render(G.quadS, G.quadC);
    if (c2) { u.uPass.value = 1; G.r.setRenderTarget(c2); G.r.render(G.quadS, G.quadC); }
    G.r.setRenderTarget(null); mat.dispose();
    return cache[key] = { map: c1.texture, nrm: c2 && c2.texture };
  }
  G.bake = bake;

  // Lights shared by every world: two suns' worth.
  const L = G.L = { uL0: { value: V3(0, 0, 0) }, uL1: { value: V3(0, 0, 0) }, uC0: { value: C('#fff') }, uC1: { value: C('#000') }, uT: { value: 0 } };

  function planetMat(d, tex, clouds) {
    const atm = d.atm || ['#000', 0], ring = d.rings;
    const u = Object.assign({ uMap: { value: tex.map }, uNrm: { value: tex.nrm }, uCl: { value: clouds }, uHasCl: { value: clouds ? 1 : 0 }, uAtm: { value: C(atm[0]) }, uAk: { value: atm[1] },
      uScar: { value: Array.from({ length: 8 }, () => new T.Vector4(0, 0, 0, 0)) }, uHeat: { value: new Array(8).fill(0) }, uCrack: { value: 0 }, uHot: { value: 0 }, uRing: { value: ring ? new T.Vector2(ring[0], ring[1]) : new T.Vector2(0, 0) },
      uBump: { value: d.look[0] === 'gas' || d.look[0] === 'ice' || d.look[0] === 'venus' ? 0.55 : 1 }, uGas: { value: /gas|ice|venus|haze/.test(d.look[0]) ? 1 : 0 }, uCity: { value: d.look[0] === 'lava' || d.look[0] === 'io' ? 0 : 1 }, uR: { value: d.r } }, L);
    return new T.ShaderMaterial({ uniforms: u, extensions: { derivatives: true }, vertexShader: 'varying vec3 vP,vW; varying vec2 vUv; void main(){ vUv=uv; vP=normalize(position); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp float; varying vec3 vP,vW; varying vec2 vUv; uniform mat4 modelMatrix; uniform sampler2D uMap,uNrm,uCl; uniform float uHasCl,uAk,uBump,uGas,uCrack,uHot,uT,uCity,uR; uniform vec3 uAtm,uL0,uL1,uC0,uC1; uniform vec4 uScar[8]; uniform float uHeat[8]; uniform vec2 uRing;
      ${NOISE}
      float edge(vec3 p){ vec3 i=floor(p); float a=9.,b=9.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 c=i+vec3(x,y,z); float d=length(p-c-hash3(c)); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return b-a; }
      float ringShade(vec3 Lw,vec3 ax,vec3 c){ if(uRing.x<=0.) return 1.; float dn=dot(Lw,ax); vec3 q=vW-c; float t=-dot(q,ax)/dn; if(t<=0.) return 1.; float r=length(q+Lw*t)/uR; return 1.-.55*smoothstep(uRing.x,uRing.x+.08,r)*smoothstep(uRing.y+.05,uRing.y-.08,r); }
      void main(){ vec3 p=normalize(vP); vec4 m=texture2D(uMap,vUv),n=texture2D(uNrm,vUv); vec3 col=m.rgb; float glow=n.b;
        vec3 ea=normalize(vec3(p.z,0.,-p.x)); ea=normalize(vec3(p.z,0.,-p.x)); vec3 no=cross(p,ea);
        vec2 g=(n.rg-.5)/.06*.055*uBump;
        float fw=length(fwidth(p)); float close=smoothstep(.006,.0012,fw);
        if(close>0.){ vec3 dp=uGas>.5?p*vec3(40.,130.,40.):p*95.; float d0=fbm3(dp); if(uGas<.5&&m.a<.5){ g+=close*.5*vec2(fbm3(dp+ea*.4)-d0,fbm3(dp+no*.4)-d0)*3.; col*=1.+close*(d0-.55)*.9; } else col*=1.+close*(d0-.55)*(uGas>.5?.35:.12); }
        vec3 N=normalize(p-(ea*g.x+no*g.y));
        float hot=0.; for(int i=0;i<8;i++){ if(uScar[i].w<=0.) continue; float d=distance(p,uScar[i].xyz)/uScar[i].w; if(d<2.4){ d+=.35*(noise(p*(9./uScar[i].w)*.35)-.5); float k=smoothstep(1.,.75,d); col=mix(col,vec3(.05,.035,.03),k*.85); col*=1.-.45*smoothstep(2.2,1.,d)*(1.-k); float rim=smoothstep(.35,.0,abs(d-1.)); hot+=uHeat[i]*(k*.75*(.4+noise(p*50.))+rim); } }
        if(uCrack>0.){ vec3 w=p*2.6+.35*(vec3(noise(p*9.),noise(p*9.+5.),noise(p*9.+9.))-.5)+.1*(noise(p*40.)-.5); float e=edge(w),e2=edge(w*2.7+3.); float k=smoothstep(.02+.10*uCrack,.0,e)*(.5+.7*noise(p*30.))+smoothstep(.05*uCrack,.0,e2)*.6*step(.35,uCrack)*smoothstep(.3,.6,noise(p*3.)); col*=1.-.75*smoothstep(.16*uCrack+.05,.0,e); hot+=k*(.35+1.5*uCrack); }
        mat3 R=mat3(modelMatrix); vec3 Nw=normalize(R*N),Gw=normalize(R*p),c=modelMatrix[3].xyz,ax=normalize(R*vec3(0.,1.,0.)),V=normalize(cameraPosition-vW);
        vec3 cl=vec3(0.); float ca=0.; if(uHasCl>.5){ vec2 cu=vUv+vec2(uT*.0025,0.); ca=texture2D(uCl,cu).r; float sh=texture2D(uCl,cu+vec2(.004,.003)).r; col*=1.-.45*sh; col=mix(col,vec3(1.),ca*.93); m.a*=1.-ca; Nw=normalize(mix(Nw,Gw,ca*.7)); }
        vec3 lit=vec3(0.),spec=vec3(0.); float day=0.;
        for(int i=0;i<2;i++){ vec3 lp=i==0?uL0:uL1,lc=i==0?uC0:uC1; vec3 l=normalize(lp-c+1e-4); float gd=dot(Gw,l),nd=dot(Nw,l); float s=smoothstep(-.12,.2,gd)*max(0.,mix(nd,gd*.5+.5,uGas*.25)); s*=ringShade(l,ax,c); lit+=lc*s; day+=smoothstep(-.05,.2,gd)*max(lc.r,lc.b);
          vec3 h=normalize(l+V); spec+=lc*m.a*(pow(max(dot(Gw,h),0.),90.)*.8+pow(max(dot(Gw,h),0.),14.)*.12)*smoothstep(0.,.2,gd);
          col=mix(col,col*mix(vec3(1.),vec3(1.25,.72,.5),.6),smoothstep(.22,.0,abs(gd))*step(.01,uAk)*.5*lc.r); }
        float rim=pow(1.-max(dot(Gw,V),0.),2.6); vec3 o=col*(lit*1.28+vec3(.022,.026,.04))+spec; o=mix(o,uAtm*(lit+.02)*1.1,clamp(rim*.75*uAk,0.,.85));
        o+=(uCity>.5?vec3(1.,.72,.34)*glow*(1.-clamp(day*1.6,0.,1.))*(1.-ca)*1.1:vec3(1.,.36,.06)*glow*1.5);
        o+=vec3(1.,.42,.1)*hot*1.4+vec3(1.,.85,.6)*uHot; gl_FragColor=vec4(pow(o,vec3(.88)),1.); }` });
  }
  function airMat(d) {
    return new T.ShaderMaterial({ uniforms: Object.assign({ uAtm: { value: C(d.atm[0]) }, uAk: { value: d.atm[1] } }, L), transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
      vertexShader: 'varying vec3 vN,vW,vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vC=modelMatrix[3].xyz; vN=normalize(mat3(modelMatrix)*position); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp float; varying vec3 vN,vW,vC; uniform vec3 uAtm,uL0,uL1,uC0,uC1; uniform float uAk; void main(){ vec3 V=normalize(vW-cameraPosition); float f=dot(vN,V); float k=pow(clamp(f*2.3,0.,1.),2.2); vec3 l=uC0*smoothstep(-.35,.5,dot(vN,normalize(uL0-vC)))+uC1*smoothstep(-.35,.5,dot(vN,normalize(uL1-vC))); gl_FragColor=vec4(uAtm*l*k*uAk*.9,1.); }` });
  }
  function ringMat(d) {
    const g = d.rings; return new T.ShaderMaterial({ uniforms: Object.assign({ uI: { value: g[0] }, uO: { value: g[1] }, uCol: { value: C(g[2]) }, uFull: { value: g[3] }, uR: { value: d.r } }, L), transparent: true, side: T.DoubleSide, depthWrite: false, extensions: { derivatives: true },
      vertexShader: 'varying vec3 vP,vW,vC; void main(){ vP=position; vC=modelMatrix[3].xyz; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp float; varying vec3 vP,vW,vC; uniform float uI,uO,uFull,uR; uniform vec3 uCol,uL0,uL1,uC0,uC1; ${NOISE}
      float sh(vec3 lp){ vec3 l=normalize(lp-vC),q=(vW-vC)/uR; float b=dot(q,l); if(b>0.) return 1.; float d=length(q-l*b); return smoothstep(.95,1.04,d); }
      void main(){ float r=length(vP.xz),t=(r-uI)/(uO-uI); if(t<0.||t>1.) discard; float a; vec3 c=uCol;
        if(uFull>.5){ float fw=fwidth(t); a=.35+.65*noise(vec3(t*26.,0.,1.)); a*=mix(.92,.72+.4*noise(vec3(t*160.,3.,0.)),smoothstep(.7,.2,fw*160.)); a*=mix(.95,.8+.3*noise(vec3(t*420.,3.,5.)),smoothstep(.7,.2,fw*420.)); a*=smoothstep(0.,.1,t)*smoothstep(1.,.985,t); a*=mix(.45,1.,smoothstep(.2,.32,t)); a*=1.-.93*smoothstep(.018,.008,abs(t-.68)); a*=1.-.8*smoothstep(.005,.002,abs(t-.92)); if(t>.68) a*=.75; c*=mix(.72,1.18,noise(vec3(t*40.,8.,2.))); }
        else { a=.12+.75*smoothstep(.05,.0,abs(t-.92))+.35*smoothstep(.03,.0,abs(t-.35))+.3*smoothstep(.02,.0,abs(t-.6)); a*=.6; }
        vec3 li=uC0*sh(uL0)+uC1*sh(uL1); gl_FragColor=vec4(c*(li*1.15+.03),clamp(a,0.,.96)); }` });
  }
  const sunFrag = `precision highp float; varying vec3 vP,vN,vV; uniform vec3 S0,S1,S2; uniform float uT; ${NOISE}
    void main(){ vec3 p=normalize(vP); float t=uT*.05; vec3 q=p*3.2+vec3(0.,t,0.); q+=.9*(vec3(fbm3(p*4.+t),fbm3(p*4.+5.-t),fbm3(p*4.+9.))-.5); float n=fbm(q),gr=fbm3(p*26.+t*3.); float sp=smoothstep(.62,.72,fbm3(p*2.2+30.+t*.3)); float r=1.-abs(noise(q*2.+t)*2.-1.);
      vec3 c=mix(S2,S1,smoothstep(.25,.55,n)); c=mix(c,S0,smoothstep(.5,.72,n+.25*(gr-.5))); c+=S1*pow(r,9.)*.5; c=mix(c,S2*.35,sp*.75); float f=max(dot(normalize(vN),normalize(vV)),0.); c*=.62+.65*pow(f,.55); c+=S1*pow(1.-f,3.)*.8; gl_FragColor=vec4(c*1.15,1.); }`;
  function starMesh(cols, r) {
    const g = new T.Group(), u = { S0: { value: C(cols[0]) }, S1: { value: C(cols[1]) }, S2: { value: C(cols[2]) }, uT: L.uT };
    const m = new T.Mesh(G.sphere, new T.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vP,vN,vV; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vN=mat3(modelMatrix)*position; vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: sunFrag })); m.scale.setScalar(r); g.add(m);
    const co = billboard(`uniform vec3 S1,S2; uniform float uT; ${NOISE}`, `float r=length(q)*4.; float a=atan(q.y,q.x); vec3 d=vec3(cos(a),sin(a),0.); float ray=fbm(vec3(d.xy*2.6,r*.35-uT*.12))*.6+fbm(vec3(d.xy*7.,r*.5-uT*.2))*.4; float k=max(r-1.,0.); float gl=exp(-k*2.3)*(.35+1.1*ray)+.34*exp(-k*1.05)*(.55+.8*ray); gl*=smoothstep(4.,2.4,r)*smoothstep(.8,1.,r); col=vec4(mix(S2,S1,exp(-k*1.6))*gl*1.35,1.);`, u);
    co.scale.setScalar(r * 4); co.renderOrder = 1; g.add(co); g.body = m; g.corona = co; return g;
  }
  // A camera-facing square with its own little shader. q runs -1..1.
  function billboard(decl, main, u, normal) {
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: normal ? T.NormalBlending : T.AdditiveBlending,
      vertexShader: 'varying vec2 q; varying vec3 vW; void main(){ q=position.xy; float s=length(modelMatrix[0].xyz); vec4 v=viewMatrix*vec4(modelMatrix[3].xyz,1.); v.xy+=position.xy*s; vW=(inverse(viewMatrix)*v).xyz; gl_Position=projectionMatrix*v; }'.replace('inverse(viewMatrix)*v', G.r.capabilities.isWebGL2 ? 'inverse(viewMatrix)*v' : 'v'),
      fragmentShader: `precision highp float; varying vec2 q; varying vec3 vW; ${decl} void main(){ vec4 col; ${main} gl_FragColor=col; }` })); m.frustumCulled = false; return m;
  }
  // Black hole: light rays really are bent round it, so the far side of the disk shows over the top.
  G.holeMesh = function (r, size) {
    const u = { uT: L.uT, uCen: { value: V3(0, 0, 0) }, uRad: { value: r } };
    const m = billboard(`uniform float uT,uRad; uniform vec3 uCen; ${NOISE}`, `
      vec3 ro=(cameraPosition-uCen)/uRad, rd=normalize((vW-cameraPosition)); float b=dot(ro,rd); ro+=rd*max(0.,-b-9.); vec3 h=cross(ro,rd); float h2=dot(h,h); vec3 p=ro,v=rd; vec3 acc=vec3(0.); float al=0.; float dead=0.;
      for(int i=0;i<90;i++){ float r2=dot(p,p),r=sqrt(r2); if(r<.92){ dead=1.; break; } if(r>11.) break; float dt=clamp(r*.13,.05,.6); vec3 a=-1.35*h2*p/(r2*r2*r); vec3 pn=p+v*dt; 
        if(p.y*pn.y<0.){ float t=p.y/(p.y-pn.y); vec3 c=mix(p,pn,t); float R=length(c.xz); if(R>1.7&&R<4.9){ float an=atan(c.z,c.x),sp=2.6/pow(R,1.5); float ro2=an+uT*sp*1.3; vec3 np=vec3(cos(ro2)*R,sin(ro2)*R,R*2.4); float n=fbm3(np*1.5)*.75+.45*noise(vec3(R*9.,1.,2.)); float dn=smoothstep(1.7,2.1,R)*smoothstep(4.9,3.2,R)*smoothstep(.18,.75,n);
          vec3 tan=normalize(vec3(c.z,0.,-c.x)); float dop=1.+.55*dot(tan,-normalize(v)); vec3 cc=mix(vec3(1.,.32,.06),vec3(1.,.86,.62),smoothstep(3.6,1.8,R)); acc+=(1.-al)*cc*dn*1.75*dop*dop; al+=(1.-al)*dn*.75; } }
        v+=a*dt; p=pn; }
      acc=1.-exp(-acc*1.15); float edge=smoothstep(1.,.82,length(q)); if(dead>.5) col=vec4(acc,1.); else { float gl=clamp(max(acc.r,acc.g),0.,1.); col=vec4(acc,max(al,gl*.6)); }
      float im=sqrt(h2); if(dead<.5){ float ph=smoothstep(.22,.0,abs(im-2.05))*.25; col.rgb+=vec3(1.,.75,.45)*ph; col.a=max(col.a,ph); } col*=edge;`, u, true);
    m.scale.setScalar(r * 5.6); m.renderOrder = 2; const g = new T.Group(); g.add(m); g.hole = m; g.rad = r;
    m.material.blending = T.CustomBlending; m.material.blendSrc = T.OneFactor; m.material.blendDst = T.OneMinusSrcAlphaFactor; return g;
  };

  // --- one mesh group per body ---
  G.bodyMesh = function (d) {
    if (d.kind === 'hole') return G.holeMesh(d.r);
    if (d.star) return starMesh(d.star, d.r);
    const g = new T.Group(), tilt = new T.Group(); tilt.rotation.z = d.tilt || 0; tilt.rotation.x = d.tilt ? 0.12 : 0;
    const big = d.r > 1, w = G.low ? (big ? 1024 : 256) : (big ? 2048 : 1024);
    const m = new T.Mesh(G.sphere, planetMat(d, bake(d.look, w), d.clouds ? bake(['clouds'], w).map : null)); m.scale.setScalar(d.r); if (d.lumpy) m.scale.set(d.r * 1.3, d.r * 0.85, d.r * 0.9);
    tilt.add(m); g.add(tilt); g.body = m; g.tilt = tilt;
    if (d.atm) { const a = new T.Mesh(G.sphere, airMat(d)); a.scale.setScalar(d.r * 1.09); g.add(a); }
    if (d.rings) { const rg = new T.RingGeometry(d.rings[0], d.rings[1], 160, 1); rg.rotateX(-Math.PI / 2); const rm = new T.Mesh(rg, ringMat(d)); rm.scale.setScalar(d.r); rm.renderOrder = 1; tilt.add(rm); }
    return g;
  };

  G.sky = function (tint) {
    const tex = bake(['sky', '#' + new T.Color(...tint).getHexString()], G.low ? 1024 : 2048).map, g = new T.Group();
    const s = new T.Mesh(new T.SphereGeometry(5000, 48, 32), new T.MeshBasicMaterial({ map: tex, side: T.BackSide, depthWrite: false, fog: false })); s.renderOrder = -10; g.add(s);
    const n = 2600, p = new Float32Array(n * 3), c = new Float32Array(n * 4), sz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = V3(Math.random() - .5, Math.random() - .5, Math.random() - .5); if (v.lengthSq() > .25) { i--; continue; } v.normalize().multiplyScalar(4800); p.set([v.x, v.y, v.z], i * 3); const k = Math.random(), b = .25 + .75 * Math.pow(Math.random(), 3); c.set(k < .6 ? [b, b, b, 1] : k < .8 ? [b * .75, b * .87, b, 1] : [b, b * .82, b * .62, 1], i * 4); sz[i] = 1.1 + 2.6 * Math.pow(Math.random(), 8); }
    const pt = points(p, c, sz, 1); pt.renderOrder = -9; g.add(pt); return g;
  };
  // Points with their own colour and size. fixed=1: size is in pixels; 0: in world units.
  function points(p, c, s, fixed) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('col', new T.BufferAttribute(c, 4)); g.setAttribute('sz', new T.BufferAttribute(s, 1));
    const m = new T.ShaderMaterial({ uniforms: { uF: { value: fixed }, uH: G.uH }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'attribute vec4 col; attribute float sz; varying vec4 c; uniform float uF,uH; void main(){ c=col; vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float px=uF>.5?sz*uH/900.:sz*uH*1.3/max(-v.z,.1); if(uF<.5&&px<1.6){ c.a*=px/1.6; px=1.6; } gl_PointSize=min(px*(uF>.5?1.6:1.),220.); }',
      fragmentShader: 'precision mediump float; varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*3.6)-.027; if(a<=0.) discard; gl_FragColor=vec4(c.rgb*c.a*a,1.); }' });
    const o = new T.Points(g, m); o.frustumCulled = false; return o;
  }
  G.points = points; G.uH = { value: 900 };

  // Asteroid belt: real tumbling rocks.
  G.belt = function (b, icy) {
    const g = new T.Group(), geo = lump(new T.IcosahedronGeometry(1, 1), 0.35), m = new T.MeshPhongMaterial({ color: icy ? 0x9fb8cc : 0x8a7663, flatShading: true, shininess: 4, specular: 0x222222 });
    for (let k = 0; k < 3; k++) { const n = Math.round(b.n / 3), im = new T.InstancedMesh(geo, m, n), o = new T.Object3D(); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = b.a + (Math.random() + Math.random() - 1) * b.w; o.position.set(Math.cos(a) * r, (Math.random() - .5) * b.w * .5, Math.sin(a) * r); o.rotation.set(Math.random() * 6, Math.random() * 6, 0); o.scale.setScalar(.1 + .42 * Math.pow(Math.random(), 4)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.frustumCulled = false; g.add(im); }
    return g;
  };
  function lump(geo, k) { const p = geo.attributes.position; const f = (x, y, z) => { const s = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5; return s - Math.floor(s); }; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 + k * (f(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)) - .5) * 1.6; p.setXYZ(i, x * q, y * q, z * q); } geo.computeVertexNormals(); return geo; }

  // Orbit path that is brightest just behind the planet and fades round.
  G.orbitLine = function (d, w) {
    const N = 256, p = new Float32Array((N + 1) * 3), a = new Float32Array(N + 1), o = {};
    for (let i = 0; i <= N; i++) { const t = i / N * PHYS.TAU; let x, z; if (d.e) { const s = Math.sqrt(1 - d.e * d.e), px = d.a * (Math.cos(t) - d.e), py = d.a * s * Math.sin(t), c = Math.cos(d.w), n = Math.sin(d.w); x = px * c - py * n; z = -(px * n + py * c); } else { x = d.a * Math.cos(t); z = -d.a * Math.sin(t); } p.set([x, 0, z], i * 3); a[i] = i / N; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('a', new T.BufferAttribute(a, 1));
    const m = new T.ShaderMaterial({ uniforms: { uP: { value: 0 }, uC: { value: C(d.col) }, uO: { value: 1 }, uB: { value: d.back ? 1 : 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'attribute float a; varying float v; void main(){ v=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'precision mediump float; varying float v; uniform float uP,uO,uB; uniform vec3 uC; void main(){ float f=fract(uB>.5?v-uP:uP-v); gl_FragColor=vec4(uC*(.16+.75*pow(1.-f,4.))*uO,1.); }' });
    const l = new T.Line(g, m); l.frustumCulled = false; return l;
  };

  // --- particles ---
  const PN = 2600; let P;
  function makeParticles() {
    P = { p: new Float32Array(PN * 3), c: new Float32Array(PN * 4), s: new Float32Array(PN), v: new Float32Array(PN * 3), l: new Float32Array(PN), m: new Float32Array(PN), z: new Float32Array(PN), k: new Float32Array(PN * 3), i: 0 };
    P.o = points(P.p, P.c, P.s, 0); P.o.renderOrder = 5; G.scene.add(P.o);
  }
  const tmpC = new T.Color();
  G.puff = function (x, y, z, vx, vy, vz, col, size, life) { const i = P.i = (P.i + 1) % PN; P.p.set([x, y, z], i * 3); P.v.set([vx, vy, vz], i * 3); tmpC.set(col); P.k.set([tmpC.r, tmpC.g, tmpC.b], i * 3); P.z[i] = size; P.l[i] = P.m[i] = life; };
  G.burst = function (x, z, col, n, sp, size, life, vx, vz) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), s = sp * (.25 + .75 * Math.random()); G.puff(x, 0, z, (vx || 0) + Math.cos(a) * q * s, u * s, (vz || 0) + Math.sin(a) * q * s, Array.isArray(col) ? col[i % col.length] : col, size * (.5 + Math.random()), life * (.4 + .6 * Math.random())); } };
  G.shift = function (dt) {
    for (let i = 0; i < PN; i++) { if (P.l[i] <= 0) { P.s[i] = 0; continue; } P.l[i] -= dt; const j = i * 3, k = Math.max(0, P.l[i] / P.m[i]); P.p[j] += P.v[j] * dt; P.p[j + 1] += P.v[j + 1] * dt; P.p[j + 2] += P.v[j + 2] * dt; P.c[i * 4] = P.k[j]; P.c[i * 4 + 1] = P.k[j + 1]; P.c[i * 4 + 2] = P.k[j + 2]; P.c[i * 4 + 3] = k * k * 1.2; P.s[i] = P.z[i] * (.4 + .6 * k); }
    const g = P.o.geometry.attributes; g.position.needsUpdate = g.col.needsUpdate = g.sz.needsUpdate = true;
    for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += dt / w.life; if (w.t >= 1) { G.scene.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); continue; } const s = w.r * (.15 + .85 * (1 - Math.pow(1 - w.t, 3))); w.m.scale.set(s, s, s); w.m.position.x += w.vx * dt; w.m.position.z += w.vz * dt; w.m.material.opacity = (1 - w.t) * (1 - w.t); }
  };
  const waves = []; let waveGeo;
  G.wave = function (x, z, r, col, life, vx, vz) { waveGeo = waveGeo || new T.RingGeometry(.93, 1, 80).rotateX(-Math.PI / 2); const m = new T.Mesh(waveGeo, new T.MeshBasicMaterial({ color: col, transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); m.position.set(x, 0, z); G.scene.add(m); waves.push({ m, r, t: 0, life: life || .8, vx: vx || 0, vz: vz || 0 }); };
  G.glow = function (col, size, op) { const s = new T.Sprite(new T.SpriteMaterial({ map: G.glowTex, color: col, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: op == null ? 1 : op })); s.scale.setScalar(size); return s; };

  // --- trails ---
  G.trail = function (col, n) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('a', new T.BufferAttribute(new Float32Array(n), 1));
    const l = new T.Line(g, new T.ShaderMaterial({ uniforms: { uC: { value: C(col) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'attribute float a; varying float v; void main(){ v=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'precision mediump float; varying float v; uniform vec3 uC; void main(){ gl_FragColor=vec4(uC*v,1.); }' })); l.frustumCulled = false; return l;
  };

  // --- the things you launch, roughly 1 unit across ---
  const lam = (c, o) => new T.MeshPhongMaterial(Object.assign({ color: c, shininess: 40, specular: 0x444444 }, o || {}));
  const mesh = (g, m, x, y, z, sx, sy, sz) => { const o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.scale.set(sx || 1, sy || sx || 1, sz || sx || 1); return o; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), sph = (r, a, b) => new T.SphereGeometry(r, a || 20, b || 14), cyl = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 20);
  const canvasTex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return new T.CanvasTexture(c); };
  let leviTex; G.setLevi = img => { leviTex = new T.Texture(img); leviTex.needsUpdate = true; };
  const build = {
    comet(g, p) { const ice = p.id === 'shower' ? 0xcbb8ff : 0xbfeaff; g.add(mesh(lump(new T.IcosahedronGeometry(.42, 2), .28), lam(ice, { flatShading: true, emissive: 0x2a5a80, emissiveIntensity: .8 }))); g.add(G.glow(p.tail, 2.6, .8)); },
    probe(g) { g.add(mesh(cyl(.26, .26, .34, 8), lam(0xe0b040, { shininess: 90 }))); const dish = mesh(sph(.42, 24, 8), lam(0xf4f4f8, { side: T.DoubleSide }), 0, .5, 0, 1, .4, 1); dish.geometry = new T.SphereGeometry(.42, 24, 8, 0, 6.29, Math.PI / 2, Math.PI / 2); g.add(dish, mesh(cyl(.02, .02, .4), lam(0xffffff), 0, .5, 0)); for (const s of [-1, 1]) { g.add(mesh(box(.62, .03, .34), lam(0x23449c, { shininess: 120, specular: 0x88aaff }), s * .62, 0, 0)); for (let i = -1; i < 2; i++) g.add(mesh(box(.02, .04, .34), lam(0xb8c8e8), s * .62 + i * .2, 0, 0)); } },
    duck(g) { const y = lam(0xffd91f, { emissive: 0x3a2a00 }); g.add(mesh(sph(.42), y, 0, 0, 0, 1.15, .8, .95), mesh(sph(.27), y, .27, .42, 0), mesh(new T.ConeGeometry(.17, .42, 12), y, -.5, .16, 0)); g.children[2].rotation.z = .9; const b = mesh(sph(.13), lam(0xff7a1a), .55, .38, 0, 1.2, .4, 1.1); g.add(b); for (const s of [-1, 1]) g.add(mesh(sph(.045), lam(0x111111), .47, .5, s * .13), mesh(sph(.24), y, -.05, .08, s * .36, 1.2, .7, .4)); },
    pizza(g) { const t = canvasTex(256, 256, x => { x.fillStyle = '#c98232'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#c0341a'; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.fill(); x.fillStyle = '#ffd45a'; x.beginPath(); for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, r = 98 + 8 * Math.sin(i * 2.7); x.lineTo(128 + r * Math.cos(a), 128 + r * Math.sin(a)); } x.fill(); [[80, 80], [160, 70], [190, 140], [130, 135], [70, 150], [120, 195], [170, 195]].forEach(q => { x.fillStyle = '#a8261a'; x.beginPath(); x.arc(q[0], q[1], 19, 0, 7); x.fill(); x.fillStyle = '#d0452e'; x.beginPath(); x.arc(q[0] - 2, q[1] - 2, 15, 0, 7); x.fill(); }); x.fillStyle = '#3f8a2e'; for (let i = 0; i < 16; i++) x.fillRect(50 + (i * 67) % 150, 50 + (i * 41) % 150, 9, 5); }); const top = new T.MeshPhongMaterial({ map: t, emissive: 0x331a08 }); g.add(new T.Mesh(cyl(.62, .6, .1, 40), [lam(0xb8742c), top, lam(0xc98a40)])); const cr = mesh(new T.TorusGeometry(.6, .08, 10, 40), lam(0xd0903f), 0, .04, 0); cr.rotation.x = Math.PI / 2; g.add(cr); g.rotation.x = .7; },
    ball(g) { const t = canvasTex(256, 128, x => { ['#ff4f9a', '#ffe14a', '#4ad8ff', '#7dff6a', '#ff8a3a', '#b07aff'].forEach((c, i) => { x.fillStyle = c; x.fillRect(i * 43, 0, 43, 128); }); }); g.add(mesh(sph(.5, 32, 20), new T.MeshPhongMaterial({ map: t, shininess: 120, specular: 0xffffff, emissive: 0x221122 }))); },
    cow(g) { const w = lam(0xf6f2ec, { emissive: 0x222222 }), k = lam(0x1c1a1a), pk = lam(0xf2a0a8); g.add(mesh(box(.86, .46, .42), w), mesh(box(.32, .32, .3), w, .55, .2, 0), mesh(box(.14, .18, .28), pk, .74, .12, 0)); for (const x of [-.32, .3]) for (const z of [-.14, .14]) g.add(mesh(box(.11, .36, .11), w, x, -.38, z), mesh(box(.12, .08, .12), k, x, -.56, z)); g.add(mesh(box(.3, .3, .44), k, -.12, .1, 0), mesh(box(.2, .2, .43), k, .28, -.1, 0), mesh(box(.12, .14, .32), k, .5, .32, 0), mesh(sph(.12), pk, -.18, -.26, 0)); for (const s of [-1, 1]) g.add(mesh(box(.05, .06, .14), k, .5, .3, s * .22), mesh(sph(.03), k, .7, .26, s * .13), mesh(new T.ConeGeometry(.035, .14, 8), lam(0xe8dcc0), .5, .44, s * .1)); const tl = mesh(cyl(.02, .02, .4), w, -.48, .02, 0); tl.rotation.z = -.3; g.add(tl, mesh(sph(.05), k, -.54, -.18, 0)); },
    levi(g) { const b = mesh(cyl(.13, .2, 1.2, 14), lam(0xff5a2a), 0, -.45, 0); b.rotation.z = Math.PI / 2; g.add(b); const n = mesh(new T.ConeGeometry(.13, .3, 14), lam(0xffe600), .75, -.45, 0); n.rotation.z = -Math.PI / 2; g.add(n); for (const s of [-1, 1]) g.add(mesh(box(.3, .04, .3), lam(0xffe600), -.5, -.45, s * .24)); if (leviTex) { const s = new T.Sprite(new T.SpriteMaterial({ map: leviTex, transparent: true })); s.scale.set(.42, 1.26, 1); s.position.y = .22; g.add(s); } g.flame = G.glow(0xffa030, .9, .0); g.flame.position.set(-.9, -.45, 0); g.add(g.flame); },
    swarm(g) { build.probe(g); g.scale.setScalar(.8); },
    car(g) { const r = lam(0xe01f2a, { shininess: 140, specular: 0xffffff }), k = lam(0x16161c), gl = lam(0x9cd4ff, { shininess: 150, specular: 0xffffff }); g.add(mesh(box(1.25, .2, .56), r, 0, 0, 0), mesh(box(.45, .1, .52), r, .42, .11, 0), mesh(box(.36, .12, .54), r, -.44, .12, 0), mesh(box(.04, .2, .46), gl, .2, .22, 0), mesh(box(.4, .06, .42), k, -.06, .11, 0)); g.children[3].rotation.z = .5; for (const x of [-.4, .42]) for (const z of [-.28, .28]) { const w = mesh(cyl(.15, .15, .1, 18), k, x, -.1, z); w.rotation.x = Math.PI / 2; const h = mesh(cyl(.08, .08, .11, 10), lam(0xd8dce4), x, -.1, z); h.rotation.x = Math.PI / 2; g.add(w, h); } g.add(mesh(sph(.1), lam(0xffffff), -.04, .34, .11), mesh(box(.12, .18, .16), lam(0xffffff), -.06, .2, .11), mesh(sph(.07), k, .01, .34, .11)); for (const z of [-.19, .19]) g.add(mesh(sph(.05), new T.MeshBasicMaterial({ color: 0xfff6c8 }), .63, .03, z)); },
    firework(g) { const b = mesh(cyl(.17, .17, .8, 16), new T.MeshPhongMaterial({ map: canvasTex(64, 64, x => { x.fillStyle = '#ff3fb4'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#ffe600'; for (let i = -64; i < 64; i += 22) { x.beginPath(); x.moveTo(i, 64); x.lineTo(i + 10, 64); x.lineTo(i + 74, 0); x.lineTo(i + 64, 0); x.fill(); } }) })); g.add(b, mesh(new T.ConeGeometry(.24, .32, 16), lam(0x4ad8ff), 0, .55, 0), mesh(cyl(.02, .02, 1), lam(0xc8a878), .17, -.5, 0)); g.rotation.z = -Math.PI / 2; g.add(G.glow(0xff8af0, 1.2, .5)); },
    disco(g) { g.add(mesh(new T.IcosahedronGeometry(.55, 3), lam(0x7f8cc0, { flatShading: true, shininess: 60, specular: 0xffffff, emissive: 0x1a2040 }))); g.add(G.glow(0xc8b0ff, 2, .35)); },
    rock(g, p) { g.add(mesh(lump(new T.IcosahedronGeometry(.6, 3), .3), lam(p && p.id === 'meteor' ? 0x8a4a30 : 0x8c6a4e, { flatShading: true, shininess: 5 }))); g.add(G.glow(0xff6a20, 2.4, .5)); },
    debris(g) { g.add(mesh(lump(new T.IcosahedronGeometry(.5, 1), .5), lam(0xa07a5c, { flatShading: true, shininess: 5 }))); },
    spark(g) { g.add(G.glow(['#ff8af0', '#ffe14a', '#6ad8ff', '#8aff9a'][Math.random() * 4 | 0], 1.6, 1)); },
    rogue(g) { const d = { r: .5, look: ['ice', '#2f6a1a', '#b8ff6a', 1], atm: ['#a8ff6a', 1.2] }; g.add(G.bodyMesh(d)); },
    minisun(g) { g.add(starMesh(['#fff6c8', '#ffb83a', '#ff5a10'], .5)); },
    neutron(g) { g.add(starMesh(['#ffffff', '#a8dcff', '#4a7aff'], .34)); const bm = new T.Group(); for (const s of [-1, 1]) { const c = mesh(new T.ConeGeometry(.22, 3, 20, 1, true), new T.MeshBasicMaterial({ color: 0x7ab8ff, transparent: true, opacity: .28, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), 0, s * 1.6, 0); if (s > 0) c.rotation.z = Math.PI; bm.add(c); } bm.rotation.z = .5; g.add(bm); g.beam = bm; },
    hole(g) { const h = G.holeMesh(.5); g.add(h); g.holeG = h; },
  };
  build.shower = build.comet; build.meteor = build.rock; build.zapper = build.spark;
  G.thing = function (p) { const g = new T.Group(), i = new T.Group(); (build[p.id] || build.debris)(i, p); g.add(i); g.inner = i; g.flame = i.flame; g.beam = i.beam; g.holeG = i.holeG; return g; };

  // Little portraits of every item for the tray, drawn with the same renderer.
  G.icons = function (list) {
    const s = new T.Scene(), c = new T.PerspectiveCamera(30, 1, .1, 50), n = 128, rt = new T.WebGLRenderTarget(n, n), out = {}, cv = document.createElement('canvas'); cv.width = cv.height = n; const x = cv.getContext('2d'), buf = new Uint8Array(n * n * 4);
    c.position.set(1.2, 1.5, 3.1); c.lookAt(0, 0, 0); s.add(new T.AmbientLight(0x8890b0, .6)); const l = new T.DirectionalLight(0xfff4e0, .85); l.position.set(3, 4, 5); s.add(l);
    const o0 = L.uL0.value.clone(), c0 = L.uC0.value.clone(); L.uL0.value.set(30, 40, 50); L.uL1.value.set(-50, 10, 5); L.uC0.value.set('#a8a8a8'); G.r.setClearColor(0, 0);
    for (const p of list) { const g = G.thing(p); if (p.id === 'hole') g.scale.setScalar(.62); s.add(g); if (g.beam) g.scale.setScalar(.7); G.r.setRenderTarget(rt); G.r.clear(); G.r.render(s, c); G.r.readRenderTargetPixels(rt, 0, 0, n, n, buf); const im = x.createImageData(n, n); for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { const a = (y * n + i) * 4, b = ((n - 1 - y) * n + i) * 4, m = Math.max(buf[a], buf[a + 1], buf[a + 2], ['neutron', 'minisun', 'hole'].includes(p.id) ? 0 : buf[a + 3]); const k = m ? 255 / Math.max(m, 1) : 0; const op = Math.max(buf[a + 3], 0); if (op > 200 && !['neutron', 'minisun', 'hole'].includes(p.id)) { im.data[b] = buf[a]; im.data[b + 1] = buf[a + 1]; im.data[b + 2] = buf[a + 2]; im.data[b + 3] = 255; } else { im.data[b] = buf[a] * k; im.data[b + 1] = buf[a + 1] * k; im.data[b + 2] = buf[a + 2] * k; im.data[b + 3] = m; } } x.putImageData(im, 0, 0); out[p.id] = cv.toDataURL(); s.remove(g); }
    G.r.setRenderTarget(null); G.r.setClearColor(0x03040a, 1); L.uL0.value.copy(o0); L.uC0.value.copy(c0); rt.dispose(); return out;
  };

  // --- the Milky Way map ---
  G.galaxy = function () {
    const n = 22000, p = new Float32Array(n * 3), c = new Float32Array(n * 4), s = new Float32Array(n), q = new T.Color(), gs = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    for (let i = 0; i < n; i++) { const core = Math.random() < .28; let r, a, y; if (core) { r = Math.abs(gs()) * 26; a = Math.random() * 6.283; y = gs() * 9 * Math.exp(-r / 18); } else { r = 12 + 92 * Math.pow(Math.random(), .75); const arm = Math.floor(Math.random() * 4) * Math.PI / 2; a = arm + Math.log(r / 9) * 2.9 + gs() * (.42 - r * .001); y = gs() * 2.6; r += gs() * 5; }
      p.set([Math.cos(a) * r * (core ? 1.35 : 1), y, Math.sin(a) * r], i * 3); const t = Math.random(); if (core) q.setRGB(1, .8, .55); else if (t < .07) q.setRGB(1, .35, .55); else if (t < .6) q.setRGB(.55, .7, 1); else q.setRGB(1, .93, .85); const b = core ? .3 : .22 + .4 * Math.random(); c.set([q.r, q.g, q.b, b], i * 4); s[i] = Math.random() < .02 ? 2.2 : .75; }
    const g = new T.Group(); g.add(points(p, c, s, 0)); const gl = G.glow(0xffcf9a, 70, .75); g.add(gl); return g;
  };
})();
