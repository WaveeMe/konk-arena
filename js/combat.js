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
      phase: 'countdown', // 'countdown' | 'fight' | 'round_end' | 'draft' | 'match_over'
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
      effects: [], // short-lived visual rings/beams synced to renderer
      events: []
    };
  }

  function createPlayer(match, opts) {
    const p = {
      id: opts.id,
      name: opts.name || 'Боец',
      colorIdx: opts.colorIdx % C.COLORS.length,
      isBot: !!opts.isBot,
      wins: 0,
      totalKills: 0,

      // Build (persists across rounds in a match!)
      rmbSkill: 'wave',
      eSkill: null,
      passives: {
        multishot: 0,
        ricochet: 0,
        growing: 0,
        dashMine: 0,
        vamp: 0,
        extraDash: 0,
        armor: 0,
        haste: 0,
        explosive: 0,
        waveAmp: 0
      },
      draftChoices: [],
      draftPicked: false,
      hasComeback: false,

      // Per-round state
      x: 0, y: 0, vx: 0, vy: 0, angle: 0,
      r: C.PLAYER_RADIUS,
      alive: true,
      isGhost: false,
      instability: 0,
      lavaTimer: 0,
      knockTimer: 0,
      mirrorTimer: 0,
      invulnTimer: 0,
      overdriveTimer: 0,
      padCd: 0,

      lmbCd: 0,
      rmbCd: 0,
      eCd: 0,
      dashCharges: 1,
      dashRecharge: 0,
      ghostGustCd: 0,

      lastAttackerId: null,
      lastAttackerTime: 0,
      trail: [],

      input: { moveX: 0, moveY: 0, aimX: 100, aimY: 0, lmb: false, rmb: false, dash: false, skillE: false },
      _prevLmb: false,
      _prevRmb: false,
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
      p.x = Math.cos(ang) * spawnR;
      p.y = Math.sin(ang) * spawnR;
      p.vx = 0;
      p.vy = 0;
      p.angle = ang + Math.PI;
      p.alive = true;
      p.isGhost = false;
      p.instability = 0;
      p.lavaTimer = 0;
      p.knockTimer = 0;
      p.mirrorTimer = 0;
      p.invulnTimer = 0.4;
      p.overdriveTimer = 0;
      p.padCd = 0;
      p.lmbCd = 0;
      p.rmbCd = 0;
      p.eCd = 0;
      p.dashCharges = 1 + p.passives.extraDash;
      p.dashRecharge = 0;
      p.ghostGustCd = 0;
      p.lastAttackerId = null;
      p.lastAttackerTime = 0;
      p.trail = [];
      p.draftChoices = [];
      p.draftPicked = false;
      p._prevLmb = false;
      p._prevRmb = false;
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
      p.rmbSkill = 'wave';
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

  function cdMult(p) {
    return Math.pow(0.76, p.passives.haste);
  }

  function generateDraftForPlayer(match, p) {
    const isComeback = match.lastRoundWinnerId && p.id !== match.lastRoundWinnerId;
    p.hasComeback = !!isComeback;

    // Filter out active skills the player already owns
    const ownedSkills = new Set([p.rmbSkill, p.eSkill].filter(Boolean));
    const pool = C.CARDS.filter(card => {
      if (card.kind === 'skill' && ownedSkills.has(card.skillId)) return false;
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
      if (!p.eSkill) {
        p.eSkill = card.skillId;
      } else {
        // Rotate: move old E to RMB? No, keep RMB familiar and place new skill on E
        p.eSkill = card.skillId;
      }
    } else if (card.kind === 'passive') {
      p.passives[card.passiveKey] = (p.passives[card.passiveKey] || 0) + 1;
    }

    p.draftPicked = true;
    match.events.push({ type: 'card_picked', playerId: p.id, cardId: card.id, title: card.title });
    return true;
  }

  function applyKnockback(match, victim, attacker, dirX, dirY, baseKB, instAdd) {
    if (!victim.alive || victim.invulnTimer > 0) return;

    const armorMult = Math.pow(0.75, victim.passives.armor);
    const atkAmp = attacker && attacker.overdriveTimer > 0 ? 1.45 : 1.0;

    victim.instability = Math.min(250, victim.instability + instAdd * atkAmp);
    const instScale = 1 + victim.instability / 74;
    const finalKB = baseKB * instScale * armorMult * atkAmp;

    victim.vx = victim.vx * 0.35 + dirX * finalKB;
    victim.vy = victim.vy * 0.35 + dirY * finalKB;
    victim.knockTimer = Math.max(victim.knockTimer, 0.42 + victim.instability / 340);

    if (attacker && attacker.id !== victim.id) {
      victim.lastAttackerId = attacker.id;
      victim.lastAttackerTime = match.time;

      // Vampirism passive cools attacker's instability!
      if (attacker.passives.vamp > 0) {
        attacker.instability = Math.max(0, attacker.instability - 18 * attacker.passives.vamp);
      }
    }

    match.events.push({
      type: 'hit',
      victimId: victim.id,
      attackerId: attacker ? attacker.id : null,
      x: victim.x,
      y: victim.y,
      heavy: finalKB > 680,
      inst: Math.round(victim.instability)
    });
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
        : `🌋 ${victim.name} свалился в лаву`;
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

  function fireBolt(match, p) {
    const count = 1 + p.passives.multishot * 2;
    const spread = count > 1 ? 0.16 : 0;
    const amp = 1 + p.passives.waveAmp * 0.2;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) * 0.5) * spread;
      const ang = p.angle + offset;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      match.projectiles.push({
        id: 'pr_' + Math.random().toString(36).slice(2, 7),
        kind: 'bolt',
        ownerId: p.id,
        color: C.COLORS[p.colorIdx].hex,
        x: p.x + dx * (p.r + 12),
        y: p.y + dy * (p.r + 12),
        vx: dx * C.BOLT_SPEED,
        vy: dy * C.BOLT_SPEED,
        r: C.BOLT_RADIUS,
        baseR: C.BOLT_RADIUS,
        life: C.BOLT_LIFE,
        age: 0,
        inst: C.BOLT_INST * (count > 1 ? 0.78 : 1),
        kb: C.BOLT_KB * amp * (count > 1 ? 0.82 : 1),
        bouncesLeft: p.passives.ricochet * 2,
        growing: p.passives.growing,
        explosive: p.passives.explosive,
        reflected: false,
        padCd: 0
      });
    }
    p.lmbCd = C.BOLT_CD * cdMult(p);
    match.events.push({ type: 'bolt_fire', playerId: p.id, x: p.x, y: p.y });
  }

  function triggerActiveSkill(match, p, skillId, slotName) {
    const spec = C.SKILLS[skillId];
    if (!spec) return;
    const cd = spec.cd * cdMult(p);
    if (slotName === 'rmb') p.rmbCd = cd;
    else p.eCd = cd;

    const dirX = Math.cos(p.angle);
    const dirY = Math.sin(p.angle);

    if (skillId === 'wave') {
      const radius = 195 * (1 + p.passives.waveAmp * 0.4);
      const kb = 560 * (1 + p.passives.waveAmp * 0.4);
      match.effects.push({ type: 'ring', x: p.x, y: p.y, r: radius, color: C.COLORS[p.colorIdx].hex, life: 0.28, maxLife: 0.28 });
      match.events.push({ type: 'skill_wave', playerId: p.id, x: p.x, y: p.y });

      // Push nearby players
      for (const o of match.players) {
        if (!o.alive || o.id === p.id) continue;
        const dx = o.x - p.x;
        const dy = o.y - p.y;
        const d = hypot(dx, dy) || 1;
        if (d <= radius + o.r) {
          applyKnockback(match, o, p, dx / d, dy / d, kb, 16);
        }
      }
      // Deflect nearby hostile projectiles away
      for (const pr of match.projectiles) {
        if (pr.ownerId === p.id) continue;
        const dx = pr.x - p.x;
        const dy = pr.y - p.y;
        const d = hypot(dx, dy) || 1;
        if (d <= radius) {
          const sp = hypot(pr.vx, pr.vy);
          pr.vx = (dx / d) * sp * 1.25;
          pr.vy = (dy / d) * sp * 1.25;
          pr.ownerId = p.id;
          pr.color = '#fde047';
        }
      }
    } else if (skillId === 'mirror') {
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
        vx: dirX * 1360,
        vy: dirY * 1360,
        r: 13,
        baseR: 13,
        life: 0.72,
        age: 0,
        inst: 12,
        kb: 0,
        bouncesLeft: 0,
        growing: 0,
        explosive: 0,
        reflected: false,
        padCd: 0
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
        vx: dirX * 1280,
        vy: dirY * 1280,
        r: 14,
        baseR: 14,
        life: 0.65,
        age: 0,
        inst: 18,
        kb: 640,
        bouncesLeft: 0,
        growing: 0,
        explosive: 0,
        reflected: false,
        padCd: 0
      });
      match.events.push({ type: 'skill_hook', playerId: p.id, x: p.x, y: p.y });
    } else if (skillId === 'grav') {
      match.gravBombs.push({
        id: 'gb_' + Math.random().toString(36).slice(2, 7),
        ownerId: p.id,
        color: '#a855f7',
        x: p.x + dirX * (p.r + 14),
        y: p.y + dirY * (p.r + 14),
        vx: dirX * 640,
        vy: dirY * 640,
        timer: 1.15,
        maxTimer: 1.15,
        pullRadius: 270 * (1 + p.passives.waveAmp * 0.25)
      });
      match.events.push({ type: 'skill_grav', playerId: p.id, x: p.x, y: p.y });
    } else if (skillId === 'blink') {
      const ax = p.input.aimX - p.x;
      const ay = p.input.aimY - p.y;
      const d = Math.min(340, hypot(ax, ay));
      const oldX = p.x, oldY = p.y;
      p.x += dirX * d;
      p.y += dirY * d;
      // Preserve gentle forward velocity, clear bad lava momentum!
      p.vx = dirX * 260;
      p.vy = dirY * 260;
      p.knockTimer = 0;
      p.invulnTimer = 0.2;
      match.effects.push({ type: 'beam', ax: oldX, ay: oldY, bx: p.x, by: p.y, color: '#fde047', life: 0.26, maxLife: 0.26 });
      match.events.push({ type: 'skill_blink', playerId: p.id, ox: oldX, oy: oldY, x: p.x, y: p.y });
    }
  }

  function triggerExplosiveAoE(match, x, y, owner, level) {
    const rad = 115 + level * 26;
    match.effects.push({ type: 'ring', x, y, r: rad, color: '#fb923c', life: 0.25, maxLife: 0.25 });
    match.events.push({ type: 'explosion', x, y, small: true });
    for (const o of match.players) {
      if (!o.alive || (owner && o.id === owner.id)) continue;
      const dx = o.x - x;
      const dy = o.y - y;
      const d = hypot(dx, dy) || 1;
      if (d <= rad + o.r) {
        applyKnockback(match, o, owner, dx / d, dy / d, 360 + level * 95, 16 + level * 6);
      }
    }
  }

  function step(match, dt) {
    match.events.length = 0;
    match.time += dt;

    // Decay short-lived effects
    for (let i = match.effects.length - 1; i >= 0; i--) {
      match.effects[i].life -= dt;
      if (match.effects[i].life <= 0) match.effects.splice(i, 1);
    }

    // 1. Non-combat phases
    if (match.phase === 'countdown') {
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) {
        match.phase = 'fight';
        match.events.push({ type: 'fight_go' });
      }
      return;
    }

    if (match.phase === 'round_end') {
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) {
        // Check if match is over
        const champ = match.players.find(p => p.wins >= match.targetWins);
        if (champ) {
          match.phase = 'match_over';
          match.matchWinnerId = champ.id;
          match.matchWinnerName = champ.name;
          match.events.push({ type: 'match_over', winnerId: champ.id, winnerName: champ.name });
        } else {
          // Begin Roguelike Ability Draft!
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
      // Bots auto-pick quickly (within ~1.2s)
      for (const p of match.players) {
        if (p.isBot && !p.draftPicked && match.phaseTimer < C.DRAFT_TIME - 1.1) {
          // Prefer epic/rare cards
          let bestIdx = 0;
          let bestRank = -1;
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
        // Auto-pick random card for anyone who timed out
        for (const p of match.players) {
          if (!p.draftPicked) applyDraftChoice(match, p.id, 0);
        }
        match.round += 1;
        startRound(match);
      }
      return;
    }

    if (match.phase === 'match_over') return;

    // ================= ACTIVE FIGHT PHASE =================
    match.roundTime += dt;
    Arena.updateArena(match.arena, match.roundTime, dt, match.events);

    // 2. Update Players & Ghosts
    for (const p of match.players) {
      const inp = p.input;
      const adx = inp.aimX - p.x;
      const ady = inp.aimY - p.y;
      if (adx * adx + ady * ady > 4) p.angle = Math.atan2(ady, adx);

      // Ghost mode controls!
      if (!p.alive) {
        if (p.isGhost) {
          if (p.ghostGustCd > 0) p.ghostGustCd = Math.max(0, p.ghostGustCd - dt);
          let mx = inp.moveX || 0, my = inp.moveY || 0;
          const ml = hypot(mx, my);
          if (ml > 1) { mx /= ml; my /= ml; }
          p.vx = p.vx * 0.9 + mx * 48;
          p.vy = p.vy * 0.9 + my * 48;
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
            for (const pr of match.projectiles) {
              const dx = pr.x - p.x, dy = pr.y - p.y;
              const d = hypot(dx, dy) || 1;
              if (d <= C.GHOST_GUST_RADIUS) {
                pr.vx += (dx / d) * 260;
                pr.vy += (dy / d) * 260;
              }
            }
          }
          p._prevLmb = !!inp.lmb;
          p._prevDash = !!inp.dash;
        }
        continue;
      }

      // Tick cooldowns & buffs
      if (p.lmbCd > 0) p.lmbCd = Math.max(0, p.lmbCd - dt);
      if (p.rmbCd > 0) p.rmbCd = Math.max(0, p.rmbCd - dt);
      if (p.eCd > 0) p.eCd = Math.max(0, p.eCd - dt);
      if (p.knockTimer > 0) p.knockTimer = Math.max(0, p.knockTimer - dt);
      if (p.mirrorTimer > 0) p.mirrorTimer = Math.max(0, p.mirrorTimer - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.overdriveTimer > 0) p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
      if (p.padCd > 0) p.padCd = Math.max(0, p.padCd - dt);

      // Dash charge recharge
      const maxDash = 1 + p.passives.extraDash;
      const dashInterval = C.DASH_CD * Math.pow(0.8, p.passives.extraDash) * cdMult(p);
      if (p.dashCharges < maxDash) {
        p.dashRecharge += dt;
        if (p.dashRecharge >= dashInterval) {
          p.dashRecharge = 0;
          p.dashCharges += 1;
        }
      } else {
        p.dashRecharge = 0;
      }

      // Movement (Ice biome vs Stone floor!)
      const onIce = Arena.isOnIce(match.arena, p.x, p.y);
      const speedBoost = p.overdriveTimer > 0 ? 1.28 : 1.0;
      let mx = inp.moveX || 0, my = inp.moveY || 0;
      const ml = hypot(mx, my);
      if (ml > 1) { mx /= ml; my /= ml; }

      const controlScale = p.knockTimer > 0.15 ? 0.35 : 1.0;
      const accel = (onIce ? C.ICE_ACCEL : C.MOVE_ACCEL) * speedBoost * controlScale;
      p.vx += mx * accel * dt;
      p.vy += my * accel * dt;

      // Dash (Space)
      if (inp.dash && !p._prevDash && p.dashCharges > 0) {
        const bx = ml > 0.15 ? mx : Math.cos(p.angle);
        const by = ml > 0.15 ? my : Math.sin(p.angle);
        const oldX = p.x, oldY = p.y;
        p.vx = bx * C.DASH_IMPULSE * speedBoost;
        p.vy = by * C.DASH_IMPULSE * speedBoost;
        p.dashCharges -= 1;
        p.invulnTimer = C.DASH_INVULN;
        p.knockTimer = 0;
        match.events.push({ type: 'dash', playerId: p.id, x: p.x, y: p.y });

        // Dash Mine passive!
        if (p.passives.dashMine > 0) {
          match.mines.push({
            id: 'mn_' + Math.random().toString(36).slice(2, 7),
            ownerId: p.id,
            color: C.COLORS[p.colorIdx].hex,
            x: oldX,
            y: oldY,
            armTimer: 0.35,
            life: 11,
            level: p.passives.dashMine
          });
        }
      }
      p._prevDash = !!inp.dash;

      // Primary fire (LMB - hold or click)
      if (inp.lmb && p.lmbCd <= 0) {
        fireBolt(match, p);
      }
      p._prevLmb = !!inp.lmb;

      // Active Skill 1 (RMB)
      if (inp.rmb && !p._prevRmb && p.rmbCd <= 0 && p.rmbSkill) {
        triggerActiveSkill(match, p, p.rmbSkill, 'rmb');
      }
      p._prevRmb = !!inp.rmb;

      // Active Skill 2 (E)
      if (inp.skillE && !p._prevE && p.eCd <= 0 && p.eSkill) {
        triggerActiveSkill(match, p, p.eSkill, 'e');
      }
      p._prevE = !!inp.skillE;

      // Drag & integrate
      let dragBase = onIce ? C.ICE_DRAG : C.GROUND_DRAG;
      if (p.knockTimer > 0) {
        dragBase = Math.max(dragBase, C.KNOCK_DRAG - p.passives.armor * 0.015);
      }
      const dragPow = Math.pow(dragBase, dt * 60);
      p.vx *= dragPow;
      p.vy *= dragPow;

      const spd = hypot(p.vx, p.vy);
      if (spd > C.MAX_SPEED) {
        const sc = C.MAX_SPEED / spd;
        p.vx *= sc;
        p.vy *= sc;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 10) p.trail.shift();

      // Jump Pads!
      if (p.padCd <= 0) {
        for (const pad of match.arena.jumpPads) {
          if (hypot(p.x - pad.x, p.y - pad.y) <= pad.r + p.r * 0.5) {
            p.vx = pad.dirX * pad.power;
            p.vy = pad.dirY * pad.power;
            p.knockTimer = 0.45;
            p.padCd = 0.5;
            pad.flash = 1;
            match.events.push({ type: 'jump_pad', x: pad.x, y: pad.y, playerId: p.id });
            break;
          }
        }
      }

      // Obelisk Runes pickup!
      for (let ri = match.arena.runes.length - 1; ri >= 0; ri--) {
        const rn = match.arena.runes[ri];
        if (hypot(p.x - rn.x, p.y - rn.y) <= p.r + rn.r + 6) {
          if (rn.kind === 'overdrive') {
            p.overdriveTimer = 7.5;
          } else {
            p.instability = Math.max(0, p.instability - 55);
          }
          match.events.push({ type: 'rune_pickup', playerId: p.id, name: p.name, kind: rn.kind, x: rn.x, y: rn.y });
          match.arena.runes.splice(ri, 1);
        }
      }

      // Collision vs Central Obelisk
      const ob = match.arena.obelisk;
      {
        const dx = p.x - ob.x, dy = p.y - ob.y;
        const d = hypot(dx, dy) || 0.01;
        const minD = p.r + ob.r;
        if (d < minD) {
          const nx = dx / d, ny = dy / d;
          p.x = ob.x + nx * minD;
          p.y = ob.y + ny * minD;
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) {
            p.vx -= 1.6 * vn * nx;
            p.vy -= 1.6 * vn * ny;
          }
        }
      }

      // Collision vs Destructible Pillars (with WALL SLAM!)
      for (const pil of match.arena.pillars) {
        if (!pil.alive) continue;
        const dx = p.x - pil.x, dy = p.y - pil.y;
        const d = hypot(dx, dy) || 0.01;
        const minD = p.r + pil.r;
        if (d < minD) {
          const nx = dx / d, ny = dy / d;
          const impactSpd = -(p.vx * nx + p.vy * ny);

          // High-speed knockback slam through pillar!
          if (p.knockTimer > 0 && impactSpd >= C.WALL_SLAM_SPEED) {
            damagePillar(match, pil, 3, p.x, p.y); // shatter pillar!
            if (p.instability >= C.WALL_SLAM_LETHAL_INST) {
              eliminatePlayer(match, p, 'slam');
              break;
            } else {
              p.instability = Math.min(250, p.instability + 34);
              p.vx -= 1.45 * (-impactSpd) * nx;
              p.vy -= 1.45 * (-impactSpd) * ny;
              match.events.push({ type: 'hit', victimId: p.id, x: p.x, y: p.y, heavy: true, inst: Math.round(p.instability) });
            }
          } else {
            p.x = pil.x + nx * minD;
            p.y = pil.y + ny * minD;
            if (impactSpd > 0) {
              p.vx += 1.45 * impactSpd * nx;
              p.vy += 1.45 * impactSpd * ny;
              if (impactSpd > 420 && p.knockTimer > 0) {
                damagePillar(match, pil, 1, pil.x + nx * pil.r, pil.y + ny * pil.r);
                p.instability = Math.min(250, p.instability + 18);
              }
            }
          }
        }
      }
      if (!p.alive) continue;

      // Lava Ring-Out check!
      if (!Arena.isOnIsland(match.arena, p.x, p.y)) {
        p.lavaTimer += dt;
        p.instability = Math.min(250, p.instability + 55 * dt);
        if (p.lavaTimer >= C.LAVA_GRACE) {
          eliminatePlayer(match, p, 'lava');
        }
      } else {
        p.lavaTimer = Math.max(0, p.lavaTimer - dt * 2.5);
      }
    }

    // 3. Player vs Player elastic bump
    for (let i = 0; i < match.players.length; i++) {
      const a = match.players[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < match.players.length; j++) {
        const b = match.players[j];
        if (!b.alive) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = hypot(dx, dy) || 0.01;
        const minD = a.r + b.r;
        if (d < minD) {
          const nx = dx / d, ny = dy / d;
          const ov = (minD - d) * 0.5;
          a.x -= nx * ov; a.y -= ny * ov;
          b.x += nx * ov; b.y += ny * ov;
          const sep = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (sep < 0) {
            const imp = -sep * 0.9;
            a.vx -= nx * imp * 0.5; a.vy -= ny * imp * 0.5;
            b.vx += nx * imp * 0.5; b.vy += ny * imp * 0.5;
          }
        }
      }
    }

    // 4. Update Projectiles (Bolts, Swap Beams, Hooks)
    for (let i = match.projectiles.length - 1; i >= 0; i--) {
      const pr = match.projectiles[i];
      pr.age += dt;
      pr.life -= dt;
      if (pr.padCd > 0) pr.padCd -= dt;
      if (pr.life <= 0) {
        match.projectiles.splice(i, 1);
        continue;
      }

      // Growing passive
      if (pr.growing > 0) {
        const scale = 1 + Math.min(1.15, pr.age * (0.85 + pr.growing * 0.45));
        pr.r = pr.baseR * scale;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // Jump pads boost projectiles too!
      if (pr.padCd <= 0) {
        for (const pad of match.arena.jumpPads) {
          if (hypot(pr.x - pad.x, pr.y - pad.y) <= pad.r) {
            const sp = Math.max(980, hypot(pr.vx, pr.vy) * 1.25);
            pr.vx = pad.dirX * sp;
            pr.vy = pad.dirY * sp;
            pr.kb *= 1.25;
            pr.padCd = 0.35;
            pad.flash = 0.8;
            break;
          }
        }
      }

      // Hit Pillars or Obelisk (with Ricochet +50%!)
      let destroyed = false;
      const obstacles = [match.arena.obelisk, ...match.arena.pillars.filter(pl => pl.alive)];
      for (const obs of obstacles) {
        const dx = pr.x - obs.x, dy = pr.y - obs.y;
        const d = hypot(dx, dy) || 0.01;
        if (d <= pr.r + obs.r) {
          const nx = dx / d, ny = dy / d;
          if (obs.hp !== undefined) {
            damagePillar(match, obs, 1, pr.x, pr.y);
          }
          if (pr.explosive > 0) {
            triggerExplosiveAoE(match, pr.x, pr.y, findPlayer(match, pr.ownerId), pr.explosive);
          }
          if (pr.bouncesLeft > 0) {
            pr.bouncesLeft -= 1;
            pr.x = obs.x + nx * (obs.r + pr.r + 2);
            pr.y = obs.y + ny * (obs.r + pr.r + 2);
            const dot = pr.vx * nx + pr.vy * ny;
            pr.vx = (pr.vx - 2 * dot * nx) * 1.22;
            pr.vy = (pr.vy - 2 * dot * ny) * 1.22;
            pr.kb *= 1.5;   // +50% power per ricochet!
            pr.inst *= 1.35;
            pr.life += 0.45;
            match.events.push({ type: 'ricochet', x: pr.x, y: pr.y });
          } else {
            destroyed = true;
          }
          break;
        }
      }
      if (destroyed) {
        match.projectiles.splice(i, 1);
        continue;
      }

      // Hit Players (with Mirror Shield ×2 reflect!)
      const owner = findPlayer(match, pr.ownerId);
      for (const target of match.players) {
        if (!target.alive || target.id === pr.ownerId) continue;
        const dx = target.x - pr.x, dy = target.y - pr.y;
        const d = hypot(dx, dy);
        const hitR = target.r + pr.r + (target.mirrorTimer > 0 ? 12 : 2);
        if (d <= hitR) {
          // 🪞 MIRROR SHIELD REFLECT!
          if (target.mirrorTimer > 0) {
            const sp = hypot(pr.vx, pr.vy) * 1.85;
            const aimX = Math.cos(target.angle);
            const aimY = Math.sin(target.angle);
            pr.vx = aimX * sp;
            pr.vy = aimY * sp;
            pr.ownerId = target.id;
            pr.kb *= 1.85;
            pr.inst *= 1.5;
            pr.life = 1.4;
            pr.reflected = true;
            pr.color = '#fef08a';
            match.events.push({ type: 'reflect', playerId: target.id, x: target.x, y: target.y });
            break;
          }

          if (pr.kind === 'swap' && owner && owner.alive) {
            // 🔄 SWAP POSITIONS!
            const ox = owner.x, oy = owner.y;
            const ovx = owner.vx, ovy = owner.vy;
            owner.x = target.x; owner.y = target.y;
            owner.vx = target.vx * 0.4; owner.vy = target.vy * 0.4;
            owner.lavaTimer = 0;
            target.x = ox; target.y = oy;
            target.vx = ovx * 0.85; target.vy = ovy * 0.85;
            target.lastAttackerId = owner.id;
            target.lastAttackerTime = match.time;
            target.knockTimer = 0.45;
            match.effects.push({ type: 'beam', ax: owner.x, ay: owner.y, bx: target.x, by: target.y, color: '#e879f9', life: 0.38, maxLife: 0.38 });
            match.events.push({ type: 'swap_hit', ownerId: owner.id, targetId: target.id, x: target.x, y: target.y });
          } else if (pr.kind === 'hook' && owner && owner.alive) {
            // 🪝 ENERGY HOOK PULL!
            const px = owner.x - target.x, py = owner.y - target.y;
            const pd = hypot(px, py) || 1;
            applyKnockback(match, target, owner, px / pd, py / pd, pr.kb, pr.inst);
            match.effects.push({ type: 'beam', ax: owner.x, ay: owner.y, bx: target.x, by: target.y, color: '#38bdf8', life: 0.3, maxLife: 0.3 });
          } else {
            // Standard / Mutated Kinetic Bolt
            const sp = hypot(pr.vx, pr.vy) || 1;
            const growMult = pr.growing > 0 ? (1 + Math.min(0.9, pr.age * 0.75)) : 1;
            applyKnockback(match, target, owner, pr.vx / sp, pr.vy / sp, pr.kb * growMult, pr.inst * growMult);
            if (pr.explosive > 0) {
              triggerExplosiveAoE(match, pr.x, pr.y, owner, pr.explosive);
            }
          }

          match.projectiles.splice(i, 1);
          break;
        }
      }
    }

    // 5. Update Gravity Bombs (Pull -> Explode!)
    for (let i = match.gravBombs.length - 1; i >= 0; i--) {
      const gb = match.gravBombs[i];
      gb.vx *= Math.pow(0.91, dt * 60);
      gb.vy *= Math.pow(0.91, dt * 60);
      gb.x += gb.vx * dt;
      gb.y += gb.vy * dt;
      gb.timer -= dt;

      const owner = findPlayer(match, gb.ownerId);

      // Pull everyone (except owner) inward during vortex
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
          if (d <= gb.pullRadius + o.r) {
            applyKnockback(match, o, owner, dx / d, dy / d, 720, 32);
          }
        }
        match.gravBombs.splice(i, 1);
      }
    }

    // 6. Update Dash Mines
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
          if (hypot(o.x - mn.x, o.y - mn.y) <= 68) {
            triggered = true;
            break;
          }
        }
        if (triggered) {
          const rad = 145 + mn.level * 22;
          match.effects.push({ type: 'ring', x: mn.x, y: mn.y, r: rad, color: '#f97316', life: 0.3, maxLife: 0.3 });
          match.events.push({ type: 'explosion', x: mn.x, y: mn.y, small: false });
          for (const o of match.players) {
            if (!o.alive || o.id === mn.ownerId) continue;
            const dx = o.x - mn.x, dy = o.y - mn.y;
            const d = hypot(dx, dy) || 1;
            if (d <= rad + o.r) {
              applyKnockback(match, o, owner, dx / d, dy / d, 580 + mn.level * 110, 28 + mn.level * 8);
            }
          }
          match.mines.splice(i, 1);
        }
      }
    }

    // 7. Check Round Winner!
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
