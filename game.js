(() => {
  "use strict";

  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    WIN: "WIN",
    GAME_OVER: "GAME_OVER",
  });

  const SILO_COUNT = 4;
  const FILAMENT_COLORS = ["#ef4444", "#eab308", "#22c55e", "#38bdf8"];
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
  const hudTime = document.getElementById("hud-time");
  const hudKiln = document.getElementById("hud-kiln");
  const hudMatch = document.getElementById("hud-match");
  const hudThroughput = document.getElementById("hud-throughput");
  const hudHopper = document.getElementById("hud-hopper");
  const hudIntegrity = document.getElementById("hud-integrity");
  const hudCoolant = document.getElementById("hud-coolant");
  const targetPatternEl = document.getElementById("target-pattern");
  const btnStart = document.getElementById("btn-start");
  const btnPause = document.getElementById("btn-pause");
  const btnResume = document.getElementById("btn-resume");
  const btnMenu = document.getElementById("btn-menu");
  const btnRestart = document.getElementById("btn-restart");
  const btnRetry = document.getElementById("btn-retry");
  const btnKilnDown = document.getElementById("btn-kiln-down");
  const btnKilnUp = document.getElementById("btn-kiln-up");
  const btnKiln2Down = document.getElementById("btn-kiln2-down");
  const btnKiln2Up = document.getElementById("btn-kiln2-up");
  const kiln2TempReadout = document.getElementById("kiln2-temp-readout");
  const kiln2Needle = document.getElementById("kiln2-needle");
  const btnDiverter = document.getElementById("btn-diverter");
  const btnHopper = document.getElementById("btn-hopper");
  const btnSound = document.getElementById("btn-sound");
  const kilnTempReadout = document.getElementById("kiln-temp-readout");
  const kilnNeedle = document.getElementById("kiln-needle");
  const siloButtons = Array.from(document.querySelectorAll(".btn-silo"));
  const overlayMenu = document.getElementById("overlay-menu");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameover = document.getElementById("overlay-gameover");
  const gameoverSummary = document.getElementById("gameover-summary");
  const overlayWin = document.getElementById("overlay-win");
  const winSummary = document.getElementById("win-summary");
  const btnNextLevel = document.getElementById("btn-next-level");
  const btnWinRestart = document.getElementById("btn-win-restart");
  const btnLevel1 = document.getElementById("btn-level-1");
  const btnLevel2 = document.getElementById("btn-level-2");
  const lvl1Status = document.getElementById("lvl1-status");
  const lvl1Progress = document.getElementById("lvl1-progress");
  const lvl2Status = document.getElementById("lvl2-status");
  const lvl2Progress = document.getElementById("lvl2-progress");

  // Game State
  const state = {
    mode: GAME_STATES.MENU,
    width: 800,
    height: 500,
    dpr: 1,
    lastTime: 0,
    animTime: 0,
    score: 0,
    wave: 1,
    waveTimer: 0,
    integrity: 100,
    coolant: 100,
    kilnTemp: 50,
    coreHealth: 100,
    kilnZ2Temp: 45,
    coreZ2Health: 100,
    chuteBias: 0.5,
    chuteACount: 0,
    chuteBCount: 0,
    chuteQuota: 15,
    trainingPatternDone: false,
    trainingTempDone: false,
    trainingDeliveryDone: false,
    level2TimeLeft: 90,
    level1Completed: false,
    level2Unlocked: false,
    hopperClogged: false,
    hopperCooldown: 10,
    hopperX: 0,
    hopperDir: 1,
    soundEnabled: true,
    warnBeepTimer: 0,
    pointerX: -1,
    pointerY: -1,
    hoveredSilo: -1,
    selectedSilo: 0,
    targetPattern: [0, 1, 2, 3],
    silos: [],
    grains: [],
    particles: [],
    feedbackTexts: [],
    matchFlash: 0,
  };

  // Web Audio API Sound Engine
  let audioCtx = null;
  let humOsc = null;
  let humGain = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "square", volume = 0.06) {
    if (!state.soundEnabled) return;
    const ac = ensureAudio();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration);
  }

  function updateAmbientHum() {
    if (!state.soundEnabled || state.mode !== GAME_STATES.PLAYING) {
      if (humGain && audioCtx) {
        humGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
      }
      return;
    }
    const ac = ensureAudio();
    if (!ac) return;
    if (!humOsc) {
      humOsc = ac.createOscillator();
      humGain = ac.createGain();
      humOsc.type = "sawtooth";
      humOsc.frequency.value = 54;
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 140;
      humGain.gain.value = 0.02;
      humOsc.connect(filter);
      filter.connect(humGain);
      humGain.connect(ac.destination);
      humOsc.start();
    }
    humGain.gain.setTargetAtTime(0.022, ac.currentTime, 0.15);
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    if (btnSound) {
      btnSound.textContent = state.soundEnabled ? "SOUND: ON" : "SOUND: OFF";
    }
    updateAmbientHum();
    if (state.soundEnabled) playTone(520, 0.08, "triangle", 0.06);
  }

  function generateTargetPattern() {
    state.targetPattern = Array.from({ length: SILO_COUNT }, () =>
      Math.floor(Math.random() * FILAMENT_COLORS.length)
    );
    renderTargetPattern();
  }

  function renderTargetPattern() {
    if (!targetPatternEl) return;
    targetPatternEl.innerHTML = "";
    state.targetPattern.forEach((colorIdx, i) => {
      const dot = document.createElement("span");
      const silo = state.silos[i];
      const isMatch = silo && silo.filamentIndex === colorIdx;
      const zoneLabel = state.wave >= 2 ? (i < 2 ? " [Z1]" : " [Z2]") : "";
      dot.className = `pattern-dot ${isMatch ? "matched" : "mismatched"}`;
      dot.style.backgroundColor = FILAMENT_COLORS[colorIdx];
      dot.title = `Silo ${i + 1}${zoneLabel}: ${isMatch ? "Matched" : "Mismatch"}`;
      targetPatternEl.appendChild(dot);
    });
  }

  function createSilos() {
    state.silos = Array.from({ length: SILO_COUNT }, (_, idx) => ({
      id: idx + 1,
      temp: AMBIENT_TEMP + Math.random() * 10,
      heatRate: 2.2 + Math.random() * 1.4,
      grainLevel: 0.72 + Math.random() * 0.2,
      filamentIndex: idx % FILAMENT_COLORS.length,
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
    overlayWin.classList.toggle("active", nextMode === GAME_STATES.WIN);
    overlayGameover.classList.toggle("active", nextMode === GAME_STATES.GAME_OVER);

    btnPause.disabled =
      nextMode !== GAME_STATES.PLAYING && nextMode !== GAME_STATES.PAUSED;
    btnPause.textContent = nextMode === GAME_STATES.PAUSED ? "RESUME" : "PAUSE";
    updateAmbientHum();
  }

  function updateLevelSelectUI() {
    const doneCount =
      (state.trainingPatternDone ? 1 : 0) +
      (state.trainingTempDone ? 1 : 0) +
      (state.trainingDeliveryDone ? 1 : 0);
    if (lvl1Status && lvl1Progress) {
      lvl1Status.textContent = state.level1Completed ? "COMPLETED" : "READY";
      lvl1Progress.textContent = state.level1Completed
        ? "Progress: 3/3 Completed"
        : `Progress: ${doneCount}/3 Objectives`;
    }
    if (btnLevel2 && lvl2Status && lvl2Progress) {
      btnLevel2.disabled = !state.level2Unlocked;
      btnLevel2.classList.toggle("locked", !state.level2Unlocked);
      lvl2Status.textContent = state.level2Unlocked ? "UNLOCKED" : "LOCKED";
      lvl2Status.className = `level-badge ${state.level2Unlocked ? "unlocked" : "locked"}`;
      lvl2Progress.textContent = state.level2Unlocked
        ? "Ready for Industrial Shift"
        : "Complete Level 1 to unlock";
    }
  }

  function startLevel(levelNum) {
    state.score = 0;
    state.wave = levelNum;
    state.waveTimer = 0;
    state.integrity = 100;
    state.coolant = 100;
    state.kilnTemp = 50;
    state.coreHealth = 100;
    state.kilnZ2Temp = 45;
    state.coreZ2Health = 100;
    state.chuteBias = 0.5;
    state.chuteACount = 0;
    state.chuteBCount = 0;
    state.trainingPatternDone = false;
    state.trainingTempDone = false;
    state.trainingDeliveryDone = false;
    state.level2TimeLeft = 90;
    state.hopperClogged = false;
    state.hopperCooldown = 10;
    state.hopperX = Math.max(24, Math.round(state.width * 0.08));
    state.hopperDir = 1;
    state.particles = [];
    state.grains = [];
    state.feedbackTexts = [];
    state.matchFlash = 0;
    createSilos();
    generateTargetPattern();
    setMode(GAME_STATES.PLAYING);
    updateHUD();
  }

  function startNewShift() {
    startLevel(1);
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
    if (!silo) return;

    // Cycle colored filament position on click/activate
    silo.filamentIndex = (silo.filamentIndex + 1) % FILAMENT_COLORS.length;
    const isSiloMatch = silo.filamentIndex === state.targetPattern[index];
    playTone(isSiloMatch ? 660 : 320, 0.09, "triangle", 0.06);

    state.feedbackTexts.push({
      x: silo.x + silo.w / 2,
      y: silo.y + silo.h + 28,
      text: isSiloMatch ? "MATCH" : "MISMATCH",
      color: isSiloMatch ? "#22c55e" : "#ef4444",
      life: 0.75,
    });

    // Check if all silo filaments match the target color pattern
    const isPatternMatch = state.silos.every(
      (s, i) => s.filamentIndex === state.targetPattern[i]
    );
    if (isPatternMatch) {
      state.score += 250;
      state.integrity = Math.min(100, state.integrity + 10);
      state.trainingPatternDone = true;
      state.matchFlash = 0.65;
      state.feedbackTexts.push({
        x: state.width / 2,
        y: Math.max(70, state.height * 0.22),
        text: "PATTERN MATCHED! +250",
        color: "#22c55e",
        life: 1.3,
      });
      for (const s of state.silos) {
        for (let i = 0; i < 8; i++) {
          state.particles.push({
            x: s.x + s.w / 2,
            y: s.y + s.h + 8,
            vx: (Math.random() - 0.5) * 90,
            vy: -40 - Math.random() * 70,
            life: 0.7,
            maxLife: 0.7,
            color: "#22c55e",
          });
        }
      }
      generateTargetPattern();
    } else {
      renderTargetPattern();
    }

    if (state.coolant < 14) return;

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

  function clearHopper() {
    if (state.mode !== GAME_STATES.PLAYING || !state.hopperClogged) return;
    state.hopperClogged = false;
    state.hopperCooldown = 12 + Math.random() * 6;
    state.score += 30;
    updateHUD();
  }

  function cycleDiverter() {
    if (state.mode !== GAME_STATES.PLAYING) return;
    if (state.chuteBias === 0.5) state.chuteBias = 0.2;
    else if (state.chuteBias === 0.2) state.chuteBias = 0.8;
    else state.chuteBias = 0.5;
    updateHUD();
  }

  function adjustKilnTemp(delta) {
    if (state.mode !== GAME_STATES.PLAYING) return;
    state.kilnTemp = Math.max(20, Math.min(120, state.kilnTemp + delta));
    updateHUD();
  }

  function adjustKilnZ2Temp(delta) {
    if (state.mode !== GAME_STATES.PLAYING) return;
    state.kilnZ2Temp = Math.max(20, Math.min(120, state.kilnZ2Temp + delta));
    updateHUD();
  }

  function updateHUD() {
    hudScore.textContent = String(Math.floor(state.score)).padStart(4, "0");
    hudWave.textContent = String(state.wave).padStart(2, "0");
    if (hudTime) {
      if (state.wave === 2) {
        hudTime.textContent = `${Math.ceil(state.level2TimeLeft)}s`;
        hudTime.style.color = state.level2TimeLeft <= 15 ? "#ef4444" : "#eab308";
      } else {
        hudTime.textContent = "--";
        hudTime.style.color = "#8b98a5";
      }
    }
    if (hudKiln) {
      hudKiln.textContent = `${Math.round(state.kilnTemp)}°C`;
      hudKiln.style.color = getTempColor(state.kilnTemp);
    }
    if (hudMatch) {
      const matchedCount = state.silos.filter(
        (s, i) => s.filamentIndex === state.targetPattern[i]
      ).length;
      hudMatch.textContent = `${matchedCount}/${SILO_COUNT}`;
      hudMatch.style.color = matchedCount === SILO_COUNT ? "#22c55e" : "#eab308";
    }
    if (hudThroughput) {
      const diff = Math.abs(state.chuteACount - state.chuteBCount);
      const isBalanced = (state.chuteACount + state.chuteBCount) > 0 && diff <= 2;
      hudThroughput.textContent = `${state.chuteACount}/${state.chuteBCount}${isBalanced ? " BAL" : ""}`;
      hudThroughput.style.color = isBalanced ? "#22c55e" : "#38bdf8";
    }
    if (hudHopper) {
      hudHopper.textContent = state.hopperClogged ? "CLOGGED" : "OK";
      hudHopper.style.color = state.hopperClogged ? "#ef4444" : "#22c55e";
    }
    hudIntegrity.textContent = `${Math.max(0, Math.round(state.integrity))}%`;
    hudCoolant.textContent = `${Math.round(state.coolant)}%`;

    hudIntegrity.style.color =
      state.integrity > 50 ? "#22c55e" : state.integrity > 25 ? "#eab308" : "#ef4444";
    hudCoolant.style.color = state.coolant > 20 ? "#38bdf8" : "#ef4444";

    if (kilnTempReadout && kilnNeedle) {
      kilnTempReadout.textContent = `${Math.round(state.kilnTemp)}°C`;
      kilnTempReadout.style.color = getTempColor(state.kilnTemp);
      const pct = Math.max(0, Math.min(100, ((state.kilnTemp - 20) / 100) * 100));
      kilnNeedle.style.left = `${pct}%`;
    }
    if (btnKilnDown && btnKilnUp) {
      const disabled = state.mode !== GAME_STATES.PLAYING;
      btnKilnDown.disabled = disabled;
      btnKilnUp.disabled = disabled;
    }
    if (kiln2TempReadout && kiln2Needle) {
      kiln2TempReadout.textContent = `${Math.round(state.kilnZ2Temp)}°C`;
      kiln2TempReadout.style.color = getTempColor(state.kilnZ2Temp);
      const pct2 = Math.max(0, Math.min(100, ((state.kilnZ2Temp - 20) / 100) * 100));
      kiln2Needle.style.left = `${pct2}%`;
    }
    if (btnKiln2Down && btnKiln2Up) {
      const disabled = state.mode !== GAME_STATES.PLAYING;
      btnKiln2Down.disabled = disabled;
      btnKiln2Up.disabled = disabled;
    }
    if (btnDiverter) {
      btnDiverter.disabled = state.mode !== GAME_STATES.PLAYING;
      btnDiverter.textContent =
        state.chuteBias < 0.4 ? "DIV: CHUTE A" : state.chuteBias > 0.6 ? "DIV: CHUTE B" : "DIV: BAL";
    }
    if (btnHopper) {
      btnHopper.disabled = state.mode !== GAME_STATES.PLAYING;
      btnHopper.textContent = state.hopperClogged ? "HOPPER: CLOGGED!" : "HOPPER: OK";
      btnHopper.classList.toggle("btn-hopper-clogged", state.hopperClogged);
    }

    siloButtons.forEach((btn, i) => {
      const silo = state.silos[i];
      if (!silo) return;
      btn.classList.toggle("selected", i === state.selectedSilo);
      btn.classList.toggle("warning", silo.temp >= WARNING_TEMP && silo.temp < CRITICAL_TEMP);
      btn.classList.toggle("critical", silo.temp >= CRITICAL_TEMP);
      btn.disabled = state.mode !== GAME_STATES.PLAYING || state.coolant < 14;
    });
  }

  function update(dt) {
    state.animTime += dt;
    if (state.mode !== GAME_STATES.PLAYING) return;

    // Wave / Training Room progression
    if (state.wave === 1) {
      if (state.kilnTemp < WARNING_TEMP && state.silos.every((s) => s.temp < WARNING_TEMP)) {
        state.trainingTempDone = true;
      }
      if (state.chuteACount + state.chuteBCount >= 10) {
        state.trainingDeliveryDone = true;
      }
      if (state.trainingPatternDone && state.trainingTempDone && state.trainingDeliveryDone) {
        state.score += 300;
        state.level1Completed = true;
        state.level2Unlocked = true;
        updateLevelSelectUI();
        if (winSummary) {
          winSummary.textContent = `Level 1 Cleared! Score: ${Math.floor(state.score)}`;
        }
        setMode(GAME_STATES.WIN);
        updateHUD();
        return;
      }
    } else if (state.wave === 2) {
      state.level2TimeLeft = Math.max(0, state.level2TimeLeft - dt);
      if (
        state.kilnTemp < WARNING_TEMP &&
        state.kilnZ2Temp < WARNING_TEMP &&
        state.silos.every((s) => s.temp < WARNING_TEMP)
      ) {
        state.trainingTempDone = true;
      }
      if (state.chuteACount + state.chuteBCount >= 20) {
        state.trainingDeliveryDone = true;
      }
      if (state.trainingPatternDone && state.trainingTempDone && state.trainingDeliveryDone) {
        state.score += 500 + Math.round(state.level2TimeLeft * 5);
        if (winSummary) {
          winSummary.textContent = `Level 2 Cleared with ${Math.ceil(state.level2TimeLeft)}s left! Score: ${Math.floor(state.score)}`;
        }
        setMode(GAME_STATES.WIN);
        updateHUD();
        return;
      }
      if (state.level2TimeLeft <= 0) {
        gameoverSummary.textContent = `TIME EXPIRED • Level 2 • Final Score: ${Math.floor(state.score)}`;
        setMode(GAME_STATES.GAME_OVER);
        updateHUD();
        return;
      }
    } else {
      state.waveTimer += dt;
      if (state.waveTimer >= 20) {
        state.waveTimer = 0;
        state.wave += 1;
        state.score += 100;
      }
    }

    // Coolant recharge
    state.coolant = Math.min(100, state.coolant + 11 * dt);

    if (state.kilnTemp >= WARNING_TEMP || (state.wave >= 2 && state.kilnZ2Temp >= WARNING_TEMP)) {
      state.warnBeepTimer -= dt;
      if (state.warnBeepTimer <= 0) {
        playTone(
          state.kilnTemp >= CRITICAL_TEMP || state.kilnZ2Temp >= CRITICAL_TEMP ? 880 : 620,
          0.12,
          "sawtooth",
          0.045
        );
        state.warnBeepTimer =
          state.kilnTemp >= CRITICAL_TEMP || state.kilnZ2Temp >= CRITICAL_TEMP ? 0.55 : 1.1;
      }
    } else {
      state.warnBeepTimer = 0;
    }

    // Update silos & kiln fragile core
    const waveMultiplier = 1 + (state.wave - 1) * 0.18;
    const z1Aligned =
      state.wave >= 2 &&
      state.silos.length >= 2 &&
      state.silos[0].filamentIndex === state.targetPattern[0] &&
      state.silos[1].filamentIndex === state.targetPattern[1];
    const z2Aligned =
      state.wave >= 2 &&
      state.silos.length >= 4 &&
      state.silos[2].filamentIndex === state.targetPattern[2] &&
      state.silos[3].filamentIndex === state.targetPattern[3];

    if (z1Aligned) {
      state.kilnTemp = Math.max(25, state.kilnTemp - 2.5 * dt);
    }
    if (z2Aligned) {
      state.kilnZ2Temp = Math.max(25, state.kilnZ2Temp - 2.5 * dt);
    }
    const z2HeatFactor = z2Aligned ? 0.65 : 1;
    const kilnFactor = (0.75 + (state.kilnTemp / 100) * 0.6) * z2HeatFactor;
    if (state.kilnTemp >= CRITICAL_TEMP) {
      state.integrity -= 4.5 * dt;
      state.coreHealth = Math.max(0, state.coreHealth - 18 * dt);
    } else if (state.kilnTemp >= WARNING_TEMP) {
      state.coreHealth = Math.max(0, state.coreHealth - 7 * dt);
    } else {
      state.coreHealth = Math.min(100, state.coreHealth + 4 * dt);
    }
    if (state.wave >= 2) {
      if (state.kilnZ2Temp >= CRITICAL_TEMP) {
        state.integrity -= 3.5 * dt;
        state.coreZ2Health = Math.max(0, state.coreZ2Health - 16 * dt);
      } else if (state.kilnZ2Temp >= WARNING_TEMP) {
        state.coreZ2Health = Math.max(0, state.coreZ2Health - 6 * dt);
      } else {
        state.coreZ2Health = Math.min(100, state.coreZ2Health + 4 * dt);
      }
    }
    for (const silo of state.silos) {
      silo.temp = Math.min(
        MAX_TEMP,
        silo.temp + silo.heatRate * waveMultiplier * kilnFactor * dt
      );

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

    // Update grains on conveyor belt toward two output chutes
    const beltY = Math.max(24, Math.round(state.height * 0.1)) + 24;
    const beltStartX = Math.max(24, Math.round(state.width * 0.08));
    const beltEndX = Math.min(state.width - 24, Math.round(state.width * 0.9));
    const floorY = Math.round(state.height - Math.max(44, state.height * 0.11));
    const chuteAX = Math.min(state.width - 120, Math.round(state.width * 0.82));
    const chuteBX = Math.min(state.width - 60, Math.round(state.width * 0.92));
    const chuteY = floorY - 88;

    // Auger hopper blockage event & Level 2+ moving hopper
    if (state.wave >= 2) {
      state.hopperX += state.hopperDir * 55 * dt;
      if (state.hopperX <= beltStartX) {
        state.hopperX = beltStartX;
        state.hopperDir = 1;
      } else if (state.hopperX >= beltEndX - 30) {
        state.hopperX = beltEndX - 30;
        state.hopperDir = -1;
      }
    } else {
      state.hopperX = beltStartX;
    }

    if (!state.hopperClogged) {
      state.hopperCooldown -= dt;
      if (state.hopperCooldown <= 0) {
        state.hopperClogged = true;
      }
    } else {
      state.integrity -= 2.5 * dt;
    }

    if (!state.hopperClogged && Math.random() < 3.5 * dt && state.grains.length < 36) {
      state.grains.push({
        x: beltStartX + 4,
        y: beltY - 4,
        vx: 78 + Math.random() * 18,
        vy: 0,
        targetChute: Math.random() < state.chuteBias ? 1 : 0,
        onBelt: true,
      });
    }

    for (let i = state.grains.length - 1; i >= 0; i--) {
      const g = state.grains[i];
      const targetX = g.targetChute === 0 ? chuteAX + 22 : chuteBX + 22;

      if (g.onBelt) {
        const hitsHopper =
          state.hopperClogged && Math.abs(g.x - state.hopperX) < 12;
        if (!hitsHopper) {
          g.x += g.vx * dt;
        }
        g.y = beltY - 4;
        // Collision with chute diverter / end of belt
        if (g.x >= targetX || g.x >= beltEndX) {
          g.onBelt = false;
          g.vx = 0;
          g.vy = 60;
        }
      } else {
        g.vy += 260 * dt;
        g.y += g.vy * dt;
        // Collision with output chute mouth
        if (
          g.y >= chuteY &&
          g.y <= chuteY + 24 &&
          ((g.x >= chuteAX && g.x <= chuteAX + 44) ||
            (g.x >= chuteBX && g.x <= chuteBX + 44))
        ) {
          g.vy = Math.min(g.vy, 140);
        }
        // Reached floor / collected at chute base
        if (g.y >= floorY - 4) {
          state.score += 5;
          if (g.targetChute === 0) state.chuteACount += 1;
          else state.chuteBCount += 1;

          const totalDelivered = state.chuteACount + state.chuteBCount;
          const diff = Math.abs(state.chuteACount - state.chuteBCount);
          if (totalDelivered > 0 && totalDelivered % state.chuteQuota === 0 && diff <= 2) {
            state.score += 100;
            state.integrity = Math.min(100, state.integrity + 5);
            state.feedbackTexts.push({
              x: Math.round((chuteAX + chuteBX + 44) / 2),
              y: chuteY - 42,
              text: "BALANCED! +100",
              color: "#22c55e",
              life: 1.2,
            });
          }
          state.grains.splice(i, 1);
        }
      }
    }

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

    // Update feedback texts & match flash
    if (state.matchFlash > 0) {
      state.matchFlash = Math.max(0, state.matchFlash - dt);
    }
    for (let i = state.feedbackTexts.length - 1; i >= 0; i--) {
      const ft = state.feedbackTexts[i];
      ft.y -= 18 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        state.feedbackTexts.splice(i, 1);
      }
    }

    // Check game over (facility integrity or fragile kiln cores overheat)
    if (state.coreHealth <= 0) {
      state.coreHealth = 0;
      gameoverSummary.textContent = `KILN Z1 CORE OVERHEATED • Level ${state.wave} • Final Score: ${Math.floor(state.score)}`;
      setMode(GAME_STATES.GAME_OVER);
    } else if (state.coreZ2Health <= 0) {
      state.coreZ2Health = 0;
      gameoverSummary.textContent = `KILN Z2 CORE OVERHEATED • Level ${state.wave} • Final Score: ${Math.floor(state.score)}`;
      setMode(GAME_STATES.GAME_OVER);
    } else if (state.integrity <= 0) {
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

  function drawPxRect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawBackground() {
    const { width: w, height: h, animTime } = state;
    ctx.imageSmoothingEnabled = false;

    // Pixel-art dusk industrial sky bands
    const skyBands = ["#0f131a", "#141a24", "#1b2330", "#242c3b", "#2f3342"];
    const bandH = Math.ceil(h / skyBands.length);
    skyBands.forEach((col, i) => {
      drawPxRect(0, i * bandH, w, bandH + 1, col);
    });

    // Distant pixel-art factory skyline silhouette
    const floorY = Math.round(h - Math.max(44, h * 0.11));
    ctx.fillStyle = "#161b22";
    for (let sx = 0; sx < w; sx += 48) {
      const bh = 40 + ((sx * 17) % 55);
      drawPxRect(sx, floorY - bh, 42, bh, "#161b22");
      // Tiny lit factory windows
      if ((sx / 48) % 2 === 0) {
        drawPxRect(sx + 8, floorY - bh + 10, 6, 6, "#eab30833");
        drawPxRect(sx + 22, floorY - bh + 10, 6, 6, "#eab30833");
      }
    }

    // Overhead industrial pipes & flanged joints
    const pipeY = Math.max(24, Math.round(h * 0.1));
    drawPxRect(0, pipeY, w, 12, "#334155");
    drawPxRect(0, pipeY + 2, w, 3, "#475569");
    drawPxRect(0, pipeY + 9, w, 3, "#1e293b");
    for (let px = 28; px < w; px += 72) {
      drawPxRect(px, pipeY - 3, 8, 18, "#64748b");
      drawPxRect(px + 2, pipeY - 1, 4, 14, "#94a3b8");
    }

    // Animated Conveyor Belt feeding the silos
    const beltY = pipeY + 24;
    const beltStartX = Math.max(24, Math.round(w * 0.08));
    const beltEndX = Math.min(w - 24, Math.round(w * 0.9));
    drawPxRect(beltStartX, beltY, beltEndX - beltStartX, 10, "#1f2937");
    drawPxRect(beltStartX, beltY + 2, beltEndX - beltStartX, 6, "#374151");
    const beltOffset = Math.floor(animTime * 32) % 16;
    for (let bx = beltStartX + beltOffset; bx < beltEndX - 6; bx += 16) {
      drawPxRect(bx, beltY - 2, 6, 4, "#eab308"); // Grain kernels on belt
      drawPxRect(bx + 2, beltY + 3, 4, 4, "#6b7280"); // Belt cleat
    }
    // Conveyor rollers
    for (let rx = beltStartX; rx <= beltEndX; rx += 32) {
      drawPxRect(rx - 3, beltY + 8, 6, 6, "#94a3b8");
    }

    // Auger Hopper (moves along belt in Level 2+)
    const hx = state.hopperX || beltStartX;
    drawPxRect(hx - 10, beltY - 14, 20, 18, state.hopperClogged ? "#ef4444" : "#475569");
    drawPxRect(hx - 6, beltY - 10, 12, 10, state.hopperClogged ? "#fbbf24" : "#1e293b");
    if (state.wave >= 2) {
      drawPxRect(hx - 8, beltY + 4, 4, 4, "#94a3b8");
      drawPxRect(hx + 4, beltY + 4, 4, 4, "#94a3b8");
    }
    if (state.hopperClogged && Math.sin(animTime * 10) > -0.2) {
      ctx.fillStyle = "#ef4444";
      ctx.font = "bold 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        state.wave >= 2 ? "! MOVING AUGER CLOGGED !" : "! AUGER CLOGGED !",
        hx,
        beltY - 20
      );
    }

    // Pixel-art Kiln (left side)
    const kilnW = Math.min(72, Math.max(46, Math.round(w * 0.08)));
    const kilnH = Math.min(110, Math.round(h * 0.24));
    const kilnX = Math.max(10, Math.round(w * 0.015));
    const kilnY = floorY - kilnH;
    // Smokestack
    drawPxRect(kilnX + 10, kilnY - 36, 14, 36, "#475569");
    drawPxRect(kilnX + 8, kilnY - 40, 18, 6, "#64748b");
    // Kiln smoke puffs
    for (let s = 0; s < 3; s++) {
      const sy = kilnY - 48 - ((Math.floor(animTime * 18) + s * 16) % 38);
      const sx = kilnX + 12 + Math.sin(animTime * 2 + s) * 4;
      drawPxRect(sx, sy, 10, 8, "rgba(148, 163, 184, 0.35)");
    }
    // Kiln brick body (Dual-Zone in Level 2+)
    drawPxRect(kilnX, kilnY, kilnW, kilnH, "#7c2d12");
    drawPxRect(kilnX + 4, kilnY + 4, kilnW - 8, kilnH - 8, "#9a3412");
    if (state.wave >= 2) {
      // Secondary Pre-Heat Kiln Zone (Z2) with independent core indicator
      const z2X = kilnX + kilnW + 4;
      const z2W = Math.round(kilnW * 0.65);
      const z2Y = kilnY + 18;
      const z2H = kilnH - 18;
      const z2Unsafe = state.kilnZ2Temp >= WARNING_TEMP;
      const z2Color =
        state.kilnZ2Temp >= CRITICAL_TEMP ? "#ef4444" : z2Unsafe ? "#f97316" : "#38bdf8";
      drawPxRect(z2X, z2Y, z2W, z2H, "#7c2d12");
      drawPxRect(z2X + 4, z2Y + 6, z2W - 8, 18, z2Color);
      drawPxRect(z2X + 4, z2Y + 28, z2W - 8, 4, "#1f2937");
      drawPxRect(z2X + 4, z2Y + 28, Math.round((z2W - 8) * (state.coreZ2Health / 100)), 4, z2Color);
      ctx.fillStyle = z2Unsafe ? "#ef4444" : "#eab308";
      ctx.font = "bold 8px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(z2Unsafe ? "Z2!" : "Z2", z2X + Math.round(z2W / 2), kilnY + 14);
    }
    // Firebox glow
    const flicker = Math.sin(animTime * 14) > 0 ? "#fbbf24" : "#f97316";
    drawPxRect(kilnX + 10, floorY - 30, kilnW - 20, 22, "#1c1917");
    drawPxRect(kilnX + 14, floorY - 24, kilnW - 28, 16, flicker);

    // Fragile Core inside the Kiln
    const coreX = kilnX + Math.round(kilnW * 0.25);
    const coreY = kilnY + 14;
    const coreW = Math.round(kilnW * 0.5);
    const coreH = 26;
    const isCoreUnsafe = state.kilnTemp >= WARNING_TEMP;
    const coreColor =
      state.kilnTemp >= CRITICAL_TEMP
        ? "#ef4444"
        : isCoreUnsafe
        ? "#f97316"
        : "#38bdf8";
    drawPxRect(coreX - 2, coreY - 2, coreW + 4, coreH + 4, "#111827");
    drawPxRect(coreX, coreY, coreW, coreH, coreColor);
    // Core health bar
    drawPxRect(coreX, coreY + coreH + 4, coreW, 4, "#1f2937");
    drawPxRect(
      coreX,
      coreY + coreH + 4,
      Math.round(coreW * (state.coreHealth / 100)),
      4,
      coreColor
    );

    // Unsafe Warning Indicator above Kiln
    if (isCoreUnsafe && Math.sin(animTime * 10) > -0.2) {
      ctx.fillStyle = state.kilnTemp >= CRITICAL_TEMP ? "#ef4444" : "#f97316";
      ctx.font = "bold 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText("! CORE UNSAFE !", kilnX + kilnW / 2, kilnY - 46);
    }

    // Two Pixel-Art Output Chutes (right side) with Throughput & Delivery Progress
    const chuteAX = Math.min(w - 120, Math.round(w * 0.82));
    const chuteBX = Math.min(w - 60, Math.round(w * 0.92));
    const chuteY = floorY - 88;
    const chutes = [
      { x: chuteAX, label: "A", count: state.chuteACount, share: Math.round((1 - state.chuteBias) * 100) },
      { x: chuteBX, label: "B", count: state.chuteBCount, share: Math.round(state.chuteBias * 100) },
    ];
    chutes.forEach((c) => {
      drawPxRect(c.x, chuteY, 44, 24, "#475569");
      drawPxRect(c.x + 8, chuteY + 24, 28, 30, "#334155");
      drawPxRect(c.x + 14, chuteY + 54, 16, 18, "#64748b");
      const grainDrop = Math.floor(animTime * 24) % 12;
      for (let gy = chuteY + 72 + (grainDrop % 6); gy < floorY - 4; gy += 8) {
        drawPxRect(c.x + 19, gy, 5, 5, "#eab308");
      }

      // Throughput & Delivery Progress Bar above each chute
      const prog = Math.min(1, (c.count % state.chuteQuota) / state.chuteQuota);
      drawPxRect(c.x, chuteY - 22, 44, 6, "#111827");
      drawPxRect(c.x + 1, chuteY - 21, Math.round(42 * prog), 4, "#22c55e");
      ctx.fillStyle = "#e6edf3";
      ctx.font = "bold 9px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${c.label}:${c.share}%`, c.x + 22, chuteY - 26);
    });

    // Additional Level 2+ Machinery: Bucket Elevator Leg & Cyclone Dust Collector
    if (state.wave >= 2) {
      const legX = Math.max(kilnX + kilnW + 52, Math.round(w * 0.14));
      drawPxRect(legX, pipeY + 12, 16, floorY - (pipeY + 12), "#334155");
      const bucketOffset = Math.floor(animTime * 28) % 18;
      for (let by = pipeY + 16 + bucketOffset; by < floorY - 8; by += 18) {
        drawPxRect(legX + 3, by, 10, 6, "#eab308");
      }
      // Cyclone Dust Collector
      const cycX = legX + 24;
      drawPxRect(cycX, pipeY + 20, 22, 24, "#475569");
      drawPxRect(cycX + 5, pipeY + 44, 12, 16, "#334155");
    }

    // Soil & Concrete Foundation
    drawPxRect(0, floorY, w, 6, "#475569"); // Concrete slab
    drawPxRect(0, floorY + 6, w, 4, "#eab308"); // Hazard trim
    drawPxRect(0, floorY + 10, w, 10, "#5c4033"); // Topsoil
    drawPxRect(0, floorY + 20, w, h - (floorY + 20), "#3e2723"); // Deep soil
    // Pixel-art soil pebbles
    for (let px = 12; px < w; px += 36) {
      drawPxRect(px, floorY + 16 + (px % 10), 6, 4, "#6d4c41");
      drawPxRect(px + 18, floorY + 26 + (px % 8), 4, 4, "#2d1b18");
    }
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

    // Hover / Selected / Alert border
    const isSelected = state.selectedSilo === index;
    ctx.lineWidth = isHovered || isSelected ? 3 : 2;
    if (temp >= CRITICAL_TEMP && Math.sin(alertFlash) > 0) {
      ctx.strokeStyle = "#ef4444";
    } else if (isHovered || isSelected) {
      ctx.strokeStyle = "#eab308";
    } else {
      ctx.strokeStyle = "#4b5563";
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

    // Secondary Upper Pyrometer Array in Level 2+
    if (state.wave >= 2) {
      const upperTemp = Math.round(temp * 0.92 + 3);
      ctx.fillStyle = "#0b0e12";
      ctx.fillRect(x + 10, y + 6, w - 20, 14);
      ctx.fillStyle = getTempColor(upperTemp);
      ctx.font = "bold 9px Consolas, monospace";
      ctx.fillText(`HI:${upperTemp}°`, x + w / 2, y + 13);

      // Kiln Zone Array Link Badge (Z1: Silos 1-2, Z2: Silos 3-4)
      const zoneName = index < 2 ? "Z1" : "Z2";
      const zoneMatched =
        index < 2
          ? state.silos[0].filamentIndex === state.targetPattern[0] &&
            state.silos[1].filamentIndex === state.targetPattern[1]
          : state.silos[2].filamentIndex === state.targetPattern[2] &&
            state.silos[3].filamentIndex === state.targetPattern[3];
      ctx.fillStyle = zoneMatched ? "#22c55e" : "#eab308";
      ctx.font = "bold 9px Consolas, monospace";
      ctx.fillText(`${zoneName} ${zoneMatched ? "OK" : "SYNC"}`, x + w / 2, y - 20);
    }

    // Silo Chute Colored Filament Bar
    const filamentColor = FILAMENT_COLORS[silo.filamentIndex];
    const filY = y + h + 4;
    ctx.fillStyle = "#111827";
    ctx.fillRect(x + 8, filY, w - 16, 12);
    ctx.fillStyle = filamentColor;
    ctx.fillRect(x + 10, filY + 2, w - 20, 8);

    // Target match indicator dot next to filament
    const isMatch = silo.filamentIndex === state.targetPattern[index];
    ctx.fillStyle = isMatch ? "#22c55e" : "#ef4444";
    ctx.fillRect(x + w - 6, filY + 3, 4, 6);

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
    for (const g of state.grains) {
      drawPxRect(g.x - 2, g.y - 2, 5, 5, "#facc15");
    }
    drawParticles();

    if (state.matchFlash > 0) {
      ctx.fillStyle = `rgba(34, 197, 94, ${state.matchFlash * 0.25})`;
      ctx.fillRect(0, 0, state.width, state.height);
    }

    for (const ft of state.feedbackTexts) {
      ctx.globalAlpha = Math.min(1, ft.life * 1.5);
      ctx.fillStyle = ft.color;
      ctx.font = "bold 12px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Beginner-Friendly Training Room Checklist (Level 1) & Level 2 Timed Objectives
    if ((state.wave === 1 || state.wave === 2) && state.mode === GAME_STATES.PLAYING) {
      const boxW = Math.min(285, state.width - 24);
      const boxX = 12;
      const boxY = 12;
      ctx.fillStyle = "rgba(16, 20, 24, 0.86)";
      ctx.fillRect(boxX, boxY, boxW, 74);
      ctx.strokeStyle = state.wave === 2 && state.level2TimeLeft <= 15 ? "#ef4444" : "#eab308";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(boxX, boxY, boxW, 74);

      ctx.textAlign = "left";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.fillStyle = state.wave === 2 && state.level2TimeLeft <= 15 ? "#ef4444" : "#eab308";
      ctx.fillText(
        state.wave === 1
          ? "TRAINING ROOM — OBJECTIVES"
          : `LEVEL 2 — TIME LEFT: ${Math.ceil(state.level2TimeLeft)}s`,
        boxX + 8,
        boxY + 15
      );

      const objs =
        state.wave === 1
          ? [
              { done: state.trainingPatternDone, label: "1. Match Target Color Pattern" },
              { done: state.trainingTempDone, label: "2. Keep Kiln & Silos Safe (<65°C)" },
              { done: state.trainingDeliveryDone, label: "3. Deliver 10 Grains to Chutes" },
            ]
          : [
              { done: state.trainingPatternDone, label: "1. Match Dual-Zone Color Pattern" },
              { done: state.trainingTempDone, label: "2. Keep Z1, Z2 & Silos Safe (<65°C)" },
              { done: state.trainingDeliveryDone, label: "3. Deliver 20 Grains Before Time" },
            ];
      ctx.font = "11px Consolas, monospace";
      objs.forEach((o, i) => {
        ctx.fillStyle = o.done ? "#22c55e" : "#e6edf3";
        ctx.fillText(`${o.done ? "[✓]" : "[ ]"} ${o.label}`, boxX + 8, boxY + 33 + i * 16);
      });
    }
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

  canvas.addEventListener("pointermove", (e) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    state.pointerX = pos.x;
    state.pointerY = pos.y;
    const idx = findSiloAt(pos.x, pos.y);
    state.hoveredSilo = idx;
    if (idx !== -1) state.selectedSilo = idx;
  });

  canvas.addEventListener("pointerleave", () => {
    state.hoveredSilo = -1;
  });

  canvas.addEventListener("pointerdown", (e) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    const beltY = Math.max(24, Math.round(state.height * 0.1)) + 24;
    if (
      state.hopperClogged &&
      Math.abs(pos.x - state.hopperX) <= 18 &&
      Math.abs(pos.y - (beltY - 5)) <= 18
    ) {
      clearHopper();
      return;
    }
    const idx = findSiloAt(pos.x, pos.y);
    if (idx !== -1) {
      state.selectedSilo = idx;
      ventSilo(idx);
    }
  });

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (e.key >= "1" && e.key <= String(SILO_COUNT)) {
      const idx = Number(e.key) - 1;
      state.selectedSilo = idx;
      ventSilo(idx);
    } else if (e.key === "ArrowLeft" || key === "a") {
      state.selectedSilo = (state.selectedSilo + SILO_COUNT - 1) % SILO_COUNT;
      updateHUD();
    } else if (e.key === "ArrowRight" || key === "d") {
      state.selectedSilo = (state.selectedSilo + 1) % SILO_COUNT;
      updateHUD();
    } else if (e.key === " " || e.key === "Enter") {
      if (state.mode === GAME_STATES.PLAYING) {
        e.preventDefault();
        ventSilo(state.selectedSilo);
      }
    } else if (key === "p") {
      togglePause();
    } else if (key === "r") {
      startNewShift();
    } else if (e.key === "-" || e.key === "_") {
      adjustKilnTemp(-10);
    } else if (e.key === "=" || e.key === "+") {
      adjustKilnTemp(10);
    } else if (e.key === "[") {
      adjustKilnZ2Temp(-10);
    } else if (e.key === "]") {
      adjustKilnZ2Temp(10);
    } else if (key === "q" || key === "e") {
      cycleDiverter();
    } else if (key === "h") {
      clearHopper();
    }
  });

  // Button Bindings
    if (btnDiverter) btnDiverter.addEventListener("click", () => {
      cycleDiverter();
      playTone(440, 0.06, "square", 0.04);
    });
    if (btnHopper) btnHopper.addEventListener("click", () => {
      clearHopper();
      playTone(580, 0.08, "triangle", 0.05);
    });
  if (btnSound) btnSound.addEventListener("click", toggleSound);
  if (btnMenu) {
    btnMenu.addEventListener("click", () => {
      updateLevelSelectUI();
      setMode(GAME_STATES.MENU);
    });
  }
  if (btnLevel1) btnLevel1.addEventListener("click", () => startLevel(1));
  if (btnLevel2) btnLevel2.addEventListener("click", () => {
    if (state.level2Unlocked) startLevel(2);
  });
  if (btnNextLevel) {
    btnNextLevel.addEventListener("click", () => startLevel(2));
  }
  if (btnWinRestart) btnWinRestart.addEventListener("click", startNewShift);
  if (btnKilnDown) btnKilnDown.addEventListener("click", () => adjustKilnTemp(-10));
  if (btnKilnUp) btnKilnUp.addEventListener("click", () => adjustKilnTemp(10));
  if (btnKiln2Down) btnKiln2Down.addEventListener("click", () => adjustKilnZ2Temp(-10));
  if (btnKiln2Up) btnKiln2Up.addEventListener("click", () => adjustKilnZ2Temp(10));
  siloButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.silo);
      state.selectedSilo = idx;
      ventSilo(idx);
    });
  });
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
  generateTargetPattern();
  updateLevelSelectUI();
  resizeCanvas();
  setMode(GAME_STATES.MENU);
  requestAnimationFrame(gameLoop);
})();
