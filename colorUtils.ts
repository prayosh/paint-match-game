import {getConfig} from './constants';
import {clamp} from './utils/helper';

export interface HslColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export interface RgbColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface LabColor {
  l: number;
  a: number;
  b: number;
}

export interface TargetSwatch {
  name: string;
  hsl: HslColor;
  family: string;
}

/**
 * 36 curated kid-friendly art-studio target colors spanning warm, cool,
 * pastel, and vivid tones across the full hue wheel.
 */
export const CURATED_SWATCHES: readonly TargetSwatch[] = [
  {name: 'Sunny Banana', hsl: {h: 50, s: 94, l: 58}, family: 'yellow'},
  {name: 'Berry Splash', hsl: {h: 324, s: 82, l: 52}, family: 'pink'},
  {name: 'Minty Frog', hsl: {h: 148, s: 66, l: 52}, family: 'green'},
  {name: 'Ocean Breeze', hsl: {h: 198, s: 86, l: 54}, family: 'blue'},
  {name: 'Tangerine Pop', hsl: {h: 24, s: 94, l: 56}, family: 'orange'},
  {name: 'Grape Fizz', hsl: {h: 274, s: 76, l: 54}, family: 'purple'},
  {name: 'Bubblegum Cloud', hsl: {h: 340, s: 88, l: 74}, family: 'pink'},
  {name: 'Kiwi Crunch', hsl: {h: 96, s: 72, l: 48}, family: 'green'},
  {name: 'Cherry Candy', hsl: {h: 356, s: 86, l: 52}, family: 'red'},
  {name: 'Sky Castle', hsl: {h: 208, s: 84, l: 72}, family: 'blue'},
  {name: 'Lavender Dream', hsl: {h: 262, s: 72, l: 74}, family: 'purple'},
  {name: 'Peachy Keen', hsl: {h: 18, s: 90, l: 73}, family: 'orange'},
  {name: 'Mermaid Lagoon', hsl: {h: 176, s: 78, l: 44}, family: 'teal'},
  {name: 'Lemon Zest', hsl: {h: 60, s: 92, l: 64}, family: 'yellow'},
  {name: 'Blueberry Jam', hsl: {h: 232, s: 74, l: 46}, family: 'blue'},
  {name: 'Watermelon Wink', hsl: {h: 350, s: 84, l: 62}, family: 'pink'},
  {name: 'Pumpkin Pie', hsl: {h: 26, s: 82, l: 46}, family: 'orange'},
  {name: 'Pistachio Scoop', hsl: {h: 112, s: 54, l: 68}, family: 'green'},
  {name: 'Coral Reef', hsl: {h: 10, s: 88, l: 62}, family: 'red'},
  {name: 'Turquoise Tide', hsl: {h: 184, s: 82, l: 54}, family: 'teal'},
  {name: 'Plum Pudding', hsl: {h: 294, s: 58, l: 36}, family: 'purple'},
  {name: 'Buttercup Glow', hsl: {h: 44, s: 92, l: 68}, family: 'yellow'},
  {name: 'Forest Moss', hsl: {h: 132, s: 56, l: 34}, family: 'green'},
  {name: 'Strawberry Milk', hsl: {h: 348, s: 80, l: 79}, family: 'pink'},
  {name: 'Cobalt Comet', hsl: {h: 220, s: 88, l: 50}, family: 'blue'},
  {name: 'Mango Tango', hsl: {h: 36, s: 96, l: 54}, family: 'orange'},
  {name: 'Periwinkle Star', hsl: {h: 242, s: 74, l: 70}, family: 'purple'},
  {name: 'Lime Zing', hsl: {h: 82, s: 86, l: 52}, family: 'green'},
  {name: 'Rose Petal', hsl: {h: 336, s: 74, l: 60}, family: 'pink'},
  {name: 'Robins Egg', hsl: {h: 188, s: 72, l: 70}, family: 'teal'},
  {name: 'Cinnamon Swirl', hsl: {h: 22, s: 64, l: 36}, family: 'orange'},
  {name: 'Apple Candy', hsl: {h: 4, s: 84, l: 48}, family: 'red'},
  {name: 'Honey Mustard', hsl: {h: 42, s: 78, l: 44}, family: 'yellow'},
  {name: 'Flamingo Pink', hsl: {h: 330, s: 90, l: 66}, family: 'pink'},
  {name: 'Deep Sea', hsl: {h: 206, s: 78, l: 32}, family: 'blue'},
  {name: 'Apricot Sunset', hsl: {h: 16, s: 92, l: 64}, family: 'orange'},
];

const PROCEDURAL_ADJECTIVES = [
  'Sparkle',
  'Dreamy',
  'Zesty',
  'Cozy',
  'Bouncy',
  'Magic',
  'Twinkle',
  'Fizzy',
  'Jolly',
  'Velvet',
  'Rainbow',
  'Giggle',
];

const PROCEDURAL_NOUNS_BY_HUE: {maxHue: number; nouns: string[]; family: string}[] = [
  {maxHue: 18, nouns: ['Ruby', 'Ladybug', 'Poppy'], family: 'red'},
  {maxHue: 44, nouns: ['Clementine', 'Fox', 'Marigold'], family: 'orange'},
  {maxHue: 70, nouns: ['Dandelion', 'Duckling', 'Star'], family: 'yellow'},
  {maxHue: 155, nouns: ['Clover', 'Sprout', 'Turtle'], family: 'green'},
  {maxHue: 196, nouns: ['Splash', 'Dolphin', 'Pebble'], family: 'teal'},
  {maxHue: 252, nouns: ['Bluebell', 'Whale', 'Cloud'], family: 'blue'},
  {maxHue: 310, nouns: ['Orchid', 'Dragon', 'Jelly'], family: 'purple'},
  {maxHue: 360, nouns: ['Cupcake', 'Blossom', 'Ribbon'], family: 'pink'},
];

export function hslToCss(c: HslColor): string {
  return `hsl(${Math.round(c.h)}, ${Math.round(c.s)}%, ${Math.round(c.l)}%)`;
}

export function hslToRgb(c: HslColor): RgbColor {
  const h = (((c.h % 360) + 360) % 360) / 360;
  const s = clamp(c.s, 0, 100) / 100;
  const l = clamp(c.l, 0, 100) / 100;

  if (s === 0) {
    const val = Math.round(l * 255);
    return {r: val, g: val, b: val};
  }

  const hue2rgb = (p: number, q: number, t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  };
}

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase();
}

export function rgbToLab(rgb: RgbColor): LabColor {
  const linearize = (v: number): number => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const r = linearize(rgb.r);
  const g = linearize(rgb.g);
  const b = linearize(rgb.b);

  // sRGB -> XYZ (D65 reference white)
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.072175) / 1.0;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;

  const f = (t: number): number =>
    t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;

  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

/**
 * Returns whether dark ink or bright white text gives better contrast on a swatch.
 */
export function getReadableTextColor(c: HslColor): string {
  const rgb = hslToRgb(c);
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance > 0.62 ? '#432818' : '#FFFFFF';
}

/**
 * Shortest signed angular difference in degrees (-180..180) from a to b.
 */
export function circularHueDiff(fromHue: number, toHue: number): number {
  let diff = ((toHue - fromHue + 540) % 360) - 180;
  if (diff === -180) diff = 180;
  return diff;
}

export interface MatchEvaluation {
  percent: number;
  stars: 0 | 1 | 2 | 3;
  basePoints: number;
  tip: string;
  deltaE: number;
}

/**
 * Computes perceptual CIELAB match score (0..100%), star rating (0..3),
 * base points, and an encouraging kid-friendly coaching tip.
 */
export function evaluateColorMatch(
  target: TargetSwatch,
  picked: HslColor,
  assistOn: boolean,
): MatchEvaluation {
  const lab1 = rgbToLab(hslToRgb(target.hsl));
  const lab2 = rgbToLab(hslToRgb(picked));
  const deltaE = Math.hypot(
    lab1.l - lab2.l,
    lab1.a - lab2.a,
    lab1.b - lab2.b,
  );

  // Perceptual deadzone so near-identical picks reward 100%
  const deadzone = assistOn ? 3.2 : 2.2;
  const baseForgiveness = getConfig('matchForgiveness') as number;
  const forgiveness = assistOn ? baseForgiveness * 1.2 : baseForgiveness;
  const effectiveD = Math.max(0, deltaE - deadzone);
  const rawPct = 100 * Math.exp(-Math.pow(effectiveD / Math.max(12, forgiveness), 1.35));
  const percent = clamp(Math.round(rawPct), 0, 100);

  const t3 = getConfig('threeStarThreshold') as number;
  const t2 = getConfig('twoStarThreshold') as number;
  const t1 = getConfig('oneStarThreshold') as number;

  let stars: 0 | 1 | 2 | 3 = 0;
  let basePoints = getConfig('star0Points') as number;
  if (percent >= t3) {
    stars = 3;
    basePoints = getConfig('star3Points') as number;
  } else if (percent >= t2) {
    stars = 2;
    basePoints = getConfig('star2Points') as number;
  } else if (percent >= t1) {
    stars = 1;
    basePoints = getConfig('star1Points') as number;
  }

  const tip = buildFriendlyTip(target, picked, percent, stars);
  return {percent, stars, basePoints, tip, deltaE};
}

function buildFriendlyTip(
  target: TargetSwatch,
  picked: HslColor,
  percent: number,
  stars: number,
): string {
  if (percent >= 97) return 'Spot-on paint magic!';
  if (stars === 3) return 'Super sharp artist eyes!';

  const dL = target.hsl.l - picked.l;
  const dS = target.hsl.s - picked.s;
  const dH = circularHueDiff(picked.h, target.hsl.h);

  if (stars === 2) {
    if (Math.abs(dL) > 10) {
      return dL > 0 ? 'Great match! A tiny bit brighter for 3 stars!' : 'Great match! A tiny bit darker for 3 stars!';
    }
    if (Math.abs(dH) > 15) {
      return `Great match! Spin slightly closer to ${target.family}!`;
    }
    return 'Awesome mix! Just a tiny nudge away from 100%!';
  }

  if (Math.abs(dL) > 16 && Math.abs(dL) >= Math.abs(dH) * 0.45) {
    return dL > 0 ? 'Try sliding the brightness a bit brighter!' : 'Try sliding the brightness a bit darker!';
  }
  if (Math.abs(dH) > 22) {
    return `Spin the wheel closer to the ${target.family} side!`;
  }
  if (Math.abs(dS) > 20) {
    return dS > 0 ? 'Move toward the brighter outer edge!' : 'Move a bit closer to the soft center!';
  }
  return 'Ooh, almost! Give the slider a little tweak!';
}

/**
 * Generates a fresh procedural kid-friendly color swatch for Endless Studio rounds.
 */
export function generateProceduralSwatch(roundIndex: number): TargetSwatch {
  const minL = Math.max(24, (getConfig('minLightness') as number) + 8);
  const maxL = Math.min(82, (getConfig('maxLightness') as number) - 6);
  const h = Math.round((roundIndex * 137.508 + Math.random() * 60) % 360);
  const s = Math.round(48 + Math.random() * 48);
  const l = Math.round(minL + Math.random() * (maxL - minL));

  const bucket =
    PROCEDURAL_NOUNS_BY_HUE.find((b) => h <= b.maxHue) ??
    PROCEDURAL_NOUNS_BY_HUE[PROCEDURAL_NOUNS_BY_HUE.length - 1];
  const adj =
    PROCEDURAL_ADJECTIVES[
      (roundIndex + Math.floor(Math.random() * PROCEDURAL_ADJECTIVES.length)) %
        PROCEDURAL_ADJECTIVES.length
    ];
  const noun =
    bucket.nouns[Math.floor(Math.random() * bucket.nouns.length)];

  return {
    name: `${adj} ${noun}`,
    hsl: {h, s, l},
    family: bucket.family,
  };
}

/**
 * Builds a balanced starting picker color intentionally distinct from the target
 * so the player always gets to spin & mix!
 */
export function createStartingPick(target: TargetSwatch): HslColor {
  const offsetHue = (target.hsl.h + 120 + Math.random() * 120) % 360;
  return {
    h: Math.round(offsetHue),
    s: 62,
    l: 54,
  };
}
