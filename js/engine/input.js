/* ==========================================================================
   KonkArena — Canvas Input Manager (Screen -> Logical 1600x900 Coordinates)
   ========================================================================== */
window.KA = window.KA || {};

KA.Input = (() => {
  const state = {
    mouseX: 800,
    mouseY: 450,
    lmbDown: false,
    rmbDown: false,
    lmbPressed: false,
    rmbPressed: false,
    canvas: null,
    onEscape: null
  };

  function screenToCanvas(clientX, clientY) {
    const c = state.canvas;
    if (!c) return { x: 800, y: 450 };
    const rect = c.getBoundingClientRect();
    const cw = KA.CONFIG.CANVAS_W;
    const ch = KA.CONFIG.CANVAS_H;
    const targetAspect = cw / ch;
    const rectAspect = rect.width / rect.height;

    let drawW, drawH, offX, offY;
    if (rectAspect > targetAspect) {
      drawH = rect.height;
      drawW = drawH * targetAspect;
      offX = rect.left + (rect.width - drawW) * 0.5;
      offY = rect.top;
    } else {
      drawW = rect.width;
      drawH = drawW / targetAspect;
      offX = rect.left;
      offY = rect.top + (rect.height - drawH) * 0.5;
    }

    const x = ((clientX - offX) / drawW) * cw;
    const y = ((clientY - offY) / drawH) * ch;
    return {
      x: Math.max(0, Math.min(cw, x)),
      y: Math.max(0, Math.min(ch, y))
    };
  }

  function init(canvas, onEscape) {
    state.canvas = canvas;
    state.onEscape = onEscape;

    window.addEventListener('mousemove', (e) => {
      const pt = screenToCanvas(e.clientX, e.clientY);
      state.mouseX = pt.x;
      state.mouseY = pt.y;
    });

    canvas.addEventListener('mousedown', (e) => {
      KA.Audio.unlock();
      const pt = screenToCanvas(e.clientX, e.clientY);
      state.mouseX = pt.x;
      state.mouseY = pt.y;

      const swap = KA.SETTINGS.swapMouse;
      if (e.button === 0) {
        if (!swap) { state.lmbDown = true; state.lmbPressed = true; }
        else       { state.rmbDown = true; state.rmbPressed = true; }
      } else if (e.button === 2) {
        if (!swap) { state.rmbDown = true; state.rmbPressed = true; }
        else       { state.lmbDown = true; state.lmbPressed = true; }
      }
    });

    window.addEventListener('mouseup', (e) => {
      const swap = KA.SETTINGS.swapMouse;
      if (e.button === 0) {
        if (!swap) state.lmbDown = false;
        else       state.rmbDown = false;
      } else if (e.button === 2) {
        if (!swap) state.rmbDown = false;
        else       state.lmbDown = false;
      }
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && state.onEscape) {
        state.onEscape();
      }
      // Optional keyboard shortcuts Space = LMB, Shift/E = RMB for accessibility
      if (e.code === 'Space' && !e.repeat) {
        state.lmbDown = true;
        state.lmbPressed = true;
      }
      if ((e.code === 'ShiftLeft' || e.code === 'KeyE') && !e.repeat) {
        state.rmbDown = true;
        state.rmbPressed = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') state.lmbDown = false;
      if (e.code === 'ShiftLeft' || e.code === 'KeyE') state.rmbDown = false;
    });

    window.addEventListener('blur', () => {
      state.lmbDown = false;
      state.rmbDown = false;
    });
  }

  function consumeCommand(playerId, seq) {
    const cmd = {
      playerId,
      seq,
      mouseX: state.mouseX,
      mouseY: state.mouseY,
      lmbDown: state.lmbDown,
      rmbDown: state.rmbDown,
      lmbPressed: state.lmbPressed,
      rmbPressed: state.rmbPressed
    };
    state.lmbPressed = false;
    state.rmbPressed = false;
    return cmd;
  }

  return { init, consumeCommand, state };
})();
