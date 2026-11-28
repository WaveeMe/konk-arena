/* ==========================================================================
   KonkArena — Studio-Grade Web Audio Synthesizer & Dynamic Music Engine
   ========================================================================== */
window.KA = window.KA || {};

KA.Audio = (() => {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;
  let noiseBuffer = null;

  // Continuous live motion audio nodes (whoosh + chain rattle)
  let whooshGain = null;
  let whooshFilter = null;
  let whistleOsc = null;
  let whistleGain = null;
  let chainTimer = 0;

  // Dynamic Music sequencer state
  let musicMode = 'none'; // 'none' | 'menu' | 'battle' | 'overtime'
  let musicInterval = null;
  let musicStep = 0;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();

      masterGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain = ctx.createGain();

      // Master dynamics compressor so loud clashes sound punchy and never clip!
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 4.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      sfxGain.connect(comp);
      musicGain.connect(comp);
      comp.connect(masterGain);
      masterGain.connect(ctx.destination);

      createNoiseBuffer();
      setupContinuousMotionNodes();
      syncVolumes();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  function createNoiseBuffer() {
    const sr = ctx.sampleRate;
    const len = sr * 2.0;
    noiseBuffer = ctx.createBuffer(1, len, sr);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  function setupContinuousMotionNodes() {
    // 1. Filtered wind whoosh for fast-moving spiked ball
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.frequency.value = 260;
    whooshFilter.Q.value = 2.6;

    whooshGain = ctx.createGain();
    whooshGain.gain.value = 0;

    src.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(sfxGain);
    src.start();

    // 2. Subtle aerodynamic metallic whistle harmonic at extreme ball speed
    whistleOsc = ctx.createOscillator();
    whistleOsc.type = 'sine';
    whistleOsc.frequency.value = 420;
    whistleGain = ctx.createGain();
    whistleGain.gain.value = 0;

    whistleOsc.connect(whistleGain);
    whistleGain.connect(sfxGain);
    whistleOsc.start();
  }

  function syncVolumes() {
    if (!ctx || !masterGain) return;
    const s = KA.SETTINGS;
    const now = ctx.currentTime;
    const m = s.muted ? 0 : s.masterVol;
    masterGain.gain.setTargetAtTime(m, now, 0.03);
    sfxGain.gain.setTargetAtTime(s.sfxVol, now, 0.03);
    musicGain.gain.setTargetAtTime(s.musicVol * 0.42, now, 0.05);
  }

  // Called every frame during combat with player's ball speed & max nearby ball speed
  function updateMotionAudio(dt, playerBallSpeed, playerBodySpeed, maxArenaBallSpeed, isBattleActive) {
    if (!ctx || !whooshGain) return;
    const now = ctx.currentTime;

    if (!isBattleActive) {
      whooshGain.gain.setTargetAtTime(0, now, 0.08);
      whistleGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // Whoosh driven primarily by player's ball, plus subtle awareness of lethal nearby balls
    const effSpeed = Math.max(playerBallSpeed, maxArenaBallSpeed * 0.62);
    const norm = Math.max(0, Math.min(1, (effSpeed - 170) / 760));

    const targetWhoosh = norm * norm * 0.28;
    const targetFreq = 220 + norm * 1250;
    whooshGain.gain.setTargetAtTime(targetWhoosh, now, 0.045);
    whooshFilter.frequency.setTargetAtTime(targetFreq, now, 0.045);

    // High-speed heated whistle
    const hotNorm = Math.max(0, (norm - 0.38) / 0.62);
    whistleGain.gain.setTargetAtTime(hotNorm * hotNorm * 0.042, now, 0.05);
    whistleOsc.frequency.setTargetAtTime(480 + hotNorm * 580, now, 0.05);

    // Velocity-dependent metallic chain jingle ticks!
    const motion = playerBallSpeed * 0.7 + playerBodySpeed * 0.85;
    if (motion > 140) {
      chainTimer -= dt * (0.65 + Math.min(3.5, motion / 340));
      if (chainTimer <= 0) {
        const intensity = Math.min(1, (motion - 140) / 880);
        playChainLinkClink(intensity);
        chainTimer = 0.14 + Math.random() * 0.09;
      }
    }
  }

  function playChainLinkClink(intensity) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const g = ctx.createGain();
    const vol = (0.018 + intensity * 0.055);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.045 + Math.random() * 0.03);

    // Short metallic high-passed resonant ping (2 inharmonic partials)
    const base = 2400 + Math.random() * 1400 + intensity * 600;
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(base, now);
    osc1.frequency.exponentialRampToValueAtTime(base * 0.86, now + 0.05);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(base * 1.49, now);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;

    osc1.connect(hp);
    osc2.connect(hp);
    hp.connect(g);
    g.connect(sfxGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.08);
    osc2.stop(now + 0.08);
  }

  // ==================== IMPACT & COMBAT SFX ====================

  // Juicy BOOM — louder & deeper for heavier hits!
  function playHitBoom(intensity = 0.7) {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const k = Math.max(0.15, Math.min(1.25, intensity));

    // Layer 1: Deep pitch-dropping sub punch (lower pitch on harder hit!)
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    const startHz = 165 - k * 42;
    const endHz = Math.max(26, 48 - k * 16);
    sub.frequency.setValueAtTime(startHz, now);
    sub.frequency.exponentialRampToValueAtTime(endHz, now + 0.24 + k * 0.12);
    subG.gain.setValueAtTime(0.52 * k, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.32 + k * 0.14);
    sub.connect(subG);
    subG.connect(sfxGain);
    sub.start(now);
    sub.stop(now + 0.48);

    // Layer 2: Punchy mid-chest slap (triangle + soft overdrive)
    const mid = ctx.createOscillator();
    const midG = ctx.createGain();
    mid.type = 'triangle';
    mid.frequency.setValueAtTime(290 - k * 55, now);
    mid.frequency.exponentialRampToValueAtTime(68, now + 0.09);
    midG.gain.setValueAtTime(0.36 * k, now);
    midG.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    mid.connect(midG);
    midG.connect(sfxGain);
    mid.start(now);
    mid.stop(now + 0.13);

    // Layer 3: Filtered crunch / metal impact noise burst
    const ns = ctx.createBufferSource();
    ns.buffer = noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400 + k * 1600, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + 0.16);
    const nsG = ctx.createGain();
    nsG.gain.setValueAtTime(0.34 * k, now);
    nsG.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    ns.connect(lp);
    lp.connect(nsG);
    nsG.connect(sfxGain);
    ns.start(now);
    ns.stop(now + 0.2);
  }

  // Light soft bump (0 damage shove)
  function playSoftBump() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.08);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Metallic "ДЗЫНЬ" — ball-to-ball clash ricochet!
  function playBallClang(intensity = 0.8) {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const k = Math.max(0.25, Math.min(1.2, intensity));
    const baseFreq = 580 + Math.random() * 140;
    const ratios = [1.0, 1.47, 2.09, 2.86, 3.74, 4.92];

    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq * r, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * r * 0.985, now + 0.35);
      const amp = (0.16 * k) / (1 + idx * 0.42);
      const decay = 0.42 / (1 + idx * 0.38);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + decay);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(now);
      osc.stop(now + decay + 0.03);
    });

    // Crisp metallic spark transient
    const ns = ctx.createBufferSource();
    ns.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22 * k, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    ns.connect(hp);
    hp.connect(ng);
    ng.connect(sfxGain);
    ns.start(now);
    ns.stop(now + 0.06);
  }

  // Dull wall slam thud
  function playWallThud(intensity = 0.75) {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const k = Math.max(0.25, Math.min(1.2, intensity));
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(108, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.18);
    g.gain.setValueAtTime(0.42 * k, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // Timber knock noise
    const ns = ctx.createBufferSource();
    ns.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.26 * k, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    ns.connect(bp);
    bp.connect(ng);
    ng.connect(sfxGain);
    ns.start(now);
    ns.stop(now + 0.15);
  }

  // Dash / Evade Whoosh
  function playDash(high = false) {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const ns = ctx.createBufferSource();
    ns.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(high ? 1200 : 750, now);
    bp.frequency.exponentialRampToValueAtTime(high ? 320 : 210, now + 0.22);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    ns.connect(bp);
    bp.connect(g);
    g.connect(sfxGain);
    ns.start(now);
    ns.stop(now + 0.25);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(high ? 580 : 380, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
    og.gain.setValueAtTime(0.14, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(og);
    og.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  // Whip Snap crack
  function playWhipSnap() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const ns = ctx.createBufferSource();
    ns.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.frequency.exponentialRampToValueAtTime(680, now + 0.13);
    hp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    ns.connect(hp);
    hp.connect(g);
    g.connect(sfxGain);
    ns.start(now);
    ns.stop(now + 0.16);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.12);
    og.gain.setValueAtTime(0.16, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(og);
    og.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // Anchor slam
  function playAnchor() {
    if (!ensureContext()) return;
    playWallThud(1.0);
    playChainLinkClink(1.0);
  }

  // Parry activate + Parry Stun
  function playParryStart() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    [523.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.02);
      g.gain.setValueAtTime(0.14, now + i * 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + i * 0.03);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(now + i * 0.02);
      osc.stop(now + 0.34);
    });
  }

  function playParryStun() {
    if (!ensureContext()) return;
    playBallClang(1.2);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(295, now + 0.42);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  // Cannonball launch
  function playCannonLaunch() {
    if (!ensureContext()) return;
    playHitBoom(0.95);
    playWhipSnap();
  }

  // Turbo spin
  function playTurboSpin() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.45);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(lp);
    lp.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  // Ghost airwave pulse
  function playGhostWave() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.35);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  // Elimination dramatic bell + boom
  function playEliminate() {
    if (!ensureContext()) return;
    playHitBoom(1.1);
    const now = ctx.currentTime;
    [330, 261.6, 196].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      g.gain.setValueAtTime(0.18, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.42);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.45);
    });
  }

  // Pre-round 3-2-1 Countdown Tick
  function playCountdownTick(num = 3) {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const pitchMap = { 3: 440, 2: 523.25, 1: 659.25 };
    const freq = pitchMap[num] || 440;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.16);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  // Round Start Horn / Gong
  function playRoundStart() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    [220, 277.18, 329.63, 440].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1350;
      osc.frequency.setValueAtTime(f, now + idx * 0.03);
      g.gain.setValueAtTime(0.001, now + idx * 0.03);
      g.gain.linearRampToValueAtTime(0.12, now + idx * 0.03 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(lp);
      lp.connect(g);
      g.connect(sfxGain);
      osc.start(now + idx * 0.03);
      osc.stop(now + 0.76);
    });
  }

  // Round End / Victory Fanfare
  function playFanfare(isVictory = false) {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const notes = isVictory
      ? [392, 523.25, 659.25, 783.99, 1046.5]
      : [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => {
      const t = now + i * 0.095;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  // UI Click, Hover, Skill Pick
  function playUiClick() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.055);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  function playUiHover() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  function playSkillPick() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const t = now + i * 0.05;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  // ==================== PROCEDURAL DYNAMIC MUSIC ====================
  function playMusicTone(freq, dur, type, vol, cutoff = 1600) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(musicGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playMusicDrum(isKick, vol = 0.25) {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isKick) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(128, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(musicGain);
      osc.start(now);
      osc.stop(now + 0.16);
    } else {
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol * 0.55, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      ns.connect(bp);
      bp.connect(g);
      g.connect(musicGain);
      ns.start(now);
      ns.stop(now + 0.08);
    }
  }

  // Heroic D-minor / Dorian Gladiator patterns
  const MENU_BASS   = [146.83, 0, 146.83, 0, 174.61, 0, 130.81, 0, 146.83, 0, 164.81, 0, 196.0, 0, 174.61, 164.81];
  const MENU_LEAD   = [293.66, 0, 349.23, 440, 0, 392, 349.23, 329.63, 293.66, 0, 440, 523.25, 0, 440, 392, 349.23];
  const BATTLE_BASS = [146.83, 146.83, 0, 146.83, 174.61, 0, 196.0, 174.61, 130.81, 130.81, 0, 130.81, 164.81, 174.61, 196.0, 220.0];
  const BATTLE_LEAD = [587.33, 0, 523.25, 587.33, 698.46, 0, 659.25, 587.33, 523.25, 0, 440, 523.25, 587.33, 659.25, 698.46, 880.0];

  function setMusicMode(mode) {
    if (musicMode === mode) return;
    musicMode = mode;
    if (musicInterval) {
      clearInterval(musicInterval);
      musicInterval = null;
    }
    if (mode === 'none') return;

    const stepMs = mode === 'menu' ? 245 : (mode === 'overtime' ? 168 : 205);
    musicInterval = setInterval(() => {
      if (!ctx || ctx.state !== 'running' || KA.SETTINGS.muted || KA.SETTINGS.musicVol <= 0.01) return;
      const i = musicStep % 16;

      if (mode === 'menu') {
        if (i % 4 === 0) playMusicDrum(true, 0.24);
        if (i % 4 === 2) playMusicDrum(false, 0.14);
        if (MENU_BASS[i]) playMusicTone(MENU_BASS[i], 0.22, 'triangle', 0.2, 650);
        if (MENU_LEAD[i]) playMusicTone(MENU_LEAD[i], 0.24, 'triangle', 0.11, 1800);
      } else {
        // Battle / Overtime arena groove
        if (i % 4 === 0 || i === 10 || (mode === 'overtime' && i % 2 === 0)) playMusicDrum(true, 0.30);
        if (i % 4 === 2 || (mode === 'overtime' && i % 4 === 3)) playMusicDrum(false, 0.20);
        if (BATTLE_BASS[i]) playMusicTone(BATTLE_BASS[i], 0.17, 'sawtooth', 0.16, 720);
        if (BATTLE_LEAD[i] && (i % 2 === 0 || mode === 'overtime')) {
          playMusicTone(BATTLE_LEAD[i], 0.16, 'square', 0.065, 1950);
        }
      }
      musicStep++;
    }, stepMs);
  }

  return {
    unlock: ensureContext,
    syncVolumes,
    updateMotionAudio,
    playHitBoom,
    playSoftBump,
    playBallClang,
    playWallThud,
    playDash,
    playWhipSnap,
    playAnchor,
    playParryStart,
    playParryStun,
    playCannonLaunch,
    playTurboSpin,
    playGhostWave,
    playEliminate,
    playCountdownTick,
    playRoundStart,
    playFanfare,
    playUiClick,
    playUiHover,
    playSkillPick,
    setMusicMode
  };
})();
