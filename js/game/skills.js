/* ==========================================================================
   KonkArena — 9 Skills, 3 Builds, Base Dash & Comeback Draft System
   ========================================================================== */
window.KA = window.KA || {};

KA.SKILLS = (() => {
  const BUILDS = {
    anvil:   { id: 'anvil',   name: 'НАКОВАЛЬНЯ', role: 'Защита',      ribbonClass: 'ribbon-anvil' },
    whip:    { id: 'whip',    name: 'ХЛЫСТ',      role: 'Агрессия',    ribbonClass: 'ribbon-whip' },
    spinner: { id: 'spinner', name: 'ЮЛА',        role: 'Мобильность', ribbonClass: 'ribbon-spinner' }
  };

  const BASE_DASH = {
    id: 'base_dash',
    slot: 'lmb',
    name: 'Базовый рывок',
    icon: 'assets/icons/base_dash.svg',
    cooldown: 2.5,
    desc: 'Быстрый рывок в сторону курсора.'
  };

  const LIST = {
    // ===== SLOT 1: PASSIVES (Before Match) =====
    passive_heavy: {
      id: 'passive_heavy',
      slot: 'passive',
      build: 'anvil',
      name: 'Тяжёлый шар',
      icon: 'assets/icons/passive_heavy.svg',
      ballSprite: 'heavy',
      desc: [
        'Шар тяжелее на 45%, крупнее и мощнее: +22% урона, мощный отброс и -25% входящего отброса.',
        'УР. 2: +34% урона, ещё крупнее шар и -38% входящего отброса.',
        'УР. 3: +46% урона, сокрушительный удар и -50% входящего отброса.'
      ]
    },
    passive_chain: {
      id: 'passive_chain',
      slot: 'passive',
      build: 'whip',
      name: 'Длинная цепь',
      icon: 'assets/icons/passive_chain.svg',
      ballSprite: 'normal',
      desc: [
        'Цепь длиннее на 36% — огромный радиус размаха и выше линейная скорость шара на дуге.',
        'УР. 2: Цепь длиннее на 50%, +12% ускорения разгона на виражах.',
        'УР. 3: Цепь длиннее на 64%, +22% ускорения и жгучие хлёсткие удары.'
      ]
    },
    passive_light: {
      id: 'passive_light',
      slot: 'passive',
      build: 'spinner',
      name: 'Лёгкий шар',
      icon: 'assets/icons/passive_light.svg',
      ballSprite: 'light',
      desc: [
        'Шар легче на 30%, молниеносно набирает жар, +13% скорости бега и -18% перезарядки навыков.',
        'УР. 2: +20% скорости бега, -26% перезарядки и ещё быстрее раскрутка.',
        'УР. 3: +26% скорости бега, -34% перезарядки и мгновенный разогрев.'
      ]
    },

    // ===== SLOT 2: LMB MODIFIERS (After Round 1, replaces Base Dash) =====
    lmb_anchor: {
      id: 'lmb_anchor',
      slot: 'lmb',
      build: 'anvil',
      name: 'Вкопаться',
      icon: 'assets/icons/lmb_anchor.svg',
      cooldown: [3.2, 2.6, 2.0],
      desc: [
        'Фиксируешься на 0.75с (иммунитет к отбросу) и резко стягиваешь шар к себе, закручивая его вокруг брони.',
        'УР. 2: Стяжка сильнее, перезарядка 2.6с и ударная волна при фиксации.',
        'УР. 3: Мощнейшая пружина шара, перезарядка 2.0с и мгновенный разогрев.'
      ]
    },
    lmb_snap: {
      id: 'lmb_snap',
      slot: 'lmb',
      build: 'whip',
      name: 'Щелчок',
      icon: 'assets/icons/lmb_snap.svg',
      cooldown: [2.8, 2.2, 1.7],
      desc: [
        'Хлёсткий рывок цепи: мгновенно ускоряет шар прямо к курсору до раскалённой скорости!',
        'УР. 2: Импульс мощнее на 22%, перезарядка 2.2с.',
        'УР. 3: Сверхзвуковой щелчок (+40% импульса), перезарядка 1.7с.'
      ]
    },
    lmb_evade: {
      id: 'lmb_evade',
      slot: 'lmb',
      build: 'spinner',
      name: 'Рывок-уклонение',
      icon: 'assets/icons/lmb_evade.svg',
      cooldown: [2.3, 1.85, 1.45],
      desc: [
        'Стремительный уворот с 0.24с неуязвимости и сохранением инерции шара — идеально для петли!',
        'УР. 2: Дальше рывок, перезарядка 1.85с и дополнительный разгон шара.',
        'УР. 3: Неуязвимость 0.34с, перезарядка 1.45с и вихревой след.'
      ]
    },

    // ===== SLOT 3: RMB ACTIVES (After Round 2) =====
    rmb_parry: {
      id: 'rmb_parry',
      slot: 'rmb',
      build: 'anvil',
      name: 'Парирование',
      icon: 'assets/icons/rmb_parry.svg',
      cooldown: [5.2, 4.2, 3.4],
      desc: [
        'На 0.5с включает золотое парирование: столкновение шаров ОГЛУШАЕТ врага на 1.4с и отбивает его шар!',
        'УР. 2: Окно 0.65с, оглушение 1.75с, перезарядка 4.2с.',
        'УР. 3: Окно 0.8с, оглушение 2.1с и мгновенно раскаляет твой шар!'
      ]
    },
    rmb_cannon: {
      id: 'rmb_cannon',
      slot: 'rmb',
      build: 'whip',
      name: 'Выстрел ядром',
      icon: 'assets/icons/rmb_cannon.svg',
      cooldown: [6.0, 5.0, 4.0],
      desc: [
        'Отцепляет шар и запускает его в курсор как раскалённое ядро! Через 1.5с шар притягивается назад.',
        'УР. 2: Выстрел на 20% быстрее, перезарядка 5.0с.',
        'УР. 3: +35% скорости снаряда, перезарядка 4.0с и мощный обратный хлыст!'
      ]
    },
    rmb_turbo: {
      id: 'rmb_turbo',
      slot: 'rmb',
      build: 'spinner',
      name: 'Турбо-крутка',
      icon: 'assets/icons/rmb_turbo.svg',
      cooldown: [6.2, 5.1, 4.2],
      desc: [
        'На 2.0с шар сам бешено вращается вокруг тебя на идеальной орбите, раскаляясь до оранжевого!',
        'УР. 2: Длительность 2.5с, выше угловая скорость, перезарядка 5.1с.',
        'УР. 3: Длительность 3.0с, ураганная орбита и +15% скорости бега!'
      ]
    }
  };

  function getBySlot(slot) {
    return Object.values(LIST).filter(s => s.slot === slot);
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Build draft options for a gladiator at a given draft stage:
  // stage 0: Pre-match Passive
  // stage 1: After Round 1 -> LMB Modifier
  // stage 2: After Round 2 -> RMB Active
  // stage 3+: Upgrade existing skills (or offer extra comeback choices up to 4!)
  function generateDraftOptions(gladiator, draftStage, isComeback) {
    const targetCount = isComeback ? 4 : 3;
    let pool = [];

    if (draftStage === 0) {
      pool = getBySlot('passive').map(s => ({ skill: s, nextLevel: 1, isUpgrade: false }));
      // If comeback (not applicable pre-match, but safe): keep unique 3 + bonus upgrade preview
    } else if (draftStage === 1) {
      pool = getBySlot('lmb').map(s => ({ skill: s, nextLevel: 1, isUpgrade: false }));
      if (isComeback && gladiator.skills.passive) {
        // 4th comeback card: upgrade current passive right away!
        const pSkill = LIST[gladiator.skills.passive.id];
        if (pSkill && gladiator.skills.passive.level < 3) {
          pool.push({ skill: pSkill, nextLevel: gladiator.skills.passive.level + 1, isUpgrade: true });
        }
      }
    } else if (draftStage === 2) {
      pool = getBySlot('rmb').map(s => ({ skill: s, nextLevel: 1, isUpgrade: false }));
      if (isComeback) {
        // 4th comeback card: upgrade current LMB or Passive!
        const candidates = [gladiator.skills.lmb, gladiator.skills.passive].filter(Boolean);
        for (const c of candidates) {
          const sk = LIST[c.id];
          if (sk && c.level < 3) {
            pool.push({ skill: sk, nextLevel: c.level + 1, isUpgrade: true });
            break;
          }
        }
      }
    } else {
      // Upgrade taken skills!
      const owned = [gladiator.skills.passive, gladiator.skills.lmb, gladiator.skills.rmb].filter(Boolean);
      for (const item of owned) {
        if (item.level < 3) {
          pool.push({ skill: LIST[item.id], nextLevel: item.level + 1, isUpgrade: true });
        }
      }
      // Also allow switching to a level-2 alternative skill if comeback needs 4 options or pool < targetCount
      if (pool.length < targetCount) {
        const allOthers = shuffle(Object.values(LIST)).filter(
          s => !owned.some(o => o.id === s.id)
        );
        for (const alt of allOthers) {
          if (pool.length >= targetCount) break;
          pool.push({ skill: alt, nextLevel: 2, isUpgrade: false, isSwap: true });
        }
      }
    }

    return shuffle(pool).slice(0, targetCount);
  }

  function detectBuild(gladiator) {
    const counts = { anvil: 0, whip: 0, spinner: 0 };
    ['passive', 'lmb', 'rmb'].forEach(slot => {
      const entry = gladiator.skills[slot];
      if (entry && LIST[entry.id]) {
        counts[LIST[entry.id].build]++;
      }
    });
    let best = null;
    let bestCount = 0;
    for (const k of Object.keys(counts)) {
      if (counts[k] > bestCount) {
        bestCount = counts[k];
        best = k;
      }
    }
    if (bestCount >= 2) return BUILDS[best];
    return null;
  }

  return {
    BUILDS,
    BASE_DASH,
    LIST,
    getBySlot,
    generateDraftOptions,
    detectBuild
  };
})();
