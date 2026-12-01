/**
 * КонкАрена: Бильярд — solo.js. Локальный режим: игрок + 3 бота, без сервера.
 * KA.Solo.create(opts) -> игра с методами:
 *   update(dt, input)   — один фиксированный шаг (1/60 с);
 *       input = { aimX, aimY, charging:boolean, release:boolean, steerX, steerY }
 *   restart()           — новый матч
 *   view()              — данные для KA.Render.render(ctx, world, view)
 *   game.world, game.phase, game.scores, game.events (события шага)
 * Фазы: countdown -> play -> roundEnd -> (countdown | matchEnd).
 */
(function () {
  'use strict';
  var KA = window.KA = window.KA || {};

  var BOT_NAMES = ['Рик', 'Бим', 'Лёва', 'Гоша', 'Тоша'];

  function create(opts) {
    opts = opts || {};
    var C = KA.Config, P = KA.Physics, B = KA.Bots;
    var rng = B.mulberry32(opts.seed != null ? opts.seed : (Date.now() & 0xffffffff));
    var difficulty = opts.difficulty || null;
    var nBots = Math.min(opts.bots != null ? opts.bots : 3, C.bots.maxBots);
    var PLAYER = 'p1';

    var g = {
      world: null, phase: 'countdown', phaseTime: 0, roundTime: 0,
      players: [], scores: {}, cooldowns: {}, botState: {},
      charge: 0, roundWinner: null, matchWinner: null, round: 0, events: [],
    };

    function setup() {
      g.players = [{ id: PLAYER, name: 'Вы', colorIdx: 0, isBot: false }];
      for (var i = 0; i < nBots; i++) g.players.push({ id: 'b' + (i + 1), name: 'Бот ' + BOT_NAMES[i], colorIdx: i + 1, isBot: true });
      g.scores = {}; g.players.forEach(function (p) { g.scores[p.id] = 0; });
      g.round = 0; g.matchWinner = null;
    }

    function startRound() {
      g.round++;
      g.world = P.createWorld(C);
      var pos = P.spawnPositions(C, g.players.length);
      g.players.forEach(function (p, i) {
        P.addBall(g.world, p.id, { x: pos[i].x, y: pos[i].y, colorIdx: p.colorIdx });
        g.cooldowns[p.id] = 0;
        if (p.isBot) g.botState[p.id] = B.newBotState(difficulty);
      });
      g.charge = 0; g.roundTime = 0; g.roundWinner = null;
      g.phase = 'countdown'; g.phaseTime = C.match.countdown;
    }

    g.restart = function () { setup(); startRound(); };

    g.update = function (dt, input) {
      input = input || {};
      var w = g.world;
      g.events = [];
      for (var id in g.cooldowns) g.cooldowns[id] = Math.max(0, g.cooldowns[id] - dt);

      if (g.phase === 'countdown') {
        g.phaseTime -= dt;
        g.charge = 0;
        if (g.phaseTime <= 0) { g.phase = 'play'; g.phaseTime = 0; }
        return;
      }
      if (g.phase === 'matchEnd') return;

      if (g.phase === 'play' || g.phase === 'roundEnd') {
        var me = w.balls[PLAYER];
        if (g.phase === 'play' && me && me.alive) {
          // заряд толчка: копится только пока шар готов
          if (g.cooldowns[PLAYER] <= 0 && input.charging) g.charge = Math.min(1, g.charge + dt / C.push.chargeTime);
          if (input.release) {
            if (g.charge > 0 && g.cooldowns[PLAYER] <= 0) {
              P.applyPush(w, PLAYER, input.aimX - me.x, input.aimY - me.y, g.charge);
              g.cooldowns[PLAYER] = C.push.cooldown;
              g.events.push({ type: 'push', id: PLAYER });
            }
            g.charge = 0;
          } else if (!input.charging) g.charge = 0;
          if (input.steerX || input.steerY) P.applySteer(w, PLAYER, input.steerX, input.steerY, dt);
        } else g.charge = 0;

        if (g.phase === 'play') {
          g.players.forEach(function (p) {
            if (!p.isBot) return;
            var st = g.botState[p.id];
            st.cooldown = g.cooldowns[p.id];
            var d = B.botThink(w, p.id, st, C, rng);
            if (d && d.push && P.applyPush(w, p.id, d.aimX - w.balls[p.id].x, d.aimY - w.balls[p.id].y, d.power01)) {
              g.cooldowns[p.id] = C.push.cooldown;
              g.events.push({ type: 'push', id: p.id });
            }
          });
          g.roundTime += dt;
          P.setPocketGrow(w, g.roundTime);
        }
        var ev = P.step(w, dt);
        for (var i = 0; i < ev.length; i++) g.events.push(ev[i]);

        if (g.phase === 'play' && P.aliveCount(w) <= 1) {
          g.roundWinner = P.winnerId(w);
          if (g.roundWinner) g.scores[g.roundWinner]++;
          g.phase = 'roundEnd'; g.phaseTime = C.match.roundEndDelay;
          g.charge = 0;
          if (g.roundWinner && g.scores[g.roundWinner] >= C.match.winsToWin) g.matchWinner = g.roundWinner;
        } else if (g.phase === 'roundEnd') {
          g.phaseTime -= dt;
          if (g.phaseTime <= 0) {
            if (g.matchWinner) { g.phase = 'matchEnd'; }
            else startRound();
          }
        }
      }
    };

    function nameOf(id) {
      for (var i = 0; i < g.players.length; i++) if (g.players[i].id === id) return g.players[i].name;
      return '';
    }

    g.view = function (aim) {
      var cd = {};
      g.players.forEach(function (p) { cd[p.id] = g.cooldowns[p.id] / C.push.cooldown; });
      var msg = null;
      if (g.phase === 'countdown') msg = String(Math.max(1, Math.ceil(g.phaseTime)));
      else if (g.phase === 'roundEnd') msg = g.roundWinner ? 'Раунд: ' + nameOf(g.roundWinner) : 'Ничья';
      else if (g.phase === 'matchEnd') msg = 'Победил ' + nameOf(g.matchWinner) + '!';
      var local = g.world.balls[PLAYER];
      return {
        localId: PLAYER,
        players: g.players,
        scores: g.scores,
        winsToWin: C.match.winsToWin,
        round: g.round,
        phase: g.phase,
        cooldowns: cd,             // доля оставшейся перезарядки 0..1 по id
        aim: (g.phase === 'play' && local && local.alive && aim) ? { x: aim.x, y: aim.y } : null,
        charge01: g.charge,        // заряд толчка локального игрока 0..1
        message: msg,
        hint: g.phase === 'matchEnd' ? 'Нажмите R — новый матч' : null,
        events: g.events,
      };
    };

    g.restart();
    return g;
  }

  KA.Solo = { create: create };
})();
