  // ============================================================
  // SETTINGS, INFO HUB, STATUS, LOG & SANDBOX MODALS
  // ============================================================
  function openSettings() {
    enforceFullscreen();
    const inBattle = (gameState === "PLAYING");
    if (inBattle) { gamePaused = true; turnInProgress = false; chainSpinPending = false; }
    const resumeBtn = document.getElementById("resumeBattleBtn");
    if (resumeBtn) resumeBtn.classList.toggle("hidden", !inBattle);
    const themeTog = document.getElementById("themeToggle");
    if (themeTog) themeTog.checked = (currentTheme === "light");
    const cSel = document.getElementById("coveTimeSelect");
    if (cSel) cSel.value = coveEnv.timeOfDay;
    const mm = document.getElementById("mainMenu"); if (mm) mm.classList.add("hidden");
    const sm = document.getElementById("settingsMenu"); if (sm) sm.classList.remove("hidden");
  }
  function closeSettings() {
    const sm = document.getElementById("settingsMenu"); if (sm) sm.classList.add("hidden");
    if (gameState === "PLAYING") { gamePaused = false; return; }
    const mm = document.getElementById("mainMenu"); if (mm) mm.classList.remove("hidden");
  }
  function resumeBattleFromSettings() {
    const sm = document.getElementById("settingsMenu"); if (sm) sm.classList.add("hidden");
    gamePaused = false;
  }
  function exitGame() { openMenu(); }
  function openMenu() {
    gameState = "MENU"; gamePaused = false; screenShake = 0; killAnimState.active = false; ultAnimState.active = false; previewSession.active = false; previewSession.returnToDebug = false;
    balls.forEach(b => { b.vx = 0; b.vy = 0; b.waypoints = []; b.tauntedBy = null; });
    turnInProgress = false; chainSpinPending = false; isMultiHitReSpin = false; currentMultiHitStreak = 0;
    wolves = []; turnQueue = []; turnPos = 0; interruptStack = []; extraTurnPending = null;
    if (canvasWheel) { canvasWheel.active = false; canvasWheel.alpha = 0; canvasWheel.velocity = 0; canvasWheel.settled = false; }
    ["mainMenu", "settingsMenu", "charSlotsMenu", "gameOverMenu", "battleLogModal",
     "infoHubMenu", "rulesCodexMenu", "charCodexMenu", "charDetailModal", "itemCodexMenu",
     "itemDetailModal", "debugMovePanel", "coinFlipModal", "diceRollModal", "arenaMapContainer",
     "statusModal", "turnOrderModal", "debugCharEditorModal",
     "debugItemEditorModal", "debugHubModal", "fsOverlay", "gadgetMenuModal", "ultMenuModal",
     "battleModeMenu", "battleOpponentMenu", "charPickerModal", "behaviorsCodexMenu",
     "dpgSubPanel", "dpgRestoreBtn", "battleCheatCircleBtn", "equipmentVaultMenu", "arenaV2PlayerCountMenu", "versionControlModal", "vConsoleModal"]
      .forEach(id => { const el = document.getElementById(id); if (el) el.classList.add("hidden"); });
    const mm = document.getElementById("mainMenu"); if (mm) mm.classList.remove("hidden");
  }
  function restartMatch() {
    const go = document.getElementById("gameOverMenu"); if (go) go.classList.add("hidden");
    resetGame(true);
    if (isDebugMode) { const dp = document.getElementById("debugMovePanel"); if (dp) dp.classList.remove("hidden"); refreshDebugMoveButtons(); }
  }

  // Artifact Vault
  let vaultSelectedChar = null;
  function openEquipmentVault() {
    enforceFullscreen();
    const mm = document.getElementById("mainMenu"); if (mm) mm.classList.add("hidden");
    const vm = document.getElementById("equipmentVaultMenu"); if (vm) vm.classList.remove("hidden");
    vaultSelectedChar = null;
    renderVaultCharList();
    renderVaultItemPanel();
  }
  function closeEquipmentVault() {
    const vm = document.getElementById("equipmentVaultMenu"); if (vm) vm.classList.add("hidden");
    const mm = document.getElementById("mainMenu"); if (mm) mm.classList.remove("hidden");
  }
  function renderVaultCharList() {
    const container = document.getElementById("vaultCharList");
    if (!container) return;
    container.innerHTML = "";
    CHARACTERS.forEach(c => {
      const loadout = getLoadout(c.id);
      const icons = loadout.filter(Boolean).map(id => { const it = ITEMS.find(x => x.id === id); return it ? it.logo : ""; }).join(" ");
      const row = document.createElement("div");
      row.className = `slot-btn ${vaultSelectedChar === c.id ? "filled" : ""}`;
      row.style.cssText = "padding:8px 12px; cursor:pointer;";
      row.onclick = () => { vaultSelectedChar = c.id; renderVaultCharList(); renderVaultItemPanel(); };
      row.innerHTML = `<canvas data-sumi-char="${c.id}" data-sumi-size="36" style="border-radius:50%; flex-shrink:0;"></canvas><div class="slot-info"><div class="slot-title">${c.name}</div><div class="slot-name" style="font-size:11px;">${icons || "No items"}</div></div>`;
      container.appendChild(row);
    });
    hydrateSumiPortraits(container);
  }
  function vaultClearLoadout() {
    if (!vaultSelectedChar) return;
    characterLoadouts[vaultSelectedChar] = [null, null, null];
    AudioEngine.playTick();
    renderVaultCharList();
    renderVaultItemPanel();
  }
  function renderVaultItemPanel() {
    const panel = document.getElementById("vaultItemPanel");
    if (!panel) return;
    if (!vaultSelectedChar) {
      panel.innerHTML = '<div class="battler-stat-box" style="text-align:center; padding:14px; color:#9ec5d1; font-size:11px;">Tap a fighter above to manage their 3 item slots.</div>';
      return;
    }
    const ch = CHARACTERS.find(c => c.id === vaultSelectedChar);
    const loadout = getLoadout(vaultSelectedChar);
    const equippedCount = loadout.filter(Boolean).length;
    const counts = {};
    loadout.forEach(id => { if (id) counts[id] = (counts[id] || 0) + 1; });

    let html = `<div class="battler-stat-box" style="border-color:${ch ? ch.color : "#38bdf8"}; padding:8px;">`;
    html += `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;"><span style="font-size:11px; font-weight:900; color:${ch ? ch.color : "#ffd700"};">${ch ? ch.name : vaultSelectedChar} · Slots (${equippedCount}/3)</span>${equippedCount > 0 ? `<button type="button" class="nav-btn" onclick="vaultClearLoadout()" style="color:#f87171;">Clear All</button>` : ""}</div>`;
    html += '<div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:6px; margin-bottom:10px;">';
    for (let i = 0; i < 3; i++) {
      const id = loadout[i];
      const it = id ? ITEMS.find(x => x.id === id) : null;
      if (it) {
        html += `<button type="button" onclick="vaultUnequip(${i})" style="background:#1e293b; border:1.5px solid #2ec4b6; border-radius:7px; padding:6px 4px; color:#fff; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:2px;"><span style="font-size:18px;">${it.logo}</span><span style="font-size:9px; font-weight:800;">${it.name}</span><span style="font-size:7px; color:#2ec4b6;">✕ REMOVE</span></button>`;
      } else {
        html += `<div style="background:rgba(15,23,42,0.7); border:1.5px dashed #475569; border-radius:7px; padding:8px 4px; color:#64748b; display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:56px;"><span style="font-size:10px; font-weight:800;">SLOT ${i + 1}</span><span style="font-size:8px;">Empty</span></div>`;
      }
    }
    html += '</div><div style="display:grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap:5px; max-height:190px; overflow-y:auto;">';
    ITEMS.forEach(it => {
      const count = counts[it.id] || 0;
      const limit = it.limit || 3;
      const canEquip = count < limit && equippedCount < 3;
      html += `<div style="background:rgba(255,255,255,0.04); border:1.5px solid ${canEquip ? "#334155" : "#475569"}; border-radius:7px; padding:6px; opacity:${canEquip ? 1 : 0.5}; cursor:${canEquip ? "pointer" : "not-allowed"};" ${canEquip ? `onclick="vaultEquip('${it.id}')"` : ""}><div style="display:flex; justify-content:space-between;"><span style="font-size:18px;">${it.logo}</span><span style="font-size:8px; color:#2ec4b6;">${count}/${limit}</span></div><div style="font-size:10px; font-weight:800;">${it.name}</div><div style="font-size:8px; color:#94a3b8;">${itemShortSummary(it)}</div></div>`;
    });
    html += '</div></div>';
    panel.innerHTML = html;
  }
  function vaultEquip(itemId) {
    if (!vaultSelectedChar) return;
    const loadout = getLoadout(vaultSelectedChar).slice();
    const limit = getItemLimit(itemId);
    if (loadout.filter(id => id === itemId).length >= limit) return;
    const empty = loadout.indexOf(null);
    if (empty < 0) return;
    loadout[empty] = itemId;
    characterLoadouts[vaultSelectedChar] = loadout;
    AudioEngine.playTick();
    renderVaultCharList(); renderVaultItemPanel();
  }
  function vaultUnequip(slotIdx) {
    if (!vaultSelectedChar) return;
    const loadout = getLoadout(vaultSelectedChar).slice();
    loadout[slotIdx] = null;
    characterLoadouts[vaultSelectedChar] = loadout;
    AudioEngine.playTick();
    renderVaultCharList(); renderVaultItemPanel();
  }

  // Battle Status Modal
  function openStatusModal() { gamePaused = true; statusViewIndex = 0; renderStatusPanel(); const m = document.getElementById("statusModal"); if (m) m.classList.remove("hidden"); }
  function closeStatusModal() { const m = document.getElementById("statusModal"); if (m) m.classList.add("hidden"); gamePaused = false; }
  function navigateStatus(dir) {
    const n = (gameFormat === "1v1") ? 2 : (gameFormat === "arena_v2" ? v2PlayerCount : 4);
    statusViewIndex = (statusViewIndex + dir + n) % n;
    renderStatusPanel();
  }
  function renderStatusPanel() {
    const container = document.getElementById("statusContent"); if (!container) return;
    const visibleBalls = gameFormat === "1v1" ? balls.slice(0, 2) : (gameFormat === "arena_v2" ? balls.slice(0, v2PlayerCount) : balls.slice(0, 4));
    if (statusViewIndex >= visibleBalls.length) statusViewIndex = 0;
    const b = visibleBalls[statusViewIndex];
    const _beh = getBehavior(b);
    const _behLabel = b.isCpu ? `${_beh.icon} ${_beh.name}` : "Human";
    const teamCol = teamColor(b.team);
    const bath = getBathymetry(b.x, b.y);
    const terrainStr = bath.depthCm > 0.5 ? `Water (${Math.round(bath.depthCm)}cm)` : getGroundMaterial(b.x, b.y).toUpperCase();
    let wheelSlices = b.chargingMove ? CHARGE_WHEEL_SLICES : getWheel(b);
    let buffHtml = "";
    const _stGreen = getActiveGreenCharge(b);
    if ((b.shieldPoints || 0) > 0) buffHtml += `<span class="pd-buff-tag" style="background:#0284c7; color:#fff;">🔹 Shield Pts: ${b.shieldPoints}/${b.maxShieldPoints || 5}</span>`;
    if (b.chargingMove) {
      const cm = b.chargingMove;
      const cmCol = cm.type === "MEDICKIT" ? "#15803d" : (cm.type === "COIN_CHARGE" ? "#ca8a04" : "#7e22ce");
      const cmIcon = cm.type === "MEDICKIT" ? "🩹 Medickit" : (cm.type === "COIN_CHARGE" ? "🪙 Coin Charge" : "🟣 Purple Charge");
      const cmExtra = cm.bonusDmg > 0 ? ` (+${cm.bonusDmg} DMG)` : "";
      buffHtml += `<span class="pd-buff-tag" style="background:${cmCol}; color:#fff;">${cmIcon}: ${cm.current}/${cm.threshold}${cmExtra}</span>`;
    }
    if (_stGreen) buffHtml += `<span class="pd-buff-tag" style="background:#15803d; color:#fff;">🟢 Green Charge: ${_stGreen.current}/${_stGreen.threshold}</span>`;
    if (b.character && b.character.id === "lucius") {
      buffHtml += `<span class="pd-buff-tag" style="background:#065f46; color:#86efac; border:1px solid #22c55e;">💚 Overflow Store: ${b.overflowTally || 0}</span>`;
    }
    if (b.character && b.character.id === "ignius") {
      buffHtml += `<span class="pd-buff-tag" style="background:#9a3412; color:#fde047;">🎇 Spark Bonus: +${b.sparkBonusDmg || 0} DMG</span>`;
      if (b.abilityState && b.abilityState.ridingDragon && b.abilityState.ridingDragon.hp > 0) {
        buffHtml += `<span class="pd-buff-tag" style="background:#c2410c; color:#fff;">🐉 Dragon: ${b.abilityState.ridingDragon.hp}/${b.abilityState.ridingDragon.maxHp} HP</span>`;
      }
    }
    if (b.character && b.character.id === "mieyun" && b.floralBlessings > 0) {
      buffHtml += `<span class="pd-buff-tag" style="background:#047857; color:#fff;">🌿 Floral Blessing ×${b.floralBlessings}</span>`;
    }
    if (b.character && b.character.id === "ophelia") {
      const ophBonus = getOpheliaTalentBonusDmg(b);
      buffHtml += `<span class="pd-buff-tag" style="background:#9f1239; color:#fff;">🎭 Actress's Fortune: +${ophBonus} DMG</span>`;
      const nearAllies = balls.filter(a => a && a !== b && a.team === b.team && a.hp > 1 && Math.hypot(a.x - b.x, a.y - b.y) <= (b.radius || 18) * 12).length;
      const potSac = (b.hp > 1 ? 1 : 0) + nearAllies;
      buffHtml += `<span class="pd-buff-tag" style="background:#be123c; color:#fecdd3;">🌺 Stage Sacrifice: +${potSac} DMG (${potSac} HP)</span>`;
      const myFF = activeFlowerFields.find(ff => ff.ownerSlotKey === b.slotKey && ff.turnsRemaining > 0);
      if (myFF) {
        buffHtml += `<span class="pd-buff-tag" style="background:#881337; color:#fda4af;">🌷 Flower Field: ${myFF.turnsRemaining}t (${myFF.healTriggersLeft}× heals)</span>`;
      }
    }
    if (b.shield) buffHtml += `<span class="pd-buff-tag" style="background:#0e7490; color:#fff;">🛡️ Block Shield</span>`;
    if (b.chargeShield > 0) buffHtml += `<span class="pd-buff-tag" style="background:#ca8a04; color:#fff;">🔶 Lucky Shield (${b.chargeShield} HP)</span>`;
    if (b.defUpTurns > 0) buffHtml += `<span class="pd-buff-tag" style="background:#0369a1; color:#fff;">🔰 Def Up (${b.defUpTurns}t)</span>`;
    if (b.defDownTurns > 0) buffHtml += `<span class="pd-buff-tag" style="background:#b91c1c; color:#fff;">🔻 Def Down (${b.defDownTurns}t)</span>`;
    if (b.defBroken) buffHtml += `<span class="pd-buff-tag" style="background:#991b1b; color:#fff;">💔 Def Broken</span>`;
    if (b.edictTurns > 0) buffHtml += `<span class="pd-buff-tag" style="background:#6d28d9; color:#fff;">👑 Edict +50% Heal (${b.edictTurns}t)</span>`;
    if ((b.healBonusMultiplier || 1.0) > 1.01) buffHtml += `<span class="pd-buff-tag" style="background:#166534; color:#fff;">💚 Heal +${Math.round((b.healBonusMultiplier - 1) * 100)}%</span>`;
    if ((b.atkMultiplier || 1.0) > 1.01) buffHtml += `<span class="pd-buff-tag" style="background:#92400e; color:#fde047;">⚔️ ATK ×${b.atkMultiplier.toFixed(2)}</span>`;
    if (b.poisonStacks.length > 0) buffHtml += `<span class="pd-buff-tag" style="background:#1e3a8a; color:#fff;">🔵 Poison ×${b.poisonStacks.length}</span>`;
    if (b.blossomFieldTurns > 0) buffHtml += `<span class="pd-buff-tag" style="background:#831843; color:#fff;">🌸 Blossom (${b.blossomFieldTurns}t)</span>`;
    if (b.moonStacks > 0) buffHtml += `<span class="pd-buff-tag" style="background:#4c1d95; color:#fff;">🌗 Moon ${b.moonStacks}/5</span>`;
    if (b.bullStacks > 0) buffHtml += `<span class="pd-buff-tag" style="background:#b45309; color:#fff;">♉ Bull ${b.bullStacks}/5</span>`;
    if (b.tauntedBy) buffHtml += `<span class="pd-buff-tag" style="background:#dc2626; color:#fff;">🎯 Taunted</span>`;
    const itemsHtml = b.items.length > 0 ? b.items.map(it => `<span style="background:rgba(255,255,255,0.1); padding:2px 6px; border-radius:4px; font-size:9px;">${it.logo} ${it.name}</span>`).join(" ") : "<span style='color:#64748b; font-size:9px;'>None</span>";
    const isMieyun = b.character && b.character.id === "mieyun";
    const ultTitleStr = (b.character && b.character.ultName) ? `${isMieyun ? "🌸" : "♦️"} ${b.character.ultName}` : "Ultimate";
    const dmdDisplay = isMieyun ? `💮 ${b.ultCharge}/${b.maxUltCharge}` : `♦️ ${b.diamonds}/${b.maxDiamonds}`;

    container.innerHTML = `
      <div class="mod-card" style="border-color:${teamCol}; gap:6px;">
        <div style="display:flex; gap:10px; align-items:center;">
          <canvas data-sumi-char="${b.character ? b.character.id : "mieyun"}" data-sumi-size="56" style="border-radius:50%; flex-shrink:0;"></canvas>
          <div style="flex:1; min-width:0;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:10px; font-weight:900; color:#94a3b8;">${b.slotKey.toUpperCase()} · ${terrainStr}</span>
              <span style="font-size:9px; font-weight:800; color:#94a3b8;">${_behLabel}</span>
            </div>
            <div style="font-size:18px; font-weight:900; color:${teamCol};">${b.name}</div>
            <div style="font-size:11px; font-weight:800;">HP ${b.hp}/${b.maxHp} · ATK ${Math.round(b.atkMultiplier * 100)}%</div>
          </div>
        </div>
        <div class="mod-header" style="margin-top:6px;">States</div>
        <div>${buffHtml || '<span style="color:#64748b; font-size:9px;">Clean</span>'}</div>
        <div class="mod-header" style="margin-top:6px; font-size:9px;">🎒 Items</div>
        <div style="display:flex; gap:4px; flex-wrap:wrap;">${itemsHtml}</div>
      </div>
      <div class="mod-card" style="border-color:#38bdf8;">
        <div class="mod-header">💠 Ability</div>
        <div class="mod-text">${b.character ? (b.character.talentDesc || "None") : "None"}</div>
      </div>
      <div class="mod-card" style="border-color:#a855f7;">
        <div class="mod-header"><span>${ultTitleStr}</span><span style="font-size:9px; color:#ffd700;">${dmdDisplay}</span></div>
        <div class="mod-text">${b.character ? (b.character.ultDesc || "None") : "None"}</div>
      </div>
      <div class="mod-card" style="margin-bottom:0;">
        <div class="mod-header"><span>Moveset</span></div>
        <div style="width:100%;">${getWheelTableHtml(wheelSlices, b)}</div>
      </div>`;
    hydrateSumiPortraits(container);
  }

  function getWheelTableHtml(slices, ball = null) {
    let html = `<table class="pd-table"><tr><th style="text-align:center;">Size</th><th>Attack</th><th style="text-align:right;">Damage</th></tr>`;
    const weight = Math.floor(100 / slices.length);
    slices.forEach(s => {
      let dmgText = "-"; let rowClass = "row-flat";
      const atkName = s.moveName || s.label;
      const disp = ball ? getEffectiveSliceDisplay(s, ball) : null;
      if (s.tableDmg) { dmgText = s.tableDmg; rowClass = "row-heal"; }
      else if (s.type === "MISS") { dmgText = "MISS"; rowClass = "row-miss"; }
      else if (s.type === "HEAL" || s.type === "EXPAND_HEAL") { dmgText = "+" + (s.value || s.healVal || 0) + " 💚"; rowClass = "row-heal"; }
      else if (s.type === "PURPLE_CHARGE") {
        if (ball) {
          const effMain = Math.max(1, Math.round((s.dmg + getOpheliaTalentBonusDmg(ball)) * (ball.atkMultiplier || 1.0)));
          const effBlast = s.blastDmg ? Math.max(1, Math.round((s.blastDmg + getOpheliaTalentBonusDmg(ball)) * (ball.atkMultiplier || 1.0))) : 0;
          const th = Math.max(1, (s.threshold || 4) - (ball.chargeThresholdReduction || 0));
          dmgText = effBlast ? `${effMain}-${effBlast}🟣${th}` : `${effMain}🟣${th}`;
        } else {
          dmgText = s.blastDmg ? `${s.dmg}-${s.blastDmg}🟣${s.threshold || ""}` : `${s.dmg}🟣${s.threshold || ""}`;
        }
        rowClass = "row-charge";
      }
      else if (s.type === "COIN_CHARGE") { dmgText = (disp ? disp.label : `${s.dmg}🪙${s.threshold || ""}`); rowClass = "row-charge"; }
      else if (s.type === "MULTI_HIT") { dmgText = (disp && disp.boosted ? disp.label : `${s.value}×`); rowClass = "row-multi"; }
      else if (s.type === "BLAST_STRIKE") {
        if (ball) {
          const effMain = Math.max(1, Math.round((s.value + (ball.flatAtkBonus || 0) + getOpheliaTalentBonusDmg(ball)) * (ball.atkMultiplier || 1.0)));
          const effBlast = Math.max(1, Math.round((s.blastDmg + getOpheliaTalentBonusDmg(ball)) * (ball.atkMultiplier || 1.0)));
          dmgText = `${effMain}-${effBlast} BLST`;
        } else {
          dmgText = `${s.value}-${s.blastDmg} BLST`;
        }
        rowClass = "row-multi";
      }
      else if (s.type === "HEAL_RESPIN") { dmgText = `+${s.value} 🎶`; rowClass = "row-heal"; }
      else if (s.type === "FIRE_SPARK") { dmgText = (disp && disp.boosted ? disp.label : `${s.value} 🎇`); rowClass = "row-multi"; }
      else if (s.type === "PRAETOR_REACH") { dmgText = (disp && disp.boosted ? disp.label : `${s.dmg || 2} + ${s.value || 1}🌗`); rowClass = "row-charge"; }
      else if (s.type === "DURATION_HEAL") { dmgText = `+${s.value} 🟢 ${s.duration || 2}`; rowClass = "row-heal"; }
      else if (s.type === "DOT") { dmgText = `${s.dmg} 🔵 ${s.turns}t`; rowClass = "row-dot"; }
      else if (s.type === "RECOIL_FLAT") { dmgText = (disp && disp.boosted ? disp.label : `${s.value} (-${s.recoil} HP)`); rowClass = "row-recoil"; }
      else if (s.value !== undefined) dmgText = (disp && disp.boosted ? disp.label : String(s.value));
      html += `<tr class="${rowClass}"><td class="pd-td-size">${weight}</td><td>${atkName}</td><td class="pd-td-dmg">${dmgText}</td></tr>`;
    });
    return html + `</table>`;
  }

  // Turn Order & Battle Log Modals
  function openTurnOrderModal() {
    gamePaused = true;
    const list = document.getElementById("turnOrderList");
    if (list) {
      list.innerHTML = "";
      turnQueue.forEach((actor, i) => {
        const isCurrent = i === turnPos;
        const isWolf = actor instanceof Wolf;
        const name = isWolf ? "🐺 Wolf" : actor.name;
        const tCol = teamColor(isWolf ? actor.owner.team : actor.team);
        const el = document.createElement("div");
        el.className = "battler-stat-box";
        el.style.cssText = `border-left:4px solid ${tCol}; opacity:${actor.hp <= 0 ? 0.4 : 1}; ${isCurrent ? "background:rgba(255,215,0,0.15); border-color:#ffd700;" : ""}`;
        el.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><div><span style="color:#ffd700; font-weight:bold;">#${i + 1}</span> ${name} ${isCurrent ? '<span style="background:#ffd700; color:#111; padding:1px 6px; border-radius:8px; font-size:8px; margin-left:4px;">NOW</span>' : ""}</div><div style="color:${tCol}; font-size:9px;">${actor.hp <= 0 ? "KO" : `HP ${actor.hp}/${actor.maxHp || 3}`}</div></div>`;
        list.appendChild(el);
      });
    }
    const m = document.getElementById("turnOrderModal"); if (m) m.classList.remove("hidden");
  }
  function closeTurnOrderModal() { const m = document.getElementById("turnOrderModal"); if (m) m.classList.add("hidden"); gamePaused = false; }

  let battleLogFilter = "ALL";
  function classifyLogEntry(entry) {
    if (!entry) return "DMG";
    if (/[🏃🌊🎯🤖🟣🪙🟢🎲]/.test(entry) || /moved|charge|rolled|taunt|water|meadow|beach|trail|spark|cove|duel/i.test(entry)) return "MOVE";
    if (/[💚🩹🔥🌸🌺👑🌗♉🥀🐉]/.test(entry) || /heal|blossom|edict|flower|bonfire|medickit|reviv|mounts|sky dragon/i.test(entry)) return "HEAL";
    return "DMG";
  }
  function setBattleLogFilter(f) {
    battleLogFilter = f || "ALL";
    ["ALL", "DMG", "MOVE", "HEAL"].forEach(k => { const btn = document.getElementById("logTab" + k); if (btn) btn.classList.toggle("active", k === battleLogFilter); });
    const container = document.getElementById("battleLogContainer");
    if (!container) return;
    const rows = battleLogs.filter(entry => battleLogFilter === "ALL" || classifyLogEntry(entry) === battleLogFilter);
    const catColors = { DMG: "#f87171", MOVE: "#38bdf8", HEAL: "#4ade80" };
    container.innerHTML = rows.length === 0
      ? "<div style='color:#777; font-size:10px; text-align:center; padding:12px;'>No matching log entries.</div>"
      : rows.map(e => {
          const cat = classifyLogEntry(e);
          const col = catColors[cat] || "#ffd166";
          return `<div class="log-entry" style="border-left-color:${col};">${e.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</div>`;
        }).join("");
  }
  function openBattleLogModal() { gamePaused = true; setBattleLogFilter("ALL"); const m = document.getElementById("battleLogModal"); if (m) m.classList.remove("hidden"); }
  function closeBattleLogModal() { const m = document.getElementById("battleLogModal"); if (m) m.classList.add("hidden"); gamePaused = false; }

  // Information Hub & Fighter Codex (With Sumi-e Character Sprites)
  const ENV_CODEX_ITEMS = [
    // 1) Trees
    { id: "tree_palm",    cat: "TREES",  name: "Coconut Palm", color: "#4ade80", drawKind: "TREE", subtype: "palm",    desc: "Curved coastal palm along the sandy berm with 8 wind-swaying fronds and coconuts." },
    { id: "tree_oak",     cat: "TREES",  name: "Oak Tree",     color: "#4ade80", drawKind: "TREE", subtype: "oak",     desc: "Broad-canopied meadow oak with layered scalloped foliage clouds." },
    { id: "tree_pine",    cat: "TREES",  name: "Pine Tree",    color: "#4ade80", drawKind: "TREE", subtype: "pine",    desc: "Tiered evergreen pine swaying gently in the cove breeze." },
    { id: "tree_willow",  cat: "TREES",  name: "Willow Tree",  color: "#4ade80", drawKind: "TREE", subtype: "willow",  desc: "Drooping willow strands that ripple above the meadow grass." },
    { id: "tree_sakura",  cat: "TREES",  name: "Sakura Tree",  color: "#f472b6", drawKind: "TREE", subtype: "sakura",  desc: "Pink cherry blossom canopy over dark ink-brush branches." },
    { id: "tree_maple",   cat: "TREES",  name: "Maple Tree",   color: "#f97316", drawKind: "TREE", subtype: "maple",   desc: "Crimson and amber autumn maple foliage cluster." },
    { id: "tree_cypress", cat: "TREES",  name: "Cypress Tree", color: "#34d399", drawKind: "TREE", subtype: "cypress", desc: "Tall, slender Mediterranean cypress column." },
    { id: "tree_birch",   cat: "TREES",  name: "Birch Tree",   color: "#a3e635", drawKind: "TREE", subtype: "birch",   desc: "Pale white-and-ink banded birch trunk with lime-green leaves." },
    { id: "tree_baobab",  cat: "TREES",  name: "Baobab Tree",  color: "#84cc16", drawKind: "TREE", subtype: "baobab",  desc: "Thick-trunked baobab with a wide, wind-brushed crown." },

    // 2) Flora (Grass, Bushes, Rocks, Kelp, Lily Pads, Wildflowers)
    { id: "flora_meadow",  cat: "FLORA", name: "Meadow Grass", color: "#86efac", drawKind: "FLORA", subtype: "meadow",  desc: "Swaying meadow blades that deflect when fighters pass nearby." },
    { id: "flora_reed",    cat: "FLORA", name: "Shore Reed",   color: "#86efac", drawKind: "FLORA", subtype: "reed",    desc: "Tall shoreline reed stalks with seed heads near the water edge." },
    { id: "flora_fescue",  cat: "FLORA", name: "Fescue Grass", color: "#86efac", drawKind: "FLORA", subtype: "fescue",  desc: "Fine tufted fescue blades across sunlit meadow patches." },
    { id: "flora_fern",    cat: "FLORA", name: "Fern Frond",   color: "#86efac", drawKind: "FLORA", subtype: "fern",    desc: "Arched twin fern fronds swaying in the cove wind." },
    { id: "bush_berry",    cat: "FLORA", name: "Berry Bush",   color: "#fb7185", drawKind: "FLORA", subtype: "berry",   desc: "Rounded green shrub dotted with crimson berries." },
    { id: "bush_holly",    cat: "FLORA", name: "Holly Bush",   color: "#34d399", drawKind: "FLORA", subtype: "holly",   desc: "Dense dark-green holly bush with bright red berries." },
    { id: "bush_azalea",   cat: "FLORA", name: "Azalea Bush",  color: "#f472b6", drawKind: "FLORA", subtype: "azalea",  desc: "Flowering shrub accented with pink azalea blooms." },
    { id: "bush_bamboo",   cat: "FLORA", name: "Bamboo Bush",  color: "#a3e635", drawKind: "FLORA", subtype: "bamboo_bush", desc: "Slender olive-green bamboo shoots bending in the breeze." },
    { id: "rock_coastal",  cat: "FLORA", name: "Coastal Rock", color: "#94a3b8", drawKind: "ROCK",  subtype: "0",       desc: "Solid coastal boulder with layered top & highlight domes." },
    { id: "rock_mossy",    cat: "FLORA", name: "Mossy Rock",   color: "#4ade80", drawKind: "ROCK",  subtype: "1",       desc: "Slate boulder topped with a patch of lush green moss." },
    { id: "rock_sandstone",cat: "FLORA", name: "Sandstone",    color: "#dbb086", drawKind: "ROCK",  subtype: "2",       desc: "Warm sandstone rock formation along the shore." },
    { id: "rock_basalt",   cat: "FLORA", name: "Basalt Rock",  color: "#71717a", drawKind: "ROCK",  subtype: "3",       desc: "Dark volcanic basalt boulder with mossy trim." },
    { id: "flora_kelp",    cat: "FLORA", name: "Sea Kelp",     color: "#2dd4bf", drawKind: "KELP",  subtype: "kelp",    desc: "Underwater swaying kelp blades in the shallow cove." },
    { id: "flora_lily",    cat: "FLORA", name: "Lily & Lotus", color: "#fda4af", drawKind: "LILY",  subtype: "lotus",   desc: "Floating lily pad topped with a pink lotus blossom." },
    { id: "flora_flower",  cat: "FLORA", name: "Wildflower",   color: "#fde047", drawKind: "FLOWER",subtype: "daisy",   desc: "Swaying meadow wildflower with golden petals." },

    // 3) Fauna
    { id: "fauna_koi",     cat: "FAUNA", name: "Calico Koi",   color: "#fb923c", drawKind: "KOI",   subtype: "koi",     desc: "Swims and wags through shallow cove water while avoiding land." },
    { id: "fauna_frog",    cat: "FAUNA", name: "Cove Frog",    color: "#4ade80", drawKind: "FROG",  subtype: "frog",    desc: "Rests on lily pads and hops/swims across the pond." },
    { id: "fauna_wolf",    cat: "FAUNA", name: "Spirit Wolf",  color: "#c084fc", drawKind: "WOLF",  subtype: "wolf",    desc: "3-HP wolf summon that joins turn order and bites foes for 1 DMG." },
    { id: "fauna_dragon",  cat: "FAUNA", name: "Fire Dragons (4)", color: "#f97316", drawKind: "DRAGON", subtype: "all_dragons", desc: "All 4 Fire Dragon variants summoned by Ignius: Cinder Wyvern, Magma Drake, Solar Serpent, and Hellfire Sovereign." },
    { id: "fauna_goblin",  cat: "FAUNA", name: "Goblin",       color: "#84cc16", drawKind: "GOBLIN", subtype: "goblin", desc: "Hostile cove mob (HP 3, ATK 10) armed with a wooden club. Attacks anyone within a 5×5 radius, calls reinforcements at 3 🔸, and has a 1/6 chance to summon a goblin on death." },

    // 4) Environment (Water)
    { id: "env_water",     cat: "WATER", name: "Cove Water",   color: "#38bdf8", drawKind: "WATER", subtype: "cove_water", desc: "Coastal cove water rendered directly from the map bathymetry, waves, swells, and sun glints." },

    // 5) Builds
    { id: "build_hut",     cat: "BUILDS",name: "Cove Hut",     color: "#f59e0b", drawKind: "HUT",   subtype: "hut",     desc: "Solid timber hut with a south doorway; roof fades when entered." },
    { id: "build_bonfire", cat: "BUILDS",name: "Bonfire",      color: "#fb923c", drawKind: "BONFIRE",subtype: "bonfire",desc: "5-turn campfire build that heals nearby allies at turn start." }
  ];

  let envCodexCategory = "ALL";
  let currentEnvDetailIndex = 0;

  let _envSimRaf = null;
  let _activeEnvSimItem = null;
  let _activeEnvSimCanvas = null;

  function stopEnvMiniSim() {
    if (_envSimRaf) {
      cancelAnimationFrame(_envSimRaf);
      _envSimRaf = null;
    }
    _activeEnvSimItem = null;
    _activeEnvSimCanvas = null;
  }

  function renderMiniMapSimulatorFrame(canvasEl, item, widthPx, heightPx, simTime) {
    if (!canvasEl || !item) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(48, widthPx);
    const h = Math.max(48, heightPx);
    canvasEl.width = Math.round(w * dpr);
    canvasEl.height = Math.round(h * dpr);
    canvasEl.style.width = w + "px";
    canvasEl.style.height = h + "px";
    const c = canvasEl.getContext("2d");
    if (!c) return;

    const pal = getCovePalette();
    c.save();
    c.scale(dpr, dpr);

    const prevTime = coveEnv.simTime;
    coveEnv.simTime = simTime;

    const isAquaticItem = (item.drawKind === "WATER" || item.drawKind === "KELP" || item.drawKind === "LILY" || item.drawKind === "KOI" || item.drawKind === "FROG");
    if (isAquaticItem) {
      // Render directly from the map's water & shore layers (`getCoastlineX`, shallows, knee, waist, swells, breaking waves, glints, swash foam)
      const focusY = 750;
      const shoreAtFocus = getCoastlineX(focusY);
      const viewW = item.drawKind === "WATER" ? 340 : 220;
      const viewH = item.drawKind === "WATER" ? 240 : 170;
      const viewX = item.drawKind === "WATER" ? (shoreAtFocus - 110) : (shoreAtFocus + 42);
      const viewY = focusY - viewH * 0.5;

      c.save();
      c.scale(w / viewW, h / viewH);
      c.translate(-viewX, -viewY);

      if (item.drawKind === "WATER") {
        c.fillStyle = coveSandPatterns[coveEnv.timeOfDay] || pal.sand;
        c.fillRect(viewX - 20, viewY - 20, viewW + 40, viewH + 40);
        c.fillStyle = pal.dampSand;
        c.globalAlpha = 0.45;
        c.beginPath();
        c.moveTo(viewX + viewW + 30, viewY - 20);
        for (let y = viewY - 20; y <= viewY + viewH + 20; y += 16) {
          c.lineTo(getCoastlineX(y) - 36 + Math.sin(y * 0.025) * 8, y);
        }
        c.lineTo(viewX + viewW + 30, viewY + viewH + 20);
        c.closePath();
        c.fill();
        c.globalAlpha = 1.0;
      } else {
        c.fillStyle = "#16688a";
        c.fillRect(viewX - 20, viewY - 20, viewW + 40, viewH + 40);
      }

      renderMapWaterOnTarget(c, pal, viewX, viewY, viewW, viewH);
      c.restore();
    } else {
      c.fillStyle = coveMeadowPatterns[coveEnv.timeOfDay] || pal.meadow;
      c.fillRect(0, 0, w, h);
      // Subtle path strip in bottom-right of mini-map
      c.fillStyle = coveEnv.timeOfDay === "night" ? "#363027" : "#caa878";
      c.beginPath();
      c.ellipse(w * 0.5, h * 0.84, w * 0.42, Math.max(6, h * 0.08), 0, 0, Math.PI * 2);
      c.fill();
    }


    const scaleFactor = Math.min(w / 110, h / 110);

    c.save();
    if (item.drawKind === "TREE") {
      c.translate(w * 0.5, h * 0.84);
      const fovScale = Math.min(w / 185, h / 145) * (item.subtype === "palm" ? 0.86 : 0.95);
      const sc = Math.max(0.55, Math.min(1.25, fovScale));
      c.scale(sc, sc);
      drawCoveTree({ x: 0, y: 0, type: item.subtype, scale: 0.82, lean: 0.75, phase: 0.6 }, pal, c);
    } else if (item.drawKind === "ROCK") {
      c.translate(w * 0.5, h * 0.56);
      const sc = Math.max(0.8, Math.min(1.8, scaleFactor * 1.25));
      c.scale(sc, sc);
      drawCoveBoulder({ x: 0, y: 0, rx: 24, ry: 17, h: 20 }, pal, parseInt(item.subtype, 10) || 0, c);
    } else if (item.drawKind === "FLORA") {
      c.translate(w * 0.5, h * 0.64);
      const sc = Math.max(1.1, Math.min(2.4, scaleFactor * 1.85));
      c.scale(sc, sc);
      const sway = Math.sin(simTime * 2.5) * 0.14;
      const st = item.subtype;
      if (st === "berry") {
        c.fillStyle = "#2f6f44"; c.beginPath(); c.arc(0, -4, 8.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#f43f5e"; c.beginPath(); c.arc(-3.5, -5.5, 2.2, 0, Math.PI * 2); c.arc(3.5, -3, 2.2, 0, Math.PI * 2); c.arc(0, -1.5, 1.9, 0, Math.PI * 2); c.fill();
      } else if (st === "holly") {
        c.fillStyle = "#1f5c38"; c.beginPath(); c.ellipse(0, -4, 9.5, 6.2, sway * 0.4, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#ef4444"; c.beginPath(); c.arc(1.5, -5, 2.0, 0, Math.PI * 2); c.arc(-2.5, -3, 1.7, 0, Math.PI * 2); c.fill();
      } else if (st === "azalea") {
        c.fillStyle = "#357a4b"; c.beginPath(); c.arc(0, -4, 9, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#f472b6"; c.beginPath(); c.arc(-3, -6.5, 2.4, 0, Math.PI * 2); c.arc(3, -4.5, 2.4, 0, Math.PI * 2); c.arc(0, -2, 2.1, 0, Math.PI * 2); c.fill();
      } else if (st === "bamboo_bush") {
        c.strokeStyle = "#4d7c0f"; c.lineWidth = 2.6; c.lineCap = "round";
        for (let b = -1; b <= 1; b++) {
          c.beginPath(); c.moveTo(b * 3.8, 3); c.lineTo(b * 3.8 + Math.sin(sway) * 14, -14); c.stroke();
        }
      } else if (st === "reed") {
        c.strokeStyle = "#4a8c4a"; c.lineWidth = 2.2; c.lineCap = "round";
        for (let b = -1; b <= 1; b++) {
          const tx = b * 3.2 + Math.sin(sway) * 15;
          const ty = -13 + Math.abs(b) * 2;
          c.beginPath(); c.moveTo(b * 3.2, 3); c.lineTo(tx, ty); c.stroke();
          if (b === 0) {
            c.fillStyle = "#8d6e4e"; c.beginPath(); c.ellipse(tx, ty + 2, 2.0, 4.5, sway, 0, Math.PI * 2); c.fill();
          }
        }
      } else if (st === "fern") {
        c.strokeStyle = "#2d7a47"; c.lineWidth = 2.0; c.lineCap = "round";
        for (const side of [-1, 1]) {
          c.beginPath(); c.moveTo(0, 3); c.quadraticCurveTo(side * 8 + Math.sin(sway) * 4, -7, side * 14 + Math.sin(sway) * 6, -2); c.stroke();
        }
      } else if (st === "fescue") {
        c.strokeStyle = "#74b85c"; c.lineWidth = 1.7; c.lineCap = "round";
        for (let b = -2; b <= 2; b++) {
          c.beginPath(); c.moveTo(0, 3); c.lineTo(b * 3.4 + Math.sin(sway) * 8, -11); c.stroke();
        }
      } else {
        c.strokeStyle = "#4caf50"; c.lineWidth = 2.1; c.lineCap = "round";
        for (let b = -1; b <= 1; b++) {
          c.beginPath(); c.moveTo(b * 2.6, 3); c.lineTo(b * 3.4 + Math.sin(sway) * 9, -13); c.stroke();
        }
      }
    } else if (item.drawKind === "KELP") {
      c.translate(w * 0.5, h * 0.78);
      const sc = Math.max(1.0, Math.min(2.1, scaleFactor * 1.55));
      c.scale(sc, sc);
      const sway = Math.sin(simTime * 2.2) * 7;
      c.strokeStyle = "#2dd4bf"; c.lineWidth = 3.2; c.lineCap = "round";
      c.beginPath(); c.moveTo(0, 4); c.quadraticCurveTo(sway * 0.6, -10, sway, -22); c.stroke();
      c.fillStyle = "#14b8a6";
      c.beginPath(); c.ellipse(sway * 0.5 - 3, -9, 4.8, 1.9, -0.4, 0, Math.PI * 2); c.ellipse(sway * 0.8 + 3, -16, 4.5, 1.8, 0.4, 0, Math.PI * 2); c.fill();
    } else if (item.drawKind === "LILY") {
      c.translate(w * 0.5, h * 0.52);
      const sc = Math.max(1.1, Math.min(2.2, scaleFactor * 1.65));
      c.scale(sc, sc);
      const bob = Math.sin(simTime * 1.8) * 1.5;
      c.translate(0, bob);
      c.fillStyle = "#3b8c52"; c.strokeStyle = "#245c34"; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 14, 0.25, Math.PI * 2 - 0.25); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#ff9ebb";
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        c.beginPath(); c.ellipse(2 + Math.cos(pa) * 2.8, -1 + Math.sin(pa) * 2.8, 4.0, 2.2, pa, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = "#ffd166"; c.beginPath(); c.arc(2, -1, 2.2, 0, Math.PI * 2); c.fill();
    } else if (item.drawKind === "FLOWER") {
      c.translate(w * 0.5, h * 0.66);
      const sc = Math.max(1.2, Math.min(2.4, scaleFactor * 1.9));
      c.scale(sc, sc);
      const swayX = Math.sin(simTime * 2.8) * 2.0;
      c.strokeStyle = "#3a7d44"; c.lineWidth = 1.7;
      c.beginPath(); c.moveTo(0, 4); c.lineTo(swayX, -7); c.stroke();
      c.fillStyle = "#fde047"; c.beginPath(); c.arc(swayX, -7, 4.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#f97316"; c.beginPath(); c.arc(swayX, -7, 1.8, 0, Math.PI * 2); c.fill();
    } else if (item.drawKind === "KOI") {
      c.translate(w * 0.5, h * 0.52);
      const sc = Math.max(1.1, Math.min(2.2, scaleFactor * 1.65));
      c.scale(sc, sc);
      const wag = Math.sin(simTime * 7.8) * 0.45;
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.moveTo(-9, 0);
      c.quadraticCurveTo(-15, Math.sin(wag) * 5 - 4, -18, Math.sin(wag) * 5);
      c.quadraticCurveTo(-15, Math.sin(wag) * 5 + 4, -9, 0);
      c.fill();
      c.beginPath(); c.moveTo(11, 0); c.quadraticCurveTo(2, -5, -9, 0); c.quadraticCurveTo(2, 5, 11, 0); c.fill();
      c.fillStyle = "#ff5e3a";
      c.beginPath(); c.ellipse(3, -1, 3.2, 2.0, 0.2, 0, Math.PI * 2); c.ellipse(-3, 1, 2.4, 1.6, -0.3, 0, Math.PI * 2); c.fill();
    } else if (item.drawKind === "FROG") {
      c.translate(w * 0.5, h * 0.54);
      const sc = Math.max(1.2, Math.min(2.4, scaleFactor * 1.9));
      c.scale(sc, sc);
      const kick = Math.sin(simTime * 5.0) * 1.5;
      c.strokeStyle = "#387654"; c.lineWidth = 1.8; c.lineCap = "round";
      c.beginPath(); c.moveTo(-2, -2.5); c.lineTo(-6.5, -4.5 + kick * 0.5); c.moveTo(-2, 2.5); c.lineTo(-6.5, 4.5 - kick * 0.5); c.stroke();
      c.fillStyle = "#4c956c"; c.beginPath(); c.ellipse(0, 0, 5.2, 3.8, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#ffd166"; c.beginPath(); c.arc(3, -2.2, 1.4, 0, Math.PI * 2); c.arc(3, 2.2, 1.4, 0, Math.PI * 2); c.fill();
    } else if (item.drawKind === "WOLF") {
      c.translate(w * 0.5, h * 0.64);
      const sc = Math.max(0.95, Math.min(1.9, scaleFactor * 1.45));
      c.scale(sc, sc);
      const tailWag = Math.sin(simTime * 7) * 0.3;
      c.fillStyle = "rgba(12, 22, 26, 0.28)"; c.beginPath(); c.ellipse(0, 3, 15, 6, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.translate(-11, -10); c.rotate(-0.45 + tailWag);
      c.fillStyle = "#3b3355"; c.strokeStyle = "#14181d"; c.lineWidth = 2.0;
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-8, -6, -13, -1); c.quadraticCurveTo(-7, 4, 0, 2); c.closePath(); c.fill(); c.stroke();
      c.restore();
      c.strokeStyle = "#14181d"; c.lineWidth = 3.0; c.lineCap = "round";
      c.beginPath(); c.moveTo(-7, -7); c.lineTo(-8, 0); c.moveTo(7, -7); c.lineTo(8, 0); c.stroke();
      c.fillStyle = "#474066"; c.strokeStyle = "#14181d"; c.lineWidth = 2.2;
      c.beginPath(); c.ellipse(0, -10, 12.5, 6.8, -0.06, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(11.5, -16.5, 6.2, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#fde047"; c.beginPath(); c.arc(13.8, -17.5, 1.35, 0, Math.PI * 2); c.fill();
    } else if (item.drawKind === "DRAGON") {
      const positions = [
        { x: w * 0.27, y: h * 0.38 },
        { x: w * 0.73, y: h * 0.38 },
        { x: w * 0.27, y: h * 0.80 },
        { x: w * 0.73, y: h * 0.80 }
      ];
      const sc = Math.max(0.45, Math.min(0.95, scaleFactor * 0.62));
      IGNIS_DRAGON_DESIGNS.forEach((dObj, i) => {
        c.save();
        c.translate(positions[i].x, positions[i].y);
        drawSumiFireDragon(c, { design: dObj, simTime: simTime + i * 0.7, mode: "PREVIEW", facing: i % 2 === 0 ? 0 : Math.PI, isMoving: true, scale: sc, showHpBadge: false });
        if (w >= 180) {
          c.fillStyle = "#fde047";
          c.font = "bold 8px sans-serif";
          c.textAlign = "center";
          c.fillText(dObj.name.replace(/^\d+\.\s*/, ""), 0, 14);
        }
        c.restore();
      });
    } else if (item.drawKind === "GOBLIN") {
      c.translate(w * 0.5, h * 0.72);
      const sc = Math.max(0.95, Math.min(1.85, scaleFactor * 1.35));
      drawSumiGoblin(c, { simTime, facing: 0, isMoving: true, swingProgress: (Math.sin(simTime * 3.5) > 0.4 ? (simTime * 3.5) % 1 : 0), scale: sc });
    } else if (item.drawKind === "HUT") {
      c.translate(w * 0.5, h * 0.54);
      const sc = Math.max(0.42, Math.min(0.95, scaleFactor * 0.62));
      c.scale(sc, sc);
      c.fillStyle = "#c89d6c"; c.strokeStyle = "#582f0e"; c.lineWidth = 5;
      c.fillRect(-55, -25, 110, 82); c.strokeRect(-55, -25, 110, 82);
      c.fillStyle = "#b07d4f";
      c.beginPath(); c.moveTo(-66, -23); c.lineTo(0, -62); c.lineTo(66, -23); c.closePath(); c.fill(); c.stroke();
    } else if (item.drawKind === "BONFIRE") {
      c.translate(w * 0.5, h * 0.60);
      const sc = Math.max(0.9, Math.min(2.0, scaleFactor * 1.45));
      c.scale(sc, sc);
      drawAnimatedBonfire({ x: 0, y: 0, radius: 22, turnsRemaining: 5 }, simTime, c);
    }
    c.restore();

    coveEnv.simTime = prevTime;
    c.restore();
  }

  function startEnvMiniSimLoop(canvasEl, item, widthPx, heightPx) {
    stopEnvMiniSim();
    _activeEnvSimCanvas = canvasEl;
    _activeEnvSimItem = item;
    const t0 = performance.now();
    const step = (now) => {
      if (!_activeEnvSimCanvas || !_activeEnvSimItem) return;
      const elapsed = (now - t0) / 1000;
      renderMiniMapSimulatorFrame(_activeEnvSimCanvas, _activeEnvSimItem, widthPx, heightPx, elapsed);
      _envSimRaf = requestAnimationFrame(step);
    };
    _envSimRaf = requestAnimationFrame(step);
  }

  function drawEnvObjectPreview(canvasEl, item, size = 56) {
    renderMiniMapSimulatorFrame(canvasEl, item, size, size, 1.15);
  }

  function setEnvCodexCategory(cat) {
    envCodexCategory = cat || "ALL";
    document.querySelectorAll("#envCategoryTabs button[data-envcat]").forEach(btn => {
      const active = btn.getAttribute("data-envcat") === envCodexCategory;
      btn.style.background = active ? "#0284c7" : "#153440";
      btn.style.color = active ? "#ffffff" : "#e2f5fa";
      btn.style.borderColor = active ? "#38bdf8" : "#325e6e";
    });
    renderEnvironmentCodex();
  }

  function getFilteredEnvItems() {
    if (envCodexCategory === "ALL") return ENV_CODEX_ITEMS;
    return ENV_CODEX_ITEMS.filter(it => it.cat === envCodexCategory);
  }

  function openEnvironmentCodex() {
    const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.add("hidden");
    const em = document.getElementById("environmentCodexMenu"); if (em) em.classList.remove("hidden");
    setEnvCodexCategory(envCodexCategory || "ALL");
  }

  function renderEnvironmentCodex() {
    const box = document.getElementById("environmentListBox");
    if (!box) return;
    box.innerHTML = "";
    const list = getFilteredEnvItems();
    list.forEach((it) => {
      const tile = document.createElement("div");
      tile.className = "item-logo-box";
      tile.style.borderColor = it.color || "#2b4c59";
      tile.style.background = "rgba(15, 36, 46, 0.9)";
      tile.style.overflow = "hidden";
      tile.style.padding = "6px 4px";
      const cv = document.createElement("canvas");
      cv.style.maxWidth = "100%";
      cv.style.maxHeight = "44px";
      cv.style.objectFit = "contain";
      cv.style.borderRadius = "6px";
      try { drawEnvObjectPreview(cv, it, 42); } catch (e) {}
      const lbl = document.createElement("div");
      lbl.className = "item-logo-name";
      lbl.style.color = "#ffffff";
      lbl.style.fontSize = "10px";
      lbl.textContent = it.name;
      tile.appendChild(cv);
      tile.appendChild(lbl);
      tile.onclick = () => {
        const globalIdx = ENV_CODEX_ITEMS.indexOf(it);
        showEnvDetail(globalIdx >= 0 ? globalIdx : 0);
      };
      box.appendChild(tile);
    });
  }

  function showEnvDetail(idx) {
    currentEnvDetailIndex = (idx + ENV_CODEX_ITEMS.length) % ENV_CODEX_ITEMS.length;
    const it = ENV_CODEX_ITEMS[currentEnvDetailIndex];
    const m = document.getElementById("envDetailModal");
    const ti = document.getElementById("envDetailTitle");
    const b = document.getElementById("envDetailBox");
    if (!m || !b || !it) return;
    if (ti) ti.innerText = `${it.name.toUpperCase()} (${currentEnvDetailIndex + 1}/${ENV_CODEX_ITEMS.length})`;
    const simW = 290;
    const simH = 175;
    b.innerHTML = `<div class="battler-stat-box" style="border-color:${it.color || "#2ec4b6"}; text-align:center; padding:10px 8px;"><div style="display:flex; justify-content:center; margin-bottom:8px;"><canvas id="envDetailCanvas" style="border-radius:10px; border:1.5px solid #2ec4b6;"></canvas></div><div style="font-size:13px; font-weight:bold; color:#ffd700; margin-bottom:4px;">${it.name}</div><div style="font-size:10px; color:#e2e8f0; line-height:1.45; margin-bottom:6px;">${it.desc}</div><div style="font-size:9px; color:#38bdf8;">Mini Map Simulator · ${it.cat}</div></div>`;
    m.classList.remove("hidden");
    const dCv = document.getElementById("envDetailCanvas");
    startEnvMiniSimLoop(dCv, it, simW, simH);
  }

  function navigateEnvDetail(dir) { showEnvDetail(currentEnvDetailIndex + dir); }
  function closeEnvDetailModal() {
    stopEnvMiniSim();
    const m = document.getElementById("envDetailModal");
    if (m) m.classList.add("hidden");
  }

  function openInfoHub() { enforceFullscreen(); const mm = document.getElementById("mainMenu"); if (mm) mm.classList.add("hidden"); const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.remove("hidden"); }
  function closeInfoHub() { const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.add("hidden"); const mm = document.getElementById("mainMenu"); if (mm) mm.classList.remove("hidden"); }
  function openRulesCodex() { const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.add("hidden"); const rc = document.getElementById("rulesCodexMenu"); if (rc) rc.classList.remove("hidden"); }
  let currentCharDetailIndex = 0;
  function openCharacterCodex() { const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.add("hidden"); const cc = document.getElementById("charCodexMenu"); if (cc) cc.classList.remove("hidden"); renderCharNameList(); }

  function renderCharNameList() {
    const g = document.getElementById("charNamesGrid"); if (!g) return;
    g.innerHTML = "";
    CHARACTERS.forEach((c, idx) => {
      const t = document.createElement("div");
      t.className = "char-select-tile"; t.style.borderColor = c.color;
      t.innerHTML = `<canvas data-sumi-char="${c.id}" data-sumi-size="54"></canvas><div class="item-logo-name" style="color:${c.color}; font-size:11px;">${c.name}</div><div style="font-size:8px; color:#9ec5d1;">HP: ${c.baseHp} · ${c.maxDiamonds > 0 ? "♦️" + c.maxDiamonds : "💮5"}</div>`;
      t.onclick = () => showCharDetail(idx);
      g.appendChild(t);
    });
    hydrateSumiPortraits(g);
  }

  function showCharDetail(idx) {
    currentCharDetailIndex = (idx + CHARACTERS.length) % CHARACTERS.length;
    const c = CHARACTERS[currentCharDetailIndex];
    const m = document.getElementById("charDetailModal"), b = document.getElementById("charDetailBox");
    if (!m || !b) return;
    const isMieyun = c.id === "mieyun";
    const idLabel = c.displayId || c.id.toUpperCase();
    const ultTitleStr = c.ultName ? `${isMieyun ? "🌸" : "♦️"} ${c.ultName}` : "Ultimate";
    const dmdBadge = isMieyun ? `<span style="background:#f472b6; color:#111; padding:2px 8px; border-radius:10px; font-size:9px; font-weight:bold;">💮 3 max</span>` : `<span style="background:#f472b6; color:#111; padding:2px 8px; border-radius:10px; font-size:9px; font-weight:bold;">♦️ ${c.maxDiamonds} max</span>`;
    const ultChargeMech = c.ultChargeDesc || (isMieyun ? "Gains +1 💮 whenever Mieyun heals (up to 5 💮)." : `Charges up to ${c.maxDiamonds} ♦️ during battle.`);
    const extraHtml = c.extraDesc ? `<div style="font-size:9.5px; color:#cbd5e1; line-height:1.55; padding-left:8px; border-left:2px solid #475569; margin-top:8px;"><div style="font-weight:800; color:#ffd700; margin-bottom:2px;">Marks &amp; Mechanics:</div>${c.extraDesc}</div>` : "";
    b.innerHTML = `
      <div class="mod-card" style="border-color:${c.color};">
        <div style="display:flex; gap:12px; align-items:center;">
          <canvas data-sumi-char="${c.id}" data-sumi-size="68" style="border-radius:50%; flex-shrink:0;"></canvas>
          <div style="flex:1; min-width:0;">
            <div style="font-size:9px; font-weight:900; color:#94a3b8; letter-spacing:0.5px;">ID ${idLabel}</div>
            <div style="font-size:18px; font-weight:900; color:${c.color}; margin:1px 0;">${c.name}</div>
            <div style="font-size:11px; font-weight:800; color:#e2e8f0;">HP ${c.baseHp} · ATK ${c.baseAtk}</div>
            <div style="font-size:9px; color:#9ec5d1; margin-top:3px; line-height:1.35;">${c.description || ""}</div>
          </div>
        </div>
      </div>
      <div class="mod-card" style="border-color:#38bdf8;">
        <div class="mod-header">💠 Ability</div>
        <div class="mod-text">${c.talentDesc || "None."}</div>
        ${extraHtml}
      </div>
      <div class="mod-card" style="border-color:#a855f7;">
        <div class="mod-header"><span>${ultTitleStr}</span>${dmdBadge}</div>
        <div class="mod-text">${c.ultDesc || "None."}</div>
        <div style="font-size:9.5px; color:#cbd5e1; margin-top:8px; padding-top:6px; border-top:1px solid #262626; line-height:1.45;"><b>Ult Charge:</b> ${ultChargeMech}</div>
      </div>
      <div class="mod-card" style="margin-bottom:0;">
        <div class="mod-header"><span>Moveset</span><span style="background:#0f172a; color:#38bdf8; padding:2px 8px; border-radius:10px; font-size:9px;">Stage 1</span></div>
        <div style="width:100%;">${getWheelTableHtml(c.wheel)}</div>
      </div>`;
    hydrateSumiPortraits(b);
    m.classList.remove("hidden");
  }
  function navigateCharDetail(dir) { showCharDetail(currentCharDetailIndex + dir); }
  function closeCharDetailModal() { const m = document.getElementById("charDetailModal"); if (m) m.classList.add("hidden"); }

  let currentItemDetailIndex = 0;
  function openItemCodex() { const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.add("hidden"); const ic = document.getElementById("itemCodexMenu"); if (ic) ic.classList.remove("hidden"); renderItemLogoGrid(); }
  function renderItemLogoGrid() {
    const g = document.getElementById("itemLogosGrid"); if (!g) return;
    g.innerHTML = "";
    ITEMS.forEach((item, idx) => {
      const box = document.createElement("div"); box.className = "item-logo-box";
      box.innerHTML = `<div class="item-logo-icon">${item.logo}</div><div class="item-logo-name">${item.name}</div>`;
      box.onclick = () => showItemDetail(idx);
      g.appendChild(box);
    });
  }
  function runItemEffectTest(item) {
    const outEl = document.getElementById("itemTestResultBox");
    if (!outEl || !item) return;
    const sampleCh = CHARACTERS[0] || { id: "mieyun", name: "Mieyun", color: "#10b981", baseHp: 10, baseAtk: 10, wheel: [] };
    const testBall = new Ball(200, 200, 18, sampleCh.color, sampleCh.name, "A", "t1a", false);
    testBall.applyCharacter(sampleCh);
    const beforeSummary = `HP ${testBall.hp}/${testBall.maxHp} · ATK ${testBall.atkMultiplier.toFixed(2)}× · Heal ${testBall.healBonusMultiplier.toFixed(2)}×`;
    applyItemEffect(item, testBall);
    testBall.hp = testBall.maxHp;

    let triggerNote = "";
    switch (item.effectType) {
      case "ATK_MULT":
        triggerNote = `Attack multiplier rose from 1.00× to ${testBall.atkMultiplier.toFixed(2)}×.`;
        break;
      case "MAX_HP":
        triggerNote = `Max HP increased from ${sampleCh.baseHp} to ${testBall.maxHp} (current HP ${testBall.hp}/${testBall.maxHp}).`;
        break;
      case "HEAL_MULT":
        triggerNote = `Heal multiplier rose from 1.00× to ${testBall.healBonusMultiplier.toFixed(2)}×.`;
        break;
      case "BATTERY":
        triggerNote = `Battery reflect enabled (${Math.round((testBall.batteryReflectPct || 0.5) * 100)}% of heal).`;
        break;
      case "DOT_EXTEND":
        triggerNote = `Extra DoT turns granted: +${testBall.extraDotTurns || 0}t.`;
        break;
      case "CHARGE_REDUCE":
        triggerNote = `Charge threshold reduction: -${testBall.chargeThresholdReduction || 0}.`;
        break;
      case "ROSE":
        triggerNote = `Rose of Undying armed (${testBall.abilityState.hasRose ? "Active, 1× revive" : "Inactive"}).`;
        break;
      case "FOCUS_POINT":
        triggerNote = `Focus Point armed (${testBall.abilityState.hasFocusPoint ? "Active, 2/6 multi-hit save" : "Inactive"}).`;
        break;
      case "PICKAXE":
        triggerNote = `Pickaxe armed (${testBall.abilityState.hasPickaxe ? "Active, 1× 2× first hit" : "Inactive"}).`;
        break;
      case "WOLF_BUDDY":
        triggerNote = `Wolf Buddy armed (${testBall.abilityState.hasWolfBuddy ? "Active, summons 3-HP wolf <50% HP" : "Inactive"}).`;
        break;
      default:
        triggerNote = `Effect type ${item.effectType} applied cleanly.`;
    }

    const afterSummary = `HP ${testBall.hp}/${testBall.maxHp} · ATK ${testBall.atkMultiplier.toFixed(2)}× · Heal ${testBall.healBonusMultiplier.toFixed(2)}×`;
    outEl.style.display = "block";
    outEl.innerHTML = `<div style="color:#4ade80; font-weight:bold; margin-bottom:2px;">✅ Item Working (${item.name})</div><div>Before: ${beforeSummary}</div><div>After: ${afterSummary}</div><div style="color:#cbd5e1; margin-top:2px;">${triggerNote}</div>`;
  }

  function showItemDetail(idx) {
    currentItemDetailIndex = (idx + ITEMS.length) % ITEMS.length;
    const it = ITEMS[currentItemDetailIndex];
    const m = document.getElementById("itemDetailModal"), ti = document.getElementById("itemDetailTitle"), b = document.getElementById("itemDetailBox");
    if (!m || !b) return;
    ti.innerText = `${it.logo} ${it.name.toUpperCase()} (${currentItemDetailIndex + 1}/${ITEMS.length})`;
    b.innerHTML = `<div class="battler-stat-box" style="border-color:#2ec4b6; text-align:center; padding:12px 8px;"><div style="font-size:38px; margin-bottom:6px;">${it.logo}</div><div style="font-size:13px; font-weight:bold; color:#ffd700; margin-bottom:6px;">${it.name}</div><div style="font-size:10px; color:#e2e8f0; line-height:1.4; margin-bottom:8px;">${itemDescription(it)}</div><div style="font-size:9px; color:#38bdf8; margin-bottom:8px;">Summary: ${itemShortSummary(it)} · Limit: ${it.limit || 3}</div><button id="runItemTestBtn" class="menu-btn" type="button" style="width:100%; background:#059669; box-shadow:0 3px 0 #065f46; padding:7px; font-size:10px;">🧪 TEST ITEM EFFECT</button><div id="itemTestResultBox" style="display:none; margin-top:8px; text-align:left; background:rgba(0,0,0,0.45); border:1px solid #22c55e; border-radius:6px; padding:7px; font-size:9px; line-height:1.4;"></div></div>`;
    m.classList.remove("hidden");
    const testBtn = document.getElementById("runItemTestBtn");
    if (testBtn) testBtn.onclick = () => runItemEffectTest(it);
  }
  function navigateItemDetail(dir) { showItemDetail(currentItemDetailIndex + dir); }
  function closeItemDetailModal() { const m = document.getElementById("itemDetailModal"); if (m) m.classList.add("hidden"); }
  const AnimationEngine = {
    category: "CHARACTERS",
    selected: null,
    returnToInfoHubOnClose: true,
    snapshot: null,
    captureSnapshot() {
      this.snapshot = {
        savedGameState: gameState,
        flowerFieldsCount: activeFlowerFields.length,
        balls: balls.map(b => ({
          x: b.x, y: b.y, vx: b.vx, vy: b.vy, facing: b.facing,
          character: b.character, color: b.color, name: b.name,
          waypoints: b.waypoints ? b.waypoints.map(p => ({ x: p.x, y: p.y })) : []
        }))
      };
    },
    resetEngine() {
      killAnimState.active = false;
      ultAnimState.active = false;
      activeLuciusMoonPop = null;
      if (this.snapshot) {
        if (Array.isArray(this.snapshot.balls)) {
          this.snapshot.balls.forEach((sb, idx) => {
            const b = balls[idx];
            if (!b) return;
            b.x = sb.x; b.y = sb.y; b.vx = 0; b.vy = 0;
            b.facing = sb.facing;
            b.waypoints = [];
            b.hittingAnim = { timer: 0, dur: 0.42, angle: 0, style: "SLASH", tx: 0, ty: 0 };
            b.hitAnim = { timer: 0, dur: 0.38, angle: 0, style: "IMPACT" };
            b.chargeAnim = { timer: 0, dur: 0.65, color: "#a855f7", isCoin: false };
            if (sb.character) {
              b.character = sb.character;
              b.color = sb.color;
              b.name = sb.name;
            }
          });
        }
        if (typeof this.snapshot.flowerFieldsCount === "number") {
          activeFlowerFields.length = Math.min(activeFlowerFields.length, this.snapshot.flowerFieldsCount);
        }
        gameState = this.snapshot.savedGameState || "MENU";
        this.snapshot = null;
      }
      this.selected = null;
    },
    getCatalog() {
      const list = [];
      CHARACTERS.forEach(c => {
        list.push({
          cat: "CHARACTERS",
          title: `🥋 ${c.name}`,
          sub: `Walk / Swim / Idle animation (${c.id})`,
          kind: "FIGHTER",
          charId: c.id,
          color: c.color
        });
      });
      const moveStyles = [
        { style: "SLASH", label: "⚔️ Standard Strike", sub: "Lunge & slash arc", color: "#ffd700" },
        { style: "MULTI_SLASH", label: "🔁 Multi-Hit Flurry", sub: "Twin criss-cross combo slashes", color: "#f97316" },
        { style: "PETAL_BURST", label: "🌺 Petal Burst", sub: "Floral shockwave & orbiting petals", color: "#f43f5e" },
        { style: "LUNAR_BEAM", label: "🌗 Lunar Wave", sub: "Crescent beam strike", color: "#c4b5fd" },
        { style: "VENOM_CAST", label: "🔵 Venom Cast", sub: "Toxic wave & poison seep", color: "#3b82f6" },
        { style: "HEAL_PULSE", label: "💚 Healing Pulse", sub: "Ascending emerald restorative rings", color: "#22c55e" },
        { style: "BLAST_UNLEASH", label: "🟣 Charge Blast", sub: "Detonation wave release", color: "#a855f7" },
        { style: "WHIFF", label: "💨 Whiff / Miss", sub: "Missed strike wind swoosh", color: "#94a3b8" }
      ];
      moveStyles.forEach(m => {
        list.push({ cat: "MOVES", title: m.label, sub: m.sub, kind: "MOVE", style: m.style, color: m.color });
      });
      Object.entries(CHAR_ULT_META).forEach(([cid, meta]) => {
        const ch = CHARACTERS.find(x => x.id === cid);
        list.push({
          cat: "ULTS",
          title: `${meta.title} (${ch ? ch.name : cid})`,
          sub: (ch && ch.ultName) ? ch.ultName : meta.style,
          kind: "ULT",
          style: meta.style,
          charId: cid,
          color: meta.color
        });
      });
      KILL_ANIM_STYLES.forEach(ks => {
        list.push({
          cat: "KILLS",
          title: `💀 ${ks.replace(/_/g, " ")}`,
          sub: "Slow-motion KO animation",
          kind: "KILL",
          style: ks,
          charId: "ophelia",
          color: "#f43f5e"
        });
      });
      IGNIS_DRAGON_DESIGNS.forEach(dd => {
        list.push({
          cat: "ULTS",
          title: `🐉 ${dd.name}`,
          sub: "Fire Dragon mount & sky preview",
          kind: "DRAGON_DESIGN",
          dragonDesign: dd,
          charId: "ignius",
          color: dd.body
        });
      });
      return list;
    },
    playOnMap(item) {
      if (!item) return;
      const striker = balls[activeTurnIndex] || balls[0];
      const target = balls.find(b => b !== striker && b.hp > 0) || balls[1] || striker;
      if (!striker) return;

      if (item.kind === "FIGHTER") {
        const ch = CHARACTERS.find(x => x.id === item.charId) || CHARACTERS[0];
        striker.character = ch;
        striker.color = ch.color;
        striker.name = ch.name;
        const destX = striker.x + (Math.cos(coveEnv.simTime) >= 0 ? 110 : -110);
        const destY = striker.y + (Math.sin(coveEnv.simTime) >= 0 ? 75 : -75);
        striker.setTargetWaypoints([{ x: destX, y: destY }]);
        if (!camera.isOverview) camera.focusOn(striker.x, striker.y, _formatZoom());
      } else if (item.kind === "MOVE") {
        triggerHittingAnimation(striker, target, item.style || "SLASH");
        if (target && target !== striker) triggerHitAnimation(target, striker, item.style === "BLAST_UNLEASH" ? "HEAVY_BLAST" : "IMPACT");
        spawnMinorMoveFX(target ? target.x : striker.x, target ? target.y : striker.y, "SLASH", item.color || "#ffd700");
        if (!camera.isOverview) camera.focusOn(striker.x, striker.y, _formatZoom());
      } else if (item.kind === "ULT") {
        const prevUltEn = ultAnimEnabled;
        ultAnimEnabled = true;
        if (item.style === "OPHELIA_FLOWER_FIELD") {
          const prevChar = striker.character;
          striker.character = CHARACTERS.find(c => c.id === "ophelia") || striker.character;
          deployFlowerField(striker);
          striker.character = prevChar;
        }
        startUltAnimation(striker, target, true, item.style || "MIEYUN_BLOSSOM");
        ultAnimEnabled = prevUltEn;
        AudioEngine.playUlt();
        if (!camera.isOverview) camera.focusOn(striker.x, striker.y, _formatZoom());
      } else if (item.kind === "KILL") {
        const prevKillEn = killAnimEnabled;
        const prevKillSt = killAnimStyle;
        killAnimEnabled = true;
        killAnimStyle = item.style || "RING_OUT";
        const vic = target && target !== striker ? target : striker;
        startKillAnimation({
          x: vic.x,
          y: vic.y,
          radius: vic.radius || 18,
          color: vic.color || "#f43f5e",
          name: vic.name || "Target",
          team: vic.team || "B",
          slotKey: vic.slotKey || "t2a",
          character: vic.character,
          facing: vic.facing,
          lastAttacker: striker.slotKey
        });
        killAnimEnabled = prevKillEn;
        killAnimStyle = prevKillSt;
      } else if (item.kind === "DRAGON_DESIGN") {
        const dd = item.dragonDesign || IGNIS_DRAGON_DESIGNS[0];
        striker.character = CHARACTERS.find(c => c.id === "ignius") || striker.character;
        striker.abilityState = striker.abilityState || {};
        striker.abilityState.ridingDragon = { hp: 4, maxHp: 4, design: dd, levitatePhase: 0, fuaUsedThisAction: false };
        striker.swimBlend = 0;
        striker.submersionRatio = 0;
        const destX = striker.x + (Math.cos(coveEnv.simTime) >= 0 ? 120 : -120);
        const destY = striker.y + (Math.sin(coveEnv.simTime) >= 0 ? 60 : -60);
        striker.setTargetWaypoints([{ x: destX, y: destY }]);
        // Also spawn a preview sky dragon & flashing ground strike circle nearby
        const skyX = striker.x + 85;
        const skyY = striker.y - 75;
        fireDragons = fireDragons.filter(d => !d.isPreview);
        fireDragons.push({
          id: "sky_dragon_preview",
          isPreview: true,
          owner: striker,
          team: striker.team,
          name: "Sky Dragon",
          hp: 4,
          maxHp: 4,
          x: skyX,
          y: skyY,
          facing: 0,
          design: dd,
          phase: 0
        });
        activeSkyDragonFireballs.push({
          skyD: fireDragons[fireDragons.length - 1],
          startX: skyX,
          startY: skyY - 24,
          targetX: skyX,
          targetY: skyY + 46,
          radius: 18 * 5 * 5,
          design: dd,
          timer: 0,
          dur: 1.45,
          impacted: false,
          isPreview: true,
          trail: []
        });
        flashAbility(`${dd.emoji} ${dd.name}`);
        if (!camera.isOverview) camera.focusOn(striker.x, striker.y, _formatZoom());
      }
    }
  };

  function openMapStageForEngine() {
    if (!AnimationEngine.snapshot) AnimationEngine.captureSnapshot();
    ["mainMenu", "infoHubMenu", "charCodexMenu", "charDetailModal", "itemCodexMenu", "itemDetailModal", "environmentCodexMenu", "envDetailModal", "behaviorsCodexMenu", "settingsMenu", "debugHubModal", "debugCharEditorModal", "debugItemEditorModal"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add("hidden");
    });
    if (!balls || balls.length === 0) {
      resetGame(false);
    }
    gameState = "PLAYING";
    gamePaused = false;
    syncCanvasResolution();
    const s = balls[activeTurnIndex] || balls[0];
    if (s) {
      camera.isOverview = false;
      camera.focusOn(s.x, s.y, _formatZoom());
    }
  }

  function openAnimationEngineCodex() {
    AnimationEngine.returnToInfoHubOnClose = true;
    openMapStageForEngine();
    const m = document.getElementById("animationEngineMenu"); if (m) m.classList.remove("hidden");
    setAnimEngineCategory(AnimationEngine.category || "CHARACTERS");
  }
  function closeAnimationEngineCodex() {
    const m = document.getElementById("animationEngineMenu"); if (m) m.classList.add("hidden");
    AnimationEngine.resetEngine();
    if (AnimationEngine.returnToInfoHubOnClose) {
      const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.remove("hidden");
    }
  }
  function setAnimEngineCategory(cat) {
    AnimationEngine.category = cat || "CHARACTERS";
    document.querySelectorAll("#animationEngineMenu [data-animcat]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-animcat") === AnimationEngine.category);
    });
    renderAnimationEngineList();
  }
  function selectAnimationEngineItem(item) {
    AnimationEngine.selected = item;
    const tEl = document.getElementById("animEngineActiveTitle");
    const dEl = document.getElementById("animEngineActiveDesc");
    if (tEl && item) tEl.innerText = item.title;
    if (dEl && item) dEl.innerText = item.sub;
    AnimationEngine.playOnMap(item);
  }
  function replayAnimationEnginePreview() {
    if (!AnimationEngine.selected) {
      const items = AnimationEngine.getCatalog();
      if (items.length > 0) AnimationEngine.selected = items[0];
    }
    AnimationEngine.playOnMap(AnimationEngine.selected);
  }
  function renderAnimationEngineList() {
    const listEl = document.getElementById("animationEngineList");
    if (!listEl) return;
    listEl.innerHTML = "";
    const items = AnimationEngine.getCatalog().filter(x => AnimationEngine.category === "ALL" || x.cat === AnimationEngine.category);
    if (items.length > 0 && (!AnimationEngine.selected || AnimationEngine.selected.cat !== AnimationEngine.category && AnimationEngine.category !== "ALL")) {
      AnimationEngine.selected = items[0];
      const tEl = document.getElementById("animEngineActiveTitle");
      const dEl = document.getElementById("animEngineActiveDesc");
      if (tEl) tEl.innerText = items[0].title;
      if (dEl) dEl.innerText = items[0].sub;
    }
    items.forEach(it => {
      const btn = document.createElement("button");
      btn.className = "nav-btn";
      btn.type = "button";
      btn.style.cssText = `flex-shrink:0; padding:5px 8px; border-color:${it.color || "#2ec4b6"}; color:#fff; background:rgba(15,36,46,0.92);`;
      btn.innerText = it.title;
      btn.onclick = () => selectAnimationEngineItem(it);
      listEl.appendChild(btn);
    });
  }

  function backToInfoHub() {
    ["rulesCodexMenu", "charCodexMenu", "charDetailModal", "itemCodexMenu", "itemDetailModal", "environmentCodexMenu", "envDetailModal", "animationEngineMenu", "behaviorsCodexMenu"].forEach(id => { const el = document.getElementById(id); if (el) el.classList.add("hidden"); });
    const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.remove("hidden");
  }
  function openBehaviorsCodex() {
    const ih = document.getElementById("infoHubMenu"); if (ih) ih.classList.add("hidden");
    const bc = document.getElementById("behaviorsCodexMenu"); if (bc) bc.classList.remove("hidden");
    const box = document.getElementById("behaviorsListBox");
    if (box) box.innerHTML = BEHAVIORS.map(b => `<div class="battler-stat-box" style="border-color:${b.color};"><div style="font-size:12px; font-weight:bold; color:${b.color}; margin-bottom:4px;">${b.icon} ${b.name}</div><div style="font-size:9px; color:#cbd5e1;">${b.description}</div></div>`).join("");
  }

  // Debug Room & Cheat Sandbox
  function openDebugHub() { enforceFullscreen(); const sm = document.getElementById("settingsMenu"); if (sm) sm.classList.add("hidden"); const dh = document.getElementById("debugHubModal"); if (dh) dh.classList.remove("hidden"); }
  function closeDebugHub() { const dh = document.getElementById("debugHubModal"); if (dh) dh.classList.add("hidden"); openSettings(); }
  function setDebugFormat(fmt) { gameFormat = fmt; resetGame(true); syncDebugUiState(); }
  function syncDebugUiState() {
    ["1v1", "2v2", "arena"].forEach(f => { const b = document.getElementById("dbgBtn" + (f === "1v1" ? "1v1" : f === "2v2" ? "2v2" : "Arena")); if (b) b.classList.toggle("active", gameFormat === f); });
    const c1 = document.getElementById("dbgT1bCol"), c2 = document.getElementById("dbgT2bCol");
    if (c1) c1.style.display = gameFormat === "1v1" ? "none" : "block";
    if (c2) c2.style.display = gameFormat === "1v1" ? "none" : "block";
    for (let i = 0; i < 4; i++) {
      const bIdx = (gameFormat === "1v1" && i === 2) ? 1 : i;
      const lbl = document.getElementById(`dbgCharLabel${i}`);
      if (lbl && balls[bIdx] && balls[bIdx].character) lbl.innerText = balls[bIdx].character.name;
    }
    dpgCloseSub(); dpgRefreshActiveStrip();
  }
  function openDebugCharPicker(slotIdx) {
    const bIdx = (gameFormat === "1v1" && slotIdx === 2) ? 1 : slotIdx;
    const m = document.getElementById("charPickerModal"), t = document.getElementById("pickerTitle"), g = document.getElementById("charPickerGrid");
    if (t) t.innerText = "SANDBOX: PICK FIGHTER";
    if (g) {
      g.innerHTML = "";
      CHARACTERS.forEach(c => {
        const tile = document.createElement("div");
        tile.className = "char-select-tile"; tile.style.borderColor = c.color;
        tile.innerHTML = `<canvas data-sumi-char="${c.id}" data-sumi-size="44"></canvas><div class="item-logo-name" style="color:${c.color}; font-size:11px;">${c.name}</div>`;
        tile.onclick = () => {
          if (balls[bIdx]) { balls[bIdx].applyCharacter(c); balls[bIdx].hp = balls[bIdx].maxHp; rebuildTurnQueue(); updateUI(); syncDebugUiState(); }
          closeCharPicker();
        };
        g.appendChild(tile);
      });
      hydrateSumiPortraits(g);
    }
    if (m) m.classList.remove("hidden");
  }
  function debugSetStriker(v) { activeTurnIndex = parseInt(v, 10); updateUI(); }
  function debugSetDefender(v) { debugTargetDefenderIndex = parseInt(v, 10); }
  function refreshDebugMoveButtons() { if (isDebugMode) dpgRefreshActiveStrip(); }
  function debugResetHp() { resetGame(true); updateUI(); }
  function debugExecuteMove(si) {
    if (gameState !== "PLAYING" || canvasWheel.active || chainSpinPending) return;
    const atk = balls[activeTurnIndex]; if (!atk || atk.hp <= 0) return;
    const ab = gameFormat === "1v1" ? balls.slice(0, 2) : balls.filter(b => b.hp > 0);
    let def = balls[debugTargetDefenderIndex];
    if (!def || def.hp <= 0 || def === atk) def = ab.find(b => b.team !== atk.team && b.hp > 0);
    if (!def) return;
    const wh = atk.chargingMove ? CHARGE_WHEEL_SLICES : getWheel(atk);
    const log = resolveWheelAction(atk, def, wh[si]);
    setStatus(log); updateUI();
  }
  function debugSpinWheel() {
    const atk = balls[activeTurnIndex]; if (!atk) return;
    const ab = gameFormat === "1v1" ? balls.slice(0, 2) : balls.filter(b => b.hp > 0);
    const def = ab.find(b => b.team !== atk.team && b.hp > 0);
    if (def) canvasWheel.spin(atk, def);
  }
  function debugQuickMod(modType) {
    const st = balls[activeTurnIndex] || balls[0];
    const ab = gameFormat === "1v1" ? balls.slice(0, 2) : balls.filter(b => b.hp > 0);
    const tg = ab[debugTargetDefenderIndex] || ab.find(b => b !== st) || st;
    if (modType === "SHIELD") tg.shield = true;
    else if (modType === "ADD_DOT") tg.poisonStacks.push({ dmg: 1, turnsRemaining: 4, sourceSlotKey: st.slotKey });
    else if (modType === "MAX_DIAMONDS") { st.diamonds = st.maxDiamonds; st.ultCharge = st.maxUltCharge; }
    else if (modType === "SUMMON_WOLF") spawnWolf(st);
    else if (modType === "CRIT_NEXT") st.critThisTurn = true;
    else if (modType === "CLEAR_STATES") { tg.shield = false; tg.poisonStacks = []; tg.tauntedBy = null; }
    updateUI();
  }
  function dpgGetActive() { return balls[activeTurnIndex]; }
  function dpgOpenSub(title) { const p = document.getElementById("dpgSubPanel"), t = document.getElementById("dpgSubTitle"), c = document.getElementById("dpgSubContent"); if (p && t && c) { t.innerText = title; c.innerHTML = ""; p.classList.remove("hidden"); } }
  function dpgCloseSub() { const p = document.getElementById("dpgSubPanel"); if (p) p.classList.add("hidden"); }
  function dpgShowPanel() { const p = document.getElementById("debugMovePanel"), r = document.getElementById("dpgRestoreBtn"); if (p) p.classList.remove("hidden"); if (r) r.classList.add("hidden"); dpgRefreshActiveStrip(); }
  function dpgRefreshActiveStrip() {
    const ab = gameFormat === "1v1" ? balls.slice(0, 2) : balls.filter(b => b.hp > 0);
    const ss = document.getElementById("debugStrikerSel"), ds = document.getElementById("debugDefenderSel");
    if (ss) ss.innerHTML = ab.map((b, i) => `<option value="${i}" ${i === activeTurnIndex ? "selected" : ""}>${b.name} (HP ${Math.max(0, b.hp)})</option>`).join("");
    if (ds) ds.innerHTML = ab.map((b, i) => `<option value="${i}" ${i === debugTargetDefenderIndex ? "selected" : ""}>${b.name} (HP ${Math.max(0, b.hp)})</option>`).join("");
  }
  function dpgOpenFight() {
    const atk = dpgGetActive(); if (!atk) return;
    const wheel = atk.chargingMove ? CHARGE_WHEEL_SLICES : getWheel(atk);
    dpgOpenSub("⚔️ FIGHT");
    const c = document.getElementById("dpgSubContent");
    c.innerHTML = `<div class="dpg-btn-grid cols-3">${wheel.map((sl, i) => `<button class="dpg-choice-btn" style="background:${sl.color === "#ffffff" ? "#e2e8f0" : sl.color}; color:${sl.text || "#fff"};" onclick="dpgCloseSub(); debugExecuteMove(${i});">[${i+1}] ${sl.label}</button>`).join("")}</div>`;
  }
  function dpgOpenMove() { const p = document.getElementById("debugMovePanel"), r = document.getElementById("dpgRestoreBtn"); if (p) p.classList.add("hidden"); if (r) r.classList.remove("hidden"); }
  function dpgOpenGadgets() { dpgCloseSub(); openGadgetMenu(); }
  function dpgOpenUlt() { dpgCloseSub(); openUltMenu(); }
  function dpgOpenState() {
    dpgOpenSub("➕ STATE");
    const c = document.getElementById("dpgSubContent");
    c.innerHTML = `<div class="dpg-btn-grid"><button class="dpg-choice-btn" onclick="debugQuickMod('CRIT_NEXT')">🔥 CRIT</button><button class="dpg-choice-btn" onclick="debugQuickMod('SHIELD')">🛡️ Shield</button><button class="dpg-choice-btn" onclick="debugQuickMod('ADD_DOT')">🔵 Poison DOT</button><button class="dpg-choice-btn" onclick="debugQuickMod('MAX_DIAMONDS')">♦️ Full Diamonds</button><button class="dpg-choice-btn" onclick="debugQuickMod('SUMMON_WOLF')">🐺 Summon Wolf</button><button class="dpg-choice-btn" onclick="debugQuickMod('CLEAR_STATES')">🧹 Clear</button></div>`;
  }

  // Character & Item Editors
  const ITEM_TEST_CONDITIONS = {
    ATK_MULT:      "Condition: Fighter strikes an enemy and multiplies physical attack output.",
    MAX_HP:        "Condition: Fighter equips item and increases maximum HP above base HP.",
    HEAL_MULT:     "Condition: Fighter receives healing and multiplies total healed amount.",
    BATTERY:       "Condition: Fighter heals HP and reflects a percentage of healed HP to an enemy.",
    DOT_EXTEND:    "Condition: Fighter applies a Poison DoT stack and extends its duration by bonus turns.",
    CHARGE_REDUCE: "Condition: Fighter starts a charge and reduces its charge threshold.",
    ROSE:          "Condition: Fighter's HP drops to 0 and Rose of Undying revives them at 1 HP.",
    FOCUS_POINT:   "Condition: Fighter has Focus Point active when a Multi-Hit chain breaks.",
    PICKAXE:       "Condition: Fighter lands their first hit and deals 2× bonus damage.",
    WOLF_BUDDY:    "Condition: Fighter's HP drops below 50% and summons a 3-HP Wolf."
  };

  function openDebugItemTestEngine() {
    const dh = document.getElementById("debugHubModal"); if (dh) dh.classList.add("hidden");
    const m = document.getElementById("debugItemTestModal"); if (m) m.classList.remove("hidden");
    const sel = document.getElementById("diteItemSelect");
    if (sel) {
      sel.innerHTML = ITEMS.map((it, i) => `<option value="${i}">${it.logo} ${it.name} (${it.effectType})</option>`).join("");
    }
    const out = document.getElementById("diteOutputBox");
    if (out) out.innerHTML = "";
    diteRenderCondition();
  }

  function closeDebugItemTestEngine() {
    const m = document.getElementById("debugItemTestModal"); if (m) m.classList.add("hidden");
    const dh = document.getElementById("debugHubModal"); if (dh) dh.classList.remove("hidden");
  }

  function diteRenderCondition() {
    const sel = document.getElementById("diteItemSelect");
    const box = document.getElementById("diteConditionBox");
    if (!sel || !box) return;
    const it = ITEMS[parseInt(sel.value, 10) || 0];
    if (!it) return;
    const condText = ITEM_TEST_CONDITIONS[it.effectType] || `Condition: Trigger ${it.effectType} effect.`;
    box.innerHTML = `<div style="font-weight:bold; color:#ffd700; margin-bottom:3px;">${it.logo} ${it.name} · ${itemShortSummary(it)}</div><div style="color:#e2e8f0; line-height:1.4;">${condText}</div>`;
  }

  function evaluateSingleItemCondition(it) {
    if (!it) return { ok: false, msg: "Invalid item" };
    const ch = CHARACTERS[0] || { id: "mieyun", name: "Mieyun", color: "#10b981", baseHp: 10, baseAtk: 10, wheel: [] };
    const b = new Ball(200, 200, 18, ch.color, ch.name, "A", "t1a", false);
    b.applyCharacter(ch);
    const baseMaxHp = b.maxHp;
    const baseAtkMult = b.atkMultiplier;
    const baseHealMult = b.healBonusMultiplier;
    applyItemEffect(it, b);
    b.hp = b.maxHp;

    switch (it.effectType) {
      case "ATK_MULT": {
        const expected = baseAtkMult + (it.params.mult || 0);
        const passed = Math.abs(b.atkMultiplier - expected) < 1e-6;
        return { ok: passed, msg: `${it.logo} ${it.name}: ATK mult ${baseAtkMult.toFixed(2)}× → ${b.atkMultiplier.toFixed(2)}× (expected ${expected.toFixed(2)}×)` };
      }
      case "MAX_HP": {
        const expected = baseMaxHp + (it.params.hpBonus || 0);
        const passed = b.maxHp === expected;
        return { ok: passed, msg: `${it.logo} ${it.name}: Max HP ${baseMaxHp} → ${b.maxHp} (expected ${expected})` };
      }
      case "HEAL_MULT": {
        const expected = baseHealMult + (it.params.mult || 0);
        const passed = Math.abs(b.healBonusMultiplier - expected) < 1e-6;
        return { ok: passed, msg: `${it.logo} ${it.name}: Heal mult ${baseHealMult.toFixed(2)}× → ${b.healBonusMultiplier.toFixed(2)}× (expected ${expected.toFixed(2)}×)` };
      }
      case "BATTERY": {
        const passed = Boolean(b.hasBatteryReflect) && Math.abs((b.batteryReflectPct || 0) - (it.params.reflectPct || 0.5)) < 1e-6;
        return { ok: passed, msg: `${it.logo} ${it.name}: Battery reflect=${b.hasBatteryReflect}, pct=${Math.round((b.batteryReflectPct || 0) * 100)}%` };
      }
      case "DOT_EXTEND": {
        const expected = it.params.turns || 0;
        const passed = b.extraDotTurns === expected;
        return { ok: passed, msg: `${it.logo} ${it.name}: Extra DoT turns = +${b.extraDotTurns}t (expected +${expected}t)` };
      }
      case "CHARGE_REDUCE": {
        const expected = it.params.reduce || 0;
        const passed = b.chargeThresholdReduction === expected;
        return { ok: passed, msg: `${it.logo} ${it.name}: Charge reduction = -${b.chargeThresholdReduction} (expected -${expected})` };
      }
      case "ROSE": {
        const passed = Boolean(b.abilityState.hasRose) && b.abilityState.roseUsed === false;
        return { ok: passed, msg: `${it.logo} ${it.name}: Revive armed=${b.abilityState.hasRose}, used=${b.abilityState.roseUsed}` };
      }
      case "FOCUS_POINT": {
        const passed = Boolean(b.abilityState.hasFocusPoint);
        return { ok: passed, msg: `${it.logo} ${it.name}: Focus Point combo save armed=${b.abilityState.hasFocusPoint}` };
      }
      case "PICKAXE": {
        const passed = Boolean(b.abilityState.hasPickaxe) && b.abilityState.pickaxeUsed === false;
        return { ok: passed, msg: `${it.logo} ${it.name}: First-hit 2× Pickaxe armed=${b.abilityState.hasPickaxe}, used=${b.abilityState.pickaxeUsed}` };
      }
      case "WOLF_BUDDY": {
        const passed = Boolean(b.abilityState.hasWolfBuddy) && b.abilityState.wolfBuddyUsed === false;
        return { ok: passed, msg: `${it.logo} ${it.name}: Wolf Buddy (<50% HP) armed=${b.abilityState.hasWolfBuddy}` };
      }
      default:
        return { ok: true, msg: `${it.logo} ${it.name}: ${it.effectType} verified` };
    }
  }

  function diteRunExactConditionTest() {
    const sel = document.getElementById("diteItemSelect");
    const out = document.getElementById("diteOutputBox");
    if (!sel || !out) return;
    const it = ITEMS[parseInt(sel.value, 10) || 0];
    const res = evaluateSingleItemCondition(it);
    const badge = res.ok ? '<span style="color:#4ade80; font-weight:bold;">✅ PASS</span>' : '<span style="color:#f87171; font-weight:bold;">❌ FAIL</span>';
    out.innerHTML = `<div class="log-entry">${badge} ${res.msg}</div>` + out.innerHTML;
  }

  function diteRunAllItemsTest() {
    const out = document.getElementById("diteOutputBox");
    if (!out) return;
    const rows = ITEMS.map(it => {
      const res = evaluateSingleItemCondition(it);
      const badge = res.ok ? '<span style="color:#4ade80; font-weight:bold;">✅ PASS</span>' : '<span style="color:#f87171; font-weight:bold;">❌ FAIL</span>';
      return `<div class="log-entry">${badge} ${res.msg}</div>`;
    });
    out.innerHTML = rows.join("");
  }

  function openCharEditorModal() {
    const dh = document.getElementById("debugHubModal"); if (dh) dh.classList.add("hidden");
    const sel = document.getElementById("dceSelect"); if (!sel) return;
    sel.innerHTML = CHARACTERS.map((c, i) => `<option value="${i}">${c.name} (${c.id})</option>`).join("");
    sel.selectedIndex = 0; dceLoadSelected();
    const m = document.getElementById("debugCharEditorModal"); if (m) m.classList.remove("hidden");
  }
  function dceLoadSelected() {
    const idx = parseInt(document.getElementById("dceSelect").value, 10); const c = CHARACTERS[idx]; if (!c) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set("dceId", c.id); set("dceName", c.name); set("dceColor", c.color); set("dceHp", c.baseHp); set("dceAtk", c.baseAtk);
    set("dceDesc", c.description || ""); set("dceTalent", c.talentDesc || ""); set("dceUlt", c.ultDesc || "");
    set("dceWheel", JSON.stringify(c.wheel, null, 1));
    document.getElementById("dceId").dataset.mode = "edit";
  }
  function dceSave() {
    const id = document.getElementById("dceId").value.trim();
    const name = document.getElementById("dceName").value.trim();
    const color = document.getElementById("dceColor").value.trim();
    const hp = parseInt(document.getElementById("dceHp").value, 10) || 10;
    const atk = parseInt(document.getElementById("dceAtk").value, 10) || 10;
    let wheel; try { wheel = JSON.parse(document.getElementById("dceWheel").value); } catch (e) { return; }
    const idx = CHARACTERS.findIndex(c => c.id === id);
    if (idx >= 0) Object.assign(CHARACTERS[idx], { name, color, baseHp: hp, baseAtk: atk, wheel });
    else CHARACTERS.push({ id, name, color, baseHp: hp, baseAtk: atk, wheel, maxDiamonds: 0 });
    openCharEditorModal();
  }
  function dceNew() { document.getElementById("dceId").value = "custom_" + Date.now(); document.getElementById("dceName").value = "Custom"; }
  function dceDelete() {
    const id = document.getElementById("dceId").value.trim();
    if (CHARACTERS.length <= 2) return;
    const idx = CHARACTERS.findIndex(c => c.id === id);
    if (idx >= 0) { CHARACTERS.splice(idx, 1); openCharEditorModal(); }
  }
  function dceClose() { const m = document.getElementById("debugCharEditorModal"); if (m) m.classList.add("hidden"); openDebugHub(); }

  const ITEM_PARAM_DEFS = { ATK_MULT: [{ key: "mult", label: "ATK Mult", def: 0.33, step: 0.01 }], MAX_HP: [{ key: "hpBonus", label: "HP Bonus", def: 4, step: 1 }], HEAL_MULT: [{ key: "mult", label: "Heal Mult", def: 0.33, step: 0.01 }], BATTERY: [{ key: "reflectPct", label: "Reflect %", def: 0.5, step: 0.1 }], DOT_EXTEND: [{ key: "turns", label: "Extra Turns", def: 1, step: 1 }], CHARGE_REDUCE: [{ key: "reduce", label: "Reduce", def: 1, step: 1 }], ROSE: [], FOCUS_POINT: [], PICKAXE: [], WOLF_BUDDY: [] };
  function openItemEditorModal() {
    const dh = document.getElementById("debugHubModal"); if (dh) dh.classList.add("hidden");
    const sel = document.getElementById("dieSelect"); if (!sel) return;
    sel.innerHTML = ITEMS.map((it, i) => `<option value="${i}">${it.logo} ${it.name}</option>`).join("");
    sel.selectedIndex = 0; dieLoadSelected();
    const m = document.getElementById("debugItemEditorModal"); if (m) m.classList.remove("hidden");
  }
  function dieLoadSelected() {
    const idx = parseInt(document.getElementById("dieSelect").value, 10); const it = ITEMS[idx]; if (!it) return;
    document.getElementById("dieId").value = it.id; document.getElementById("dieName").value = it.name; document.getElementById("dieLogo").value = it.logo;
    document.getElementById("dieEffectType").value = it.effectType; document.getElementById("dieDesc").value = it.description || "";
    dieOnEffectTypeChange();
  }
  function dieOnEffectTypeChange() {
    const t = document.getElementById("dieEffectType"), c = document.getElementById("dieParamsContainer");
    const defs = ITEM_PARAM_DEFS[t.value] || [];
    c.innerHTML = defs.map(d => `<div class="dbg-label">${d.label}</div><input id="die_param_${d.key}" class="dbg-input" type="number" step="${d.step}" value="${d.def}">`).join("");
  }
  function dieSave() { openItemEditorModal(); }
  function dieNew() { document.getElementById("dieId").value = "item_" + Date.now(); }
  function dieDelete() {
    const id = document.getElementById("dieId").value.trim();
    const idx = ITEMS.findIndex(it => it.id === id);
    if (idx >= 0) { ITEMS.splice(idx, 1); openItemEditorModal(); }
  }
  function dieClose() { const m = document.getElementById("debugItemEditorModal"); if (m) m.classList.add("hidden"); openDebugHub(); }

