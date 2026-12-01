/**
 * КонкАрена: Бильярд — render.js. Простая отрисовка (детальный визуал — зона агента «Визуал»).
 * Интерфейс: KA.Render.render(ctx, world, view)
 *   ctx   — 2D-контекст канваса 1200x700 (логические координаты стола = пиксели канваса)
 *   world — мир физики (balls, tableW, tableH, pocketGrow)
 *   view  — { localId, players:[{id,name,colorIdx}], scores:{id:wins}, winsToWin, round, phase,
 *             cooldowns:{id:0..1}, aim:{x,y}|null, charge01, message, hint, events }
 */
(function () {
  'use strict';
  var KA = window.KA = window.KA || {};

  function drawTable(ctx, world) {
    var C = KA.Config, W = world.tableW, H = world.tableH;
    ctx.fillStyle = '#4a2c14'; ctx.fillRect(0, 0, W, H);          // фон под бортом
    ctx.fillStyle = '#0b6b3a'; ctx.fillRect(0, 0, W, H);          // сукно
    ctx.strokeStyle = '#5b3a1c'; ctx.lineWidth = 14;               // борта
    ctx.strokeRect(-1, -1, W + 2, H + 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    var pr = C.pocket.radius + world.pocketGrow;
    C.pockets.forEach(function (p) {
      ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      ctx.fillStyle = '#05130b'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#2b1a0c'; ctx.stroke();
    });
  }

  function playerOf(view, id) {
    for (var i = 0; i < view.players.length; i++) if (view.players[i].id === id) return view.players[i];
    return null;
  }

  function drawBall(ctx, b, view) {
    var C = KA.Config, p = playerOf(view, b.id);
    var color = C.playerColors[(p ? p.colorIdx : b.colorIdx) % C.playerColors.length].hex;
    ctx.beginPath(); ctx.arc(b.x + 3, b.y + 4, b.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = b.id === view.localId ? '#fff' : 'rgba(0,0,0,0.5)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    var num = p ? (view.players.indexOf(p) + 1) : '';
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3; ctx.strokeText(num, b.x, b.y); ctx.fillText(num, b.x, b.y);
    // ник над шаром
    if (p) {
      ctx.font = '13px sans-serif'; ctx.textBaseline = 'alphabetic';
      ctx.strokeText(p.name, b.x, b.y - b.r - 8); ctx.fillText(p.name, b.x, b.y - b.r - 8);
    }
    // кольцо перезарядки
    var cd = view.cooldowns && view.cooldowns[b.id];
    if (cd > 0) {
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cd);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
    }
  }

  function drawAim(ctx, world, view) {
    var b = world.balls[view.localId];
    if (!b || !b.alive || !view.aim) return;
    var dx = view.aim.x - b.x, dy = view.aim.y - b.y, l = Math.hypot(dx, dy);
    if (l < 1) return;
    dx /= l; dy /= l;
    var len = 60 + 240 * view.charge01;
    ctx.save();
    ctx.setLineDash([8, 8]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.moveTo(b.x + dx * (b.r + 4), b.y + dy * (b.r + 4)); ctx.lineTo(b.x + dx * len, b.y + dy * len); ctx.stroke();
    ctx.setLineDash([]);
    // кий — за шаром, отодвигается при замахе
    var back = b.r + 8 + 40 * view.charge01;
    ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.strokeStyle = '#d8b273';
    ctx.beginPath(); ctx.moveTo(b.x - dx * back, b.y - dy * back); ctx.lineTo(b.x - dx * (back + 160), b.y - dy * (back + 160)); ctx.stroke();
    ctx.restore();
    // полоска силы
    if (view.charge01 > 0) {
      var bw = 60, bx = b.x - bw / 2, by = b.y + b.r + 14;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
      ctx.fillStyle = 'hsl(' + (120 - 120 * view.charge01) + ',80%,50%)'; ctx.fillRect(bx, by, bw * view.charge01, 6);
    }
  }

  function drawHud(ctx, world, view) {
    var W = world.tableW, H = world.tableH;
    ctx.textBaseline = 'alphabetic';
    // табло счёта
    ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left';
    var x = 16, y = H - 16;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(8, H - 8 - 22 * (view.players.length + 1), 210, 22 * (view.players.length + 1));
    ctx.fillStyle = '#fff'; ctx.fillText('Раунд ' + view.round + ' · до ' + view.winsToWin, x, y - 22 * view.players.length);
    view.players.forEach(function (p, i) {
      var hex = KA.Config.playerColors[p.colorIdx % KA.Config.playerColors.length].hex;
      var yy = y - 22 * (view.players.length - 1 - i);
      ctx.fillStyle = hex; ctx.fillRect(x, yy - 12, 12, 12);
      var a = world.balls[p.id] && world.balls[p.id].alive;
      ctx.fillStyle = a ? '#fff' : '#888'; ctx.fillText(p.name + ': ' + view.scores[p.id], x + 20, yy);
    });
    if (view.message) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, H / 2 - 60, W, 120);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 56px sans-serif'; ctx.fillText(view.message, W / 2, H / 2 + 12);
      if (view.hint) { ctx.font = '24px sans-serif'; ctx.fillText(view.hint, W / 2, H / 2 + 48); }
    }
  }

  function render(ctx, world, view) {
    drawTable(ctx, world);
    var ids = Object.keys(world.balls);
    for (var i = 0; i < ids.length; i++) if (world.balls[ids[i]].alive) drawBall(ctx, world.balls[ids[i]], view);
    drawAim(ctx, world, view);
    drawHud(ctx, world, view);
  }

  KA.Render = { render: render };
})();
