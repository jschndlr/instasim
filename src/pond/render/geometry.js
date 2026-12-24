// Meshes built in code, in the layouts that the vertex shaders in glsl.js expect.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../../engine/rng.js';
import { pondF, floorY } from '../sim/shape.js';

function grid(nu, nv, attrs) {
  // attrs: { name: [size, (u, v) => values] }; also fills position so three can count vertices
  const g = new THREE.BufferGeometry();
  const n = (nu + 1) * (nv + 1);
  for (const [name, [size, fn]] of Object.entries(attrs)) {
    const a = new Float32Array(n * size);
    let i = 0;
    for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) for (const v of [fn(x / nu, y / nv)].flat()) a[i++] = v;
    g.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  g.setIndex(gridIndex(nu, nv, 0));
  return g;
}
const gridIndex = (nu, nv, base) => {
  const idx = [];
  for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) {
    const a = base + y * (nu + 1) + x;
    idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
  }
  return idx;
};

const EXT = [1.5, 2.67];
export function sheet(kind) {
  const xz = (u, v) => [(u * 2 - 1) * EXT[0], (v * 2 - 1) * EXT[1]];
  return grid(72, 128, {
    position: [3, (u, v) => { const [x, z] = xz(u, v); return [x, kind === 'floor' ? floorY(x, z) : kind === 'ground' ? 0.015 : 0, z]; }],
    aF: [1, (u, v) => pondF(...xz(u, v))],
  });
}

// Koi half width and half height along the body, seen from above.
const PROFILE = [
  [0, 0, 0], [0.012, 0.024, 0.02], [0.035, 0.041, 0.036], [0.08, 0.06, 0.06], [0.14, 0.076, 0.08], [0.22, 0.092, 0.1],
  [0.33, 0.101, 0.114], [0.45, 0.096, 0.112], [0.58, 0.078, 0.094], [0.72, 0.054, 0.07], [0.85, 0.032, 0.05], [0.95, 0.02, 0.042], [1, 0.013, 0.036],
];
function profile(s) {
  let i = 0;
  while (i < PROFILE.length - 2 && s > PROFILE[i + 1][0]) i++;
  const P = (k) => PROFILE[Math.max(0, Math.min(PROFILE.length - 1, k))];
  const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
  const h = c[0] - b[0];
  const t = (s - b[0]) / h;
  return [1, 2].map((k) => {
    const m0 = i === 0 ? 1.6 : (c[k] - a[k]) / (c[0] - a[0]);
    const m1 = i + 2 >= PROFILE.length ? (c[k] - b[k]) / h : (d[k] - b[k]) / (d[0] - b[0]);
    const t2 = t * t, t3 = t2 * t;
    return Math.max(0, (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * h * m1);
  });
}

export function koiBody() {
  const S = (v) => Math.pow(v, 1.35);
  const g = grid(24, 64, {
    position: [3, () => [0, 0, 0]],
    aBody: [4, (u, v) => { const s = S(v); const [w] = profile(s); const e = 0.004; return [s, u * Math.PI * 2, w, (profile(Math.min(1, s + e))[0] - profile(Math.max(0, s - e))[0]) / (Math.min(1, s + e) - Math.max(0, s - e))]; }],
    aHigh: [1, (u, v) => profile(S(v))[1]],
  });
  return g;
}

export function koiFins() {
  const pos = [], fin = [], idx = [];
  const add = (nf, ng, side, kind) => {
    const base = fin.length / 4;
    for (let y = 0; y <= ng; y++) for (let x = 0; x <= nf; x++) {
      fin.push(x / nf, y / ng, side, kind);
      pos.push(0, 0, 0);
    }
    idx.push(...gridIndex(nf, ng, base));
  };
  for (const s of [1, -1]) {
    add(8, 14, s, 0);
    add(6, 8, s, 1);
    add(14, 12, s, 2);
    add(5, 1, s, 4);
  }
  add(3, 20, 1, 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFin', new THREE.Float32BufferAttribute(fin, 4));
  g.setIndex(idx);
  return g;
}

export const padDisc = () => grid(5, 48, { position: [3, (u, v) => [u, 0.1 + v * (Math.PI * 2 - 0.2), 0]] });
export const bladeStrip = () => grid(2, 8, { position: [3, (u, v) => [u * 2 - 1, v, 0]] });
export const quad = () => grid(1, 1, { position: [3, (u, v) => [u * 2 - 1, v * 2 - 1, 0]] });
export const streak = () => grid(1, 1, { position: [3, (u, v) => [u * 2 - 1, v, 0]] });

export function lotus() {
  const pos = [], petal = [], idx = [];
  const rings = [[9, 0], [8, 1], [6, 2], [16, 3]];
  for (const [n, ring] of rings) for (let k = 0; k < n; k++) {
    const base = petal.length / 4;
    for (let y = 0; y <= 6; y++) for (let x = 0; x <= 4; x++) {
      petal.push(x / 2 - 1, y / 6, ring, ((k + ring * 0.47) / n) * Math.PI * 2);
      pos.push(0, 0, 0);
    }
    idx.push(...gridIndex(4, 6, base));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPetal', new THREE.Float32BufferAttribute(petal, 4));
  g.setIndex(idx);
  return g;
}

export function boulder(k) {
  const rng = createRng(`stone-${k}`);
  let g = new THREE.IcosahedronGeometry(1, 7);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  const bumps = Array.from({ length: 9 }, () => {
    const v = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
    return { v, d: rng.range(0.62, 0.86) };
  });
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Worn facets: slide points in to a few cutting planes, softly.
    for (const b of bumps) {
      const over = v.dot(b.v) - b.d;
      if (over > 0) v.addScaledVector(b.v, -over * 0.8);
    }
    const n = 0.025 * (Math.sin(v.x * 7 + k) * Math.sin(v.y * 6 + k * 2) + Math.sin(v.z * 8 + k * 3));
    v.multiplyScalar(1 + n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Many copies of one mesh, each with an iPos and iRot (4 numbers each).
export function instanced(geo, max) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = geo.index;
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  for (const k of ['iPos', 'iRot']) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(k, a);
  }
  g.instanceCount = 0;
  g.fill = (list, pos, rot) => {
    const n = Math.min(max, list.length);
    for (let i = 0; i < n; i++) {
      g.attributes.iPos.array.set(pos(list[i], i), i * 4);
      if (rot) g.attributes.iRot.array.set(rot(list[i], i), i * 4);
    }
    g.attributes.iPos.needsUpdate = true;
    g.attributes.iRot.needsUpdate = true;
    g.instanceCount = n;
  };
  return g;
}
