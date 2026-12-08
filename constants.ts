import {SpriteConfig} from './utils/helper';

/**
 * Thematic visual palette and typography tokens for Paint Pop.
 */
export const THEME = {
  fontDisplay: "'Fredoka', 'Nunito', 'Comic Sans MS', sans-serif",
  fontBody: "'Nunito', 'Fredoka', system-ui, sans-serif",
  colors: {
    backdropFallback: '#FDEBD3',
    easelCream: '#FFF9F0',
    easelBorder: '#E8B87D',
    easelShadow: '#C48445',
    inkDark: '#432818',
    inkMuted: '#7C5A43',
    coral: '#FF6B6B',
    coralDark: '#D94343',
    emerald: '#22C55E',
    emeraldDark: '#15803D',
    gold: '#FFB800',
    goldDark: '#D97706',
    teal: '#14B8A6',
    tealDark: '#0F766E',
    berry: '#A855F7',
    berryDark: '#7E22CE',
    sky: '#38BDF8',
    skyDark: '#0284C7',
    confetti: [
      '#FF6B6B',
      '#FFB800',
      '#22C55E',
      '#38BDF8',
      '#A855F7',
      '#FF85C0',
      '#FB923C',
    ],
  },
  radii: {
    card: '1.5rem',
    swatch: '1.125rem',
    pill: '9999px',
  },
} as const;

/**
 * Configuration for Paint Pop.
 */
export const CONFIG = {
  // Core game metadata & canvas dimensions (matched to studio_backdrop.png 1376x768)
  title: {
    value: 'Paint Pop',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  playerSprite: {
    value: undefined as SpriteConfig | undefined,
    type: 'sprite',
    label: 'Player Sprite',
    group: 'Visuals',
  },
  baseCanvasWidth: {
    value: 1376,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 768,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // System Constants for the fixed-step animation loop
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // Thematic tokens
  backgroundColor: {
    value: '#FDEBD3',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#FF6B6B',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: "'Fredoka', 'Nunito', sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },

  // Audio volumes
  defaultMusicVolume: {
    value: 0.22,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
  },
  defaultSfxVolume: {
    value: 0.65,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
  },

  // Rules & Progression (Paint Pop Puzzle Mechanics)
  challengeRounds: {
    value: 10,
    type: 'number',
    label: 'Challenge Rounds',
    group: 'Rules',
  },
  minStarsToWin: {
    value: 15,
    type: 'number',
    label: 'Stars Needed to Win',
    group: 'Rules',
  },
  threeStarThreshold: {
    value: 90,
    type: 'number',
    label: '3-Star Match %',
    group: 'Rules',
  },
  twoStarThreshold: {
    value: 75,
    type: 'number',
    label: '2-Star Match %',
    group: 'Rules',
  },
  oneStarThreshold: {
    value: 55,
    type: 'number',
    label: '1-Star Match %',
    group: 'Rules',
  },
  matchForgiveness: {
    value: 46,
    type: 'number',
    label: 'Match Forgiveness',
    group: 'Rules',
  },
  star3Points: {
    value: 1000,
    type: 'number',
    label: '3-Star Points',
    group: 'Rules',
  },
  star2Points: {
    value: 700,
    type: 'number',
    label: '2-Star Points',
    group: 'Rules',
  },
  star1Points: {
    value: 400,
    type: 'number',
    label: '1-Star Points',
    group: 'Rules',
  },
  star0Points: {
    value: 100,
    type: 'number',
    label: 'Try-Again Points',
    group: 'Rules',
  },
  streakBonusPerRound: {
    value: 150,
    type: 'number',
    label: 'Rainbow Streak Bonus',
    group: 'Rules',
  },
  minLightness: {
    value: 15,
    type: 'number',
    label: 'Min Lightness %',
    group: 'Rules',
  },
  maxLightness: {
    value: 88,
    type: 'number',
    label: 'Max Lightness %',
    group: 'Rules',
  },
  showColorHints: {
    value: true,
    type: 'boolean',
    label: 'Show Friendly Tips',
    group: 'Rules',
  },

  // Controls & Input Feel
  keyHueSpeedDegPerSec: {
    value: 115,
    type: 'number',
    label: 'Key Hue Speed',
    group: 'CONTROLS',
  },
  keySatSpeedPerSec: {
    value: 68,
    type: 'number',
    label: 'Key Saturation Speed',
    group: 'CONTROLS',
  },
  keyLightSpeedPerSec: {
    value: 52,
    type: 'number',
    label: 'Key Brightness Speed',
    group: 'CONTROLS',
  },
  knobSpringRate: {
    value: 22,
    type: 'number',
    label: 'Knob Spring Rate',
    group: 'CONTROLS',
  },

  // Asset Dimensions & Aspect Ratios (derived directly from read_assets_metadata)
  assetStudioBackdropAspectRatio: {
    value: 1376 / 768,
    type: 'number',
    label: 'Studio Backdrop Aspect Ratio',
    group: 'ASSETS',
  },
  assetStudioBackdropWidth: {
    value: 1376,
    type: 'number',
    label: 'Studio Backdrop Width',
    group: 'ASSETS',
  },
  assetStudioBackdropHeight: {
    value: 768,
    type: 'number',
    label: 'Studio Backdrop Height',
    group: 'ASSETS',
  },

  assetGoldStarAspectRatio: {
    value: 628 / 602,
    type: 'number',
    label: 'Gold Star Aspect Ratio',
    group: 'ASSETS',
  },
  assetGoldStarWidth: {
    value: 44,
    type: 'number',
    label: 'Gold Star Width',
    group: 'ASSETS',
  },
  assetGoldStarHeight: {
    value: Math.round(44 / (628 / 602)),
    type: 'number',
    label: 'Gold Star Height',
    group: 'ASSETS',
  },

  assetPaintPaletteAspectRatio: {
    value: 707 / 652,
    type: 'number',
    label: 'Paint Palette Aspect Ratio',
    group: 'ASSETS',
  },
  assetPaintPaletteWidth: {
    value: 76,
    type: 'number',
    label: 'Paint Palette Width',
    group: 'ASSETS',
  },
  assetPaintPaletteHeight: {
    value: Math.round(76 / (707 / 652)),
    type: 'number',
    label: 'Paint Palette Height',
    group: 'ASSETS',
  },

  assetMascotWaveAspectRatio: {
    value: 670 / 727,
    type: 'number',
    label: 'Mascot Wave Aspect Ratio',
    group: 'ASSETS',
  },
  assetMascotWaveWidth: {
    value: Math.round(120 * (670 / 727)),
    type: 'number',
    label: 'Mascot Wave Width',
    group: 'ASSETS',
  },
  assetMascotWaveHeight: {
    value: 120,
    type: 'number',
    label: 'Mascot Wave Height',
    group: 'ASSETS',
  },

  assetMascotThinkAspectRatio: {
    value: 587 / 763,
    type: 'number',
    label: 'Mascot Think Aspect Ratio',
    group: 'ASSETS',
  },
  assetMascotThinkWidth: {
    value: Math.round(120 * (587 / 763)),
    type: 'number',
    label: 'Mascot Think Width',
    group: 'ASSETS',
  },
  assetMascotThinkHeight: {
    value: 120,
    type: 'number',
    label: 'Mascot Think Height',
    group: 'ASSETS',
  },

  assetMascotCheerAspectRatio: {
    value: 700 / 706,
    type: 'number',
    label: 'Mascot Cheer Aspect Ratio',
    group: 'ASSETS',
  },
  assetMascotCheerWidth: {
    value: Math.round(120 * (700 / 706)),
    type: 'number',
    label: 'Mascot Cheer Width',
    group: 'ASSETS',
  },
  assetMascotCheerHeight: {
    value: 120,
    type: 'number',
    label: 'Mascot Cheer Height',
    group: 'ASSETS',
  },

  assetMascotOopsAspectRatio: {
    value: 712 / 780,
    type: 'number',
    label: 'Mascot Oops Aspect Ratio',
    group: 'ASSETS',
  },
  assetMascotOopsWidth: {
    value: Math.round(120 * (712 / 780)),
    type: 'number',
    label: 'Mascot Oops Width',
    group: 'ASSETS',
  },
  assetMascotOopsHeight: {
    value: 120,
    type: 'number',
    label: 'Mascot Oops Height',
    group: 'ASSETS',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

/**
 * Type helper for reading values in game code
 */
export type ConfigKey = keyof typeof CONFIG;

/**
 * Gets a configuration value by key.
 * @param key The configuration key.
 * @return The configuration value.
 */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

/**
 * Optional presets
 */
export const PRESETS = {};

export const STORAGE_KEYS = {
  bestScore: 'paint_pop_best_score_v1',
  bestMatch: 'paint_pop_best_match_v1',
  bestStars: 'paint_pop_best_stars_v1',
} as const;
