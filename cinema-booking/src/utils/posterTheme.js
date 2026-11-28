// Dynamic Poster Theme Engine: extracts dominant, secondary, accent, ambient & shadow colors
// from a movie's real poster image via Canvas API, with caching and safe CORS fallback.

export const DEFAULT_POSTER_THEME = {
  dominant: '#2a161b',
  secondary: '#17171c',
  accent: '#d71932',
  ambient: 'rgba(215, 25, 50, 0.22)',
  ambientSoft: 'rgba(136, 19, 55, 0.14)',
  shadow: 'rgba(8, 6, 10, 0.78)',
  isNeutral: false,
};

const themeCache = new Map();

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToRgb(h, s, l) {
  h /= 360;
  s /= 100;
  l /= 100;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function toHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

export async function extractPosterTheme(posterUrl) {
  if (!posterUrl || typeof window === 'undefined') {
    return DEFAULT_POSTER_THEME;
  }
  if (themeCache.has(posterUrl)) {
    return themeCache.get(posterUrl);
  }

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const loaded = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 3500);
      img.onload = () => {
        clearTimeout(timer);
        resolve(true);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };
      img.src = posterUrl;
    });

    if (!loaded || !img.naturalWidth) {
      themeCache.set(posterUrl, DEFAULT_POSTER_THEME);
      return DEFAULT_POSTER_THEME;
    }

    const canvas = document.createElement('canvas');
    const size = 36;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return DEFAULT_POSTER_THEME;

    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    // Quantize into hue buckets to find dominant & accent colors
    const buckets = new Map();
    let totalSat = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const [h, s, l] = rgbToHsl(r, g, b);
      if (l < 8 || l > 92) continue;

      totalSat += s;
      count += 1;

      const bucketKey = s < 12 ? 'neutral' : Math.floor(h / 24);
      const entry = buckets.get(bucketKey) || { r: 0, g: 0, b: 0, weight: 0, sSum: 0 };
      const weight = 1 + (s / 100) * 1.4;
      entry.r += r * weight;
      entry.g += g * weight;
      entry.b += b * weight;
      entry.sSum += s;
      entry.weight += weight;
      buckets.set(bucketKey, entry);
    }

    if (!count || buckets.size === 0) {
      themeCache.set(posterUrl, DEFAULT_POSTER_THEME);
      return DEFAULT_POSTER_THEME;
    }

    const avgSat = totalSat / count;
    if (avgSat < 10) {
      const neutralTheme = {
        dominant: '#242428',
        secondary: '#18181b',
        accent: '#d4d4d8',
        ambient: 'rgba(212, 212, 216, 0.16)',
        ambientSoft: 'rgba(161, 161, 170, 0.10)',
        shadow: 'rgba(5, 5, 8, 0.85)',
        isNeutral: true,
      };
      themeCache.set(posterUrl, neutralTheme);
      return neutralTheme;
    }

    const sorted = Array.from(buckets.values()).sort((a, b) => b.weight - a.weight);
    const primary = sorted[0];
    const pRgb = [primary.r / primary.weight, primary.g / primary.weight, primary.b / primary.weight];
    const [pH, pS, pL] = rgbToHsl(pRgb[0], pRgb[1], pRgb[2]);

    // Restrain vividness so ambient lighting feels cinematic, never neon
    const restrainedSat = clamp(pS, 24, 62);
    const domRgb = hslToRgb(pH, restrainedSat, clamp(pL, 18, 32));
    const secRgb = hslToRgb(pH, clamp(restrainedSat * 0.65, 14, 40), clamp(pL * 0.55, 10, 18));

    const secondaryBucket = sorted[1] || primary;
    const aRgbRaw = [
      secondaryBucket.r / secondaryBucket.weight,
      secondaryBucket.g / secondaryBucket.weight,
      secondaryBucket.b / secondaryBucket.weight,
    ];
    const [aH, aS] = rgbToHsl(aRgbRaw[0], aRgbRaw[1], aRgbRaw[2]);
    const accRgb = hslToRgb(aH, clamp(Math.max(aS, 42), 40, 72), 54);
    const ambRgb = hslToRgb(pH, restrainedSat, 46);

    const theme = {
      dominant: toHex(...domRgb),
      secondary: toHex(...secRgb),
      accent: toHex(...accRgb),
      ambient: `rgba(${ambRgb[0]}, ${ambRgb[1]}, ${ambRgb[2]}, 0.24)`,
      ambientSoft: `rgba(${ambRgb[0]}, ${ambRgb[1]}, ${ambRgb[2]}, 0.12)`,
      shadow: `rgba(${Math.round(secRgb[0] * 0.4)}, ${Math.round(secRgb[1] * 0.4)}, ${Math.round(
        secRgb[2] * 0.4
      )}, 0.82)`,
      isNeutral: false,
    };

    themeCache.set(posterUrl, theme);
    return theme;
  } catch {
    themeCache.set(posterUrl, DEFAULT_POSTER_THEME);
    return DEFAULT_POSTER_THEME;
  }
}
