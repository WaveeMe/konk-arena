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
  COUNTDOWN_TIME: 2.1,
  ROUND_END_PAUSE: 2.3,
  DRAFT_TIME: 10.5,

  // Player physics
  PLAYER_RADIUS: 22,
  MOVE_ACCEL: 2250,
  ICE_ACCEL: 950,
  GROUND_DRAG: 0.88,
  ICE_DRAG: 0.982,
  KNOCK_DRAG: 0.96,
  MAX_SPEED: 1450,
  WALL_SLAM_SPEED: 740,
  WALL_SLAM_LETHAL_INST: 110,

  DASH_CD: 2.35,
  DASH_IMPULSE: 700,
  DASH_INVULN: 0.16,

  GHOST_GUST_CD: 6.0,
  GHOST_GUST_RADIUS: 230,
  GHOST_GUST_FORCE: 290,

  KILL_CREDIT_WINDOW: 4.8,
  HITSTOP_KILL: 0.065,
  HITSTOP_HEAVY: 0.055,
  HITSTOP_CLASH: 0.06,

  // ================= 4 MELEE WEAPONS =================
  WEAPONS: {
    sword: {
      id: 'sword',
      name: 'Меч',
      icon: '⚔️',
      tag: 'Быстрый',
      role: 'Молниеносный дуэлянт',
      desc: 'Быстрая серия взмахов с малым откатом и компактным радиусом. Легко давить врага и ловить на ошибках.',
      specDesc: 'ПКМ — «Выпад-разрез»: стремительный рывок вперёд с ударом, отражающий вражеские атаки!',
      specName: 'Выпад',
      specIcon: '⚡',
      specCd: 3.4,
      stats: { speed: 95, reach: 52, power: 58 },

      shape: 'arc',
      windup: 0.055,
      active: 0.12,
      cd: 0.30,
      reach: 96,
      arc: 2.15,        // ~123 deg
      kb: 380,
      inst: 18,
      lunge: 230,
      pillarDmg: 1,
      aiRange: 95
    },
    axe: {
      id: 'axe',
      name: 'Топор',
      icon: '🪓',
      tag: 'Взмах',
      role: 'Широкий сокрушительный размах',
      desc: 'Бьёт перед собой огромной широкой дугой — цепляет сразу нескольких врагов и сильно отбрасывает.',
      specDesc: 'ПКМ — «Вихрь Секиры»: круговой взмах на 360°, раскидывающий всех вокруг!',
      specName: 'Вихрь',
      specIcon: '🌀',
      specCd: 4.0,
      stats: { speed: 62, reach: 82, power: 82 },

      shape: 'arc',
      windup: 0.14,
      active: 0.15,
      cd: 0.60,
      reach: 132,
      arc: 2.85,        // ~163 deg huge cleave!
      kb: 560,
      inst: 28,
      lunge: 150,
      pillarDmg: 2,
      aiRange: 125
    },
    spear: {
      id: 'spear',
      name: 'Копьё',
      icon: '🔱',
      tag: 'Точечно',
      role: 'Дальнобойный снайпер ближнего боя',
      desc: 'Бьёт узким, но очень длинным точечным уколом. Попадание самым остриём наносит КРИТ ×1.45!',
      specDesc: 'ПКМ — «Пронзающий таран»: рывок вперёд с копьём, протаскивающий врага в лаву или колонну!',
      specName: 'Таран',
      specIcon: '☄️',
      specCd: 3.8,
      stats: { speed: 78, reach: 100, power: 72 },

      shape: 'thrust',
      windup: 0.08,
      active: 0.13,
      cd: 0.42,
      reach: 164,
      width: 28,
      kb: 440,
      inst: 22,
      tipMult: 1.45,
      lunge: 190,
      pillarDmg: 1,
      aiRange: 148
    },
    hammer: {
      id: 'hammer',
      name: 'Молот',
      icon: '🔨',
      tag: 'Удар',
      role: 'Тяжёлый сокрушитель земли',
      desc: 'Тяжёлый замах и оглушительный удар по площади перед собой. Крушит колонны с 1 удара и отправляет в космос!',
      specDesc: 'ПКМ — «Сейсмический прыжок»: прыжок вперёд с ударом молота и огромной ударной волной!',
      specName: 'Разлом',
      specIcon: '💥',
      specCd: 4.6,
      stats: { speed: 38, reach: 74, power: 100 },

      shape: 'slam',
      windup: 0.24,
      active: 0.13,
      cd: 0.80,
      reach: 84,        // distance to impact center in front of player
      slamRadius: 82,   // AoE impact radius
      kb: 760,
      inst: 38,
      lunge: 110,
      pillarDmg: 3,     // 1-shots pillars!
      aiRange: 130
    }
  },

  WEAPON_ORDER: ['sword', 'axe', 'spear', 'hammer'],

  // ================= DRAFT ACTIVE SKILLS (Slot E) =================
  SKILLS: {
    mirror: {
      id: 'mirror',
      name: 'Блок',
      fullName: 'Зеркальный блок',
      icon: '🪞',
      cd: 3.8,
      duration: 0.55,
      desc: 'На 0.55с ставит зеркальную стойку: вражеский удар или снаряд отбрасывает атакующего ×2!'
    },
    swap: {
      id: 'swap',
      name: 'Обмен',
      fullName: 'Обмен местами',
      icon: '🔄',
      cd: 5.0,
      desc: 'Луч меняет тебя и врага позициями — топ-комбо над лавой!'
    },
    grav: {
      id: 'grav',
      name: 'Грави',
      fullName: 'Грави-бомба',
      icon: '🧲',
      cd: 5.4,
      desc: 'Стягивает врагов в точку (прямо под топор или молот!), а затем взрывает!'
    },
    hook: {
      id: 'hook',
      name: 'Крюк',
      fullName: 'Энерго-крюк',
      icon: '🪝',
      cd: 3.9,
      desc: 'Хватает врага издалека и резко притягивает прямо под твоё оружие!'
    },
    blink: {
      id: 'blink',
      name: 'Блинк',
      fullName: 'Телепорт',
      icon: '⚡',
      cd: 4.2,
      desc: 'Мгновенный скачок к курсору (340px) — заход за спину или спасение над лавой!'
    }
  },

  // ================= MELEE ROGUELIKE DRAFT POOL =================
  CARDS: [
    // Active E skills
    {
      id: 'card_mirror',
      kind: 'skill',
      skillId: 'mirror',
      rarity: 'rare',
      icon: '🪞',
      title: 'Зеркальный блок',
      slotTag: 'АКТИВНЫЙ НАВЫК [E]',
      desc: 'На 0.55с контратакует любой удар ближнего боя или снаряд, отшвыривая врага с ×2 силой!'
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
      desc: 'Стягивает всех врагов в одну точку (под удар молота/топора!), а затем разносит взрывом!'
    },
    {
      id: 'card_hook',
      kind: 'skill',
      skillId: 'hook',
      rarity: 'common',
      icon: '🪝',
      title: 'Энерго-крюк',
      slotTag: 'АКТИВНЫЙ НАВЫК [E]',
      desc: 'Притягивает убегающего врага прямо в радиус твоего оружия!'
    },
    {
      id: 'card_blink',
      kind: 'skill',
      skillId: 'blink',
      rarity: 'rare',
      icon: '⚡',
      title: 'Блинк-телепорт',
      slotTag: 'АКТИВНЫЙ НАВЫК [E]',
      desc: 'Мгновенный телепорт к курсору: спасение над лавой или молниеносный удар в спину!'
    },

    // Melee Passive Mutators (Stackable!)
    {
      id: 'card_reach',
      kind: 'passive',
      passiveKey: 'reach',
      rarity: 'rare',
      icon: '📏',
      title: 'Длинный клинок',
      slotTag: 'МУТАТОР ОРУЖИЯ • СТАКАЕТСЯ',
      desc: '+22% к дальности, ширине и радиусу всех ударов твоего оружия!'
    },
    {
      id: 'card_wave',
      kind: 'passive',
      passiveKey: 'slashWave',
      rarity: 'epic',
      icon: '🌪️',
      title: 'Волна клинка',
      slotTag: 'МУТАТОР ОРУЖИЯ • СТАКАЕТСЯ',
      desc: 'Каждый удар оружием дополнительно выпускает перед собой режущую энерго-волну!'
    },
    {
      id: 'card_crusher',
      kind: 'passive',
      passiveKey: 'crusher',
      rarity: 'rare',
      icon: '💥',
      title: 'Сокрушитель',
      slotTag: 'МУТАТОР ОРУЖИЯ • СТАКАЕТСЯ',
      desc: '+30% к силе отталкивания оружия и +1 урон по разрушаемым колоннам!'
    },
    {
      id: 'card_haste',
      kind: 'passive',
      passiveKey: 'haste',
      rarity: 'common',
      icon: '⏱️',
      title: 'Бешеный темп',
      slotTag: 'ПАССИВКА • СТАКАЕТСЯ',
      desc: 'Атаки оружием, замах и перезарядка всех навыков ускорены на 22%!'
    },
    {
      id: 'card_berserk',
      kind: 'passive',
      passiveKey: 'berserk',
      rarity: 'epic',
      icon: '🔥',
      title: 'Ярость берсерка',
      slotTag: 'ПАССИВКА • СТАКАЕТСЯ',
      desc: 'Чем выше твоя Нестабильность, тем сильнее ты бьёшь (до +65% отталкивания) и быстрее бегаешь!'
    },
    {
      id: 'card_vamp',
      kind: 'passive',
      passiveKey: 'vamp',
      rarity: 'common',
      icon: '🩸',
      title: 'Вампиризм',
      slotTag: 'ПАССИВКА • СТАКАЕТСЯ',
      desc: 'Каждое попадание оружием снимает -20% твоей Нестабильности!'
    },
    {
      id: 'card_mine',
      kind: 'passive',
      passiveKey: 'dashMine',
      rarity: 'rare',
      icon: '💣',
      title: 'Мина после рывка',
      slotTag: 'МУТАТОР ПРОБЕЛА • СТАКАЕТСЯ',
      desc: 'Каждый рывок оставляет за тобой взрывную мину для преследователей!'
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
      id: 'card_armor',
      kind: 'passive',
      passiveKey: 'armor',
      rarity: 'common',
      icon: '🛡️',
      title: 'Каменный панцирь',
      slotTag: 'ПАССИВКА • СТАКАЕТСЯ',
      desc: 'Ты получаешь на 25% меньше отталкивания и крепче стоишь на ногах!'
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
    'Берсерк', 'Валькирия', 'Копейщик', 'Молот', 'Клинок', 'Рифт',
    'Фрост', 'Титан', 'Вулкан', 'Шквал', 'Секира', 'Страж'
  ]
};
