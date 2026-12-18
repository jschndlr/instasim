// Images that balls can be drawn as. A sprite is either a built-in (an id like "builtin:retroLogo")
// or an uploaded image stored as a data URL, so presets and JSON files carry it along.
//
// Physics is unchanged: a sprite is drawn over the ball, `2 * radius` wide. In the screen box the
// hitbox is a rectangle matching the sprite's shape (see `spriteAspect`).

// An original retro "screensaver" logo: a striped disc and a slanted wordmark.
// Drawn in white so it can be tinted to any color.
const retroLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="13 18 569 184">
  <defs>
    <mask id="disc">
      <circle cx="105" cy="110" r="92" fill="#fff"/>
      <g fill="none" stroke="#000" stroke-width="9">
        <circle cx="105" cy="110" r="66"/>
        <circle cx="105" cy="110" r="40"/>
      </g>
      <circle cx="105" cy="110" r="14" fill="#000"/>
      <rect x="5" y="100" width="200" height="8" fill="#000"/>
      <rect x="5" y="118" width="200" height="8" fill="#000"/>
    </mask>
  </defs>
  <rect x="0" y="0" width="210" height="220" fill="#fff" mask="url(#disc)"/>
  <g transform="skewX(-14)">
    <text x="250" y="128" fill="#fff" font-family="'Arial Black', 'Helvetica Neue', Arial, sans-serif" font-weight="900" font-size="92" letter-spacing="-3" textLength="340" lengthAdjust="spacingAndGlyphs">BOUNCE</text>
  </g>
  <g fill="#fff">
    <rect x="232" y="158" width="350" height="14" rx="7"/>
    <rect x="262" y="184" width="290" height="10" rx="5"/>
  </g>
</svg>`;

export const builtinSprites = {
  'builtin:retroLogo': { label: 'Retro logo', svg: retroLogo, aspect: 184 / 569 },
};

const cache = new Map(); // src -> { img, ready, promise, aspect }

export function spriteUrl(src) {
  const b = builtinSprites[src];
  return b ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(b.svg)}` : src;
}

export function loadSprite(src) {
  if (!src) return Promise.resolve(null);
  let entry = cache.get(src);
  if (!entry) {
    const img = new Image();
    entry = { img, ready: false, tints: new Map() };
    entry.promise = new Promise((resolve) => {
      img.onload = () => {
        entry.ready = true;
        entry.aspect = img.naturalHeight / img.naturalWidth || 1;
        resolve(entry);
      };
      img.onerror = () => resolve(null);
    });
    img.src = spriteUrl(src);
    cache.set(src, entry);
  }
  return entry.promise;
}

export function getSprite(src) {
  const e = cache.get(src);
  if (!e) loadSprite(src);
  return e?.ready ? e : null;
}

// A copy of the sprite recolored to `color` (keeps the image's alpha). Cached per color.
const TINT_WIDTH = 384;
export function tinted(entry, color) {
  let c = entry.tints.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = TINT_WIDTH;
  c.height = Math.max(1, Math.round(TINT_WIDTH * entry.aspect));
  const ctx = c.getContext('2d');
  ctx.drawImage(entry.img, 0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  if (entry.tints.size > 400) entry.tints.clear();
  entry.tints.set(color, c);
  return c;
}

// Shrink an uploaded image so presets stay small enough for browser storage.
export async function fileToSprite(file, maxSize = 512) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = () => rej(new Error('Not an image the browser can read'));
      img.src = url;
    });
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { src: c.toDataURL('image/png'), aspect: c.height / c.width };
  } finally {
    URL.revokeObjectURL(url);
  }
}
