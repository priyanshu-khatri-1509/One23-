  // ============================================================
  // UI STATUS & DRASTIC DIAL HELPERS
  // ============================================================
  function setStatus(msg) { const el = document.getElementById("eventNotice"); if (el) el.innerText = msg; }
  let isDialExpanded = false;
  function toggleDrasticDial(forceClose = false) {
    const overlay = document.getElementById("dialWheelOverlay");
    const icon = document.getElementById("dialToggleIcon");
    if (!overlay) return;
    if (forceClose || isDialExpanded) {
      isDialExpanded = false;
      overlay.classList.remove("open");
      if (icon) icon.innerText = "▲";
    } else {
      isDialExpanded = true;
      overlay.classList.add("open");
      if (icon) icon.innerText = "▼";
    }
  }
  function handleDialClick(action) {
    toggleDrasticDial(true);
    if (action === "MENU") openMenu();
    else if (action === "TURN") openTurnOrderModal();
    else if (action === "STATUS") openStatusModal();
    else if (action === "LOG") openBattleLogModal();
    else if (action === "CONFIG") openSettings();
    else if (action === "CONSOLE") openVirtualConsole();
  }

  // ============================================================
  // DIAMOND, LUCIUS, FLOWER FIELD & ABILITY ENGINE
  // ============================================================
  function gainDiamonds(ball, n) {
    if (!ball || !ball.maxDiamonds || ball.maxDiamonds === 0) return;
    const before = ball.diamonds;
    ball.diamonds = Math.min(ball.maxDiamonds, ball.diamonds + n);
    if (ball.diamonds > before) AudioEngine.playDiamond();
  }
  function resetAllyHealsIfNeeded(ball) { if (ball) ball.abilityState.allyHealsThisAction = 0; }
  function luciusHealSelf(ball, amount, source) {
    if (!ball || amount <= 0) return;
    const before = ball.hp;
    ball.hp = Math.min(ball.maxHp, ball.hp + amount);
    const healed = ball.hp - before;
    const overflow = Math.max(0, amount - healed);
    if (healed > 0) { try { getBallStats(ball).heal += healed; } catch (e) {} }
    if (overflow > 0 && ball.character && ball.character.id === "lucius") triggerAbility(ball, "on_heal_overflow", { overflow });
    if (source === "move" && ball.character && ball.character.id === "lucius") triggerAbility(ball, "on_heal_self_move", {});
  }

  function useLunaVindeca(lucius) {
    if (!lucius || lucius.moonStacks < 3) return;
    lucius.moonStacks -= 3;
    const healAmt = Math.round(7 * (lucius.healBonusMultiplier || 1.0));
    luciusHealSelf(lucius, healAmt, "move");
    spawnHitFX(lucius.x, lucius.y, "HEAL", `+${healAmt} 🌗`, "#22c55e", true);
    AudioEngine.playHeal();
    flashAbility("🌗 Luna Vindeca!");
    logEvent(`🌗 ${lucius.name} Luna Vindeca +${healAmt}`);
    updateUI();
  }

  const TAUNT_RANGE_MULT = 12;
  function useTaunt(lucius, enemy) {
    if (!lucius || lucius.bullStacks < 1 || !enemy || enemy.hp <= 0) return;
    const dist = Math.hypot(enemy.x - lucius.x, enemy.y - lucius.y);
    if (dist > lucius.radius * TAUNT_RANGE_MULT) { setStatus("⚠ Target out of range"); return; }
    lucius.bullStacks -= 1;
    enemy.tauntedBy = lucius.slotKey;
    spawnHitFX(enemy.x, enemy.y, "BUFF", "🎯 TAUNTED", "#dc2626", true);
    flashAbility("♉ TAUNT!");
    logEvent(`♉ ${lucius.name} taunts ${enemy.name} (1 turn)`);
    updateUI();
  }

  function getTauntTarget(st) {
    if (!st || !st.tauntedBy) return null;
    return balls.find(b => b.slotKey === st.tauntedBy && b.hp > 0) || null;
  }

  function deployFlowerField(ophelia) {
    const r = ophelia.radius * 13;
    const flowers = [];
    const totalFlowers = 110;
    const palette = ["#f43f5e", "#fb7185", "#fda4af", "#f472b6", "#fbbf24", "#e879f9"];
    for (let i = 0; i < totalFlowers; i++) {
      // Golden-angle spiral distribution covering the entire radius evenly
      const frac = Math.sqrt((i + 0.5) / totalFlowers);
      const dist = frac * (r - 12);
      const ang = i * 2.3999632 + (Math.random() - 0.5) * 0.25;
      flowers.push({
        rx: Math.cos(ang) * dist,
        ry: Math.sin(ang) * dist,
        visible: true,
        color: palette[i % palette.length],
        phase: Math.random() * Math.PI * 2
      });
    }
    activeFlowerFields.push({
      x: ophelia.x,
      y: ophelia.y,
      radius: r,
      team: ophelia.team,
      ownerSlotKey: ophelia.slotKey,
      turnsRemaining: 3,
      healTriggersLeft: 3,
      totalFlowers,
      flowers
    });
  }

  function regenFlowerFieldsForCycle() {
    activeFlowerFields.forEach(ff => {
      if (ff.turnsRemaining > 0) {
        ff.healTriggersLeft = 3;
        ff.flowers.forEach(fl => { fl.visible = true; });
      }
    });
  }

  function isInsideTeamFlowerField(ball) {
    if (!ball || ball.hp <= 0) return null;
    return activeFlowerFields.find(ff => ff.turnsRemaining > 0 && ff.team === ball.team && Math.hypot(ball.x - ff.x, ball.y - ff.y) <= ff.radius) || null;
  }

  function getEffectiveHealMultiplier(ball) { return ball ? (ball.healBonusMultiplier || 1.0) : 1.0; }

  function triggerFlowerFieldHeal(ball) {
    if (!ball || ball.hp <= 0 || !(ball instanceof Ball)) return false;
    const ff = isInsideTeamFlowerField(ball);
    if (!ff || ff.healTriggersLeft <= 0) return false;
    ff.healTriggersLeft = Math.max(0, ff.healTriggersLeft - 1);
    const maxSlots = 3;
    const keepCount = Math.ceil((ff.flowers.length * ff.healTriggersLeft) / maxSlots);
    ff.flowers.forEach((fl, idx) => {
      fl.visible = idx < keepCount;
    });
    const res = healBall(ball, 2, { applyMult: true });
    if (res.healed > 0) {
      AudioEngine.playHeal();
      spawnHitFX(ball.x, ball.y, "HEAL", `+${res.healed} 💚`, "#22c55e");
      logEvent(`🌺 ${ball.name} recovered +${res.healed} HP from Flower Field`);
    }
    return true;
  }

  function getOpheliaTalentBonusDmg(atk) {
    if (!atk || !atk.character || atk.character.id !== "ophelia") return 0;
    const effHeal = getEffectiveHealMultiplier(atk);
    return Math.floor((Math.max(0, effHeal - 1.0) + 1e-9) / 0.5);
  }

  function triggerBatteryReflection(healedBall, healedAmount) {
    if (!healedBall || healedAmount <= 0 || !healedBall.hasBatteryReflect || healedBall._batteryReflecting) return;
    const enemies = balls.filter(b => b && b.hp > 0 && b.team !== healedBall.team);
    if (enemies.length === 0) return;
    let target = healedBall.lastAttacker ? enemies.find(e => e.slotKey === healedBall.lastAttacker) : null;
    if (!target) {
      target = enemies.reduce((best, e) => Math.hypot(e.x - healedBall.x, e.y - healedBall.y) < Math.hypot(best.x - healedBall.x, best.y - healedBall.y) ? e : best, enemies[0]);
    }
    if (!target || target.hp <= 0) return;
    const pct = typeof healedBall.batteryReflectPct === "number" ? healedBall.batteryReflectPct : 0.5;
    const reflectDmg = Math.max(1, Math.round(healedAmount * pct));
    healedBall._batteryReflecting = true;
    try {
      damageBall(target, reflectDmg);
      markHit(target, healedBall.slotKey);
      if (matchStats && matchStats[healedBall.slotKey]) {
        matchStats[healedBall.slotKey].totalDmg = (matchStats[healedBall.slotKey].totalDmg || 0) + reflectDmg;
      }
      spawnHitFX(target.x, target.y, "SPARKS", `-${reflectDmg} 🔋`, "#38bdf8", true);
      flashAbility(`🔋 Battery -${reflectDmg}!`);
      logEvent(`🔋 ${healedBall.name} Battery reflected ${reflectDmg} to ${target.name}`);
      updateUI();
    } finally {
      healedBall._batteryReflecting = false;
    }
  }

  function healBall(target, rawAmount, opts = {}) {
    if (!target || target.hp <= 0 || rawAmount <= 0) return { healed: 0, overflow: 0, total: 0 };
    const applyMult = opts.applyMult !== false;
    const mult = applyMult ? getEffectiveHealMultiplier(target) : 1.0;
    const total = Math.max(1, Math.round(rawAmount * mult));
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + total);
    const healed = target.hp - before;
    const overflow = Math.max(0, total - healed);
    if (total > 0) {
      try { getBallStats(target).heal += Math.max(healed, total); } catch (e) {}
      if (opts.isSelf) triggerAbility(target, "on_heal_self", { amount: healed });
      triggerBatteryReflection(target, Math.max(healed, total));
    }
    if (overflow > 0 && target.character && target.character.id === "lucius") triggerAbility(target, "on_heal_overflow", { overflow });
    if (opts.source === "move" && target.character && target.character.id === "lucius") triggerAbility(target, "on_heal_self_move", {});
    if (healed > 0 && target instanceof Ball) {
      spawnMedickitAnimation(target);
    }
    checkHpThresholds(target);
    return { healed, overflow, total };
  }

  function consumeOpheliaDrama(atk) {
    if (!atk) return 0;
    let bonus = 0;
    const drainRadius = (atk.radius || 18) * 12;
    if (atk.hp > 1) {
      atk.hp = Math.max(1, atk.hp - 1);
      bonus += 1;
      triggerAbility(atk, "on_lose_hp", { amount: 1 });
      checkHpThresholds(atk);
      triggerFlowerFieldHeal(atk);
    }
    balls.forEach(ally => {
      if (ally && ally !== atk && ally.team === atk.team && ally.hp > 1) {
        if (Math.hypot(ally.x - atk.x, ally.y - atk.y) <= drainRadius) {
          ally.hp = Math.max(1, ally.hp - 1);
          bonus += 1;
          spawnHitFX(ally.x, ally.y, "BLOSSOM", "-1 🎭", "#f43f5e");
          checkHpThresholds(ally);
          triggerFlowerFieldHeal(ally);
        }
      }
    });
    if (bonus > 0) {
      logEvent(`🌺 ${atk.name} Stage Sacrifice drained ${bonus} HP for +${bonus} DMG`);
    }
    return bonus;
  }

  function triggerOpheliaBlastSplash(atk, primaryDef, rawBlastDmg, isCrit) {
    if (!atk || !primaryDef || !rawBlastDmg || rawBlastDmg <= 0) return;
    // Strictly never splash onto Ophelia or any teammate
    if (primaryDef.team === atk.team) return;
    const blastRadius = primaryDef.radius * 10;
    const candidates = balls.filter(b =>
      b && b.hp > 0 && b !== atk && b !== primaryDef && b.team !== atk.team &&
      Math.hypot(b.x - primaryDef.x, b.y - primaryDef.y) <= blastRadius
    );
    if (candidates.length === 0) {
      spawnMinorMoveFX(primaryDef.x, primaryDef.y, "BLAST", "#fb7185");
      return;
    }
    const secondary = candidates.reduce((best, e) => Math.hypot(e.x - primaryDef.x, e.y - primaryDef.y) < Math.hypot(best.x - primaryDef.x, best.y - primaryDef.y) ? e : best, candidates[0]);
    if (!secondary || secondary.team === atk.team) return;
    let raw = rawBlastDmg + getOpheliaTalentBonusDmg(atk);
    if (isCrit) raw *= 2;
    raw = Math.round(raw * atk.atkMultiplier);
    const dealt = applyDefenseModifiers(raw, secondary, atk);
    spawnMinorMoveFX(primaryDef.x, primaryDef.y, "BLAST", "#fb7185", secondary.x, secondary.y);
    if (dealt > 0) {
      triggerHapticAndShake(6);
      damageBall(secondary, dealt);
      getBallStats(atk).totalDmg += dealt;
      markHit(secondary, atk.slotKey);
      triggerAbility(atk, "on_deal_dmg", { amount: dealt, target: secondary });
      spawnHitFX(secondary.x, secondary.y, "SPARKS", `-${dealt} 💥`, "#fb7185", true);
      flashAbility("💥 2-ENEMY BLAST!");
      logEvent(`💥 ${atk.name} Blast hit ${secondary.name} -${dealt}`);
      checkTeamFloralBlessingTalent(secondary);
      if (secondary.hp <= 0) checkGameOver();
    }
  }

  function triggerAbility(ball, event, ctx) {
    if (!ball || !ball.character || ball.hp <= 0) return;
    ctx = ctx || {};
    const id = ball.character.id;
    const st = ball.abilityState || (ball.abilityState = {});
    switch (id) {
      case "ophelia":
        if (event === "on_lose_hp" && ctx.amount > 0) gainDiamonds(ball, 1);
        break;
      case "amy":
        if (event === "on_heal_self" && ctx.amount > 0) gainDiamonds(ball, 1);
        if (event === "on_hit_teammate" && ctx.target && ctx.target.hp > 0) {
          st.allyHealsThisAction = st.allyHealsThisAction || 0;
          if (st.allyHealsThisAction < 2) {
            st.allyHealsThisAction++;
            const res = healBall(ctx.target, 1, { applyMult: false });
            if (res.healed > 0) { spawnHitFX(ctx.target.x, ctx.target.y, "HEAL", `+${res.healed} 💚`, "#22c55e", true); flashAbility("💚 Heart of Gold"); }
          }
        }
        break;
      case "brock":
        if (event === "on_take_dmg" && ctx.amount > 0) gainDiamonds(ball, 1);
        break;
      case "hilda":
        if (event === "on_deal_dmg" && ctx.amount > 0 && ball.hp > 0 && ball.hp < ball.maxHp) {
          const res = healBall(ball, 1, { applyMult: false });
          if (res.healed > 0) { spawnHitFX(ball.x, ball.y, "HEAL", `+${res.healed}`, "#22c55e"); flashAbility("💚 Lifesteal"); }
        }
        if (event === "on_multi_hit_streak" && ctx.streak >= 2) gainDiamonds(ball, 1);
        break;
      case "roxina":
        if (event === "on_miss") gainDiamonds(ball, 1);
        break;
      case "galbert":
        if (event === "on_charge_turn_end" && ball.chargingMove) { ball.chargingMove.bonusDmg = (ball.chargingMove.bonusDmg || 0) + 1; gainDiamonds(ball, 1); }
        break;
      case "lucius":
        if (event === "on_heal_overflow" && ctx.overflow > 0) {
          ball.bullStacks = Math.min(5, ball.bullStacks + 1);
          ball.overflowTally = (ball.overflowTally || 0) + ctx.overflow;
          spawnHitFX(ball.x, ball.y, "BUFF", `+1 ♉ +${ctx.overflow}Ovf`, "#fbbf24");
          flashAbility(`♉ +1 | ♦️ +1`);
        }
        if (event === "on_heal_self_move") gainDiamonds(ball, 1);
        break;
    }
  }

  function checkHpThresholds(ball) {
    if (!ball || ball.hp <= 0) return;
    const st = ball.abilityState || {};
    if (st.hasWolfBuddy && !st.wolfBuddyUsed && ball.hp < ball.maxHp * 0.5) { st.wolfBuddyUsed = true; spawnWolf(ball); }
    if (ball.character && ball.character.id === "brock") {
      const below = ball.hp < ball.maxHp * 0.33;
      if (below && !st.brockBelow) { st.brockBelow = true; flashAbility("⚡ Berserk!"); extraTurnPending = ball; }
      else if (!below && st.brockBelow) st.brockBelow = false;
    }
  }

  function checkRevive(ball) {
    const st = ball.abilityState || {};
    if (st.hasRose && !st.roseUsed) {
      st.roseUsed = true;
      ball.hp = 1;
      AudioEngine.playRevive();
      spawnHitFX(ball.x, ball.y, "DIAMOND", "🥀 ROSE!", "#ec4899", true);
      flashAbility("🥀 Rose of Undying!");
      logEvent(`🥀 ${ball.name} revived!`);
      interruptStack.push(ball);
      return true;
    }
    return false;
  }

  // ============================================================
  // WOLF AI
  // ============================================================
  function spawnWolf(owner) {
    if (wolves.some(w => w.owner === owner && w.hp > 0)) return;
    const w = new Wolf(owner);
    wolves.push(w);
    owner.wolf = w;
    AudioEngine.playWolfSummon();
    spawnHitFX(w.x, w.y, "BUFF", "🐺 WOLF!", "#7c3aed", true);
    flashAbility("🐺 Wolf Buddy!");
    rebuildTurnQueue();
    setTimeout(() => { if (gameState === "PLAYING") wolfImmediateStrike(w); }, 800);
  }
  function wolfImmediateStrike(wolf) {
    if (!wolf || wolf.hp <= 0) return;
    const target = wolfPickTarget(wolf);
    if (!target) return;
    damageBall(target, 1);
    markHit(target, wolf.slotKey);
    spawnHitFX(target.x, target.y, "HIT", `-1 🐺`, "#a78bfa", true);
    updateUI();
    if (target.hp <= 0) { if (!checkGameOver()) setTimeout(() => { if (gameState === "PLAYING") advanceTurn(); }, 700); }
  }
  function wolfPickTarget(wolf) {
    const ab = balls.filter(b => b.hp > 0 && b.team !== wolf.team);
    if (ab.length === 0) return null;
    if (wolf.lastAttacker) { const rev = ab.find(e => e.slotKey === wolf.lastAttacker); if (rev) return rev; }
    return ab.reduce((c, e) => Math.hypot(e.x - wolf.x, e.y - wolf.y) < Math.hypot(c.x - wolf.x, c.y - wolf.y) ? e : c, ab[0]);
  }
  function wolfDealDamage(wolf, target) {
    if (!target || target.hp <= 0) { advanceTurn(); return; }
    damageBall(target, 1);
    markHit(target, wolf.slotKey);
    spawnHitFX(target.x, target.y, "HIT", `-1 🐺`, "#a78bfa", true);
    updateUI();
    if (target.hp <= 0) {
      if (!checkGameOver()) setTimeout(() => { if (gameState === "PLAYING") advanceTurn(); }, 700);
    } else {
      setTimeout(() => { if (gameState === "PLAYING") advanceTurn(); }, 700);
    }
  }
  function performWolfTurn(wolf) {
    if (!wolf || wolf.hp <= 0) { advanceTurn(); return; }
    const target = wolfPickTarget(wolf);
    if (!target) { advanceTurn(); return; }
    wolf.isAttacking = true;
    wolf.targetBall = target;
    setStatus("🐺 Wolf is hunting...");
  }

  // ============================================================
  // GADGET & ULT MENUS
  // ============================================================
  function buildLuciusGadgetButtons(st, container, onAfterUse) {
    if (!st || !st.character || st.character.id !== "lucius") return;
    const header = document.createElement("div");
    header.style.cssText = "font-size:10px; color:#c4b5fd; font-weight:bold; margin-bottom:5px; text-align:center;";
    header.innerText = `👑 Lucius Resources: 🌗 ${st.moonStacks || 0}/5 · ♉ ${st.bullStacks || 0}/5`;
    container.appendChild(header);

    const canLuna = (st.moonStacks || 0) >= 3;
    const lunaBtn = document.createElement("button");
    lunaBtn.className = "menu-btn";
    lunaBtn.disabled = !canLuna;
    lunaBtn.style.cssText = `width:100%; margin-bottom:5px; background:#4c1d95; opacity:${canLuna ? 1 : 0.45};`;
    lunaBtn.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><span style="font-size:20px;">🌗</span><div style="text-align:left;"><div style="font-size:12px;">Luna Vindeca (${st.moonStacks || 0}/3 🌗)</div><div style="font-size:8px; color:#ddd;">+7 HP (× heal bonus)</div></div></div>`;
    if (canLuna) lunaBtn.onclick = () => { useLunaVindeca(st); if (onAfterUse) onAfterUse(); };
    container.appendChild(lunaBtn);

    const enemiesInRange = balls.filter(b => b.team !== st.team && b.hp > 0 && Math.hypot(b.x - st.x, b.y - st.y) <= st.radius * TAUNT_RANGE_MULT);
    const canTauntAny = (st.bullStacks || 0) >= 1 && enemiesInRange.length > 0;
    const tauntBtn = document.createElement("button");
    tauntBtn.className = "menu-btn";
    tauntBtn.disabled = !canTauntAny;
    tauntBtn.style.cssText = `width:100%; margin-bottom:5px; background:#b45309; opacity:${canTauntAny ? 1 : 0.45};`;
    tauntBtn.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><span style="font-size:20px;">♉</span><div style="text-align:left;"><div style="font-size:12px;">Taunt Enemy (${st.bullStacks || 0}/1 ♉)</div><div style="font-size:8px; color:#ddd;">${canTauntAny ? "Choose 1 nearby enemy to taunt next turn" : "Need 1 ♉ & an enemy in range"}</div></div></div>`;
    if (canTauntAny) {
      tauntBtn.onclick = () => {
        container.innerHTML = `<div style="font-size:11px; color:#ffd700; font-weight:900; text-align:center; margin-bottom:8px;">🎯 WHO DO YOU WANT TO TAUNT?</div>`;
        enemiesInRange.forEach(e => {
          const tBtn = document.createElement("button");
          tBtn.className = "menu-btn";
          tBtn.style.cssText = "width:100%; margin-bottom:6px; background:#b45309;";
          tBtn.innerHTML = `<div style="display:flex; align-items:center; justify-content:space-between;"><span>🎯 ${e.name} (${e.character ? e.character.name : ""})</span><span style="font-size:9px; color:#fde047;">HP ${e.hp}/${e.maxHp}</span></div>`;
          tBtn.onclick = () => { useTaunt(st, e); if (onAfterUse) onAfterUse(); };
          container.appendChild(tBtn);
        });
      };
    }
    container.appendChild(tauntBtn);
  }

  function openGadgetMenu() {
    if (isDialExpanded) toggleDrasticDial(true);
    if (gamePaused || gameState !== "PLAYING" || turnInProgress || canvasWheel.active || chainSpinPending) return;
    const st = balls[activeTurnIndex];
    if (!st || st.hp <= 0 || (isVsCpu && st.isCpu && !isDebugMode)) return;
    gamePaused = true;
    const list = document.getElementById("gadgetList"); list.innerHTML = "";
    buildLuciusGadgetButtons(st, list, closeGadgetMenu);

    if (st.hasUsedGadget) {
      const d = document.createElement("div");
      d.style.cssText = "color:#f87171; text-align:center; padding:10px; font-weight:bold;";
      d.innerText = "Gadget already used this turn!";
      list.appendChild(d);
    } else if (st.gadgets.length === 0) {
      const d = document.createElement("div");
      d.style.cssText = "color:#94a3b8; text-align:center; padding:10px;";
      d.innerText = "No gadgets remaining!";
      list.appendChild(d);
    } else {
      st.gadgets.forEach(gId => {
        const name = gId === "medickit" ? "Medickit" : "Bonfire";
        const icon = gId === "medickit" ? "🩹" : "🔥";
        const desc = gId === "medickit" ? "Heals +4 HP. Rolls a Purple Charge (4)." : "Healing zone for 5 turns.";
        const btn = document.createElement("button"); btn.className = "menu-btn"; btn.style.width = "100%"; btn.style.marginBottom = "5px";
        btn.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><span style="font-size:20px;">${icon}</span><div style="text-align:left;"><div style="font-size:12px;">${name}</div><div style="font-size:8px; color:#ccc; font-weight:normal;">${desc}</div></div></div>`;
        btn.onclick = () => useGadget(gId); list.appendChild(btn);
      });
    }
    const m = document.getElementById("gadgetMenuModal"); if (m) m.classList.remove("hidden");
  }
  function closeGadgetMenu() { const m = document.getElementById("gadgetMenuModal"); if (m) m.classList.add("hidden"); gamePaused = false; }
  let activePickaxeBreaks = [];
  function spawnPickaxeBreakFX(ball) {
    if (!ball) return;
    const pieces = [];
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
      const spd = 65 + Math.random() * 85;
      pieces.push({
        x: ball.x + Math.cos(ball.facing || 0) * 12,
        y: ball.y - 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        rot: Math.random() * Math.PI * 2,
        rotSpd: (Math.random() - 0.5) * 16,
        isSteel: i < 4,
        len: 6 + Math.random() * 5
      });
    }
    activePickaxeBreaks.push({ timer: 0, dur: 0.65, pieces });
  }
  function updateAndDrawPickaxeBreaks(dt) {
    for (let i = activePickaxeBreaks.length - 1; i >= 0; i--) {
      const pb = activePickaxeBreaks[i];
      pb.timer += dt;
      if (pb.timer >= pb.dur) { activePickaxeBreaks.splice(i, 1); continue; }
      const alpha = Math.max(0, 1 - pb.timer / pb.dur);
      ctx.save();
      ctx.globalAlpha = alpha;
      pb.pieces.forEach(p => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 220 * dt;
        p.rot += p.rotSpd * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 1.6;
        ctx.fillStyle = p.isSteel ? "#94a3b8" : "#8d5b32";
        ctx.fillRect(-p.len * 0.5, -2, p.len, 4);
        ctx.strokeRect(-p.len * 0.5, -2, p.len, 4);
        ctx.restore();
      });
      ctx.restore();
    }
  }

  let activeMedickitAnims = [];
  function spawnMedickitAnimation(ball) {
    if (!ball) return;
    const crosses = [];
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
      crosses.push({
        ox: Math.cos(ang) * (10 + Math.random() * 16),
        oy: -10 - Math.random() * 18,
        vy: -18 - Math.random() * 16,
        size: 3.8 + Math.random() * 2.8,
        phase: Math.random() * Math.PI * 2
      });
    }
    activeMedickitAnims.push({ target: ball, timer: 0, dur: 2.2, crosses });
  }

  function hasActiveMedickitSlowMo() {
    return activeMedickitAnims.some(m => m.timer < m.dur && m.target && m.target.hp > 0);
  }

  function updateAndDrawMedickitAnims(dt) {
    for (let i = activeMedickitAnims.length - 1; i >= 0; i--) {
      const m = activeMedickitAnims[i];
      // Advance in slow motion (0.35x speed) while applying the medickit
      const slowDt = dt * 0.35;
      m.timer += slowDt;
      if (m.timer >= m.dur || !m.target || m.target.hp <= 0) {
        activeMedickitAnims.splice(i, 1);
        continue;
      }
      const p = m.timer / m.dur;
      const fade = p < 0.16 ? (p / 0.16) : Math.max(0, 1 - (p - 0.16) / 0.84);
      const bx = m.target.x;
      const by = m.target.y;

      ctx.save();
      ctx.globalAlpha = fade;

      // Soft slow-mo emerald applying halo around fighter
      const auraR = 22 + Math.sin(p * Math.PI * 2) * 5;
      const haloGrad = ctx.createRadialGradient(bx, by - 14, 4, bx, by - 14, auraR + 12);
      haloGrad.addColorStop(0, "rgba(74, 222, 128, 0.24)");
      haloGrad.addColorStop(1, "rgba(34, 197, 94, 0.0)");
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(bx, by - 14, auraR + 12, 0, Math.PI * 2);
      ctx.fill();

      // Expanding Emerald Healing Aura Rings
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const ringP = (p + rIdx * 0.45) % 1;
        ctx.strokeStyle = rIdx === 0 ? "#22c55e" : "#86efac";
        ctx.lineWidth = 2.4 * (1 - ringP);
        ctx.beginPath();
        ctx.ellipse(bx, by - 4, 14 + ringP * 26, 8 + ringP * 14, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Slow-mo hand rolling & applying bandage onto the fighter
      const applySwing = Math.sin(p * Math.PI * 5);
      const rollAngle = applySwing * 0.48 + p * Math.PI * 2;
      const handX = bx + 11 + applySwing * 5;
      const handY = by - 26 + Math.cos(p * Math.PI * 5) * 3;

      ctx.save();
      ctx.translate(handX, handY);
      ctx.rotate(rollAngle);

      // Medickit case
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#14181d";
      ctx.lineWidth = 2;
      drawRoundedRectPath(ctx, -9, -7, 18, 13, 3.5);
      ctx.fill();
      ctx.stroke();

      // Emerald Medical Cross on Kit
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(-1.8, -4.5, 3.6, 8);
      ctx.fillRect(-4, -2.2, 8, 3.6);

      // Rolling Hand (forearm & cupped fingers)
      ctx.strokeStyle = "#14181d";
      ctx.lineWidth = 4.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 13);
      ctx.lineTo(0, 4.5);
      ctx.stroke();

      ctx.strokeStyle = "#f7d6bf";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 13);
      ctx.lineTo(0, 4.5);
      ctx.stroke();

      ctx.fillStyle = "#f7d6bf";
      ctx.strokeStyle = "#14181d";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 3.5, 5.8, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      m.crosses.forEach(cr => {
        const cx = bx + cr.ox + Math.sin(m.timer * 4 + cr.phase) * 4;
        const cy = by + cr.oy + cr.vy * p;
        ctx.fillStyle = "#4ade80";
        ctx.fillRect(cx - cr.size * 0.28, cy - cr.size, cr.size * 0.56, cr.size * 2);
        ctx.fillRect(cx - cr.size, cy - cr.size * 0.28, cr.size * 2, cr.size * 0.56);
      });

      ctx.restore();
    }
  }

  function drawAnimatedBonfire(bf, simTime, c = ctx) {
    c.save();
    const pulse = 0.5 + 0.5 * Math.sin(simTime * 5.2 + bf.x * 0.03);

    // Warm Healing Aura Perimeter
    const auraGrad = c.createRadialGradient(bf.x, bf.y, 8, bf.x, bf.y, bf.radius);
    auraGrad.addColorStop(0, "rgba(251, 146, 60, 0.28)");
    auraGrad.addColorStop(0.65, "rgba(245, 158, 11, 0.12)");
    auraGrad.addColorStop(1, "rgba(245, 158, 11, 0.0)");
    c.beginPath();
    c.arc(bf.x, bf.y, bf.radius, 0, Math.PI * 2);
    c.fillStyle = auraGrad;
    c.fill();

    c.strokeStyle = "rgba(251, 191, 36, 0.65)";
    c.lineWidth = 2;
    c.setLineDash([6, 5]);
    c.stroke();
    c.setLineDash([]);

    // Ground Warmth Glow
    c.fillStyle = `rgba(251, 146, 60, ${(0.24 + pulse * 0.14).toFixed(3)})`;
    c.beginPath();
    c.ellipse(bf.x, bf.y + 3, 24 + pulse * 4, 13 + pulse * 2, 0, 0, Math.PI * 2);
    c.fill();

    // Stone Fire Ring
    for (let s = 0; s < 8; s++) {
      const sa = (s / 8) * Math.PI * 2;
      const sx = bf.x + Math.cos(sa) * 14;
      const sy = bf.y + 3 + Math.sin(sa) * 8;
      c.fillStyle = s % 2 === 0 ? "#64748b" : "#475569";
      c.beginPath();
      c.ellipse(sx, sy, 3.6, 2.3, sa, 0, Math.PI * 2);
      c.fill();
    }

    // Crossed Charred Logs
    c.strokeStyle = "#451a03";
    c.lineWidth = 4.2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(bf.x - 11, bf.y + 5); c.lineTo(bf.x + 11, bf.y - 1);
    c.moveTo(bf.x + 11, bf.y + 5); c.lineTo(bf.x - 11, bf.y - 1);
    c.stroke();

    // Glowing Embers on Logs
    c.strokeStyle = "#f97316";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(bf.x - 5, bf.y + 3); c.lineTo(bf.x + 5, bf.y + 1);
    c.stroke();

    // Multi-layered Flickering Flames
    const flicker1 = Math.sin(simTime * 13 + bf.y) * 3.2;
    const flicker2 = Math.cos(simTime * 16 + bf.x) * 2.6;

    // Outer Orange Flame
    c.fillStyle = "#f97316";
    c.beginPath();
    c.moveTo(bf.x - 10, bf.y + 2);
    c.quadraticCurveTo(bf.x - 12, bf.y - 12, bf.x + flicker1, bf.y - 25 - pulse * 4);
    c.quadraticCurveTo(bf.x + 12, bf.y - 12, bf.x + 10, bf.y + 2);
    c.closePath();
    c.fill();

    // Middle Golden Flame
    c.fillStyle = "#facc15";
    c.beginPath();
    c.moveTo(bf.x - 6.5, bf.y + 1);
    c.quadraticCurveTo(bf.x - 7, bf.y - 9, bf.x + flicker2 * 0.8, bf.y - 18 - pulse * 3);
    c.quadraticCurveTo(bf.x + 7, bf.y - 9, bf.x + 6.5, bf.y + 1);
    c.closePath();
    c.fill();

    // Inner White-Hot Core
    c.fillStyle = "#fef9c3";
    c.beginPath();
    c.ellipse(bf.x + flicker1 * 0.25, bf.y - 4, 3.2, 5.5, 0, 0, Math.PI * 2);
    c.fill();

    // Rising Floating Sparks
    for (let sp = 0; sp < 4; sp++) {
      const cycle = (simTime * 1.3 + sp * 0.25) % 1;
      const spX = bf.x + Math.sin(simTime * 4 + sp * 2.1) * (6 + cycle * 6);
      const spY = bf.y - 12 - cycle * 26;
      c.fillStyle = `rgba(253, 224, 71, ${(1 - cycle).toFixed(3)})`;
      c.beginPath();
      c.arc(spX, spY, 1.8 * (1 - cycle * 0.4), 0, Math.PI * 2);
      c.fill();
    }

    // Remaining Turns Pill
    c.fillStyle = "rgba(15, 23, 42, 0.85)";
    drawRoundedRectPath(ctx, bf.x - 14, bf.y + 11, 28, 11, 5);
    c.fill();
    c.fillStyle = "#fbbf24";
    c.font = "bold 8px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(`🔥${bf.turnsRemaining}t`, bf.x, bf.y + 16.5);

    c.restore();
  }

  function useGadget(gId) {
    closeGadgetMenu();
    const st = balls[activeTurnIndex];
    if (!st || st.hasUsedGadget) return;
    const idx = st.gadgets.indexOf(gId);
    if (idx > -1) st.gadgets.splice(idx, 1);
    st.hasUsedGadget = true;
    if (gId === "medickit") {
      logEvent(`🩹 ${st.name} Medickit!`);
      st.hasBandageMark = true;
      spawnMedickitAnimation(st);
      st.chargingMove = { type: "MEDICKIT", dmg: 0, threshold: 4, current: 0, interruptible: false };
      canvasWheel.spin(st, st);
    } else if (gId === "bonfire") {
      st.hp = Math.min(st.maxHp, st.hp + 1);
      spawnHitFX(st.x, st.y, "HEAL", "+1 🔥", "#f59e0b");
      activeBonfires.push({ x: st.x, y: st.y, radius: 144, turnsRemaining: 5, team: st.team });
      AudioEngine.playHeal();
      spawnHitFX(st.x, st.y, "BUFF", "🔥 BONFIRE!", "#f59e0b", true);
      logEvent(`🔥 ${st.name} Bonfire`);
      updateUI();
    }
  }

  function openUltMenu() {
    if (isDialExpanded) toggleDrasticDial(true);
    if (gamePaused || gameState !== "PLAYING" || turnInProgress || canvasWheel.active || chainSpinPending) return;
    const b = balls[activeTurnIndex];
    if (!b || b.hp <= 0 || (isVsCpu && b.isCpu && !isDebugMode)) return;
    gamePaused = true;
    const list = document.getElementById("ultList"); list.innerHTML = "";
    const isMieyun = b.character && b.character.id === "mieyun";
    const chargeText = isMieyun ? `💮 ${b.ultCharge}/${b.maxUltCharge}` : `♦️ ${b.diamonds}/${b.maxDiamonds}`;
    const ultCost = (b.character && b.character.id === "lucius") ? 2 : (b.character && b.character.id === "ignius" ? 1 : (b.maxDiamonds || 0));
    const ready = isMieyun ? (b.ultCharge >= b.maxUltCharge) : (ultCost > 0 && b.diamonds >= ultCost);

    const card = document.createElement("div");
    card.style.cssText = `background:rgba(15,23,42,0.9); border:1.5px solid ${ready ? "#ffd700" : "#334155"}; border-radius:10px; padding:10px; margin-bottom:8px;`;
    card.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;"><span style="font-size:12px; font-weight:900; color:${b.color};">${b.name} (${b.slotKey.toUpperCase()})</span><span style="font-size:10px; font-weight:800; color:${ready ? "#ffd700" : "#94a3b8"};">${ready ? "READY · " : ""}${chargeText}</span></div><div style="font-size:9px; color:#cbd5e1; line-height:1.35;">${(b.character && b.character.ultDesc) || "Ultimate Ability"}</div>`;
    list.appendChild(card);

    const addUltActionBtn = (title, sub, icon, bgCol, onClickFn, disabled = false) => {
      const btn = document.createElement("button");
      btn.className = "menu-btn";
      btn.disabled = disabled;
      btn.style.cssText = `width:100%; margin-bottom:6px; background:${bgCol}; opacity:${disabled ? 0.45 : 1}; padding:9px 12px;`;
      btn.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><span style="font-size:20px;">${icon}</span><div style="text-align:left; flex:1;"><div style="font-size:11px; font-weight:900; color:#fff;">${title}</div><div style="font-size:8px; color:#e2e8f0;">${sub}</div></div><span style="font-size:10px; font-weight:900; color:#ffd700;">${disabled ? "LOCKED" : "USE ▶"}</span></div>`;
      if (!disabled && onClickFn) btn.onclick = onClickFn;
      list.appendChild(btn);
    };

    const charId = b.character ? b.character.id : "";
    if (charId === "ignius") addUltActionBtn("Tapestry of Golden Flames", "Costs 1 ♦️ · Summon & ride 4-HP Fire Dragon (or Sky Dragon)", "🐉", "#ea580c", () => useUlt(b, null, "ignius"), (b.diamonds || 0) < 1);
    else if (charId === "lucius") addUltActionBtn("Edict of Final Balance", "Extra turn + +50% Healing Bonus for 2 cycles", "👑", "#7c3aed", () => useUlt(b, null, "lucius"), !ready);
    else if (isMieyun) addUltActionBtn("Blossom Field", "7-tile floral aura for 2 turns (+20% HP dmg & +1 Blessing)", "🌸", "#db2777", () => useUlt(b, null, "mieyun"), !ready);
    else if (charId === "amy") balls.filter(x => x.team !== b.team && x.hp > 0).forEach(e => addUltActionBtn(`Prismatic Strike → ${e.name}`, `Deal 3 true damage (HP ${e.hp}/${e.maxHp})`, "💎", "#db2777", () => useUlt(b, e, "amy"), !ready));
    else if (charId === "brock") addUltActionBtn("Unbroken Will", "Restore +4 HP to self", "🔥", "#ea580c", () => useUlt(b, null, "brock"), !ready);
    else if (charId === "hilda") addUltActionBtn("Endless Momentum", "Take an immediate extra turn", "💠", "#0284c7", () => useUlt(b, null, "hilda"), !ready);
    else if (charId === "roxina") balls.filter(x => x.team !== b.team && x.hp > 0).forEach(e => addUltActionBtn(`Toxic Detonation → ${e.name}`, `Detonate ${(e.poisonStacks || []).length} Poison stack(s)`, "🧪", "#7c3aed", () => useUlt(b, e, "roxina"), !ready || !(e.poisonStacks && e.poisonStacks.length > 0)));
    else if (charId === "galbert") addUltActionBtn("Aegis of Luck", "Gain a 4-damage shield that protects charges", "🪙", "#ca8a04", () => useUlt(b, null, "galbert"), !ready);
    else if (charId === "ophelia") addUltActionBtn("The Garden of Elsinore", "5-ball radius Flower Field for 3 turns", "🌺", "#be185d", () => useUlt(b, null, "ophelia"), !ready);

    const m = document.getElementById("ultMenuModal"); if (m) m.classList.remove("hidden");
  }
  function closeUltMenu() { const m = document.getElementById("ultMenuModal"); if (m) m.classList.add("hidden"); gamePaused = false; }
  function useUlt(ball, target, ultId) {
    closeUltMenu();
    if (ball) getBallStats(ball).ults = (getBallStats(ball).ults || 0) + 1;
    startUltAnimation(ball, target, false);
    if (ball.character && ball.character.id === "mieyun") {
      ball.ultCharge = Math.max(0, (ball.ultCharge || 0) - (ball.maxUltCharge || 3)); ball.blossomFieldTurns = 2; ball.floralBlessings++;
      spawnHitFX(ball.x, ball.y, "BLOSSOM", "🌸!", "#ec4899", true);
      flashAbility("🌸 Blossom Field!");
      logEvent(`🌸 ${ball.name} Blossom!`);
      AudioEngine.playUlt(); updateUI();
      return;
    }
    ball.diamonds = (ultId === "ignius") ? Math.max(0, (ball.diamonds || 0) - 1) : (ultId === "lucius" ? Math.max(0, (ball.diamonds || 0) - 2) : 0);
    switch (ultId) {
      case "amy":
        flashAbility("💎 PRISMATIC STRIKE!");
        if (target) { damageBallTrue(target, 3); getBallStats(ball).totalDmg += 3; markHit(target, ball.slotKey); spawnHitFX(target.x, target.y, "DIAMOND", "-3 ♦️", "#f472b6", true); logEvent(`♦️ ${ball.name} → ${target.name} -3`); }
        break;
      case "brock":
        ball.hp = Math.min(ball.maxHp, ball.hp + 4);
        flashAbility("🔥 UNBROKEN WILL!");
        spawnHitFX(ball.x, ball.y, "HEAL", "+4", "#22c55e", true);
        break;
      case "hilda":
        flashAbility("💠 ENDLESS MOMENTUM!");
        extraTurnPending = ball;
        break;
      case "roxina":
        flashAbility("🧪 TOXIC DETONATION!");
        if (target && target.poisonStacks && target.poisonStacks.length > 0) {
          let total = 0;
          target.poisonStacks.forEach(st => { total += st.dmg * st.turnsRemaining; });
          target.poisonStacks = [];
          damageBall(target, total);
          getBallStats(ball).totalDmg += total;
          getBallStats(ball).dotDmg += total;
          markHit(target, ball.slotKey);
          spawnHitFX(target.x, target.y, "DOT", `-${total} CATALYST`, "#a855f7", true);
        }
        break;
      case "galbert":
        ball.chargeShield = 4;
        flashAbility("🪙 AEGIS OF LUCK (4)!");
        spawnHitFX(ball.x, ball.y, "SHIELD", "🛡️", "#eab308", true);
        break;
      case "lucius":
        if (ball.edictTurns === 0) ball.healBonusMultiplier += 0.5;
        ball.edictTurns = 2;
        flashAbility("👑 EDICT OF FINAL BALANCE!");
        spawnHitFX(ball.x, ball.y, "DIAMOND", "👑 EDICT", "#7c3aed", true);
        extraTurnPending = ball;
        break;
      case "ophelia":
        deployFlowerField(ball);
        flashAbility("🌺 GARDEN OF ELSINORE!");
        spawnHitFX(ball.x, ball.y, "BLOSSOM", "🌺 FIELD!", "#f43f5e", true);
        break;
      case "ignius":
        summonOrRideFireDragon(ball);
        break;
    }
    AudioEngine.playUlt(); updateUI();
    if (target && target.hp <= 0) checkGameOver();
  }

  // ============================================================
  // MENU FLOW & CHARACTER SELECTION
  // ============================================================
  function openBattleMenu() {
    enforceFullscreen();
    const mm = document.getElementById("mainMenu"); if (mm) mm.classList.add("hidden");
    const bm = document.getElementById("battleModeMenu"); if (bm) bm.classList.remove("hidden");
  }
  function selectBattleMode(mode) {
    if (mode === "arena_v2") {
      const bm = document.getElementById("battleModeMenu"); if (bm) bm.classList.add("hidden");
      const v2 = document.getElementById("arenaV2PlayerCountMenu"); if (v2) v2.classList.remove("hidden");
      return;
    }
    pendingBattleMode = mode;
    const bm = document.getElementById("battleModeMenu"); if (bm) bm.classList.add("hidden");
    const om = document.getElementById("battleOpponentMenu"); if (om) om.classList.remove("hidden");
    const h = document.getElementById("battleOpponentHeading"); if (h) h.innerText = `SELECT OPPONENT FOR ${mode.toUpperCase()}`;
  }
  function setV2PlayerCount(n) {
    v2PlayerCount = n;
    pendingBattleMode = "arena_v2";
    const v2 = document.getElementById("arenaV2PlayerCountMenu"); if (v2) v2.classList.add("hidden");
    const om = document.getElementById("battleOpponentMenu"); if (om) om.classList.remove("hidden");
    const h = document.getElementById("battleOpponentHeading"); if (h) h.innerText = `SELECT OPPONENT FOR BATTLE ARENA (${n}P)`;
  }
  function backToMainMenu() {
    ["battleModeMenu", "battleOpponentMenu", "charSlotsMenu", "charPickerModal", "arenaV2PlayerCountMenu"].forEach(id => { const el = document.getElementById(id); if (el) el.classList.add("hidden"); });
    const mm = document.getElementById("mainMenu"); if (mm) mm.classList.remove("hidden");
  }
  function backToModeMenu() {
    ["battleOpponentMenu", "charSlotsMenu", "charPickerModal", "arenaV2PlayerCountMenu"].forEach(id => { const el = document.getElementById(id); if (el) el.classList.add("hidden"); });
    const bm = document.getElementById("battleModeMenu"); if (bm) bm.classList.remove("hidden");
  }
  function startBattle(opponent) {
    enforceFullscreen();
    AudioEngine.init();
    isDebugMode = false;
    isAiVsAi = (opponent === "ai_vs_ai");
    isVsCpu = (opponent === "cpu" || isAiVsAi);
    const om = document.getElementById("battleOpponentMenu"); if (om) om.classList.add("hidden");
    gameFormat = pendingBattleMode;
    setupSelectionFlow();
  }
  function setupSelectionFlow() {
    ["debugMovePanel", "mainMenu", "gameOverMenu", "arenaMapContainer", "settingsMenu", "infoHubMenu", "charCodexMenu", "charDetailModal", "itemCodexMenu", "itemDetailModal", "statusModal", "debugCharEditorModal", "debugItemEditorModal", "debugHubModal", "battleModeMenu", "battleOpponentMenu", "dpgRestoreBtn", "coinFlipModal", "diceRollModal", "equipmentVaultMenu", "turnOrderModal"].forEach(id => { const el = document.getElementById(id); if (el) el.classList.add("hidden"); });
    const cs = document.getElementById("charSlotsMenu"); if (cs) cs.classList.remove("hidden");
    tempTeamSelections = { t1a: null, t1b: null, t2a: null, t2b: null };
    v2Selections = [null, null, null, null, null, null];
    renderSelectionSlots();
  }
  function renderSelectionSlots() {
    const heading = document.getElementById("charSlotsHeading");
    if (heading) heading.innerText = isAiVsAi ? "🤖 AI VS AI SETUP" : "TEAM SETUP";
    const container = document.getElementById("slotsContainer"); if (!container) return;
    container.innerHTML = "";
    const slotBotBehaviors = window._slotBotBehaviors || (window._slotBotBehaviors = {});
    const isSlotCpu = (key) => {
      if (isAiVsAi) return true;
      if (!isVsCpu) return false;
      if (gameFormat === "1v1") return key === "t2a";
      if (gameFormat === "boss_rush") return key !== "t1a";
      return key === "t2a" || key === "t2b";
    };
    const addSlot = (key, label) => {
      const char = tempTeamSelections[key];
      const showBotSel = isSlotCpu(key);
      const curBeh = slotBotBehaviors[key] || "RANDOM";
      const behOpts = `<option value="RANDOM" ${curBeh === "RANDOM" ? "selected" : ""}>🎲 Random Bot</option>` +
        BEHAVIORS.map(b => `<option value="${b.id}" ${curBeh === b.id ? "selected" : ""}>${b.icon} ${b.name}</option>`).join("");
      const btn = document.createElement("div");
      btn.className = `slot-btn ${char ? "filled" : ""}`;
      btn.style.position = "relative";
      btn.onclick = () => openCharPicker(key, label);
      const avatarHtml = char
        ? `<canvas data-sumi-char="${char.id}" data-sumi-size="40" style="border-radius:50%; flex-shrink:0;"></canvas>`
        : `<div class="slot-avatar" style="color:#555;">?</div>`;
      btn.innerHTML = `${avatarHtml}<div class="slot-info"><div class="slot-title">${label}</div><div class="slot-name">${char ? char.name : "Select Fighter"}</div>${showBotSel ? `<select class="slot-bot-sel" style="margin-top:4px; background:#0f172a; color:#38bdf8; border:1px solid #334155; border-radius:4px; font-size:9px; padding:2px 4px; width:100%;">${behOpts}</select>` : ""}</div><button type="button" class="slot-random-btn" style="position:absolute; top:8px; right:8px; width:28px; height:28px; border-radius:50%; background:#7c3aed; color:#fff; border:1.5px solid #a78bfa; font-size:13px; cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0;">🎲</button>`;
      const rnd = btn.querySelector(".slot-random-btn");
      rnd.onclick = (ev) => { ev.stopPropagation(); tempTeamSelections[key] = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)]; renderSelectionSlots(); };
      const bSel = btn.querySelector(".slot-bot-sel");
      if (bSel) {
        bSel.onclick = (ev) => ev.stopPropagation();
        bSel.onchange = (ev) => { slotBotBehaviors[key] = ev.target.value; };
      }
      container.appendChild(btn);
    };
    const addV2Slot = (idx, label) => {
      const char = v2Selections[idx];
      const btn = document.createElement("div");
      btn.className = `slot-btn ${char ? "filled" : ""}`;
      btn.style.position = "relative";
      btn.onclick = () => openCharPicker(`v2_${idx}`, label);
      const avatarHtml = char
        ? `<canvas data-sumi-char="${char.id}" data-sumi-size="40" style="border-radius:50%; flex-shrink:0;"></canvas>`
        : `<div class="slot-avatar" style="color:#555;">?</div>`;
      btn.innerHTML = `${avatarHtml}<div class="slot-info"><div class="slot-title">${label}</div><div class="slot-name">${char ? char.name : "Select Fighter"}</div></div><button type="button" class="slot-random-btn" style="position:absolute; top:8px; right:8px; width:28px; height:28px; border-radius:50%; background:#7c3aed; color:#fff; border:1.5px solid #a78bfa; font-size:13px; cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0;">🎲</button>`;
      const rnd = btn.querySelector(".slot-random-btn");
      rnd.onclick = (ev) => { ev.stopPropagation(); v2Selections[idx] = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)]; renderSelectionSlots(); };
      container.appendChild(btn);
    };
    if (gameFormat === "1v1") {
      addSlot("t1a", isAiVsAi ? "CPU 1" : "PLAYER 1");
      addSlot("t2a", isAiVsAi ? "CPU 2" : (isVsCpu ? "CPU" : "PLAYER 2"));
    } else if (gameFormat === "2v2") {
      addSlot("t1a", isAiVsAi ? "CPU 1A" : "TEAM 1 - A");
      addSlot("t1b", isAiVsAi ? "CPU 1B" : "TEAM 1 - B");
      addSlot("t2a", isVsCpu ? "CPU 2A" : "TEAM 2 - A");
      addSlot("t2b", isVsCpu ? "CPU 2B" : "TEAM 2 - B");
    } else if (gameFormat === "boss_rush") {
      addSlot("t1a", isAiVsAi ? "👹 CPU BOSS (3×HP · 1.5×ATK)" : "👹 BOSS (3×HP · 1.5×ATK)");
      addSlot("t1b", isVsCpu ? "CPU CHALLENGER 1" : "CHALLENGER 1");
      addSlot("t2a", isVsCpu ? "CPU CHALLENGER 2" : "CHALLENGER 2");
      addSlot("t2b", isVsCpu ? "CPU CHALLENGER 3" : "CHALLENGER 3");
    } else if (gameFormat === "arena") {
      addSlot("t1a", isAiVsAi ? "CPU P1" : "PLAYER 1");
      addSlot("t1b", isVsCpu ? "CPU P2" : "PLAYER 2");
      addSlot("t2a", isVsCpu ? "CPU P3" : "PLAYER 3");
      addSlot("t2b", isVsCpu ? "CPU P4" : "PLAYER 4");
    } else {
      for (let i = 0; i < v2PlayerCount; i++) {
        const lbl = isAiVsAi ? `CPU ${i+1}` : (i === 0 ? "PLAYER 1" : (isVsCpu ? `CPU ${i+1}` : `PLAYER ${i+1}`));
        addV2Slot(i, lbl);
      }
    }
    hydrateSumiPortraits(container);
    const startBtn = document.getElementById("startBattleBtn");
    let ready = true;
    if (gameFormat === "1v1") ready = tempTeamSelections.t1a && tempTeamSelections.t2a;
    else if (gameFormat === "arena_v2") ready = v2Selections.slice(0, v2PlayerCount).every(x => x !== null);
    else ready = tempTeamSelections.t1a && tempTeamSelections.t1b && tempTeamSelections.t2a && tempTeamSelections.t2b;
    if (startBtn) { startBtn.style.opacity = ready ? "1" : "0.5"; startBtn.disabled = !ready; }
  }
  function randomizeAllSlots() {
    const pick = () => CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
    if (gameFormat === "arena_v2") {
      for (let i = 0; i < v2PlayerCount; i++) v2Selections[i] = pick();
    } else {
      tempTeamSelections.t1a = pick();
      if (gameFormat === "1v1") tempTeamSelections.t2a = pick();
      else { tempTeamSelections.t1b = pick(); tempTeamSelections.t2a = pick(); tempTeamSelections.t2b = pick(); }
    }
    renderSelectionSlots();
  }
  function openCharPicker(slotKey, label) {
    activeSlotToPick = slotKey;
    const m = document.getElementById("charPickerModal"), t = document.getElementById("pickerTitle"), g = document.getElementById("charPickerGrid");
    if (t) t.innerText = `SELECT: ${label}`;
    if (g) {
      g.innerHTML = "";
      CHARACTERS.forEach(c => {
        const tile = document.createElement("div");
        tile.className = "char-select-tile"; tile.style.borderColor = c.color;
        tile.innerHTML = `<canvas data-sumi-char="${c.id}" data-sumi-size="46"></canvas><div class="item-logo-name" style="color:${c.color}; font-size:11px;">${c.name}</div>`;
        tile.onclick = () => {
          if (activeSlotToPick && activeSlotToPick.startsWith("v2_")) {
            const idx = parseInt(activeSlotToPick.slice(3), 10);
            v2Selections[idx] = c;
          } else {
            tempTeamSelections[activeSlotToPick] = c;
          }
          closeCharPicker(); renderSelectionSlots();
        };
        g.appendChild(tile);
      });
      hydrateSumiPortraits(g);
    }
    if (m) m.classList.remove("hidden");
  }
  function closeCharPicker() { const m = document.getElementById("charPickerModal"); if (m) m.classList.add("hidden"); activeSlotToPick = null; }
  function startBattleFromSlots() {
    if (gameFormat === "arena_v2") {
      if (!v2Selections.slice(0, v2PlayerCount).every(x => x !== null)) return;
      v2Selections.forEach((c, i) => {
        if (i === 0) team1AChar = c;
        if (i === 1) team1BChar = c;
        if (i === 2) team2AChar = c;
        if (i === 3) team2BChar = c;
      });
      const cs = document.getElementById("charSlotsMenu"); if (cs) cs.classList.add("hidden");
      resetGame(true);
      setTimeout(syncCanvasResolution, 60);
      return;
    }
    const t1a = tempTeamSelections.t1a;
    const t2a = tempTeamSelections.t2a;
    if (!t1a || !t2a) return;
    team1AChar = t1a;
    team2AChar = t2a;
    team1BChar = tempTeamSelections.t1b || team1AChar;
    team2BChar = tempTeamSelections.t2b || team2AChar;
    const cs = document.getElementById("charSlotsMenu"); if (cs) cs.classList.add("hidden");
    resetGame(true);
    setTimeout(syncCanvasResolution, 60);
  }

  // ============================================================
  // TURN QUEUE & GAME RESET (Coastal Cove Battlefield)
  // ============================================================
  function rebuildTurnQueue() {
    let baseOrder;
    if (gameFormat === "1v1") baseOrder = [0, 1];
    else if (gameFormat === "2v2" || gameFormat === "boss_rush") baseOrder = [0, 1, 2, 3];
    else if (gameFormat === "arena") baseOrder = arenaTurnOrder;
    else baseOrder = [0, 1, 2, 3, 4, 5].slice(0, v2PlayerCount);
    const prevActor = turnQueue[turnPos];
    const newQueue = [];
    baseOrder.forEach(idx => {
      if (balls[idx] && balls[idx].hp > 0) {
        newQueue.push(balls[idx]);
        wolves.forEach(w => { if (w.owner === balls[idx] && w.hp > 0) newQueue.push(w); });
        fireDragons.forEach(d => { if (d.owner === balls[idx] && d.hp > 0) newQueue.push(d); });
      }
    });
    goblins.forEach(g => { if (g && g.hp > 0) newQueue.push(g); });
    turnQueue = newQueue;
    turnPos = Math.max(0, newQueue.indexOf(prevActor));
  }
  function getCurrentActor() { return turnQueue[turnPos] || null; }

  function resetGame(startMatch = true) {
    populateCoveWorld();
    gamePaused = false;
    activeBonfires = [];
    activeMedickitAnims = [];
    activeFlowerFields = [];
    wolves = [];
    goblins = [];
    fireDragons = [];
    activeSkyDragonStrikes = [];
    killAnimState.active = false;
    ultAnimState.active = false;
    interruptStack = [];
    extraTurnPending = null;
    turnQueue = [];
    turnPos = 0;

    activeCoveMapId = (gameFormat === "1v1") ? "DUEL_1V1" : "PIRATE_COVE";
    syncWorldDimensionsForFormat();
    populateCoveWorld();

    if (gameFormat === "1v1") {
      const m1v1 = getActiveCoveMap();
      // Spawn Team 1 on southern sunlit cove meadow/shore & Team 2 on northern meadow/shore
      balls[0].startX = m1v1.p1Spawn.x; balls[0].startY = m1v1.p1Spawn.y; balls[0].radius = 19;
      balls[1].startX = m1v1.p2Spawn.x; balls[1].startY = m1v1.p2Spawn.y; balls[1].radius = 19;
      balls[0].name = isAiVsAi ? "CPU 1" : "P1"; balls[0].team = "A"; balls[0].slotKey = "t1a"; balls[0].isCpu = isAiVsAi;
      balls[1].name = isAiVsAi ? "CPU 2" : (isVsCpu ? "CPU" : "P2"); balls[1].team = "B"; balls[1].slotKey = "t2a"; balls[1].isCpu = isVsCpu;
      if (!team1AChar) team1AChar = CHARACTERS[0];
      if (!team2AChar) team2AChar = CHARACTERS[1] || CHARACTERS[0];
      balls[0].applyCharacter(team1AChar);
      balls[1].applyCharacter(team2AChar);
      balls[2].hp = 0; balls[3].hp = 0; balls[4].hp = 0; balls[5].hp = 0;
      balls[0].reset(); balls[1].reset();
      activeTurnIndex = 0; turnCount = 1; gameState = startMatch ? "PLAYING" : "MENU";
    } else if (gameFormat === "2v2") {
      balls[0].startX = 390; balls[0].startY = 990; balls[0].radius = 18;
      balls[1].startX = 690; balls[1].startY = 990; balls[1].radius = 18;
      balls[2].startX = 390; balls[2].startY = 510; balls[2].radius = 18;
      balls[3].startX = 690; balls[3].startY = 510; balls[3].radius = 18;
      balls[0].name = "1A"; balls[0].team = "A"; balls[0].slotKey = "t1a"; balls[0].isCpu = isAiVsAi;
      balls[1].name = "1B"; balls[1].team = "A"; balls[1].slotKey = "t1b"; balls[1].isCpu = isAiVsAi;
      balls[2].name = "2A"; balls[2].team = "B"; balls[2].slotKey = "t2a"; balls[2].isCpu = isVsCpu;
      balls[3].name = "2B"; balls[3].team = "B"; balls[3].slotKey = "t2b"; balls[3].isCpu = isVsCpu;
      balls[0].applyCharacter(team1AChar); balls[1].applyCharacter(team1BChar);
      balls[2].applyCharacter(team2AChar); balls[3].applyCharacter(team2BChar);
      balls.forEach(b => b.reset());
      balls[4].hp = 0; balls[5].hp = 0;
      activeTurnIndex = 0; turnCount = 1; gameState = startMatch ? "PLAYING" : "MENU";
    } else if (gameFormat === "boss_rush") {
      balls[0].startX = 540; balls[0].startY = 480; balls[0].radius = 23;
      balls[1].startX = 340; balls[1].startY = 1020; balls[1].radius = 18;
      balls[2].startX = 540; balls[2].startY = 1080; balls[2].radius = 18;
      balls[3].startX = 740; balls[3].startY = 1020; balls[3].radius = 18;
      balls[0].name = isAiVsAi ? "👹 CPU BOSS" : "👹 BOSS"; balls[0].team = "A"; balls[0].slotKey = "t1a"; balls[0].isCpu = isAiVsAi;
      balls[1].name = isVsCpu ? "CPU 1" : "P2"; balls[1].team = "B"; balls[1].slotKey = "t1b"; balls[1].isCpu = isVsCpu;
      balls[2].name = isVsCpu ? "CPU 2" : "P3"; balls[2].team = "B"; balls[2].slotKey = "t2a"; balls[2].isCpu = isVsCpu;
      balls[3].name = isVsCpu ? "CPU 3" : "P4"; balls[3].team = "B"; balls[3].slotKey = "t2b"; balls[3].isCpu = isVsCpu;
      balls[0].applyCharacter(team1AChar); balls[1].applyCharacter(team1BChar);
      balls[2].applyCharacter(team2AChar); balls[3].applyCharacter(team2BChar);
      balls.forEach(b => b.reset());
      balls[0].maxHp = Math.round(balls[0].maxHp * 3);
      balls[0].hp = balls[0].maxHp;
      balls[0].atkMultiplier = +(balls[0].atkMultiplier * 1.5).toFixed(2);
      balls[4].hp = 0; balls[5].hp = 0;
      activeTurnIndex = 0; turnCount = 1; gameState = startMatch ? "PLAYING" : "MENU";
    } else if (gameFormat === "arena") {
      balls[0].startX = 410; balls[0].startY = 990; balls[0].radius = 18;
      balls[1].startX = 720; balls[1].startY = 990; balls[1].radius = 18;
      balls[2].startX = 410; balls[2].startY = 510; balls[2].radius = 18;
      balls[3].startX = 720; balls[3].startY = 510; balls[3].radius = 18;
      balls[0].name = "P1"; balls[0].team = "A"; balls[0].slotKey = "t1a"; balls[0].isCpu = isAiVsAi;
      balls[1].name = "P2"; balls[1].team = "B"; balls[1].slotKey = "t1b"; balls[1].isCpu = isVsCpu;
      balls[2].name = "P3"; balls[2].team = "C"; balls[2].slotKey = "t2a"; balls[2].isCpu = isVsCpu;
      balls[3].name = "P4"; balls[3].team = "D"; balls[3].slotKey = "t2b"; balls[3].isCpu = isVsCpu;
      balls[0].applyCharacter(team1AChar); balls[1].applyCharacter(team1BChar);
      balls[2].applyCharacter(team2AChar); balls[3].applyCharacter(team2BChar);
      balls.forEach(b => b.reset());
      balls[4].hp = 0; balls[5].hp = 0;
      activeTurnIndex = 0; turnCount = 1; arenaTurnOrder = [0, 1, 2, 3]; gameState = startMatch ? "PLAYING" : "MENU";
    } else {
      const spots = [
        { x: 380, y: 1020 },
        { x: 740, y: 1020 },
        { x: 380, y: 480 },
        { x: 740, y: 480 },
        { x: 560, y: 1180 },
        { x: 560, y: 320 }
      ];
      for (let i = 0; i < 6; i++) {
        balls[i].startX = spots[i].x; balls[i].startY = spots[i].y; balls[i].radius = 18;
        balls[i].name = `P${i + 1}`;
        balls[i].team = String.fromCharCode(65 + i);
        balls[i].slotKey = `t${i + 1}a`;
        balls[i].isCpu = isAiVsAi || (i > 0 && isVsCpu);
        if (i < v2PlayerCount) {
          const _c = v2Selections[i] || CHARACTERS[i % CHARACTERS.length];
          balls[i].applyCharacter(_c);
          balls[i].reset();
        } else {
          balls[i].hp = 0;
        }
      }
      activeTurnIndex = 0; turnCount = 1; arenaTurnOrder = [0, 1, 2, 3, 4, 5].slice(0, v2PlayerCount); gameState = startMatch ? "PLAYING" : "MENU";
    }

    turnInProgress = false; hitRegisteredThisTurn = false;
    chainSpinPending = false; isMultiHitReSpin = false; currentMultiHitStreak = 0;
    if (typeof canvasWheel !== "undefined" && canvasWheel) canvasWheel.active = false;
    visualEffects = []; floatingNumbers = []; battleLogs = [];
    cpuState = { active: false, timer: 0 };
    resetMatchStats();

    if (isVsCpu) {
      const sMap = window._slotBotBehaviors || {};
      balls.forEach(b => {
        if (b.isCpu) {
          const chosen = sMap[b.slotKey];
          if (chosen && chosen !== "RANDOM" && BEHAVIORS.some(x => x.id === chosen)) b.behaviorId = chosen;
          else assignRandomBehavior(b);
        }
      });
    }

    syncCanvasResolution();
    camera.reset();
    const _fz = _formatZoom();
    camera.zoom = _fz; camera.targetZoom = _fz;
    const _cm = getActiveCoveMap(); camera.focusOn(_cm.cameraFocus.x, _cm.cameraFocus.y, _fz);
    if (startMatch) spawnRandomGoblinsForMatch();
    rebuildTurnQueue();

    const r1 = document.getElementById("hud1v1Rack"), r2 = document.getElementById("hud2v2Rack"), r3 = document.getElementById("hudArenaRack"), r4 = document.getElementById("hudArenaV2Rack");
    if (r1) r1.classList.add("hidden"); if (r2) r2.classList.add("hidden"); if (r3) r3.classList.add("hidden"); if (r4) r4.classList.add("hidden");
    refreshRadar();

    if (gameFormat === "1v1") {
      if (r1) r1.classList.remove("hidden");
      updateUI();
      if (isDebugMode || !startMatch) {
        if (startMatch) { setStatus(`Turn 1: ${balls[0].name}!`); logEvent(`1v1 Cove Duel: ${balls[0].name} vs ${balls[1].name}`); }
      } else {
        logEvent(`1v1 Cove Duel`);
        startCoinTossFlow();
      }
    } else if (gameFormat === "2v2" || gameFormat === "boss_rush") {
      if (r2) r2.classList.remove("hidden");
      if (isDebugMode || !startMatch) { gameState = startMatch ? "PLAYING" : "MENU"; activeTurnIndex = 0; updateUI(); if (startMatch) setStatus(`${balls[0].name}'s turn!`); }
      else startCoinTossFlow();
    } else if (gameFormat === "arena") {
      if (r3) r3.classList.remove("hidden");
      if (isDebugMode || !startMatch) { gameState = startMatch ? "PLAYING" : "MENU"; activeTurnIndex = 0; updateUI(); if (startMatch) setStatus(`${balls[0].name}'s turn!`); }
      else startDiceRollFlow();
    } else {
      if (r4) r4.classList.remove("hidden");
      if (isDebugMode || !startMatch) { gameState = startMatch ? "PLAYING" : "MENU"; activeTurnIndex = 0; updateUI(); if (startMatch) setStatus(`${balls[0].name}'s turn!`); }
      else startDiceRollFlow();
    }
    refreshRadar();
  }

  // ============================================================
  // UI UPDATE
  // ============================================================
  const _hudHpMemory = {};
  function updateUIBallHUD(b, nameId, ultHpId, hpBarId, notchesId, chargeWId, chargeBId, emojiId) {
    const nameEl = document.getElementById(nameId), ultHpEl = document.getElementById(ultHpId), hpEl = document.getElementById(hpBarId);
    const notchEl = document.getElementById(notchesId), chargeW = document.getElementById(chargeWId), chargeB = document.getElementById(chargeBId), emojiEl = document.getElementById(emojiId);
    const trailEl = document.getElementById(hpBarId + "Trail");
    const sparkEl = document.getElementById(hpBarId + "Spark");
    const wrapEl = document.getElementById(hpBarId + "Wrapper");
    if (!nameEl || !ultHpEl || !hpEl || !notchEl || !chargeW || !chargeB || !emojiEl) return;
    nameEl.innerText = b.name;
    const isMieyun = b.character && b.character.id === "mieyun";
    const dmdStr = isMieyun ? `💮${b.ultCharge}/${b.maxUltCharge}` : `♦️${b.diamonds}/${b.maxDiamonds}`;
    ultHpEl.innerText = `${dmdStr} | HP: ${Math.max(0, b.hp)}/${b.maxHp}`;
    const curHp = Math.max(0, b.hp);
    const p = Math.max(0, Math.min(100, (curHp / Math.max(1, b.maxHp)) * 100));

    const prevMem = _hudHpMemory[hpBarId];
    const isSameMatch = prevMem && prevMem.slotKey === b.slotKey && prevMem.maxHp === b.maxHp;
    const tookDamage = isSameMatch && curHp < prevMem.hp;
    const gotHealed = isSameMatch && curHp > prevMem.hp;
    _hudHpMemory[hpBarId] = { slotKey: b.slotKey, hp: curHp, maxHp: b.maxHp, pct: p };

    if (!dmgSystemConfig.smoothHp) {
      hpEl.style.transition = "none";
      if (trailEl) { trailEl.style.transition = "none"; trailEl.style.width = `${p}%`; }
      hpEl.style.width = `${p}%`;
    } else {
      hpEl.style.transition = "width 0.28s ease-out, background-color 0.25s";
      hpEl.style.width = `${p}%`;
      if (trailEl) {
        if (tookDamage) {
          trailEl.style.transition = "none";
          trailEl.style.width = `${Math.max(p, prevMem.pct)}%`;
          trailEl.style.opacity = "0.92";
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              trailEl.style.transition = "width 0.65s cubic-bezier(0.22, 1, 0.36, 1) 0.22s, opacity 0.45s ease 0.55s";
              trailEl.style.width = `${p}%`;
              trailEl.style.opacity = "0";
            });
          });
        } else {
          trailEl.style.width = `${p}%`;
          trailEl.style.opacity = "0";
        }
      }
      if (tookDamage && wrapEl) {
        wrapEl.classList.remove("hp-hit-flash");
        void wrapEl.offsetWidth;
        wrapEl.classList.add("hp-hit-flash");
      }
      if (gotHealed && sparkEl && dmgSystemConfig.critFx) {
        sparkEl.style.left = `${p}%`;
        sparkEl.classList.add("active");
        clearTimeout(sparkEl._sparkTimer);
        sparkEl._sparkTimer = setTimeout(() => { sparkEl.classList.remove("active"); }, 700);
      }
    }

    hpEl.style.backgroundColor = p > 50 ? "#22c55e" : (p > 25 ? "#eab308" : "#ef4444");
    const spEl = document.getElementById(hpBarId.replace("HpBar", "ShieldBar"));
    if (spEl) {
      const spTotal = Math.max(0, (b.shieldPoints || 0) + (b.chargeShield || 0));
      const spMax = Math.max(1, b.maxHp || 10);
      if (spTotal > 0 && b.hp > 0) {
        spEl.style.opacity = "1";
        spEl.style.width = `${Math.min(100, (spTotal / spMax) * 100)}%`;
        spEl.style.background = (b.chargeShield || 0) > 0
          ? "linear-gradient(180deg, rgba(186, 230, 253, 0.56) 0%, rgba(2, 132, 199, 0.44) 100%)"
          : "linear-gradient(180deg, rgba(125, 211, 252, 0.46) 0%, rgba(14, 165, 233, 0.34) 100%)";
      } else {
        spEl.style.opacity = "0";
        spEl.style.width = "0%";
      }
    }
    notchEl.innerHTML = "";
    for (let i = 0; i < Math.ceil(b.maxHp / 2); i++) { const d = document.createElement("div"); d.className = "hp-notch"; notchEl.appendChild(d); }
    const _hudGreenChg = !b.chargingMove ? getActiveGreenCharge(b) : null;
    if (b.chargingMove) {
      chargeW.classList.remove("hidden");
      chargeB.style.backgroundColor = b.chargingMove.type === "MEDICKIT" ? "#22c55e" : (b.chargingMove.type === "COIN_CHARGE" ? "#eab308" : "#a855f7");
      chargeB.style.width = `${Math.min(1, b.chargingMove.current / Math.max(1, b.chargingMove.threshold)) * 100}%`;
    } else if (_hudGreenChg) {
      chargeW.classList.remove("hidden");
      chargeB.style.backgroundColor = "#22c55e";
      chargeB.style.width = `${Math.min(1, _hudGreenChg.current / Math.max(1, _hudGreenChg.threshold)) * 100}%`;
    } else {
      chargeW.classList.add("hidden"); chargeB.style.width = "0%";
    }
    let h = "";
    if (b.shield) h += "🛡️";
    if (b.chargeShield > 0) h += "🔶";
    if (b.defUpTurns > 0) h += "🔰";
    if (b.defBroken) h += "💔";
    if (b.defDownTurns > 0) h += "🔻";
    if (b.poisonStacks.length > 0) h += `🔵×${b.poisonStacks.length} `;
    if (b.blossomFieldTurns > 0) h += "🌸";
    if (b.wolf) h += "🐺";
    if (b.moonStacks > 0) h += "🌗";
    if (b.bullStacks > 0) h += "♉";
    if (b.edictTurns > 0) h += "👑";
    if (b.tauntedBy) h += "🎯";
    emojiEl.innerHTML = h;
  }

  function updateUI() {
    if (gameFormat === "arena_v2") {
      for (let i = 0; i < 6; i++) {
        const nm = document.getElementById(`v2c${i}Name`), hp = document.getElementById(`v2c${i}Hp`), bar = document.getElementById(`v2c${i}HpBar`), emo = document.getElementById(`v2c${i}Emo`);
        const card = document.getElementById(`v2c${i}Card`) || document.querySelector(`[data-v2card="${i}"]`);
        const b = balls[i];
        if (!nm || !hp || !bar || !emo) continue;
        if (!b || i >= v2PlayerCount) { if (card) card.style.display = "none"; continue; }
        if (card) { card.style.display = ""; card.style.opacity = b.hp > 0 ? "1" : "0.35"; }
        const isActiveCard = (balls[activeTurnIndex] === b && b.hp > 0);
        if (card) {
          card.style.borderColor = isActiveCard ? "#ffd700" : "rgba(255, 255, 255, 0.08)";
          card.style.background = isActiveCard ? "rgba(255, 215, 0, 0.08)" : "rgba(255, 255, 255, 0.04)";
        }
        const isMieyunV2 = b.character && b.character.id === "mieyun";
        const resV2 = isMieyunV2 ? `💮${b.ultCharge || 0}` : `♦️${b.diamonds || 0}`;
        nm.innerText = b.name;
        hp.innerText = `${resV2} ${Math.max(0, b.hp)}/${b.maxHp}`;
        const p = Math.max(0, (b.hp / b.maxHp) * 100);
        const v2Trail = document.getElementById(`v2c${i}HpBarTrail`);
        const v2Spark = document.getElementById(`v2c${i}HpBarSpark`);
        const v2Key = `v2c${i}HpBar`;
        const prevV2 = _hudHpMemory[v2Key];
        const curV2Hp = Math.max(0, b.hp);
        if (prevV2 && prevV2.slotKey === b.slotKey && curV2Hp < prevV2.hp && v2Trail && dmgSystemConfig.smoothHp) {
          v2Trail.style.transition = "none";
          v2Trail.style.width = `${Math.max(p, prevV2.pct)}%`;
          v2Trail.style.opacity = "0.9";
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              v2Trail.style.transition = "width 0.65s ease-out 0.2s, opacity 0.4s ease 0.5s";
              v2Trail.style.width = `${p}%`;
              v2Trail.style.opacity = "0";
            });
          });
        } else if (prevV2 && prevV2.slotKey === b.slotKey && curV2Hp > prevV2.hp && v2Spark && dmgSystemConfig.critFx) {
          v2Spark.style.left = `${p}%`;
          v2Spark.classList.add("active");
          setTimeout(() => v2Spark.classList.remove("active"), 650);
        }
        _hudHpMemory[v2Key] = { slotKey: b.slotKey, hp: curV2Hp, pct: p };
        bar.style.width = `${p}%`;
        const v2Sp = document.getElementById(`v2c${i}ShieldBar`);
        if (v2Sp) {
          const v2SpTotal = Math.max(0, (b.shieldPoints || 0) + (b.chargeShield || 0));
          if (v2SpTotal > 0 && b.hp > 0) {
            v2Sp.style.opacity = "1";
            v2Sp.style.width = `${Math.min(100, (v2SpTotal / Math.max(1, b.maxHp || 10)) * 100)}%`;
          } else {
            v2Sp.style.opacity = "0";
            v2Sp.style.width = "0%";
          }
        }
        bar.style.backgroundColor = p > 50 ? "#22c55e" : (p > 25 ? "#eab308" : "#ef4444");
        emo.innerHTML = "";
      }
    }
    if (gameFormat === "1v1") {
      updateUIBallHUD(balls[0], "p1NameLabel", "p1UltHpVal", "p1HpBar", "p1HpNotches", "p1ChargeWrapper", "p1ChargeBar", "p1StatusEmojis");
      updateUIBallHUD(balls[1], "p2NameLabel", "p2UltHpVal", "p2HpBar", "p2HpNotches", "p2ChargeWrapper", "p2ChargeBar", "p2StatusEmojis");
    } else if (gameFormat === "2v2" || gameFormat === "boss_rush") {
      updateUIBallHUD(balls[0], "t1aNameLabel", "t1aUltHpVal", "t1aHpBar", "t1aHpNotches", "t1aChargeWrapper", "t1aChargeBar", "t1aStatusEmojis");
      updateUIBallHUD(balls[1], "t1bNameLabel", "t1bUltHpVal", "t1bHpBar", "t1bHpNotches", "t1bChargeWrapper", "t1bChargeBar", "t1bStatusEmojis");
      updateUIBallHUD(balls[2], "t2aNameLabel", "t2aUltHpVal", "t2aHpBar", "t2aHpNotches", "t2aChargeWrapper", "t2aChargeBar", "t2aStatusEmojis");
      updateUIBallHUD(balls[3], "t2bNameLabel", "t2bUltHpVal", "t2bHpBar", "t2bHpNotches", "t2bChargeWrapper", "t2bChargeBar", "t2bStatusEmojis");
    } else if (gameFormat === "arena") {
      updateUIBallHUD(balls[0], "a1NameLabel", "a1UltHpVal", "a1HpBar", "a1HpNotches", "a1ChargeWrapper", "a1ChargeBar", "a1StatusEmojis");
      updateUIBallHUD(balls[1], "a2NameLabel", "a2UltHpVal", "a2HpBar", "a2HpNotches", "a2ChargeWrapper", "a2ChargeBar", "a2StatusEmojis");
      updateUIBallHUD(balls[2], "a3NameLabel", "a3UltHpVal", "a3HpBar", "a3HpNotches", "a3ChargeWrapper", "a3ChargeBar", "a3StatusEmojis");
      updateUIBallHUD(balls[3], "a4NameLabel", "a4UltHpVal", "a4HpBar", "a4HpNotches", "a4ChargeWrapper", "a4ChargeBar", "a4StatusEmojis");
    }

    const cur = getCurrentActor();
    const s = balls[activeTurnIndex];
    const tn = document.getElementById("turnNotice");
    if (tn && s) {
      if (cur instanceof Wolf) { tn.innerText = `R${turnCount}: 🐺 WOLF`; tn.style.color = "#a78bfa"; }
      else if (s) { tn.innerText = `R${turnCount}: ${s.slotKey.toUpperCase()} (${s.name})`; tn.style.color = teamColor(s.team); }
    }
    const ub2 = document.getElementById("rightActionBtn");
    if (ub2 && s && s.hp > 0) {
      const isMieyun = s.character && s.character.id === "mieyun";
      const _uCost = (s.character && s.character.id === "lucius") ? 2 : (s.character && s.character.id === "ignius" ? 1 : (s.maxDiamonds || 0));
      const ready = isMieyun ? s.ultCharge >= s.maxUltCharge : (_uCost > 0 && s.diamonds >= _uCost);
      ub2.classList.toggle("ready", ready);
    }
  }

  // ============================================================
  // COIN TOSS & DICE ROLL STARTUP FLOWS
  // ============================================================
  function startCoinTossFlow() {
    gameState = "TOSS";
    const m = document.getElementById("coinFlipModal"), cg = document.getElementById("coinGraphic"), tt = document.getElementById("tossResultText");
    if (m) m.classList.remove("hidden");
    if (tt) tt.innerText = "Flipping...";
    AudioEngine.playCoinToss();
    let fc = 0;
    const fi = setInterval(() => { fc++; if (cg) cg.style.transform = `rotateY(${fc * 90}deg)`; if (fc > 14) { clearInterval(fi); finalizeCoinToss(); } }, 65);
  }
  function finalizeCoinToss() {
    const aw = Math.random() < 0.5;
    const cg = document.getElementById("coinGraphic"), tt = document.getElementById("tossResultText");
    if (cg) cg.style.transform = "rotateY(0deg)";
    if (aw) { activeTurnIndex = 0; if (tt) tt.innerText = "🪙 TEAM 1 FIRST!"; logEvent("🪙 Team 1 won toss"); }
    else { activeTurnIndex = (gameFormat === "1v1" || gameFormat === "boss_rush") ? 1 : 2; if (tt) tt.innerText = "🪙 TEAM 2 FIRST!"; logEvent("🪙 Team 2 won toss"); }
    setTimeout(() => {
      const m = document.getElementById("coinFlipModal"); if (m) m.classList.add("hidden");
      gameState = "PLAYING";
      syncCanvasResolution();
      refreshRadar();
      updateUI();
      const st = balls[activeTurnIndex];
      if (st) camera.focusOn(st.x, st.y, _formatZoom());
      setStatus(`${st ? st.name : "Player"}'s turn!`);
      rebuildTurnQueue();
      turnPos = Math.max(0, turnQueue.indexOf(st));
      rollCritFor(st);
    }, 950);
  }

  function startDiceRollFlow() {
    gameState = "DICE";
    const m = document.getElementById("diceRollModal"), grid = document.getElementById("diceRollGrid"), result = document.getElementById("diceRollResult");
    if (m) m.classList.remove("hidden");
    if (result) result.innerText = "Rolling...";
    const faces = ["⚀","⚁","⚂","⚃","⚄","⚅"];
    const playerCnt = gameFormat === "arena_v2" ? v2PlayerCount : 4;
    const ab = balls.slice(0, playerCnt);
    const rolls = ab.map((b, i) => ({ idx: i, ball: b, value: 1, final: false }));
    if (grid) {
      grid.innerHTML = "";
      rolls.forEach((r, i) => {
        const cell = document.createElement("div");
        cell.style.cssText = "background:#0f172a;border:2px solid #ffd700;border-radius:8px;padding:10px;text-align:center;";
        cell.innerHTML = `<div style="font-size:9px;color:#38bdf8;font-weight:bold;">${r.ball.slotKey.toUpperCase()}</div><div id="diceFace${i}" style="font-size:32px;color:#fff;margin:4px 0;">⚀</div><div style="font-size:8px;color:#94a3b8;">${r.ball.name}</div>`;
        grid.appendChild(cell);
      });
    }
    AudioEngine.playCoinToss();
    let ticks = 0;
    const interval = setInterval(() => {
      ticks++;
      rolls.forEach((r, i) => { if (!r.final) { r.value = Math.floor(Math.random() * 6) + 1; const f = document.getElementById(`diceFace${i}`); if (f) f.innerText = faces[r.value - 1]; } });
      if (ticks % 3 === 0) {
        const u = rolls.find(r => !r.final);
        if (u) { u.final = true; u.value = Math.floor(Math.random() * 6) + 1; const f = document.getElementById(`diceFace${u.idx}`); if (f) { f.innerText = faces[u.value - 1]; f.style.color = "#ffd700"; } }
      }
      if (rolls.every(r => r.final)) { clearInterval(interval); setTimeout(() => finishDiceRoll(rolls), 750); }
    }, 110);
  }
  function finishDiceRoll(rolls) {
    const sorted = [...rolls].sort((a, b) => b.value - a.value);
    arenaTurnOrder = sorted.map(r => r.idx);
    activeTurnIndex = arenaTurnOrder[0];
    const result = document.getElementById("diceRollResult");
    if (result) result.innerText = "Order: " + arenaTurnOrder.map(i => balls[i].name).join(" → ");
    setTimeout(() => {
      const m = document.getElementById("diceRollModal"); if (m) m.classList.add("hidden");
      gameState = "PLAYING";
      syncCanvasResolution();
      refreshRadar();
      updateUI();
      const st = balls[activeTurnIndex];
      if (st) camera.focusOn(st.x, st.y, _formatZoom());
      setStatus(`${st ? st.name : "Player"}'s turn!`);
      rebuildTurnQueue();
      turnPos = Math.max(0, turnQueue.indexOf(st));
      rollCritFor(st);
    }, 1050);
  }

  // ============================================================
  // TURN ADVANCEMENT & COMBAT DAMAGE RESOLUTION
  // ============================================================
  function getAmyHealingAuras() {
    const auraRadius = 18 * 3 * 3; // 3*3 ball radius area
    const auras = [];
    balls.forEach(amy => {
      if (!amy || amy.hp <= 0 || !amy.character || amy.character.id !== "amy") return;
      const allies = balls.filter(t => t && t.hp > 0 && t.team === amy.team);
      const lowAlly = allies.find(t => (t.hp / Math.max(1, t.maxHp)) < 0.33 && Math.hypot(t.x - amy.x, t.y - amy.y) <= auraRadius + t.radius * 3);
      if (lowAlly) {
        auras.push({ owner: amy, team: amy.team, x: amy.x, y: amy.y, radius: auraRadius });
      }
    });
    return auras;
  }

  function triggerTurnStartDOT(b) {
    if (b.hp <= 0) return false;
    const amyAuras = getAmyHealingAuras();
    amyAuras.forEach(au => {
      if (b.team === au.team && Math.hypot(b.x - au.x, b.y - au.y) <= au.radius && (b.hp / Math.max(1, b.maxHp)) <= 0.33) {
        const res = healBall(b, 1, { applyMult: true });
        if (res.healed > 0) spawnHitFX(b.x, b.y, "HEAL", `+${res.healed} 💚`, "#22c55e");
      }
    });
    activeBonfires.forEach(bf => {
      if (bf.turnsRemaining > 0 && Math.hypot(b.x - bf.x, b.y - bf.y) < bf.radius && b.team === bf.team) {
        const res = healBall(b, 1, { applyMult: true });
        if (res.healed > 0) spawnHitFX(b.x, b.y, "HEAL", `+${res.healed} 🔥`, "#f59e0b");
      }
    });
    if (b.poisonStacks.length > 0) {
      let total = 0;
      let lastDotSource = null;
      b.poisonStacks.forEach(st => {
        total += st.dmg; st.turnsRemaining--;
        if (st.sourceSlotKey) lastDotSource = st.sourceSlotKey;
        if (st.sourceSlotKey && matchStats[st.sourceSlotKey]) { matchStats[st.sourceSlotKey].dotDmg += st.dmg; matchStats[st.sourceSlotKey].totalDmg += st.dmg; }
      });
      if (lastDotSource) b._pendingDotKiller = lastDotSource;
      b.poisonStacks = b.poisonStacks.filter(s => s.turnsRemaining > 0);
      b.hitEffect = 10; triggerHapticAndShake(3); AudioEngine.playPoison();
      spawnHitFX(b.x, b.y, "DOT", `-${total} 🔵`, "#3b82f6", true);
      logEvent(`🔵 ${b.name} -${total} poison`);
      damageBall(b, total);
      b._pendingDotKiller = null;
      checkTeamFloralBlessingTalent(b);
      updateUI();
      if (b.hp <= 0) { checkGameOver(); return false; }
    }
    return true;
  }

  function advanceTurn() {
    const _now = Date.now();
    if (_now - lastAdvanceTime < 280) return;
    lastAdvanceTime = _now;
    if (gameState === "TOSS" || gameState === "DICE" || gameState === "GAMEOVER" || gameState === "MENU") return;
    chainSpinPending = false; isMultiHitReSpin = false; currentMultiHitStreak = 0; turnInProgress = false;
    cpuState.active = false;
    const prevActor = getCurrentActor();
    if (prevActor && prevActor instanceof Ball) {
      prevActor.passThroughSlotKey = null;
      prevActor.pendingAimEnd = null;
      prevActor.hasUsedGadget = false;
      prevActor.abilityState.allyHealsThisAction = 0;
      if (prevActor.tauntedBy) prevActor.tauntedBy = null;
      if (prevActor.chargingMove && prevActor.character && prevActor.character.id === "galbert") triggerAbility(prevActor, "on_charge_turn_end", {});
      if (prevActor.blossomFieldTurns > 0) prevActor.blossomFieldTurns--;
      if (prevActor.defUpTurns > 0) prevActor.defUpTurns--;
      if (prevActor.defDownTurns > 0) prevActor.defDownTurns--;
      if (prevActor.edictTurns > 0) {
        prevActor.edictTurns--;
        if (prevActor.edictTurns === 0) prevActor.healBonusMultiplier = Math.max(1.0, prevActor.healBonusMultiplier - 0.5);
      }
      activeFlowerFields = activeFlowerFields.filter(ff => {
        if (ff.ownerSlotKey === prevActor.slotKey) ff.turnsRemaining--;
        return ff.turnsRemaining > 0;
      });
    }
    activeBonfires = activeBonfires.filter(bf => { bf.turnsRemaining--; return bf.turnsRemaining > 0; });
    wolves = wolves.filter(w => w.hp > 0);
    fireDragons = fireDragons.filter(d => d.hp > 0);
    rebuildTurnQueue();
    const prevIdx = prevActor ? turnQueue.indexOf(prevActor) : -1;
    turnPos = prevIdx >= 0 ? prevIdx : -1;

    if (interruptStack.length > 0) {
      const interrupter = interruptStack.shift();
      turnPos = Math.max(0, turnQueue.indexOf(interrupter));
      balls.forEach(b => b.critThisTurn = false);
      if (interrupter instanceof Ball) {
        const _idx = balls.indexOf(interrupter);
        if (_idx >= 0) activeTurnIndex = _idx;
        rollCritFor(interrupter);
        if (!camera.isOverview) camera.focusOn(interrupter.x, interrupter.y, _formatZoom());
      }
      updateUI();
      setStatus(`${interrupter.name}'s interrupting turn!`);
      return;
    }

    if (extraTurnPending && extraTurnPending.hp > 0) {
      const extra = extraTurnPending;
      extraTurnPending = null;
      turnPos = Math.max(0, turnQueue.indexOf(extra));
      balls.forEach(b => b.critThisTurn = false);
      if (extra instanceof Ball) {
        const idx = balls.indexOf(extra);
        if (idx >= 0) activeTurnIndex = idx;
        if (extra.character && extra.character.id === "lucius") {
          extra.extraTurnMoonsTimer = 3.2;
          spawnLuciusMoonScreenAnim(extra);
        }
        rollCritFor(extra);
        if (!camera.isOverview) camera.focusOn(extra.x, extra.y, _formatZoom());
      }
      updateUI();
      setStatus(`${extra.name}'s EXTRA turn!`);
      return;
    }

    if (turnQueue.length === 0) { if (checkGameOver()) return; rebuildTurnQueue(); if (turnQueue.length === 0) return; }
    let attempts = 0;
    do {
      turnPos++;
      if (turnPos >= turnQueue.length) { turnPos = 0; turnCount++; regenFlowerFieldsForCycle(); }
      attempts++;
      if (attempts > turnQueue.length + 1) { checkGameOver(); return; }
    } while (turnQueue[turnPos] && turnQueue[turnPos].hp <= 0);

    const ns = turnQueue[turnPos];
    if (!ns) { checkGameOver(); return; }
    balls.forEach(b => b.critThisTurn = false);
    if (ns instanceof Ball) rollCritFor(ns);
    if (ns && ns.id && String(ns.id).startsWith("sky_dragon_")) {
      updateUI();
      setStatus(`🐉 Sky Dragon's turn!`);
      setTimeout(() => { if (gameState === "PLAYING") performSkyDragonTurn(ns); }, 450);
      return;
    }
    if (ns instanceof Wolf) {
      updateUI();
      setStatus(`🐺 Wolf's turn!`);
      setTimeout(() => { if (gameState === "PLAYING") performWolfTurn(ns); }, 450);
      return;
    }
    if (ns instanceof Goblin) {
      updateUI();
      setStatus(`👺 Goblin's turn!`);
      setTimeout(() => { if (gameState === "PLAYING") performGoblinTurn(ns); }, 450);
      return;
    }
    const idx = balls.indexOf(ns);
    if (idx >= 0) activeTurnIndex = idx;
    if (triggerTurnStartDOT(ns)) {
      updateUI();
      const sname = (isVsCpu && ns.isCpu) ? `CPU (${ns.name})` : ns.name;
      setStatus(`${sname}'s turn!`);
      refreshDebugMoveButtons();
      if (!camera.isOverview) camera.focusOn(ns.x, ns.y, _formatZoom());
    } else {
      if (gameState === "PLAYING") setTimeout(() => { if (gameState === "PLAYING") advanceTurn(); }, 400);
    }
  }

  function notifyHealTriggered(b, amount) {
    if (amount > 0 && b.character && b.character.id === "mieyun") {
      b.ultCharge = (b.ultCharge || 0) + 1;
    }
  }

  function applyDefenseModifiers(raw, def, atk) {
    if (raw <= 0) return 0;
    if (def.shield) { def.shield = false; AudioEngine.playShieldBlock(); spawnHitFX(def.x, def.y, "SHIELD", "BLOCKED!", "#06b6d4", true); return 0; }
    let m = 1.0;
    if (def.defBroken) { m += 1.0; def.defBroken = false; }
    if (def.defDownTurns > 0) m += 0.5;
    if (def.defUpTurns > 0) m -= 0.5;
    let flat = 0;
    if (atk && atk.poisonStacks && atk.poisonStacks.length > 0 && def && def.character && def.character.id === "roxina" && def.hp > 0) flat -= 1;
    if (atk && atk.character && atk.character.id === "brock" && atk.hp > 0 && atk.hp < atk.maxHp * 0.33) flat += 1;
    return Math.max(1, Math.round(raw * Math.max(0, m)) + flat);
  }

  function triggerHittingAnimation(attacker, target, style = "SLASH") {
    if (!attacker || !(attacker instanceof Ball)) return;
    const ang = (target && target !== attacker) ? Math.atan2(target.y - attacker.y, target.x - attacker.x) : (attacker.facing || 0);
    if (target && target !== attacker) attacker.facing = ang;
    const durMap = {
      SLASH: 0.42,
      MULTI_SLASH: 0.48,
      BLAST_UNLEASH: 0.56,
      PETAL_BURST: 0.50,
      LUNAR_BEAM: 0.48,
      VENOM_CAST: 0.46,
      HEAL_PULSE: 0.52,
      WHIFF: 0.36
    };
    const dur = durMap[style] || 0.42;
    attacker.hittingAnim = {
      timer: dur,
      dur,
      angle: ang,
      style,
      tx: target ? target.x : attacker.x,
      ty: target ? target.y : attacker.y
    };
  }

  function triggerHitAnimation(defender, attacker, style = "IMPACT") {
    if (!defender || !(defender instanceof Ball)) return;
    const ang = (attacker && attacker !== defender) ? Math.atan2(defender.y - attacker.y, defender.x - attacker.x) : (defender.facing || 0);
    const dur = style === "HEAVY_BLAST" ? 0.50 : (style === "POISON_SEEP" ? 0.42 : 0.38);
    defender.hitAnim = { timer: dur, dur, angle: ang, style };
  }

  function triggerChargeAnimation(caster, isCoin = false) {
    if (!caster || !(caster instanceof Ball)) return;
    caster.chargeAnim = {
      timer: 0.72,
      dur: 0.72,
      color: isCoin ? "#eab308" : "#a855f7",
      isCoin
    };
  }

  function _finishDamageResolution(b, amt, bypassShieldPoints) {
    if (!b || amt <= 0) return 0;
    if (!b.abilityState) b.abilityState = {};
    if (!b.poisonStacks) b.poisonStacks = [];
    if (b.chargeShield > 0) {
      const absorbed = Math.min(b.chargeShield, amt);
      b.chargeShield -= absorbed;
      amt -= absorbed;
      AudioEngine.playShieldBlock();
      if (dmgSystemConfig.critFx) visualEffects.push(new VisualEffect(b.x, b.y, "SHIELD"));
      if (amt <= 0) { updateUI(); return 0; }
    }
    if (!bypassShieldPoints && (b.shieldPoints || 0) > 0) {
      const spAbs = Math.min(b.shieldPoints, amt);
      b.shieldPoints -= spAbs;
      amt -= spAbs;
      if (dmgSystemConfig.critFx) visualEffects.push(new VisualEffect(b.x, b.y, "SHIELD"));
      if (amt <= 0) { updateUI(); return 0; }
    }
    if (b.character && b.character.id === "ignius" && b.abilityState && b.abilityState.ridingDragon && b.abilityState.ridingDragon.hp > 0) {
      const rd = b.abilityState.ridingDragon;
      const absorbed = Math.min(rd.hp, amt);
      rd.hp = Math.max(0, rd.hp - absorbed);
      spawnHitFX(b.x, b.y, "SHIELD", `-${absorbed} 🐉`, "#f97316", true);
      logEvent(`🐉 ${b.name}'s Fire Dragon absorbed ${absorbed} DMG (${rd.hp}/${rd.maxHp} HP left)`);
      if (rd.hp <= 0) {
        spawnDragonDeathAnimation(b.x, b.y, b.facing || 0, rd.design);
        flashAbility("🐉 Dragon Fallen!");
        autoMountSkyDragonIfNeeded(b);
      }
      updateUI();
      return 0;
    }
    const before = b.hp;
    b.hp = Math.max(0, b.hp - amt);
    const dealt = before - b.hp;
    if (dealt > 0) {
      const _atkObj = b.lastAttacker ? balls.find(x => x.slotKey === b.lastAttacker) : balls[activeTurnIndex];
      triggerHitAnimation(b, _atkObj);
      triggerAbility(b, "on_take_dmg", { amount: dealt });
      triggerAbility(b, "on_lose_hp", { amount: dealt });
      checkHpThresholds(b);
    }
    if (b.hp > 0 && b.chargingMove && b.chargingMove.interruptible && b.chargeShield <= 0) {
      b.chargingMove = null;
      spawnHitFX(b.x, b.y, null, `CHARGE BROKEN!`, "#e63946", true, true);
    }
    if (dealt > 0 && b.hp > 0 && b instanceof Ball) triggerFlowerFieldHeal(b);
    if (b.hp <= 0) {
      if (b.isGoblin) {
        logEvent("👺 A Goblin was defeated!");
        if (Math.random() < 1 / 6) {
          spawnGoblinAt(b.x + (Math.random() > 0.5 ? 50 : -50), b.y + (Math.random() > 0.5 ? 50 : -50), true);
        }
        rebuildTurnQueue();
        updateUI();
        return dealt;
      }
      if (checkRevive(b)) return dealt;
      balls.forEach(t => { if (t.tauntedBy === b.slotKey) t.tauntedBy = null; });
      if (b instanceof Ball && gameState === "PLAYING") {
        let killerSlot = b._pendingDotKiller || b.lastAttacker || (balls[activeTurnIndex] ? balls[activeTurnIndex].slotKey : null);
        if (killerSlot && killerSlot.startsWith("wolf_")) {
          const wObj = wolves.find(w => w.slotKey === killerSlot);
          if (wObj && wObj.owner) killerSlot = wObj.owner.slotKey;
        }
        if (killerSlot && killerSlot !== b.slotKey && matchStats[killerSlot]) {
          matchStats[killerSlot].kills = (matchStats[killerSlot].kills || 0) + 1;
        }
        startKillAnimation(b);
      }
    }
    return dealt;
  }

  function damageBall(b, amt) {
    if (!b || amt <= 0) return 0;
    return _finishDamageResolution(b, amt, false);
  }

  function damageBallTrue(b, amt) {
    if (!b || amt <= 0) return 0;
    return _finishDamageResolution(b, amt, true);
  }

  function applyBlossomFieldBonus(atk, def, st) {
    if (!atk || !def || def.hp <= 0) return;
    const auraRadius = 7 * 48;
    const auraOwner = atk.blossomFieldTurns > 0 ? atk : (balls.find(b => b.hp > 0 && b.team === atk.team && b.blossomFieldTurns > 0 && Math.hypot(atk.x - b.x, atk.y - b.y) <= auraRadius) || null);
    if (auraOwner) {
      const bonus = Math.max(1, Math.round(auraOwner.hp * 0.20));
      damageBall(def, bonus); st.totalDmg += bonus;
      spawnHitFX(def.x, def.y - 14, "BLOSSOM", `+${bonus} 🌸`, "#ec4899", true);
    }
  }

  function checkTeamFloralBlessingTalent(dmgBall) {
    if (!dmgBall || dmgBall.hp <= 0) return;
    const ab = (gameFormat === "1v1") ? balls.slice(0, 2) : balls.filter(x => x.hp > 0);
    const mie = ab.find(b => b.team === dmgBall.team && b.hp > 0 && b.character && b.character.id === "mieyun");
    if (mie && mie.floralBlessings > 0 && dmgBall.hp < dmgBall.maxHp * 0.50) {
      mie.floralBlessings--;
      const baseHeal = Math.max(1, Math.round(mie.maxHp * 0.33));
      const res = healBall(dmgBall, baseHeal, { applyMult: true });
      triggerHapticAndShake(5); AudioEngine.playHeal();
      spawnHitFX(dmgBall.x, dmgBall.y, "BLOSSOM", `+${res.total} 🌸`, "#ec4899", true);
      notifyHealTriggered(mie, res.healed);
      updateUI();
    }
  }

  function markHit(def, atkSlotKey) { if (def && def.hp > 0 && atkSlotKey) { def.lastAttacker = atkSlotKey; def.lastHitTurn = turnCount; } }

  // ============================================================
  // WHEEL RESOLVER
  // ============================================================
  function applyPickaxeIfReady(atk, dmg) {
    if (!atk || !atk.abilityState || dmg <= 0) return dmg;
    if (atk.abilityState.hasPickaxe && !atk.abilityState.pickaxeUsed) {
      atk.abilityState.pickaxeUsed = true;
      spawnPickaxeBreakFX(atk);
      flashAbility("⛏️ Pickaxe 2×!");
      return dmg * 2;
    }
    return dmg;
  }

  function resolveWheelAction(atk, def, sl) {
    if (atk && sl) {
      if (sl.type === "FLAT" || sl.type === "RECOIL_FLAT") {
        triggerHittingAnimation(atk, def, "SLASH");
      } else if (sl.type === "MULTI_HIT") {
        triggerHittingAnimation(atk, def, "MULTI_SLASH");
      } else if (sl.type === "BLAST_STRIKE" || sl.type === "MAX_HP_PERCENT_DMG") {
        triggerHittingAnimation(atk, def, "PETAL_BURST");
      } else if (sl.type === "PRAETOR_REACH") {
        triggerHittingAnimation(atk, def, "LUNAR_BEAM");
      } else if (sl.type === "DOT") {
        triggerHittingAnimation(atk, def, "VENOM_CAST");
        if (def && def !== atk) triggerHitAnimation(def, atk, "POISON_SEEP");
      } else if (sl.type === "HEAL" || sl.type === "EXPAND_HEAL" || sl.type === "HEAL_RESPIN" || sl.type === "DURATION_HEAL") {
        triggerHittingAnimation(atk, atk, "HEAL_PULSE");
      } else if (sl.type === "PURPLE_CHARGE" || sl.type === "COIN_CHARGE") {
        // Charging up only — do NOT trigger hit/hitting animation until unleashed!
        triggerChargeAnimation(atk, sl.type === "COIN_CHARGE");
      } else if (sl.type === "MISS") {
        triggerHittingAnimation(atk, def, "WHIFF");
      }
    }
    if (atk && atk.character && atk.character.id === "ignius" && sl && sl.type !== "FIRE_SPARK" && sl.type !== "CHARGE_ROLL") {
      atk.sparkBonusDmg = (atk.sparkBonusDmg || 0) + 1;
    }
    if (atk && atk.abilityState && atk.abilityState.ridingDragon) {
      atk.abilityState.ridingDragon.fuaUsedThisAction = false;
    }
    let log = "";
    const st = getBallStats(atk);
    const isCrit = atk.critThisTurn === true;
    if (atk.chargingMove && atk.chargingMove.type === "MEDICKIT" && sl.type === "CHARGE_ROLL") {
      // Medickit cannot crit
      atk.chargingMove.current += sl.rollValue;
      log = `🩹 Medickit rolled +${sl.rollValue}`;
      logEvent(log);
      if (atk.chargingMove.current >= atk.chargingMove.threshold) {
        const healAmt = 4;
        luciusHealSelf(atk, healAmt, "self");
        triggerAbility(atk, "on_heal_self", { amount: healAmt });
        AudioEngine.playHeal();
        log = `🩹 Medickit! +${healAmt} HP`;
        logEvent(log); atk.chargingMove = null; atk.hasBandageMark = false; turnInProgress = false; chainSpinPending = false;
        updateUI();
      } else {
        log = `🩹 Medickit failed.`;
        logEvent(log); turnInProgress = true;
      }
      return log;
    }
    if (isMultiHitReSpin && sl.type !== "MULTI_HIT") {
      if (atk.abilityState.hasFocusPoint && Math.random() < 2 / 6) {
        flashAbility("🎯 Focus Point!");
        chainSpinPending = true;
        setTimeout(() => { if (gameState === "PLAYING") canvasWheel.spin(atk, def); }, 500);
        return `🎯 ${atk.name} combo continues!`;
      }
      isMultiHitReSpin = false; currentMultiHitStreak = 0;
      log = `💨 ${atk.name}'s combo broke!`;
      spawnHitFX(def.x, def.y, null, `MISS`, "#999", false, true);
      logEvent(log); chainSpinPending = false;
      if (isDebugMode) advanceTurn();
      return log;
    }
    switch (sl.type) {
      case "PRAETOR_REACH": {
        const moonGain = (sl.value || 1) * (isCrit ? 2 : 1);
        atk.moonStacks = Math.min(5, (atk.moonStacks || 0) + moonGain);
        spawnHitFX(atk.x, atk.y, "BUFF", `+${moonGain} 🌗`, "#a78bfa", true);
        const flatDmg = (sl.dmg || 2) * (isCrit ? 2 : 1);
        if (def && def.hp > 0) {
          let applied = applyDefenseModifiers(flatDmg, def, atk);
          applied = applyPickaxeIfReady(atk, applied);
          if (applied > 0) {
            if (isCrit) triggerHapticAndShake(7);
            damageBall(def, applied);
            st.totalDmg += applied;
            markHit(def, atk.slotKey);
            triggerAbility(atk, "on_deal_dmg", { amount: applied, target: def });
            AudioEngine.playHit();
            spawnMinorMoveFX(def.x, def.y, "SLASH", isCrit ? "#ff8c1a" : "#f8fafc");
            spawnHitFX(def.x, def.y, isCrit ? "CRIT" : "HIT", `-${applied}${isCrit ? " ✨" : ""}`, isCrit ? "#ff8c1a" : "#fff", true);
            logEvent(`💥 ${atk.name} → ${def.name} -${applied}${isCrit ? " ✨" : ""}`);
          }
          // Overflow tally remains un-multiplied by Crit
          const ovfDmg = atk.overflowTally || 0;
          if (ovfDmg > 0 && def.hp > 0) {
            damageBallTrue(def, ovfDmg);
            st.totalDmg += ovfDmg;
            markHit(def, atk.slotKey);
            spawnHitFX(def.x, def.y - 20, "HEAL", `-${ovfDmg} 💚`, "#22c55e", true);
            atk.overflowTally = 0;
          }
          applyBlossomFieldBonus(atk, def, st);
          checkTeamFloralBlessingTalent(def);
          if (def.hp <= 0) checkGameOver();
        }
        isMultiHitReSpin = false; chainSpinPending = false;
        if (isDebugMode) advanceTurn();
        break;
      }
      case "DURATION_HEAL": {
        const reqStacks = Math.max(1, sl.duration || 2);
        const key = `dur_${reqStacks}_${sl.value}`;
        atk.durationProgress = atk.durationProgress || {};
        atk.durationProgress[key] = (atk.durationProgress[key] || 0) + 1;
        const prog = atk.durationProgress[key];
        if (prog >= reqStacks) {
          atk.durationProgress[key] = 0;
          const healAmt = Math.round(sl.value * (atk.healBonusMultiplier || 1.0));
          luciusHealSelf(atk, healAmt, "move");
          AudioEngine.playHeal();
          spawnHitFX(atk.x, atk.y, "HEAL", `+${healAmt} 💚`, "#22c55e", true);
          log = `🟢 ${atk.name} Green Charge unleashed! +${healAmt} HP`;
          logEvent(log);
          notifyHealTriggered(atk, healAmt);
          triggerAbility(atk, "on_heal_self", { amount: healAmt });
        } else {
          atk.chargeAnim = { timer: 0.55, dur: 0.55, color: "#22c55e", isCoin: false };
          spawnHitFX(atk.x, atk.y, "HEAL", `🟢 ${prog}/${reqStacks}`, "#22c55e", true);
          log = `🟢 ${atk.name} Green Charge (${prog}/${reqStacks})`;
          logEvent(log);
        }
        isMultiHitReSpin = false; chainSpinPending = false;
        if (isDebugMode) advanceTurn();
        break;
      }
      case "BLAST_STRIKE": {
        const dramaBonus = sl.hasDrama ? consumeOpheliaDrama(atk) : 0;
        let raw = sl.value + atk.flatAtkBonus + dramaBonus + getOpheliaTalentBonusDmg(atk);
        if (isCrit) raw *= 2;
        raw = Math.round(raw * atk.atkMultiplier);
        let total = applyDefenseModifiers(raw, def, atk);
        if (atk.abilityState.hasPickaxe && !atk.abilityState.pickaxeUsed) { atk.abilityState.pickaxeUsed = true; spawnPickaxeBreakFX(atk); total *= 2; flashAbility("⛏️ Pickaxe 2×!"); }
        if (total > 0) triggerHapticAndShake(6);
        damageBall(def, total);
        st.totalDmg += total; markHit(def, atk.slotKey);
        triggerAbility(atk, "on_deal_dmg", { amount: total, target: def });
        AudioEngine.playHit();
        spawnMinorMoveFX(def.x, def.y, "SLASH", "#fb7185");
        log = `🌺 ${atk.name} → ${def.name} -${total}${isCrit ? " ✨" : ""}`;
        spawnHitFX(def.x, def.y, isCrit ? "CRIT" : "HIT", `-${total}${isCrit ? " ✨" : ""}`, isCrit ? "#ffd700" : "#fff", true);
        atk.flatAtkBonus = 0; applyBlossomFieldBonus(atk, def, st);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = false;
        checkTeamFloralBlessingTalent(def);
        if (sl.blastDmg > 0) triggerOpheliaBlastSplash(atk, def, sl.blastDmg, isCrit);
        if (def.hp <= 0) checkGameOver();
        if (isDebugMode) advanceTurn();
        break;
      }
      case "HEAL_RESPIN": {
        const baseVal = isCrit ? sl.value * 2 : sl.value;
        const res = healBall(atk, baseVal, { applyMult: true, isSelf: true, source: "move" });
        AudioEngine.playHeal();
        log = `🌺 ${atk.name} +${res.total} HP & Re-spin!`;
        spawnHitFX(atk.x, atk.y, "HEAL", `+${res.total} 🎶`, "#22c55e", true);
        logEvent(log); notifyHealTriggered(atk, res.healed);
        isMultiHitReSpin = false; chainSpinPending = true;
        setTimeout(() => {
          if (gameState === "PLAYING" && atk.hp > 0 && def && def.hp > 0 && !checkGameOver()) canvasWheel.spin(atk, def);
          else { chainSpinPending = false; if (!checkGameOver() && isDebugMode) advanceTurn(); }
        }, 800);
        break;
      }
      case "FIRE_FLAT": {
        const hpMult = getIgniusHpMult(atk);
        let raw = Math.round((sl.value + atk.flatAtkBonus + getOpheliaTalentBonusDmg(atk)) * hpMult);
        if (isCrit) raw *= 2;
        raw = Math.round(raw * atk.atkMultiplier);
        let total = applyDefenseModifiers(raw, def, atk);
        if (atk.abilityState.hasPickaxe && !atk.abilityState.pickaxeUsed) { atk.abilityState.pickaxeUsed = true; spawnPickaxeBreakFX(atk); total *= 2; flashAbility("⛏️ Pickaxe 2×!"); }
        damageBall(def, total); st.totalDmg += total; markHit(def, atk.slotKey);
        triggerAbility(atk, "on_deal_dmg", { amount: total, target: def });
        triggerDragonFuAIfRiding(atk, def);
        triggerHapticAndShake(total >= 5 ? 9 : 6); AudioEngine.playHit();
        log = `🔥 ${atk.name} → ${def.name} -${total}${isCrit ? " ✨" : ""}`;
        spawnHitFX(def.x, def.y, isCrit ? "CRIT" : "HIT", `-${total}${isCrit ? " ✨" : ""}`, isCrit ? "#ffd700" : "#f97316", total >= 5 || isCrit);
        atk.flatAtkBonus = 0; applyBlossomFieldBonus(atk, def, st);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = false;
        checkTeamFloralBlessingTalent(def);
        if (def.hp <= 0) checkGameOver();
        if (isDebugMode) advanceTurn();
        break;
      }
      case "FIRE_SPARK": {
        const sparkBonus = atk.sparkBonusDmg || 0;
        const hpMult = getIgniusHpMult(atk);
        let raw = Math.round((sl.value + sparkBonus + atk.flatAtkBonus + getOpheliaTalentBonusDmg(atk)) * hpMult);
        if (isCrit) raw *= 2;
        raw = Math.round(raw * atk.atkMultiplier);
        let total = applyDefenseModifiers(raw, def, atk);
        if (atk.abilityState.hasPickaxe && !atk.abilityState.pickaxeUsed) { atk.abilityState.pickaxeUsed = true; spawnPickaxeBreakFX(atk); total *= 2; flashAbility("⛏️ Pickaxe 2×!"); }
        damageBall(def, total); st.totalDmg += total; markHit(def, atk.slotKey);
        triggerAbility(atk, "on_deal_dmg", { amount: total, target: def });
        triggerDragonFuAIfRiding(atk, def);
        AudioEngine.playHit();
        log = `🎇 ${atk.name} → ${def.name} -${total} (spark reset)`;
        spawnHitFX(def.x, def.y, "SPARKS", `-${total} 🎇`, "#f97316", true);
        atk.sparkBonusDmg = 0;
        atk.flatAtkBonus = 0; applyBlossomFieldBonus(atk, def, st);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = false;
        checkTeamFloralBlessingTalent(def);
        if (def.hp <= 0) checkGameOver();
        if (isDebugMode) advanceTurn();
        break;
      }
      case "FLAT": {
        let raw = sl.value + atk.flatAtkBonus + getOpheliaTalentBonusDmg(atk);
        if (isCrit) raw *= 2;
        raw = Math.round(raw * atk.atkMultiplier);
        let total = applyDefenseModifiers(raw, def, atk);
        if (atk.abilityState.hasPickaxe && !atk.abilityState.pickaxeUsed) { atk.abilityState.pickaxeUsed = true; spawnPickaxeBreakFX(atk); total *= 2; flashAbility("⛏️ Pickaxe 2×!"); }
        damageBall(def, total); st.totalDmg += total; markHit(def, atk.slotKey);
        triggerAbility(atk, "on_deal_dmg", { amount: total, target: def });
        triggerHapticAndShake(total >= 5 ? 9 : 6); AudioEngine.playHit();
        log = `💥 ${atk.name} → ${def.name} -${total}${isCrit ? " ✨" : ""}`;
        spawnHitFX(def.x, def.y, isCrit ? "CRIT" : "HIT", `-${total}${isCrit ? " ✨" : ""}`, isCrit ? "#ffd700" : "#fff", total >= 5 || isCrit);
        atk.flatAtkBonus = 0; applyBlossomFieldBonus(atk, def, st);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = false;
        checkTeamFloralBlessingTalent(def);
        if (def.hp <= 0) checkGameOver();
        if (isDebugMode) advanceTurn();
        break;
      }
      case "MAX_HP_PERCENT_DMG": {
        let pctNum = isCrit ? sl.percent * 2 : sl.percent;
        let raw = Math.round((atk.maxHp * pctNum + atk.flatAtkBonus) * atk.atkMultiplier);
        if (def.shield) { def.shield = false; AudioEngine.playShieldBlock(); spawnHitFX(def.x, def.y, "SHIELD", "BLOCKED!", "#06b6d4", true); atk.flatAtkBonus = 0; if (isDebugMode) advanceTurn(); break; }
        raw = applyPickaxeIfReady(atk, raw);
        damageBallTrue(def, raw); st.totalDmg += raw; markHit(def, atk.slotKey);
        triggerAbility(atk, "on_deal_dmg", { amount: raw, target: def });
        AudioEngine.playHit();
        log = `🌸 ${atk.name} → ${def.name} -${raw}`;
        spawnHitFX(def.x, def.y, isCrit ? "CRIT" : "HIT", `-${raw}`, isCrit ? "#ffd700" : "#ec4899", true);
        atk.flatAtkBonus = 0; applyBlossomFieldBonus(atk, def, st);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = false;
        checkTeamFloralBlessingTalent(def);
        if (def.hp <= 0) checkGameOver();
        if (isDebugMode) advanceTurn();
        break;
      }
      case "EXPAND_HEAL": {
        const allies = balls.filter(b => b && b.hp > 0 && b.team === atk.team);
        const canPickAlly = Boolean(atk.character && atk.character.id === "mieyun" && allies.length > 1);
        const applySpringRenewal = (targetBall) => {
          const cap = targetBall.character ? targetBall.character.baseHp * 2.0 : targetBall.maxHp * 2.0;
          let gained = 0;
          if (targetBall.maxHp < cap) { targetBall.maxHp = Math.min(cap, targetBall.maxHp + sl.maxAdd); gained = sl.maxAdd; }
          const healVal = isCrit ? sl.healVal * 2 : sl.healVal;
          const bh = Math.round(healVal * (targetBall.healBonusMultiplier || 1.0));
          const beforeHp = targetBall.hp;
          targetBall.hp = Math.min(targetBall.maxHp, targetBall.hp + bh);
          const healed = targetBall.hp - beforeHp;
          st.heal += healed;
          const overflow = Math.max(0, bh - healed);
          AudioEngine.playHeal();
          if (overflow > 0 && targetBall.character && targetBall.character.id === "lucius") triggerAbility(targetBall, "on_heal_overflow", { overflow });
          if (targetBall === atk && atk.character && atk.character.id === "lucius") triggerAbility(atk, "on_heal_self_move", {});
          if (targetBall === atk) triggerAbility(atk, "on_heal_self", { amount: healed });
          triggerBatteryReflection(targetBall, Math.max(healed, bh));
          spawnMinorMoveFX(targetBall.x, targetBall.y, "HEAL", "#22c55e");
          spawnHitFX(targetBall.x, targetBall.y, "HEAL", `+${bh}`, "#22c55e", true);
          logEvent(`🌿 ${atk.name} → ${targetBall.name} +${gained}M +${bh}HP`);
          notifyHealTriggered(atk, Math.max(1, healed));
          updateUI();
        };
        if (canPickAlly && !atk.isCpu) {
          gamePaused = true;
          const list = document.getElementById("gadgetList");
          const modal = document.getElementById("gadgetMenuModal");
          if (list && modal) {
            list.innerHTML = `<div style="font-size:10px; color:#ffd700; font-weight:bold; text-align:center; margin-bottom:6px;">Select target for Spring Renewal</div>`;
            allies.forEach(al => {
              const b = document.createElement("button");
              b.className = "menu-btn";
              b.style.cssText = "width:100%; margin-bottom:5px; background:#059669;";
              b.innerText = `${al.name} (${al.hp}/${al.maxHp} HP)${al === atk ? " · Self" : " · Teammate"}`;
              b.onclick = () => {
                modal.classList.add("hidden");
                gamePaused = false;
                applySpringRenewal(al);
              };
              list.appendChild(b);
            });
            modal.classList.remove("hidden");
          } else {
            applySpringRenewal(atk);
          }
        } else {
          const cpuAlly = (canPickAlly && atk.isCpu)
            ? allies.reduce((lowest, b) => (b.hp / b.maxHp) < (lowest.hp / lowest.maxHp) ? b : lowest, allies[0])
            : atk;
          applySpringRenewal(cpuAlly);
        }
        log = `🌿 ${atk.name} Spring Renewal`;
        isMultiHitReSpin = false; chainSpinPending = false;
        if (isDebugMode) advanceTurn();
        break;
      }
      case "RECOIL_FLAT": {
        let rawBase = isCrit ? (sl.value + atk.flatAtkBonus) * 2 : (sl.value + atk.flatAtkBonus);
        const raw = Math.round(rawBase * atk.atkMultiplier);
        let total = applyDefenseModifiers(raw, def, atk);
        if (atk.abilityState.hasPickaxe && !atk.abilityState.pickaxeUsed) { atk.abilityState.pickaxeUsed = true; spawnPickaxeBreakFX(atk); total *= 2; flashAbility("⛏️ Pickaxe 2×!"); }
        damageBall(def, total); st.totalDmg += total; markHit(def, atk.slotKey);
        triggerAbility(atk, "on_deal_dmg", { amount: total, target: def });
        damageBall(atk, sl.recoil);
        AudioEngine.playHit();
        log = `💥 ${atk.name} -${total} → ${def.name} (recoil ${sl.recoil})`;
        spawnHitFX(def.x, def.y, isCrit ? "CRIT" : "HIT", `-${total}`, isCrit ? "#ffd700" : "#fff", true);
        spawnHitFX(atk.x, atk.y, null, `-${sl.recoil} SELF`, "#ef4444", false, true);
        atk.flatAtkBonus = 0; applyBlossomFieldBonus(atk, def, st);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = false;
        checkTeamFloralBlessingTalent(def);
        if (atk.hp <= 0 || def.hp <= 0) {
          if (!checkGameOver()) setTimeout(() => { if (gameState === "PLAYING" && !chainSpinPending) advanceTurn(); }, 700);
          return log;
        }
        if (isDebugMode) advanceTurn();
        break;
      }
      case "MULTI_HIT": {
        let rawBase = isCrit ? (sl.value + atk.flatAtkBonus) * 2 : (sl.value + atk.flatAtkBonus);
        const raw = Math.round(rawBase * atk.atkMultiplier);
        let total = applyDefenseModifiers(raw, def, atk);
        if (atk.abilityState.hasPickaxe && !atk.abilityState.pickaxeUsed) { atk.abilityState.pickaxeUsed = true; spawnPickaxeBreakFX(atk); total *= 2; flashAbility("⛏️ Pickaxe 2×!"); }
        damageBall(def, total); st.totalDmg += total; markHit(def, atk.slotKey);
        triggerAbility(atk, "on_deal_dmg", { amount: total, target: def });
        currentMultiHitStreak++;
        if (currentMultiHitStreak > st.maxCombo) st.maxCombo = currentMultiHitStreak;
        if (currentMultiHitStreak >= 2) triggerAbility(atk, "on_multi_hit_streak", { streak: currentMultiHitStreak });
        AudioEngine.playHit();
        log = `🔁 ${atk.name} -${total} → ${def.name} (×${currentMultiHitStreak})`;
        spawnMinorMoveFX(def.x, def.y, "MULTI", "#f97316");
        if (atk && atk.character && atk.character.id === "hilda") {
          spawnDamageNumberFX(def.x, def.y, total, isCrit, null);
        } else {
          spawnHitFX(def.x, def.y, isCrit ? "CRIT" : "MULTI", `-${total} 🔁`, isCrit ? "#ffd700" : "#f97316", true);
        }
        atk.flatAtkBonus = 0; applyBlossomFieldBonus(atk, def, st);
        logEvent(log); isMultiHitReSpin = true; chainSpinPending = true;
        checkTeamFloralBlessingTalent(def);
        setTimeout(() => {
          if (def.hp > 0 && !checkGameOver()) canvasWheel.spin(atk, def);
          else { chainSpinPending = false; isMultiHitReSpin = false; currentMultiHitStreak = 0; if (!checkGameOver()) setTimeout(() => { if (gameState === "PLAYING" && !chainSpinPending) advanceTurn(); }, 500); }
        }, 800);
        break;
      }
      case "HEAL": {
        const healVal = isCrit ? sl.value * 2 : sl.value;
        const bh = Math.round(healVal * (atk.healBonusMultiplier || 1.0));
        const allies = balls.filter(b => b && b.hp > 0 && b.team === atk.team);
        const canPickAlly = Boolean(atk.character && (atk.character.id === "amy" || atk.character.id === "mieyun") && allies.length > 1);
        const applyHealToTarget = (healTarget) => {
          const beforeHp = healTarget.hp;
          healTarget.hp = Math.min(healTarget.maxHp, healTarget.hp + bh);
          const healed = healTarget.hp - beforeHp;
          st.heal += healed;
          const overflow = Math.max(0, bh - healed);
          AudioEngine.playHeal();
          if (overflow > 0 && healTarget.character && healTarget.character.id === "lucius") triggerAbility(healTarget, "on_heal_overflow", { overflow });
          if (healTarget === atk && atk.character && atk.character.id === "lucius") triggerAbility(atk, "on_heal_self_move", {});
          if (healTarget === atk) triggerAbility(atk, "on_heal_self", { amount: healed });
          if (atk.character && atk.character.id === "amy") gainDiamonds(atk, 1);
          triggerBatteryReflection(healTarget, Math.max(healed, bh));
          spawnHitFX(healTarget.x, healTarget.y, "HEAL", `+${bh}`, "#22c55e", true);
          logEvent(`💚 ${atk.name} healed ${healTarget.name} +${bh}HP`);
          notifyHealTriggered(atk, healed);
          updateUI();
        };
        if (canPickAlly && !atk.isCpu) {
          gamePaused = true;
          const list = document.getElementById("gadgetList");
          const modal = document.getElementById("gadgetMenuModal");
          if (list && modal) {
            list.innerHTML = `<div style="font-size:10px; color:#ffd700; font-weight:bold; text-align:center; margin-bottom:6px;">Select target for ${sl.moveName || "Heal"} (+${bh} HP)</div>`;
            allies.forEach(al => {
              const b = document.createElement("button");
              b.className = "menu-btn";
              b.style.cssText = "width:100%; margin-bottom:5px; background:#059669;";
              b.innerText = `${al.name} (${al.hp}/${al.maxHp} HP)${al === atk ? " · Self" : " · Teammate"}`;
              b.onclick = () => {
                modal.classList.add("hidden");
                gamePaused = false;
                applyHealToTarget(al);
              };
              list.appendChild(b);
            });
            modal.classList.remove("hidden");
          } else {
            applyHealToTarget(atk);
          }
        } else {
          const cpuAlly = (canPickAlly && atk.isCpu)
            ? allies.reduce((lowest, b) => (b.hp / b.maxHp) < (lowest.hp / lowest.maxHp) ? b : lowest, allies[0])
            : atk;
          applyHealToTarget(cpuAlly);
        }
        log = `💚 ${atk.name} +${bh}HP`;
        isMultiHitReSpin = false; chainSpinPending = false;
        if (isDebugMode) advanceTurn();
        break;
      }
      case "DOT": {
        const turns = sl.turns + (atk.extraDotTurns || 0);
        const dotDmg = isCrit ? sl.dmg * 2 : sl.dmg;
        def.poisonStacks.push({ dmg: dotDmg, turnsRemaining: turns, sourceSlotKey: atk.slotKey });
        AudioEngine.playPoison();
        log = `🔵 ${atk.name} poisoned ${def.name} (${dotDmg}/${turns}t)`;
        spawnMinorMoveFX(def.x, def.y, "DOT", "#3b82f6");
        spawnHitFX(def.x, def.y, "DOT", `+${dotDmg} 🔵`, "#3b82f6");
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = false;
        if (isDebugMode) advanceTurn();
        break;
      }
      case "PURPLE_CHARGE": {
        const th = Math.max(1, sl.threshold - (atk.chargeThresholdReduction || 0));
        atk.chargingMove = { type: "PURPLE_CHARGE", dmg: sl.dmg, blastDmg: sl.blastDmg || 0, hasDrama: !!sl.hasDrama, threshold: th, current: 0, interruptible: false, bonusDmg: 0 };
        log = `🟣 ${atk.name} Purple Charge (${sl.dmg}/${th})`;
        spawnHitFX(atk.x, atk.y, "PURPLE_CHARGE", `🟣`, "#a855f7", true);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = true;
        setTimeout(() => { if (gameState === "PLAYING") canvasWheel.spin(atk, def); }, 800);
        break;
      }
      case "COIN_CHARGE": {
        const th = Math.max(1, sl.threshold - (atk.chargeThresholdReduction || 0));
        atk.chargingMove = { type: "COIN_CHARGE", dmg: sl.dmg, threshold: th, current: 0, interruptible: true, bonusDmg: 0 };
        log = `🪙 ${atk.name} Coin Charge (${sl.dmg}/${th})`;
        spawnHitFX(atk.x, atk.y, "COIN_CHARGE", `🪙`, "#eab308", true);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = true;
        setTimeout(() => { if (gameState === "PLAYING") canvasWheel.spin(atk, def); }, 800);
        break;
      }
      case "CHARGE_ROLL": {
        chainSpinPending = false; isMultiHitReSpin = false;
        if (atk.chargingMove) {
          atk.chargingMove.current += sl.rollValue;
          log = `🎲 ${atk.name} +${sl.rollValue} (${atk.chargingMove.current}/${atk.chargingMove.threshold})`;
          spawnHitFX(atk.x, atk.y, "BUFF", `+${sl.rollValue}`, "#ffd700");
          logEvent(log);
          if (atk.chargingMove.current < atk.chargingMove.threshold) {
            triggerChargeAnimation(atk, atk.chargingMove.type === "COIN_CHARGE");
          }
          if (atk.chargingMove.current >= atk.chargingMove.threshold) {
            const cm = atk.chargingMove;
            triggerHittingAnimation(atk, def, "BLAST_UNLEASH");
            const dramaBonus = cm.hasDrama ? consumeOpheliaDrama(atk) : 0;
            const bonus = (cm.bonusDmg || 0) + dramaBonus + getOpheliaTalentBonusDmg(atk);
            let baseDmg = isCrit ? (cm.dmg + bonus) * 2 : (cm.dmg + bonus);
            let blast = applyDefenseModifiers(baseDmg, def, atk);
            blast = applyPickaxeIfReady(atk, blast);
            if (blast > 0) triggerHapticAndShake(8);
            damageBall(def, blast);
            if (blast > 0 && def) triggerHitAnimation(def, atk, "HEAVY_BLAST");
            markHit(def, atk.slotKey);
            triggerAbility(atk, "on_deal_dmg", { amount: blast, target: def });
            st.totalDmg += blast; st.charges++;
            AudioEngine.playHit();
            const icon = cm.type === "PURPLE_CHARGE" ? "🟣" : "🪙";
            log = `${icon} BLAST -${blast}`;
            spawnHitFX(def.x, def.y, isCrit ? "CRIT" : "SPARKS", `-${blast}`, isCrit ? "#ffd700" : "#ff0055", true);
            applyBlossomFieldBonus(atk, def, st);
            logEvent(log);
            atk.chargingMove = null;
            checkTeamFloralBlessingTalent(def);
            if (cm.blastDmg > 0) triggerOpheliaBlastSplash(atk, def, cm.blastDmg, isCrit);
            if (def.hp <= 0) checkGameOver();
          }
        }
        if (isDebugMode) advanceTurn();
        break;
      }
      case "GOBLIN_REINFORCE": {
        if (atk && atk.isGoblin) {
          atk.reinforceCharges = (atk.reinforceCharges || 0) + 1;
          spawnHitFX(atk.x, atk.y, "BUFF", `+1🔸 (${atk.reinforceCharges}/3)`, "#eab308", true);
          log = `👺 Goblin +1🔸 (${atk.reinforceCharges}/3)`;
          logEvent(log);
          if (atk.reinforceCharges >= 3) {
            atk.reinforceCharges = 0;
            spawnGoblinAt(atk.x + (Math.random() > 0.5 ? 48 : -48), atk.y + (Math.random() > 0.5 ? 48 : -48), true);
          }
        }
        isMultiHitReSpin = false; chainSpinPending = false;
        if (isDebugMode) advanceTurn();
        break;
      }
      case "MISS":
      default: {
        log = `💨 ${atk.name} MISS`;
        spawnMinorMoveFX(atk.x, atk.y, "MISS", "#94a3b8");
        spawnHitFX(def.x, def.y, null, `MISS`, "#999", false, true);
        logEvent(log); isMultiHitReSpin = false; chainSpinPending = false;
        triggerAbility(atk, "on_miss", {});
        if (atk && atk.character && atk.character.id === "ignius") gainDiamonds(atk, 1);
        if (isDebugMode) advanceTurn();
        break;
      }
    }
    if (def.hp <= 0 && gameState === "PLAYING") checkGameOver();
    return log;
  }


  // ============================================================
  // CPU AI (Obstacle-Aware Pathfinding, Behavior Policies & Emergency Clause)
  // ============================================================
  function isGenericUlt(ball) { return !ball.character || !ball.character.id.includes("mieyun"); }

  function isPointBlockedForPath(nx, ny, radius) {
    if (nx < 54 + radius || nx > WORLD.width - 78 - radius || ny < 64 + radius || ny > WORLD.height - 64 - radius) {
      return true;
    }
    const pad = radius * 0.72;
    const inDoor = nx > coveHut.doorX - 22 && nx < coveHut.doorX + 22;
    if (!inDoor && nx > coveHut.x - pad && nx < coveHut.x + coveHut.w + pad && ny > coveHut.y - pad && ny < coveHut.y + coveHut.h + pad) {
      return true;
    }
    for (let i = 0; i < coveBoulders.length; i++) {
      const b = coveBoulders[i];
      const rad = b.rx * 0.86 + radius * 0.7;
      if (Math.hypot(nx - b.x, ny - b.y) < rad) {
        return true;
      }
    }
    return false;
  }

  function isLineOfSightClear(x1, y1, x2, y2, radius) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist < 1) return true;
    const steps = Math.ceil(dist / 10);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      if (isPointBlockedForPath(px, py, radius)) return false;
    }
    return true;
  }

  // Smart multi-waypoint detour pathfinder around the Hut and Coastal Boulders
  function findSmartAiWaypoints(st, targetX, targetY) {
    const r = st.radius || 18;
    const directDist = Math.hypot(targetX - st.x, targetY - st.y);
    const desiredDist = Math.min(WAYPOINT_CONFIG.maxDistance, Math.max(WAYPOINT_CONFIG.minDistance + 8, directDist + 24));
    const directAngle = Math.atan2(targetY - st.y, targetX - st.x);

    // 1. Direct line if unobstructed
    if (isLineOfSightClear(st.x, st.y, targetX, targetY, r)) {
      const directPts = computeWaypointPath(st.x, st.y, Math.cos(directAngle), Math.sin(directAngle), desiredDist, r);
      if (directPts.length > 0 && Math.hypot(directPts[0].x - st.x, directPts[0].y - st.y) >= 18) {
        return directPts;
      }
    }

    // 2. Two-leg waypoint routing via tactical Cove navigation nodes around Hut & Boulders
    const navNodes = [
      { x: coveHut.x - 42, y: coveHut.y - 42 },
      { x: coveHut.x + coveHut.w + 46, y: coveHut.y - 42 },
      { x: coveHut.x - 42, y: coveHut.y + coveHut.h + 46 },
      { x: coveHut.x + coveHut.w + 46, y: coveHut.y + coveHut.h + 46 },
      { x: coveHut.doorX, y: coveHut.doorY + 42 },
      { x: 430, y: 565 },
      { x: 430, y: 705 },
      { x: 545, y: 855 },
      { x: 545, y: 995 },
      { x: 640, y: 750 },
      { x: 790, y: 445 },
      { x: 790, y: 575 },
      { x: 825, y: 965 },
      { x: 825, y: 1095 }
    ];

    let bestRoute = null;
    let bestScore = Infinity;
    for (let i = 0; i < navNodes.length; i++) {
      const n = navNodes[i];
      if (isPointBlockedForPath(n.x, n.y, r)) continue;
      const d1 = Math.hypot(n.x - st.x, n.y - st.y);
      if (d1 < 22 || d1 > WAYPOINT_CONFIG.maxDistance) continue;
      if (!isLineOfSightClear(st.x, st.y, n.x, n.y, r)) continue;

      const d2 = Math.hypot(targetX - n.x, targetY - n.y);
      const clearSecond = isLineOfSightClear(n.x, n.y, targetX, targetY, r);
      const score = d1 + d2 + (clearSecond ? 0 : 260);
      if (score < bestScore) {
        bestScore = score;
        if (clearSecond && d1 + d2 <= WAYPOINT_CONFIG.maxDistance + 40) {
          const rem = Math.max(12, Math.min(WAYPOINT_CONFIG.maxDistance - d1, d2 + 18));
          const a2 = Math.atan2(targetY - n.y, targetX - n.x);
          const leg2 = computeWaypointPath(n.x, n.y, Math.cos(a2), Math.sin(a2), rem, r);
          bestRoute = leg2.length > 0 ? [{ x: n.x, y: n.y }, leg2[0]] : [{ x: n.x, y: n.y }];
        } else {
          bestRoute = [{ x: n.x, y: n.y }];
        }
      }
    }
    if (bestRoute) return bestRoute;

    // 3. Fan-angle steering sweep (every 15 degrees) to pick longest clear escape vector
    let bestAnglePts = null;
    let bestProgress = -Infinity;
    for (let deg = 0; deg < 360; deg += 15) {
      const ang = (deg * Math.PI) / 180;
      const pts = computeWaypointPath(st.x, st.y, Math.cos(ang), Math.sin(ang), 220, r);
      if (pts.length > 0) {
        const endPt = pts[pts.length - 1];
        const stepLen = Math.hypot(endPt.x - st.x, endPt.y - st.y);
        if (stepLen < 24) continue;
        const distBefore = Math.hypot(targetX - st.x, targetY - st.y);
        const distAfter = Math.hypot(targetX - endPt.x, targetY - endPt.y);
        const progress = (distBefore - distAfter) + stepLen * 0.25;
        if (progress > bestProgress) {
          bestProgress = progress;
          bestAnglePts = pts;
        }
      }
    }
    return bestAnglePts || [];
  }

  function aiPickTarget(atk, behavior) {
    if (atk.tauntedBy) {
      const taunter = balls.find(b => b.slotKey === atk.tauntedBy && b.hp > 0);
      if (taunter) return taunter;
      atk.tauntedBy = null;
    }
    const ab = balls.filter(b => b.team !== atk.team && b.hp > 0);
    if (ab.length === 0) return null;
    const nearest = (arr) => arr.reduce((c, e) => Math.hypot(e.x - atk.x, e.y - atk.y) < Math.hypot(c.x - atk.x, c.y - atk.y) ? e : c, arr[0]);

    if (behavior.targetPriority === "locked") {
      let locked = atk.lockedTargetSlotKey ? ab.find(e => e.slotKey === atk.lockedTargetSlotKey) : null;
      if (!locked) {
        locked = ab.reduce((lo, e) => e.hp < lo.hp ? e : lo, ab[0]);
        atk.lockedTargetSlotKey = locked.slotKey;
      }
      return locked;
    }
    if (behavior.targetPriority === "lowest_hp") {
      return ab.reduce((lo, e) => e.hp < lo.hp ? e : lo, ab[0]);
    }
    if (behavior.targetPriority === "revenge" && atk.lastAttacker) {
      const r = ab.find(e => e.slotKey === atk.lastAttacker);
      if (r) return r;
    }
    if (behavior.targetPriority === "smart") {
      // Strategist: prioritize low-HP killable enemies or isolated enemies with clear line of sight
      let best = ab[0];
      let bestScore = -Infinity;
      ab.forEach(e => {
        const dist = Math.hypot(e.x - atk.x, e.y - atk.y);
        const clear = isLineOfSightClear(atk.x, atk.y, e.x, e.y, atk.radius || 18);
        const allySupport = ab.filter(other => other !== e && Math.hypot(other.x - e.x, other.y - e.y) < 180).length;
        const score = (20 - e.hp) * 18 - dist * 0.15 + (clear ? 65 : 0) - allySupport * 35;
        if (score > bestScore) { bestScore = score; best = e; }
      });
      return best;
    }
    return nearest(ab);
  }

  function aiTryUseGadget(cur, beh, target) {
    if (!cur || cur.hasUsedGadget || !cur.gadgets || cur.gadgets.length === 0) return false;
    const hpRatio = cur.hp / Math.max(1, cur.maxHp);
    const isVeryLowHp = hpRatio <= 0.35 || cur.hp <= 3;

    // NEW CLAUSE: Always use Gadget at very low HP!
    if (isVeryLowHp) {
      const chosen = cur.gadgets.includes("medickit") ? "medickit" : cur.gadgets[0];
      useGadget(chosen);
      return true;
    }

    // Behavior-driven Gadget policies
    if (beh.gadgetPolicy === "random") {
      if (Math.random() < 0.35) {
        const rnd = cur.gadgets[Math.floor(Math.random() * cur.gadgets.length)];
        useGadget(rnd);
        return true;
      }
    } else if (beh.gadgetPolicy === "low_hp") {
      if (hpRatio <= 0.55) {
        const chosen = cur.gadgets.includes("medickit") ? "medickit" : cur.gadgets[0];
        useGadget(chosen);
        return true;
      }
    } else if (beh.gadgetPolicy === "conditional") {
      // Strategist: drop bonfire early when team is grouped, or medickit when below 65% HP
      const alliesNear = balls.filter(b => b.team === cur.team && b.hp > 0 && Math.hypot(b.x - cur.x, b.y - cur.y) < 150).length;
      if (cur.gadgets.includes("bonfire") && alliesNear >= 2 && hpRatio < 0.85) {
        useGadget("bonfire");
        return true;
      }
      if (cur.gadgets.includes("medickit") && hpRatio <= 0.60) {
        useGadget("medickit");
        return true;
      }
    } else if (beh.gadgetPolicy === "pro") {
      // Pro: optimal value sustain — medickit when missing >= 4 HP, bonfire when missing >= 2 HP and away from existing bonfires
      const missingHp = cur.maxHp - cur.hp;
      const nearBonfire = activeBonfires.some(bf => bf.team === cur.team && Math.hypot(bf.x - cur.x, bf.y - cur.y) < bf.radius);
      if (cur.gadgets.includes("medickit") && missingHp >= 4) {
        useGadget("medickit");
        return true;
      }
      if (cur.gadgets.includes("bonfire") && missingHp >= 2 && !nearBonfire) {
        useGadget("bonfire");
        return true;
      }
    }
    return false;
  }

  function aiTryUseUlt(cur, beh, target) {
    if (!cur || !cur.character) return false;
    const isMieyun = cur.character.id === "mieyun";
    const ultReady = isMieyun ? (cur.ultCharge >= cur.maxUltCharge) : (cur.maxDiamonds > 0 && cur.diamonds >= cur.maxDiamonds);
    if (!ultReady) return false;

    const hpRatio = cur.hp / Math.max(1, cur.maxHp);
    const isVeryLowHp = hpRatio <= 0.35 || cur.hp <= 3;

    // Lucius tactical resource spend before or alongside Ult
    if (cur.character.id === "lucius" && (cur.moonStacks || 0) >= 3 && cur.hp <= cur.maxHp - 4) {
      useLunaVindeca(cur);
    }

    // NEW CLAUSE: Always use Ult at very low HP!
    if (isVeryLowHp) {
      useUlt(cur, target, cur.character.id);
      return true;
    }

    // Behavior-driven Ult policies
    if (beh.ultPolicy === "immediate") {
      useUlt(cur, target, cur.character.id);
      return true;
    }
    if (beh.ultPolicy === "kill_secure") {
      // Kill Thief: save Ult to secure a kill or burst a weakened enemy (<= 5 HP)
      if (!target || target.hp <= 5 || isMieyun || cur.character.id === "hilda" || cur.character.id === "lucius") {
        useUlt(cur, target, cur.character.id);
        return true;
      }
      return false;
    }
    if (beh.ultPolicy === "tactical") {
      // Strategist & Pro: maximize Ult value per character kit
      const cid = cur.character.id;
      if (cid === "roxina") {
        const poisonedEnemy = balls.find(b => b.team !== cur.team && b.hp > 0 && b.poisonStacks && b.poisonStacks.length >= 2)
          || balls.find(b => b.team !== cur.team && b.hp > 0 && b.poisonStacks && b.poisonStacks.length >= 1);
        if (poisonedEnemy) { useUlt(cur, poisonedEnemy, cid); return true; }
        return false;
      }
      if (cid === "brock") {
        if (cur.hp <= cur.maxHp - 4) { useUlt(cur, null, cid); return true; }
        return false;
      }
      if (cid === "amy") {
        const killable = balls.find(b => b.team !== cur.team && b.hp > 0 && b.hp <= 4) || target;
        if (killable) { useUlt(cur, killable, cid); return true; }
        return false;
      }
      useUlt(cur, target, cid);
      return true;
    }
    return false;
  }

  function aiExecuteShot(st) {
    const behavior = getBehavior(st);
    const target = aiPickTarget(st, behavior);
    if (!target) { advanceTurn(); return; }
    st.tauntedBy = null;
    resetAllyHealsIfNeeded(st);

    // Apply slight behavior aim spread only when clear; use smart detour pathfinding if obstructed
    const spread = (Math.random() - 0.5) * behavior.aimSpread;
    const baseAngle = Math.atan2(target.y - st.y, target.x - st.x) + spread;
    const directDist = Math.hypot(target.x - st.x, target.y - st.y);
    const aimX = st.x + Math.cos(baseAngle) * directDist;
    const aimY = st.y + Math.sin(baseAngle) * directDist;

    let pts = findSmartAiWaypoints(st, aimX, aimY);
    if (pts.length === 0) {
      pts = findSmartAiWaypoints(st, target.x, target.y);
    }

    if (pts.length > 0) {
      st.pendingAimEnd = null;
      st.passThroughSlotKey = null;
      st.setTargetWaypoints(pts);
      st._aiMoveStuckTimer = 0;
      st._aiLastPos = { x: st.x, y: st.y };
      AudioEngine.playCue();
      turnInProgress = true;
      hitRegisteredThisTurn = false;
    } else {
      // Last-resort nudge toward Cove center so AI never deadlocks
      const fallbackPts = findSmartAiWaypoints(st, 560, 750);
      if (fallbackPts.length > 0) {
        st.setTargetWaypoints(fallbackPts);
        turnInProgress = true;
        hitRegisteredThisTurn = false;
      } else {
        advanceTurn();
      }
    }
  }

  function updateCpuAi(dt) {
    if (isDebugMode || canvasWheel.active || chainSpinPending || gameState !== "PLAYING") return;
    const cur = getCurrentActor();
    if (!(cur instanceof Ball) || !cur.isCpu || cur.hp <= 0) return;

    // Anti-stuck watchdog while AI is moving: if blocked for >0.45s, clear waypoints cleanly
    if (turnInProgress) {
      if (cur.isMoving()) {
        cur._aiMoveStuckTimer = (cur._aiMoveStuckTimer || 0) + dt;
        if (cur._aiLastPos && Math.hypot(cur.x - cur._aiLastPos.x, cur.y - cur._aiLastPos.y) > 4) {
          cur._aiMoveStuckTimer = 0;
          cur._aiLastPos = { x: cur.x, y: cur.y };
        } else if (cur._aiMoveStuckTimer > 0.45) {
          cur.waypoints = [];
          cur.vx = 0;
          cur.vy = 0;
          cur._aiMoveStuckTimer = 0;
        }
      }
      return;
    }

    if (!cpuState.active) {
      cpuState.active = true;
      cpuState.timer = 0.55;
      const beh = getBehavior(cur);
      const target = aiPickTarget(cur, beh);
      setStatus(`CPU ${beh.icon} ${beh.name} thinking...`);

      // Evaluate Ult and Gadget according to AI Behavior + Very Low HP emergency clause
      const usedUlt = aiTryUseUlt(cur, beh, target);
      if (!usedUlt && !canvasWheel.active) {
        aiTryUseGadget(cur, beh, target);
      }
      return;
    }

    cpuState.timer -= dt;
    if (cpuState.timer <= 0) {
      cpuState.active = false;
      if (!canvasWheel.active && !turnInProgress) {
        aiExecuteShot(cur);
      }
    }
  }


  // ============================================================
  // CIRCULAR COASTAL COVE MINIMAP
  // ============================================================
  function renderMiniMap() {
    if (!radarEnabled || gameState !== "PLAYING") return;
    const mm = document.getElementById("miniMapCanvas"); if (!mm) return;
    const mc = mm.getContext("2d");
    const mw = mm.width, mh = mm.height;
    mc.clearRect(0, 0, mw, mh);

    mc.fillStyle = "#4e8d44";
    mc.fillRect(0, 0, mw, mh);

    mc.fillStyle = "#e2c792";
    mc.beginPath();
    mc.moveTo(mw, 0);
    for (let y = 0; y <= mh; y += 6) {
      const wy = (y / mh) * WORLD.height;
      mc.lineTo(((getCoastlineX(wy) - 135) / WORLD.width) * mw, y);
    }
    mc.lineTo(mw, mh);
    mc.closePath();
    mc.fill();

    mc.fillStyle = "#1d84b5";
    mc.beginPath();
    mc.moveTo(mw, 0);
    for (let y = 0; y <= mh; y += 6) {
      const wy = (y / mh) * WORLD.height;
      mc.lineTo((getCoastlineX(wy) / WORLD.width) * mw, y);
    }
    mc.lineTo(mw, mh);
    mc.closePath();
    mc.fill();

    mc.fillStyle = "#d4a373";
    mc.fillRect((coveHut.x / WORLD.width) * mw, (coveHut.y / WORLD.height) * mh, 8, 6);

    balls.filter(b => b.hp > 0).forEach(b => {
      mc.beginPath();
      mc.arc((b.x / WORLD.width) * mw, (b.y / WORLD.height) * mh, 2.8, 0, Math.PI * 2);
      mc.fillStyle = teamColor(b.team);
      mc.fill();
    });
  }

  // ============================================================
  // GAME OVER & MATCH SUMMARY
  // ============================================================
  function checkGameOver() {
    if (gameState !== "PLAYING") return false;
    if (killAnimState && killAnimState.active) return false;
    const ab = gameFormat === "1v1" ? balls.slice(0, 2) : (gameFormat === "arena_v2" ? balls.slice(0, v2PlayerCount) : balls.slice(0, 4));
    let winner = null;
    if (isArenaMode()) {
      const alive = ab.filter(b => b.hp > 0);
      if (alive.length <= 1) winner = alive.length === 1 ? alive[0].name : "DRAW";
      else return false;
    } else {
      const aA = ab.filter(b => b.team === "A" && b.hp > 0).length;
      const aB = ab.filter(b => b.team === "B" && b.hp > 0).length;
      if (aA > 0 && aB > 0) return false;
      if (aA === 0 && aB === 0) winner = "DRAW";
      else if (aA > 0) winner = gameFormat === "1v1" ? "PLAYER 1" : (gameFormat === "boss_rush" ? "👹 THE BOSS" : "TEAM 1");
      else winner = gameFormat === "1v1" ? (isVsCpu ? "CPU" : "PLAYER 2") : (gameFormat === "boss_rush" ? "⚔️ CHALLENGERS" : "TEAM 2");
    }
    chainSpinPending = false; isMultiHitReSpin = false; currentMultiHitStreak = 0;
    if (canvasWheel) canvasWheel.active = false;
    gameState = "GAMEOVER";
    refreshRadar();
    const we = document.getElementById("winnerText"); if (we) we.innerText = winner === "DRAW" ? "🤝 DRAW!" : `🏆 ${winner} WINS!`;
    const t = document.getElementById("matchDurationDisplay"); if (t) t.innerText = `Coastal Cove Match: ${turnCount} Rounds`;
    const sl = document.getElementById("matchSummaryList");
    if (sl) {
      sl.innerHTML = "";
      const activeFighters = ab.filter(b => b && b.character);
      let mvpBall = null;
      let bestScore = -1;
      activeFighters.forEach(b => {
        const st = getBallStats(b);
        const score = (st.kills || 0) * 14 + (st.totalDmg || 0) * 1.6 + (st.heal || 0) * 1.2 + (st.ults || 0) * 4 + (st.charges || 0) * 3 + (st.maxCombo || 0) * 2 + (b.hp > 0 ? 5 : 0);
        if (score > bestScore) { bestScore = score; mvpBall = b; }
      });
      activeFighters.forEach(b => {
        const st = getBallStats(b);
        const isMvp = (b === mvpBall && bestScore > 0);
        const cid = b.character.id;
        const specTags = [];
        if ((st.dotDmg || 0) > 0 || cid === "roxina") specTags.push(`<span style="background:rgba(59,130,246,0.22); color:#93c5fd; border:1px solid #3b82f6; padding:1px 5px; border-radius:4px;">🔵 DoT: <b>${st.dotDmg || 0}</b></span>`);
        if ((st.maxCombo || 0) > 0 || cid === "hilda") specTags.push(`<span style="background:rgba(249,115,22,0.22); color:#fdba74; border:1px solid #f97316; padding:1px 5px; border-radius:4px;">🔁 Max Combo: <b>${st.maxCombo || 0}×</b></span>`);
        if ((st.charges || 0) > 0 || ["amy", "brock", "roxina", "galbert", "ophelia"].includes(cid)) specTags.push(`<span style="background:rgba(168,85,247,0.22); color:#d8b4fe; border:1px solid #a855f7; padding:1px 5px; border-radius:4px;">🟣 Charges: <b>${st.charges || 0}</b></span>`);
        const specRow = specTags.length > 0 ? `<div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; font-size:8px;">${specTags.join("")}</div>` : "";
        const el = document.createElement("div");
        el.className = "battler-stat-box";
        el.style.cssText = isMvp
          ? "border:1.5px solid #ffd700; background:linear-gradient(135deg, rgba(255,215,0,0.14) 0%, rgba(15,23,42,0.85) 100%); box-shadow:0 0 12px rgba(255,215,0,0.25);"
          : "";
        el.innerHTML = `
          <div style="display:flex; gap:8px; align-items:center;">
            <canvas data-sumi-char="${b.character.id}" data-sumi-size="38" style="border-radius:50%; flex-shrink:0;"></canvas>
            <div style="flex:1; min-width:0;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                <span style="font-weight:900; color:${teamColor(b.team)}; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${b.name} (${b.character.name})</span>
                <div style="display:flex; gap:4px; align-items:center; flex-shrink:0;">
                  ${isMvp ? '<span style="background:linear-gradient(90deg,#f59e0b,#ffd700); color:#111; font-weight:900; font-size:8px; padding:1px 6px; border-radius:999px;">👑 MVP</span>' : ''}
                  <span style="font-size:8px; font-weight:800; color:${b.hp > 0 ? '#4ade80' : '#f87171'};">${b.hp > 0 ? 'ALIVE' : 'KO'}</span>
                </div>
              </div>
              <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:4px; margin-top:4px; background:rgba(0,0,0,0.32); padding:4px; border-radius:5px; text-align:center; font-size:8.5px;">
                <div><div style="color:#94a3b8; font-size:7px;">KILLS</div><b style="color:#f87171;">💀 ${st.kills || 0}</b></div>
                <div><div style="color:#94a3b8; font-size:7px;">DMG</div><b style="color:#fbbf24;">⚔️ ${st.totalDmg || 0}</b></div>
                <div><div style="color:#94a3b8; font-size:7px;">HEAL</div><b style="color:#4ade80;">💚 ${st.heal || 0}</b></div>
                <div><div style="color:#94a3b8; font-size:7px;">ULTS</div><b style="color:#c084fc;">♦️ ${st.ults || 0}</b></div>
              </div>
              ${specRow}
            </div>
          </div>`;
        sl.appendChild(el);
      });
      hydrateSumiPortraits(sl);
    }
    const gm = document.getElementById("gameOverMenu"); if (gm) gm.classList.remove("hidden");
    const dp = document.getElementById("debugMovePanel"); if (dp) dp.classList.add("hidden");
    const cb = document.getElementById("battleCheatCircleBtn"); if (cb) cb.classList.add("hidden");
    return true;
  }

  // ============================================================
  // MAIN RENDER & SIMULATION LOOP
  // ============================================================
  function gameLoop(time) {
    try {
      let dt = (time - lastFrameTime) / 1000;
      lastFrameTime = time;
      if (dt > 0.1 || dt <= 0) dt = 0.016;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#071921";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      if (gameState === "MENU") {
        requestAnimationFrame(gameLoop);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      if (screenShake > 0) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
        screenShake *= 0.82;
        if (screenShake < 0.2) screenShake = 0;
      }

      camera.update(dt);
      if (turnInProgress && !gamePaused) {
        const st = balls[activeTurnIndex];
        if (st && st.isMoving() && !camera.isOverview) {
          camera.isManualPan = false;
          camera.focusOn(st.x, st.y, _formatZoom(), st.vx * 0.22, st.vy * 0.22);
        }
      }

      if (isDragging && !isCancelled && !gamePaused) {
        chargedDistance = Math.min(WAYPOINT_CONFIG.maxDistance, chargedDistance + WAYPOINT_CONFIG.chargeRate * dt);
      }

      const simDt = (killAnimState && killAnimState.active) ? (killAnimState.timer <= killAnimState.impactDur ? 0 : dt * 0.24) : dt;
      if (!gamePaused) {
        updateCoveEnvironment(simDt);
      }

      ctx.save();
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-camera.x, -camera.y);

      const pal = getCovePalette();

      // 1. Coastal Cove Ground, Footpaths, Beach Sand & Koi Shallows
      renderCoveBaseTerrain(pal);

      // 2. Layered 2.5D Water, Swash Foam, Sun Glints, Footprints & Ripples
      renderCoveWaterLayers(pal);

      // 3. Lily Pads, Lotus Blossoms & Water-Only Frogs
      renderCoveLilyPond();

      // 4. Wind-Deflecting Grass & Wildflowers
      renderCoveFlora();

      // 5. Bonfires & Ophelia Flower Fields
      activeBonfires.forEach(bf => drawAnimatedBonfire(bf, coveEnv.simTime));

      renderCoveFlowerFields();

      // 6. Update Simulation Entities
      if (!gamePaused) {
        if (killAnimState && killAnimState.active) updateKillAnimation(dt);
        if (!(killAnimState && killAnimState.active)) updateCpuAi(simDt);
        const ab = balls.filter(b => b.hp > 0);
        ab.forEach(b => b.update(simDt));
        wolves.forEach(w => w.update(simDt));
        goblins.forEach(g => g.update(simDt));
        resolveBallCollisions();
      }

      // 7. Depth-Sorted 2.5D World (Hut Base, Boulders, Trees, Wolves & Sumi-e Fighters)
      const depthList = [];
      depthList.push({ sortY: coveHut.y + coveHut.h - 2, draw: () => drawCoveHutBase(pal) });
      coveBoulders.forEach(b => depthList.push({ sortY: b.y, draw: () => drawCoveBoulder(b, pal) }));
      coveTrees.forEach(t => depthList.push({ sortY: t.y, draw: () => drawCoveTree(t, pal) }));
      wolves.forEach(w => { if (w.hp > 0) depthList.push({ sortY: w.y, draw: () => w.draw() }); });
      goblins.forEach(g => { if (g.hp > 0) depthList.push({ sortY: g.y, draw: () => g.draw() }); });
      balls.forEach(b => { if (b.hp > 0) depthList.push({ sortY: b.y, draw: () => b.draw() }); });
      depthList.sort((a, b) => a.sortY - b.sortY);
      depthList.forEach(item => item.draw());

      // Hut Thatched Roof (fades when fighter enters)
      drawCoveHutRoof();

      // Land Dust Particles
      for (const ld of coveLandDusts) {
        ctx.fillStyle = ld.color + Math.max(0, ld.alpha).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(ld.x, ld.y, ld.r, 0, Math.PI * 2);
        ctx.fill();
      }

      drawKillAnimationWorld();
      if (!gamePaused) updateUltAnimation(simDt);
      drawUltAnimationOnContext(ctx);
      if (typeof drawSkyDragonsAndMounts === 'function') drawSkyDragonsAndMounts(dt);
      if (!gamePaused) updateAndDrawLuciusMoonAnim(dt);
      updateAndDrawMinorMoveFX(dt);
      if (!gamePaused) { updateAndDrawMedickitAnims(hasActiveMedickitSlowMo() ? dt * 0.55 : dt); updateAndDrawPickaxeBreaks(dt); }
      for (let i = visualEffects.length - 1; i >= 0; i--) { visualEffects[i].update(dt); visualEffects[i].draw(); if (visualEffects[i].life <= 0) visualEffects.splice(i, 1); }
      for (let i = floatingNumbers.length - 1; i >= 0; i--) { floatingNumbers[i].update(dt); floatingNumbers[i].draw(); if (floatingNumbers[i].life <= 0) floatingNumbers.splice(i, 1); }

      if (gameState === "PLAYING" && !gamePaused && !(killAnimState && killAnimState.active)) {
        const st = balls[activeTurnIndex];
        if (isDragging && st) drawAimGuides(st);
        else if (st && (st.isMoving() || st.pendingAimEnd)) drawActiveWaypointMarker(st);

        const ab2 = balls.filter(b => b.hp > 0);
        const anyMoving = ab2.some(b => b.isMoving());
        const cur = getCurrentActor();
        if (turnInProgress && !anyMoving && !canvasWheel.active && !chainSpinPending && !(cur instanceof Wolf)) {
          if (st && st.hp > 0 && st.pendingAimEnd) {
            const dest = st.pendingAimEnd;
            st.pendingAimEnd = null;
            if (Math.hypot(dest.x - st.x, dest.y - st.y) > 10) {
              st.setTargetWaypoints([dest]);
              setStatus(`${st.name} finishing move to aim end...`);
            } else {
              advanceTurn();
            }
          } else {
            advanceTurn();
          }
        }
      }

      ctx.restore();

      // 8. Dusk/Night Fireflies & Atmospheric Lighting Overlay
      renderCoveAtmosphereOverlay(pal);
      drawKillImpactScreenOverlay();
      if (!gamePaused) canvasWheel.update(simDt);
      canvasWheel.draw();

      ctx.restore();
      renderMiniMap();
    } catch (err) {
      console.error("[gameLoop]", err);
    }
    requestAnimationFrame(gameLoop);
  }

  // ============================================================
  // VERSION CONTROL & VOLUME PERSISTENCE
  // ============================================================
  const VERSION_HISTORY = [
    {
      ver: "One23! · v.1",
      date: "Battle Generation",
      tag: "v.1",
      notes: [
        "9 Playable Fighters in Sumi-e ink-brush style: Mieyun, Amy, Brock, Hilda, Roxina, Galbert, Lucius Domitian, Ophelia, and Ignius.",
        "4 Battle Formats: 1v1 Duel, 2v2 Team Fight, 1v1v1v1 One23!, and 4–6 Player Battle Arena with Local Multiplayer, CPU, and AI vs AI watch modes.",
        "2.5D Coastal Cove Battlefield with Day, Dusk, and Night atmospheres, pull-to-target & click-to-move controls, wading/swimming transitions, and interactive flora & fauna.",
        "v.1 Balance & Shield Update: 5 starting Shield Points (blue bar overlay, bypassed by True Damage), Crit Wheel golden sparkles + faster/longer spin, Mieyun 3-cost Ult & targetable Spring Renewal, Amy 3-cost Ult & 3×3 healing aura (<33% HP), Brock 4-HP heal Ult, Hilda clean 2× respin, Galbert charging diamond & rotating 🛡️ shield, Lucius 1°/landing Redemptor's Veil & extra-turn Ult, Ophelia 2-2 / 5-4🟣4 / 🎶 respin, and Ignius flame-engulfed KO animation."
      ]
    }
  ];

  function openVersionControlModal() {
    const mm = document.getElementById("mainMenu"); if (mm) mm.classList.add("hidden");
    const vc = document.getElementById("versionControlModal");
    const list = document.getElementById("vcLogList");
    if (list) {
      list.innerHTML = VERSION_HISTORY.map(v => `
        <div class="battler-stat-box" style="border-left: 3px solid #2ec4b6;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <b style="color:#ffd166; font-size:11px;">${v.ver} — ${v.date}</b>
            <span style="background:#0d9488; color:#fff; padding:1px 6px; border-radius:8px; font-size:8px; font-weight:bold;">${v.tag}</span>
          </div>
          <ul style="padding-left:14px; color:#cbd5e1; font-size:9px; line-height:1.45;">
            ${v.notes.map(n => `<li>${n}</li>`).join("")}
          </ul>
        </div>
      `).join("");
    }
    if (vc) vc.classList.remove("hidden");
  }
  function closeVersionControlModal() { const vc = document.getElementById("versionControlModal"); if (vc) vc.classList.add("hidden"); const mm = document.getElementById("mainMenu"); if (mm) mm.classList.remove("hidden"); }
  function updateSfxVolume(val) {
    const pct = Math.max(0, Math.min(100, parseInt(val, 10) || 0));
    AudioEngine.masterVolume = pct / 100;
    const d = document.getElementById("sfxVolumeDisplay"); if (d) d.innerText = pct + "%";
    try { localStorage.setItem("poolFighterSfxVol", String(pct)); } catch (e) {}
    if (pct > 0) AudioEngine.playTick();
  }
  function loadSfxVolume() {
    let saved = 100;
    try { const raw = localStorage.getItem("poolFighterSfxVol"); if (raw !== null) saved = Math.max(0, Math.min(100, parseInt(raw, 10) || 0)); } catch (e) {}
    AudioEngine.masterVolume = saved / 100;
    const slider = document.getElementById("sfxVolumeSetting"), disp = document.getElementById("sfxVolumeDisplay");
    if (slider) slider.value = String(saved);
    if (disp) disp.innerText = saved + "%";
  }

  // ============================================================
  // SYNCHRONOUS BOOTSTRAP
  // ============================================================
  let booted = false;
  function bootstrapApp() {
    if (booted) return;
    booted = true;
    syncCanvasResolution();
    buildCoveTerrainPatterns();
    populateCoveWorld();
    resetGame(false);
    loadTheme();
    loadSfxVolume();
    loadMovementSystem();
    loadWheelSkin();
    loadDamageSystemSettings();
    loadKillAnimSettings();
    loadUltAnimSettings();
    openMenu();
    requestAnimationFrame(gameLoop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrapApp);
  } else {
    bootstrapApp();
  }
  window.addEventListener("load", bootstrapApp);
