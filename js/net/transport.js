/* ==========================================================================
   KonkArena — Network Transport Abstraction (Ready for 3-5 Friends Online!)
   Separates player input commands from world simulation so adding a
   WebSocket/WebRTC relay server requires zero gameplay rewrite.
   ========================================================================== */
window.KA = window.KA || {};

KA.Transport = (() => {
  class LocalTransport {
    constructor() {
      this.mode = 'local';
      this.roomCode = null;
      this.seq = 0;
    }

    createRoomCode() {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = 'KA-';
      for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
      this.roomCode = code;
      return code;
    }

    collectInputs(dt, arena, gladiators, difficultyKey) {
      this.seq++;
      const cmds = new Map();
      for (let i = 0; i < gladiators.length; i++) {
        const g = gladiators[i];
        if (g.isHuman) {
          cmds.set(g.id, KA.Input.consumeCommand(g.id, this.seq));
        } else {
          cmds.set(g.id, KA.BotAI.computeCommand(g, dt, arena, gladiators, difficultyKey, this.seq));
        }
      }
      return cmds;
    }

    broadcastSnapshot(gladiators) {
      // Hook: In WebSocketTransport, host sends snapshots to remote clients here
      return gladiators.map(g => g.getSnapshot());
    }
  }

  class WebSocketTransport extends LocalTransport {
    constructor(url) {
      super();
      this.mode = 'online';
      this.url = url;
      this.ws = null;
      this.remoteInputs = new Map();
    }

    connect(onStatus) {
      try {
        this.ws = new WebSocket(this.url);
        this.ws.onopen = () => onStatus && onStatus('connected');
        this.ws.onerror = () => onStatus && onStatus('error');
        this.ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'input' && msg.cmd) {
              this.remoteInputs.set(msg.cmd.playerId, msg.cmd);
            }
          } catch (_) {}
        };
      } catch (_) {
        onStatus && onStatus('error');
      }
    }

    sendLocalInput(cmd) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'input', cmd }));
      }
    }
  }

  return {
    active: new LocalTransport(),
    LocalTransport,
    WebSocketTransport
  };
})();
