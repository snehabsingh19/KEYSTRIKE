
/* ==========================================================
   KEYSTRIKE — Shared Game Core
   Common word banks, scoring, countdown timer, HiDPI canvas
   helpers, neon orb/particle renderers, and results modal
   ========================================================== */

'use strict';

window.KeystrikeCore = (() => {

  /* ========================================================
     THEME WORD BANK MANAGEMENT
     ======================================================== */

  let activeWordBanks = {
    easy: [],
    medium: [],
    hard: []
  };

  let usedWords = new Set();

  /**
   * Loads the selected theme's word bank.
   * Expected format:
   * {
   *   easy: [],
   *   medium: [],
   *   hard: []
   * }
   */
  function setWordBanks(wordData) {
    if (
      !wordData ||
      !Array.isArray(wordData.easy) ||
      !Array.isArray(wordData.medium) ||
      !Array.isArray(wordData.hard)
    ) {
      throw new Error('Invalid word bank format.');
    }

    activeWordBanks = {
      easy: wordData.easy.filter(w => typeof w === 'string' && w.trim()),
      medium: wordData.medium.filter(w => typeof w === 'string' && w.trim()),
      hard: wordData.hard.filter(w => typeof w === 'string' && w.trim())
    };

    usedWords.clear();
  }

  /**
   * Resets the word cycle after all available words
   * have been used.
   */
  function resetWordCycle() {
    usedWords.clear();
  }

  /**
   * Selects a random word according to the current level.
   * Avoids words already used or currently on screen.
   */
  function pickWord(level, activeWords = []) {

    const activeSet = new Set(
      activeWords.map(w => w.toLowerCase())
    );

    const getPool = () => {

      if (level <= 2) {
        return Math.random() < 0.72
          ? activeWordBanks.easy
          : activeWordBanks.medium;
      }

      if (level <= 4) {
        const r = Math.random();

        return r < 0.3
          ? activeWordBanks.easy
          : r < 0.8
            ? activeWordBanks.medium
            : activeWordBanks.hard;
      }

      return Math.random() < 0.45
        ? activeWordBanks.medium
        : activeWordBanks.hard;
    };

    // Collect available words from all difficulty levels.
    const allWords = [
      ...activeWordBanks.easy,
      ...activeWordBanks.medium,
      ...activeWordBanks.hard
    ];

    if (allWords.length === 0) {
      console.error('No words available in selected theme.');
      return null;
    }

    // Remove duplicates from the complete word bank.
    const uniqueWords = [
      ...new Map(
        allWords.map(w => [w.toLowerCase(), w])
      ).values()
    ];

    // Reset cycle only when every word has been used.
    let availableWords = uniqueWords.filter(
      w =>
        !usedWords.has(w.toLowerCase()) &&
        !activeSet.has(w.toLowerCase())
    );

    if (availableWords.length === 0) {
      resetWordCycle();

      availableWords = uniqueWords.filter(
        w => !activeSet.has(w.toLowerCase())
      );
    }

    if (availableWords.length === 0) {
      return null;
    }

    // Select difficulty-weighted word.
    let pool = getPool();

    let candidates = availableWords.filter(
      w => pool.includes(w)
    );

    // Fallback if selected difficulty has no available words.
    if (candidates.length === 0) {
      candidates = availableWords;
    }

    const word = candidates[
      Math.floor(Math.random() * candidates.length)
    ];

    usedWords.add(word.toLowerCase());

    return word;
  }

  /* ========================================================
     ORB PALETTES
     ======================================================== */

  const ORB_PALETTES = [
    {
      stroke: '#22D3EE',
      inner: '#67E8F9',
      fill: '#081726',
      text: '#22D3EE',
      glow: 'rgba(34, 211, 238, 0.55)'
    },
    {
      stroke: '#8B5CF6',
      inner: '#C4B5FD',
      fill: '#120E26',
      text: '#C4B5FD',
      glow: 'rgba(139, 92, 246, 0.55)'
    },
    {
      stroke: '#F43F5E',
      inner: '#FDA4AF',
      fill: '#220C16',
      text: '#FDA4AF',
      glow: 'rgba(244, 63, 94, 0.50)'
    }
  ];

  function pickOrbPalette(index) {
    return ORB_PALETTES[index % ORB_PALETTES.length];
  }

  /* ========================================================
     SESSION STATE
     ======================================================== */

  function createSessionState(durationSeconds) {
    return {
      duration: durationSeconds,
      remaining: durationSeconds,
      elapsed: 0,
      score: 0,
      combo: 0,
      bestCombo: 0,
      wordsCleared: 0,
      correctChars: 0,
      wrongChars: 0,
      missed: 0,
      level: 1,
      paused: false,
      ended: false
    };
  }

  /* ========================================================
     TIME AND PERFORMANCE CALCULATIONS
     ======================================================== */

  function formatTime(totalSeconds) {
    const clamped = Math.max(0, Math.ceil(totalSeconds));

    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;

    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function computeWPM(state) {
    const minutes = Math.max(state.elapsed / 60, 1 / 60);

    if (state.correctChars === 0) return 0;

    return Math.round((state.correctChars / 5) / minutes);
  }

  function computeAccuracy(state) {
    const total = state.correctChars + state.wrongChars;

    if (total === 0) return 100;

    return Math.round(
      (state.correctChars / total) * 1000
    ) / 10;
  }

  function computeGrade(wpm, accuracy, missed) {
    const effective = wpm * (accuracy / 100) - missed * 2.5;

    if (effective >= 80 && accuracy >= 96) return 'S+';
    if (effective >= 62 && accuracy >= 93) return 'S';
    if (effective >= 44 && accuracy >= 88) return 'A';
    if (effective >= 26) return 'B';

    return 'C';
  }

  /* ========================================================
     LEVEL AND SCORING
     ======================================================== */

  function updateLevel(state) {
    state.level = Math.min(
      10,
      1 + Math.floor(state.wordsCleared / 5)
    );

    return state.level;
  }

  function recordCorrectChar(state) {
    state.correctChars += 1;
    state.score += 10;
  }

  function recordWrongChar(state) {
    state.wrongChars += 1;
  }

  function recordWordComplete(state, wordLength) {
    state.wordsCleared += 1;
    state.combo += 1;

    if (state.combo > state.bestCombo) {
      state.bestCombo = state.combo;
    }

    const multiplier =
      1 + Math.min(state.combo, 20) * 0.1;

    state.score += Math.round(
      (wordLength * 25 + 50) * multiplier
    );

    updateLevel(state);
  }

  function recordMissed(state) {
    state.missed += 1;
    state.combo = 0;
  }

  /* ========================================================
     HUD UPDATE
     ======================================================== */

  function updateHUD(state) {
    const wpmEl = document.getElementById('hud-wpm');
    const accEl = document.getElementById('hud-accuracy');
    const timerEl = document.getElementById('hud-timer');
    const scoreEl = document.getElementById('hud-score');
    const comboEl = document.getElementById('hud-combo');
    const missedEl = document.getElementById('hud-missed');
    const levelEl = document.getElementById('hud-level');
    const progressEl = document.getElementById('arena-progress-fill');

    if (wpmEl) wpmEl.textContent = String(computeWPM(state));

    if (accEl) {
      accEl.textContent =
        `${computeAccuracy(state).toFixed(1).replace(/\.0$/, '')}%`;
    }

    if (timerEl) {
      timerEl.textContent = formatTime(state.remaining);
    }

    if (scoreEl) {
      scoreEl.textContent = state.score.toLocaleString();
    }

    if (comboEl) {
      comboEl.textContent = `x${state.combo}`;
    }

    if (missedEl) {
      missedEl.textContent = String(state.missed);
    }

    if (levelEl) {
      levelEl.textContent =
        `LVL ${String(state.level).padStart(2, '0')}`;
    }

    if (progressEl) {
      const pct = Math.min(
        100,
        Math.max(0, (state.elapsed / state.duration) * 100)
      );

      progressEl.style.width = `${pct.toFixed(1)}%`;
    }
  }

  /* ========================================================
     DOCK WORD RENDERER
     ======================================================== */

  function renderDockWord(targetWord, typedCount, hasError) {
    const wordEl = document.getElementById('dock-target-word');

    if (!wordEl) return;

    if (!targetWord) {
      wordEl.textContent = 'acquiring...';
      wordEl.style.color = '#A5A9BE';
      return;
    }

    wordEl.style.color = '';

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < targetWord.length; i++) {
      const span = document.createElement('span');

      span.textContent = targetWord[i];

      if (i < typedCount) {
        span.className = 'char-correct';
      } else if (i === typedCount && hasError) {
        span.className = 'char-error';
      } else {
        span.className = 'char-pending';
      }

      fragment.appendChild(span);
    }

    wordEl.replaceChildren(fragment);
  }

  /* ========================================================
     STAGE FLASH EFFECT
     ======================================================== */

  let flashTimer = null;

  function flashStage(type) {
    const stage = document.getElementById('arena-stage');

    if (!stage) return;

    stage.classList.remove('flash-error', 'flash-hit');

    const cls =
      type === 'error' ? 'flash-error' : 'flash-hit';

    stage.classList.add(cls);

    if (flashTimer) {
      window.clearTimeout(flashTimer);
    }

    flashTimer = window.setTimeout(() => {
      stage.classList.remove('flash-error', 'flash-hit');
    }, 190);
  }

  /* ========================================================
     RESULTS MODAL
     ======================================================== */

  function showResultsModal(modeName, state) {
    const modal = document.getElementById('results-modal');

    if (!modal) return;

    const wpm = computeWPM(state);
    const acc = computeAccuracy(state);
    const grade = computeGrade(wpm, acc, state.missed);

    document.getElementById('results-mode-label').textContent =
      `// ${modeName.toUpperCase()} COMPLETE`;

    document.getElementById('results-grade').textContent = grade;
    document.getElementById('res-wpm').textContent = String(wpm);

    document.getElementById('res-accuracy').textContent =
      `${acc.toFixed(1).replace(/\.0$/, '')}%`;

    document.getElementById('res-score').textContent =
      state.score.toLocaleString();

    document.getElementById('res-combo').textContent =
      `x${state.bestCombo}`;

    document.getElementById('res-words').textContent =
      String(state.wordsCleared);

    document.getElementById('res-missed').textContent =
      String(state.missed);

    document.getElementById('res-correct-chars').textContent =
      String(state.correctChars);

    document.getElementById('res-wrong-chars').textContent =
      String(state.wrongChars);

    modal.hidden = false;
  }

  function hideResultsModal() {
    const modal = document.getElementById('results-modal');

    if (modal) {
      modal.hidden = true;
    }
  }

  /* ========================================================
     HiDPI CANVAS
     ======================================================== */

  function syncCanvasSize(canvas) {
    const rect = canvas.getBoundingClientRect();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(260, Math.floor(rect.height));

    if (
      canvas.width !== Math.floor(width * dpr) ||
      canvas.height !== Math.floor(height * dpr)
    ) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    return { ctx, width, height };
  }

  /* ========================================================
     ENERGY ORB RENDERER
     ======================================================== */

  function drawEnergyOrb(
    ctx, x, y, radius, palette,
    seed, isActive, timeSec, errorFlash = 0
  ) {
    const strokeColor =
      errorFlash > 0.05 ? '#F43F5E'
      : isActive ? '#22D3EE'
      : palette.stroke;

    const glowColor =
      errorFlash > 0.05 ? 'rgba(244, 63, 94, 0.7)'
      : isActive ? 'rgba(34, 211, 238, 0.72)'
      : palette.glow;

    ctx.save();
    ctx.translate(x, y);

    const grad = ctx.createRadialGradient(
      0, 0, radius * 0.25,
      0, 0, radius * 1.65
    );

    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, 'rgba(8, 11, 20, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.65, 0, Math.PI * 2);
    ctx.fill();

    if (isActive) {
      ctx.save();
      ctx.rotate(timeSec * 1.15);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const coreGrad = ctx.createRadialGradient(
      -radius * 0.28, -radius * 0.28,
      2, 0, 0, radius
    );

    coreGrad.addColorStop(
      0,
      errorFlash > 0.05
        ? 'rgba(244, 63, 94, 0.45)'
        : 'rgba(245, 243, 255, 0.14)'
    );

    coreGrad.addColorStop(0.55, palette.fill);
    coreGrad.addColorStop(1, '#060912');

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius - 1.5, 0, Math.PI * 2);
    ctx.clip();

    const nodeCount = 6;
    const pts = [];

    for (let i = 0; i < nodeCount; i++) {
      const ang =
        seed * 2.1 +
        timeSec * (0.45 + (i % 2) * 0.2) +
        (i * Math.PI * 2) / nodeCount;

      const dist =
        radius * (
          0.38 +
          ((i * 17 + Math.floor(seed * 10)) % 5) * 0.1
        );

      pts.push({
        px: Math.cos(ang) * dist,
        py: Math.sin(ang) * dist
      });
    }

    ctx.strokeStyle = strokeColor;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 0.9;
    ctx.beginPath();

    for (let i = 0; i < nodeCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % nodeCount];
      const c = pts[(i + 2) % nodeCount];

      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(c.px, c.py);
    }

    ctx.stroke();

    ctx.globalAlpha = 0.9;

    ctx.fillStyle =
      errorFlash > 0.05 ? '#FDA4AF' : palette.inner;

    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.px, p.py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = strokeColor;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = isActive ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /* ========================================================
     WORD LABEL RENDERER
     ======================================================== */

  function drawWordLabel(
    ctx, x, labelY, word, typedCount,
    isActive, errorFlash, baseColor, orbBottomY
  ) {
    ctx.save();

    const stemColor =
      errorFlash > 0.05 ? '#F43F5E'
      : isActive ? '#22D3EE'
      : baseColor;

    ctx.strokeStyle = stemColor;
    ctx.globalAlpha = isActive ? 0.9 : 0.48;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);

    ctx.beginPath();
    ctx.moveTo(x, orbBottomY + 2);
    ctx.lineTo(x, labelY - 12);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    ctx.font = '15px "Share Tech Mono", monospace';

    const textWidth = ctx.measureText(word).width;
    const padX = 9;
    const pillW = textWidth + padX * 2;
    const pillH = 24;

    ctx.fillStyle =
      isActive
        ? 'rgba(8, 11, 20, 0.92)'
        : 'rgba(8, 11, 20, 0.76)';

    ctx.strokeStyle =
      errorFlash > 0.05 ? '#F43F5E'
      : isActive ? 'rgba(34, 211, 238, 0.65)'
      : 'rgba(165, 169, 190, 0.16)';

    ctx.lineWidth = isActive ? 1.3 : 1;

    roundRectPath(
      ctx,
      x - pillW / 2,
      labelY - 12,
      pillW,
      pillH,
      6
    );

    ctx.fill();
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    let cursorX = x - textWidth / 2;

    for (let i = 0; i < word.length; i++) {
      const ch = word[i];

      if (isActive && i < typedCount) {
        ctx.fillStyle = '#22D3EE';
      } else if (
        isActive &&
        i === typedCount &&
        errorFlash > 0.05
      ) {
        ctx.fillStyle = '#F43F5E';
      } else if (isActive) {
        ctx.fillStyle = '#F5F3FF';
      } else {
        ctx.fillStyle = baseColor;
      }

      ctx.fillText(ch, cursorX, labelY + 0.5);

      cursorX += ctx.measureText(ch).width;
    }

    ctx.restore();
  }

  /* ========================================================
     ROUNDED RECTANGLE HELPER
     ======================================================== */

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();

    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);

    ctx.quadraticCurveTo(x + w, y, x + w, y + r);

    ctx.lineTo(x + w, y + h - r);

    ctx.quadraticCurveTo(
      x + w, y + h,
      x + w - r, y + h
    );

    ctx.lineTo(x + r, y + h);

    ctx.quadraticCurveTo(
      x, y + h,
      x, y + h - r
    );

    ctx.lineTo(x, y + r);

    ctx.quadraticCurveTo(
      x, y,
      x + r, y
    );

    ctx.closePath();
  }

  /* ========================================================
     PARTICLE BURST
     ======================================================== */

  function spawnBurst(particles, x, y, color, count = 20) {
    for (let i = 0; i < count; i++) {
      const angle =
        (Math.PI * 2 * i) / count +
        (Math.random() - 0.5) * 0.45;

      const speed = 70 + Math.random() * 195;

      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 2 + Math.random() * 3.5,
        color,
        shard: i % 2 === 0
      });
    }

    particles.push({
      x,
      y,
      ring: true,
      radius: 10,
      maxRadius: 68,
      life: 0.38,
      maxLife: 0.38,
      color
    });
  }

  function updateAndDrawParticles(ctx, particles, dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];

      p.life -= dt;

      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }

      const alpha = Math.max(0, p.life / p.maxLife);

      ctx.save();
      ctx.globalAlpha = alpha;

      if (p.ring) {
        const progress = 1 - alpha;

        const r =
          p.radius +
          (p.maxRadius - p.radius) * progress;

        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.4 * alpha;

        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();

      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        p.vx *= 0.96;
        p.vy *= 0.96;

        ctx.fillStyle = p.color;

        if (p.shard) {
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));

          ctx.fillRect(
            -p.size * 1.4,
            -1.2,
            p.size * 2.8,
            2.4
          );

        } else {
          ctx.beginPath();
          ctx.arc(
            p.x,
            p.y,
            p.size * alpha,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  /* ========================================================
     PUBLIC API
     ======================================================== */

  return {
    setWordBanks,
    resetWordCycle,
    createSessionState,
    pickWord,
    pickOrbPalette,
    formatTime,
    computeWPM,
    computeAccuracy,
    computeGrade,
    updateLevel,
    recordCorrectChar,
    recordWrongChar,
    recordWordComplete,
    recordMissed,
    updateHUD,
    renderDockWord,
    flashStage,
    showResultsModal,
    hideResultsModal,
    syncCanvasSize,
    drawEnergyOrb,
    drawWordLabel,
    spawnBurst,
    updateAndDrawParticles
  };

})();
