/* Заглушка клиента: пустой стол. Режимы solo/online — см. ARCHITECTURE.md. */
(function () {
  'use strict';
  var KA = window.KA || {};
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  if (KA.Config) {
    canvas.width = KA.Config.table.width;
    canvas.height = KA.Config.table.height;
  }
  ctx.fillStyle = '#0b6b3a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.font = '28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('КонкАрена: Бильярд — каркас', canvas.width / 2, canvas.height / 2);
  console.log('KA.Config:', !!KA.Config, 'KA.Physics:', !!KA.Physics);
})();
