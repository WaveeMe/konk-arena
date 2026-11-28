window.SD = window.SD || {};

SD.Audio = (() => {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(type, f1, f2, dur, vol, delay = 0) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.01);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(filterType, f1, f2, dur, vol, delay = 0) {
    const c = ensure();
    if (!c || !noiseBuf) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(f1, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.01);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  return {
    unlock: () => ensure(),
    setMuted: (m) => { muted = !!m; },
    isMuted: () => muted,

    // Razor Katana Iaido Dash-Slash ("SHING-WHOOSH!")
    playKatana: () => {
      noise('highpass', 2800, 680, 0.14, 0.22);
      tone('sine', 1750, 740, 0.12, 0.11);
      tone('triangle', 520, 180, 0.11, 0.1);
    },

    // Steel Shuriken throw
    playShuriken: () => {
      noise('bandpass', 3200, 1400, 0.08, 0.14);
      tone('triangle', 980, 420, 0.07, 0.09);
    },

    // Shuriken sticking into wood wall ("THWACK!")
    playWallStick: () => {
      tone('triangle', 260, 85, 0.06, 0.12);
      noise('bandpass', 900, 320, 0.045, 0.11);
    },

    // Parry stance activation (subtle steel chime)
    playParryReady: () => {
      tone('sine', 1240, 1680, 0.09, 0.08);
    },

    // ICONIC PARRY CLANG ("DZYYYYN!!")
    playParrySuccess: () => {
      tone('triangle', 1620, 1180, 0.28, 0.22);
      tone('sine', 2480, 2120, 0.32, 0.16, 0.01);
      tone('sine', 3320, 2900, 0.22, 0.1, 0.02);
      noise('highpass', 3400, 1400, 0.1, 0.16);
      tone('sine', 180, 48, 0.18, 0.2);
    },

    // Smoke bomb "POOF!"
    playSmoke: () => {
      tone('sine', 200, 60, 0.18, 0.16);
      noise('lowpass', 1400, 220, 0.34, 0.22);
    },

    // Clone substitution pop ("Kawarimi!")
    playClone: () => {
      tone('triangle', 480, 960, 0.08, 0.12);
      noise('bandpass', 1800, 500, 0.12, 0.14);
    },

    playClonePoof: () => {
      tone('sine', 520, 160, 0.14, 0.16);
      noise('bandpass', 1200, 300, 0.22, 0.18);
    },

    playBushRustle: () => {
      noise('bandpass', 2400, 1100, 0.11, 0.06);
    },

    // Non-lethal 1 HP slice
    playHit: () => {
      tone('sawtooth', 260, 75, 0.12, 0.18);
      noise('bandpass', 1500, 450, 0.11, 0.18);
    },

    // Lethal 2 HP / Stealth Execution Cut!
    playKill: (stealth) => {
      tone('sine', stealth ? 190 : 150, 30, 0.38, 0.34);
      noise('highpass', 2200, 400, 0.22, 0.24);
      if (stealth) {
        tone('sine', 1480, 1980, 0.26, 0.12, 0.03);
      } else {
        tone('triangle', 440, 220, 0.18, 0.12, 0.02);
      }
    },

    playRoundWin: () => {
      // Pentatonic Japanese shamisen/koto-style win chime!
      [440, 587, 659, 880].forEach((f, i) => tone('triangle', f, f * 1.01, 0.28, 0.12, i * 0.09));
    }
  };
})();
