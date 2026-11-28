window.RB = window.RB || {};

RB.Combat = (() => {
  const C = RB.Config;
  const Arena = RB.Arena;

  function hypot(dx, dy) { return Math.sqrt(dx * dx + dy * dy); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createMatch(opts) {
    return {
      targetWins: opts.targetWins || 3,
      ghostsEnabled: opts.ghostsEnabled !== false,
      round: 1,
      phase: 'countdown',
      phaseTimer: C.COUNTDOWN_TIME,
      roundTime: 0,
      time: 0,
      lastRoundWinnerId: null,
      lastRoundWinnerName: '',
      matchWinnerId: null,
      matchWinnerName: '',
      arena: Arena.createArena(),
      players: [],
      projectiles: [],
      gravBombs: [],
      mines: [],
      effects: [],
      events: []
    };
  }

  function createPlayer(match, opts) {
    const tid = C.TOPS[opts.topId] ? opts.topId : 'balance';
    const topSpec = C.TOPS[tid];
    const p = {
      id: opts.id,
      name: opts.name || 'Волчок',
      colorIdx: opts.colorIdx % C.COLORS.length,
      topId: tid,
      isBot: !!opts.isBot,
      wins: 0,
      totalKills: 0,

      // Build (persists across rounds)
      eSkill: null,
      passives: {
        turbo: 0,
        heavy: 0,
        grip: 0,
        spiky: 0,
        pinball: 0,
        shock: 0,
        vamp: 0,
        dashMine: 0,
        extraDash: 0
      },
      draftChoices: [],
      draftPicked: false,
      hasComeback: false,

      // Per-round physics state
      x: 0, y: 0, vx: 0, vy: 0,
      angle: 0,        // direction toward cursor
      spinAngle: 0,    // rapid Beyblade rotation!
      r: topSpec.radius,
      alive: true,
      isGhost: false,
      revving: false,
      braking: false,
      instability: 0,
      lavaTimer: 0,
      knockTimer: 0,
      mirrorTimer: 0,
      invulnTimer: 0,
      overdriveTimer: 0,
      padCd: 0,
      clashCd: 0,

      eCd: 0,
      dashCharges: 1,
      dashRecharge: 0,
      ghostGustCd: 0,

      lastAttackerId: null,
      lastAttackerTime: 0,
      trail: [],

      input: { aimX: 100, aimY: 0, lmb: false, rmb: false, dash: false, skillE: false },
      _prevLmb: false,
      _prevDash: false,
      _prevE: false
    };
    match.players.push(p);
    return p;
  }

  function startRound(match) {
    match.arena = Arena.createArena();
    match.projectiles = [];
    match.gravBombs = [];
    match.mines = [];
    match.effects = [];
    match.roundTime = 0;
    match.phase = 'countdown';
    match.phaseTimer = C.COUNTDOWN_TIME;

    const n = Math.max(1, match.players.length);
    const spawnR = 540;
    const baseAngle = Math.random() * Math.PI * 2;

    match.players.forEach((p, idx) => {
      const ang = baseAngle + (idx / n) * Math.PI * 2;
      const topSpec = C.TOPS[p.topId] || C.TOPS.balance;
      p.r = topSpec.radius + (p.passives.heavy || 0) * 1.6;
      p.x = Math.cos(ang) * spawnR;
      p.y = Math.sin(ang) * spawnR;
      p.vx = 0;
      p.vy = 0;
      p.angle = ang + Math.PI;
      p.spinAngle = Math.random() * 6.28;
      p.alive = true;
      p.isGhost = false;
      p.revving = false;
      p.braking = false;
      p.instability = 0;
      p.lavaTimer = 0;
      p.knockTimer = 0;
      p.mirrorTimer = 0;
      p.invulnTimer = 0.4;
      p.overdriveTimer = 0;
      p.padCd = 0;
      p.clashCd = 0;
      p.eCd = 0;
      p.dashCharges = 1 + (p.passives.extraDash || 0);
      p.dashRecharge = 0;
      p.ghostGustCd = 0;
      p.lastAttackerId = null;
      p.lastAttackerTime = 0;
      p.trail = [];
      p.draftChoices = [];
      p.draftPicked = false;
      p._prevLmb = false;
      p._prevDash = false;
      p._prevE = false;
    });

    match.events.push({ type: 'round_start', round: match.round });
  }

  function resetMatch(match) {
    match.round = 1;
    match.lastRoundWinnerId = null;
    match.lastRoundWinnerName = '';
    match.matchWinnerId = null;
    match.matchWinnerName = '';
    for (const p of match.players) {
      p.wins = 0;
      p.totalKills = 0;
      p.eSkill = null;
      for (const k in p.passives) p.passives[k] = 0;
    }
    startRound(match);
  }

  function findPlayer(match, id) {
    for (let i = 0; i < match.players.length; i++) {
      if (match.players[i].id === id) return match.players[i];
    }
    return null;
  }

  function generateDraftForPlayer(match, p) {
    const isComeback = match.lastRoundWinnerId && p.id !== match.lastRoundWinnerId;
    p.hasComeback = !!isComeback;

    const pool = C.CARDS.filter(card => {
      if (card.kind === 'skill' && p.eSkill === card.skillId) return false;
      return true;
    });

    const weights = isComeback
      ? { common: 22, rare: 44, epic: 34 }
      : { common: 56, rare: 32, epic: 12 };

    const picked = [];
    const avail = [...pool];
    while (picked.length < 3 && avail.length > 0) {
      let totalW = 0;
      for (const c of avail) totalW += weights[c.rarity] || 20;
      let r = Math.random() * totalW;
      let chosenIdx = 0;
      for (let i = 0; i < avail.length; i++) {
        r -= weights[avail[i].rarity] || 20;
        if (r <= 0) { chosenIdx = i; break; }
      }
      picked.push(avail.splice(chosenIdx, 1)[0]);
    }

    p.draftChoices = picked;
    p.draftPicked = false;
  }

  function applyDraftChoice(match, playerId, cardIndex) {
    if (match.phase !== 'draft') return false;
    const p = findPlayer(match, playerId);
    if (!p || p.draftPicked || !p.draftChoices.length) return false;

    const idx = clamp(cardIndex | 0, 0, p.draftChoices.length - 1);
    const card = p.draftChoices[idx];
    if (!card) return false;

    if (card.kind === 'skill') {
      p.eSkill = card.skillId;
    } else if (card.kind === 'passive') {
      p.passives[card.passiveKey] = (p.passives[card.passiveKey] || 0) + 1;
    }

    p.draftPicked = true;
    match.events.push({ type: 'card_picked', playerId: p.id, cardId: card.id, title: card.title });
    return true;
  }

  function applyExternalKnockback(match, victim, attacker, dirX, dirY, baseKB, instAdd) {
    if (!victim.alive || victim.invulnTimer > 0) return;
    const massDef = Math.pow(0.82, victim.passives.heavy || 0) / (C.TOPS[victim.topId] || C.TOPS.balance).mass;
    victim.instability = Math.min(250, victim.instability + instAdd);
    const instScale = 1 + victim.instability / 80;
    const finalKB = baseKB * instScale * clamp(massDef, 0.45, 1.35);

    victim.vx = victim.vx * 0.35 + dirX * finalKB;
    victim.vy = victim.vy * 0.35 + dirY * finalKB;
    victim.knockTimer = Math.max(victim.knockTimer, 0.42 + victim.instability / 360);

    if (attacker && attacker.id !== victim.id) {
      victim.lastAttackerId = attacker.id;
      victim.lastAttackerTime = match.time;
    }
  }

  function eliminatePlayer(match, victim, cause) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.isGhost = match.ghostsEnabled;
    victim.vx *= 0.25;
    victim.vy *= 0.25;
    victim.ghostGustCd = 2.0;

    let killer = null;
    if (victim.lastAttackerId && (match.time - victim.lastAttackerTime) <= C.KILL_CREDIT_WINDOW) {
      const cand = findPlayer(match, victim.lastAttackerId);
      if (cand && cand.id !== victim.id) killer = cand;
    }
    if (killer) killer.totalKills += 1;

    let text = '';
    if (cause === 'slam') {
      text = killer
        ? `🧱 ${killer.name} впечатал ${victim.name} сквозь колонну!`
        : `🧱 ${victim.name} разбился о колонну!`;
    } else {
      text = killer
        ? `🌋 ${killer.name} выбил ${victim.name} в лаву!`
        : `🌋 ${victim.name} вылетел в лаву`;
    }

    match.events.push({
      type: 'kill',
      cause,
      victimId: victim.id,
      killerId: killer ? killer.id : null,
      x: victim.x,
      y: victim.y,
      color: C.COLORS[victim.colorIdx].hex,
      text
    });
  }

  function damagePillar(match, pil, dmg, fxX, fxY) {
    if (!pil.alive) return;
    pil.hp -= dmg;
    if (pil.hp <= 0) {
      pil.alive = false;
      match.events.push({ type: 'pillar_break', x: pil.x, y: pil.y });
    } else {
      match.events.push({ type: 'pillar_crack', x: fxX, y: fxY });
    }
  }

  function triggerESkill(match, p, skillId) {
    const spec = C.SKILLS[skillId];
    if (!spec) return;
    p.eCd = spec.cd;
    const dirX = Math.cos(p.angle);
    const dirY = Math.sin(p.angle);

    if (skillId === 'mirror') {
      p.mirrorTimer = spec.duration;
      match.events.push({ type: 'skill_mirror', playerId: p.id, x: p.x, y: p.y });
    } else if (skillId === 'swap') {
      match.projectiles.push({
        id: 'sw_' + Math.random().toString(36).slice(2, 7),
        kind: 'swap',
        ownerId: p.id,
        color: '#e879f9',
        x: p.x + dirX * (p.r + 12),
        y: p.y + dirY * (p.r + 12),
        vx: dirX * 1400,
        vy: dirY * 1400,
        r: 15,
        life: 0.72,
        inst: 10,
        kb: 0,
        reflected: false
      });
      match.events.push({ type: 'skill_swap_cast', playerId: p.id, x: p.x, y: p.y });
    } else if (skillId === 'hook') {
      match.projectiles.push({
        id: 'hk_' + Math.random().toString(36).slice(2, 7),
        kind: 'hook',
        ownerId: p.id,
        color: '#38bdf8',
        x: p.x + dirX * (p.r + 12),
        y: p.y + dirY * (p.r + 12),
        vx: dirX * 1350,
        vy: dirY * 1350,
        r: 16,
        life: 0.65,
        inst: 15,
        kb: 680,
        reflected: false
      });
      match.events.push({ type: 'skill_hook', playerId: p.id, x: p.x, y: p.y });
    } else if (skillId === 'grav') {
      match.gravBombs.push({
        id: 'gb_' + Math.random().toString(36).slice(2, 7),
        ownerId: p.id,
        color: '#a855f7',
        x: p.x + dirX * (p.r + 14),
        y: p.y + dirY * (p.r + 14),
        vx: dirX * 650,
        vy: dirY * 650,
        timer: 1.1,
        maxTimer: 1.1,
        pullRadius: 280
      });
      match.events.push({ type: 'skill_grav', playerId: p.id, x: p.x, y: p.y });
    } else if (skillId === 'blink') {
      const ax = p.input.aimX - p.x, ay = p.input.aimY - p.y;
      const d = Math.min(340, hypot(ax, ay));
      const oldX = p.x, oldY = p.y;
      p.x += dirX * d;
      p.y += dirY * d;
      p.vx = dirX * 320;
      p.vy = dirY * 320;
      p.knockTimer = 0;
      p.invulnTimer = 0.22;
      match.effects.push({ type: 'beam', ax: oldX, ay: oldY, bx: p.x, by: p.y, color: '#fde047', life: 0.26, maxLife: 0.26 });
      match.events.push({ type: 'skill_blink', playerId: p.id, ox: oldX, oy: oldY, x: p.x, y: p.y });
    }
  }

  // ================= CORE SPINNING TOP COLLISION =================
  function resolveTopCollision(match, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = hypot(dx, dy) || 0.01;
    const minD = a.r + b.r;
    if (dist >= minD) return;

    const nx = dx / dist;
    const ny = dy / dist;

    // Separate overlap cleanly
    const overlap = minD - dist + 0.5;
    const topA = C.TOPS[a.topId] || C.TOPS.balance;
    const topB = C.TOPS[b.topId] || C.TOPS.balance;
    const massA = topA.mass * (1 + (a.passives.heavy || 0) * 0.28);
    const massB = topB.mass * (1 + (b.passives.heavy || 0) * 0.28);
    const totM = massA + massB;

    a.x -= nx * overlap * (massB / totM);
    a.y -= ny * overlap * (massB / totM);
    b.x += nx * overlap * (massA / totM);
    b.y += ny * overlap * (massA / totM);

    // Relative closing speed along impact normal
    const closing = -((b.vx - a.vx) * nx + (b.vy - a.vy) * ny);
    if (closing <= -40) return; // already separating fast

    const rawImpact = Math.max(0, closing);
    const intensity = clamp(rawImpact / 460, 0.16, 1);

    // Weighty Beyblade collision scaled cleanly to calm tempo!
    const baseImpulse = 210 + rawImpact * (1.22 + Math.min(1.05, rawImpact / 440));

    // Speed + Mass momentum dominance: faster/heavier charger dominates the hit!
    const chargeA = Math.max(0, a.vx * nx + a.vy * ny) * massA * (a.overdriveTimer > 0 ? 1.35 : 1);
    const chargeB = Math.max(0, -(b.vx * nx + b.vy * ny)) * massB * (b.overdriveTimer > 0 ? 1.35 : 1);
    const chargeSum = chargeA + chargeB + 90;

    let bShare = clamp(0.18 + (chargeA / chargeSum) * 0.9, 0.16, 0.95);
    let aShare = clamp(0.18 + (chargeB / chargeSum) * 0.9, 0.16, 0.95);

    // Archetype bounce + Spiky Rim passive
    const atkMultA = topA.bounceMult * (1 + (a.passives.spiky || 0) * 0.3) * (a.overdriveTimer > 0 ? 1.3 : 1);
    const atkMultB = topB.bounceMult * (1 + (b.passives.spiky || 0) * 0.3) * (b.overdriveTimer > 0 ? 1.3 : 1);

    // 🪞 Mirror Rim Counter!
    let mirrorTriggered = null;
    if (a.mirrorTimer > 0 && b.mirrorTimer <= 0) {
      bShare *= 2.1;
      aShare *= 0.25;
      mirrorTriggered = a;
    } else if (b.mirrorTimer > 0 && a.mirrorTimer <= 0) {
      aShare *= 2.1;
      bShare *= 0.25;
      mirrorTriggered = b;
    }

    // Instability gain scales with collision severity!
    const instBase = 9 + (rawImpact / 14);
    const instToB = instBase * bShare * (1 + (a.passives.spiky || 0) * 0.25);
    const instToA = instBase * aShare * (1 + (b.passives.spiky || 0) * 0.25);

    if (a.invulnTimer <= 0) a.instability = Math.min(250, a.instability + instToA);
    if (b.invulnTimer <= 0) b.instability = Math.min(250, b.instability + instToB);

    const instScaleA = 1 + a.instability / 78;
    const instScaleB = 1 + b.instability / 78;

    const pushA = baseImpulse * aShare * atkMultB * instScaleA / Math.pow(massA, 0.72);
    const pushB = baseImpulse * bShare * atkMultA * instScaleB / Math.pow(massB, 0.72);

    // Preserve tangential velocity, apply strong readable knockback!
    const tangX = -ny, tangY = nx;
    const aTang = a.vx * tangX + a.vy * tangY;
    const bTang = b.vx * tangX + b.vy * tangY;

    if (a.invulnTimer <= 0) {
      a.vx = tangX * aTang * 0.68 - nx * clamp(pushA, 150, C.HARD_MAX_SPEED);
      a.vy = tangY * aTang * 0.68 - ny * clamp(pushA, 150, C.HARD_MAX_SPEED);
      if (pushA > 240) a.knockTimer = Math.max(a.knockTimer, 0.36 + intensity * 0.38);
      a.lastAttackerId = b.id;
      a.lastAttackerTime = match.time;
    }

    if (b.invulnTimer <= 0) {
      b.vx = tangX * bTang * 0.68 + nx * clamp(pushB, 150, C.HARD_MAX_SPEED);
      b.vy = tangY * bTang * 0.68 + ny * clamp(pushB, 150, C.HARD_MAX_SPEED);
      if (pushB > 240) b.knockTimer = Math.max(b.knockTimer, 0.36 + intensity * 0.38);
      b.lastAttackerId = a.id;
      b.lastAttackerTime = match.time;
    }

    // Vampirism passive cools instability on hard hits!
    if (rawImpact > 240) {
      if (a.passives.vamp > 0 && chargeA >= chargeB * 0.7) {
        a.instability = Math.max(0, a.instability - 20 * a.passives.vamp);
      }
      if (b.passives.vamp > 0 && chargeB >= chargeA * 0.7) {
        b.instability = Math.max(0, b.instability - 20 * b.passives.vamp);
      }
    }

    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;

    // 💥 Explosive Contact passive shockwave!
    const shockLvl = Math.max(a.passives.shock || 0, b.passives.shock || 0);
    if (shockLvl > 0 && rawImpact > 260) {
      const sRad = 155 + shockLvl * 35;
      match.effects.push({ type: 'ring', x: mx, y: my, r: sRad, color: '#fb923c', life: 0.3, maxLife: 0.3 });
      for (const o of match.players) {
        if (!o.alive || o.id === a.id || o.id === b.id) continue;
        const ox = o.x - mx, oy = o.y - my;
        const od = hypot(ox, oy) || 1;
        if (od <= sRad + o.r) {
          applyExternalKnockback(match, o, chargeA >= chargeB ? a : b, ox / od, oy / od, 460 + shockLvl * 120, 22);
        }
      }
    }

    if (intensity > 0.45) {
      match.effects.push({
        type: 'ring', x: mx, y: my,
        r: 70 + intensity * 75,
        color: mirrorTriggered ? '#fde047' : '#ffffff',
        life: 0.24, maxLife: 0.24
      });
    }

    if (mirrorTriggered) {
      match.events.push({ type: 'reflect', playerId: mirrorTriggered.id, x: mx, y: my, nx, ny });
    } else {
      match.events.push({
        type: 'top_clash',
        aId: a.id,
        bId: b.id,
        x: mx,
        y: my,
        nx,
        ny,
        force: Math.round(Math.max(pushA, pushB)),
        intensity,
        mega: rawImpact > 360 || Math.max(pushA, pushB) > 760
      });
    }
  }

  function step(match, dt) {
    match.events.length = 0;
    match.time += dt;

    for (let i = match.effects.length - 1; i >= 0; i--) {
      match.effects[i].life -= dt;
      if (match.effects[i].life <= 0) match.effects.splice(i, 1);
    }

    if (match.phase === 'countdown') {
      match.phaseTimer -= dt;
      // Tops spin in place eagerly during countdown!
      for (const p of match.players) p.spinAngle += 14 * dt;
      if (match.phaseTimer <= 0) {
        match.phase = 'fight';
        match.events.push({ type: 'fight_go' });
      }
      return;
    }

    if (match.phase === 'round_end') {
      match.phaseTimer -= dt;
      for (const p of match.players) if (p.alive) p.spinAngle += 12 * dt;
      if (match.phaseTimer <= 0) {
        const champ = match.players.find(p => p.wins >= match.targetWins);
        if (champ) {
          match.phase = 'match_over';
          match.matchWinnerId = champ.id;
          match.matchWinnerName = champ.name;
          match.events.push({ type: 'match_over', winnerId: champ.id, winnerName: champ.name });
        } else {
          match.phase = 'draft';
          match.phaseTimer = C.DRAFT_TIME;
          for (const p of match.players) generateDraftForPlayer(match, p);
          match.events.push({ type: 'draft_start' });
        }
      }
      return;
    }

    if (match.phase === 'draft') {
      match.phaseTimer -= dt;
      for (const p of match.players) {
        if (p.isBot && !p.draftPicked && match.phaseTimer < C.DRAFT_TIME - 1.1) {
          let bestIdx = 0, bestRank = -1;
          const rankMap = { common: 1, rare: 2, epic: 3 };
          p.draftChoices.forEach((c, idx) => {
            const sc = (rankMap[c.rarity] || 1) + Math.random() * 0.9;
            if (sc > bestRank) { bestRank = sc; bestIdx = idx; }
          });
          applyDraftChoice(match, p.id, bestIdx);
        }
      }
      const allPicked = match.players.every(p => p.draftPicked);
      if (allPicked || match.phaseTimer <= 0) {
        for (const p of match.players) {
          if (!p.draftPicked) applyDraftChoice(match, p.id, 0);
        }
        match.round += 1;
        startRound(match);
      }
      return;
    }

    if (match.phase === 'match_over') return;

    // ================= FIGHT PHASE =================
    match.roundTime += dt;
    Arena.updateArena(match.arena, match.roundTime, dt, match.events);

    // 1. Update Spinning Tops & Ghosts
    for (const p of match.players) {
      const inp = p.input;
      const adx = inp.aimX - p.x;
      const ady = inp.aimY - p.y;
      const distCursor = hypot(adx, ady);
      if (distCursor > 3) p.angle = Math.atan2(ady, adx);

      // Ghost mode (cursor-steered floating ghost!)
      if (!p.alive) {
        if (p.isGhost) {
          if (p.ghostGustCd > 0) p.ghostGustCd = Math.max(0, p.ghostGustCd - dt);
          if (distCursor > 25) {
            p.vx = p.vx * 0.92 + (adx / distCursor) * 44;
            p.vy = p.vy * 0.92 + (ady / distCursor) * 44;
          } else {
            p.vx *= 0.9; p.vy *= 0.9;
          }
          p.x = clamp(p.x + p.vx * dt, -C.ISLAND_RADIUS - 150, C.ISLAND_RADIUS + 150);
          p.y = clamp(p.y + p.vy * dt, -C.ISLAND_RADIUS - 150, C.ISLAND_RADIUS + 150);

          const wantGust = (inp.lmb && !p._prevLmb) || (inp.dash && !p._prevDash);
          if (wantGust && p.ghostGustCd <= 0) {
            p.ghostGustCd = C.GHOST_GUST_CD;
            match.effects.push({ type: 'ring', x: p.x, y: p.y, r: C.GHOST_GUST_RADIUS, color: '#d8b4fe', life: 0.35, maxLife: 0.35 });
            match.events.push({ type: 'ghost_gust', playerId: p.id, x: p.x, y: p.y });
            for (const o of match.players) {
              if (!o.alive) continue;
              const dx = o.x - p.x, dy = o.y - p.y;
              const d = hypot(dx, dy) || 1;
              if (d <= C.GHOST_GUST_RADIUS) {
                o.vx += (dx / d) * C.GHOST_GUST_FORCE;
                o.vy += (dy / d) * C.GHOST_GUST_FORCE;
              }
            }
          }
          p._prevLmb = !!inp.lmb;
          p._prevDash = !!inp.dash;
        }
        continue;
      }

      // Tick timers
      if (p.eCd > 0) p.eCd = Math.max(0, p.eCd - dt);
      if (p.knockTimer > 0) p.knockTimer = Math.max(0, p.knockTimer - dt);
      if (p.mirrorTimer > 0) p.mirrorTimer = Math.max(0, p.mirrorTimer - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.overdriveTimer > 0) p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
      if (p.padCd > 0) p.padCd = Math.max(0, p.padCd - dt);

      // Dash recharge
      const maxDash = 1 + (p.passives.extraDash || 0);
      const dashInt = C.DASH_CD * Math.pow(0.8, p.passives.extraDash || 0);
      if (p.dashCharges < maxDash) {
        p.dashRecharge += dt;
        if (p.dashRecharge >= dashInt) { p.dashRecharge = 0; p.dashCharges += 1; }
      } else {
        p.dashRecharge = 0;
      }

      // ================= CURSOR-STEERED SPINNING TOP PHYSICS =================
      const top = C.TOPS[p.topId] || C.TOPS.balance;
      const onIce = Arena.isOnIce(match.arena, p.x, p.y);
      const turboMult = 1 + (p.passives.turbo || 0) * 0.20;
      const overdriveMult = p.overdriveTimer > 0 ? 1.24 : 1.0;

      p.braking = !!inp.rmb;
      p.revving = !!inp.lmb && !p.braking;

      const curSpd = hypot(p.vx, p.vy);
      const speedRatio = clamp(curSpd / C.SPEED_DRIFT_REF, 0, 1.35);
      const gripStat = top.gripMult * (1 + (p.passives.grip || 0) * 0.32) * (onIce ? C.ICE_GRIP_MULT : 1);

      // Gentle, physical turn-authority drop with speed (still feels heavy without losing control!)
      let turnAuthority = 1 / (1 + speedRatio * speedRatio * (0.92 / gripStat));
      turnAuthority = clamp(turnAuthority, 0.42, 1.0);
      if (p.braking) turnAuthority = Math.min(1.0, turnAuthority + 0.48);
      if (p.knockTimer > 0.1) turnAuthority *= 0.22;

      const pull = clamp((distCursor - 16) / 135, 0, 1);
      if (pull > 0.01 && distCursor > 1) {
        const desX = adx / distCursor;
        const desY = ady / distCursor;

        const baseAcc = C.BASE_ACCEL * top.accelMult * turboMult * overdriveMult * (p.revving ? C.REV_ACCEL_MULT : 1);
        const effAcc = baseAcc * pull * (p.braking ? 0.55 : 1) * (p.knockTimer > 0.1 ? 0.24 : 1);

        if (curSpd > 30) {
          // Decompose desired pull into along-velocity (acceleration) & perpendicular (turning!)
          const velX = p.vx / curSpd;
          const velY = p.vy / curSpd;
          const along = desX * velX + desY * velY;
          const perpX = desX - velX * along;
          const perpY = desY - velY * along;

          // Steady, weighty spin-up; turning stays responsive with smooth gyroscope inertia
          const maxDrive = (p.revving ? C.REV_MAX_SPEED : C.BASE_MAX_SPEED) * top.maxSpdMult * turboMult * overdriveMult;
          const fwdScale = (along > 0 && curSpd > maxDrive) ? 0.05 : 1.0;

          p.vx += (velX * along * fwdScale + perpX * turnAuthority * 1.45) * effAcc * dt;
          p.vy += (velY * along * fwdScale + perpY * turnAuthority * 1.45) * effAcc * dt;

          // Smooth lateral alignment (stronger grip at low/mid speed, graceful wide arcs at peak speed)
          const latAlign = (p.braking ? 5.6 : 2.35) * gripStat * turnAuthority * dt;
          const latDot = p.vx * (-desY) + p.vy * desX;
          p.vx -= (-desY) * latDot * Math.min(0.65, latAlign);
          p.vy -= desX * latDot * Math.min(0.65, latAlign);
        } else {
          p.vx += desX * effAcc * dt;
          p.vy += desY * effAcc * dt;
        }
      }

      // Launch Dash (Space) — explosive burst toward cursor!
      if (inp.dash && !p._prevDash && p.dashCharges > 0) {
        const bx = Math.cos(p.angle), by = Math.sin(p.angle);
        const oldX = p.x, oldY = p.y;
        p.vx = p.vx * 0.35 + bx * C.DASH_IMPULSE * turboMult;
        p.vy = p.vy * 0.35 + by * C.DASH_IMPULSE * turboMult;
        p.dashCharges -= 1;
        p.knockTimer = 0;
        match.events.push({ type: 'dash', playerId: p.id, x: p.x, y: p.y });

        if (p.passives.dashMine > 0) {
          match.mines.push({
            id: 'mn_' + Math.random().toString(36).slice(2, 7),
            ownerId: p.id,
            color: C.COLORS[p.colorIdx].hex,
            x: oldX, y: oldY,
            armTimer: 0.35, life: 11,
            level: p.passives.dashMine
          });
        }
      }
      p._prevDash = !!inp.dash;

      // Active E Skill
      if (inp.skillE && !p._prevE && p.eCd <= 0 && p.eSkill) {
        triggerESkill(match, p, p.eSkill);
      }
      p._prevE = !!inp.skillE;
      p._prevLmb = !!inp.lmb;

      // Drag (braking kills drift; launched tops carry heavy knockback glide!)
      let dragBase = p.braking
        ? (onIce ? 0.945 : C.BRAKE_DRAG)
        : (onIce ? 0.997 : C.BASE_DRAG);
      if (p.knockTimer > 0 && !p.braking) dragBase = Math.max(dragBase, C.KNOCK_DRAG);
      const dragPow = Math.pow(dragBase, dt * 60);
      p.vx *= dragPow;
      p.vy *= dragPow;

      const finalSpd = hypot(p.vx, p.vy);
      if (finalSpd > C.HARD_MAX_SPEED) {
        const sc = C.HARD_MAX_SPEED / finalSpd;
        p.vx *= sc; p.vy *= sc;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Spin blade animation speeds up with velocity + revving!
      p.spinAngle += (8 + finalSpd * 0.032 + (p.revving ? 10 : 0)) * dt;

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 14) p.trail.shift();

      // Jump Pads
      if (p.padCd <= 0) {
        for (const pad of match.arena.jumpPads) {
          if (hypot(p.x - pad.x, p.y - pad.y) <= pad.r + p.r * 0.5) {
            p.vx = pad.dirX * pad.power;
            p.vy = pad.dirY * pad.power;
            p.padCd = 0.5;
            pad.flash = 1;
            match.events.push({ type: 'jump_pad', x: pad.x, y: pad.y, playerId: p.id });
            break;
          }
        }
      }

      // Obelisk Runes
      for (let ri = match.arena.runes.length - 1; ri >= 0; ri--) {
        const rn = match.arena.runes[ri];
        if (hypot(p.x - rn.x, p.y - rn.y) <= p.r + rn.r + 6) {
          if (rn.kind === 'overdrive') p.overdriveTimer = 7.5;
          else p.instability = Math.max(0, p.instability - 55);
          match.events.push({ type: 'rune_pickup', playerId: p.id, name: p.name, kind: rn.kind, x: rn.x, y: rn.y });
          match.arena.runes.splice(ri, 1);
        }
      }

      // Central Obelisk bounce (with Pinball boost!)
      const ob = match.arena.obelisk;
      {
        const dx = p.x - ob.x, dy = p.y - ob.y;
        const d = hypot(dx, dy) || 0.01;
        const minD = p.r + ob.r;
        if (d < minD) {
          const nx = dx / d, ny = dy / d;
          p.x = ob.x + nx * minD; p.y = ob.y + ny * minD;
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) {
            const pb = 1 + (p.passives.pinball || 0) * 0.38 + (p.topId === 'ricochet' ? 0.18 : 0);
            p.vx = (p.vx - 1.85 * vn * nx) * pb;
            p.vy = (p.vy - 1.85 * vn * ny) * pb;
            if (p.passives.pinball > 0 || p.topId === 'ricochet') {
              match.events.push({ type: 'pinball', x: ob.x + nx * ob.r, y: ob.y + ny * ob.r });
            }
          }
        }
      }

      // Destructible Pillars (Pinball ricochet OR Wall-Slam shatter!)
      for (const pil of match.arena.pillars) {
        if (!pil.alive) continue;
        const dx = p.x - pil.x, dy = p.y - pil.y;
        const d = hypot(dx, dy) || 0.01;
        const minD = p.r + pil.r;
        if (d < minD) {
          const nx = dx / d, ny = dy / d;
          const impactSpd = -(p.vx * nx + p.vy * ny);
          if (p.knockTimer > 0 && impactSpd >= C.WALL_SLAM_SPEED) {
            damagePillar(match, pil, 3, p.x, p.y);
            if (p.instability >= C.WALL_SLAM_LETHAL_INST) {
              eliminatePlayer(match, p, 'slam');
              break;
            } else {
              p.instability = Math.min(250, p.instability + 34);
              p.vx -= 1.65 * (-impactSpd) * nx;
              p.vy -= 1.65 * (-impactSpd) * ny;
              match.events.push({ type: 'top_clash', x: p.x, y: p.y, intensity: 0.75, mega: false });
            }
          } else {
            p.x = pil.x + nx * minD; p.y = pil.y + ny * minD;
            if (impactSpd > 0) {
              const pb = 1 + (p.passives.pinball || 0) * 0.38 + (p.topId === 'ricochet' ? 0.18 : 0);
              p.vx = (p.vx + 1.82 * impactSpd * nx) * pb;
              p.vy = (p.vy + 1.82 * impactSpd * ny) * pb;
              if (impactSpd > 380) {
                damagePillar(match, pil, 1, pil.x + nx * pil.r, pil.y + ny * pil.r);
                if (p.passives.pinball > 0 || p.topId === 'ricochet') {
                  match.events.push({ type: 'pinball', x: pil.x + nx * pil.r, y: pil.y + ny * pil.r });
                }
              }
            }
          }
        }
      }
      if (!p.alive) continue;

      // Lava Ring-Out
      if (!Arena.isOnIsland(match.arena, p.x, p.y)) {
        p.lavaTimer += dt;
        p.instability = Math.min(250, p.instability + 55 * dt);
        if (p.lavaTimer >= C.LAVA_GRACE) eliminatePlayer(match, p, 'lava');
      } else {
        p.lavaTimer = Math.max(0, p.lavaTimer - dt * 2.5);
      }
    }

    // 2. Top vs Top Explosive Collisions!
    for (let i = 0; i < match.players.length; i++) {
      const a = match.players[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < match.players.length; j++) {
        const b = match.players[j];
        if (!b.alive) continue;
        resolveTopCollision(match, a, b);
      }
    }

    // 3. Skill Projectiles (Swap, Hook)
    for (let i = match.projectiles.length - 1; i >= 0; i--) {
      const pr = match.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) { match.projectiles.splice(i, 1); continue; }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      let hitObs = false;
      const obstacles = [match.arena.obelisk, ...match.arena.pillars.filter(pl => pl.alive)];
      for (const obs of obstacles) {
        if (hypot(pr.x - obs.x, pr.y - obs.y) <= pr.r + obs.r) {
          if (obs.hp !== undefined) damagePillar(match, obs, 1, pr.x, pr.y);
          hitObs = true; break;
        }
      }
      if (hitObs) { match.projectiles.splice(i, 1); continue; }

      const owner = findPlayer(match, pr.ownerId);
      for (const target of match.players) {
        if (!target.alive || target.id === pr.ownerId) continue;
        if (hypot(target.x - pr.x, target.y - pr.y) <= target.r + pr.r + 4) {
          if (target.mirrorTimer > 0) {
            const sp = hypot(pr.vx, pr.vy) * 1.7;
            pr.vx = Math.cos(target.angle) * sp;
            pr.vy = Math.sin(target.angle) * sp;
            pr.ownerId = target.id;
            pr.reflected = true;
            pr.color = '#fef08a';
            match.events.push({ type: 'reflect', playerId: target.id, x: target.x, y: target.y });
            break;
          }
          if (pr.kind === 'swap' && owner && owner.alive) {
            const ox = owner.x, oy = owner.y, ovx = owner.vx, ovy = owner.vy;
            owner.x = target.x; owner.y = target.y;
            owner.vx = target.vx * 0.4; owner.vy = target.vy * 0.4;
            owner.lavaTimer = 0;
            target.x = ox; target.y = oy;
            target.vx = ovx * 0.85; target.vy = ovy * 0.85;
            target.lastAttackerId = owner.id;
            target.lastAttackerTime = match.time;
            target.knockTimer = 0.45;
            match.effects.push({ type: 'beam', ax: owner.x, ay: owner.y, bx: target.x, by: target.y, color: '#e879f9', life: 0.36, maxLife: 0.36 });
            match.events.push({ type: 'swap_hit', ownerId: owner.id, targetId: target.id, x: target.x, y: target.y });
          } else if (pr.kind === 'hook' && owner && owner.alive) {
            const px = owner.x - target.x, py = owner.y - target.y;
            const pd = hypot(px, py) || 1;
            applyExternalKnockback(match, target, owner, px / pd, py / pd, pr.kb, pr.inst);
            match.effects.push({ type: 'beam', ax: owner.x, ay: owner.y, bx: target.x, by: target.y, color: '#38bdf8', life: 0.3, maxLife: 0.3 });
          }
          match.projectiles.splice(i, 1);
          break;
        }
      }
    }

    // 4. Gravity Bombs
    for (let i = match.gravBombs.length - 1; i >= 0; i--) {
      const gb = match.gravBombs[i];
      gb.vx *= Math.pow(0.91, dt * 60);
      gb.vy *= Math.pow(0.91, dt * 60);
      gb.x += gb.vx * dt;
      gb.y += gb.vy * dt;
      gb.timer -= dt;

      const owner = findPlayer(match, gb.ownerId);
      for (const o of match.players) {
        if (!o.alive || o.id === gb.ownerId) continue;
        const dx = gb.x - o.x, dy = gb.y - o.y;
        const d = hypot(dx, dy) || 1;
        if (d <= gb.pullRadius) {
          const pull = (1 - d / gb.pullRadius) * 1450;
          o.vx += (dx / d) * pull * dt;
          o.vy += (dy / d) * pull * dt;
          o.lastAttackerId = gb.ownerId;
          o.lastAttackerTime = match.time;
        }
      }

      if (gb.timer <= 0) {
        match.effects.push({ type: 'ring', x: gb.x, y: gb.y, r: gb.pullRadius, color: '#c084fc', life: 0.34, maxLife: 0.34 });
        match.events.push({ type: 'explosion', x: gb.x, y: gb.y, small: false });
        for (const o of match.players) {
          if (!o.alive || o.id === gb.ownerId) continue;
          const dx = o.x - gb.x, dy = o.y - gb.y;
          const d = hypot(dx, dy) || 1;
          if (d <= gb.pullRadius + o.r) applyExternalKnockback(match, o, owner, dx / d, dy / d, 700, 30);
        }
        match.gravBombs.splice(i, 1);
      }
    }

    // 5. Dash Mines
    for (let i = match.mines.length - 1; i >= 0; i--) {
      const mn = match.mines[i];
      mn.life -= dt;
      if (mn.armTimer > 0) mn.armTimer -= dt;
      if (mn.life <= 0) { match.mines.splice(i, 1); continue; }
      if (mn.armTimer <= 0) {
        let triggered = false;
        const owner = findPlayer(match, mn.ownerId);
        for (const o of match.players) {
          if (!o.alive || o.id === mn.ownerId) continue;
          if (hypot(o.x - mn.x, o.y - mn.y) <= 68) { triggered = true; break; }
        }
        if (triggered) {
          const rad = 145 + mn.level * 22;
          match.effects.push({ type: 'ring', x: mn.x, y: mn.y, r: rad, color: '#f97316', life: 0.3, maxLife: 0.3 });
          match.events.push({ type: 'explosion', x: mn.x, y: mn.y, small: false });
          for (const o of match.players) {
            if (!o.alive || o.id === mn.ownerId) continue;
            const dx = o.x - mn.x, dy = o.y - mn.y;
            const d = hypot(dx, dy) || 1;
            if (d <= rad + o.r) applyExternalKnockback(match, o, owner, dx / d, dy / d, 580 + mn.level * 110, 28 + mn.level * 8);
          }
          match.mines.splice(i, 1);
        }
      }
    }

    // 6. Round Winner check
    if (match.players.length > 1) {
      const alive = match.players.filter(p => p.alive);
      if (alive.length <= 1) {
        match.phase = 'round_end';
        match.phaseTimer = C.ROUND_END_PAUSE;
        if (alive.length === 1) {
          alive[0].wins += 1;
          match.lastRoundWinnerId = alive[0].id;
          match.lastRoundWinnerName = alive[0].name;
          match.events.push({ type: 'round_win', winnerId: alive[0].id, winnerName: alive[0].name, wins: alive[0].wins });
        } else {
          match.lastRoundWinnerId = null;
          match.lastRoundWinnerName = '';
          match.events.push({ type: 'round_win', winnerId: null, winnerName: 'Ничья!' });
        }
      }
    }
  }

  return {
    createMatch,
    createPlayer,
    startRound,
    resetMatch,
    findPlayer,
    applyDraftChoice,
    step,
    hypot
  };
})();
