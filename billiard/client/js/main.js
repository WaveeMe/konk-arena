/**
 * КонкАрена: Бильярд — main.js. Точка входа: масштабирование канваса, ввод, фиксированный шаг 60 Гц.
 * Пока доступен только solo-режим (online добавит агент «Сеть»).
 * Управление: мышь — прицел; ЛКМ зажать — копить силу, отпустить — толчок; WASD — подруливание; R — рестарт.
 */
(function () {
  'use strict';
  var KA = window.KA;
  var C = KA.Config;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  canvas.width = C.table.width;
  canvas.height = C.table.height;

  // Масштаб под окно с сохранением пропорций 1200x700
  function fit() {
    var s = Math.min(window.innerWidth / canvas.width, window.innerHeight / canvas.height);
    canvas.style.width = Math.floor(canvas.width * s) + 'px';
    canvas.style.height = Math.floor(canvas.height * s) + 'px';
  }
  window.addEventListener('resize', fit);
  fit();

  // Параметры из адресной строки: ?difficulty=hard&bots=3&seed=1
  var q = new URLSearchParams(location.search);
  var game = KA.Solo.create({
    difficulty: q.get('difficulty'),
    bots: q.has('bots') ? +q.get('bots') : 3,
    seed: q.has('seed') ? +q.get('seed') : undefined,
  });
  KA.game = game; // для отладки и автотестов

  // --- ввод ---
  var mouse = { x: C.table.width / 2, y: C.table.height / 2 };
  var held = false, released = false;
  var keys = {};

  function toTable(e) {
    var r = canvas.getBoundingClientRect(); // учитываем CSS-масштаб канваса
    mouse.x = (e.clientX - r.left) * canvas.width / r.width;
    mouse.y = (e.clientY - r.top) * canvas.height / r.height;
  }
  canvas.addEventListener('mousemove', toTable);
  canvas.addEventListener('mousedown', function (e) { if (e.button === 0) { toTable(e); held = true; } });
  window.addEventListener('mouseup', function (e) { if (e.button === 0 && held) { toTable(e); held = false; released = true; } });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (e.code === 'KeyR') game.restart();
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].indexOf(e.code) >= 0) e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; held = false; });

  // --- игровой цикл: фиксированный шаг ---
  var DT = 1 / C.net.tickRate;
  var acc = 0, last = performance.now();
  function frame(now) {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    var n = 0;
    while (acc >= DT && n < C.net.maxStepsPerFrame) {
      game.update(DT, {
        aimX: mouse.x, aimY: mouse.y,
        charging: held, release: released,
        steerX: (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0),
        steerY: (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0),
      });
      released = false; // событие отпускания обрабатывается один раз
      acc -= DT; n++;
    }
    if (n >= C.net.maxStepsPerFrame) acc = 0;
    KA.Render.render(ctx, game.world, game.view(mouse));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
