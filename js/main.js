(() => {
  const C = RB.Config;
  const G = RB.Game;
  const A = RB.Audio;

  const dom = {
    canvas: document.getElementById('gameCanvas'),
    menuOverlay: document.getElementById('menuOverlay'),
    weaponPicker: document.getElementById('weaponPicker'),
    weaponDetailBox: document.getElementById('weaponDetailBox'),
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
    instValue: document.getElementById('instValue'),
    instFill: document.getElementById('instFill'),

    slotLmb: document.getElementById('slotLmb'),
    iconLmb: document.getElementById('iconLmb'),
    nameLmb: document.getElementById('nameLmb'),
    cdLmb: document.getElementById('cdLmb'),
    slotRmb: document.getElementById('slotRmb'),
    iconRmb: document.getElementById('iconRmb'),
    nameRmb: document.getElementById('nameRmb'),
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
  let selectedWeapon = localStorage.getItem('rb_weapon') || 'sword';
  if (!C.WEAPONS[selectedWeapon]) selectedWeapon = 'sword';

  const savedNick = localStorage.getItem('rb_nick');
  dom.nickInput.value = savedNick || ('Воин-' + Math.floor(10 + Math.random() * 89));
  const savedColor = parseInt(localStorage.getItem('rb_color'), 10);
  if (!isNaN(savedColor) && savedColor >= 0 && savedColor < C.COLORS.length) {
    selectedColor = savedColor;
  }

  function renderWeaponDetail(wid) {
    const w = C.WEAPONS[wid] || C.WEAPONS.sword;
    dom.weaponDetailBox.innerHTML = `
      <div class="wd-head">
        <span class="wd-ico">${w.icon}</span>
        <div>
          <div class="wd-title">${w.name}</div>
          <div class="wd-role">${w.role}</div>
        </div>
      </div>
      <div class="wd-desc">${w.desc}</div>
      <div class="wd-spec">${w.specDesc}</div>
      <div class="wd-stats">
        <div class="wd-stat"><span>СКОРОСТЬ</span><div class="wd-bar"><span style="width:${w.stats.speed}%"></span></div></div>
        <div class="wd-stat"><span>ДАЛЬНОСТЬ</span><div class="wd-bar"><span style="width:${w.stats.reach}%"></span></div></div>
        <div class="wd-stat"><span>СИЛА УДАРА</span><div class="wd-bar"><span style="width:${w.stats.power}%"></span></div></div>
      </div>
    `;
  }

  // Build 4-weapon picker
  C.WEAPON_ORDER.forEach((wid) => {
    const w = C.WEAPONS[wid];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'weapon-btn' + (wid === selectedWeapon ? ' active' : '');
    btn.innerHTML = `<span class="w-ico">${w.icon}</span><span class="w-name">${w.name}</span><span class="w-tag">${w.tag}</span>`;
    btn.addEventListener('click', () => {
      selectedWeapon = wid;
      localStorage.setItem('rb_weapon', wid);
      dom.weaponPicker.querySelectorAll('.weapon-btn').forEach((el, idx) => {
        el.classList.toggle('active', C.WEAPON_ORDER[idx] === wid);
      });
      renderWeaponDetail(wid);
    });
    dom.weaponPicker.appendChild(btn);
  });
  renderWeaponDetail(selectedWeapon);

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
    const nick = (dom.nickInput.value || '').trim().slice(0, 14) || 'Боец';
    localStorage.setItem('rb_nick', nick);
    return {
      name: nick,
      weaponId: selectedWeapon,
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
    setStatus(`Приглашение в комнату ${dom.roomCodeInput.value} — выбери оружие, ник и нажми «Войти»!`, false);
  }

  G.init(dom.canvas, dom);
})();
