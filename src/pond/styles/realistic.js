// Realistic: natural colours in linear light, clear green-brown water, wet stone, soft focused sun.
import { blend } from './palette.js';

const keys = {
  day: { ambient: [0.2, 0.25, 0.28], light: [1.5, 1.36, 1.12], shallow: [0.035, 0.07, 0.045], deep: [0.005, 0.03, 0.028], sky: [0.5, 0.68, 0.85] },
  golden: { ambient: [0.17, 0.15, 0.18], light: [1.7, 0.88, 0.38], shallow: [0.06, 0.045, 0.028], deep: [0.012, 0.024, 0.024], sky: [0.95, 0.55, 0.32] },
  night: { ambient: [0.035, 0.052, 0.09], light: [0.12, 0.17, 0.27], shallow: [0.01, 0.022, 0.034], deep: [0.0025, 0.009, 0.018], sky: [0.03, 0.05, 0.1] },
};

const V = 'varying vec3 vP;';

export default {
  id: 'realistic',
  label: 'Realistic',
  bloomCut: 0.95,
  shadowBlur: 1.5,
  koi: { white: [0.86, 0.82, 0.76], red: [0.78, 0.1, 0.022], black: [0.018, 0.018, 0.024], gold: [0.9, 0.52, 0.09], amber: [0.85, 0.33, 0.03], baby: [0.5, 0.33, 0.17] },
  netColor: 'vec3(.55,.55,.48)',
  lampLight: 'vec3(1.,.42,.10)*.085',
  ringLight: 'vec3(1.,.95,.8)*.35',
  skins: { stone: [0.27, 0.26, 0.24], plank: [0.23, 0.13, 0.065], red: [0.36, 0.045, 0.025], bamboo: [0.27, 0.27, 0.075], paper: [0.62, 0.52, 0.36], flame: [1.4, 0.7, 0.2], stream: [0.5, 0.58, 0.6], wood: [0.3, 0.17, 0.07], frog: [0.36, 0.25, 0.085], frogLeg: [0.3, 0.2, 0.07], turtle: [0.1, 0.12, 0.05], shell: [0.12, 0.085, 0.035], eye: [0.012, 0.01, 0.008] },
  palette: (light, season, rain) => blend(keys, light, season, rain),

  lib: /* glsl */ `
  vec3 wet(vec3 c, float y){ float d=clamp(-y,0.,1.); c*=exp(-d*vec3(1.7,.55,.75)); return mix(c, mix(uShallow,uDeep,smoothstep(0.,.55,d)), 1.-exp(-d*(1.9+2.4*uMurk))); }
  vec3 lit(vec3 c, vec3 n, float on){ float w=max(0.,(dot(n,uLight)+.25)/1.25); return c*(uAmbient*(.65+.35*n.y)+uLightCol*uPower*w*on); }
  float shine(vec3 n, float p){ return pow(max(0.,dot(n,normalize(uLight+vec3(0.,1.,0.)))),p); }
  vec3 bump(vec3 pos, vec3 n, float h, float k){ vec3 px=dFdx(pos), py=dFdy(pos); vec3 a=cross(py,n), b=cross(n,px); float d=dot(px,a); vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b); return normalize(abs(d)*n-k*g+1e-9*n); }
  `,

  frag: {
    caustic: /* glsl */ `void main(){ vec2 p=(vec2(vUv.x,1.-vUv.y)-.5)*uExt*2.; vec2 w=vec2(fbm(p*1.9+uTime*.10),fbm(p*1.9+9.-uTime*.09))*1.5;
      vec4 a=voronoi(p*3.4+w,uTime*.5), b=voronoi(p*4.3-w*1.1+7.,uTime*.62); float x=pow(1.-smoothstep(0.,.5,a.y),3.), y=pow(1.-smoothstep(0.,.5,b.y),3.);
      float l=x*.6+y*.6+x*y*1.6; gl_FragColor=vec4(l*(.35+.9*fbm(p*1.3+uTime*.05)),0.,0.,1.); }`,

    floorBake: /* glsl */ `
      void layer(inout vec3 c, inout float h, vec2 p, float sc, float cover, float lift){ vec2 q=p*sc+(fbm(p*sc*1.3)-.5)*.55; vec4 s=voronoi(q,-1.); float id=hash1(s.zw+sc); if(id>cover) return;
        float e=min(s.y*.9,.50+.12*hash1(s.zw+4.)-s.x); float r=smoothstep(.02,.30,e); float t=hash1(s.zw*1.7+sc+2.); vec3 k=mix(vec3(.26,.24,.21),vec3(.46,.41,.33),t); k=mix(k,vec3(.42,.27,.17),step(.8,hash1(s.zw+9.))); k=mix(k,vec3(.13,.14,.15),step(.72,hash1(s.zw+19.))); k=mix(k,vec3(.62,.6,.55),step(.9,hash1(s.zw+29.)));
        k*=.72+.56*fbm(q*5.+id*30.); float m=smoothstep(.05,.10,e); k*=.62+.45*r; c=mix(c*mix(1.,.55,smoothstep(-.10,.05,e)),k,m); h=mix(h,lift*(.4+.6*sqrt(r)),m); }
      void main(){ vec2 p=(vec2(vUv.x,1.-vUv.y)-.5)*uExt*2.; vec3 c=mix(vec3(.20,.17,.11),vec3(.30,.26,.18),fbm(p*3.)); float h=.1;
      layer(c,h,p,42.,1.,.25); layer(c,h,p+3.,20.,.62,.5); layer(c,h,p+7.,9.5,.3,.8); layer(c,h,p+11.,4.6,.14,1.);
      float silt=smoothstep(.5,.75,fbm(p*1.5+2.)); c=mix(c,vec3(.17,.17,.09),silt*.6); c=mix(c,vec3(.10,.15,.05),.6*smoothstep(.55,.8,fbm(p*5.+8.))); gl_FragColor=vec4(sqrt(c),h*(1.-.5*silt)); }`,

    floor: /* glsl */ `${V} varying float vF; uniform sampler2D uFloorTex;
      void main(){ vec2 q=mapUV(vP.xz); vec4 t=texture2D(uFloorTex,q); vec2 e=vec2(.0035,0.); float hx=texture2D(uFloorTex,q+e.xy/uExt*.5).a-t.a, hz=texture2D(uFloorTex,q-e.yx/uExt*.5).a-t.a;
      vec3 n=normalize(vec3(-hx*2.6,1.,-hz*2.6)); float s=sunlight(vP,1.); vec3 c=t.rgb*t.rgb*1.25; float k=caustics(vP);
      vec3 o=lit(c,n,s*(.55+1.5*k)); o*=mix(.72,1.,s); gl_FragColor=vec4(wet(o,vP.y),1.); }`,

    ground: /* glsl */ `${V} varying float vF; void main(){ if(vF<1.02) discard; vec2 p=vP.xz; float n=fbm(p*9.), m=fbm(p*70.), k=fbm(p*24.+5.);
      vec3 c=mix(vec3(.016,.030,.008),vec3(.055,.095,.020),n); c=mix(c,vec3(.10,.15,.035),smoothstep(.45,.8,m)*.6); c=mix(c,vec3(.09,.06,.035),smoothstep(.6,.75,k)*.7); c=mix(c,vec3(.2,.13,.04),uAutumn*.45*k); 
      vec3 b=bump(vP,vec3(0.,1.,0.),n*.03+m*.002+k*.010,1.); float sn=smoothstep(.0,.16,n*.6+k*.3+uSnow*.75-.80)*step(.02,uSnow); c=mix(c,vec3(.40,.44,.50)*(.8+.4*n),sn); float s=sunlight(vP,0.); gl_FragColor=vec4(lit(c,b,s)*mix(.5+.8*m,.93+.1*m,sn),1.); }`,

    water: /* glsl */ `${V} varying float vF; uniform sampler2D uUnder; uniform vec2 uRes; uniform vec4 uMoon; uniform float uMoonPhase;
      vec2 grad(vec2 p){ vec2 e=vec2(.011,0.); return vec2(texture2D(uWaveTex,mapUV(p+e.xy)).r-texture2D(uWaveTex,mapUV(p-e.xy)).r, texture2D(uWaveTex,mapUV(p+e.yx)).r-texture2D(uWaveTex,mapUV(p-e.yx)).r); }
      float swell(vec2 p){ return fbm(p*3.2+vec2(uTime*.16,uTime*.10))+.45*fbm(p*7.5-vec2(uTime*.2,-uTime*.13)); }
      void main(){ if(vF>1.12) discard; vec2 p=vP.xz; float ice=iceAt(p,vF); vec2 g=grad(p)*(1.-ice); float e=.012, w0=swell(p); vec2 m=vec2(swell(p+vec2(e,0.))-w0,swell(p+vec2(0.,e))-w0)/e; vec2 s=g*1.5+m*.017*(1.-.75*ice); 
        vec2 uv=gl_FragCoord.xy/uRes, o=vec2(s.x,-s.y)*.022; vec3 c=vec3(texture2D(uUnder,uv+o*.94).r,texture2D(uUnder,uv+o).g,texture2D(uUnder,uv+o*1.06).b), bare=c;
        // sky and overhanging branches, mirrored
        vec2 q=p+s*1.6; float edge=smoothstep(.35,1.05,length(q/vec2(1.35,2.45))+.5*(fbm(q*2.+3.)-.5)); float leaf=smoothstep(.42,.6,fbm(q*5.+vec2(sin(uTime*.2)*.1,0.))+.35*edge-.12); 
        vec3 sky=uSky*(.75+.7*fbm(q*.8+uTime*.01)); vec3 refl=mix(sky,sky*.10+vec3(.0,.006,.002)*uDay,leaf*edge); float F=.035+.4*smoothstep(.06,.7,length(s)); c=mix(c,refl,min(F,.4)); 
        vec3 n=normalize(vec3(-s.x*3.,1.,-s.y*3.)); vec3 hv=normalize(uLight+vec3(0.,1.,0.)); float sp=max(0.,dot(n,hv)); c+=uLightCol*uPower*(pow(sp,1400.)*2.6+pow(sp,120.)*.03)*smoothstep(.46,.80,fbm(p*1.7+uTime*.05))*(1.-.8*uRain)*mix(.04,1.,uDay); 
        // the moon
        vec2 z=(p+s*.22-uMoon.xy)/uMoon.z; float d=length(z), k=cos(6.2831*uMoonPhase), lim=k*sqrt(max(0.,1.-z.y*z.y)); float on=uMoonPhase<.5?smoothstep(lim-.06,lim+.06,z.x):smoothstep(lim-.06,lim+.06,-z.x);
        float disc=smoothstep(1.02,.95,d)*on; c=mix(c,vec3(.30,.29,.25)*(.42+.95*smoothstep(.25,.75,fbm(z*2.1+3.))),disc*uMoon.w*.94); c+=vec3(.05,.07,.11)*uMoon.w*(1.-disc)*(.34*exp(-d*1.1)+.06*exp(-d*.28));
        vec2 y=p-uMoon.xy; float path=smoothstep(.36,0.,abs(y.x))*smoothstep(1.7,.2,abs(y.y)); c+=vec3(.5,.56,.66)*path*uMoon.w*smoothstep(.035,.2,length(s))*.13;
        vec2 st=floor(p*11.), sq=fract(p*11.)-hash2(st)*.8-.1; c+=vec3(.35,.4,.5)*step(.86,hash1(st+5.))*smoothstep(.055,0.,length(sq+s*.6))*uNight*(1.-uRain)*hash1(st);
        if(ice>.001){ vec3 L=uAmbient+uLightCol*uPower*.62; vec2 k=cracks(p); float t=fbm(p*1.9+2.), q2=fbm(p*8.+t*3.), fine=noise(p*90.); vec4 bu=voronoi(p*15.,-1.); float bub=step(.72,hash1(bu.zw))*step(.52,fbm(p*2.2+13.));
          vec3 fr=mix(bare,vec3(.26,.37,.40)*L,.12+.30*smoothstep(.3,.75,t*.7+q2*.35)); fr=mix(fr,vec3(.55,.63,.66)*L,bub*smoothstep(.17,.13,bu.x)*.35*(.4+.6*smoothstep(.06,.13,bu.x)));
          fr=mix(fr,vec3(.68,.76,.79)*L,k.x*.65+k.y*.30); fr+=vec3(.05,.06,.065)*L*(fine-.5); fr+=uSky*.05*(.5+q2); fr+=uLightCol*uPower*.05*smoothstep(.45,.8,fbm(p*.9+uLight.xz));
          float d=drifts(p,vF), sh=drifts(p-normalize(uLight.xz+1e-4)*-.018,vF); fr*=1.-.35*max(0.,sh-d); fr=mix(fr,vec3(.47,.515,.58)*L*(.78+.34*q2+.07*fine),d); fr+=vec3(.05,.07,.11)*uMoon.w*.5*exp(-length((p-uMoon.xy)/uMoon.z)*.5);
          c=mix(c,fr,ice); c=mix(c,vec3(.6,.68,.7)*L,smoothstep(.05,.4,ice)*smoothstep(.95,.6,ice)*.45); }
        c=mix(c,c*vec3(.86,.9,.95),uRain*.5); c*=mix(1.,.62,smoothstep(.93,1.03,vF)); gl_FragColor=vec4(c,1.); }`,

    koiBody: /* glsl */ `${V} varying vec3 vN; varying vec2 vB; varying float vW; void main(){ float s=vB.x,v=vB.y; vec2 k=inks(s,v); vec3 n=normalize(vN);
      vec3 c=mix(uBaby,uBase,uPat); c*=.94+.12*fbm(vec2(s*30.,v*4.)+uLook); float sw=.0025; vec3 ra=mix(uInkA*1.25+vec3(.03,.02,.0),uInkA,smoothstep(0.,.03,k.x)); c=mix(c,ra,smoothstep(-sw,sw*2.,k.x)); c=mix(c,uInkB,smoothstep(-sw,sw*2.,k.y));
      float body=smoothstep(.2,.32,s)*smoothstep(1.,.86,s), grown=smoothstep(.3,.8,uGrown); vec2 sc=scales(s,v); float rim=sc.x*body*grown*smoothstep(1.02,.75,abs(v)); c*=1.-.20*rim; c*=1.+.14*(sc.y-.25)*body*grown;
      c*=1.-.10*smoothstep(.16,0.,abs(v+.02))*body; c*=1.-.35*grown*(1.-smoothstep(.0,.006,gill(s,v)))*step(abs(v),.95); c=mix(c,c*vec3(1.02,.80,.76),.35*smoothstep(.09,.0,s)*step(.4,uBase.b)*(1.-smoothstep(-.002,.002,k.x)));
      float on=sunlight(vP,0.); vec3 o=lit(c,n,on*(.68+1.15*caustics(vP))); o*=mix(.50,1.,smoothstep(.0,.62,n.y)); 
      float gold=step(uBase.b,.2)*step(.5,uBase.r); o+=(uLightCol*uPower*on*(shine(n,28.)*(.10+.35*gold)*(1.-.5*rim)+shine(n,160.)*.22)+uSky*.035*pow(n.y,3.)); 
      float e=eyeDist(s,v,vW); o=mix(o,vec3(.012)*(1.+uDay),1.-smoothstep(-.0015,.0015,e)); o+=uLightCol*uPower*.35*(1.-smoothstep(.0,.002,length(vec2(s-.074,(abs(v)-.83)*vW))-.0015));
      gl_FragColor=vec4(wet(o,vP.y*.75),1.); }`,

    koiFin: /* glsl */ `${V} varying vec4 vFin; void main(){ float f=vFin.x,g=vFin.y,k=vFin.w; vec3 b=mix(uBaby,uBase,uPat); if(b.r<.1) b=vec3(.35,.36,.4); vec3 c=mix(b,uInkA,(k>1.5&&k<2.5)?.22*uPat*(1.-f):.0);
      float n=k<.5?15.:k<1.5?9.:k<2.5?13.:22.; float ray=abs(fract(g*n+.15*sin(f*5.))-.5)*2.; float rib=smoothstep(.55,1.,ray); float a=mix(.78,.20,smoothstep(0.,1.,f))*mix(.62,1.15,rib); a*=smoothstep(1.,.93,f+.06*rib); if(k<2.5) a*=smoothstep(1.,.96,g); if(k>2.5&&k<3.5){ a=.72*smoothstep(1.,.8,f); c*=.88; } if(k>3.5){ a=.7; c*=.6; }
      c*=mix(.8,1.12,rib); float on=sunlight(vP,0.); vec3 o=c*(uAmbient+uLightCol*uPower*.72*on*(.72+1.0*caustics(vP))); gl_FragColor=vec4(wet(o,vP.y*.75),clamp(a,0.,1.)); }`,

    pad: /* glsl */ `${V} varying vec4 vPad; varying float vR; void main(){ float r=vPad.x,a=vPad.y,t=vPad.z; bool small=vPad.w>.5; float f=fbm(vP.xz*22.+t*30.), f2=fbm(vP.xz*75.);
      vec3 g=mix(vec3(.028,.085,.020),vec3(.085,.165,.032),t*.7+.4*(f-.3)); g=mix(g,vec3(.32,.20,.035),clamp(uAutumn*(.25+.6*t)+.0,0.,1.)*smoothstep(.2,.8,f+.4*r)); g=mix(g,vec3(.12,.095,.04),uWinter*.6);
      if(small){ g=vec3(.075,.15,.026)*(.7+.6*t); gl_FragColor=vec4(lit(g*(1.-.35*r*r),vec3(0.,1.,0.),1.),1.); return; }
      float v=smoothstep(.05,.0,veins(r,a)); vec3 c=mix(g,g*1.5+vec3(.02,.03,.01),v*.55*(1.-.5*r)); c=mix(c,vec3(.22,.10,.05),smoothstep(.9,1.,r)*.55); c*=.82+.35*f2; c=mix(c,vec3(.10,.07,.03),smoothstep(.70,.78,fbm(vP.xz*31.+9.))*.65); c*=mix(.75,1.,smoothstep(0.,.12,r));
      vec3 n=bump(vP,vec3(0.,1.,0.),-v*.004+f*.010,1.); float fs=1.-.85*texture2D(uShadowTex,lightUV(vP)).b; vec3 o=lit(c,n,fs)*mix(.6,1.,fs); o+=uLightCol*uPower*shine(n,38.)*.07*fs+uSky*.03;
      float sn=smoothstep(.0,.12,fbm(vP.xz*13.+t*9.)+uSnow*.55-.25*r-.80)*step(.02,uSnow); o=mix(o,lit(vec3(.46,.50,.56),vec3(0.,1.,0.),fs),sn);
      // beads of water
      vec4 d=voronoi(vP.xz*34.,-1.); float b=step(hash1(d.zw),.09+.35*uRain)*(1.-smoothstep(.13,.17,d.x)); o=mix(o,o*1.15+uSky*.05,b); o+=uLightCol*uPower*b*(1.-smoothstep(.0,.05,abs(d.x-.06)))*.22; gl_FragColor=vec4(o,1.); }`,

    flower: /* glsl */ `${V} varying vec3 vN; varying vec4 vPetal; varying float vWhite; void main(){ float u=vPetal.x,v=vPetal.y,k=vPetal.z; vec3 c=mix(mix(vec3(.86,.62,.66),vec3(.80,.20,.36),smoothstep(.1,1.,v)),vec3(.88,.86,.78),vWhite); c*=.9+.1*sin(u*16.); if(k>2.5) c=mix(vec3(.8,.38,.03),vec3(.95,.66,.10),v);
      vec3 n=normalize(vN); if(n.y<0.) n=-n; vec3 o=c*(uAmbient*(.55+.45*v)+uLightCol*uPower*(.28+.5*max(0.,dot(n,uLight)))*mix(.55,1.,smoothstep(0.,.5,v))); gl_FragColor=vec4(o,1.); }`,

    blade: /* glsl */ `${V} varying vec3 vBlade; void main(){ float u=vBlade.x,t=vBlade.y,n=vBlade.z; bool w=vP.y<-.01; vec3 g=w?mix(vec3(.02,.06,.02),vec3(.10,.19,.04),t):mix(vec3(.018,.036,.010),vec3(.115,.185,.040),t*.75+n*.25);
      if(!w){ g=mix(g,vec3(.30,.19,.06)*(.3+.8*t),uAutumn*.6); g=mix(g,vec3(.26,.21,.12)*(.3+.8*t),uWinter*.8); } g*=1.-.25*(1.-abs(u)); vec3 nn=normalize(vec3(u*.5,1.,u*.3)); float on=w?sunlight(vP,0.)*(.6+1.2*caustics(vP)):1.; vec3 c=lit(g,nn,on); gl_FragColor=vec4(w?wet(c,vP.y*.9):c,1.); }`,

    rock: /* glsl */ `${V} varying vec3 vN,vL; varying float vTone; void main(){ vec3 q=vL*3.; float a=fbm3(q*1.2), b=fbm3(q*5.), d=fbm3(q*16.); vec3 n0=normalize(vN); vec3 n=bump(vP,n0,a*.03+b*.014+d*.004,1.);
      vec3 c=mix(vec3(.13,.125,.12),vec3(.30,.275,.24),vTone*.6+.5*a); c*=.6+.8*b; c=mix(c,vec3(.42,.42,.36),smoothstep(.62,.72,fbm3(q*2.3+8.))*.5); c*=.8+.45*d;
      float m=smoothstep(.70,.98,n0.y+1.1*(a-.5)+.55*(b-.5)+.12*(d-.5)-.12*vTone)*smoothstep(.0,.05,vP.y); vec3 ms=mix(vec3(.022,.048,.010),vec3(.105,.155,.030),d*.45+.75*b-.1);  c=mix(c,ms,m); n=normalize(mix(n,bump(vP,n0,b*.03+d*.004,1.),m)); float sn=smoothstep(.0,.14,n0.y+.6*(a-.5)+.2*(b-.5)+uSnow*.75-1.30)*step(.02,uSnow)*smoothstep(.0,.03,vP.y); c=mix(c,vec3(.44,.48,.54)*mix(.55,1.05,smoothstep(.2,.95,n0.y+.25*(a-.5))),sn); n=normalize(mix(n,n0,sn*.8));
      float w=1.-smoothstep(.006,.04,vP.y+.015*(b-.5)); c*=mix(1.,.42,w); w=max(w,uRain*.7); vec3 o=lit(c,n,1.)*mix(.55,1.,smoothstep(-.05,.10,vP.y)); o+=(uLightCol*uPower*shine(n,60.)*.25+uSky*.03)*w*(1.-m)*(1.-sn); gl_FragColor=vec4(vP.y<0.?wet(o,vP.y):o,1.); }`,

    creature: /* glsl */ `${V} varying vec3 vN,vL; uniform vec3 uSkin; uniform float uKind; void main(){ vec3 n0=normalize(vN), c=uSkin; float f=fbm(vL.xz*5.+uKind), g=fbm(vL.xz*19.); float h=g*.003;
      if(uKind>.5&&uKind<1.5){ vec4 e=voronoi(vL.xz*vec2(2.6,2.3)+.5,-1.); float r=smoothstep(.02,.16,e.y); c=mix(vec3(.03,.022,.012),mix(uSkin,vec3(.24,.15,.05),f*smoothstep(.1,.5,e.y)),r); c*=.75+.5*g; h=r*.006+g*.001; c=mix(c,vec3(.26,.19,.07),.5*smoothstep(.86,.93,length(vL.xz))); }
      else if(uKind<2.5) { c=mix(c,uSkin*.35,smoothstep(.60,.68,f)*step(1.5,uKind)); c=mix(c,uSkin*.45,smoothstep(.62,.7,f)*step(uKind,.5)); if(uKind>1.5) c=mix(c,vec3(.50,.44,.20),.7*(1.-smoothstep(.03,.10,abs(vL.z)))); c*=.75+.5*g; }
      else if(uKind<3.5) c=mix(c,vec3(.42,.34,.09),smoothstep(.58,.66,noise(vL.xz*vec2(2.,8.)+3.))*.8);
      if(uKind<-.5) c=mix(c,vec3(.42,.46,.52),smoothstep(.0,.16,n0.y+.5*(fbm(vP.xz*11.)-.5)+uSnow*.6-1.22)*step(.02,uSnow));
      vec3 n=bump(vP,n0,h,1.); bool w=vP.y<-.005; float on=w?sunlight(vP,0.)*(.65+1.1*caustics(vP)):1.; vec3 o=lit(c,n,on)*mix(.45,1.,smoothstep(-.1,.6,n0.y)); o+=uLightCol*uPower*shine(n,uKind>3.5?200.:46.)*(uKind>3.5?1.2:.12)+uSky*.02; gl_FragColor=vec4(w?wet(o,vP.y*.8):o,1.); }`,

    floater: /* glsl */ `${V} varying vec2 vQ; varying vec4 vFl; void main(){ float k=vFl.z,d=floaterShape(vQ,k); if(d<0.) discard; vec3 c=k<.5?mix(vec3(.82,.46,.54),vec3(.88,.74,.76),vFl.y*.6+.4*smoothstep(-1.,1.,vQ.y)):k<1.5?mix(vec3(.42,.05,.015),vec3(.62,.27,.03),vFl.y)*(.7+.6*noise(vQ*6.)):k<2.5?vec3(.85):vec3(.30,.13,.04);
      if(k>.5&&k<1.5) c*=1.-.35*smoothstep(.05,.0,abs(vQ.x));
      gl_FragColor=vec4(lit(c,normalize(vec3(vQ.x*.35,1.,vQ.y*.35)),1.),vFl.w*smoothstep(0.,.05,d)); }`,
    firefly: /* glsl */ `varying vec2 vQ; varying float vG; void main(){ float d=length(vQ); gl_FragColor=vec4(vec3(.75,.9,.22)*(exp(-d*d*110.)*2.2+exp(-d*5.5)*.10*(1.-smoothstep(.7,1.,d))),vG); }`,
    streak: /* glsl */ `varying float vA; void main(){ gl_FragColor=vec4(uSky*.6+.04,vA*uRain*.4); }`,

    post: /* glsl */ `vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec3 c=texture2D(uScene,vUv).rgb; c+=texture2D(uGlowA,vUv).rgb*.10+texture2D(uGlowB,vUv).rgb*.16; vec2 p=vUv*vec2(1.,1.778); c=mix(c,(uSky*.45+uLightCol*.12),uMorning*.28*smoothstep(.35,.8,fbm(p*vec2(1.8,2.8)+vec2(uTime*.025,uTime*.01))));
      c*=mix(1.12,3.4,uNight); vec2 v=vUv-.5; c*=1.-dot(v,v)*.85; c=pow(film(c),vec3(1./2.2)); float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.06); c+=(hash1(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.018; gl_FragColor=vec4(c,1.); }`,
  },
};
