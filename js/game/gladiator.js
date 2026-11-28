/* ==========================================================================
   KonkArena — Gladiator Entity, Skills Execution & Ghost Mode
   ========================================================================== */
window.KA = window.KA || {};

KA.Gladiator = class Gladiator {
  constructor(opts) {
    this.id = opts.id;
    this.name = opts.name;
    this.isHuman = !!opts.isHuman;
    this.skin = KA.CONFIG.SKINS[opts.skinId] || KA.CONFIG.SKINS.anvil;

    // Match persistent state
    this.score = 0;
    this.lastRoundRank = 1; // Higher number = eliminated earlier (comeback priority!)
    this.skills = {
      passive: null, // { id, level }
      lmb: null,     // { id, level } (null = BASE_DASH)
      rmb: null      // { id, level }
    };
    this.stats = {
      kills: 0,
      damage: 0,
      maxHit: 0,
      parries: 0,
      roundWins: 0
    };

    // Round transient state
    this.resetForRound(800, 450, 0);
  }

  resetForRound(x, y, facingAngle) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.facing = facingAngle;
    this.hp = KA.CONFIG.MAX_HP;
    this.alive = true;
    this.eliminatedAt = 0;
    this.spinDir = Math.random() < 0.5 ? 1 : -1;

    // Timers & cooldowns
    this.lmbCd = 0;
    this.rmbCd = 0;
    this.ghostWaveCd = 0;
    this.stunTimer = 0;
    this.invulnTimer = 0;
    this.anchorTimer = 0;
    this.parryTimer = 0;
    this.turboTimer = 0;
    this.hitFlashTimer = 0;
    this.ballWallSfxCd = 0;
    this.dustTimer = 0;
    this.stridePhase = 0;
    this.afterimages = [];

    this.lastHitBy = null;
    this.lastHitTime = -10;
    this.lastWallSlamTime = -10;
    this._hitCd = {};
    this._clashCd = {};

    // Initialize chain with current passive modifiers
    const nodeCount = this.getChainNodeCount();
    const chainLen = this.getChainLength();
    const anchor = this.getHandAnchor();
    this.chain = KA.Physics.createChain(anchor.x, anchor.y, nodeCount, chainLen, facingAngle + Math.PI);
  }

  // ===== SKILL HELPERS & STAT MODIFIERS =====
  getSkillLevel(skillId) {
    for (const slot of ['passive', 'lmb', 'rmb']) {
      if (this.skills[slot] && this.skills[slot].id === skillId) {
        return this.skills[slot].level;
      }
    }
    return 0;
  }

  applyDraftPick(pick) {
    const sk = pick.skill;
    this.skills[sk.slot] = { id: sk.id, level: pick.nextLevel };
  }

  getBallSpriteKey() {
    if (this.skills.passive) {
      const def = KA.SKILLS.LIST[this.skills.passive.id];
      if (def && def.ballSprite) return def.ballSprite;
    }
    return 'normal';
  }

  getBallMass() {
    let m = KA.CONFIG.BALL_MASS;
    const h = this.getSkillLevel('passive_heavy');
    const l = this.getSkillLevel('passive_light');
    if (h > 0) m *= (1.45 + (h - 1) * 0.14);
    if (l > 0) m *= (0.70 - (l - 1) * 0.05);
    return m;
  }

  getBallRadius() {
    let r = KA.CONFIG.BALL_RADIUS;
    const h = this.getSkillLevel('passive_heavy');
    const l = this.getSkillLevel('passive_light');
    if (h > 0) r += 4 + (h - 1) * 2;
    if (l > 0) r -= 2.5;
    return r;
  }

  getChainLength() {
    let len = KA.CONFIG.CHAIN_BASE_LENGTH;
    const c = this.getSkillLevel('passive_chain');
    if (c > 0) len *= (1.36 + (c - 1) * 0.14);
    return len;
  }

  getChainNodeCount() {
    const c = this.getSkillLevel('passive_chain');
    return c > 0 ? KA.CONFIG.CHAIN_NODES + 3 + (c - 1) : KA.CONFIG.CHAIN_NODES;
  }

  getDamageMult() {
    let mult = 1.0;
    const h = this.getSkillLevel('passive_heavy');
    if (h > 0) mult += 0.22 + (h - 1) * 0.12;
    const c = this.getSkillLevel('passive_chain');
    if (c >= 3) mult += 0.10;
    return mult;
  }

  getKnockbackResist() {
    if (this.anchorTimer > 0) return 0.0;
    const h = this.getSkillLevel('passive_heavy');
    if (h > 0) return Math.max(0.45, 1.0 - (0.25 + (h - 1) * 0.12));
    return 1.0;
  }

  getMoveSpeedMult() {
    let m = 1.0;
    const l = this.getSkillLevel('passive_light');
    if (l > 0) m += 0.13 + (l - 1) * 0.065;
    if (this.turboTimer > 0 && this.getSkillLevel('rmb_turbo') >= 3) m += 0.15;
    return m;
  }

  getCooldownMult() {
    const l = this.getSkillLevel('passive_light');
    if (l > 0) return Math.max(0.60, 1.0 - (0.18 + (l - 1) * 0.08));
    return 1.0;
  }

  getHeatThresholdMult() {
    const l = this.getSkillLevel('passive_light');
    return l > 0 ? (0.86 - (l - 1) * 0.06) : 1.0;
  }

  getLmbMaxCd() {
    const cm = this.getCooldownMult();
    if (!this.skills.lmb) return KA.SKILLS.BASE_DASH.cooldown * cm;
    const def = KA.SKILLS.LIST[this.skills.lmb.id];
    const lvl = this.skills.lmb.level;
    return def.cooldown[Math.min(2, lvl - 1)] * cm;
  }

  getRmbMaxCd() {
    if (!this.skills.rmb) return 0;
    const cm = this.getCooldownMult();
    const def = KA.SKILLS.LIST[this.skills.rmb.id];
    const lvl = this.skills.rmb.level;
    return def.cooldown[Math.min(2, lvl - 1)] * cm;
  }

  getHandAnchor() {
    // Matches the outstretched right gauntlet on our top-down gladiator sprite!
    const a = this.facing;
    const forward = 14;
    const right = 18;
    return {
      x: this.x + Math.cos(a) * forward - Math.sin(a) * right,
      y: this.y + Math.sin(a) * forward + Math.cos(a) * right
    };
  }

  // ===== PER-TICK UPDATE FROM INPUT COMMAND =====
  update(dt, cmd, arena, allGladiators) {
    // Decrement timers
    if (this.lmbCd > 0) this.lmbCd = Math.max(0, this.lmbCd - dt);
    if (this.rmbCd > 0) this.rmbCd = Math.max(0, this.rmbCd - dt);
    if (this.ghostWaveCd > 0) this.ghostWaveCd = Math.max(0, this.ghostWaveCd - dt);
    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.anchorTimer > 0) this.anchorTimer = Math.max(0, this.anchorTimer - dt);
    if (this.parryTimer > 0) this.parryTimer = Math.max(0, this.parryTimer - dt);
    if (this.turboTimer > 0) this.turboTimer = Math.max(0, this.turboTimer - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.ballWallSfxCd > 0) this.ballWallSfxCd = Math.max(0, this.ballWallSfxCd - dt);

    // Fade afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    // ===== GHOST MODE =====
    if (!this.alive) {
      const dx = cmd.mouseX - this.x;
      const dy = cmd.mouseY - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        const spd = Math.min(KA.CONFIG.GHOST_SPEED, dist * 5.2);
        this.vx += ((dx / dist) * spd - this.vx) * Math.min(1, dt * 8);
        this.vy += ((dy / dist) * spd - this.vy) * Math.min(1, dt * 8);
        this.facing = Math.atan2(dy, dx);
      } else {
        this.vx *= Math.pow(0.84, dt * 60);
        this.vy *= Math.pow(0.84, dt * 60);
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      // Keep ghost loosely inside canvas bounds
      this.x = Math.max(120, Math.min(KA.CONFIG.CANVAS_W - 120, this.x));
      this.y = Math.max(70, Math.min(KA.CONFIG.CANVAS_H - 70, this.y));

      if (cmd.lmbPressed && this.ghostWaveCd <= 0) {
        this.ghostWaveCd = KA.CONFIG.GHOST_WAVE_CD;
        KA.Physics.applyGhostWave(this, cmd.mouseX, cmd.mouseY, allGladiators);
      }
      return;
    }

    // ===== LIVING GLADIATOR MOVEMENT =====
    const dx = cmd.mouseX - this.x;
    const dy = cmd.mouseY - this.y;
    const dist = Math.hypot(dx, dy);
    const maxSpd = KA.CONFIG.BODY_MAX_SPEED * this.getMoveSpeedMult();

    if (this.stunTimer > 0) {
      // Stunned: cannot steer or use skills
      this.vx *= Math.pow(0.84, dt * 60);
      this.vy *= Math.pow(0.84, dt * 60);
    } else if (this.anchorTimer > 0) {
      // Anchored ("Вкопаться"): planted firmly in sand!
      this.vx *= Math.pow(0.65, dt * 60);
      this.vy *= Math.pow(0.65, dt * 60);
      if (dist > 6) this.facing = lerpAngle(this.facing, Math.atan2(dy, dx), dt * 12);
    } else {
      if (dist > 10) {
        const ux = dx / dist;
        const uy = dy / dist;
        const desiredSpd = Math.min(maxSpd, dist * 5.2);
        const accel = KA.CONFIG.BODY_ACCEL * this.getMoveSpeedMult();
        this.vx += ux * accel * dt;
        this.vy += uy * accel * dt;

        const curSpd = Math.hypot(this.vx, this.vy);
        if (curSpd > desiredSpd && this.invulnTimer <= 0) {
          const clampSpd = curSpd + (desiredSpd - curSpd) * Math.min(1, dt * 11);
          this.vx = (this.vx / curSpd) * clampSpd;
          this.vy = (this.vy / curSpd) * clampSpd;
        }
        this.facing = lerpAngle(this.facing, Math.atan2(dy, dx), dt * 14);
      } else {
        const f = Math.pow(KA.CONFIG.BODY_FRICTION, dt * 60);
        this.vx *= f;
        this.vy *= f;
      }

      // ===== LMB SKILL ACTIVATION =====
      if (cmd.lmbPressed && this.lmbCd <= 0) {
        this.activateLmbSkill(cmd.mouseX, cmd.mouseY, arena);
      }

      // ===== RMB SKILL ACTIVATION =====
      if (cmd.rmbPressed && this.skills.rmb && this.rmbCd <= 0) {
        this.activateRmbSkill(cmd.mouseX, cmd.mouseY);
      }
    }

    // Apply movement + knockback
    this.x += (this.vx + this.knockVx) * dt;
    this.y += (this.vy + this.knockVy) * dt;

    // Dampen knockback
    const kd = Math.pow(KA.CONFIG.KNOCKBACK_DAMPING, dt * 60);
    this.knockVx *= kd;
    this.knockVy *= kd;
    if (Math.hypot(this.knockVx, this.knockVy) < 6) {
      this.knockVx = 0;
      this.knockVy = 0;
    }

    // Footstep stride animation & sand dust puffs
    const moveSpd = Math.hypot(this.vx, this.vy);
    if (moveSpd > 85 && this.anchorTimer <= 0) {
      this.stridePhase += dt * (moveSpd * 0.045);
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.16;
        KA.Particles.spawnDust(this.x, this.y + 8, 2, arena.map.dustColor, 48);
      }
    }

    // Spawn evade/dash afterimages
    if (this.invulnTimer > 0 && Math.random() < 0.7) {
      this.afterimages.push({ x: this.x, y: this.y, facing: this.facing, life: 0.22, maxLife: 0.22 });
    }
  }

  activateLmbSkill(mx, my, arena) {
    const dx = mx - this.x;
    const dy = my - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const subDt = KA.CONFIG.FIXED_DT / KA.CONFIG.PHYSICS_SUBSTEPS;

    const lmbId = this.skills.lmb ? this.skills.lmb.id : 'base_dash';
    const lvl = this.skills.lmb ? this.skills.lmb.level : 1;
    this.lmbCd = this.getLmbMaxCd();

    if (lmbId === 'base_dash') {
      // Base Dash: snappy burst forward
      this.vx = ux * 740;
      this.vy = uy * 740;
      this.invulnTimer = 0.10;
      KA.Audio.playDash(false);
      KA.Particles.spawnDust(this.x, this.y, 7, arena.map.dustColor, 130);
      KA.Particles.spawnRing(this.x, this.y, 52, '#7df5ff', 4, 0.22);
    } else if (lmbId === 'lmb_anchor') {
      // Anchor ("Вкопаться"): fix position, zero knockback, pull ball rapidly inward!
      this.anchorTimer = 0.75;
      this.knockVx = 0;
      this.knockVy = 0;
      KA.Audio.playAnchor();
      KA.Particles.spawnRing(this.x, this.y, 72 + lvl * 12, '#7df5ff', 6, 0.34);
      KA.Particles.spawnDust(this.x, this.y, 10, arena.map.dustColor, 150);
      if (lvl >= 3) {
        // Bonus tangential snap on ball when anchoring at max rank
        const ball = this.chain.nodes[this.chain.nodes.length - 1];
        const rx = ball.x - this.x;
        const ry = ball.y - this.y;
        const rLen = Math.hypot(rx, ry) || 1;
        ball.oldX -= (-ry / rLen) * 580 * subDt;
        ball.oldY -= ( rx / rLen) * 580 * subDt;
      }
    } else if (lmbId === 'lmb_snap') {
      // Whip Snap ("Щелчок"): violently accelerate ball toward cursor!
      const ball = this.chain.nodes[this.chain.nodes.length - 1];
      const bx = mx - ball.x;
      const by = my - ball.y;
      const bLen = Math.hypot(bx, by) || 1;
      const impulse = (820 + (lvl - 1) * 185) * subDt;
      ball.oldX -= (bx / bLen) * impulse;
      ball.oldY -= (by / bLen) * impulse;
      KA.Audio.playWhipSnap();
      KA.Particles.spawnSparks(ball.x, ball.y, 16, '#ffe066', 180, 520, Math.atan2(by, bx), 1.0);
      KA.Particles.spawnRing(ball.x, ball.y, 64, '#ffae2b', 5, 0.25);
    } else if (lmbId === 'lmb_evade') {
      // Evade Dash ("Рывок-уклонение"): fast dodge preserving ball inertia + brief invuln!
      const dashSpd = 860 + (lvl - 1) * 110;
      this.vx = ux * dashSpd;
      this.vy = uy * dashSpd;
      this.invulnTimer = 0.24 + (lvl - 1) * 0.05;
      // Preserve & subtly amplify ball whip velocity perpendicular to dash!
      if (lvl >= 2 && !this.chain.detached) {
        const ball = this.chain.nodes[this.chain.nodes.length - 1];
        const bvx = ball.x - ball.oldX;
        const bvy = ball.y - ball.oldY;
        ball.oldX = ball.x - bvx * (1.15 + (lvl - 2) * 0.12);
        ball.oldY = ball.y - bvy * (1.15 + (lvl - 2) * 0.12);
      }
      KA.Audio.playDash(true);
      KA.Particles.spawnSparks(this.x, this.y, 10, '#5be8ff', 120, 320);
      KA.Particles.spawnRing(this.x, this.y, 62, '#5be8ff', 5, 0.24);
    }
  }

  activateRmbSkill(mx, my) {
    const rmbId = this.skills.rmb.id;
    const lvl = this.skills.rmb.level;
    this.rmbCd = this.getRmbMaxCd();
    const subDt = KA.CONFIG.FIXED_DT / KA.CONFIG.PHYSICS_SUBSTEPS;

    if (rmbId === 'rmb_parry') {
      // Parry ("Парирование"): 0.5s window (+0.15s per level)
      this.parryTimer = 0.50 + (lvl - 1) * 0.15;
      KA.Audio.playParryStart();
      KA.Particles.spawnRing(this.x, this.y, 82, '#ffe054', 6, 0.35);
      const ball = this.chain.nodes[this.chain.nodes.length - 1];
      KA.Particles.spawnRing(ball.x, ball.y, 58, '#f08cff', 5, 0.35);
    } else if (rmbId === 'rmb_cannon') {
      // Cannonball Shot ("Выстрел ядром"): detach ball & fire like a blazing missile, returns after 1.5s!
      const ball = this.chain.nodes[this.chain.nodes.length - 1];
      const dx = mx - ball.x;
      const dy = my - ball.y;
      const dist = Math.hypot(dx, dy) || 1;
      const launchSpd = 1240 + (lvl - 1) * 210;
      this.chain.detached = true;
      this.chain.reelingIn = false;
      this.chain.detachTimer = 1.5;
      ball.oldX = ball.x - (dx / dist) * launchSpd * subDt;
      ball.oldY = ball.y - (dy / dist) * launchSpd * subDt;
      KA.Audio.playCannonLaunch();
      KA.Particles.spawnSparks(ball.x, ball.y, 24, '#ff7a18', 220, 620, Math.atan2(dy, dx), 0.9);
      KA.Particles.spawnRing(ball.x, ball.y, 76, '#ff9c38', 6, 0.3);
    } else if (rmbId === 'rmb_turbo') {
      // Turbo Spin ("Турбо-крутка"): 2.0s (+0.5s/lvl) automatic blazing orbit!
      this.turboTimer = 2.0 + (lvl - 1) * 0.5;
      KA.Audio.playTurboSpin();
      KA.Particles.spawnRing(this.x, this.y, 110, '#f08cff', 6, 0.38);
    }
  }

  // Serialization hook for future 3–5 player online synchronization
  getSnapshot() {
    const ball = this.chain.nodes[this.chain.nodes.length - 1];
    return {
      id: this.id,
      x: Math.round(this.x),
      y: Math.round(this.y),
      hp: this.hp,
      alive: this.alive,
      facing: +this.facing.toFixed(2),
      bx: Math.round(ball.x),
      by: Math.round(ball.y),
      heat: +this.chain.heat.toFixed(2)
    };
  }
};

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * Math.min(1, t);
}
