window.RB = window.RB || {};

RB.Game = (() => {
  const C = RB.Config;
  const Combat = RB.Combat;
  const AI = RB.AI;
  const R = RB.Renderer;
  const A = RB.Audio;
  const Net = RB.Net;

  let canvas = null;
  let ctx = null;
  let dom = {};
  let match = null;
  let localPlayerId = null;
  let isMenu = true;
  let hitstop = 0;
  let lastTime = 0;
  let uiAccum = 0;
  let renderedDraftRound = -1;
  let localPickedCardIdx = -1;

  const keys = Object.create(null);
  const mouse = { sx: 0, sy: 0, left: false, right: false };

  const PASSIVE_META = {
    reach:     { icon: '📏', name: 'Длина' },
    slashWave: { icon: '🌪️', name: 'Волна' },
    crusher:   { icon: '💥', name: 'Сила' },
    haste:     { icon: '⏱️', name: 'Темп' },
    berserk:   { icon: '🔥', name: 'Берсерк' },
    vamp:      { icon: '🩸', name: 'Вамп' },
    dashMine:  { icon: '💣', name: 'Мина' },
    extraDash: { icon: '💨', name: 'Рывки' },
    armor:     { icon: '🛡️', name: 'Броня' }
  };

  function init(canvasEl, domRefs) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    dom = domRefs;

    resize();
    window.addEventListener('resize', resize);
    bindInput();
    startAttractMatch();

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
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT')) {
        return;
      }
      keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'KeyM') toggleMute();
      if (e.code === 'Escape' && !isMenu) returnToMenu();

      if (!isMenu && match && match.phase === 'draft') {
        if (e.code === 'Digit1') pickDraftCard(0);
        if (e.code === 'Digit2') pickDraftCard(1);
        if (e.code === 'Digit3') pickDraftCard(2);
      }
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
      mouse.left = false;
      mouse.right = false;
      for (const k in keys) keys[k] = false;
    });
  }

  function toggleMute() {
    A.setMuted(!A.isMuted());
    if (dom.btnSound) dom.btnSound.textContent = A.isMuted() ? '🔇' : '🔊';
  }

  function startAttractMatch() {
    isMenu = true;
    localPlayerId = null;
    match = Combat.createMatch({ targetWins: 99, ghostsEnabled: false });
    for (let i = 0; i < 6; i++) {
      Combat.createPlayer(match, {
        id: 'demo_' + i,
        name: C.BOT_NAMES[i % C.BOT_NAMES.length],
        colorIdx: i % C.COLORS.length,
        weaponId: C.WEAPON_ORDER[i % C.WEAPON_ORDER.length],
        isBot: true
      });
    }
    Combat.startRound(match);
    match.phase = 'fight';
    match.phaseTimer = 0;
  }

  function spawnMatch(opts) {
    match = Combat.createMatch({
      targetWins: opts.targetWins,
      ghostsEnabled: opts.ghostsEnabled
    });

    const myId = 'host_' + Math.random().toString(36).slice(2, 7);
    localPlayerId = myId;
    Combat.createPlayer(match, {
      id: myId,
      name: opts.name,
      colorIdx: opts.colorIdx,
      weaponId: opts.weaponId,
      isBot: false
    });

    const used = new Set([opts.name]);
    for (let i = 0; i < opts.botCount; i++) {
      let bn = C.BOT_NAMES[i % C.BOT_NAMES.length];
      if (used.has(bn)) bn += '-' + (i + 1);
      used.add(bn);
      Combat.createPlayer(match, {
        id: 'bot_' + i,
        name: bn,
        colorIdx: (opts.colorIdx + 1 + i) % C.COLORS.length,
        weaponId: C.WEAPON_ORDER[i % C.WEAPON_ORDER.length],
        isBot: true
      });
    }

    Combat.startRound(match);
    renderedDraftRound = -1;
    localPickedCardIdx = -1;
  }

  function startSolo(opts) {
    Net.disconnect();
    hideRoomBanner();
    spawnMatch(opts);
    enterGameUI();
  }

  function startHostRoom(opts, onStatus) {
    onStatus && onStatus('Создаём P2P-комнату...', false);
    spawnMatch(opts);

    Net.createRoom({
      onHostReady: (code) => {
        onStatus && onStatus('', false);
        enterGameUI();
        showRoomBanner('ХОСТ', code, 1);
        showBanner(`🌐 Комната ${code} открыта! Отправь ссылку друзьям`, true);
      },
      onClientJoin: (peerId, hello) => {
        const pid = 'cli_' + peerId.slice(-6);
        const p = Combat.createPlayer(match, {
          id: pid,
          name: (hello.name || 'Друг').slice(0, 14),
          colorIdx: typeof hello.colorIdx === 'number' ? hello.colorIdx : Math.floor(Math.random() * C.COLORS.length),
          weaponId: C.WEAPONS[hello.weaponId] ? hello.weaponId : 'sword',
          isBot: false
        });
        if (match.phase === 'countdown' || (match.phase === 'fight' && match.roundTime < 10)) {
          const ang = Math.random() * Math.PI * 2;
          p.x = Math.cos(ang) * 460;
          p.y = Math.sin(ang) * 460;
          p.alive = true;
          p.isGhost = false;
        } else {
          p.alive = false;
          p.isGhost = match.ghostsEnabled;
        }
        const wIco = C.WEAPONS[p.weaponId].icon;
        addKillFeed(`${wIco} ${p.name} вошёл на остров!`, 'rune');
        return {
          playerId: pid,
          targetWins: match.targetWins,
          ghostsEnabled: match.ghostsEnabled
        };
      },
      onClientInput: (playerId, inp) => {
        const p = Combat.findPlayer(match, playerId);
        if (p && inp) p.input = inp;
      },
      onClientPickCard: (playerId, cardIndex) => {
        Combat.applyDraftChoice(match, playerId, cardIndex);
      },
      onClientLeave: (playerId) => {
        const idx = match.players.findIndex(p => p.id === playerId);
        if (idx >= 0) {
          addKillFeed(`👋 ${match.players[idx].name} покинул остров`, '');
          match.players.splice(idx, 1);
        }
      },
      onPlayersChanged: (count) => {
        if (dom.roomPlayersCount) dom.roomPlayersCount.textContent = `Игроков: ${count}`;
      },
      onError: (msg) => {
        if (isMenu) onStatus && onStatus(msg, true);
        else showBanner(msg, false);
      }
    });
  }

  function joinRemoteRoom(code, opts, onStatus) {
    onStatus && onStatus(`Подключаемся к комнате ${code}...`, false);
    Net.joinRoom(code, { name: opts.name, colorIdx: opts.colorIdx, weaponId: opts.weaponId }, {
      onWelcome: (welcome, cleanCode) => {
        match = Combat.createMatch({
          targetWins: welcome.targetWins || 3,
          ghostsEnabled: welcome.ghostsEnabled !== false
        });
        match.players = [];
        localPlayerId = welcome.playerId;
        renderedDraftRound = -1;
        localPickedCardIdx = -1;
        onStatus && onStatus('', false);
        enterGameUI();
        showRoomBanner('ИГРОК', cleanCode, 2);
        showBanner(`✅ Подключено к комнате ${cleanCode}!`, true);
      },
      onSnapshot: (snap) => applySnapshot(snap),
      onRemoteEvents: (list) => handleEvents(list),
      onDisconnected: (msg) => {
        returnToMenu();
        onStatus && onStatus(msg, true);
      },
      onError: (msg) => onStatus && onStatus(msg, true)
    });
  }

  function applySnapshot(snap) {
    if (!match || !snap) return;
    match.time = snap.t;
    match.roundTime = snap.rt;
    match.round = snap.rd;
    match.targetWins = snap.tw;
    match.phase = snap.ph;
    match.phaseTimer = snap.pt;
    match.lastRoundWinnerName = snap.lw || '';
    match.matchWinnerName = snap.mw || '';
    if (snap.hm && dom.roomPlayersCount) dom.roomPlayersCount.textContent = `Игроков: ${snap.hm}`;

    const ar = snap.ar;
    if (ar) {
      match.arena.x = ar.x;
      match.arena.y = ar.y;
      match.arena.radius = ar.r;
      match.arena.collapseX = ar.cx;
      match.arena.collapseY = ar.cy;
      match.arena.collapsing = !!ar.cl;
      match.arena.obelisk.timer = ar.ot;

      if (ar.pl) {
        if (match.arena.pillars.length !== ar.pl.length) {
          match.arena.pillars = ar.pl.map((x, idx) => ({ id: 'p' + idx, x: x[0], y: x[1], r: x[2], hp: x[3], maxHp: 3, alive: !!x[4] }));
        } else {
          ar.pl.forEach((x, idx) => {
            const pl = match.arena.pillars[idx];
            pl.x = x[0]; pl.y = x[1]; pl.r = x[2]; pl.hp = x[3]; pl.alive = !!x[4];
          });
        }
      }
      if (ar.jp) ar.jp.forEach((fl, idx) => { if (match.arena.jumpPads[idx]) match.arena.jumpPads[idx].flash = fl; });
      if (ar.rn) match.arena.runes = ar.rn.map((x, idx) => ({ id: 'r' + idx, kind: x[0], x: x[1], y: x[2], r: 18, pulse: match.time * 4 + idx }));
    }

    match.projectiles = (snap.pr || []).map(x => ({
      kind: x[0], x: x[1], y: x[2], vx: x[3], vy: x[4], r: x[5], color: x[6], reflected: !!x[7]
    }));
    match.gravBombs = (snap.gb || []).map(x => ({
      x: x[0], y: x[1], timer: x[2], maxTimer: 1.1, pullRadius: x[3]
    }));
    match.mines = (snap.mn || []).map(x => ({
      x: x[0], y: x[1], color: x[2], armTimer: x[3] ? 0 : 0.3
    }));
    match.effects = snap.ef || [];

    const seen = new Set();
    for (const sp of snap.p) {
      seen.add(sp.id);
      let p = Combat.findPlayer(match, sp.id);
      if (!p) {
        p = Combat.createPlayer(match, { id: sp.id, name: sp.n, colorIdx: sp.c, weaponId: sp.wid, isBot: !!sp.b });
      }
      p.name = sp.n;
      p.colorIdx = sp.c;
      p.weaponId = sp.wid || 'sword';
      p.wins = sp.w;
      p.totalKills = sp.k;
      const jump = Combat.hypot(sp.x - p.x, sp.y - p.y);
      if (jump > 260 || (!p.alive && sp.al)) {
        p.x = sp.x; p.y = sp.y; p.trail = [];
      } else {
        p.x += (sp.x - p.x) * 0.58;
        p.y += (sp.y - p.y) * 0.58;
      }
      p.vx = sp.vx; p.vy = sp.vy; p.angle = sp.a;
      p.alive = !!sp.al; p.isGhost = !!sp.gh;
      p.instability = sp.in; p.lavaTimer = sp.lv;
      p.mirrorTimer = sp.mr; p.overdriveTimer = sp.od;
      p.lmbCd = sp.lc; p.rmbCd = sp.rc; p.eCd = sp.ec;
      p.dashCharges = sp.dc; p.dashRecharge = sp.dr; p.ghostGustCd = sp.gc;
      p.eSkill = sp.es; p.passives = sp.ps || p.passives;
      p.draftPicked = !!sp.dp; p.hasComeback = !!sp.cb;

      p.attack = sp.atk ? {
        phase: sp.atk.ph,
        shape: sp.atk.sh,
        dirAngle: sp.atk.da,
        swingDir: sp.atk.sd,
        timer: sp.atk.tm,
        windupDur: sp.atk.wd,
        activeDur: sp.atk.ad,
        reach: sp.atk.rc,
        arc: sp.atk.ar,
        slamRadius: sp.atk.sr
      } : null;

      if (sp.ch && sp.ch.length > 0) {
        p.draftChoices = sp.ch.map(cid => C.CARDS.find(c => c.id === cid)).filter(Boolean);
      } else {
        p.draftChoices = [];
      }
    }
    match.players = match.players.filter(p => seen.has(p.id));
  }

  function pickDraftCard(idx) {
    if (!match || match.phase !== 'draft') return;
    const lp = Combat.findPlayer(match, localPlayerId);
    if (!lp || lp.draftPicked || localPickedCardIdx >= 0) return;

    localPickedCardIdx = idx;
    A.playCardPick();

    if (Net.getRole() === 'client') Net.sendPickCard(idx);
    else Combat.applyDraftChoice(match, localPlayerId, idx);

    const cards = dom.draftCards.querySelectorAll('.draft-card');
    cards.forEach((el, i) => {
      el.classList.toggle('picked', i === idx);
      el.classList.toggle('dimmed', i !== idx);
    });
    dom.draftWaitMsg.classList.remove('hidden');
  }

  function rematch() {
    if (Net.getRole() === 'client') return;
    Combat.resetMatch(match);
    renderedDraftRound = -1;
    localPickedCardIdx = -1;
    dom.victoryOverlay.classList.remove('visible');
    dom.killFeed.innerHTML = '';
  }

  function enterGameUI() {
    isMenu = false;
    dom.menuOverlay.classList.remove('visible');
    dom.victoryOverlay.classList.remove('visible');
    dom.draftOverlay.classList.remove('visible');
    dom.hud.classList.remove('hidden');
    dom.killFeed.innerHTML = '';
    dom.bannerStack.innerHTML = '';
  }

  function returnToMenu() {
    Net.disconnect();
    hideRoomBanner();
    dom.hud.classList.add('hidden');
    dom.draftOverlay.classList.remove('visible');
    dom.victoryOverlay.classList.remove('visible');
    dom.menuOverlay.classList.add('visible');
    startAttractMatch();
  }

  function showRoomBanner(roleText, code, count) {
    dom.roomBannerRole.textContent = roleText;
    dom.roomBannerCode.textContent = code;
    dom.roomPlayersCount.textContent = `Игроков: ${count}`;
    dom.roomBanner.classList.remove('hidden');
  }

  function hideRoomBanner() {
    dom.roomBanner.classList.add('hidden');
  }

  function readLocalInput() {
    let moveX = 0, moveY = 0;
    if (keys.KeyW || keys.ArrowUp) moveY -= 1;
    if (keys.KeyS || keys.ArrowDown) moveY += 1;
    if (keys.KeyA || keys.ArrowLeft) moveX -= 1;
    if (keys.KeyD || keys.ArrowRight) moveX += 1;

    const aim = R.screenToWorld(mouse.sx, mouse.sy, canvas);
    return {
      moveX,
      moveY,
      aimX: aim.x,
      aimY: aim.y,
      lmb: mouse.left,
      rmb: mouse.right,
      dash: !!keys.Space || !!keys.ShiftLeft,
      skillE: !!keys.KeyE || !!keys.KeyQ
    };
  }

  function handleEvents(events) {
    if (!events || events.length === 0) return;
    const me = localPlayerId;

    for (const ev of events) {
      if (ev.type === 'melee_sword') {
        if (!isMenu && ev.playerId === me) A.playSword();
      } else if (ev.type === 'melee_axe') {
        if (!isMenu) A.playAxe();
        if (ev.playerId === me) R.addShake(4);
      } else if (ev.type === 'melee_spear') {
        if (!isMenu && ev.playerId === me) A.playSpear();
      } else if (ev.type === 'melee_slam') {
        if (!isMenu) {
          A.playHammerSlam();
          R.addShake(ev.heavy ? 13 : 9);
        }
        R.spawnParticles(ev.x, ev.y, '#fb923c', ev.heavy ? 24 : 15, 70, 320, 2.5, 6, 0.45);
      } else if (ev.type === 'clash') {
        if (!isMenu) {
          A.playClash();
          R.addShake(8);
          hitstop = C.HITSTOP_CLASH;
        }
        R.spawnParticles(ev.x, ev.y, '#fef08a', 18, 90, 320, 2, 5, 0.35);
        R.addFloatText(ev.x, ev.y - 24, '⚔️ ПАРИРОВАНИЕ!', '#fef08a', 18);
      } else if (ev.type === 'dash') {
        if (!isMenu && ev.playerId === me) A.playDash();
        R.spawnParticles(ev.x, ev.y, '#67e8f9', 10, 60, 210, 2, 4.5, 0.28);
      } else if (ev.type === 'skill_mirror') {
        if (!isMenu && ev.playerId === me) A.playMirror();
      } else if (ev.type === 'reflect') {
        if (!isMenu) {
          A.playReflect();
          R.addShake(11);
          hitstop = C.HITSTOP_HEAVY;
        }
        R.spawnParticles(ev.x, ev.y, '#fde047', 20, 90, 340, 2.5, 5.5, 0.42);
        R.addFloatText(ev.x, ev.y - 26, '🪞 КОНТРАТАКА ×2!', '#fde047', 20);
      } else if (ev.type === 'skill_swap_cast') {
        if (!isMenu && ev.playerId === me) A.playSwap();
      } else if (ev.type === 'swap_hit') {
        if (!isMenu) { A.playSwap(); R.addShake(8); }
        R.spawnParticles(ev.x, ev.y, '#e879f9', 20, 80, 280, 2.5, 5, 0.45);
        R.addFloatText(ev.x, ev.y - 26, '🔄 ОБМЕН!', '#e879f9', 20);
      } else if (ev.type === 'skill_hook') {
        if (!isMenu && ev.playerId === me) A.playHook();
      } else if (ev.type === 'skill_grav') {
        if (!isMenu && ev.playerId === me) A.playGravThrow();
      } else if (ev.type === 'skill_blink') {
        if (!isMenu && ev.playerId === me) A.playBlink();
        R.spawnParticles(ev.ox, ev.oy, '#fde047', 12, 50, 180, 2, 4, 0.3);
        R.spawnParticles(ev.x, ev.y, '#fde047', 12, 50, 180, 2, 4, 0.3);
      } else if (ev.type === 'explosion') {
        if (!isMenu) { A.playExplosion(); R.addShake(ev.small ? 6 : 12); }
        R.spawnParticles(ev.x, ev.y, '#fb923c', ev.small ? 14 : 26, 80, 360, 2.5, 6.5, 0.5);
      } else if (ev.type === 'hit') {
        if (!isMenu && (ev.victimId === me || ev.attackerId === me)) {
          A.playHit(ev.heavy);
          R.addShake(ev.heavy ? 9 : 4);
          if (ev.heavy) hitstop = Math.max(hitstop, 0.04);
        }
        R.spawnParticles(ev.x, ev.y, ev.crit ? '#38bdf8' : (ev.heavy ? '#fb923c' : '#fde047'), ev.heavy ? 18 : 10, 70, 310, 2, 5, 0.36);
        if (ev.crit) R.addFloatText(ev.x, ev.y - 24, '🎯 ОСТРИЁ КРИТ!', '#67e8f9', 18);
      } else if (ev.type === 'jump_pad') {
        if (!isMenu) A.playJumpPad();
        R.spawnParticles(ev.x, ev.y, '#22d3ee', 16, 80, 260, 2.5, 5, 0.4);
      } else if (ev.type === 'pillar_crack') {
        R.spawnParticles(ev.x, ev.y, '#94a3b8', 9, 50, 180, 2, 4.5, 0.35);
      } else if (ev.type === 'pillar_break') {
        if (!isMenu) { A.playPillarBreak(); R.addShake(11); }
        R.spawnParticles(ev.x, ev.y, '#94a3b8', 24, 90, 340, 3, 8, 0.6);
        R.spawnParticles(ev.x, ev.y, '#fb923c', 12, 60, 220, 2, 5, 0.45);
      } else if (ev.type === 'rune_spawn') {
        if (!isMenu) {
          A.playRune();
          showBanner(ev.kind === 'overdrive' ? '🔥 В ЦЕНТРЕ ПОЯВИЛАСЬ РУНА СИЛЫ!' : '❄️ В ЦЕНТРЕ ПОЯВИЛСЯ КРИСТАЛЛ ОХЛАЖДЕНИЯ!', true);
        }
      } else if (ev.type === 'rune_pickup') {
        if (!isMenu) {
          A.playRune();
          addKillFeed(`${ev.kind === 'overdrive' ? '🔥' : '❄️'} ${ev.name} забрал руну Обелиска!`, 'rune');
        }
        R.spawnParticles(ev.x, ev.y, ev.kind === 'overdrive' ? '#fb923c' : '#22d3ee', 20, 70, 260, 2.5, 5.5, 0.45);
      } else if (ev.type === 'collapse_start' && !isMenu) {
        showBanner('🌋 ОСТРОВ НАЧАЛ ОБРУШАТЬСЯ!', false);
        R.addShake(10);
      } else if (ev.type === 'ghost_gust') {
        if (!isMenu) A.playGhostGust();
        R.spawnParticles(ev.x, ev.y, '#d8b4fe', 14, 60, 220, 2, 4.5, 0.4);
      } else if (ev.type === 'kill') {
        if (!isMenu) {
          A.playKill();
          R.addShake(15);
          hitstop = C.HITSTOP_KILL;
          addKillFeed(ev.text, ev.cause);
        }
        R.spawnParticles(ev.x, ev.y, ev.color || '#fb923c', 32, 100, 440, 3, 7.5, 0.7);
        R.spawnParticles(ev.x, ev.y, '#fde047', 18, 120, 360, 2, 5, 0.5);
        R.addFloatText(ev.x, ev.y - 26, ev.cause === 'slam' ? '🧱 ПРОЛОМ!' : '🌋 В ЛАВУ!', '#fda4af', 22);
      } else if (ev.type === 'round_win' && !isMenu) {
        A.playRoundWin();
        showBanner(ev.winnerId ? `🏆 РАУНД ЗАБРАЛ: ${ev.winnerName}!` : '💥 НИЧЬЯ В РАУНДЕ!', false);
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

  function showBanner(text, violet) {
    const el = document.createElement('div');
    el.className = 'combo-banner' + (violet ? ' violet' : '');
    el.textContent = text;
    dom.bannerStack.appendChild(el);
    while (dom.bannerStack.children.length > 2) dom.bannerStack.firstChild.remove();
    setTimeout(() => { if (el.parentNode) el.remove(); }, 2600);
  }

  function renderDraftOverlay(localPlayer) {
    if (!localPlayer || !localPlayer.draftChoices || localPlayer.draftChoices.length === 0) return;

    if (renderedDraftRound !== match.round) {
      renderedDraftRound = match.round;
      localPickedCardIdx = -1;

      dom.draftComebackBadge.classList.toggle('hidden', !localPlayer.hasComeback);
      dom.draftWaitMsg.classList.add('hidden');
      dom.draftCards.innerHTML = '';

      localPlayer.draftChoices.forEach((card, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `draft-card rarity-${card.rarity}`;
        btn.innerHTML = `
          <span class="card-hotkey">${idx + 1}</span>
          <span class="card-rarity">${C.RARITY_LABEL[card.rarity] || card.rarity}</span>
          <div class="card-icon">${card.icon}</div>
          <div class="card-title">${card.title}</div>
          <span class="card-slot-tag">${card.slotTag}</span>
          <p class="card-desc">${card.desc}</p>
        `;
        btn.addEventListener('click', () => pickDraftCard(idx));
        dom.draftCards.appendChild(btn);
      });
    }

    const pct = Math.max(0, Math.min(100, (match.phaseTimer / C.DRAFT_TIME) * 100));
    dom.draftTimerFill.style.width = pct + '%';
    dom.draftTimerText.textContent = Math.max(0, match.phaseTimer).toFixed(1) + 'с';
  }

  function updateHUD(localPlayer) {
    if (isMenu || !match) return;

    dom.hudRoundNum.textContent = `РАУНД ${match.round}`;
    dom.hudTargetWins.textContent = `ДО ${match.targetWins} ПОБЕД`;

    if (match.phase === 'countdown') {
      dom.centerAnnounce.classList.remove('hidden');
      const sec = Math.ceil(match.phaseTimer);
      dom.centerAnnounce.textContent = sec > 0 ? String(sec) : 'БОЙ!';
    } else if (match.phase === 'round_end') {
      dom.centerAnnounce.classList.remove('hidden');
      dom.centerAnnounce.textContent = match.lastRoundWinnerName
        ? `🏆 ${match.lastRoundWinnerName}`
        : '💥 НИЧЬЯ!';
    } else {
      dom.centerAnnounce.classList.add('hidden');
    }

    if (match.phase === 'draft') {
      dom.draftOverlay.classList.add('visible');
      renderDraftOverlay(localPlayer);
    } else {
      dom.draftOverlay.classList.remove('visible');
    }

    if (match.phase === 'match_over') {
      if (!dom.victoryOverlay.classList.contains('visible')) {
        dom.victoryOverlay.classList.add('visible');
        dom.victoryTitle.textContent = `👑 ЧЕМПИОН: ${match.matchWinnerName}!`;
        dom.victorySub.textContent = `Забрал ${match.targetWins} побед на острове RiftBrawl`;
        const sorted = [...match.players].sort((a, b) => b.wins - a.wins || b.totalKills - a.totalKills);
        dom.victoryStandings.innerHTML = sorted.map((p, i) => `
          <div class="vs-row">
            <span>${i + 1}. ${(C.WEAPONS[p.weaponId] || C.WEAPONS.sword).icon} ${escapeHtml(p.name)}</span>
            <span>🏆 ${p.wins} • 💀 ${p.totalKills}</span>
          </div>
        `).join('');
        dom.btnRematch.classList.toggle('hidden', Net.getRole() === 'client');
      }
    } else {
      dom.victoryOverlay.classList.remove('visible');
    }

    if (match.arena.collapsing) {
      dom.phaseBadge.classList.add('danger');
      const pct = Math.round((match.arena.radius / C.ISLAND_RADIUS) * 100);
      dom.phaseBadge.textContent = `🌋 ОСТРОВ РУШИТСЯ! Безопасная зона: ${pct}%`;
    } else {
      dom.phaseBadge.classList.remove('danger');
      const rem = Math.max(0, Math.ceil(C.COLLAPSE_DELAY - match.roundTime));
      dom.phaseBadge.textContent = `ОСТРОВ СТАБИЛЕН • ОБРУШЕНИЕ ЧЕРЕЗ ${rem}с`;
    }

    const sorted = [...match.players].sort((a, b) => b.wins - a.wins || (b.alive ? 1 : 0) - (a.alive ? 1 : 0));
    dom.scoreboardList.innerHTML = sorted.map(p => {
      const col = C.COLORS[p.colorIdx].hex;
      const wIco = (C.WEAPONS[p.weaponId] || C.WEAPONS.sword).icon;
      const isMe = p.id === localPlayerId;
      let pips = '';
      for (let i = 0; i < match.targetWins; i++) pips += `<span class="pip ${i < p.wins ? 'won' : ''}"></span>`;
      const statusIcon = p.alive ? '' : (p.isGhost ? ' 👻' : ' ☠️');
      return `<div class="sb-row ${isMe ? 'me' : ''} ${p.alive ? '' : 'dead'}">
        <span class="sb-name"><span class="sb-dot" style="background:${col}"></span>${wIco} ${escapeHtml(p.name)}${statusIcon}</span>
        <span class="sb-pips">${pips}</span>
      </div>`;
    }).join('');

    if (localPlayer) {
      dom.ghostBanner.classList.toggle('hidden', !localPlayer.isGhost);

      const inst = Math.round(localPlayer.instability);
      dom.instValue.textContent = `${inst}%`;
      dom.instValue.style.color = inst < 45 ? '#e2e8f0' : inst < 95 ? '#fde047' : inst < 145 ? '#fb923c' : '#fb7185';
      dom.instFill.style.width = Math.min(100, (inst / 200) * 100) + '%';

      let pHtml = '';
      for (const key in localPlayer.passives) {
        const cnt = localPlayer.passives[key];
        if (cnt > 0 && PASSIVE_META[key]) {
          pHtml += `<span class="passive-chip">${PASSIVE_META[key].icon} ${PASSIVE_META[key].name}${cnt > 1 ? ' ×' + cnt : ''}</span>`;
        }
      }
      dom.myPassivesBar.innerHTML = pHtml;

      const wSpec = C.WEAPONS[localPlayer.weaponId] || C.WEAPONS.sword;
      const cdM = Math.pow(0.78, localPlayer.passives.haste || 0);

      dom.iconLmb.textContent = wSpec.icon;
      dom.nameLmb.textContent = wSpec.name;
      setSlotCD(dom.slotLmb, dom.cdLmb, localPlayer.lmbCd, (wSpec.cd + wSpec.windup) * cdM);

      dom.iconRmb.textContent = wSpec.specIcon;
      dom.nameRmb.textContent = wSpec.specName;
      setSlotCD(dom.slotRmb, dom.cdRmb, localPlayer.rmbCd, wSpec.specCd * cdM);

      const maxDash = 1 + (localPlayer.passives.extraDash || 0);
      dom.nameSpace.textContent = maxDash > 1 ? `Рывок (${localPlayer.dashCharges})` : 'Рывок';
      const dashInt = C.DASH_CD * Math.pow(0.8, localPlayer.passives.extraDash || 0) * cdM;
      const dashRemain = localPlayer.dashCharges > 0 ? 0 : Math.max(0, dashInt - localPlayer.dashRecharge);
      setSlotCD(dom.slotSpace, dom.cdSpace, dashRemain, dashInt);

      if (localPlayer.eSkill && C.SKILLS[localPlayer.eSkill]) {
        const eSpec = C.SKILLS[localPlayer.eSkill];
        dom.slotE.classList.remove('locked');
        dom.iconE.textContent = eSpec.icon;
        dom.nameE.textContent = eSpec.name;
        setSlotCD(dom.slotE, dom.cdE, localPlayer.eCd, eSpec.cd * cdM);
      } else {
        dom.slotE.classList.add('locked');
        dom.slotE.classList.remove('ready');
        dom.iconE.textContent = '🔒';
        dom.nameE.textContent = 'Из драфта';
        dom.cdE.style.transform = 'scaleY(0)';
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
      R.updateEffects(rawDt * 0.35);
    } else if (match) {
      const role = Net.getRole();
      const lp = localPlayerId ? Combat.findPlayer(match, localPlayerId) : null;

      if (role === 'client') {
        if (!isMenu) Net.clientTick(rawDt, readLocalInput());
        for (const p of match.players) {
          if (!p.alive && !p.isGhost) continue;
          p.x += p.vx * rawDt * 0.4;
          p.y += p.vy * rawDt * 0.4;
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 10) p.trail.shift();
        }
      } else {
        if (!isMenu && lp) lp.input = readLocalInput();
        AI.updateBots(match, rawDt);
        Combat.step(match, rawDt);
        handleEvents(match.events);

        if (isMenu && match.phase === 'round_end') {
          Combat.startRound(match);
          match.phase = 'fight';
        }

        if (role === 'host') Net.hostTick(match, rawDt, match.events);
      }

      R.updateCamera(match, lp, rawDt, isMenu);
      R.updateEffects(rawDt);

      uiAccum += rawDt;
      if (uiAccum >= 0.07) {
        uiAccum = 0;
        updateHUD(lp);
      }
    }

    if (match) {
      const lp = localPlayerId ? Combat.findPlayer(match, localPlayerId) : null;
      R.draw(ctx, canvas, match, lp, isMenu);
    }

    requestAnimationFrame(loop);
  }

  return {
    init,
    startSolo,
    startHostRoom,
    joinRemoteRoom,
    rematch,
    returnToMenu,
    toggleMute
  };
})();
