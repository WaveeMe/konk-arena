window.TIO = window.TIO || {};

TIO.Game = (() => {
  const C = TIO.Config;
  const P = TIO.Physics;
  const AI = TIO.AI;
  const R = TIO.Renderer;
  const A = TIO.Audio;
  const Net = TIO.Net;

  let canvas = null;
  let ctx = null;
  let world = null;
  let localPlayerId = null;
  let isMenu = true;
  let hitstop = 0;
  let lastTime = 0;
  let uiAccum = 0;
  let humanCount = 1;

  // Input state
  const keys = Object.create(null);
  const mouse = { sx: 0, sy: 0, left: false, right: false };

  // DOM refs (filled in init)
  let dom = {};

  function init(canvasEl, domRefs) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    dom = domRefs;

    resize();
    window.addEventListener('resize', resize);
    bindInput();

    // Start live animated attract arena behind the menu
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
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT')) {
        return;
      }
      keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'KeyM') toggleMute();
      if (e.code === 'Escape' && !isMenu) returnToMenu();
    });

    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
    });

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

  function startAttractWorld() {
    isMenu = true;
    localPlayerId = null;
    world = P.createWorld('duos');
    for (let i = 0; i < 8; i++) {
      P.createPlayer(world, {
        id: 'demo_' + i,
        name: C.BOT_NAMES[i % C.BOT_NAMES.length],
        colorIdx: Math.floor(i / 2) % C.COLORS.length,
        isBot: true,
        isPartner: i % 2 === 1
      });
    }
  }

  function spawnMatchWorld(opts) {
    world = P.createWorld(opts.mode);
    humanCount = 1;

    const myId = 'host_' + Math.random().toString(36).slice(2, 7);
    localPlayerId = myId;

    P.createPlayer(world, {
      id: myId,
      name: opts.name,
      colorIdx: opts.colorIdx,
      isBot: false
    });

    // Spawn bots
    const botTotal = opts.botCount;
    const usedNames = new Set([opts.name]);
    let partnerSpawned = false;

    for (let i = 0; i < botTotal; i++) {
      let bName = C.BOT_NAMES[i % C.BOT_NAMES.length];
      if (usedNames.has(bName)) bName += '-' + (i + 1);
      usedNames.add(bName);

      // In Duos solo/host with bots, give the player 1 dedicated partner bot (same team/color)
      // so you can test the Chainsaw Link immediately!
      let colorIdx = (opts.colorIdx + 1 + Math.floor(i / 2)) % C.COLORS.length;
      let isPartner = false;
      if (opts.mode === 'duos' && !partnerSpawned && !opts.isMultiplayerRoom) {
        colorIdx = opts.colorIdx;
        isPartner = true;
        bName = 'Напарник';
        partnerSpawned = true;
      }

      P.createPlayer(world, {
        id: 'bot_' + i,
        name: bName,
        colorIdx,
        isBot: true,
        isPartner
      });
    }
  }

  function startSolo(opts) {
    Net.disconnect();
    hideRoomBanner();
    spawnMatchWorld({ ...opts, isMultiplayerRoom: false });
    enterGameUI();
    showBanner(opts.mode === 'duos' ? '⚡ Зацепи напарника (ЛКМ) для ЦЕПНОЙ ПИЛЫ!' : '🚀 Цепляй астероиды и швыряй врагов в шипы!', true);
  }

  function startHostRoom(opts, onStatus) {
    onStatus && onStatus('Создаём P2P-комнату...', false);
    spawnMatchWorld({ ...opts, isMultiplayerRoom: true });

    Net.createRoom({
      onHostReady: (code) => {
        onStatus && onStatus('', false);
        enterGameUI();
        showRoomBanner('ХОСТ', code, 1);
        showBanner(`🌐 Комната ${code} открыта! Отправь ссылку друзьям`, true);
      },
      onClientJoin: (peerId, hello) => {
        const pid = 'cli_' + peerId.slice(-6);
        const p = P.createPlayer(world, {
          id: pid,
          name: (hello.name || 'Друг').slice(0, 14),
          colorIdx: typeof hello.colorIdx === 'number' ? hello.colorIdx : Math.floor(Math.random() * C.COLORS.length),
          isBot: false
        });
        addKillFeed(`🛰️ ${p.name} вошёл на арену!`, '');
        return {
          playerId: pid,
          mode: world.mode,
          asteroids: world.asteroids
        };
      },
      onClientInput: (playerId, inp) => {
        const p = P.findPlayer(world, playerId);
        if (p && inp) p.input = inp;
      },
      onClientLeave: (playerId) => {
        const idx = world.players.findIndex(p => p.id === playerId);
        if (idx >= 0) {
          addKillFeed(`👋 ${world.players[idx].name} покинул арену`, '');
          world.players.splice(idx, 1);
        }
      },
      onPlayersChanged: (count) => {
        humanCount = count;
        if (dom.roomPlayersCount) dom.roomPlayersCount.textContent = `Игроков: ${count}`;
      },
      onError: (msg) => {
        if (isMenu) {
          onStatus && onStatus(msg, true);
        } else {
          showBanner(msg, false);
        }
      }
    });
  }

  function joinRemoteRoom(code, opts, onStatus) {
    onStatus && onStatus(`Подключаемся к комнате ${code}...`, false);
    Net.joinRoom(code, { name: opts.name, colorIdx: opts.colorIdx }, {
      onWelcome: (welcome, cleanCode) => {
        world = P.createWorld(welcome.mode || 'duos');
        world.asteroids = welcome.asteroids || world.asteroids;
        world.players = [];
        localPlayerId = welcome.playerId;
        onStatus && onStatus('', false);
        enterGameUI();
        showRoomBanner('ИГРОК', cleanCode, 2);
        showBanner(`✅ Подключено к комнате ${cleanCode}!`, true);
      },
      onSnapshot: (snap) => {
        applySnapshot(snap);
      },
      onRemoteEvents: (list) => {
        handleWorldEvents(list);
      },
      onDisconnected: (msg) => {
        returnToMenu();
        onStatus && onStatus(msg, true);
      },
      onError: (msg) => {
        onStatus && onStatus(msg, true);
      }
    });
  }

  function applySnapshot(snap) {
    if (!world || !snap) return;
    world.time = snap.t;
    world.arenaRadius = snap.r;
    world.roundOver = !!snap.ro;
    world.winnerText = snap.wt || '';
    if (snap.hm && dom.roomPlayersCount) {
      dom.roomPlayersCount.textContent = `Игроков: ${snap.hm}`;
    }

    // Update spikes & orbs
    if (snap.s && snap.s.length === world.spikes.length) {
      for (let i = 0; i < snap.s.length; i++) {
        world.spikes[i].x = snap.s[i][0];
        world.spikes[i].y = snap.s[i][1];
        world.spikes[i].spin = snap.s[i][2];
      }
    }
    if (snap.o && snap.o.length === world.orbs.length) {
      for (let i = 0; i < snap.o.length; i++) {
        world.orbs[i].x = snap.o[i][0];
        world.orbs[i].y = snap.o[i][1];
      }
    }

    // Reconcile players smoothly
    const seen = new Set();
    for (const sp of snap.p) {
      seen.add(sp.id);
      let p = P.findPlayer(world, sp.id);
      if (!p) {
        p = {
          id: sp.id,
          name: sp.n,
          colorIdx: sp.c,
          teamId: sp.tm,
          isBot: !!sp.b,
          x: sp.x,
          y: sp.y,
          vx: sp.vx,
          vy: sp.vy,
          angle: sp.a,
          r: C.PLAYER_RADIUS,
          alive: !!sp.al,
          respawnTimer: sp.rt,
          shieldTimer: sp.sh,
          boostCd: sp.bc,
          outTimer: sp.ot,
          score: sp.sc,
          kills: sp.k,
          streak: sp.st,
          slingshotFlash: sp.sf,
          deathReason: sp.dr,
          tether: null,
          trail: []
        };
        world.players.push(p);
      } else {
        p.name = sp.n;
        p.colorIdx = sp.c;
        p.teamId = sp.tm;
        // Smooth snap if close, teleport if respawned
        const jump = P.hypot(sp.x - p.x, sp.y - p.y);
        if (jump > 260 || (!p.alive && sp.al)) {
          p.x = sp.x;
          p.y = sp.y;
          p.trail = [];
        } else {
          p.x += (sp.x - p.x) * 0.55;
          p.y += (sp.y - p.y) * 0.55;
        }
        p.vx = sp.vx;
        p.vy = sp.vy;
        p.angle = sp.a;
        p.alive = !!sp.al;
        p.respawnTimer = sp.rt;
        p.shieldTimer = sp.sh;
        p.boostCd = sp.bc;
        p.outTimer = sp.ot;
        p.score = sp.sc;
        p.kills = sp.k;
        p.streak = sp.st;
        p.slingshotFlash = sp.sf;
        p.deathReason = sp.dr;
      }

      p.tether = sp.th ? {
        state: sp.th.s,
        tipX: sp.th.tx,
        tipY: sp.th.ty,
        targetType: sp.th.tt,
        targetId: sp.th.ti,
        tension: sp.th.tn,
        chainsawCharge: sp.th.cc,
        isChainsaw: !!sp.th.cs
      } : null;
    }

    // Remove departed players
    world.players = world.players.filter(p => seen.has(p.id));
  }

  function restartRound() {
    if (Net.getRole() === 'client') return;
    world.roundOver = false;
    world.winnerText = '';
    world.time = 0;
    world.arenaRadius = C.ARENA_RADIUS;
    for (const p of world.players) {
      P.respawnPlayer(world, p);
    }
    showBanner('🔄 НОВЫЙ РАУНД!', true);
  }

  function enterGameUI() {
    isMenu = false;
    dom.menuOverlay.classList.remove('visible');
    dom.hud.classList.remove('hidden');
    dom.killFeed.innerHTML = '';
    dom.bannerStack.innerHTML = '';
    dom.deathBanner.classList.add('hidden');
  }

  function returnToMenu() {
    Net.disconnect();
    hideRoomBanner();
    dom.hud.classList.add('hidden');
    dom.menuOverlay.classList.add('visible');
    startAttractWorld();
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
      fire: mouse.left,
      reel: mouse.right || !!keys.KeyE,
      boost: !!keys.Space || !!keys.ShiftLeft || !!keys.ShiftRight
    };
  }

  function handleWorldEvents(events) {
    if (!events || events.length === 0) return;
    const me = localPlayerId;

    for (const ev of events) {
      if (ev.type === 'harpoon_fire' && ev.playerId === me) {
        A.playHarpoonFire();
      } else if (ev.type === 'latch') {
        if (ev.playerId === me) A.playLatch(ev.targetType === 'player');
        R.spawnParticles(ev.x, ev.y, ev.targetType === 'player' ? '#fde047' : '#67e8f9', 8, 60, 210, 2, 4, 0.3);
      } else if (ev.type === 'release' && ev.playerId === me) {
        A.playRelease(ev.fast);
      } else if (ev.type === 'slingshot') {
        R.spawnParticles(ev.x, ev.y, '#fde047', 14, 90, 260, 2.5, 5, 0.4);
        if (ev.playerId === me) {
          R.addFloatText(ev.x, ev.y - 28, '🌀 ПРАЩА!', '#67e8f9', 18);
          R.addShake(4);
        }
      } else if (ev.type === 'boost') {
        if (ev.playerId === me) A.playBoost();
        R.spawnParticles(ev.x, ev.y, '#38bdf8', 12, 80, 280, 2.5, 5.5, 0.35);
      } else if (ev.type === 'orb') {
        if (ev.playerId === me) {
          A.playOrb();
          R.addFloatText(ev.x, ev.y - 16, `+${C.ORB_SCORE}`, '#6ee7b7', 15);
        }
        R.spawnParticles(ev.x, ev.y, '#34d399', 10, 50, 170, 2, 4.5, 0.35);
      } else if (ev.type === 'bump') {
        if (ev.intensity > 0.25 && !isMenu) A.playBump(ev.intensity);
        R.spawnParticles(ev.x, ev.y, '#e2e8f0', 6, 40, 150, 1.5, 3.5, 0.25);
      } else if (ev.type === 'chainsaw_ignite') {
        if (ev.playerId === me || ev.partnerId === me) {
          A.playChainsawIgnite();
          showBanner('⚡ ЦЕПНАЯ ПИЛА АКТИВНА!', false);
        }
        R.spawnParticles(ev.x, ev.y, '#fde047', 16, 80, 240, 2.5, 5, 0.4);
      } else if (ev.type === 'kill') {
        const involvesMe = ev.victimId === me || ev.primaryId === me || ev.secondaryId === me;
        if (!isMenu) {
          if (involvesMe) {
            A.playKill(ev.cause);
            R.addShake(ev.cause === 'chainsaw' ? 16 : 11);
            hitstop = ev.cause === 'chainsaw' ? C.HITSTOP_CHAINSAW : C.HITSTOP_KILL;
          } else {
            R.addShake(4);
          }
        }
        R.spawnParticles(ev.x, ev.y, ev.victimColor || '#f43f5e', 28, 90, 420, 3, 7, 0.65);
        R.spawnParticles(ev.x, ev.y, '#fde047', 16, 120, 360, 2, 5, 0.45);

        if (ev.cause === 'chainsaw') {
          R.addFloatText(ev.x, ev.y - 26, '⚡ РАСПИЛЕН!', '#fde047', 22);
          if (ev.primaryId === me || ev.secondaryId === me) {
            showBanner('⚡ ЦЕПНАЯ ПИЛА +250!', false);
          }
        } else if (ev.primaryId === me) {
          R.addFloatText(ev.x, ev.y - 24, `+${C.KILL_SCORE}`, '#67e8f9', 20);
          if (ev.cause === 'spike') showBanner('💥 ШВЫРНУЛ В ШИПЫ!', true);
          if (ev.cause === 'void') showBanner('🌌 ВЫКИНУЛ ЗА КРАЙ!', true);
        }

        if (!isMenu && ev.text) {
          addKillFeed(ev.text, ev.cause);
        }
      } else if (ev.type === 'round_over' && !isMenu) {
        showBanner(ev.text, false);
      }
    }
  }

  function addKillFeed(text, cause) {
    const el = document.createElement('div');
    el.className = 'kf-item ' + (cause || '');
    el.textContent = text;
    dom.killFeed.prepend(el);
    while (dom.killFeed.children.length > 5) {
      dom.killFeed.lastChild.remove();
    }
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 5200);
  }

  function showBanner(text, cyan) {
    const el = document.createElement('div');
    el.className = 'combo-banner' + (cyan ? ' cyan' : '');
    el.textContent = text;
    dom.bannerStack.appendChild(el);
    while (dom.bannerStack.children.length > 2) {
      dom.bannerStack.firstChild.remove();
    }
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 2400);
  }

  function updateHUD(localPlayer) {
    if (isMenu || !world) return;

    if (localPlayer) {
      dom.hudKills.textContent = localPlayer.kills;
      dom.hudStreak.textContent = localPlayer.streak;
      dom.hudScore.textContent = localPlayer.score;

      // Boost bar
      const boostPct = Math.max(0, Math.min(100, (1 - localPlayer.boostCd / C.BOOST_COOLDOWN) * 100));
      dom.boostFill.style.width = boostPct + '%';

      // Tether status chip
      const t = localPlayer.tether;
      // Check if an ally is tethered to us with active chainsaw!
      let partnerChainsaw = false;
      for (const other of world.players) {
        if (other.alive && other.tether && other.tether.isChainsaw && other.tether.targetId === localPlayer.id) {
          partnerChainsaw = true;
          break;
        }
      }

      if ((t && t.isChainsaw) || partnerChainsaw) {
        dom.tetherChip.textContent = '⚡ ЦЕПНАЯ ПИЛА АКТИВНА — РЕЖЬ ВРАГОВ!';
        dom.tetherChip.className = 'tether-chip chainsaw';
      } else if (t && t.state === 'latched') {
        if (t.targetType === 'asteroid') {
          dom.tetherChip.textContent = '🌀 ОРБИТА • Отпусти ЛКМ для пращи • ПКМ подтянуть';
        } else {
          dom.tetherChip.textContent = '🪝 ЗАЦЕПЛЕН ИГРОК • Рывок [ПРОБЕЛ] чтобы швырнуть!';
        }
        dom.tetherChip.className = 'tether-chip latched';
      } else {
        dom.tetherChip.textContent = 'ГАРПУН ГОТОВ • Зажми ЛКМ';
        dom.tetherChip.className = 'tether-chip';
      }

      // Death / Round Over overlay
      if (world.roundOver) {
        dom.deathBanner.classList.remove('hidden');
        dom.deathBanner.classList.add('victory');
        dom.deathTitle.textContent = 'РАУНД ЗАВЕРШЁН';
        dom.deathReason.textContent = world.winnerText;
        dom.respawnTimer.textContent = Net.getRole() === 'client' ? 'Ожидаем хоста...' : '';
        dom.btnRestartRound.classList.toggle('hidden', Net.getRole() === 'client');
      } else if (!localPlayer.alive) {
        dom.deathBanner.classList.remove('hidden', 'victory');
        dom.deathTitle.textContent = 'ВЫ УНИЧТОЖЕНЫ';
        dom.deathReason.textContent = localPlayer.deathReason || 'Погиб в космосе';
        dom.respawnTimer.textContent = world.mode === 'royale'
          ? 'Режим Выживания — наблюдаем за раундом...'
          : `Возрождение через ${Math.max(0, localPlayer.respawnTimer).toFixed(1)}с...`;
        dom.btnRestartRound.classList.add('hidden');
      } else {
        dom.deathBanner.classList.add('hidden');
      }
    }

    // Royale zone badge
    if (world.mode === 'royale') {
      dom.modeBadge.classList.remove('hidden');
      const pct = Math.round((world.arenaRadius / C.ARENA_RADIUS) * 100);
      const aliveCount = world.players.filter(p => p.alive).length;
      dom.modeBadge.textContent = `💀 ВЫЖИВАНИЕ • Живых: ${aliveCount} • Зона: ${pct}%`;
    } else {
      dom.modeBadge.classList.add('hidden');
    }

    // Leaderboard
    const sorted = [...world.players].sort((a, b) => b.score - a.score || b.kills - a.kills).slice(0, 6);
    dom.leaderboardList.innerHTML = sorted.map((p, idx) => {
      const col = C.COLORS[p.colorIdx].hex;
      const isMe = p.id === localPlayerId;
      const crown = idx === 0 && p.score > 0 ? '👑 ' : `${idx + 1}. `;
      return `<div class="lb-row ${isMe ? 'me' : ''}">
        <span class="lb-name"><span class="lb-dot" style="background:${col}"></span>${crown}${escapeHtml(p.name)}</span>
        <span class="lb-score">${p.score}</span>
      </div>`;
    }).join('');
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
    } else if (world) {
      const role = Net.getRole();
      const localPlayer = localPlayerId ? P.findPlayer(world, localPlayerId) : null;

      if (role === 'client') {
        // Client sends input to host and extrapolates motion lightly between snapshots
        if (!isMenu) {
          const inp = readLocalInput();
          Net.clientTick(rawDt, inp);
        }
        for (const p of world.players) {
          if (!p.alive) continue;
          p.x += p.vx * rawDt * 0.45;
          p.y += p.vy * rawDt * 0.45;
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 14) p.trail.shift();
        }
        for (const a of world.asteroids) a.rot += a.rotSpeed * rawDt;
      } else {
        // Authoritative simulation (Offline Solo, Menu Attract, or P2P Host)
        if (!isMenu && localPlayer) {
          localPlayer.input = readLocalInput();
        }
        AI.updateBots(world, rawDt);
        P.step(world, rawDt);
        handleWorldEvents(world.events);

        if (role === 'host') {
          Net.hostTick(world, rawDt, world.events);
        }
      }

      R.updateCamera(world, localPlayer, rawDt, isMenu);
      R.updateEffects(rawDt);

      uiAccum += rawDt;
      if (uiAccum >= 0.08) {
        uiAccum = 0;
        updateHUD(localPlayer);
      }
    }

    if (world) {
      const lp = localPlayerId ? P.findPlayer(world, localPlayerId) : null;
      R.draw(ctx, canvas, world, lp, isMenu);
    }

    requestAnimationFrame(loop);
  }

  return {
    init,
    startSolo,
    startHostRoom,
    joinRemoteRoom,
    restartRound,
    returnToMenu,
    toggleMute
  };
})();
