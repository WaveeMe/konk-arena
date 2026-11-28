/* ==========================================================================
   KonkArena — Match & Round Flow State Machine (Rounds, Drafts & Comeback)
   ========================================================================== */
window.KA = window.KA || {};

KA.Match = (() => {
  const state = {
    phase: 'menu', // 'menu' | 'draft' | 'countdown' | 'playing' | 'round_end' | 'victory'
    paused: false,
    mapId: 'coliseum',
    playerSkin: 'anvil',
    playerName: 'Гладиатор',
    botCount: 3,
    totalRounds: 4,
    difficulty: 'normal',

    currentRound: 0,
    draftStage: 0,
    countdownTimer: 0,
    lastCountdownInt: 0,
    roundTimeLeft: KA.CONFIG.ROUND_DURATION,
    roundEndTimer: 0,
    draftTimer: 0,
    simTime: 0,
    hitstopTimer: 0,
    eliminationsThisRound: 0,

    arena: new KA.Arena('coliseum'),
    gladiators: [],
    human: null,
    humanDraftOptions: [],
    humanIsComeback: false
  };

  function startNewMatch(opts) {
    state.mapId = opts.mapId || 'coliseum';
    state.playerSkin = opts.playerSkin || 'anvil';
    state.playerName = (opts.playerName || 'Гладиатор').trim() || 'Гладиатор';
    state.botCount = opts.botCount || 3;
    state.totalRounds = opts.totalRounds || 4;
    state.difficulty = opts.difficulty || 'normal';

    state.arena.setMap(state.mapId);
    state.currentRound = 0;
    state.draftStage = 0;
    state.paused = false;
    state.simTime = 0;
    state.hitstopTimer = 0;
    KA.BotAI.resetAll();
    KA.Particles.clear();

    // Create Human + 2..4 distinct Bots!
    const allSkinIds = Object.keys(KA.CONFIG.SKINS);
    const botSkins = allSkinIds.filter(s => s !== state.playerSkin);
    const botNames = KA.CONFIG.BOT_NAMES.slice().sort(() => Math.random() - 0.5);

    state.gladiators = [];
    state.human = new KA.Gladiator({
      id: 'player_1',
      name: state.playerName,
      isHuman: true,
      skinId: state.playerSkin
    });
    state.gladiators.push(state.human);

    for (let i = 0; i < state.botCount; i++) {
      state.gladiators.push(new KA.Gladiator({
        id: 'bot_' + (i + 1),
        name: botNames[i % botNames.length],
        isHuman: false,
        skinId: botSkins[i % botSkins.length]
      }));
    }

    // Begin with Pre-Match Passive Draft (Stage 0)
    openDraft(0);
  }

  function openDraft(draftStage) {
    state.phase = 'draft';
    state.draftStage = draftStage;
    state.draftTimer = KA.CONFIG.DRAFT_TIMEOUT;
    KA.Audio.updateMotionAudio(0, 0, 0, 0, false);
    KA.Audio.setMusicMode('menu');

    // Comeback order: round losers (highest lastRoundRank / eliminated first) pick FIRST and get 4 options!
    const sortedForDraft = state.gladiators.slice().sort((a, b) => b.lastRoundRank - a.lastRoundRank);
    const comebackCutoff = Math.max(1, Math.floor(state.gladiators.length / 2));

    const comebackIds = new Set();
    if (draftStage > 0) {
      for (let i = 0; i < comebackCutoff; i++) {
        comebackIds.add(sortedForDraft[i].id);
      }
    }

    state.humanIsComeback = comebackIds.has(state.human.id);

    // Bots pick immediately (in comeback priority order)
    for (const g of sortedForDraft) {
      const isCb = comebackIds.has(g.id);
      const options = KA.SKILLS.generateDraftOptions(g, draftStage, isCb);
      if (g.isHuman) {
        state.humanDraftOptions = options;
      } else {
        const chosen = KA.BotAI.pickDraftForBot(g, options);
        if (chosen) g.applyDraftPick(chosen);
      }
    }

    KA.UI.showDraftScreen(state.draftStage, state.humanDraftOptions, state.humanIsComeback, state.gladiators, state.currentRound, state.totalRounds);
  }

  function selectHumanDraft(index) {
    if (state.phase !== 'draft') return;
    const pick = state.humanDraftOptions[index] || state.humanDraftOptions[0];
    if (pick) {
      state.human.applyDraftPick(pick);
      KA.Audio.playSkillPick();
    }
    startNextRound();
  }

  function startNextRound() {
    state.currentRound++;
    state.phase = 'countdown';
    state.countdownTimer = KA.CONFIG.COUNTDOWN_DURATION;
    state.lastCountdownInt = Math.ceil(state.countdownTimer) + 1;
    state.roundTimeLeft = KA.CONFIG.ROUND_DURATION;
    state.eliminationsThisRound = 0;
    state.hitstopTimer = 0;
    state.arena.reset();
    KA.Particles.clear();

    const spawns = state.arena.getSpawnPositions(state.gladiators.length);
    // Shuffle spawns each round for fairness
    for (let i = spawns.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [spawns[i], spawns[j]] = [spawns[j], spawns[i]];
    }

    state.gladiators.forEach((g, idx) => {
      const sp = spawns[idx];
      g.resetForRound(sp.x, sp.y, sp.angle);
      g.lastRoundRank = 1;
    });

    KA.UI.showHudScreen();
    KA.UI.syncSkillSlots(state.human);
    KA.UI.updateHud(state);
    KA.Audio.updateMotionAudio(0, 0, 0, 0, false);
    KA.Audio.setMusicMode('menu');
  }

  function onEliminate(victim, killer, reason) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.hp = 0;
    state.eliminationsThisRound++;
    // Rank: first out gets highest rank number (e.g. 4th out of 4 -> comeback priority!)
    const aliveRemaining = state.gladiators.filter(g => g.alive).length;
    victim.lastRoundRank = aliveRemaining + 1;

    // Award survival points to remaining fighters & KO points to killer
    state.gladiators.forEach(g => {
      if (g.alive) g.score += KA.CONFIG.SCORE_SURVIVE_STEP;
    });
    if (killer && killer.id !== victim.id) {
      killer.stats.kills++;
      killer.score += KA.CONFIG.SCORE_ELIMINATION;
    }

    KA.Audio.playEliminate();
    KA.Renderer.addShake(15);
    KA.Particles.spawnSparks(victim.x, victim.y, 38, '#ff7b18', 200, 740);
    KA.Particles.spawnRing(victim.x, victim.y, 130, '#ffe054', 8, 0.45);
    KA.Particles.spawnRing(victim.x, victim.y, 90, '#59ffea', 5, 0.55);
    KA.Particles.spawnText(victim.x, victim.y - 24, 'НОКАУТ!', '#ff3b5c', 1.35);

    const kName = killer ? killer.name : 'Арена';
    KA.UI.pushKillfeed(`⚔ ${kName} выбил ${victim.name} (${reason})`);

    if (victim.isHuman) {
      KA.UI.announce('ВЫ СТАЛИ ПРИЗРАКОМ! ЛКМ — ВОЛНА', 2.2);
    }

    // Check if round is over (<= 1 gladiator alive!)
    if (aliveRemaining <= 1) {
      finishRound();
    }
  }

  function finishRound() {
    if (state.phase !== 'playing') return;
    state.phase = 'round_end';
    state.roundEndTimer = KA.CONFIG.ROUND_END_DELAY;

    const survivors = state.gladiators.filter(g => g.alive);
    if (survivors.length === 1) {
      const winner = survivors[0];
      winner.lastRoundRank = 1;
      winner.score += KA.CONFIG.SCORE_ROUND_WIN;
      winner.stats.roundWins++;
      KA.UI.announce(`🏆 ${winner.name.toUpperCase()} ПОБЕДИЛ В РАУНДЕ!`, 2.2);
      KA.Audio.playFanfare(false);
    } else {
      KA.UI.announce('НИЧЬЯ В РАУНДЕ!', 2.0);
    }
  }

  function step(dt) {
    if (state.paused) return;

    // Draft countdown timer
    if (state.phase === 'draft') {
      state.draftTimer -= dt;
      KA.UI.updateDraftTimer(Math.max(0, state.draftTimer), KA.CONFIG.DRAFT_TIMEOUT);
      if (state.draftTimer <= 0) {
        selectHumanDraft(0);
      }
      return;
    }

    // 3-2-1 Pre-Round Countdown Phase!
    if (state.phase === 'countdown') {
      KA.Renderer.updateEffects(dt);
      // Let human face cursor smoothly while standing ready at spawn
      if (state.human && state.human.alive) {
        const dx = KA.Input.state.mouseX - state.human.x;
        const dy = KA.Input.state.mouseY - state.human.y;
        if (Math.hypot(dx, dy) > 8) {
          state.human.facing = Math.atan2(dy, dx);
        }
      }
      state.countdownTimer -= dt;
      const curInt = Math.ceil(state.countdownTimer);
      if (curInt > 0 && curInt < state.lastCountdownInt) {
        state.lastCountdownInt = curInt;
        KA.UI.showCountdown(state.currentRound, curInt);
        KA.Audio.playCountdownTick(curInt);
      }
      if (state.countdownTimer <= 0) {
        KA.UI.hideCountdown();
        // Flush any clicks made during countdown so player doesn't waste LMB on frame 1
        KA.Input.consumeCommand(state.human.id, 0);
        state.phase = 'playing';
        KA.UI.announce('В БОЙ!', 1.15);
        KA.Audio.playRoundStart();
        KA.Audio.setMusicMode('battle');
      }
      return;
    }

    if (state.phase !== 'playing' && state.phase !== 'round_end') {
      KA.Audio.updateMotionAudio(dt, 0, 0, 0, false);
      return;
    }

    // Visual effects & particles tick even smoothly during hit-stop
    KA.Renderer.updateEffects(dt);

    if (state.hitstopTimer > 0) {
      state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
      KA.Particles.update(dt * 0.25);
      return;
    }

    state.simTime += dt;

    // Round timer & Overtime wall shrink
    if (state.phase === 'playing') {
      const prevTime = state.roundTimeLeft;
      state.roundTimeLeft = Math.max(0, state.roundTimeLeft - dt);
      if (prevTime > 0 && state.roundTimeLeft <= 0) {
        KA.UI.announce('⚠ ВРЕМЯ ВЫШЛО · СТЕНЫ СДВИГАЮТСЯ!', 2.4);
        KA.Audio.playRoundStart();
        KA.Audio.setMusicMode('overtime');
      }
      state.arena.update(dt, state.roundTimeLeft);
    } else if (state.phase === 'round_end') {
      state.roundEndTimer -= dt;
      if (state.roundEndTimer <= 0) {
        if (state.currentRound >= state.totalRounds) {
          endMatch();
        } else {
          // After Round 1 -> stage 1 (LMB), Round 2 -> stage 2 (RMB), Round 3+ -> stage 3+ (Upgrades)
          openDraft(state.currentRound);
        }
        return;
      }
    }

    // Collect decoupled inputs from Human + Bots (or future WebSocket friends!)
    const cmds = KA.Transport.active.collectInputs(dt, state.arena, state.gladiators, state.difficulty);

    // Update gladiators
    for (let i = 0; i < state.gladiators.length; i++) {
      const g = state.gladiators[i];
      const cmd = cmds.get(g.id);
      if (cmd) g.update(dt, cmd, state.arena, state.gladiators);
    }

    // Step Verlet Chain & Ball Physics!
    KA.Physics.stepWorld(dt, state.arena, state.gladiators, {
      getTime: () => state.simTime,
      getDustColor: () => state.arena.map.dustColor,
      triggerHitstop: (sec) => {
        if (KA.SETTINGS.screenShake) state.hitstopTimer = Math.max(state.hitstopTimer, sec);
      },
      triggerShake: (amt) => KA.Renderer.addShake(amt),
      onEliminate
    });

    KA.Particles.update(dt);

    // Continuous velocity-reactive Whoosh & Chain Jingle Audio!
    let maxBallSpd = 0;
    for (const g of state.gladiators) {
      if (g.alive && g.chain.speed > maxBallSpd) maxBallSpd = g.chain.speed;
    }
    const pBallSpd = state.human && state.human.alive ? state.human.chain.speed : 0;
    const pBodySpd = state.human && state.human.alive ? Math.hypot(state.human.vx, state.human.vy) : 0;
    KA.Audio.updateMotionAudio(dt, pBallSpd, pBodySpd, maxBallSpd, state.phase === 'playing');

    // Update live HUD
    KA.UI.updateHud(state);
  }

  function endMatch() {
    state.phase = 'victory';
    KA.Audio.updateMotionAudio(0, 0, 0, 0, false);
    KA.Audio.setMusicMode('menu');
    KA.Audio.playFanfare(true);
    KA.UI.showVictoryScreen(state.gladiators);
  }

  function togglePause(forceVal = null) {
    if (state.phase !== 'playing' && state.phase !== 'round_end' && state.phase !== 'countdown') return;
    state.paused = forceVal !== null ? forceVal : !state.paused;
    KA.UI.setPauseModal(state.paused);
    if (state.paused) KA.Audio.updateMotionAudio(0, 0, 0, 0, false);
  }

  function quitToMenu() {
    state.paused = false;
    state.phase = 'menu';
    KA.UI.hideCountdown();
    KA.Audio.updateMotionAudio(0, 0, 0, 0, false);
    KA.Audio.setMusicMode('menu');
    KA.UI.showMenuScreen();
  }

  function render(ctx) {
    if (state.phase === 'menu') return;
    KA.Renderer.render(
      ctx,
      state.arena,
      state.gladiators,
      state.human ? state.human.id : null,
      KA.Input.state.mouseX,
      KA.Input.state.mouseY,
      state.phase === 'countdown'
    );
  }

  return {
    state,
    startNewMatch,
    selectHumanDraft,
    togglePause,
    quitToMenu,
    step,
    render
  };
})();
