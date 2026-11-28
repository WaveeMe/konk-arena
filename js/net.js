window.RB = window.RB || {};

RB.Net = (() => {
  const PREFIX = 'konk-rift-';

  let role = 'offline'; // 'offline' | 'host' | 'client'
  let peer = null;
  let roomCode = null;
  let hostConn = null;
  let clients = new Map(); // peerId -> { conn, playerId }
  let cbs = {};
  let snapAccum = 0;
  let inputAccum = 0;

  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function disconnect() {
    for (const e of clients.values()) { try { e.conn.close(); } catch (_) {} }
    clients.clear();
    if (hostConn) { try { hostConn.close(); } catch (_) {} hostConn = null; }
    if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }
    role = 'offline';
    roomCode = null;
  }

  function createRoom(callbacks) {
    disconnect();
    cbs = callbacks || {};
    if (typeof Peer === 'undefined') {
      cbs.onError && cbs.onError('PeerJS не загрузился. Проверьте интернет.');
      return;
    }

    roomCode = genCode();
    role = 'host';
    peer = new Peer(PREFIX + roomCode, { debug: 0 });

    peer.on('open', () => cbs.onHostReady && cbs.onHostReady(roomCode));

    peer.on('connection', (conn) => {
      conn.on('open', () => clients.set(conn.peer, { conn, playerId: null }));

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        const entry = clients.get(conn.peer);
        if (!entry) return;

        if (msg.type === 'hello') {
          const welcome = cbs.onClientJoin && cbs.onClientJoin(conn.peer, msg);
          if (welcome) {
            entry.playerId = welcome.playerId;
            conn.send({ type: 'welcome', ...welcome });
            cbs.onPlayersChanged && cbs.onPlayersChanged(1 + clients.size);
          }
        } else if (msg.type === 'input' && entry.playerId) {
          cbs.onClientInput && cbs.onClientInput(entry.playerId, msg.input);
        } else if (msg.type === 'pick_card' && entry.playerId) {
          cbs.onClientPickCard && cbs.onClientPickCard(entry.playerId, msg.cardIndex);
        }
      });

      const cleanup = () => {
        const entry = clients.get(conn.peer);
        if (entry && entry.playerId) cbs.onClientLeave && cbs.onClientLeave(entry.playerId);
        clients.delete(conn.peer);
        cbs.onPlayersChanged && cbs.onPlayersChanged(1 + clients.size);
      };
      conn.on('close', cleanup);
      conn.on('error', cleanup);
    });

    peer.on('error', (err) => {
      cbs.onError && cbs.onError('Ошибка сети: ' + (err.type || err.message || 'error'));
    });
  }

  function joinRoom(code, helloPayload, callbacks) {
    disconnect();
    cbs = callbacks || {};
    if (typeof Peer === 'undefined') {
      cbs.onError && cbs.onError('PeerJS не загрузился. Проверьте интернет.');
      return;
    }

    roomCode = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!roomCode) {
      cbs.onError && cbs.onError('Введите 4-значный код комнаты.');
      return;
    }

    role = 'client';
    peer = new Peer(undefined, { debug: 0 });

    const timeout = setTimeout(() => {
      if (role === 'client' && (!hostConn || !hostConn.open)) {
        cbs.onError && cbs.onError('Не удалось подключиться к комнате ' + roomCode + '.');
      }
    }, 9000);

    peer.on('open', () => {
      hostConn = peer.connect(PREFIX + roomCode, { reliable: false });
      hostConn.on('open', () => {
        clearTimeout(timeout);
        hostConn.send({ type: 'hello', ...helloPayload });
      });

      hostConn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'welcome') cbs.onWelcome && cbs.onWelcome(msg, roomCode);
        else if (msg.type === 'snap') cbs.onSnapshot && cbs.onSnapshot(msg);
        else if (msg.type === 'events') cbs.onRemoteEvents && cbs.onRemoteEvents(msg.list);
      });

      hostConn.on('close', () => {
        clearTimeout(timeout);
        cbs.onDisconnected && cbs.onDisconnected('Хост закрыл комнату.');
      });

      hostConn.on('error', (err) => {
        clearTimeout(timeout);
        cbs.onError && cbs.onError('Ошибка соединения: ' + (err.message || err));
      });
    });

    peer.on('error', (err) => {
      clearTimeout(timeout);
      cbs.onError && cbs.onError('Комната не найдена (' + (err.type || 'error') + ').');
    });
  }

  function sendPickCard(cardIndex) {
    if (role === 'client' && hostConn && hostConn.open) {
      try { hostConn.send({ type: 'pick_card', cardIndex }); } catch (_) {}
    }
  }

  function packSnapshot(m) {
    return {
      type: 'snap',
      t: Math.round(m.time * 100) / 100,
      rt: Math.round(m.roundTime * 10) / 10,
      rd: m.round,
      tw: m.targetWins,
      ph: m.phase,
      pt: Math.round(m.phaseTimer * 10) / 10,
      lw: m.lastRoundWinnerName,
      mw: m.matchWinnerName,
      hm: 1 + clients.size,
      ar: {
        x: Math.round(m.arena.x),
        y: Math.round(m.arena.y),
        r: Math.round(m.arena.radius),
        cx: Math.round(m.arena.collapseX),
        cy: Math.round(m.arena.collapseY),
        cl: m.arena.collapsing ? 1 : 0,
        ot: Math.round(m.arena.obelisk.timer * 10) / 10,
        pl: m.arena.pillars.map(p => [Math.round(p.x), Math.round(p.y), p.r, p.hp, p.alive ? 1 : 0]),
        jp: m.arena.jumpPads.map(j => Math.round(j.flash * 100) / 100),
        rn: m.arena.runes.map(r => [r.kind, Math.round(r.x), Math.round(r.y)])
      },
      pr: m.projectiles.map(p => [p.kind, Math.round(p.x), Math.round(p.y), Math.round(p.vx), Math.round(p.vy), Math.round(p.r), p.color, p.reflected ? 1 : 0]),
      gb: m.gravBombs.map(g => [Math.round(g.x), Math.round(g.y), Math.round(g.timer * 100) / 100, g.pullRadius]),
      mn: m.mines.map(n => [Math.round(n.x), Math.round(n.y), n.color, n.armTimer <= 0 ? 1 : 0]),
      ef: m.effects,
      p: m.players.map(p => ({
        id: p.id, n: p.name, c: p.colorIdx, wid: p.weaponId, b: p.isBot ? 1 : 0,
        w: p.wins, k: p.totalKills,
        x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx), vy: Math.round(p.vy), a: Math.round(p.angle * 100) / 100,
        al: p.alive ? 1 : 0, gh: p.isGhost ? 1 : 0,
        in: Math.round(p.instability), lv: Math.round(p.lavaTimer * 100) / 100,
        mr: Math.round(p.mirrorTimer * 100) / 100, od: Math.round(p.overdriveTimer * 10) / 10,
        lc: Math.round(p.lmbCd * 100) / 100, rc: Math.round(p.rmbCd * 100) / 100, ec: Math.round(p.eCd * 100) / 100,
        dc: p.dashCharges, dr: Math.round(p.dashRecharge * 100) / 100, gc: Math.round(p.ghostGustCd * 10) / 10,
        es: p.eSkill, ps: p.passives,
        atk: p.attack ? {
          ph: p.attack.phase,
          sh: p.attack.shape,
          da: Math.round(p.attack.dirAngle * 100) / 100,
          sd: p.attack.swingDir,
          tm: Math.round(p.attack.timer * 100) / 100,
          wd: Math.round(p.attack.windupDur * 100) / 100,
          ad: Math.round(p.attack.activeDur * 100) / 100,
          rc: Math.round(p.attack.reach),
          ar: Math.round((p.attack.arc || 0) * 100) / 100,
          sr: Math.round(p.attack.slamRadius || 0)
        } : null,
        dp: p.draftPicked ? 1 : 0, cb: p.hasComeback ? 1 : 0,
        ch: m.phase === 'draft' ? p.draftChoices.map(c => c.id) : []
      }))
    };
  }

  function hostTick(match, dt, events) {
    if (role !== 'host' || clients.size === 0) return;

    if (events && events.length > 0) {
      const packet = { type: 'events', list: events };
      for (const e of clients.values()) {
        if (e.conn.open && e.playerId) {
          try { e.conn.send(packet); } catch (_) {}
        }
      }
    }

    snapAccum += dt;
    if (snapAccum >= 1 / 25) {
      snapAccum = 0;
      const snap = packSnapshot(match);
      for (const e of clients.values()) {
        if (e.conn.open && e.playerId) {
          try { e.conn.send(snap); } catch (_) {}
        }
      }
    }
  }

  function clientTick(dt, input) {
    if (role !== 'client' || !hostConn || !hostConn.open) return;
    inputAccum += dt;
    if (inputAccum >= 1 / 30) {
      inputAccum = 0;
      try {
        hostConn.send({
          type: 'input',
          input: {
            moveX: input.moveX,
            moveY: input.moveY,
            aimX: Math.round(input.aimX),
            aimY: Math.round(input.aimY),
            lmb: !!input.lmb,
            rmb: !!input.rmb,
            dash: !!input.dash,
            skillE: !!input.skillE
          }
        });
      } catch (_) {}
    }
  }

  return {
    createRoom,
    joinRoom,
    disconnect,
    sendPickCard,
    hostTick,
    clientTick,
    getRole: () => role,
    getRoomCode: () => roomCode
  };
})();
