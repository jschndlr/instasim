// Blend a style's day / golden hour / night colours by what the light is doing.
export function blend(keys, light, season, rain) {
  const out = {};
  for (const k of Object.keys(keys.day)) {
    out[k] = keys.day[k].map((d, i) => {
      let v = keys.night[k][i] + (d - keys.night[k][i]) * light.day;
      v += (keys.golden[k][i] - v) * light.golden * 0.85;
      return v + (d * (0.25 + 0.4 * light.day) - v) * rain * 0.45 * light.day;
    });
  }
  return out;
}
