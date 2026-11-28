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
    turbo:     { icon: '🚀', name: 'Турбо' },
    heavy:     { icon: '🪨', name: 'Масса' },
    grip:      { icon: '🛞', name: 'Зацеп' },
    spiky:     { icon: '⚙️', name: 'Шипы' },
    pinball:   { icon: '🎱', name: 'Пинбол' },
    shock:     { icon: '💥', name: 'Взрыв' },
    vamp:      { icon: '🩸', name: 'Вамп' },
    dashMine:  { icon: '💣', name: 'Мина' },
    extraDash: { icon: '💨', name: 'Таран' }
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
        topId: C.TOP_ORDER[i % C.TOP_ORDER.length],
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
      topId: opts.topId,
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
        topId: C.TOP_ORDER[i % C.TOP_ORDER.length],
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
          topId: C.TOPS[hello.topId] ? hello.topId : 'balance',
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
        addKillFeed(`🌀 ${p.name} вошёл на арену!`, 'rune');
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
    Net.joinRoom(code, { name: opts.name, colorIdx: opts.colorIdx, topId: opts.topId }, {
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
        p = Combat.createPlayer(match, { id: sp.id, name: sp.n, colorIdx: sp.c, topId: sp.tid, isBot: !!sp.b });
      }
      p.name = sp.n;
      p.colorIdx = sp.c;
      p.topId = sp.tid || 'balance';
      p.wins = sp.w;
      p.totalKills = sp.k;
      const jump = Combat.hypot(sp.x - p.x, sp.y - p.y);
      if (jump > 260 || (!p.alive && sp.al)) {
        p.x = sp.x; p.y = sp.y; p.trail = [];
      } else {
        p.x += (sp.x - p.x) * 0.58;
        p.y += (sp.y - p.y) * 0.58;
      }
      p.vx = sp.vx; p.vy = sp.vy; p.angle = sp.a; p.spinAngle = sp.sa;
      p.r = sp.r || p.r;
      p.alive = !!sp.al; p.isGhost = !!sp.gh;
      p.revving = !!sp.rv; p.braking = !!sp.br;
      p.instability = sp.in; p.lavaTimer = sp.lv;
      p.mirrorTimer = sp.mr; p.overdriveTimer = sp.od;
      p.eCd = sp.ec;
      p.dashCharges = sp.dc; p.dashRecharge = sp.dr; p.ghostGustCd = sp.gc;
      p.eSkill = sp.es; p.passives = sp.ps || p.passives;
      p.draftPicked = !!sp.dp; p.hasComeback = !!sp.cb;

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
    const aim = R.screenToWorld(mouse.sx, mouse.sy, canvas);
    return {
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
      if (ev.type === 'top_clash') {
        const involvesMe = ev.aId === me || ev.bId === me;
        const k = ev.intensity || 0.4;
        if (!isMenu) {
          A.playTopClash(k);
          R.addShake((involvesMe ? 15 : 7) * k);
          if (involvesMe && k > 0.35) {
            R.punchCamera(ev.nx || 0, ev.ny || 0, 14 * k, k > 0.65 ? 0.048 : 0.022, ev.mega ? 0.55 : 0);
            hitstop = Math.max(hitstop, ev.mega ? C.HITSTOP_HEAVY : 0.032 * k);
          }
        }
        R.spawnClashFX(ev.x, ev.y, ev.nx, ev.ny, k, ev.mega);
        const count = Math.floor(8 + k * 20);
        R.spawnParticles(ev.x, ev.y, ev.mega ? '#fde047' : '#fb923c', count, 80, 220 + k * 240, 2, 3.5 + k * 3, 0.25 + k * 0.28);
        if (ev.mega) {
          R.addFloatText(ev.x, ev.y - 28, ev.force ? `💥 ${ev.force}!` : '💥 МЕГА-ТАРАН!', '#fde047', 23);
        } else if (involvesMe && k > 0.45 && ev.force) {
          R.addFloatText(ev.x, ev.y - 22, `${ev.force}`, '#fed7aa', 16);
        }
      } else if (ev.type === 'pinball') {
        if (!isMenu) {
          A.playPinball();
          R.addShake(5);
        }
        R.spawnClashFX(ev.x, ev.y, 1, 0, 0.55, false);
        R.spawnParticles(ev.x, ev.y, '#67e8f9', 14, 90, 280, 2, 4.5, 0.32);
        R.addFloatText(ev.x, ev.y - 18, '🎱 РИКОШЕТ!', '#67e8f9', 16);
      } else if (ev.type === 'dash') {
        if (!isMenu && ev.playerId === me) {
          A.playDash();
          R.punchCamera(0, 0, 0, 0.025, 0);
        }
        R.spawnParticles(ev.x, ev.y, '#67e8f9', 16, 70, 260, 2, 5, 0.34);
      } else if (ev.type === 'skill_mirror') {
        if (!isMenu && ev.playerId === me) A.playMirror();
      } else if (ev.type === 'reflect') {
        if (!isMenu) {
          A.playReflect();
          R.addShake(15);
          R.punchCamera(ev.nx || 0, ev.ny || 0, 18, 0.06, 0.65, '#fde047');
          hitstop = C.HITSTOP_HEAVY;
        }
        R.spawnClashFX(ev.x, ev.y, ev.nx, ev.ny, 1.0, true);
        R.spawnParticles(ev.x, ev.y, '#fde047', 26, 100, 380, 2.5, 5.5, 0.48);
        R.addFloatText(ev.x, ev.y - 28, '🪞 ЗЕРКАЛЬНЫЙ УДАР ×2!', '#fde047', 22);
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
        if (!isMenu) { A.playExplosion(); R.addShake(ev.small ? 6 : 14); R.punchCamera(0, 0, 0, 0.035, 0.35, '#fb923c'); }
        R.spawnClashFX(ev.x, ev.y, 1, 0, 0.85, true);
        R.spawnParticles(ev.x, ev.y, '#fb923c', ev.small ? 14 : 28, 80, 380, 2.5, 6.5, 0.52);
      } else if (ev.type === 'jump_pad') {
        if (!isMenu) { A.playJumpPad(); R.addShake(4); }
        R.spawnParticles(ev.x, ev.y, '#22d3ee', 20, 90, 290, 2.5, 5.5, 0.42);
      } else if (ev.type === 'pillar_crack') {
        R.spawnDebris(ev.x, ev.y, 5);
        R.spawnParticles(ev.x, ev.y, '#cbd5e1', 10, 60, 190, 2, 4.5, 0.35);
      } else if (ev.type === 'pillar_break') {
        if (!isMenu) { A.playPillarBreak(); R.addShake(14); R.punchCamera(0, 0, 0, 0.035, 0.3, '#fb923c'); }
        R.spawnDebris(ev.x, ev.y, 16);
        R.spawnParticles(ev.x, ev.y, '#94a3b8', 24, 90, 360, 3, 8, 0.65);
        R.spawnParticles(ev.x, ev.y, '#fb923c', 16, 70, 240, 2, 5, 0.48);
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
          R.addShake(20);
          R.punchCamera(0, 0, 0, 0.075, 0.75, '#f43f5e');
          hitstop = C.HITSTOP_KILL;
          addKillFeed(ev.text, ev.cause);
        }
        R.spawnClashFX(ev.x, ev.y, 1, 0, 1.0, true);
        if (ev.cause === 'slam') R.spawnDebris(ev.x, ev.y, 18);
        R.spawnParticles(ev.x, ev.y, ev.color || '#fb923c', 40, 110, 480, 3, 8, 0.78);
        R.spawnParticles(ev.x, ev.y, '#fde047', 24, 140, 400, 2.5, 6, 0.58);
        R.addFloatText(ev.x, ev.y - 30, ev.cause === 'slam' ? '🧱 ПРОЛОМ КОЛОННЫ!' : '🌋 ВЫБИТ В ЛАВУ!', '#fda4af', 24);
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
      dom.centerAnnounce.textContent = sec > 0 ? String(sec) : 'ПУСК!';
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
        dom.victorySub.textContent = `Забрал ${match.targetWins} побед на арене волчков`;
        const sorted = [...match.players].sort((a, b) => b.wins - a.wins || b.totalKills - a.totalKills);
        dom.victoryStandings.innerHTML = sorted.map((p, i) => `
          <div class="vs-row">
            <span>${i + 1}. ${(C.TOPS[p.topId] || C.TOPS.balance).icon} ${escapeHtml(p.name)}</span>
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
      const tIco = (C.TOPS[p.topId] || C.TOPS.balance).icon;
      const isMe = p.id === localPlayerId;
      let pips = '';
      for (let i = 0; i < match.targetWins; i++) pips += `<span class="pip ${i < p.wins ? 'won' : ''}"></span>`;
      const statusIcon = p.alive ? '' : (p.isGhost ? ' 👻' : ' ☠️');
      return `<div class="sb-row ${isMe ? 'me' : ''} ${p.alive ? '' : 'dead'}">
        <span class="sb-name"><span class="sb-dot" style="background:${col}"></span>${tIco} ${escapeHtml(p.name)}${statusIcon}</span>
        <span class="sb-pips">${pips}</span>
      </div>`;
    }).join('');

    if (localPlayer) {
      dom.ghostBanner.classList.toggle('hidden', !localPlayer.isGhost);

      const spd = Math.round(Combat.hypot(localPlayer.vx, localPlayer.vy));
      dom.speedValue.textContent = spd;
      dom.speedValue.style.color = spd > 420 ? '#fb923c' : (spd > 260 ? '#c084fc' : '#67e8f9');
      dom.speedFill.style.width = Math.min(100, (spd / 620) * 100) + '%';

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

      dom.slotLmb.classList.toggle('active-hold', !!localPlayer.revving);
      dom.slotRmb.classList.toggle('active-hold', !!localPlayer.braking);

      const maxDash = 1 + (localPlayer.passives.extraDash || 0);
      dom.nameSpace.textContent = maxDash > 1 ? `Таран (${localPlayer.dashCharges})` : 'Таран';
      const dashInt = C.DASH_CD * Math.pow(0.8, localPlayer.passives.extraDash || 0);
      const dashRemain = localPlayer.dashCharges > 0 ? 0 : Math.max(0, dashInt - localPlayer.dashRecharge);
      setSlotCD(dom.slotSpace, dom.cdSpace, dashRemain, dashInt);

      if (localPlayer.eSkill && C.SKILLS[localPlayer.eSkill]) {
        const eSpec = C.SKILLS[localPlayer.eSkill];
        dom.slotE.classList.remove('locked');
        dom.iconE.textContent = eSpec.icon;
        dom.nameE.textContent = eSpec.name;
        setSlotCD(dom.slotE, dom.cdE, localPlayer.eCd, eSpec.cd);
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
        if (!isMenu) {
          const inp = readLocalInput();
          if (lp) lp.input = inp;
          Net.clientTick(rawDt, inp);
        }
        for (const p of match.players) {
          if (!p.alive && !p.isGhost) continue;
          p.x += p.vx * rawDt * 0.4;
          p.y += p.vy * rawDt * 0.4;
          p.spinAngle += (10 + Combat.hypot(p.vx, p.vy) * 0.025) * rawDt;
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 14) p.trail.shift();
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
