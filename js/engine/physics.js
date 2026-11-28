/* ==========================================================================
   KonkArena — Real Sub-Stepped Verlet Chain & Spiked Ball Physics Engine
   ========================================================================== */
window.KA = window.KA || {};

KA.Physics = (() => {

  function createChain(anchorX, anchorY, nodeCount, totalLength, angle) {
    const segLen = totalLength / (nodeCount - 1);
    const nodes = [];
    for (let i = 0; i < nodeCount; i++) {
      const x = anchorX + Math.cos(angle) * segLen * i;
      const y = anchorY + Math.sin(angle) * segLen * i;
      nodes.push({ x, y, oldX: x, oldY: y });
    }
    return {
      nodes,
      segLen,
      totalLength,
      vx: 0,
      vy: 0,
      speed: 0,
      heat: 0,         // 0..1 visual incandescent glow (white -> orange)
      spinAngle: 0,
      trail: [],       // Recent ball positions for glowing swing arc
      detached: false,
      detachTimer: 0,
      reelingIn: false
    };
  }

  function resizeChain(chain, newNodeCount, newLength) {
    const oldNodes = chain.nodes;
    const oldAnchor = oldNodes[0];
    const oldBall = oldNodes[oldNodes.length - 1];
    const dx = oldBall.x - oldAnchor.x;
    const dy = oldBall.y - oldAnchor.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const segLen = newLength / (newNodeCount - 1);
    const bvx = oldBall.x - oldBall.oldX;
    const bvy = oldBall.y - oldBall.oldY;

    const nodes = [];
    for (let i = 0; i < newNodeCount; i++) {
      const f = i / (newNodeCount - 1);
      const x = oldAnchor.x + ux * Math.min(dist, newLength) * f;
      const y = oldAnchor.y + uy * Math.min(dist, newLength) * f;
      nodes.push({ x, y, oldX: x - bvx * f, oldY: y - bvy * f });
    }
    chain.nodes = nodes;
    chain.segLen = segLen;
    chain.totalLength = newLength;
  }

  function stepWorld(dt, arena, gladiators, callbacks) {
    const substeps = KA.CONFIG.PHYSICS_SUBSTEPS;
    const subDt = dt / substeps;

    // 1. Update each gladiator's chain Verlet integration & constraints
    for (let s = 0; s < substeps; s++) {
      for (let i = 0; i < gladiators.length; i++) {
        const g = gladiators[i];
        if (!g.alive) continue;
        stepGladiatorChain(g, arena, subDt, callbacks);
      }

      // 2. Body-vs-Body separation
      for (let i = 0; i < gladiators.length; i++) {
        const a = gladiators[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < gladiators.length; j++) {
          const b = gladiators[j];
          if (!b.alive) continue;
          resolveBodyVsBody(a, b);
        }
      }

      // 3. Ball-vs-Ball elastic clash & Parry check!
      for (let i = 0; i < gladiators.length; i++) {
        const a = gladiators[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < gladiators.length; j++) {
          const b = gladiators[j];
          if (!b.alive) continue;
          resolveBallVsBall(a, b, subDt, callbacks);
        }
      }

      // 4. Ball-vs-Enemy Gladiator impact (speed-based damage!)
      for (let i = 0; i < gladiators.length; i++) {
        const attacker = gladiators[i];
        if (!attacker.alive) continue;
        for (let j = 0; j < gladiators.length; j++) {
          if (i === j) continue;
          const victim = gladiators[j];
          if (!victim.alive) continue;
          resolveBallVsGladiator(attacker, victim, subDt, callbacks);
        }
      }

      // 5. Gladiator body vs Arena Wall (including +10 Wall Slam bonus!)
      for (let i = 0; i < gladiators.length; i++) {
        const g = gladiators[i];
        if (!g.alive) continue;
        resolveBodyVsArena(g, arena, callbacks);
      }
    }

    // Post-substep derived stats (smoothed ball speed, heat glow, ribbon trail)
    for (let i = 0; i < gladiators.length; i++) {
      const g = gladiators[i];
      if (!g.alive) continue;
      const c = g.chain;
      const ball = c.nodes[c.nodes.length - 1];
      const rawVx = (ball.x - ball.oldX) / subDt;
      const rawVy = (ball.y - ball.oldY) / subDt;
      c.vx = rawVx;
      c.vy = rawVy;
      const spd = Math.hypot(rawVx, rawVy);
      c.speed = c.speed * 0.45 + spd * 0.55;

      // Heat glow ramps smoothly with ball speed (Light passive heats slightly faster!)
      const minSpd = KA.CONFIG.BALL_SPEED_DAMAGE_MIN * (g.getHeatThresholdMult ? g.getHeatThresholdMult() : 1.0);
      const maxSpd = KA.CONFIG.BALL_SPEED_DAMAGE_MAX;
      const targetHeat = Math.max(0, Math.min(1, (c.speed - minSpd * 0.55) / (maxSpd - minSpd * 0.55)));
      c.heat = c.heat + (targetHeat - c.heat) * Math.min(1, dt * 13);

      // Visual spin of the spiked ball
      c.spinAngle += (c.speed * 0.0085) * dt;

      // Trail ribbon for swinging ball
      c.trail.push({ x: ball.x, y: ball.y, heat: c.heat });
      const maxTrail = c.detached ? 20 : 14;
      while (c.trail.length > maxTrail) c.trail.shift();

      // Emit glowing fire embers when superheated!
      if (c.heat > 0.52 && Math.random() < c.heat * 0.72) {
        KA.Particles.spawnEmber(ball.x, ball.y, c.vx, c.vy);
      }
    }
  }

  function stepGladiatorChain(g, arena, subDt, callbacks) {
    const c = g.chain;
    const nodes = c.nodes;
    const lastIdx = nodes.length - 1;
    const anchor = g.getHandAnchor();
    const mass = g.getBallMass();
    const ballRadius = g.getBallRadius();

    // Update anchor node 0
    nodes[0].x = anchor.x;
    nodes[0].y = anchor.y;
    nodes[0].oldX = anchor.x;
    nodes[0].oldY = anchor.y;

    // Handle Cannonball detached timer & reel-in
    if (c.detached) {
      c.detachTimer -= subDt;
      if (c.detachTimer <= 0) {
        c.reelingIn = true;
      }
    }

    // Air drag per substep
    const dragLink = Math.pow(0.986, subDt * 60);
    const dragBall = Math.pow(
      c.detached ? 0.996 : (g.turboTimer > 0 ? 0.998 : KA.CONFIG.BALL_AIR_DRAG),
      subDt * 60
    );

    // Verlet position integration
    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const isBall = (i === lastIdx);
      const d = isBall ? dragBall : dragLink;

      let vx = (n.x - n.oldX) * d;
      let vy = (n.y - n.oldY) * d;

      // Clamp extreme velocity to keep simulation rock-solid & readable
      const maxStepVel = (c.detached ? 1320 : 1120) * subDt;
      const vLen = Math.hypot(vx, vy);
      if (vLen > maxStepVel) {
        vx = (vx / vLen) * maxStepVel;
        vy = (vy / vLen) * maxStepVel;
      }

      n.oldX = n.x;
      n.oldY = n.y;
      n.x += vx;
      n.y += vy;
    }

    const ball = nodes[lastIdx];

    // Special active skill forces on the ball!
    // 1. Anchor ("Вкопаться"): pull ball rapidly inward while swirling slightly
    if (g.anchorTimer > 0 && !c.detached) {
      const dx = g.x - ball.x;
      const dy = g.y - ball.y;
      const dist = Math.hypot(dx, dy) || 1;
      const lvl = g.getSkillLevel('lmb_anchor');
      const pullForce = (2600 + lvl * 550) * subDt * subDt;
      // Tangential swirl so pulling inward builds juicy circular velocity!
      const swirlDir = g.spinDir || 1;
      const tx = -dy / dist * swirlDir;
      const ty =  dx / dist * swirlDir;
      if (dist > 62) {
        ball.x += (dx / dist) * pullForce;
        ball.y += (dy / dist) * pullForce;
      }
      ball.x += tx * pullForce * 0.55;
      ball.y += ty * pullForce * 0.55;
    }

    // 2. Turbo Spin ("Турбо-крутка"): autonomous high-speed orbital spin around gladiator!
    if (g.turboTimer > 0 && !c.detached) {
      const dx = ball.x - g.x;
      const dy = ball.y - g.y;
      const dist = Math.hypot(dx, dy) || 1;
      const lvl = g.getSkillLevel('rmb_turbo');
      const spinDir = g.spinDir || 1;
      const tx = -dy / dist * spinDir;
      const ty =  dx / dist * spinDir;
      const targetOrbitalSpeed = 790 + lvl * 100;
      const curTan = ((ball.x - ball.oldX) * tx + (ball.y - ball.oldY) * ty) / subDt;
      const boost = Math.max(0, targetOrbitalSpeed - curTan) * 9.5 * subDt * subDt;
      ball.x += tx * boost;
      ball.y += ty * boost;
      // Gently push ball out to clean full orbit radius
      const desiredR = c.totalLength * 0.94;
      if (dist < desiredR) {
        ball.x += (dx / dist) * 1400 * subDt * subDt;
        ball.y += (dy / dist) * 1400 * subDt * subDt;
      }
    }

    // 3. Cannonball Reel-In (after 1.5s detached flight, zips back to gladiator!)
    if (c.detached && c.reelingIn) {
      const dx = anchor.x - ball.x;
      const dy = anchor.y - ball.y;
      const dist = Math.hypot(dx, dy);
      if (dist < c.totalLength * 0.92) {
        // Re-attach cleanly!
        c.detached = false;
        c.reelingIn = false;
        // Re-interpolate intermediate links cleanly between anchor and ball
        for (let i = 1; i < lastIdx; i++) {
          const f = i / lastIdx;
          nodes[i].x = anchor.x + (ball.x - anchor.x) * f;
          nodes[i].y = anchor.y + (ball.y - anchor.y) * f;
          nodes[i].oldX = nodes[i].x;
          nodes[i].oldY = nodes[i].y;
        }
        KA.Audio.playWhipSnap();
      } else {
        const lvl = g.getSkillLevel('rmb_cannon');
        const pull = (3200 + lvl * 500) * subDt * subDt;
        ball.x += (dx / dist) * pull;
        ball.y += (dy / dist) * pull;
      }
    }

    // Natural whip responsiveness: when body accelerates sharply perpendicular to chain,
    // help transfer clean rotational energy so spinning the mouse feels buttery and responsive!
    if (!c.detached && g.stunTimer <= 0) {
      const rx = ball.x - g.x;
      const ry = ball.y - g.y;
      const rLen = Math.hypot(rx, ry) || 1;
      // Cross product tells us which way the ball is orbiting
      const curVx = (ball.x - ball.oldX) / subDt;
      const curVy = (ball.y - ball.oldY) / subDt;
      const cross = rx * curVy - ry * curVx;
      if (Math.abs(cross) > 4000) g.spinDir = cross >= 0 ? 1 : -1;

      // Keep ball from getting stuck dead-center on top of the gladiator
      const minSelfDist = KA.CONFIG.BODY_RADIUS + ballRadius + 10;
      if (rLen < minSelfDist) {
        const push = (minSelfDist - rLen) * 0.35;
        ball.x += (rx / rLen) * push;
        ball.y += (ry / rLen) * push;
      }
    }

    // Iterative distance constraints (Jakobsen Verlet relaxation)
    if (!c.detached) {
      const segLen = c.segLen;
      const iterations = 7;
      for (let iter = 0; iter < iterations; iter++) {
        nodes[0].x = anchor.x;
        nodes[0].y = anchor.y;

        for (let i = 0; i < lastIdx; i++) {
          const a = nodes[i];
          const b = nodes[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.0001;
          // Chain links resist stretching (> segLen), allow slack (< segLen) with gentle smoothing
          if (dist > segLen) {
            const diff = (dist - segLen) / dist;
            if (i === 0) {
              b.x -= dx * diff;
              b.y -= dy * diff;
            } else {
              // Weight the heavy ball so chain pulls smoothly without rubbery bounce
              const wB = (i + 1 === lastIdx) ? (0.42 / Math.sqrt(mass)) : 0.5;
              const wA = 1.0 - wB;
              a.x += dx * diff * wA;
              a.y += dy * diff * wA;
              b.x -= dx * diff * wB;
              b.y -= dy * diff * wB;
            }
          }
        }

        // Direct max-tether constraint between anchor and ball (guarantees zero rubber stretch!)
        const tdx = ball.x - anchor.x;
        const tdy = ball.y - anchor.y;
        const tDist = Math.hypot(tdx, tdy) || 0.0001;
        if (tDist > c.totalLength) {
          const over = (tDist - c.totalLength) / tDist;
          ball.x -= tdx * over;
          ball.y -= tdy * over;
          // Heavy ball exerts a tiny physical tug on gladiator body for authentic weight feel!
          if (g.anchorTimer <= 0 && mass > 1.15) {
            g.vx += tdx * over * 2.2;
            g.vy += tdy * over * 2.2;
          }
        }
      }
    } else {
      // While detached (Cannonball), keep chain stub dangling naturally behind anchor
      for (let i = 1; i < lastIdx; i++) {
        const a = nodes[i - 1];
        const b = nodes[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        if (dist > c.segLen * 0.55) {
          const over = (dist - c.segLen * 0.55) / dist;
          b.x -= dx * over;
          b.y -= dy * over;
        }
      }
    }

    // Ball vs Arena Wall bounce
    const res = arena.resolveCircle(ball.x, ball.y, ballRadius);
    if (res.hit) {
      const vx = ball.x - ball.oldX;
      const vy = ball.y - ball.oldY;
      ball.x = res.x;
      ball.y = res.y;
      const dot = vx * res.nx + vy * res.ny;
      if (dot < 0) {
        const bounce = c.detached ? 0.88 : 0.72;
        const rvx = vx - (1 + bounce) * dot * res.nx;
        const rvy = vy - (1 + bounce) * dot * res.ny;
        ball.oldX = ball.x - rvx;
        ball.oldY = ball.y - rvy;

        const impactSpd = -dot / subDt;
        if (impactSpd > 260 && g.ballWallSfxCd <= 0) {
          g.ballWallSfxCd = 0.14;
          KA.Particles.spawnSparks(ball.x - res.nx * ballRadius, ball.y - res.ny * ballRadius, 8, '#ffbe55', 90, 320);
          KA.Particles.spawnDust(ball.x - res.nx * ballRadius, ball.y - res.ny * ballRadius, 4, arena.map.dustColor, 85);
          KA.Audio.playWallThud(Math.min(0.85, impactSpd / 900));
        }
      }
    }
  }

  function resolveBodyVsBody(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minDist = KA.CONFIG.BODY_RADIUS * 2;
    const dist = Math.hypot(dx, dy) || 0.001;
    if (dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const pen = (minDist - dist) * 0.5;
      const aAnchored = a.anchorTimer > 0;
      const bAnchored = b.anchorTimer > 0;
      if (!aAnchored) { a.x -= nx * pen; a.y -= ny * pen; }
      if (!bAnchored) { b.x += nx * pen; b.y += ny * pen; }

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const imp = -vn * 0.65;
        if (!aAnchored) { a.vx -= nx * imp; a.vy -= ny * imp; }
        if (!bAnchored) { b.vx += nx * imp; b.vy += ny * imp; }
      }
    }
  }

  function resolveBallVsBall(a, b, subDt, callbacks) {
    const ballA = a.chain.nodes[a.chain.nodes.length - 1];
    const ballB = b.chain.nodes[b.chain.nodes.length - 1];
    const rA = a.getBallRadius();
    const rB = b.getBallRadius();
    const minDist = rA + rB;

    const dx = ballB.x - ballA.x;
    const dy = ballB.y - ballA.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    if (dist >= minDist) return;

    const nx = dx / dist;
    const ny = dy / dist;
    const pen = minDist - dist;
    const mA = a.getBallMass();
    const mB = b.getBallMass();
    const invSum = 1 / (mA + mB);

    // Separate balls
    ballA.x -= nx * pen * (mB * invSum);
    ballA.y -= ny * pen * (mB * invSum);
    ballB.x += nx * pen * (mA * invSum);
    ballB.y += ny * pen * (mA * invSum);

    // Compute relative velocity
    const vxA = ballA.x - ballA.oldX;
    const vyA = ballA.y - ballA.oldY;
    const vxB = ballB.x - ballB.oldX;
    const vyB = ballB.y - ballB.oldY;

    const rvx = vxB - vxA;
    const rvy = vyB - vyA;
    const velAlongNormal = rvx * nx + rvy * ny;

    if (velAlongNormal < 0) {
      const restitution = 1.05; // Crisp lively metallic ricochet!
      const j = -(1 + restitution) * velAlongNormal / (1 / mA + 1 / mB);
      const impX = j * nx;
      const impY = j * ny;

      const nvxA = vxA - impX / mA;
      const nvyA = vyA - impY / mA;
      const nvxB = vxB + impX / mB;
      const nvyB = vyB + impY / mB;

      ballA.oldX = ballA.x - nvxA;
      ballA.oldY = ballA.y - nvyA;
      ballB.oldX = ballB.x - nvxB;
      ballB.oldY = ballB.y - nvyB;

      const relSpeed = Math.abs(velAlongNormal) / subDt;
      const clashKey = a.id < b.id ? `${a.id}_${b.id}` : `${b.id}_${a.id}`;
      const now = callbacks.getTime();
      if (!a._clashCd) a._clashCd = {};
      if (now - (a._clashCd[clashKey] || 0) > 0.14) {
        a._clashCd[clashKey] = now;
        const mx = (ballA.x + ballB.x) * 0.5;
        const my = (ballA.y + ballB.y) * 0.5;

        // Check RMB Parry!
        const aParry = a.parryTimer > 0;
        const bParry = b.parryTimer > 0;
        if (aParry && !bParry) {
          triggerParrySuccess(a, b, mx, my, nx, ny, subDt, callbacks);
        } else if (bParry && !aParry) {
          triggerParrySuccess(b, a, mx, my, -nx, -ny, subDt, callbacks);
        } else {
          // Standard ringing ricochet (0 damage, bright sparks!)
          const k = Math.max(0.35, Math.min(1.2, relSpeed / 850));
          KA.Particles.spawnSparks(mx, my, Math.floor(16 + k * 18), '#fff08a', 200, 620);
          KA.Particles.spawnRing(mx, my, 58 + k * 24, '#fff7ba', 5, 0.24);
          KA.Particles.spawnHitFlash(mx, my, 38, '#ffe066');
          KA.Audio.playBallClang(k);
          if (relSpeed > 450) {
            callbacks.triggerHitstop(KA.CONFIG.CLASH_HITSTOP);
            callbacks.triggerShake(5.5 * k);
          }
          if (relSpeed > 680) {
            KA.Particles.spawnText(mx, my - 12, 'ДЗЫНЬ!', '#fff099', 0.85);
          }
        }
      }
    }
  }

  function triggerParrySuccess(parrier, stunned, mx, my, nx, ny, subDt, callbacks) {
    const lvl = parrier.getSkillLevel('rmb_parry');
    const stunDur = 1.4 + (lvl - 1) * 0.35;
    stunned.stunTimer = Math.max(stunned.stunTimer, stunDur);
    parrier.parryTimer = 0;
    parrier.stats.parries++;

    // Blast stunned enemy's ball backward & knock enemy back
    const sb = stunned.chain.nodes[stunned.chain.nodes.length - 1];
    sb.oldX = sb.x - nx * 1050 * subDt;
    sb.oldY = sb.y - ny * 1050 * subDt;
    stunned.knockVx += nx * 360;
    stunned.knockVy += ny * 360;

    // Level 3 superheats parrier's ball immediately!
    if (lvl >= 3) {
      const pb = parrier.chain.nodes[parrier.chain.nodes.length - 1];
      pb.oldX = pb.x + ny * 980 * subDt;
      pb.oldY = pb.y - nx * 980 * subDt;
    }

    KA.Particles.spawnSparks(mx, my, 34, '#e07bff', 240, 760);
    KA.Particles.spawnRing(mx, my, 120, '#ffe054', 8, 0.38);
    KA.Particles.spawnHitFlash(mx, my, 64, '#ffe066');
    KA.Particles.spawnText(mx, my - 18, 'ПАРИРОВАНИЕ!', '#ffe054', 1.2);
    KA.Particles.spawnText(stunned.x, stunned.y - 34, 'ОГЛУШЁН!', '#f08cff', 1.0);
    KA.Audio.playParryStun();
    callbacks.triggerHitstop(0.085);
    callbacks.triggerShake(13);
  }

  function resolveBallVsGladiator(attacker, victim, subDt, callbacks) {
    if (victim.invulnTimer > 0) return;

    const ball = attacker.chain.nodes[attacker.chain.nodes.length - 1];
    const rBall = attacker.getBallRadius();
    const rBody = KA.CONFIG.BODY_RADIUS;
    const minDist = rBall + rBody;

    const dx = victim.x - ball.x;
    const dy = victim.y - ball.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    if (dist >= minDist) return;

    const nx = dx / dist;
    const ny = dy / dist;

    // Separate gently
    const pen = minDist - dist;
    if (victim.anchorTimer <= 0) {
      victim.x += nx * pen * 0.65;
      victim.y += ny * pen * 0.65;
    }
    ball.x -= nx * pen * 0.35;
    ball.y -= ny * pen * 0.35;

    // Check per-victim hit cooldown so 1 swing = 1 clean impact
    const now = callbacks.getTime();
    if (!attacker._hitCd) attacker._hitCd = {};
    if (now - (attacker._hitCd[victim.id] || 0) < 0.28) return;

    // Calculate true ball speed at the moment of impact!
    const bvx = (ball.x - ball.oldX) / subDt;
    const bvy = (ball.y - ball.oldY) / subDt;
    const ballSpeed = Math.hypot(bvx, bvy);
    const mass = attacker.getBallMass();

    // Check parry shield on victim body as emergency close-range guard too!
    if (victim.parryTimer > 0) {
      attacker._hitCd[victim.id] = now;
      triggerParrySuccess(victim, attacker, (ball.x + victim.x) * 0.5, (ball.y + victim.y) * 0.5, -nx, -ny, subDt, callbacks);
      return;
    }

    attacker._hitCd[victim.id] = now;

    // Speed threshold check:
    // Slow touch -> pushback ONLY (0 damage)!
    const minDmgSpeed = KA.CONFIG.BALL_SPEED_DAMAGE_MIN;
    const kbResist = victim.getKnockbackResist();

    if (ballSpeed < minDmgSpeed) {
      const push = (140 + ballSpeed * 0.45) * mass * kbResist;
      if (victim.anchorTimer <= 0) {
        victim.knockVx += nx * push;
        victim.knockVy += ny * push;
      }
      // Gentle ball bounce off body
      ball.oldX = ball.x + nx * 160 * subDt;
      ball.oldY = ball.y + ny * 160 * subDt;
      KA.Particles.spawnDust(victim.x, victim.y, 4, 'rgba(255,255,255,0.45)', 70);
      KA.Audio.playSoftBump();
      return;
    }

    // LETHAL / STRONG SWING DAMAGE CALCULATION (strictly from ball speed!)
    const t = Math.max(0, Math.min(1, (ballSpeed - minDmgSpeed) / (KA.CONFIG.BALL_SPEED_DAMAGE_MAX - minDmgSpeed)));
    // Curve so strong swings cleanly land in 25–45 range
    let rawDamage = KA.CONFIG.BALL_MIN_DAMAGE + Math.pow(t, 0.82) * (KA.CONFIG.BALL_MAX_DAMAGE - KA.CONFIG.BALL_MIN_DAMAGE);
    rawDamage *= attacker.getDamageMult();
    const damage = Math.round(rawDamage);

    // Impact direction blends ball velocity & collision normal
    const bDirX = bvx / (ballSpeed || 1);
    const bDirY = bvy / (ballSpeed || 1);
    const impDirX = (nx * 0.55 + bDirX * 0.45);
    const impDirY = (ny * 0.55 + bDirY * 0.45);
    const impLen = Math.hypot(impDirX, impDirY) || 1;
    const ix = impDirX / impLen;
    const iy = impDirY / impLen;

    // Apply chunky knockback!
    const knockPower = (270 + t * 390) * (0.85 + mass * 0.25) * kbResist;
    if (victim.anchorTimer <= 0) {
      victim.knockVx += ix * knockPower;
      victim.knockVy += iy * knockPower;
    }

    // Recoil on ball (heavier ball plows through more)
    const recoil = Math.max(0.2, 0.55 - mass * 0.15);
    ball.oldX = ball.x - (bvx * (1 - recoil) - ix * 120) * subDt;
    ball.oldY = ball.y - (bvy * (1 - recoil) - iy * 120) * subDt;

    // Apply damage & tracking for Wall Slam!
    victim.lastHitBy = attacker;
    victim.lastHitTime = now;
    victim.hitFlashTimer = 0.18;
    victim.hp = Math.max(0, victim.hp - damage);

    attacker.stats.damage += damage;
    if (damage > attacker.stats.maxHit) attacker.stats.maxHit = damage;

    // Hit-stop (50–80ms) + Screen Shake + Juicy Particles + Deep BOOM!
    const intensity = 0.4 + t * 0.85;
    const hitX = (ball.x + victim.x) * 0.5;
    const hitY = (ball.y + victim.y) * 0.5;

    const hitstop = KA.CONFIG.HITSTOP_MIN + t * (KA.CONFIG.HITSTOP_MAX - KA.CONFIG.HITSTOP_MIN);
    callbacks.triggerHitstop(hitstop);
    callbacks.triggerShake(7 + t * 14);
    KA.Audio.playHitBoom(intensity);

    const isCrit = damage >= 35;
    KA.Particles.spawnSparks(hitX, hitY, Math.floor(18 + t * 24), isCrit ? '#ff6a14' : '#ffe054', 220, 680, Math.atan2(iy, ix), 1.8);
    KA.Particles.spawnDust(victim.x, victim.y, 8, callbacks.getDustColor(), 145);
    KA.Particles.spawnRing(hitX, hitY, 64 + t * 48, isCrit ? '#ff7b18' : '#ffffff', isCrit ? 7 : 5, 0.28);
    KA.Particles.spawnHitFlash(hitX, hitY, 45 + t * 28, isCrit ? '#ff881a' : '#fff2a6');
    KA.Particles.spawnText(
      victim.x, victim.y - 26,
      isCrit ? `-${damage}!` : `-${damage}`,
      isCrit ? '#ff5522' : '#ffe45c',
      isCrit ? 1.32 : 1.05
    );

    if (victim.hp <= 0) {
      callbacks.onEliminate(victim, attacker, 'удар шаром');
    }
  }

  function resolveBodyVsArena(g, arena, callbacks) {
    const res = arena.resolveCircle(g.x, g.y, KA.CONFIG.BODY_RADIUS);
    if (!res.hit) return;

    g.x = res.x;
    g.y = res.y;

    const totalVx = g.vx + g.knockVx;
    const totalVy = g.vy + g.knockVy;
    const vn = totalVx * res.nx + totalVy * res.ny;

    if (vn < 0) {
      const impactSpeed = -vn;
      const now = callbacks.getTime();

      // Wall Slam Bonus (+10 damage) if recently knocked into the wall by an enemy!
      if (
        impactSpeed > KA.CONFIG.WALL_SLAM_MIN_SPEED &&
        g.lastHitBy &&
        (now - g.lastHitTime) < KA.CONFIG.WALL_SLAM_WINDOW &&
        (now - g.lastWallSlamTime) > 0.45
      ) {
        g.lastWallSlamTime = now;
        const bonus = KA.CONFIG.WALL_SLAM_BONUS;
        g.hp = Math.max(0, g.hp - bonus);
        g.hitFlashTimer = 0.2;
        g.lastHitBy.stats.damage += bonus;

        KA.Audio.playWallThud(1.1);
        KA.Particles.spawnDust(g.x - res.nx * 20, g.y - res.ny * 20, 12, callbacks.getDustColor(), 170);
        KA.Particles.spawnSparks(g.x - res.nx * 20, g.y - res.ny * 20, 10, '#ffb84d', 120, 360);
        KA.Particles.spawnRing(g.x, g.y, 70, '#ff8e38', 5, 0.28);
        KA.Particles.spawnText(g.x, g.y - 34, `СТЕНА -${bonus}!`, '#ff9c38', 1.12);
        callbacks.triggerShake(8);

        if (g.hp <= 0) {
          callbacks.onEliminate(g, g.lastHitBy, 'впечатан в стену');
        }
      } else if (impactSpeed > 180) {
        KA.Audio.playWallThud(0.45);
      }

      // Bounce knockback gently off the wooden arena wall (using pre-update dot products!)
      const kDot = g.knockVx * res.nx + g.knockVy * res.ny;
      if (kDot < 0) {
        g.knockVx -= 1.45 * kDot * res.nx;
        g.knockVy -= 1.45 * kDot * res.ny;
      }
      const vDot = g.vx * res.nx + g.vy * res.ny;
      if (vDot < 0) {
        g.vx -= vDot * res.nx;
        g.vy -= vDot * res.ny;
      }
    }
  }

  // Ghost LMB Airwave: gently nudges enemy balls' trajectories (ZERO damage!)
  function applyGhostWave(ghost, targetX, targetY, gladiators) {
    const dx = targetX - ghost.x;
    const dy = targetY - ghost.y;
    const dist = Math.hypot(dx, dy) || 1;
    const dirX = dx / dist;
    const dirY = dy / dist;

    KA.Audio.playGhostWave();
    KA.Particles.spawnRing(ghost.x + dirX * 26, ghost.y + dirY * 26, KA.CONFIG.GHOST_WAVE_RADIUS, '#59ffea', 7, 0.42);
    KA.Particles.spawnSparks(ghost.x + dirX * 24, ghost.y + dirY * 24, 14, '#8cfff0', 180, 440, Math.atan2(dirY, dirX), 1.1);

    const subDt = KA.CONFIG.FIXED_DT / KA.CONFIG.PHYSICS_SUBSTEPS;
    for (let i = 0; i < gladiators.length; i++) {
      const g = gladiators[i];
      if (!g.alive) continue;
      const ball = g.chain.nodes[g.chain.nodes.length - 1];
      const bdx = ball.x - ghost.x;
      const bdy = ball.y - ghost.y;
      const bDist = Math.hypot(bdx, bdy);
      if (bDist < KA.CONFIG.GHOST_WAVE_RADIUS) {
        const falloff = 1 - bDist / KA.CONFIG.GHOST_WAVE_RADIUS;
        const push = KA.CONFIG.GHOST_WAVE_IMPULSE * (0.45 + 0.55 * falloff) * subDt;
        const ux = bDist > 1 ? (bdx / bDist) * 0.5 + dirX * 0.5 : dirX;
        const uy = bDist > 1 ? (bdy / bDist) * 0.5 + dirY * 0.5 : dirY;
        const uLen = Math.hypot(ux, uy) || 1;
        ball.oldX -= (ux / uLen) * push;
        ball.oldY -= (uy / uLen) * push;
        KA.Particles.spawnSparks(ball.x, ball.y, 8, '#59ffea', 90, 260);
      }
    }
  }

  return {
    createChain,
    resizeChain,
    stepWorld,
    applyGhostWave
  };
})();
