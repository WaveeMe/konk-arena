(() => {
  const C = RB.Config;
  const G = RB.Game;
  const A = RB.Audio;

  const dom = {
    canvas: document.getElementById('gameCanvas'),
    menuOverlay: document.getElementById('menuOverlay'),
    topPicker: document.getElementById('topPicker'),
    topDetailBox: document.getElementById('topDetailBox'),
    nickInput: document.getElementById('nickInput'),
    winsSelect: document.getElementById('winsSelect'),
    botCountSelect: document.getElementById('botCountSelect'),
    colorPicker: document.getElementById('colorPicker'),
    ghostToggle: document.getElementById('ghostToggle'),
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
    hudRoundNum: document.getElementById('hudRoundNum'),
    hudTargetWins: document.getElementById('hudTargetWins'),
    btnSound: document.getElementById('btnSound'),
    btnMenu: document.getElementById('btnMenu'),
    myPassivesBar: document.getElementById('myPassivesBar'),
    phaseBadge: document.getElementById('phaseBadge'),
    bannerStack: document.getElementById('bannerStack'),
    scoreboardList: document.getElementById('scoreboardList'),
    killFeed: document.getElementById('killFeed'),
    centerAnnounce: document.getElementById('centerAnnounce'),
    ghostBanner: document.getElementById('ghostBanner'),
    speedValue: document.getElementById('speedValue'),
    speedFill: document.getElementById('speedFill'),
    instValue: document.getElementById('instValue'),
    instFill: document.getElementById('instFill'),

    slotLmb: document.getElementById('slotLmb'),
    cdLmb: document.getElementById('cdLmb'),
    slotRmb: document.getElementById('slotRmb'),
    cdRmb: document.getElementById('cdRmb'),
    slotSpace: document.getElementById('slotSpace'),
    nameSpace: document.getElementById('nameSpace'),
    cdSpace: document.getElementById('cdSpace'),
    slotE: document.getElementById('slotE'),
    iconE: document.getElementById('iconE'),
    nameE: document.getElementById('nameE'),
    cdE: document.getElementById('cdE'),

    draftOverlay: document.getElementById('draftOverlay'),
    draftComebackBadge: document.getElementById('draftComebackBadge'),
    draftTimerFill: document.getElementById('draftTimerFill'),
    draftTimerText: document.getElementById('draftTimerText'),
    draftCards: document.getElementById('draftCards'),
    draftWaitMsg: document.getElementById('draftWaitMsg'),

    victoryOverlay: document.getElementById('victoryOverlay'),
    victoryTitle: document.getElementById('victoryTitle'),
    victorySub: document.getElementById('victorySub'),
    victoryStandings: document.getElementById('victoryStandings'),
    btnRematch: document.getElementById('btnRematch'),
    btnVictoryMenu: document.getElementById('btnVictoryMenu')
  };

  let selectedColor = 0;
  let selectedTop = localStorage.getItem('rb_top') || 'balance';
  if (!C.TOPS[selectedTop]) selectedTop = 'balance';

  const savedNick = localStorage.getItem('rb_nick');
  dom.nickInput.value = savedNick || ('Волчок-' + Math.floor(10 + Math.random() * 89));
  const savedColor = parseInt(localStorage.getItem('rb_color'), 10);
  if (!isNaN(savedColor) && savedColor >= 0 && savedColor < C.COLORS.length) {
    selectedColor = savedColor;
  }

  function renderTopDetail(tid) {
    const t = C.TOPS[tid] || C.TOPS.balance;
    dom.topDetailBox.innerHTML = `
      <div class="wd-head">
        <span class="wd-ico">${t.icon}</span>
        <div>
          <div class="wd-title">${t.name}</div>
          <div class="wd-role">${t.role}</div>
        </div>
      </div>
      <div class="wd-desc">${t.desc}</div>
      <div class="wd-stats">
        <div class="wd-stat"><span>СКОРОСТЬ</span><div class="wd-bar"><span style="width:${t.stats.speed}%"></span></div></div>
        <div class="wd-stat"><span>УПРАВЛЯЕМОСТЬ</span><div class="wd-bar"><span style="width:${t.stats.control}%"></span></div></div>
        <div class="wd-stat"><span>МАССА / УДАР</span><div class="wd-bar"><span style="width:${t.stats.mass}%"></span></div></div>
      </div>
    `;
  }

  C.TOP_ORDER.forEach((tid) => {
    const t = C.TOPS[tid];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'weapon-btn' + (tid === selectedTop ? ' active' : '');
    btn.innerHTML = `<span class="w-ico">${t.icon}</span><span class="w-name">${t.name}</span><span class="w-tag">${t.tag}</span>`;
    btn.addEventListener('click', () => {
      selectedTop = tid;
      localStorage.setItem('rb_top', tid);
      dom.topPicker.querySelectorAll('.weapon-btn').forEach((el, idx) => {
        el.classList.toggle('active', C.TOP_ORDER[idx] === tid);
      });
      renderTopDetail(tid);
    });
    dom.topPicker.appendChild(btn);
  });
  renderTopDetail(selectedTop);

  C.COLORS.forEach((col, idx) => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'color-swatch' + (idx === selectedColor ? ' active' : '');
    sw.style.background = col.hex;
    sw.style.color = col.hex;
    sw.title = col.name;
    sw.addEventListener('click', () => {
      selectedColor = idx;
      localStorage.setItem('rb_color', String(idx));
      dom.colorPicker.querySelectorAll('.color-swatch').forEach((el, i) => el.classList.toggle('active', i === idx));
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
    const nick = (dom.nickInput.value || '').trim().slice(0, 14) || 'Волчок';
    localStorage.setItem('rb_nick', nick);
    return {
      name: nick,
      topId: selectedTop,
      targetWins: parseInt(dom.winsSelect.value, 10) || 3,
      botCount: parseInt(dom.botCountSelect.value, 10) || 0,
      ghostsEnabled: !!dom.ghostToggle.checked,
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
    G.joinRemoteRoom(dom.roomCodeInput.value.trim(), getOpts(), setStatus);
  });

  dom.roomCodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      A.unlock();
      G.joinRemoteRoom(dom.roomCodeInput.value.trim(), getOpts(), setStatus);
    }
  });

  dom.btnCopyLink.addEventListener('click', () => {
    const code = RB.Net.getRoomCode();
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
  dom.btnRematch.addEventListener('click', () => G.rematch());
  dom.btnVictoryMenu.addEventListener('click', () => G.returnToMenu());

  const params = new URLSearchParams(window.location.search);
  const inviteRoom = params.get('room');
  if (inviteRoom) {
    dom.roomCodeInput.value = inviteRoom.toUpperCase().slice(0, 6);
    setStatus(`Приглашение в комнату ${dom.roomCodeInput.value} — выбери волчок, ник и нажми «Войти»!`, false);
  }

  G.init(dom.canvas, dom);
})();
