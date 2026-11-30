  // ============================================================
  // VISUAL FX & FLOATING NUMBERS
  // ============================================================
  let minorMoveFX = [];
  function spawnMinorMoveFX(x, y, kind, color = "#ffffff", tx = null, ty = null) {
    minorMoveFX.push({ x, y, tx: tx !== null ? tx : x, ty: ty !== null ? ty : y, kind, color, life: 1.0, dur: 0.45 });
    if (minorMoveFX.length > 40) minorMoveFX.shift();
  }
  function updateAndDrawMinorMoveFX(dt) {
    for (let i = minorMoveFX.length - 1; i >= 0; i--) {
      const m = minorMoveFX[i];
      m.life -= dt / (m.dur || 0.45);
      if (m.life <= 0) { minorMoveFX.splice(i, 1); continue; }
      const p = 1 - Math.max(0, m.life);
      ctx.save();
      ctx.globalAlpha = Math.max(0, m.life * 0.85);
      if (m.kind === "SLASH" || m.kind === "BLAST") {
        const r = 14 + p * 26;
        ctx.strokeStyle = m.color || "#fb7185";
        ctx.lineWidth = 2.5 * (1 - p * 0.5);
        ctx.beginPath(); ctx.arc(m.x, m.y, r, -0.8, 0.9); ctx.stroke();
        if (m.kind === "BLAST" && (m.tx !== m.x || m.ty !== m.y)) {
          ctx.strokeStyle = "rgba(251, 113, 133, 0.65)";
          ctx.lineWidth = 1.8;
          ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.tx, m.ty); ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(m.tx, m.ty, 10 + p * 18, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (m.kind === "HEAL") {
        ctx.strokeStyle = "#22c55e"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(m.x, m.y - p * 10, 10 + p * 22, 0, Math.PI * 2); ctx.stroke();
      } else if (m.kind === "DOT") {
        ctx.strokeStyle = "#3b82f6"; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(m.x, m.y, 12 + p * 20, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      } else if (m.kind === "MULTI") {
        const r = 14 + p * 24;
        ctx.strokeStyle = "#f97316"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(m.x, m.y, r, 0.2, 1.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(m.x, m.y, r + 5, -1.4, -0.1); ctx.stroke();
      } else if (m.kind === "MISS") {
        ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(m.x, m.y, 10 + p * 16, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  const PARTICLE_COLORS = { HEAL:"#22c55e", DOT:"#3b82f6", BUFF:"#ef4444", MULTI:"#f97316", PURPLE_CHARGE:"#a855f7", COIN_CHARGE:"#eab308", BLOSSOM:"#ec4899", SHIELD:"#06b6d4", RUBBLE:"#94a3b8", WOOD:"#b45309", DIAMOND:"#f472b6", CRIT:"#ffd700" };

  class VisualEffect {
    constructor(x, y, type) {
      this.x = x; this.y = y; this.type = type;
      this.life = 1.0; this.particles = [];
      const count = type === "SPARKS" ? 18 : type === "CRIT" ? 24 : 12;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = type === "SPARKS" ? (Math.random() * 4.5 + 1.5) : type === "CRIT" ? (Math.random() * 6 + 2) : (Math.random() * 2.5 + 0.5);
        this.particles.push({ x: 0, y: 0, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - (type === "BUFF" ? 1.5 : 0), size: Math.random() * 3 + 1.8 });
      }
    }
    update(dt) { this.life -= dt * (this.type === "SPARKS" ? 3.0 : 2.0); this.particles.forEach(p => { p.x += p.vx; p.y += p.vy; }); }
    draw() {
      ctx.save(); ctx.globalAlpha = Math.max(0, this.life);
      this.particles.forEach(p => {
        ctx.beginPath(); ctx.arc(this.x + p.x, this.y + p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = this.type === "SPARKS" ? (Math.random() > 0.4 ? "#ffd700" : "#ffffff") : this.type === "CRIT" ? (Math.random() > 0.3 ? "#ffd700" : "#fff7cc") : (PARTICLE_COLORS[this.type] || "#ffffff");
        ctx.fill();
      });
      ctx.restore();
    }
  }

  class FloatingNumber {
    constructor(x, y, text, color, isBig = false, vy = -1.05, isBelow = false, opts = {}) {
      this.x = x;
      this.y = y;
      this.text = String(text);
      this.color = color || "#ffffff";
      this.isBig = isBig;
      this.life = 1.25;
      this.scale = opts.customScale || (isBig ? 1.32 : 1.02);
      this.vy = vy;
      this.vx = opts.vx || 0;
      this.isBelow = isBelow;
      this.isCritShake = Boolean(opts.isCritShake && dmgSystemConfig.critFx);
      this.age = 0;
    }
    update(dt) {
      const step = Math.min(2, Math.max(0.4, dt * 60));
      this.age += dt;
      this.x += this.vx * step;
      this.vx *= Math.pow(0.90, step);
      this.y += this.vy * step;
      this.vy *= Math.pow(0.96, step);
      this.life -= dt * 0.92;
    }
    draw() {
      if (this.life <= 0) return;
      ctx.save();
      // Genshin Impact style: snappy pop-in bounce, crisp translucent drop shadow, NO heavy black outline!
      const popT = Math.min(1, this.age / 0.14);
      const popScale = popT < 1 ? (0.68 + Math.sin(popT * Math.PI * 0.72) * 0.44) : 1.0;
      const alpha = this.life > 0.35 ? 1.0 : Math.max(0, this.life / 0.35);
      ctx.globalAlpha = alpha;

      let jx = 0, jy = 0;
      if (this.isCritShake && this.age < 0.28) {
        const decay = 1 - this.age / 0.28;
        jx = Math.sin(this.age * 68) * 2.8 * decay;
        jy = Math.cos(this.age * 58) * 1.4 * decay;
      }

      const fontSize = Math.max(13, Math.round(17 * this.scale * popScale));
      ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = this.color;
      ctx.fillText(this.text, this.x + jx, this.y + jy);
      ctx.restore();
    }
  }

  function computeDamageScale(amount, isCrit) {
    if (!dmgSystemConfig.dmgScale) return isCrit ? 1.32 : 1.05;
    const amt = Math.max(1, Number(amount) || 1);
    let base = 0.88;
    if (amt <= 2) base = 0.86 + (amt - 1) * 0.10;
    else if (amt <= 5) base = 1.04 + (amt - 3) * 0.14;
    else base = Math.min(1.85, 1.42 + (amt - 6) * 0.11);
    return isCrit ? base * 1.24 : base;
  }

  function spawnDamageNumberFX(x, y, amount, isCrit = false, fxType = null) {
    const val = Math.max(1, Math.round(Number(amount) || 1));
    if (fxType && dmgSystemConfig.critFx) visualEffects.push(new VisualEffect(x, y, isCrit ? "CRIT" : fxType));
    // Clean Genshin-style numeric display: white for normal, vibrant orange for critical, no emoji on damage
    const label = `${val}`;
    const color = isCrit ? "#ff8c1a" : "#ffffff";
    const scale = computeDamageScale(val, isCrit);

    // Sorted radial-fan slot assignment so rapid hits stack and spread cleanly without overlap
    const nearby = floatingNumbers.filter(fn => fn.life > 0.32 && Math.hypot(fn.x - x, fn.y - y) < 88);
    const slot = nearby.length;
    const fanAngles = [0, -0.42, 0.42, -0.78, 0.78, -1.05, 1.05];
    const ang = fanAngles[slot % fanAngles.length];
    const tier = Math.floor(slot / 3);
    const spreadDist = dmgSystemConfig.dmgScale ? Math.sin(ang) * (22 + tier * 10) : 0;
    const vx = dmgSystemConfig.dmgScale ? Math.sin(ang) * 1.35 : 0;
    const spawnX = x + spreadDist;
    const spawnY = y - 24 - tier * 18 - Math.abs(Math.sin(ang)) * 6;

    floatingNumbers.push(new FloatingNumber(spawnX, spawnY, label, color, isCrit || val >= 6, -1.05, false, {
      customScale: scale,
      vx,
      isCritShake: isCrit
    }));
  }

  function spawnHealNumberFX(x, y, amount) {
    const val = Math.max(1, Math.round(Number(amount) || 1));
    const nearby = floatingNumbers.filter(fn => fn.life > 0.32 && Math.hypot(fn.x - x, fn.y - y) < 88);
    const slot = nearby.length;
    const spreadDir = slot % 2 === 0 ? 1 : -1;
    const tier = Math.ceil(slot / 2);
    const spawnX = x + spreadDir * Math.min(30, tier * 14);
    const spawnY = y - 24 - tier * 17;
    floatingNumbers.push(new FloatingNumber(spawnX, spawnY, `+${val} 💚`, "#4ade80", val >= 4, -0.96, false, {
      customScale: computeDamageScale(val, false)
    }));
  }

  function spawnHitFX(x, y, type, text, color, isBig = false, isBelow = false) {
    if (type && dmgSystemConfig.critFx) visualEffects.push(new VisualEffect(x, y, type));
    if (text) {
      const str = String(text);
      const dmgMatch = str.match(/^-(\d+)/);
      if (dmgMatch && !str.includes("💚")) {
        const dmgAmt = parseInt(dmgMatch[1], 10);
        const isCrit = str.includes("✨") || color === "#f97316" || color === "#ffd700";
        spawnDamageNumberFX(x, y, dmgAmt, isCrit, null);
        return;
      }
      const healMatch = str.match(/^\+(\d+)/);
      if (healMatch && (color === "#22c55e" || str.includes("💚") || type === "HEAL")) {
        spawnHealNumberFX(x, y, parseInt(healMatch[1], 10));
        return;
      }

      const baseOy = isBelow ? 26 : -22;
      const vy = isBelow ? 0.75 : -1.05;
      let spawnY = y + baseOy;
      const step = isBelow ? 22 : -22;
      let guard = 0;
      while (guard < 8 && floatingNumbers.some(fn => fn.life > 0.25 && Math.abs(fn.x - x) < 52 && Math.abs(fn.y - spawnY) < 20)) {
        spawnY += step;
        guard++;
      }
      floatingNumbers.push(new FloatingNumber(x, spawnY, str, color, isBig, vy, isBelow));
    }
  }

  function flashAbility(text) {
    const anchor = document.getElementById("abilityFlashAnchor"); if (!anchor) return;
    const activeCount = anchor.querySelectorAll(".ability-flash").length;
    const el = document.createElement("div");
    el.className = "ability-flash";
    el.style.top = `calc(18% + ${activeCount * 22}px)`;
    el.innerText = text;
    anchor.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1600);
  }

  // ============================================================
  // SLOW-MOTION KILL & SIGNATURE ULTIMATE ANIMATIONS
  // ============================================================
  function updateMovementSystem(val) {
    movementSystem = (val === "CLICK_MOVE") ? "CLICK_MOVE" : "PULL_AIM";
    try { localStorage.setItem("poolFighterMoveSystem", movementSystem); } catch (e) {}
    const sel = document.getElementById("movementSystemSelect");
    if (sel) sel.value = movementSystem;
    if (gameState === "PLAYING") {
      setStatus(movementSystem === "CLICK_MOVE"
        ? "👆 Tap anywhere on Cove to move!"
        : "🎯 Pull fighter to aim & advance!");
    }
  }
  function loadMovementSystem() {
    try {
      const saved = localStorage.getItem("poolFighterMoveSystem");
      if (saved === "CLICK_MOVE" || saved === "PULL_AIM") movementSystem = saved;
    } catch (e) {}
    const sel = document.getElementById("movementSystemSelect");
    if (sel) sel.value = movementSystem;
  }

  const KILL_ANIM_STYLES = [
    "RING_OUT", "CRIMSON_SLASH", "METEOR_SMASH", "BLACK_HOLE", "LIGHTNING_SMITE",
    "SHATTER_FREEZE", "INK_DISSOLVE", "PETAL_SCATTER", "TIDE_SWIRL", "SOUL_ASCENSION"
  ];

  function updateKillAnimEnabled(checked) {
    killAnimEnabled = Boolean(checked);
    try { localStorage.setItem("poolFighterKillAnim", killAnimEnabled ? "1" : "0"); } catch (e) {}
  }
  function updateKillAnimStyle(val) {
    killAnimStyle = val || "RANDOM";
    try { localStorage.setItem("poolFighterKillStyle", killAnimStyle); } catch (e) {}
  }
  function loadKillAnimSettings() {
    try {
      const en = localStorage.getItem("poolFighterKillAnim");
      if (en !== null) killAnimEnabled = (en === "1");
      const st = localStorage.getItem("poolFighterKillStyle");
      if (st) killAnimStyle = st;
    } catch (e) {}
    const tog = document.getElementById("killAnimToggle");
    const sel = document.getElementById("killAnimStyleSelect");
    if (tog) tog.checked = killAnimEnabled;
    if (sel) sel.value = killAnimStyle;
  }

  function finishSettingsPreviewIfActive() {
    if (!previewSession.active) return;
    const wasDebug = previewSession.returnToDebug;
    const prevState = previewSession.savedState;
    previewSession.active = false;
    previewSession.returnToDebug = false;
    gamePaused = false;
    if (prevState === "MENU") {
      gameState = "MENU";
      const sm = document.getElementById("settingsMenu");
      const dh = document.getElementById("debugHubModal");
      if (wasDebug && dh) dh.classList.remove("hidden");
      else if (sm) sm.classList.remove("hidden");
    } else if (wasDebug) {
      gamePaused = true;
      const dh = document.getElementById("debugHubModal");
      if (dh) dh.classList.remove("hidden");
    }
  }

  function enterSettingsPreviewStage() {
    const wasInMenu = (gameState === "MENU");
    previewSession.active = true;
    previewSession.returnToDebug = true;
    previewSession.savedState = wasInMenu ? "MENU" : "PLAYING";
    ["settingsMenu", "debugHubModal", "mainMenu"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add("hidden");
    });
    if (wasInMenu) {
      gameState = "PLAYING";
      syncCanvasResolution();
      const s = balls[activeTurnIndex] || balls[0];
      if (s) {
        if (s.hp <= 0) s.hp = s.maxHp || 10;
        camera.isOverview = false;
        camera.focusOn(s.x, s.y, Math.min(1.0, DEFAULT_ARENA_ZOOM + 0.14));
      }
    }
    gamePaused = false;
  }

  function drawSumiStickFigurePose(c, charId, fallbackColor, opts = {}) {
    const ch = CHARACTERS.find(x => x.id === charId) || CHARACTERS[0];
    const prof = SUMI_PROFILES[ch.id] || {
      tunic: fallbackColor || ch.color || "#2ec4b6",
      sash: "#ffd166",
      skin: "#f7d6bf",
      hair: "#1f2421",
      hat: "none",
      accent: "#ffd166"
    };
    const pose = opts.pose || "IDLE"; // IDLE, COLLAPSE, SLASH_SPLIT, CRUMPLE, VORTEX, SHOCK, SHATTER, INK, PETAL, WHIRLPOOL, ASCEND
    const p = Math.max(0, Math.min(1, opts.progress || 0));
    const inImpact = Boolean(opts.inImpact);
    const facing = opts.facing || 0;
    const dirX = Math.cos(facing) >= 0 ? 1 : -1;

    c.save();

    if (pose === "SHOCK") {
      // Electrocution X-ray flicker pose
      const jitterX = (Math.random() - 0.5) * 6;
      const jitterY = (Math.random() - 0.5) * 4;
      c.translate(jitterX, jitterY);
      const isBone = Math.floor(p * 26) % 2 === 0;
      const strokeCol = isBone ? "#e0f2fe" : "#0f172a";
      const fillTunic = isBone ? "#38bdf8" : prof.tunic;
      const fillSkin = isBone ? "#ffffff" : prof.skin;

      // Flailing limbs
      c.strokeStyle = strokeCol;
      c.lineWidth = 3.8;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-3.5, -14); c.lineTo(-9, -3);
      c.moveTo(3.5, -14); c.lineTo(9, -3);
      c.moveTo(-7.5, -27); c.lineTo(-15, -35);
      c.moveTo(7.5, -27); c.lineTo(15, -35);
      c.stroke();

      c.fillStyle = fillTunic;
      c.beginPath();
      c.moveTo(-7.5, -28); c.lineTo(-8.5, -13); c.lineTo(8.5, -13); c.lineTo(7.5, -28);
      c.closePath(); c.fill(); c.stroke();

      c.fillStyle = fillSkin;
      c.beginPath(); c.arc(0, -36.5, 8.8, 0, Math.PI * 2); c.fill(); c.stroke();

      // X eyes
      c.strokeStyle = "#0f172a";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-4, -37.5); c.lineTo(-1.5, -35); c.moveTo(-1.5, -37.5); c.lineTo(-4, -35);
      c.moveTo(1.5, -37.5); c.lineTo(4, -35); c.moveTo(4, -37.5); c.lineTo(1.5, -35);
      c.stroke();
      c.restore();
      return;
    }

    if (pose === "SLASH_SPLIT") {
      // Stick figure cleanly bisected into upper & lower halves drifting apart
      const sep = p * 18;
      const tilt = p * 0.45 * dirX;

      // Lower half (legs + waist)
      c.save();
      c.translate(-dirX * sep * 0.4, sep * 0.35);
      c.rotate(-tilt * 0.5);
      c.strokeStyle = "#14181d";
      c.lineWidth = 3.8;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-3.5, -14); c.lineTo(-5, -2);
      c.moveTo(3.5, -14); c.lineTo(5, -2);
      c.stroke();
      c.fillStyle = inImpact ? "#ffffff" : prof.tunic;
      c.beginPath();
      c.moveTo(-8.2, -20); c.lineTo(-8.6, -13); c.lineTo(8.6, -13); c.lineTo(8.2, -20);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = prof.sash;
      c.fillRect(-8.0, -19.5, 16.0, 2.8);
      c.restore();

      // Upper half (chest, arms, head)
      c.save();
      c.translate(dirX * sep * 0.85, -sep * 0.55);
      c.rotate(tilt);
      c.strokeStyle = "#14181d";
      c.lineWidth = 3.6;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-7.5, -27); c.lineTo(-13, -19);
      c.moveTo(7.5, -27); c.lineTo(13, -19);
      c.stroke();
      c.fillStyle = inImpact ? "#ffffff" : prof.tunic;
      c.beginPath();
      c.moveTo(-7.5, -28); c.lineTo(-8.2, -20); c.lineTo(8.2, -20); c.lineTo(7.5, -28);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = inImpact ? "#ffffff" : prof.skin;
      c.beginPath(); c.arc(0, -36.5, 8.8, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = prof.hair;
      c.beginPath(); c.arc(0, -38, 9.0, Math.PI * 1.05, Math.PI * 1.95); c.fill();
      c.restore();
      c.restore();
      return;
    }

    if (pose === "COLLAPSE" || pose === "RING_OUT") {
      // Dramatic knockback tumble / ground collapse of stick figure
      const fallAngle = (pose === "COLLAPSE")
        ? Math.min(Math.PI * 0.52, p * Math.PI * 0.85) * dirX
        : p * 11 * dirX;
      const dropY = (pose === "COLLAPSE") ? Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5) * 6 : 0;
      c.translate(0, dropY);
      c.rotate(fallAngle);
    } else if (pose === "CRUMPLE") {
      // Squashed downward into the ground
      const sqY = Math.max(0.28, 1 - p * 0.72);
      const sqX = 1 + p * 0.55;
      c.scale(sqX, sqY);
    } else if (pose === "VORTEX" || pose === "WHIRLPOOL") {
      // Spiral inward & stretch into vortex
      const shrink = Math.max(0.08, 1 - p * 0.92);
      c.rotate(p * 14);
      c.scale(shrink, shrink);
    } else if (pose === "ASCEND") {
      // Peaceful floating upward pose with arms relaxed
      c.translate(0, -p * 12);
      c.rotate(Math.sin(p * 6) * 0.08);
    }

    // Standard Sumi-e stick figure body
    const limbSpread = (pose === "COLLAPSE" || pose === "RING_OUT") ? 6.5 : 3.8;
    const armRaise = (pose === "ASCEND") ? -24 : (pose === "COLLAPSE" || pose === "RING_OUT" ? -33 : -17.5);

    // Legs
    c.strokeStyle = inImpact ? "#ffffff" : "#14181d";
    c.lineWidth = 3.8;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-3.4, -14); c.lineTo(-limbSpread, -2);
    c.moveTo(3.4, -14); c.lineTo(limbSpread, -2);
    c.stroke();

    // Feet
    c.fillStyle = inImpact ? "#ffffff" : "#14181d";
    c.beginPath();
    c.ellipse(-limbSpread, -1.5, 3.2, 1.9, 0, 0, Math.PI * 2);
    c.ellipse(limbSpread, -1.5, 3.2, 1.9, 0, 0, Math.PI * 2);
    c.fill();

    // Tunic
    c.fillStyle = inImpact ? "#ffffff" : prof.tunic;
    c.strokeStyle = inImpact ? "#ffffff" : "#14181d";
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-7.5, -28);
    c.quadraticCurveTo(-9.5, -18, -8.5, -13);
    c.lineTo(8.5, -13);
    c.quadraticCurveTo(9.5, -18, 7.5, -28);
    c.closePath();
    c.fill();
    c.stroke();

    // Sash
    c.fillStyle = inImpact ? "#ffffff" : prof.sash;
    c.fillRect(-7.6, -19.5, 15.2, 3.2);

    // Arms
    c.strokeStyle = inImpact ? "#ffffff" : "#14181d";
    c.lineWidth = 3.6;
    c.beginPath();
    c.moveTo(-7.8, -27); c.lineTo(-11.5, armRaise);
    c.moveTo(7.8, -27); c.lineTo(11.5, armRaise);
    c.stroke();

    // Head
    const headY = -36.5;
    c.fillStyle = inImpact ? "#ffffff" : prof.skin;
    c.strokeStyle = inImpact ? "#ffffff" : "#14181d";
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(0, headY, 8.8, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Hair
    c.fillStyle = inImpact ? "#ffffff" : prof.hair;
    c.beginPath();
    c.arc(0, headY - 1.5, 9.0, Math.PI * 1.05, Math.PI * 1.95);
    c.fill();
    c.stroke();

    // KO X-Eyes
    if (!inImpact) {
      c.strokeStyle = "#14181d";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(-3.8, headY - 0.8); c.lineTo(-1.4, headY + 1.6);
      c.moveTo(-1.4, headY - 0.8); c.lineTo(-3.8, headY + 1.6);
      c.moveTo(1.4, headY - 0.8); c.lineTo(3.8, headY + 1.6);
      c.moveTo(3.8, headY - 0.8); c.lineTo(1.4, headY + 1.6);
      c.stroke();
    }

    c.restore();
  }

  function startKillAnimation(victim) {
    if (!killAnimEnabled || !victim) return;
    const _killerCheck = (victim.lastAttacker ? balls.find(x => x.slotKey === victim.lastAttacker) : null) || balls[activeTurnIndex];
    const isIgniusKill = Boolean(_killerCheck && _killerCheck.character && _killerCheck.character.id === "ignius");
    const chosen = isIgniusKill
      ? "IGNIUS_FLAME_ENGULF"
      : ((killAnimStyle === "RANDOM")
          ? KILL_ANIM_STYLES[Math.floor(Math.random() * KILL_ANIM_STYLES.length)]
          : killAnimStyle);
    const killer = (victim.lastAttacker ? balls.find(x => x.slotKey === victim.lastAttacker) : null) || balls[activeTurnIndex];
    let dx = 0, dy = -1;
    if (killer && killer !== victim) {
      const rawDx = victim.x - killer.x, rawDy = victim.y - killer.y;
      const mag = Math.hypot(rawDx, rawDy);
      if (mag > 0.01) { dx = rawDx / mag; dy = rawDy / mag; }
    }
    const shards = [];
    const count = (chosen === "PETAL_SCATTER" || chosen === "INK_DISSOLVE") ? 32 : 24;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = (chosen === "BLACK_HOLE" || chosen === "TIDE_SWIRL")
        ? (240 + Math.random() * 140)
        : (140 + Math.random() * 260);
      const startDist = (chosen === "BLACK_HOLE" || chosen === "TIDE_SWIRL")
        ? (85 + Math.random() * 55)
        : (chosen === "SOUL_ASCENSION" ? Math.random() * 22 : 0);

      let col = victim.color;
      if (chosen === "SHATTER_FREEZE") col = i % 2 === 0 ? "#38bdf8" : "#e0f2fe";
      else if (chosen === "INK_DISSOLVE") col = i % 3 === 0 ? "#0f172a" : (i % 2 === 0 ? "#334155" : "#94a3b8");
      else if (chosen === "PETAL_SCATTER") col = i % 3 === 0 ? "#ff85a1" : (i % 2 === 0 ? "#ffc2d1" : "#fff0f3");
      else if (chosen === "TIDE_SWIRL") col = i % 3 === 0 ? "#00b4d8" : (i % 2 === 0 ? "#90e0ef" : "#ffffff");
      else if (chosen === "SOUL_ASCENSION") col = i % 2 === 0 ? "#ffd700" : "#fef08a";
      else col = i % 3 === 0 ? "#ffd700" : (i % 2 === 0 ? "#f43f5e" : victim.color);

      shards.push({
        x: victim.x + Math.cos(ang) * startDist,
        y: victim.y - 18 + Math.sin(ang) * startDist,
        vx: (chosen === "BLACK_HOLE" || chosen === "TIDE_SWIRL") ? -Math.cos(ang) * spd : Math.cos(ang) * spd,
        vy: (chosen === "BLACK_HOLE" || chosen === "TIDE_SWIRL") ? -Math.sin(ang) * spd : Math.sin(ang) * spd,
        ang,
        orbitR: startDist || (14 + Math.random() * 34),
        size: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        rotSpd: (Math.random() - 0.5) * 14,
        color: col
      });
    }
    const bolts = [];
    if (chosen === "LIGHTNING_SMITE") {
      for (let b = 0; b < 3; b++) {
        const pts = [{ x: victim.x + (b - 1) * 55, y: victim.y - 260 }];
        for (let s = 1; s <= 6; s++) {
          const t = s / 6;
          pts.push({ x: pts[0].x * (1 - t) + victim.x * t + (s < 6 ? (Math.random() - 0.5) * 44 : 0), y: pts[0].y * (1 - t) + victim.y * t });
        }
        bolts.push(pts);
      }
    }
    killAnimState = {
      active: true, style: chosen, timer: 0, impactDur: 0.16, slowMoDur: 1.35, victim,
      charId: (victim.character && victim.character.id) ? victim.character.id : "mieyun",
      facing: victim.facing || Math.atan2(dy, dx),
      x: victim.x, y: victim.y, startY: victim.y, radius: victim.radius, color: victim.color, name: victim.name, team: victim.team,
      vx: dx * 1150, vy: dy * 1150, rot: 0, slashAngle: Math.atan2(dy, dx) + Math.PI / 4,
      shards, bolts, trail: [], alpha: 1
    };
    screenShake = 16;
    AudioEngine.playKillImpact();
    if (!camera.isOverview) {
      camera.isManualPan = false;
      camera.focusOn(victim.x, victim.y, Math.min(1.0, DEFAULT_ARENA_ZOOM + 0.16));
    }
  }

  function updateKillAnimation(realDt) {
    if (!killAnimState.active) return;
    killAnimState.timer += realDt;
    const totalDur = killAnimState.impactDur + killAnimState.slowMoDur;
    const inImpact = killAnimState.timer <= killAnimState.impactDur;
    const simDt = inImpact ? 0 : realDt * 0.24;

    if (!inImpact) {
      const progress = Math.min(1, (killAnimState.timer - killAnimState.impactDur) / killAnimState.slowMoDur);
      if (killAnimState.style === "RING_OUT") {
        killAnimState.trail.push({ x: killAnimState.x, y: killAnimState.y, alpha: 0.65 });
        if (killAnimState.trail.length > 10) killAnimState.trail.shift();
        killAnimState.x += killAnimState.vx * simDt;
        killAnimState.y += killAnimState.vy * simDt;
      } else if (killAnimState.style === "SOUL_ASCENSION") {
        killAnimState.y -= 210 * simDt;
        killAnimState.alpha = Math.max(0, 1 - progress * 1.05);
      } else if (killAnimState.style === "TIDE_SWIRL") {
        killAnimState.rot += 22 * simDt;
        killAnimState.alpha = Math.max(0, 1 - progress * 1.15);
      } else if (killAnimState.style === "SHATTER_FREEZE") {
        killAnimState.alpha = Math.max(0, 1 - progress * 1.6);
      } else {
        killAnimState.alpha = Math.max(0, 1 - progress * 1.12);
      }

      killAnimState.shards.forEach(s => {
        if (killAnimState.style === "TIDE_SWIRL") {
          s.ang += 14 * simDt;
          s.orbitR = Math.max(2, s.orbitR - 95 * simDt);
          s.x = killAnimState.x + Math.cos(s.ang) * s.orbitR;
          s.y = (killAnimState.y - 16) + Math.sin(s.ang) * s.orbitR * 0.65;
        } else if (killAnimState.style === "PETAL_SCATTER") {
          s.x += (s.vx * 0.65 + Math.sin(killAnimState.timer * 10 + s.ang) * 70) * simDt;
          s.y += (s.vy * 0.55 - 65) * simDt;
          s.rot += s.rotSpd * simDt;
        } else if (killAnimState.style === "INK_DISSOLVE") {
          s.x += s.vx * 0.45 * simDt;
          s.y += (s.vy * 0.45 - 95) * simDt;
          s.size += 5.5 * simDt;
        } else if (killAnimState.style === "SOUL_ASCENSION") {
          s.ang += 8 * simDt;
          s.x = killAnimState.x + Math.cos(s.ang) * s.orbitR;
          s.y += -260 * simDt;
        } else {
          s.x += s.vx * simDt;
          s.y += s.vy * simDt;
          s.rot += s.rotSpd * simDt;
        }
      });
    }

    if (killAnimState.timer >= totalDur) {
      killAnimState.active = false;
      ultAnimState.active = false;
      fireDragons = fireDragons.filter(d => !d.isPreview);
      activeSkyDragonStrikes = [];
      dragonDeathAnims = [];
      dragonDiveAnims = [];
      activeSkyDragonFireballs = [];
    dragonDeathAnims = [];
    dragonDiveAnims = [];
    activeSkyDragonFireballs = [];
      killAnimState.victim = null;
      if (!camera.isOverview) camera.targetZoom = _formatZoom();
      if (previewSession.active) {
        finishSettingsPreviewIfActive();
      } else {
        checkGameOver();
      }
    }
  }

  function drawKillAnimationWorld() {
    if (!killAnimState.active) return;
    const k = killAnimState;
    const inImpact = k.timer <= k.impactDur;
    const progress = Math.max(0, Math.min(1, (k.timer - k.impactDur) / k.slowMoDur));
    ctx.save();

    if (k.style === "CRIMSON_SLASH") {
      const slashLen = 190 + progress * 90;
      ctx.save(); ctx.translate(k.x, k.y - 18); ctx.rotate(k.slashAngle);
      ctx.beginPath(); ctx.moveTo(-slashLen, 0); ctx.lineTo(slashLen, 0);
      ctx.strokeStyle = inImpact ? "#ffffff" : "#f43f5e"; ctx.lineWidth = inImpact ? 14 : Math.max(2, (1 - progress) * 10); ctx.stroke();
      ctx.restore();
    } else if (k.style === "METEOR_SMASH") {
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        ctx.save(); ctx.globalAlpha = Math.max(0, (1 - progress) * (0.8 - rIdx * 0.2));
        ctx.beginPath(); ctx.arc(k.x, k.y, k.radius + progress * 180 + rIdx * 28, 0, Math.PI * 2);
        ctx.strokeStyle = inImpact ? "#ffffff" : (rIdx === 0 ? "#ffd700" : "#ef4444");
        ctx.lineWidth = 4 - rIdx; ctx.stroke(); ctx.restore();
      }
    } else if (k.style === "LIGHTNING_SMITE") {
      (k.bolts || []).forEach((pts, bIdx) => {
        ctx.save(); ctx.globalAlpha = Math.max(0, 1 - progress * 0.95);
        ctx.beginPath(); pts.forEach((pt, idx) => { if (idx === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
        ctx.strokeStyle = bIdx === 1 ? "#ffd700" : "#38bdf8"; ctx.lineWidth = bIdx === 1 ? 5 : 2.5; ctx.stroke(); ctx.restore();
      });
    } else if (k.style === "INK_DISSOLVE") {
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - progress) * 0.85);
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 6 * (1 - progress * 0.6);
      ctx.beginPath();
      ctx.arc(k.x, k.y - 12, k.radius + progress * 75, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (k.style === "TIDE_SWIRL") {
      for (let w = 0; w < 3; w++) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - progress) * 0.8);
        ctx.strokeStyle = w === 0 ? "#ffffff" : "#38bdf8";
        ctx.lineWidth = 3 - w * 0.6;
        const rx = Math.max(6, (k.radius + 36 - progress * 28) * (1 - w * 0.22));
        ctx.beginPath();
        ctx.ellipse(k.x, k.y, rx, rx * 0.58, k.rot + w, 0, Math.PI * 1.7);
        ctx.stroke();
        ctx.restore();
      }
    } else if (k.style === "SOUL_ASCENSION") {
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - progress) * 0.65);
      const beamGrad = ctx.createLinearGradient(k.x, k.startY + 12, k.x, k.startY - 190);
      beamGrad.addColorStop(0, "rgba(255, 215, 0, 0.75)");
      beamGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = beamGrad;
      ctx.fillRect(k.x - 16 * (1 - progress * 0.4), k.startY - 190, 32 * (1 - progress * 0.4), 202);
      ctx.restore();
    }

    // Ring-out afterimage trail of the stick figure
    if (k.style === "RING_OUT" && k.trail) {
      k.trail.forEach((tr, ti) => {
        ctx.save();
        ctx.globalAlpha = (ti / k.trail.length) * 0.35;
        ctx.translate(tr.x, tr.y);
        drawSumiStickFigurePose(ctx, k.charId, k.color, { pose: "RING_OUT", progress: progress * (ti / k.trail.length), facing: k.facing });
        ctx.restore();
      });
    }

    // Map Death Animation style to Stick Figure pose
    const styleToPose = {
      RING_OUT: "RING_OUT",
      CRIMSON_SLASH: "SLASH_SPLIT",
      METEOR_SMASH: "CRUMPLE",
      BLACK_HOLE: "VORTEX",
      LIGHTNING_SMITE: "SHOCK",
      SHATTER_FREEZE: "COLLAPSE",
      INK_DISSOLVE: "COLLAPSE",
      PETAL_SCATTER: "COLLAPSE",
      TIDE_SWIRL: "WHIRLPOOL",
      SOUL_ASCENSION: "ASCEND"
    };

    if (k.alpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = k.alpha;
      ctx.translate(k.x, k.y);
      drawSumiStickFigurePose(ctx, k.charId, k.color, {
        pose: styleToPose[k.style] || "COLLAPSE",
        progress,
        inImpact,
        facing: k.facing
      });
      ctx.restore();
    }

    // Particle shards / petals / ink drops
    k.shards.forEach(s => {
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - progress * 0.9);
      ctx.translate(s.x, s.y); ctx.rotate(s.rot);
      ctx.fillStyle = inImpact ? "#ffffff" : s.color;
      if (k.style === "PETAL_SCATTER") {
        ctx.beginPath();
        ctx.ellipse(0, 0, s.size * 0.85, s.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (k.style === "INK_DISSOLVE" || k.style === "TIDE_SWIRL") {
        ctx.beginPath();
        ctx.arc(0, 0, s.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-s.size / 2, -s.size / 2, s.size, s.size * 0.65);
      }
      ctx.restore();
    });

    if (k.style === "IGNIUS_FLAME_ENGULF") {
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, 1 - progress * 0.75);
      const flamePulse = 0.85 + 0.25 * Math.sin(k.timer * 24);
      const grad = ctx.createRadialGradient(k.x, k.y - 18, 4, k.x, k.y - 18, 42 * flamePulse);
      grad.addColorStop(0, "rgba(254, 249, 195, 0.92)");
      grad.addColorStop(0.45, "rgba(249, 115, 22, 0.80)");
      grad.addColorStop(1, "rgba(185, 28, 28, 0.0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(k.x, k.y - 18, 42 * flamePulse, 0, Math.PI * 2);
      ctx.fill();

      const flameEmojis = ["🔥", "🌋", "✨", "🔥", "💥"];
      for (let fe = 0; fe < 7; fe++) {
        const ang = (fe / 7) * Math.PI * 2 + k.timer * 4.5;
        const rad = 14 + progress * 24;
        ctx.font = `${Math.round(16 * (1 - progress * 0.35))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(flameEmojis[fe % flameEmojis.length], k.x + Math.cos(ang) * rad, k.y - 18 + Math.sin(ang) * rad * 0.8 - progress * 14);
      }
      ctx.restore();
    }

    ctx.restore();
  }
  function drawKillImpactScreenOverlay() {
    if (!killAnimState.active || killAnimState.timer > killAnimState.impactDur) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = killAnimState.timer < killAnimState.impactDur * 0.5 ? "rgba(255, 255, 255, 0.65)" : "rgba(10, 10, 15, 0.55)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function testKillAnimationFromSettings() {
    const prev = killAnimEnabled;
    killAnimEnabled = true;
    enterSettingsPreviewStage();
    const sample = balls[activeTurnIndex] || balls[0];
    startKillAnimation({ x: sample.x, y: sample.y, radius: 18, color: sample.color || "#f43f5e", name: sample.name || "Target", team: sample.team || "B", slotKey: "t2a", lastAttacker: sample.slotKey });
    killAnimEnabled = prev;
  }

  const CHAR_ULT_META = {
    mieyun:  { style: "MIEYUN_BLOSSOM",       title: "🌸 BLOSSOM FIELD",        color: "#ec4899" },
    amy:     { style: "AMY_DIAMOND_HEAL",     title: "💎 DIAMOND HEAL",         color: "#f472b6" },
    brock:   { style: "BROCK_BERSERK_WIND",   title: "🔥 SECOND WIND",          color: "#f97316" },
    hilda:   { style: "HILDA_FLOW_STATE",     title: "💠 FLOW STATE",           color: "#06b6d4" },
    roxina:  { style: "ROXINA_CATALYST",      title: "🧪 VENOM CATALYST",       color: "#8b5cf6" },
    galbert: { style: "GALBERT_LUCKY_SHIELD", title: "🪙 LUCKY SHIELD",         color: "#eab308" },
    lucius:  { style: "LUCIUS_EDICT",         title: "👑 EDICT OF BALANCE",     color: "#7c3aed" },
    ophelia: { style: "OPHELIA_FLOWER_FIELD", title: "🌺 FLOWER FIELD",         color: "#f43f5e" }
  };

  function updateUltAnimEnabled(checked) {
    ultAnimEnabled = Boolean(checked);
    try { localStorage.setItem("poolFighterUltAnim", ultAnimEnabled ? "1" : "0"); } catch (e) {}
  }
  function updateUltAnimStyle(val) {
    ultAnimStyle = val || "MIEYUN_BLOSSOM";
    try { localStorage.setItem("poolFighterUltStyle", ultAnimStyle); } catch (e) {}
  }
  function loadUltAnimSettings() {
    try {
      const en = localStorage.getItem("poolFighterUltAnim");
      if (en !== null) ultAnimEnabled = (en === "1");
      const st = localStorage.getItem("poolFighterUltStyle");
      if (st && Object.values(CHAR_ULT_META).some(m => m.style === st)) ultAnimStyle = st;
    } catch (e) {}
    const tog = document.getElementById("ultAnimToggle");
    const sel = document.getElementById("ultAnimStyleSelect");
    if (tog) tog.checked = ultAnimEnabled;
    if (sel) sel.value = ultAnimStyle;
  }

  let _ultPopupTimer = null;
  let activeLuciusMoonPop = null;
  function spawnLuciusMoonScreenAnim(caster) {
    activeLuciusMoonPop = {
      timer: 0,
      dur: 1.55,
      x: caster ? caster.x : WORLD.width * 0.5,
      y: caster ? caster.y - 26 : WORLD.height * 0.5
    };
  }
  function updateAndDrawLuciusMoonAnim(dt) {
    if (!activeLuciusMoonPop) return;
    activeLuciusMoonPop.timer += dt;
    if (activeLuciusMoonPop.timer >= activeLuciusMoonPop.dur) {
      activeLuciusMoonPop = null;
      return;
    }
    const p = activeLuciusMoonPop.timer / activeLuciusMoonPop.dur;
    const alpha = p < 0.15 ? (p / 0.15) : Math.max(0, 1 - (p - 0.15) / 0.85);
    const scale = p < 0.25 ? (0.35 + (p / 0.25) * 1.25) : (1.6 - (p - 0.25) * 0.2);
    const liftY = -p * 28;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(activeLuciusMoonPop.x, activeLuciusMoonPop.y + liftY);

    // Wide celestial lunar halo & eclipse ring
    const haloR = 46 + p * 36;
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, haloR);
    glow.addColorStop(0, "rgba(250, 245, 255, 0.92)");
    glow.addColorStop(0.45, "rgba(167, 139, 250, 0.55)");
    glow.addColorStop(1, "rgba(91, 33, 182, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting lunar ring & satellite moons
    ctx.save();
    ctx.rotate(p * Math.PI * 1.5);
    ctx.strokeStyle = "rgba(221, 214, 254, 0.72)";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 34 + p * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let m = 0; m < 4; m++) {
      const ma = (m * Math.PI) / 2;
      const mx = Math.cos(ma) * (34 + p * 14);
      const my = Math.sin(ma) * (34 + p * 14);
      ctx.font = "16px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(m % 2 === 0 ? "🌕" : "🌙", mx, my);
    }
    ctx.restore();

    // Prominent central Moon emoji
    ctx.save();
    ctx.scale(scale, scale);
    ctx.font = "46px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🌕", 0, 0);
    ctx.restore();

    ctx.restore();
  }

  function showUltBannerPopup(charId, titleText, subText, accentColor) {
    // Ult names do not flash on the screen
    return;
    const pop = document.getElementById("ultBannerPopup");
    const tEl = document.getElementById("ultPopupTitle");
    const sEl = document.getElementById("ultPopupSub");
    const cv = document.getElementById("ultPopupCanvas");
    if (!pop) return;
    if (tEl) { tEl.innerText = titleText || "♦️ ULTIMATE"; tEl.style.color = accentColor || "#ffd700"; }
    if (sEl) sEl.innerText = subText || "Signature Ability Unleashed";
    if (cv && typeof drawSumiCharacterPortrait === "function") drawSumiCharacterPortrait(cv, charId || "mieyun", 44);
    pop.style.borderColor = accentColor || "#ffd700";
    pop.classList.remove("hidden", "hide");
    requestAnimationFrame(() => pop.classList.add("show"));
    clearTimeout(_ultPopupTimer);
    _ultPopupTimer = setTimeout(() => {
      pop.classList.remove("show");
      pop.classList.add("hide");
      setTimeout(() => {
        if (!pop.classList.contains("show")) pop.classList.add("hidden");
      }, 260);
    }, 1250);
  }

  function startUltAnimation(caster, target = null, isScreenSpace = false, overrideStyle = null) {
    if (!ultAnimEnabled && !isScreenSpace) return;
    const charId = caster && caster.character ? caster.character.id : "";
    const meta = CHAR_ULT_META[charId] || { style: "CUSTOM_ULT", title: "♦️ ULTIMATE", color: (caster ? caster.color : "#ffd700") };
    const chosen = (isScreenSpace && overrideStyle) ? overrideStyle : meta.style;
    const matchedMeta = (isScreenSpace && overrideStyle)
      ? (Object.values(CHAR_ULT_META).find(m => m.style === chosen) || meta)
      : meta;
    const matchedChar = Object.keys(CHAR_ULT_META).find(k => CHAR_ULT_META[k].style === chosen) || charId || "mieyun";
    const chObj = CHARACTERS.find(c => c.id === matchedChar);
    const cx = caster ? caster.x : WORLD.width / 2;
    const cy = caster ? caster.y : WORLD.height / 2;
    const tx = target ? target.x : cx;
    const ty = target ? target.y : cy;
    const col = matchedMeta.color || "#ffd700";

    if (matchedChar === "lucius") {
      spawnLuciusMoonScreenAnim(caster);
    }
    const ultSub = (chObj && chObj.ultName) ? `${chObj.name} · ${chObj.ultName}` : matchedMeta.title;
    showUltBannerPopup(matchedChar, matchedMeta.title, ultSub, col);

    // Lightweight, non-cinematic Ults use crisp local move animations instead of full-screen sigil overloads
    const compactUlts = ["BROCK_BERSERK_WIND", "HILDA_FLOW_STATE", "GALBERT_LUCKY_SHIELD", "AMY_DIAMOND_HEAL"];
    if (compactUlts.includes(chosen) && !isScreenSpace) {
      if (caster) {
        if (chosen === "BROCK_BERSERK_WIND") triggerHittingAnimation(caster, caster, "HEAL_PULSE");
        else if (chosen === "HILDA_FLOW_STATE") triggerHittingAnimation(caster, caster, "MULTI_SLASH");
        else if (chosen === "GALBERT_LUCKY_SHIELD") triggerChargeAnimation(caster, true);
        else if (chosen === "AMY_DIAMOND_HEAL") triggerHittingAnimation(caster, target || caster, "LUNAR_BEAM");
      }
      return;
    }

    const particles = [];
    const pCount = (chosen === "OPHELIA_FLOWER_FIELD" || chosen === "MIEYUN_BLOSSOM") ? 34 : 24;
    for (let i = 0; i < pCount; i++) {
      const ang = (Math.PI * 2 * i) / pCount + (Math.random() - 0.5) * 0.22;
      particles.push({
        ang,
        dist: 10 + Math.random() * 22,
        spd: 105 + Math.random() * 185,
        size: 3 + Math.random() * 4.2,
        isStar: i % 4 === 0,
        color: i % 3 === 0 ? "#ffd700" : (i % 2 === 0 ? "#ffffff" : col)
      });
    }
    ultAnimState = {
      active: true,
      style: chosen,
      charId: matchedChar,
      timer: 0,
      dur: 1.2,
      x: cx,
      y: cy,
      tx,
      ty,
      color: col,
      name: caster ? caster.name : (chObj ? chObj.name : "FIGHTER"),
      ultTitle: matchedMeta.title,
      ultSub,
      particles,
      isScreenSpace: false
    };
  }

  function testUltAnimationFromSettings() {
    const prev = ultAnimEnabled;
    ultAnimEnabled = true;
    enterSettingsPreviewStage();
    const sample = balls[activeTurnIndex] || balls[0];
    startUltAnimation(sample, null, true, ultAnimStyle || "MIEYUN_BLOSSOM");
    ultAnimEnabled = prev;
    AudioEngine.playUlt();
  }

  function updateUltAnimation(dt) {
    if (!ultAnimState.active) return;
    ultAnimState.timer += dt;
    const totalDur = ultAnimState.dur || 0.9;
    ultAnimState.particles.forEach(p => {
      p.ang += 2.2 * dt;
      p.dist = Math.min(125, p.dist + 45 * dt);
    });
    if (ultAnimState.timer >= totalDur) {
      ultAnimState.active = false;
      if (previewSession.active && !killAnimState.active) {
        finishSettingsPreviewIfActive();
      }
    }
  }

  function drawUltAnimationOnContext(c) {
    if (!ultAnimState.active) return;
    const u = ultAnimState;
    const totalDur = u.dur || 1.0;
    const p = Math.max(0, Math.min(1, u.timer / totalDur));
    const fade = p < 0.15 ? (p / 0.15) : Math.max(0, 1 - (p - 0.15) / 0.85);
    const dashSurge = Math.sin(p * Math.PI);
    c.save();
    c.globalAlpha = fade * 0.95;
    c.textAlign = "center";
    c.textBaseline = "middle";

    if (u.style === "LUCIUS_EDICT") {
      c.translate(u.x, u.y - 18);
      const sc = 0.8 + Math.sin(p * Math.PI) * 0.55;
      c.save();
      c.scale(sc, sc);
      c.font = "34px sans-serif";
      c.fillText("🌕", 0, 0);
      c.restore();
      for (let m = 0; m < 4; m++) {
        const ma = p * Math.PI * 2 + (m * Math.PI) / 2;
        c.font = "15px sans-serif";
        c.fillText("🌙", Math.cos(ma) * 34, Math.sin(ma) * 24);
      }
    } else if (u.style === "MIEYUN_BLOSSOM") {
      const hopY = -Math.abs(Math.sin(p * Math.PI * 2)) * 16;
      c.translate(u.x, u.y - 14 + hopY);
      const r = 24 + p * 58;
      c.strokeStyle = "#f472b6";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + p * 2.4;
        c.font = "16px sans-serif";
        c.fillText(i % 2 === 0 ? "🌸" : "🌷", Math.cos(a) * r, Math.sin(a) * r);
      }
      c.font = "22px sans-serif";
      c.fillText("✨", 0, -24);
    } else if (u.style === "AMY_DIAMOND_HEAL") {
      const tx = (u.tx !== undefined ? u.tx : u.x + 65);
      const ty = (u.ty !== undefined ? u.ty : u.y - 20);
      const dashX = u.x + (tx - u.x) * dashSurge * 0.65;
      const dashY = u.y + (ty - u.y) * dashSurge * 0.65;
      c.strokeStyle = "#ffd700";
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(u.x, u.y - 16);
      c.lineTo(dashX, dashY - 16);
      c.stroke();
      c.font = "20px sans-serif";
      c.fillText("💎", dashX, dashY - 26);
      c.fillText("✨", tx, ty - 28 - p * 18);
      c.strokeStyle = "#f472b6";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(tx, ty - 14, 14 + p * 28, 0, Math.PI * 2);
      c.stroke();
    } else if (u.style === "BROCK_BERSERK_WIND") {
      const surgeX = u.x + dashSurge * 28;
      c.translate(surgeX, u.y - 12 - dashSurge * 8);
      c.strokeStyle = "#f97316";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, 20 + p * 36, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + p * 3.5;
        c.font = "17px sans-serif";
        c.fillText(i % 2 === 0 ? "🔥" : "💚", Math.cos(a) * (24 + p * 20), Math.sin(a) * (24 + p * 20));
      }
      c.font = "20px sans-serif";
      c.fillText("💪", 0, -26);
    } else if (u.style === "HILDA_FLOW_STATE") {
      const zipX = u.x + Math.cos(p * Math.PI * 3) * 34;
      const zipY = u.y + Math.sin(p * Math.PI * 3) * 20;
      c.translate(zipX, zipY - 14);
      c.strokeStyle = "#06b6d4";
      c.lineWidth = 3.2;
      c.setLineDash([8, 5]);
      c.beginPath();
      c.arc(0, 0, 22 + p * 34, p * 5, p * 5 + Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      c.font = "18px sans-serif";
      c.fillText("⚡", -24, -14);
      c.fillText("🌀", 24, -14);
      c.fillText("⏭️", 0, -28);
    } else if (u.style === "ROXINA_CATALYST") {
      const tx = (u.tx !== undefined ? u.tx : u.x + 55);
      const ty = (u.ty !== undefined ? u.ty : u.y);
      const leapX = u.x + (tx - u.x) * dashSurge * 0.55;
      const leapY = u.y + (ty - u.y) * dashSurge * 0.55 - dashSurge * 12;
      c.save();
      c.font = "18px sans-serif";
      c.fillText("🧪", leapX, leapY - 22);
      c.restore();
      c.save();
      c.translate(tx, ty - 14);
      c.strokeStyle = "#a855f7";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, 14 + p * 40, 0, Math.PI * 2);
      c.stroke();
      for (let d = 0; d < 6; d++) {
        const ang = (d / 6) * Math.PI * 2 + p * 3;
        c.font = "16px sans-serif";
        c.fillText(d % 2 === 0 ? "☠️" : "🟣", Math.cos(ang) * (16 + p * 26), Math.sin(ang) * (16 + p * 26));
      }
      c.font = "22px sans-serif";
      c.fillText("💥", 0, 0);
      c.restore();
    } else if (u.style === "GALBERT_LUCKY_SHIELD") {
      const spinBounce = -Math.abs(Math.sin(p * Math.PI * 2)) * 12;
      c.translate(u.x, u.y - 14 + spinBounce);
      c.strokeStyle = "#eab308";
      c.lineWidth = 4.2;
      c.beginPath();
      c.arc(0, 0, 24 + Math.sin(p * Math.PI) * 10, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = "rgba(234, 179, 8, 0.22)";
      c.fill();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + p * 4;
        c.font = "16px sans-serif";
        c.fillText(i % 2 === 0 ? "🪙" : "🛡️", Math.cos(a) * 30, Math.sin(a) * 24);
      }
      c.font = "20px sans-serif";
      c.fillText("🍀", 0, -28);
    } else {
      // Ophelia Ult: The Garden of Elsinore
      const swayX = Math.sin(p * Math.PI * 3) * 18;
      c.translate(u.x + swayX, u.y - 14);
      c.strokeStyle = "#f43f5e";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 28 + p * 54, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + p * 2.5;
        c.font = "16px sans-serif";
        c.fillText(i % 2 === 0 ? "🌺" : "🌹", Math.cos(a) * (28 + p * 30), Math.sin(a) * (28 + p * 30));
      }
      c.font = "20px sans-serif";
      c.fillText("🎭", 0, -26);
    }

    c.restore();
  }


  // ============================================================
  // CANVAS ACTION WHEEL
  // ============================================================
  let wheelSkin = "DRIFTWOOD_INK";
  function updateWheelSkin(val) {
    wheelSkin = val || "DRIFTWOOD_INK";
    try { localStorage.setItem("poolFighterWheelSkin", wheelSkin); } catch (e) {}
    const sel = document.getElementById("wheelSkinSelect");
    if (sel) sel.value = wheelSkin;
  }
  function loadWheelSkin() {
    try {
      const saved = localStorage.getItem("poolFighterWheelSkin");
      if (saved) wheelSkin = saved;
    } catch (e) {}
    const sel = document.getElementById("wheelSkinSelect");
    if (sel) sel.value = wheelSkin;
  }

  const WHEEL_SKIN_STYLES = {
    DRIFTWOOD_INK: {
      rimFill: "#8d5b32",
      rimHighlight: "#c89d6c",
      ink: "#14181d",
      hubFill: "#582f0e",
      hubCore: "#ffd166",
      pointer: "#ffd166",
      flatFill: "#f5ecd8",
      flatText: "#14181d"
    },
    SEAFOAM_PEARL: {
      rimFill: "#2a7b88",
      rimHighlight: "#90e0ef",
      ink: "#0f2933",
      hubFill: "#134e5e",
      hubCore: "#caf0f8",
      pointer: "#72efdd",
      flatFill: "#edf7f6",
      flatText: "#0f2933"
    },
    CRIMSON_LACQUER: {
      rimFill: "#8b1e24",
      rimHighlight: "#f28482",
      ink: "#1f0a0c",
      hubFill: "#4a0e12",
      hubCore: "#ffd166",
      pointer: "#ffbe0b",
      flatFill: "#fff3e6",
      flatText: "#1f0a0c"
    },
    MOONLIT_BAMBOO: {
      rimFill: "#3b6e4c",
      rimHighlight: "#a7c957",
      ink: "#112217",
      hubFill: "#1e3f28",
      hubCore: "#e9f5db",
      pointer: "#b7e4c7",
      flatFill: "#f2f7ec",
      flatText: "#112217"
    }
  };

  function getCurrentWheelSliceIndex(wheelObj) {
    const n = wheelObj.slices.length;
    if (!n) return 0;
    const sa = (Math.PI * 2) / n;
    let norm = ((-Math.PI / 2 - wheelObj.rotation) % (Math.PI * 2));
    if (norm < 0) norm += Math.PI * 2;
    return Math.floor(norm / sa) % n;
  }

  function getSumiSlicePalette(s, skinObj) {
    const sk = skinObj || WHEEL_SKIN_STYLES[wheelSkin] || WHEEL_SKIN_STYLES.DRIFTWOOD_INK;
    if (s && s.color && s.color !== "#ffffff") {
      return { fill: s.color, text: s.text || "#ffffff" };
    }
    if (!s) return { fill: sk.flatFill, text: sk.flatText };
    switch (s.type) {
      case "MISS":
        return { fill: "#57534e", text: "#f5f5f4" };
      case "HEAL":
      case "EXPAND_HEAL":
      case "HEAL_RESPIN":
      case "DURATION_HEAL":
        return { fill: "#3a7d5c", text: "#f7fee7" };
      case "PURPLE_CHARGE":
      case "PRAETOR_REACH":
        return { fill: "#6d4c9c", text: "#faf5ff" };
      case "COIN_CHARGE":
        return { fill: "#d99b26", text: "#14181d" };
      case "DOT":
        return { fill: "#2b6cb0", text: "#eff6ff" };
      case "MULTI_HIT":
        return { fill: "#d96b27", text: "#fff7ed" };
      case "MAX_HP_PERCENT_DMG":
      case "RECOIL_FLAT":
        return { fill: "#c93b5b", text: "#fff1f2" };
      case "CHARGE_ROLL":
        return s.rollValue === 6 ? { fill: "#e6b84c", text: "#14181d" } : { fill: "#5b4282", text: "#faf5ff" };
      case "FLAT":
      case "BLAST_STRIKE":
      default:
        return { fill: sk.flatFill, text: sk.flatText };
    }
  }

  function getEffectiveSliceDisplay(s, ball) {
    if (!s) return { label: "", boosted: false };
    if (!ball) return { label: s.label || "", boosted: false };
    const mult = ball.atkMultiplier || 1.0;
    const flat = ball.flatAtkBonus || 0;
    const brockBonus = (ball.character && ball.character.id === "brock" && ball.hp > 0 && ball.hp < ball.maxHp * 0.33) ? 1 : 0;
    const ophBonus = getOpheliaTalentBonusDmg(ball);
    const ignHpMult = getIgniusHpMult(ball);

    const calcAtk = (base, includeHpMult = false, extra = 0) => {
      let raw = base + flat + ophBonus + extra;
      if (includeHpMult) raw = Math.round(raw * ignHpMult);
      return Math.max(1, Math.round(raw * mult) + brockBonus);
    };

    switch (s.type) {
      case "FLAT": {
        const eff = calcAtk(s.value);
        return { label: `${eff} DMG`, boosted: eff > s.value };
      }
      case "FIRE_FLAT": {
        const eff = calcAtk(s.value, true);
        return { label: `${eff}`, boosted: eff > s.value };
      }
      case "RECOIL_FLAT": {
        const eff = calcAtk(s.value, ball.character && ball.character.id === "ignius");
        return { label: `${eff} (-${s.recoil}HP)`, boosted: eff > s.value };
      }
      case "MULTI_HIT": {
        const eff = calcAtk(s.value);
        return { label: `${eff}× DMG`, boosted: eff > s.value };
      }
      case "BLAST_STRIKE": {
        const eff = calcAtk(s.value);
        return { label: `${eff} BLST`, boosted: eff > s.value };
      }
      case "FIRE_SPARK": {
        const sp = ball.sparkBonusDmg || 0;
        const eff = calcAtk(s.value, true, sp);
        return { label: `${eff} 🎇`, boosted: eff > s.value };
      }
      case "PURPLE_CHARGE": {
        const eff = Math.max(1, Math.round((s.dmg + ophBonus) * mult) + brockBonus);
        const th = Math.max(1, (s.threshold || 4) - (ball.chargeThresholdReduction || 0));
        return { label: `${eff}🟣${th}`, boosted: eff > s.dmg };
      }
      case "COIN_CHARGE": {
        const eff = Math.max(1, Math.round((s.dmg + ophBonus) * mult) + brockBonus);
        const th = Math.max(1, (s.threshold || 3) - (ball.chargeThresholdReduction || 0));
        return { label: `${eff}🪙${th}`, boosted: eff > s.dmg };
      }
      case "PRAETOR_REACH": {
        const base = s.dmg || 2;
        const eff = Math.max(1, Math.round(base * mult) + brockBonus);
        return { label: `${eff} +${s.value || 1}🌗`, boosted: eff > base };
      }
      case "MAX_HP_PERCENT_DMG": {
        const eff = Math.round((ball.maxHp * s.percent + flat) * mult);
        const baseEst = Math.round((ball.maxHp || 10) * s.percent);
        return { label: eff > baseEst ? `${eff} DMG` : s.label, boosted: eff > baseEst };
      }
      case "DURATION_HEAL": {
        const req = Math.max(1, s.duration || 2);
        const effHeal = Math.round(s.value * (ball.healBonusMultiplier || 1.0));
        return { label: `+${effHeal}🟢${req}`, boosted: effHeal > s.value };
      }
      default:
        return { label: s.label || "", boosted: false };
    }
  }

  const canvasWheel = {
    active: false, x: 180, y: 90, radius: 52, rotation: 0, velocity: 0, deceleration: 0.965, alpha: 0,
    selectedSlice: null, settled: false, holdTimer: 0, attacker: null, defender: null, slices: [], lastTickSlice: -1, isCrit: false,
    spin(atk, def) {
      this.active = true; this.settled = false; this.alpha = 1; this.holdTimer = 0;
      this.attacker = atk; this.defender = def; this.selectedSlice = null;
      const isMedickitCharge = Boolean(atk.chargingMove && atk.chargingMove.type === "MEDICKIT");
      this.isCrit = isMedickitCharge ? false : (atk.critThisTurn === true);
      if (atk.chargingMove && (atk.chargingMove.current < atk.chargingMove.threshold || isMedickitCharge)) {
        this.slices = isMedickitCharge
          ? CHARGE_WHEEL_SLICES.map((sl, idx) => ({
              ...sl,
              color: idx === 5 ? "#4ade80" : (idx >= 3 ? "#22c55e" : "#15803d"),
              text: idx >= 3 ? "#052e16" : "#f0fdf4"
            }))
          : CHARGE_WHEEL_SLICES;
      } else {
        this.slices = getWheel(atk);
      }
      if (this.isCrit) {
        this.velocity = (Math.random() * 10 + 38) * pdSpinSpeed;
        this.activeDecel = 0.979;
        this.critSparkles = Array.from({ length: 16 }, (_, idx) => ({
          ang: (Math.PI * 2 * idx) / 16 + Math.random() * 0.4,
          dist: 18 + Math.random() * 44,
          size: 3.5 + Math.random() * 4.5,
          phase: Math.random() * Math.PI * 2,
          spd: 1.6 + Math.random() * 2.2
        }));
      } else {
        this.velocity = (Math.random() * 8 + 24) * pdSpinSpeed;
        this.activeDecel = this.deceleration;
        this.critSparkles = [];
      }
      this.lastTickSlice = -1;
    },
    update(dt) {
      if (!this.active) return;
      if (!this.settled) {
        this.rotation += this.velocity * dt;
        this.velocity *= Math.pow(this.activeDecel || this.deceleration, dt * 60);
        const cs = getCurrentWheelSliceIndex(this);
        if (cs !== this.lastTickSlice) { this.lastTickSlice = cs; AudioEngine.playTick(); }
        if (this.velocity < 0.12) {
          this.velocity = 0; this.settled = true;
          this.selectedSlice = this.slices[cs];
          const log = resolveWheelAction(this.attacker, this.defender, this.selectedSlice);
          setStatus(log); updateUI();
          const koDetected = (this.defender && this.defender.hp <= 0) || (this.attacker && this.attacker.hp <= 0);
          if (koDetected && !checkGameOver() && isDebugMode) {
            setTimeout(() => { if (gameState === "PLAYING" && !chainSpinPending) advanceTurn(); }, 700);
          }
        }
      } else {
        this.holdTimer += dt;
        if (this.holdTimer > 1.15) {
          this.alpha -= dt * 2.5;
          if (this.alpha <= 0) { this.alpha = 0; this.active = false; if (this.defender && this.defender.hp <= 0) checkGameOver(); }
        }
      }
    },
    draw() {
      if (!this.active || this.alpha <= 0 || !this.slices.length) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const cw = canvas.width / dpr;
      const cx = Math.max(72, Math.min(cw - 72, cw * 0.5));
      const cy = 76;
      this.x = cx;
      this.y = cy;
      const r = this.radius;
      const n = this.slices.length;
      const sa = (Math.PI * 2) / n;
      const activeIdx = this.settled && this.selectedSlice
        ? Math.max(0, this.slices.indexOf(this.selectedSlice))
        : getCurrentWheelSliceIndex(this);

      ctx.save();
      ctx.globalAlpha = this.alpha;

      // 1. Grounded Coastal Cove Drop Shadow
      ctx.fillStyle = "rgba(12, 22, 26, 0.36)";
      ctx.beginPath();
      ctx.ellipse(cx + 3, cy + 7, r + 9, r + 7, 0, 0, Math.PI * 2);
      ctx.fill();

      const sk = WHEEL_SKIN_STYLES[wheelSkin] || WHEEL_SKIN_STYLES.DRIFTWOOD_INK;

      // 2. Sculpted Outer Frame with Sumi-e Ink Outline
      ctx.fillStyle = sk.rimFill;
      ctx.strokeStyle = sk.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Highlight rim
      ctx.strokeStyle = sk.rimHighlight;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 5.5, 0, Math.PI * 2);
      ctx.stroke();

      // 3. Ink-Washed Pie Wedges
      for (let i = 0; i < n; i++) {
        const start = this.rotation + i * sa;
        const end = start + sa;
        const s = this.slices[i];
        const pal = getSumiSlicePalette(s, sk);
        const isSel = (i === activeIdx);

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, start, end);
        ctx.closePath();
        ctx.fillStyle = pal.fill;
        ctx.fill();

        const radGrad = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r);
        radGrad.addColorStop(0, "rgba(255, 250, 240, 0.14)");
        radGrad.addColorStop(0.75, "rgba(255, 250, 240, 0.0)");
        radGrad.addColorStop(1, "rgba(20, 24, 29, 0.16)");
        ctx.fillStyle = radGrad;
        ctx.fill();

        if (isSel) {
          ctx.fillStyle = "rgba(255, 232, 163, 0.24)";
          ctx.fill();
        }

        ctx.lineWidth = 2.0;
        ctx.strokeStyle = sk.ink;
        ctx.stroke();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(start + sa * 0.5);
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        const _disp = getEffectiveSliceDisplay(s, this.attacker);
        ctx.fillStyle = pal.text;
        ctx.font = "800 8.5px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(_disp.label, r - 6, 0);
        ctx.restore();
      }

      // Inner ink border around disc
      ctx.strokeStyle = sk.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // 4. Center Cap
      ctx.fillStyle = sk.hubFill;
      ctx.strokeStyle = sk.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = sk.hubCore;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // 5. Top Pointer Needle
      const ptrFill = this.isCrit ? "#ff8c1a" : sk.pointer;
      ctx.fillStyle = ptrFill;
      ctx.strokeStyle = sk.ink;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(cx, cy - r + 7);
      ctx.lineTo(cx - 7, cy - r - 8);
      ctx.lineTo(cx, cy - r - 4);
      ctx.lineTo(cx + 7, cy - r - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 6. Golden Crit Aura & Twinkling Sparkles on Wheel
      if (this.isCrit) {
        const tNow = coveEnv.simTime || performance.now() * 0.001;
        const pulse = 0.72 + 0.28 * Math.sin(tNow * 10);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 215, 0, ${(0.85 * pulse).toFixed(3)})`;
        ctx.lineWidth = 3.2;
        ctx.shadowColor = "#ffd700";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
        ctx.stroke();

        const spList = this.critSparkles || [];
        for (let si = 0; si < spList.length; si++) {
          const sp = spList[si];
          const tw = Math.max(0, Math.sin(tNow * 7.5 + sp.phase));
          if (tw < 0.12) continue;
          const a = sp.ang + tNow * sp.spd * 0.55;
          const sx = cx + Math.cos(a) * sp.dist;
          const sy = cy + Math.sin(a) * sp.dist;
          const sr = sp.size * (0.55 + 0.65 * tw);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(tNow * 2.5 + sp.phase);
          ctx.globalAlpha = this.alpha * tw;
          ctx.fillStyle = si % 3 === 0 ? "#ffffff" : "#ffd700";
          ctx.beginPath();
          ctx.moveTo(0, -sr);
          ctx.quadraticCurveTo(sr * 0.22, -sr * 0.22, sr, 0);
          ctx.quadraticCurveTo(sr * 0.22, sr * 0.22, 0, sr);
          ctx.quadraticCurveTo(-sr * 0.22, sr * 0.22, -sr, 0);
          ctx.quadraticCurveTo(-sr * 0.22, -sr * 0.22, 0, -sr);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      ctx.restore();
    }
  };

