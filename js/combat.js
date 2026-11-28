window.RB = window.RB || {};

RB.Combat = (() => {
  const C = RB.Config;
  const Arena = RB.Arena;

  function hypot(dx, dy) { return Math.sqrt(dx * dx + dy * dy); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function pointToSegInfo(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) return { dist: hypot(px - ax, py - ay), t: 0 };
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    const cx = ax + abx * t, cy = ay + aby * t;
    return { dist: hypot(px - cx, py - cy), t };
  }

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
    const wid = C.WEAPONS[opts.weaponId] ? opts.weaponId : 'sword';
    const p = {
      id: opts.id,
      name: opts.name || 'Боец',
      colorIdx: opts.colorIdx % C.COLORS.length,
      weaponId: wid,
      isBot: !!opts.isBot,
      wins: 0,
      totalKills: 0,

      // Build (persists across rounds)
      eSkill: null,
      passives: {
        reach: 0,
        slashWave: 0,
        crusher: 0,
        haste: 0,
        berserk: 0,
        vamp: 0,
        dashMine: 0,
        extraDash: 0,
        armor: 0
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

      swingParity: 1,
      attack: null,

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
    const spawnR = 520;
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
      p.attack = null;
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
    return Math.pow(0.78, p.passives.haste || 0);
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

  function applyKnockback(match, victim, attacker, dirX, dirY, baseKB, instAdd, isCrit) {
    if (!victim.alive || victim.invulnTimer > 0) return;

    const armorMult = Math.pow(0.75, victim.passives.armor || 0);
    let atkAmp = attacker && attacker.overdriveTimer > 0 ? 1.45 : 1.0;
    if (attacker && attacker.passives.berserk > 0) {
      atkAmp *= 1 + attacker.passives.berserk * 0.65 * Math.min(1, attacker.instability / 150);
    }

    victim.instability = Math.min(250, victim.instability + instAdd * atkAmp);
    const instScale = 1 + victim.instability / 74;
    const finalKB = baseKB * instScale * armorMult * atkAmp;

    victim.vx = victim.vx * 0.3 + dirX * finalKB;
    victim.vy = victim.vy * 0.3 + dirY * finalKB;
    victim.knockTimer = Math.max(victim.knockTimer, 0.44 + victim.instability / 320);

    // Heavy hits interrupt enemy windup!
    if (finalKB > 520 && victim.attack && victim.attack.phase === 'windup') {
      victim.attack = null;
    }

    if (attacker && attacker.id !== victim.id) {
      victim.lastAttackerId = attacker.id;
      victim.lastAttackerTime = match.time;

      if (attacker.passives.vamp > 0) {
        attacker.instability = Math.max(0, attacker.instability - 20 * attacker.passives.vamp);
      }
    }

    match.events.push({
      type: 'hit',
      victimId: victim.id,
      attackerId: attacker ? attacker.id : null,
      x: victim.x,
      y: victim.y,
      heavy: finalKB > 650 || !!isCrit,
      crit: !!isCrit,
      inst: Math.round(victim.instability)
    });
  }

  function eliminatePlayer(match, victim, cause) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.attack = null;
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

  // ================= MELEE ATTACK START =================
  function startWeaponAttack(match, p, mode) {
    const w = C.WEAPONS[p.weaponId] || C.WEAPONS.sword;
    const cm = cdMult(p);
    const reachMult = 1 + (p.passives.reach || 0) * 0.22;
    const crushMult = 1 + (p.passives.crusher || 0) * 0.30;
    const bonusPillar = p.passives.crusher || 0;

    p.swingParity *= -1;

    if (mode === 'lmb') {
      const wind = w.windup * cm;
      const act = w.active;
      p.lmbCd = (w.cd + wind) * cm;
      p.attack = {
        mode: 'lmb',
        weaponId: w.id,
        shape: w.shape,
        phase: 'windup',
        timer: wind,
        windupDur: wind,
        activeDur: act,
        dirAngle: p.angle,
        swingDir: p.swingParity,
        reach: w.reach * reachMult,
        arc: (w.arc || 2.0) * (1 + (p.passives.reach || 0) * 0.08),
        width: (w.width || 28) * reachMult,
        slamRadius: (w.slamRadius || 80) * reachMult,
        kb: w.kb * crushMult,
        inst: w.inst,
        tipMult: w.tipMult || 1,
        lunge: w.lunge,
        pillarDmg: w.pillarDmg + bonusPillar,
        hitIds: new Set()
      };
    } else {
      // Weapon-specific RMB Special!
      p.rmbCd = w.specCd * cm;
      if (w.id === 'sword') {
        // ⚡ Sword Parry-Lunge Slash
        const wind = 0.05 * cm;
        p.invulnTimer = Math.max(p.invulnTimer, 0.24);
        p.attack = {
          mode: 'rmb',
          weaponId: 'sword',
          shape: 'arc',
          phase: 'windup',
          timer: wind,
          windupDur: wind,
          activeDur: 0.18,
          dirAngle: p.angle,
          swingDir: p.swingParity,
          reach: 118 * reachMult,
          arc: 2.6,
          width: 30,
          slamRadius: 0,
          kb: 520 * crushMult,
          inst: 26,
          tipMult: 1,
          lunge: 760,
          pillarDmg: 2 + bonusPillar,
          hitIds: new Set()
        };
      } else if (w.id === 'axe') {
        // 🌀 Axe 360° Whirlwind
        const wind = 0.12 * cm;
        p.attack = {
          mode: 'rmb',
          weaponId: 'axe',
          shape: 'spin',
          phase: 'windup',
          timer: wind,
          windupDur: wind,
          activeDur: 0.24,
          dirAngle: p.angle,
          swingDir: 1,
          reach: 146 * reachMult,
          arc: Math.PI * 2,
          width: 30,
          slamRadius: 0,
          kb: 680 * crushMult,
          inst: 32,
          tipMult: 1,
          lunge: 220,
          pillarDmg: 3 + bonusPillar,
          hitIds: new Set()
        };
      } else if (w.id === 'spear') {
        // ☄️ Spear Piercing Charge
        const wind = 0.08 * cm;
        p.attack = {
          mode: 'rmb',
          weaponId: 'spear',
          shape: 'thrust',
          phase: 'windup',
          timer: wind,
          windupDur: wind,
          activeDur: 0.22,
          dirAngle: p.angle,
          swingDir: 1,
          reach: 185 * reachMult,
          arc: 0,
          width: 38 * reachMult,
          slamRadius: 0,
          kb: 660 * crushMult,
          inst: 32,
          tipMult: 1.35,
          lunge: 800,
          pillarDmg: 2 + bonusPillar,
          hitIds: new Set()
        };
      } else {
        // 💥 Warhammer Seismic Leap-Slam
        const wind = 0.24 * cm;
        const dx = Math.cos(p.angle), dy = Math.sin(p.angle);
        p.vx = dx * 640;
        p.vy = dy * 640;
        p.knockTimer = 0;
        p.attack = {
          mode: 'rmb',
          weaponId: 'hammer',
          shape: 'slam',
          phase: 'windup',
          timer: wind,
          windupDur: wind,
          activeDur: 0.16,
          dirAngle: p.angle,
          swingDir: 1,
          reach: 52 * reachMult,
          arc: 0,
          width: 0,
          slamRadius: 132 * reachMult,
          kb: 860 * crushMult,
          inst: 44,
          tipMult: 1,
          lunge: 120,
          pillarDmg: 3 + bonusPillar,
          hitIds: new Set()
        };
      }
    }
  }

  function emitSlashWave(match, p, atk) {
    const dx = Math.cos(atk.dirAngle), dy = Math.sin(atk.dirAngle);
    const lvl = p.passives.slashWave;
    match.projectiles.push({
      id: 'wv_' + Math.random().toString(36).slice(2, 7),
      kind: 'wave',
      ownerId: p.id,
      color: C.COLORS[p.colorIdx].hex,
      x: p.x + dx * (p.r + 18),
      y: p.y + dy * (p.r + 18),
      vx: dx * 820,
      vy: dy * 820,
      r: 22 + lvl * 5,
      life: 0.42 + lvl * 0.12,
      inst: 14 + lvl * 5,
      kb: 320 + lvl * 85,
      reflected: false,
      padCd: 0
    });
  }

  function updateMeleeAttack(match, p, dt) {
    const atk = p.attack;
    if (!atk) return;

    atk.timer -= dt;

    if (atk.phase === 'windup') {
      // Allow subtle aim tracking during windup
      const diff = angleDiff(atk.dirAngle, p.angle);
      atk.dirAngle += clamp(diff, -5.5 * dt, 5.5 * dt);

      if (atk.timer <= 0) {
        atk.phase = 'active';
        atk.timer = atk.activeDur;

        // Forward athletic lunge!
        const dx = Math.cos(atk.dirAngle), dy = Math.sin(atk.dirAngle);
        p.vx += dx * atk.lunge;
        p.vy += dy * atk.lunge;

        const col = C.COLORS[p.colorIdx].hex;
        if (atk.shape === 'slam') {
          const sx = p.x + dx * atk.reach;
          const sy = p.y + dy * atk.reach;
          match.effects.push({ type: 'slam', x: sx, y: sy, r: atk.slamRadius, color: col, life: 0.34, maxLife: 0.34 });
          match.events.push({ type: 'melee_slam', playerId: p.id, x: sx, y: sy, heavy: atk.mode === 'rmb' });
        } else if (atk.shape === 'thrust') {
          match.effects.push({
            type: 'thrust',
            ax: p.x + dx * 14, ay: p.y + dy * 14,
            bx: p.x + dx * atk.reach, by: p.y + dy * atk.reach,
            color: col, width: atk.width, life: 0.18, maxLife: 0.18
          });
          match.events.push({ type: 'melee_spear', playerId: p.id, x: p.x, y: p.y });
        } else if (atk.shape === 'spin') {
          match.effects.push({ type: 'ring', x: p.x, y: p.y, r: atk.reach, color: col, life: 0.28, maxLife: 0.28 });
          match.events.push({ type: 'melee_axe', playerId: p.id, x: p.x, y: p.y });
        } else {
          match.effects.push({
            type: 'slash',
            x: p.x, y: p.y, r: atk.reach,
            ang: atk.dirAngle, arc: atk.arc, dir: atk.swingDir,
            color: col, life: 0.17, maxLife: 0.17
          });
          match.events.push({
            type: atk.weaponId === 'axe' ? 'melee_axe' : 'melee_sword',
            playerId: p.id, x: p.x, y: p.y
          });
        }

        // Optional Slash Wave passive!
        if (p.passives.slashWave > 0) {
          emitSlashWave(match, p, atk);
        }
      }
      return;
    }

    // ================= ACTIVE HITBOX RESOLUTION =================
    const dx = Math.cos(atk.dirAngle);
    const dy = Math.sin(atk.dirAngle);
    const slamX = p.x + dx * atk.reach;
    const slamY = p.y + dy * atk.reach;

    // 1. Hit Enemy Players
    for (const target of match.players) {
      if (!target.alive || target.id === p.id) continue;
      if (atk.hitIds.has(target.id)) continue;

      let hit = false;
      let isCrit = false;
      let pushX = dx, pushY = dy;

      if (atk.shape === 'arc') {
        const tx = target.x - p.x, ty = target.y - p.y;
        const d = hypot(tx, ty) || 1;
        if (d <= atk.reach + target.r) {
          const ang = Math.atan2(ty, tx);
          if (Math.abs(angleDiff(atk.dirAngle, ang)) <= atk.arc * 0.5 + 0.14) {
            hit = true;
            pushX = tx / d;
            pushY = ty / d;
          }
        }
      } else if (atk.shape === 'spin') {
        const tx = target.x - p.x, ty = target.y - p.y;
        const d = hypot(tx, ty) || 1;
        if (d <= atk.reach + target.r) {
          hit = true;
          pushX = tx / d;
          pushY = ty / d;
        }
      } else if (atk.shape === 'thrust') {
        const info = pointToSegInfo(target.x, target.y, p.x, p.y, p.x + dx * atk.reach, p.y + dy * atk.reach);
        if (info.dist <= atk.width * 0.5 + target.r) {
          hit = true;
          if (info.t >= 0.54 && atk.tipMult > 1) isCrit = true; // 🎯 SPEAR TIP SWEET SPOT!
          pushX = dx;
          pushY = dy;
        }
      } else if (atk.shape === 'slam') {
        const tx = target.x - slamX, ty = target.y - slamY;
        const d = hypot(tx, ty) || 1;
        if (d <= atk.slamRadius + target.r) {
          hit = true;
          // Push mostly away from slam center + forward
          const fx = tx / d * 0.65 + dx * 0.35;
          const fy = ty / d * 0.65 + dy * 0.35;
          const fl = hypot(fx, fy) || 1;
          pushX = fx / fl;
          pushY = fy / fl;
        }
      }

      if (hit) {
        atk.hitIds.add(target.id);

        // 🪞 MIRROR BLOCK COUNTER!
        if (target.mirrorTimer > 0) {
          const bx = p.x - target.x, by = p.y - target.y;
          const bd = hypot(bx, by) || 1;
          applyKnockback(match, p, target, bx / bd, by / bd, atk.kb * 1.75, atk.inst * 1.4, true);
          p.attack = null;
          match.events.push({ type: 'reflect', playerId: target.id, x: target.x, y: target.y });
          return;
        }

        // ⚔️ WEAPON CLASH! Both swinging toward each other simultaneously!
        if (target.attack && target.attack.phase === 'active' && !target.attack.hitIds.has(p.id)) {
          const angTargetToMe = Math.atan2(p.y - target.y, p.x - target.x);
          const facingEachOther = target.attack.shape === 'spin' || Math.abs(angleDiff(target.attack.dirAngle, angTargetToMe)) < 1.55;
          if (facingEachOther) {
            target.attack.hitIds.add(p.id);
            const cx = target.x - p.x, cy = target.y - p.y;
            const cd = hypot(cx, cy) || 1;
            p.vx = -(cx / cd) * 440;
            p.vy = -(cy / cd) * 440;
            target.vx = (cx / cd) * 440;
            target.vy = (cy / cd) * 440;
            match.events.push({ type: 'clash', x: (p.x + target.x) * 0.5, y: (p.y + target.y) * 0.5 });
            continue;
          }
        }

        const mult = isCrit ? atk.tipMult : 1;
        applyKnockback(match, target, p, pushX, pushY, atk.kb * mult, atk.inst * mult, isCrit);
      }
    }

    // 2. Hit Destructible Pillars
    for (const pil of match.arena.pillars) {
      if (!pil.alive || atk.hitIds.has(pil.id)) continue;
      let hitP = false;
      if (atk.shape === 'slam') {
        hitP = hypot(pil.x - slamX, pil.y - slamY) <= atk.slamRadius + pil.r;
      } else if (atk.shape === 'thrust') {
        const info = pointToSegInfo(pil.x, pil.y, p.x, p.y, p.x + dx * atk.reach, p.y + dy * atk.reach);
        hitP = info.dist <= atk.width * 0.5 + pil.r;
      } else {
        const px = pil.x - p.x, py = pil.y - p.y;
        const d = hypot(px, py);
        if (d <= atk.reach + pil.r) {
          hitP = atk.shape === 'spin' || Math.abs(angleDiff(atk.dirAngle, Math.atan2(py, px))) <= atk.arc * 0.5 + 0.2;
        }
      }
      if (hitP) {
        atk.hitIds.add(pil.id);
        damagePillar(match, pil, atk.pillarDmg, pil.x, pil.y);
      }
    }

    // 3. Deflect / Slice Hostile Projectiles with Melee Swing!
    for (const pr of match.projectiles) {
      if (pr.ownerId === p.id) continue;
      const d = hypot(pr.x - p.x, pr.y - p.y);
      if (d <= atk.reach + pr.r) {
        const sp = hypot(pr.vx, pr.vy) * 1.45;
        pr.vx = dx * sp;
        pr.vy = dy * sp;
        pr.ownerId = p.id;
        pr.color = '#fde047';
        pr.reflected = true;
        pr.life = 0.9;
        match.events.push({ type: 'clash', x: pr.x, y: pr.y });
      }
    }

    if (atk.timer <= 0) {
      p.attack = null;
    }
  }

  function triggerESkill(match, p, skillId) {
    const spec = C.SKILLS[skillId];
    if (!spec) return;
    p.eCd = spec.cd * cdMult(p);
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
        vx: dirX * 1380,
        vy: dirY * 1380,
        r: 14,
        life: 0.72,
        inst: 12,
        kb: 0,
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
        vx: dirX * 1320,
        vy: dirY * 1320,
        r: 15,
        life: 0.65,
        inst: 18,
        kb: 680,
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
        timer: 1.1,
        maxTimer: 1.1,
        pullRadius: 275
      });
      match.events.push({ type: 'skill_grav', playerId: p.id, x: p.x, y: p.y });
    } else if (skillId === 'blink') {
      const ax = p.input.aimX - p.x, ay = p.input.aimY - p.y;
      const d = Math.min(340, hypot(ax, ay));
      const oldX = p.x, oldY = p.y;
      p.x += dirX * d;
      p.y += dirY * d;
      p.vx = dirX * 260;
      p.vy = dirY * 260;
      p.knockTimer = 0;
      p.invulnTimer = 0.22;
      match.effects.push({ type: 'beam', ax: oldX, ay: oldY, bx: p.x, by: p.y, color: '#fde047', life: 0.26, maxLife: 0.26 });
      match.events.push({ type: 'skill_blink', playerId: p.id, ox: oldX, oy: oldY, x: p.x, y: p.y });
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
      if (match.phaseTimer <= 0) {
        match.phase = 'fight';
        match.events.push({ type: 'fight_go' });
      }
      return;
    }

    if (match.phase === 'round_end') {
      match.phaseTimer -= dt;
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

    for (const p of match.players) {
      const inp = p.input;
      const adx = inp.aimX - p.x;
      const ady = inp.aimY - p.y;
      if (adx * adx + ady * ady > 4) p.angle = Math.atan2(ady, adx);

      // Ghost mode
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
          }
          p._prevLmb = !!inp.lmb;
          p._prevDash = !!inp.dash;
        }
        continue;
      }

      if (p.lmbCd > 0) p.lmbCd = Math.max(0, p.lmbCd - dt);
      if (p.rmbCd > 0) p.rmbCd = Math.max(0, p.rmbCd - dt);
      if (p.eCd > 0) p.eCd = Math.max(0, p.eCd - dt);
      if (p.knockTimer > 0) p.knockTimer = Math.max(0, p.knockTimer - dt);
      if (p.mirrorTimer > 0) p.mirrorTimer = Math.max(0, p.mirrorTimer - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.overdriveTimer > 0) p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
      if (p.padCd > 0) p.padCd = Math.max(0, p.padCd - dt);

      // Dash recharge
      const maxDash = 1 + (p.passives.extraDash || 0);
      const dashInt = C.DASH_CD * Math.pow(0.8, p.passives.extraDash || 0) * cdMult(p);
      if (p.dashCharges < maxDash) {
        p.dashRecharge += dt;
        if (p.dashRecharge >= dashInt) { p.dashRecharge = 0; p.dashCharges += 1; }
      } else {
        p.dashRecharge = 0;
      }

      // Movement
      const onIce = Arena.isOnIce(match.arena, p.x, p.y);
      let speedBoost = p.overdriveTimer > 0 ? 1.26 : 1.0;
      if (p.passives.berserk > 0) {
        speedBoost *= 1 + 0.22 * Math.min(1, p.instability / 150);
      }
      // Slight windup slowdown for heavy weapons
      let attackSlow = 1.0;
      if (p.attack && p.attack.phase === 'windup') {
        attackSlow = p.weaponId === 'hammer' ? 0.52 : (p.weaponId === 'axe' ? 0.72 : 0.9);
      }

      let mx = inp.moveX || 0, my = inp.moveY || 0;
      const ml = hypot(mx, my);
      if (ml > 1) { mx /= ml; my /= ml; }

      const controlScale = p.knockTimer > 0.15 ? 0.35 : 1.0;
      const accel = (onIce ? C.ICE_ACCEL : C.MOVE_ACCEL) * speedBoost * controlScale * attackSlow;
      p.vx += mx * accel * dt;
      p.vy += my * accel * dt;

      // Dash (Space) — cancels windup so you can dodge reactively!
      if (inp.dash && !p._prevDash && p.dashCharges > 0) {
        const bx = ml > 0.15 ? mx : Math.cos(p.angle);
        const by = ml > 0.15 ? my : Math.sin(p.angle);
        const oldX = p.x, oldY = p.y;
        p.vx = bx * C.DASH_IMPULSE * speedBoost;
        p.vy = by * C.DASH_IMPULSE * speedBoost;
        p.dashCharges -= 1;
        p.invulnTimer = C.DASH_INVULN;
        p.knockTimer = 0;
        if (p.attack && p.attack.phase === 'windup') p.attack = null;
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

      // Weapon Attacks (LMB Primary / RMB Special)
      if (!p.attack) {
        if (inp.rmb && !p._prevRmb && p.rmbCd <= 0) {
          startWeaponAttack(match, p, 'rmb');
        } else if (inp.lmb && p.lmbCd <= 0) {
          startWeaponAttack(match, p, 'lmb');
        }
      }
      p._prevLmb = !!inp.lmb;
      p._prevRmb = !!inp.rmb;

      // Draft Active Skill (E)
      if (inp.skillE && !p._prevE && p.eCd <= 0 && p.eSkill) {
        triggerESkill(match, p, p.eSkill);
      }
      p._prevE = !!inp.skillE;

      // Advance active melee attack
      updateMeleeAttack(match, p, dt);

      // Drag & integrate
      let dragBase = onIce ? C.ICE_DRAG : C.GROUND_DRAG;
      if (p.knockTimer > 0) dragBase = Math.max(dragBase, C.KNOCK_DRAG - (p.passives.armor || 0) * 0.015);
      const dragPow = Math.pow(dragBase, dt * 60);
      p.vx *= dragPow;
      p.vy *= dragPow;

      const spd = hypot(p.vx, p.vy);
      if (spd > C.MAX_SPEED) {
        const sc = C.MAX_SPEED / spd;
        p.vx *= sc; p.vy *= sc;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 10) p.trail.shift();

      // Jump Pads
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

      // Central Obelisk collision
      const ob = match.arena.obelisk;
      {
        const dx = p.x - ob.x, dy = p.y - ob.y;
        const d = hypot(dx, dy) || 0.01;
        const minD = p.r + ob.r;
        if (d < minD) {
          const nx = dx / d, ny = dy / d;
          p.x = ob.x + nx * minD; p.y = ob.y + ny * minD;
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) { p.vx -= 1.6 * vn * nx; p.vy -= 1.6 * vn * ny; }
        }
      }

      // Destructible Pillars (with Wall-Slam!)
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
              p.vx -= 1.45 * (-impactSpd) * nx;
              p.vy -= 1.45 * (-impactSpd) * ny;
              match.events.push({ type: 'hit', victimId: p.id, x: p.x, y: p.y, heavy: true, inst: Math.round(p.instability) });
            }
          } else {
            p.x = pil.x + nx * minD; p.y = pil.y + ny * minD;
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

      // Lava Ring-Out
      if (!Arena.isOnIsland(match.arena, p.x, p.y)) {
        p.lavaTimer += dt;
        p.instability = Math.min(250, p.instability + 55 * dt);
        if (p.lavaTimer >= C.LAVA_GRACE) eliminatePlayer(match, p, 'lava');
      } else {
        p.lavaTimer = Math.max(0, p.lavaTimer - dt * 2.5);
      }
    }

    // Player vs Player body bump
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

    // Projectiles (Swap, Hook, Slash Wave)
    for (let i = match.projectiles.length - 1; i >= 0; i--) {
      const pr = match.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) { match.projectiles.splice(i, 1); continue; }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // Obstacles
      let hitObs = false;
      const obstacles = [match.arena.obelisk, ...match.arena.pillars.filter(pl => pl.alive)];
      for (const obs of obstacles) {
        if (hypot(pr.x - obs.x, pr.y - obs.y) <= pr.r + obs.r) {
          if (obs.hp !== undefined) damagePillar(match, obs, 1, pr.x, pr.y);
          hitObs = true;
          break;
        }
      }
      if (hitObs) { match.projectiles.splice(i, 1); continue; }

      const owner = findPlayer(match, pr.ownerId);
      for (const target of match.players) {
        if (!target.alive || target.id === pr.ownerId) continue;
        if (hypot(target.x - pr.x, target.y - pr.y) <= target.r + pr.r + (target.mirrorTimer > 0 ? 12 : 2)) {
          if (target.mirrorTimer > 0) {
            const sp = hypot(pr.vx, pr.vy) * 1.8;
            pr.vx = Math.cos(target.angle) * sp;
            pr.vy = Math.sin(target.angle) * sp;
            pr.ownerId = target.id;
            pr.kb *= 1.8;
            pr.life = 1.0;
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
            applyKnockback(match, target, owner, px / pd, py / pd, pr.kb, pr.inst, false);
            match.effects.push({ type: 'beam', ax: owner.x, ay: owner.y, bx: target.x, by: target.y, color: '#38bdf8', life: 0.3, maxLife: 0.3 });
          } else {
            const sp = hypot(pr.vx, pr.vy) || 1;
            applyKnockback(match, target, owner, pr.vx / sp, pr.vy / sp, pr.kb, pr.inst, false);
          }

          match.projectiles.splice(i, 1);
          break;
        }
      }
    }

    // Gravity Bombs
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
          if (d <= gb.pullRadius + o.r) {
            applyKnockback(match, o, owner, dx / d, dy / d, 700, 30, false);
          }
        }
        match.gravBombs.splice(i, 1);
      }
    }

    // Dash Mines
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
            if (d <= rad + o.r) applyKnockback(match, o, owner, dx / d, dy / d, 580 + mn.level * 110, 28 + mn.level * 8, false);
          }
          match.mines.splice(i, 1);
        }
      }
    }

    // Round Winner check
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
