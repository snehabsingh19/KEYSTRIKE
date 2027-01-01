/* ==========================================================
   KEYSTRIKE — Space Mode Engine
   Deep-space starfighter defense with glowing constellation
   enemy orbs, dashed target stems, cyan laser bolts, and explosions
   ========================================================== */

'use strict';

window.SpaceMode = (() => {
  const Core = window.KeystrikeCore;

  let stars = [];
  let enemies = [];
  let lasers = [];
  let particles = [];
  let timeSec = 0;
  let spawnTimer = 0;
  let paletteCounter = 0;
  let lockedEnemy = null;
  let typedBuffer = '';
  let errorFlag = false;
  let shipAngle = -Math.PI / 2;
  let shipRecoil = 0;
  let dangerFlash = 0;
  let starsSeeded = false;

  const DANGER_OFFSET = 86;

  function seedStars(width, height) {
    stars = [];
    for (let i = 0; i < 72; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 0.7 + Math.random() * 1.5,
        speed: 8 + Math.random() * 24,
        alpha: 0.25 + Math.random() * 0.65,
        tint: i % 5 === 0 ? '#22D3EE' : i % 7 === 0 ? '#C4B5FD' : '#F5F3FF'
      });
    }
    starsSeeded = true;
  }

  function reset() {
    enemies = [];
    lasers = [];
    particles = [];
    timeSec = 0;
    spawnTimer = 0.25;
    paletteCounter = 0;
    lockedEnemy = null;
    typedBuffer = '';
    errorFlag = false;
    shipAngle = -Math.PI / 2;
    shipRecoil = 0;
    dangerFlash = 0;
  }

  function spawnEnemy(width, state) {
    const isCompact = width < 480;
    const padX = isCompact ? 50 : Math.min(100, Math.max(66, width * 0.1));
    const usableW = Math.max(120, width - padX * 2);
    const minHorizGap = isCompact ? 92 : 124;

    // Pick a horizontal position that stays clear of existing orbs in upper/mid zones
    let chosenX = padX + Math.random() * usableW;
    let bestScore = -1;
    const attempts = isCompact ? 16 : 12;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const candidate = padX + Math.random() * usableW;
      let minDist = Infinity;
      for (const e of enemies) {
        if (e.y < 155) {
          minDist = Math.min(minDist, Math.abs(e.baseX - candidate));
        }
      }
      if (minDist >= minHorizGap) {
        chosenX = candidate;
        break;
      }
      if (minDist > bestScore) {
        bestScore = minDist;
        chosenX = candidate;
      }
    }

    const word = Core.pickWord(state.level, enemies.map((e) => e.word));
    const palette = Core.pickOrbPalette(paletteCounter++);
    const baseSpeed = 20 + (state.level - 1) * 4.2 + Math.random() * 7;
    const baseRadius = isCompact ? 18 : 22;

    enemies.push({
      word,
      x: chosenX,
      y: 34,
      radius: baseRadius + Math.min(4, Math.max(0, word.length - 5)),
      speed: baseSpeed,
      driftPhase: Math.random() * Math.PI * 2,
      driftAmp: isCompact ? 5 : 10 + Math.random() * 14,
      baseX: chosenX,
      seed: Math.random() * 6.28,
      palette,
      errorFlash: 0,
      hitFlash: 0
    });
  }

  function seedInitialWave(width, state) {
    const slots = [0.22, 0.5, 0.78];
    slots.forEach((ratio, idx) => {
      const word = Core.pickWord(state.level, enemies.map((e) => e.word));
      const x = width * ratio;
      const palette = Core.pickOrbPalette(paletteCounter++);
      enemies.push({
        word,
        x,
        baseX: x,
        y: 44 + idx * 14,
        radius: 22,
        speed: 19 + Math.random() * 6,
        driftPhase: Math.random() * Math.PI * 2,
        driftAmp: 12,
        seed: Math.random() * 6.28,
        palette,
        errorFlash: 0,
        hitFlash: 0
      });
    });
  }

  function getShipPosition(width, height) {
    return { x: width * 0.5, y: height - 36 };
  }

  function getTargetInfo() {
    if (lockedEnemy && enemies.includes(lockedEnemy)) {
      return {
        word: lockedEnemy.word,
        typedCount: typedBuffer.length,
        hasError: errorFlag
      };
    }
    // Suggest the lowest (most urgent) enemy as the next target hint
    let urgent = null;
    for (const e of enemies) {
      if (!urgent || e.y > urgent.y) urgent = e;
    }
    return {
      word: urgent ? urgent.word : '',
      typedCount: 0,
      hasError: false
    };
  }

  function fireLaserAt(target, width, height, color = '#22D3EE') {
    const ship = getShipPosition(width, height);
    const angle = Math.atan2(target.y - ship.y, target.x - ship.x);
    shipAngle = angle;
    shipRecoil = 1;

    const muzzleX = ship.x + Math.cos(angle) * 20;
    const muzzleY = ship.y + Math.sin(angle) * 20;

    lasers.push({
      x1: muzzleX,
      y1: muzzleY,
      x2: target.x,
      y2: target.y,
      life: 0.16,
      maxLife: 0.16,
      color
    });
  }

  function handleChar(char, state, width, height) {
    const lower = char.toLowerCase();

    // If locked onto an enemy that disappeared, clear lock
    if (lockedEnemy && !enemies.includes(lockedEnemy)) {
      lockedEnemy = null;
      typedBuffer = '';
      errorFlag = false;
    }

    // Lock onto the closest/lowest enemy whose word starts with this character
    if (!lockedEnemy) {
      const candidates = enemies
        .filter((e) => e.word[0].toLowerCase() === lower)
        .sort((a, b) => b.y - a.y);

      if (!candidates.length) {
        errorFlag = true;
        Core.recordWrongChar(state);
        Core.flashStage('error');
        return;
      }

      lockedEnemy = candidates[0];
      typedBuffer = '';
    }

    const expected = lockedEnemy.word[typedBuffer.length];
    if (expected && lower === expected.toLowerCase()) {
      typedBuffer += expected;
      errorFlag = false;
      lockedEnemy.hitFlash = 1;
      Core.recordCorrectChar(state);
      Core.flashStage('hit');
      fireLaserAt(lockedEnemy, width, height, '#22D3EE');

      // Destroy target when word is fully typed
      if (typedBuffer.length === lockedEnemy.word.length) {
        Core.recordWordComplete(state, lockedEnemy.word.length);
        Core.spawnBurst(particles, lockedEnemy.x, lockedEnemy.y, '#22D3EE', 24);
        Core.spawnBurst(particles, lockedEnemy.x, lockedEnemy.y, lockedEnemy.palette.stroke, 12);
        enemies = enemies.filter((e) => e !== lockedEnemy);
        lockedEnemy = null;
        typedBuffer = '';
        errorFlag = false;
      }
    } else {
      errorFlag = true;
      lockedEnemy.errorFlash = 1;
      Core.recordWrongChar(state);
      Core.flashStage('error');
    }
  }

  function handleBackspace() {
    if (errorFlag) {
      errorFlag = false;
      return;
    }
    if (typedBuffer.length > 0) {
      typedBuffer = typedBuffer.slice(0, -1);
      if (typedBuffer.length === 0) {
        lockedEnemy = null;
      }
    }
  }

  function update(dt, width, height, state) {
    if (!starsSeeded) seedStars(width, height);
    if (enemies.length === 0 && timeSec === 0) {
      seedInitialWave(width, state);
    }

    timeSec += dt;
    shipRecoil = Math.max(0, shipRecoil - dt * 6);
    dangerFlash = Math.max(0, dangerFlash - dt * 2.5);

    // Drift starfield downward for subtle deep-space motion
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > height) {
        s.y = -2;
        s.x = Math.random() * width;
      }
    }

    const dangerY = height - DANGER_OFFSET;

    // Move enemy orbs downward toward the spaceship
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.y += e.speed * dt;
      e.x = e.baseX + Math.sin(timeSec * 0.9 + e.driftPhase) * e.driftAmp;
      e.x = Math.max(58, Math.min(width - 58, e.x));
      e.errorFlash = Math.max(0, e.errorFlash - dt * 3.8);
      e.hitFlash = Math.max(0, e.hitFlash - dt * 5);

      if (e.y + e.radius >= dangerY) {
        Core.spawnBurst(particles, e.x, dangerY, '#F43F5E', 18);
        Core.recordMissed(state);
        Core.flashStage('error');
        dangerFlash = 1;

        if (e === lockedEnemy) {
          lockedEnemy = null;
          typedBuffer = '';
          errorFlag = false;
        }
        enemies.splice(i, 1);
      }
    }

    // Gradually aim ship toward active target (or smoothly straight up)
    const ship = getShipPosition(width, height);
    const aimTarget = lockedEnemy || enemies.slice().sort((a, b) => b.y - a.y)[0] || null;
    const desiredAngle = aimTarget
      ? Math.atan2(aimTarget.y - ship.y, aimTarget.x - ship.x)
      : -Math.PI / 2;
    let diff = desiredAngle - shipAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    shipAngle += diff * Math.min(1, dt * 10);

    // Spawn new enemy orbs based on current level
    const maxEnemies = Math.min(7, 3 + Math.floor(state.level / 2));
    spawnTimer -= dt;
    if (enemies.length < 2 || (enemies.length < maxEnemies && spawnTimer <= 0)) {
      spawnEnemy(width, state);
      spawnTimer = Math.max(1.25, 2.7 - state.level * 0.16);
    }

    // Update laser beams
    for (let i = lasers.length - 1; i >= 0; i--) {
      lasers[i].life -= dt;
      if (lasers[i].life <= 0) lasers.splice(i, 1);
    }
  }

  function renderBackground(ctx, width, height) {
    // Deep-space gradient backdrop
    const bg = ctx.createRadialGradient(width * 0.5, height * 0.25, 30, width * 0.5, height * 0.5, width * 0.72);
    bg.addColorStop(0, '#0E1328');
    bg.addColorStop(0.65, '#070A14');
    bg.addColorStop(1, '#04060D');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle drifting stars
    for (const s of stars) {
      ctx.save();
      ctx.globalAlpha = s.alpha * (0.75 + 0.25 * Math.sin(timeSec * 2 + s.x));
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle perspective grid echoing the attached reference artwork
    const horizonY = height * 0.18;
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
    ctx.lineWidth = 1;

    // Perspective vertical lines radiating from upper center
    const cols = 12;
    for (let i = -cols / 2; i <= cols / 2; i++) {
      ctx.beginPath();
      ctx.moveTo(width * 0.5 + i * 26, horizonY);
      ctx.lineTo(width * 0.5 + i * (width / 6), height);
      ctx.stroke();
    }

    // Horizontal depth lines
    for (let r = 1; r <= 6; r++) {
      const t = (r / 6) * (r / 6);
      const y = horizonY + t * (height - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();

    // Danger zone laser perimeter near the spaceship
    const dangerY = height - DANGER_OFFSET;
    ctx.save();
    const dangerGrad = ctx.createLinearGradient(0, dangerY - 10, 0, height);
    dangerGrad.addColorStop(0, dangerFlash > 0.05 ? 'rgba(244, 63, 94, 0.24)' : 'rgba(244, 63, 94, 0.0)');
    dangerGrad.addColorStop(1, dangerFlash > 0.05 ? 'rgba(244, 63, 94, 0.18)' : 'rgba(139, 92, 246, 0.08)');
    ctx.fillStyle = dangerGrad;
    ctx.fillRect(0, dangerY - 10, width, height - dangerY + 10);

    ctx.strokeStyle = dangerFlash > 0.05 ? 'rgba(244, 63, 94, 0.9)' : 'rgba(244, 63, 94, 0.36)';
    ctx.lineWidth = dangerFlash > 0.05 ? 2.4 : 1.4;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(24, dangerY);
    ctx.lineTo(width - 24, dangerY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '10px "Orbitron", sans-serif';
    ctx.fillStyle = dangerFlash > 0.05 ? '#FDA4AF' : 'rgba(244, 63, 94, 0.58)';
    ctx.textAlign = 'right';
    ctx.fillText('SHIELD PERIMETER', width - 26, dangerY - 7);
    ctx.restore();
  }

  /**
   * Renders the sleek original KEYSTRIKE vector starfighter at the bottom center.
   */
  function renderSpaceship(ctx, width, height) {
    const ship = getShipPosition(width, height);
    const kick = shipRecoil * 5;
    const drawX = ship.x - Math.cos(shipAngle) * kick;
    const drawY = ship.y - Math.sin(shipAngle) * kick;

    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.rotate(shipAngle + Math.PI / 2);

    // Thruster flame glow
    const flameLen = 14 + Math.sin(timeSec * 36) * 4;
    const flameGrad = ctx.createLinearGradient(0, 12, 0, 12 + flameLen);
    flameGrad.addColorStop(0, 'rgba(34, 211, 238, 0.95)');
    flameGrad.addColorStop(0.55, 'rgba(139, 92, 246, 0.65)');
    flameGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + flameLen);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fill();

    // Outer wing ambient halo
    ctx.shadowColor = 'rgba(139, 92, 246, 0.7)';
    ctx.shadowBlur = 16;

    // Main futuristic delta hull
    ctx.fillStyle = '#171C30';
    ctx.strokeStyle = '#8B5CF6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(10, -4);
    ctx.lineTo(28, 12);
    ctx.lineTo(22, 18);
    ctx.lineTo(9, 10);
    ctx.lineTo(5, 16);
    ctx.lineTo(-5, 16);
    ctx.lineTo(-9, 10);
    ctx.lineTo(-22, 18);
    ctx.lineTo(-28, 12);
    ctx.lineTo(-10, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Cyan wing leading-edge highlights
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-24, 11);
    ctx.lineTo(-9, -4);
    ctx.moveTo(24, 11);
    ctx.lineTo(9, -4);
    ctx.stroke();

    // Cockpit canopy
    ctx.fillStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(5.5, 2);
    ctx.lineTo(0, -1);
    ctx.lineTo(-5.5, 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function renderLasers(ctx) {
    for (const bolt of lasers) {
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';

      // Soft outer cyan beam glow
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
      ctx.lineWidth = 7 * alpha;
      ctx.beginPath();
      ctx.moveTo(bolt.x1, bolt.y1);
      ctx.lineTo(bolt.x2, bolt.y2);
      ctx.stroke();

      // Core bright laser bolt
      ctx.strokeStyle = '#F5F3FF';
      ctx.lineWidth = 2.4 * alpha;
      ctx.beginPath();
      ctx.moveTo(bolt.x1, bolt.y1);
      ctx.lineTo(bolt.x2, bolt.y2);
      ctx.stroke();

      // Impact flash at target
      ctx.fillStyle = bolt.color;
      ctx.beginPath();
      ctx.arc(bolt.x2, bolt.y2, 8 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function render(ctx, width, height, dt) {
    renderBackground(ctx, width, height);

    // Draw laser shots behind orb highlights
    renderLasers(ctx);

    // Draw all enemy constellation orbs with dashed stems and labels beneath each
    for (const enemy of enemies) {
      const isActive = enemy === lockedEnemy;
      Core.drawEnergyOrb(
        ctx,
        enemy.x,
        enemy.y,
        enemy.radius,
        enemy.palette,
        enemy.seed,
        isActive,
        timeSec,
        enemy.errorFlash
      );

      const labelY = Math.min(height - DANGER_OFFSET - 14, enemy.y + enemy.radius + 25);
      Core.drawWordLabel(
        ctx,
        enemy.x,
        labelY,
        enemy.word,
        isActive ? typedBuffer.length : 0,
        isActive,
        isActive ? Math.max(enemy.errorFlash, errorFlag ? 1 : 0) : 0,
        enemy.palette.text,
        enemy.y + enemy.radius
      );
    }

    // Draw original vector spaceship near bottom
    renderSpaceship(ctx, width, height);

    // Explosions & shock rings
    Core.updateAndDrawParticles(ctx, particles, dt);
  }

  return {
    name: 'Space Mode',
    reset,
    update,
    render,
    handleChar,
    handleBackspace,
    getTargetInfo
  };
})();
