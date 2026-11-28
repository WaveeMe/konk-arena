window.RB = window.RB || {};

RB.Audio = (() => {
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

    playBolt: () => tone('triangle', 560, 210, 0.1, 0.12),
    playSword: () => {
      noise('highpass', 1800, 620, 0.1, 0.14);
      tone('triangle', 680, 280, 0.08, 0.09);
    },
    playAxe: () => {
      noise('bandpass', 720, 190, 0.17, 0.22);
      tone('sawtooth', 260, 95, 0.15, 0.13);
    },
    playSpear: () => {
      noise('highpass', 2400, 900, 0.09, 0.16);
      tone('sine', 840, 360, 0.09, 0.12);
    },
    playHammerSlam: () => {
      tone('sine', 130, 32, 0.34, 0.34);
      noise('lowpass', 780, 110, 0.28, 0.28);
      tone('triangle', 220, 58, 0.2, 0.16);
    },
    playClash: () => {
      tone('triangle', 1480, 920, 0.16, 0.18);
      tone('sine', 2240, 1680, 0.18, 0.14, 0.01);
      noise('highpass', 3000, 1200, 0.08, 0.12);
    },
    playTopClash: (intensity = 0.5) => {
      const k = Math.max(0.18, Math.min(1, intensity));
      // 1. Crisp forged-steel Beyblade harmonic ring ("ДЗЫЫЫНЬ!")
      tone('triangle', 1080 + k * 950, 520 + k * 300, 0.14 + k * 0.18, 0.12 + k * 0.16);
      tone('sine', 1960 + k * 1100, 1340 + k * 560, 0.16 + k * 0.16, 0.08 + k * 0.11, 0.008);
      tone('sine', 2840 + k * 900, 2100, 0.11 + k * 0.1, 0.05 + k * 0.07, 0.015);
      // 2. Crunchy metallic spark snap
      noise('highpass', 2400 - k * 800, 900, 0.08 + k * 0.08, 0.08 + k * 0.16);
      // 3. Chest-thumping sub-bass punch on solid/mega hits!
      if (k > 0.35) {
        tone('sine', 190 + k * 40, 36, 0.22 + k * 0.14, 0.16 + k * 0.22);
        tone('triangle', 110, 42, 0.18, 0.14 * k);
      }
    },
    playPinball: () => {
      tone('sine', 680, 1620, 0.13, 0.18);
      tone('triangle', 1020, 2140, 0.12, 0.11, 0.02);
    },
    playDash: () => {
      noise('bandpass', 1400, 320, 0.18, 0.22);
      tone('sine', 280, 580, 0.12, 0.13);
    },
    playWave: () => {
      tone('sine', 240, 80, 0.22, 0.2);
      noise('lowpass', 1400, 240, 0.18, 0.14);
    },
    playMirror: () => {
      tone('sine', 640, 1280, 0.12, 0.13);
      tone('triangle', 960, 1600, 0.14, 0.08, 0.03);
    },
    playReflect: () => {
      tone('sawtooth', 720, 1520, 0.16, 0.16);
      tone('sine', 1200, 2100, 0.18, 0.12, 0.02);
    },
    playSwap: () => {
      tone('sine', 300, 980, 0.14, 0.16);
      tone('sine', 980, 320, 0.14, 0.14, 0.09);
    },
    playBlink: () => {
      tone('square', 920, 320, 0.09, 0.1);
      tone('sine', 420, 1340, 0.12, 0.13, 0.03);
    },
    playHook: () => tone('sawtooth', 420, 740, 0.12, 0.12),
    playGravThrow: () => tone('sine', 280, 110, 0.22, 0.14),
    playExplosion: () => {
      tone('sine', 150, 34, 0.34, 0.28);
      noise('lowpass', 950, 140, 0.3, 0.24);
    },
    playHit: (heavy) => {
      tone('triangle', heavy ? 220 : 320, 70, 0.12, heavy ? 0.22 : 0.14);
      noise('bandpass', 900, 300, 0.08, heavy ? 0.16 : 0.09);
    },
    playRicochet: () => tone('sine', 820, 1380, 0.08, 0.12),
    playJumpPad: () => {
      tone('sine', 240, 880, 0.2, 0.18);
      tone('triangle', 360, 1100, 0.18, 0.1, 0.03);
    },
    playPillarBreak: () => {
      tone('sawtooth', 120, 42, 0.28, 0.24);
      noise('lowpass', 720, 110, 0.28, 0.26);
    },
    playRune: () => {
      tone('sine', 520, 780, 0.12, 0.14);
      tone('sine', 780, 1180, 0.18, 0.14, 0.08);
    },
    playGhostGust: () => noise('bandpass', 620, 260, 0.2, 0.11),
    playKill: () => {
      tone('sine', 175, 32, 0.42, 0.34);
      noise('lowpass', 1200, 120, 0.34, 0.24);
      tone('triangle', 440, 660, 0.14, 0.1, 0.05);
    },
    playCardPick: () => {
      tone('sine', 540, 810, 0.1, 0.14);
      tone('sine', 810, 1080, 0.14, 0.14, 0.06);
    },
    playRoundWin: () => {
      [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f * 1.02, 0.22, 0.13, i * 0.08));
    }
  };
})();
