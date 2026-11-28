window.TIO = window.TIO || {};

TIO.Audio = (() => {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // Pre-build 0.5s white noise buffer
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensure();
  }

  function setMuted(m) {
    muted = !!m;
  }

  function isMuted() {
    return muted;
  }

  function playHarpoonFire() {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.11);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  function playLatch(isPlayer) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = isPlayer ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(isPlayer ? 420 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(isPlayer ? 760 : 520, now + 0.065);
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  function playRelease(fast) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fast ? 340 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(fast ? 780 : 160, now + 0.12);
    g.gain.setValueAtTime(fast ? 0.14 : 0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  function playBoost() {
    const c = ensure();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.22);
    filter.Q.value = 1.4;
    const g = c.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + 0.24);
  }

  function playOrb() {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.09);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  function playBump(intensity = 0.5) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + intensity * 120, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    g.gain.setValueAtTime(Math.min(0.18, 0.05 + intensity * 0.13), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  function playChainsawIgnite() {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.18);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  function playKill(type) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;

    // Deep boom
    const sub = c.createOscillator();
    const subG = c.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(type === 'chainsaw' ? 210 : 140, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    subG.gain.setValueAtTime(0.32, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    sub.connect(subG).connect(c.destination);
    sub.start(now);
    sub.stop(now + 0.37);

    // Electric crunch / noise burst
    if (noiseBuf) {
      const n = c.createBufferSource();
      n.buffer = noiseBuf;
      const filt = c.createBiquadFilter();
      filt.type = type === 'chainsaw' ? 'highpass' : 'lowpass';
      filt.frequency.setValueAtTime(type === 'chainsaw' ? 1400 : 850, now);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.24, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      n.connect(filt).connect(ng).connect(c.destination);
      n.start(now);
      n.stop(now + 0.24);
    }

    // Extra plasma zap chord for Chainsaw kill
    if (type === 'chainsaw') {
      [520, 780, 1040].forEach((freq, idx) => {
        const o = c.createOscillator();
        const og = c.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(freq, now + idx * 0.03);
        o.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.22);
        og.gain.setValueAtTime(0.08, now + idx * 0.03);
        og.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        o.connect(og).connect(c.destination);
        o.start(now + idx * 0.03);
        o.stop(now + 0.26);
      });
    }
  }

  return {
    unlock,
    setMuted,
    isMuted,
    playHarpoonFire,
    playLatch,
    playRelease,
    playBoost,
    playOrb,
    playBump,
    playChainsawIgnite,
    playKill
  };
})();
