window.TIO = window.TIO || {};

TIO.AI = (() => {
  const C = TIO.Config;
  const P = TIO.Physics;

  function updateBots(world, dt) {
    for (const p of world.players) {
      if (!p.isBot || !p.alive) continue;
      computeBotInput(world, p, dt);
    }
  }

  function computeBotInput(world, p, dt) {
    if (!p._ai) {
      p._ai = {
        timer: Math.random() * 1.5,
        orbitDir: Math.random() < 0.5 ? 1 : -1,
        holdTime: 0,
        wantFire: false,
        wantReel: false,
        targetId: null
      };
    }
    const ai = p._ai;
    ai.timer -= dt;
    if (ai.holdTime > 0) ai.holdTime -= dt;

    let moveX = 0;
    let moveY = 0;
    let aimX = p.x + Math.cos(p.angle) * 200;
    let aimY = p.y + Math.sin(p.angle) * 200;
    let fire = false;
    let reel = false;
    let boost = false;

    // 1. Boundary avoidance
    const distFromCenter = P.hypot(p.x, p.y) || 1;
    const dangerEdge = world.arenaRadius - 210;
    const emergencyEdge = world.arenaRadius - 60;

    if (distFromCenter > dangerEdge) {
      const pullIn = Math.min(1.6, (distFromCenter - dangerEdge) / 140);
      moveX -= (p.x / distFromCenter) * pullIn;
      moveY -= (p.y / distFromCenter) * pullIn;
    }

    // 2. Spike avoidance (strong repulsion)
    let nearestSpike = null;
    let nearestSpikeDist = 9999;
    for (const s of world.spikes) {
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const d = P.hypot(dx, dy) || 1;
      if (d < nearestSpikeDist) {
        nearestSpikeDist = d;
        nearestSpike = s;
      }
      if (d < s.r + 165) {
        const rep = ((s.r + 165 - d) / 165) * 2.4;
        moveX += (dx / d) * rep;
        moveY += (dy / d) * rep;
        if (d < s.r + 75 && p.boostCd <= 0) {
          boost = true;
        }
      }
    }

    // 3. Emergency asteroid grapple if knocked outside ring!
    if (distFromCenter > emergencyEdge) {
      let bestAst = null;
      let bestD = 9999;
      for (const a of world.asteroids) {
        const d = P.hypot(a.x - p.x, a.y - p.y);
        if (d < C.HARPOON_RANGE - 20 && d < bestD && P.hypot(a.x, a.y) < distFromCenter) {
          bestD = d;
          bestAst = a;
        }
      }
      if (bestAst) {
        aimX = bestAst.x;
        aimY = bestAst.y;
        fire = true;
        reel = true;
        if (p.boostCd <= 0) boost = true;
        p.input = { moveX, moveY, aimX, aimY, fire, reel, boost };
        return;
      }
    }

    // Find closest enemy & closest ally
    let nearestEnemy = null;
    let nearestEnemyDist = 9999;
    let ally = null;
    let allyDist = 9999;

    for (const other of world.players) {
      if (!other.alive || other.id === p.id) continue;
      const d = P.hypot(other.x - p.x, other.y - p.y);
      if (P.areAllies(world, p, other)) {
        if (!other.isBot || d < allyDist) {
          ally = other;
          allyDist = d;
        }
      } else if (d < nearestEnemyDist) {
        nearestEnemyDist = d;
        nearestEnemy = other;
      }
    }

    // 4. Partner / Duos Chainsaw behavior!
    if (ally && world.mode === 'duos') {
      const allyLinkedToMe =
        ally.tether && ally.tether.state === 'latched' &&
        ally.tether.targetType === 'player' && ally.tether.targetId === p.id;
      const meLinkedToAlly =
        p.tether && p.tether.state === 'latched' &&
        p.tether.targetType === 'player' && p.tether.targetId === ally.id;

      // If we are linked in a chainsaw pair, maneuver to stretch rope across the enemy!
      if ((allyLinkedToMe || meLinkedToAlly) && nearestEnemy && nearestEnemyDist < 680) {
        // Aim to position on the far side of the enemy relative to ally so the line cuts through enemy
        const ex = nearestEnemy.x - ally.x;
        const ey = nearestEnemy.y - ally.y;
        const elen = P.hypot(ex, ey) || 1;
        const targetX = nearestEnemy.x + (ex / elen) * 155;
        const targetY = nearestEnemy.y + (ey / elen) * 155;
        const tx = targetX - p.x;
        const ty = targetY - p.y;
        const tlen = P.hypot(tx, ty) || 1;
        moveX += (tx / tlen) * 1.15;
        moveY += (ty / tlen) * 1.15;

        if (meLinkedToAlly) {
          fire = allyDist < C.TETHER_MAX_LEN - 20;
          aimX = ally.x;
          aimY = ally.y;
          // Keep taut, don't reel too tight
          reel = allyDist > 340;
        }
        p.input = { moveX, moveY, aimX, aimY, fire, reel, boost };
        return;
      }

      // If partner bot is near ally and enemy is nearby, latch onto ally to start Chainsaw!
      if (p.isPartner && !allyLinkedToMe && allyDist > 110 && allyDist < 420 && nearestEnemy && nearestEnemyDist < 540) {
        aimX = ally.x + ally.vx * 0.12;
        aimY = ally.y + ally.vy * 0.12;
        fire = true;
        // Strafe around enemy
        const dx = nearestEnemy.x - p.x;
        const dy = nearestEnemy.y - p.y;
        const d = P.hypot(dx, dy) || 1;
        moveX += (-dy / d) * ai.orbitDir * 0.9 + (dx / d) * 0.4;
        moveY += (dx / d) * ai.orbitDir * 0.9 + (dy / d) * 0.4;
        p.input = { moveX, moveY, aimX, aimY, fire, reel, boost };
        return;
      }

      // Otherwise escort ally loosely
      if (p.isPartner && allyDist > 290) {
        const dx = ally.x - p.x;
        const dy = ally.y - p.y;
        const d = P.hypot(dx, dy) || 1;
        moveX += (dx / d) * 0.95;
        moveY += (dy / d) * 0.95;
      }
    }

    // 5. Combat behavior when currently tethered
    if (p.tether && p.tether.state === 'latched') {
      if (p.tether.targetType === 'player') {
        // Whip enemy toward nearest spike or arena edge!
        const target = P.findPlayer(world, p.tether.targetId);
        if (target && target.alive && ai.holdTime > 0) {
          fire = true;
          aimX = target.x;
          aimY = target.y;
          reel = P.hypot(target.x - p.x, target.y - p.y) > 220;

          if (nearestSpike && nearestSpikeDist < 460) {
            // Pull sideways around spike so enemy swings into it
            const sx = nearestSpike.x - p.x;
            const sy = nearestSpike.y - p.y;
            const sd = P.hypot(sx, sy) || 1;
            moveX += (-sy / sd) * ai.orbitDir * 1.1;
            moveY += (sx / sd) * ai.orbitDir * 1.1;
          } else {
            // Swing radially
            const dx = target.x - p.x;
            const dy = target.y - p.y;
            const d = P.hypot(dx, dy) || 1;
            moveX += (-dy / d) * ai.orbitDir * 1.2;
            moveY += (dx / d) * ai.orbitDir * 1.2;
          }
          if (ai.holdTime < 0.35 && p.boostCd <= 0) {
            boost = true;
          }
          p.input = { moveX, moveY, aimX, aimY, fire, reel, boost };
          return;
        }
      } else if (p.tether.targetType === 'asteroid') {
        // Swing around asteroid and release at high speed!
        const spd = P.hypot(p.vx, p.vy);
        if (ai.holdTime > 0 && spd < 680) {
          fire = true;
          const dx = p.tether.tipX - p.x;
          const dy = p.tether.tipY - p.y;
          const d = P.hypot(dx, dy) || 1;
          moveX += (-dy / d) * ai.orbitDir * 1.1;
          moveY += (dx / d) * ai.orbitDir * 1.1;
          p.input = { moveX, moveY, aimX: p.tether.tipX, aimY: p.tether.tipY, fire, reel: false, boost };
          return;
        }
      }
    }

    // 6. Pick a goal: chase enemy, orbit asteroid, or collect orb
    if (nearestEnemy && nearestEnemyDist < 500) {
      const dx = nearestEnemy.x - p.x;
      const dy = nearestEnemy.y - p.y;
      const d = P.hypot(dx, dy) || 1;
      // Orbit & approach enemy
      moveX += (dx / d) * 0.72 + (-dy / d) * ai.orbitDir * 0.55;
      moveY += (dy / d) * 0.72 + (dx / d) * ai.orbitDir * 0.55;

      // Predict enemy lead & shoot harpoon
      aimX = nearestEnemy.x + nearestEnemy.vx * 0.16;
      aimY = nearestEnemy.y + nearestEnemy.vy * 0.16;
      if (ai.timer <= 0 && nearestEnemyDist < C.HARPOON_RANGE - 50) {
        fire = true;
        ai.holdTime = 1.1 + Math.random() * 1.1;
        ai.timer = 1.6 + Math.random() * 1.4;
        ai.orbitDir = Math.random() < 0.5 ? 1 : -1;
      }
    } else {
      // Grab an orb or swing an asteroid
      let bestOrb = null;
      let bestOrbD = 9999;
      for (const o of world.orbs) {
        const d = P.hypot(o.x - p.x, o.y - p.y);
        if (d < bestOrbD) { bestOrbD = d; bestOrb = o; }
      }
      if (bestOrb) {
        const dx = bestOrb.x - p.x;
        const dy = bestOrb.y - p.y;
        const d = P.hypot(dx, dy) || 1;
        moveX += (dx / d) * 0.85;
        moveY += (dy / d) * 0.85;
        aimX = bestOrb.x;
        aimY = bestOrb.y;
      }

      // Occasionally slingshot around a nearby asteroid
      if (ai.timer <= 0) {
        let nearAst = null;
        let nearAstD = 420;
        for (const a of world.asteroids) {
          const d = P.hypot(a.x - p.x, a.y - p.y);
          if (d > a.r + 70 && d < nearAstD) {
            nearAstD = d;
            nearAst = a;
          }
        }
        if (nearAst) {
          aimX = nearAst.x;
          aimY = nearAst.y;
          fire = true;
          ai.holdTime = 0.9 + Math.random() * 0.8;
          ai.timer = 2.2 + Math.random() * 1.8;
          ai.orbitDir = Math.random() < 0.5 ? 1 : -1;
        }
      }
    }

    p.input = { moveX, moveY, aimX, aimY, fire, reel, boost };
  }

  return { updateBots };
})();
