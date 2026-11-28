window.SD = window.SD || {};

SD.Combat = (() => {
  const C = SD.Config;
  const MapUtil = SD.Map;

  function hypot(dx, dy) { return Math.sqrt(dx * dx + dy * dy); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function pointToSegDist(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) return hypot(px - ax, py - ay);
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    return hypot(px - (ax + abx * t), py - (ay + aby * t));
  }

  function createWorld(opts) {
    const map = MapUtil.createMap();
    const mode = opts.mode || 'rounds'; // 'rounds' | 'duel' | 'endless'
    return {
      mode,
      difficulty: opts.difficulty || 'normal',
      targetWins: mode === 'duel' ? 5 : 3,
      round: 1,
      phase: 'countdown', // 'countdown' | 'fight' | 'round_end' | 'match_over'
      phaseTimer: C.COUNTDOWN_TIME,
      roundTime: 0,
      time: 0,
      moonRadius: Math.hypot(map.cx, map.cy) + 60,
      moonActive: false,
      lastRoundWinnerName: '',
      matchWinnerName: '',
      map,
      ninjas: [],
      shurikens: [],
      stuckShurikens: [],
      smokes: [],
      clones: [],
      slashes: [],    // visual katana dash lines
      decals: [],     // ink/crimson splatters on stone floor
      ripples: [],    // subtle stealth sound/step ripples
      events: []
    };
  }

  function createNinja(world, opts) {
    const n = {
      id: opts.id,
      name: opts.name || 'Синоби',
      colorIdx: opts.colorIdx % C.COLORS.length,
      isBot: !!opts.isBot,
      wins: 0,
      kills: 0,
      streak: 0,

      x: world.map.cx,
      y: world.map.cy,
      vx: 0,
      vy: 0,
      angle: 0,
      r: C.PLAYER_RADIUS,
      hp: C.MAX_HP,
      alive: true,
      respawnTimer: 0,
      deathReason: '',

      // Stealth & status
      bushId: -1,
      inSmoke: false,
      stealthed: false,
      invisTimer: 0,
      revealTimer: 0,
      stunTimer: 0,
      parryTimer: 0,
      moonTick: 0,

      // Dash-Slash state
      dash: null, // { sx, sy, ex, ey, dirX, dirY, timer, dur, fromStealth, hitIds: Set }

      // Cooldowns & charges
      katanaCd: 0,
      shurikenCharges: C.SHURIKEN_MAX,
      shurikenRecharge: 0,
      shurikenFireCd: 0,
      parryCd: 0,
      smokeCd: 0,
      cloneCd: 0,

      // Scarf trail points for ninja headband physics!
      scarf: [],
      stepAccum: 0,

      input: { moveX: 0, moveY: 0, aimX: 0, aimY: 0, lmb: false, rmb: false, parry: false, smoke: false, clone: false },
      _prevLmb: false,
      _prevRmb: false,
      _prevParry: false,
      _prevSmoke: false,
      _prevClone: false
    };
    world.ninjas.push(n);
    return n;
  }

  function resetNinjaForSpawn(world, n, pos) {
    n.x = pos.x;
    n.y = pos.y;
    n.vx = 0;
    n.vy = 0;
    n.angle = Math.atan2(world.map.cy - pos.y, world.map.cx - pos.x);
    n.hp = C.MAX_HP;
    n.alive = true;
    n.respawnTimer = 0;
    n.deathReason = '';
    n.bushId = -1;
    n.inSmoke = false;
    n.stealthed = false;
    n.invisTimer = 0;
    n.revealTimer = 0;
    n.stunTimer = 0;
    n.parryTimer = 0;
    n.moonTick = 0;
    n.dash = null;
    n.katanaCd = 0;
    n.shurikenCharges = C.SHURIKEN_MAX;
    n.shurikenRecharge = 0;
    n.shurikenFireCd = 0;
    n.parryCd = 0;
    n.smokeCd = 0;
    n.cloneCd = 0;
    n.scarf = [];
    for (let i = 0; i < 8; i++) n.scarf.push({ x: pos.x, y: pos.y });
    n._prevLmb = false;
    n._prevRmb = false;
    n._prevParry = false;
    n._prevSmoke = false;
    n._prevClone = false;
  }

  function startRound(world) {
    world.shurikens = [];
    world.stuckShurikens = [];
    world.smokes = [];
    world.clones = [];
    world.slashes = [];
    world.decals = [];
    world.ripples = [];
    world.roundTime = 0;
    world.moonRadius = Math.hypot(world.map.cx, world.map.cy) + 60;
    world.moonActive = false;
    world.phase = world.mode === 'endless' ? 'fight' : 'countdown';
    world.phaseTimer = world.mode === 'endless' ? 0 : C.COUNTDOWN_TIME;

    // Shuffle spawns so every round starts in fresh corners!
    const spawns = [...world.map.spawns];
    for (let i = spawns.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [spawns[i], spawns[j]] = [spawns[j], spawns[i]];
    }

    world.ninjas.forEach((n, idx) => {
      const sp = spawns[idx % spawns.length];
      resetNinjaForSpawn(world, n, sp);
    });
    world.events.push({ type: 'round_start', round: world.round });
  }

  function findBestRespawn(world) {
    let best = world.map.spawns[0];
    let bestMinD = -1;
    for (const sp of world.map.spawns) {
      let minD = 9999;
      for (const n of world.ninjas) {
        if (n.alive) minD = Math.min(minD, hypot(sp.x - n.x, sp.y - n.y));
      }
      if (minD > bestMinD) { bestMinD = minD; best = sp; }
    }
    return best;
  }

  function findNinja(world, id) {
    for (let i = 0; i < world.ninjas.length; i++) {
      if (world.ninjas[i].id === id) return world.ninjas[i];
    }
    return null;
  }

  function isInAnySmoke(world, x, y) {
    for (let i = 0; i < world.smokes.length; i++) {
      const s = world.smokes[i];
      const dx = x - s.x, dy = y - s.y;
      if (dx * dx + dy * dy <= s.r * s.r) return true;
    }
    return false;
  }

  // True honest visibility check (walls + bushes + smoke + clone invisibility!)
  function canSee(world, observer, target) {
    if (!target.alive) return false;
    if (observer && observer.id === target.id) return true;
    if (target.invisTimer > 0) return false;

    const d = hypot(target.x - observer.x, target.y - observer.y);
    if (!MapUtil.hasLineOfSight(observer.x, observer.y, target.x, target.y, world.map)) return false;

    // If target is hidden in bush or smoke (and hasn't just attacked), invisible unless very close!
    if (target.stealthed && target.revealTimer <= 0) {
      if (d > C.REVEAL_DIST) return false;
    }
    return true;
  }

  function popClone(world, clone, hitByName) {
    clone.alive = false;
    world.smokes.push({
      x: clone.x, y: clone.y, r: 64, life: 1.4, maxLife: 1.4
    });
    world.events.push({
      type: 'clone_poof',
      x: clone.x,
      y: clone.y,
      ownerId: clone.ownerId,
      hitByName: hitByName || ''
    });
  }

  function damageNinja(world, victim, attacker, dmg, cause, stealthCrit) {
    if (!victim.alive) return;
    victim.hp -= dmg;
    victim.revealTimer = Math.max(victim.revealTimer, 0.7);

    // Ink/crimson floor decal
    if (world.decals.length > 40) world.decals.shift();
    world.decals.push({
      x: victim.x,
      y: victim.y,
      r: victim.hp <= 0 ? 28 : 16,
      ang: Math.random() * 6.28,
      lethal: victim.hp <= 0
    });

    if (victim.hp > 0) {
      world.events.push({
        type: 'hit',
        victimId: victim.id,
        attackerId: attacker ? attacker.id : null,
        x: victim.x,
        y: victim.y,
        cause
      });
      return;
    }

    // LETHAL ELIMINATION!
    victim.alive = false;
    victim.dash = null;
    victim.streak = 0;
    victim.respawnTimer = world.mode === 'endless' ? C.RESPAWN_TIME : 9999;

    if (attacker && attacker.id !== victim.id) {
      attacker.kills += 1;
      attacker.streak += 1;
      // ⚡ KILL RESET on Katana kills!
      if (cause === 'katana' || cause === 'stealth_katana') {
        attacker.katanaCd = 0;
      }
    }

    let text = '';
    if (cause === 'stealth_katana' && attacker) {
      text = `🌑 ${attacker.name} казнил ${victim.name} из тени!`;
      victim.deathReason = `${attacker.name} нанёс смертельный удар из тени`;
    } else if (cause === 'katana' && attacker) {
      text = `⚔️ ${attacker.name} разрубил ${victim.name}`;
      victim.deathReason = `${attacker.name} разрубил вас катаной`;
    } else if (cause === 'parry_shuriken' && attacker) {
      text = `🛡️ ${attacker.name} отразил сюрикен в ${victim.name}!`;
      victim.deathReason = `${attacker.name} парировал сюрикен прямо в вас`;
    } else if (cause === 'shuriken' && attacker) {
      text = `✴️ ${attacker.name} добил ${victim.name} сюрикеном`;
      victim.deathReason = `${attacker.name} поразил вас сюрикеном`;
    } else {
      text = `🌕 ${victim.name} погиб под Кровавой Луной`;
      victim.deathReason = 'Вас поглотила Кровавая Луна';
    }

    world.events.push({
      type: 'kill',
      cause,
      stealth: !!stealthCrit,
      victimId: victim.id,
      attackerId: attacker ? attacker.id : null,
      x: victim.x,
      y: victim.y,
      color: C.COLORS[victim.colorIdx].hex,
      text
    });
  }

  function startKatanaDash(world, n) {
    const dirX = Math.cos(n.angle);
    const dirY = Math.sin(n.angle);
    const fromStealth = n.stealthed || n.invisTimer > 0;

    // Raycast dash path so we stop cleanly right before any dojo wall!
    const targetX = n.x + dirX * C.KATANA_DASH_DIST;
    const targetY = n.y + dirY * C.KATANA_DASH_DIST;
    const ray = MapUtil.raycastWalls(n.x, n.y, targetX, targetY, world.map);
    const safeDist = Math.max(0, hypot(ray.x - n.x, ray.y - n.y) - (ray.hit ? n.r + 4 : 0));
    const endX = n.x + dirX * safeDist;
    const endY = n.y + dirY * safeDist;

    n.katanaCd = C.KATANA_CD;
    n.invisTimer = 0;
    n.revealTimer = 0.45;
    n.parryTimer = 0;

    n.dash = {
      sx: n.x,
      sy: n.y,
      ex: endX,
      ey: endY,
      dirX,
      dirY,
      timer: C.KATANA_DASH_TIME,
      dur: C.KATANA_DASH_TIME,
      fromStealth,
      hitIds: new Set()
    };

    world.slashes.push({
      ax: n.x, ay: n.y, bx: endX, by: endY,
      color: fromStealth ? '#34d399' : C.COLORS[n.colorIdx].hex,
      stealth: fromStealth,
      life: 0.24, maxLife: 0.24
    });

    world.events.push({ type: 'katana_dash', playerId: n.id, x: n.x, y: n.y, stealth: fromStealth });
  }

  function fireShuriken(world, n) {
    const dirX = Math.cos(n.angle);
    const dirY = Math.sin(n.angle);
    n.shurikenCharges -= 1;
    n.shurikenFireCd = C.SHURIKEN_FIRE_CD;
    n.invisTimer = 0;
    n.revealTimer = 0.4;

    world.shurikens.push({
      id: 'sh_' + Math.random().toString(36).slice(2, 7),
      ownerId: n.id,
      x: n.x + dirX * (n.r + 8),
      y: n.y + dirY * (n.r + 8),
      vx: dirX * C.SHURIKEN_SPEED,
      vy: dirY * C.SHURIKEN_SPEED,
      r: C.SHURIKEN_RADIUS,
      spin: 0,
      life: C.SHURIKEN_LIFE,
      reflected: false,
      dmg: 1,
      color: C.COLORS[n.colorIdx].hex
    });

    world.events.push({ type: 'shuriken_fire', playerId: n.id, x: n.x, y: n.y });
  }

  function deploySmoke(world, n) {
    const dx = n.input.aimX - n.x;
    const dy = n.input.aimY - n.y;
    const dist = Math.min(C.SMOKE_THROW_RANGE, hypot(dx, dy));
    const tx = n.x + Math.cos(n.angle) * dist;
    const ty = n.y + Math.sin(n.angle) * dist;
    const ray = MapUtil.raycastWalls(n.x, n.y, tx, ty, world.map);

    n.smokeCd = C.SMOKE_CD;
    world.smokes.push({
      x: ray.x,
      y: ray.y,
      r: C.SMOKE_RADIUS,
      life: C.SMOKE_DURATION,
      maxLife: C.SMOKE_DURATION
    });
    world.events.push({ type: 'smoke_deploy', playerId: n.id, x: ray.x, y: ray.y });
  }

  function deployClone(world, n) {
    n.cloneCd = C.CLONE_CD;
    n.invisTimer = C.CLONE_INVIS_TIME;
    n.revealTimer = 0;

    // Decoy sprints along player's current movement direction (or aim direction if standing still!)
    let dx = n.input.moveX || 0;
    let dy = n.input.moveY || 0;
    const ml = hypot(dx, dy);
    if (ml > 0.2) { dx /= ml; dy /= ml; }
    else { dx = Math.cos(n.angle); dy = Math.sin(n.angle); }

    world.clones.push({
      id: 'cl_' + Math.random().toString(36).slice(2, 7),
      ownerId: n.id,
      name: n.name,
      colorIdx: n.colorIdx,
      x: n.x,
      y: n.y,
      vx: dx * C.MOVE_SPEED * 1.04,
      vy: dy * C.MOVE_SPEED * 1.04,
      angle: Math.atan2(dy, dx),
      r: n.r,
      hp: n.hp,
      alive: true,
      life: C.CLONE_DURATION,
      scarf: n.scarf.map(pt => ({ x: pt.x, y: pt.y }))
    });

    world.events.push({ type: 'clone_deploy', playerId: n.id, x: n.x, y: n.y });
  }

  function step(world, dt) {
    world.events.length = 0;
    world.time += dt;

    // Decay slashes, ripples, bush rustles, smokes
    for (let i = world.slashes.length - 1; i >= 0; i--) {
      world.slashes[i].life -= dt;
      if (world.slashes[i].life <= 0) world.slashes.splice(i, 1);
    }
    for (let i = world.ripples.length - 1; i >= 0; i--) {
      world.ripples[i].life -= dt;
      if (world.ripples[i].life <= 0) world.ripples.splice(i, 1);
    }
    for (const b of world.map.bushes) {
      if (b.rustle > 0) b.rustle = Math.max(0, b.rustle - dt * 2.5);
    }
    for (let i = world.smokes.length - 1; i >= 0; i--) {
      world.smokes[i].life -= dt;
      if (world.smokes[i].life <= 0) world.smokes.splice(i, 1);
    }

    // Non-fight phases
    if (world.phase === 'countdown') {
      world.phaseTimer -= dt;
      if (world.phaseTimer <= 0) {
        world.phase = 'fight';
        world.events.push({ type: 'fight_go' });
      }
      return;
    }

    if (world.phase === 'round_end') {
      world.phaseTimer -= dt;
      if (world.phaseTimer <= 0) {
        const champ = world.ninjas.find(n => n.wins >= world.targetWins);
        if (champ) {
          world.phase = 'match_over';
          world.matchWinnerName = champ.name;
          world.events.push({ type: 'match_over', winnerName: champ.name });
        } else {
          world.round += 1;
          startRound(world);
        }
      }
      return;
    }

    if (world.phase === 'match_over') return;

    // ================= FIGHT PHASE =================
    world.roundTime += dt;

    // Blood Moon shrink in Round/Duel modes
    if (world.mode !== 'endless' && world.roundTime >= C.MOON_DELAY) {
      if (!world.moonActive) {
        world.moonActive = true;
        world.events.push({ type: 'blood_moon' });
      }
      world.moonRadius = Math.max(C.MOON_MIN_RADIUS, world.moonRadius - C.MOON_SHRINK_SPEED * dt);
    }

    // 1. Update Ninjas
    for (const n of world.ninjas) {
      if (!n.alive) {
        if (world.mode === 'endless') {
          n.respawnTimer -= dt;
          if (n.respawnTimer <= 0) resetNinjaForSpawn(world, n, findBestRespawn(world));
        }
        continue;
      }

      // Tick cooldowns & statuses
      if (n.katanaCd > 0) n.katanaCd = Math.max(0, n.katanaCd - dt);
      if (n.shurikenFireCd > 0) n.shurikenFireCd = Math.max(0, n.shurikenFireCd - dt);
      if (n.parryCd > 0) n.parryCd = Math.max(0, n.parryCd - dt);
      if (n.smokeCd > 0) n.smokeCd = Math.max(0, n.smokeCd - dt);
      if (n.cloneCd > 0) n.cloneCd = Math.max(0, n.cloneCd - dt);
      if (n.invisTimer > 0) n.invisTimer = Math.max(0, n.invisTimer - dt);
      if (n.revealTimer > 0) n.revealTimer = Math.max(0, n.revealTimer - dt);
      if (n.stunTimer > 0) n.stunTimer = Math.max(0, n.stunTimer - dt);
      if (n.parryTimer > 0) n.parryTimer = Math.max(0, n.parryTimer - dt);

      // Shuriken ammo recharge
      if (n.shurikenCharges < C.SHURIKEN_MAX) {
        n.shurikenRecharge += dt;
        if (n.shurikenRecharge >= C.SHURIKEN_RECHARGE) {
          n.shurikenRecharge = 0;
          n.shurikenCharges += 1;
        }
      } else {
        n.shurikenRecharge = 0;
      }

      const inp = n.input;

      // Active Katana Dash-Slash movement & hit detection!
      if (n.dash) {
        const d = n.dash;
        const prevX = n.x, prevY = n.y;
        d.timer -= dt;
        const prog = 1 - Math.max(0, d.timer / d.dur);
        n.x = d.sx + (d.ex - d.sx) * prog;
        n.y = d.sy + (d.ey - d.sy) * prog;
        const res = MapUtil.resolveCircleWalls(n.x, n.y, n.r, world.map);
        n.x = res.x; n.y = res.y;

        // Slice enemy ninjas along swept dash corridor!
        for (const target of world.ninjas) {
          if (!target.alive || target.id === n.id || d.hitIds.has(target.id)) continue;
          const dist = pointToSegDist(target.x, target.y, prevX, prevY, n.x, n.y);
          if (dist <= target.r + C.KATANA_HIT_WIDTH * 0.65) {
            d.hitIds.add(target.id);

            // 🛡️ PARRIED!
            if (target.parryTimer > 0) {
              n.dash = null;
              n.stunTimer = C.PARRY_STUN;
              n.vx = -d.dirX * 140;
              n.vy = -d.dirY * 140;
              target.parryTimer = 0;
              target.katanaCd = 0; // Instant punish window!
              world.events.push({ type: 'parry_success', defenderId: target.id, attackerId: n.id, x: (n.x + target.x) * 0.5, y: (n.y + target.y) * 0.5 });
              break;
            }

            // Backstab or Stealth ambush = 2 HP INSTANT EXECUTION!
            const backDot = d.dirX * Math.cos(target.angle) + d.dirY * Math.sin(target.angle);
            const isExec = d.fromStealth || backDot > 0.42 || target.stunTimer > 0;
            damageNinja(world, target, n, isExec ? 2 : 1, isExec ? 'stealth_katana' : 'katana', isExec);
          }
        }

        // Slice enemy clones!
        if (n.dash) {
          for (const cl of world.clones) {
            if (!cl.alive || cl.ownerId === n.id || d.hitIds.has(cl.id)) continue;
            if (pointToSegDist(cl.x, cl.y, prevX, prevY, n.x, n.y) <= cl.r + C.KATANA_HIT_WIDTH * 0.65) {
              d.hitIds.add(cl.id);
              popClone(world, cl, n.name);
            }
          }
        }

        if (n.dash && d.timer <= 0) {
          n.dash = null;
          n.vx = d.dirX * 90;
          n.vy = d.dirY * 90;
        }
      } else {
        // Normal movement & actions (blocked if stunned by Parry!)
        if (n.stunTimer <= 0) {
          const adx = inp.aimX - n.x;
          const ady = inp.aimY - n.y;
          if (adx * adx + ady * ady > 4) n.angle = Math.atan2(ady, adx);

          let mx = inp.moveX || 0, my = inp.moveY || 0;
          const ml = hypot(mx, my);
          if (ml > 1) { mx /= ml; my /= ml; }

          let spd = n.stealthed ? C.STEALTH_SPEED : C.MOVE_SPEED;
          if (n.invisTimer > 0) spd *= 1.24;
          if (n.parryTimer > 0) spd *= 0.45;

          n.vx = mx * spd;
          n.vy = my * spd;

          // Subtle sound ripple when sprinting outside stealth
          if (ml > 0.2 && !n.stealthed && n.invisTimer <= 0) {
            n.stepAccum += dt;
            if (n.stepAccum >= 0.42) {
              n.stepAccum = 0;
              world.ripples.push({ x: n.x, y: n.y, ownerId: n.id, life: 0.45, maxLife: 0.45 });
            }
          }

          // Actions (rising edges)
          if (inp.parry && !n._prevParry && n.parryCd <= 0) {
            n.parryTimer = C.PARRY_DURATION;
            n.parryCd = C.PARRY_CD;
            world.events.push({ type: 'parry_ready', playerId: n.id, x: n.x, y: n.y });
          } else if (inp.lmb && !n._prevLmb && n.katanaCd <= 0) {
            startKatanaDash(world, n);
          } else if (inp.rmb && !n._prevRmb && n.shurikenCharges > 0 && n.shurikenFireCd <= 0) {
            fireShuriken(world, n);
          }

          if (inp.smoke && !n._prevSmoke && n.smokeCd <= 0) {
            deploySmoke(world, n);
          }
          if (inp.clone && !n._prevClone && n.cloneCd <= 0) {
            deployClone(world, n);
          }
        } else {
          n.vx *= Math.pow(0.84, dt * 60);
          n.vy *= Math.pow(0.84, dt * 60);
        }

        n.x += n.vx * dt;
        n.y += n.vy * dt;
        const res = MapUtil.resolveCircleWalls(n.x, n.y, n.r, world.map);
        n.x = res.x; n.y = res.y;
      }

      n._prevLmb = !!inp.lmb;
      n._prevRmb = !!inp.rmb;
      n._prevParry = !!inp.parry;
      n._prevSmoke = !!inp.smoke;
      n._prevClone = !!inp.clone;

      // Update Bush & Smoke stealth status
      const prevBush = n.bushId;
      const bush = MapUtil.getBushAt(n.x, n.y, world.map);
      n.bushId = bush ? bush.id : -1;
      if (n.bushId !== prevBush) {
        if (bush) bush.rustle = 1;
        if (prevBush >= 0 && world.map.bushes[prevBush]) world.map.bushes[prevBush].rustle = 1;
        world.events.push({ type: 'bush_rustle', playerId: n.id, x: n.x, y: n.y });
      }
      n.inSmoke = isInAnySmoke(world, n.x, n.y);
      n.stealthed = (n.bushId >= 0 || n.inSmoke || n.invisTimer > 0) && n.revealTimer <= 0;

      // Update flowing ninja headband scarf physics!
      updateScarf(n.scarf, n.x, n.y, n.angle, world.time);

      // Blood Moon damage outside safe circle
      if (world.moonActive) {
        const distC = hypot(n.x - world.map.cx, n.y - world.map.cy);
        if (distC > world.moonRadius) {
          n.moonTick += dt;
          if (n.moonTick >= C.MOON_TICK_TIME) {
            n.moonTick = 0;
            damageNinja(world, n, null, 1, 'moon', false);
          }
        } else {
          n.moonTick = 0;
        }
      }
    }

    // 2. Update Clones (Decoys!)
    for (let i = world.clones.length - 1; i >= 0; i--) {
      const cl = world.clones[i];
      cl.life -= dt;
      if (!cl.alive || cl.life <= 0) {
        if (cl.alive) popClone(world, cl, '');
        world.clones.splice(i, 1);
        continue;
      }
      const nextX = cl.x + cl.vx * dt;
      const nextY = cl.y + cl.vy * dt;
      const res = MapUtil.resolveCircleWalls(nextX, nextY, cl.r, world.map);
      // Bounce gently off wall so decoy keeps running naturally!
      if (Math.abs(res.x - nextX) > 0.5) cl.vx = -cl.vx;
      if (Math.abs(res.y - nextY) > 0.5) cl.vy = -cl.vy;
      cl.x = res.x; cl.y = res.y;
      cl.angle = Math.atan2(cl.vy, cl.vx);
      updateScarf(cl.scarf, cl.x, cl.y, cl.angle, world.time);
    }

    // 3. Update Shurikens
    for (let i = world.shurikens.length - 1; i >= 0; i--) {
      const sh = world.shurikens[i];
      const prevX = sh.x, prevY = sh.y;
      sh.life -= dt;
      sh.spin += 24 * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;

      if (sh.life <= 0) {
        world.shurikens.splice(i, 1);
        continue;
      }

      // Stick into wooden dojo walls!
      const ray = MapUtil.raycastWalls(prevX, prevY, sh.x, sh.y, world.map);
      if (ray.hit) {
        if (world.stuckShurikens.length > 35) world.stuckShurikens.shift();
        world.stuckShurikens.push({ x: ray.x, y: ray.y, ang: sh.spin, color: sh.color });
        world.events.push({ type: 'wall_stick', x: ray.x, y: ray.y });
        world.shurikens.splice(i, 1);
        continue;
      }

      // Hit Clones!
      let hitClone = false;
      for (const cl of world.clones) {
        if (!cl.alive || cl.ownerId === sh.ownerId) continue;
        if (pointToSegDist(cl.x, cl.y, prevX, prevY, sh.x, sh.y) <= cl.r + sh.r + 3) {
          popClone(world, cl, '');
          hitClone = true;
          break;
        }
      }
      if (hitClone) { world.shurikens.splice(i, 1); continue; }

      // Hit Ninjas (with Parry ×2 lethal reflect!)
      const owner = findNinja(world, sh.ownerId);
      for (const target of world.ninjas) {
        if (!target.alive || target.id === sh.ownerId) continue;
        if (pointToSegDist(target.x, target.y, prevX, prevY, sh.x, sh.y) <= target.r + sh.r + (target.parryTimer > 0 ? 12 : 2)) {
          if (target.parryTimer > 0) {
            // 🛡️ PARRIED SHURIKEN! ×1.8 speed & 2 HP ONE-SHOT!
            const sp = hypot(sh.vx, sh.vy) * 1.65;
            sh.vx = Math.cos(target.angle) * sp;
            sh.vy = Math.sin(target.angle) * sp;
            sh.ownerId = target.id;
            sh.reflected = true;
            sh.dmg = 2;
            sh.life = 1.2;
            sh.color = '#fde047';
            world.events.push({ type: 'parry_success', defenderId: target.id, attackerId: owner ? owner.id : null, x: target.x, y: target.y });
            break;
          }

          damageNinja(world, target, owner, sh.dmg, sh.reflected ? 'parry_shuriken' : 'shuriken', sh.reflected);
          world.shurikens.splice(i, 1);
          break;
        }
      }
    }

    // 4. Round End Check (Rounds & Duel modes)
    if (world.mode !== 'endless' && world.ninjas.length > 1) {
      const alive = world.ninjas.filter(n => n.alive);
      if (alive.length <= 1) {
        world.phase = 'round_end';
        world.phaseTimer = C.ROUND_END_PAUSE;
        if (alive.length === 1) {
          alive[0].wins += 1;
          world.lastRoundWinnerName = alive[0].name;
          world.events.push({ type: 'round_win', winnerId: alive[0].id, winnerName: alive[0].name });
        } else {
          world.lastRoundWinnerName = '';
          world.events.push({ type: 'round_win', winnerId: null, winnerName: 'Ничья!' });
        }
      }
    }
  }

  function updateScarf(scarf, x, y, angle, time) {
    if (!scarf || scarf.length === 0) return;
    scarf[0].x = x - Math.cos(angle) * 10;
    scarf[0].y = y - Math.sin(angle) * 10;
    const segLen = 5.5;
    for (let i = 1; i < scarf.length; i++) {
      const prev = scarf[i - 1];
      const cur = scarf[i];
      // Subtle night breeze flutter
      cur.x += Math.sin(time * 7 + i * 0.9) * 0.35;
      cur.y += Math.cos(time * 6 + i * 0.7) * 0.35;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const d = hypot(dx, dy) || 0.01;
      if (d > segLen) {
        cur.x = prev.x + (dx / d) * segLen;
        cur.y = prev.y + (dy / d) * segLen;
      }
    }
  }

  return {
    createWorld,
    createNinja,
    startRound,
    findNinja,
    canSee,
    step,
    hypot
  };
})();
