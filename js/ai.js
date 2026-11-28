window.SD = window.SD || {};

SD.AI = (() => {
  const C = SD.Config;
  const MapUtil = SD.Map;
  const Combat = SD.Combat;

  function updateBots(world, dt) {
    if (world.phase !== 'fight') return;
    const diff = C.DIFFICULTIES[world.difficulty] || C.DIFFICULTIES.normal;

    for (const n of world.ninjas) {
      if (!n.isBot || !n.alive) continue;
      updateBot(world, n, dt, diff);
    }
  }

  function pickPatrolPoint(world) {
    // Favor bamboo bushes or central courtyard approaches
    if (Math.random() < 0.55) {
      const b = world.map.bushes[Math.floor(Math.random() * world.map.bushes.length)];
      return { x: b.x, y: b.y };
    }
    return {
      x: world.map.cx + (Math.random() - 0.5) * 900,
      y: world.map.cy + (Math.random() - 0.5) * 700
    };
  }

  function updateBot(world, n, dt, diff) {
    if (!n._ai) {
      n._ai = {
        goal: pickPatrolPoint(world),
        goalTimer: 2 + Math.random() * 2,
        lastSeen: null,
        lastSeenTime: 0,
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: 1.2,
        actionDelay: 0,
        stuckTimer: 0,
        prevX: n.x,
        prevY: n.y
      };
    }
    const ai = n._ai;
    ai.goalTimer -= dt;
    ai.strafeTimer -= dt;
    if (ai.actionDelay > 0) ai.actionDelay -= dt;

    if (ai.strafeTimer <= 0) {
      ai.strafeDir *= -1;
      ai.strafeTimer = 0.8 + Math.random() * 1.2;
    }

    // Detect wall snag while patrolling
    if (Combat.hypot(n.x - ai.prevX, n.y - ai.prevY) < 12 * dt) {
      ai.stuckTimer += dt;
      if (ai.stuckTimer > 0.45) {
        ai.goal = pickPatrolPoint(world);
        ai.stuckTimer = 0;
      }
    } else {
      ai.stuckTimer = 0;
    }
    ai.prevX = n.x; ai.prevY = n.y;

    let moveX = 0, moveY = 0;
    let aimX = n.x + Math.cos(n.angle) * 160;
    let aimY = n.y + Math.sin(n.angle) * 160;
    let lmb = false, rmb = false, parry = false, smoke = false, clone = false;

    // 1. Reactive PARRY against incoming shurikens or katana dashes!
    if (n.parryCd <= 0 && n.stunTimer <= 0) {
      for (const sh of world.shurikens) {
        if (sh.ownerId === n.id) continue;
        const dx = n.x - sh.x, dy = n.y - sh.y;
        const d = Combat.hypot(dx, dy);
        if (d < 150 && (dx * sh.vx + dy * sh.vy) > 0) {
          if (Math.random() < diff.parryChance) {
            aimX = sh.x; aimY = sh.y;
            parry = true;
          }
          break;
        }
      }
      if (!parry) {
        for (const o of world.ninjas) {
          if (!o.alive || o.id === n.id || !o.dash) continue;
          const d = Combat.hypot(o.x - n.x, o.y - n.y);
          if (d < 190 && Combat.canSee(world, n, o)) {
            if (Math.random() < diff.parryChance * 0.85) {
              aimX = o.x; aimY = o.y;
              parry = true;
            }
            break;
          }
        }
      }
    }

    // 2. Find closest VISIBLE threat (respecting walls, bushes, smoke — AND fooled by Clones!)
    let target = null;
    let targetDist = 9999;

    // Check real ninjas with honest Line-of-Sight + Stealth
    for (const o of world.ninjas) {
      if (!o.alive || o.id === n.id) continue;
      if (!Combat.canSee(world, n, o)) continue;
      const d = Combat.hypot(o.x - n.x, o.y - n.y);
      if (d < 680 && d < targetDist) {
        targetDist = d;
        target = o;
      }
    }

    // Check enemy CLONE DECOYS! Bots genuinely mistake clones for real ninjas!
    for (const cl of world.clones) {
      if (!cl.alive || cl.ownerId === n.id) continue;
      if (!MapUtil.hasLineOfSight(n.x, n.y, cl.x, cl.y, world.map)) continue;
      const d = Combat.hypot(cl.x - n.x, cl.y - n.y);
      if (d < 650 && d < targetDist) {
        targetDist = d;
        target = cl;
      }
    }

    if (target) {
      ai.lastSeen = { x: target.x, y: target.y };
      ai.lastSeenTime = world.time;

      const dx = target.x - n.x, dy = target.y - n.y;
      const d = targetDist || 1;
      const err = (Math.random() - 0.5) * diff.aimErr;
      const ang = Math.atan2(dy, dx) + err;
      aimX = n.x + Math.cos(ang) * d;
      aimY = n.y + Math.sin(ang) * d;

      // Defensive Smoke or Clone when wounded (1 HP)
      if (n.hp === 1 && Math.random() < diff.skillUse * 0.04) {
        if (n.smokeCd <= 0 && d < 320) smoke = true;
        else if (n.cloneCd <= 0 && d < 360) clone = true;
      }

      // Movement: stalk into katana range or strafe while throwing shurikens
      if (d > 195) {
        moveX += (dx / d) * 0.85 + (-dy / d) * ai.strafeDir * 0.45;
        moveY += (dy / d) * 0.85 + (dx / d) * ai.strafeDir * 0.45;
      } else {
        moveX += (-dy / d) * ai.strafeDir * 0.9 + (dx / d) * 0.25;
        moveY += (dx / d) * ai.strafeDir * 0.9 + (dy / d) * 0.25;
      }

      // Katana Iaido Dash-Slash when in lethal range!
      if (!parry && ai.actionDelay <= 0 && d <= C.KATANA_DASH_DIST - 10 && n.katanaCd <= 0) {
        lmb = true;
        ai.actionDelay = diff.reaction;
      } else if (!parry && ai.actionDelay <= 0 && d > 155 && d < 560 && n.shurikenCharges > 0 && n.shurikenFireCd <= 0) {
        rmb = true;
        ai.actionDelay = diff.reaction + 0.18;
      }

      // Aggressive Clone mindgame on higher difficulties
      if (!smoke && !clone && n.cloneCd <= 0 && d > 190 && d < 360 && Math.random() < diff.skillUse * 0.015) {
        clone = true;
      }
    } else {
      // No target in sight: stay inside Blood Moon or investigate last seen / patrol bushes!
      let dest = ai.goal;
      if (world.moonActive && Combat.hypot(n.x - world.map.cx, n.y - world.map.cy) > world.moonRadius - 120) {
        dest = { x: world.map.cx, y: world.map.cy };
      } else if (ai.lastSeen && (world.time - ai.lastSeenTime) < 4.5) {
        dest = ai.lastSeen;
        if (Combat.hypot(dest.x - n.x, dest.y - n.y) < 48) ai.lastSeen = null;
      } else if (ai.goalTimer <= 0 || Combat.hypot(dest.x - n.x, dest.y - n.y) < 45) {
        ai.goal = pickPatrolPoint(world);
        ai.goalTimer = 2.5 + Math.random() * 2.5;
        dest = ai.goal;
      }

      const dx = dest.x - n.x, dy = dest.y - n.y;
      const d = Combat.hypot(dx, dy) || 1;
      moveX = dx / d;
      moveY = dy / d;
      aimX = dest.x;
      aimY = dest.y;
    }

    n.input = { moveX, moveY, aimX, aimY, lmb, rmb, parry, smoke, clone };
  }

  return { updateBots };
})();
