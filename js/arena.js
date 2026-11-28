window.RB = window.RB || {};

RB.Arena = (() => {
  const C = RB.Config;

  function createArena() {
    // Pick a random focal point for this round's collapse!
    const focusAng = Math.random() * Math.PI * 2;
    const focusDist = 180 + Math.random() * 340;
    const collapseX = Math.cos(focusAng) * focusDist;
    const collapseY = Math.sin(focusAng) * focusDist;

    const arena = {
      x: 0,
      y: 0,
      radius: C.ISLAND_RADIUS,
      collapseX,
      collapseY,
      collapsing: false,
      obelisk: {
        x: 0,
        y: 0,
        r: 48,
        timer: 6.5, // first rune spawns quickly so center fights start early!
        interval: C.OBELISK_INTERVAL
      },
      runes: [],
      pillars: [],
      jumpPads: []
    };

    // 1. Destructible Pillars (4 inner + 8 outer)
    let pid = 0;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      arena.pillars.push({
        id: 'pil_' + (pid++),
        x: Math.cos(a) * 355,
        y: Math.sin(a) * 355,
        r: 42,
        hp: 3,
        maxHp: 3,
        alive: true
      });
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.16;
      const dist = i % 2 === 0 ? 740 : 860;
      arena.pillars.push({
        id: 'pil_' + (pid++),
        x: Math.cos(a) * dist,
        y: Math.sin(a) * dist,
        r: 46,
        hp: 3,
        maxHp: 3,
        alive: true
      });
    }

    // 2. Energy Jump Pads (4 directional launchers launching across the island!)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const px = Math.cos(a) * 620;
      const py = Math.sin(a) * 620;
      // Launch inward + slightly clockwise across the map
      const launchAng = a + Math.PI + 0.42;
      arena.jumpPads.push({
        id: 'pad_' + i,
        x: px,
        y: py,
        r: 44,
        dirX: Math.cos(launchAng),
        dirY: Math.sin(launchAng),
        power: 980,
        flash: 0
      });
    }

    return arena;
  }

  function isOnIce(arena, x, y) {
    const dist = Math.hypot(x, y);
    if (dist < 170 || dist > C.ISLAND_RADIUS) return false;
    const ang = Math.atan2(y, x);
    return ang >= C.ICE_ANGLE_START && ang <= C.ICE_ANGLE_END;
  }

  function isOnIsland(arena, x, y) {
    const dx = x - arena.x;
    const dy = y - arena.y;
    return dx * dx + dy * dy <= arena.radius * arena.radius;
  }

  function updateArena(arena, roundTime, dt, events) {
    // 1. Dynamic island collapse toward random focal point
    if (roundTime >= C.COLLAPSE_DELAY && arena.radius > C.MIN_ISLAND_RADIUS) {
      if (!arena.collapsing) {
        arena.collapsing = true;
        events.push({ type: 'collapse_start' });
      }
      const prevR = arena.radius;
      arena.radius = Math.max(C.MIN_ISLAND_RADIUS, arena.radius - C.COLLAPSE_SPEED * dt);
      const shrinkStep = prevR - arena.radius;
      const remaining = Math.max(1, prevR - C.MIN_ISLAND_RADIUS);
      const frac = Math.min(1, shrinkStep / remaining);
      arena.x += (arena.collapseX - arena.x) * frac;
      arena.y += (arena.collapseY - arena.y) * frac;
    }

    // 2. Jump pad flash decay
    for (const pad of arena.jumpPads) {
      if (pad.flash > 0) pad.flash = Math.max(0, pad.flash - dt * 3);
    }

    // 3. Central Obelisk Rune Spawner (only if obelisk is still inside safe island)
    if (isOnIsland(arena, 0, 0) && arena.runes.length < 2) {
      arena.obelisk.timer -= dt;
      if (arena.obelisk.timer <= 0) {
        arena.obelisk.timer = arena.obelisk.interval;
        const types = ['overdrive', 'cool', 'overdrive'];
        const kind = types[Math.floor(Math.random() * types.length)];
        const ang = Math.random() * Math.PI * 2;
        const r = 108;
        const rx = Math.cos(ang) * r;
        const ry = Math.sin(ang) * r;
        arena.runes.push({
          id: 'rune_' + Math.random().toString(36).slice(2, 7),
          kind, // 'overdrive' | 'cool'
          x: rx,
          y: ry,
          r: 18,
          pulse: 0
        });
        events.push({ type: 'rune_spawn', kind, x: rx, y: ry });
      }
    }

    for (const rn of arena.runes) {
      rn.pulse += dt * 5;
    }
  }

  return {
    createArena,
    isOnIce,
    isOnIsland,
    updateArena
  };
})();
