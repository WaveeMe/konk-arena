window.SD = window.SD || {};

SD.Game = (() => {
  const C = SD.Config;
  const Combat = SD.Combat;
  const AI = SD.AI;
  const R = SD.Renderer;
  const A = SD.Audio;

  let canvas = null;
  let ctx = null;
  let dom = {};
  let world = null;
  let playerId = null;
  let isMenu = true;
  let hitstop = 0;
  let lastTime = 0;
  let uiAccum = 0;
  let lastMatchOpts = null;

  const keys = Object.create(null);
  const mouse = { sx: 0, sy: 0, left: false, right: false };

  function init(canvasEl, domRefs) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    dom = domRefs;

    resize();
    window.addEventListener('resize', resize);
    bindInput();
    startAttractWorld();

    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function bindInput() {
    window.addEventListener('keydown', (e) => {
      A.unlock();
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT')) return;
      keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'KeyM') toggleMute();
      if (e.code === 'Escape' && !isMenu) returnToMenu();
    });

    window.addEventListener('keyup', (e) => { keys[e.code] = false; });

    canvas.addEventListener('mousemove', (e) => {
      mouse.sx = e.clientX;
      mouse.sy = e.clientY;
    });

    canvas.addEventListener('mousedown', (e) => {
      A.unlock();
      if (isMenu) return;
      if (e.button === 0) mouse.left = true;
      if (e.button === 2) mouse.right = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) mouse.left = false;
      if (e.button === 2) mouse.right = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => {
      mouse.left = false; mouse.right = false;
      for (const k in keys) keys[k] = false;
    });
  }

  function toggleMute() {
    A.setMuted(!A.isMuted());
    if (dom.btnSound) dom.btnSound.textContent = A.isMuted() ? '🔇' : '🔊';
  }

  function startAttractWorld() {
    isMenu = true;
    playerId = null;
    world = Combat.createWorld({ mode: 'endless', difficulty: 'normal' });
    for (let i = 0; i < 6; i++) {
      Combat.createNinja(world, {
        id: 'demo_' + i,
        name: C.BOT_NAMES[i % C.BOT_NAMES.length],
        colorIdx: i % C.COLORS.length,
        isBot: true
      });
    }
    Combat.startRound(world);
  }

  function startMatch(opts) {
    lastMatchOpts = opts;
    world = Combat.createWorld({ mode: opts.mode, difficulty: opts.difficulty });
    playerId = 'player_0';

    Combat.createNinja(world, {
      id: playerId,
      name: opts.name,
      colorIdx: opts.colorIdx,
      isBot: false
    });

    const botCount = opts.mode === 'duel' ? 1 : opts.botCount;
    const used = new Set([opts.name]);
    for (let i = 0; i < botCount; i++) {
      let bn = C.BOT_NAMES[i % C.BOT_NAMES.length];
      if (used.has(bn)) bn += '-' + (i + 1);
      used.add(bn);
      Combat.createNinja(world, {
        id: 'bot_' + i,
        name: bn,
        colorIdx: (opts.colorIdx + 1 + i) % C.COLORS.length,
        isBot: true
      });
    }

    Combat.startRound(world);

    isMenu = false;
    dom.menuOverlay.classList.remove('visible');
    dom.victoryOverlay.classList.remove('visible');
    dom.hud.classList.remove('hidden');
    dom.killFeed.innerHTML = '';
    dom.bannerStack.innerHTML = '';
  }

  function rematch() {
    if (lastMatchOpts) startMatch(lastMatchOpts);
  }

  function returnToMenu() {
    dom.hud.classList.add('hidden');
    dom.victoryOverlay.classList.remove('visible');
    dom.menuOverlay.classList.add('visible');
    startAttractWorld();
  }

  function readInput() {
    let moveX = 0, moveY = 0;
    if (keys.KeyW || keys.ArrowUp) moveY -= 1;
    if (keys.KeyS || keys.ArrowDown) moveY += 1;
    if (keys.KeyA || keys.ArrowLeft) moveX -= 1;
    if (keys.KeyD || keys.ArrowRight) moveX += 1;
    const aim = R.screenToWorld(mouse.sx, mouse.sy, canvas);
    return {
      moveX, moveY,
      aimX: aim.x, aimY: aim.y,
      lmb: mouse.left,
      rmb: mouse.right,
      parry: !!keys.Space || !!keys.ShiftLeft,
      smoke: !!keys.KeyQ,
      clone: !!keys.KeyE
    };
  }

  function handleEvents(events) {
    if (!events || events.length === 0) return;
    const me = playerId;

    for (const ev of events) {
      if (ev.type === 'katana_dash') {
        if (!isMenu && ev.playerId === me) {
          A.playKatana();
          R.addShake(ev.stealth ? 6 : 3);
        }
        R.spawnSparks(ev.x, ev.y, ev.stealth ? '#34d399' : '#f8fafc', ev.stealth ? 12 : 6, 260);
      } else if (ev.type === 'shuriken_fire') {
        if (!isMenu && ev.playerId === me) A.playShuriken();
      } else if (ev.type === 'wall_stick') {
        if (!isMenu) A.playWallStick();
        R.spawnSparks(ev.x, ev.y, '#cbd5e1', 5, 180);
      } else if (ev.type === 'parry_ready') {
        if (!isMenu && ev.playerId === me) A.playParryReady();
      } else if (ev.type === 'parry_success') {
        if (!isMenu) {
          A.playParrySuccess();
          R.addShake(15);
          R.punch(0.06, 0.55, '#fde047');
          hitstop = C.HITSTOP_PARRY;
          if (ev.defenderId === me) showBanner('🛡️ ИДЕАЛЬНОЕ ПАРИРОВАНИЕ! КАТАНА СБРОШЕНА!', true);
        }
        R.spawnFlare(ev.x, ev.y, 76, '#fde047');
        R.spawnSparks(ev.x, ev.y, '#fde047', 24, 520);
        R.addFloatText(ev.x, ev.y - 26, '🛡️ ПАРИРОВАНИЕ!', '#fde047', 22);
      } else if (ev.type === 'smoke_deploy') {
        if (!isMenu) A.playSmoke();
        R.spawnParticles(ev.x, ev.y, '#94a3b8', 22, 40, 180, 5, 14, 0.55);
      } else if (ev.type === 'clone_deploy') {
        if (!isMenu && ev.playerId === me) {
          A.playClone();
          R.addFloatText(ev.x, ev.y - 22, '👤 КЛОН!', '#67e8f9', 16);
        }
        R.spawnParticles(ev.x, ev.y, '#cbd5e1', 12, 40, 150, 3, 7, 0.35);
      } else if (ev.type === 'clone_poof') {
        if (!isMenu) A.playClonePoof();
        R.spawnParticles(ev.x, ev.y, '#fbcfe8', 18, 60, 240, 3, 7, 0.55);
        R.spawnParticles(ev.x, ev.y, '#94a3b8', 14, 40, 160, 4, 10, 0.5);
        R.addFloatText(ev.x, ev.y - 24, '💨 ОБМАНКА!', '#67e8f9', 19);
      } else if (ev.type === 'bush_rustle') {
        if (!isMenu && ev.playerId === me) A.playBushRustle();
        R.spawnParticles(ev.x, ev.y, '#34d399', 6, 30, 110, 2, 4.5, 0.35);
      } else if (ev.type === 'hit') {
        if (!isMenu && (ev.victimId === me || ev.attackerId === me)) {
          A.playHit();
          R.addShake(8);
          hitstop = C.HITSTOP_HIT;
        }
        R.spawnSparks(ev.x, ev.y, '#f43f5e', 14, 340);
        R.spawnParticles(ev.x, ev.y, '#e11d48', 12, 60, 220, 2.5, 5.5, 0.4);
      } else if (ev.type === 'kill') {
        if (!isMenu) {
          A.playKill(ev.stealth);
          R.addShake(18);
          R.punch(0.065, 0.65, ev.stealth ? '#34d399' : '#f43f5e');
          hitstop = C.HITSTOP_KILL;
          addKillFeed(ev.text, ev.stealth ? 'stealth' : (ev.cause === 'parry_shuriken' ? 'parry' : ''));
          if (ev.attackerId === me) {
            if (ev.stealth) showBanner('🌑 КАЗНЬ ИЗ ТЕНИ! ОТКАТ КАТАНЫ СБРОШЕН!', false);
            else if (ev.cause === 'parry_shuriken') showBanner('🛡️ СМЕРТЕЛЬНЫЙ РИКОШЕТ!', true);
            else if (ev.cause === 'katana') showBanner('⚔️ КИЛЛ-РЕСЕТ КАТАНЫ!', false);
          }
        }
        R.spawnFlare(ev.x, ev.y, ev.stealth ? 88 : 66, ev.stealth ? '#34d399' : '#f43f5e');
        R.spawnSparks(ev.x, ev.y, ev.stealth ? '#6ee7b7' : '#fb7185', 26, 500);
        R.spawnParticles(ev.x, ev.y, '#e11d48', 24, 70, 320, 3, 7, 0.6);
        R.addFloatText(ev.x, ev.y - 28, ev.stealth ? '🌑 ИЗ ТЕНИ!' : '⚔️ КАЗНЬ!', ev.stealth ? '#6ee7b7' : '#fda4af', 23);
      } else if (ev.type === 'blood_moon' && !isMenu) {
        showBanner('🌕 ВЗОШЛА КРОВАВАЯ ЛУНА — ИДИ В ЦЕНТР!', false);
      } else if (ev.type === 'round_win' && !isMenu) {
        A.playRoundWin();
        showBanner(ev.winnerId ? `🏮 РАУНД ЗАБРАЛ: ${ev.winnerName}!` : '💥 ВЗАИМНОЕ УНИЧТОЖЕНИЕ!', true);
      } else if (ev.type === 'match_over' && !isMenu) {
        A.playRoundWin();
      }
    }
  }

  function addKillFeed(text, cls) {
    const el = document.createElement('div');
    el.className = 'kf-item ' + (cls || '');
    el.textContent = text;
    dom.killFeed.prepend(el);
    while (dom.killFeed.children.length > 5) dom.killFeed.lastChild.remove();
    setTimeout(() => { if (el.parentNode) el.remove(); }, 5500);
  }

  function showBanner(text, gold) {
    const el = document.createElement('div');
    el.className = 'combo-banner' + (gold ? ' gold' : '');
    el.textContent = text;
    dom.bannerStack.appendChild(el);
    while (dom.bannerStack.children.length > 2) dom.bannerStack.firstChild.remove();
    setTimeout(() => { if (el.parentNode) el.remove(); }, 2500);
  }

  function updateHUD(player) {
    if (isMenu || !world) return;

    const aliveCount = world.ninjas.filter(n => n.alive).length;
    if (world.mode === 'endless') {
      dom.hudModeInfo.textContent = 'БЕСКОНЕЧНАЯ АРЕНА';
      dom.sbTitle.textContent = '🏮 ФРАГИ';
    } else {
      dom.hudModeInfo.textContent = `РАУНД ${world.round} • ДО ${world.targetWins}`;
      dom.sbTitle.textContent = '🏮 ПОБЕДЫ В РАУНДАХ';
    }
    dom.hudAliveInfo.textContent = `ЖИВЫХ: ${aliveCount}`;

    if (world.phase === 'countdown') {
      dom.centerAnnounce.classList.remove('hidden');
      const sec = Math.ceil(world.phaseTimer);
      dom.centerAnnounce.textContent = sec > 0 ? String(sec) : 'В БОЙ!';
    } else if (world.phase === 'round_end') {
      dom.centerAnnounce.classList.remove('hidden');
      dom.centerAnnounce.textContent = world.lastRoundWinnerName ? `🏮 ${world.lastRoundWinnerName}` : '💥 НИЧЬЯ!';
    } else {
      dom.centerAnnounce.classList.add('hidden');
    }

    if (world.phase === 'match_over') {
      if (!dom.victoryOverlay.classList.contains('visible')) {
        dom.victoryOverlay.classList.add('visible');
        dom.victoryTitle.textContent = `🏮 МАСТЕР ТЕНЕЙ: ${world.matchWinnerName}`;
        dom.victorySub.textContent = `Одержал ${world.targetWins} побед в ночном саду`;
        const sorted = [...world.ninjas].sort((a, b) => b.wins - a.wins || b.kills - a.kills);
        dom.victoryStandings.innerHTML = sorted.map((n, i) => `
          <div class="vs-row">
            <span>${i + 1}. ${escapeHtml(n.name)}</span>
            <span>🏆 ${n.wins} • ⚔️ ${n.kills}</span>
          </div>
        `).join('');
      }
    } else {
      dom.victoryOverlay.classList.remove('visible');
    }

    dom.moonBadge.classList.toggle('hidden', !world.moonActive);

    // Scoreboard
    const sorted = [...world.ninjas].sort((a, b) =>
      world.mode === 'endless' ? (b.kills - a.kills) : (b.wins - a.wins || b.kills - a.kills)
    );
    dom.scoreboardList.innerHTML = sorted.map(n => {
      const col = C.COLORS[n.colorIdx].hex;
      const isMe = n.id === playerId;
      let right = '';
      if (world.mode === 'endless') {
        right = `${n.kills}`;
      } else {
        for (let i = 0; i < world.targetWins; i++) right += `<span class="pip ${i < n.wins ? 'won' : ''}"></span>`;
      }
      return `<div class="sb-row ${isMe ? 'me' : ''} ${n.alive ? '' : 'dead'}">
        <span class="sb-name"><span class="sb-dot" style="background:${col}"></span>${escapeHtml(n.name)}</span>
        <span class="sb-pips">${right}</span>
      </div>`;
    }).join('');

    if (player) {
      dom.stealthBadge.classList.toggle('hidden', !(player.alive && (player.stealthed || player.invisTimer > 0)));
      dom.hudKillsSmall.textContent = `Фраги: ${player.kills}`;

      const gems = dom.hpHearts.querySelectorAll('.hp-gem');
      gems.forEach((g, idx) => g.classList.toggle('full', player.alive && idx < player.hp));

      setSlotCD(dom.slotKatana, dom.cdKatana, player.katanaCd, C.KATANA_CD);

      dom.nameShuriken.textContent = `Сюрикен (${player.shurikenCharges})`;
      const shRem = player.shurikenCharges > 0 ? player.shurikenFireCd : Math.max(0, C.SHURIKEN_RECHARGE - player.shurikenRecharge);
      const shMax = player.shurikenCharges > 0 ? C.SHURIKEN_FIRE_CD : C.SHURIKEN_RECHARGE;
      setSlotCD(dom.slotShuriken, dom.cdShuriken, shRem, shMax);

      setSlotCD(dom.slotParry, dom.cdParry, player.parryCd, C.PARRY_CD);
      dom.slotParry.classList.toggle('active-glow', player.parryTimer > 0);

      setSlotCD(dom.slotSmoke, dom.cdSmoke, player.smokeCd, C.SMOKE_CD);
      setSlotCD(dom.slotClone, dom.cdClone, player.cloneCd, C.CLONE_CD);
      dom.slotClone.classList.toggle('active-glow', player.invisTimer > 0);

      if (!player.alive && world.phase === 'fight') {
        dom.deathToast.classList.remove('hidden');
        dom.deathToastTitle.textContent = player.deathReason || 'ВЫ ПАЛИ В БОЮ';
        dom.deathToastSub.textContent = world.mode === 'endless'
          ? `Возрождение через ${Math.max(0, player.respawnTimer).toFixed(1)}с...`
          : 'Наблюдаем за концовкой раунда...';
      } else {
        dom.deathToast.classList.add('hidden');
      }
    }
  }

  function setSlotCD(slotEl, cdEl, remain, maxCd) {
    const frac = maxCd > 0 ? Math.max(0, Math.min(1, remain / maxCd)) : 0;
    cdEl.style.transform = `scaleY(${frac})`;
    slotEl.classList.toggle('ready', frac <= 0.01);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function loop(now) {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (hitstop > 0) {
      hitstop -= rawDt;
      R.updateEffects(rawDt * 0.3);
    } else if (world) {
      const player = playerId ? Combat.findNinja(world, playerId) : null;
      if (!isMenu && player) player.input = readInput();

      AI.updateBots(world, rawDt);
      Combat.step(world, rawDt);
      handleEvents(world.events);

      R.updateCamera(world, player, rawDt, isMenu);
      R.updateEffects(rawDt);

      uiAccum += rawDt;
      if (uiAccum >= 0.06) {
        uiAccum = 0;
        updateHUD(player);
      }
    }

    if (world) {
      const player = playerId ? Combat.findNinja(world, playerId) : null;
      R.draw(ctx, canvas, world, player, isMenu);
    }

    requestAnimationFrame(loop);
  }

  return { init, startMatch, rematch, returnToMenu, toggleMute };
})();
