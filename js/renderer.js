window.SD = window.SD || {};

SD.Renderer = (() => {
  const C = SD.Config;
  const Combat = SD.Combat;

  // Floating sakura petals across the moonlit garden
  const petals = [];
  for (let i = 0; i < 65; i++) {
    petals.push({
      x: Math.random() * C.MAP_W,
      y: Math.random() * C.MAP_H,
      vx: -18 - Math.random() * 22,
      vy: 14 + Math.random() * 18,
      rot: Math.random() * 6.28,
      vrot: (Math.random() - 0.5) * 3,
      size: 3 + Math.random() * 3.5
    });
  }

  const particles = [];
  const sparks = [];
  const flares = [];
  const floatTexts = [];
  const cam = { x: C.MAP_W * 0.5, y: C.MAP_H * 0.5, zoom: 1.0, zoomKick: 0, shake: 0, flash: 0, flashColor: '#f43f5e' };

  function addShake(amount) { cam.shake = Math.min(26, cam.shake + amount); }

  function punch(zoomKick = 0, flash = 0, flashColor = '#f43f5e') {
    if (zoomKick > cam.zoomKick) cam.zoomKick = zoomKick;
    if (flash > cam.flash) { cam.flash = flash; cam.flashColor = flashColor; }
  }

  function spawnParticles(x, y, color, count, minSp, maxSp, minR, maxR, life) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = minSp + Math.random() * (maxSp - minSp);
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: minR + Math.random() * (maxR - minR), color,
        life: life * (0.65 + Math.random() * 0.5), maxLife: life
      });
    }
  }

  function spawnSparks(x, y, color, count, speedMax = 440) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 140 + Math.random() * speedMax;
      sparks.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        len: 10 + Math.random() * 18,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: 0.16 + Math.random() * 0.2, maxLife: 0.32
      });
    }
  }

  function spawnFlare(x, y, r, color) {
    flares.push({ x, y, r, rot: Math.random() * 3.14, color, life: 0.24, maxLife: 0.24 });
  }

  function addFloatText(x, y, text, color = '#fde047', size = 18) {
    floatTexts.push({ x, y, vy: -64, text, color, size, life: 0.95, maxLife: 0.95 });
  }

  function updateEffects(dt) {
    cam.shake = Math.max(0, cam.shake - dt * 48);
    cam.zoomKick *= Math.pow(0.82, dt * 60);
    cam.flash = Math.max(0, cam.flash - dt * 4.2);

    for (const pt of petals) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.rot += pt.vrot * dt;
      if (pt.x < 0) pt.x += C.MAP_W;
      if (pt.y > C.MAP_H) pt.y -= C.MAP_H;
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.pow(0.9, dt * 60); p.vy *= Math.pow(0.9, dt * 60);
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= Math.pow(0.88, dt * 60); s.vy *= Math.pow(0.88, dt * 60);
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = flares.length - 1; i >= 0; i--) {
      flares[i].life -= dt;
      if (flares[i].life <= 0) flares.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      floatTexts[i].y += floatTexts[i].vy * dt;
      floatTexts[i].life -= dt;
      if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
    }
  }

  function screenToWorld(sx, sy, canvas) {
    const effZoom = cam.zoom * (1 + cam.zoomKick);
    return {
      x: cam.x + (sx - canvas.width * 0.5) / effZoom,
      y: cam.y + (sy - canvas.height * 0.5) / effZoom
    };
  }

  function updateCamera(world, player, dt, isMenu) {
    if (isMenu) {
      const t = world.time * 0.16;
      cam.x += (world.map.cx + Math.cos(t) * 340 - cam.x) * Math.min(1, dt * 2.5);
      cam.y += (world.map.cy + Math.sin(t * 0.8) * 220 - cam.y) * Math.min(1, dt * 2.5);
      cam.zoom += (0.85 - cam.zoom) * Math.min(1, dt * 3);
      return;
    }

    let tx = world.map.cx, ty = world.map.cy;
    if (player && player.alive) {
      // Subtle aim-peek lead!
      const dx = (player.input.aimX - player.x) * 0.12;
      const dy = (player.input.aimY - player.y) * 0.12;
      const clampLead = 85;
      const ld = Math.hypot(dx, dy);
      const lx = ld > clampLead ? (dx / ld) * clampLead : dx;
      const ly = ld > clampLead ? (dy / ld) * clampLead : dy;
      tx = player.x + lx;
      ty = player.y + ly;
    } else {
      const alive = world.ninjas.find(n => n.alive);
      if (alive) { tx = alive.x; ty = alive.y; }
    }

    cam.x += (tx - cam.x) * Math.min(1, dt * 9);
    cam.y += (ty - cam.y) * Math.min(1, dt * 9);
    cam.zoom += (1.0 - cam.zoom) * Math.min(1, dt * 5);
  }

  function draw(ctx, canvas, world, player, isMenu) {
    const w = canvas.width;
    const h = canvas.height;
    const map = world.map;

    ctx.fillStyle = '#060912';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    const sx = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    const sy = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    const effZoom = cam.zoom * (1 + cam.zoomKick);
    ctx.translate(w * 0.5 + sx, h * 0.5 + sy);
    ctx.scale(effZoom, effZoom);
    ctx.translate(-cam.x, -cam.y);

    // 1. Moonlit Stone Courtyard Floor
    drawFloor(ctx, map);

    // 2. Crimson/Ink Floor Decals & Footstep Ripples
    drawDecalsAndRipples(ctx, world, player, isMenu);

    // 3. Stuck Shurikens in walls
    for (const ss of world.stuckShurikens) {
      drawShurikenShape(ctx, ss.x, ss.y, ss.ang, 7, '#cbd5e1', false);
    }

    // 4. Katana Dash-Slash Anime Trails
    drawSlashes(ctx, world);

    // 5. Flying Shurikens
    for (const sh of world.shurikens) {
      if (!isMenu && player && player.alive && !SD.Map.hasLineOfSight(player.x, player.y, sh.x, sh.y, map)) continue;
      drawShurikenShape(ctx, sh.x, sh.y, sh.spin, sh.r, sh.reflected ? '#fde047' : '#f8fafc', sh.reflected);
    }

    // 6. Clones & Ninjas (respecting true stealth & line of sight!)
    for (const cl of world.clones) {
      if (!cl.alive) continue;
      if (!isMenu && player && player.alive && cl.ownerId !== player.id) {
        if (!SD.Map.hasLineOfSight(player.x, player.y, cl.x, cl.y, map)) continue;
      }
      drawNinja(ctx, world, cl, player, true);
    }

    for (const n of world.ninjas) {
      if (!n.alive) continue;
      if (!isMenu && player && player.alive && n.id !== player.id) {
        if (!Combat.canSee(world, player, n)) continue;
      }
      drawNinja(ctx, world, n, player, false);
    }

    // 7. Bamboo Stealth Bushes (drawn over ninjas so they physically crouch inside foliage!)
    drawBushes(ctx, world, player);

    // 8. Smoke Clouds (dense ninja mist!)
    drawSmokes(ctx, world, player);

    // 9. Real 2D Wall Shadow Casting from Player's Eyes!
    if (!isMenu && player && player.alive) {
      drawWallShadows(ctx, map, player);
    }

    // 10. Wooden Tiled Dojo Walls (drawn crisp on top of shadows!)
    drawWalls(ctx, map);

    // 11. Warm Flickering Paper Lanterns
    drawLanterns(ctx, map, world.time);

    // 12. Blood Moon Closing Circle
    if (world.moonActive) {
      drawBloodMoon(ctx, world);
    }

    // 13. Sakura Petals, Particles, Sparks, Flares & Popups
    drawPetals(ctx);
    drawFX(ctx);

    ctx.restore();

    // Screen-space impact flash
    if (cam.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = cam.flash * 0.22;
      ctx.fillStyle = cam.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (!isMenu) {
      drawMinimap(ctx, canvas, world, player);
    }
  }

  function drawFloor(ctx, map) {
    // Deep indigo moonlit stone garden
    ctx.fillStyle = '#0e1526';
    ctx.fillRect(0, 0, map.W, map.H);

    // Crisp stone courtyard tiles
    const tile = 90;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x <= map.W; x += tile) { ctx.moveTo(x, 0); ctx.lineTo(x, map.H); }
    for (let y = 0; y <= map.H; y += tile) { ctx.moveTo(0, y); ctx.lineTo(map.W, y); }
    ctx.stroke();

    // Central Zen Shrine Courtyard Ring
    ctx.save();
    ctx.translate(map.cx, map.cy);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.045)';
    ctx.beginPath();
    ctx.arc(0, 0, 175, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 175, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawDecalsAndRipples(ctx, world, player, isMenu) {
    for (const d of world.decals) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.ang);
      ctx.fillStyle = d.lethal ? 'rgba(159, 18, 57, 0.45)' : 'rgba(190, 18, 60, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, d.r, d.r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle footstep sound ripples (lets sharp players hear sprinting ninjas nearby!)
    for (const rp of world.ripples) {
      if (!isMenu && player && rp.ownerId === player.id) continue;
      if (!isMenu && player && Combat.hypot(rp.x - player.x, rp.y - player.y) > 420) continue;
      const a = Math.max(0, rp.life / rp.maxLife);
      ctx.save();
      ctx.strokeStyle = `rgba(148, 163, 184, ${a * 0.35})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 12 + (1 - a) * 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSlashes(ctx, world) {
    for (const sl of world.slashes) {
      const a = Math.max(0, sl.life / sl.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.lineCap = 'round';
      ctx.shadowColor = sl.color;
      ctx.shadowBlur = sl.stealth ? 28 : 18;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = (sl.stealth ? 20 : 13) * a + 2;
      ctx.beginPath();
      ctx.moveTo(sl.ax, sl.ay);
      ctx.lineTo(sl.bx, sl.by);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5 * a + 1;
      ctx.beginPath();
      ctx.moveTo(sl.ax, sl.ay);
      ctx.lineTo(sl.bx, sl.by);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShurikenShape(ctx, x, y, rot, r, color, reflected) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (reflected) {
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 18;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rad = i % 2 === 0 ? r + 4 : r * 0.38;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawNinja(ctx, world, n, localPlayer, isClone) {
    const col = C.COLORS[n.colorIdx] || C.COLORS[0];
    const isMe = !isClone && localPlayer && n.id === localPlayer.id;
    const isMyClone = isClone && localPlayer && n.ownerId === localPlayer.id;

    ctx.save();

    // Semi-transparent ghost silhouette when stealthed or invisible (for player's own view!)
    if (isMe && (n.stealthed || n.invisTimer > 0)) {
      ctx.globalAlpha = n.invisTimer > 0 ? 0.38 : 0.62;
    }

    // Flowing animated headband scarf!
    if (n.scarf && n.scarf.length > 1) {
      ctx.save();
      ctx.strokeStyle = col.hex;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(n.scarf[0].x, n.scarf[0].y);
      for (let i = 1; i < n.scarf.length; i++) ctx.lineTo(n.scarf[i].x, n.scarf[i].y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(n.x, n.y);

    // Subtle Katana Dash range aim-guide for local player
    if (isMe && !n.dash) {
      ctx.save();
      ctx.rotate(n.angle);
      ctx.strokeStyle = n.stealthed ? 'rgba(52, 211, 153, 0.34)' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(n.r + 8, 0);
      ctx.lineTo(C.KATANA_DASH_DIST, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(3, 6, n.r, n.r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    // 🛡️ PARRY GUARD ARC!
    if (!isClone && n.parryTimer > 0) {
      ctx.save();
      ctx.rotate(n.angle);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 6;
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(0, 0, n.r + 12, -1.25, 1.25);
      ctx.stroke();
      ctx.restore();
    }

    // Ninja body rotated toward aim
    ctx.save();
    ctx.rotate(n.angle);

    // Drawn Katana blade held ready!
    const katanaReady = !isClone && n.katanaCd <= 0;
    ctx.save();
    ctx.translate(4, 15);
    ctx.rotate(n.parryTimer > 0 ? -1.1 : -0.35);
    ctx.strokeStyle = (isMe && n.stealthed) ? '#6ee7b7' : (katanaReady ? '#f8fafc' : '#64748b');
    ctx.lineWidth = 3;
    ctx.shadowColor = (isMe && n.stealthed) ? '#34d399' : '#ffffff';
    ctx.shadowBlur = katanaReady ? 8 : 0;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    // Golden tsuba handguard
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -5); ctx.lineTo(0, 5);
    ctx.stroke();
    ctx.restore();

    // Dark shinobi hood & shoulders
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = col.hex;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, n.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Headband stripe & fierce glowing eyes
    ctx.fillStyle = col.hex;
    ctx.fillRect(-n.r * 0.45, -n.r * 0.72, n.r * 0.65, n.r * 1.44);

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(4, 0, n.r * 0.62, -0.8, 0.8);
    ctx.fill();

    ctx.fillStyle = n.stunTimer > 0 ? '#fde047' : '#ffffff';
    ctx.beginPath();
    ctx.arc(9, -4.5, 2.2, 0, Math.PI * 2);
    ctx.arc(9, 4.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Stunned spinning stars after getting Parried!
    if (!isClone && n.stunTimer > 0) {
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      const sx = Math.cos(world.time * 12) * 14;
      ctx.fillText('💫', sx, -n.r - 18);
      ctx.fillText('⚡', -sx, -n.r - 18);
    }

    // 2-HP Crimson Diamonds above head
    const hp = n.hp || 1;
    for (let i = 0; i < C.MAX_HP; i++) {
      const ox = (i - 0.5) * 12;
      const oy = -n.r - 11;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = i < hp ? '#f43f5e' : 'rgba(15, 23, 42, 0.75)';
      ctx.strokeStyle = i < hp ? '#ffe4e6' : 'rgba(244, 63, 94, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.strokeRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    }

    // Nameplate (mark own clone subtly!)
    ctx.textAlign = 'center';
    ctx.font = isMe ? '800 12.5px "Exo 2", sans-serif' : '700 11.5px "Exo 2", sans-serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(5, 8, 16, 0.9)';
    const label = isMyClone ? `👤 КЛОН` : n.name;
    ctx.strokeText(label, 0, n.r + 16);
    ctx.fillStyle = isMyClone ? '#67e8f9' : (isMe ? '#ffffff' : '#e2e8f0');
    ctx.fillText(label, 0, n.r + 16);

    ctx.restore();
  }

  function drawBushes(ctx, world, player) {
    for (const b of world.map.bushes) {
      const playerInside = player && player.alive && player.bushId === b.id;
      const sway = Math.sin(world.time * 2.2 + b.seed) * 2 + Math.sin(world.time * 28) * b.rustle * 5;

      ctx.save();
      ctx.translate(b.x + sway, b.y);
      ctx.globalAlpha = playerInside ? 0.52 : 0.92;

      // Deep bamboo thicket base
      ctx.fillStyle = '#064e3b';
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();

      // Layered stylized bamboo leaf clusters
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + b.seed;
        const lx = Math.cos(a) * (b.r * 0.42);
        const ly = Math.sin(a) * (b.r * 0.42);
        ctx.fillStyle = i % 2 === 0 ? '#065f46' : '#047857';
        ctx.beginPath();
        ctx.arc(lx, ly, b.r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }

      // Moonlight leaf highlights
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.88, -1.8, -0.3);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawSmokes(ctx, world, player) {
    for (const s of world.smokes) {
      const a = Math.min(1, s.life * 1.1);
      const inside = player && player.alive && Combat.hypot(player.x - s.x, player.y - s.y) <= s.r;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.globalAlpha = (inside ? 0.52 : 0.88) * a;

      const grad = ctx.createRadialGradient(0, 0, s.r * 0.15, 0, 0, s.r);
      grad.addColorStop(0, 'rgba(148, 163, 184, 0.92)');
      grad.addColorStop(0.65, 'rgba(71, 85, 105, 0.78)');
      grad.addColorStop(1, 'rgba(30, 41, 59, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, s.r, 0, Math.PI * 2);
      ctx.fill();

      // Swirling inner smoke puffs
      for (let i = 0; i < 5; i++) {
        const ang = world.time * 0.6 + (i / 5) * Math.PI * 2;
        ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * s.r * 0.35, Math.sin(ang) * s.r * 0.35, s.r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Real 2D wall-cast shadow quads from player's eyes!
  function drawWallShadows(ctx, map, player) {
    const px = player.x, py = player.y;
    const FAR = 2200;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 7, 15, 0.68)';

    for (let i = 4; i < map.walls.length; i++) { // skip 4 outer boundary walls
      const w = map.walls[i];
      // Skip walls far offscreen
      if (Math.abs((w.x + w.w * 0.5) - px) > 1200 || Math.abs((w.y + w.h * 0.5) - py) > 900) continue;

      const corners = [
        { x: w.x, y: w.y },
        { x: w.x + w.w, y: w.y },
        { x: w.x + w.w, y: w.y + w.h },
        { x: w.x, y: w.y + w.h }
      ];

      // Project each wall edge facing away from player into a shadow quad
      for (let e = 0; e < 4; e++) {
        const a = corners[e];
        const b = corners[(e + 1) % 4];
        // Edge normal pointing outward
        const ex = b.x - a.x, ey = b.y - a.y;
        const nx = ey, ny = -ex;
        const toMidX = (a.x + b.x) * 0.5 - px;
        const toMidY = (a.y + b.y) * 0.5 - py;
        if (nx * toMidX + ny * toMidY > 0) {
          const da = Math.hypot(a.x - px, a.y - py) || 1;
          const db = Math.hypot(b.x - px, b.y - py) || 1;
          const ax2 = a.x + ((a.x - px) / da) * FAR;
          const ay2 = a.y + ((a.y - py) / da) * FAR;
          const bx2 = b.x + ((b.x - px) / db) * FAR;
          const by2 = b.y + ((b.y - py) / db) * FAR;

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(bx2, by2);
          ctx.lineTo(ax2, ay2);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function drawWalls(ctx, map) {
    ctx.save();
    for (const w of map.walls) {
      // Base wall drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.fillRect(w.x + 5, w.y + 7, w.w, w.h);

      // Dark Japanese timber & roof-tile surface
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(w.x, w.y, w.w, w.h);

      // Crisp inner tiled ridge highlight
      ctx.fillStyle = '#334155';
      ctx.fillRect(w.x + 4, w.y + 4, Math.max(0, w.w - 8), Math.max(0, w.h - 8));

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }
    ctx.restore();
  }

  function drawLanterns(ctx, map, time) {
    for (let i = 0; i < map.lanterns.length; i++) {
      const l = map.lanterns[i];
      const flick = 0.88 + 0.12 * Math.sin(time * 7 + i * 2.1);
      ctx.save();
      const grad = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 92 * flick);
      grad.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
      grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.09)');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 92 * flick, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fde68a';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBloodMoon(ctx, world) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-500, -500, world.map.W + 1000, world.map.H + 1000);
    ctx.arc(world.map.cx, world.map.cy, world.moonRadius, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(136, 19, 55, 0.26)';
    ctx.fill();

    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(world.map.cx, world.map.cy, world.moonRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawPetals(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(251, 207, 232, 0.52)';
    for (const pt of petals) {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.size, pt.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFX(ctx) {
    for (const pt of particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineCap = 'round';
    for (const sp of sparks) {
      const a = Math.max(0, sp.life / sp.maxLife);
      const speed = Math.hypot(sp.vx, sp.vy) || 1;
      ctx.globalAlpha = a;
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2.6 * a + 0.8;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - (sp.vx / speed) * sp.len * a, sp.y - (sp.vy / speed) * sp.len * a);
      ctx.stroke();
    }

    for (const fl of flares) {
      const a = Math.max(0, fl.life / fl.maxLife);
      const r = fl.r * (0.5 + 0.6 * (1 - a));
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.rotate(fl.rot);
      ctx.globalAlpha = a;
      ctx.shadowColor = fl.color;
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#ffffff';
      for (let k = 0; k < 2; k++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.quadraticCurveTo(0, -r * 0.14, r, 0);
        ctx.quadraticCurveTo(0, r * 0.14, -r, 0);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.textAlign = 'center';
    for (const ft of floatTexts) {
      const a = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = a;
      ctx.font = `900 ${ft.size}px "Exo 2", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(5, 8, 16, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(ctx, canvas, world, player) {
    const mw = 176, mh = 134, pad = 16;
    const x0 = canvas.width - pad - mw;
    const y0 = canvas.height - pad - mh;
    const sx = mw / world.map.W;
    const sy = mh / world.map.H;

    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.84)';
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x0, y0, mw, mh);
    ctx.strokeRect(x0, y0, mw, mh);

    // Bushes
    ctx.fillStyle = 'rgba(16, 185, 129, 0.38)';
    for (const b of world.map.bushes) {
      ctx.beginPath();
      ctx.arc(x0 + b.x * sx, y0 + b.y * sy, Math.max(3, b.r * sx), 0, Math.PI * 2);
      ctx.fill();
    }

    // Walls
    ctx.fillStyle = '#475569';
    for (const w of world.map.walls) {
      ctx.fillRect(x0 + w.x * sx, y0 + w.y * sy, Math.max(1.5, w.w * sx), Math.max(1.5, w.h * sy));
    }

    // Blood Moon
    if (world.moonActive) {
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x0 + world.map.cx * sx, y0 + world.map.cy * sy, world.moonRadius * sx, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Only currently VISIBLE enemies + player!
    for (const n of world.ninjas) {
      if (!n.alive) continue;
      const isMe = player && n.id === player.id;
      if (!isMe && player && player.alive && !Combat.canSee(world, player, n)) continue;
      ctx.fillStyle = isMe ? '#ffffff' : C.COLORS[n.colorIdx].hex;
      ctx.beginPath();
      ctx.arc(x0 + n.x * sx, y0 + n.y * sy, isMe ? 4 : 3, 0, Math.PI * 2);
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
    punch,
    spawnParticles,
    spawnSparks,
    spawnFlare,
    addFloatText
  };
})();
