window.RB = window.RB || {};

RB.Renderer = (() => {
  const C = RB.Config;

  const embers = [];
  for (let i = 0; i < 120; i++) {
    embers.push({
      x: (Math.random() - 0.5) * 3400,
      y: (Math.random() - 0.5) * 3400,
      r: 1.2 + Math.random() * 2.6,
      sp: 12 + Math.random() * 28,
      phase: Math.random() * 6.28
    });
  }

  const particles = [];
  const floatTexts = [];
  const cam = { x: 0, y: 0, zoom: 0.88, shake: 0 };

  function addShake(amount) {
    cam.shake = Math.min(28, cam.shake + amount);
  }

  function spawnParticles(x, y, color, count, minSp, maxSp, minR, maxR, life) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = minSp + Math.random() * (maxSp - minSp);
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: minR + Math.random() * (maxR - minR),
        color,
        life: life * (0.65 + Math.random() * 0.5),
        maxLife: life
      });
    }
  }

  function addFloatText(x, y, text, color = '#fde047', size = 18) {
    floatTexts.push({ x, y, vy: -64, text, color, size, life: 1.0, maxLife: 1.0 });
  }

  function updateEffects(dt) {
    cam.shake = Math.max(0, cam.shake - dt * 44);
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.91, dt * 60);
      pt.vy *= Math.pow(0.91, dt * 60);
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }
  }

  function screenToWorld(sx, sy, canvas) {
    return {
      x: cam.x + (sx - canvas.width * 0.5) / cam.zoom,
      y: cam.y + (sy - canvas.height * 0.5) / cam.zoom
    };
  }

  function updateCamera(match, localPlayer, dt, isMenu) {
    if (isMenu) {
      const t = match.time * 0.16;
      cam.x += (Math.cos(t) * 280 - cam.x) * Math.min(1, dt * 3);
      cam.y += (Math.sin(t * 0.75) * 220 - cam.y) * Math.min(1, dt * 3);
      cam.zoom += (0.72 - cam.zoom) * Math.min(1, dt * 3);
      return;
    }

    let tx = match.arena.x;
    let ty = match.arena.y;
    let targetZoom = 0.86;

    if (localPlayer && (localPlayer.alive || localPlayer.isGhost)) {
      tx = localPlayer.x + localPlayer.vx * 0.1;
      ty = localPlayer.y + localPlayer.vy * 0.1;
      const spd = Math.hypot(localPlayer.vx, localPlayer.vy);
      targetZoom = (localPlayer.isGhost ? 0.76 : 0.9) - Math.min(0.18, spd / 4200);
    } else {
      const alive = match.players.find(p => p.alive);
      if (alive) { tx = alive.x; ty = alive.y; }
      targetZoom = 0.78;
    }

    cam.x += (tx - cam.x) * Math.min(1, dt * 7.5);
    cam.y += (ty - cam.y) * Math.min(1, dt * 7.5);
    cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 4.5);
  }

  function draw(ctx, canvas, match, localPlayer, isMenu) {
    const w = canvas.width;
    const h = canvas.height;

    // 1. Molten Lava Ocean Backdrop
    const lavaGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    lavaGrad.addColorStop(0, '#3a110c');
    lavaGrad.addColorStop(0.55, '#200909');
    lavaGrad.addColorStop(1, '#100408');
    ctx.fillStyle = lavaGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    const sx = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    const sy = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    ctx.translate(w * 0.5 + sx, h * 0.5 + sy);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // Animated magma cracks & drifting embers in lava
    drawLavaEmbers(ctx, match);

    // Floating Island Platform + Biomes
    drawIsland(ctx, match);

    // Jump Pads
    drawJumpPads(ctx, match);

    // Central Obelisk & Runes
    drawObeliskAndRunes(ctx, match);

    // Destructible Pillars
    drawPillars(ctx, match);

    // Dash Mines & Gravity Bombs
    drawMinesAndBombs(ctx, match);

    // Effects (Shockwave rings, Swap/Blink/Hook beams)
    drawEffects(ctx, match);

    // Projectiles
    drawProjectiles(ctx, match);

    // Players (alive first, ghosts translucent on top)
    for (const p of match.players) {
      if (p.alive) drawPlayer(ctx, match, p, localPlayer);
    }
    for (const p of match.players) {
      if (!p.alive && p.isGhost) drawGhost(ctx, match, p, localPlayer);
    }

    // Particles
    for (const pt of particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating Popups
    ctx.textAlign = 'center';
    for (const ft of floatTexts) {
      const a = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = a;
      ctx.font = `900 ${ft.size}px "Exo 2", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10, 4, 14, 0.88)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    if (!isMenu) {
      drawMinimap(ctx, canvas, match, localPlayer);
    }
  }

  function drawLavaEmbers(ctx, match) {
    const t = match.time;
    ctx.save();
    for (const e of embers) {
      const x = e.x + Math.sin(t * 0.7 + e.phase) * 28;
      const y = e.y + Math.cos(t * 0.5 + e.phase) * 28;
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.2 + e.phase));
      ctx.fillStyle = `rgba(251, 146, 60, ${0.22 + pulse * 0.45})`;
      ctx.beginPath();
      ctx.arc(x, y, e.r * (0.8 + pulse * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawIsland(ctx, match) {
    const ar = match.arena;
    ctx.save();

    // Molten cliff drop-shadow beneath floating island
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 45;
    ctx.fillStyle = '#1b142c';
    ctx.beginPath();
    ctx.arc(ar.x, ar.y, ar.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Clip interior of floating island
    ctx.save();
    ctx.beginPath();
    ctx.arc(ar.x, ar.y, ar.radius, 0, Math.PI * 2);
    ctx.clip();

    // Stone floor radial gradient
    const floorGrad = ctx.createRadialGradient(0, 0, 50, 0, 0, C.ISLAND_RADIUS);
    floorGrad.addColorStop(0, '#2a2242');
    floorGrad.addColorStop(0.55, '#1d1730');
    floorGrad.addColorStop(1, '#141024');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(ar.x - ar.radius - 10, ar.y - ar.radius - 10, ar.radius * 2 + 20, ar.radius * 2 + 20);

    // ❄️ ICE SECTOR WEDGE (NW Glacier Biome!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, C.ISLAND_RADIUS + 10, C.ICE_ANGLE_START, C.ICE_ANGLE_END);
    ctx.closePath();
    const iceGrad = ctx.createRadialGradient(-280, -320, 60, -280, -320, 920);
    iceGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    iceGrad.addColorStop(0.65, 'rgba(14, 165, 233, 0.22)');
    iceGrad.addColorStop(1, 'rgba(186, 230, 253, 0.14)');
    ctx.fillStyle = iceGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Frost label in Ice sector
    ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.font = '900 22px "Exo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('❄️ ЛЕДЯНОЙ СЕКТОР', -420, -490);
    ctx.restore();

    // Subtle stone grid & concentric rune circles
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.08)';
    ctx.lineWidth = 1.5;
    const step = 120;
    ctx.beginPath();
    for (let x = -1200; x <= 1200; x += step) {
      ctx.moveTo(x, -1200); ctx.lineTo(x, 1200);
    }
    for (let y = -1200; y <= 1200; y += step) {
      ctx.moveTo(-1200, y); ctx.lineTo(1200, y);
    }
    ctx.stroke();

    [260, 560, 880].forEach(rad => {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.12)';
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.stroke();
    });

    // If collapsing, show safe final focal circle subtly
    if (ar.collapsing) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(ar.collapseX, ar.collapseY, C.MIN_ISLAND_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore(); // end clip

    // Glowing fiery rim of island (pulses faster during collapse!)
    const pulse = 0.65 + 0.35 * Math.sin(match.time * (ar.collapsing ? 9 : 3.5));
    ctx.strokeStyle = ar.collapsing
      ? `rgba(244, 63, 94, ${0.65 + pulse * 0.35})`
      : `rgba(251, 146, 60, ${0.45 + pulse * 0.35})`;
    ctx.lineWidth = ar.collapsing ? 10 : 7;
    ctx.shadowColor = ar.collapsing ? '#f43f5e' : '#f97316';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(ar.x, ar.y, ar.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  function drawJumpPads(ctx, match) {
    for (const pad of match.arena.jumpPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);

      const glow = pad.flash > 0 ? 28 : 14;
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = glow;

      ctx.fillStyle = pad.flash > 0 ? 'rgba(103, 232, 249, 0.55)' : 'rgba(34, 211, 238, 0.2)';
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, pad.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Animated directional chevrons
      const ang = Math.atan2(pad.dirY, pad.dirX);
      ctx.rotate(ang);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const anim = (match.time * 24) % 16;
      for (let i = -1; i <= 1; i++) {
        const ox = i * 13 + anim - 8;
        ctx.globalAlpha = Math.max(0.2, 1 - Math.abs(ox) / 28);
        ctx.beginPath();
        ctx.moveTo(ox - 7, -11);
        ctx.lineTo(ox + 4, 0);
        ctx.lineTo(ox - 7, 11);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function drawObeliskAndRunes(ctx, match) {
    const ob = match.arena.obelisk;
    ctx.save();
    ctx.translate(ob.x, ob.y);

    // Charge ring on floor showing next rune spawn!
    const prog = 1 - Math.max(0, ob.timer / ob.interval);
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.22)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, ob.r + 22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, ob.r + 22, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
    ctx.stroke();

    // Octagonal monolith body
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#2e1065';
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 3;
    drawOctagon(ctx, ob.r);
    ctx.fill();
    ctx.stroke();

    // Glowing rune crystal core
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, 12 + Math.sin(match.time * 5) * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Spawned Collectible Runes
    for (const rn of match.arena.runes) {
      ctx.save();
      ctx.translate(rn.x, rn.y);
      const isOver = rn.kind === 'overdrive';
      const col = isOver ? '#fb923c' : '#22d3ee';
      const p = 0.88 + 0.16 * Math.sin(match.time * 6 + rn.pulse);

      ctx.shadowColor = col;
      ctx.shadowBlur = 20;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(0, 0, rn.r * p, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isOver ? '🔥' : '❄️', 0, 1);

      ctx.font = '800 11px "Exo 2", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(isOver ? 'СИЛА' : 'ОХЛАЖД.', 0, rn.r + 14);
      ctx.restore();
    }
  }

  function drawOctagon(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawPillars(ctx, match) {
    for (const pil of match.arena.pillars) {
      if (!pil.alive) continue;
      ctx.save();
      ctx.translate(pil.x, pil.y);

      // Pillar shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.arc(6, 8, pil.r, 0, Math.PI * 2);
      ctx.fill();

      // Pillar stone octagon
      const grad = ctx.createRadialGradient(-10, -10, 4, 0, 0, pil.r);
      grad.addColorStop(0, '#64748b');
      grad.addColorStop(0.65, '#334155');
      grad.addColorStop(1, '#1e293b');
      ctx.fillStyle = grad;
      ctx.strokeStyle = pil.hp === 1 ? '#fb923c' : '#94a3b8';
      ctx.lineWidth = 3;
      drawOctagon(ctx, pil.r);
      ctx.fill();
      ctx.stroke();

      // Cracks when damaged!
      if (pil.hp < pil.maxHp) {
        ctx.strokeStyle = pil.hp === 1 ? '#fde047' : '#cbd5e1';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-pil.r * 0.55, -pil.r * 0.25);
        ctx.lineTo(0, 4);
        ctx.lineTo(pil.r * 0.5, -pil.r * 0.35);
        if (pil.hp === 1) {
          ctx.moveTo(0, 4);
          ctx.lineTo(-pil.r * 0.2, pil.r * 0.6);
          ctx.moveTo(0, 4);
          ctx.lineTo(pil.r * 0.45, pil.r * 0.45);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawMinesAndBombs(ctx, match) {
    // Dash Mines
    for (const mn of match.mines) {
      ctx.save();
      ctx.translate(mn.x, mn.y);
      const armed = mn.armTimer <= 0;
      const blink = armed && Math.sin(match.time * 16) > 0;
      ctx.strokeStyle = armed ? 'rgba(249, 115, 22, 0.45)' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = blink ? '#fde047' : mn.color;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = armed ? 14 : 4;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Gravity Bombs (swirling purple singularity!)
    for (const gb of match.gravBombs) {
      ctx.save();
      ctx.translate(gb.x, gb.y);
      const frac = 1 - Math.max(0, gb.timer / (gb.maxTimer || 1.15));

      ctx.strokeStyle = `rgba(192, 132, 252, ${0.3 + frac * 0.5})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 8]);
      ctx.rotate(match.time * 6);
      ctx.beginPath();
      ctx.arc(0, 0, gb.pullRadius * (1 - frac * 0.35), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#090414';
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 15 + frac * 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEffects(ctx, match) {
    for (const ef of match.effects) {
      const a = Math.max(0, ef.life / (ef.maxLife || 0.3));
      ctx.save();
      ctx.globalAlpha = a;
      if (ef.type === 'ring') {
        const curR = ef.r * (1.05 - a * 0.55);
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 6 * a + 2;
        ctx.shadowColor = ef.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, curR, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ef.type === 'beam') {
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 10 * a + 2;
        ctx.lineCap = 'round';
        ctx.shadowColor = ef.color;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(ef.ax, ef.ay);
        ctx.lineTo(ef.bx, ef.by);
        ctx.stroke();
      } else if (ef.type === 'slash') {
        // Luminous crescent weapon swipe arc!
        const startA = ef.ang - ef.arc * 0.5;
        const endA = ef.ang + ef.arc * 0.5;
        ctx.shadowColor = ef.color;
        ctx.shadowBlur = 20;
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 22 * a + 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * 0.86, startA, endA);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6 * a + 1.5;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r * 0.94, startA, endA);
        ctx.stroke();
      } else if (ef.type === 'thrust') {
        // Sharp Spear piercing lance streak!
        ctx.shadowColor = ef.color;
        ctx.shadowBlur = 20;
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = (ef.width || 24) * 0.65 * a + 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ef.ax, ef.ay);
        ctx.lineTo(ef.bx, ef.by);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5 * a + 1.5;
        ctx.beginPath();
        ctx.moveTo(ef.ax, ef.ay);
        ctx.lineTo(ef.bx, ef.by);
        ctx.stroke();
      } else if (ef.type === 'slam') {
        // Warhammer earth-shattering slam + radial cracks!
        const curR = ef.r * (1.06 - a * 0.35);
        ctx.fillStyle = `rgba(251, 146, 60, ${0.32 * a})`;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, curR, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowColor = '#fb923c';
        ctx.shadowBlur = 24;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 8 * a + 2;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, curR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#fff7ed';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + 0.3;
          ctx.beginPath();
          ctx.moveTo(ef.x + Math.cos(ang) * 12, ef.y + Math.sin(ang) * 12);
          ctx.lineTo(ef.x + Math.cos(ang) * ef.r * 0.9, ef.y + Math.sin(ang) * ef.r * 0.9);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  function drawProjectiles(ctx, match) {
    for (const pr of match.projectiles) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.shadowColor = pr.reflected ? '#fde047' : pr.color;
      ctx.shadowBlur = pr.reflected ? 22 : 14;

      if (pr.kind === 'swap') {
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(-16, -5, 32, 10);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-10, -2.5, 20, 5);
      } else if (pr.kind === 'hook') {
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-14, -9); ctx.lineTo(12, 0); ctx.lineTo(-14, 9);
        ctx.stroke();
      } else if (pr.kind === 'wave') {
        // Crescent blade energy wave!
        ctx.rotate(Math.atan2(pr.vy, pr.vx));
        ctx.strokeStyle = pr.reflected ? '#fef08a' : pr.color;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-8, 0, pr.r, -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(-6, 0, pr.r, -0.8, 0.8);
        ctx.stroke();
      } else {
        ctx.fillStyle = pr.reflected ? '#fef08a' : pr.color;
        ctx.beginPath();
        ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function instabilityColor(inst) {
    if (inst < 45) return '#e2e8f0';
    if (inst < 95) return '#fde047';
    if (inst < 145) return '#fb923c';
    return '#fb7185';
  }

  function drawSpinningTopBody(ctx, p, colHex, isMe, spd) {
    const top = C.TOPS[p.topId] || C.TOPS.balance;
    const blades = top.blades || 3;
    const r = p.r;
    const hyper = spd > 660 || p.revving;

    ctx.save();
    ctx.rotate(p.spinAngle || 0);

    // Outer spin-blur halo when moving fast or revving!
    if (spd > 360 || p.revving) {
      const blurAlpha = Math.min(0.55, (spd - 300) / 1100 + (p.revving ? 0.2 : 0));
      ctx.strokeStyle = hyper ? `rgba(251, 146, 60, ${blurAlpha})` : `rgba(103, 232, 249, ${blurAlpha})`;
      ctx.lineWidth = hyper ? 6 : 4;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Metallic Beyblade outer attack/fusion ring with distinct blades!
    ctx.shadowColor = hyper ? '#fb923c' : colHex;
    ctx.shadowBlur = isMe ? 20 : 12;

    ctx.beginPath();
    const steps = blades * 2;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const isTip = i % 2 === 0;
      const tipBoost = p.topId === 'attack' ? 7 : (p.topId === 'ricochet' ? 6 : (p.topId === 'defense' ? 3 : 5));
      const rad = isTip ? r + tipBoost + (p.passives && p.passives.spiky ? 3 : 0) : r - 3;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    const metalGrad = ctx.createRadialGradient(-4, -4, 4, 0, 0, r + 5);
    metalGrad.addColorStop(0, '#f8fafc');
    metalGrad.addColorStop(0.55, '#94a3b8');
    metalGrad.addColorStop(1, '#334155');
    ctx.fillStyle = metalGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = p.braking ? '#67e8f9' : (hyper ? '#fde047' : '#e2e8f0');
    ctx.stroke();

    // Colored Energy Layer (inner spinning ring)
    ctx.shadowBlur = 0;
    const coreGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, r * 0.72);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.42, colHex);
    coreGrad.addColorStop(1, '#120b24');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Rotating radial spokes so spin speed is super readable!
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.lineTo(Math.cos(a) * (r * 0.7), Math.sin(a) * (r * 0.7));
      ctx.stroke();
    }

    // Center Face Bolt
    ctx.fillStyle = isMe ? '#ffffff' : '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawPlayer(ctx, match, p, localPlayer) {
    const col = C.COLORS[p.colorIdx] || C.COLORS[0];
    const isMe = localPlayer && p.id === localPlayer.id;
    const spd = Math.hypot(p.vx, p.vy);

    // Subtle cursor-lean arrow for local player
    if (isMe && p.alive) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.strokeStyle = p.braking ? 'rgba(34, 211, 238, 0.75)' : (p.revving ? 'rgba(251, 146, 60, 0.75)' : 'rgba(255, 255, 255, 0.35)');
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.r + 12, -7);
      ctx.lineTo(p.r + 22, 0);
      ctx.lineTo(p.r + 12, 7);
      ctx.stroke();
      ctx.restore();
    }

    // Braking sparks under tip!
    if (p.braking && spd > 180 && Math.random() < 0.7) {
      spawnParticles(p.x, p.y, '#67e8f9', 1, 60, 170, 1.5, 3.5, 0.22);
    }

    // Speed / Drift ribbon trail
    if (p.trail && p.trail.length > 2 && (spd > 320 || p.overdriveTimer > 0)) {
      ctx.save();
      for (let i = 0; i < p.trail.length; i++) {
        const frac = (i + 1) / p.trail.length;
        ctx.globalAlpha = frac * (spd > 680 ? 0.38 : 0.22);
        ctx.fillStyle = (spd > 680 || p.overdriveTimer > 0) ? '#fb923c' : col.hex;
        ctx.beginPath();
        ctx.arc(p.trail[i].x, p.trail[i].y, p.r * (0.32 + 0.52 * frac), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    // Overdrive aura
    if (p.overdriveTimer > 0) {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.88)';
      ctx.lineWidth = 3.5;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 12 + Math.sin(match.time * 14) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Lava countdown warning arc!
    if (p.lavaTimer > 0.02) {
      const frac = Math.min(1, p.lavaTimer / C.LAVA_GRACE);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 15, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.stroke();
    }

    // 🪞 MIRROR RIM ACTIVE!
    if (p.mirrorTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 6;
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw the actual Spinning Top (with subtle gyroscopic wobble at high instability!)
    if (p.instability > 80) {
      const wob = Math.min(4.5, (p.instability - 80) / 38);
      ctx.save();
      ctx.translate(Math.cos(match.time * 24 + p.x) * wob, Math.sin(match.time * 24 + p.y) * wob);
      drawSpinningTopBody(ctx, p, col.hex, isMe, spd);
      ctx.restore();
    } else {
      drawSpinningTopBody(ctx, p, col.hex, isMe, spd);
    }

    // Overhead Instability %
    const inst = Math.round(p.instability);
    ctx.textAlign = 'center';
    ctx.font = `900 ${inst >= 120 ? 15 : 13}px "JetBrains Mono", monospace`;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(8, 4, 14, 0.9)';
    ctx.strokeText(`${inst}%`, 0, -p.r - 12);
    ctx.fillStyle = instabilityColor(inst);
    ctx.fillText(`${inst}%`, 0, -p.r - 12);

    // Nameplate
    ctx.font = isMe ? '800 13px "Exo 2", sans-serif' : '700 12px "Exo 2", sans-serif';
    ctx.strokeText(p.name, 0, p.r + 20);
    ctx.fillStyle = isMe ? '#ffffff' : '#e9d5ff';
    ctx.fillText(p.name, 0, p.r + 20);

    ctx.restore();
  }

  function drawGhost(ctx, match, p, localPlayer) {
    const isMe = localPlayer && p.id === localPlayer.id;
    ctx.save();
    ctx.translate(p.x, p.y + Math.sin(match.time * 5 + p.x) * 4);
    ctx.globalAlpha = isMe ? 0.72 : 0.45;

    ctx.shadowColor = '#c084fc';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#d8b4fe';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('👻', 0, 1);

    ctx.font = '700 11px "Exo 2", sans-serif';
    ctx.fillStyle = '#f3e8ff';
    ctx.fillText(p.name, 0, 26);
    ctx.restore();
  }

  function drawMinimap(ctx, canvas, match, localPlayer) {
    const size = 148;
    const pad = 16;
    const cx = canvas.width - pad - size * 0.5;
    const cy = canvas.height - pad - size * 0.5;
    const rad = size * 0.5;
    const scale = (rad - 8) / C.ISLAND_RADIUS;
    const ar = match.arena;

    ctx.save();
    ctx.fillStyle = 'rgba(22, 8, 12, 0.84)';
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Island circle
    ctx.fillStyle = '#241b3a';
    ctx.strokeStyle = ar.collapsing ? '#f43f5e' : '#fb923c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx + ar.x * scale, cy + ar.y * scale, ar.radius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pillars
    ctx.fillStyle = '#64748b';
    for (const pil of ar.pillars) {
      if (!pil.alive) continue;
      ctx.beginPath();
      ctx.arc(cx + pil.x * scale, cy + pil.y * scale, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jump pads
    ctx.fillStyle = '#22d3ee';
    for (const padObj of ar.jumpPads) {
      ctx.beginPath();
      ctx.arc(cx + padObj.x * scale, cy + padObj.y * scale, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Runes
    ctx.fillStyle = '#fde047';
    for (const rn of ar.runes) {
      ctx.beginPath();
      ctx.arc(cx + rn.x * scale, cy + rn.y * scale, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Alive fighters
    for (const p of match.players) {
      if (!p.alive) continue;
      const isMe = localPlayer && p.id === localPlayer.id;
      ctx.fillStyle = isMe ? '#ffffff' : C.COLORS[p.colorIdx].hex;
      ctx.beginPath();
      ctx.arc(cx + p.x * scale, cy + p.y * scale, isMe ? 4.2 : 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  return {
    updateCamera,
    updateEffects,
    draw,
    screenToWorld,
    addShake,
    spawnParticles,
    addFloatText
  };
})();
