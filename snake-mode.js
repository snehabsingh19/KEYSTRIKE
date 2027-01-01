/* ==========================================================
   KEYSTRIKE — Snake Mode Engine
   Articulated neon cyber-snake word stream weaving right-to-left
   toward an escape boundary, sharing KeystrikeCore HUD & visuals
   ========================================================== */

'use strict';

window.SnakeMode = (() => {
  const Core = window.KeystrikeCore;

  let nodes = [];
  let particles = [];
  let strikePulses = [];
  let timeSec = 0;
  let spawnTimer = 0;
  let paletteCounter = 0;
  let activeTyped = '';
  let activeErrorFlash = 0;
  let errorFlag = false;
  let escapeFlash = 0;

  const ESCAPE_X = 76;

  function computeWaveY(x, width, height, t) {
    const midY = height * 0.45;
    const amp = Math.min(82, height * 0.21);
    const freq = (Math.PI * 2) / Math.max(360, width * 0.54);
    return midY + Math.sin(x * freq + t * 1.45) * amp;
  }

  function reset() {
    nodes = [];
    particles = [];
    strikePulses = [];
    timeSec = 0;
    spawnTimer = 0;
    paletteCounter = 0;
    activeTyped = '';
    activeErrorFlash = 0;
    errorFlag = false;
    escapeFlash = 0;
  }

  function seedInitialWave(width, height, state) {
    const spacing = Math.min(205, Math.max(155, width * 0.19));
    const startX = width - 130;
    for (let i = 0; i < 4; i++) {
      const x = startX + i * spacing;
      spawnNodeAt(x, height, width, state);
    }
  }

  function spawnNodeAt(x, height, width, state) {
    const word = Core.pickWord(state.level, nodes.map((n) => n.word));
    const palette = Core.pickOrbPalette(paletteCounter++);
    nodes.push({
      word,
      x,
      y: computeWaveY(x, width, height, timeSec),
      radius: 22,
      seed: Math.random() * 6.28,
      palette,
      errorFlash: 0,
      bornAt: timeSec
    });
  }

  function getActiveNode() {
    if (!nodes.length) return null;
    // Leftmost word closest to escape boundary is always the snake's head / active target
    let lead = nodes[0];
    for (let i = 1; i < nodes.length; i++) {
      if (nodes[i].x < lead.x) lead = nodes[i];
    }
    return lead;
  }

  function getTargetInfo() {
    const active = getActiveNode();
    return {
      word: active ? active.word : '',
      typedCount: activeTyped.length,
      hasError: errorFlag
    };
  }

  function handleChar(char, state) {
    const active = getActiveNode();
    if (!active) return;

    const expected = active.word[activeTyped.length];
    if (!expected) return;

    if (char.toLowerCase() === expected.toLowerCase()) {
      activeTyped += expected;
      errorFlag = false;
      Core.recordCorrectChar(state);
      Core.flashStage('hit');

      // Subtle cyan pulse traveling toward the active snake head
      strikePulses.push({
        x: active.x,
        y: active.y,
        life: 0.22,
        maxLife: 0.22,
        color: '#22D3EE'
      });

      if (activeTyped.length === active.word.length) {
        // Word completed! Shatter the segment and promote the next one to head
        Core.recordWordComplete(state, active.word.length);
        Core.spawnBurst(particles, active.x, active.y, '#22D3EE', 22);
        Core.spawnBurst(particles, active.x, active.y, '#8B5CF6', 10);
        nodes = nodes.filter((n) => n !== active);
        activeTyped = '';
        errorFlag = false;
      }
    } else {
      errorFlag = true;
      activeErrorFlash = 1;
      active.errorFlash = 1;
      Core.recordWrongChar(state);
      Core.flashStage('error');
    }
  }

  function handleBackspace() {
    if (errorFlag) {
      errorFlag = false;
      return;
    }
    if (activeTyped.length > 0) {
      activeTyped = activeTyped.slice(0, -1);
    }
  }

  function update(dt, width, height, state) {
    if (nodes.length === 0 && timeSec === 0) {
      seedInitialWave(width, height, state);
    }

    timeSec += dt;
    activeErrorFlash = Math.max(0, activeErrorFlash - dt * 4);
    escapeFlash = Math.max(0, escapeFlash - dt * 2.5);

    // Gentle speed ramp based on level
    const speed = 38 + (state.level - 1) * 7.5;
    const minSpacing = Math.max(145, Math.min(200, width * 0.185));

    // Move all snake segments left along the serpentine wave
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      node.x -= speed * dt;
      node.y = computeWaveY(node.x, width, height, timeSec);
      node.errorFlash = Math.max(0, node.errorFlash - dt * 3.8);

      if (node.x < ESCAPE_X) {
        const wasActive = node === getActiveNode();
        Core.spawnBurst(particles, ESCAPE_X, node.y, '#F43F5E', 14);
        Core.recordMissed(state);
        Core.flashStage('error');
        escapeFlash = 1;
        nodes.splice(i, 1);
        if (wasActive) {
          activeTyped = '';
          errorFlag = false;
        }
      }
    }

    // Continuously feed new segments to keep the snake flowing
    spawnTimer -= dt;
    const rightmost = nodes.reduce((maxX, n) => Math.max(maxX, n.x), 0);
    const maxNodes = Math.min(7, 4 + Math.floor(state.level / 2));

    if (nodes.length < 3 || (nodes.length < maxNodes && spawnTimer <= 0 && rightmost < width + 60)) {
      const spawnX = Math.max(width + 38, rightmost + minSpacing);
      spawnNodeAt(spawnX, height, width, state);
      spawnTimer = Math.max(1.2, 2.5 - state.level * 0.14);
    }

    // Update strike pulses
    for (let i = strikePulses.length - 1; i >= 0; i--) {
      strikePulses[i].life -= dt;
      if (strikePulses[i].life <= 0) strikePulses.splice(i, 1);
    }
  }

  function renderBackground(ctx, width, height) {
    // Deep cyber background
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      20,
      width * 0.5,
      height * 0.5,
      width * 0.72
    );
    bgGrad.addColorStop(0, '#0E1427');
    bgGrad.addColorStop(1, '#060912');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle serpentine channel guide lines
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.06)';
    ctx.lineWidth = 1;
    for (let gy = 48; gy < height; gy += 56) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }

    // Faint scrolling wave reference path
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.14)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 12]);
    ctx.beginPath();
    for (let x = ESCAPE_X; x <= width; x += 18) {
      const y = computeWaveY(x, width, height, timeSec);
      if (x === ESCAPE_X) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Pulsing Escape Boundary Gate on the left
    const gateColor = escapeFlash > 0.05 ? 'rgba(244, 63, 94, 0.92)' : 'rgba(244, 63, 94, 0.42)';
    const gateGrad = ctx.createLinearGradient(0, 0, ESCAPE_X + 26, 0);
    gateGrad.addColorStop(0, escapeFlash > 0.05 ? 'rgba(244, 63, 94, 0.25)' : 'rgba(244, 63, 94, 0.09)');
    gateGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = gateGrad;
    ctx.fillRect(0, 0, ESCAPE_X + 26, height);

    ctx.save();
    ctx.strokeStyle = gateColor;
    ctx.lineWidth = escapeFlash > 0.05 ? 3 : 1.8;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(ESCAPE_X, 18);
    ctx.lineTo(ESCAPE_X, height - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(28, height * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.font = '11px "Orbitron", sans-serif';
    ctx.fillStyle = escapeFlash > 0.05 ? '#FDA4AF' : 'rgba(244, 63, 94, 0.72)';
    ctx.textAlign = 'center';
    ctx.fillText('ESCAPE ZONE', 0, 0);
    ctx.restore();
  }

  /**
   * Draws articulated glowing snake spine, scales, and tail behind the word orbs
   * so the word stream unmistakably reads as a futuristic cyber-serpent.
   */
  function renderSnakeBody(ctx, sortedNodes, width, height) {
    if (!sortedNodes.length) return;

    const head = sortedNodes[0];
    const tail = sortedNodes[sortedNodes.length - 1];
    const tailEndX = Math.min(width + 50, tail.x + 120);

    // Build smooth sampled points along the wave from head to tail tip
    const pts = [];
    for (let x = head.x; x <= tailEndX; x += 12) {
      pts.push({ x, y: computeWaveY(x, width, height, timeSec) });
    }
    if (pts.length < 2) return;

    ctx.save();
    // Outer neon body glow sheath
    const bodyGrad = ctx.createLinearGradient(head.x, head.y, tailEndX, pts[pts.length - 1].y);
    bodyGrad.addColorStop(0, 'rgba(34, 211, 238, 0.58)');
    bodyGrad.addColorStop(0.55, 'rgba(139, 92, 246, 0.42)');
    bodyGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');

    ctx.strokeStyle = bodyGrad;
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Inner bright articulated cyber spine
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Articulated diamond scale vertebrae along the spine
    for (let i = 1; i < pts.length; i += 2) {
      const p = pts[i];
      const prev = pts[i - 1];
      const angle = Math.atan2(p.y - prev.y, p.x - prev.x);
      const t = i / pts.length;
      const scaleSize = Math.max(2.5, (1 - t * 0.72) * 8.5);
      const alpha = Math.max(0.08, (1 - t) * 0.75);

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      ctx.fillStyle = i % 4 === 0 ? `rgba(34, 211, 238, ${alpha})` : `rgba(139, 92, 246, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(scaleSize, 0);
      ctx.lineTo(0, scaleSize * 0.58);
      ctx.lineTo(-scaleSize, 0);
      ctx.lineTo(0, -scaleSize * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Draws cyber-snake head details (sloped viper hood, glowing cyan eyes, flicking forked tongue)
   * on the active leading word orb.
   */
  function renderSnakeHeadDetails(ctx, node, width, height) {
    const nextY = computeWaveY(node.x + 14, width, height, timeSec);
    const angle = Math.atan2(node.y - nextY, -14);
    const tongueFlick = Math.sin(timeSec * 10) > 0.15;

    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(angle);

    // Subtle viper hood crest framing the head orb
    ctx.fillStyle = 'rgba(17, 24, 39, 0.85)';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(31, 0);
    ctx.quadraticCurveTo(10, -29, -22, -24);
    ctx.quadraticCurveTo(-31, 0, -22, 24);
    ctx.quadraticCurveTo(10, 29, 31, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Animated forked neon cyan tongue shooting forward from snout
    const tongueLen = tongueFlick ? 22 : 13;
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(30 + tongueLen, 0);
    ctx.moveTo(30 + tongueLen, 0);
    ctx.lineTo(30 + tongueLen + 6, -5);
    ctx.moveTo(30 + tongueLen, 0);
    ctx.lineTo(30 + tongueLen + 6, 5);
    ctx.stroke();

    // Glowing serpent eyes
    ctx.fillStyle = '#22D3EE';
    ctx.shadowColor = '#22D3EE';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(15, -9, 3.6, 2.2, 0.28, 0, Math.PI * 2);
    ctx.ellipse(15, 9, 3.6, 2.2, -0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  function render(ctx, width, height, dt) {
    renderBackground(ctx, width, height);

    const sorted = [...nodes].sort((a, b) => a.x - b.x);
    renderSnakeBody(ctx, sorted, width, height);

    const active = sorted[0] || null;

    // Draw cyber-snake head hood underneath lead orb
    if (active) {
      renderSnakeHeadDetails(ctx, active, width, height);
    }

    // Draw all glowing energy orb word nodes (back to front so head pops clearly)
    for (let i = sorted.length - 1; i >= 0; i--) {
      const node = sorted[i];
      const isActive = node === active;
      const radius = isActive ? 23 : 20;

      Core.drawEnergyOrb(
        ctx,
        node.x,
        node.y,
        radius,
        node.palette,
        node.seed,
        isActive,
        timeSec,
        node.errorFlash
      );

      // Dashed targeting stem + readable word pill beneath each orb
      const labelY = Math.min(height - 20, node.y + radius + 24);
      Core.drawWordLabel(
        ctx,
        node.x,
        labelY,
        node.word,
        isActive ? activeTyped.length : 0,
        isActive,
        isActive ? Math.max(node.errorFlash, errorFlag ? 1 : 0) : 0,
        node.palette.text,
        node.y + radius
      );
    }

    // Draw keystroke hit pulses
    for (const pulse of strikePulses) {
      const a = Math.max(0, pulse.life / pulse.maxLife);
      ctx.save();
      ctx.strokeStyle = pulse.color;
      ctx.globalAlpha = a * 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, 24 + (1 - a) * 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    Core.updateAndDrawParticles(ctx, particles, dt);
  }

  return {
    name: 'Snake Mode',
    reset,
    update,
    render,
    handleChar,
    handleBackspace,
    getTargetInfo
  };
})();
