// Собирает один HTML-файл (без сервера) из shared/ и client/. Запуск: node tools/build-single.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/<\/script/gi, '<\\/script');
const out = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><title>КонкАрена: Бильярд</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${rd('client/css/style.css')}</style></head><body>
<canvas id="game" width="1200" height="700"></canvas>
<!-- КОНФИГ: все цифры баланса (трение, сила толчка, лузы...) — первый скрипт ниже -->
<script>${rd('shared/config.js')}</script>
<script>${rd('shared/physics.js')}</script>
<script>${rd('shared/bots.js')}</script>
<script>${rd('client/js/render.js')}</script>
<script>${rd('client/js/solo.js')}</script>
<script>${rd('client/js/main.js')}</script>
</body></html>`;
fs.writeFileSync(process.argv[2] || path.join(root, 'dist-single.html'), out);
console.log('ok', out.length);
