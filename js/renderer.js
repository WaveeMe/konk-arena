window.TIO = window.TIO || {};

TIO.Renderer = (() => {
  const C = TIO.Config;

  const stars = [];
  for (let i = 0; i < 220; i++) {
    stars.push({
      x: (Math.random() - 0.5) * 3800,
      y: (Math.random() - 0.5) * 3800,
      r: 0.7 + Math.random() * 1.9,
      alpha: 0.25 + Math.random() * 0.65,
      depth: 0.18 + Math.random() * 0.45
    });
  }

  const particles = [];
  const floatTexts = [];

  const cam = {
    x: 0,
    y: 0,
    zoom: 1,
    shake: 0
  };

  function addShake(amount) {
    cam.shake = Math.min(26, cam.shake + amount);
  }

  function spawnParticles(x, y, color, count, speedMin, speedMax, sizeMin, sizeMax, life) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speedMin + Math.random() * (speedMax - speedMin);
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: sizeMin + Math.random() * (sizeMax - sizeMin),
        color,
        life: life * (0.65 + Math.random() * 0.55),
        maxLife: life
      });
    }
  }

  function addFloatText(x, y, text, color = '#fde68a', size = 18) {
    floatTexts.push({ x, y, vy: -58, text, color, size, life: 1.05, maxLife: 1.05 });
  }

  function updateEffects(dt) {
    cam.shake = Math.max(0, cam.shake - dt * 42);
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.92, dt * 60);
      pt.vy *= Math.pow(0.92, dt * 60);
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
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;
    return {
      x: cam.x + (sx - cx) / cam.zoom,
      y: cam.y + (sy - cy) / cam.zoom
    };
  }

  function updateCamera(world, localPlayer, dt, isMenu) {
    if (isMenu) {
      const t = world.time * 0.14;
      cam.x += (Math.cos(t) * 320 - cam.x) * Math.min(1, dt * 3);
      cam.y += (Math.sin(t * 0.8) * 240 - cam.y) * Math.min(1, dt * 3);
      cam.zoom += (0.76 - cam.zoom) * Math.min(1, dt * 3);
      return;
    }

    let tx = cam.x;
    let ty = cam.y;
    let targetZoom = 0.92;

    if (localPlayer && localPlayer.alive) {
      // Lead camera slightly in velocity direction
      tx = localPlayer.x + localPlayer.vx * 0.14;
      ty = localPlayer.y + localPlayer.vy * 0.14;

      const spd = Math.hypot(localPlayer.vx, localPlayer.vy);
      targetZoom = 0.94 - Math.min(0.24, spd / 3600);

      // Zoom out a bit more when in Chainsaw mode so both friends fit cleanly
      if (localPlayer.tether && localPlayer.tether.state === 'latched' && localPlayer.tether.targetType === 'player') {
        targetZoom -= 0.08;
      }
    } else if (world.players.length > 0) {
      const alive = world.players.find(p => p.alive);
      if (alive) { tx = alive.x; ty = alive.y; }
      targetZoom = 0.8;
    }

    cam.x += (tx - cam.x) * Math.min(1, dt * 7.5);
    cam.y += (ty - cam.y) * Math.min(1, dt * 7.5);
    cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 4.5);
  }

  function draw(ctx, canvas, world, localPlayer, isMenu) {
    const w = canvas.width;
    const h = canvas.height;

    // Background deep-space gradient
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bgGrad.addColorStop(0, '#0c152e');
    bgGrad.addColorStop(0.55, '#070c1b');
    bgGrad.addColorStop(1, '#03060f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Parallax stars in screen space
    for (const s of stars) {
      let sx = (s.x - cam.x * s.depth) % w;
      let sy = (s.y - cam.y * s.depth) % h;
      if (sx < 0) sx += w;
      if (sy < 0) sy += h;
      ctx.fillStyle = `rgba(210, 232, 255, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    const shakeX = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    const shakeY = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // Subtle space grid inside arena
    drawGrid(ctx, world);

    // Arena Void Ring
    drawArenaBoundary(ctx, world);

    // Energy Orbs
    drawOrbs(ctx, world);

    // Asteroids
    drawAsteroids(ctx, world);

    // Spike Mines
    drawSpikes(ctx, world);

    // Tethers & Chainsaws (drawn under ships)
    drawTethers(ctx, world);

    // Aim laser sight for local player
    if (!isMenu && localPlayer && localPlayer.alive && !localPlayer.tether) {
      drawAimSight(ctx, world, localPlayer);
    }

    // Leader ID for crown
    let leaderId = null;
    let bestScore = 0;
    for (const p of world.players) {
      if (p.score > bestScore) { bestScore = p.score; leaderId = p.id; }
    }

    // Players
    for (const p of world.players) {
      if (!p.alive) continue;
      drawPlayer(ctx, world, p, localPlayer, p.id === leaderId && bestScore > 0);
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

    // Floating combat popups
    ctx.textAlign = 'center';
    for (const ft of floatTexts) {
      const a = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = a;
      ctx.font = `900 ${ft.size}px "Exo 2", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 8, 20, 0.85)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Minimap (in-game only)
    if (!isMenu) {
      drawMinimap(ctx, canvas, world, localPlayer);
    }
  }

  function drawGrid(ctx, world) {
    const step = 140;
    const R = world.arenaRadius + 140;
    const startX = Math.floor((cam.x - 1400) / step) * step;
    const endX = cam.x + 1400;
    const startY = Math.floor((cam.y - 1000) / step) * step;
    const endY = cam.y + 1000;

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, world.arenaRadius, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.max(-R, startX); x <= Math.min(R, endX); x += step) {
      ctx.moveTo(x, -R);
      ctx.lineTo(x, R);
    }
    for (let y = Math.max(-R, startY); y <= Math.min(R, endY); y += step) {
      ctx.moveTo(-R, y);
      ctx.lineTo(R, y);
    }
    ctx.stroke();

    // Subtle concentric arena guide rings
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.setLineDash([10, 14]);
    [410, 820].forEach(rad => {
      if (rad < world.arenaRadius - 40) {
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawArenaBoundary(ctx, world) {
    const pulse = 0.72 + 0.28 * Math.sin(world.time * 4.5);

    // Outer danger tint
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, world.arenaRadius + 900, 0, Math.PI * 2);
    ctx.arc(0, 0, world.arenaRadius, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.075)';
    ctx.fill();

    // Glowing red boundary ring
    ctx.strokeStyle = `rgba(244, 63, 94, ${0.45 + pulse * 0.45})`;
    ctx.lineWidth = 10;
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(0, 0, world.arenaRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffe4e6';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([22, 18]);
    ctx.lineDashOffset = -world.time * 45;
    ctx.beginPath();
    ctx.arc(0, 0, world.arenaRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawOrbs(ctx, world) {
    for (const o of world.orbs) {
      const p = 0.82 + 0.18 * Math.sin(world.time * 5 + o.pulse);
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.shadowColor = '#34d399';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.arc(0, 0, o.r * p, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, o.r * 0.42 * p, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawAsteroids(ctx, world) {
    for (const a of world.asteroids) {
      ctx.save();
      ctx.translate(a.x, a.y);

      // Turbo asteroid orbital ring indicator
      if (a.turbo) {
        ctx.save();
        ctx.rotate(-world.time * 0.9);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, a.r + 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(a.rot);
      ctx.beginPath();
      a.verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();

      const grad = ctx.createRadialGradient(-a.r * 0.28, -a.r * 0.28, a.r * 0.1, 0, 0, a.r * 1.1);
      if (a.turbo) {
        grad.addColorStop(0, '#38bdf8');
        grad.addColorStop(0.55, '#1e3a5f');
        grad.addColorStop(1, '#0f172a');
      } else {
        grad.addColorStop(0, '#64748b');
        grad.addColorStop(0.65, '#334155');
        grad.addColorStop(1, '#1e293b');
      }
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = a.turbo ? '#67e8f9' : '#94a3b8';
      ctx.stroke();

      // Anchor core icon in center of asteroid
      ctx.fillStyle = a.turbo ? '#a5f3fc' : 'rgba(226, 232, 240, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, a.turbo ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawSpikes(ctx, world) {
    for (const s of world.spikes) {
      ctx.save();
      ctx.translate(s.x, s.y);

      // Pulsing danger halo
      const pulse = 0.55 + 0.45 * Math.sin(world.time * 6 + s.orbitAng);
      ctx.fillStyle = `rgba(244, 63, 94, ${0.1 + pulse * 0.1})`;
      ctx.beginPath();
      ctx.arc(0, 0, s.r + 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(s.spin);
      const spikesCount = 10;
      ctx.beginPath();
      for (let i = 0; i < spikesCount * 2; i++) {
        const ang = (i / (spikesCount * 2)) * Math.PI * 2;
        const rad = i % 2 === 0 ? s.r + 9 : s.r * 0.68;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#e11d48';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fda4af';
      ctx.stroke();

      // Glowing core
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, s.r * 0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawTethers(ctx, world) {
    for (const p of world.players) {
      if (!p.alive || !p.tether) continue;
      const t = p.tether;
      const col = C.COLORS[p.colorIdx].hex;

      const ax = p.x;
      const ay = p.y;
      const bx = t.tipX;
      const by = t.tipY;
      const dx = bx - ax;
      const dy = by - ay;
      const dist = Math.hypot(dx, dy) || 1;

      ctx.save();

      if (t.isChainsaw) {
        // ⚡ PLASMA CHAINSAW BEAM!
        const nx = -dy / dist;
        const ny = dx / dist;
        const segs = Math.max(8, Math.floor(dist / 22));

        // Outer fiery glow
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 24;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Jagged animated saw teeth!
        ctx.shadowBlur = 14;
        ctx.shadowColor = '#fef08a';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        for (let i = 1; i < segs; i++) {
          const frac = i / segs;
          const tooth = ((i % 2 === 0 ? 1 : -1) * 11) * Math.sin(world.time * 42 + i * 1.7);
          const jitter = (Math.random() - 0.5) * 6;
          ctx.lineTo(ax + dx * frac + nx * (tooth + jitter), ay + dy * frac + ny * (tooth + jitter));
        }
        ctx.lineTo(bx, by);
        ctx.stroke();

        // White-hot plasma core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Ambient sparks along chainsaw
        if (Math.random() < 0.65) {
          const frac = Math.random();
          spawnParticles(ax + dx * frac, ay + dy * frac, '#fde047', 1, 60, 170, 2, 4, 0.25);
        }
      } else {
        // Regular or charging tether
        const charge = t.chainsawCharge || 0;
        const isCharging = charge > 0.08;
        const lineColor = isCharging ? '#fbbf24' : (t.tension > 0.5 ? '#ffffff' : col);

        ctx.strokeStyle = lineColor;
        ctx.lineWidth = t.state === 'latched' ? (3 + t.tension * 2.5 + charge * 4) : 2.5;
        ctx.shadowColor = isCharging ? '#f59e0b' : col;
        ctx.shadowBlur = 8 + t.tension * 10 + charge * 16;

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        if (t.state === 'latched' && t.tension < 0.25) {
          // Slight slack curve
          const mx = (ax + bx) * 0.5 + (-dy / dist) * 14 * Math.sin(world.time * 8);
          const my = (ay + by) * 0.5 + (dx / dist) * 14 * Math.sin(world.time * 8);
          ctx.quadraticCurveTo(mx, my, bx, by);
        } else {
          ctx.lineTo(bx, by);
        }
        ctx.stroke();

        // Harpoon claw tip
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx, by, t.state === 'latched' ? 5.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawAimSight(ctx, world, p) {
    const dirX = Math.cos(p.angle);
    const dirY = Math.sin(p.angle);
    const endX = p.x + dirX * C.HARPOON_RANGE;
    const endY = p.y + dirY * C.HARPOON_RANGE;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(p.x + dirX * (p.r + 6), p.y + dirY * (p.r + 6));
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawPlayer(ctx, world, p, localPlayer, isLeader) {
    const col = C.COLORS[p.colorIdx] || C.COLORS[0];
    const spd = Math.hypot(p.vx, p.vy);
    const isMe = localPlayer && p.id === localPlayer.id;
    const isAlly = localPlayer && !isMe && TIO.Physics.areAllies(world, localPlayer, p);

    // Motion afterimage trail when moving fast or slingshotting
    if (p.trail && p.trail.length > 2 && (spd > 340 || p.slingshotFlash > 0)) {
      ctx.save();
      for (let i = 0; i < p.trail.length; i++) {
        const pt = p.trail[i];
        const frac = (i + 1) / p.trail.length;
        ctx.globalAlpha = frac * (p.slingshotFlash > 0 ? 0.42 : 0.22);
        ctx.fillStyle = p.slingshotFlash > 0 ? '#fde047' : col.hex;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, p.r * (0.35 + 0.55 * frac), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    // Spawn invulnerability shield
    if (p.shieldTimer > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Out-of-bounds danger arc
    if (p.outTimer > 0.02) {
      const frac = Math.min(1, p.outTimer / C.OUT_OF_BOUNDS_GRACE);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 12, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.stroke();
    }

    // Ally indicator ring (makes chainsaw teaming effortless!)
    if (isAlly) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ship body rotated toward aim
    ctx.save();
    ctx.rotate(p.angle);

    // Thruster flame when moving
    if (spd > 90) {
      const flameLen = 10 + Math.min(22, spd / 36) + Math.random() * 6;
      ctx.fillStyle = p.slingshotFlash > 0 ? '#fde047' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-p.r * 0.75, -7);
      ctx.lineTo(-p.r - flameLen, 0);
      ctx.lineTo(-p.r * 0.75, 7);
      ctx.closePath();
      ctx.fill();
    }

    // Harpoon launcher nozzle
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(p.r * 0.55, -4, 12, 8);

    // Core glowing orb hull
    ctx.shadowColor = col.hex;
    ctx.shadowBlur = isMe ? 20 : 14;
    const hullGrad = ctx.createRadialGradient(-5, -5, 3, 0, 0, p.r);
    hullGrad.addColorStop(0, '#ffffff');
    hullGrad.addColorStop(0.38, col.hex);
    hullGrad.addColorStop(1, '#0b1328');
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.lineWidth = isMe ? 3 : 2;
    ctx.strokeStyle = isMe ? '#ffffff' : 'rgba(255,255,255,0.75)';
    ctx.stroke();

    // Cockpit visor
    ctx.fillStyle = 'rgba(6, 12, 26, 0.75)';
    ctx.beginPath();
    ctx.arc(5, 0, 7.5, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.fill();

    ctx.restore();

    // Leader Crown
    if (isLeader) {
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('👑', 0, -p.r - 22);
    }

    // Nameplate
    ctx.font = isMe ? '800 13px "Exo 2", sans-serif' : '700 12px "Exo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(5, 8, 20, 0.85)';
    const label = isAlly ? `⚡ ${p.name}` : p.name;
    ctx.strokeText(label, 0, p.r + 18);
    ctx.fillStyle = isAlly ? '#fde68a' : (isMe ? '#ffffff' : '#dbeafe');
    ctx.fillText(label, 0, p.r + 18);

    ctx.restore();
  }

  function drawMinimap(ctx, canvas, world, localPlayer) {
    const size = 148;
    const pad = 16;
    const cx = canvas.width - pad - size * 0.5;
    const cy = canvas.height - pad - size * 0.5;
    const rad = size * 0.5;
    const scale = (rad - 8) / C.ARENA_RADIUS;

    ctx.save();
    // Backdrop
    ctx.fillStyle = 'rgba(7, 13, 28, 0.78)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Current arena ring
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, world.arenaRadius * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Asteroids
    for (const a of world.asteroids) {
      ctx.fillStyle = a.turbo ? '#38bdf8' : '#64748b';
      ctx.beginPath();
      ctx.arc(cx + a.x * scale, cy + a.y * scale, Math.max(2.5, a.r * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Spikes
    ctx.fillStyle = '#f43f5e';
    for (const s of world.spikes) {
      ctx.beginPath();
      ctx.arc(cx + s.x * scale, cy + s.y * scale, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active chainsaw beams on minimap
    for (const p of world.players) {
      if (p.alive && p.tether && p.tether.isChainsaw) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx + p.x * scale, cy + p.y * scale);
        ctx.lineTo(cx + p.tether.tipX * scale, cy + p.tether.tipY * scale);
        ctx.stroke();
      }
    }

    // Players
    for (const p of world.players) {
      if (!p.alive) continue;
      const isMe = localPlayer && p.id === localPlayer.id;
      const col = C.COLORS[p.colorIdx].hex;
      ctx.fillStyle = isMe ? '#ffffff' : col;
      ctx.beginPath();
      ctx.arc(cx + p.x * scale, cy + p.y * scale, isMe ? 4 : 3, 0, Math.PI * 2);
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
