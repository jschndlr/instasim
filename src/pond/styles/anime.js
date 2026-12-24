// Anime: clean ink lines, two-tone light, bright glassy water. Colours are display (sRGB) values.
import { blend } from './palette.js';

const keys = {
  day: { ambient: [0.66, 0.74, 0.86], light: [0.42, 0.34, 0.2], shallow: [0.36, 0.8, 0.76], deep: [0.05, 0.42, 0.52], sky: [0.86, 0.97, 1] },
  golden: { ambient: [0.78, 0.6, 0.64], light: [0.6, 0.34, 0.08], shallow: [1.0, 0.68, 0.56], deep: [0.36, 0.28, 0.58], sky: [1, 0.74, 0.5] },
  night: { ambient: [0.3, 0.38, 0.66], light: [0.2, 0.27, 0.36], shallow: [0.13, 0.33, 0.54], deep: [0.04, 0.1, 0.28], sky: [0.42, 0.56, 0.9] },
};

const V = 'varying vec3 vP;';

export default {
  id: 'anime',
  label: 'Anime',
  outline: 0.0055,
  bloomCut: 0.86,
  shadowBlur: 0.7,
  koi: { white: [1, 0.98, 0.95], red: [0.97, 0.27, 0.13], black: [0.13, 0.13, 0.2], gold: [1, 0.79, 0.25], amber: [1, 0.62, 0.16], baby: [0.98, 0.83, 0.62] },
  netColor: 'vec3(1.)',
  lampLight: 'vec3(1.,.58,.22)*.95',
  ringLight: 'vec3(1.,.95,.8)*.8',
  skins: { stone: [0.72, 0.71, 0.76], plank: [0.72, 0.5, 0.33], red: [0.88, 0.27, 0.2], bamboo: [0.62, 0.74, 0.34], paper: [1, 0.93, 0.76], flame: [1.3, 0.85, 0.35], stream: [0.85, 0.96, 1], wood: [0.78, 0.56, 0.32], frog: [0.86, 0.72, 0.3], frogLeg: [0.78, 0.62, 0.27], turtle: [0.45, 0.62, 0.34], shell: [0.5, 0.42, 0.24], eye: [0.08, 0.07, 0.1] },
  palette: (light, season, rain) => blend(keys, light, season, rain),

  lib: /* glsl */ `
  const vec3 INK=vec3(.10,.09,.17);
  vec3 lit(vec3 c, float on){ return c*(uAmbient+uLightCol*uPower*on); }
  vec3 wet(vec3 c, float y){ float d=clamp(-y,0.,1.); return mix(c*mix(vec3(1.),vec3(.82,.97,1.),d*2.), mix(uShallow,uDeep,smoothstep(0.,.62,d)), 1.-exp(-d*(1.75+2.2*uMurk))); }
  float cel(float v, float at){ float w=max(fwidth(v),.012); return smoothstep(at-w,at+w,v); }
  `,

  frag: {
    caustic: /* glsl */ `void main(){ vec2 p=(vec2(vUv.x,1.-vUv.y)-.5)*uExt*2.; vec2 w=vec2(noise(p*1.7+uTime*.12),noise(p*1.7+9.-uTime*.1))*.8+vec2(noise(p*6.+uTime*.2),noise(p*6.+5.-uTime*.2))*.42;
      vec4 a=voronoi(p*2.7+w,uTime*.55), b=voronoi(p*4.6+w*1.5+7.,uTime*.7);
      float l=smoothstep(.13,.03,a.y)+.5*smoothstep(.1,.02,b.y); gl_FragColor=vec4(l*(.55+.6*noise(p*1.1+uTime*.06)),0.,0.,1.); }`,

    floorBake: /* glsl */ `void main(){ vec2 p=(vec2(vUv.x,1.-vUv.y)-.5)*uExt*2.; vec3 c=mix(vec3(.62,.67,.58),vec3(.78,.76,.62),smoothstep(.35,.65,fbm(p*1.6)));
      vec4 s=voronoi(p*17.+fbm(p*9.)*.5,-1.); float soft=smoothstep(.4,.62,fbm(p*2.2+8.)); c*=1.+(.16*hash1(s.zw)-.08)*soft; c*=mix(1.-.09*soft,1.,smoothstep(.05,.13,s.y));
      vec4 b=voronoi(p*5.2+fbm(p*5.)*.6,-1.); float big=step(.52,hash1(b.zw+3.))*smoothstep(.16,.19,b.y);
      vec3 bc=mix(vec3(.55,.62,.62),vec3(.83,.8,.72),hash1(b.zw)); bc*=mix(.82,1.06,smoothstep(-.12,.12,.36-b.x+.2*(noise(p*8.)-.5))); c=mix(c,bc,big);
      c=mix(c,vec3(.42,.62,.42),.55*smoothstep(.55,.72,fbm(p*2.6+4.))); gl_FragColor=vec4(c,big); }`,

    floor: /* glsl */ `${V} varying float vF; uniform sampler2D uFloorTex;
      void main(){ vec3 c=texture2D(uFloorTex,mapUV(vP.xz)).rgb; float s=sunlight(vP,1.); c=lit(c,.25+.75*s); c*=mix(.62,1.,s);
      c+=caustics(vP)*s*(uLightCol*.9+.12)*uPower*.75; gl_FragColor=vec4(wet(c,vP.y),1.); }`,

    ground: /* glsl */ `${V} varying float vF; void main(){ if(vF<1.02) discard; float n=fbm(vP.xz*7.), m=fbm(vP.xz*26.+3.);
      vec3 a=mix(vec3(.36,.6,.28),vec3(.62,.5,.24),uAutumn*.7), b=mix(vec3(.55,.78,.35),vec3(.8,.62,.3),uAutumn*.7);
      vec3 c=mix(a*.82,a,cel(n,.42)); c=mix(c,b,cel(m*.6+n*.5,.62)); c=mix(c,vec3(.93,.96,1.),cel(n+m*.4+uSnow*.9,1.10)*step(.02,uSnow)); c=mix(c,vec3(.80,.86,.97),cel(n+m*.4+uSnow*.9,1.10)*(1.-cel(n*.7+m*.5,.50))*.6*step(.02,uSnow));
      float s=sunlight(vP,0.); gl_FragColor=vec4(lit(c,s)*mix(.72,1.,s),1.); }`,

    water: /* glsl */ `${V} varying float vF; uniform sampler2D uUnder; uniform vec2 uRes; uniform vec4 uMoon; uniform float uMoonPhase;
      vec2 grad(vec2 p){ vec2 e=vec2(.011,0.); return vec2(texture2D(uWaveTex,mapUV(p+e.xy)).r-texture2D(uWaveTex,mapUV(p-e.xy)).r, texture2D(uWaveTex,mapUV(p+e.yx)).r-texture2D(uWaveTex,mapUV(p-e.yx)).r); }
      void main(){ if(vF>1.12) discard; vec2 p=vP.xz; float ice=iceAt(p,vF); vec2 g=grad(p)*(1.-ice);
        vec2 m=vec2(noise(p*5.+uTime*.35),noise(p*5.+20.-uTime*.3))-.5; vec2 s=g*2.2+m*.22*(1.-ice);
        vec3 c=texture2D(uUnder,gl_FragCoord.xy/uRes+vec2(s.x,-s.y)*.018).rgb, bare=c;
        // broad painted patches of sky
        vec2 sp=mat2(.8,.6,-.6,.8)*p; float sky=fbm(sp*vec2(1.1,.7)+s*.5+.7*vec2(noise(sp*2.3),noise(sp*2.3+7.))+vec2(uTime*.02,0.)); c=mix(c,uSky,.20*cel(sky,.56)*(.6+.4*uDay)); c=mix(c,uSky,.12*cel(sky,.64));
        // ripple crests as clean strokes
        float r=dot(g,normalize(vec2(-.5,-.8))); c=mix(c,mix(uSky,vec3(1.),.5),.62*smoothstep(.030,.044,r)*(1.-.85*smoothstep(.06,.085,r))); c=mix(c,uDeep,.3*smoothstep(.028,.06,-r));
        // the moon
        vec2 q=(p+s*.14-uMoon.xy)/uMoon.z; float d=length(q); float k=cos(6.2831*uMoonPhase); float lim=k*sqrt(max(0.,1.-q.y*q.y)); float on=uMoonPhase<.5?step(lim,q.x):step(q.x,-lim);
        float disc=smoothstep(1.03,.97,d)*on; vec3 mc=vec3(.98,.95,.80)-vec3(.13,.12,.05)*cel(noise(q*1.9+4.),.56); c=mix(c,mc,disc*uMoon.w); c+=vec3(.35,.45,.7)*uMoon.w*(1.-disc)*(.34*exp(-d*.95)+.05*exp(-d*.25));
        vec2 z=(p-uMoon.xy); float path=smoothstep(.32,0.,abs(z.x))*smoothstep(1.7,.1,abs(z.y))*step(1.1,d); c+=vec3(.75,.85,1.)*path*uMoon.w*.5*cel(noise(vec2(p.x*7.,p.y*34.)+vec2(uTime*.5,-uTime*.8)),.76);
        // stars
        vec2 st=floor(p*9.); vec2 sq=fract(p*9.)-hash2(st)*.8-.1; c+=vec3(.8,.9,1.)*step(.8,hash1(st+5.))*smoothstep(.05,.0,length(sq+s*.4))*uNight*(1.-uRain)*(.5+.5*sin(uTime*1.5+hash1(st)*30.));
        // four-pointed sun sparkles
        vec2 id=floor(p*5.); float h=hash1(id+floor(uTime*.45+hash1(id)*7.)); vec2 w=fract(p*5.)-.5+(hash2(id+h)-.5)*.6; float tw=sin(PI*fract(uTime*.45+hash1(id)*7.));
        float star=max(0.,1.-(abs(w.x)*26.*abs(w.y)*26.+length(w)*7./max(tw,.05))); c+=(uLightCol+.35)*star*step(.86,h)*uDay*(1.-uRain)*2.2;
        // shoreline
        float f=vF+.018*sin(uTime*.7+p.y*6.)+.02*(noise(p*11.+uTime*.2)-.5); c=mix(c,uSky,.55*smoothstep(.006,.002,abs(f-.965)-.004)); c=mix(c,uShallow,.35*smoothstep(.9,1.02,f));
        if(ice>.001){ vec3 L=uAmbient+uLightCol*uPower*.9; vec2 k=cracks(p); float t=fbm(p*1.7+2.); vec3 fr=mix(bare,vec3(.70,.88,.95)*L,.22+.15*cel(t,.52)); 
          fr=mix(fr,vec3(.86,.96,1.)*L,.28*cel(1.-abs(fract(p.x*.55+p.y*.42+.15*t)-.5)*2.,.80)); fr=mix(fr,vec3(.96,.99,1.)*L,max(k.x*.85,k.y*.45));
          float d=drifts(p,vF), sn=cel(d,.45); fr=mix(fr,vec3(.70,.80,.93)*L,cel(drifts(p+vec2(-.012,-.02),vF),.45)); fr=mix(fr,vec3(.97,.98,1.)*L,sn); fr+=vec3(.35,.45,.7)*uMoon.w*.30*exp(-length((p-uMoon.xy)/uMoon.z)*.5);
          c=mix(c,fr,ice); c=mix(c,vec3(.97,1.,1.)*L,smoothstep(.05,.4,ice)*smoothstep(.95,.6,ice)*.8); }
        c*=1.-.12*uRain; gl_FragColor=vec4(c,1.); }`,

    koiBody: /* glsl */ `${V} varying vec3 vN; varying vec2 vB; varying float vW; void main(){ float s=vB.x, v=vB.y; vec2 k=inks(s,v);
      vec3 c=mix(uBaby,uBase,uPat); float A=cel(k.x*8.,0.), B=cel(k.y*8.,0.); c=mix(c,uInkA,A); c=mix(c,uInkB,B);
      float on=sunlight(vP,0.); vec3 n=normalize(vN); float band=cel(dot(n,normalize(uLight+vec3(-.25,0.,-.3))),.60); 
      vec3 sh=c*mix(vec3(.78,.74,.9),vec3(1.),band*mix(.35,1.,on)); 
      float sc=scales(s,v).x*smoothstep(.24,.34,s)*smoothstep(1.,.85,s)*smoothstep(.35,.8,uGrown)*smoothstep(1.,.7,abs(v)); sh*=1.-.13*sc;
      sh=lit(sh,.35+.65*band*on); sh+=caustics(vP)*on*uLightCol*uPower*.34;
      sh=mix(sh,sh*.35+.65*vec3(1.),.55*cel(1.-abs(v+.22)*7.-abs(fract(s*2.4)-.5)*1.2,.35)*step(.24,s)*step(s,.72)*on);
      float ink=max(line(1.-abs(v),1.7), .75*line(gill(s,v),.9)*step(abs(v),.92)*step(.3,uGrown)); sh=mix(sh,INK,ink*.88);
      float e=eyeDist(s,v,vW); sh=mix(sh,INK,1.-smoothstep(-.001,.001,e)); sh=mix(sh,vec3(1.),1.-smoothstep(-.001,.001,length(vec2(s-.073,(abs(v)-.84)*vW))-.004));
      gl_FragColor=vec4(wet(sh,vP.y*.55),1.); }`,

    koiFin: /* glsl */ `${V} varying vec4 vFin; void main(){ float f=vFin.x,g=vFin.y,k=vFin.w; vec3 b=mix(uBaby,uBase,uPat); if(b.r<.4) b=vec3(.8,.82,.9); 
      vec3 tint=mix(b,uInkA,k>1.5&&k<2.5?.35*uPat:.12*uPat); tint=mix(tint,vec3(1.),.35);
      float n=k<.5?9.:k<1.5?6.:k<2.5?7.:14.; float ray=abs(fract(g*n)-.5)*2.; float a=mix(.9,.5,f); vec3 c=tint*mix(.88,1.,smoothstep(.0,.35,ray));
      float on=sunlight(vP,0.); c=lit(c,.3+.7*on)+caustics(vP)*on*uLightCol*uPower*.2; float e=max(line(1.-f,1.3), (k<2.5)?max(line(g,k<2.?1.3:.4),line(1.-g,1.3)):0.); if(k>3.5){ c=INK; a=.8; e=0.; }
      if(k>2.5&&k<3.5) a=.92; c=mix(c,INK,e*.72); gl_FragColor=vec4(wet(c,vP.y*.55),max(a,e*.85)); }`,

    pad: /* glsl */ `${V} varying vec4 vPad; varying float vR; void main(){ float r=vPad.x,a=vPad.y,t=vPad.z; bool small=vPad.w>.5;
      vec3 g=mix(vec3(.30,.66,.36),vec3(.50,.79,.34),t); g=mix(g,vec3(.86,.66,.27),uAutumn*(.35+.5*t)); g=mix(g,vec3(.55,.58,.38),uWinter*.6);
      vec3 c=g*mix(.86,1.06,cel(sin(a+t*9.)*.5+.5+.3*(fbm(vP.xz*16.)-.5),.45)); if(small){ c=g*1.12; c=mix(c,INK,line(1.-r,.8)*.45); gl_FragColor=vec4(lit(c,1.),1.); return; }
      c=mix(c,g*1.3+.04,smoothstep(.028,.008,veins(r,a)*(1.2-.4*r))*.75*step(r,.93)); c=mix(c,g*1.35+.05,cel(r,.93)); 
      c=lit(c,1.); c*=1.-.3*cel(texture2D(uShadowTex,lightUV(vP)).b,.35); c+=vec3(.5,.6,.5)*uPower*.5*cel(1.-length(vec2(r*cos(a+t*5.)-.45,(r*sin(a+t*5.)-.2)*2.6))*2.,1.35)*uDay;
      c=mix(c,lit(vec3(.95,.97,1.),1.),cel(fbm(vP.xz*13.+t*9.)+uSnow*.55-.25*r,.80)*step(.02,uSnow));
      float ink=max(line(1.-r,1.8), line((min(a,6.2832-a)-.1)*r,1.5)); c=mix(c,INK,ink*.85); gl_FragColor=vec4(c,1.); }`,

    flower: /* glsl */ `${V} varying vec3 vN; varying vec4 vPetal; varying float vWhite; void main(){ float u=vPetal.x,v=vPetal.y,k=vPetal.z;
      vec3 tip=mix(vec3(1.,.50,.70),vec3(1.,.97,.94),vWhite), root=mix(vec3(1.,.86,.90),vec3(1.,.95,.74),vWhite); vec3 c=mix(root,tip,smoothstep(.15,.95,v)); if(k>2.5) c=mix(vec3(1.,.66,.15),vec3(1.,.88,.35),v);
      c*=mix(.86,1.,cel(dot(normalize(vN),uLight),.5)); c=lit(c,.95); float ink=k>2.5?0.:max(line(1.-abs(u),1.2),line(1.-v,1.)); c=mix(c,mix(INK,tip*.55,.45),ink*.8); gl_FragColor=vec4(c,1.); }`,

    blade: /* glsl */ `${V} varying vec3 vBlade; void main(){ float u=vBlade.x,t=vBlade.y,n=vBlade.z; bool w=vP.y<-.01; vec3 g=w?mix(vec3(.16,.50,.36),vec3(.42,.74,.38),t):mix(vec3(.22,.46,.24),vec3(.62,.82,.36),t*.7+n*.3);
      if(!w){ g=mix(g,vec3(.85,.66,.32)*(.6+.5*t),uAutumn*.6); g=mix(g,vec3(.7,.68,.55)*(.6+.5*t),uWinter*.8); } g*=u>0.?1.:.85; float on=w?sunlight(vP,0.):1.; vec3 c=lit(g,.3+.7*on); 
      c=mix(c,INK,line(1.-abs(u),.6)*.35); gl_FragColor=vec4(w?wet(c,vP.y*.8):c,1.); }`,

    rock: /* glsl */ `${V} varying vec3 vN,vL; varying float vTone; void main(){ vec3 n=normalize(vN); float f=fbm3(vL*2.4); vec3 b=mix(vec3(.56,.58,.66),vec3(.74,.70,.68),vTone);
      float d=dot(n,normalize(uLight+vec3(-.35,.1,-.45)))+.22*(f-.5); vec3 c=b*mix(vec3(.60,.58,.74),vec3(.86,.85,.93),cel(d,.42)); c=mix(c,b*1.14,cel(d,.8));
      float m=n.y+.8*(f-.5)-.12*vTone; vec3 ms=mix(vec3(.38,.62,.30),vec3(.60,.80,.36),cel(d+.4*(fbm3(vL*8.)-.5),.78));  c=mix(c,c*.6,cel(m,.80)*(1.-cel(m,.84))*.6); c=mix(c,ms,cel(m,.84)*step(.0,vP.y)); float sn=n.y+.55*(f-.5)+uSnow*.75; c=mix(c,mix(vec3(.76,.82,.96),vec3(.97,.98,1.),cel(d,.5)),cel(sn,1.22)*step(.02,uSnow)*step(.0,vP.y));
      c=lit(c,cel(d,.42)); if(vP.y<.012) c*=mix(.7,1.,smoothstep(.0,.012,vP.y)); gl_FragColor=vec4(vP.y<0.?wet(c,vP.y):c,1.); }`,

    outline: /* glsl */ `${V} void main(){ gl_FragColor=vec4(vP.y<0.?wet(INK,vP.y*.6):mix(INK,uDeep,.12),1.); }`,

    creature: /* glsl */ `${V} varying vec3 vN,vL; uniform vec3 uSkin; uniform float uKind; void main(){ vec3 n=normalize(vN), c=uSkin; float d=dot(n,normalize(uLight+vec3(-.3,.2,-.3)));
      if(uKind>.5&&uKind<1.5){ vec2 q=vL.xz*vec2(2.6,2.3); vec4 h=voronoi(q+vec2(.5),-1.); c=mix(c,vec3(.68,.56,.28),smoothstep(.1,.3,h.y)); c=mix(c,vec3(.24,.2,.16),1.-smoothstep(.05,.1,h.y)); c=mix(c,vec3(.8,.66,.3),smoothstep(.86,.9,length(vL.xz))); }
      else if(uKind<2.5&&uKind>1.5){ c=mix(c,vec3(.98,.93,.62),1.-smoothstep(.05,.09,abs(vL.z))); c=mix(c,vec3(.5,.4,.16),smoothstep(.62,.66,noise(vL.xz*4.+2.))*step(.12,abs(vL.z))); }
      else if(uKind>2.5&&uKind<3.5) c=mix(c,vec3(.93,.83,.4),smoothstep(.62,.7,noise(vL.xz*vec2(2.,7.)+3.)));
      if(uKind<-.5) c=mix(c,vec3(.97,.98,1.),cel(n.y+.45*(fbm(vP.xz*11.)-.5)+uSnow*.6,1.22)*step(.02,uSnow));
      bool w=vP.y<-.005; float on=w?sunlight(vP,0.):1.; c*=mix(vec3(.72,.72,.88),vec3(1.),cel(d,.55)); c=lit(c,cel(d,.55)*on); if(uKind>3.5) c=mix(c,vec3(1.),step(.86,dot(n,normalize(vec3(-.4,.8,-.3))))); 
      if(w) c+=caustics(vP)*on*uLightCol*uPower*.3; gl_FragColor=vec4(w?wet(c,vP.y*.55):c,1.); }`,

    floater: /* glsl */ `${V} varying vec2 vQ; varying vec4 vFl; void main(){ float k=vFl.z,d=floaterShape(vQ,k); if(d<0.) discard; vec3 c=k<.5?mix(vec3(1.,.72,.82),vec3(1.,.90,.93),vFl.y*.6+.4*smoothstep(-1.,1.,vQ.y)):k<1.5?mix(vec3(.93,.32,.16),vec3(1.,.70,.2),vFl.y):k<2.5?vec3(1.):vec3(.80,.50,.24);
      if(k>.5&&k<1.5) c=mix(c,c*.72,line(abs(vQ.x),.7)*.7); c=lit(c,1.); if(k<1.5||k>2.5) c=mix(c,INK,line(d,.9)*.45); gl_FragColor=vec4(c,vFl.w); }`,
    firefly: /* glsl */ `varying vec2 vQ; varying float vG; void main(){ float d=length(vQ); gl_FragColor=vec4(vec3(.85,1.,.45)*(exp(-d*d*60.)*2.+exp(-d*4.5)*.55*(1.-smoothstep(.7,1.,d))),vG); }`,
    streak: /* glsl */ `varying float vA; void main(){ gl_FragColor=vec4(vec3(.8,.92,1.),vA*uRain*.4); }`,

    post: /* glsl */ `void main(){ vec3 c=texture2D(uScene,vUv).rgb; vec3 b=texture2D(uGlowA,vUv).rgb*.28+texture2D(uGlowB,vUv).rgb*.42; c+=b*(.55+.45*uNight); vec2 p=vUv*vec2(1.,1.778);
      // slanted shafts of light
      float x=p.x*.9-p.y*.55; float ray=smoothstep(.45,.85,noise(vec2(x*4.5+uTime*.03,uTime*.05)))*smoothstep(.2,1.5,p.y); c+=(uLightCol*1.1+.05)*ray*uPower*(.10+.16*uGolden)*(1.-uRain);
      c=mix(c,vec3(1.,.93,.9),uMorning*.30*smoothstep(.45,.75,fbm(p*vec2(1.6,2.6)+vec2(uTime*.03,0.))));
      c*=1.-.24*uNight*uSnow; float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.08-.3*uNight*uSnow); vec2 v=vUv-.5; c*=1.-dot(v,v)*mix(.35,.8,uNight); gl_FragColor=vec4(c,1.); }`,
  },
};
