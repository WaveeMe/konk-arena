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
    let target = null, bestD = 9999;
    for (const o of match.players) {
      if (!o.alive) continue;
      const d = Combat.hypot(o.x - p.x, o.y - p.y);
      if (d < bestD) { bestD = d; target = o; }
    }
    if (!target) return;
    const dx = target.x - p.x, dy = target.y - p.y;
    const d = Combat.hypot(dx, dy) || 1;
    p.input = {
      moveX: dx / d, moveY: dy / d,
      aimX: target.x, aimY: target.y,
      lmb: d < 170 && p.ghostGustCd <= 0,
      rmb: false, dash: false, skillE: false
    };
  }

  function updateFighterBot(match, p, dt) {
    if (!p._ai) {
      p._ai = { strafeDir: Math.random() < 0.5 ? 1 : -1, strafeTimer: 1.3 };
    }
    const ai = p._ai;
    ai.strafeTimer -= dt;
    if (ai.strafeTimer <= 0) {
      ai.strafeDir *= -1;
      ai.strafeTimer = 1.0 + Math.random() * 1.4;
    }

    const arena = match.arena;
    const wSpec = C.WEAPONS[p.weaponId] || C.WEAPONS.sword;
    const idealRange = wSpec.aiRange * (1 + (p.passives.reach || 0) * 0.22);

    let moveX = 0, moveY = 0;
    let aimX = p.x + Math.cos(p.angle) * 180;
    let aimY = p.y + Math.sin(p.angle) * 180;
    let lmb = false, rmb = false, dash = false, skillE = false;

    // 1. Stay on shrinking island!
    const toCenterX = arena.x - p.x, toCenterY = arena.y - p.y;
    const distCenter = Combat.hypot(toCenterX, toCenterY) || 1;
    const safeLimit = arena.radius - 175;

    if (distCenter > safeLimit) {
      const urg = Math.min(2.4, (distCenter - safeLimit) / 100);
      moveX += (toCenterX / distCenter) * urg;
      moveY += (toCenterY / distCenter) * urg;
      if (distCenter > arena.radius - 35) {
        aimX = arena.x; aimY = arena.y;
        if (p.eSkill === 'blink' && p.eCd <= 0) skillE = true;
        else if (p.dashCharges > 0) dash = true;
      }
    }

    // 2. Contest nearby Rune
    for (const rn of arena.runes) {
      if (Combat.hypot(rn.x - p.x, rn.y - p.y) < 320 && distCenter < safeLimit) {
        const dx = rn.x - p.x, dy = rn.y - p.y;
        const d = Combat.hypot(dx, dy) || 1;
        moveX += (dx / d) * 1.1;
        moveY += (dy / d) * 1.1;
        break;
      }
    }

    // 3. Find closest alive enemy
    let enemy = null, enemyDist = 9999;
    for (const o of match.players) {
      if (!o.alive || o.id === p.id) continue;
      const d = Combat.hypot(o.x - p.x, o.y - p.y);
      if (d < enemyDist) { enemyDist = d; enemy = o; }
    }

    if (enemy) {
      const dx = enemy.x - p.x, dy = enemy.y - p.y;
      const d = enemyDist || 1;
      aimX = enemy.x + enemy.vx * 0.1;
      aimY = enemy.y + enemy.vy * 0.1;

      // React to enemy winding up a heavy attack nearby!
      if (enemy.attack && enemy.attack.phase === 'windup' && d < 175) {
        if (p.eSkill === 'mirror' && p.eCd <= 0) {
          skillE = true;
        } else if (p.dashCharges > 0 && Math.random() < 0.4) {
          moveX += (-dy / d) * ai.strafeDir * 1.6;
          moveY += (dx / d) * ai.strafeDir * 1.6;
          dash = true;
        }
      }

      // Close into weapon's ideal melee range!
      if (distCenter < safeLimit) {
        let approach = 0;
        if (d > idealRange + 15) approach = 1.05;
        else if (p.weaponId === 'spear' && d < idealRange - 55) approach = -0.7; // Spear spaces at sweet spot!
        else approach = 0.25;

        moveX += (dx / d) * approach + (-dy / d) * ai.strafeDir * 0.55;
        moveY += (dy / d) * approach + (dx / d) * ai.strafeDir * 0.55;
      }

      // Primary melee attack when in range
      if (d <= idealRange + 32 && p.lmbCd <= 0) {
        lmb = true;
      }

      // Weapon RMB Special!
      if (p.rmbCd <= 0) {
        if (p.weaponId === 'axe' && d < 145) rmb = true;
        else if (p.weaponId === 'sword' && d > 110 && d < 240) rmb = true;
        else if (p.weaponId === 'spear' && d > 120 && d < 270) rmb = true;
        else if (p.weaponId === 'hammer' && d > 110 && d < 260) rmb = true;
      }

      // Draft E skill!
      if (p.eSkill && p.eCd <= 0 && !skillE) {
        if (p.eSkill === 'hook' && d > 170 && d < 500) skillE = true;
        else if (p.eSkill === 'grav' && d > 120 && d < 420) skillE = true;
        else if (p.eSkill === 'blink' && d > 200 && d < 360) skillE = true;
        else if (p.eSkill === 'swap' && d < 500 && (p.instability > 95 || distCenter > safeLimit)) skillE = true;
      }
    }

    p.input = { moveX, moveY, aimX, aimY, lmb, rmb, dash, skillE };
  }

  return { updateBots };
})();
