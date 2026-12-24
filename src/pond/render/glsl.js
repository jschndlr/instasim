// Shared shader code. Vertex shaders place things from the pond's facts; the feature functions
// (koi pattern, scales, leaf veins, pebbles) describe shapes. How they are painted is up to each style.

export const COMMON = /* glsl */ `
#define PI 3.14159265
uniform float uTime, uDay, uNight, uGolden, uPower, uRain, uAutumn, uWinter, uSummer, uMorning, uIce, uSnow, uMurk;
uniform vec3 uLight, uLightCol, uAmbient, uShallow, uDeep, uSky;
uniform vec2 uExt;
float hash1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash2(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s/.9375; }
// Where a point lands on the pond maps (shadows, caustics, waves), following the light down.
vec2 mapUV(vec2 xz){ return vec2(xz.x, -xz.y)/uExt*.5+.5; }
vec2 lightUV(vec3 p){ return mapUV(p.xz - uLight.xz/uLight.y*p.y); }
`;

export const FRAG_COMMON = COMMON + /* glsl */ `
uniform sampler2D uShadowTex, uCausticTex, uWaveTex;
// x: distance to nearest point, y: distance to the cell edge, zw: cell id
vec4 voronoi(vec2 p, float t){
  vec2 n=floor(p), f=fract(p), id=vec2(0); float a=8., b=8.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g=vec2(i,j), o=hash2(n+g); o = t<0. ? .15+.7*o : .5+.42*sin(t+6.2831*o);
    float d=length(g+o-f); if(d<a){ b=a; a=d; id=n+g; } else if(d<b) b=d;
  }
  return vec4(a, b-a, id);
}
// 1 = lit, 0 = in shadow. koi is 0 for things that koi shadows never fall on.
float sunlight(vec3 p, float koi){ vec2 s=texture2D(uShadowTex, lightUV(p)).rg; return 1.-min(1., max(s.r*koi, s.g)); }
// Ice grows in from the shore. 0 = open water, 1 = frozen.
float iceAt(vec2 p, float f){ return smoothstep(0.,.04,uIce)*smoothstep(-.02,.03, f*.8+.42*(fbm(p*2.6+3.)-.5)+uIce*1.28-1.04); }
// Cracks: x = long ones, y = fine ones.
vec2 cracks(vec2 p){ vec2 w=(vec2(fbm(p*3.),fbm(p*3.+7.))-.5)*.7; float a=voronoi(p*1.05+w,-1.).y, b=voronoi(p*3.1-w*1.4+4.,-1.).y;
  return vec2(1.-smoothstep(.004,.022,a), (1.-smoothstep(.004,.03,b))*smoothstep(.5,.62,fbm(p*1.4+9.))); }
// Drifts of snow lying on the ice.
float drifts(vec2 p, float f){ return smoothstep(.0,.10, fbm(p*vec2(1.5,2.1)+5.)*.75+.22*fbm(p*9.)+f*.30-1.02+uSnow*.32); }
float caustics(vec3 p){ return texture2D(uCausticTex, lightUV(p)).r; }
float hash31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float noise3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.);
  return mix(mix(mix(hash31(i),hash31(i+e.yxx),f.x),mix(hash31(i+e.xyx),hash31(i+e.yyx),f.x),f.y),
             mix(mix(hash31(i+e.xxy),hash31(i+e.yxy),f.x),mix(hash31(i+e.xyy),hash31(i+1.),f.x),f.y),f.z); }
float fbm3(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise3(p); p=p.zxy*2.03+1.7; a*=.5; } return s/.9375; }
float line(float d, float px){ return 1.-smoothstep(px-.7, px+.7, d/max(fwidth(d),1e-6)); }
`;

const PROJECT = /* glsl */ `
#ifdef SHADOW
  { vec2 q = wp.xz - uLight.xz/uLight.y*wp.y; gl_Position = vec4(q.x/uExt.x, -q.y/uExt.y, 0., 1.); }
#else
  gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
#endif
`;

// Position on the bent koi. S is distance along the body in body lengths.
const SPINE = /* glsl */ `
uniform vec4 uSpine[24]; uniform float uLen, uY, uGrown, uFin;
vec3 spine(float S){ float f=clamp(S/1.4*23.,0.,22.999); int i=int(f); return mix(uSpine[i].xyz, uSpine[i+1].xyz, fract(f)); }
`;

export const VERT = {
  surface: /* glsl */ `attribute float aF; varying vec3 vP; varying float vF;
    void main(){ vec3 wp=position; vP=wp; vF=aF; ${PROJECT} }`,

  koiBody: SPINE + /* glsl */ `attribute vec4 aBody; // s, angle, half width, width slope
    attribute float aHigh; varying vec3 vP, vN; varying vec2 vB; varying float vW;
    void main(){ float s=aBody.x, a=aBody.y; vec3 c=spine(s); vec2 fw=vec2(cos(c.z),sin(c.z)), sd=vec2(-fw.y,fw.x);
      float w=aBody.z*mix(.82,1.06,uGrown)*mix(1.18,1.,smoothstep(.12,.3,s+uGrown*.3)), h=aHigh*mix(.9,1.,uGrown);
      vec3 wp=vec3(c.x,uY,c.y); wp.xz+=sd*cos(a)*w*uLen; wp.y+=sin(a)*h*uLen;
      vec3 n=normalize(vec3(sd.x*cos(a)/max(w,.004),sin(a)/max(h,.004),sd.y*cos(a)/max(w,.004)));
      n.xz+=fw*aBody.w; vN=normalize(n); vP=wp; vB=vec2(s,cos(a)); vW=w; ${PROJECT} }`,

  koiFin: SPINE + /* glsl */ `attribute vec4 aFin; // out 0..1, spread 0..1, side, kind
    varying vec3 vP; varying vec4 vFin;
    void main(){ float f=aFin.x, g=aFin.y, sd=aFin.z, k=aFin.w; vec3 wp; vec2 fw, si; vec3 c; float grow=mix(.72,1.,uGrown), y=0.;
      if(k<1.5){ bool pec=k<.5; float s=pec?.245:.53, w=pec?.083:.082; c=spine(s); fw=vec2(cos(c.z),sin(c.z)); si=vec2(-fw.y,fw.x)*sd;
        float open=pec?uFin:.35+.4*uFin, flap=sin(uTime*1.7+sd*.6+s*9.)*.13*uFin;
        float ang=pec?mix(mix(2.55,1.15,open),2.85,g)+flap:mix(2.0-.3*open,2.85,g)+flap*.5;
        float l=(pec?.2:.105)*grow*mix(1.,.5,g*g)*(1.-.1*(1.-smoothstep(0.,.25,g)));
        ang+=f*f*.28; vec2 d=fw*cos(ang)+si*sin(ang);
        wp=vec3(c.x,0.,c.y); wp.xz+=(si*w*.86+d*f*l)*uLen; y=-.025+.02*sin(f*3.+uTime*1.7+sd)-f*.02; }
      else if(k<2.5){ float l=mix(.19,.33,pow(g,1.5))*grow; c=spine(.965+f*l); fw=vec2(cos(c.z),sin(c.z)); si=vec2(-fw.y,fw.x)*sd;
        wp=vec3(c.x,0.,c.y); wp.xz+=si*(.012+pow(f,.8)*g*.15*grow*(1.-.2*f))*uLen; y=.012*sin(f*4.-uTime*2.+g*2.); }
      else if(k<3.5){ float s=mix(.36,.72,g)+f*.05; c=spine(s); fw=vec2(cos(c.z),sin(c.z)); si=vec2(-fw.y,fw.x);
        wp=vec3(c.x,0.,c.y); wp.xz+=si*f*(.028+.012*sin(uTime*1.1+g*4.))*mix(1.,.45,g)*grow*uLen; y=mix(.118,.085,smoothstep(0.,1.,g))+f*.02; }
      else { c=spine(.03); fw=vec2(cos(c.z),sin(c.z)); si=vec2(-fw.y,fw.x)*sd; vec2 d=normalize(fw*.35+si);
        wp=vec3(c.x,0.,c.y); wp.xz+=(si*.034+d*f*.04+vec2(-d.y,d.x)*(g-.5)*.007*(1.-f))*uLen; y=-.01; }
      wp.y=uY+y*uLen; vP=wp; vFin=aFin; ${PROJECT} }`,

  pad: /* glsl */ `attribute vec4 iPos, iRot; uniform sampler2D uWaveTex; varying vec3 vP; varying vec4 vPad; varying float vR;
    void main(){ float r=position.x, a=position.y; float R=iPos.w*(1.+.025*sin(a*3.+iRot.y*20.)+.018*sin(a*7.+iRot.y*50.));
      vec2 xz=vec2(cos(a+iRot.x),sin(a+iRot.x))*r*R; vec3 wp=iPos.xyz; wp.xz+=xz;
      #ifndef SHADOW
      wp.y+=.004+r*r*R*(.03+.05*sin(a*2.+iRot.y*30.)*r)+clamp(texture2D(uWaveTex,mapUV(wp.xz)).r,-1.,1.)*.012;
      #endif
      vP=wp; vPad=vec4(r,a,iRot.y,iRot.z); vR=iPos.w; ${PROJECT} }`,

  flower: /* glsl */ `attribute vec4 iPos, iRot; attribute vec4 aPetal; // across, along, ring, angle
    varying vec3 vP, vN; varying vec4 vPetal; varying float vWhite;
    void main(){ float u=aPetal.x, v=aPetal.y, k=aPetal.z, a=aPetal.w+iRot.x, open=iRot.w;
      float tilt=mix(1.38, k<.5?.16:k<1.5?.5:k<2.5?.85:1.1, open), l=(k<.5?1.:k<1.5?.88:k<2.5?.66:.27);
      float wid=k<2.5?.27*l*pow(sin(PI*pow(clamp(v*.94+.03,0.,1.),.8)),.75):.035;
      tilt+=v*v*.35*(1.-open*.3); vec2 d=vec2(cos(a),sin(a)), s=vec2(-d.y,d.x);
      vec3 wp=iPos.xyz; wp.xz+=(d*(.05+cos(tilt)*v*l)+s*u*wid)*iPos.w; wp.y+=(sin(tilt)*v*l+u*u*wid*.55+.04+k*.03)*iPos.w;
      vN=normalize(vec3(-d.x*sin(tilt)-s.x*u*.7, cos(tilt)+.15, -d.y*sin(tilt)-s.y*u*.7));
      vP=wp; vPetal=aPetal; vWhite=iRot.z; ${PROJECT} }`,

  blade: /* glsl */ `attribute vec4 iPos, iRot; // rot: angle, width, tone, 1 under water
    varying vec3 vP; varying vec3 vBlade;
    void main(){ float u=position.x, t=position.y; vec2 d=vec2(cos(iRot.x),sin(iRot.x)); float h=iPos.w, wet=iRot.w;
      float sway=wet>.5 ? sin(uTime*.8+iPos.x*3.+iPos.z*2.-t*2.6)*.3 : sin(uTime*1.1+iPos.x*2.+iPos.z*1.5)*.05;
      vec3 wp=iPos.xyz; vec2 off=d*h*(wet>.5?.35:.75)*t*t+vec2(.8,.45)*sway*h*t*t; wp.xz+=off;
      wp.y+=h*(wet>.5?.8:1.)*(t-.35*t*t);
      wp.xz+=vec2(-d.y,d.x)*u*iRot.y*(1.-pow(t,2.2))*(.7+.6*t);
      if(wet>.5) wp.y=min(wp.y,-.02); vP=wp; vBlade=vec3(u,t,iRot.z); ${PROJECT} }`,

  rock: /* glsl */ `attribute vec4 iPos, iRot; // rot: angle, squash, stretch, tone
    uniform float uOutline; varying vec3 vP, vN, vL; varying float vTone;
    void main(){ vec3 sc=vec3(iRot.z,iRot.y,1.)*iPos.w; float c=cos(iRot.x), s=sin(iRot.x); mat3 r=mat3(c,0,s,0,1,0,-s,0,c);
      vN=normalize(r*(normal/sc)); vec3 wp=iPos.xyz+r*(position*sc); vL=position+iRot.w*7.; vTone=iRot.w;
      #ifdef OUTLINE
      wp+=vN*uOutline;
      #endif
      vP=wp; ${PROJECT} }`,

  creature: /* glsl */ `uniform float uOutline; varying vec3 vP, vN, vL;
    void main(){ vec3 wp=(modelMatrix*vec4(position,1.)).xyz; mat3 m=mat3(modelMatrix);
      vN=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
      #ifdef OUTLINE
      wp+=vN*uOutline*.5;
      #endif
      vP=wp; vL=position; ${PROJECT} }`,

  // A flat glow or ring: x, z in its own units.
  halo: /* glsl */ `varying vec3 vP, vL; void main(){ vec3 wp=(modelMatrix*vec4(position,1.)).xyz; vP=wp; vL=position; ${PROJECT} }`,

  floater: /* glsl */ `attribute vec4 iPos, iRot; // rot: angle, tone, kind (0 petal, 1 or 1.05 leaf, 2 snow, 3 food), age fade
    varying vec3 vP; varying vec2 vQ; varying vec4 vFl;
    void main(){ vec2 q=position.xy; float c=cos(iRot.x), s=sin(iRot.x), k=iRot.z; float R=iPos.w*(k<.5?.02:k<1.5?.05:k<2.5?.012:.011);
      float up=smoothstep(0.,.1,iPos.y); vec2 e=vec2(q.x*mix(1.,abs(cos(iRot.x*2.3+uTime)),up*.8),q.y);
      vec3 wp=iPos.xyz; wp.xz+=mat2(c,s,-s,c)*e*R; wp.y+=.022; vP=wp; vQ=q; vFl=iRot; ${PROJECT} }`,

  firefly: /* glsl */ `attribute vec4 iPos; varying vec2 vQ; varying float vG;
    void main(){ vec3 wp=iPos.xyz; wp.xz+=position.xy*.13; vQ=position.xy; vG=iPos.w; ${PROJECT} }`,

  streak: /* glsl */ `attribute vec4 iPos; varying float vA;
    void main(){ float t=uTime*1.5+iPos.y*9., n=floor(t), f=fract(t); vec2 h=hash2(vec2(n*.37+iPos.x*91.,iPos.z*57.));
      vec3 wp=vec3((h.x-.5)*2.9,(1.-f)*4.5+position.y*.3,(h.y-.5)*5.); wp.x+=position.x*.0022; wp.x+=wp.y*.03; vA=(1.-position.y)*smoothstep(0.,.1,f); ${PROJECT} }`,
};

// Pattern on a koi: x > 0 inside the first ink, y > 0 inside the second.
export const KOI = /* glsl */ `
uniform vec4 uPatch[14]; uniform int uPatches; uniform float uPat, uLook, uGrown, uLen;
uniform vec3 uBase, uInkA, uInkB, uBaby;
vec2 inks(float s, float v){
  float n=fbm(vec2(s*13.,v*1.6)+uLook)-.5; vec2 d=vec2(-1.);
  for(int i=0;i<14;i++){ if(i>=uPatches) break; vec4 k=uPatch[i]; float r=k.z*uPat;
    float e=r-length(vec2(s-k.x,(v-k.y)*.1))+n*1.1*r-.003; if(k.w<.5) d.x=max(d.x,e); else d.y=max(d.y,e); }
  return d;
}
// Rows of overlapping scales: x = distance to the scale's rim (0 at the rim), y = position inside it
vec2 scales(float s, float v){ vec2 p=vec2(s*44., asin(clamp(v,-1.,1.))*5.2); 
  float best=0., inside=0.; for(int k=0;k<2;k++){ vec2 q=p+vec2(float(k)*.5,float(k)*.5); vec2 f=vec2(fract(q.x),fract(q.y)-.5);
    float r=length(vec2(f.x,f.y*1.25)); float m=1.-smoothstep(.0,.16,abs(r-.62)); m*=step(abs(f.y),.5); best=max(best,m*.8); inside+=f.x*.5; }
  return vec2(best, inside); }
float eyeDist(float s, float v, float w){ vec2 c=vec2(.078,.86); return length(vec2(s-c.x,(abs(v)-c.y)*w))-mix(.0165,.0105,uGrown); }
float gill(float s, float v){ return abs(s-(.215-.05*v*v)); }
`;

export const PAD = /* glsl */ `
// Distance to the nearest vein of a lily pad, in units of the pad's radius.
float veins(float r, float a){ float n=11.; float k=a/6.2831*n; float d=abs(fract(k)-.5)*6.2831/n*r;
  float fork=smoothstep(.45,.95,r)*.25; float d2=min(abs(fract(k)-.5-fork),abs(fract(k)-.5+fork))*6.2831/n*r; return r>.45?d2:d; }
`;

export const FLOATER = /* glsl */ `
float floaterShape(vec2 q, float k){
  if(k<.5){ float w=.62*sqrt(max(0.,1.-q.y*q.y))*(1.-.28*q.y); float notch=smoothstep(.0,.3,.92-q.y-.35*(1.-smoothstep(0.,.25,abs(q.x)))); return min(w-abs(q.x),notch-.3); }
  if(k<1.5){ if(fract(k*10.)>.4){ vec2 h=q; h.x+=.12*q.y*q.y; return .42*sqrt(max(0.,1.-h.y*h.y))*(1.-.3*h.y)-abs(h.x); } float a=atan(q.x,q.y), r=length(q); float l=.42+.5*pow(abs(cos(a*2.5)),1.6)*(1.-.35*abs(a)/PI); return l-r; }
  return 1.-length(q); }
`;
