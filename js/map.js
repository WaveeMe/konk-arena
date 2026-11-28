window.SD = window.SD || {};

SD.Map = (() => {
  const C = SD.Config;

  function createMap() {
    const W = C.MAP_W;
    const H = C.MAP_H;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const T = 34; // wall thickness

    const walls = [
      // Outer dojo courtyard boundary walls
      { x: 0, y: 0, w: W, h: T },
      { x: 0, y: H - T, w: W, h: T },
      { x: 0, y: T, w: T, h: H - T * 2 },
      { x: W - T, y: T, w: T, h: H - T * 2 },

      // Central Shrine 4 Corner L-Walls (open courtyard in middle with 4 wide entries!)
      { x: cx - 230, y: cy - 210, w: 135, h: T },
      { x: cx - 230, y: cy - 210, w: T, h: 120 },

      { x: cx + 95, y: cy - 210, w: 135, h: T },
      { x: cx + 230 - T, y: cy - 210, w: T, h: 120 },

      { x: cx - 230, y: cy + 210 - T, w: 135, h: T },
      { x: cx - 230, y: cy + 90, w: T, h: 120 },

      { x: cx + 95, y: cy + 210 - T, w: 135, h: T },
      { x: cx + 230 - T, y: cy + 90, w: T, h: 120 },

      // West & East Side Pavilions (corridor corners for flanking!)
      { x: 310, y: cy - 250, w: T, h: 200 },
      { x: 310, y: cy + 50, w: T, h: 200 },
      { x: 310, y: cy - 250, w: 165, h: T },
      { x: 310, y: cy + 250 - T, w: 165, h: T },

      { x: W - 310 - T, y: cy - 250, w: T, h: 200 },
      { x: W - 310 - T, y: cy + 50, w: T, h: 200 },
      { x: W - 310 - 165, y: cy - 250, w: 165, h: T },
      { x: W - 310 - 165, y: cy + 250 - T, w: 165, h: T },

      // North & South Garden Dividers
      { x: cx - 340, y: 215, w: 230, h: T },
      { x: cx + 110, y: 215, w: 230, h: T },
      { x: cx - 340, y: H - 215 - T, w: 230, h: T },
      { x: cx + 110, y: H - 215 - T, w: 230, h: T },

      // 4 Outer Corner Pillars (great ambush peek spots!)
      { x: 240, y: 230, w: 72, h: 72 },
      { x: W - 312, y: 230, w: 72, h: 72 },
      { x: 240, y: H - 302, w: 72, h: 72 },
      { x: W - 312, y: H - 302, w: 72, h: 72 },

      // Mid-lane Cover Blocks
      { x: cx - 535, y: cy - 32, w: 68, h: 64 },
      { x: cx + 467, y: cy - 32, w: 68, h: 64 }
    ];

    // 16 Bamboo Stealth Bushes placed strategically around corners, flanks, and center approaches!
    const bushes = [
      // Around central courtyard
      { x: cx - 335, y: cy - 150, r: 66 },
      { x: cx + 335, y: cy - 150, r: 66 },
      { x: cx - 335, y: cy + 150, r: 66 },
      { x: cx + 335, y: cy + 150, r: 66 },

      // North & South ambush thickets
      { x: cx, y: 315, r: 74 },
      { x: cx, y: H - 315, r: 74 },
      { x: cx - 455, y: 140, r: 64 },
      { x: cx + 455, y: 140, r: 64 },
      { x: cx - 455, y: H - 140, r: 64 },
      { x: cx + 455, y: H - 140, r: 64 },

      // West & East pavilion flank bushes
      { x: 165, y: cy, r: 72 },
      { x: W - 165, y: cy, r: 72 },
      { x: 485, y: cy - 340, r: 64 },
      { x: W - 485, y: cy - 340, r: 64 },
      { x: 485, y: cy + 340, r: 64 },
      { x: W - 485, y: cy + 340, r: 64 }
    ].map((b, i) => ({
      ...b,
      id: i,
      rustle: 0,
      seed: i * 17.3 + 5
    }));

    // Warm paper lanterns mounted at key corners
    const lanterns = [
      { x: cx - 230, y: cy - 210 },
      { x: cx + 230, y: cy - 210 },
      { x: cx - 230, y: cy + 210 },
      { x: cx + 230, y: cy + 210 },
      { x: 475, y: cy - 233 },
      { x: 475, y: cy + 233 },
      { x: W - 475, y: cy - 233 },
      { x: W - 475, y: cy + 233 },
      { x: cx, y: 232 },
      { x: cx, y: H - 232 }
    ];

    // Safe spawn points spread across the dojo garden
    const spawns = [
      { x: 170, y: 160 },
      { x: W - 170, y: 160 },
      { x: 170, y: H - 160 },
      { x: W - 170, y: H - 160 },
      { x: cx, y: 120 },
      { x: cx, y: H - 120 },
      { x: 410, y: cy },
      { x: W - 410, y: cy }
    ];

    return { W, H, cx, cy, walls, bushes, lanterns, spawns };
  }

  function resolveCircleWalls(x, y, r, map) {
    let nx = x, ny = y;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < map.walls.length; i++) {
        const w = map.walls[i];
        const nearX = Math.max(w.x, Math.min(nx, w.x + w.w));
        const nearY = Math.max(w.y, Math.min(ny, w.y + w.h));
        const dx = nx - nearX;
        const dy = ny - nearY;
        const dSq = dx * dx + dy * dy;
        if (dSq < r * r) {
          if (dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            const push = r - d;
            nx += (dx / d) * push;
            ny += (dy / d) * push;
          } else {
            // Inside rect: push out along shortest axis
            const left = nx - w.x;
            const right = w.x + w.w - nx;
            const top = ny - w.y;
            const bottom = w.y + w.h - ny;
            const m = Math.min(left, right, top, bottom);
            if (m === left) nx = w.x - r;
            else if (m === right) nx = w.x + w.w + r;
            else if (m === top) ny = w.y - r;
            else ny = w.y + w.h + r;
          }
        }
      }
    }
    return { x: nx, y: ny };
  }

  // Liang-Barsky segment vs AABB intersection; returns entry t in [0, 1] or null
  function segmentRectHitT(x1, y1, x2, y2, rect) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    let t0 = 0, t1 = 1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - rect.x, rect.x + rect.w - x1, y1 - rect.y, rect.y + rect.h - y1];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-8) {
        if (q[i] < 0) return null;
      } else {
        const t = q[i] / p[i];
        if (p[i] < 0) {
          if (t > t1) return null;
          if (t > t0) t0 = t;
        } else {
          if (t < t0) return null;
          if (t < t1) t1 = t;
        }
      }
    }
    return t0 <= t1 ? t0 : null;
  }

  function hasLineOfSight(x1, y1, x2, y2, map) {
    for (let i = 0; i < map.walls.length; i++) {
      if (segmentRectHitT(x1, y1, x2, y2, map.walls[i]) !== null) return false;
    }
    return true;
  }

  function raycastWalls(x1, y1, x2, y2, map) {
    let bestT = 1;
    let hit = false;
    for (let i = 0; i < map.walls.length; i++) {
      const t = segmentRectHitT(x1, y1, x2, y2, map.walls[i]);
      if (t !== null && t < bestT) {
        bestT = t;
        hit = true;
      }
    }
    return {
      hit,
      t: bestT,
      x: x1 + (x2 - x1) * bestT,
      y: y1 + (y2 - y1) * bestT
    };
  }

  function getBushAt(x, y, map) {
    for (let i = 0; i < map.bushes.length; i++) {
      const b = map.bushes[i];
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy <= b.r * b.r) return b;
    }
    return null;
  }

  return {
    createMap,
    resolveCircleWalls,
    hasLineOfSight,
    raycastWalls,
    getBushAt
  };
})();
