window.RB = window.RB || {};

RB.Config = {
  // Island & Collapse
  ISLAND_RADIUS: 1180,
  MIN_ISLAND_RADIUS: 250,
  COLLAPSE_DELAY: 25,        // seconds before island begins crumbling
  COLLAPSE_SPEED: 20,        // px/sec shrink toward random focal point
  LAVA_GRACE: 0.85,          // seconds in lava before ring-out (clutch blink/swap window!)
  OBELISK_INTERVAL: 18,      // seconds between central obelisk rune spawns

  // Ice biome wedge (NW sector: angle from -PI to -PI/2)
  ICE_ANGLE_START: -Math.PI * 0.92,
  ICE_ANGLE_END: -Math.PI * 0.42,

  // Round & Draft timing
  COUNTDOWN_TIME: 2.1,
  ROUND_END_PAUSE: 2.3,
  DRAFT_TIME: 10.5,

  // Player physics
  PLAYER_RADIUS: 22,
  MOVE_ACCEL: 2150,
  ICE_ACCEL: 920,
  GROUND_DRAG: 0.885,        // crisp responsive movement on stone
  ICE_DRAG: 0.982,           // slippery skating in ice sector!
  KNOCK_DRAG: 0.962,         // preserve momentum during knockback flight
  MAX_SPEED: 1450,
  WALL_SLAM_SPEED: 760,      // speed into pillar to shatter & slam!
  WALL_SLAM_LETHAL_INST: 115,

  // Base combat
  BOLT_CD: 0.52,
  BOLT_SPEED: 920,
  BOLT_RADIUS: 11,
  BOLT_LIFE: 1.55,
  BOLT_INST: 24,
  BOLT_KB: 440,

  DASH_CD: 2.4,
  DASH_IMPULSE: 680,
  DASH_INVULN: 0.14,

  // Ghost mode
  GHOST_GUST_CD: 6.0,
  GHOST_GUST_RADIUS: 230,
  GHOST_GUST_FORCE: 290,

  KILL_CREDIT_WINDOW: 4.8,
  HITSTOP_KILL: 0.065,
  HITSTOP_REFLECT: 0.055,

  // Active Skills Catalog
  SKILLS: {
    wave: {
      id: 'wave',
      name: 'Волна',
      fullName: 'Ударная волна',
      icon: '🌊',
      cd: 3.4,
      desc: 'Сдувает врагов и снаряды вокруг тебя.'
    },
    mirror: {
      id: 'mirror',
      name: 'Щит',
      fullName: 'Зеркальный щит',
      icon: '🪞',
      cd: 3.8,
      duration: 0.48,
      desc: 'На 0.48с отражает снаряды обратно с ×2 скоростью и силой!'
    },
    swap: {
      id: 'swap',
      name: 'Обмен',
      fullName: 'Обмен местами',
      icon: '🔄',
      cd: 5.2,
      desc: 'Луч меняет тебя и врага местами. Топ над лавой!'
    },
    grav: {
      id: 'grav',
      name: 'Грави',
      fullName: 'Грави-бомба',
      icon: '🧲',
      cd: 5.5,
      desc: 'Стягивает врагов в воронку, а через 1с взрывает в стороны!'
    },
    hook: {
      id: 'hook',
      name: 'Крюк',
      fullName: 'Энерго-крюк',
      icon: '🪝',
      cd: 4.0,
      desc: 'Хватает врага на дистанции и резко дёргает к тебе!'
    },
    blink: {
      id: 'blink',
      name: 'Блинк',
      fullName: 'Телепорт',
      icon: '⚡',
      cd: 4.4,
      desc: 'Мгновенный скачок к курсору (340px) сквозь колонны и над лавой!'
    }
  },

  // Draft Cards Pool (15 cards: active skills + stackable passive mutators)
  CARDS: [
    // Active skills
    {
      id: 'card_mirror',
      kind: 'skill',
      skillId: 'mirror',
      rarity: 'rare',
      icon: '🪞',
      title: 'Зеркальный щит',
      slotTag: 'АКТИВНЫЙ НАВЫК',
      desc: 'На 0.48с отражает любой вражеский снаряд обратно с ×2 скоростью и отталкиванием!'
    },
    {
      id: 'card_swap',
      kind: 'skill',
      skillId: 'swap',
      rarity: 'epic',
      icon: '🔄',
      title: 'Обмен местами',
      slotTag: 'АКТИВНЫЙ НАВЫК',
      desc: 'Выпускает луч: при попадании мгновенно меняет тебя и врага позициями!'
    },
    {
      id: 'card_grav',
      kind: 'skill',
      skillId: 'grav',
      rarity: 'rare',
      icon: '🧲',
      title: 'Грави-бомба',
      slotTag: 'АКТИВНЫЙ НАВЫК',
      desc: 'Кидает сферу, которая 1с стягивает всех в центр, а затем разносит взрывом.'
    },
    {
      id: 'card_hook',
      kind: 'skill',
      skillId: 'hook',
      rarity: 'common',
      icon: '🪝',
      title: 'Энерго-крюк',
      slotTag: 'АКТИВНЫЙ НАВЫК',
      desc: 'Цепляет врага и с силой притягивает прямо к тебе или в пропасть.'
    },
    {
      id: 'card_blink',
      kind: 'skill',
      skillId: 'blink',
      rarity: 'rare',
      icon: '⚡',
      title: 'Блинк-телепорт',
      slotTag: 'АКТИВНЫЙ НАВЫК',
      desc: 'Мгновенный телепорт к курсору: спасение над лавой и заход за спину!'
    },
    {
      id: 'card_megawave',
      kind: 'passive',
      passiveKey: 'waveAmp',
      rarity: 'common',
      icon: '🌊',
      title: 'Мега-волна',
      slotTag: 'ПАССИВКА • СТАКАЕТСЯ',
      desc: '+40% радиус и сила всех ударных импульсов, а выстрелы толкают на +20% сильнее.'
    },

    // Passive mutators
    {
      id: 'card_triple',
      kind: 'passive',
      passiveKey: 'multishot',
      rarity: 'epic',
      icon: '🔱',
      title: 'Тройной залп',
      slotTag: 'МУТАТОР ЛКМ • СТАКАЕТСЯ',
      desc: 'Твой ЛКМ выпускает +2 дополнительных энерго-шара веером!'
    },
    {
      id: 'card_ricochet',
      kind: 'passive',
      passiveKey: 'ricochet',
      rarity: 'rare',
      icon: '🎱',
      title: 'Рикошет +50%',
      slotTag: 'МУТАТОР ЛКМ • СТАКАЕТСЯ',
      desc: 'Снаряды отскакивают от колонн (+2 отскока) и усиливаются на +50% за каждый отскок!'
    },
    {
      id: 'card_grow',
      kind: 'passive',
      passiveKey: 'growing',
      rarity: 'common',
      icon: '☄️',
      title: 'Растущие снаряды',
      slotTag: 'МУТАТОР ЛКМ • СТАКАЕТСЯ',
      desc: 'В полёте шары раздуваются до ×2 размера и бьют заметно сильнее на дистанции.'
    },
    {
      id: 'card_mine',
      kind: 'passive',
      passiveKey: 'dashMine',
      rarity: 'rare',
      icon: '💣',
      title: 'Мина после рывка',
      slotTag: 'МУТАТОР ПРОБЕЛА • СТАКАЕТСЯ',
      desc: 'Каждый рывок оставляет за тобой энерго-мину, взрывающую подошедших врагов!'
    },
    {
      id: 'card_vamp',
      kind: 'passive',
      passiveKey: 'vamp',
      rarity: 'common',
      icon: '🩸',
      title: 'Вампиризм',
      slotTag: 'ПАССИВКА • СТАКАЕТСЯ',
      desc: 'Попадания по врагам охлаждают тебя, снимая -18% твоей Нестабильности!'
    },
    {
      id: 'card_doubledash',
      kind: 'passive',
      passiveKey: 'extraDash',
      rarity: 'epic',
      icon: '💨',
      title: 'Двойной рывок',
      slotTag: 'МУТАТОР ПРОБЕЛА • СТАКАЕТСЯ',
      desc: '+1 дополнительный заряд рывка и ускорение его отката на 20%!'
    },
    {
      id: 'card_heavy',
      kind: 'passive',
      passiveKey: 'armor',
      rarity: 'common',
      icon: '🛡️',
      title: 'Каменный панцирь',
      slotTag: 'ПАССИВКА • СТАКАЕТСЯ',
      desc: 'Ты получаешь на 25% меньше отталкивания и быстрее гасишь полёт.'
    },
    {
      id: 'card_haste',
      kind: 'passive',
      passiveKey: 'haste',
      rarity: 'common',
      icon: '⏱️',
      title: 'Турбо-откат',
      slotTag: 'ПАССИВКА • СТАКАЕТСЯ',
      desc: 'Все твои навыки и выстрелы перезаряжаются на 24% быстрее!'
    },
    {
      id: 'card_explosive',
      kind: 'passive',
      passiveKey: 'explosive',
      rarity: 'rare',
      icon: '💥',
      title: 'Взрывные шары',
      slotTag: 'МУТАТОР ЛКМ • СТАКАЕТСЯ',
      desc: 'Твои снаряды детонируют по площади при попадании в врага или колонну!'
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
    'Варлок', 'Магма', 'Рифт', 'Фрост', 'Спектр', 'Обелиск',
    'Вспышка', 'Титан', 'Астрал', 'Вулкан', 'Шквал', 'Руна'
  ]
};
