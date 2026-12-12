/**
 * LandSafe AI — Dynamic Atmospheric Background Theme Engine
 * Renders smooth auto-cycling weather & time-of-day animated scenes:
 *   - Monsoon Rain (multi-layer angled rain, mist, horizon splashes)
 *   - Golden Sunrise (rising sun, volumetric rays, drifting clouds, gliding birds, golden dust)
 *   - Thunderstorm (heavy wind-driven rain, storm clouds, branching lightning flashes)
 *   - Crimson Sunset (setting sun glow, twilight clouds, floating evening fireflies)
 *   - Starry Night (twinkling stars, glowing moon, shooting stars, alpine aurora)
 *   - Classic Navy (clean dark telemetry backdrop)
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'landsafe_ambient_prefs_v1';

  const THEMES = {
    rain: {
      id: 'rain',
      name: 'Monsoon Rain',
      shortName: 'Rain',
      icon: '🌧️',
      desc: 'Steady Himalayan rainfall & valley mist',
      sky: 'linear-gradient(180deg, #060d1f 0%, #0d1d38 38%, #15304d 72%, #1d4060 100%)',
      glow: 'radial-gradient(ellipse at 50% 85%, rgba(56, 189, 248, 0.16), transparent 65%)',
      accent: '#38bdf8'
    },
    sunrise: {
      id: 'sunrise',
      name: 'Golden Sunrise',
      shortName: 'Sunrise',
      icon: '🌅',
      desc: 'Warm dawn sky, sunbeams & morning mist',
      sky: 'linear-gradient(180deg, #17143b 0%, #4c2368 28%, #a8326b 55%, #e67e22 80%, #fcd34d 100%)',
      glow: 'radial-gradient(circle at 50% 78%, rgba(251, 191, 36, 0.42), rgba(249, 115, 22, 0.18) 45%, transparent 72%)',
      accent: '#fbbf24'
    },
    storm: {
      id: 'storm',
      name: 'Thunderstorm',
      shortName: 'Storm',
      icon: '⛈️',
      desc: 'Heavy monsoon gusts & lightning flashes',
      sky: 'linear-gradient(180deg, #030712 0%, #0a1428 40%, #13223d 75%, #1c3152 100%)',
      glow: 'radial-gradient(ellipse at 50% 35%, rgba(125, 211, 252, 0.12), transparent 65%)',
      accent: '#60a5fa'
    },
    sunset: {
      id: 'sunset',
      name: 'Crimson Sunset',
      shortName: 'Sunset',
      icon: '🌇',
      desc: 'Twilight horizon, warm clouds & fireflies',
      sky: 'linear-gradient(180deg, #0d0c24 0%, #341956 30%, #831843 58%, #c2410c 82%, #fb923c 100%)',
      glow: 'radial-gradient(circle at 32% 80%, rgba(251, 146, 60, 0.36), rgba(236, 72, 153, 0.18) 45%, transparent 72%)',
      accent: '#fb923c'
    },
    night: {
      id: 'night',
      name: 'Starry Night',
      shortName: 'Night',
      icon: '🌌',
      desc: 'Twinkling stars, moonlight & alpine aurora',
      sky: 'linear-gradient(180deg, #020617 0%, #071129 42%, #0d1f45 78%, #132c57 100%)',
      glow: 'radial-gradient(ellipse at 75% 22%, rgba(167, 243, 208, 0.14), transparent 55%)',
      accent: '#34d399'
    },
    classic: {
      id: 'classic',
      name: 'Classic Navy',
      shortName: 'Classic',
      icon: '🏔️',
      desc: 'Standard dark telemetry background',
      sky: 'linear-gradient(180deg, #080f23 0%, #0b1329 55%, #101d3b 100%)',
      glow: 'radial-gradient(circle at 20% 20%, rgba(6, 182, 212, 0.09), transparent 50%)',
      accent: '#06b6d4'
    }
  };

  // Order used when Auto-Cycle is active
  const CYCLE_ORDER = ['rain', 'sunrise', 'storm', 'sunset', 'night'];

  const state = {
    theme: 'rain',
    autoCycle: true,
    cycleIntervalMs: 18000,
    intensity: 'vivid', // 'subtle' | 'vivid'
    activeSkySlot: 'A',
    cycleTimer: null,
    rafId: null,
    width: 0,
    height: 0,
    dpr: 1,
    time: 0,
    lastFrameTs: 0,
    sceneProgress: 0, // 0..1 elapsed inside current theme for sunrise elevation etc.
    // Particle pools
    raindrops: [],
    splashes: [],
    clouds: [],
    stars: [],
    shootingStars: [],
    motes: [],
    birds: [],
    lightning: {
      flashAlpha: 0,
      bolt: null,
      nextBoltIn: 2.5
    }
  };

  let canvas = null;
  let ctx = null;

  // -------------------------------------------------------------
  // Persistence & Initialization
  // -------------------------------------------------------------
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.theme && THEMES[parsed.theme]) state.theme = parsed.theme;
      if (typeof parsed.autoCycle === 'boolean') state.autoCycle = parsed.autoCycle;
      if (typeof parsed.cycleIntervalMs === 'number' && parsed.cycleIntervalMs >= 8000) {
        state.cycleIntervalMs = parsed.cycleIntervalMs;
      }
      if (parsed.intensity === 'subtle' || parsed.intensity === 'vivid') {
        state.intensity = parsed.intensity;
      }
    } catch (_) {
      // Ignore storage errors
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        theme: state.theme,
        autoCycle: state.autoCycle,
        cycleIntervalMs: state.cycleIntervalMs,
        intensity: state.intensity
      }));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function initAmbientThemes() {
    canvas = document.getElementById('ambientCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');

    loadPrefs();
    resizeCanvas();
    buildParticlePools();

    applyTheme(state.theme, { immediate: true, skipSave: true });
    bindUIEvents();
    restartCycleTimer();

    window.addEventListener('resize', () => {
      resizeCanvas();
      buildParticlePools();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (state.rafId) {
          cancelAnimationFrame(state.rafId);
          state.rafId = null;
        }
      } else {
        state.lastFrameTs = performance.now();
        if (!state.rafId) startLoop();
      }
    });

    state.lastFrameTs = performance.now();
    startLoop();
  }

  function resizeCanvas() {
    if (!canvas) return;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;
    if (ctx) {
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    }
  }

  // -------------------------------------------------------------
  // Particle Pool Builders
  // -------------------------------------------------------------
  function buildParticlePools() {
    const w = Math.max(state.width, 320);
    const h = Math.max(state.height, 320);
    const factor = state.intensity === 'subtle' ? 0.55 : 1.0;

    // Raindrops (3 depth layers)
    const rainCount = Math.round(Math.min(240, Math.max(110, (w / 7.5))) * factor);
    state.raindrops = [];
    for (let i = 0; i < rainCount; i++) {
      const layer = Math.random(); // 0=far, 1=near
      state.raindrops.push({
        x: Math.random() * (w + 200) - 100,
        y: Math.random() * h,
        len: 12 + layer * 24,
        speed: 480 + layer * 540,
        alpha: 0.14 + layer * 0.36,
        width: 0.7 + layer * 1.1,
        layer
      });
    }

    state.splashes = [];

    // Clouds / valley mist
    const cloudCount = Math.round(8 * factor) + 4;
    state.clouds = [];
    for (let i = 0; i < cloudCount; i++) {
      state.clouds.push({
        x: Math.random() * w,
        y: h * (0.1 + Math.random() * 0.45),
        rx: 120 + Math.random() * 200,
        ry: 28 + Math.random() * 44,
        speed: (8 + Math.random() * 14) * (Math.random() > 0.2 ? 1 : -0.6),
        alpha: 0.04 + Math.random() * 0.08
      });
    }

    // Stars
    const starCount = Math.round(Math.min(180, (w * h) / 9500));
    state.stars = [];
    for (let i = 0; i < starCount; i++) {
      const colors = ['#ffffff', '#bae6fd', '#fef08a', '#ddd6fe'];
      state.stars.push({
        x: Math.random() * w,
        y: Math.random() * (h * 0.72),
        r: 0.6 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 1.1 + Math.random() * 2.4,
        color: colors[i % colors.length]
      });
    }

    // Floating motes / fireflies / telemetry sparkles
    const moteCount = Math.round(42 * factor);
    state.motes = [];
    for (let i = 0; i < moteCount; i++) {
      state.motes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 22,
        vy: -10 - Math.random() * 22,
        r: 1.2 + Math.random() * 2.6,
        phase: Math.random() * Math.PI * 2
      });
    }

    // Birds for sunrise
    state.birds = [];
    for (let i = 0; i < 5; i++) {
      state.birds.push({
        x: -60 - i * 48 - Math.random() * 40,
        y: h * (0.22 + Math.random() * 0.2),
        speed: 32 + Math.random() * 16,
        wingPhase: Math.random() * Math.PI * 2,
        scale: 0.65 + Math.random() * 0.45
      });
    }
  }

  // -------------------------------------------------------------
  // Theme Switching & Smooth Sky Crossfade
  // -------------------------------------------------------------
  function applyTheme(themeId, options = {}) {
    const theme = THEMES[themeId] || THEMES.rain;
    state.theme = theme.id;
    state.sceneProgress = 0;

    document.documentElement.setAttribute('data-ambient-theme', theme.id);

    const skyA = document.getElementById('ambientSkyA');
    const skyB = document.getElementById('ambientSkyB');
    const glowLayer = document.getElementById('ambientGlowLayer');

    if (skyA && skyB) {
      if (options.immediate) {
        skyA.style.background = theme.sky;
        skyA.style.opacity = '1';
        skyB.style.opacity = '0';
        state.activeSkySlot = 'A';
      } else {
        const nextSlot = state.activeSkySlot === 'A' ? 'B' : 'A';
        const incoming = nextSlot === 'A' ? skyA : skyB;
        const outgoing = nextSlot === 'A' ? skyB : skyA;

        incoming.style.background = theme.sky;
        incoming.style.opacity = '1';
        outgoing.style.opacity = '0';
        state.activeSkySlot = nextSlot;
      }
    }

    if (glowLayer) {
      glowLayer.style.background = theme.glow;
    }

    if (theme.id === 'storm') {
      state.lightning.nextBoltIn = 1.1;
    }

    updateSwitcherUI();
    if (!options.skipSave) savePrefs();
  }

  function nextTheme() {
    const idx = CYCLE_ORDER.indexOf(state.theme);
    const nextIdx = idx === -1 ? 0 : (idx + 1) % CYCLE_ORDER.length;
    applyTheme(CYCLE_ORDER[nextIdx]);
    restartCycleTimer();
  }

  function setAutoCycle(enabled) {
    state.autoCycle = Boolean(enabled);
    updateSwitcherUI();
    restartCycleTimer();
    savePrefs();
  }

  function setCycleInterval(ms) {
    state.cycleIntervalMs = ms;
    updateSwitcherUI();
    restartCycleTimer();
    savePrefs();
  }

  function setIntensity(level) {
    state.intensity = level === 'subtle' ? 'subtle' : 'vivid';
    document.documentElement.setAttribute('data-ambient-intensity', state.intensity);
    buildParticlePools();
    updateSwitcherUI();
    savePrefs();
  }

  function restartCycleTimer() {
    if (state.cycleTimer) {
      clearInterval(state.cycleTimer);
      state.cycleTimer = null;
    }
    if (state.autoCycle) {
      state.cycleTimer = setInterval(() => {
        if (!document.hidden) {
          const idx = CYCLE_ORDER.indexOf(state.theme);
          const nextIdx = idx === -1 ? 0 : (idx + 1) % CYCLE_ORDER.length;
          applyTheme(CYCLE_ORDER[nextIdx], { skipSave: true });
        }
      }, state.cycleIntervalMs);
    }
  }

  // -------------------------------------------------------------
  // Navbar Switcher UI Wiring
  // -------------------------------------------------------------
  function bindUIEvents() {
    const pillBtn = document.getElementById('themePillBtn');
    const popover = document.getElementById('themePopover');
    const autoToggle = document.getElementById('themeAutoToggle');
    const nextBtn = document.getElementById('themeNextBtn');

    if (pillBtn && popover) {
      pillBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = popover.classList.toggle('open');
        popover.setAttribute('aria-hidden', String(!isOpen));
      });

      document.addEventListener('click', (e) => {
        if (!popover.contains(e.target) && !pillBtn.contains(e.target)) {
          popover.classList.remove('open');
          popover.setAttribute('aria-hidden', 'true');
        }
      });
    }

    document.querySelectorAll('.theme-option-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = btn.getAttribute('data-theme-id');
        if (chosen && THEMES[chosen]) {
          applyTheme(chosen);
          restartCycleTimer();
        }
      });
    });

    if (autoToggle) {
      autoToggle.addEventListener('change', (e) => {
        setAutoCycle(e.target.checked);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        nextTheme();
      });
    }

    document.querySelectorAll('.theme-speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ms = parseInt(btn.getAttribute('data-interval-ms'), 10);
        if (!Number.isNaN(ms)) setCycleInterval(ms);
      });
    });

    document.querySelectorAll('.theme-intensity-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = btn.getAttribute('data-intensity');
        if (lvl) setIntensity(lvl);
      });
    });
  }

  function updateSwitcherUI() {
    const theme = THEMES[state.theme] || THEMES.rain;
    const iconEl = document.getElementById('themePillIcon');
    const labelEl = document.getElementById('themePillLabel');
    const badgeEl = document.getElementById('themeAutoBadge');
    const autoToggle = document.getElementById('themeAutoToggle');

    if (iconEl) iconEl.textContent = theme.icon;
    if (labelEl) labelEl.textContent = theme.shortName;
    if (badgeEl) {
      badgeEl.textContent = state.autoCycle ? 'AUTO' : 'FIXED';
      badgeEl.classList.toggle('paused', !state.autoCycle);
    }
    if (autoToggle) autoToggle.checked = state.autoCycle;

    document.querySelectorAll('.theme-option-card').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme-id') === theme.id);
    });

    document.querySelectorAll('.theme-speed-btn').forEach((btn) => {
      const ms = parseInt(btn.getAttribute('data-interval-ms'), 10);
      btn.classList.toggle('active', ms === state.cycleIntervalMs);
    });

    document.querySelectorAll('.theme-intensity-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-intensity') === state.intensity);
    });
  }

  // -------------------------------------------------------------
  // Canvas Animation Loop
  // -------------------------------------------------------------
  function startLoop() {
    function frame(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - state.lastFrameTs) / 1000));
      state.lastFrameTs = ts;
      state.time += dt;
      state.sceneProgress = Math.min(1, state.sceneProgress + dt / 18);

      renderFrame(dt);
      state.rafId = requestAnimationFrame(frame);
    }
    state.rafId = requestAnimationFrame(frame);
  }

  function renderFrame(dt) {
    if (!ctx) return;
    const w = state.width;
    const h = state.height;
    ctx.clearRect(0, 0, w, h);

    const intensityScale = state.intensity === 'subtle' ? 0.55 : 1.0;

    switch (state.theme) {
      case 'rain':
        drawClouds(dt, 'rgba(148, 185, 225, 0.08)', intensityScale);
        drawRain(dt, false, intensityScale);
        drawHorizonMist('rgba(148, 197, 255, 0.10)');
        break;

      case 'storm':
        drawLightning(dt, w, h, intensityScale);
        drawClouds(dt, 'rgba(100, 140, 190, 0.11)', intensityScale);
        drawRain(dt, true, intensityScale);
        drawHorizonMist('rgba(125, 175, 235, 0.12)');
        break;

      case 'sunrise':
        drawSunrise(dt, w, h, intensityScale);
        drawClouds(dt, 'rgba(254, 215, 170, 0.14)', intensityScale);
        drawMotes(dt, 'rgba(253, 224, 71, 0.72)', intensityScale);
        drawBirds(dt, w, h);
        break;

      case 'sunset':
        drawSunset(dt, w, h, intensityScale);
        drawClouds(dt, 'rgba(251, 146, 60, 0.12)', intensityScale);
        drawFireflies(dt, w, h, intensityScale);
        break;

      case 'night':
        drawStarsAndMoon(dt, w, h, intensityScale);
        drawAurora(w, h, intensityScale);
        drawClouds(dt, 'rgba(148, 163, 184, 0.05)', intensityScale);
        break;

      case 'classic':
      default:
        drawMotes(dt, 'rgba(56, 189, 248, 0.38)', 0.55);
        break;
    }
  }

  // -------------------------------------------------------------
  // Individual Theme Renderers
  // -------------------------------------------------------------
  function drawRain(dt, isStorm, scale) {
    const w = state.width;
    const h = state.height;
    const windSlope = isStorm ? -0.28 : -0.14;
    const speedMul = isStorm ? 1.38 : 1.0;

    ctx.save();
    ctx.lineCap = 'round';

    for (let i = 0; i < state.raindrops.length; i++) {
      const d = state.raindrops[i];
      const vy = d.speed * speedMul;
      const vx = vy * windSlope;

      d.x += vx * dt;
      d.y += vy * dt;

      if (d.y > h - 10) {
        if (Math.random() < (isStorm ? 0.38 : 0.22) * scale && state.splashes.length < 48) {
          state.splashes.push({
            x: d.x,
            y: h - 12 - Math.random() * 28,
            rx: 2,
            maxRx: 10 + Math.random() * 14,
            alpha: 0.35 + d.layer * 0.25
          });
        }
        d.y = -30 - Math.random() * 60;
        d.x = Math.random() * (w + 260) - 60;
      }

      if (d.x < -120) d.x = w + 100;

      const dx = d.len * windSlope;
      const dy = d.len;
      ctx.strokeStyle = isStorm
        ? `rgba(186, 230, 253, ${(d.alpha * 1.15 * scale).toFixed(3)})`
        : `rgba(165, 220, 255, ${(d.alpha * scale).toFixed(3)})`;
      ctx.lineWidth = d.width;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + dx, d.y + dy);
      ctx.stroke();
    }

    // Rain splashes near bottom horizon
    for (let i = state.splashes.length - 1; i >= 0; i--) {
      const s = state.splashes[i];
      s.rx += dt * 42;
      s.alpha -= dt * 0.95;
      if (s.alpha <= 0 || s.rx >= s.maxRx) {
        state.splashes.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(186, 230, 253, ${(s.alpha * scale).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.rx, s.rx * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLightning(dt, w, h, scale) {
    const l = state.lightning;
    l.nextBoltIn -= dt;

    if (l.nextBoltIn <= 0) {
      l.flashAlpha = (0.45 + Math.random() * 0.35) * scale;
      l.bolt = buildLightningBolt(w * (0.15 + Math.random() * 0.7), 0, h * 0.62);
      l.nextBoltIn = 3.2 + Math.random() * 5.5;
    }

    if (l.flashAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(191, 219, 254, ${(l.flashAlpha * 0.32).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);

      if (l.bolt && l.flashAlpha > 0.12) {
        ctx.strokeStyle = `rgba(224, 242, 254, ${Math.min(0.95, l.flashAlpha * 1.8).toFixed(3)})`;
        ctx.shadowColor = '#7dd3fc';
        ctx.shadowBlur = 18;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        l.bolt.forEach((seg) => {
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
        });
        ctx.stroke();
      }
      ctx.restore();
      l.flashAlpha = Math.max(0, l.flashAlpha - dt * 1.9);
    }
  }

  function buildLightningBolt(startX, startY, endY) {
    const segments = [];
    let x = startX;
    let y = startY;
    const steps = 11;
    const stepY = (endY - startY) / steps;

    for (let i = 0; i < steps; i++) {
      const nx = x + (Math.random() - 0.5) * 70;
      const ny = y + stepY;
      segments.push({ x1: x, y1: y, x2: nx, y2: ny });

      // Occasional branch
      if (Math.random() < 0.38 && i > 1 && i < steps - 2) {
        const bx = nx + (Math.random() - 0.5) * 90;
        const by = ny + stepY * (1.2 + Math.random());
        segments.push({ x1: nx, y1: ny, x2: bx, y2: by });
      }
      x = nx;
      y = ny;
    }
    return segments;
  }

  function drawSunrise(dt, w, h, scale) {
    // Sun gently rises from y=0.76h up toward y=0.52h
    const riseProgress = Math.min(1, 0.25 + state.sceneProgress * 0.75);
    const sunX = w * 0.52;
    const sunY = h * (0.78 - riseProgress * 0.22);
    const sunRadius = Math.min(w, h) * 0.085;

    ctx.save();

    // Soft rotating volumetric sunbeams
    const rayCount = 12;
    const baseAngle = state.time * 0.06;
    for (let i = 0; i < rayCount; i++) {
      const angle = baseAngle + (i / rayCount) * Math.PI * 2;
      const rayLen = Math.max(w, h) * 0.75;
      const spread = 0.09;
      const grad = ctx.createRadialGradient(sunX, sunY, sunRadius * 0.5, sunX, sunY, rayLen);
      grad.addColorStop(0, `rgba(253, 224, 71, ${(0.14 * scale).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(251, 146, 60, ${(0.05 * scale).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.arc(sunX, sunY, rayLen, angle - spread, angle + spread);
      ctx.closePath();
      ctx.fill();
    }

    // Outer solar halo
    const haloGrad = ctx.createRadialGradient(sunX, sunY, sunRadius * 0.4, sunX, sunY, sunRadius * 3.8);
    haloGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.85 * scale).toFixed(3)})`);
    haloGrad.addColorStop(0.3, `rgba(251, 191, 36, ${(0.45 * scale).toFixed(3)})`);
    haloGrad.addColorStop(0.7, `rgba(249, 115, 22, ${(0.14 * scale).toFixed(3)})`);
    haloGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');

    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius * 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Core sun disc
    const discGrad = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, sunRadius);
    discGrad.addColorStop(0, '#fffbeb');
    discGrad.addColorStop(0.7, '#fde047');
    discGrad.addColorStop(1, 'rgba(251, 146, 60, 0.85)');
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSunset(dt, w, h, scale) {
    const sunX = w * 0.32;
    const sunY = h * (0.64 + Math.sin(state.time * 0.12) * 0.025);
    const sunRadius = Math.min(w, h) * 0.095;

    ctx.save();
    const halo = ctx.createRadialGradient(sunX, sunY, sunRadius * 0.3, sunX, sunY, sunRadius * 4.2);
    halo.addColorStop(0, `rgba(254, 215, 170, ${(0.82 * scale).toFixed(3)})`);
    halo.addColorStop(0.28, `rgba(251, 113, 133, ${(0.42 * scale).toFixed(3)})`);
    halo.addColorStop(0.65, `rgba(192, 38, 211, ${(0.15 * scale).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(192, 38, 211, 0)');

    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius * 4.2, 0, Math.PI * 2);
    ctx.fill();

    const disc = ctx.createLinearGradient(sunX, sunY - sunRadius, sunX, sunY + sunRadius);
    disc.addColorStop(0, '#fed7aa');
    disc.addColorStop(0.55, '#fb923c');
    disc.addColorStop(1, '#e11d48');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStarsAndMoon(dt, w, h, scale) {
    ctx.save();

    // Twinkling stars
    for (let i = 0; i < state.stars.length; i++) {
      const s = state.stars[i];
      const twinkle = 0.45 + 0.55 * Math.sin(state.time * s.twinkleSpeed + s.phase);
      ctx.globalAlpha = twinkle * 0.9 * scale;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Crescent/Full Moon with soft glow
    const moonX = w * 0.78;
    const moonY = h * 0.2;
    const moonR = Math.min(w, h) * 0.042;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 4.5);
    moonGlow.addColorStop(0, `rgba(224, 242, 254, ${(0.55 * scale).toFixed(3)})`);
    moonGlow.addColorStop(0.35, `rgba(125, 211, 252, ${(0.16 * scale).toFixed(3)})`);
    moonGlow.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    // Shooting star occasionally
    if (Math.random() < 0.009 * scale && state.shootingStars.length < 2) {
      state.shootingStars.push({
        x: w * (0.2 + Math.random() * 0.65),
        y: h * (0.06 + Math.random() * 0.25),
        vx: -380 - Math.random() * 220,
        vy: 160 + Math.random() * 110,
        life: 1.0
      });
    }

    for (let i = state.shootingStars.length - 1; i >= 0; i--) {
      const st = state.shootingStars[i];
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.life -= dt * 1.4;
      if (st.life <= 0) {
        state.shootingStars.splice(i, 1);
        continue;
      }
      const grad = ctx.createLinearGradient(st.x, st.y, st.x - st.vx * 0.16, st.y - st.vy * 0.16);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(st.life * scale).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x - st.vx * 0.16, st.y - st.vy * 0.16);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawAurora(w, h, scale) {
    ctx.save();
    const yBase = h * 0.26;
    const grad = ctx.createLinearGradient(0, yBase - 80, w, yBase + 90);
    grad.addColorStop(0, 'rgba(16, 185, 129, 0)');
    grad.addColorStop(0.35, `rgba(16, 185, 129, ${(0.09 * scale).toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(56, 189, 248, ${(0.08 * scale).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(139, 92, 246, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= w; x += 40) {
      const wave = Math.sin(x * 0.005 + state.time * 0.45) * 32 + Math.cos(x * 0.009 - state.time * 0.3) * 18;
      ctx.lineTo(x, yBase + wave);
    }
    ctx.lineTo(w, yBase + 130);
    ctx.lineTo(0, yBase + 130);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawClouds(dt, fillStyle, scale) {
    const w = state.width;
    ctx.save();
    for (let i = 0; i < state.clouds.length; i++) {
      const c = state.clouds[i];
      c.x += c.speed * dt;
      if (c.x - c.rx > w + 60) c.x = -c.rx - 60;
      if (c.x + c.rx < -60) c.x = w + c.rx + 60;

      const grad = ctx.createRadialGradient(c.x, c.y, c.rx * 0.1, c.x, c.y, c.rx);
      grad.addColorStop(0, fillStyle);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = scale;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHorizonMist(color) {
    const w = state.width;
    const h = state.height;
    ctx.save();
    const mistGrad = ctx.createLinearGradient(0, h * 0.68, 0, h);
    mistGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    mistGrad.addColorStop(1, color);
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    ctx.restore();
  }

  function drawMotes(dt, color, scale) {
    const w = state.width;
    const h = state.height;
    ctx.save();
    for (let i = 0; i < state.motes.length; i++) {
      const m = state.motes[i];
      m.x += (m.vx + Math.sin(state.time + m.phase) * 10) * dt;
      m.y += m.vy * dt;

      if (m.y < -15) {
        m.y = h + 15;
        m.x = Math.random() * w;
      }
      if (m.x < -15) m.x = w + 15;
      if (m.x > w + 15) m.x = -15;

      const pulse = 0.4 + 0.6 * Math.sin(state.time * 2 + m.phase);
      ctx.globalAlpha = pulse * 0.65 * scale;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFireflies(dt, w, h, scale) {
    ctx.save();
    for (let i = 0; i < state.motes.length; i++) {
      const m = state.motes[i];
      m.x += (Math.cos(state.time * 0.7 + m.phase) * 24) * dt;
      m.y += (Math.sin(state.time * 0.9 + m.phase) * 14 - 4) * dt;

      if (m.y < h * 0.45) m.y = h - 10;
      if (m.y > h + 10) m.y = h * 0.55;
      if (m.x < -10) m.x = w + 10;
      if (m.x > w + 10) m.x = -10;

      const glow = 0.25 + 0.75 * Math.max(0, Math.sin(state.time * 2.5 + m.phase));
      ctx.globalAlpha = glow * 0.85 * scale;
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBirds(dt, w, h) {
    ctx.save();
    ctx.strokeStyle = 'rgba(30, 27, 75, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';

    for (let i = 0; i < state.birds.length; i++) {
      const b = state.birds[i];
      b.x += b.speed * dt;
      b.wingPhase += dt * 7.5;
      if (b.x > w + 80) {
        b.x = -60 - Math.random() * 100;
        b.y = h * (0.18 + Math.random() * 0.24);
      }

      const flap = Math.sin(b.wingPhase) * 5 * b.scale;
      const span = 10 * b.scale;

      ctx.beginPath();
      ctx.moveTo(b.x - span, b.y + flap);
      ctx.quadraticCurveTo(b.x - span * 0.45, b.y - Math.abs(flap) * 0.5 - 2, b.x, b.y);
      ctx.quadraticCurveTo(b.x + span * 0.45, b.y - Math.abs(flap) * 0.5 - 2, b.x + span, b.y + flap);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Expose lightweight API for external triggers / console debugging
  window.LandSafeAmbientTheme = {
    applyTheme,
    nextTheme,
    setAutoCycle,
    setCycleInterval,
    setIntensity,
    getState: () => ({
      theme: state.theme,
      autoCycle: state.autoCycle,
      cycleIntervalMs: state.cycleIntervalMs,
      intensity: state.intensity
    })
  };

  document.addEventListener('DOMContentLoaded', initAmbientThemes);
})();
