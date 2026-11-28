/* ==========================================================================
   KonkArena — Octagonal Arena Geometry & Overtime Wall-Shrinking System
   ========================================================================== */
window.KA = window.KA || {};

KA.Arena = class Arena {
  constructor(mapId = 'coliseum') {
    this.setMap(mapId);
    this.scale = 1.0;
    this.overtime = false;
    this.overtimeElapsed = 0;
  }

  setMap(mapId) {
    this.map = KA.CONFIG.MAPS[mapId] || KA.CONFIG.MAPS.coliseum;
    this.cx = this.map.cx;
    this.cy = this.map.cy;
    this.baseRx = this.map.rx;
    this.baseRy = this.map.ry;
    this.diagRatio = this.map.diagRatio;
    this.reset();
  }

  reset() {
    this.scale = 1.0;
    this.overtime = false;
    this.overtimeElapsed = 0;
  }

  update(dt, roundTimeLeft) {
    if (roundTimeLeft <= 0) {
      this.overtime = true;
      this.overtimeElapsed += dt;
      const t = Math.min(1, this.overtimeElapsed / KA.CONFIG.SHRINK_DURATION);
      // Smooth ease-in-out shrink from 1.0 down to MIN_ARENA_SCALE
      this.scale = 1.0 - (1.0 - KA.CONFIG.MIN_ARENA_SCALE) * t;
    } else {
      this.overtime = false;
      this.scale = 1.0;
    }
  }

  // Returns the 8 half-space planes of the current octagon:
  // Each plane: nx*(x - cx) + ny*(y - cy) <= dist
  getPlanes() {
    const rx = this.baseRx * this.scale;
    const ry = this.baseRy * this.scale;
    const invSqrt2 = Math.SQRT1_2;
    // Diagonal apothem scaled smoothly between rx and ry
    const dDiag = ((rx + ry) * 0.5) * this.diagRatio;

    return [
      { nx:  1, ny:  0, d: rx },
      { nx: -1, ny:  0, d: rx },
      { nx:  0, ny:  1, d: ry },
      { nx:  0, ny: -1, d: ry },
      { nx:  invSqrt2, ny:  invSqrt2, d: dDiag },
      { nx: -invSqrt2, ny:  invSqrt2, d: dDiag },
      { nx:  invSqrt2, ny: -invSqrt2, d: dDiag },
      { nx: -invSqrt2, ny: -invSqrt2, d: dDiag }
    ];
  }

  // Returns ordered 8 vertices of the current octagon (for rendering closing walls!)
  getVertices(scaleOverride = null) {
    const s = scaleOverride !== null ? scaleOverride : this.scale;
    const rx = this.baseRx * s;
    const ry = this.baseRy * s;
    const dDiag = ((rx + ry) * 0.5) * this.diagRatio;
    const s2 = Math.SQRT2;
    // Intersection of axis planes with diagonal planes:
    // x = rx, (x + y)/sqrt2 = dDiag => y = dDiag*sqrt2 - rx
    const cutY = Math.max(10, Math.min(ry * 0.92, dDiag * s2 - rx));
    const cutX = Math.max(10, Math.min(rx * 0.92, dDiag * s2 - ry));

    const cx = this.cx, cy = this.cy;
    return [
      { x: cx - cutX, y: cy - ry },
      { x: cx + cutX, y: cy - ry },
      { x: cx + rx,   y: cy - cutY },
      { x: cx + rx,   y: cy + cutY },
      { x: cx + cutX, y: cy + ry },
      { x: cx - cutX, y: cy + ry },
      { x: cx - rx,   y: cy + cutY },
      { x: cx - rx,   y: cy - cutY }
    ];
  }

  // Clamp a circular entity inside the octagon.
  // Returns { hit, x, y, nx, ny, penetration } where (nx, ny) points INWARD.
  resolveCircle(x, y, radius) {
    const planes = this.getPlanes();
    let px = x;
    let py = y;
    let hit = false;
    let totalNx = 0;
    let totalNy = 0;
    let maxPen = 0;

    for (let i = 0; i < planes.length; i++) {
      const p = planes[i];
      const dist = (px - this.cx) * p.nx + (py - this.cy) * p.ny;
      const limit = p.d - radius;
      if (dist > limit) {
        const pen = dist - limit;
        px -= p.nx * pen;
        py -= p.ny * pen;
        hit = true;
        totalNx -= p.nx;
        totalNy -= p.ny;
        if (pen > maxPen) maxPen = pen;
      }
    }

    if (hit) {
      const len = Math.hypot(totalNx, totalNy) || 1;
      return { hit: true, x: px, y: py, nx: totalNx / len, ny: totalNy / len, penetration: maxPen };
    }
    return { hit: false, x: px, y: py, nx: 0, ny: 0, penetration: 0 };
  }

  getSpawnPositions(count) {
    const spawns = [];
    const rx = this.baseRx * 0.62;
    const ry = this.baseRy * 0.62;
    const offset = -Math.PI / 2 + (Math.random() - 0.5) * 0.4;
    for (let i = 0; i < count; i++) {
      const ang = offset + (i / count) * Math.PI * 2;
      spawns.push({
        x: this.cx + Math.cos(ang) * rx,
        y: this.cy + Math.sin(ang) * ry,
        angle: ang + Math.PI
      });
    }
    return spawns;
  }
};
