// Bodies for the visitors, built from soft ellipsoids. Forward is +x, up is +y; one unit is the
// visitor's length. pose(ev) moves the limbs from the event's facts.
import * as THREE from 'three';

const ball = new THREE.SphereGeometry(1, 28, 20);
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const X = new THREE.Vector3(1, 0, 0);

function builder(material) {
  const group = new THREE.Group();
  const blob = (skin, pos, scale) => {
    const m = new THREE.Mesh(ball, material(skin));
    m.userData.skin = skin;
    m.position.set(...pos);
    m.scale.set(...scale);
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const limb = (skin, flat = 1) => {
    const m = blob(skin, [0, 0, 0], [1, 1, 1]);
    const d = new THREE.Vector3();
    m.userData.set = (a, b, r) => {
      d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const l = d.length();
      m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      m.quaternion.setFromUnitVectors(X, d.normalize());
      m.scale.set(l / 2 + r * 0.6, r * flat, r);
    };
    return m;
  };
  return { group, blob, limb };
}

function frog(material) {
  const { group, blob, limb } = builder(material);
  const body = blob('frog', [-0.05, 0.17, 0], [0.46, 0.17, 0.27]);
  blob('frog', [0.3, 0.18, 0], [0.25, 0.13, 0.225]);
  for (const s of [1, -1]) {
    blob('frog', [0.33, 0.27, 0.135 * s], [0.085, 0.07, 0.07]);
    blob('eye', [0.345, 0.3, 0.155 * s], [0.055, 0.045, 0.045]);
  }
  const legs = [1, -1].map((s) => ({ s, thigh: limb('frogLeg'), shin: limb('frogLeg'), foot: limb('frogLeg', 0.35), arm: limb('frogLeg'), fore: limb('frogLeg'), hand: limb('frogLeg', 0.4) }));
  return {
    group,
    pose(ev) {
      const k = ev.kick;
      body.scale.y = 0.17 + (ev.pose === 'sit' ? 0.012 * Math.sin(ev.breath * 5) : 0);
      for (const l of legs) {
        const m = (p) => [p[0], p[1], p[2] * l.s];
        const hip = m([-0.36, 0.13, 0.15]);
        const knee = m(lerp([-0.02, 0.12, 0.4], [-0.78, 0.13, 0.24], k));
        const ankle = m(lerp([-0.46, 0.05, 0.33], [-1.18, 0.1, 0.17], k));
        const toe = m(lerp([-0.14, 0.03, 0.55], [-1.55, 0.08, 0.26], k));
        l.thigh.userData.set(hip, knee, 0.095);
        l.shin.userData.set(knee, ankle, 0.066);
        l.foot.userData.set(ankle, toe, 0.07);
        const sh = m([0.18, 0.12, 0.2]);
        const el = m(lerp([0.17, 0.08, 0.37], [0.0, 0.1, 0.33], k));
        const ha = m(lerp([0.36, 0.03, 0.36], [-0.2, 0.08, 0.36], k));
        l.arm.userData.set(sh, el, 0.055);
        l.fore.userData.set(el, ha, 0.042);
        l.hand.userData.set(ha, [ha[0] + (k > 0.5 ? -0.08 : 0.08), ha[1], ha[2] + 0.03 * l.s], 0.06);
      }
    },
  };
}

function turtle(material) {
  const { group, blob, limb } = builder(material);
  blob('shell', [0, 0.02, 0], [0.5, 0.2, 0.4]);
  const head = blob('turtle', [0.62, 0.02, 0], [0.13, 0.075, 0.085]);
  limb('turtle').userData.set([0.4, 0, 0], [0.6, 0.01, 0], 0.07);
  const eyes = [1, -1].map((s) => blob('eye', [0.67, 0.05, 0.06 * s], [0.022, 0.022, 0.022]));
  const tail = limb('turtle');
  const fins = [[0.3, 1, 0], [0.3, -1, Math.PI], [-0.32, 1, Math.PI], [-0.32, -1, 0]].map(([x, s, ph]) => ({ x, s, ph, front: x > 0, upper: limb('turtle', 0.5), foot: limb('turtle', 0.3) }));
  return {
    group,
    pose(ev) {
      const sway = Math.sin(ev.paddle * 0.5) * 0.05;
      head.position.z = sway;
      eyes.forEach((e, i) => (e.position.z = sway + (i ? -0.06 : 0.06)));
      tail.userData.set([-0.45, 0, 0], [-0.62, -0.01, Math.sin(ev.paddle) * 0.04], 0.035);
      for (const f of fins) {
        const w = Math.sin(ev.paddle + f.ph);
        const root = [f.x, -0.03, 0.26 * f.s];
        const a = f.front ? 0.55 + w * 0.55 : -0.75 + w * 0.4; // forward reach
        const elbow = [f.x + Math.sin(a) * 0.17, -0.04 + w * 0.03, (0.26 + Math.cos(a) * 0.17) * f.s];
        const b = a - (f.front ? 0.35 : 0.45) - w * 0.25;
        const tip = [elbow[0] + Math.sin(b) * 0.17, -0.05 + w * 0.05, elbow[2] + Math.cos(b) * 0.17 * f.s];
        f.upper.userData.set(root, elbow, 0.075);
        f.foot.userData.set(elbow, tip, f.front ? 0.085 : 0.075);
      }
    },
  };
}

function net(material, { netting }) {
  const { group } = builder(material);
  const add = (geo, m) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const wood = (geo) => Object.assign(add(geo, material('wood')).userData, { skin: 'wood' });
  wood(new THREE.TorusGeometry(1, 0.055, 10, 48).rotateX(Math.PI / 2));
  wood(new THREE.CylinderGeometry(0.075, 0.09, 14, 10).rotateZ(Math.PI / 2).translate(8, 0.25, 0));
  const cloth = add(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).translate(0, -0.03, 0), netting);
  cloth.userData.noShadow = true;
  return { group, pose() {} };
}

export const creatures = { frog, turtle, net };
