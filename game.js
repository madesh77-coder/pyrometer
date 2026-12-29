(() => {
  "use strict";

  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    GAME_OVER: "GAME_OVER",
  });

  const SILO_COUNT = 4;
  const AMBIENT_TEMP = 24;
  const WARNING_TEMP = 65;
  const CRITICAL_TEMP = 95;
  const MAX_TEMP = 115;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const container = document.getElementById("canvas-container");

  // HUD & Overlay Elements
  const hudScore = document.getElementById("hud-score");
  const hudWave = document.getElementById("hud-wave");
  const hudIntegrity = document.getElementById("hud-integrity");
  const hudCoolant = document.getElementById("hud-coolant");
  const btnStart = document.getElementById("btn-start");
  const btnPause = document.getElementById("btn-pause");
  const btnResume = document.getElementById("btn-resume");
  const btnRestart = document.getElementById("btn-restart");
  const btnRetry = document.getElementById("btn-retry");
  const overlayMenu = document.getElementById("overlay-menu");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameover = document.getElementById("overlay-gameover");
  const gameoverSummary = document.getElementById("gameover-summary");

  // Game State
  const state = {
    mode: GAME_STATES.MENU,
    width: 800,
    height: 500,
    dpr: 1,
    lastTime: 0,
    score: 0,
    wave: 1,
    waveTimer: 0,
    integrity: 100,
    coolant: 100,
    pointerX: -1,
    pointerY: -1,
    hoveredSilo: -1,
    silos: [],
    particles: [],
  };

  function createSilos() {
    state.silos = Array.from({ length: SILO_COUNT }, (_, idx) => ({
      id: idx + 1,
      temp: AMBIENT_TEMP + Math.random() * 10,
      heatRate: 2.2 + Math.random() * 1.4,
      grainLevel: 0.72 + Math.random() * 0.2,
      ventTimer: 0,
      alertFlash: 0,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
    }));
    layoutSilos();
  }

  function layoutSilos() {
    const w = state.width;
    const h = state.height;
    const paddingX = Math.max(24, w * 0.06);
    const gap = Math.max(14, w * 0.03);
    const usableW = w - paddingX * 2 - gap * (SILO_COUNT - 1);
    const siloW = Math.min(150, Math.max(64, usableW / SILO_COUNT));
    const totalW = siloW * SILO_COUNT + gap * (SILO_COUNT - 1);
    const startX = (w - totalW) / 2;
    const siloH = Math.min(310, h * 0.56);
    const siloY = h - siloH - Math.max(36, h * 0.1);

    state.silos.forEach((silo, i) => {
      silo.w = siloW;
      silo.h = siloH;
      silo.x = startX + i * (siloW + gap);
      silo.y = siloY;
    });
  }

  function resizeCanvas() {
    const rect = container.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(300, Math.floor(rect.width));
    state.height = Math.max(240, Math.floor(rect.height));

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    layoutSilos();
  }

  function setMode(nextMode) {
    state.mode = nextMode;
    overlayMenu.classList.toggle("active", nextMode === GAME_STATES.MENU);
    overlayPause.classList.toggle("active", nextMode === GAME_STATES.PAUSED);
    overlayGameover.classList.toggle("active", nextMode === GAME_STATES.GAME_OVER);

    btnPause.disabled =
      nextMode !== GAME_STATES.PLAYING && nextMode !== GAME_STATES.PAUSED;
    btnPause.textContent = nextMode === GAME_STATES.PAUSED ? "RESUME" : "PAUSE";
  }

  function startNewShift() {
    state.score = 0;
    state.wave = 1;
    state.waveTimer = 0;
    state.integrity = 100;
    state.coolant = 100;
    state.particles = [];
    createSilos();
    setMode(GAME_STATES.PLAYING);
    updateHUD();
  }

  function togglePause() {
    if (state.mode === GAME_STATES.PLAYING) {
      setMode(GAME_STATES.PAUSED);
    } else if (state.mode === GAME_STATES.PAUSED) {
      setMode(GAME_STATES.PLAYING);
    }
  }

  function ventSilo(index) {
    if (state.mode !== GAME_STATES.PLAYING) return;
    const silo = state.silos[index];
    if (!silo || state.coolant < 14) return;

    state.coolant = Math.max(0, state.coolant - 14);
    const cooled = Math.min(silo.temp - AMBIENT_TEMP, 26);
    silo.temp = Math.max(AMBIENT_TEMP, silo.temp - 26);
    silo.ventTimer = 0.45;
    state.score += Math.round(15 + cooled * 1.5);

    // Spawn cooling steam particles
    for (let i = 0; i < 12; i++) {
      state.particles.push({
        x: silo.x + silo.w * (0.2 + Math.random() * 0.6),
        y: silo.y - 6,
        vx: (Math.random() - 0.5) * 45,
        vy: -35 - Math.random() * 55,
        life: 0.5 + Math.random() * 0.35,
        maxLife: 0.85,
        color: "#38bdf8",
      });
    }
  }

  function updateHUD() {
    hudScore.textContent = String(Math.floor(state.score)).padStart(4, "0");
    hudWave.textContent = String(state.wave).padStart(2, "0");
    hudIntegrity.textContent = `${Math.max(0, Math.round(state.integrity))}%`;
    hudCoolant.textContent = `${Math.round(state.coolant)}%`;

    hudIntegrity.style.color =
      state.integrity > 50 ? "#22c55e" : state.integrity > 25 ? "#eab308" : "#ef4444";
    hudCoolant.style.color = state.coolant > 20 ? "#38bdf8" : "#ef4444";
  }

  function update(dt) {
    if (state.mode !== GAME_STATES.PLAYING) return;

    // Wave progression
    state.waveTimer += dt;
    if (state.waveTimer >= 20) {
      state.waveTimer = 0;
      state.wave += 1;
      state.score += 100;
    }

    // Coolant recharge
    state.coolant = Math.min(100, state.coolant + 11 * dt);

    // Update silos
    const waveMultiplier = 1 + (state.wave - 1) * 0.18;
    for (const silo of state.silos) {
      silo.temp = Math.min(MAX_TEMP, silo.temp + silo.heatRate * waveMultiplier * dt);

      if (silo.ventTimer > 0) {
        silo.ventTimer = Math.max(0, silo.ventTimer - dt);
      }

      if (silo.temp >= CRITICAL_TEMP) {
        silo.alertFlash += dt * 8;
        state.integrity -= 6.5 * dt;
      } else {
        silo.alertFlash = 0;
      }

      // Occasional spontaneous hot-spot spike
      if (Math.random() < 0.12 * dt * waveMultiplier) {
        silo.temp = Math.min(MAX_TEMP, silo.temp + 6);
      }
    }

    // Passive survival score
    state.score += 5 * dt;

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }

    // Check game over
    if (state.integrity <= 0) {
      state.integrity = 0;
      gameoverSummary.textContent = `Shift ${state.wave} • Final Score: ${Math.floor(state.score)}`;
      setMode(GAME_STATES.GAME_OVER);
    }

    updateHUD();
  }

  function getTempColor(temp) {
    if (temp >= CRITICAL_TEMP) return "#ef4444";
    if (temp >= WARNING_TEMP) return "#f97316";
    return "#22c55e";
  }

  function drawBackground() {
    const { width: w, height: h } = state;

    // Industrial steel backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#12161b");
    grad.addColorStop(1, "#1b2128");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle structural grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Overhead grain elevator catwalk / conveyor beam
    const beamY = Math.max(24, h * 0.12);
    ctx.fillStyle = "#262d35";
    ctx.fillRect(0, beamY, w, 16);
    ctx.strokeStyle = "#3b4552";
    ctx.strokeRect(0, beamY, w, 16);

    // Concrete foundation floor
    const floorY = h - Math.max(28, h * 0.08);
    ctx.fillStyle = "#222830";
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.fillStyle = "#eab308";
    ctx.fillRect(0, floorY, w, 3);
  }

  function drawSilo(silo, index) {
    const { x, y, w, h, temp, grainLevel, ventTimer, alertFlash } = silo;
    const isHovered = state.hoveredSilo === index;
    const tempColor = getTempColor(temp);

    // Silo body (galvanized steel)
    const bodyGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    bodyGrad.addColorStop(0, "#2b323b");
    bodyGrad.addColorStop(0.5, "#3d4652");
    bodyGrad.addColorStop(1, "#242a32");

    ctx.fillStyle = bodyGrad;
    ctx.fillRect(x, y, w, h);

    // Conical roof
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + w / 2, y - 28);
    ctx.lineTo(x + w + 6, y);
    ctx.closePath();
    ctx.fillStyle = "#323a44";
    ctx.fill();
    ctx.strokeStyle = "#4b5563";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Grain level cutaway window
    const winX = x + w * 0.18;
    const winW = w * 0.64;
    const winY = y + 18;
    const winH = h - 36;
    ctx.fillStyle = "#101418";
    ctx.fillRect(winX, winY, winW, winH);

    // Grain fill + thermal glow
    const fillH = winH * grainLevel;
    const fillY = winY + (winH - fillH);
    const heatRatio = Math.max(0, Math.min(1, (temp - AMBIENT_TEMP) / (MAX_TEMP - AMBIENT_TEMP)));
    ctx.fillStyle = `rgb(${Math.round(180 + 75 * heatRatio)}, ${Math.round(145 - 85 * heatRatio)}, ${Math.round(60 - 40 * heatRatio)})`;
    ctx.fillRect(winX + 2, fillY, winW - 4, fillH);

    // Corrugated steel ribs
    ctx.strokeStyle = "rgba(0, 0, 0, 0.25)";
    ctx.lineWidth = 1;
    for (let ry = y + 24; ry < y + h; ry += 22) {
      ctx.beginPath();
      ctx.moveTo(x, ry);
      ctx.lineTo(x + w, ry);
      ctx.stroke();
    }

    // Hover / Alert border
    ctx.lineWidth = isHovered ? 3 : 2;
    if (temp >= CRITICAL_TEMP && Math.sin(alertFlash) > 0) {
      ctx.strokeStyle = "#ef4444";
    } else {
      ctx.strokeStyle = isHovered ? "#eab308" : "#4b5563";
    }
    ctx.strokeRect(x, y, w, h);

    // Venting indicator
    if (ventTimer > 0) {
      ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
      ctx.fillRect(x, y, w, h);
    }

    // Pyrometer Digital Readout
    ctx.fillStyle = "#0b0e12";
    ctx.fillRect(x + 6, y + h - 30, w - 12, 22);
    ctx.strokeStyle = tempColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 6, y + h - 30, w - 12, 22);

    ctx.fillStyle = tempColor;
    ctx.font = "bold 13px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${Math.round(temp)}°C`, x + w / 2, y + h - 19);

    // Silo ID badge
    ctx.fillStyle = "#e6edf3";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.fillText(`SILO 0${silo.id}`, x + w / 2, y - 8);
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    drawBackground();
    state.silos.forEach((silo, i) => drawSilo(silo, i));
    drawParticles();
  }

  function gameLoop(timestamp) {
    if (!state.lastTime) state.lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - state.lastTime) / 1000);
    state.lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  // Input Handling
  function getCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  function findSiloAt(x, y) {
    return state.silos.findIndex(
      (s) => x >= s.x && x <= s.x + s.w && y >= s.y - 28 && y <= s.y + s.h
    );
  }

  canvas.addEventListener("mousemove", (e) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    state.pointerX = pos.x;
    state.pointerY = pos.y;
    state.hoveredSilo = findSiloAt(pos.x, pos.y);
  });

  canvas.addEventListener("mouseleave", () => {
    state.hoveredSilo = -1;
  });

  canvas.addEventListener("pointerdown", (e) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    const idx = findSiloAt(pos.x, pos.y);
    if (idx !== -1) {
      ventSilo(idx);
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key >= "1" && e.key <= String(SILO_COUNT)) {
      ventSilo(Number(e.key) - 1);
    } else if (e.key.toLowerCase() === "p") {
      togglePause();
    } else if (e.key.toLowerCase() === "r") {
      startNewShift();
    }
  });

  // Button Bindings
  btnStart.addEventListener("click", startNewShift);
  btnRestart.addEventListener("click", startNewShift);
  btnRetry.addEventListener("click", startNewShift);
  btnPause.addEventListener("click", togglePause);
  btnResume.addEventListener("click", togglePause);

  // Responsive Resize
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(resizeCanvas).observe(container);
  } else {
    window.addEventListener("resize", resizeCanvas);
  }

  // Initialize
  createSilos();
  resizeCanvas();
  setMode(GAME_STATES.MENU);
  requestAnimationFrame(gameLoop);
})();
