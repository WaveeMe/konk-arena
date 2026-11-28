window.RB = window.RB || {};

RB.AI = (() => {
  const Combat = RB.Combat;

  function updateBots(match, dt) {
    if (match.phase !== 'fight') return;
    for (const p of match.players) {
      if (!p.isBot) continue;
      if (p.alive) updateTopBot(match, p, dt);
      else if (p.isGhost) updateGhostBot(match, p);
    }
  }

  function updateGhostBot(match, p) {
    let target = null, bestD = 9999;
    for (const o of match.players) {
      if (!o.alive) continue;
      const d = Combat.hypot(o.x - p.x, o.y - p.y);
      if (d < bestD) { bestD = d; target = o; }
    }
    if (!target) return;
    p.input = {
      aimX: target.x,
      aimY: target.y,
      lmb: bestD < 175 && p.ghostGustCd <= 0,
      rmb: false,
      dash: false,
      skillE: false
    };
  }

  function updateTopBot(match, p, dt) {
    if (!p._ai) {
      p._ai = { curveDir: Math.random() < 0.5 ? 1 : -1, curveTimer: 1.5 };
    }
    const ai = p._ai;
    ai.curveTimer -= dt;
    if (ai.curveTimer <= 0) {
      ai.curveDir *= -1;
      ai.curveTimer = 1.4 + Math.random() * 1.8;
    }

    const arena = match.arena;
    const spd = Combat.hypot(p.vx, p.vy);

    // Predict where our drift is taking us in 0.45s!
    const futX = p.x + p.vx * 0.45;
    const futY = p.y + p.vy * 0.45;
    const futDist = Combat.hypot(futX - arena.x, futY - arena.y);
    const curDist = Combat.hypot(p.x - arena.x, p.y - arena.y);

    let aimX = arena.x;
    let aimY = arena.y;
    let lmb = false;
    let rmb = false;
    let dash = false;
    let skillE = false;

    // 1. Emergency lava save: aim inward + hit Anchor Brake (or Blink/Dash)!
    if (futDist > arena.radius - 120 || curDist > arena.radius - 135) {
      aimX = arena.x;
      aimY = arena.y;
      if (spd > 320) rmb = true;
      else lmb = true;

      if (curDist > arena.radius - 40) {
        rmb = false;
        if (p.eSkill === 'blink' && p.eCd <= 0) skillE = true;
        else if (p.dashCharges > 0) dash = true;
      }
      p.input = { aimX, aimY, lmb, rmb, dash, skillE };
      return;
    }

    // 2. Grab nearby Obelisk Rune
    for (const rn of arena.runes) {
      if (Combat.hypot(rn.x - p.x, rn.y - p.y) < 340) {
        aimX = rn.x;
        aimY = rn.y;
        lmb = true;
        p.input = { aimX, aimY, lmb, rmb, dash, skillE };
        return;
      }
    }

    // 3. Find closest enemy top to ram!
    let enemy = null, enemyDist = 9999;
    for (const o of match.players) {
      if (!o.alive || o.id === p.id) continue;
      const d = Combat.hypot(o.x - p.x, o.y - p.y);
      if (d < enemyDist) { enemyDist = d; enemy = o; }
    }

    if (enemy) {
      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      const d = enemyDist || 1;

      // Predict enemy motion to intercept!
      const lead = Math.min(0.42, d / 900);
      aimX = enemy.x + enemy.vx * lead;
      aimY = enemy.y + enemy.vy * lead;

      // Check if we're aligned toward enemy
      const velDot = spd > 80 ? ((p.vx * dx + p.vy * dy) / (spd * d)) : 1;

      if (velDot < 0.2 && spd > 520) {
        // Overshot! Tap brake to snap turn back toward enemy
        rmb = true;
      } else {
        // Rev up to ram!
        lmb = d > 95;
        if (d < 290 && d > 110 && velDot > 0.72 && p.dashCharges > 0) {
          dash = true;
        }
      }

      // Trigger E skill smartly!
      if (p.eSkill && p.eCd <= 0) {
        const enemySpd = Combat.hypot(enemy.vx, enemy.vy);
        if (p.eSkill === 'mirror' && d < 165 && enemySpd > 480) skillE = true;
        else if (p.eSkill === 'hook' && d > 180 && d < 480) skillE = true;
        else if (p.eSkill === 'grav' && d > 140 && d < 420) skillE = true;
        else if (p.eSkill === 'swap' && d < 480 && (p.instability > 95 || curDist > arena.radius - 200)) skillE = true;
      }
    }

    p.input = { aimX, aimY, lmb, rmb, dash, skillE };
  }

  return { updateBots };
})();
