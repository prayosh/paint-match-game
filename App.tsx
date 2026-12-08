// tslint:disable
/* eslint-disable */
import {
  HelpCircle,
  Home,
  Menu,
  Play,
  RotateCw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BrightnessSlider, ColorWheelControl} from './ColorWheelControl';
import {
  CURATED_SWATCHES,
  HslColor,
  MatchEvaluation,
  TargetSwatch,
  createStartingPick,
  evaluateColorMatch,
  generateProceduralSwatch,
  hslToCss,
} from './colorUtils';
import {STORAGE_KEYS, THEME, getConfig} from './constants';
import {OfflineIndicator} from './OfflineIndicator';
import {PWAInstallButton} from './PWAInstallButton';
import {createTouchState, useTouchMode, useTouchReset} from './TouchMode';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  GameState,
  MenuOverlay,
  clamp,
  createFixedStepper,
  drawAsset,
  gameAudio,
  prepareCanvas,
  shuffle,
  useAssets,
  useInput,
  useIsMobile,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

// Background music & image manifest (declared outside App to avoid reload loops)
const BACKGROUND_MUSIC_URL = 'assets/audio/bgm_studio_theme.mp3';

const ASSETS_MANIFEST: Record<string, string> = {
  studio_backdrop: 'assets/images/studio_backdrop.png',
  gold_star_badge: 'assets/images/gold_star_badge.png',
  paint_palette_icon: 'assets/images/paint_palette_icon.png',
  mascot_wave: 'assets/images/mascot_wave.png',
  mascot_think: 'assets/images/mascot_think.png',
  mascot_cheer: 'assets/images/mascot_cheer.png',
  mascot_oops: 'assets/images/mascot_oops.png',
};

type GameMode = 'challenge' | 'endless';
type MascotMood = 'wave' | 'think' | 'cheer' | 'oops';

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
  kind: 'ribbon' | 'dot' | 'star';
}

interface AmbientSparkle {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  color: string;
}

interface PersonalBests {
  bestScore: number;
  bestMatch: number;
  bestStars: number;
}

function readPersonalBests(): PersonalBests {
  try {
    return {
      bestScore: Number(localStorage.getItem(STORAGE_KEYS.bestScore) || '0') || 0,
      bestMatch: Number(localStorage.getItem(STORAGE_KEYS.bestMatch) || '0') || 0,
      bestStars: Number(localStorage.getItem(STORAGE_KEYS.bestStars) || '0') || 0,
    };
  } catch {
    return {bestScore: 0, bestMatch: 0, bestStars: 0};
  }
}

function savePersonalBests(next: PersonalBests): void {
  try {
    localStorage.setItem(STORAGE_KEYS.bestScore, String(next.bestScore));
    localStorage.setItem(STORAGE_KEYS.bestMatch, String(next.bestMatch));
    localStorage.setItem(STORAGE_KEYS.bestStars, String(next.bestStars));
  } catch {
    // Ignore storage failures in sandboxed environments
  }
}

function createAmbientSparkles(w: number, h: number): AmbientSparkle[] {
  const palette = THEME.colors.confetti;
  const list: AmbientSparkle[] = [];
  for (let i = 0; i < 18; i++) {
    list.push({
      x: Math.random() * Math.max(320, w),
      y: Math.random() * Math.max(320, h),
      r: 3 + Math.random() * 5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.1,
      color: palette[i % palette.length],
    });
  }
  return list;
}

export default function App() {
  const studioCanvasRef = useRef<HTMLCanvasElement>(null);
  const stepperRef = useRef<ReturnType<typeof createFixedStepper>>();
  const lastCancelRef = useRef(false);
  const lastConfirmRef = useRef(false);
  const shiftHeldRef = useRef(false);

  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');

  // --- ASSETS ---
  const {assets, isReady: assetsReady} = useAssets(ASSETS_MANIFEST);

  const totalChallengeRounds = Math.max(
    1,
    Math.round(getConfig('challengeRounds') as number),
  );
  const minStarsToWin = Math.max(
    1,
    Math.round(getConfig('minStarsToWin') as number),
  );

  if (!stepperRef.current) {
    const stepMs = getConfig('stepMs');
    const maxSubSteps = getConfig('maxSubSteps');
    stepperRef.current = createFixedStepper(stepMs, maxSubSteps);
  }

  // --- TOUCH MODE & RESPONSIVE COPY (active input tracking, no virtual pad) ---
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);
  const isMobile = useIsMobile();

  // --- VIEWPORT DIMENSIONS (responsive portrait & landscape studio canvas) ---
  const [viewport, setViewport] = useState<{width: number; height: number}>(
    () => ({
      width: typeof window !== 'undefined' ? window.innerWidth : 900,
      height: typeof window !== 'undefined' ? window.innerHeight : 700,
    }),
  );
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  useEffect(() => {
    const onResize = () => {
      setViewport({width: window.innerWidth, height: window.innerHeight});
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Configure default SFX volume once
  useEffect(() => {
    gameAudio.setVolume(getConfig('defaultSfxVolume') as number);
  }, []);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      assetsReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(Math.max(1, initialLevel), totalChallengeRounds);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  // Overlay & settings state (kept separate from gameState.status per html_shared_features)
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [isMusicMuted, setIsMusicMuted] = useState(false);
  const [isSfxMuted, setIsSfxMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);

  const isGameMenuOpenRef = useRef(isGameMenuOpen);
  isGameMenuOpenRef.current = isGameMenuOpen;
  const isHowToPlayOpenRef = useRef(isHowToPlayOpen);
  isHowToPlayOpenRef.current = isHowToPlayOpen;
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;

  useTouchReset(touchRef, gameState.status, showTouchControls, isGameMenuOpen);

  // --- PAINT POP RUN & ROUND STATE ---
  const [gameMode, setGameMode] = useState<GameMode>('challenge');
  const gameModeRef = useRef<GameMode>('challenge');
  gameModeRef.current = gameMode;

  const deckRef = useRef<TargetSwatch[]>([]);
  const [targetSwatch, setTargetSwatch] = useState<TargetSwatch>(
    CURATED_SWATCHES[0],
  );
  const targetSwatchRef = useRef<TargetSwatch>(targetSwatch);
  targetSwatchRef.current = targetSwatch;

  const [pickedColor, setPickedColor] = useState<HslColor>(() =>
    createStartingPick(CURATED_SWATCHES[0]),
  );
  const pickedColorRef = useRef<HslColor>(pickedColor);
  pickedColorRef.current = pickedColor;

  const [hasMixedThisRound, setHasMixedThisRound] = useState(false);
  const [roundResult, setRoundResult] = useState<
    (MatchEvaluation & {streakBonus: number; totalAwarded: number}) | null
  >(null);
  const roundResultRef = useRef(roundResult);
  roundResultRef.current = roundResult;

  const [displayedPercent, setDisplayedPercent] = useState(0);
  const [visibleStarCount, setVisibleStarCount] = useState(0);
  const [wobbleTrigger, setWobbleTrigger] = useState(0);

  const [totalStars, setTotalStars] = useState(0);
  const totalStarsRef = useRef(0);
  totalStarsRef.current = totalStars;

  const [streak, setStreak] = useState(0);
  const streakRef = useRef(0);
  streakRef.current = streak;

  const [bestMatchInRun, setBestMatchInRun] = useState(0);
  const [roundsCompleted, setRoundsCompleted] = useState(0);
  const [personalBests, setPersonalBests] = useState<PersonalBests>(
    readPersonalBests,
  );

  const [mascotMood, setMascotMood] = useState<MascotMood>('wave');
  const [mascotBubble, setMascotBubble] = useState<string>('Hi!');
  const [mascotBounceKey, setMascotBounceKey] = useState(0);

  // High-frequency animation refs (60fps particle physics & roll-up timers)
  const confettiRef = useRef<ConfettiParticle[]>([]);
  const sparklesRef = useRef<AmbientSparkle[]>(
    createAmbientSparkles(viewport.width, viewport.height),
  );
  const rollUpRef = useRef<{
    active: boolean;
    elapsed: number;
    targetPct: number;
    targetStars: number;
    starsRevealed: number;
  }>({
    active: false,
    elapsed: 0,
    targetPct: 0,
    targetStars: 0,
    starsRevealed: 0,
  });
  const lastDragTickRef = useRef(0);
  const ambientTimeRef = useRef(0);

  // --- SYNC PLAYGROUND SAVE/RESUME STATE ---
  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  useEffect(() => {
    const canHandleBackKey =
      gameState.status !== 'START' || isGameMenuOpen || isHowToPlayOpen;
    (window as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status, isGameMenuOpen, isHowToPlayOpen]);

  // Win / lose stingers tied cleanly to gameState.status
  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
    } else if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    }
  }, [gameState.status]);

  // Input hook (keyboard + gamepad)
  const inputRef = useInput(studioCanvasRef, true, {
    width: viewport.width,
    height: viewport.height,
  });

  // Track Shift key (for Shift+Arrow brightness) and M key (quick mute toggle)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = true;
      if (
        (e.key === 'm' || e.key === 'M') &&
        !e.repeat &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        setIsMusicMuted((prevMusic) => {
          const nextMuted = !prevMusic;
          gameAudio.setMuted(nextMuted);
          setIsSfxMuted(nextMuted);
          return nextMuted;
        });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = false;
    };
    const onBlur = () => {
      shiftHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // --- PARTICLE SPAWNERS ---
  const spawnCelebrationBurst = useCallback(
    (intensity: 'medium' | 'big' | 'finale', accentColor?: string) => {
      const vw = viewportRef.current.width;
      const vh = viewportRef.current.height;
      const count = intensity === 'finale' ? 110 : intensity === 'big' ? 62 : 34;
      const palette = accentColor
        ? [accentColor, ...THEME.colors.confetti]
        : [...THEME.colors.confetti];

      const particles = confettiRef.current;
      for (let i = 0; i < count; i++) {
        const originX =
          intensity === 'finale'
            ? vw * (0.15 + Math.random() * 0.7)
            : vw * (0.3 + Math.random() * 0.4);
        const originY =
          intensity === 'finale'
            ? vh * (0.12 + Math.random() * 0.35)
            : vh * (0.35 + Math.random() * 0.2);
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const speed =
          (intensity === 'finale' ? 240 : 180) + Math.random() * 280;
        const kindRand = Math.random();
        const kind: ConfettiParticle['kind'] =
          kindRand < 0.24 ? 'star' : kindRand < 0.65 ? 'ribbon' : 'dot';
        const maxLife = 1.6 + Math.random() * 1.4;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 90,
          size: kind === 'star' ? 16 + Math.random() * 12 : 7 + Math.random() * 8,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 9,
          life: maxLife,
          maxLife,
          kind,
        });
      }
      if (particles.length > 220) {
        particles.splice(0, particles.length - 220);
      }
    },
    [],
  );

  // --- ROUND SWATCH SELECTION ---
  const pickSwatchForRound = useCallback((roundNumber: number): TargetSwatch => {
    if (deckRef.current.length === 0) {
      deckRef.current = shuffle([...CURATED_SWATCHES]);
    }
    const index = roundNumber - 1;
    if (index < deckRef.current.length) {
      return deckRef.current[index];
    }
    // Endless rounds beyond all 36 curated swatches mix procedural & fresh picks
    return generateProceduralSwatch(roundNumber);
  }, []);

  const prepareRound = useCallback(
    (roundNumber: number) => {
      const nextTarget = pickSwatchForRound(roundNumber);
      const startPick = createStartingPick(nextTarget);
      targetSwatchRef.current = nextTarget;
      pickedColorRef.current = startPick;
      setTargetSwatch(nextTarget);
      setPickedColor(startPick);
      setHasMixedThisRound(false);
      setRoundResult(null);
      roundResultRef.current = null;
      setDisplayedPercent(0);
      setVisibleStarCount(0);
      rollUpRef.current.active = false;
      setMascotMood('wave');
      setMascotBubble(roundNumber === 1 ? 'Hi!' : 'New color!');
      setMascotBounceKey((k) => k + 1);
    },
    [pickSwatchForRound],
  );

  // --- CENTRALIZED RUN START / RESET ---
  const startRun = useCallback(
    (level: number, score: number, mode: GameMode = 'challenge') => {
      const clampedLevel =
        mode === 'challenge'
          ? Math.min(Math.max(1, level), totalChallengeRounds)
          : Math.max(1, level);

      deckRef.current = shuffle([...CURATED_SWATCHES]);
      confettiRef.current = [];
      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedLevel;
      runWonRef.current = false;

      setGameMode(mode);
      gameModeRef.current = mode;
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);

      // Estimate prior stars gracefully if resuming mid-challenge
      const resumedStars =
        mode === 'challenge' && clampedLevel > 1
          ? Math.min((clampedLevel - 1) * 2, Math.floor(score / 450))
          : 0;
      setTotalStars(resumedStars);
      totalStarsRef.current = resumedStars;
      setStreak(0);
      streakRef.current = 0;
      setBestMatchInRun(0);
      setRoundsCompleted(clampedLevel - 1);

      prepareRound(clampedLevel);

      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level: clampedLevel,
        score,
      }));

      gameAudio.playConfirmSelect();
      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk, totalChallengeRounds, prepareRound],
  );

  // START and TRY AGAIN: honor persistenceEnabled & runWonRef per Playground save/resume contract
  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(
        gameStateRef.current.level,
        levelStartScoreRef.current,
        'challenge',
      );
    } else {
      startRun(1, 0, 'challenge');
    }
  }, [startRun, persistenceEnabled]);

  const startEndless = useCallback(() => {
    startRun(1, 0, 'endless');
  }, [startRun]);

  // PLAY AGAIN after VICTORY: always a fresh run from Level 1
  const resetGame = useCallback(() => {
    startRun(1, 0, gameModeRef.current);
  }, [startRun]);

  // --- PLAYGROUND SDK SCORE & LIFECYCLE REPORTING ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  // --- INTERACTION HANDLERS ---
  const triggerMixingState = useCallback(() => {
    setHasMixedThisRound(true);
    setMascotMood((prev) => {
      if (prev !== 'think') {
        setMascotBubble('Hmm...');
        setMascotBounceKey((k) => k + 1);
      }
      return 'think';
    });
    const now = performance.now();
    if (now - lastDragTickRef.current > 110) {
      lastDragTickRef.current = now;
      gameAudio.playHoverMicroTone();
    }
  }, []);

  const handleWheelChange = useCallback(
    (nextHue: number, nextSat: number) => {
      if (roundResultRef.current || isGameMenuOpenRef.current || isHowToPlayOpenRef.current) {
        return;
      }
      const next: HslColor = {
        h: nextHue,
        s: nextSat,
        l: pickedColorRef.current.l,
      };
      pickedColorRef.current = next;
      setPickedColor(next);
      triggerMixingState();
    },
    [triggerMixingState],
  );

  const handleLightnessChange = useCallback(
    (nextLightness: number) => {
      if (roundResultRef.current || isGameMenuOpenRef.current || isHowToPlayOpenRef.current) {
        return;
      }
      const next: HslColor = {
        h: pickedColorRef.current.h,
        s: pickedColorRef.current.s,
        l: nextLightness,
      };
      pickedColorRef.current = next;
      setPickedColor(next);
      triggerMixingState();
    },
    [triggerMixingState],
  );

  const handleCheckColor = useCallback(() => {
    if (
      gameStateRef.current.status !== 'PLAYING' ||
      roundResultRef.current ||
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current
    ) {
      return;
    }

    const evaluation = evaluateColorMatch(
      targetSwatchRef.current,
      pickedColorRef.current,
      assistOnRef.current,
    );

    const nextStreak = evaluation.stars >= 2 ? streakRef.current + 1 : 0;
    const streakBonusUnit = getConfig('streakBonusPerRound') as number;
    const streakBonus =
      nextStreak >= 2 ? Math.min(nextStreak - 1, 5) * streakBonusUnit : 0;
    const totalAwarded = evaluation.basePoints + streakBonus;

    const fullResult = {
      ...evaluation,
      streakBonus,
      totalAwarded,
    };

    roundResultRef.current = fullResult;
    setRoundResult(fullResult);
    setDisplayedPercent(0);
    setVisibleStarCount(0);

    const newTotalStars = totalStarsRef.current + evaluation.stars;
    totalStarsRef.current = newTotalStars;
    setTotalStars(newTotalStars);

    streakRef.current = nextStreak;
    setStreak(nextStreak);

    const nextScore = gameStateRef.current.score + totalAwarded;
    setGameState((prev) => ({
      ...prev,
      score: nextScore,
    }));

    setRoundsCompleted((c) => c + 1);
    setBestMatchInRun((prev) => Math.max(prev, evaluation.percent));

    // Persist personal bests
    setPersonalBests((prev) => {
      const updated: PersonalBests = {
        bestScore: Math.max(prev.bestScore, nextScore),
        bestMatch: Math.max(prev.bestMatch, evaluation.percent),
        bestStars: Math.max(prev.bestStars, newTotalStars),
      };
      savePersonalBests(updated);
      return updated;
    });

    // Launch match % counter roll-up & sequential star pop-ins
    rollUpRef.current = {
      active: true,
      elapsed: 0,
      targetPct: evaluation.percent,
      targetStars: evaluation.stars,
      starsRevealed: 0,
    };

    const twoStarCutoff = getConfig('twoStarThreshold') as number;
    if (evaluation.percent >= twoStarCutoff) {
      setMascotMood('cheer');
      setMascotBubble(
        evaluation.stars === 3
          ? nextStreak >= 3
            ? 'Rainbow Pro!'
            : 'Masterpiece!'
          : 'Yay! Great!',
      );
      setMascotBounceKey((k) => k + 1);
      if (evaluation.stars === 3) {
        gameAudio.playPowerupChime();
        spawnCelebrationBurst('big', hslToCss(targetSwatchRef.current.hsl));
      } else {
        gameAudio.playConfirmSelect();
        spawnCelebrationBurst('medium', hslToCss(targetSwatchRef.current.hsl));
      }
    } else {
      setMascotMood('oops');
      setMascotBubble(evaluation.stars === 1 ? 'So close!' : 'Oops!');
      setMascotBounceKey((k) => k + 1);
      setWobbleTrigger((w) => w + 1);
      if (evaluation.stars === 0) {
        gameAudio.playRetroJump();
      } else {
        gameAudio.playErrorBuzz();
      }
    }
  }, [spawnCelebrationBurst]);

  const handleNextRound = useCallback(() => {
    if (
      gameStateRef.current.status !== 'PLAYING' ||
      !roundResultRef.current ||
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current
    ) {
      return;
    }

    const currentRound = gameStateRef.current.level;
    if (
      gameModeRef.current === 'challenge' &&
      currentRound >= totalChallengeRounds
    ) {
      // End final level directly with VICTORY or GAME_OVER (never LEVEL_COMPLETE, never advance past final level)
      if (totalStarsRef.current >= minStarsToWin) {
        spawnCelebrationBurst('finale');
        setGameState((prev) => ({
          ...prev,
          status: 'VICTORY',
        }));
      } else {
        setGameState((prev) => ({
          ...prev,
          status: 'GAME_OVER',
        }));
      }
      return;
    }

    const nextRound = currentRound + 1;
    gameAudio.playCrispClick();
    if (streakRef.current >= 3) {
      gameAudio.playLevelUpStinger();
    }
    prepareRound(nextRound);
    setGameState((prev) => ({
      ...prev,
      level: nextRound,
    }));
  }, [
    totalChallengeRounds,
    minStarsToWin,
    prepareRound,
    spawnCelebrationBurst,
  ]);

  const handleCheckRef = useRef(handleCheckColor);
  handleCheckRef.current = handleCheckColor;
  const handleNextRef = useRef(handleNextRound);
  handleNextRef.current = handleNextRound;

  // --- FIXED-STEP UPDATE (60fps animations + keyboard wheel fine-tuning) ---
  const update = (deltaTime: number) => {
    ambientTimeRef.current += deltaTime;

    // Update celebratory confetti particles (keep animating on victory screen too!)
    const particles = confettiRef.current;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= deltaTime;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 380 * deltaTime;
      p.vx *= 1 - Math.min(0.6, 0.8 * deltaTime);
      p.x += p.vx * deltaTime;
      p.y += p.vy * deltaTime;
      p.rotation += p.vRot * deltaTime;
    }

    // Pause active game logic when menus are open or not playing
    if (
      gameStateRef.current.status !== 'PLAYING' ||
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current
    ) {
      return;
    }

    // Smooth match percentage roll-up & sequential star pop-in chimes
    const roll = rollUpRef.current;
    if (roll.active) {
      roll.elapsed += deltaTime;
      const pctProgress = clamp(roll.elapsed / 0.48, 0, 1);
      const eased = 1 - Math.pow(1 - pctProgress, 3);
      const shownPct = Math.round(eased * roll.targetPct);
      setDisplayedPercent(shownPct);

      if (roll.elapsed >= 0.35 && roll.starsRevealed < roll.targetStars) {
        const expectedStars = Math.min(
          roll.targetStars,
          Math.floor((roll.elapsed - 0.35) / 0.16) + 1,
        );
        if (expectedStars > roll.starsRevealed) {
          roll.starsRevealed = expectedStars;
          setVisibleStarCount(expectedStars);
          gameAudio.playCoinPickup();
        }
      }

      if (pctProgress >= 1 && roll.starsRevealed >= roll.targetStars) {
        roll.active = false;
      }
    }

    // Keyboard controls active every frame on every device
    const input = inputRef.current;
    if (!input) return;

    if (!roundResultRef.current) {
      const hueInput =
        (input.actions.right ? 1 : 0) - (input.actions.left ? 1 : 0);
      const vertInput =
        (input.actions.up ? 1 : 0) - (input.actions.down ? 1 : 0);

      if (hueInput !== 0 || vertInput !== 0) {
        const cur = pickedColorRef.current;
        const minL = getConfig('minLightness') as number;
        const maxL = getConfig('maxLightness') as number;
        let nextH = cur.h;
        let nextS = cur.s;
        let nextL = cur.l;

        if (hueInput !== 0) {
          nextH =
            (cur.h +
              hueInput * (getConfig('keyHueSpeedDegPerSec') as number) * deltaTime +
              360) %
            360;
        }
        if (vertInput !== 0) {
          if (shiftHeldRef.current) {
            nextL = clamp(
              cur.l +
                vertInput * (getConfig('keyLightSpeedPerSec') as number) * deltaTime,
              minL,
              maxL,
            );
          } else {
            nextS = clamp(
              cur.s +
                vertInput * (getConfig('keySatSpeedPerSec') as number) * deltaTime,
              0,
              100,
            );
          }
        }

        const updated: HslColor = {h: nextH, s: nextS, l: nextL};
        pickedColorRef.current = updated;
        setPickedColor(updated);
        triggerMixingState();
      }
    }

    // Edge-trigger Enter / Space to Save & Check or advance to Next Round
    const confirmPressed = input.actions.confirm;
    if (confirmPressed && !lastConfirmRef.current) {
      const activeEl = document.activeElement;
      const focusedOnButton =
        activeEl instanceof HTMLButtonElement ||
        activeEl?.closest?.('button') != null;
      if (!focusedOnButton) {
        if (!roundResultRef.current) {
          handleCheckRef.current();
        } else {
          handleNextRef.current();
        }
      }
    }
    lastConfirmRef.current = confirmPressed;
  };

  // --- FULL-VIEWPORT STUDIO BACKDROP & CELEBRATION CANVAS DRAW ---
  const draw = (ctx: CanvasRenderingContext2D) => {
    const w = Math.max(1, viewportRef.current.width);
    const h = Math.max(1, viewportRef.current.height);
    prepareCanvas(ctx, w, h);
    ctx.clearRect(0, 0, w, h);

    // 1. Draw sunlit studio_backdrop with cover framing preserving exact original aspect ratio (1376/768)
    const bgImg = assets['studio_backdrop'];
    const bgAspect = getConfig('assetStudioBackdropAspectRatio') as number;
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      const viewAspect = w / h;
      let drawW = w;
      let drawH = h;
      let drawX = 0;
      let drawY = 0;
      if (viewAspect > bgAspect) {
        drawW = w;
        drawH = w / bgAspect;
        drawY = (h - drawH) / 2;
      } else {
        drawH = h;
        drawW = h * bgAspect;
        drawX = (w - drawW) / 2;
      }
      ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#FFF4E2');
      grad.addColorStop(1, THEME.colors.backdropFallback);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Soft floating studio sunlit sparkles (very subtle, zero visual clutter)
    const t = ambientTimeRef.current;
    const sparkles = sparklesRef.current;
    for (let i = 0; i < sparkles.length; i++) {
      const sp = sparkles[i];
      const sx = ((sp.x + Math.sin(t * 0.35 + sp.phase) * 18) % w + w) % w;
      const sy = ((sp.y + Math.cos(t * 0.28 + sp.phase) * 14) % h + h) % h;
      const alpha = 0.12 + 0.1 * Math.sin(t * sp.speed + sp.phase);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0, sp.r), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Draw celebratory rainbow confetti & gold_star_badge particles
    const starAspect = getConfig('assetGoldStarAspectRatio') as number;
    const particles = confettiRef.current;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = clamp(p.life / Math.min(0.6, p.maxLife), 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.kind === 'star') {
        const sh = p.size;
        const sw = sh * starAspect;
        drawAsset(
          ctx,
          assets['gold_star_badge'],
          -sw / 2,
          -sh / 2,
          sw,
          sh,
          (fctx) => {
            fctx.fillStyle = THEME.colors.gold;
            fctx.beginPath();
            fctx.arc(0, 0, Math.max(0, sh * 0.42), 0, Math.PI * 2);
            fctx.fill();
          },
        );
      } else if (p.kind === 'ribbon') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.65, -p.size * 0.32, p.size * 1.3, p.size * 0.64);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0, p.size * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  // Ref-cached 60fps loop (empty dependency array per operational constraints)
  const updateRef = useRef(update);
  const drawRef = useRef(draw);
  updateRef.current = update;
  drawRef.current = draw;

  useEffect(() => {
    let raf = 0;
    const loop = (time: number) => {
      // --- GLOBAL PAUSE / ESCAPE LOGIC ---
      if (inputRef.current) {
        const cancelPressed = inputRef.current.actions.cancel;
        if (cancelPressed && !lastCancelRef.current) {
          const currentStatus = gameStateRef.current.status;
          if (isHowToPlayOpenRef.current) {
            setIsHowToPlayOpen(false);
          } else if (currentStatus === 'PLAYING') {
            setIsGameMenuOpen((open) => !open);
          } else if (currentStatus === 'START') {
            exitChat({}).catch(() => {});
          } else if (
            ['GAME_OVER', 'VICTORY', 'LEVEL_COMPLETE'].includes(currentStatus)
          ) {
            setGameState((prev) => ({...prev, status: 'START'}));
          }
        }
        lastCancelRef.current = cancelPressed;
      }

      stepperRef.current?.(time, (dt) => updateRef.current(dt));

      const ctx = studioCanvasRef.current?.getContext('2d');
      if (ctx) drawRef.current(ctx);

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // --- DERIVED DISPLAY VALUES ---
  const isWideLayout =
    viewport.width >= 680 || viewport.width > viewport.height * 1.15;
  const isShortLandscape = viewport.height <= 450;

  const isMusicPlaying =
    assetsReady &&
    (gameState.status === 'START' || gameState.status === 'PLAYING');

  const mascotImageUrl = useMemo(() => {
    switch (mascotMood) {
      case 'think':
        return ASSETS_MANIFEST.mascot_think;
      case 'cheer':
        return ASSETS_MANIFEST.mascot_cheer;
      case 'oops':
        return ASSETS_MANIFEST.mascot_oops;
      default:
        return ASSETS_MANIFEST.mascot_wave;
    }
  }, [mascotMood]);

  const targetCss = hslToCss(targetSwatch.hsl);
  const pickedCss = hslToCss(pickedColor);

  const isLastChallengeRound =
    gameMode === 'challenge' && gameState.level >= totalChallengeRounds;

  const showTips = getConfig('showColorHints') as boolean;

  const toggleMusic = () => {
    gameAudio.playCrispClick();
    setIsMusicMuted((prev) => !prev);
  };

  const toggleSfx = () => {
    const nextMuted = gameAudio.toggleMute();
    setIsSfxMuted(nextMuted);
    if (!nextMuted) gameAudio.playCrispClick();
  };

  const quitToTitle = () => {
    gameAudio.playCrispClick();
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setGameState((prev) => ({...prev, status: 'START'}));
  };

  // --- RENDER ---
  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden touch-none flex flex-col select-none"
      style={{
        fontFamily: THEME.fontBody,
        backgroundColor: THEME.colors.backdropFallback,
        color: THEME.colors.inkDark,
      }}>
      {/* Thematic Google Font & custom toybox animations */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@600;700;800;900&display=swap');
        .font-display { font-family: ${THEME.fontDisplay}; }
        @keyframes pipPop {
          0% { transform: scale(0.86) translateY(8px) rotate(-3deg); }
          55% { transform: scale(1.07) translateY(-5px) rotate(2deg); }
          100% { transform: scale(1) translateY(0) rotate(0deg); }
        }
        @keyframes pipFloat {
          0%, 100% { transform: translateY(0px) rotate(-1deg); }
          50% { transform: translateY(-4px) rotate(1.5deg); }
        }
        @keyframes pipOopsWobble {
          0% { transform: rotate(0deg); }
          20% { transform: rotate(-9deg) scale(1.03); }
          45% { transform: rotate(8deg) scale(1.03); }
          70% { transform: rotate(-5deg); }
          100% { transform: rotate(0deg); }
        }
        @keyframes cardWobble {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px) rotate(-1deg); }
          45% { transform: translateX(6px) rotate(1deg); }
          70% { transform: translateX(-3px); }
        }
        @keyframes starPopIn {
          0% { transform: scale(0.2) rotate(-25deg); opacity: 0; }
          65% { transform: scale(1.22) rotate(8deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes pulseGlow {
          0%, 100% { box-shadow: 0 5px 0 #15803D, 0 8px 18px rgba(34,197,94,0.32); }
          50% { box-shadow: 0 5px 0 #15803D, 0 8px 26px rgba(34,197,94,0.58); }
        }
        .animate-pip-pop { animation: pipPop 0.38s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        .animate-pip-float { animation: pipFloat 2.8s ease-in-out infinite; }
        .animate-pip-oops { animation: pipOopsWobble 0.55s ease-in-out; }
        .animate-card-wobble { animation: cardWobble 0.45s ease-in-out; }
        .animate-star-pop { animation: starPopIn 0.36s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        .animate-pulse-save { animation: pulseGlow 1.9s ease-in-out infinite; }
      `}</style>

      {/* Full-viewport studio backdrop + celebratory confetti canvas */}
      <canvas
        ref={studioCanvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none z-0"
      />

      {/* Loading overlay while assets preload */}
      {!assetsReady && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#FFF9F0] text-[#432818]">
          <div className="font-display text-2xl font-bold animate-bounce">
            Mixing Paint...
          </div>
        </div>
      )}

      {/* Studio Background Music */}
      <BackgroundMusic
        url={BACKGROUND_MUSIC_URL}
        isPlaying={isMusicPlaying}
        isMuted={isMusicMuted}
        volume={getConfig('defaultMusicVolume') as number}
      />

      {/* --- COMPACT TOP HUD HEADER (Menu button exclusively top-right) --- */}
      {assetsReady && gameState.status === 'PLAYING' && (
        <header className="relative z-20 w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 shrink-0">
          {/* Left Readout Pills */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {/* Round Badge */}
            <div className="flex items-center gap-1 bg-[#FFF9F0]/95 border-2 border-[#E8B87D] rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-[#432818] shadow-sm whitespace-nowrap">
              <span className="max-[400px]:hidden text-[#7C5A43]">
                {gameMode === 'challenge' ? 'Round' : 'Endless'}
              </span>
              <span className="font-display text-[#E54B4B]">
                {gameMode === 'challenge'
                  ? `${gameState.level}/${totalChallengeRounds}`
                  : `#${gameState.level}`}
              </span>
            </div>

            {/* Stars Pill */}
            <div className="flex items-center gap-1 bg-[#FFF9F0]/95 border-2 border-[#FFB800] rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-[#432818] shadow-sm whitespace-nowrap">
              <img
                src={ASSETS_MANIFEST.gold_star_badge}
                alt="Star"
                className="w-4 h-4 object-contain shrink-0"
              />
              <span>
                {gameMode === 'challenge'
                  ? `${totalStars}/${minStarsToWin}`
                  : totalStars}
              </span>
            </div>

            {/* Score Pill */}
            <div className="flex items-center gap-1 bg-[#FFF9F0]/95 border-2 border-[#14B8A6] rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-[#432818] shadow-sm whitespace-nowrap">
              <span className="max-[400px]:hidden text-[#0F766E]">Pts</span>
              <span className="font-display text-[#0F766E]">
                {gameState.score.toLocaleString()}
              </span>
            </div>

            {/* Rainbow Streak Pill */}
            {streak >= 2 && (
              <div
                className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-white shadow-sm whitespace-nowrap border-2 border-white"
                style={{
                  background:
                    'linear-gradient(90deg, #FF6B6B, #FFB800, #22C55E, #38BDF8, #A855F7)',
                }}>
                <Zap size={12} className="shrink-0" />
                <span>x{streak}</span>
              </div>
            )}
          </div>

          {/* Right Exclusive Corner: Persistent Game Menu Button */}
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setIsGameMenuOpen(true);
            }}
            aria-label="Open Studio Menu"
            className="shrink-0 flex items-center gap-1.5 bg-[#FFF9F0] hover:bg-[#FFEED6] active:scale-95 text-[#432818] border-2 border-[#C48445] border-b-4 rounded-full px-3 py-1 min-h-[36px] text-xs font-extrabold shadow transition-transform cursor-pointer">
            <Menu size={16} />
            <span>Menu</span>
          </button>
        </header>
      )}

      {/* --- MAIN STUDIO EASEL PLAYBOARD --- */}
      {assetsReady && (
        <main className="relative z-10 flex-1 w-full min-h-0 flex items-center justify-center px-2 sm:px-4 pb-2 sm:pb-3 pt-0.5 overflow-hidden">
          {gameState.status === 'PLAYING' && (
            <div
              className={`bg-[#FFF9F0]/95 border-[4px] border-[#E8B87D] rounded-[26px] shadow-[0_10px_30px_rgba(116,66,24,0.18)] flex overflow-hidden ${
                isWideLayout
                  ? 'w-full max-w-[900px] h-full max-h-[540px] flex-row items-stretch gap-3 sm:gap-5 p-2.5 sm:p-4'
                  : 'w-full max-w-[450px] h-full max-h-[750px] flex-col justify-between gap-2 p-2.5 sm:p-3.5'
              }`}>
              {/* ============================================================
                  WIDE / LANDSCAPE 2-COLUMN EASEL LAYOUT
                 ============================================================ */}
              {isWideLayout ? (
                <>
                  {/* Left Column: Swatches + Result Meter + Corner Pip */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    {/* Side-by-Side Swatches Card */}
                    <div
                      key={wobbleTrigger}
                      className={`bg-white/90 border-2 border-[#F0D3AE] rounded-2xl p-2 sm:p-2.5 shadow-inner ${
                        wobbleTrigger > 0 && roundResult && roundResult.stars < 2
                          ? 'animate-card-wobble'
                          : ''
                      }`}>
                      <div className="grid grid-cols-2 gap-2">
                        {/* Target Swatch (pure unobstructed colour fill; labels cleanly outside) */}
                        <div className="flex flex-col gap-1 min-w-0">
                          <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#7C5A43] text-center">
                            Target Colour
                          </span>
                          <div
                            role="img"
                            aria-label={`Target Colour: ${targetSwatch.name}`}
                            className={`w-full rounded-2xl border-[3px] border-white ring-1 ring-[#E8B87D]/50 transition-colors ${
                              isShortLandscape ? 'h-14' : 'h-20 sm:h-24'
                            }`}
                            style={{
                              backgroundColor: targetCss,
                              boxShadow: '0 3px 8px rgba(67,40,24,0.14)',
                            }}
                          />
                          <span className="font-display font-bold text-xs sm:text-sm text-[#432818] text-center leading-tight truncate px-1">
                            {targetSwatch.name}
                          </span>
                        </div>

                        {/* Live Preview Swatch (pure unobstructed colour fill; labels cleanly outside) */}
                        <div className="flex flex-col gap-1 min-w-0">
                          <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#7C5A43] text-center">
                            Your Colour
                          </span>
                          <div
                            role="img"
                            aria-label="Your Colour"
                            className={`w-full rounded-2xl border-[3px] border-white ring-1 ring-[#E8B87D]/50 transition-colors ${
                              isShortLandscape ? 'h-14' : 'h-20 sm:h-24'
                            }`}
                            style={{
                              backgroundColor: pickedCss,
                              boxShadow: '0 3px 8px rgba(67,40,24,0.14)',
                            }}
                          />
                          <span className="font-display font-bold text-xs sm:text-sm text-[#7C5A43] text-center leading-tight truncate px-1">
                            {roundResult
                              ? `${displayedPercent}% Match!`
                              : hasMixedThisRound
                              ? 'Looking good!'
                              : 'Spin & mix!'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Result Meter Banner OR Helpful Studio Status */}
                    {roundResult ? (
                      <div className="bg-[#FFF4DF] border-2 border-[#FFB800] rounded-2xl px-3 py-2 flex flex-col gap-1 shadow-sm">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {[1, 2, 3].map((slot) => {
                              const earned = visibleStarCount >= slot;
                              return (
                                <img
                                  key={slot}
                                  src={ASSETS_MANIFEST.gold_star_badge}
                                  alt={earned ? 'Gold Star' : 'Empty Star'}
                                  className={`w-6 h-6 sm:w-7 sm:h-7 object-contain transition-all ${
                                    earned
                                      ? 'animate-star-pop opacity-100'
                                      : 'opacity-25 grayscale'
                                  }`}
                                />
                              );
                            })}
                          </div>
                          <div className="font-display text-base sm:text-lg font-bold text-[#432818]">
                            {displayedPercent}%{' '}
                            <span className="text-xs sm:text-sm text-[#15803D]">
                              +{roundResult.totalAwarded}
                            </span>
                          </div>
                        </div>

                        {/* Animated Match Bar */}
                        <div className="w-full h-2.5 bg-[#EBD6BC] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-150"
                            style={{
                              width: `${displayedPercent}%`,
                              background:
                                displayedPercent >= 75
                                  ? 'linear-gradient(90deg, #22C55E, #FFB800)'
                                  : 'linear-gradient(90deg, #FB923C, #FF6B6B)',
                            }}
                          />
                        </div>

                        {showTips && (
                          <p className="text-[11px] sm:text-xs font-bold text-[#6B4630] leading-snug">
                            {roundResult.tip}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="bg-white/75 border-2 border-dashed border-[#E8B87D] rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-[#7C5A43]">
                        <span>
                          {assistOn
                            ? `Hint: Look near the gold rim arc (${targetSwatch.family})!`
                            : isMobile
                            ? 'Drag the wheel & brightness bar to match!'
                            : 'Spin the colour wheel & slide brightness to match!'}
                        </span>
                        {!showTouchControls && (
                          <span className="hidden md:inline-block shrink-0 text-[10px] bg-[#FFF4DF] border border-[#E8B87D] rounded-lg px-1.5 py-0.5 text-[#7C5A43]">
                            Arrows / Enter
                          </span>
                        )}
                      </div>
                    )}

                    {/* Bottom-Left Corner Companion: Pip */}
                    <div className="flex items-end gap-2.5 pt-0.5 min-h-0">
                      <div
                        key={mascotBounceKey}
                        className={`shrink-0 flex items-end justify-center ${
                          mascotMood === 'oops'
                            ? 'animate-pip-oops'
                            : 'animate-pip-pop'
                        }`}>
                        <img
                          src={mascotImageUrl}
                          alt="Pip the artist buddy"
                          className={`object-contain drop-shadow-md ${
                            isShortLandscape
                              ? 'h-[82px] w-auto'
                              : 'h-[115px] sm:h-[132px] w-auto'
                          } ${mascotMood === 'wave' ? 'animate-pip-float' : ''}`}
                        />
                      </div>

                      {/* Pip's Speech Bubble */}
                      <div className="mb-3 bg-white border-2 border-[#E8B87D] rounded-2xl rounded-bl-sm px-3 py-1.5 shadow-sm max-w-[200px]">
                        <div className="font-display font-bold text-sm sm:text-base text-[#432818] leading-tight">
                          {mascotBubble}
                        </div>
                        <div className="text-[10px] sm:text-xs font-bold text-[#7C5A43]">
                          {roundResult
                            ? roundResult.stars >= 2
                              ? 'Pip loves your mix!'
                              : 'You got this next try!'
                            : hasMixedThisRound
                            ? 'Tap Save & Check!'
                            : 'Match Pip’s paint!'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Interactive Colour Wheel + Brightness Slider + Save/Next CTA */}
                  <div className="flex-1 min-w-0 flex flex-col items-center justify-between gap-2 bg-white/65 border-2 border-[#F0D3AE] rounded-2xl p-2.5 sm:p-3">
                    <div className="flex-1 w-full min-h-0 flex items-center justify-center">
                      <ColorWheelControl
                        color={pickedColor}
                        targetColor={targetSwatch.hsl}
                        disabled={Boolean(roundResult)}
                        showTargetPin={Boolean(roundResult)}
                        assistOn={assistOn}
                        usingTouch={showTouchControls}
                        onChange={handleWheelChange}
                      />
                    </div>

                    <div className="w-full shrink-0 px-1">
                      <BrightnessSlider
                        color={pickedColor}
                        targetLightness={targetSwatch.hsl.l}
                        disabled={Boolean(roundResult)}
                        showTargetPin={Boolean(roundResult)}
                        onChange={handleLightnessChange}
                      />
                    </div>

                    <div className="w-full shrink-0">
                      {!roundResult ? (
                        <button
                          type="button"
                          onClick={handleCheckColor}
                          className={`w-full min-h-[48px] rounded-full font-display font-bold text-base sm:text-lg text-white bg-[#22C55E] hover:bg-[#16A34A] border-2 border-white border-b-4 border-b-[#15803D] active:translate-y-0.5 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer ${
                            hasMixedThisRound ? 'animate-pulse-save' : 'shadow-md'
                          }`}>
                          <Sparkles size={19} />
                          <span>Save &amp; Check</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleNextRound}
                          className="w-full min-h-[48px] rounded-full font-display font-bold text-base sm:text-lg text-white bg-[#FF6B6B] hover:bg-[#F05252] border-2 border-white border-b-4 border-b-[#C83737] shadow-md active:translate-y-0.5 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer">
                          <Play size={19} />
                          <span>
                            {isLastChallengeRound ? 'See Studio Results!' : 'Next Round'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                /* ============================================================
                   PORTRAIT MODE STUDIO FRAME (Classic Vertical Toy Easel)
                   ============================================================ */
                <>
                  {/* Upper Zone: Target Colour & Your Mix Side-by-Side */}
                  <div
                    key={wobbleTrigger}
                    className={`shrink-0 bg-white/90 border-2 border-[#F0D3AE] rounded-2xl p-2 shadow-inner flex flex-col gap-1.5 ${
                      wobbleTrigger > 0 && roundResult && roundResult.stars < 2
                        ? 'animate-card-wobble'
                        : ''
                    }`}>
                    <div className="grid grid-cols-2 gap-2">
                      {/* Target Swatch (pure unobstructed colour fill; labels cleanly outside) */}
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#7C5A43] text-center">
                          Target Colour
                        </span>
                        <div
                          role="img"
                          aria-label={`Target Colour: ${targetSwatch.name}`}
                          className="w-full h-14 sm:h-20 rounded-2xl border-[3px] border-white ring-1 ring-[#E8B87D]/50 transition-colors"
                          style={{
                            backgroundColor: targetCss,
                            boxShadow: '0 3px 8px rgba(67,40,24,0.14)',
                          }}
                        />
                        <span className="font-display font-bold text-xs sm:text-sm text-[#432818] text-center leading-tight truncate px-0.5 pt-0.5">
                          {targetSwatch.name}
                        </span>
                      </div>

                      {/* Live Preview Swatch (pure unobstructed colour fill; labels cleanly outside) */}
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#7C5A43] text-center">
                          Your Colour
                        </span>
                        <div
                          role="img"
                          aria-label="Your Colour"
                          className="w-full h-14 sm:h-20 rounded-2xl border-[3px] border-white ring-1 ring-[#E8B87D]/50 transition-colors"
                          style={{
                            backgroundColor: pickedCss,
                            boxShadow: '0 3px 8px rgba(67,40,24,0.14)',
                          }}
                        />
                        <span className="font-display font-bold text-xs sm:text-sm text-[#7C5A43] text-center leading-tight truncate px-0.5 pt-0.5">
                          {roundResult
                            ? `${displayedPercent}% Match!`
                            : hasMixedThisRound
                            ? 'Nice mix!'
                            : 'Drag wheel!'}
                        </span>
                      </div>
                    </div>

                    {/* Inline Result Bar when Checked */}
                    {roundResult && (
                      <div className="bg-[#FFF4DF] border border-[#FFB800] rounded-xl px-2.5 py-1.5 flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1">
                            {[1, 2, 3].map((slot) => {
                              const earned = visibleStarCount >= slot;
                              return (
                                <img
                                  key={slot}
                                  src={ASSETS_MANIFEST.gold_star_badge}
                                  alt={earned ? 'Gold Star' : 'Empty Star'}
                                  className={`w-5 h-5 object-contain ${
                                    earned
                                      ? 'animate-star-pop opacity-100'
                                      : 'opacity-25 grayscale'
                                  }`}
                                />
                              );
                            })}
                          </div>
                          <span className="font-display text-sm font-bold text-[#432818]">
                            {displayedPercent}%{' '}
                            <span className="text-xs text-[#15803D]">
                              +{roundResult.totalAwarded} pts
                            </span>
                          </span>
                        </div>
                        <div className="w-full h-2 bg-[#EBD6BC] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-150"
                            style={{
                              width: `${displayedPercent}%`,
                              background:
                                displayedPercent >= 75
                                  ? 'linear-gradient(90deg, #22C55E, #FFB800)'
                                  : 'linear-gradient(90deg, #FB923C, #FF6B6B)',
                            }}
                          />
                        </div>
                        {showTips && (
                          <p className="text-[11px] font-bold text-[#6B4630] leading-tight">
                            {roundResult.tip}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Middle Zone: Generous Interactive Colour Wheel + Brightness Slider */}
                  <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1.5 px-1">
                    <div className="flex-1 w-full min-h-0 flex items-center justify-center">
                      <ColorWheelControl
                        color={pickedColor}
                        targetColor={targetSwatch.hsl}
                        disabled={Boolean(roundResult)}
                        showTargetPin={Boolean(roundResult)}
                        assistOn={assistOn}
                        usingTouch={showTouchControls}
                        onChange={handleWheelChange}
                      />
                    </div>
                    <div className="w-full shrink-0">
                      <BrightnessSlider
                        color={pickedColor}
                        targetLightness={targetSwatch.hsl.l}
                        disabled={Boolean(roundResult)}
                        showTargetPin={Boolean(roundResult)}
                        onChange={handleLightnessChange}
                      />
                    </div>
                  </div>

                  {/* Lower Zone: Corner Pip (bottom-left) + Chunky Save/Next Button (right) */}
                  <div className="shrink-0 flex items-end justify-between gap-2.5 pt-0.5">
                    {/* Pip cleanly nestled bottom-left, never overlapping controls */}
                    <div className="relative flex items-end shrink-0">
                      <div
                        key={mascotBounceKey}
                        className={
                          mascotMood === 'oops'
                            ? 'animate-pip-oops'
                            : 'animate-pip-pop'
                        }>
                        <img
                          src={mascotImageUrl}
                          alt="Pip the artist buddy"
                          className={`h-[92px] sm:h-[108px] w-auto object-contain drop-shadow-md ${
                            mascotMood === 'wave' ? 'animate-pip-float' : ''
                          }`}
                        />
                      </div>
                      <span className="absolute -top-2 left-14 sm:left-16 bg-white border-2 border-[#E8B87D] rounded-full px-2 py-0.5 font-display text-[11px] font-bold text-[#432818] shadow-sm whitespace-nowrap pointer-events-none">
                        {mascotBubble}
                      </span>
                    </div>

                    {/* Prominent Save & Check / Next Round Pill Button */}
                    <div className="flex-1 flex flex-col justify-end pb-1">
                      {!roundResult ? (
                        <button
                          type="button"
                          onClick={handleCheckColor}
                          className={`w-full min-h-[54px] rounded-full font-display font-bold text-base sm:text-lg text-white bg-[#22C55E] hover:bg-[#16A34A] border-2 border-white border-b-4 border-b-[#15803D] active:translate-y-0.5 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            hasMixedThisRound ? 'animate-pulse-save' : 'shadow-md'
                          }`}>
                          <Sparkles size={19} />
                          <span>Save &amp; Check</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleNextRound}
                          className="w-full min-h-[54px] rounded-full font-display font-bold text-base sm:text-lg text-white bg-[#FF6B6B] hover:bg-[#F05252] border-2 border-white border-b-4 border-b-[#C83737] shadow-md active:translate-y-0.5 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer">
                          <Play size={19} />
                          <span>
                            {isLastChallengeRound ? 'See Results!' : 'Next Round'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </main>
      )}

      {/* =====================================================================
          TITLE / START OVERLAY (Only shown when !autoStartPending && assetsReady)
         ===================================================================== */}
      {gameState.status === 'START' &&
        !autoStartPending &&
        assetsReady &&
        !isHowToPlayOpen && (
          <MenuOverlay tone="neutral" zIndex={40}>
            <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFF9F0] border-4 border-[#E8B87D] rounded-3xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl text-[#432818]">
              {/* Header Logo + Palette Emblem + Waving Pip */}
              <div className="flex items-center justify-center gap-3 w-full">
                <img
                  src={ASSETS_MANIFEST.paint_palette_icon}
                  alt="Paint Palette"
                  className="w-14 h-14 [@media(max-height:450px)]:w-10 [@media(max-height:450px)]:h-10 object-contain drop-shadow-md shrink-0"
                />
                <div className="flex flex-col items-center">
                  <h1 className="font-display text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-bold leading-tight text-center text-[#E54B4B] drop-shadow-[0_2px_0_#FFFFFF]">
                    Paint Pop
                  </h1>
                  <span className="text-xs font-extrabold tracking-wide uppercase text-[#0F766E]">
                    Kids Art Studio
                  </span>
                </div>
                <img
                  src={ASSETS_MANIFEST.mascot_wave}
                  alt="Pip waving"
                  className="h-16 w-auto [@media(max-height:450px)]:h-12 object-contain drop-shadow-md shrink-0 animate-pip-float"
                />
              </div>

              {/* Concise Hook */}
              <p className="text-sm [@media(max-height:450px)]:text-xs font-bold text-[#6B4630] text-center line-clamp-2 max-w-xs">
                Spin the rainbow colour wheel and match bright swatches with
                Pip! Earn {minStarsToWin}+ stars in {totalChallengeRounds} rounds
                to win the Master Painter ribbon!
              </p>

              {/* Primary CTA always ABOVE secondary controls */}
              <button
                type="button"
                onClick={initGame}
                autoFocus
                data-testid="start-button"
                className="w-full min-h-[48px] bg-[#22C55E] hover:bg-[#16A34A] text-white font-display font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm px-5 py-2.5 [@media(max-height:450px)]:py-2 rounded-full border-2 border-white border-b-4 border-b-[#15803D] shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer">
                <Play size={20} />
                <span>Play {totalChallengeRounds}-Round Challenge</span>
              </button>

              {/* Secondary Mode & Guide Buttons */}
              <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
                <button
                  type="button"
                  onClick={startEndless}
                  className="min-h-[48px] bg-[#A855F7] hover:bg-[#9333EA] text-white font-display font-bold text-sm sm:text-base [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl border-2 border-white border-b-4 border-b-[#7E22CE] shadow active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer">
                  <Sparkles size={17} />
                  <span>Endless Studio</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsHowToPlayOpen(true);
                  }}
                  className="min-h-[48px] bg-[#FFB800] hover:bg-[#F59E0B] text-[#432818] font-display font-bold text-sm sm:text-base [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl border-2 border-white border-b-4 border-b-[#D97706] shadow active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer">
                  <HelpCircle size={17} />
                  <span>How to Play</span>
                </button>
              </div>

              <PWAInstallButton />

              {/* Personal Bests (hidden on short landscape phones to guarantee zero scroll) */}
              {personalBests.bestScore > 0 && (
                <div className="w-full [@media(max-height:450px)]:hidden bg-white/85 border-2 border-[#F0D3AE] rounded-2xl px-3 py-2 flex items-center justify-around text-xs font-extrabold text-[#6B4630]">
                  <div className="flex items-center gap-1">
                    <Trophy size={14} className="text-[#D97706]" />
                    <span>Best: {personalBests.bestScore.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <img
                      src={ASSETS_MANIFEST.gold_star_badge}
                      alt="Best Stars"
                      className="w-4 h-4 object-contain"
                    />
                    <span>Top Match: {personalBests.bestMatch}%</span>
                  </div>
                </div>
              )}
            </div>
          </MenuOverlay>
        )}

      {/* =====================================================================
          GAME MENU / PAUSE OVERLAY (Mandatory checklist from html_shared_features)
         ===================================================================== */}
      {isGameMenuOpen && gameState.status === 'PLAYING' && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFF9F0] border-4 border-[#E8B87D] rounded-3xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl text-[#432818]">
            <h2 className="font-display text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-bold leading-tight text-[#432818]">
              Studio Menu
            </h2>

            {/* ONLY Resume is full-width */}
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] bg-[#22C55E] hover:bg-[#16A34A] text-white font-display font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-full border-2 border-white border-b-4 border-b-[#15803D] shadow active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer">
              <Play size={19} />
              <span>Resume</span>
            </button>

            {/* ALL Secondary Controls in a 2-column grid (3 rows total -> 4 rows incl. Resume) */}
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsGameMenuOpen(false);
                  startRun(
                    gameStateRef.current.level,
                    levelStartScoreRef.current,
                    gameModeRef.current,
                  );
                }}
                className="min-h-[48px] bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-display font-bold text-sm [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl border-2 border-white border-b-4 border-b-[#0284C7] shadow active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer">
                <RotateCw size={16} />
                <span>Try Level Again</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] bg-[#FFB800] hover:bg-[#F59E0B] text-[#432818] font-display font-bold text-sm [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl border-2 border-white border-b-4 border-b-[#D97706] shadow active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer">
                <HelpCircle size={16} />
                <span>How to Play</span>
              </button>

              <button
                type="button"
                onClick={toggleSfx}
                className={`min-h-[48px] font-display font-bold text-sm [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl border-2 border-white border-b-4 shadow active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer ${
                  isSfxMuted
                    ? 'bg-[#E5D5C0] text-[#5C4030] border-b-[#C2A98E]'
                    : 'bg-[#14B8A6] text-white border-b-[#0F766E]'
                }`}>
                {isSfxMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                <span>SFX: {isSfxMuted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                onClick={toggleMusic}
                className={`min-h-[48px] font-display font-bold text-sm [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl border-2 border-white border-b-4 shadow active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer ${
                  isMusicMuted
                    ? 'bg-[#E5D5C0] text-[#5C4030] border-b-[#C2A98E]'
                    : 'bg-[#A855F7] text-white border-b-[#7E22CE]'
                }`}>
                {isMusicMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                <span>Music: {isMusicMuted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((prev) => !prev);
                }}
                className={`min-h-[48px] font-display font-bold text-sm [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl border-2 border-white border-b-4 shadow active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer ${
                  assistOn
                    ? 'bg-[#F59E0B] text-[#432818] border-b-[#B45309]'
                    : 'bg-[#F4E6D3] text-[#5C4030] border-b-[#D5BEA2]'
                }`}>
                <Sparkles size={16} />
                <span>Assist: {assistOn ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={quitToTitle}
                className="min-h-[48px] bg-[#FF6B6B] hover:bg-[#F05252] text-white font-display font-bold text-sm [@media(max-height:450px)]:text-xs px-3 py-2 rounded-2xl border-2 border-white border-b-4 border-b-[#C83737] shadow active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer">
                <Home size={16} />
                <span>Quit to Menu</span>
              </button>
            </div>

            <PWAInstallButton compact />
          </div>
        </MenuOverlay>
      )}

      {/* =====================================================================
          HOW TO PLAY OVERLAY (Renders above Game Menu / Start with zIndex=50)
         ===================================================================== */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFF9F0] border-4 border-[#E8B87D] rounded-3xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl text-[#432818]">
            <h2 className="font-display text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-bold leading-tight text-[#E54B4B]">
              How to Play
            </h2>

            <div className="w-full flex flex-col gap-2 text-xs sm:text-sm font-bold text-[#5C3A21] bg-white border-2 border-[#F0D3AE] rounded-2xl p-3">
              <div className="flex items-start gap-2">
                <span className="w-6 h-6 rounded-full bg-[#FF6B6B] text-white font-display flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  Look at the <strong>Target Colour</strong> card and its fun
                  paint name.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-6 h-6 rounded-full bg-[#FFB800] text-[#432818] font-display flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  Drag the <strong>Colour Wheel</strong> and{' '}
                  <strong>Brightness Slider</strong> (or use Arrow keys &amp;
                  Shift+Up/Down) until Your Colour matches!
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-6 h-6 rounded-full bg-[#22C55E] text-white font-display flex items-center justify-center shrink-0">
                  3
                </span>
                <span>
                  Tap <strong>Save &amp; Check</strong> (or Enter) to earn up to
                  3 Gold Stars! Score {minStarsToWin}+ stars in{' '}
                  {totalChallengeRounds} rounds to win the Master Painter
                  ribbon!
                </span>
              </div>
            </div>

            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsHowToPlayOpen(false);
              }}
              className="w-full min-h-[48px] bg-[#FF6B6B] hover:bg-[#F05252] text-white font-display font-bold text-base [@media(max-height:450px)]:text-sm px-5 py-2.5 rounded-full border-2 border-white border-b-4 border-b-[#C83737] shadow active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer">
              <X size={18} />
              <span>Close</span>
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* =====================================================================
          VICTORY OVERLAY (Master Painter Finale!)
         ===================================================================== */}
      {gameState.status === 'VICTORY' && (
        <MenuOverlay tone="victory" zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFF9F0] border-4 border-[#FFB800] rounded-3xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl text-[#432818]">
            <div className="flex items-center justify-center gap-3">
              <img
                src={ASSETS_MANIFEST.paint_palette_icon}
                alt="Master Painter Trophy"
                className="w-12 h-12 [@media(max-height:450px)]:hidden object-contain"
              />
              <h1 className="font-display text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-bold leading-tight text-[#15803D] text-center">
                Master Painter!
              </h1>
              <img
                src={ASSETS_MANIFEST.mascot_cheer}
                alt="Pip cheering"
                className="h-16 [@media(max-height:450px)]:h-11 w-auto object-contain animate-pip-pop"
              />
            </div>

            <div className="w-full grid grid-cols-3 gap-2 bg-white border-2 border-[#F0D3AE] rounded-2xl p-2.5 text-center">
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase text-[#7C5A43]">
                  Stars
                </span>
                <div className="flex items-center gap-1 font-display text-lg font-bold text-[#D97706]">
                  <img
                    src={ASSETS_MANIFEST.gold_star_badge}
                    alt="Stars"
                    className="w-5 h-5 object-contain"
                  />
                  <span>{totalStars}</span>
                </div>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase text-[#7C5A43]">
                  Score
                </span>
                <span className="font-display text-lg font-bold text-[#0F766E]">
                  {gameState.score.toLocaleString()}
                </span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase text-[#7C5A43]">
                  Best Match
                </span>
                <span className="font-display text-lg font-bold text-[#E54B4B]">
                  {bestMatchInRun}%
                </span>
              </div>
            </div>

            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={resetGame}
                className="w-full min-h-[48px] bg-[#22C55E] hover:bg-[#16A34A] text-white font-display font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm px-4 py-2.5 rounded-full border-2 border-white border-b-4 border-b-[#15803D] shadow flex items-center justify-center gap-2 cursor-pointer">
                <RotateCw size={19} />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={startEndless}
                className="w-full min-h-[48px] bg-[#A855F7] hover:bg-[#9333EA] text-white font-display font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm px-4 py-2.5 rounded-full border-2 border-white border-b-4 border-b-[#7E22CE] shadow flex items-center justify-center gap-2 cursor-pointer">
                <Sparkles size={19} />
                <span>Endless Studio</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* =====================================================================
          GAME OVER / KEEP PRACTICING OVERLAY (< 15 stars after Round 10)
         ===================================================================== */}
      {gameState.status === 'GAME_OVER' && (
        <MenuOverlay tone="neutral" zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFF9F0] border-4 border-[#E8B87D] rounded-3xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl text-[#432818]">
            <div className="flex items-center justify-center gap-3">
              <img
                src={ASSETS_MANIFEST.mascot_wave}
                alt="Pip encouraging"
                className="h-16 [@media(max-height:450px)]:h-11 w-auto object-contain animate-pip-float"
              />
              <div className="flex flex-col">
                <h1 className="font-display text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-bold leading-tight text-[#E54B4B]">
                  Keep Practicing!
                </h1>
                <span className="text-xs font-extrabold text-[#7C5A43]">
                  Need {minStarsToWin} stars across {roundsCompleted} rounds
                </span>
              </div>
            </div>

            <div className="w-full grid grid-cols-3 gap-2 bg-white border-2 border-[#F0D3AE] rounded-2xl p-2.5 text-center">
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase text-[#7C5A43]">
                  Stars
                </span>
                <div className="flex items-center gap-1 font-display text-lg font-bold text-[#D97706]">
                  <img
                    src={ASSETS_MANIFEST.gold_star_badge}
                    alt="Stars"
                    className="w-5 h-5 object-contain"
                  />
                  <span>
                    {totalStars}/{minStarsToWin}
                  </span>
                </div>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase text-[#7C5A43]">
                  Score
                </span>
                <span className="font-display text-lg font-bold text-[#0F766E]">
                  {gameState.score.toLocaleString()}
                </span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[10px] font-extrabold uppercase text-[#7C5A43]">
                  Best Match
                </span>
                <span className="font-display text-lg font-bold text-[#E54B4B]">
                  {bestMatchInRun}%
                </span>
              </div>
            </div>

            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={initGame}
                className="w-full min-h-[48px] bg-[#22C55E] hover:bg-[#16A34A] text-white font-display font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm px-4 py-2.5 rounded-full border-2 border-white border-b-4 border-b-[#15803D] shadow flex items-center justify-center gap-2 cursor-pointer">
                <RotateCw size={19} />
                <span>Try Again</span>
              </button>
              <button
                type="button"
                onClick={quitToTitle}
                className="w-full min-h-[48px] bg-[#FFB800] hover:bg-[#F59E0B] text-[#432818] font-display font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm px-4 py-2.5 rounded-full border-2 border-white border-b-4 border-b-[#D97706] shadow flex items-center justify-center gap-2 cursor-pointer">
                <Home size={19} />
                <span>Main Menu</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      <OfflineIndicator />
    </div>
  );
}
