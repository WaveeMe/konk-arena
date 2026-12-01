/**
 * КонкАрена: Бильярд — shared/bots.js
 * UMD: window.KA.Bots / module.exports. Чистая логика ботов: без DOM, сети, Date.now, Math.random.
 *
 * botThink(world, botId, state, config, rng) -> решение | null
 *   решение: { aimX, aimY, power01, push: true }
 *     aimX/aimY — точка прицеливания в координатах стола (направление = точка - позиция шара бота).
 *   state — изменяемый объект бота (создаётся newBotState()):
 *     cooldown  — оставшаяся перезарядка толчка, с (уменьшает и выставляет вызывающий код);
 *     fireAt    — время мира (world.time), когда бот «среагирует» и ударит (null — ещё не запланировано);
 *     nextThinkAt — не раньше этого времени планируется следующий удар.
 *   Бот не бьёт, пока cooldown > 0; после готовности ждёт реакцию 0.4–0.9 с (config.bots.reactMin/Max
 *   * reactMul уровня сложности), затем целится по ТЕКУЩЕЙ позиции мира. Удар откладывается (null),
 *   если траектория ведёт в лузу самого бота.
 *   Сложность: config.bots.difficulty (easy|normal|hard) либо state.difficulty.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else { root.KA = root.KA || {}; root.KA.Bots = factory(root.KA && root.KA.Config); }
})(typeof self !== 'undefined' ? self : this, function (DefaultConfig) {
  'use strict';

  // Детерминированный ГСЧ (возвращает функцию () -> [0,1)).
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function newBotState(difficulty) {
    return { cooldown: 0, fireAt: null, nextThinkAt: 0, difficulty: difficulty || null };
  }

  function level(config, state) {
    const b = config.bots;
    const name = (state && state.difficulty) || b.difficulty;
    return b.levels[name] || b.levels.normal;
  }

  // Расстояние от точки до отрезка AB.
  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
  }

  // Примерная дальность пробега шара при заданной стартовой скорости v0 (демпфирование + постоянное торможение).
  function travelDistance(config, v0) {
    const f = config.friction;
    // v(t) ~ v0*e^{-k t} - a t  ->  грубая оценка: v0/k, поправка на rollDecel
    const d = v0 / f.linearDamping - (f.rollDecel / (f.linearDamping * f.linearDamping)) * 0.5;
    return Math.max(0, d);
  }

  function powerForSpeed(config, v0) {
    const p = config.push;
    const k = Math.min(1, Math.max(0, v0 / p.maxImpulse));
    return Math.min(1, Math.max(0, (k - p.minPower) / (1 - p.minPower)));
  }
  function speedForPower(config, p01) {
    const p = config.push;
    return (p.minPower + (1 - p.minPower) * p01) * p.maxImpulse;
  }

  // Опасно ли лететь из (bx,by) в направлении (dx,dy) (единичное) на дальность len: проходит ли шар рядом с лузой.
  function pocketOnPath(world, config, bx, by, dx, dy, len) {
    const rad = (config.pocket.radius + (world.pocketGrow || 0)) * config.pocket.captureFactor
      + config.bots.pocketDangerMargin;
    const ex = bx + dx * len, ey = by + dy * len;
    for (const p of config.pockets) {
      if (distToSegment(p.x, p.y, bx, by, ex, ey) < rad) return true;
    }
    return false;
  }

  function nearestPocket(config, x, y) {
    let best = null, bd = Infinity;
    for (const p of config.pockets) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // Выбор цели и расчёт идеального (без шума) прицела: { dx, dy, dist } либо null.
  function planShot(world, config, me) {
    let target = null, td = Infinity;
    for (const id in world.balls) {
      const b = world.balls[id];
      if (!b.alive || b === me) continue;
      const d = Math.hypot(b.x - me.x, b.y - me.y);
      if (d < td) { td = d; target = b; }
    }
    if (!target) return null;
    // упреждение: движущуюся цель бьём в предполагаемую точку через время подлёта
    const tFly = Math.hypot(target.x - me.x, target.y - me.y) / (config.push.maxImpulse * 0.6);
    const lead = Math.min(tFly, 0.5);
    const tp = { x: target.x + target.vx * lead, y: target.y + target.vy * lead, r: target.r };
    const pk = nearestPocket(config, tp.x, tp.y);
    let ux = pk.x - tp.x, uy = pk.y - tp.y;
    const ul = Math.hypot(ux, uy) || 1;
    ux /= ul; uy /= ul;
    const R = me.r + tp.r;
    // точка касания: «за» соперником относительно лузы
    const cx = tp.x - ux * R, cy = tp.y - uy * R;
    let ax = cx, ay = cy;
    // если путь к точке касания проходит сквозь соперника (бот по ту сторону) — бьём прямо в центр
    if (distToSegment(tp.x, tp.y, me.x, me.y, cx, cy) < R * 0.9) { ax = tp.x; ay = tp.y; }
    const dx = ax - me.x, dy = ay - me.y;
    const dl = Math.hypot(dx, dy);
    if (!(dl > 1e-6)) return null;
    return {
      dx: dx / dl, dy: dy / dl, dist: Math.hypot(target.x - me.x, target.y - me.y), target: target,
      toPocket: ul, // расстояние от цели до ближайшей лузы
    };
  }

  function botThink(world, botId, state, config, rng) {
    config = config || DefaultConfig;
    const me = world.balls[botId];
    if (!me || !me.alive) { state.fireAt = null; return null; }
    if (state.cooldown > 0) { state.fireAt = null; return null; }
    const lv = level(config, state);
    const now = world.time;

    if (state.fireAt == null) {
      if (now < state.nextThinkAt) return null;
      const react = config.bots.reactMin + rng() * (config.bots.reactMax - config.bots.reactMin);
      state.fireAt = now + react * lv.reactMul;
      return null;
    }
    if (now < state.fireAt) return null;

    const plan = planShot(world, config, me);
    if (!plan) { state.fireAt = null; state.nextThinkAt = now + config.bots.thinkInterval; return null; }

    // сила по расстоянию: нужен запас, чтобы долететь и толкнуть; шум по сложности
    // нужная скорость цели после удара ~ toPocket * damping (+запас), плюс потеря скорости бота по пути
    const k = config.friction.linearDamping;
    const needAtImpact = plan.toPocket * k * 1.15 + 120;
    let p01 = Math.max(config.bots.minPower, powerForSpeed(config, needAtImpact + plan.dist * k));
    p01 = Math.min(1, Math.max(0, p01 + (rng() * 2 - 1) * lv.powerNoise));
    const err = (rng() * 2 - 1) * config.bots.aimErrorRad * lv.aimErrorMul;
    const cs = Math.cos(err), sn = Math.sin(err);
    const dx = plan.dx * cs - plan.dy * sn, dy = plan.dx * sn + plan.dy * cs;

    // безопасность: ограничиваем путь до цели (после удара шар теряет скорость) и не ведём себя в лузу
    const reach = Math.min(plan.dist, travelDistance(config, speedForPower(config, p01)));
    if (pocketOnPath(world, config, me.x, me.y, dx, dy, reach)) {
      state.fireAt = null;
      state.nextThinkAt = now + config.bots.thinkInterval;
      return null;
    }

    state.fireAt = null;
    state.nextThinkAt = now + config.bots.thinkInterval;
    return { aimX: me.x + dx * plan.dist, aimY: me.y + dy * plan.dist, power01: p01, push: true };
  }

  return {
    botThink: botThink,
    newBotState: newBotState,
    mulberry32: mulberry32,
    // экспорт для тестов
    _planShot: planShot,
    _pocketOnPath: pocketOnPath,
  };
});
