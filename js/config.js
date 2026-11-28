window.TIO = window.TIO || {};

TIO.Config = {
  // Arena
  ARENA_RADIUS: 1380,
  MIN_ROYALE_RADIUS: 420,
  ROYALE_SHRINK_SPEED: 14, // px/sec after warmup
  ROYALE_WARMUP: 8,        // seconds before shrink starts
  OUT_OF_BOUNDS_GRACE: 0.72, // seconds outside ring before disintegration (clutch harpoon save!)

  // Player physics
  PLAYER_RADIUS: 22,
  THRUST_ACCEL: 860,
  DRAG: 0.985,             // per 60Hz tick (space feel with controllable grip)
  MAX_SPEED: 1280,
  BOOST_IMPULSE: 520,
  BOOST_COOLDOWN: 2.35,
  RESPAWN_TIME: 2.5,
  SPAWN_SHIELD: 2.0,       // brief spawn invulnerability

  // Harpoon & Tether
  HARPOON_SPEED: 1750,
  HARPOON_RANGE: 540,
  TETHER_MIN_LEN: 68,
  TETHER_MAX_LEN: 560,
  REEL_SPEED: 340,
  TETHER_STIFFNESS: 26,    // spring-pull correction
  ORBIT_SLING_BOOST: 1.0038, // subtle orbital acceleration when swinging hard around asteroid
  SUPER_ASTEROID_BOOST: 1.0072,
  WHIP_TRANSFER: 1.18,     // extra snap when whipping another player
  KILL_CREDIT_WINDOW: 4.0, // seconds last tetherer gets kill credit for spike/ring-out

  // Chainsaw (Цепная пила!)
  CHAINSAW_MIN_TENSION: 0.72, // rope stretched >= 72% of restLength
  CHAINSAW_CHARGE_RATE: 2.8,  // seconds^-1 to ignite once taut
  CHAINSAW_DECAY_RATE: 1.9,
  CHAINSAW_ACTIVE_THRESHOLD: 0.55,
  CHAINSAW_HIT_RADIUS: 16,    // extra beam half-width on top of victim radius

  // World objects
  ASTEROID_COUNT: 10,
  SPIKE_COUNT: 8,
  ORB_COUNT: 14,
  ORB_RADIUS: 11,
  ORB_SCORE: 25,
  KILL_SCORE: 150,
  CHAINSAW_BONUS_SCORE: 100,

  // Visual / Juice
  HITSTOP_KILL: 0.055,
  HITSTOP_CHAINSAW: 0.075,

  // Team / Ship Palette
  COLORS: [
    { id: 0, name: 'Циан',    hex: '#22d3ee', glow: 'rgba(34,211,238,0.55)' },
    { id: 1, name: 'Коралл',  hex: '#f43f5e', glow: 'rgba(244,63,94,0.55)' },
    { id: 2, name: 'Янтарь',  hex: '#f59e0b', glow: 'rgba(245,158,11,0.55)' },
    { id: 3, name: 'Изумруд', hex: '#34d399', glow: 'rgba(52,211,153,0.55)' },
    { id: 4, name: 'Неон',    hex: '#a855f7', glow: 'rgba(168,85,247,0.55)' },
    { id: 5, name: 'Лайм',    hex: '#a3e635', glow: 'rgba(163,230,53,0.55)' }
  ],

  BOT_NAMES: [
    'Орбита', 'Гарпун', 'Пила-X', 'Комета', 'Вихрь', 'Квазар',
    'Фобос', 'Спутник', 'Кратер', 'Искра', 'Шторм', 'Зенит',
    'Пульсар', 'Вектор', 'Буран'
  ]
};
