# Архитектура: КонкАрена: Бильярд

## Структура папок

```
billiard/
  package.json, .gitignore
  shared/            # код, общий для сервера и клиента (UMD)
    config.js        # ВСЕ константы баланса и геометрии (KA.Config)
    physics.js       # чистая физика мира (KA.Physics)
    skills.js        # логика навыков (будет)
    bots.js          # логика ботов, чистые функции (будет)
  server/
    index.js         # Express (client/ в корне, shared/ по /shared) + Socket.io
    ...              # комнаты, игровой цикл, матч (Сеть)
  client/
    index.html       # меню, HUD, экран итогов
    css/
    js/main.js       # точка входа, режимы solo/online, игровой цикл
    js/net.js        # Socket.io-клиент, интерполяция, предсказание
    js/render.js, audio.js, bots.js, skillselect.js
```

## Как шарится физика

Один и тот же `shared/physics.js` (UMD: `window.KA.Physics` / `require`) работает:
- на сервере — **авторитарно**, шаг 60 Гц (`Config.net.tickRate`), снимки клиентам 30 Гц;
- на клиенте в online — для **предсказания собственного шара** (локальный шаг по своим вводам, мягкая сверка со снимком) и интерполяции чужих;
- на клиенте в solo — **вся симуляция локально**, без сервера, с ботами.

Физика детерминированна, не использует DOM/сеть/время, состояние — чистый JSON. Все числа — из `shared/config.js`.
Скрипты в браузере подключаются из `/shared/…` (через сервер) либо `../shared/…` (открытие client/index.html как файла).

## Модель мира (JSON)

```
world = { time, tableW, tableH, pocketGrow,
  balls: { [id]: { id, x, y, vx, vy, r, mass, alive, colorIdx, fx: { heavyUntil?, bounceUntil?, curve?:{dir,left} } } } }
```
Подробный контракт функций (`createWorld`, `addBall`, `applyPush`, `step`) — в шапке `shared/physics.js`.

## События физики (`step` возвращает массив)

| type | поля | смысл |
|---|---|---|
| `pocket` | id, pocketIdx, x, y | шар упал в лузу, выбыл |
| `wall` | id, x, y, speed, nx, ny | удар о борт |
| `collide` | a, b, x, y, impact | столкновение шаров |

Игровые события уровнем выше (сервер/режим): `roundStart`, `roundEnd {winnerId}`, `matchEnd {winnerId}`, `skill {id, skillId}`.

## Сетевые сообщения (Socket.io)

Клиент -> сервер:
- `join` `{ name, room? }` -> ack `{ ok, id, colorIdx, config? , error? }`
- `leave` `{}` (также disconnect)
- `input` `{ seq, aimX, aimY, charge, push?: {dirX, dirY, power}, steer: {x, y}, skill?: {slot: 0|1, curveDir?: -1|1}, pickSkills?: [skillId, skillId] }`
  Не чаще `Config.net.inputRate` Гц. `push` — разовое событие при отпускании ЛКМ; сервер сам проверяет перезарядку.

Сервер -> клиент:
- `snapshot` `{ tick, t, ack: {[playerId]: lastSeq}, phase: 'lobby'|'skills'|'countdown'|'play'|'roundEnd'|'matchEnd', roundTime, pocketGrow, balls: [{id, x, y, vx, vy, alive, fx}], scores: {[id]: wins}, cooldowns: {[id]: {push, skills:[…]}} }` — 30 Гц
- `event` `{ type, ... }` — физические (см. таблицу) и игровые события (звук/эффекты)
- `lobby` `{ players: [{id, name, colorIdx, wins, isBot?}] }` — при смене состава

## Режимы клиента

- **solo**: без сервера; локальный `World` + боты (`shared/bots.js`), тот же игровой цикл (раунды, навыки, лузы).
- **online**: Socket.io, сервер авторитарен; клиент шлёт `input`, получает `snapshot`/`event`.
Один и тот же код рендера/HUD обслуживает оба режима: источник состояния — абстракция «Game source».

## Кто за что отвечает

| Зона | Файлы |
|---|---|
| Физика | `shared/physics.js` |
| Боты | `client/js/bots.js` (UMD), общая логика `shared/bots.js` |
| Сеть | `server/*`, `client/js/net.js` |
| Навыки | `shared/skills.js`, `client/js/skillselect.js` |
| Визуал и звук | `client/js/render.js`, `client/js/audio.js` |
| UI | `client/index.html` (меню/HUD/итоги), `client/css/` |
| Тестер | `TESTING.md` |
| Архитектор | `shared/config.js`, ARCHITECTURE.md, README.md, каркас |
