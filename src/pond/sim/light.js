// Where the sun and moon are, and what that means for the light. Only facts: each style picks its own colours.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mod = (a, n) => ((a % n) + n) % n;

export const MOON_DAYS = 29.53;

export function seasonOf(doy) {
  // Smooth weights that add up to 1, peaking mid season (days of the year, northern hemisphere).
  const w = (peak) => {
    const d = Math.abs(mod(doy - peak + 182.5, 365) - 182.5);
    return smooth(75, 16, d);
  };
  const s = { spring: w(110), summer: w(201), autumn: w(293), winter: w(19) };
  const sum = s.spring + s.summer + s.autumn + s.winter;
  for (const k in s) s[k] /= sum;
  s.name = ['spring', 'summer', 'autumn', 'winter'].reduce((a, b) => (s[b] > s[a] ? b : a));
  return s;
}

function arc(t) {
  // t runs 0..1 from rise to set, and carries on below the horizon.
  const elev = Math.sin(Math.PI * t) * 1.15;
  const c = Math.cos(elev);
  const az = Math.PI * t;
  return { elev, x: Math.cos(az) * c, y: Math.sin(elev), z: -0.42 * c * (0.4 + 0.6 * Math.sin(az)) };
}

// lightHours is the clock the light follows (see animate in pond.js), days the pond's age in days.
export function lightFacts(lightHours, doy, rain = 0) {
  const hour = mod(lightHours, 24);
  const dayLen = 12 + 2.4 * Math.sin((2 * Math.PI * (doy - 80)) / 365);
  const rise = 12 - dayLen / 2;
  let t = (hour - rise) / dayLen;
  if (t < 0 || t > 1) t = 1 + mod(hour - rise - dayLen, 24) / (24 - dayLen);
  const sun = arc(t);
  const phase = mod(lightHours / 24 / MOON_DAYS + 0.46, 1); // 0 new, 0.5 full; starts just before full
  const moonT = mod(hour - 18 - (phase - 0.5) * 24, 24) / 12;
  const moon = arc(moonT);
  moon.phase = phase;
  moon.t = moonT;
  moon.lit = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
  const day = smooth(-0.14, 0.3, sun.elev);
  const golden = smooth(-0.16, 0.06, sun.elev) * smooth(0.62, 0.18, sun.elev);
  const cloud = 1 - 0.75 * rain;
  const sunPower = smooth(0, 0.22, sun.elev) * cloud;
  const moonPower = (1 - day) * smooth(0, 0.25, moon.elev) * (0.25 + 0.75 * moon.lit) * cloud;
  const key = sunPower >= moonPower ? sun : moon;
  return { hour, t, morning: t < 0.5, sun, moon, day, night: 1 - day, golden, sunPower, moonPower, dir: slant(key), power: Math.max(sunPower, moonPower) };
}

// Keep shadows from stretching off the pond when the light is low.
function slant(d) {
  const flat = Math.hypot(d.x, d.z) || 1e-6;
  const tan = Math.min(flat / Math.max(d.y, 0.05), 0.95);
  const x = (d.x / flat) * tan;
  const z = (d.z / flat) * tan;
  const l = Math.hypot(x, 1, z);
  return { x: x / l, y: 1 / l, z: z / l };
}
