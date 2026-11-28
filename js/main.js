(() => {
  const C = SD.Config;
  const G = SD.Game;
  const A = SD.Audio;

  const dom = {
    canvas: document.getElementById('gameCanvas'),
    menuOverlay: document.getElementById('menuOverlay'),
    nickInput: document.getElementById('nickInput'),
    modeSelect: document.getElementById('modeSelect'),
    diffSelect: document.getElementById('diffSelect'),
    botCountField: document.getElementById('botCountField'),
    botCountSelect: document.getElementById('botCountSelect'),
    colorPicker: document.getElementById('colorPicker'),
    btnPlay: document.getElementById('btnPlay'),

    hud: document.getElementById('hud'),
    hudModeInfo: document.getElementById('hudModeInfo'),
    hudAliveInfo: document.getElementById('hudAliveInfo'),
    btnSound: document.getElementById('btnSound'),
    btnMenu: document.getElementById('btnMenu'),
    stealthBadge: document.getElementById('stealthBadge'),
    moonBadge: document.getElementById('moonBadge'),
    bannerStack: document.getElementById('bannerStack'),
    sbTitle: document.getElementById('sbTitle'),
    scoreboardList: document.getElementById('scoreboardList'),
    killFeed: document.getElementById('killFeed'),
    centerAnnounce: document.getElementById('centerAnnounce'),

    hpHearts: document.getElementById('hpHearts'),
    hudKillsSmall: document.getElementById('hudKillsSmall'),
    slotKatana: document.getElementById('slotKatana'),
    cdKatana: document.getElementById('cdKatana'),
    slotShuriken: document.getElementById('slotShuriken'),
    nameShuriken: document.getElementById('nameShuriken'),
    cdShuriken: document.getElementById('cdShuriken'),
    slotParry: document.getElementById('slotParry'),
    cdParry: document.getElementById('cdParry'),
    slotSmoke: document.getElementById('slotSmoke'),
    cdSmoke: document.getElementById('cdSmoke'),
    slotClone: document.getElementById('slotClone'),
    cdClone: document.getElementById('cdClone'),

    deathToast: document.getElementById('deathToast'),
    deathToastTitle: document.getElementById('deathToastTitle'),
    deathToastSub: document.getElementById('deathToastSub'),

    victoryOverlay: document.getElementById('victoryOverlay'),
    victoryTitle: document.getElementById('victoryTitle'),
    victorySub: document.getElementById('victorySub'),
    victoryStandings: document.getElementById('victoryStandings'),
    btnRematch: document.getElementById('btnRematch'),
    btnVictoryMenu: document.getElementById('btnVictoryMenu')
  };

  let selectedColor = 0;
  const savedNick = localStorage.getItem('sd_nick');
  dom.nickInput.value = savedNick || 'Хандзо';
  const savedColor = parseInt(localStorage.getItem('sd_color'), 10);
  if (!isNaN(savedColor) && savedColor >= 0 && savedColor < C.COLORS.length) {
    selectedColor = savedColor;
  }

  C.COLORS.forEach((col, idx) => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'color-swatch' + (idx === selectedColor ? ' active' : '');
    sw.style.background = col.hex;
    sw.style.color = col.hex;
    sw.title = col.name;
    sw.addEventListener('click', () => {
      selectedColor = idx;
      localStorage.setItem('sd_color', String(idx));
      dom.colorPicker.querySelectorAll('.color-swatch').forEach((el, i) => el.classList.toggle('active', i === idx));
    });
    dom.colorPicker.appendChild(sw);
  });

  function syncModeUI() {
    const isDuel = dom.modeSelect.value === 'duel';
    dom.botCountField.style.opacity = isDuel ? '0.4' : '1';
    dom.botCountSelect.disabled = isDuel;
  }
  dom.modeSelect.addEventListener('change', syncModeUI);
  syncModeUI();

  dom.btnPlay.addEventListener('click', () => {
    A.unlock();
    const nick = (dom.nickInput.value || '').trim().slice(0, 14) || 'Синоби';
    localStorage.setItem('sd_nick', nick);
    G.startMatch({
      name: nick,
      mode: dom.modeSelect.value,
      difficulty: dom.diffSelect.value,
      botCount: parseInt(dom.botCountSelect.value, 10) || 5,
      colorIdx: selectedColor
    });
  });

  dom.btnSound.addEventListener('click', () => G.toggleMute());
  dom.btnMenu.addEventListener('click', () => G.returnToMenu());
  dom.btnRematch.addEventListener('click', () => G.rematch());
  dom.btnVictoryMenu.addEventListener('click', () => G.returnToMenu());

  G.init(dom.canvas, dom);
})();
