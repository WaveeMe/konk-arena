/* ==========================================================================
   KonkArena: Gladiator Blitz — Main Application Bootstrap & Fixed-Step Loop
   ========================================================================== */
window.KA = window.KA || {};

(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // Preload all hand-painted arenas, sprites, balls & icons
  KA.Renderer.preloadAssets();

  // Initialize Input & UI
  KA.Input.init(canvas, () => {
    KA.Match.togglePause();
  });
  KA.UI.init();

  // Fixed 60Hz physics accumulator for rock-solid Verlet chain stability on 60/120/144Hz monitors!
  const FIXED_DT = KA.CONFIG.FIXED_DT;
  let lastTime = performance.now();
  let accum = 0;

  function loop(now) {
    const frameDt = Math.min(0.06, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accum += frameDt;

    while (accum >= FIXED_DT) {
      KA.Match.step(FIXED_DT);
      accum -= FIXED_DT;
    }

    KA.Match.render(ctx);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
