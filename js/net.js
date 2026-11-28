window.TIO = window.TIO || {};

TIO.Net = (() => {
  const PREFIX = 'konk-tether-';

  let role = 'offline'; // 'offline' | 'host' | 'client'
  let peer = null;
  let roomCode = null;
  let hostConn = null;
  let clients = new Map(); // peerId -> { conn, playerId }
  let callbacks = {};
  let snapAccum = 0;
  let inputAccum = 0;

  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function disconnect() {
    for (const entry of clients.values()) {
      try { entry.conn.close(); } catch (_) {}
    }
    clients.clear();
    if (hostConn) {
      try { hostConn.close(); } catch (_) {}
      hostConn = null;
    }
    if (peer) {
      try { peer.destroy(); } catch (_) {}
      peer = null;
    }
    role = 'offline';
    roomCode = null;
  }

  function createRoom(cbs) {
    disconnect();
    callbacks = cbs || {};
    if (typeof Peer === 'undefined') {
      callbacks.onError && callbacks.onError('PeerJS не загрузился. Проверьте интернет-соединение.');
      return;
    }

    roomCode = genCode();
    role = 'host';
    const fullId = PREFIX + roomCode;

    peer = new Peer(fullId, { debug: 0 });

    peer.on('open', () => {
      callbacks.onHostReady && callbacks.onHostReady(roomCode);
    });

    peer.on('connection', (conn) => {
      conn.on('open', () => {
        clients.set(conn.peer, { conn, playerId: null });
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'hello') {
          const entry = clients.get(conn.peer);
          if (!entry) return;
          const welcome = callbacks.onClientJoin && callbacks.onClientJoin(conn.peer, msg);
          if (welcome) {
            entry.playerId = welcome.playerId;
            conn.send({ type: 'welcome', ...welcome });
            callbacks.onPlayersChanged && callbacks.onPlayersChanged(1 + clients.size);
          }
        } else if (msg.type === 'input') {
          const entry = clients.get(conn.peer);
          if (entry && entry.playerId) {
            callbacks.onClientInput && callbacks.onClientInput(entry.playerId, msg.input);
          }
        }
      });

      const cleanup = () => {
        const entry = clients.get(conn.peer);
        if (entry && entry.playerId) {
          callbacks.onClientLeave && callbacks.onClientLeave(entry.playerId);
        }
        clients.delete(conn.peer);
        callbacks.onPlayersChanged && callbacks.onPlayersChanged(1 + clients.size);
      };

      conn.on('close', cleanup);
      conn.on('error', cleanup);
    });

    peer.on('error', (err) => {
      callbacks.onError && callbacks.onError('Ошибка сети: ' + (err.type || err.message || 'неизвестно'));
    });
  }

  function joinRoom(code, helloPayload, cbs) {
    disconnect();
    callbacks = cbs || {};
    if (typeof Peer === 'undefined') {
      callbacks.onError && callbacks.onError('PeerJS не загрузился. Проверьте интернет-соединение.');
      return;
    }

    roomCode = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!roomCode) {
      callbacks.onError && callbacks.onError('Введите 4-значный код комнаты.');
      return;
    }

    role = 'client';
    peer = new Peer(undefined, { debug: 0 });

    const timeout = setTimeout(() => {
      if (role === 'client' && (!hostConn || !hostConn.open)) {
        callbacks.onError && callbacks.onError('Не удалось подключиться к комнате ' + roomCode + '. Проверьте код.');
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
        if (msg.type === 'welcome') {
          callbacks.onWelcome && callbacks.onWelcome(msg, roomCode);
        } else if (msg.type === 'snap') {
          callbacks.onSnapshot && callbacks.onSnapshot(msg);
        } else if (msg.type === 'events') {
          callbacks.onRemoteEvents && callbacks.onRemoteEvents(msg.list);
        }
      });

      hostConn.on('close', () => {
        clearTimeout(timeout);
        callbacks.onDisconnected && callbacks.onDisconnected('Хост закрыл комнату.');
      });

      hostConn.on('error', (err) => {
        clearTimeout(timeout);
        callbacks.onError && callbacks.onError('Ошибка соединения: ' + (err.message || err));
      });
    });

    peer.on('error', (err) => {
      clearTimeout(timeout);
      callbacks.onError && callbacks.onError('Комната не найдена или ошибка сети (' + (err.type || 'error') + ').');
    });
  }

  function packSnapshot(world) {
    return {
      type: 'snap',
      t: Math.round(world.time * 100) / 100,
      r: Math.round(world.arenaRadius),
      ro: world.roundOver ? 1 : 0,
      wt: world.winnerText || '',
      hm: 1 + clients.size,
      s: world.spikes.map(s => [Math.round(s.x), Math.round(s.y), Math.round(s.spin * 100) / 100]),
      o: world.orbs.map(o => [Math.round(o.x), Math.round(o.y)]),
      p: world.players.map(p => ({
        id: p.id,
        n: p.name,
        c: p.colorIdx,
        tm: p.teamId,
        b: p.isBot ? 1 : 0,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        a: Math.round(p.angle * 100) / 100,
        al: p.alive ? 1 : 0,
        rt: Math.round(p.respawnTimer * 10) / 10,
        sh: Math.round(p.shieldTimer * 10) / 10,
        bc: Math.round(p.boostCd * 100) / 100,
        ot: Math.round(p.outTimer * 100) / 100,
        sc: p.score,
        k: p.kills,
        st: p.streak,
        sf: Math.round(p.slingshotFlash * 100) / 100,
        dr: p.deathReason || '',
        th: p.tether ? {
          s: p.tether.state,
          tx: Math.round(p.tether.tipX),
          ty: Math.round(p.tether.tipY),
          tt: p.tether.targetType,
          ti: p.tether.targetId,
          tn: Math.round(p.tether.tension * 100) / 100,
          cc: Math.round(p.tether.chainsawCharge * 100) / 100,
          cs: p.tether.isChainsaw ? 1 : 0
        } : null
      }))
    };
  }

  function hostTick(world, dt, events) {
    if (role !== 'host' || clients.size === 0) return;

    // Forward important gameplay events immediately
    if (events && events.length > 0) {
      const important = events.filter(e =>
        e.type === 'kill' || e.type === 'chainsaw_ignite' ||
        e.type === 'slingshot' || e.type === 'round_over' ||
        e.type === 'boost' || e.type === 'latch'
      );
      if (important.length > 0) {
        const packet = { type: 'events', list: important };
        for (const entry of clients.values()) {
          if (entry.conn.open && entry.playerId) {
            try { entry.conn.send(packet); } catch (_) {}
          }
        }
      }
    }

    snapAccum += dt;
    if (snapAccum >= 1 / 26) {
      snapAccum = 0;
      const snap = packSnapshot(world);
      for (const entry of clients.values()) {
        if (entry.conn.open && entry.playerId) {
          try { entry.conn.send(snap); } catch (_) {}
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
            fire: !!input.fire,
            reel: !!input.reel,
            boost: !!input.boost
          }
        });
      } catch (_) {}
    }
  }

  return {
    createRoom,
    joinRoom,
    disconnect,
    hostTick,
    clientTick,
    getRole: () => role,
    getRoomCode: () => roomCode,
    getHumanCount: () => (role === 'host' ? 1 + clients.size : 1)
  };
})();
