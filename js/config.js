window.RB = window.RB || {};

RB.Config = {
  // Island & Collapse
  ISLAND_RADIUS: 1180,
  MIN_ISLAND_RADIUS: 250,
  COLLAPSE_DELAY: 25,
  COLLAPSE_SPEED: 20,
  LAVA_GRACE: 0.85,
  OBELISK_INTERVAL: 18,

  ICE_ANGLE_START: -Math.PI * 0.92,
  ICE_ANGLE_END: -Math.PI * 0.42,

  // Round & Draft timing
  COUNTDOWN_TIME: 2.0,
  ROUND_END_PAUSE: 2.3,
  DRAFT_TIME: 10.5,

  // ================= SPINNING TOP PHYSICS =================
  TOP_RADIUS: 29,
  BASE_ACCEL: 680,         // snappy, responsive spin-up (zero sluggishness!)
  REV_ACCEL_MULT: 1.52,    // LMB turbo rev charges to lethal speed in ~0.9s
  BASE_MAX_SPEED: 495,     // calm, super readable cruising cap
  REV_MAX_SPEED: 675,      // hot charged ramming speed cap
  HARD_MAX_SPEED: 1240,    // explosive yet readable knockback ceiling
  SPEED_DRIFT_REF: 640,    // gentle drift feel without losing control
  BASE_DRAG: 0.980,        // crisp grounded grip + smooth heavy glide
  KNOCK_DRAG: 0.985,       // dramatic knockback flight with clean settle
  BRAKE_DRAG: 0.875,       // snappy RMB anchor brake with sparks!
  ICE_GRIP_MULT: 0.48,

  // Collision & Knockback
  WALL_SLAM_SPEED: 540,
  WALL_SLAM_LETHAL_INST: 105,

  DASH_CD: 2.35,
  DASH_IMPULSE: 410,

  GHOST_GUST_CD: 6.0,
  GHOST_GUST_RADIUS: 240,
  GHOST_GUST_FORCE: 280,

  KILL_CREDIT_WINDOW: 5.5,
  HITSTOP_KILL: 0.095,
  HITSTOP_HEAVY: 0.072,

  // ================= 4 SPINNING TOP ARCHETYPES =================
  TOPS: {
    balance: {
      id: 'balance',
      name: 'Классик',
      icon: '🌀',
      tag: 'Баланс',
      role: 'Универсальный боевой волчок',
      desc: 'Идеальный баланс между быстрым разгоном, контролем в поворотах и сочным ударом.',
      stats: { speed: 75, control: 82, mass: 75 },
      radius: 29,
      mass: 1.0,
      accelMult: 1.0,
      maxSpdMult: 1.0,
      gripMult: 1.1,
      bounceMult: 1.1,
      blades: 3
    },
    attack: {
      id: 'attack',
      name: 'Шквал',
      icon: '⚡',
      tag: 'Скорость',
      role: 'Разгонный таранный волчок',
      desc: 'Мгновенно накаляется до гипер-скорости для сокрушительных таранов, чуть шире дуга на пике.',
      stats: { speed: 100, control: 68, mass: 70 },
      radius: 28,
      mass: 0.92,
      accelMult: 1.22,
      maxSpdMult: 1.16,
      gripMult: 0.88,
      bounceMult: 1.2,
      blades: 4
    },
    defense: {
      id: 'defense',
      name: 'Бастион',
      icon: '🛡️',
      tag: 'Масса',
      role: 'Тяжёлый стальной волчок',
      desc: 'Огромный вес и цепкое остриё: держит траекторию, меньше отлетает и сминает лёгких соперников.',
      stats: { speed: 64, control: 94, mass: 100 },
      radius: 32,
      mass: 1.34,
      accelMult: 0.9,
      maxSpdMult: 0.92,
      gripMult: 1.26,
      bounceMult: 1.04,
      blades: 6
    },
    ricochet: {
      id: 'ricochet',
      name: 'Пинбол',
      icon: '💥',
      tag: 'Отскок',
      role: 'Пружинный волчок-рикошет',
      desc: 'Сверхмощные отскоки от колонн и соперников: каждое столкновение выстреливает врага ещё дальше!',
      stats: { speed: 82, control: 78, mass: 78 },
      radius: 29,
      mass: 0.98,
      accelMult: 1.05,
      maxSpdMult: 1.05,
      gripMult: 1.0,
      bounceMult: 1.36,
      blades: 5
    }
  },

  TOP_ORDER: ['balance', 'attack', 'defense', 'ricochet'],

  // ================= DRAFT ACTIVE SKILLS (Slot E) =================
  SKILLS: {
    mirror: {
      id: 'mirror',
      name: 'Обод',
      fullName: 'Зеркальный обод',
      icon: '🪞',
      cd: 3.8,
      duration: 0.65,
      desc: 'На 0.65с окутывает волчок золотым ободом: любое столкновение отбрасывает врага ×2.2 сильнее!'
    },
    swap: {
      id: 'swap',
      name: 'Обмен',
      fullName: 'Обмен местами',
      icon: '🔄',
      cd: 5.0,
      desc: 'Луч меняет тебя и врага местами — прыгни к лаве и свапнись с лидером!'
    },
    grav: {
      id: 'grav',
      name: 'Грави',
      fullName: 'Грави-бомба',
      icon: '🧲',
      cd: 5.4,
      desc: 'Стягивает волчки в центр воронки (прямо под твой таран!), а потом взрывает!'
    },
    hook: {
      id: 'hook',
      name: 'Крюк',
      fullName: 'Энерго-крюк',
      icon: '🪝',
      cd: 3.9,
      desc: 'Цепляет вражеский волчок и дёргает его прямо навстречу твоему удару!'
    },
    blink: {
      id: 'blink',
      name: 'Блинк',
      fullName: 'Телепорт',
      icon: '⚡',
      cd: 4.2,
      desc: 'Мгновенный скачок к курсору (340px) — спасение над лавой или резкий заход в бок!'
    }
  },

  // ================= SPINNING TOP DRAFT CARDS =================
  CARDS: [
    // Active E skills
    {
      id: 'card_mirror',
      kind: 'skill',
      skillId: 'mirror',
      rarity: 'rare',
      icon: '🪞',
      title: 'Зеркальный обод',
      slotTag: 'АКТИВНЫЙ НАВЫК [E]',
      desc: 'На 0.65с любой враг, врезавшийся в тебя, улетает в ×2.2 раза сильнее!'
    },
    {
      id: 'card_swap',
      kind: 'skill',
      skillId: 'swap',
      rarity: 'epic',
      icon: '🔄',
      title: 'Обмен местами',
      slotTag: 'АКТИВНЫЙ НАВЫК [E]',
      desc: 'Выпускает луч: при попадании мгновенно меняет тебя и врага позициями!'
    },
    {
      id: 'card_grav',
      kind: 'skill',
      skillId: 'grav',
      rarity: 'rare',
      icon: '🧲',
      title: 'Грави-бомба',
      slotTag: 'АКТИВНЫЙ НАВЫК [E]',
      desc: 'Стягивает вражеские волчки в точку, а затем разносит их взрывом!'
    },
    {
      id: 'card_hook',
      kind: 'skill',
      skillId: 'hook',
      rarity: 'common',
      icon: '🪝',
      title: 'Энерго-крюк',
      slotTag: 'АКТИВНЫЙ НАВЫК [E]',
      desc: 'Дёргает врага к тебе на полной скорости прямо под столкновение!'
    },
    {
      id: 'card_blink',
      kind: 'skill',
      skillId: 'blink',
      rarity: 'rare',
      icon: '⚡',
      title: 'Блинк-телепорт',
      slotTag: 'АКТИВНЫЙ НАВЫК [E]',
      desc: 'Мгновенный телепорт к курсору: спасайся над лавой и режь траектории!'
    },

    // Stackable Top Mutators!
    {
      id: 'card_turbo',
      kind: 'passive',
      passiveKey: 'turbo',
      rarity: 'rare',
      icon: '🚀',
      title: 'Турбо-мотор',
      slotTag: 'АПГРЕЙД ВОЛЧКА • СТАКАЕТСЯ',
      desc: '+20% к ускорению и максимальной скорости (удар сильнее, но заносит дико!).'
    },
    {
      id: 'card_mass',
      kind: 'passive',
      passiveKey: 'heavy',
      rarity: 'rare',
      icon: '🪨',
      title: 'Стальная масса',
      slotTag: 'АПГРЕЙД ВОЛЧКА • СТАКАЕТСЯ',
      desc: '+28% к массе волчка: ты продавливаешь врагов и на 22% меньше отлетаешь!'
    },
    {
      id: 'card_grip',
      kind: 'passive',
      passiveKey: 'grip',
      rarity: 'common',
      icon: '🛞',
      title: 'Цепкое остриё',
      slotTag: 'АПГРЕЙД ВОЛЧКА • СТАКАЕТСЯ',
      desc: '+32% управляемость на высокой скорости — легче закладывать крутые виражи!'
    },
    {
      id: 'card_spikes',
      kind: 'passive',
      passiveKey: 'spiky',
      rarity: 'epic',
      icon: '⚙️',
      title: 'Шипастый обод',
      slotTag: 'АПГРЕЙД ВОЛЧКА • СТАКАЕТСЯ',
      desc: '+32% к силе отталкивания и Нестабильности, которую ты наносишь при столкновении!'
    },
    {
      id: 'card_pinball',
      kind: 'passive',
      passiveKey: 'pinball',
      rarity: 'rare',
      icon: '🎱',
      title: 'Супер-рикошет',
      slotTag: 'АПГРЕЙД ВОЛЧКА • СТАКАЕТСЯ',
      desc: 'Отскок от колонн и обелиска разгоняет твой волчок на +38% как в пинболе!'
    },
    {
      id: 'card_shock',
      kind: 'passive',
      passiveKey: 'shock',
      rarity: 'epic',
      icon: '💥',
      title: 'Взрывной контакт',
      slotTag: 'АПГРЕЙД ВОЛЧКА • СТАКАЕТСЯ',
      desc: 'Сильные столкновения создают ударную волну, раскидывающую всех рядом!'
    },
    {
      id: 'card_vamp',
      kind: 'passive',
      passiveKey: 'vamp',
      rarity: 'common',
      icon: '🩸',
      title: 'Вампиризм оборотов',
      slotTag: 'АПГРЕЙД ВОЛЧКА • СТАКАЕТСЯ',
      desc: 'Сильные столкновения охлаждают твой волчок, снимая -20% Нестабильности!'
    },
    {
      id: 'card_mine',
      kind: 'passive',
      passiveKey: 'dashMine',
      rarity: 'rare',
      icon: '💣',
      title: 'Мина после тарана',
      slotTag: 'МУТАТОР ПРОБЕЛА • СТАКАЕТСЯ',
      desc: 'Каждый рывок Пробелом оставляет взрывную мину позади волчка!'
    },
    {
      id: 'card_doubledash',
      kind: 'passive',
      passiveKey: 'extraDash',
      rarity: 'epic',
      icon: '💨',
      title: 'Двойной таран',
      slotTag: 'МУТАТОР ПРОБЕЛА • СТАКАЕТСЯ',
      desc: '+1 дополнительный заряд рывка Пробелом и ускорение отката на 20%!'
    }
  ],

  RARITY_LABEL: {
    common: 'Обычная',
    rare: 'Редкая',
    epic: 'Эпическая'
  },

  COLORS: [
    { id: 0, name: 'Циан',    hex: '#22d3ee' },
    { id: 1, name: 'Пламя',   hex: '#fb923c' },
    { id: 2, name: 'Рубин',   hex: '#f43f5e' },
    { id: 3, name: 'Неон',    hex: '#a855f7' },
    { id: 4, name: 'Изумруд', hex: '#34d399' },
    { id: 5, name: 'Золото',  hex: '#facc15' }
  ],

  BOT_NAMES: [
    'Торнадо', 'Циклон', 'Вихрь', 'Драгун', 'Пегас', 'Титан',
    'Вулкан', 'Шквал', 'Буря', 'Импульс', 'Пинбол', 'Рифт'
  ]
};
