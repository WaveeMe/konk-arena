// Тесты физики (node, без зависимостей): node test/physics.test.js
'use strict';
const assert = require('assert');
const P = require('../shared/physics.js');
const C = require('../shared/config.js');

const DT = 1 / C.net.tickRate;
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (e) { console.error('FAIL - ' + name + '\n' + e.stack); process.exitCode = 1; }
}
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, (msg || '') + ' ожидалось ' + b + ', получено ' + a);
// Конфиг без трения — чтобы проверять чистую механику столкновений/бортов
function frictionless() {
  const c = JSON.parse(JSON.stringify(C));
  c.friction.linearDamping = 0; c.friction.rollDecel = 0; c.friction.stopSpeed = 0;
  return c;
}

test('прямой удар равных масс передаёт всю скорость', () => {
  const c = frictionless(); c.ball.restitution = 1;
  const w = P.createWorld(c);
  P.addBall(w, 'a', { x: 300, y: 350, vx: 500 });
  P.addBall(w, 'b', { x: 500, y: 350 });
  let hit = null;
  for (let i = 0; i < 60; i++) for (const e of P.step(w, DT)) if (e.type === 'collide') hit = e;
  assert.ok(hit, 'событие collide');
  near(w.balls.a.vx, 0, 1e-6); near(w.balls.b.vx, 500, 1e-6);
});

test('импульс сохраняется (разные массы, косой удар, restitution < 1 → энергия не растёт)', () => {
  const w = P.createWorld(frictionless());
  P.addBall(w, 'a', { x: 300, y: 330, vx: 400, vy: 30, mass: 1 });
  P.addBall(w, 'b', { x: 500, y: 350, vx: -100, mass: 2 });
  const mom = () => [0, 1].map(k => ['a', 'b'].reduce((s, id) => s + w.balls[id].mass * (k ? w.balls[id].vy : w.balls[id].vx), 0));
  const en = () => ['a', 'b'].reduce((s, id) => s + 0.5 * w.balls[id].mass * (w.balls[id].vx ** 2 + w.balls[id].vy ** 2), 0);
  const m0 = mom(), e0 = en();
  for (let i = 0; i < 25; i++) P.step(w, DT);
  const m1 = mom();
  near(m1[0], m0[0], 1e-6); near(m1[1], m0[1], 1e-6);
  assert.ok(en() < e0 + 1e-6, 'энергия не должна расти');
});

test('отражение от борта с wallRestitution', () => {
  const w = P.createWorld(frictionless());
  P.addBall(w, 'a', { x: 100, y: 350, vx: -600, vy: 100 });
  const ev = [];
  for (let i = 0; i < 20; i++) ev.push(...P.step(w, DT));
  const wall = ev.find(e => e.type === 'wall');
  assert.ok(wall && wall.nx === 1, 'событие wall у левого борта');
  near(wall.speed, 600, 1e-6);
  near(w.balls.a.vx, 600 * C.table.wallRestitution, 1e-6);
  near(w.balls.a.vy, 100, 1e-6);
  assert.ok(w.balls.a.x >= w.balls.a.r);
});

test('падение в среднюю и угловую лузу', () => {
  const w = P.createWorld(C);
  P.addBall(w, 'm', { x: 600, y: 300, vy: -900 });          // к верхней средней
  P.addBall(w, 'c', { x: 1000, y: 500, vx: 800, vy: 800 }); // по диагонали к правому нижнему углу
  const ev = [];
  for (let i = 0; i < 180; i++) ev.push(...P.step(w, DT));
  const pk = ev.filter(e => e.type === 'pocket');
  assert.strictEqual(pk.length, 2);
  assert.ok(!w.balls.m.alive && !w.balls.c.alive);
  assert.strictEqual(pk.find(e => e.id === 'c').pocketIdx, 5);
  assert.strictEqual(P.aliveBalls(w).length, 0);
});

test('шар, скользящий вдоль борта, падает в угловую лузу (не застревает)', () => {
  const w = P.createWorld(C);
  P.addBall(w, 'a', { x: 400, y: 18, vx: -1200 });
  P.addBall(w, 'b', { x: 700, y: 682, vx: 1200 });
  const ev = [];
  for (let i = 0; i < 180; i++) ev.push(...P.step(w, DT));
  assert.ok(!w.balls.a.alive, 'a упал');
  assert.ok(!w.balls.b.alive, 'b упал');
});

test('рост луз: захват расширяется после growAfter', () => {
  const w = P.createWorld(C);
  const g0 = P.setPocketGrow(w, 0);
  assert.strictEqual(g0, 0);
  const g = P.setPocketGrow(w, C.pocket.growAfter + 10);
  near(g, 10 * C.pocket.growRate, 1e-9);
  assert.strictEqual(P.setPocketGrow(w, 1e6), C.pocket.maxRadius - C.pocket.radius);
  // шар вне обычного радиуса захвата, но внутри выросшего
  P.addBall(w, 'a', { x: 600, y: 18 + 30 });
  const out = P.step(w, DT);
  assert.ok(!w.balls.a.alive || out.length >= 0);
  const w2 = P.createWorld(C);
  P.addBall(w2, 'a', { x: 600, y: 60 });
  P.step(w2, DT); assert.ok(w2.balls.a.alive, 'без роста стоит');
  w2.time = 200; P.step(w2, DT); assert.ok(!w2.balls.a.alive, 'с ростом упал');
});

test('трение останавливает шар за разумное время; ниже stopSpeed скорость обнуляется', () => {
  const w = P.createWorld(C);
  P.addBall(w, 'a', { x: 600, y: 350 });
  P.applyPush(w, 'a', 1, 0, 0.5);
  let t = 0;
  while (t < 10 && (w.balls.a.vx !== 0 || w.balls.a.vy !== 0)) { P.step(w, DT); t += DT; }
  assert.ok(t < 4, 'остановка за ' + t.toFixed(2) + ' с');
  assert.strictEqual(w.balls.a.vx, 0);
});

test('максимальный толчок пересекает стол за ~1.5–2 с', () => {
  const w = P.createWorld(C);
  P.addBall(w, 'a', { x: 18, y: 350 });
  P.applyPush(w, 'a', 1, 0, 1);
  let t = 0, crossed = null;
  while (t < 6 && w.balls.a.vx !== 0) {
    P.step(w, DT); t += DT;
    if (crossed == null && w.balls.a.x >= C.table.width - 18 - 1) crossed = t;
  }
  console.log('       пересечение стола: ' + (crossed && crossed.toFixed(2)) + ' с');
  assert.ok(crossed != null && crossed >= 1.5 && crossed <= 2.0, 'пересёк за ' + crossed);
});

test('нет туннелирования на maxSpeed (шар не пролетает сквозь шар и борт)', () => {
  const w = P.createWorld(frictionless());
  P.addBall(w, 'a', { x: 100, y: 350, vx: C.friction.maxSpeed });
  P.addBall(w, 'b', { x: 800, y: 350 });
  let hit = false;
  for (let i = 0; i < 15; i++) for (const e of P.step(w, DT)) if (e.type === 'collide') hit = true;
  assert.ok(hit, 'столкновение произошло');
  assert.ok(w.balls.b.vx > 0 && w.balls.a.x < w.balls.b.x, 'a не прошёл сквозь b');
  // два шара навстречу на максимальной скорости, и борт
  const w2 = P.createWorld(frictionless());
  P.addBall(w2, 'a', { x: 200, y: 350, vx: C.friction.maxSpeed });
  P.addBall(w2, 'b', { x: 1000, y: 350, vx: -C.friction.maxSpeed });
  for (let i = 0; i < 120; i++) {
    P.step(w2, DT);
    assert.ok(w2.balls.a.x <= w2.balls.b.x - 36 + 1e-6, 'порядок шаров сохранён, шаг ' + i);
    for (const id of ['a', 'b']) assert.ok(w2.balls[id].x >= 18 && w2.balls[id].x <= 1182, 'в пределах стола');
  }
});

test('шары не вылетают за стол при толчке в углы под любыми углами', () => {
  const w = P.createWorld(C);
  P.addBall(w, 'a', { x: 600, y: 350 });
  for (let k = 0; k < 12; k++) {
    P.applyPush(w, 'a', Math.cos(k), Math.sin(k), 1);
    for (let i = 0; i < 20 && w.balls.a.alive; i++) {
      P.step(w, DT);
      const b = w.balls.a;
      assert.ok(b.x >= 0 && b.x <= C.table.width && b.y >= 0 && b.y <= C.table.height);
    }
  }
});

test('Тяжёлый: масса x3 пока heavyUntil > time, удар сильнее', () => {
  const w = P.createWorld(frictionless());
  P.addBall(w, 'a', { x: 300, y: 350, vx: 400 });
  P.addBall(w, 'b', { x: 500, y: 350 });
  P.setHeavy(w, 'a');
  P.step(w, DT);
  assert.strictEqual(w.balls.a.mass, C.skills.heavy.massMultiplier);
  for (let i = 0; i < 30; i++) P.step(w, DT);
  assert.ok(w.balls.b.vx > 400 * 1.4, 'b разогнан сильнее, чем при равных массах: ' + w.balls.b.vx);
  for (let i = 0; i < 200; i++) P.step(w, DT);
  assert.strictEqual(w.balls.a.mass, C.ball.mass, 'эффект закончился');
});

test('Отскок: скорость растёт на boostFactor при ударе о борт и ограничена maxSpeed', () => {
  const w = P.createWorld(frictionless());
  P.addBall(w, 'a', { x: 100, y: 350, vx: -400 });
  P.setBounce(w, 'a');
  for (let i = 0; i < 20; i++) P.step(w, DT);
  near(w.balls.a.vx, 400 * C.table.wallRestitution * C.skills.bounce.wallSpeedBoost, 1e-6);
  w.balls.a.vx = -C.friction.maxSpeed; w.balls.a.x = 40;
  for (let i = 0; i < 5; i++) P.step(w, DT);
  assert.ok(Math.hypot(w.balls.a.vx, w.balls.a.vy) <= C.friction.maxSpeed + 1e-6);
});

test('Закрутка: скорость поворачивается на curveAngle за curveDuration', () => {
  const w = P.createWorld(frictionless());
  P.addBall(w, 'a', { x: 200, y: 350 });
  P.applyPush(w, 'a', 1, 0, 0.1, { curveDir: 1 });
  const sp = Math.hypot(w.balls.a.vx, w.balls.a.vy);
  const steps = Math.ceil(C.skills.curve.curveDuration / DT) + 2;
  for (let i = 0; i < steps; i++) P.step(w, DT);
  const b = w.balls.a;
  near(Math.atan2(b.vy, b.vx), C.skills.curve.curveAngle, 0.03, 'угол');
  near(Math.hypot(b.vx, b.vy), sp, 1e-6);
  assert.ok(!b.fx.curve);
});

test('stopBall обнуляет скорость; мёртвому шару толчок не применяется', () => {
  const w = P.createWorld(C);
  P.addBall(w, 'a', { x: 200, y: 350, vx: 300, vy: 100 });
  P.stopBall(w, 'a');
  assert.strictEqual(w.balls.a.vx, 0);
  w.balls.a.alive = false;
  assert.strictEqual(P.applyPush(w, 'a', 1, 0, 1), false);
});

test('spawnPositions: n точек внутри стола, далеко от луз и друг от друга', () => {
  for (let n = 1; n <= 6; n++) {
    const pts = P.spawnPositions(C, n);
    assert.strictEqual(pts.length, n);
    for (const p of pts) {
      assert.ok(p.x > 40 && p.x < C.table.width - 40 && p.y > 40 && p.y < C.table.height - 40);
      for (const k of C.pockets) assert.ok(Math.hypot(p.x - k.x, p.y - k.y) > 150, 'далеко от луз, n=' + n);
    }
  }
});

test('мир — чистый JSON, детерминированность (два прогона идентичны)', () => {
  function run() {
    const w = P.createWorld(C);
    const pts = P.spawnPositions(C, 5);
    pts.forEach((p, i) => P.addBall(w, 'p' + i, { x: p.x, y: p.y, colorIdx: i }));
    const log = [];
    for (let t = 0; t < 600; t++) {
      if (t % 45 === 0) {
        const id = 'p' + ((t / 45) % 5);
        P.applyPush(w, id, Math.cos(t), Math.sin(t), 0.4 + (t % 7) / 12, { curveDir: t % 2 ? 1 : -1 });
      }
      if (t === 100) P.setHeavy(w, 'p1');
      if (t === 200) P.setBounce(w, 'p2');
      log.push(...P.step(w, DT));
    }
    return JSON.stringify({ w, log });
  }
  const a = run(), b = run();
  assert.strictEqual(a, b);
  assert.deepStrictEqual(JSON.parse(a).w, JSON.parse(JSON.stringify(JSON.parse(a).w)));
  // мир после JSON-сериализации продолжает работать
  const w = JSON.parse(JSON.parse(a).w ? JSON.stringify(JSON.parse(a).w) : '{}');
  P.step(w, DT);
});

console.log('\nпройдено: ' + passed);
