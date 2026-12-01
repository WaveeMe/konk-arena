/**
 * КонкАрена: Бильярд — ВСЕ константы баланса и геометрии.
 * UMD: в браузере -> window.KA.Config, в Node -> module.exports.
 * Единицы: логические единицы стола (стол 1200x700), секунды, единицы/с.
 * Любое число баланса живёт ТОЛЬКО здесь — в коде других файлов магических чисел быть не должно.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.KA = root.KA || {}; root.KA.Config = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TABLE = { width: 1200, height: 700 };

  const BALL = {
    radius: 18,
    mass: 1,
  };

  // Радиус лузы (кроме роста). Шар падает, если центр шара ближе к центру лузы, чем radius * captureFactor.
  const POCKET_RADIUS = 34;
  const M = 4; // небольшой вынос центров луз за край стола (визуально «вырез» в борту)
  const POCKETS = [
    { x: 0 + M,            y: 0 + M },               // левый верхний угол
    { x: TABLE.width / 2,  y: 0 - 6 },               // середина верхнего борта
    { x: TABLE.width - M,  y: 0 + M },               // правый верхний угол
    { x: 0 + M,            y: TABLE.height - M },    // левый нижний угол
    { x: TABLE.width / 2,  y: TABLE.height + 6 },    // середина нижнего борта
    { x: TABLE.width - M,  y: TABLE.height - M },    // правый нижний угол
  ];

  const Config = {
    version: 1,

    table: {
      width: TABLE.width,
      height: TABLE.height,
      wallRestitution: 0.88,       // доля скорости, сохраняемая при отскоке от борта
    },

    ball: {
      radius: BALL.radius,
      mass: BALL.mass,
      restitution: 0.96,           // упругость шар-шар
    },

    // Трение стола: v' = v * exp(-linearDamping*dt), затем постоянное торможение rollDecel (ед/с^2).
    // Подкручено физиком (измерено в test/physics.test.js): макс. толчок (1800 ед/с) доносит шар
    // от одного борта до другого (1164 ед между центрами) за ~1.6 с, полная остановка ~2.8 с.
    // Было linearDamping 1.5 / maxImpulse 1700 — шар не доезжал до противоположного борта (проезд ~1067 ед).
    friction: {
      linearDamping: 1.35,         // 1/с
      rollDecel: 40,               // ед/с^2
      stopSpeed: 6,                // ниже этой скорости шар считается остановившимся (обнуляется)
      maxSpeed: 3200,              // жёсткий предел скорости (защита от «разгона» навыком «Отскок»)
    },

    // Толчок
    push: {
      maxImpulse: 1800,            // импульс при power=1 (масса 1 => скорость 1800 ед/с)
      minPower: 0.12,              // минимальная сила при быстром клике (0..1)
      chargeTime: 1.0,             // с — полный заряд от 0 до 1
      cooldown: 1.2,               // с — перезарядка толчка (после отпускания)
      steerFraction: 0.05,         // WASD: сила подруливания = 5% от maxImpulse (ед. импульса/с)
    },

    pockets: POCKETS,
    pocket: {
      radius: POCKET_RADIUS,
      captureFactor: 0.85,         // шар выбывает, если dist(центр шара, центр лузы) < radius * captureFactor
      growAfter: 60,               // с раунда, после которых лузы начинают расти
      growRate: 1.2,               // ед/с — скорость роста радиуса
      maxRadius: 90,               // потолок роста
    },

    match: {
      winsToWin: 5,                // матч до 5 побед
      roundEndDelay: 3,            // с паузы после конца раунда
      countdown: 3,                // с отсчёта перед стартом раунда
      skillPickTime: 15,           // с на выбор навыков
      skillsPerRound: 2,           // выбираем 2 из 4
    },

    // Навыки (id совпадает с ключом). key — клавиша слота, назначается по порядку выбора: Q, E.
    skills: {
      heavy: {
        id: 'heavy', num: 1, name: 'Тяжёлый шар',
        duration: 3, cooldown: 12, massMultiplier: 3,
      },
      curve: {
        id: 'curve', num: 2, name: 'Закрутка',
        cooldown: 8,
        curveAngle: 0.9,           // рад — суммарный угол поворота траектории
        curveDuration: 0.8,        // с — за сколько секунд доворачивается вектор скорости
        // направление (-1 влево / +1 вправо) выбирается колесом мыши или A/D в момент отпускания
      },
      bounce: {
        id: 'bounce', num: 3, name: 'Отскок от борта',
        duration: 4, cooldown: 14, wallSpeedBoost: 1.3, // каждый отскок ускоряет на 30%
      },
      stop: {
        id: 'stop', num: 4, name: 'Стоп-шар',
        cooldown: 10,
      },
    },
    skillSlotKeys: ['KeyQ', 'KeyE'],

    // Цвета игроков (до 5 + запас под ботов)
    playerColors: [
      { name: 'Красный',    hex: '#e53935' },
      { name: 'Синий',      hex: '#1e88e5' },
      { name: 'Жёлтый',     hex: '#fdd835' },
      { name: 'Зелёный',    hex: '#43a047' },
      { name: 'Фиолетовый', hex: '#8e24aa' },
      { name: 'Оранжевый',  hex: '#fb8c00' },
    ],

    // Спавн: окружность вокруг центра стола
    spawn: {
      radiusFactor: 0.32,          // расстояние от центра стола до точки спавна = radiusFactor * table.height
    },

    // Сеть и тики
    net: {
      tickRate: 60,                // Гц — серверная физика
      snapshotRate: 30,            // Гц — снимки клиентам
      maxStepsPerFrame: 5,         // защита от «спирали смерти»
      interpDelayMs: 100,          // задержка интерполяции чужих шаров на клиенте
      inputRate: 30,               // Гц — максимум пакетов input от клиента
    },

    room: {
      minPlayers: 3,
      maxPlayers: 5,
      defaultName: 'main',
      nameMaxLength: 16,
    },

    bots: {
      thinkInterval: 0.6,          // с между решениями бота
      aimErrorRad: 0.12,           // базовый разброс прицеливания (рад), умножается на aimErrorMul уровня
      maxBots: 4,
      reactMin: 0.4,               // с — человеческая реакция перед ударом: от
      reactMax: 0.9,               // с — до
      difficulty: 'normal',        // уровень по умолчанию: easy | normal | hard
      levels: {
        easy:   { aimErrorMul: 2.0, reactMul: 1.4, powerNoise: 0.25 },
        normal: { aimErrorMul: 1.0, reactMul: 1.0, powerNoise: 0.12 },
        hard:   { aimErrorMul: 0.4, reactMul: 0.8, powerNoise: 0.05 },
      },
      minPower: 0.55,              // нижняя граница силы удара бота (слабые толчки бессмысленны)
      pocketDangerMargin: 6,       // доп. запас (ед) вокруг лузы при проверке «не упаду сам»
    },
  };

  return Config;
});
