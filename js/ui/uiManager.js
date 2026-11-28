/* ==========================================================================
   KonkArena — Battle Royale UI Manager (Lobby, HUD, Skill Draft & Victory)
   ========================================================================== */
window.KA = window.KA || {};

KA.UI = (() => {
  const lobbyOpts = {
    mapId: 'coliseum',
    playerSkin: 'anvil',
    botCount: 3,
    totalRounds: 4,
    difficulty: 'normal'
  };

  let announceTimeout = null;
  let hudTickAccum = 0;

  const $ = (id) => document.getElementById(id);

  function init() {
    spawnMenuSparks();
    bindLobbyControls();
    bindModals();
    syncSettingsInputs();
    syncMuteButtons();

    // Unlock audio smoothly on any click in the app
    document.addEventListener('pointerdown', () => {
      KA.Audio.unlock();
      if (KA.Match.state.phase === 'menu') KA.Audio.setMusicMode('menu');
    }, { once: true });
  }

  function spawnMenuSparks() {
    const box = $('menu-sparks');
    if (!box) return;
    for (let i = 0; i < 24; i++) {
      const sp = document.createElement('div');
      sp.className = 'menu-spark';
      sp.style.left = (Math.random() * 100) + '%';
      sp.style.bottom = (-10 - Math.random() * 20) + 'px';
      sp.style.animationDuration = (4 + Math.random() * 6) + 's';
      sp.style.animationDelay = (-Math.random() * 8) + 's';
      sp.style.width = sp.style.height = (4 + Math.random() * 5) + 'px';
      box.appendChild(sp);
    }
  }

  function bindLobbyControls() {
    // Map selection (BOTH maps!)
    document.querySelectorAll('#map-selector .map-card').forEach(btn => {
      btn.addEventListener('click', () => {
        KA.Audio.playUiClick();
        document.querySelectorAll('#map-selector .map-card').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        lobbyOpts.mapId = btn.dataset.map;
      });
    });

    // Gladiator skin selection
    document.querySelectorAll('#skin-selector .skin-card').forEach(btn => {
      btn.addEventListener('click', () => {
        KA.Audio.playUiClick();
        document.querySelectorAll('#skin-selector .skin-card').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        lobbyOpts.playerSkin = btn.dataset.skin;
      });
    });

    // Segmented controls (bots, rounds, difficulty)
    bindSeg('seg-bots', (v) => { lobbyOpts.botCount = parseInt(v, 10); });
    bindSeg('seg-rounds', (v) => { lobbyOpts.totalRounds = parseInt(v, 10); });
    bindSeg('seg-diff', (v) => { lobbyOpts.difficulty = v; });

    // PLAY CTA
    $('btn-play').addEventListener('click', () => {
      KA.Audio.unlock();
      KA.Audio.playUiClick();
      KA.Match.startNewMatch({
        ...lobbyOpts,
        playerName: $('input-player-name').value
      });
    });

    // Victory buttons
    $('btn-rematch').addEventListener('click', () => {
      KA.Audio.playUiClick();
      KA.Match.startNewMatch({
        ...lobbyOpts,
        playerName: $('input-player-name').value
      });
    });
    $('btn-to-menu').addEventListener('click', () => {
      KA.Audio.playUiClick();
      KA.Match.quitToMenu();
    });

    // HUD top mini buttons
    $('btn-hud-pause').addEventListener('click', () => {
      KA.Audio.playUiClick();
      KA.Match.togglePause();
    });

    const toggleMute = () => {
      KA.Audio.unlock();
      KA.SETTINGS.muted = !KA.SETTINGS.muted;
      KA.SETTINGS.save();
      KA.Audio.syncVolumes();
      syncMuteButtons();
      if (!KA.SETTINGS.muted) KA.Audio.playUiClick();
    };
    $('btn-mute-menu').addEventListener('click', toggleMute);
    $('btn-hud-mute').addEventListener('click', toggleMute);

    // Subtle hover SFX on buttons
    document.querySelectorAll('button').forEach(b => {
      b.addEventListener('mouseenter', () => KA.Audio.playUiHover());
    });
  }

  function bindSeg(id, onVal) {
    const el = $(id);
    if (!el) return;
    el.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        KA.Audio.playUiClick();
        el.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        onVal(btn.dataset.val);
      });
    });
  }

  function bindModals() {
    // Pause modal
    $('btn-resume').addEventListener('click', () => { KA.Audio.playUiClick(); KA.Match.togglePause(false); });
    $('btn-settings-pause').addEventListener('click', () => { KA.Audio.playUiClick(); $('modal-settings').classList.remove('hidden'); });
    $('btn-quit-match').addEventListener('click', () => {
      KA.Audio.playUiClick();
      $('modal-pause').classList.add('hidden');
      KA.Match.quitToMenu();
    });

    // Settings modal
    $('btn-settings-menu').addEventListener('click', () => { KA.Audio.playUiClick(); $('modal-settings').classList.remove('hidden'); });
    const closeSet = () => { KA.Audio.playUiClick(); $('modal-settings').classList.add('hidden'); KA.SETTINGS.save(); };
    $('btn-close-settings').addEventListener('click', closeSet);
    $('btn-save-settings').addEventListener('click', closeSet);

    $('set-master-vol').addEventListener('input', (e) => {
      KA.SETTINGS.masterVol = e.target.value / 100;
      $('val-master-vol').textContent = e.target.value + '%';
      KA.Audio.syncVolumes();
    });
    $('set-sfx-vol').addEventListener('input', (e) => {
      KA.SETTINGS.sfxVol = e.target.value / 100;
      $('val-sfx-vol').textContent = e.target.value + '%';
      KA.Audio.syncVolumes();
    });
    $('set-music-vol').addEventListener('input', (e) => {
      KA.SETTINGS.musicVol = e.target.value / 100;
      $('val-music-vol').textContent = e.target.value + '%';
      KA.Audio.syncVolumes();
    });
    $('set-swap-mouse').addEventListener('change', (e) => { KA.SETTINGS.swapMouse = e.target.checked; KA.SETTINGS.save(); });
    $('set-shake').addEventListener('change', (e) => { KA.SETTINGS.screenShake = e.target.checked; KA.SETTINGS.save(); });
    $('set-dmg-nums').addEventListener('change', (e) => { KA.SETTINGS.damageNumbers = e.target.checked; KA.SETTINGS.save(); });
    $('set-aim-guide').addEventListener('change', (e) => { KA.SETTINGS.aimGuide = e.target.checked; KA.SETTINGS.save(); });

    // How-To modal
    $('btn-howto').addEventListener('click', () => { KA.Audio.playUiClick(); $('modal-howto').classList.remove('hidden'); });
    const closeHow = () => { KA.Audio.playUiClick(); $('modal-howto').classList.add('hidden'); };
    $('btn-close-howto').addEventListener('click', closeHow);
    $('btn-close-howto-ok').addEventListener('click', closeHow);

    // Online info modal
    $('btn-online-info').addEventListener('click', () => { KA.Audio.playUiClick(); $('modal-online').classList.remove('hidden'); });
    const closeOn = () => { KA.Audio.playUiClick(); $('modal-online').classList.add('hidden'); };
    $('btn-close-online').addEventListener('click', closeOn);
    $('btn-close-online-ok').addEventListener('click', closeOn);
    $('btn-test-room').addEventListener('click', () => {
      KA.Audio.playSkillPick();
      const code = KA.Transport.active.createRoomCode();
      $('online-status').textContent = `Комната создана: ${code} · Готово к подключению WebSocket для 3–5 друзей!`;
    });
  }

  function syncSettingsInputs() {
    const s = KA.SETTINGS;
    $('set-master-vol').value = Math.round(s.masterVol * 100);
    $('val-master-vol').textContent = Math.round(s.masterVol * 100) + '%';
    $('set-sfx-vol').value = Math.round(s.sfxVol * 100);
    $('val-sfx-vol').textContent = Math.round(s.sfxVol * 100) + '%';
    $('set-music-vol').value = Math.round(s.musicVol * 100);
    $('val-music-vol').textContent = Math.round(s.musicVol * 100) + '%';
    $('set-swap-mouse').checked = s.swapMouse;
    $('set-shake').checked = s.screenShake;
    $('set-dmg-nums').checked = s.damageNumbers;
    $('set-aim-guide').checked = s.aimGuide;
  }

  function syncMuteButtons() {
    const ico = KA.SETTINGS.muted ? '🔇' : '🔊';
    $('btn-mute-menu').textContent = ico;
    $('btn-hud-mute').textContent = ico;
  }

  function switchScreen(activeId) {
    ['screen-menu', 'screen-hud', 'screen-draft', 'screen-victory'].forEach(id => {
      const el = $(id);
      if (!el) return;
      if (id === activeId) el.classList.add('active');
      else el.classList.remove('active');
    });
  }

  function showMenuScreen() {
    $('modal-pause').classList.add('hidden');
    switchScreen('screen-menu');
  }

  function showHudScreen() {
    $('modal-pause').classList.add('hidden');
    $('hud-killfeed').innerHTML = '';
    switchScreen('screen-hud');
  }

  function setPauseModal(show) {
    $('modal-pause').classList.toggle('hidden', !show);
  }

  // ==================== SKILL DRAFT SCREEN ====================
  function showDraftScreen(draftStage, options, isComeback, gladiators, currentRound, totalRounds) {
    switchScreen('screen-draft');

    const stageLabels = [
      'ПЕРЕД МАТЧЕМ · ВЫБОР ПАССИВКИ ШАРА',
      `ПОСЛЕ РАУНДА 1 · МОДИФИКАТОР ЛКМ`,
      `ПОСЛЕ РАУНДА 2 · АКТИВНЫЙ НАВЫК ПКМ`,
      `ПОСЛЕ РАУНДА ${currentRound} · УЛУЧШЕНИЕ НАВЫКА`
    ];
    $('draft-stage-badge').textContent = stageLabels[Math.min(3, draftStage)];
    $('draft-comeback-badge').classList.toggle('hidden', !isComeback);
    $('draft-title').textContent = draftStage >= 3 ? 'УСИЛЬ СВОЙ БИЛД!' : 'ВЫБЕРИ НАВЫК';
    $('draft-subtitle').textContent = isComeback
      ? 'Ты выбыл раньше — выбираешь первым из 4 усиленных вариантов!'
      : 'Комбинируй навыки в билды: «Наковальня», «Хлыст» или «Юла»';

    // Mini leaderboard chips
    const stBox = $('draft-standings');
    const ranked = gladiators.slice().sort((a, b) => b.score - a.score);
    stBox.innerHTML = ranked.map((g, i) => `
      <div class="standing-chip ${g.isHuman ? 'me' : ''}">
        <span style="color:${g.skin.ringColor}">#${i + 1}</span>
        <span>${g.name}</span>
        <span style="color:#ffe054">★ ${g.score}</span>
      </div>
    `).join('');

    // Skill Cards
    const cardsBox = $('draft-cards');
    cardsBox.innerHTML = '';
    options.forEach((opt, idx) => {
      const sk = opt.skill;
      const build = KA.SKILLS.BUILDS[sk.build];
      const slotName = sk.slot === 'passive' ? 'ПАССИВКА ШАРА' : (sk.slot === 'lmb' ? 'НАВЫК НА ЛКМ' : 'АКТИВКА НА ПКМ');
      const descText = sk.desc[Math.min(2, opt.nextLevel - 1)];

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `skill-card tier-${sk.slot}`;
      card.innerHTML = `
        <span class="card-build-ribbon ${build.ribbonClass}">БИЛД «${build.name}» · ${build.role}</span>
        <img class="card-icon" src="${sk.icon}" alt="${sk.name}" />
        <div class="card-slot-label">${slotName}${opt.isUpgrade ? ` · УР. ${opt.nextLevel} ⬆` : ''}</div>
        <h3 class="card-name">${sk.name}</h3>
        <p class="card-desc">${descText}</p>
        <div class="card-cta">${opt.isUpgrade ? `УЛУЧШИТЬ ДО УР. ${opt.nextLevel}` : 'ВЫБРАТЬ НАВЫК'}</div>
      `;
      card.addEventListener('mouseenter', () => KA.Audio.playUiHover());
      card.addEventListener('click', () => KA.Match.selectHumanDraft(idx));
      cardsBox.appendChild(card);
    });
  }

  function updateDraftTimer(timeLeft, total) {
    const pct = Math.max(0, Math.min(100, (timeLeft / total) * 100));
    $('draft-timer-fill').style.width = pct + '%';
    $('draft-timer-label').textContent = `Автовыбор через ${Math.ceil(timeLeft)} сек`;
  }

  // ==================== IN-BATTLE HUD ====================
  function syncSkillSlots(human) {
    if (!human) return;
    $('hud-player-name').textContent = human.name.toUpperCase();

    // Build badge
    const build = KA.SKILLS.detectBuild(human);
    const bp = $('hud-build-pill');
    if (build) {
      bp.textContent = `БИЛД: ${build.name}`;
      bp.classList.remove('hidden');
    } else {
      bp.classList.add('hidden');
    }

    // Passive slot
    if (human.skills.passive) {
      const sk = KA.SKILLS.LIST[human.skills.passive.id];
      $('slot-passive-img').src = sk.icon;
      $('slot-passive-name').textContent = sk.name;
      $('slot-passive-lvl').textContent = '★'.repeat(human.skills.passive.level);
      $('slot-passive-lock').classList.add('hidden');
    } else {
      $('slot-passive-lock').classList.remove('hidden');
    }

    // LMB slot
    if (!human.alive) {
      $('slot-lmb-img').src = 'assets/icons/ghost_wave.svg';
      $('slot-lmb-name').textContent = 'Волна (Призрак)';
      $('slot-lmb-lvl').textContent = '👻';
    } else if (human.skills.lmb) {
      const sk = KA.SKILLS.LIST[human.skills.lmb.id];
      $('slot-lmb-img').src = sk.icon;
      $('slot-lmb-name').textContent = sk.name;
      $('slot-lmb-lvl').textContent = '★'.repeat(human.skills.lmb.level);
    } else {
      $('slot-lmb-img').src = KA.SKILLS.BASE_DASH.icon;
      $('slot-lmb-name').textContent = KA.SKILLS.BASE_DASH.name;
      $('slot-lmb-lvl').textContent = '';
    }

    // RMB slot
    if (human.skills.rmb) {
      const sk = KA.SKILLS.LIST[human.skills.rmb.id];
      $('slot-rmb-img').src = sk.icon;
      $('slot-rmb-name').textContent = sk.name;
      $('slot-rmb-lvl').textContent = '★'.repeat(human.skills.rmb.level);
      $('slot-rmb-lock').classList.add('hidden');
    } else {
      $('slot-rmb-name').textContent = 'После 2 раунда';
      $('slot-rmb-lvl').textContent = '';
      $('slot-rmb-lock').classList.remove('hidden');
    }
  }

  function updateHud(mState) {
    const h = mState.human;
    if (!h) return;

    // Timer & Round
    $('hud-round-label').textContent = `РАУНД ${mState.currentRound} / ${mState.totalRounds}`;
    const tVal = Math.ceil(mState.roundTimeLeft);
    $('hud-timer-val').textContent = mState.arena.overtime ? '🔥' : String(tVal).padStart(2, '0');
    $('hud-timer-box').classList.toggle('overtime', mState.arena.overtime);

    // Ghost banner
    $('ghost-banner').classList.toggle('hidden', h.alive);
    if (!h.alive && $('slot-lmb-name').textContent !== 'Волна (Призрак)') {
      syncSkillSlots(h);
    }

    // Player HP & Ball Speed/Heat meter
    const hpPct = Math.max(0, Math.min(100, (h.hp / KA.CONFIG.MAX_HP) * 100));
    $('hud-hp-text').textContent = h.alive ? `${h.hp} / ${KA.CONFIG.MAX_HP}` : 'ПРИЗРАК';
    const hpFill = $('hud-hp-fill');
    hpFill.style.width = hpPct + '%';
    $('hud-hp-trail').style.width = hpPct + '%';
    hpFill.classList.toggle('low', hpPct <= 35);

    const heatPct = h.alive ? Math.round(h.chain.heat * 100) : 0;
    $('hud-heat-fill').style.width = heatPct + '%';
    // Preview potential damage at current ball speed!
    let estDmg = 0;
    if (h.alive && h.chain.speed >= KA.CONFIG.BALL_SPEED_DAMAGE_MIN) {
      const t = Math.min(1, (h.chain.speed - KA.CONFIG.BALL_SPEED_DAMAGE_MIN) / (KA.CONFIG.BALL_SPEED_DAMAGE_MAX - KA.CONFIG.BALL_SPEED_DAMAGE_MIN));
      estDmg = Math.round((KA.CONFIG.BALL_MIN_DAMAGE + Math.pow(t, 0.82) * (KA.CONFIG.BALL_MAX_DAMAGE - KA.CONFIG.BALL_MIN_DAMAGE)) * h.getDamageMult());
    }
    $('hud-heat-dmg').textContent = estDmg > 0 ? `~${estDmg} УРОН` : '0 УРОН';

    // Cooldown overlays
    if (!h.alive) {
      setSlotCd('lmb', h.ghostWaveCd, KA.CONFIG.GHOST_WAVE_CD);
    } else {
      setSlotCd('lmb', h.lmbCd, h.getLmbMaxCd());
    }
    if (h.skills.rmb) {
      setSlotCd('rmb', h.rmbCd, h.getRmbMaxCd());
    }
    $('slot-lmb').classList.toggle('active-now', h.anchorTimer > 0 || h.invulnTimer > 0);
    $('slot-rmb').classList.toggle('active-now', h.parryTimer > 0 || h.turboTimer > 0 || h.chain.detached);

    // Top Fighters bar (refresh every ~80ms to avoid needless DOM churn)
    hudTickAccum++;
    if (hudTickAccum % 5 === 0) {
      const bar = $('hud-fighters-bar');
      bar.innerHTML = mState.gladiators.map(g => {
        const pct = Math.max(0, (g.hp / KA.CONFIG.MAX_HP) * 100);
        return `
          <div class="fighter-pill ${g.isHuman ? 'is-me' : ''} ${!g.alive ? 'is-dead' : ''}">
            <div class="fighter-dot" style="background:${g.skin.color}">${g.alive ? '⚔' : '👻'}</div>
            <div class="fighter-pill-body">
              <div class="fighter-pill-top">
                <span class="fighter-pill-name">${g.name}</span>
                <span class="fighter-pill-score">★${g.score}</span>
              </div>
              <div class="fighter-pill-hp">
                <div class="fighter-pill-hp-fill" style="width:${pct}%"></div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  function setSlotCd(slot, cd, maxCd) {
    const ov = $(`slot-${slot}-cd`);
    const tx = $(`slot-${slot}-cd-text`);
    if (cd > 0.05 && maxCd > 0) {
      ov.style.height = Math.min(100, (cd / maxCd) * 100) + '%';
      tx.textContent = cd.toFixed(1);
    } else {
      ov.style.height = '0%';
      tx.textContent = '';
    }
  }

  function showCountdown(roundNum, num) {
    const box = $('hud-countdown');
    const tag = $('countdown-round-tag');
    const numEl = $('countdown-num');
    tag.textContent = `РАУНД ${roundNum}`;
    numEl.textContent = String(num);
    box.classList.remove('hidden');
    // Restart pop animation cleanly for each tick 3 -> 2 -> 1
    numEl.style.animation = 'none';
    void numEl.offsetWidth;
    numEl.style.animation = '';
  }

  function hideCountdown() {
    const box = $('hud-countdown');
    if (box) box.classList.add('hidden');
  }

  function announce(msg, durationSec = 1.6) {
    const el = $('hud-announcement');
    el.textContent = msg;
    el.classList.add('show');
    if (announceTimeout) clearTimeout(announceTimeout);
    announceTimeout = setTimeout(() => {
      el.classList.remove('show');
    }, durationSec * 1000);
  }

  function pushKillfeed(text) {
    const feed = $('hud-killfeed');
    const div = document.createElement('div');
    div.className = 'killfeed-item';
    div.textContent = text;
    feed.prepend(div);
    while (feed.children.length > 4) feed.lastChild.remove();
    setTimeout(() => {
      if (div.parentNode) div.remove();
    }, 5200);
  }

  // ==================== VICTORY SCREEN ====================
  function showVictoryScreen(gladiators) {
    switchScreen('screen-victory');
    const ranked = gladiators.slice().sort((a, b) => b.score - a.score || b.stats.kills - a.stats.kills || b.stats.damage - a.stats.damage);
    const champ = ranked[0];

    $('victory-title').textContent = champ.isHuman ? 'ТЫ — ЧЕМПИОН АРЕНЫ!' : 'МАТЧ ЗАВЕРШЁН!';
    const champBuild = KA.SKILLS.detectBuild(champ);
    $('victory-winner-banner').innerHTML = `
      <span style="color:${champ.skin.ringColor}">🏆 ${champ.name}</span>
      <span>·</span>
      <span style="color:#ffe054">★ ${champ.score} ОЧКОВ</span>
      ${champBuild ? `<span>· Билд «${champBuild.name}»</span>` : ''}
    `;

    $('victory-tbody').innerHTML = ranked.map((g, i) => {
      const b = KA.SKILLS.detectBuild(g);
      return `
        <tr class="${g.isHuman ? 'row-me' : ''} ${i === 0 ? 'row-first' : ''}">
          <td>${i === 0 ? '👑 1' : i + 1}</td>
          <td style="color:${g.isHuman ? '#ffe054' : '#fff'}">${g.name}${g.isHuman ? ' (ВЫ)' : ''}</td>
          <td>${b ? b.name : 'Свободный'}</td>
          <td style="color:#ffe054">${g.score}</td>
          <td>${g.stats.kills}</td>
          <td>${g.stats.damage}</td>
          <td>${g.stats.maxHit}</td>
        </tr>
      `;
    }).join('');
  }

  return {
    init,
    showMenuScreen,
    showHudScreen,
    showDraftScreen,
    updateDraftTimer,
    syncSkillSlots,
    updateHud,
    showCountdown,
    hideCountdown,
    announce,
    pushKillfeed,
    showVictoryScreen,
    setPauseModal
  };
})();
