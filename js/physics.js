window.TIO = window.TIO || {};

TIO.Physics = (() => {
  const C = TIO.Config;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hypot(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
  }

  function distToSegmentSq(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) {
      const dx = px - ax, dy = py - ay;
      return dx * dx + dy * dy;
    }
    let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
    t = clamp(t, 0, 1);
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy;
  }

  function makeRockShape(radius, seed) {
    const verts = [];
    const n = 10 + (seed % 4);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const jitter = 0.84 + 0.28 * Math.abs(Math.sin(seed * 13.7 + i * 2.41));
      verts.push({
        x: Math.cos(ang) * radius * jitter,
        y: Math.sin(ang) * radius * jitter
      });
    }
    return verts;
  }

  function createWorld(mode = 'duos') {
    const world = {
      mode, // 'duos' | 'ffa' | 'royale'
      time: 0,
      arenaRadius: C.ARENA_RADIUS,
      roundOver: false,
      winnerText: '',
      players: [],
      asteroids: [],
      spikes: [],
      orbs: [],
      events: [] // per-tick events consumed by renderer/audio/net
    };

    // 1. Generate Asteroids: 3 inner turbo asteroids + 7 outer normal asteroids
    const innerR = 410;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.35;
      const r = 46;
      world.asteroids.push({
        id: 'ast_' + i,
        x: Math.cos(a) * innerR,
        y: Math.sin(a) * innerR,
        r,
        turbo: true,
        rot: i * 1.1,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * 0.32,
        verts: makeRockShape(r, i + 7)
      });
    }

    const outerCount = C.ASTEROID_COUNT - 3;
    for (let i = 0; i < outerCount; i++) {
      const a = (i / outerCount) * Math.PI * 2 + 0.12;
      const dist = 820 + (i % 2 === 0 ? 75 : -55);
      const r = 52 + (i % 3) * 9;
      world.asteroids.push({
        id: 'ast_' + (i + 3),
        x: Math.cos(a) * dist,
        y: Math.sin(a) * dist,
        r,
        turbo: false,
        rot: i * 0.9,
        rotSpeed: (i % 2 === 0 ? -1 : 1) * 0.18,
        verts: makeRockShape(r, i + 23)
      });
    }

    // 2. Generate Spike Mines (drifting in safe orbits between asteroids)
    // Center danger mine + ring mines
    world.spikes.push({
      id: 'spk_center',
      baseX: 0,
      baseY: 0,
      x: 0,
      y: 0,
      r: 36,
      orbitR: 55,
      orbitAng: 0,
      orbitSpeed: 0.45,
      spin: 0
    });

    for (let i = 0; i < C.SPIKE_COUNT - 1; i++) {
      const a = (i / (C.SPIKE_COUNT - 1)) * Math.PI * 2 + 0.55;
      const dist = i % 2 === 0 ? 620 : 1040;
      const bx = Math.cos(a) * dist;
      const by = Math.sin(a) * dist;
      world.spikes.push({
        id: 'spk_' + i,
        baseX: bx,
        baseY: by,
        x: bx,
        y: by,
        r: 30,
        orbitR: 38,
        orbitAng: i * 1.3,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * 0.55,
        spin: i * 0.7
      });
    }

    // 3. Energy Orbs
    for (let i = 0; i < C.ORB_COUNT; i++) {
      world.orbs.push(spawnOrb(world, 'orb_' + i));
    }

    return world;
  }

  function findSafeSpawn(world) {
    const maxR = Math.max(220, world.arenaRadius - 170);
    let best = { x: 250, y: 0 };
    let bestClear = -1;

    for (let attempt = 0; attempt < 28; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 170 + Math.random() * (maxR - 170);
      const x = Math.cos(ang) * dist;
      const y = Math.sin(ang) * dist;

      let minClear = 9999;
      for (const a of world.asteroids) {
        minClear = Math.min(minClear, hypot(x - a.x, y - a.y) - a.r);
      }
      for (const s of world.spikes) {
        minClear = Math.min(minClear, hypot(x - s.x, y - s.y) - s.r - 85);
      }
      for (const p of world.players) {
        if (p.alive) {
          minClear = Math.min(minClear, hypot(x - p.x, y - p.y) - 90);
        }
      }
      if (minClear > bestClear) {
        bestClear = minClear;
        best = { x, y };
        if (minClear > 140) break;
      }
    }
    return best;
  }

  function spawnOrb(world, id) {
    const maxR = Math.max(180, world.arenaRadius - 120);
    for (let tries = 0; tries < 20; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * maxR;
      const x = Math.cos(ang) * dist;
      const y = Math.sin(ang) * dist;
      let ok = true;
      for (const a of world.asteroids) {
        if (hypot(x - a.x, y - a.y) < a.r + 34) { ok = false; break; }
      }
      for (const s of world.spikes) {
        if (hypot(x - s.x, y - s.y) < s.r + 42) { ok = false; break; }
      }
      if (ok) return { id, x, y, r: C.ORB_RADIUS, pulse: Math.random() * 6.28 };
    }
    return { id, x: 180, y: 180, r: C.ORB_RADIUS, pulse: 0 };
  }

  function createPlayer(world, opts) {
    const pos = findSafeSpawn(world);
    const colorIdx = opts.colorIdx % C.COLORS.length;
    const p = {
      id: opts.id,
      name: opts.name || 'Пилот',
      colorIdx,
      teamId: opts.teamId != null ? opts.teamId : (world.mode === 'duos' ? colorIdx : opts.id),
      isBot: !!opts.isBot,
      isPartner: !!opts.isPartner,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      angle: Math.random() * Math.PI * 2,
      r: C.PLAYER_RADIUS,
      alive: true,
      respawnTimer: 0,
      shieldTimer: C.SPAWN_SHIELD,
      boostCd: 0,
      outTimer: 0,
      score: 0,
      kills: 0,
      streak: 0,
      tether: null,
      lastAttackerId: null,
      lastAttackerTime: 0,
      lastAttackerReason: '',
      deathReason: '',
      slingshotFlash: 0,
      trail: [],
      input: { moveX: 0, moveY: 0, aimX: pos.x + 100, aimY: pos.y, fire: false, reel: false, boost: false },
      _prevFire: false,
      _prevBoost: false
    };
    world.players.push(p);
    return p;
  }

  function respawnPlayer(world, p) {
    const pos = findSafeSpawn(world);
    p.x = pos.x;
    p.y = pos.y;
    p.vx = 0;
    p.vy = 0;
    p.alive = true;
    p.respawnTimer = 0;
    p.shieldTimer = C.SPAWN_SHIELD;
    p.boostCd = 0;
    p.outTimer = 0;
    p.tether = null;
    p.lastAttackerId = null;
    p.lastAttackerTime = 0;
    p.slingshotFlash = 0;
    p.trail = [];
    p._prevFire = false;
    p._prevBoost = false;
  }

  function areAllies(world, a, b) {
    if (!a || !b || a.id === b.id) return false;
    return world.mode === 'duos' && a.teamId === b.teamId;
  }

  function isMutualTether(a, b) {
    return (
      a.tether && a.tether.state === 'latched' && a.tether.targetType === 'player' && a.tether.targetId === b.id &&
      b.tether && b.tether.state === 'latched' && b.tether.targetType === 'player' && b.tether.targetId === a.id
    );
  }

  function canFormChainsaw(world, a, b) {
    return areAllies(world, a, b) || isMutualTether(a, b);
  }

  function findPlayer(world, id) {
    for (let i = 0; i < world.players.length; i++) {
      if (world.players[i].id === id) return world.players[i];
    }
    return null;
  }

  function findAsteroid(world, id) {
    for (let i = 0; i < world.asteroids.length; i++) {
      if (world.asteroids[i].id === id) return world.asteroids[i];
    }
    return null;
  }

  function releaseTether(world, p, emitSound) {
    if (!p.tether) return;
    const spd = hypot(p.vx, p.vy);
    const wasLatched = p.tether.state === 'latched';
    const wasAsteroid = p.tether.targetType === 'asteroid';
    p.tether = null;
    if (wasLatched && wasAsteroid && spd > 460) {
      // Slingshot bonus burst on high-speed release!
      const boost = Math.min(1.16, 1 + (spd - 460) / 2800);
      p.vx *= boost;
      p.vy *= boost;
      p.slingshotFlash = 0.55;
      world.events.push({ type: 'slingshot', playerId: p.id, x: p.x, y: p.y, speed: spd });
    }
    if (emitSound && wasLatched) {
      world.events.push({ type: 'release', playerId: p.id, fast: spd > 460 });
    }
  }

  function killPlayer(world, victim, cause, killerA, killerB) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.tether = null;
    victim.streak = 0;
    victim.respawnTimer = world.mode === 'royale' ? 9999 : C.RESPAWN_TIME;

    // Detach anyone tethered to victim
    for (const p of world.players) {
      if (p.tether && p.tether.targetType === 'player' && p.tether.targetId === victim.id) {
        p.tether = null;
      }
    }

    // Determine killer attribution if spike/void
    let primary = killerA || null;
    let secondary = killerB || null;
    if (!primary && victim.lastAttackerId && (world.time - victim.lastAttackerTime) <= C.KILL_CREDIT_WINDOW) {
      const cand = findPlayer(world, victim.lastAttackerId);
      if (cand && cand.id !== victim.id && !areAllies(world, cand, victim)) {
        primary = cand;
      }
    }

    if (primary) {
      primary.kills += 1;
      primary.streak += 1;
      primary.score += C.KILL_SCORE + (cause === 'chainsaw' ? C.CHAINSAW_BONUS_SCORE : 0);
    }
    if (secondary && secondary.id !== (primary && primary.id)) {
      secondary.kills += 1;
      secondary.streak += 1;
      secondary.score += C.KILL_SCORE + (cause === 'chainsaw' ? C.CHAINSAW_BONUS_SCORE : 0);
    }

    let reasonText = '';
    if (cause === 'chainsaw' && primary && secondary) {
      reasonText = `⚡ ${primary.name} + ${secondary.name} распилили ${victim.name} цепной пилой!`;
      victim.deathReason = `Вас распилили цепной пилой (${primary.name} + ${secondary.name})`;
    } else if (cause === 'spike') {
      if (primary) {
        reasonText = `💥 ${primary.name} швырнул ${victim.name} в шипы!`;
        victim.deathReason = `${primary.name} швырнул вас в шипастую мину`;
      } else {
        reasonText = `☠️ ${victim.name} влетел в шипастую мину`;
        victim.deathReason = `Вы налетели на шипастую мину`;
      }
    } else if (cause === 'void') {
      if (primary) {
        reasonText = `🌌 ${primary.name} выкинул ${victim.name} за край арены!`;
        victim.deathReason = `${primary.name} выкинул вас за край арены`;
      } else {
        reasonText = `🌌 ${victim.name} улетел в бездну`;
        victim.deathReason = `Вы вылетели за границу арены`;
      }
    }

    world.events.push({
      type: 'kill',
      cause,
      victimId: victim.id,
      victimName: victim.name,
      victimColor: C.COLORS[victim.colorIdx].hex,
      x: victim.x,
      y: victim.y,
      primaryId: primary ? primary.id : null,
      secondaryId: secondary ? secondary.id : null,
      text: reasonText
    });
  }

  function step(world, dt) {
    world.events.length = 0;
    world.time += dt;

    // 1. Update Royale shrink
    if (world.mode === 'royale' && !world.roundOver && world.time > C.ROYALE_WARMUP) {
      world.arenaRadius = Math.max(C.MIN_ROYALE_RADIUS, world.arenaRadius - C.ROYALE_SHRINK_SPEED * dt);
    }

    // 2. Rotate asteroids & drift spikes
    for (const a of world.asteroids) {
      a.rot += a.rotSpeed * dt;
    }
    for (const s of world.spikes) {
      s.orbitAng += s.orbitSpeed * dt;
      s.spin += 1.9 * dt;
      s.x = s.baseX + Math.cos(s.orbitAng) * s.orbitR;
      s.y = s.baseY + Math.sin(s.orbitAng) * s.orbitR;
    }

    // 3. Player inputs, movement, boost, harpoon launch/fly
    const dragPow = Math.pow(C.DRAG, dt * 60);

    for (const p of world.players) {
      if (!p.alive) {
        if (world.mode !== 'royale') {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) respawnPlayer(world, p);
        }
        continue;
      }

      if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      if (p.boostCd > 0) p.boostCd = Math.max(0, p.boostCd - dt);
      if (p.slingshotFlash > 0) p.slingshotFlash = Math.max(0, p.slingshotFlash - dt);

      const inp = p.input;
      // Aim angle
      const adx = inp.aimX - p.x;
      const ady = inp.aimY - p.y;
      if (adx * adx + ady * ady > 4) {
        p.angle = Math.atan2(ady, adx);
      }

      // Thrust movement
      let mx = inp.moveX || 0;
      let my = inp.moveY || 0;
      const mlen = hypot(mx, my);
      if (mlen > 1) { mx /= mlen; my /= mlen; }
      p.vx += mx * C.THRUST_ACCEL * dt;
      p.vy += my * C.THRUST_ACCEL * dt;

      // Boost impulse (rising edge)
      if (inp.boost && !p._prevBoost && p.boostCd <= 0) {
        const bx = mlen > 0.15 ? mx : Math.cos(p.angle);
        const by = mlen > 0.15 ? my : Math.sin(p.angle);
        p.vx += bx * C.BOOST_IMPULSE;
        p.vy += by * C.BOOST_IMPULSE;
        p.boostCd = C.BOOST_COOLDOWN;
        p.slingshotFlash = Math.max(p.slingshotFlash, 0.28);
        world.events.push({ type: 'boost', playerId: p.id, x: p.x, y: p.y, vx: bx, vy: by });
      }
      p._prevBoost = !!inp.boost;

      // Harpoon fire / release
      if (inp.fire && !p._prevFire) {
        // Launch harpoon
        const dirX = Math.cos(p.angle);
        const dirY = Math.sin(p.angle);
        p.tether = {
          state: 'flying',
          tipX: p.x + dirX * (p.r + 6),
          tipY: p.y + dirY * (p.r + 6),
          tipVx: dirX * C.HARPOON_SPEED + p.vx * 0.25,
          tipVy: dirY * C.HARPOON_SPEED + p.vy * 0.25,
          targetType: null,
          targetId: null,
          restLen: 220,
          tension: 0,
          chainsawCharge: 0,
          isChainsaw: false
        };
        world.events.push({ type: 'harpoon_fire', playerId: p.id, x: p.x, y: p.y });
      } else if (!inp.fire && p.tether) {
        releaseTether(world, p, true);
      }
      p._prevFire = !!inp.fire;

      // Apply drag & clamp max speed
      p.vx *= dragPow;
      p.vy *= dragPow;
      const spd = hypot(p.vx, p.vy);
      if (spd > C.MAX_SPEED) {
        const s = C.MAX_SPEED / spd;
        p.vx *= s;
        p.vy *= s;
      }

      // Integrate position
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Trail recording for fast motion
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 14) p.trail.shift();

      // Update flying harpoon projectile
      if (p.tether && p.tether.state === 'flying') {
        const t = p.tether;
        const prevX = t.tipX;
        const prevY = t.tipY;
        t.tipX += t.tipVx * dt;
        t.tipY += t.tipVy * dt;

        // Check max range
        if (hypot(t.tipX - p.x, t.tipY - p.y) > C.HARPOON_RANGE) {
          p.tether = null;
        } else {
          // Check hit on players first (generous +10px hitbox for juicy catches!)
          let latched = false;
          for (const other of world.players) {
            if (!other.alive || other.id === p.id) continue;
            const hitR = other.r + 12;
            if (distToSegmentSq(other.x, other.y, prevX, prevY, t.tipX, t.tipY) <= hitR * hitR) {
              t.state = 'latched';
              t.targetType = 'player';
              t.targetId = other.id;
              const d = hypot(other.x - p.x, other.y - p.y);
              t.restLen = clamp(d, C.TETHER_MIN_LEN, C.TETHER_MAX_LEN);
              t.tipX = other.x;
              t.tipY = other.y;
              if (!areAllies(world, p, other)) {
                other.lastAttackerId = p.id;
                other.lastAttackerTime = world.time;
              }
              world.events.push({ type: 'latch', playerId: p.id, targetType: 'player', x: other.x, y: other.y });
              latched = true;
              break;
            }
          }

          // Check hit on asteroids
          if (!latched) {
            for (const a of world.asteroids) {
              const hitR = a.r + 8;
              if (distToSegmentSq(a.x, a.y, prevX, prevY, t.tipX, t.tipY) <= hitR * hitR) {
                t.state = 'latched';
                t.targetType = 'asteroid';
                t.targetId = a.id;
                const d = hypot(a.x - p.x, a.y - p.y);
                t.restLen = clamp(d, a.r + p.r + 22, C.TETHER_MAX_LEN);
                t.tipX = a.x;
                t.tipY = a.y;
                world.events.push({ type: 'latch', playerId: p.id, targetType: 'asteroid', x: a.x, y: a.y });
                break;
              }
            }
          }
        }
      }
    }

    // 4. Solve Latched Tether Constraints & Chainsaw Charge
    const activeChainsaws = []; // [{ a, b, tether }]

    for (const p of world.players) {
      if (!p.alive || !p.tether || p.tether.state !== 'latched') continue;
      const t = p.tether;

      if (t.targetType === 'asteroid') {
        const ast = findAsteroid(world, t.targetId);
        if (!ast) { p.tether = null; continue; }

        if (p.input.reel) {
          t.restLen = Math.max(ast.r + p.r + 22, t.restLen - C.REEL_SPEED * dt);
        }

        const dx = p.x - ast.x;
        const dy = p.y - ast.y;
        const dist = hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;
        t.tipX = ast.x + nx * ast.r;
        t.tipY = ast.y + ny * ast.r;

        if (dist > t.restLen) {
          const stretch = dist - t.restLen;
          t.tension = clamp(stretch / 60, 0.25, 1);

          // Pull player back toward orbit circle
          const pull = stretch * C.TETHER_STIFFNESS;
          p.vx -= nx * pull * dt;
          p.vy -= ny * pull * dt;

          // Cancel outward radial velocity for crisp circular swing
          const radialV = p.vx * nx + p.vy * ny;
          if (radialV > 0) {
            p.vx -= nx * radialV * 0.92;
            p.vy -= ny * radialV * 0.92;
          }

          // Subtle orbital slingshot boost while swinging tangentially
          const tangV = Math.abs(-p.vx * ny + p.vy * nx);
          if (tangV > 160) {
            const mult = ast.turbo ? C.SUPER_ASTEROID_BOOST : C.ORBIT_SLING_BOOST;
            p.vx *= mult;
            p.vy *= mult;
          }
        } else {
          t.tension = Math.max(0, t.tension - dt * 4);
        }
      } else if (t.targetType === 'player') {
        const other = findPlayer(world, t.targetId);
        if (!other || !other.alive) { p.tether = null; continue; }

        if (p.input.reel) {
          t.restLen = Math.max(C.TETHER_MIN_LEN, t.restLen - C.REEL_SPEED * dt);
        }

        const dx = other.x - p.x;
        const dy = other.y - p.y;
        const dist = hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;
        t.tipX = other.x;
        t.tipY = other.y;

        if (!areAllies(world, p, other)) {
          other.lastAttackerId = p.id;
          other.lastAttackerTime = world.time;
        }

        const allyOrMutual = canFormChainsaw(world, p, other);

        // Two-body rope constraint
        if (dist > t.restLen) {
          const stretch = dist - t.restLen;
          t.tension = clamp(stretch / 55, 0.35, 1);

          const pull = stretch * C.TETHER_STIFFNESS * (allyOrMutual ? 0.85 : 0.95);
          // When whipping an enemy, player pulling has slightly stronger leverage
          const pShare = allyOrMutual ? 0.5 : 0.42;
          const oShare = 1 - pShare;

          p.vx += nx * pull * pShare * dt;
          p.vy += ny * pull * pShare * dt;
          other.vx -= nx * pull * oShare * dt;
          other.vy -= ny * pull * oShare * dt;

          // Damp separating relative velocity along rope
          const relV = (other.vx - p.vx) * nx + (other.vy - p.vy) * ny;
          if (relV > 0) {
            const imp = relV * 0.82;
            p.vx += nx * imp * pShare;
            p.vy += ny * imp * pShare;
            other.vx -= nx * imp * oShare;
            other.vy -= ny * imp * oShare;
          }
        } else {
          t.tension = Math.max(0, (dist / Math.max(1, t.restLen)) * 0.5);
        }

        // Chainsaw charge logic
        if (allyOrMutual && dist >= 82 && dist >= t.restLen * C.CHAINSAW_MIN_TENSION) {
          const wasActive = t.isChainsaw;
          t.chainsawCharge = Math.min(1, t.chainsawCharge + C.CHAINSAW_CHARGE_RATE * dt);
          t.isChainsaw = t.chainsawCharge >= C.CHAINSAW_ACTIVE_THRESHOLD;
          if (t.isChainsaw && !wasActive) {
            world.events.push({ type: 'chainsaw_ignite', playerId: p.id, partnerId: other.id, x: (p.x + other.x) * 0.5, y: (p.y + other.y) * 0.5 });
          }
        } else {
          t.chainsawCharge = Math.max(0, t.chainsawCharge - C.CHAINSAW_DECAY_RATE * dt);
          t.isChainsaw = t.chainsawCharge >= C.CHAINSAW_ACTIVE_THRESHOLD;
        }

        if (t.isChainsaw) {
          activeChainsaws.push({ a: p, b: other, tether: t });
        }
      }
    }

    // 5. Chainsaw Slicing Detection!
    for (const cs of activeChainsaws) {
      if (!cs.a.alive || !cs.b.alive) continue;
      for (const victim of world.players) {
        if (!victim.alive) continue;
        if (victim.id === cs.a.id || victim.id === cs.b.id) continue;
        if (victim.shieldTimer > 0) continue;
        if (areAllies(world, cs.a, victim) || areAllies(world, cs.b, victim)) continue;

        const hitR = victim.r + C.CHAINSAW_HIT_RADIUS;
        if (distToSegmentSq(victim.x, victim.y, cs.a.x, cs.a.y, cs.b.x, cs.b.y) <= hitR * hitR) {
          killPlayer(world, victim, 'chainsaw', cs.a, cs.b);
        }
      }
    }

    // 6. Collisions: Ship-Asteroid, Ship-Ship, Ship-Spike, Ship-Orb, Arena Boundary
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (!p.alive) continue;

      // Ship vs Asteroids (elastic bounce)
      for (const a of world.asteroids) {
        const dx = p.x - a.x;
        const dy = p.y - a.y;
        const dist = hypot(dx, dy) || 0.01;
        const minDist = p.r + a.r;
        if (dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          p.x = a.x + nx * minDist;
          p.y = a.y + ny * minDist;
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) {
            p.vx -= 1.65 * vn * nx;
            p.vy -= 1.65 * vn * ny;
            world.events.push({ type: 'bump', x: a.x + nx * a.r, y: a.y + ny * a.r, intensity: Math.min(1, -vn / 600) });
          }
        }
      }

      // Ship vs Ship (momentum transfer!)
      for (let j = i + 1; j < world.players.length; j++) {
        const q = world.players[j];
        if (!q.alive) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const dist = hypot(dx, dy) || 0.01;
        const minDist = p.r + q.r;
        if (dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          p.x -= nx * overlap;
          p.y -= ny * overlap;
          q.x += nx * overlap;
          q.y += ny * overlap;

          const rvx = q.vx - p.vx;
          const rvy = q.vy - p.vy;
          const sepV = rvx * nx + rvy * ny;
          if (sepV < 0) {
            const imp = -sepV * 0.92 * C.WHIP_TRANSFER;
            p.vx -= nx * imp * 0.5;
            p.vy -= ny * imp * 0.5;
            q.vx += nx * imp * 0.5;
            q.vy += ny * imp * 0.5;

            // Credit fast ramming as attacker
            if (!areAllies(world, p, q) && Math.abs(sepV) > 220) {
              const pSpd = hypot(p.vx, p.vy);
              const qSpd = hypot(q.vx, q.vy);
              if (pSpd > qSpd) {
                q.lastAttackerId = p.id;
                q.lastAttackerTime = world.time;
              } else {
                p.lastAttackerId = q.id;
                p.lastAttackerTime = world.time;
              }
            }
            world.events.push({ type: 'bump', x: (p.x + q.x) * 0.5, y: (p.y + q.y) * 0.5, intensity: Math.min(1, Math.abs(sepV) / 650) });
          }
        }
      }

      // Ship vs Orbs
      for (let k = 0; k < world.orbs.length; k++) {
        const o = world.orbs[k];
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const rr = p.r + o.r + 4;
        if (dx * dx + dy * dy <= rr * rr) {
          p.score += C.ORB_SCORE;
          p.boostCd = Math.max(0, p.boostCd - 1.35);
          world.events.push({ type: 'orb', playerId: p.id, x: o.x, y: o.y });
          world.orbs[k] = spawnOrb(world, o.id);
        }
      }

      // Ship vs Spike Mines (lethal!)
      if (p.shieldTimer <= 0) {
        for (const s of world.spikes) {
          const dx = p.x - s.x;
          const dy = p.y - s.y;
          const rr = p.r + s.r - 4;
          if (dx * dx + dy * dy <= rr * rr) {
            killPlayer(world, p, 'spike');
            break;
          }
        }
      }
      if (!p.alive) continue;

      // Arena Void Boundary (with brief grace window for clutch asteroid grapple!)
      const distCenter = hypot(p.x, p.y);
      if (distCenter > world.arenaRadius) {
        p.outTimer += dt;
        // Slight outward void drag feels dramatic
        if (p.outTimer >= C.OUT_OF_BOUNDS_GRACE) {
          killPlayer(world, p, 'void');
        }
      } else {
        p.outTimer = Math.max(0, p.outTimer - dt * 2.5);
      }
    }

    // 7. Royale round-over check
    if (world.mode === 'royale' && !world.roundOver && world.players.length > 1) {
      const alivePlayers = world.players.filter(p => p.alive);
      if (alivePlayers.length <= 1) {
        world.roundOver = true;
        if (alivePlayers.length === 1) {
          alivePlayers[0].score += 300;
          world.winnerText = `🏆 ПОБЕДИТЕЛЬ РАУНДА: ${alivePlayers[0].name}!`;
        } else {
          world.winnerText = '💥 НИЧЬЯ — ВСЕ ПОГИБЛИ!';
        }
        world.events.push({ type: 'round_over', text: world.winnerText });
      }
    }
  }

  return {
    createWorld,
    createPlayer,
    respawnPlayer,
    findPlayer,
    areAllies,
    canFormChainsaw,
    step,
    hypot
  };
})();
