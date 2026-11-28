/* ==========================================================================
   KonkArena — Particles, Sparks, Sand Dust, Shockwaves & Floating Damage Text
   ========================================================================== */
window.KA = window.KA || {};

KA.Particles = (() => {
  const particles = [];
  const rings = [];
  const texts = [];
  const flashes = [];

  function clear() {
    particles.length = 0;
    rings.length = 0;
    texts.length = 0;
    flashes.length = 0;
  }

  function spawnSparks(x, y, count = 18, baseColor = '#ffd84d', speedMin = 150, speedMax = 560, dirAngle = null, spread = Math.PI * 2) {
    for (let i = 0; i < count; i++) {
      const ang = dirAngle !== null
        ? dirAngle + (Math.random() - 0.5) * spread
        : Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const hot = Math.random() < 0.45;
      particles.push({
        type: 'spark',
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.22 + Math.random() * 0.28,
        maxLife: 0.5,
        size: 2.2 + Math.random() * 3.4,
        color: hot ? '#ffffff' : baseColor,
        glow: baseColor,
        drag: 0.92
      });
    }
  }

  function spawnDust(x, y, count = 6, color = 'rgba(235, 190, 112, 0.65)', speedMax = 110) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 18 + Math.random() * speedMax;
      const life = 0.35 + Math.random() * 0.35;
      particles.push({
        type: 'dust',
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life,
        maxLife: life,
        size: 7 + Math.random() * 12,
        color,
        drag: 0.90
      });
    }
  }

  function spawnEmber(x, y, vx = 0, vy = 0) {
    const life = 0.22 + Math.random() * 0.22;
    particles.push({
      type: 'ember',
      x: x + (Math.random() - 0.5) * 18,
      y: y + (Math.random() - 0.5) * 18,
      vx: vx * 0.2 + (Math.random() - 0.5) * 90,
      vy: vy * 0.2 + (Math.random() - 0.5) * 90,
      life,
      maxLife: life,
      size: 2.5 + Math.random() * 4,
      color: Math.random() < 0.45 ? '#fff2a6' : '#ff7b1a',
      drag: 0.93
    });
  }

  function spawnRing(x, y, maxRadius = 85, color = '#ffe054', lineWidth = 6, duration = 0.32) {
    rings.push({ x, y, radius: 10, maxRadius, color, lineWidth, life: duration, maxLife: duration });
  }

  function spawnHitFlash(x, y, radius = 44, color = '#ffffff') {
    flashes.push({ x, y, radius, color, life: 0.12, maxLife: 0.12 });
  }

  function spawnText(x, y, text, color = '#ffe054', scale = 1.0) {
    if (!KA.SETTINGS.damageNumbers) return;
    texts.push({
      x, y: y - 16,
      vy: -78,
      text,
      color,
      scale,
      life: 0.92,
      maxLife: 0.92
    });
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy *= d;
      if (p.type === 'dust') p.size += dt * 16;
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      const t = 1 - r.life / r.maxLife;
      r.radius = 12 + (r.maxRadius - 12) * (1 - Math.pow(1 - t, 3));
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].life -= dt;
      if (flashes[i].life <= 0) flashes.splice(i, 1);
    }

    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.life -= dt;
      if (t.life <= 0) { texts.splice(i, 1); continue; }
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.92, dt * 60);
    }
  }

  function renderFloor(ctx) {
    // Dust sits under characters
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.type !== 'dust') continue;
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.65;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderTop(ctx) {
    // Shockwave rings
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const a = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.5, r.lineWidth * a);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Impact starburst flashes
    for (let i = 0; i < flashes.length; i++) {
      const f = flashes[i];
      const a = f.life / f.maxLife;
      ctx.save();
      ctx.globalAlpha = a;
      const grad = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, f.color);
      grad.addColorStop(1, 'rgba(255,140,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * (1.25 - a * 0.35), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Sparks & embers
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.type === 'dust') continue;
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.type === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating Comic Damage & Event Numbers
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const a = Math.min(1, (t.life / t.maxLife) * 1.6);
      const pop = t.life > t.maxLife * 0.82 ? 1.28 : 1.0;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(t.x, t.y);
      ctx.scale(t.scale * pop, t.scale * pop);
      ctx.font = '900 32px Fortnite, "Sofia Sans Extra Condensed", "Russo One", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = 6.5;
      ctx.strokeStyle = '#161024';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
  }

  return {
    clear,
    spawnSparks,
    spawnDust,
    spawnEmber,
    spawnRing,
    spawnHitFlash,
    spawnText,
    update,
    renderFloor,
    renderTop
  };
})();
