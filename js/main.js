(() => {
  const C = TIO.Config;
  const G = TIO.Game;
  const A = TIO.Audio;

  const dom = {
    canvas: document.getElementById('gameCanvas'),
    menuOverlay: document.getElementById('menuOverlay'),
    nickInput: document.getElementById('nickInput'),
    modeSelect: document.getElementById('modeSelect'),
    botCountSelect: document.getElementById('botCountSelect'),
    colorPicker: document.getElementById('colorPicker'),
    btnPlaySolo: document.getElementById('btnPlaySolo'),
    btnCreateRoom: document.getElementById('btnCreateRoom'),
    roomCodeInput: document.getElementById('roomCodeInput'),
    btnJoinRoom: document.getElementById('btnJoinRoom'),
    netStatus: document.getElementById('netStatus'),

    roomBanner: document.getElementById('roomBanner'),
    roomBannerRole: document.getElementById('roomBannerRole'),
    roomBannerCode: document.getElementById('roomBannerCode'),
    btnCopyLink: document.getElementById('btnCopyLink'),
    roomPlayersCount: document.getElementById('roomPlayersCount'),

    hud: document.getElementById('hud'),
    hudKills: document.getElementById('hudKills'),
    hudStreak: document.getElementById('hudStreak'),
    hudScore: document.getElementById('hudScore'),
    btnSound: document.getElementById('btnSound'),
    btnMenu: document.getElementById('btnMenu'),
    modeBadge: document.getElementById('modeBadge'),
    bannerStack: document.getElementById('bannerStack'),
    leaderboardList: document.getElementById('leaderboardList'),
    killFeed: document.getElementById('killFeed'),
    tetherChip: document.getElementById('tetherChip'),
    boostFill: document.getElementById('boostFill'),

    deathBanner: document.getElementById('deathBanner'),
    deathTitle: document.getElementById('deathTitle'),
    deathReason: document.getElementById('deathReason'),
    respawnTimer: document.getElementById('respawnTimer'),
    btnRestartRound: document.getElementById('btnRestartRound')
  };

  let selectedColor = 0;

  // Restore saved nickname & color
  const savedNick = localStorage.getItem('tio_nick');
  dom.nickInput.value = savedNick || ('Пилот-' + Math.floor(10 + Math.random() * 89));
  const savedColor = parseInt(localStorage.getItem('tio_color'), 10);
  if (!isNaN(savedColor) && savedColor >= 0 && savedColor < C.COLORS.length) {
    selectedColor = savedColor;
  }

  // Build color picker
  C.COLORS.forEach((col, idx) => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'color-swatch' + (idx === selectedColor ? ' active' : '');
    sw.style.background = col.hex;
    sw.style.color = col.hex;
    sw.title = col.name;
    sw.addEventListener('click', () => {
      selectedColor = idx;
      localStorage.setItem('tio_color', String(idx));
      dom.colorPicker.querySelectorAll('.color-swatch').forEach((el, i) => {
        el.classList.toggle('active', i === idx);
      });
    });
    dom.colorPicker.appendChild(sw);
  });

  function setStatus(msg, isError) {
    if (!msg) {
      dom.netStatus.classList.add('hidden');
      dom.netStatus.textContent = '';
      return;
    }
    dom.netStatus.classList.remove('hidden');
    dom.netStatus.classList.toggle('error', !!isError);
    dom.netStatus.textContent = msg;
  }

  function getOpts() {
    const nick = (dom.nickInput.value || '').trim().slice(0, 14) || 'Пилот';
    localStorage.setItem('tio_nick', nick);
    return {
      name: nick,
      mode: dom.modeSelect.value,
      botCount: parseInt(dom.botCountSelect.value, 10) || 0,
      colorIdx: selectedColor
    };
  }

  dom.btnPlaySolo.addEventListener('click', () => {
    A.unlock();
    setStatus('', false);
    G.startSolo(getOpts());
  });

  dom.btnCreateRoom.addEventListener('click', () => {
    A.unlock();
    G.startHostRoom(getOpts(), setStatus);
  });

  dom.btnJoinRoom.addEventListener('click', () => {
    A.unlock();
    const code = dom.roomCodeInput.value.trim();
    G.joinRemoteRoom(code, getOpts(), setStatus);
  });

  dom.roomCodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      A.unlock();
      G.joinRemoteRoom(dom.roomCodeInput.value.trim(), getOpts(), setStatus);
    }
  });

  dom.btnCopyLink.addEventListener('click', () => {
    const code = TIO.Net.getRoomCode();
    if (!code) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
    navigator.clipboard?.writeText(url).then(() => {
      dom.btnCopyLink.textContent = '✅ Скопировано!';
      setTimeout(() => { dom.btnCopyLink.textContent = '📋 Скопировать ссылку'; }, 1800);
    }).catch(() => {
      window.prompt('Скопируй ссылку для друзей:', url);
    });
  });

  dom.btnSound.addEventListener('click', () => G.toggleMute());
  dom.btnMenu.addEventListener('click', () => G.returnToMenu());
  dom.btnRestartRound.addEventListener('click', () => G.restartRound());

  // Check ?room=XXXX invite link
  const params = new URLSearchParams(window.location.search);
  const inviteRoom = params.get('room');
  if (inviteRoom) {
    dom.roomCodeInput.value = inviteRoom.toUpperCase().slice(0, 6);
    setStatus(`Приглашение в комнату ${dom.roomCodeInput.value} — выбери ник/цвет и нажми «Войти»!`, false);
  }

  // Boot game engine
  G.init(dom.canvas, dom);
})();
