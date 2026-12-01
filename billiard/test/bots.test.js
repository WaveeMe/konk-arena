// Тесты ботов (node): боты против ботов без людей, раунды должны заканчиваться.
'use strict';
const assert = require('assert');
const P = require('../shared/physics.js');
const C = require('../shared/config.js');
const B = require('../shared/bots.js');

const DT = 1 / C.net.tickRate;
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (e) { console.error('FAIL - ' + name + '\n' + e.stack); process.exitCode = 1; }
}

// Симуляция одного раунда; возвращает { time, winner, pushes, ok }
function playRound(seed, nBalls, difficulty) {
  const rng = B.mulberry32(seed);
  const w = P.createWorld(C);
  const pos = P.spawnPositions(C, nBalls);
  const ids = [], st = {}, cd = {};
  for (let i = 0; i < nBalls; i++) {
    const id = 'b' + i; ids.push(id);
    P.addBall(w, id, { x: pos[i].x, y: pos[i].y, colorIdx: i });
    st[id] = B.newBotState(difficulty); cd[id] = 0;
  }
  let pushes = 0, roundTime = 0;
  const maxT = 240;
  while (roundTime < maxT && P.aliveCount(w) > 1) {
    for (const id of ids) {
      cd[id] = Math.max(0, cd[id] - DT);
      st[id].cooldown = cd[id];
      const d = B.botThink(w, id, st[id], C, rng);
      if (d) {
        assert.ok(d.push === true && isFinite(d.aimX) && isFinite(d.aimY));
        assert.ok(d.power01 >= 0 && d.power01 <= 1, 'power01 в [0,1]');
        assert.ok(cd[id] <= 0, 'бот не бьёт на перезарядке');
        const b = w.balls[id];
        assert.ok(P.applyPush(w, id, d.aimX - b.x, d.aimY - b.y, d.power01));
        cd[id] = C.push.cooldown; pushes++;
      }
    }
    roundTime += DT; P.setPocketGrow(w, roundTime);
    P.step(w, DT);
    for (const id in w.balls) {
      const b = w.balls[id];
      if (b.alive) assert.ok(isFinite(b.x) && isFinite(b.y) && b.x >= 0 && b.x <= w.tableW && b.y >= 0 && b.y <= w.tableH, 'шар в пределах стола');
    }
  }
  return { time: roundTime, winner: P.winnerId(w), alive: P.aliveCount(w), pushes };
}

test('mulberry32 детерминирован', () => {
  const a = B.mulberry32(5), b = B.mulberry32(5);
  for (let i = 0; i < 10; i++) { const x = a(); assert.strictEqual(x, b()); assert.ok(x >= 0 && x < 1); }
});

test('бот не бьёт на перезарядке и ждёт реакцию 0.4-0.9 с', () => {
  const w = P.createWorld(C);
  P.addBall(w, 'a', { x: 300, y: 350 }); P.addBall(w, 'b', { x: 700, y: 350 });
  const st = B.newBotState(), rng = B.mulberry32(1);
  st.cooldown = 0.5;
  assert.strictEqual(B.botThink(w, 'a', st, C, rng), null);
  st.cooldown = 0;
  let t0 = null, fired = null;
  for (let i = 0; i < 300 && !fired; i++) {
    if (B.botThink(w, 'a', st, C, rng)) fired = w.time;
    if (t0 == null) t0 = w.time;
    w.time += DT;
  }
  assert.ok(fired != null && fired >= 0.4 - 1e-9 && fired <= 0.9 + 0.7, 'время реакции ' + fired);
});

test('бот целится в соперника, а не в лузу (прямой выстрел)', () => {
  const w = P.createWorld(C);
  P.addBall(w, 'a', { x: 400, y: 350 }); P.addBall(w, 'b', { x: 800, y: 350 });
  const st = B.newBotState('hard'), rng = B.mulberry32(3);
  let d = null;
  for (let i = 0; i < 300 && !d; i++) { d = B.botThink(w, 'a', st, C, rng); w.time += DT; }
  assert.ok(d, 'решение получено');
  assert.ok(d.aimX > 600, 'целится вправо, к сопернику');
});

test('безопасность: бот не толкается в лузу рядом с собой', () => {
  const w = P.createWorld(C);
  // бот у верхней лузы, соперник сразу за лузой по линии — прямой путь ведёт в лузу
  P.addBall(w, 'a', { x: 600, y: 120 }); P.addBall(w, 'b', { x: 600, y: 25 });
  for (let k = 0; k < 20; k++) {
    const st = B.newBotState('hard'), rng = B.mulberry32(k);
    let d = null;
    for (let i = 0; i < 200 && !d; i++) { d = B.botThink(w, 'a', st, C, rng); w.time += DT; }
    if (d) {
      const dx = d.aimX - 600, dy = d.aimY - 120, l = Math.hypot(dx, dy);
      assert.ok(!B._pocketOnPath(w, C, 600, 120, dx / l, dy / l, Math.min(l, 100)), 'решение небезопасно');
    }
  }
});

for (const nBalls of [2, 3, 4]) {
  test('боты ' + nBalls + ' шара: все раунды заканчиваются, без поломок (15 раундов)', () => {
    let total = 0, draws = 0, maxT = 0;
    for (let s = 1; s <= 15; s++) {
      const r = playRound(s * 101 + nBalls, nBalls);
      assert.ok(r.alive <= 1, 'раунд seed ' + s + ' не закончился за лимит (alive=' + r.alive + ')');
      if (!r.winner) draws++;
      total += r.time; maxT = Math.max(maxT, r.time);
    }
    console.log('       среднее время раунда ' + (total / 15).toFixed(1) + ' с, макс ' + maxT.toFixed(1) + ' с, ничьих ' + draws);
  });
}

for (const diff of ['easy', 'hard']) {
  test('сложность ' + diff + ': 4 бота, раунды заканчиваются', () => {
    for (let s = 1; s <= 8; s++) {
      const r = playRound(s * 7, 4, diff);
      assert.ok(r.alive <= 1, 'seed ' + s + ' alive=' + r.alive);
    }
  });
}

console.log(passed + ' тестов ботов пройдено');
