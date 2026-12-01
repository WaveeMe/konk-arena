/**
 * КонкАрена: Бильярд — shared/physics.js
 * UMD: window.KA.Physics / module.exports.
 *
 * КОНТРАКТ
 * ----------------------------------------------------------------------------
 * Модуль детерминированный и без побочных эффектов: никакого DOM, сети, Date.now,
 * Math.random внутри step. Один и тот же код исполняется на сервере (авторитет),
 * в клиенте (предсказание своего шара) и в офлайн-режиме с ботами.
 *
 * Состояние мира (world) — ЧИСТЫЙ JSON (можно JSON.stringify / слать по сети):
 *   {
 *     time, tableW, tableH, pocketGrow,
 *     balls: { [id]: { id, x, y, vx, vy, r, mass, alive, colorIdx,
 *                      fx: { heavyUntil?, bounceUntil?, curve?: {dir, left} } } }
 *   }
 * Конфиг в JSON мира не хранится: он лежит во внутренней WeakMap (по объекту мира),
 * а для мира, пришедшего по сети (JSON.parse), берётся KA.Config по умолчанию.
 *
 * ФУНКЦИИ
 *   createWorld(config) -> world
 *   addBall(world, id, opts) -> ball          opts: { x, y, colorIdx, vx?, vy?, mass? }
 *   applyPush(world, id, dirX, dirY, power01, opts?) -> boolean
 *       импульс = lerp(minPower, 1, power01) * maxImpulse; скорость += импульс / масса.
 *       opts.curveDir (-1|1) включает закрутку. false, если шар мёртв / нулевое направление.
 *   applySteer(world, id, dirX, dirY, dt)     WASD-подруливание (steerFraction * maxImpulse / с)
 *   step(world, dt) -> events[]
 *   setHeavy(world, id, duration?), setBounce(world, id, duration?), stopBall(world, id)
 *   setPocketGrow(world, roundTime), aliveBalls(world), spawnPositions(config, n)
 *   aliveCount(world), winnerId(world)
 *
 * СОБЫТИЯ step:
 *   { type: 'pocket',  id, pocketIdx, x, y }
 *   { type: 'wall',    id, x, y, speed, nx, ny }       // speed — нормальная скорость до отскока
 *   { type: 'collide', a, b, x, y, impact }            // impact — нормальная скорость сближения
 * ----------------------------------------------------------------------------
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else { root.KA = root.KA || {}; root.KA.Physics = factory(root.KA && root.KA.Config); }
})(typeof self !== 'undefined' ? self : this, function (DefaultConfig) {
  'use strict';

  // Служебные константы алгоритма (не баланс): подшаги и безопасность.
  const MAX_SUBSTEPS = 16;        // потолок числа подшагов
  const SUBSTEP_TRAVEL = 0.5;     // за подшаг шар смещается не больше r * этого значения

  const configs = new WeakMap();
  function cfgOf(world) { return configs.get(world) || DefaultConfig; }

  function createWorld(config) {
    const cfg = config || DefaultConfig;
    const world = {
      time: 0,
      tableW: cfg.table.width,
      tableH: cfg.table.height,
      pocketGrow: 0,
      balls: {},
    };
    configs.set(world, cfg);
    return world;
  }

  // Расстановка n шаров по кругу вокруг центра стола. Берётся фаза (0 или pi/n),
  // при которой точки дальше всего от луз (стол симметричен, поэтому расстановка тоже).
  function spawnPositions(config, n) {
    const cfg = config || DefaultConfig;
    const cx = cfg.table.width / 2, cy = cfg.table.height / 2;
    const R = cfg.spawn.radiusFactor * cfg.table.height;
    function build(phase) {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = phase + (2 * Math.PI * i) / n;
        pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R });
      }
      return pts;
    }
    function minPocketDist(pts) {
      let m = Infinity;
      for (const p of pts) for (const k of cfg.pockets) m = Math.min(m, Math.hypot(p.x - k.x, p.y - k.y));
      return m;
    }
    const a = build(0), b = build(Math.PI / Math.max(n, 1));
    return minPocketDist(b) > minPocketDist(a) ? b : a;
  }

  function addBall(world, id, opts) {
    const cfg = cfgOf(world);
    opts = opts || {};
    let x = opts.x, y = opts.y;
    if (x == null || y == null) {
      const slots = spawnPositions(cfg, cfg.room.maxPlayers);
      const p = slots[Object.keys(world.balls).length % slots.length];
      x = p.x; y = p.y;
    }
    const ball = {
      id: id, x: x, y: y, vx: opts.vx || 0, vy: opts.vy || 0,
      r: opts.r || cfg.ball.radius,
      mass: opts.mass || cfg.ball.mass,
      baseMass: opts.mass || cfg.ball.mass, // масса без эффекта «Тяжёлый»
      alive: true,
      colorIdx: opts.colorIdx || 0,
      fx: {},
    };
    world.balls[id] = ball;
    return ball;
  }

  function aliveBalls(world) {
    const out = [];
    for (const id in world.balls) if (world.balls[id].alive) out.push(world.balls[id]);
    return out;
  }
  function aliveCount(world) { return aliveBalls(world).length; }
  function winnerId(world) {
    const a = aliveBalls(world);
    return a.length === 1 ? a[0].id : null;
  }

  function clampSpeed(b, maxSpeed) {
    const s = Math.hypot(b.vx, b.vy);
    if (s > maxSpeed) { const k = maxSpeed / s; b.vx *= k; b.vy *= k; }
  }

  function applyPush(world, id, dirX, dirY, power01, opts) {
    const cfg = cfgOf(world);
    const b = world.balls[id];
    if (!b || !b.alive) return false;
    const len = Math.hypot(dirX, dirY);
    if (!(len > 0)) return false;
    const p = Math.min(1, Math.max(0, power01 || 0));
    const impulse = (cfg.push.minPower + (1 - cfg.push.minPower) * p) * cfg.push.maxImpulse;
    b.vx += (dirX / len) * impulse / b.mass;
    b.vy += (dirY / len) * impulse / b.mass;
    clampSpeed(b, cfg.friction.maxSpeed);
    if (opts && opts.curveDir) {
      b.fx.curve = { dir: opts.curveDir > 0 ? 1 : -1, left: cfg.skills.curve.curveDuration };
    }
    return true;
  }

  function applySteer(world, id, dirX, dirY, dt) {
    const cfg = cfgOf(world);
    const b = world.balls[id];
    if (!b || !b.alive) return false;
    const len = Math.hypot(dirX, dirY);
    if (!(len > 0)) return false;
    const imp = cfg.push.steerFraction * cfg.push.maxImpulse * dt;
    b.vx += (dirX / len) * imp / b.mass;
    b.vy += (dirY / len) * imp / b.mass;
    clampSpeed(b, cfg.friction.maxSpeed);
    b.steerTime = world.time; // чтобы порог остановки не гасил подруливание на малой скорости
    return true;
  }

  function setHeavy(world, id, duration) {
    const b = world.balls[id];
    if (!b || !b.alive) return false;
    const d = duration != null ? duration : cfgOf(world).skills.heavy.duration;
    b.fx.heavyUntil = world.time + d;
    b.mass = (b.baseMass || cfgOf(world).ball.mass) * cfgOf(world).skills.heavy.massMultiplier;
    return true;
  }

  function setBounce(world, id, duration) {
    const b = world.balls[id];
    if (!b || !b.alive) return false;
    const d = duration != null ? duration : cfgOf(world).skills.bounce.duration;
    b.fx.bounceUntil = world.time + d;
    return true;
  }

  function stopBall(world, id) {
    const b = world.balls[id];
    if (!b) return false;
    b.vx = 0; b.vy = 0;
    delete b.fx.curve;
    return true;
  }

  // Рост луз: после growAfter секунд раунда радиус растёт growRate ед/с до maxRadius.
  function setPocketGrow(world, t) {
    const pk = cfgOf(world).pocket;
    const g = Math.max(0, (t - pk.growAfter) * pk.growRate);
    world.pocketGrow = Math.min(g, Math.max(0, pk.maxRadius - pk.radius));
    return world.pocketGrow;
  }

  // Масса по эффекту «Тяжёлый»: x multiplier, пока heavyUntil > time.
  function syncMass(world, b, cfg) {
    const heavy = b.fx.heavyUntil != null && b.fx.heavyUntil > world.time;
    b.mass = (b.baseMass || cfg.ball.mass) * (heavy ? cfg.skills.heavy.massMultiplier : 1);
    if (!heavy && b.fx.heavyUntil != null) delete b.fx.heavyUntil;
    if (b.fx.bounceUntil != null && b.fx.bounceUntil <= world.time) delete b.fx.bounceUntil;
  }

  function checkPockets(world, cfg, events) {
    const cr = (cfg.pocket.radius + world.pocketGrow) * cfg.pocket.captureFactor;
    for (const id in world.balls) {
      const b = world.balls[id];
      if (!b.alive) continue;
      for (let i = 0; i < cfg.pockets.length; i++) {
        const p = cfg.pockets[i];
        if (Math.hypot(b.x - p.x, b.y - p.y) < cr) {
          b.alive = false; b.vx = 0; b.vy = 0;
          events.push({ type: 'pocket', id: b.id, pocketIdx: i, x: b.x, y: b.y });
          break;
        }
      }
    }
  }

  function wallHit(world, b, cfg, nx, ny, vn, events) {
    // vn < 0 — шар летит в борт; нормаль (nx, ny) направлена внутрь стола
    if (vn >= 0) return;
    const rest = cfg.table.wallRestitution;
    // отражаем нормальную составляющую
    b.vx -= (1 + rest) * vn * nx;
    b.vy -= (1 + rest) * vn * ny;
    events.push({ type: 'wall', id: b.id, x: b.x, y: b.y, speed: -vn, nx: nx, ny: ny });
    if (b.fx.bounceUntil != null && b.fx.bounceUntil > world.time) {
      const k = cfg.skills.bounce.wallSpeedBoost;
      b.vx *= k; b.vy *= k;
      clampSpeed(b, cfg.friction.maxSpeed);
    }
  }

  function walls(world, b, cfg, events) {
    const W = world.tableW, H = world.tableH, r = b.r;
    if (b.x < r) { b.x = r; wallHit(world, b, cfg, 1, 0, b.vx, events); }
    else if (b.x > W - r) { b.x = W - r; wallHit(world, b, cfg, -1, 0, -b.vx, events); }
    if (b.y < r) { b.y = r; wallHit(world, b, cfg, 0, 1, b.vy, events); }
    else if (b.y > H - r) { b.y = H - r; wallHit(world, b, cfg, 0, -1, -b.vy, events); }
  }

  function clampInside(world, b) {
    b.x = Math.min(world.tableW - b.r, Math.max(b.r, b.x));
    b.y = Math.min(world.tableH - b.r, Math.max(b.r, b.y));
  }

  function collide(world, a, b, cfg, events) {
    let dx = b.x - a.x, dy = b.y - a.y;
    const minD = a.r + b.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD) return;
    let d = Math.sqrt(d2);
    if (d < 1e-9) { dx = 1; dy = 0; d = 1e-9; } // совпали центрами — разводим по оси X
    const nx = dx / d, ny = dy / d;
    // разведение пересечения: легче шар сдвигается больше
    const overlap = minD - d;
    const total = a.mass + b.mass;
    a.x -= nx * overlap * (b.mass / total); a.y -= ny * overlap * (b.mass / total);
    b.x += nx * overlap * (a.mass / total); b.y += ny * overlap * (a.mass / total);
    // импульс по линии удара
    const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; // > 0 — сближаются
    if (vn <= 0) return;
    const j = (1 + cfg.ball.restitution) * vn / (1 / a.mass + 1 / b.mass);
    a.vx -= (j / a.mass) * nx; a.vy -= (j / a.mass) * ny;
    b.vx += (j / b.mass) * nx; b.vy += (j / b.mass) * ny;
    events.push({ type: 'collide', a: a.id, b: b.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, impact: vn });
  }

  function step(world, dt) {
    const cfg = cfgOf(world);
    const events = [];
    const fr = cfg.friction;
    setPocketGrow(world, world.time);
    const ids = Object.keys(world.balls);
    let vmax = 0, rmin = cfg.ball.radius;
    for (const id of ids) {
      const b = world.balls[id];
      if (!b.alive) continue;
      syncMass(world, b, cfg);
      vmax = Math.max(vmax, Math.hypot(b.vx, b.vy));
      rmin = Math.min(rmin, b.r);
    }
    const n = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(vmax * dt / (rmin * SUBSTEP_TRAVEL))));
    const h = dt / n;
    const damp = Math.exp(-fr.linearDamping * h);

    for (let s = 0; s < n; s++) {
      for (const id of ids) {
        const b = world.balls[id];
        if (!b.alive) continue;
        // закрутка: поворот вектора скорости на curveAngle за curveDuration
        const c = b.fx.curve;
        if (c) {
          const dtc = Math.min(h, c.left);
          const ang = c.dir * cfg.skills.curve.curveAngle * (dtc / cfg.skills.curve.curveDuration);
          const cs = Math.cos(ang), sn = Math.sin(ang);
          const vx = b.vx * cs - b.vy * sn, vy = b.vx * sn + b.vy * cs;
          b.vx = vx; b.vy = vy;
          c.left -= h;
          if (c.left <= 1e-9) delete b.fx.curve;
        }
        // интеграция
        b.x += b.vx * h; b.y += b.vy * h;
        // трение
        let sp = Math.hypot(b.vx, b.vy);
        if (sp > 0) {
          sp = Math.max(0, sp * damp - fr.rollDecel * h);
          const k = sp / Math.hypot(b.vx, b.vy);
          b.vx *= k; b.vy *= k;
          const steering = b.steerTime != null && world.time - b.steerTime < dt * 1.5;
          if (sp < fr.stopSpeed && !steering) { b.vx = 0; b.vy = 0; }
        }
        clampSpeed(b, fr.maxSpeed);
      }
      checkPockets(world, cfg, events);
      for (const id of ids) {
        const b = world.balls[id];
        if (b.alive) walls(world, b, cfg, events);
      }
      for (let i = 0; i < ids.length; i++) {
        const a = world.balls[ids[i]];
        if (!a.alive) continue;
        for (let j = i + 1; j < ids.length; j++) {
          const b = world.balls[ids[j]];
          if (b.alive) collide(world, a, b, cfg, events);
        }
      }
      for (const id of ids) {
        const b = world.balls[id];
        if (!b.alive) continue;
        clampSpeed(b, fr.maxSpeed);
        clampInside(world, b); // разведение не должно выталкивать шар за стол
      }
      checkPockets(world, cfg, events);
    }

    world.time += dt;
    setPocketGrow(world, world.time);
    return events;
  }

  return {
    implemented: true,
    createWorld: createWorld,
    addBall: addBall,
    applyPush: applyPush,
    applySteer: applySteer,
    step: step,
    setHeavy: setHeavy,
    setBounce: setBounce,
    stopBall: stopBall,
    setPocketGrow: setPocketGrow,
    aliveBalls: aliveBalls,
    aliveCount: aliveCount,
    winnerId: winnerId,
    spawnPositions: spawnPositions,
  };
});
