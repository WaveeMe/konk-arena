/* ==========================================================================
   KonkArena — Hand-Painted 2D Canvas Renderer (Whole Arena, Shadows & VFX)
   ========================================================================== */
window.KA = window.KA || {};

KA.Renderer = (() => {
  const images = {};
  let shakeAmount = 0;
  let shakeX = 0;
  let shakeY = 0;
  let animTime = 0;

  function loadImage(key, src) {
    const img = new Image();
    img.src = src;
    images[key] = img;
  }

  function preloadAssets() {
    loadImage('map_coliseum', KA.CONFIG.MAPS.coliseum.image);
    loadImage('map_torchpit', KA.CONFIG.MAPS.torchpit.image);

    Object.keys(KA.CONFIG.SKINS).forEach(k => {
      loadImage('skin_' + k, KA.CONFIG.SKINS[k].sprite);
    });

    loadImage('ball_normal', 'assets/balls/ball_normal.png');
    loadImage('ball_heavy',  'assets/balls/ball_heavy.png');
    loadImage('ball_light',  'assets/balls/ball_light.png');
    loadImage('ball_hot',    'assets/balls/ball_hot.png');
  }

  function addShake(amount) {
    if (!KA.SETTINGS.screenShake) return;
    shakeAmount = Math.min(26, Math.max(shakeAmount, amount));
  }

  function updateEffects(dt) {
    animTime += dt;
    if (shakeAmount > 0.1) {
      shakeX = (Math.random() - 0.5) * 2 * shakeAmount;
      shakeY = (Math.random() - 0.5) * 2 * shakeAmount;
      shakeAmount *= Math.pow(0.76, dt * 60);
    } else {
      shakeAmount = 0;
      shakeX = 0;
      shakeY = 0;
    }
  }

  function isReady(img) {
    return img && img.complete && img.naturalWidth > 0;
  }

  function render(ctx, arena, gladiators, humanId, mouseX, mouseY, isCountdown = false) {
    const W = KA.CONFIG.CANVAS_W;
    const H = KA.CONFIG.CANVAS_H;

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(shakeX, shakeY);

    // 1. Full Arena Background Map (zoomed smoothly so the playable octagon is huge & spacious!)
    const mapImg = images['map_' + arena.map.id];
    const zoom = arena.map.mapZoom || 1.0;
    if (isReady(mapImg)) {
      const drawW = W * zoom;
      const drawH = H * zoom;
      const drawX = arena.cx - (arena.cx / W) * drawW;
      const drawY = arena.cy - (arena.cy / H) * drawH;
      ctx.drawImage(mapImg, drawX, drawY, drawW, drawH);
    } else {
      ctx.fillStyle = arena.map.sandColor;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle map lighting atmosphere
    ctx.fillStyle = arena.map.ambientTint;
    ctx.fillRect(0, 0, W, H);

    // 2. Floor dust particles
    KA.Particles.renderFloor(ctx);

    // 3. Overtime Shrinking Walls Overlay (when timer reaches 0!)
    if (arena.overtime || arena.scale < 0.999) {
      renderShrinkingWalls(ctx, arena);
    }

    // 4. Aim Guide for human player
    const human = gladiators.find(g => g.id === humanId);
    if (human && KA.SETTINGS.aimGuide) {
      renderAimGuide(ctx, human, mouseX, mouseY);
    }

    // 5. Ground Shadows for all living gladiators, chains, and balls
    for (let i = 0; i < gladiators.length; i++) {
      const g = gladiators[i];
      if (!g.alive) continue;
      renderEntityShadows(ctx, g);
    }

    // 6. Ball Swing Trails (glowing white -> orange motion ribbons!)
    for (let i = 0; i < gladiators.length; i++) {
      const g = gladiators[i];
      if (!g.alive) continue;
      renderBallTrail(ctx, g);
    }

    // 7. Chains & Spiked Balls
    for (let i = 0; i < gladiators.length; i++) {
      const g = gladiators[i];
      if (!g.alive) continue;
      renderChain(ctx, g);
      renderBall(ctx, g);
    }

    // 8. Living Gladiators
    for (let i = 0; i < gladiators.length; i++) {
      const g = gladiators[i];
      if (!g.alive) continue;
      renderGladiator(ctx, g);
    }

    // 9. Ghost Players (translucent floating spirits!)
    for (let i = 0; i < gladiators.length; i++) {
      const g = gladiators[i];
      if (g.alive) continue;
      renderGhost(ctx, g);
    }

    // 10. Top Particles, Sparks, Shockwaves & Comic Damage Numbers
    KA.Particles.renderTop(ctx);

    // 11. Floating Compact Name & HP Bars above Living Fighters
    for (let i = 0; i < gladiators.length; i++) {
      const g = gladiators[i];
      if (!g.alive) continue;
      renderOverheadBar(ctx, g, isCountdown && g.isHuman);
    }

    // 12. Crisp Tactical Reticle at Cursor
    if (human) {
      renderCursorReticle(ctx, mouseX, mouseY, human);
    }

    ctx.restore();
  }

  function renderShrinkingWalls(ctx, arena) {
    const W = KA.CONFIG.CANVAS_W;
    const H = KA.CONFIG.CANVAS_H;
    const verts = arena.getVertices();

    ctx.save();
    // Dark crimson danger curtain outside the closing walls
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = verts.length - 1; i >= 0; i--) {
      ctx.lineTo(verts[i].x, verts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(28, 6, 16, 0.56)';
    ctx.fill('evenodd');

    // Heavy hand-painted closing wooden-and-iron barricade beams!
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
    ctx.closePath();

    // Outer glow pulse
    const pulse = 0.65 + 0.35 * Math.sin(animTime * 8);
    ctx.strokeStyle = `rgba(255, 62, 48, ${0.45 * pulse})`;
    ctx.lineWidth = 28;
    ctx.stroke();

    // Dark ink outline
    ctx.strokeStyle = '#161024';
    ctx.lineWidth = 19;
    ctx.stroke();

    // Forged timber & bronze wall beam
    ctx.strokeStyle = '#9c4e24';
    ctx.lineWidth = 11;
    ctx.stroke();

    // Glowing molten hazard seam on inner edge
    ctx.strokeStyle = `rgba(255, 196, 60, ${0.7 + 0.3 * pulse})`;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = -animTime * 50;
    ctx.stroke();
    ctx.setLineDash([]);

    // Iron corner posts on the 8 shrinking corners
    for (let i = 0; i < verts.length; i++) {
      const v = verts[i];
      ctx.fillStyle = '#3c4454';
      ctx.strokeStyle = '#161024';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(v.x, v.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ff6a33';
      ctx.beginPath();
      ctx.arc(v.x, v.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderAimGuide(ctx, human, mx, my) {
    ctx.save();
    ctx.strokeStyle = human.alive ? 'rgba(255, 240, 140, 0.28)' : 'rgba(89, 255, 234, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(human.x, human.y);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function renderEntityShadows(ctx, g) {
    const sx = 9;
    const sy = 11;
    ctx.save();
    ctx.fillStyle = 'rgba(18, 10, 22, 0.36)';

    // Body shadow
    ctx.beginPath();
    ctx.ellipse(g.x + sx, g.y + sy, KA.CONFIG.BODY_RADIUS * 1.08, KA.CONFIG.BODY_RADIUS * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chain link shadows
    const nodes = g.chain.nodes;
    if (!g.chain.detached) {
      ctx.strokeStyle = 'rgba(18, 10, 22, 0.25)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(nodes[0].x + sx * 0.7, nodes[0].y + sy * 0.7);
      for (let i = 1; i < nodes.length; i++) {
        ctx.lineTo(nodes[i].x + sx * 0.7, nodes[i].y + sy * 0.7);
      }
      ctx.stroke();
    }

    // Spiked ball shadow
    const ball = nodes[nodes.length - 1];
    const br = g.getBallRadius();
    ctx.beginPath();
    ctx.ellipse(ball.x + sx * 1.1, ball.y + sy * 1.1, br * 1.05, br * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderBallTrail(ctx, g) {
    const trail = g.chain.trail;
    if (trail.length < 3 || g.chain.heat < 0.08) return;

    const br = g.getBallRadius();
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      const f = i / trail.length;
      const heat = Math.max(p0.heat, p1.heat);
      if (heat < 0.08) continue;

      // Color smoothly shifts: cool silver-white -> golden -> blazing molten orange
      let col;
      if (heat < 0.55) {
        const a = f * heat * 0.65;
        col = `rgba(255, 248, 220, ${a})`;
      } else {
        const a = f * heat * 0.8;
        col = `rgba(255, ${Math.round(190 - (heat - 0.55) * 230)}, 32, ${a})`;
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = br * 1.35 * f * (0.45 + heat * 0.55);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderChain(ctx, g) {
    const c = g.chain;
    const nodes = c.nodes;
    const lastDraw = c.detached ? nodes.length - 2 : nodes.length - 1;

    ctx.save();
    // If cannonball is reeling back in, draw glowing energy recall tether!
    if (c.detached && c.reelingIn) {
      const anchor = nodes[0];
      const ball = nodes[nodes.length - 1];
      ctx.strokeStyle = 'rgba(255, 196, 64, 0.78)';
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw individual hand-painted metallic chain links between Verlet nodes!
    for (let i = 0; i < lastDraw; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const len = Math.max(8, Math.hypot(b.x - a.x, b.y - a.y));

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);

      // Alternating flat/edge chain links for authentic forged-chain depth
      const isFlat = i % 2 === 0;
      const rx = len * 0.56;
      const ry = isFlat ? 4.4 : 2.5;

      // Dark comic outline
      ctx.strokeStyle = '#161024';
      ctx.lineWidth = isFlat ? 5.2 : 4.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Metallic steel body (warms slightly when superheated)
      ctx.strokeStyle = c.heat > 0.65 ? '#ffd485' : (isFlat ? '#b7c7db' : '#7c8ca1');
      ctx.lineWidth = isFlat ? 2.5 : 2.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Specular glint
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.45, -ry * 0.45);
      ctx.lineTo(rx * 0.3, -ry * 0.45);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();
  }

  function renderBall(ctx, g) {
    const c = g.chain;
    const ball = c.nodes[c.nodes.length - 1];
    const br = g.getBallRadius();
    const heat = c.heat;

    ctx.save();
    ctx.translate(ball.x, ball.y);

    // 1. Dynamic White -> Orange Heat Aura behind the ball!
    if (heat > 0.14) {
      const auraR = br * (1.55 + heat * 1.15);
      const grad = ctx.createRadialGradient(0, 0, br * 0.25, 0, 0, auraR);
      if (heat < 0.55) {
        // White-hot stage
        const a = (heat - 0.14) / 0.41;
        grad.addColorStop(0, `rgba(255, 255, 255, ${0.8 * a})`);
        grad.addColorStop(0.55, `rgba(255, 236, 150, ${0.45 * a})`);
        grad.addColorStop(1, 'rgba(255, 200, 80, 0)');
      } else {
        // White -> Blazing Molten Orange stage!
        const a = Math.min(1, 0.65 + (heat - 0.55) * 0.8);
        grad.addColorStop(0, `rgba(255, 255, 240, ${a})`);
        grad.addColorStop(0.42, `rgba(255, 190, 45, ${0.85 * a})`);
        grad.addColorStop(0.75, `rgba(255, 86, 16, ${0.55 * a})`);
        grad.addColorStop(1, 'rgba(255, 60, 0, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parry energy halo around ball when parrying!
    if (g.parryTimer > 0) {
      ctx.strokeStyle = '#ffe054';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, br + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Rotating Hand-Painted Metallic Spiked Ball Sprite!
    ctx.rotate(c.spinAngle);
    const drawSize = br * 2.55;
    const baseKey = 'ball_' + g.getBallSpriteKey();
    const baseImg = images[baseKey];
    const hotImg = images.ball_hot;

    if (isReady(baseImg)) {
      ctx.drawImage(baseImg, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    } else {
      ctx.fillStyle = '#8b9eb5';
      ctx.strokeStyle = '#161024';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Smoothly crossfade incandescent superheated sprite over metallic ball as speed rises!
    if (heat > 0.25 && isReady(hotImg)) {
      const hotAlpha = Math.min(0.95, (heat - 0.25) / 0.68);
      ctx.globalAlpha = hotAlpha;
      const hotSize = drawSize * 1.18;
      ctx.drawImage(hotImg, -hotSize * 0.5, -hotSize * 0.5, hotSize, hotSize);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function renderGladiator(ctx, g) {
    const r = KA.CONFIG.BODY_RADIUS;

    // 1. Evade Dash Cyan Afterimages
    const sprite = images['skin_' + g.skin.id];
    for (let i = 0; i < g.afterimages.length; i++) {
      const ai = g.afterimages[i];
      const a = (ai.life / ai.maxLife) * 0.42;
      ctx.save();
      ctx.translate(ai.x, ai.y);
      ctx.rotate(ai.facing + Math.PI / 2);
      ctx.globalAlpha = a;
      if (isReady(sprite)) {
        ctx.drawImage(sprite, -r * 1.45, -r * 1.45, r * 2.9, r * 2.9);
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(g.x, g.y);

    // 2. Team / Player Ground Ring
    ctx.strokeStyle = g.isHuman ? '#ffe054' : g.skin.ringColor;
    ctx.lineWidth = g.isHuman ? 4 : 3;
    ctx.globalAlpha = g.isHuman ? 0.92 : 0.62;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 3. Active Skill Visual Auras!
    if (g.anchorTimer > 0) {
      // Anchored ("Вкопаться") solid bronze-cyan fortification ring
      ctx.strokeStyle = '#5be8ff';
      ctx.fillStyle = 'rgba(24, 139, 255, 0.22)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (g.turboTimer > 0) {
      // Turbo Spin fiery vortex ring
      ctx.save();
      ctx.rotate(animTime * 10 * g.spinDir);
      ctx.strokeStyle = '#ff9d2e';
      ctx.lineWidth = 5;
      ctx.setLineDash([28, 18]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (g.parryTimer > 0) {
      // Golden-Violet Parry Energy Dome
      const grad = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r + 22);
      grad.addColorStop(0, 'rgba(255, 232, 102, 0.12)');
      grad.addColorStop(0.75, 'rgba(224, 123, 255, 0.32)');
      grad.addColorStop(1, 'rgba(255, 224, 84, 0.85)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r + 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff08a';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // 4. Gladiator Top-Down Hand-Painted Sprite (with subtle running stride rock!)
    const strideRock = Math.sin(g.stridePhase) * 0.08;
    const scaleBounce = 1 + Math.abs(Math.sin(g.stridePhase)) * 0.035;
    ctx.save();
    ctx.rotate(g.facing + Math.PI / 2 + strideRock);
    ctx.scale(scaleBounce, scaleBounce);

    const sprSize = r * 2.95;
    if (isReady(sprite)) {
      ctx.drawImage(sprite, -sprSize * 0.5, -sprSize * 0.5, sprSize, sprSize);
    } else {
      ctx.fillStyle = g.skin.color;
      ctx.strokeStyle = '#161024';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crisp white hit-flash feedback
    if (g.hitFlashTimer > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, g.hitFlashTimer * 5)})`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Orbiting Cartoon Stun Stars when Stunned!
    if (g.stunTimer > 0) {
      for (let s = 0; s < 3; s++) {
        const a = animTime * 7 + (s * Math.PI * 2) / 3;
        const sx = Math.cos(a) * (r + 8);
        const sy = Math.sin(a) * 10 - r - 8;
        drawStar(ctx, sx, sy, 5, 7, 3.5, '#ffe054', '#161024');
      }
    }

    ctx.restore();
  }

  function renderGhost(ctx, g) {
    const bob = Math.sin(animTime * 4.5 + g.x * 0.02) * 5;
    ctx.save();
    ctx.translate(g.x, g.y + bob);
    ctx.globalAlpha = g.isHuman ? 0.78 : 0.48;

    // Ghostly teal glow aura
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    grad.addColorStop(0, 'rgba(166, 255, 242, 0.85)');
    grad.addColorStop(0.6, 'rgba(32, 196, 184, 0.35)');
    grad.addColorStop(1, 'rgba(32, 196, 184, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();

    // Stylized floating ghost silhouette
    ctx.fillStyle = '#c8fff7';
    ctx.strokeStyle = '#0a474a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -4, 15, Math.PI, 0);
    ctx.lineTo(15, 13);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 14);
    ctx.lineTo(-8, 8);
    ctx.lineTo(-15, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cute fierce ghost eyes
    ctx.fillStyle = '#0b383d';
    ctx.beginPath();
    ctx.arc(-5, -5, 3, 0, Math.PI * 2);
    ctx.arc(5, -5, 3, 0, Math.PI * 2);
    ctx.fill();

    // Ghost airwave cooldown arc
    if (g.ghostWaveCd > 0) {
      const frac = 1 - g.ghostWaveCd / KA.CONFIG.GHOST_WAVE_CD;
      ctx.strokeStyle = '#59ffea';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();
    } else if (g.isHuman) {
      ctx.strokeStyle = '#a6fff2';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 25 + Math.sin(animTime * 7) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderOverheadBar(ctx, g, showSpawnPointer = false) {
    const bw = 48;
    const bh = 6.5;
    const x = g.x - bw * 0.5;
    const y = g.y - KA.CONFIG.BODY_RADIUS - 20;
    const frac = Math.max(0, g.hp / KA.CONFIG.MAX_HP);

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    // Pulsing "ВЫ" pointer during 3-2-1 pre-round countdown!
    if (showSpawnPointer) {
      const bob = Math.sin(animTime * 9) * 5;
      ctx.strokeStyle = '#ffe259';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(g.x, g.y, KA.CONFIG.BODY_RADIUS + 14 + Math.sin(animTime * 8) * 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '900 22px Fortnite, "Sofia Sans Extra Condensed", "Russo One", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#161024';
      ctx.strokeText('▼ ВЫ', g.x, y - 24 + bob);
      ctx.fillStyle = '#ffe55c';
      ctx.fillText('▼ ВЫ', g.x, y - 24 + bob);
    }

    // Name tag
    ctx.font = '800 12px Rubik, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#161024';
    ctx.strokeText(g.name, g.x, y - 5);
    ctx.fillStyle = g.isHuman ? '#ffe366' : '#ffffff';
    ctx.fillText(g.name, g.x, y - 5);

    // HP Bar frame
    ctx.fillStyle = '#161024';
    roundRect(ctx, x - 2, y - 2, bw + 4, bh + 4, 4);
    ctx.fill();

    // HP Fill
    const fillColor = frac > 0.45 ? (g.isHuman ? '#2ef577' : '#ff5a45') : '#ff2b4a';
    ctx.fillStyle = fillColor;
    if (frac > 0) {
      roundRect(ctx, x, y, Math.max(4, bw * frac), bh, 2.5);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderCursorReticle(ctx, mx, my, human) {
    ctx.save();
    ctx.translate(mx, my);
    const col = human.alive ? '#ffe266' : '#59ffea';
    ctx.strokeStyle = '#161024';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = col;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStar(ctx, cx, cy, spikes, outerR, innerR, fill, stroke) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  return {
    preloadAssets,
    addShake,
    updateEffects,
    render
  };
})();
