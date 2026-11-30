"use strict";

  // ============================================================
  // NON-BLOCKING FULLSCREEN ENFORCEMENT
  // ============================================================
  let fsWasEntered = false;

  function enforceFullscreen() {
    const elem = document.getElementById("gameScreenFrame") || document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      try {
        if (elem && elem.requestFullscreen) {
          const p = elem.requestFullscreen();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } else if (elem && elem.webkitRequestFullscreen) {
          elem.webkitRequestFullscreen();
        }
      } catch (e) {}
    }
  }

  function handleFullscreenChange() {
    const isFS = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    const overlay = document.getElementById("fsOverlay");
    if (isFS) {
      fsWasEntered = true;
      if (overlay) overlay.classList.add("hidden");
      if (gameState === "PLAYING" && !isModalOpenForPause()) gamePaused = false;
      setTimeout(syncCanvasResolution, 50);
    } else if (fsWasEntered && gameState === "PLAYING") {
      if (overlay) overlay.classList.remove("hidden");
      gamePaused = true;
    } else if (overlay) {
      overlay.classList.add("hidden");
    }
  }

  function isModalOpenForPause() {
    const modalIds = ["gadgetMenuModal", "ultMenuModal", "statusModal", "battleLogModal", "turnOrderModal", "settingsMenu", "vConsoleModal", "debugCharEditorModal", "debugItemEditorModal"];
    return modalIds.some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains("hidden");
    });
  }

  function resumeFullscreen() {
    enforceFullscreen();
    const overlay = document.getElementById("fsOverlay");
    if (overlay) overlay.classList.add("hidden");
    if (gameState === "PLAYING" && !isModalOpenForPause()) gamePaused = false;
    setTimeout(syncCanvasResolution, 60);
  }

  document.addEventListener("fullscreenchange", handleFullscreenChange);
  document.addEventListener("webkitfullscreenchange", handleFullscreenChange);

  ["click", "touchstart"].forEach(evtName => {
    document.addEventListener(evtName, (e) => {
      if (e.target && (e.target.closest("button") || e.target.closest(".slot-btn") || e.target.closest(".char-select-tile") || e.target.closest(".item-logo-box") || e.target.id === "gameCanvas")) {
        enforceFullscreen();
      }
    }, true);
  });

  // ============================================================
  // VIRTUAL CONSOLE
  // ============================================================
  const VirtualConsole = {
    entries: [],
    filter: "ALL",
    maxEntries: 200,
    _orig: {},
    formatArg(a) {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === "object" && a !== null) {
        try { return JSON.stringify(a); } catch (e) { return String(a); }
      }
      return String(a);
    },
    push(level, args) {
      const now = new Date();
      const ts = now.toTimeString().slice(0, 8);
      const msg = Array.from(args).map(x => this.formatArg(x)).join(" ");
      this.entries.push({ level, ts, msg });
      if (this.entries.length > this.maxEntries) this.entries.shift();
      renderVirtualConsole();
    },
    install() {
      if (this._installed) return;
      this._installed = true;
      ["log", "warn", "error", "info"].forEach(lvl => {
        this._orig[lvl] = console[lvl].bind(console);
        console[lvl] = (...args) => {
          this._orig[lvl](...args);
          this.push(lvl === "error" ? "ERR" : lvl.toUpperCase(), args);
        };
      });
    }
  };
  VirtualConsole.install();

  function renderVirtualConsole() {
    const out = document.getElementById("vConsoleOutput");
    const cAll = document.getElementById("vconCntALL");
    const cLog = document.getElementById("vconCntLOG");
    const cWarn = document.getElementById("vconCntWARN");
    const cErr = document.getElementById("vconCntERR");
    if (cAll) cAll.innerText = VirtualConsole.entries.length;
    if (cLog) cLog.innerText = VirtualConsole.entries.filter(e => e.level === "LOG" || e.level === "INFO").length;
    if (cWarn) cWarn.innerText = VirtualConsole.entries.filter(e => e.level === "WARN").length;
    if (cErr) cErr.innerText = VirtualConsole.entries.filter(e => e.level === "ERR").length;
    if (!out) return;
    const filtered = VirtualConsole.entries.filter(e => {
      if (VirtualConsole.filter === "ALL") return true;
      if (VirtualConsole.filter === "LOG") return e.level === "LOG" || e.level === "INFO";
      return e.level === VirtualConsole.filter;
    });
    out.innerHTML = filtered.length === 0
      ? '<div style="color:#64748b; text-align:center; padding:12px;">No console messages.</div>'
      : filtered.map(e => {
          const cls = e.level === "ERR" ? "error" : (e.level === "WARN" ? "warn" : (e.level === "INFO" ? "info" : ""));
          const esc = e.msg.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          return `<div class="vcon-line ${cls}"><span style="color:#64748b;">[${e.ts}]</span> <b>[${e.level}]</b> ${esc}</div>`;
        }).join("");
    out.scrollTop = out.scrollHeight;
  }
  function openVirtualConsole() {
    if (gameState === "PLAYING") gamePaused = true;
    const m = document.getElementById("vConsoleModal");
    if (m) m.classList.remove("hidden");
    renderVirtualConsole();
  }
  function closeVirtualConsole() {
    const m = document.getElementById("vConsoleModal");
    if (m) m.classList.add("hidden");
    if (gameState === "PLAYING") gamePaused = false;
  }
  function setVConsoleFilter(f) {
    VirtualConsole.filter = f;
    ["ALL", "LOG", "WARN", "ERR"].forEach(k => {
      const btn = document.getElementById("vconTab" + k);
      if (btn) btn.classList.toggle("active", k === f);
    });
    renderVirtualConsole();
  }
  function clearVirtualConsole() { VirtualConsole.entries = []; renderVirtualConsole(); }
  function copyVirtualConsole() {
    const txt = VirtualConsole.entries.map(e => `[${e.ts}] [${e.level}] ${e.msg}`).join("\n");
    const ta = document.createElement("textarea");
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }
  function runVirtualConsoleEval() {
    const inp = document.getElementById("vConsoleEvalInput");
    if (!inp || !inp.value.trim()) return;
    const expr = inp.value.trim();
    inp.value = "";
    console.log("> " + expr);
    try {
      const res = (0, eval)(expr);
      console.info("<= " + VirtualConsole.formatArg(res));
    } catch (err) {
      console.error(err);
    }
  }

  // ============================================================
  // GLOBAL STATE
  // ============================================================


  let dmgSystemConfig = {
    smoothHp: true,
    dmgScale: true,
    critFx: true
  };
  function updateDamageSystemSettings() {
    const sHp = document.getElementById("smoothHpToggle");
    const dSc = document.getElementById("dmgScaleToggle");
    const cFx = document.getElementById("critFxToggle");
    dmgSystemConfig.smoothHp = sHp ? Boolean(sHp.checked) : true;
    dmgSystemConfig.dmgScale = dSc ? Boolean(dSc.checked) : true;
    dmgSystemConfig.critFx = cFx ? Boolean(cFx.checked) : true;
    try { localStorage.setItem("poolFighterDmgSys", JSON.stringify(dmgSystemConfig)); } catch (e) {}
  }
  function loadDamageSystemSettings() {
    try {
      const raw = localStorage.getItem("poolFighterDmgSys");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          dmgSystemConfig.smoothHp = parsed.smoothHp !== false;
          dmgSystemConfig.dmgScale = parsed.dmgScale !== false;
          dmgSystemConfig.critFx = parsed.critFx !== false;
        }
      }
    } catch (e) {}
    const sHp = document.getElementById("smoothHpToggle");
    const dSc = document.getElementById("dmgScaleToggle");
    const cFx = document.getElementById("critFxToggle");
    if (sHp) sHp.checked = dmgSystemConfig.smoothHp;
    if (dSc) dSc.checked = dmgSystemConfig.dmgScale;
    if (cFx) cFx.checked = dmgSystemConfig.critFx;
  }
  function runDamageSystemTrial() {
    enterSettingsPreviewStage();
    const s = balls[activeTurnIndex] || balls[0];
    if (!s) return;
    const baseX = s.x;
    const baseY = s.y - 20;
    setTimeout(() => { if (gameState === "PLAYING") spawnDamageNumberFX(baseX - 24, baseY, 2, false); }, 80);
    setTimeout(() => { if (gameState === "PLAYING") spawnDamageNumberFX(baseX + 24, baseY, 6, false); }, 240);
    setTimeout(() => { if (gameState === "PLAYING") spawnDamageNumberFX(baseX, baseY - 12, 8, true); }, 420);
    setTimeout(() => {
      if (gameState === "PLAYING") {
        spawnHealNumberFX(baseX, baseY + 6, 4);
        if (dmgSystemConfig.critFx) visualEffects.push(new VisualEffect(s.x, s.y, "HEAL"));
      }
    }, 640);
    setTimeout(() => { if (gameState === "PLAYING") finishSettingsPreviewIfActive(); }, 1650);
  }

  let gameState = "MENU";
  let gameFormat = "1v1";
  let isDebugMode = false;
  let cheatsEnabled = false;
  let isVsCpu = false;
  let isAiVsAi = false;
  let gamePaused = false;
  let screenShake = 0;
  let visualEffects = [];
  let floatingNumbers = [];
  let battleLogs = [];
  let chainSpinPending = false;
  let isMultiHitReSpin = false;
  let currentMultiHitStreak = 0;
  let statusViewIndex = 0;
  let pendingBattleMode = "1v1";
  let pdWheelEnabled = false;
  let pdWheelPos = "bottom-right";
  let pdWheelScale = 1.0;
  let pdSpinSpeed = 1.0;
  let debugTargetDefenderIndex = 1;
  let activeTurnIndex = 0;
  let turnCount = 1;
  let friendlyFireEnabled = false;
  let DEFAULT_ARENA_ZOOM = 0.72;
  let radarEnabled = false;
  let turnInProgress = false;
  let hitRegisteredThisTurn = false;
  let cpuState = { active: false, timer: 0 };
  let activeBonfires = [];
  let activeFlowerFields = [];
  let killAnimEnabled = true;
  let killAnimStyle = "RANDOM";
  let killAnimState = { active: false, style: "RING_OUT", timer: 0, impactDur: 0.16, slowMoDur: 1.35, victim: null, vx: 0, vy: 0, rot: 0, x: 0, y: 0, shards: [], slashAngle: 0, alpha: 1, bolts: [] };
  let ultAnimEnabled = true;
  let ultAnimStyle = "MIEYUN_BLOSSOM";
  let ultAnimState = { active: false, style: "MIEYUN_BLOSSOM", timer: 0, dur: 1.15, x: 0, y: 0, tx: 0, ty: 0, color: "#ffd700", name: "", ultTitle: "", particles: [], isScreenSpace: false };
  let isDragging = false;
  let isCancelled = false;
  let dragCurrent = { x: 0, y: 0 };
  let chargedDistance = 0;
  let lastFrameTime = performance.now();
  let isPanningCamera = false;
  let panStartScreen = { x: 0, y: 0 };
  let panStartCamera = { x: 0, y: 0 };
  let tempTeamSelections = { t1a: null, t1b: null, t2a: null, t2b: null };
  let activeSlotToPick = null;
  let v2PlayerCount = 4;
  let v2Selections = [null, null, null, null, null, null];
  let movementSystem = "PULL_AIM"; // "PULL_AIM" | "CLICK_MOVE"
  let previewSession = { active: false, returnToDebug: false, savedState: "MENU" };

  // ============================================================
  // AUDIO ENGINE
  // ============================================================
  const AudioEngine = {
    ctx: null,
    masterVolume: 1.0,
    noiseBuffer: null,
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      if (this.ctx && !this.noiseBuffer) {
        const len = this.ctx.sampleRate * 2;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }
    },
    _play(type, freqs, dur, vol) {
      if (this.masterVolume <= 0) return;
      this.init();
      if (!this.ctx || this.ctx.state !== "running") return;
      try {
        const scaledVol = Math.max(0.0001, vol * this.masterVolume);
        const now = this.ctx.currentTime;
        freqs.forEach((f, i) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = type;
          let t0 = now + i * 0.04;
          if (f && typeof f === "object") {
            if (f.delay !== undefined) t0 = now + f.delay;
            osc.frequency.setValueAtTime(f.from, t0);
            if (f.to) osc.frequency.exponentialRampToValueAtTime(f.to, t0 + dur);
          } else {
            osc.frequency.setValueAtTime(f, t0);
          }
          gain.gain.setValueAtTime(scaledVol, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t0);
          osc.stop(t0 + dur);
        });
      } catch (e) {}
    },
    playCue()         { this._play("triangle", [{from: 320, to: 70}], 0.08, 0.45); },
    playHit()         { this._play("sine",     [{from: 140, to: 45}], 0.12, 0.55); },
    playShieldBlock() { this._play("square",   [500], 0.15, 0.25); },
    playSoftBump()    { this._play("sine",     [220], 0.06, 0.2); },
    playTick()        { this._play("square",   [900], 0.025, 0.08); },
    playHeal()        { this._play("sine", [523.25, 659.25, 783.99], 0.25, 0.2); },
    playPoison()      { this._play("sawtooth", [{from: 180, to: 260}], 0.18, 0.18); },
    playUlt()         { this._play("triangle", [440, 554.37, 659.25, 880], 0.35, 0.25); },
    playCoinToss()    { this._play("sine", [800, 1100, 1400], 0.1, 0.15); },
    playDiamond()     { this._play("triangle", [660, 880, 1100], 0.15, 0.2); },
    playRevive()      { this._play("sine", [392, 523.25, 659.25, 783.99, 1046.5], 0.3, 0.35); },
    playWolfSummon()  { this._play("sawtooth", [{from: 120, to: 380}], 0.25, 0.3); },
    playCrit()        { this._play("triangle", [{from: 600, to: 1400}], 0.3, 0.45); },
    playKillImpact()  { this._play("sawtooth", [{from: 190, to: 32}, {from: 520, to: 90, delay: 0.05}], 0.42, 0.65); },
    playCoveStep(surface) {
      if (this.masterVolume <= 0) return;
      this.init();
      if (!this.ctx || this.ctx.state !== "running") return;
      try {
        const now = this.ctx.currentTime;
        const vol = 0.045 * this.masterVolume;
        if (surface === "water") {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(240 + Math.random() * 60, now);
          osc.frequency.exponentialRampToValueAtTime(95, now + 0.12);
          g.gain.setValueAtTime(vol, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
          osc.connect(g); g.connect(this.ctx.destination);
          osc.start(now); osc.stop(now + 0.14);
        } else if (this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const flt = this.ctx.createBiquadFilter();
          flt.type = surface === "sand" ? "highpass" : "bandpass";
          flt.frequency.value = surface === "sand" ? 1300 : 1900;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(vol * 0.8, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          src.connect(flt); flt.connect(g); g.connect(this.ctx.destination);
          src.start(now, Math.random() * 1.2, 0.09);
        }
      } catch (e) {}
    }
  };

  // ============================================================
  // CANVAS RESOLUTION
  // ============================================================
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  function syncCanvasResolution() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width > 10 ? rect.width : (window.innerWidth || 360);
    const h = rect.height > 10 ? rect.height : (window.innerHeight ? window.innerHeight - 190 : 620);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  window.addEventListener("resize", syncCanvasResolution);
  window.addEventListener("orientationchange", syncCanvasResolution);

  // ============================================================
  // THEME & COVE ATMOSPHERE
  // ============================================================
  let currentTheme = "dark";
  function setTheme(theme) {
    currentTheme = theme;
    if (theme === "light") document.body.classList.add("theme-light");
    else document.body.classList.remove("theme-light");
    try { localStorage.setItem("poolFighterTheme", theme); } catch (e) {}
    const t = document.getElementById("themeToggle");
    if (t) t.checked = (theme === "light");
  }
  function loadTheme() {
    let saved = "dark";
    try { saved = localStorage.getItem("poolFighterTheme") || "dark"; } catch (e) {}
    setTheme(saved);
  }

