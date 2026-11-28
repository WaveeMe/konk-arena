/* ==========================================================================
   KonkArena — Core Configuration & Tuned Physics Constants
   ========================================================================== */
window.KA = window.KA || {};

KA.CONFIG = {
  CANVAS_W: 1600,
  CANVAS_H: 900,
  FIXED_DT: 1 / 60,
  PHYSICS_SUBSTEPS: 6,

  // Round & Match
  ROUND_DURATION: 50,         // 45-60 seconds per round
  COUNTDOWN_DURATION: 3.0,    // 3-2-1 pre-round readiness timer!
  SHRINK_DURATION: 28,        // Seconds for arena walls to close from full -> min
  MIN_ARENA_SCALE: 0.36,      // Minimum octagon scale during overtime
  DRAFT_TIMEOUT: 16,          // Seconds for skill pick auto-selection
  ROUND_END_DELAY: 2.3,       // Pause after round finishes

  // Gladiator Base Stats (compact & tactical for spacious arena feel!)
  MAX_HP: 100,
  BODY_RADIUS: 18,
  BODY_ACCEL: 1520,
  BODY_MAX_SPEED: 258,
  BODY_FRICTION: 0.85,        // Per 60Hz tick
  KNOCKBACK_DAMPING: 0.915,

  // Chain & Ball Base Physics
  CHAIN_NODES: 9,             // 0 = hand anchor, last = spiked ball
  CHAIN_BASE_LENGTH: 122,
  BALL_RADIUS: 16.5,
  BALL_MASS: 1.0,
  BALL_AIR_DRAG: 0.9942,      // Smooth weighty arc momentum
  BALL_SPEED_DAMAGE_MIN: 310, // Below this speed: pushback only (0 damage)
  BALL_SPEED_DAMAGE_MAX: 900, // Speed for max 45 damage
  BALL_MIN_DAMAGE: 14,
  BALL_MAX_DAMAGE: 45,
  WALL_SLAM_BONUS: 10,
  WALL_SLAM_MIN_SPEED: 255,
  WALL_SLAM_WINDOW: 0.95,     // Seconds after being hit when wall slam counts

  // Impact Feel (Hit-stop & Screen Shake)
  HITSTOP_MIN: 0.050,         // 50ms
  HITSTOP_MAX: 0.082,         // 82ms
  CLASH_HITSTOP: 0.034,

  // Ghost Mode
  GHOST_SPEED: 310,
  GHOST_WAVE_CD: 5.0,
  GHOST_WAVE_RADIUS: 175,
  GHOST_WAVE_IMPULSE: 290,

  // Scoring
  SCORE_ELIMINATION: 3,
  SCORE_ROUND_WIN: 5,
  SCORE_SURVIVE_STEP: 1,

  // Maps (zoomed 1.24x so the playable wooden octagon fills the screen spaciously!)
  MAPS: {
    coliseum: {
      id: 'coliseum',
      name: 'Солнечный Колизей',
      image: 'assets/arenas/arena_coliseum.jpg',
      mapZoom: 1.24,
      cx: 800,
      cy: 458,
      rx: 472,
      ry: 384,
      diagRatio: 0.96,
      sandColor: '#e9b75b',
      dustColor: 'rgba(242, 200, 114, 0.72)',
      ambientTint: 'rgba(255, 224, 140, 0.05)'
    },
    torchpit: {
      id: 'torchpit',
      name: 'Факельная Яма',
      image: 'assets/arenas/arena_torchpit.jpg',
      mapZoom: 1.24,
      cx: 800,
      cy: 450,
      rx: 454,
      ry: 400,
      diagRatio: 0.95,
      sandColor: '#d9893e',
      dustColor: 'rgba(222, 145, 76, 0.72)',
      ambientTint: 'rgba(255, 136, 40, 0.07)'
    }
  },

  // Gladiator Skins
  SKINS: {
    anvil: {
      id: 'anvil',
      name: 'Центурион',
      sprite: 'assets/characters/gladiator_anvil.png',
      portrait: 'assets/characters/portrait_anvil.jpg',
      color: '#ff5238',
      ringColor: '#ff7a45'
    },
    whip: {
      id: 'whip',
      name: 'Дуэлянт',
      sprite: 'assets/characters/gladiator_whip.png',
      portrait: 'assets/characters/portrait_whip.jpg',
      color: '#259bff',
      ringColor: '#5be8ff'
    },
    spinner: {
      id: 'spinner',
      name: 'Вихрь',
      sprite: 'assets/characters/gladiator_spinner.png',
      portrait: 'assets/characters/portrait_spinner.jpg',
      color: '#b84dff',
      ringColor: '#4dffbe'
    },
    solar: {
      id: 'solar',
      name: 'Гелиос',
      sprite: 'assets/characters/gladiator_solar.png',
      portrait: 'assets/characters/portrait_whip.jpg',
      color: '#ffba1a',
      ringColor: '#ffe054'
    },
    obsidian: {
      id: 'obsidian',
      name: 'Титан',
      sprite: 'assets/characters/gladiator_obsidian.png',
      portrait: 'assets/characters/portrait_anvil.jpg',
      color: '#ff3877',
      ringColor: '#ff75a0'
    }
  },

  BOT_NAMES: ['Брут', 'Спартак', 'Валькирия', 'Красс', 'Молот', 'Фурия', 'Гектор', 'Искра'],

  DIFFICULTY: {
    easy:   { reaction: 0.52, aimJitter: 70, skillChance: 0.35, aggro: 0.65, spinSkill: 0.55 },
    normal: { reaction: 0.78, aimJitter: 34, skillChance: 0.72, aggro: 0.88, spinSkill: 0.82 },
    hard:   { reaction: 0.96, aimJitter: 12, skillChance: 0.95, aggro: 1.05, spinSkill: 1.00 }
  }
};

KA.SETTINGS = {
  masterVol: 0.80,
  sfxVol: 0.90,
  musicVol: 0.55,
  muted: false,
  swapMouse: false,
  screenShake: true,
  damageNumbers: true,
  aimGuide: true,
  load() {
    try {
      const raw = localStorage.getItem('konkarena_settings_v1');
      if (raw) Object.assign(this, JSON.parse(raw));
    } catch (_) {}
  },
  save() {
    try {
      const data = {
        masterVol: this.masterVol,
        sfxVol: this.sfxVol,
        musicVol: this.musicVol,
        muted: this.muted,
        swapMouse: this.swapMouse,
        screenShake: this.screenShake,
        damageNumbers: this.damageNumbers,
        aimGuide: this.aimGuide
      };
      localStorage.setItem('konkarena_settings_v1', JSON.stringify(data));
    } catch (_) {}
  }
};
KA.SETTINGS.load();
