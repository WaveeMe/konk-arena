window.SD = window.SD || {};

SD.Config = {
  // Large Dojo Courtyard Map
  MAP_W: 2200,
  MAP_H: 1680,

  // Ninja stats (2 HP lethal!)
  MAX_HP: 2,
  PLAYER_RADIUS: 19,
  MOVE_SPEED: 305,
  STEALTH_SPEED: 275,
  REVEAL_DIST: 72,           // distance inside same bush/smoke where enemies spot you

  // Katana Iaido Dash-Slash (LMB)
  KATANA_CD: 1.05,           // instant reset on kill or successful parry!
  KATANA_DASH_DIST: 215,
  KATANA_DASH_TIME: 0.14,    // blazing fast iaido dash!
  KATANA_HIT_WIDTH: 34,

  // Shuriken (RMB)
  SHURIKEN_MAX: 3,
  SHURIKEN_RECHARGE: 1.65,
  SHURIKEN_FIRE_CD: 0.22,
  SHURIKEN_SPEED: 880,
  SHURIKEN_RADIUS: 8,
  SHURIKEN_LIFE: 1.35,

  // Parry (Space)
  PARRY_DURATION: 0.34,      // crisp generous window for satisfying parries!
  PARRY_CD: 1.85,
  PARRY_STUN: 0.95,          // stunned enemy is wide open for katana execution!

  // Smoke Bomb (Q)
  SMOKE_CD: 7.5,
  SMOKE_DURATION: 4.8,
  SMOKE_RADIUS: 138,
  SMOKE_THROW_RANGE: 260,

  // Clone Decoy (E)
  CLONE_CD: 8.0,
  CLONE_DURATION: 2.8,
  CLONE_INVIS_TIME: 1.2,     // player turns invisible while decoy charges forward!

  // Blood Moon zone (Rounds / Duel mode)
  MOON_DELAY: 30,
  MOON_SHRINK_SPEED: 24,
  MOON_MIN_RADIUS: 170,
  MOON_TICK_TIME: 1.4,

  // Timings
  COUNTDOWN_TIME: 1.8,
  ROUND_END_PAUSE: 2.2,
  RESPAWN_TIME: 2.0,
  HITSTOP_KILL: 0.095,
  HITSTOP_PARRY: 0.085,
  HITSTOP_HIT: 0.045,

  DIFFICULTIES: {
    easy:   { reaction: 0.48, parryChance: 0.14, aimErr: 0.24, skillUse: 0.35 },
    normal: { reaction: 0.28, parryChance: 0.38, aimErr: 0.11, skillUse: 0.65 },
    master: { reaction: 0.14, parryChance: 0.66, aimErr: 0.04, skillUse: 0.92 }
  },

  COLORS: [
    { id: 0, name: 'Багровый', hex: '#f43f5e' },
    { id: 1, name: 'Циан',     hex: '#38bdf8' },
    { id: 2, name: 'Нефрит',   hex: '#34d399' },
    { id: 3, name: 'Золото',   hex: '#fbbf24' },
    { id: 4, name: 'Аметист',  hex: '#c084fc' },
    { id: 5, name: 'Белый',    hex: '#f8fafc' }
  ],

  BOT_NAMES: [
    'Хандзо', 'Кэндзи', 'Акира', 'Рюдзин', 'Куро', 'Сиро',
    'Тэнгу', 'Кагэ', 'Хаябуса', 'Райдэн', 'Юки', 'Дзин'
  ]
};
