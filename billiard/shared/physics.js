/**
 * КонкАрена: Бильярд — shared/physics.js  (ЗАГЛУШКА, физику пишет следующий агент)
 * UMD: window.KA.Physics / module.exports.
 *
 * КОНТРАКТ
 * ----------------------------------------------------------------------------
 * Модуль детерминированный и без побочных эффектов: никакого DOM, сети, Date.now,
 * Math.random внутри step (если нужен рандом — через world.rngState, чистый JSON).
 * Один и тот же код исполняется на сервере (авторитет), в клиенте (предсказание
 * своего шара) и в офлайн-режиме с ботами.
 *
 * Состояние мира (world) — ЧИСТЫЙ JSON (можно JSON.stringify / слать по сети):
 *   {
 *     time: number,                       // секунд с начала раунда
 *     tableW: number, tableH: number,
 *     pocketGrow: number,                 // текущая прибавка к радиусу луз (ед.)
 *     balls: {                            // словарь по id игрока
 *       [id]: {
 *         id: string,
 *         x, y, vx, vy: number,
 *         r: number, mass: number,        // mass может временно меняться навыком «Тяжёлый»
 *         alive: boolean,                 // false — упал в лузу (выбыл до конца раунда)
 *         colorIdx: number,
 *         fx: {                           // эффекты навыков (все поля опциональны)
 *           heavyUntil?: number,          //   world.time, до которого действует масса x3
 *           bounceUntil?: number,         //   до какого времени отскок ускоряет
 *           curve?: { dir: -1|1, left: number } // активная закрутка: осталось секунд
 *         }
 *       }
 *     }
 *   }
 *
 * ФУНКЦИИ
 *   createWorld(config) -> world
 *       config = KA.Config (или его переопределение для тестов).
 *   addBall(world, id, opts) -> ball
 *       opts: { x, y, colorIdx, vx?, vy? }. Если x/y не заданы — поставить по spawn-кругу.
 *   applyPush(world, id, dirX, dirY, power01, opts?) -> boolean
 *       Импульс шару: dir нормализуется внутри, power01 в [0..1] -> импульс
 *       = lerp(minPower, 1, power01) * config.push.maxImpulse. opts.curveDir (-1|1)
 *       включает закрутку для этого толчка. Перезарядку толчка проверяет вызывающий
 *       (сервер/клиент), физика кулдауны не хранит. Возвращает false, если шар мёртв.
 *   applySteer(world, id, dirX, dirY, dt)  // WASD-подруливание (steerFraction), по желанию
 *   step(world, dt) -> events[]
 *       Один фиксированный шаг (dt = 1/config.net.tickRate). Порядок: интеграция,
 *       трение, борта, столкновения шар-шар (импульс по линии удара, упругость),
 *       лузы, рост луз после pocket.growAfter. Мутирует world, возвращает события.
 *
 * СОБЫТИЯ (элементы массива, который возвращает step):
 *   { type: 'pocket',  id, pocketIdx, x, y }              // шар упал в лузу
 *   { type: 'wall',    id, x, y, speed, nx, ny }          // удар о борт (speed — до отскока)
 *   { type: 'collide', a, b, x, y, impact }               // столкновение шаров; impact — нормальная
 *                                                         //   составляющая относительной скорости
 *
 * Прочее: aliveCount(world), winnerId(world) — по желанию.
 * ----------------------------------------------------------------------------
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.KA = root.KA || {}; root.KA.Physics = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function notImplemented(name) {
    throw new Error('KA.Physics.' + name + ': не реализовано (заглушка Архитектора)');
  }

  return {
    implemented: false,
    createWorld: function (config) { return notImplemented('createWorld'); },
    addBall: function (world, id, opts) { return notImplemented('addBall'); },
    applyPush: function (world, id, dirX, dirY, power01, opts) { return notImplemented('applyPush'); },
    step: function (world, dt) { return notImplemented('step'); },
  };
});
