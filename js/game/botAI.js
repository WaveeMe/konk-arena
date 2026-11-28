/* ==========================================================================
   KonkArena — Tactical Gladiator Bot AI (Orbital Spinning, Dodging & Skills)
   ========================================================================== */
window.KA = window.KA || {};

KA.BotAI = (() => {
  const aiMem = new Map();

  function resetAll() {
    aiMem.clear();
  }

  function getMem(bot) {
    if (!aiMem.has(bot.id)) {
      aiMem.set(bot.id, {
        orbitPhase: Math.random() * Math.PI * 2,
        orbitDir: Math.random() < 0.5 ? 1 : -1,
        switchTimer: 1.5 + Math.random() * 2.0,
        preferredBuild: ['anvil', 'whip', 'spinner'][Math.floor(Math.random() * 3)],
        targetId: null
      });
    }
    return aiMem.get(bot.id);
  }

  function computeCommand(bot, dt, arena, allGladiators, difficultyKey, seq) {
    const diff = KA.CONFIG.DIFFICULTY[difficultyKey] || KA.CONFIG.DIFFICULTY.normal;
    const mem = getMem(bot);
    mem.orbitPhase += dt * (3.8 + diff.spinSkill * 2.4) * mem.orbitDir;
    mem.switchTimer -= dt;
    if (mem.switchTimer <= 0) {
      mem.switchTimer = 1.6 + Math.random() * 2.4;
      if (Math.random() < 0.35) mem.orbitDir *= -1;
    }

    const livingEnemies = allGladiators.filter(g => g.alive && g.id !== bot.id);

    // ===== GHOST AI =====
    if (!bot.alive) {
      if (livingEnemies.length === 0) {
        return { playerId: bot.id, seq, mouseX: arena.cx, mouseY: arena.cy, lmbDown: false, rmbDown: false, lmbPressed: false, rmbPressed: false };
      }
      const target = livingEnemies[Math.abs(Math.floor(mem.orbitPhase * 0.2)) % livingEnemies.length];
      const tb = target.chain.nodes[target.chain.nodes.length - 1];
      const d = Math.hypot(tb.x - bot.x, tb.y - bot.y);
      const fireWave = bot.ghostWaveCd <= 0 && d < 145 && target.chain.speed > 450 && Math.random() < 0.08 * diff.skillChance;
      return {
        playerId: bot.id,
        seq,
        mouseX: tb.x,
        mouseY: tb.y,
        lmbDown: fireWave,
        rmbDown: false,
        lmbPressed: fireWave,
        rmbPressed: false
      };
    }

    // Pick closest living opponent (slight preference for lower HP to finish KOs!)
    let target = null;
    let bestScore = Infinity;
    for (const e of livingEnemies) {
      const dist = Math.hypot(e.x - bot.x, e.y - bot.y);
      const score = dist * (0.75 + (e.hp / 100) * 0.35);
      if (score < bestScore) {
        bestScore = score;
        target = e;
      }
    }

    if (!target) {
      return { playerId: bot.id, seq, mouseX: arena.cx, mouseY: arena.cy, lmbDown: false, rmbDown: false, lmbPressed: false, rmbPressed: false };
    }

    const distToEnemy = Math.hypot(target.x - bot.x, target.y - bot.y);
    const chainLen = bot.getChainLength();
    const myBall = bot.chain.nodes[bot.chain.nodes.length - 1];

    // 1. Danger Detection: check if ANY enemy's fast/hot ball is heading right at us!
    let dangerBall = null;
    let dangerDist = 9999;
    for (const e of livingEnemies) {
      const eb = e.chain.nodes[e.chain.nodes.length - 1];
      if (e.chain.speed < 440) continue;
      const d = Math.hypot(eb.x - bot.x, eb.y - bot.y);
      if (d < 135 && d < dangerDist) {
        // Check if moving toward bot
        const toBotX = bot.x - eb.x;
        const toBotY = bot.y - eb.y;
        const dot = toBotX * e.chain.vx + toBotY * e.chain.vy;
        if (dot > 0) {
          dangerDist = d;
          dangerBall = e;
        }
      }
    }

    let aimX = target.x;
    let aimY = target.y;
    let lmbPressed = false;
    let rmbPressed = false;

    if (dangerBall && Math.random() < diff.reaction) {
      // Dodge perpendicular to incoming enemy ball!
      const eb = dangerBall.chain.nodes[dangerBall.chain.nodes.length - 1];
      const dx = bot.x - eb.x;
      const dy = bot.y - eb.y;
      const len = Math.hypot(dx, dy) || 1;
      aimX = bot.x + (dx / len) * 140 + (-dy / len) * 90 * mem.orbitDir;
      aimY = bot.y + (dy / len) * 140 + ( dx / len) * 90 * mem.orbitDir;

      // Use Parry or Evade Dash or Anchor defensively!
      if (bot.skills.rmb && bot.skills.rmb.id === 'rmb_parry' && bot.rmbCd <= 0 && dangerDist < 105 && Math.random() < diff.skillChance) {
        rmbPressed = true;
      } else if (bot.lmbCd <= 0 && dangerDist < 95 && Math.random() < diff.skillChance) {
        const lid = bot.skills.lmb ? bot.skills.lmb.id : 'base_dash';
        if (lid === 'lmb_evade' || lid === 'base_dash' || lid === 'lmb_anchor') {
          lmbPressed = true;
        }
      }
    } else {
      // 2. Offensive Ball-Spin & Whip Positioning!
      // Maintain sweet-spot range around ~chainLen so our orbiting ball smashes the enemy!
      const idealRange = chainLen * 0.92;
      const angToEnemy = Math.atan2(target.y - bot.y, target.x - bot.x);

      if (bot.chain.speed < 500 && distToEnemy > 130) {
        // Wind up the ball by tracing a tight fast circle while closing in!
        const windRadius = 92;
        aimX = bot.x + Math.cos(mem.orbitPhase) * windRadius + Math.cos(angToEnemy) * 58 * diff.aggro;
        aimY = bot.y + Math.sin(mem.orbitPhase) * windRadius + Math.sin(angToEnemy) * 58 * diff.aggro;
      } else if (distToEnemy > idealRange + 45) {
        // Approach with a slight curving arc so ball stays hot!
        const curve = 0.45 * mem.orbitDir;
        aimX = bot.x + Math.cos(angToEnemy + curve) * 160;
        aimY = bot.y + Math.sin(angToEnemy + curve) * 160;
      } else {
        // Sweet spot! Cut sharply around opponent to whip the ball across their face!
        const tangent = angToEnemy + (Math.PI * 0.56) * mem.orbitDir;
        aimX = bot.x + Math.cos(tangent) * 145 + Math.cos(mem.orbitPhase) * 35;
        aimY = bot.y + Math.sin(tangent) * 145 + Math.sin(mem.orbitPhase) * 35;
      }

      // Offensive Skill Usage
      if (bot.lmbCd <= 0 && Math.random() < 0.045 * diff.skillChance) {
        const lid = bot.skills.lmb ? bot.skills.lmb.id : 'base_dash';
        if (lid === 'lmb_snap' && distToEnemy < chainLen * 1.45) {
          aimX = target.x + target.vx * 0.14;
          aimY = target.y + target.vy * 0.14;
          lmbPressed = true;
        } else if (lid === 'lmb_anchor' && distToEnemy < 165) {
          lmbPressed = true;
        } else if ((lid === 'base_dash' || lid === 'lmb_evade') && distToEnemy > 160 && distToEnemy < 310) {
          lmbPressed = true;
        }
      }

      if (bot.skills.rmb && bot.rmbCd <= 0 && Math.random() < 0.04 * diff.skillChance) {
        const rid = bot.skills.rmb.id;
        if (rid === 'rmb_cannon' && distToEnemy < 420 && Math.hypot(target.x - myBall.x, target.y - myBall.y) < 380) {
          aimX = target.x + target.vx * 0.18;
          aimY = target.y + target.vy * 0.18;
          rmbPressed = true;
        } else if (rid === 'rmb_turbo' && distToEnemy < chainLen * 1.35) {
          rmbPressed = true;
        } else if (rid === 'rmb_parry' && distToEnemy < 140 && target.chain.speed > 420) {
          rmbPressed = true;
        }
      }
    }

    // 3. Keep away from shrinking arena walls during Overtime!
    const dxC = bot.x - arena.cx;
    const dyC = bot.y - arena.cy;
    const maxSafeX = arena.baseRx * arena.scale * 0.78;
    const maxSafeY = arena.baseRy * arena.scale * 0.78;
    if (Math.abs(dxC) > maxSafeX || Math.abs(dyC) > maxSafeY) {
      aimX = aimX * 0.4 + arena.cx * 0.6;
      aimY = aimY * 0.4 + arena.cy * 0.6;
    }

    // Apply subtle human-like aim jitter based on difficulty
    aimX += (Math.random() - 0.5) * diff.aimJitter;
    aimY += (Math.random() - 0.5) * diff.aimJitter;

    return {
      playerId: bot.id,
      seq,
      mouseX: aimX,
      mouseY: aimY,
      lmbDown: lmbPressed,
      rmbDown: rmbPressed,
      lmbPressed,
      rmbPressed
    };
  }

  function pickDraftForBot(bot, options) {
    const mem = getMem(bot);
    // Prefer matching build synergy!
    const match = options.find(o => o.skill.build === mem.preferredBuild);
    if (match && Math.random() < 0.72) return match;
    return options[Math.floor(Math.random() * options.length)];
  }

  return { resetAll, computeCommand, pickDraftForBot };
})();
