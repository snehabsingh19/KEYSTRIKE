
/* ==========================================================
   KEYSTRIKE — Main App & Dual-Mode Arcade Controller
   Theme selection + Local JSON Word Banks
   ========================================================== */

'use strict';

/* ---------- 1. Shared Navigation Helpers ---------- */

function scrollToSection(sectionId) {
  const target = document.getElementById(sectionId);
  if (!target) return;

  target.scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

function initLandingButtons() {
  const startGameBtn = document.getElementById('start-game-btn');
  const howToPlayBtn = document.getElementById('how-to-play-btn');

  startGameBtn?.addEventListener('click', () => {
    scrollToSection('play');
  });

  howToPlayBtn?.addEventListener('click', () => {
    scrollToSection('how-to-play');
  });
}

function initMobileNav() {
  const navToggle = document.getElementById('nav-toggle');
  const navLinks = document.getElementById('nav-links');

  if (!navToggle || !navLinks) return;

  const closeMenu = () => {
    navLinks.classList.remove('open');
    navToggle.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  };

  navToggle.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('open');

    navToggle.classList.toggle('open', isOpen);
    navToggle.setAttribute('aria-expanded', String(isOpen));
  });

  navLinks.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', closeMenu);
  });

  document.addEventListener('click', (event) => {
    const clickedInside =
      navLinks.contains(event.target) ||
      navToggle.contains(event.target);

    if (!clickedInside && navLinks.classList.contains('open')) {
      closeMenu();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navLinks.classList.contains('open')) {
      closeMenu();
    }
  });
}

function initScrollEffects() {
  const navbar = document.getElementById('navbar');
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));

  const sections = navLinks
    .map((link) => {
      const id = link.dataset.section;

      return id
        ? { id, el: document.getElementById(id), link }
        : null;
    })
    .filter((item) => item && item.el);

  const updateOnScroll = () => {
    if (navbar) {
      navbar.classList.toggle('scrolled', window.scrollY > 12);
    }

    const scrollPosition = window.scrollY + 140;
    let activeSection = sections[0];

    for (const section of sections) {
      if (section.el.offsetTop <= scrollPosition) {
        activeSection = section;
      }
    }

    navLinks.forEach((link) => {
      link.classList.remove('active');
    });

    if (activeSection) {
      activeSection.link.classList.add('active');
    }
  };

  window.addEventListener('scroll', updateOnScroll, {
    passive: true
  });

  updateOnScroll();
}


/* ---------- 2. Dual-Mode Arcade Controller ---------- */

const GameController = (() => {

  const Core = window.KeystrikeCore;

  let selectedDuration = 60;

  let activeMode = null;
  let pendingMode = null;

  let selectedTheme = null;

  let sessionState = null;
  let rafId = null;
  let lastFrameTime = 0;

  let canvasSize = {
    width: 1080,
    height: 430
  };

  let isProcessingInput = false;
  let isLoadingTheme = false;

  const dom = {};


  /* ---------- DOM Elements ---------- */

  function cacheElements() {
    dom.modeSelectView =
      document.getElementById('mode-select-view');

    dom.themeSelectView =
      document.getElementById('theme-select-view');

    dom.activeArenaView =
      document.getElementById('active-arena-view');

    dom.modeBadge =
      document.getElementById('arena-mode-badge');

    dom.stateText =
      document.getElementById('arena-state-text');

    dom.pauseOverlay =
      document.getElementById('pause-overlay');

    dom.pauseBtn =
      document.getElementById('btn-pause-game');

    dom.canvas =
      document.getElementById('game-canvas');

    dom.stage =
      document.getElementById('arena-stage');

    dom.typingInput =
      document.getElementById('typing-input');

    dom.durationNote =
      document.getElementById('selected-duration-note');

    dom.selectedModeName =
      document.getElementById('selected-mode-name');

    dom.startThemedGameBtn =
      document.getElementById('start-themed-game-btn');

    dom.backToModesBtn =
      document.getElementById('back-to-modes-btn');
  }


  /* ---------- Animation Loop ---------- */

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }

    lastFrameTime = 0;
  }


  /* ---------- Typing Dock ---------- */

  function syncDock() {
    if (!activeMode || !sessionState) return;

    const info = activeMode.getTargetInfo();

    Core.renderDockWord(
      info.word,
      info.typedCount,
      info.hasError
    );

    if (dom.typingInput) {
      dom.typingInput.classList.toggle(
        'input-error',
        info.hasError
      );

      const expectedDisplay =
        info.word.slice(0, info.typedCount);

      if (dom.typingInput.value !== expectedDisplay) {
        isProcessingInput = true;

        dom.typingInput.value = expectedDisplay;

        isProcessingInput = false;
      }
    }
  }


  /* ---------- Main Game Frame ---------- */

  function frame(now) {
    if (!activeMode || !sessionState || sessionState.ended) {
      stopLoop();
      return;
    }

    if (lastFrameTime === 0) {
      lastFrameTime = now;
    }

    const dt = Math.min(
      0.05,
      Math.max(0.001, (now - lastFrameTime) / 1000)
    );

    lastFrameTime = now;

    const {
      ctx,
      width,
      height
    } = Core.syncCanvasSize(dom.canvas);

    canvasSize = {
      width,
      height
    };

    if (!sessionState.paused) {
      sessionState.elapsed += dt;

      sessionState.remaining = Math.max(
        0,
        sessionState.duration - sessionState.elapsed
      );

      activeMode.update(
        dt,
        width,
        height,
        sessionState
      );

      Core.updateHUD(sessionState);
      syncDock();

      if (sessionState.remaining <= 0) {
        finishGame();

        activeMode.render(
          ctx,
          width,
          height,
          dt
        );

        return;
      }
    }

    activeMode.render(
      ctx,
      width,
      height,
      sessionState.paused ? 0 : dt
    );

    rafId = window.requestAnimationFrame(frame);
  }


  /* ---------- Theme Selection ---------- */

  function showThemeSelection(modeInstance) {

    if (!modeInstance) return;

    pendingMode = modeInstance;

    dom.modeSelectView.hidden = true;
    dom.activeArenaView.hidden = true;

    dom.themeSelectView.hidden = false;

    if (dom.selectedModeName) {
      dom.selectedModeName.textContent =
        modeInstance.name.toUpperCase();
    }

    // Clear the previous theme selection.
    selectedTheme = null;

    document.querySelectorAll('.theme-btn').forEach((button) => {
      button.classList.remove('selected');
    });

    if (dom.startThemedGameBtn) {
      dom.startThemedGameBtn.disabled = false;
      dom.startThemedGameBtn.textContent = 'START GAME';
    }

    scrollToSection('theme-select-view');
  }


  function initThemeButtons() {

    const themeButtons =
      document.querySelectorAll('.theme-btn');

    themeButtons.forEach((button) => {

      button.addEventListener('click', () => {

        if (isLoadingTheme) return;

        // Remove previous selection.
        themeButtons.forEach((btn) => {
          btn.classList.remove('selected');
        });

        // Highlight selected theme.
        button.classList.add('selected');

        selectedTheme = button.dataset.theme;

      });

    });


    dom.startThemedGameBtn?.addEventListener(
      'click',
      startThemedGame
    );


    dom.backToModesBtn?.addEventListener('click', () => {

      if (isLoadingTheme) return;

      selectedTheme = null;
      pendingMode = null;

      dom.themeSelectView.hidden = true;
      dom.modeSelectView.hidden = false;

      scrollToSection('play');

    });

  }


  /* ---------- Load Local JSON Word Bank ---------- */

  async function startThemedGame() {

    if (isLoadingTheme) return;

    if (!pendingMode) {
      alert('Please select a game mode first.');
      return;
    }

    if (!selectedTheme) {
      alert('Please select a theme first.');
      return;
    }

    isLoadingTheme = true;

    if (dom.startThemedGameBtn) {
      dom.startThemedGameBtn.disabled = true;
      dom.startThemedGameBtn.textContent = 'LOADING...';
    }

    try {

      // Load the selected local JSON file.
      const response = await fetch(`./word/${selectedTheme}.json`);

      if (!response.ok) {
        throw new Error(
          `Could not load ${selectedTheme}.json`
        );
      }

      const wordData = await response.json();

      // Validate and install the selected word bank.
     Core.setWordBanks(wordData.words);

      // Start the selected game mode.
      startMode(pendingMode);

    } catch (error) {

      console.error('Theme loading error:', error);

      alert(
        `Unable to load the ${selectedTheme} word bank.\n\n` +
        `Check that ${selectedTheme}.json exists in your project folder ` +
        `and contains valid easy, medium and hard word arrays.`
      );

    } finally {

      isLoadingTheme = false;

      if (dom.startThemedGameBtn) {
        dom.startThemedGameBtn.disabled = false;
        dom.startThemedGameBtn.innerHTML =
          '<span>START GAME</span>' +
          '<span class="btn-arrow" aria-hidden="true">→</span>';
      }

    }

  }


  /* ---------- Start Game Mode ---------- */

  function startMode(modeInstance) {

    if (!modeInstance) return;

    // Stop previous loop/timer first.
    stopLoop();

    Core.hideResultsModal();

    activeMode = modeInstance;

    sessionState = Core.createSessionState(
      selectedDuration
    );

    activeMode.reset();

    // Toggle UI views.
    dom.modeSelectView.hidden = true;
    dom.themeSelectView.hidden = true;
    dom.activeArenaView.hidden = false;

    dom.pauseOverlay.hidden = true;

    dom.modeBadge.textContent =
      activeMode.name.toUpperCase();

    dom.modeBadge.className =
      `status-badge active ${
        activeMode === window.SnakeMode
          ? 'badge-cyan'
          : 'badge-purple'
      }`;

    dom.stateText.textContent = 'ACTIVE';
    dom.pauseBtn.textContent = 'PAUSE';

    if (dom.typingInput) {
      dom.typingInput.value = '';
      dom.typingInput.disabled = false;

      dom.typingInput.classList.remove('input-error');
    }

    // Scroll arena into view.
    scrollToSection('active-arena-view');

    const sized = Core.syncCanvasSize(dom.canvas);

    canvasSize = {
      width: sized.width,
      height: sized.height
    };

    Core.updateHUD(sessionState);
    syncDock();

    window.setTimeout(() => {

      if (
        dom.typingInput &&
        activeMode &&
        sessionState &&
        !sessionState.ended
      ) {
        dom.typingInput.focus({
          preventScroll: true
        });
      }

    }, 120);

    rafId = window.requestAnimationFrame(frame);

  }


  /* ---------- Pause / Resume ---------- */

  function togglePause() {

    if (!activeMode || !sessionState || sessionState.ended) {
      return;
    }

    sessionState.paused = !sessionState.paused;

    dom.pauseOverlay.hidden = !sessionState.paused;

    dom.pauseBtn.textContent =
      sessionState.paused ? 'RESUME' : 'PAUSE';

    dom.stateText.textContent =
      sessionState.paused ? 'PAUSED' : 'ACTIVE';

    if (!sessionState.paused) {

      lastFrameTime = 0;

      dom.typingInput?.focus({
        preventScroll: true
      });

    }

  }


  /* ---------- Restart ---------- */

  function restartMode() {

    if (!activeMode) return;

    // Existing selectedTheme and word bank remain unchanged.
    startMode(activeMode);

  }


  /* ---------- Return to Mode Selection ---------- */

  function returnToModeSelect() {

    stopLoop();

    Core.hideResultsModal();

    activeMode = null;
    pendingMode = null;
    sessionState = null;

    dom.pauseOverlay.hidden = true;
    dom.activeArenaView.hidden = true;
    dom.themeSelectView.hidden = true;

    dom.modeSelectView.hidden = false;

    if (dom.typingInput) {
      dom.typingInput.value = '';
      dom.typingInput.classList.remove('input-error');
    }

    selectedTheme = null;

    scrollToSection('play');

  }


  /* ---------- Finish Game ---------- */

  function finishGame() {

    if (!activeMode || !sessionState || sessionState.ended) {
      return;
    }

    sessionState.ended = true;
    sessionState.remaining = 0;

    dom.stateText.textContent = 'COMPLETE';

    if (dom.typingInput) {
      dom.typingInput.blur();
    }

    Core.updateHUD(sessionState);

    stopLoop();

    Core.showResultsModal(
      activeMode.name,
      sessionState
    );

  }


  /* ---------- Character Processing ---------- */

  function processTypedChar(ch) {

    if (
      !activeMode ||
      !sessionState ||
      sessionState.paused ||
      sessionState.ended
    ) {
      return;
    }

    activeMode.handleChar(
      ch,
      sessionState,
      canvasSize.width,
      canvasSize.height
    );

    Core.updateHUD(sessionState);
    syncDock();

  }


  /* ---------- Global Keyboard Input ---------- */

  function handleGlobalKeydown(event) {

    if (!activeMode || !sessionState) return;

    if (event.key === 'Escape' && !sessionState.ended) {

      event.preventDefault();

      togglePause();

      return;
    }

    if (sessionState.paused || sessionState.ended) {
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const inputFocused =
      document.activeElement === dom.typingInput;

    if (event.key === 'Backspace') {

      if (!inputFocused) {

        event.preventDefault();

        activeMode.handleBackspace();

        syncDock();

      }

      return;
    }

    if (event.key.length === 1 && /[a-zA-Z]/.test(event.key)) {

      if (!inputFocused) {

        event.preventDefault();

        dom.typingInput.focus({
          preventScroll: true
        });

        processTypedChar(event.key);

      }

    }

  }


  /* ---------- Input Field Keyboard Events ---------- */

  function handleInputKeydown(event) {

    if (
      !activeMode ||
      !sessionState ||
      sessionState.paused ||
      sessionState.ended
    ) {
      return;
    }

    if (event.key === 'Backspace') {

      event.preventDefault();

      activeMode.handleBackspace();

      syncDock();

      return;
    }

    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
    }

  }


  function handleInputEvent() {

    if (
      isProcessingInput ||
      !activeMode ||
      !sessionState ||
      sessionState.paused ||
      sessionState.ended
    ) {
      return;
    }

    const val = dom.typingInput.value;

    if (!val) return;

    const latestChar = val[val.length - 1];

    if (/[a-zA-Z]/.test(latestChar)) {

      processTypedChar(latestChar);

    } else {

      syncDock();

    }

  }


  /* ---------- Duration Selection ---------- */

  function initDurationPills() {

    const pills =
      document.querySelectorAll('.duration-pill');

    pills.forEach((pill) => {

      pill.addEventListener('click', () => {

        pills.forEach((p) => {
          p.classList.remove('active');
        });

        pill.classList.add('active');

        selectedDuration =
          Number(pill.dataset.seconds) || 60;

        if (dom.durationNote) {

          dom.durationNote.textContent =
            `${selectedDuration}s selected — timer starts in arena`;

        }

      });

    });

  }


  /* ---------- Initialization ---------- */

  function init() {

    cacheElements();

    if (
      !dom.modeSelectView ||
      !dom.themeSelectView ||
      !dom.activeArenaView ||
      !dom.canvas
    ) {
      console.error('KEYSTRIKE: Required game elements are missing.');
      return;
    }

    initDurationPills();
    initThemeButtons();

    // Mode buttons now open theme selection.
    document
      .getElementById('play-snake-btn')
      ?.addEventListener('click', () => {
        showThemeSelection(window.SnakeMode);
      });

    document
      .getElementById('play-space-btn')
      ?.addEventListener('click', () => {
        showThemeSelection(window.SpaceMode);
      });

    // Arena controls.
    dom.pauseBtn?.addEventListener('click', togglePause);

    document
      .getElementById('btn-restart-game')
      ?.addEventListener('click', restartMode);

    document
      .getElementById('btn-back-modes')
      ?.addEventListener('click', returnToModeSelect);

    document
      .getElementById('btn-resume-overlay')
      ?.addEventListener('click', togglePause);

    document
      .getElementById('btn-restart-overlay')
      ?.addEventListener('click', restartMode);

    document
      .getElementById('btn-modes-overlay')
      ?.addEventListener('click', returnToModeSelect);

    document
      .getElementById('results-restart-btn')
      ?.addEventListener('click', restartMode);

    document
      .getElementById('results-modes-btn')
      ?.addEventListener('click', returnToModeSelect);

    // Clicking the arena focuses the typing input.
    dom.stage?.addEventListener('click', () => {

      if (
        activeMode &&
        sessionState &&
        !sessionState.paused &&
        !sessionState.ended
      ) {
        dom.typingInput?.focus({
          preventScroll: true
        });
      }

    });

    // Typing events.
    dom.typingInput?.addEventListener(
      'keydown',
      handleInputKeydown
    );

    dom.typingInput?.addEventListener(
      'input',
      handleInputEvent
    );

    document.addEventListener(
      'keydown',
      handleGlobalKeydown
    );

    // Responsive canvas resizing.
    window.addEventListener('resize', () => {

      if (activeMode && sessionState && dom.canvas) {

        const sized = Core.syncCanvasSize(dom.canvas);

        canvasSize = {
          width: sized.width,
          height: sized.height
        };

      }

    });

  }


  return {
    init,
    startMode,
    returnToModeSelect
  };

})();


/* ---------- Initialize When DOM Is Ready ---------- */

document.addEventListener('DOMContentLoaded', () => {

  initLandingButtons();
  initMobileNav();
  initScrollEffects();

  GameController.init();

});
