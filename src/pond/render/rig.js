// The shared stage for 3D styles. It turns the pond's facts into meshes, and runs the passes:
//   waves -> caustics -> shadows -> everything under water -> water surface and what is above -> finish.
// A look (src/pond/styles/*.js) supplies the paint: fragment shaders and colours.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { COMMON, FRAG_COMMON, VERT, KOI, PAD, FLOATER } from './glsl.js';
import * as geo from './geometry.js';
import { creatures } from './creatures.js';
import { createRng } from '../../engine/rng.js';
import { VIEW_H } from '../sim/shape.js';
import { spinePoints, koiLength, patternAmount, grownness, VARIETIES, SPINE } from '../sim/koi.js';
import { NET_R } from '../sim/hand.js';
import { MAX_ROCKS, thing, reach } from '../sim/decor.js';
import { padPosition, MAX_PADS } from '../sim/plants.js';

THREE.ColorManagement.enabled = false; // the looks do their own colour maths

const EXT = new THREE.Vector2(1.5, 2.67);
const V = (a) => new THREE.Vector3(...a);
const DROPS = 16;

const WAVES = /* glsl */ `varying vec2 vUv; uniform sampler2D uPrev; uniform vec2 uPx; uniform vec4 uDrops[${DROPS}]; uniform vec2 uSize;
void main(){ vec2 c=texture2D(uPrev,vUv).rg;
  float n=texture2D(uPrev,vUv+vec2(uPx.x,0.)).r+texture2D(uPrev,vUv-vec2(uPx.x,0.)).r+texture2D(uPrev,vUv+vec2(0.,uPx.y)).r+texture2D(uPrev,vUv-vec2(0.,uPx.y)).r;
  float h=(2.*c.r-c.g+(n-4.*c.r)*.11)*.9925;
  for(int i=0;i<${DROPS};i++){ vec4 d=uDrops[i]; if(d.w==0.) continue; float r=length((vUv-d.xy)*uSize)/d.z; h+=d.w*(1.-r*r)*exp(-r*r); }
  gl_FragColor=vec4(clamp(h,-3.,3.),c.r,0.,1.); }`;

const BLUR = /* glsl */ `varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir;
void main(){ vec4 s=texture2D(uTex,vUv)*.1964; s+=(texture2D(uTex,vUv+uDir*1.41)+texture2D(uTex,vUv-uDir*1.41))*.2969;
  s+=(texture2D(uTex,vUv+uDir*3.29)+texture2D(uTex,vUv-uDir*3.29))*.0945; s+=(texture2D(uTex,vUv+uDir*5.18)+texture2D(uTex,vUv-uDir*5.18))*.0104; gl_FragColor=s; }`;
const BRIGHT = /* glsl */ `varying vec2 vUv; uniform sampler2D uTex; uniform float uCut; void main(){ vec3 c=texture2D(uTex,vUv).rgb; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(min(c*smoothstep(uCut,uCut*1.6,l),vec3(6.)),1.); }`;
const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export function createRig(renderer, look) {
  let rng = createRng(`paint-${look.id}`); // rain drops only, so a clip renders the same twice
  const trash = [];
  const keep = (o) => (trash.push(o), o);

  // ---------- render targets ----------
  const target = (w, h, o = {}) => keep(new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o }));
  let waveA = target(288, 512);
  let waveB = target(288, 512);
  const caustic = target(512, 912);
  let shadowA = target(400, 712);
  let shadowB = target(400, 712);
  const floorMap = target(1536, 2732, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const under = target(4, 4, { depthBuffer: true, samples: 4 });
  const main = target(4, 4, { depthBuffer: true, samples: 4 });
  const glow = [target(4, 4), target(4, 4), target(4, 4), target(4, 4)];

  // ---------- materials ----------
  const u = {
    uTime: { value: 0 }, uDay: { value: 1 }, uNight: { value: 0 }, uGolden: { value: 0 }, uPower: { value: 1 }, uRain: { value: 0 }, uMorning: { value: 0 },
    uAutumn: { value: 0 }, uWinter: { value: 0 }, uSummer: { value: 0 }, uIce: { value: 0 }, uSnow: { value: 0 }, uMurk: { value: 0 },
    uLight: { value: V([0, 1, 0]) }, uLightCol: { value: V([1, 1, 1]) }, uAmbient: { value: V([1, 1, 1]) }, uShallow: { value: V([0, 1, 1]) }, uDeep: { value: V([0, 0, 1]) }, uSky: { value: V([1, 1, 1]) },
    uExt: { value: EXT }, uShadowTex: { value: null }, uCausticTex: { value: null }, uWaveTex: { value: null },
    uFloorTex: { value: floorMap.texture }, uUnder: { value: under.texture }, uRes: { value: new THREE.Vector2(1, 1) },
    uMoon: { value: new THREE.Vector4() }, uMoonPhase: { value: 0.5 }, uOutline: { value: look.outline ?? 0 },
  };
  const extra = { koiBody: KOI, koiFin: KOI, pad: PAD, floater: FLOATER };
  const material = (name, own = {}, o = {}) => keep(new THREE.ShaderMaterial({
    uniforms: { ...u, ...own }, vertexShader: COMMON + VERT[o.vert ?? name], fragmentShader: FRAG_COMMON + look.lib + (extra[name] ?? '') + look.frag[name],
    side: THREE.DoubleSide, ...o.three,
  }));
  const shadowMaterial = (vert, r, g, own = {}, b = 0) => keep(new THREE.ShaderMaterial({
    uniforms: { ...u, ...own, uMask: { value: new THREE.Vector3(r, g, b) } }, defines: { SHADOW: 1 },
    vertexShader: COMMON + VERT[vert], fragmentShader: 'uniform vec3 uMask; void main(){ gl_FragColor=vec4(uMask,1.); }',
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  }));
  const screen = (frag, own) => {
    const m = keep(new THREE.ShaderMaterial({ uniforms: { ...u, ...own }, vertexShader: QUAD_VERT, fragmentShader: frag, depthTest: false, depthWrite: false }));
    return { m, q: keep(new FullScreenQuad(m)) };
  };
  const clear = { transparent: true, depthWrite: false };

  // ---------- scenes ----------
  const below = new THREE.Scene();
  const above = new THREE.Scene();
  const shade = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 9 / 16, 6, 18);
  camera.position.set(0, VIEW_H / 2 / Math.tan((10 * Math.PI) / 180), 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  const put = (scene, g, m, order = 0) => {
    const mesh = new THREE.Mesh(keep(g), m);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };

  put(below, geo.sheet('floor'), material('floor', {}, { vert: 'surface' }));
  put(above, geo.sheet('water'), material('water', {}, { vert: 'surface' }), -1);
  put(above, geo.sheet('ground'), material('ground', {}, { vert: 'surface' }));

  const rockMat = material('rock');
  const rockEdge = look.outline ? material('outline', {}, { vert: 'rock', three: { side: THREE.BackSide, defines: { OUTLINE: 1 } } }) : null;
  const rockShadow = shadowMaterial('rock', 0, 1);
  const boulders = [];
  for (let k = 0; k < 5; k++) {
    const g = geo.instanced(geo.boulder(k), MAX_ROCKS);
    boulders.push(g);
    for (const s of [below, above]) {
      put(s, g, rockMat);
      if (rockEdge) put(s, g, rockEdge);
    }
    put(shade, g, rockShadow);
  }

  const bladeMat = material('blade');
  const grass = geo.instanced(geo.bladeStrip(), 400);
  const reeds = geo.instanced(geo.bladeStrip(), 700);
  put(below, grass, bladeMat);
  put(above, reeds, bladeMat);
  put(shade, reeds, shadowMaterial('blade', 0, 0.75));

  const pads = geo.instanced(geo.padDisc(), MAX_PADS + 300);
  put(above, pads, material('pad'));
  put(shade, pads, shadowMaterial('pad', 0, 1));
  const flowers = geo.instanced(geo.lotus(), MAX_PADS);
  put(above, flowers, material('flower'));
  put(shade, flowers, shadowMaterial('flower', 0, 1));

  const floaters = geo.instanced(geo.quad(), 420);
  put(above, floaters, material('floater', {}, { three: clear }), 5);
  const flies = geo.instanced(geo.quad(), 20);
  put(above, flies, material('firefly', {}, { three: { ...clear, blending: THREE.AdditiveBlending } }), 6);
  const streaks = geo.instanced(geo.streak(), 170);
  const seeds = createRng('streaks');
  streaks.fill(Array.from({ length: 170 }), () => [seeds.next(), seeds.next(), seeds.next(), 0]);
  const rainMesh = put(above, streaks, material('streak', {}, { three: { ...clear, blending: THREE.AdditiveBlending } }), 7);

  // ---------- koi ----------
  const bodyGeo = keep(geo.koiBody());
  const finGeo = keep(geo.koiFins());
  const koi = new Map();
  function koiMeshes(k) {
    const v = VARIETIES[k.variety];
    const c = (name) => ({ value: V(look.koi[name] ?? look.koi.white) });
    const own = {
      uSpine: { value: Array.from({ length: SPINE }, () => new THREE.Vector4()) },
      uLen: { value: 0.1 }, uY: { value: 0 }, uGrown: { value: 1 }, uFin: { value: 0.5 }, uPat: { value: 1 }, uLook: { value: k.look },
      uPatch: { value: Array.from({ length: 14 }, (_, i) => new THREE.Vector4(...(k.patches[i] ?? [0, 0, 0, 0]))) }, uPatches: { value: k.patches.length },
      uBase: c(v.base), uInkA: c(v.inks[0]), uInkB: c(v.inks[1] ?? v.inks[0]), uBaby: { value: V(look.koi.baby) },
    };
    const meshes = [
      put(below, bodyGeo, material('koiBody', own), 1), put(below, finGeo, material('koiFin', own, { three: clear }), 2),
      put(shade, bodyGeo, shadowMaterial('koiBody', 1, 0, own)), put(shade, finGeo, shadowMaterial('koiFin', 0.6, 0, own)),
    ];
    return { own, meshes };
  }

  // ---------- visitors (rare events with a body) ----------
  const skins = {};
  const skin = (id) => (skins[id] ??= material('creature', { uSkin: { value: V(look.skins[id]) }, uKind: { value: { shell: 1, frog: 2, turtle: 3, eye: 4, stone: -1, plank: -1, red: -1, bamboo: -1 }[id] ?? 0 } }));
  const wetShadow = shadowMaterial('creature', 1, 0);
  const dryShadow = shadowMaterial('creature', 0, 1, {}, 1); // blue: falls on lily pads too
  const creatureEdge = look.outline ? material('outline', {}, { vert: 'creature', three: { side: THREE.BackSide, defines: { OUTLINE: 1 } } }) : null;
  const netting = keep(new THREE.ShaderMaterial({
    uniforms: u, vertexShader: COMMON + VERT.creature, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    fragmentShader: `${FRAG_COMMON} varying vec3 vL; void main(){ vec2 q=vec2(vL.x+vL.z,vL.x-vL.z)*6.5; vec2 g=abs(fract(q)-.5)/fwidth(q); float l=1.-smoothstep(.5,1.4,min(g.x,g.y)); gl_FragColor=vec4(${look.netColor}*(uAmbient+uLightCol*uPower*.6),mix(.10,.72,l)); }`,
  }));
  const flatGlow = (frag) => keep(new THREE.ShaderMaterial({
    uniforms: u, vertexShader: COMMON + VERT.halo, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    fragmentShader: `${FRAG_COMMON} varying vec3 vP, vL; void main(){ ${frag} }`,
  }));
  const lampGlow = flatGlow(`float d=length(vL.xz); float f=.88+.12*noise(vec2(uTime*2.3,vP.x*9.)); gl_FragColor=vec4(${look.lampLight}*f*(exp(-d*d*1.1)*.55+exp(-d*d*7.)*.75)*(1.-smoothstep(1.5,2.2,d))*(uNight+.35*uGolden),1.);`);
  const ringGeo = keep(new THREE.RingGeometry(0.93, 1.07, 72).rotateX(-Math.PI / 2));
  const ring = put(above, ringGeo, flatGlow(`float a=atan(vL.z,vL.x)+uTime*.25; gl_FragColor=vec4(${look.ringLight}*smoothstep(-.2,.2,sin(a*18.)),1.);`), 9);
  ring.visible = false;
  const visitors = new Map();
  function visitor(kind) {
    const v = creatures[kind](skin, { netting, glow: lampGlow });
    if (creatureEdge) for (const m of [...v.group.children]) {
      if (['eye', 'stream', 'flame'].includes(m.userData.skin) || !m.userData.skin) continue;
      const e = new THREE.Mesh(m.geometry, creatureEdge);
      e.frustumCulled = false;
      e.userData.edge = true;
      m.add(e);
    }
    return v;
  }

  // ---------- passes ----------
  const waves = screen(WAVES, { uPrev: { value: null }, uPx: { value: new THREE.Vector2(1 / 288, 1 / 512) }, uSize: { value: new THREE.Vector2(3, 5.34) }, uDrops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4()) } });
  const causticPass = screen(`varying vec2 vUv;${FRAG_COMMON}${look.lib}${look.frag.caustic}`);
  const blur = screen(BLUR, { uTex: { value: null }, uDir: { value: new THREE.Vector2() } });
  const bright = screen(BRIGHT, { uTex: { value: main.texture }, uCut: { value: look.bloomCut } });
  const post = screen(`varying vec2 vUv; uniform sampler2D uScene, uGlowA, uGlowB;${FRAG_COMMON}${look.lib}${look.frag.post}`, { uScene: { value: main.texture }, uGlowA: { value: glow[1].texture }, uGlowB: { value: glow[3].texture } });
  const run = (pass, to) => {
    renderer.setRenderTarget(to);
    pass.q.render(renderer);
  };
  const blurInto = (from, tmp, to, spread) => {
    const { uTex, uDir } = blur.m.uniforms;
    uTex.value = from.texture;
    uDir.value.set(spread / tmp.width, 0);
    run(blur, tmp);
    uTex.value = tmp.texture;
    uDir.value.set(0, spread / tmp.height);
    run(blur, to);
  };

  let queue = [];
  let baked = false;
  let waveDebt = 0;
  const disturb = (x, z, power, radius = 0.03) => queue.push([x, z, power, radius]);

  function stepWaves(dt, fx) {
    waveDebt = Math.min(6, waveDebt + dt * 120);
    if (fx.rain > 0.02) for (let n = fx.rain * dt * 110 + rng.next(); n >= 1; n--) disturb(rng.range(-1.4, 1.4), rng.range(-2.5, 2.5), rng.range(0.12, 0.35), 0.016);
    while (waveDebt >= 1) {
      waveDebt--;
      const d = waves.m.uniforms.uDrops.value;
      for (let i = 0; i < DROPS; i++) {
        const q = queue.shift();
        if (q) d[i].set(q[0] / EXT.x / 2 + 0.5, 0.5 - q[1] / EXT.y / 2, q[3], q[2]);
        else d[i].set(0, 0, 1, 0);
      }
      waves.m.uniforms.uPrev.value = waveA.texture;
      run(waves, waveB);
      [waveA, waveB] = [waveB, waveA];
    }
    if (queue.length > 64) queue = queue.slice(-64);
    u.uWaveTex.value = waveA.texture;
  }

  function readFacts(state) {
    const { fx } = state;
    const { light, season, rain } = fx;
    const set = (k, v) => (u[k].value = v);
    set('uTime', fx.t);
    set('uDay', light.day);
    set('uNight', light.night);
    set('uGolden', light.golden);
    set('uMorning', light.golden * (light.morning ? 1 : 0));
    set('uPower', light.power);
    set('uRain', rain);
    set('uAutumn', season.autumn);
    set('uWinter', season.winter);
    set('uIce', fx.ice);
    set('uSnow', fx.snow);
    set('uSummer', season.summer);
    u.uLight.value.set(light.dir.x, light.dir.y, light.dir.z);
    const pal = look.palette(light, season, rain);
    set('uMurk', state.murk);
    for (const c of [pal.shallow, pal.deep]) {
      const l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
      [0.95, 1.12, 0.42].forEach((t, i) => (c[i] += (l * t - c[i]) * state.murk * 0.8));
    }
    u.uLightCol.value.set(...pal.light);
    u.uAmbient.value.set(...pal.ambient);
    u.uShallow.value.set(...pal.shallow);
    u.uDeep.value.set(...pal.deep);
    u.uSky.value.set(...pal.sky);
    // The moon's reflection slides across the pond through the night.
    const m = light.moon;
    u.uMoon.value.set(Math.cos(Math.PI * m.t) * 1.0, 0.35 - 0.95 * Math.sin(Math.PI * Math.min(1, m.t)), 0.17, light.night * Math.max(0, Math.min(1, m.elev * 4)) * (1 - 0.9 * rain));
    u.uMoonPhase.value = m.phase;

    // `look` is part of the key: another pond (a checkpoint, a reel) can have a different koi with the same id.
    const keyOf = (k) => `${k.id}:${k.look}`;
    const swimming = new Set(state.koi.map(keyOf));
    for (const k of state.koi) if (!koi.has(keyOf(k))) koi.set(keyOf(k), koiMeshes(k));
    for (const [key, v] of koi) if (!swimming.has(key)) {
      v.meshes.forEach((x) => {
        x.removeFromParent();
        x.material.dispose();
      });
      koi.delete(key);
    }
    for (const k of state.koi) {
      const { own } = koi.get(keyOf(k));
      const pts = spinePoints(k);
      pts.forEach((p, i) => own.uSpine.value[i].set(p.x, p.z, p.a, 0));
      own.uLen.value = koiLength(k);
      own.uY.value = k.y;
      own.uGrown.value = grownness(k);
      own.uFin.value = k.fin;
      own.uPat.value = patternAmount(k);
      const near = Math.max(0, 1 + k.y / 0.22);
      if (near > 0) disturb(pts[1].x, pts[1].z, 0.05 * near * Math.min(1, k.speed * 6) * (0.3 + koiLength(k)), 0.03 + koiLength(k) * 0.03);
    }

    const held = fx.hand?.grab;
    const up = (o) => (held && thing(state, held) === o ? 0.07 : 0); // lifted while it is dragged
    boulders.forEach((g, k) => g.fill(state.rocks.filter((r) => r.shape === k), (r) => [r.x, r.y + up(r), r.z, r.r], (r) => [r.rot, r.squash, r.stretch, r.tone]));
    const chosen = thing(state, fx.selected);
    ring.visible = !!chosen;
    if (chosen) {
      ring.position.set(chosen.x, 0.1, chosen.z);
      ring.scale.setScalar(reach(fx.selected.type, chosen) + 0.035);
    }

    const { pads: P, weed, grass: G, reeds: R } = state.plants;
    const floating = [...P.map((p) => ({ ...padPosition(p, fx.t), r: p.r * p.grown, tone: p.tone, kind: 0 })), ...weed.map((w) => ({ ...w, r: w.r * (1 - 0.6 * season.winter), kind: 1 }))];
    pads.fill(floating, (p) => [p.x, p.kind ? 0.004 : 0.007 + p.tone * 0.006, p.z, p.r], (p) => [p.rot, p.tone, p.kind, 0]);
    const bloom = Math.min(1, season.summer * 1.3 + season.spring * 0.8);
    const open = bloom * light.day * (1 - 0.5 * rain);
    flowers.fill(P.filter((p) => p.flower && p.grown > 0.5), (p) => {
      const at = padPosition(p, fx.t);
      const d = p.r * p.grown + p.flower.size * 0.35;
      return [at.x + Math.cos(p.flower.a) * d, 0.012, at.z + Math.sin(p.flower.a) * d, p.flower.size * Math.min(1, bloom * 2) * p.grown];
    }, (p) => [p.flower.a, p.tone, p.flower.color === 'white' ? 1 : 0, 0.12 + 0.88 * open]);
    grass.fill(G, (b) => [b.x, b.y, b.z, b.h * (1 - 0.45 * season.winter)], (b) => [b.a, b.w, b.tone, 1]);
    reeds.fill(R, (b) => [b.x, b.y, b.z, b.h * (1 - 0.35 * season.winter)], (b) => [b.a, b.w, b.tone, 0]);
    const kinds = { petal: 0, leaf: 1, snow: 2, food: 3 };
    const loose = 1 - fx.ice;
    const lying = state.litter.map((o) => ({ ...o, x: o.x + Math.sin(fx.t * 0.3 + o.tone * 20) * 0.012 * loose, z: o.z + Math.cos(fx.t * 0.26 + o.tone * 30) * 0.012 * loose, a: o.a + Math.sin(fx.t * 0.2 + o.tone * 9) * 0.1 * loose, y: 0, age: 1, life: 9 }));
    const h = fx.hand?.tool === 'net' ? fx.hand : null;
    const lift = h?.down ? 0.012 : 0.09;
    if (h) for (const o of h.caught) lying.push({ ...o, x: h.x + o.dx, y: lift, z: h.z + o.dz, age: 1, life: 9 });
    const bits = [...fx.food.map((f) => ({ ...f, kind: 'food', size: 1, age: 1, life: 1 + f.left })), ...lying, ...fx.floaters];
    floaters.fill(bits, (f) => [f.x, f.y, f.z, f.size], (f) => [f.a, f.tone, kinds[f.kind] + (f.kind === 'leaf' && f.tone > 0.55 ? 0.05 : 0), Math.min(1, f.age, (f.life - f.age) / 4)]);
    flies.fill(fx.fireflies, (f) => [f.x, f.y, f.z, f.glow]);
    rainMesh.visible = rain > 0.02;

    const here = new Set();
    const things = state.decor.map((d) => {
      const bob = d.kind === 'lamp' ? 1 - fx.ice : 0;
      return { key: d.id, kind: d.kind, size: d.size, flow: fx.ice < 0.4, y: up(d) + 0.004 * bob * Math.sin(fx.t * 1.1 + d.tone * 9), heading: d.rot + 0.12 * bob * Math.sin(fx.t * 0.23 + d.tone * 20), x: d.x + 0.012 * bob * Math.sin(fx.t * 0.31 + d.tone * 7), z: d.z + 0.012 * bob * Math.cos(fx.t * 0.27 + d.tone * 11) };
    });
    const guests = [...fx.events, ...things];
    if (h) guests.push({ kind: 'net', x: h.x, y: lift, z: h.z, size: NET_R, heading: 0.95 });
    for (const ev of guests) {
      if (!creatures[ev.kind]) continue;
      const key = ev.key ?? ev.kind;
      here.add(key);
      if (visitors.has(key) && visitors.get(key).kind !== ev.kind) {
        visitors.get(key).group.removeFromParent();
        visitors.delete(key);
      }
      if (!visitors.has(key)) visitors.set(key, Object.assign(visitor(ev.kind), { kind: ev.kind, once: !!ev.key }));
      const v = visitors.get(key);
      v.pose(ev);
      v.wet = ev.y < -0.01;
      v.group.position.set(ev.x, ev.y, ev.z);
      v.group.rotation.y = -ev.heading;
      v.group.scale.setScalar(ev.size * (ev.fade ?? 1));
      (v.wet ? below : above).add(v.group);
      if (ev.kind === 'turtle') disturb(ev.x, ev.z, 0.018 * Math.max(0, 1 + ev.y / 0.12), 0.08);
      if (ev.pose === 'swim' && ev.y > -0.15) disturb(ev.x, ev.z, 0.04 * ev.kick, 0.03);
    }
    for (const [key, v] of visitors) if (!here.has(key)) {
      v.group.removeFromParent();
      if (v.once) visitors.delete(key);
    }
  }

  function drawShadows() {
    renderer.setRenderTarget(shadowA);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(shade, camera);
    for (const v of visitors.values()) {
      if (!v.group.parent) continue;
      const meshes = v.group.children;
      const was = meshes.map((m) => m.material);
      meshes.forEach((m) => {
        m.material = v.wet ? wetShadow : dryShadow;
        m.visible = !m.userData.noShadow;
        m.children.forEach((c) => (c.visible = false));
      });
      renderer.render(v.group, camera);
      meshes.forEach((m, i) => {
        m.material = was[i];
        m.visible = true;
        m.children.forEach((c) => (c.visible = true));
      });
    }
    blurInto(shadowA, shadowB, shadowA, look.shadowBlur);
    u.uShadowTex.value = shadowA.texture;
  }

  return {
    setSize(w, h) {
      under.setSize(w, h);
      main.setSize(w, h);
      glow[0].setSize(w >> 2, h >> 2);
      glow[1].setSize(w >> 2, h >> 2);
      glow[2].setSize(w >> 4, h >> 4);
      glow[3].setSize(w >> 4, h >> 4);
      u.uRes.value.set(w, h);
    },
    // Still water and the same rain again, so a reel looks the same every time it is played.
    reset() {
      queue = [];
      waveDebt = 0;
      rng = createRng(`paint-${look.id}`);
      for (const t of [waveA, waveB]) {
        renderer.setRenderTarget(t);
        renderer.setClearColor(0x000000, 1);
        renderer.clear();
      }
      renderer.setRenderTarget(null);
    },
    // Things that touched the water, straight from the pond's events.
    onEvent(e) {
      if (e.type === 'splash') disturb(e.x, e.z, 0.9 * e.power, 0.05);
      if (e.type === 'placed' && e.power) disturb(e.x, e.z, e.power, 0.07);
      if (e.type === 'poke') disturb(e.x, e.z, e.power, 0.035);
      if (e.type === 'touch') disturb(e.x, e.z, e.power, 0.022);
      if (e.type === 'kiss') disturb(e.x, e.z, 0.7 * e.power, 0.028);
    },
    render(state, dt) {
      renderer.autoClear = false;
      if (!baked) {
        run(screen(`varying vec2 vUv;${FRAG_COMMON}${look.lib}${look.frag.floorBake}`), floorMap);
        baked = true;
      }
      readFacts(state);
      stepWaves(dt, state.fx);
      run(causticPass, caustic);
      u.uCausticTex.value = caustic.texture;
      drawShadows();
      for (const [scene, to] of [[below, under], [above, main]]) {
        renderer.setRenderTarget(to);
        renderer.setClearColor(0x000000, 1);
        renderer.clear();
        renderer.render(scene, camera);
      }
      run(bright, glow[0]);
      blurInto(glow[0], glow[1], glow[0], 1);
      blurInto(glow[0], glow[2], glow[1], 1.5);
      blurInto(glow[1], glow[2], glow[3], 1.2);
      run(post, null);
    },
    dispose() {
      for (const v of visitors.values()) v.group.removeFromParent();
      trash.forEach((t) => t.dispose());
    },
  };
}
