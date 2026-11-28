window.RB = window.RB || {};

RB.AI = (() => {
  const C = RB.Config;
  const Combat = RB.Combat;

  function updateBots(match, dt) {
    if (match.phase !== 'fight') return;
    for (const p of match.players) {
      if (!p.isBot) continue;
      if (p.alive) updateFighterBot(match, p, dt);
      else if (p.isGhost) updateGhostBot(match, p, dt);
    }
  }

  function updateGhostBot(match, p, dt) {
    let target = null;
    let bestD = 9999;
    for (const o of match.players) {
      if (!o.alive) continue;
      const d = Combat.hypot(o.x - p.x, o.y - p.y);
      if (d < bestD) { bestD = d; target = o; }
    }
    if (!target) return;
    const dx = target.x - p.x, dy = target.y - p.y;
    const d = Combat.hypot(dx, dy) || 1;
    p.input = {
      moveX: dx / d,
      moveY: dy / d,
      aimX: target.x,
      aimY: target.y,
      lmb: d < 170 && p.ghostGustCd <= 0,
      rmb: false,
      dash: false,
      skillE: false
    };
  }

  function updateFighterBot(match, p, dt) {
    if (!p._ai) {
      p._ai = { strafeDir: Math.random() < 0.5 ? 1 : -1, strafeTimer: 1.5 };
    }
    const ai = p._ai;
    ai.strafeTimer -= dt;
    if (ai.strafeTimer <= 0) {
      ai.strafeDir *= -1;
      ai.strafeTimer = 1.2 + Math.random() * 1.6;
    }

    const arena = match.arena;
    let moveX = 0, moveY = 0;
    let aimX = p.x + Math.cos(p.angle) * 200;
    let aimY = p.y + Math.sin(p.angle) * 200;
    let lmb = false, rmb = false, dash = false, skillE = false;

    // 1. Stay inside shrinking island!
    const toCenterX = arena.x - p.x;
    const toCenterY = arena.y - p.y;
    const distCenter = Combat.hypot(toCenterX, toCenterY) || 1;
    const safeLimit = arena.radius - 190;

    if (distCenter > safeLimit) {
      const urg = Math.min(2.2, (distCenter - safeLimit) / 110);
      moveX += (toCenterX / distCenter) * urg;
      moveY += (toCenterY / distCenter) * urg;

      // Emergency recovery if in or near lava!
      if (distCenter > arena.radius - 35) {
        aimX = arena.x;
        aimY = arena.y;
        if (p.eSkill === 'blink' && p.eCd <= 0) skillE = true;
        else if (p.dashCharges > 0) dash = true;
      }
    }

    // 2. Dodge incoming projectiles (or pop Mirror Shield!)
    let incomingThreat = null;
    for (const pr of match.projectiles) {
      if (pr.ownerId === p.id) continue;
      const dx = p.x - pr.x, dy = p.y - pr.y;
      const d = Combat.hypot(dx, dy);
      if (d < 175) {
        const dot = dx * pr.vx + dy * pr.vy;
        if (dot > 0) {
          incomingThreat = pr;
          break;
        }
      }
    }
    if (incomingThreat) {
      if (p.eSkill === 'mirror' && p.eCd <= 0) {
        aimX = incomingThreat.x;
        aimY = incomingThreat.y;
        skillE = true;
      } else if (p.rmbSkill === 'wave' && p.rmbCd <= 0 && Combat.hypot(p.x - incomingThreat.x, p.y - incomingThreat.y) < 130) {
        rmb = true;
      } else if (p.dashCharges > 0 && Math.random() < 0.35) {
        const pl = Combat.hypot(incomingThreat.vx, incomingThreat.vy) || 1;
        moveX += (-incomingThreat.vy / pl) * ai.strafeDir * 1.6;
        moveY += (incomingThreat.vx / pl) * ai.strafeDir * 1.6;
        dash = true;
      }
    }

    // 3. Contest nearby Obelisk Rune
    let runeTarget = null;
    for (const rn of arena.runes) {
      if (Combat.hypot(rn.x - p.x, rn.y - p.y) < 360) {
        runeTarget = rn;
        break;
      }
    }
    if (runeTarget && distCenter < safeLimit) {
      const dx = runeTarget.x - p.x, dy = runeTarget.y - p.y;
      const d = Combat.hypot(dx, dy) || 1;
      moveX += (dx / d) * 1.1;
      moveY += (dy / d) * 1.1;
    }

    // 4. Find closest alive enemy
    let enemy = null;
    let enemyDist = 9999;
    for (const o of match.players) {
      if (!o.alive || o.id === p.id) continue;
      const d = Combat.hypot(o.x - p.x, o.y - p.y);
      if (d < enemyDist) { enemyDist = d; enemy = o; }
    }

    if (enemy) {
      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      const d = enemyDist || 1;

      // Predict aim slightly
      const lead = Math.min(0.35, d / C.BOLT_SPEED);
      aimX = enemy.x + enemy.vx * lead * 0.7;
      aimY = enemy.y + enemy.vy * lead * 0.7;

      // Keep mid-range while strafing
      if (distCenter < safeLimit) {
        const desired = d > 360 ? 0.75 : (d < 180 ? -0.65 : 0.1);
        moveX += (dx / d) * desired + (-dy / d) * ai.strafeDir * 0.75;
        moveY += (dy / d) * desired + (dx / d) * ai.strafeDir * 0.75;
      }

      // Fire primary bolt
      if (d < 680 && p.lmbCd <= 0) {
        lmb = true;
      }

      // Shockwave when close
      if (p.rmbSkill === 'wave' && p.rmbCd <= 0 && d < 185) {
        rmb = true;
      }

      // Use E skill offensively
      if (p.eSkill && p.eCd <= 0 && !skillE) {
        if (p.eSkill === 'grav' && d < 460 && d > 130) skillE = true;
        else if (p.eSkill === 'hook' && d < 520 && d > 170) skillE = true;
        else if (p.eSkill === 'swap' && d < 560 && (p.instability > 90 || distCenter > safeLimit)) skillE = true;
      }
    }

    p.input = { moveX, moveY, aimX, aimY, lmb, rmb, dash, skillE };
  }

  return { updateBots };
})();
