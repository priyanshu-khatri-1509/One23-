  // ============================================================
  // TEAM COLOR & TURN SYSTEM STATE
  // ============================================================
  function isArenaMode() { return gameFormat === "arena" || gameFormat === "arena_v2"; }
  function teamColor(team) {
    switch (team) {
      case "A": return "#60a5fa";
      case "B": return "#f87171";
      case "C": return "#fbbf24";
      case "D": return "#a855f7";
      case "E": return "#22d3ee";
      case "F": return "#f472b6";
      default: return "#94a3b8";
    }
  }

  let wolves = [];
  let turnQueue = [];
  let turnPos = 0;
  let arenaTurnOrder = [0, 1, 2, 3];
  let interruptStack = [];
  let extraTurnPending = null;
  let lastAdvanceTime = 0;

  // ============================================================
  // CHEATS & RADAR HELPERS
  // ============================================================
  function updateCheatsEnabled(checked) {
    cheatsEnabled = Boolean(checked);
    const t1 = document.getElementById("cheatsEnabledToggle");
    if (t1) t1.checked = cheatsEnabled;
    if (!cheatsEnabled && isDebugMode) {
      isDebugMode = false;
      const dp = document.getElementById("debugMovePanel"); if (dp) dp.classList.add("hidden");
      const rb = document.getElementById("dpgRestoreBtn"); if (rb) rb.classList.add("hidden");
      dpgCloseSub();
    }
    refreshCheatCircleButton();
  }
  function refreshCheatCircleButton() {
    const btn = document.getElementById("battleCheatCircleBtn");
    if (!btn) return;
    const show = cheatsEnabled && (gameState === "PLAYING" || gameState === "TOSS" || gameState === "DICE");
    btn.classList.toggle("hidden", !show);
  }
  function toggleCheatSandboxPanel() {
    if (!cheatsEnabled) return;
    const dp = document.getElementById("debugMovePanel");
    if (!dp) return;
    const isHidden = dp.classList.contains("hidden");
    if (isHidden) {
      if (gameState !== "PLAYING") {
        gameFormat = gameFormat || "1v1";
        resetGame(true);
      }
      isDebugMode = true;
      gamePaused = false;
      dp.classList.remove("hidden");
      const rb = document.getElementById("dpgRestoreBtn"); if (rb) rb.classList.add("hidden");
      syncDebugUiState();
    } else {
      isDebugMode = false;
      dp.classList.add("hidden");
      const rb = document.getElementById("dpgRestoreBtn"); if (rb) rb.classList.add("hidden");
      dpgCloseSub();
    }
  }

  function updateRadarVisibility(checked) {
    radarEnabled = Boolean(checked);
    refreshRadar();
  }
  function refreshRadar() {
    const el = document.getElementById("arenaMapContainer");
    if (!el) return;
    el.classList.toggle("hidden", !(radarEnabled && gameState === "PLAYING"));
    refreshCheatCircleButton();
  }
  function updateArenaBaseZoom(val) {
    DEFAULT_ARENA_ZOOM = parseFloat(val);
    const d = document.getElementById("arenaBaseZoomDisplay"); if (d) d.innerText = DEFAULT_ARENA_ZOOM.toFixed(2) + "x";
    if (!camera.isOverview) {
      camera.targetZoom = _formatZoom();
      const s = balls[activeTurnIndex];
      if (s) camera.focusOn(s.x, s.y, _formatZoom());
    }
  }
  function updateFriendlyFire(checked) {
    friendlyFireEnabled = Boolean(checked);
    logEvent(friendlyFireEnabled ? "⚠️ Friendly Fire ON" : "🛡️ Friendly Fire OFF");
  }

  function toggleMapOverview() {
    camera.isOverview = !camera.isOverview;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cw = canvas.width / dpr, ch = canvas.height / dpr;
    if (camera.isOverview) {
      camera.targetZoom = 0.42;
      const pad = WORLD.cushionPadding;
      const tw = WORLD.width + pad * 2, th = WORLD.height + pad * 2;
      camera.targetX = -pad + (tw - cw / 0.42) / 2;
      camera.targetY = -pad + (th - ch / 0.42) / 2;
      camera.clamp();
      setStatus("Cove Overview Active");
    } else {
      const s = balls[activeTurnIndex];
      camera.targetZoom = _formatZoom();
      if (s) camera.focusOn(s.x, s.y, _formatZoom());
      setStatus("Pull fighter to set waypoint!");
    }
  }


  // ============================================================
  // MATCH STATS & ITEMS
  // ============================================================
  let matchStats = {};
  function emptyStats() { return { totalDmg: 0, dotDmg: 0, heal: 0, kills: 0, maxCombo: 0, charges: 0, ults: 0 }; }
  function resetMatchStats() {
    matchStats = {};
    ["t1a","t1b","t2a","t2b","t3a","t3b","t4a","t4b","t5a","t5b","t6a","t6b"].forEach(k => matchStats[k] = emptyStats());
    isMultiHitReSpin = false; currentMultiHitStreak = 0;
  }
  resetMatchStats();
  function logEvent(text) { battleLogs.unshift(`[R${turnCount}] ${text}`); if (battleLogs.length > 50) battleLogs.pop(); }
  function getBallStats(ball) { if (!ball) return emptyStats(); return matchStats[ball.slotKey] || (matchStats[ball.slotKey] = emptyStats()); }
  function triggerHapticAndShake(intensity = 6) { if (gameState !== "PLAYING") return; screenShake = intensity; if (navigator.vibrate) { try { navigator.vibrate(25); } catch (e) {} } }

  let ITEMS = [
    { id: "knife", name: "Knife", logo: "🔪", effectType: "ATK_MULT", params: { mult: 0.33 }, limit: 3, description: "Sharpened edge. Increases physical strike attack by +{mult_100}%." },
    { id: "shield", name: "Shield", logo: "🛡️", effectType: "MAX_HP", params: { hpBonus: 4 }, limit: 3, description: "Hardened buckler. Permanently increases fighter Maximum Health by +{hpBonus} HP." },
    { id: "coffee", name: "Coffee", logo: "☕", effectType: "HEAL_MULT", params: { mult: 0.33 }, limit: 3, description: "Energy booster. Increases all healing effects by +{mult_100}%." },
    { id: "battery", name: "Battery", logo: "🔋", effectType: "BATTERY", params: { reflectPct: 0.5 }, limit: 3, description: "Static feedback. Converts {reflectPct_100}% of healed amount into retaliatory damage." },
    { id: "poison", name: "Poison", logo: "🫟", effectType: "DOT_EXTEND", params: { turns: 1 }, limit: 3, description: "Toxic coating. Extends DoT Poison stacks by +{turns} Turn(s)." },
    { id: "luck_coin", name: "Luck Coin", logo: "🪙", effectType: "CHARGE_REDUCE", params: { reduce: 1 }, limit: 1, description: "Fortune charm. Reduces Charge thresholds by {reduce}." },
    { id: "rose", name: "Rose of Undying", logo: "🥀", effectType: "ROSE", params: {}, limit: 1, description: "When HP would fall below 0, gain 1 HP and the revived fighter takes an interrupting turn. Once per battle." },
    { id: "focus_point", name: "Focus Point", logo: "🎯", effectType: "FOCUS_POINT", params: {}, limit: 1, description: "When a Multi-Hit chain would break, 2/6 chance to continue the combo instead." },
    { id: "pickaxe", name: "Pickaxe", logo: "⛏️", effectType: "PICKAXE", params: {}, limit: 1, description: "Your first successful hit this battle deals double damage. Once per battle." },
    { id: "wolf_buddy", name: "Wolf Buddy", logo: "🐺", effectType: "WOLF_BUDDY", params: {}, limit: 1, description: "When HP drops below 50% for the first time, summon a 3-HP wolf that bites for 1 dmg." }
  ];
  function itemDescription(item) {
    if (!item || !item.description) return "";
    return item.description.replace(/\{(\w+)\}/g, (_, key) => {
      let isPct = false;
      if (key.endsWith("_100")) { key = key.slice(0, -4); isPct = true; }
      let v = item.params && item.params[key];
      if (v === undefined || v === null) return "?";
      if (isPct) v = Math.round(v * 100);
      return v;
    });
  }
  function itemShortSummary(item) {
    const p = item.params || {};
    switch (item.effectType) {
      case "ATK_MULT": return `+${Math.round((p.mult || 0) * 100)}% ATK`;
      case "MAX_HP": return `+${p.hpBonus || 0} HP`;
      case "HEAL_MULT": return `+${Math.round((p.mult || 0) * 100)}% Heal`;
      case "BATTERY": return `${Math.round((p.reflectPct || 0) * 100)}% Reflect`;
      case "DOT_EXTEND": return `+${p.turns || 0}t DoT`;
      case "CHARGE_REDUCE": return `-${p.reduce || 0} Charge`;
      case "ROSE": return "1× Revive";
      case "FOCUS_POINT": return "2/6 combo save";
      case "PICKAXE": return "1× 2x DMG";
      case "WOLF_BUDDY": return "Wolf at <50%";
      default: return "";
    }
  }
  function applyItemEffect(item, ball) {
    if (!item || !ball) return;
    const p = item.params || {};
    switch (item.effectType) {
      case "ATK_MULT": ball.atkMultiplier += (p.mult || 0); break;
      case "MAX_HP": ball.maxHp += (p.hpBonus || 0); break;
      case "HEAL_MULT": ball.healBonusMultiplier += (p.mult || 0); break;
      case "BATTERY": ball.hasBatteryReflect = true; ball.batteryReflectPct = (p.reflectPct || 0.5); break;
      case "DOT_EXTEND": ball.extraDotTurns += (p.turns || 0); break;
      case "CHARGE_REDUCE": ball.chargeThresholdReduction += (p.reduce || 0); break;
      case "ROSE": ball.abilityState.hasRose = true; ball.abilityState.roseUsed = false; break;
      case "FOCUS_POINT": ball.abilityState.hasFocusPoint = true; break;
      case "PICKAXE": ball.abilityState.hasPickaxe = true; ball.abilityState.pickaxeUsed = false; break;
      case "WOLF_BUDDY": ball.abilityState.hasWolfBuddy = true; ball.abilityState.wolfBuddyUsed = false; break;
    }
  }
  let characterLoadouts = {};
  function getLoadout(charId) {
    let arr = characterLoadouts[charId];
    if (!arr) { arr = [null, null, null]; characterLoadouts[charId] = arr; }
    return arr.map(id => (id && ITEMS.some(it => it.id === id)) ? id : null);
  }
  function getItemLimit(id) {
    const it = ITEMS.find(x => x.id === id);
    return it ? (it.limit || 3) : 3;
  }

  // ============================================================
  // 8 FIGHTERS & AI BEHAVIORS
  // ============================================================
  const CHARGE_WHEEL_SLICES = [
    { type: "CHARGE_ROLL", rollValue: 1, label: "1", color: "#6b21a8", text: "#fff" },
    { type: "CHARGE_ROLL", rollValue: 2, label: "2", color: "#7e22ce", text: "#fff" },
    { type: "CHARGE_ROLL", rollValue: 3, label: "3", color: "#9333ea", text: "#fff" },
    { type: "CHARGE_ROLL", rollValue: 4, label: "4", color: "#a855f7", text: "#fff" },
    { type: "CHARGE_ROLL", rollValue: 5, label: "5", color: "#c084fc", text: "#111" },
    { type: "CHARGE_ROLL", rollValue: 6, label: "6", color: "#ffd700", text: "#111" }
  ];

  let CHARACTERS = [
    { id: "mieyun", displayId: "1001", name: "Mieyun", color: "#10b981", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "Floral Healer who expands Max HP up to 200% and deploys damaging blossom fields.",
      talentDesc: "Petal's Grace:<br>Starts with 1 stack. When Mieyun OR a teammate falls below 50% max HP, auto-heals them for 33% of her max HP and consumes 1 stack.",
      ultDesc: "Deploys a 7-tile aura around Mieyun for 2 turns. Allies inside deal +20% of Mieyun's HP as bonus damage on hits &amp; Mieyun gains +1 stack.",
      ultName: "Spring's Embrace",
      ultChargeDesc: "Gains +1 💮 whenever Mieyun heals.",
      extraDesc: "🌷+1 MAX HP",
      maxDiamonds: 0, abilityId: "mieyun", ultId: "mieyun",
      wheel: [
        { type: "FLAT", value: 3, moveName: "Petal Strike", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "MISS", moveName: "Miss", label: "MISS", color: "#666666", text: "#fff" },
        { type: "EXPAND_HEAL", maxAdd: 1, healVal: 2, moveName: "Spring Renewal", tableDmg: "+2 💚🌷", label: "+2💚 +1M", color: "#22c55e", text: "#fff" },
        { type: "EXPAND_HEAL", maxAdd: 1, healVal: 2, moveName: "Spring Renewal", tableDmg: "+2 💚🌷", label: "+2💚 +1M", color: "#22c55e", text: "#fff" },
        { type: "MAX_HP_PERCENT_DMG", percent: 0.30, moveName: "Bloom of Ruin", label: "30% HP", color: "#ec4899", text: "#fff" },
        { type: "FLAT", value: 3, moveName: "Petal Strike", label: "3 DMG", color: "#ffffff", text: "#111" }
      ]
    },
    { id: "amy", displayId: "1002", name: "Amy", color: "#ec4899", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "Resilient skirmisher with reliable direct strikes, potent self-healing, and an unstoppable Purple Charge.",
      talentDesc: "Healing Aura:<br>When a nearby teammate (including Amy) drops below 33% HP, deploys a 3×3 ball-radius aura healing teammates +1 HP per turn until above 33% HP.",
      ultDesc: "Deal 3 true damage to one enemy.",
      ultName: "Prismatic Strike",
      ultChargeDesc: "Gains +1 ♦️ whenever using the wheel to heal herself or teammates (up to 3 ♦️).",
      maxDiamonds: 3, abilityId: "amy", ultId: "amy",
      wheel: [
        { type: "FLAT", value: 3, moveName: "Shard Shot", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "HEAL", value: 3, moveName: "Quick Heal", label: "+3 HP", color: "#22c55e", text: "#fff" },
        { type: "PURPLE_CHARGE", dmg: 7, threshold: 4, moveName: "Shatter Blast", label: "7🟣4", color: "#a855f7", text: "#fff" },
        { type: "MISS", moveName: "MISS", label: "MISS", color: "#666666", text: "#fff" },
        { type: "FLAT", value: 3, moveName: "Shard Shot", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "HEAL", value: 3, moveName: "Quick Heal", label: "+3 HP", color: "#22c55e", text: "#fff" }
      ]
    },
    { id: "brock", displayId: "1003", name: "Brock", color: "#f97316", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "Heavy berserker who sacrifices his own health to deal aggressive direct strikes.",
      talentDesc: "Bloodlust:<br>While HP &lt; 33%, all moves deal +1 flat damage. Crossing below 33% grants an extra turn.",
      ultDesc: "Restore 4 HP to self.",
      ultName: "Unbroken Will",
      ultChargeDesc: "Gains +1 ♦️ whenever Brock takes damage (up to 4 ♦️).",
      maxDiamonds: 4, abilityId: "brock", ultId: "brock",
      wheel: [
        { type: "FLAT", value: 3, moveName: "Heavy Strike", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "FLAT", value: 3, moveName: "Heavy Strike", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "MISS", moveName: "Wild Miss", label: "MISS", color: "#666666", text: "#fff" },
        { type: "PURPLE_CHARGE", dmg: 7, threshold: 4, moveName: "Rage Burst", label: "7🟣4", color: "#a855f7", text: "#fff" },
        { type: "RECOIL_FLAT", value: 4, recoil: 1, moveName: "Reckless Strike", label: "4 (-1HP)", color: "#ef4444", text: "#fff" },
        { type: "RECOIL_FLAT", value: 4, recoil: 1, moveName: "Reckless Strike", label: "4 (-1HP)", color: "#ef4444", text: "#fff" }
      ]
    },
    { id: "hilda", displayId: "1004", name: "Hilda", color: "#06b6d4", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "Agile combo striker utilizing cascading Multi-Hits and dependable recovery.",
      talentDesc: "Crimson Hunger:<br>Heal 1 HP whenever dealing damage.",
      ultDesc: "Take an immediate extra turn.",
      ultName: "Endless Momentum",
      ultChargeDesc: "Gains +1 ♦️ on Multi-Hit streaks of 2 or more (up to 2 ♦️).",
      maxDiamonds: 2, abilityId: "hilda", ultId: "hilda",
      wheel: [
        { type: "MULTI_HIT", value: 2, moveName: "Twin Strike", label: "2× DMG", color: "#f97316", text: "#fff" },
        { type: "FLAT", value: 3, moveName: "Swift Strike", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "MISS", moveName: "Broken Tempo", label: "MISS", color: "#666666", text: "#fff" },
        { type: "HEAL", value: 3, moveName: "Vital Surge", label: "+3 HP", color: "#22c55e", text: "#fff" },
        { type: "MULTI_HIT", value: 2, moveName: "Twin Strike", label: "2× DMG", color: "#f97316", text: "#fff" },
        { type: "FLAT", value: 3, moveName: "Swift Strike", label: "3 DMG", color: "#ffffff", text: "#111" }
      ]
    },
    { id: "roxina", displayId: "1005", name: "Roxina", color: "#8b5cf6", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "Toxic controller who stacks long-lasting poison before detonating heavy purple charges.",
      talentDesc: "Venomous Aura:<br>Enemies with any DOT on them deal -1 damage when attacking Roxina.",
      ultDesc: "Immediately proc all DOTs on one enemy.",
      ultName: "Toxic Detonation",
      ultChargeDesc: "Gains +1 ♦️ whenever Roxina misses an attack (up to 2 ♦️).",
      maxDiamonds: 2, abilityId: "roxina", ultId: "roxina",
      wheel: [
        { type: "FLAT", value: 3, moveName: "Venom Fang", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "MISS", moveName: "Faded Toxin", label: "MISS", color: "#666666", text: "#fff" },
        { type: "DOT", dmg: 1, turns: 4, moveName: "Poison Bloom", label: "1🔵 4t", color: "#3b82f6", text: "#fff" },
        { type: "DOT", dmg: 1, turns: 4, moveName: "Poison Bloom", label: "1🔵 4t", color: "#3b82f6", text: "#fff" },
        { type: "PURPLE_CHARGE", dmg: 7, threshold: 4, moveName: "Plague Burst", label: "7🟣4", color: "#a855f7", text: "#fff" },
        { type: "FLAT", value: 3, moveName: "Venom Fang", label: "3 DMG", color: "#ffffff", text: "#111" }
      ]
    },
    { id: "galbert", displayId: "1006", name: "Galbert", color: "#eab308", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "High-roller duelist armed with volatile Coin Charges and raw purple strikes.",
      talentDesc: "Rising Pressure:<br>Each extra turn spent charging adds +1 damage to the final blast. Resets on unleash.",
      ultDesc: "Gain a 4-HP shield. While protected by the shield, charge cannot be interrupted.",
      ultName: "Aegis of Luck",
      ultChargeDesc: "Gains +1 ♦️ for each extra turn spent while charging (up to 2 ♦️).",
      extraDesc: "🪙 Coin Charge: Lower threshold (3) than Purple Charge, but breaks if damaged without Lucky Shield.<br>🔶 Lucky Shield: Absorbs up to 4 incoming damage.",
      maxDiamonds: 2, abilityId: "galbert", ultId: "galbert",
      wheel: [
        { type: "FLAT", value: 3, moveName: "Impact Bolt", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "PURPLE_CHARGE", dmg: 7, threshold: 4, moveName: "Overcharge", label: "7🟣4", color: "#a855f7", text: "#fff" },
        { type: "COIN_CHARGE", dmg: 8, threshold: 3, moveName: "Maximum Pressure", label: "8🪙3", color: "#eab308", text: "#111" },
        { type: "MISS", moveName: "Misfire", label: "MISS", color: "#666666", text: "#fff" },
        { type: "COIN_CHARGE", dmg: 8, threshold: 3, moveName: "Maximum Pressure", label: "8🪙3", color: "#eab308", text: "#111" },
        { type: "FLAT", value: 3, moveName: "Impact Bolt", label: "3 DMG", color: "#ffffff", text: "#111" }
      ]
    },
    { id: "lucius", displayId: "1007", name: "Lucius Domitian", color: "#7c3aed", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "Stoic praetor who converts healing overflow into resources and punishes those who overextend.",
      talentDesc: "Tactical Conduit:<br>When HEALING OVERFLOW occurs, gain 1 ♉.<br>Praetor's Reach deals stored overflow as true DMG",
      ultDesc: "Gain an extra turn. Grants +50% Healing Bonus for 2 Cycles.",
      ultName: "Edict of Final Balance",
      ultChargeDesc: "Costs 2 ♦️ (Max 3 ♦️ stored). Gains +1 ♦️ on healing overflow and +1 ♦️ whenever healing self.",
      extraDesc: "♉ Bull Mark (max 5): Spend 1 ♉ in Gadgets to Taunt 1 nearby enemy.<br>🌗 Moon Mark (max 5): At 3 stacks, cast Luna Vindeca (+7 HP).",
      maxDiamonds: 3, abilityId: "lucius", ultId: "lucius",
      wheel: [
        { type: "PRAETOR_REACH", value: 1, dmg: 2, moveName: "Praetor's Reach", label: "2 +1🌗", color: "#a78bfa", text: "#fff" },
        { type: "PRAETOR_REACH", value: 1, dmg: 2, moveName: "Praetor's Reach", label: "2 +1🌗", color: "#a78bfa", text: "#fff" },
        { type: "FLAT", value: 3, moveName: "Gladius Divinus", label: "3 DMG", color: "#ffffff", text: "#111" },
        { type: "DURATION_HEAL", value: 7, duration: 2, moveName: "Redemptor's Veil", label: "+7🟢2", color: "#22c55e", text: "#fff" },
        { type: "MISS", moveName: "Fatum Elusum", label: "MISS", color: "#666666", text: "#fff" },
        { type: "DURATION_HEAL", value: 7, duration: 2, moveName: "Redemptor's Veil", label: "+7🟢2", color: "#22c55e", text: "#fff" }
      ]
    },
    { id: "ophelia", displayId: "1008", name: "Ophelia", color: "#f43f5e", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "Tragic stageweaver who sacrifices nearby vitality to amplify cascading blasts and blooms restorative fields.",
      talentDesc: "The Actress's Fortune:<br>&nbsp;&nbsp;&nbsp;&nbsp;+1 outgoing damage for every +50% Healing Bonus.",
      ultDesc: "Deploys a 5-ball radius field for 3 turns with 6 flowers. Allies inside recover +2 HP after surviving damage or self-HP sacrifice.",
      ultName: "The Garden of Elsinore",
      ultChargeDesc: "Gains +1 ♦️ whenever Ophelia loses HP from any source (up to 5 ♦️).",
      extraDesc: "Stage Sacrifice: Consumes 1 HP from self &amp; each nearby teammate (if HP&gt;1) for +1 dmg per HP consumed. Blast splashes strictly to enemies (2 BLST and 5🟣4).<br>🎶 Re-spin: Spins the wheel again immediately after healing.",
      maxDiamonds: 5, abilityId: "ophelia", ultId: "ophelia",
      wheel: [
        { type: "BLAST_STRIKE", value: 2, blastDmg: 2, hasDrama: true, moveName: "The Tragic Performance", label: "2 BLST", color: "#ffffff", text: "#111" },
        { type: "MISS", moveName: "MISS", label: "MISS", color: "#666666", text: "#fff" },
        { type: "BLAST_STRIKE", value: 2, blastDmg: 2, hasDrama: true, moveName: "The Tragic Performance", label: "2 BLST", color: "#ffffff", text: "#111" },
        { type: "PURPLE_CHARGE", dmg: 5, blastDmg: 4, threshold: 4, hasDrama: true, moveName: "The Grand Finale", label: "5🟣4", color: "#a855f7", text: "#fff" },
        { type: "PURPLE_CHARGE", dmg: 5, blastDmg: 4, threshold: 4, hasDrama: true, moveName: "The Grand Finale", label: "5🟣4", color: "#a855f7", text: "#fff" },
        { type: "HEAL_RESPIN", value: 1, moveName: "Another Verse", label: "+1HP 🎶", color: "#22c55e", text: "#fff" }
      ]
    },
    { id: "ignius", displayId: "1009", name: "Ignius", color: "#f97316", baseHp: 10, baseAtk: 10, defaultItems: [],
      description: "Japanese fire warrior who scales damage at low HP, builds 🎇 spark charges, and rides or commands fire dragons.",
      talentDesc: "Ember Wrath:<br>HP &lt; 70% deals 1.3× DMG, HP &lt; 40% deals 1.6× DMG, and HP &lt; 10% deals 2× DMG. Gain +1 ♦️ on miss.",
      ultDesc: "&nbsp;&nbsp;&nbsp;&nbsp;Costs 1 ♦️ (Max 2 ♦️). Summons a 4-HP Fire Dragon to ride (blocks HP damage until dragon HP hits 0, +33% speed &amp; levitates over water, +1 DMG FuA when dealing DMG).<br>&nbsp;&nbsp;&nbsp;&nbsp;If already riding, extra dragons fly in the sky and auto-mount when your current dragon falls.",
      ultName: "Tapestry of Golden Flames",
      ultChargeDesc: "Max 2 ♦️. Costs 1 ♦️ per dragon summon; gains +1 ♦️ whenever Ignius misses.",
      extraDesc: "🎇 Fire Spark: Gains +1 bonus DMG each time the wheel spins without landing 🎇; resets to 0 when 🎇 lands.",
      maxDiamonds: 2, abilityId: "ignius", ultId: "ignius",
      wheel: [
        { type: "FIRE_FLAT", value: 3, moveName: "Crimson Slash", label: "3", color: "#ffffff", text: "#111" },
        { type: "FIRE_FLAT", value: 3, moveName: "Ember Cut", label: "3", color: "#ffffff", text: "#111" },
        { type: "MISS", moveName: "Ash Whiff", label: "MISS", color: "#666666", text: "#fff" },
        { type: "RECOIL_FLAT", value: 4, recoil: 1, moveName: "Hellfire Cleave", label: "4 (-1HP)", color: "#ef4444", text: "#fff" },
        { type: "FIRE_SPARK", value: 1, moveName: "Pyre Spark", label: "1 🎇", color: "#f97316", text: "#fff" },
        { type: "RECOIL_FLAT", value: 4, recoil: 1, moveName: "Blaze Reprisal", label: "4 (-1HP)", color: "#ef4444", text: "#fff" }
      ]
    }
  ];

  const BEHAVIORS = [
    { id: "kill_thief", name: "Kill Thief", icon: "🗡️", color: "#ef4444", description: "Hunts lowest-HP foes, saves Ult to secure KOs, uses Gadgets when low HP (always at critical HP).", targetPriority: "lowest_hp", aimSpread: 0.03, ultPolicy: "kill_secure", gadgetPolicy: "low_hp" },
    { id: "noob", name: "Noob", icon: "🥴", color: "#a3a3a3", description: "Charges nearest foe, fires Ult immediately, uses Gadgets randomly (always at critical HP).", targetPriority: "closest", aimSpread: 0.14, ultPolicy: "immediate", gadgetPolicy: "random" },
    { id: "strategist", name: "Strategist", icon: "🧠", color: "#38bdf8", description: "Targets isolated/clear-LOS foes, times Ult & team Bonfires tactically (always at critical HP).", targetPriority: "smart", aimSpread: 0.02, ultPolicy: "tactical", gadgetPolicy: "conditional" },
    { id: "punisher", name: "Punisher", icon: "⚔️", color: "#f59e0b", description: "Retaliates against last attacker with immediate Ult and low-HP sustain (always at critical HP).", targetPriority: "revenge", aimSpread: 0.04, ultPolicy: "immediate", gadgetPolicy: "low_hp" },
    { id: "targeter", name: "Targeter", icon: "🎯", color: "#ec4899", description: "Locks onto one enemy until KO with tactical Ult and low-HP sustain (always at critical HP).", targetPriority: "locked", aimSpread: 0.02, ultPolicy: "tactical", gadgetPolicy: "low_hp" },
    { id: "pro", name: "Pro", icon: "🏆", color: "#10b981", description: "Elite pathfinding, optimal Medickit/Bonfire thresholds, and tactical Ult timing (always at critical HP).", targetPriority: "lowest_hp", aimSpread: 0.015, ultPolicy: "tactical", gadgetPolicy: "pro" }
  ];
  function getBehavior(ball) { return BEHAVIORS.find(b => b.id === ball.behaviorId) || BEHAVIORS[0]; }
  function assignRandomBehavior(ball) { ball.behaviorId = BEHAVIORS[Math.floor(Math.random() * BEHAVIORS.length)].id; }
  function getWheel(ball) { if (!ball) return []; return ball.customWheel || (ball.character ? ball.character.wheel : []); }
  function getActiveGreenCharge(ball) {
    if (!ball || !ball.durationProgress) return null;
    for (const key in ball.durationProgress) {
      const cur = ball.durationProgress[key] || 0;
      if (cur > 0) {
        const parts = key.split("_");
        const threshold = Math.max(1, parseInt(parts[1], 10) || 2);
        const healVal = parseInt(parts[2], 10) || 7;
        return { key, current: cur, threshold, healVal };
      }
    }
    return null;
  }
  function rollCritFor(ball) { if (!ball || !(ball instanceof Ball)) return; ball.critThisTurn = Math.random() < (ball.critChance || 1 / 6); }

  let fireDragons = [];
  let activeSkyDragonStrikes = [];
  let dragonDeathAnims = [];
  let dragonDiveAnims = [];
  let activeSkyDragonFireballs = [];
  const IGNIS_DRAGON_DESIGNS = [
    { id: "wyvern_pyre",   name: "1. 🔥 Cinder Wyvern",    body: "#ea580c", belly: "#fde047", wing: "#fb923c", crest: "#ef4444", horn: "#fef08a", emoji: "🐉" },
    { id: "inferno_drake", name: "2. 🌋 Magma Drake",      body: "#dc2626", belly: "#fdba74", wing: "#f97316", crest: "#fef08a", horn: "#ffffff", emoji: "🔥" },
    { id: "solar_serpent", name: "3. ☀️ Solar Serpent",    body: "#f59e0b", belly: "#fef9c3", wing: "#fde047", crest: "#f97316", horn: "#fffbeb", emoji: "🐲" },
    { id: "hellfire_lord", name: "4. 🎇 Hellfire Sovereign", body: "#b91c1c", belly: "#fda4af", wing: "#f43f5e", crest: "#ffd700", horn: "#fde047", emoji: "💥" }
  ];

  // Environment / Sumi-e Engine Fire Dragon Drawer (used for Riding Mount, Sky Flying, Environment Codex & Animation Engine)
  function drawSumiFireDragon(c, opts = {}) {
    const design = opts.design || IGNIS_DRAGON_DESIGNS[0];
    const simTime = opts.simTime !== undefined ? opts.simTime : coveEnv.simTime;
    const mode = opts.mode || "RIDE"; // "RIDE" | "SKY" | "PREVIEW"
    const facing = opts.facing || 0;
    const isMoving = Boolean(opts.isMoving);
    const hp = opts.hp !== undefined ? opts.hp : 4;
    const maxHp = opts.maxHp || 4;
    const scale = opts.scale || 1.0;

    const dirX = Math.cos(facing) >= 0 ? 1 : -1;
    const wingSpeed = mode === "SKY" ? 11.5 : (isMoving ? 9.5 : 6.2);
    const wingFlap = Math.sin(simTime * wingSpeed);
    const hoverBob = mode === "SKY"
      ? Math.sin(simTime * 3.8) * 9 - 22
      : (mode === "RIDE" ? Math.sin(simTime * 5.2) * 5 - 10 : Math.sin(simTime * 4.5) * 4 - 6);
    const tailWave = Math.sin(simTime * 7.5) * 0.35;
    const emberFlicker = 0.75 + 0.25 * Math.sin(simTime * 16);

    c.save();
    c.scale(scale, scale);

    // 1. Ground Shadow directly beneath the airborne dragon (over both land and water)
    const shadowScale = mode === "SKY" ? 0.72 : 1.0;
    const shadowAlpha = mode === "SKY" ? 0.22 : 0.30;
    c.fillStyle = `rgba(12, 22, 26, ${shadowAlpha})`;
    c.beginPath();
    c.ellipse(0, 6, 22 * shadowScale, 8.5 * shadowScale, 0, 0, Math.PI * 2);
    c.fill();

    // Subtle heat-ripple ring on water/ground directly below hovering dragon
    c.strokeStyle = `rgba(251, 146, 60, ${(0.28 * emberFlicker).toFixed(3)})`;
    c.lineWidth = 1.4;
    c.beginPath();
    c.ellipse(0, 5, 18 + Math.sin(simTime * 4) * 3, 6.5, 0, 0, Math.PI * 2);
    c.stroke();

    // Elevate dragon body into airborne hover / flight altitude
    c.translate(0, hoverBob);

    c.save();
    c.scale(dirX, 1);

    // 2. Back Wing (articulated fire-energy wing behind torso)
    c.save();
    c.translate(-2, -13);
    c.rotate(-0.35 + wingFlap * 0.55);
    c.fillStyle = design.crest;
    c.strokeStyle = "#14181d";
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-12, -18 - wingFlap * 6, -24, -10 - wingFlap * 9);
    c.quadraticCurveTo(-15, -4, -11, 2);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();

    // 3. Blazing Serpent Tail with Flame Tip
    c.save();
    c.translate(-13, -9);
    c.rotate(-0.2 + tailWave);
    c.fillStyle = design.body;
    c.strokeStyle = "#14181d";
    c.lineWidth = 2.0;
    c.beginPath();
    c.moveTo(0, -3);
    c.quadraticCurveTo(-12, -8 + Math.sin(simTime * 8) * 4, -22, -2);
    c.quadraticCurveTo(-12, 5, 0, 3);
    c.closePath();
    c.fill();
    c.stroke();

    // Flame plume at tail tip
    c.fillStyle = design.wing;
    c.beginPath();
    c.ellipse(-24, -2, 5.5 * emberFlicker, 3.0, tailWave, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // 4. Tucked Airborne Claws (hind & fore talons)
    c.strokeStyle = "#14181d";
    c.lineWidth = 2.4;
    c.lineCap = "round";
    const clawKick = Math.sin(simTime * 6) * 1.8;
    c.beginPath();
    c.moveTo(-6, -5); c.lineTo(-9 - clawKick, 0);
    c.moveTo(6, -5);  c.lineTo(8 + clawKick, 0);
    c.stroke();

    // 5. Muscular Fire-Energy Dragon Torso & Glowing Belly Scales
    c.fillStyle = design.body;
    c.strokeStyle = "#14181d";
    c.lineWidth = 2.2;
    c.beginPath();
    c.ellipse(0, -10, 15.5, 8.2, -0.08, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Glowing molten belly
    c.fillStyle = design.belly;
    c.beginPath();
    c.ellipse(1.5, -7.2, 11.2, 4.0, -0.05, 0, Math.PI);
    c.fill();

    // Dorsal fire-crest spikes along neck/back
    c.fillStyle = design.crest;
    for (let sp = -8; sp <= 4; sp += 4) {
      c.beginPath();
      c.moveTo(sp - 2, -17);
      c.lineTo(sp, -22 - emberFlicker * 2);
      c.lineTo(sp + 2, -17);
      c.closePath();
      c.fill();
    }

    // 6. Neck, Horned Dragon Head, Snout & Ember Breath
    const hx = 14.5;
    const hy = -17.5;
    c.fillStyle = design.body;
    c.strokeStyle = "#14181d";
    c.lineWidth = 2.1;

    // Swept-back golden dragon horns
    c.fillStyle = design.horn;
    c.beginPath();
    c.moveTo(hx - 2, hy - 4);
    c.lineTo(hx - 10, hy - 13);
    c.lineTo(hx + 1, hy - 6);
    c.closePath();
    c.fill();
    c.stroke();

    // Head & upper jaw
    c.fillStyle = design.body;
    c.beginPath();
    c.arc(hx, hy, 6.8, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.beginPath();
    c.moveTo(hx + 4, hy - 3.2);
    c.lineTo(hx + 14.5, hy - 1.2);
    c.lineTo(hx + 13.5, hy + 2.8);
    c.lineTo(hx + 3.5, hy + 3.5);
    c.closePath();
    c.fill();
    c.stroke();

    // Glowing golden dragon eye
    c.fillStyle = "#fef08a";
    c.beginPath();
    c.arc(hx + 2.8, hy - 1.5, 1.6, 0, Math.PI * 2);
    c.fill();

    // Flickering fire-breath spark at snout
    c.fillStyle = design.wing;
    c.beginPath();
    c.ellipse(hx + 17.5, hy + 0.5, 4.2 * emberFlicker, 2.0, 0, 0, Math.PI * 2);
    c.fill();

    // 7. Foreground Articulated Fire Wing
    c.save();
    c.translate(-1, -12);
    c.rotate(0.25 - wingFlap * 0.65);
    c.fillStyle = design.wing;
    c.strokeStyle = "#14181d";
    c.lineWidth = 2.0;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-10, -20 + wingFlap * 8, -26, -12 + wingFlap * 11);
    c.quadraticCurveTo(-18, -3, -13, 3);
    c.quadraticCurveTo(-6, 1, 0, 0);
    c.closePath();
    c.fill();
    c.stroke();

    // Inner bright flame membrane highlight
    c.fillStyle = design.belly;
    c.beginPath();
    c.ellipse(-11, -7 + wingFlap * 4, 6.5, 2.4, -0.35, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.restore();

    // 8. Dragon HP / Status Pill when active in combat
    if (opts.showHpBadge) {
      c.font = "bold 8px sans-serif";
      const label = mode === "SKY" ? `🐉 SKY` : `🐉 ${hp}/${maxHp}`;
      const pw = Math.max(36, Math.ceil(c.measureText(label).width + 10));
      c.fillStyle = "rgba(15, 23, 42, 0.86)";
      drawRoundedRectPath(c, -pw * 0.5, 9, pw, 12, 6);
      c.fill();
      c.strokeStyle = design.body;
      c.lineWidth = 1.2;
      c.stroke();
      c.fillStyle = "#fde047";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(label, 0, 15);
    }

    c.restore();
  }

  function getIgniusHpMult(ball) {
    if (!ball || !ball.character || ball.character.id !== "ignius" || ball.maxHp <= 0) return 1.0;
    const ratio = ball.hp / ball.maxHp;
    if (ratio < 0.10) return 2.0;
    if (ratio < 0.40) return 1.6;
    if (ratio < 0.70) return 1.3;
    return 1.0;
  }

  function summonOrRideFireDragon(ignius) {
    if (!ignius) return;
    if (!ignius.abilityState) ignius.abilityState = {};
    const designIdx = Math.floor(Math.random() * IGNIS_DRAGON_DESIGNS.length);
    const design = IGNIS_DRAGON_DESIGNS[designIdx];
    ignius.abilityState.dragonCount = (ignius.abilityState.dragonCount || 0) + 1;

    if (!ignius.abilityState.ridingDragon || ignius.abilityState.ridingDragon.hp <= 0) {
      ignius.abilityState.ridingDragon = { hp: 4, maxHp: 4, design, levitatePhase: 0, fuaUsedThisAction: false };
      ignius.swimBlend = 0;
      ignius.submersionRatio = 0;
      spawnHitFX(ignius.x, ignius.y, "BUFF", "🐉 RIDING (4 HP)!", "#f97316", true);
      flashAbility("🐉 Dragon Mount!");
      logEvent(`🐉 ${ignius.name} mounts a 4-HP Fire Dragon!`);
    } else {
      const skyD = {
        id: "sky_dragon_" + Date.now() + "_" + Math.floor(Math.random() * 999),
        owner: ignius,
        team: ignius.team,
        name: "Sky Dragon",
        hp: 4,
        maxHp: 4,
        x: ignius.x + (Math.random() - 0.5) * 140,
        y: ignius.y - 90,
        facing: ignius.facing || 0,
        design,
        phase: Math.random() * Math.PI * 2
      };
      fireDragons.push(skyD);
      rebuildTurnQueue();
      spawnHitFX(ignius.x, ignius.y, "BUFF", "🐉 SKY DRAGON!", "#fb923c", true);
      flashAbility("🐉 Dragon in Sky!");
      logEvent(`🐉 ${ignius.name} sent a Fire Dragon into the sky!`);
    }
  }

  function autoMountSkyDragonIfNeeded(ignius) {
    if (!ignius || !ignius.character || ignius.character.id !== "ignius" || ignius.hp <= 0) return;
    if (!ignius.abilityState) ignius.abilityState = {};
    const rd = ignius.abilityState.ridingDragon;
    if (rd && rd.hp > 0) return;
    const skyIdx = fireDragons.findIndex(d => d.owner === ignius && d.hp > 0);
    if (skyIdx >= 0) {
      const mounted = fireDragons.splice(skyIdx, 1)[0];
      spawnDragonDiveAnimation(mounted.x, mounted.y, ignius, mounted.design || IGNIS_DRAGON_DESIGNS[0]);
      ignius.abilityState.ridingDragon = {
        hp: 4,
        maxHp: 4,
        design: mounted.design || IGNIS_DRAGON_DESIGNS[0],
        levitatePhase: 0,
        fuaUsedThisAction: false,
        diveFadeIn: 1.0
      };
      ignius.swimBlend = 0;
      ignius.submersionRatio = 0;
      rebuildTurnQueue();
      spawnHitFX(ignius.x, ignius.y, "BUFF", "🐉 AUTO-MOUNT!", "#f97316", true);
      flashAbility("🐉 Mounted Sky Dragon!");
      logEvent(`🐉 ${ignius.name} automatically mounted a Sky Dragon!`);
    } else {
      ignius.abilityState.ridingDragon = null;
    }
  }

  function triggerDragonFuAIfRiding(ignius, primaryTarget) {
    if (!ignius || !ignius.character || ignius.character.id !== "ignius") return;
    if (!ignius.abilityState || !ignius.abilityState.ridingDragon || ignius.abilityState.ridingDragon.hp <= 0) return;
    if (ignius.abilityState.ridingDragon.fuaUsedThisAction) return;
    const candidates = balls.filter(b => b && b.hp > 0 && b !== ignius && b.team !== ignius.team);
    const target = (primaryTarget && primaryTarget.hp > 0 && primaryTarget.team !== ignius.team) ? primaryTarget : candidates[0];
    if (!target) return;
    ignius.abilityState.ridingDragon.fuaUsedThisAction = true;
    const fuaDmg = 1;
    damageBall(target, fuaDmg);
    markHit(target, ignius.slotKey);
    if (matchStats && matchStats[ignius.slotKey]) matchStats[ignius.slotKey].totalDmg += fuaDmg;
    spawnMinorMoveFX(target.x, target.y, "SLASH", "#f97316");
    spawnHitFX(target.x, target.y, "SPARKS", `-${fuaDmg} 🐉`, "#fb923c", true);
    flashAbility("🐉 Dragon FuA -1!");
    logEvent(`🐉 ${ignius.name}'s Dragon unleashed FuA (-${fuaDmg} DMG) on ${target.name}!`);
    updateUI();
  }

  function spawnDragonDeathAnimation(x, y, facing, design) {
    const dObj = design || IGNIS_DRAGON_DESIGNS[0];
    const embers = [];
    for (let i = 0; i < 28; i++) {
      const ang = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.35;
      const spd = 45 + Math.random() * 115;
      embers.push({
        x,
        y: y - 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 3 + Math.random() * 4.5,
        color: i % 3 === 0 ? "#fef08a" : (i % 2 === 0 ? dObj.wing : dObj.body)
      });
    }
    dragonDeathAnims.push({
      x,
      y,
      facing,
      design: dObj,
      timer: 0,
      dur: 0.95,
      embers
    });
  }

  function spawnDragonDiveAnimation(startX, startY, rider, design) {
    if (!rider) return;
    dragonDiveAnims.push({
      startX,
      startY: startY - 36,
      rider,
      design: design || IGNIS_DRAGON_DESIGNS[0],
      timer: 0,
      dur: 0.78,
      trail: []
    });
  }

  function spawnSkyDragonGroundStrikeFX(cx, cy, radius, design) {
    activeSkyDragonStrikes.push({
      x: cx,
      y: cy,
      radius,
      color: (design && design.body) || "#f97316",
      timer: 0,
      dur: 1.05
    });
  }

  function performSkyDragonTurn(skyD) {
    if (!skyD || skyD.hp <= 0) { advanceTurn(); return; }
    const cx = 140 + Math.random() * Math.max(200, WORLD.width - 280);
    const cy = 140 + Math.random() * Math.max(200, WORLD.height - 280);
    const radius = 18 * 5 * 5; // 5*5 ball radius area
    skyD.facing = Math.atan2(cy - skyD.y, cx - skyD.x);
    skyD.attackMode = true;
    skyD.targetX = cx;
    skyD.targetY = cy;

    // Follow Sky Dragon POV in slow-motion as it unleashes its aerial fireball
    if (!camera.isOverview) {
      camera.isManualPan = false;
      camera.focusOn(skyD.x, skyD.y, Math.min(1.05, DEFAULT_ARENA_ZOOM + 0.16));
    }
    flashAbility("🐉 Sky Dragon Fireball!");
    AudioEngine.playUlt();

    activeSkyDragonFireballs.push({
      skyD,
      startX: skyD.x,
      startY: skyD.y - 24,
      targetX: cx,
      targetY: cy,
      radius,
      design: skyD.design || IGNIS_DRAGON_DESIGNS[0],
      timer: 0,
      dur: 1.45, // Slow-motion aerial fireball descent
      impacted: false,
      trail: []
    });
  }

  function drawSkyDragonsAndMounts(dt) {
    const stepDt = Math.min(dt || 0.016, 0.05);

    // 1. Seamless Dragon Death Animation (dispersing into rising golden/crimson fire embers)
    for (let i = dragonDeathAnims.length - 1; i >= 0; i--) {
      const dd = dragonDeathAnims[i];
      dd.timer += stepDt;
      if (dd.timer >= dd.dur) {
        dragonDeathAnims.splice(i, 1);
        continue;
      }
      const p = dd.timer / dd.dur;
      const alpha = Math.max(0, 1 - p);

      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.translate(dd.x, dd.y - p * 18);
      ctx.scale(1 + p * 0.25, Math.max(0.25, 1 - p * 0.55));
      drawSumiFireDragon(ctx, {
        design: dd.design,
        simTime: coveEnv.simTime + p * 2,
        mode: "RIDE",
        facing: dd.facing,
        isMoving: false,
        scale: 1.12,
        showHpBadge: false
      });
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = alpha;
      dd.embers.forEach(em => {
        em.x += em.vx * stepDt;
        em.y += em.vy * stepDt;
        em.vy -= 35 * stepDt;
        ctx.fillStyle = em.color;
        ctx.beginPath();
        ctx.arc(em.x, em.y, em.size * (1 - p * 0.5), 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // 2. Seamless Dragon Dive Animation when a Sky Dragon descends to be mounted
    for (let i = dragonDiveAnims.length - 1; i >= 0; i--) {
      const dv = dragonDiveAnims[i];
      dv.timer += stepDt;
      if (dv.timer >= dv.dur || !dv.rider || dv.rider.hp <= 0) {
        dragonDiveAnims.splice(i, 1);
        continue;
      }
      const t = dv.timer / dv.dur;
      const ease = 1 - Math.pow(1 - t, 3);
      const curX = dv.startX + (dv.rider.x - dv.startX) * ease;
      const arcLift = Math.sin(t * Math.PI) * -42;
      const curY = dv.startY + (dv.rider.y - dv.startY) * ease + arcLift;
      const diveFacing = Math.atan2(dv.rider.y - curY, dv.rider.x - curX);

      dv.trail.push({ x: curX, y: curY });
      if (dv.trail.length > 10) dv.trail.shift();

      dv.trail.forEach((pt, idx) => {
        const frac = (idx + 1) / dv.trail.length;
        ctx.save();
        ctx.globalAlpha = frac * 0.35 * (1 - t * 0.5);
        ctx.fillStyle = dv.design.wing;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 12, 12 * frac, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      ctx.save();
      ctx.translate(curX, curY);
      drawSumiFireDragon(ctx, {
        design: dv.design,
        simTime: coveEnv.simTime * 1.4,
        mode: "SKY",
        facing: diveFacing,
        isMoving: true,
        scale: 1.05 + 0.07 * ease,
        showHpBadge: false
      });
      ctx.restore();
    }

    // 3. Slow-Motion Sky Dragon Fireball & Dragon POV Camera Tracking
    for (let i = activeSkyDragonFireballs.length - 1; i >= 0; i--) {
      const fb = activeSkyDragonFireballs[i];
      fb.timer += stepDt;
      const p = Math.min(1, fb.timer / fb.dur);
      // Smooth slow-motion descent curve
      const ease = p * p * (3 - 2 * p);
      const curX = fb.startX + (fb.targetX - fb.startX) * ease;
      const curY = fb.startY + (fb.targetY - fb.startY) * ease;

      // Keep camera POV locked onto the dragon & descending slow-mo fireball
      if (!camera.isOverview) {
        camera.isManualPan = false;
        camera.focusOn(curX, curY, Math.min(1.05, DEFAULT_ARENA_ZOOM + 0.16));
      }

      // Telegraph flashing target circle on the ground beneath the incoming fireball
      const telegraphFlash = 0.5 + 0.5 * Math.sin(fb.timer * 26);
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.35 * p * telegraphFlash;
      ctx.strokeStyle = telegraphFlash > 0.5 ? "#fef08a" : "#f97316";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(fb.targetX, fb.targetY, fb.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Blazing slow-motion fireball trail & core
      fb.trail.push({ x: curX, y: curY });
      if (fb.trail.length > 14) fb.trail.shift();
      fb.trail.forEach((pt, idx) => {
        const frac = (idx + 1) / fb.trail.length;
        ctx.save();
        ctx.globalAlpha = frac * 0.65;
        ctx.fillStyle = idx % 2 === 0 ? "#f97316" : "#fde047";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 16 * frac, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      ctx.save();
      ctx.translate(curX, curY);
      const fireGrad = ctx.createRadialGradient(0, 0, 3, 0, 0, 22);
      fireGrad.addColorStop(0, "#ffffff");
      fireGrad.addColorStop(0.4, "#fef08a");
      fireGrad.addColorStop(0.8, "#f97316");
      fireGrad.addColorStop(1, "rgba(220, 38, 38, 0)");
      ctx.fillStyle = fireGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (p >= 1 && !fb.impacted) {
        fb.impacted = true;
        if (fb.skyD) {
          fb.skyD.attackMode = false;
          fb.skyD.x = fb.targetX;
          fb.skyD.y = fb.targetY - 46;
        }
        spawnSkyDragonGroundStrikeFX(fb.targetX, fb.targetY, fb.radius, fb.design);
        spawnMinorMoveFX(fb.targetX, fb.targetY, "BLAST", "#f97316");
        screenShake = 11;
        AudioEngine.playHit();
        logEvent(`🐉 Sky Dragon fireball struck (${Math.round(fb.targetX)}, ${Math.round(fb.targetY)}) for 3 DMG!`);
        balls.forEach(b => {
          if (!b || b.hp <= 0) return;
          if (Math.hypot(b.x - fb.targetX, b.y - fb.targetY) <= fb.radius) {
            damageBall(b, 3);
            markHit(b, fb.skyD && fb.skyD.owner ? fb.skyD.owner.slotKey : "sky_dragon");
            spawnHitFX(b.x, b.y, "SPARKS", "-3 🔥", "#f97316", true);
          }
        });
        updateUI();
        activeSkyDragonFireballs.splice(i, 1);
        if (!fb.isPreview && !checkGameOver()) {
          setTimeout(() => { if (gameState === "PLAYING") advanceTurn(); }, 750);
        }
      }
    }

    // 4. Flashing ground strike circles from Sky Dragon aerial attacks
    for (let i = activeSkyDragonStrikes.length - 1; i >= 0; i--) {
      const st = activeSkyDragonStrikes[i];
      st.timer += stepDt;
      if (st.timer >= st.dur) {
        activeSkyDragonStrikes.splice(i, 1);
        continue;
      }
      const p = st.timer / st.dur;
      const flash = 0.5 + 0.5 * Math.sin(st.timer * 34);
      const fade = Math.max(0, 1 - p);

      ctx.save();
      ctx.globalAlpha = fade * (0.45 + 0.45 * flash);
      const grad = ctx.createRadialGradient(st.x, st.y, 10, st.x, st.y, st.radius);
      grad.addColorStop(0, "rgba(254, 240, 138, 0.55)");
      grad.addColorStop(0.55, "rgba(249, 115, 22, 0.35)");
      grad.addColorStop(1, "rgba(220, 38, 38, 0.04)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = flash > 0.5 ? "#fef08a" : "#ef4444";
      ctx.lineWidth = 4.0 * (1 - p * 0.4);
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.radius * (0.85 + 0.15 * p), 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.radius * 0.65, -st.timer * 3, -st.timer * 3 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 5. Sky Dragons flying high across the Cove battlefield
    fireDragons.forEach(d => {
      if (d.hp <= 0) return;
      d.phase = (d.phase || 0) + stepDt * 1.6;
      const orbitX = d.attackMode ? 0 : Math.cos(d.phase) * 28;
      const orbitY = d.attackMode ? 0 : Math.sin(d.phase * 1.4) * 14;
      if (!d.attackMode) {
        d.facing = Math.atan2(Math.cos(d.phase * 1.4) * 14, -Math.sin(d.phase) * 28);
      }
      ctx.save();
      ctx.translate(d.x + orbitX, d.y + orbitY);
      drawSumiFireDragon(ctx, {
        design: d.design,
        simTime: coveEnv.simTime,
        mode: "SKY",
        facing: d.facing,
        isMoving: true,
        hp: d.hp,
        maxHp: d.maxHp,
        scale: 1.05,
        showHpBadge: true
      });
      ctx.restore();
    });
  }

  // ============================================================
  // WOLF SUMMON CLASS
  // ============================================================

  // ============================================================
  // HOSTILE MOB: GOBLIN (Environment Engine Drawer + AI + Wheel)
  // ============================================================
  let goblins = [];
  const GOBLIN_WHEEL = [
    { type: "MULTI_HIT", value: 1, moveName: "Club Flurry", label: "1×", color: "#f97316", text: "#fff" },
    { type: "MULTI_HIT", value: 1, moveName: "Club Flurry", label: "1×", color: "#f97316", text: "#fff" },
    { type: "FLAT", value: 2, moveName: "Heavy Smash", label: "2", color: "#ffffff", text: "#111" },
    { type: "MISS", moveName: "Clumsy Swing", label: "MISS", color: "#666666", text: "#fff" },
    { type: "FLAT", value: 1, moveName: "Club Bonk", label: "1", color: "#ffffff", text: "#111" },
    { type: "GOBLIN_REINFORCE", value: 1, moveName: "War Horn", label: "+1🔸", color: "#eab308", text: "#111" }
  ];

  function drawSumiGoblin(c, opts = {}) {
    const simTime = opts.simTime !== undefined ? opts.simTime : coveEnv.simTime;
    const facing = opts.facing || 0;
    const isMoving = Boolean(opts.isMoving);
    const swingP = opts.swingProgress || 0;
    const scale = opts.scale || 1.0;
    const dirX = Math.cos(facing) >= 0 ? 1 : -1;
    const gait = isMoving ? Math.sin(simTime * 11) * 4.2 : 0;
    const bobY = isMoving ? -Math.abs(Math.sin(simTime * 11)) * 2.2 : Math.sin(simTime * 3.2) * 0.7;

    c.save();
    c.scale(scale, scale);
    c.translate(0, bobY);

    c.fillStyle = "rgba(12, 22, 26, 0.28)";
    c.beginPath();
    c.ellipse(0, 3 - bobY, 12, 4.8, 0, 0, Math.PI * 2);
    c.fill();

    c.save();
    c.scale(dirX, 1);

    c.strokeStyle = "#14181d";
    c.lineWidth = 3.2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-3.2, -10); c.lineTo(-4.2 - gait, -1);
    c.moveTo(3.2, -10);  c.lineTo(4.2 + gait, -1);
    c.stroke();

    c.fillStyle = "#65a30d";
    c.strokeStyle = "#14181d";
    c.lineWidth = 2.2;
    c.beginPath();
    c.ellipse(0, -15, 7.5, 7.2, 0.12, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = "#78350f";
    c.fillRect(-6.8, -12.5, 13.6, 4.2);

    c.strokeStyle = "#14181d";
    c.lineWidth = 3.0;
    c.beginPath();
    c.moveTo(-5.5, -18); c.lineTo(-9.5, -12 + gait * 0.4);
    c.stroke();

    const hx = 2.0, hy = -26.5;
    c.fillStyle = "#65a30d";
    c.strokeStyle = "#14181d";
    c.lineWidth = 2.1;

    c.beginPath();
    c.moveTo(hx - 6, hy - 1); c.lineTo(hx - 15, hy - 5.5); c.lineTo(hx - 5, hy + 2.5);
    c.closePath(); c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(hx + 5, hy - 1); c.lineTo(hx + 14, hy - 5); c.lineTo(hx + 5, hy + 2.5);
    c.closePath(); c.fill(); c.stroke();

    c.beginPath();
    c.arc(hx, hy, 7.2, 0, Math.PI * 2);
    c.fill(); c.stroke();

    c.fillStyle = "#fde047";
    c.beginPath();
    c.arc(hx + 1.8, hy - 0.8, 1.5, 0, Math.PI * 2);
    c.arc(hx + 5.0, hy - 0.8, 1.5, 0, Math.PI * 2);
    c.fill();

    const clubAngle = swingP > 0 ? (-1.2 + Math.sin(swingP * Math.PI) * 2.5) : (-0.35 + Math.sin(simTime * 4) * 0.12);
    c.save();
    c.translate(5.5, -17);
    c.rotate(clubAngle);
    c.strokeStyle = "#14181d";
    c.lineWidth = 3.0;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(5.5, 2.5); c.stroke();

    c.fillStyle = "#92400e";
    c.strokeStyle = "#14181d";
    c.lineWidth = 1.9;
    c.beginPath();
    c.moveTo(4.5, 2.5);
    c.lineTo(14, -9.5);
    c.quadraticCurveTo(18.5, -12, 17, -6);
    c.lineTo(7, 4.5);
    c.closePath();
    c.fill(); c.stroke();

    c.fillStyle = "#cbd5e1";
    c.beginPath();
    c.arc(14.5, -9, 1.4, 0, Math.PI * 2);
    c.arc(16.8, -6.5, 1.4, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.restore();
    c.restore();
  }

  class Goblin {
    constructor(x, y) {
      this.x = x; this.y = y;
      this.radius = 16;
      this.hp = 3; this.maxHp = 3;
      this.atkMultiplier = 1.0; this.flatAtkBonus = 0;
      this.isGoblin = true;
      this.team = "HOSTILE";
      this.name = "Goblin";
      this.color = "#84cc16";
      this.slotKey = "goblin_" + Math.floor(Math.random() * 100000);
      this.character = { id: "goblin", name: "Goblin", wheel: GOBLIN_WHEEL };
      this.customWheel = GOBLIN_WHEEL;
      this.aggroRadius = 180;
      this.reinforceCharges = 0;
      this.vx = 0; this.vy = 0;
      this.facing = Math.random() * Math.PI * 2;
      this.isAttacking = false;
      this.targetBall = null;
      this.swingTimer = 0;
      this.abilityState = {};
      this.poisonStacks = [];
      this.items = [];
      this.shieldPoints = 0; this.maxShieldPoints = 0;
      this.chargeShield = 0; this.shield = false;
      this.defUpTurns = 0; this.defDownTurns = 0; this.defBroken = false;
      this.critThisTurn = false; this.critChance = 1 / 6;
    }
    update(dt) {
      const stepDt = Math.min(dt || 0.016, 0.05);
      if (this.hp <= 0 || gameState !== "PLAYING") return;
      if (this.swingTimer > 0) this.swingTimer = Math.max(0, this.swingTimer - stepDt);
      if (!this.isAttacking) return;
      if (!this.targetBall || this.targetBall.hp <= 0) {
        this.isAttacking = false; this.vx = 0; this.vy = 0;
        if (gameState === "PLAYING") setTimeout(() => { if (gameState === "PLAYING") advanceTurn(); }, 400);
        return;
      }
      const dx = this.targetBall.x - this.x;
      const dy = this.targetBall.y - this.y;
      const dist = Math.hypot(dx, dy);
      this.facing = Math.atan2(dy, dx);
      if (dist <= this.radius + this.targetBall.radius + 6) {
        this.isAttacking = false; this.vx = 0; this.vy = 0;
        this.swingTimer = 0.45;
        canvasWheel.spin(this, this.targetBall);
        return;
      }
      const spd = 210;
      this.vx = (dx / dist) * spd;
      this.vy = (dy / dist) * spd;
      this.x += this.vx * stepDt;
      this.y += this.vy * stepDt;
      resolveCoveSolidCollisions(this);
    }
    draw() {
      if (this.hp <= 0) return;
      ctx.save();
      ctx.translate(this.x, this.y);
      const near = balls.some(b => b && b.hp > 0 && Math.hypot(b.x - this.x, b.y - this.y) <= this.aggroRadius);
      if (near) {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.28)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.arc(0, 0, this.aggroRadius, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      drawSumiGoblin(ctx, {
        simTime: coveEnv.simTime,
        facing: this.facing,
        isMoving: this.isAttacking,
        swingProgress: this.swingTimer > 0 ? (1 - this.swingTimer / 0.45) : 0,
        scale: 1.0
      });
      ctx.font = "bold 8px sans-serif";
      const lbl = `👺 ${this.hp}/${this.maxHp}` + (this.reinforceCharges > 0 ? ` 🔸${this.reinforceCharges}/3` : "");
      const pw = Math.max(40, Math.ceil(ctx.measureText(lbl).width + 10));
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      drawRoundedRectPath(ctx, -pw * 0.5, -45, pw, 12, 6);
      ctx.fill();
      ctx.strokeStyle = "#84cc16";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "#ecfccb";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lbl, 0, -39);
      ctx.restore();
    }
  }

  function spawnGoblinAt(x, y, announce = false) {
    const gx = Math.max(100, Math.min(WORLD.width - 120, x));
    const gy = Math.max(120, Math.min(WORLD.height - 120, y));
    const g = new Goblin(gx, gy);
    resolveCoveSolidCollisions(g);
    goblins.push(g);
    rebuildTurnQueue();
    if (announce) {
      spawnHitFX(g.x, g.y, "BUFF", "👺 REINFORCEMENT!", "#84cc16", true);
      flashAbility("👺 Goblin Reinforcement!");
      logEvent("👺 A Goblin reinforcement appeared!");
    }
    return g;
  }

  function spawnRandomGoblinsForMatch() {
    goblins = [];
    const count = Math.random() < 0.5 ? 1 : 2;
    for (let i = 0; i < count; i++) {
      let rx = 200 + Math.random() * (WORLD.width - 420);
      let ry = 240 + Math.random() * (WORLD.height - 480);
      spawnGoblinAt(rx, ry, false);
    }
  }

  function performGoblinTurn(gob) {
    if (!gob || gob.hp <= 0) { advanceTurn(); return; }
    const targets = balls.filter(b => b && b.hp > 0 && Math.hypot(b.x - gob.x, b.y - gob.y) <= gob.aggroRadius);
    if (targets.length === 0) {
      setStatus("👺 Goblin is lurking...");
      setTimeout(() => { if (gameState === "PLAYING") advanceTurn(); }, 350);
      return;
    }
    const nearest = targets.reduce((best, b) => Math.hypot(b.x - gob.x, b.y - gob.y) < Math.hypot(best.x - gob.x, best.y - gob.y) ? b : best, targets[0]);
    gob.isAttacking = true;
    gob.targetBall = nearest;
    setStatus(`👺 Goblin charges ${nearest.name}!`);
  }

  class Wolf {
    constructor(owner) {
      this.owner = owner;
      this.team = owner.team;
      this.x = owner.x + (Math.random() > 0.5 ? 34 : -34);
      this.y = owner.y + (Math.random() > 0.5 ? 34 : -34);
      this.radius = 15;
      this.hp = 3;
      this.maxHp = 3;
      this.isWolf = true;
      this.lastAttacker = null;
      this.name = "Wolf";
      this.slotKey = "wolf_" + Math.floor(Math.random() * 10000);
      this.color = "#7c3aed";
      this.vx = 0; this.vy = 0;
      this.facing = owner.facing || 0;
      this.gaitPhase = 0;
      this.isAttacking = false;
      this.targetBall = null;
      this.abilityState = {};
    }
    update(dt) {
      const stepDt = Math.min(dt || 0.016, 0.05);
      if (this.hp <= 0 || gameState !== "PLAYING") return;
      if (!this.isAttacking) {
        this.gaitPhase += stepDt * 2.2;
        if (this.owner && this.owner.hp > 0) {
          this.facing = Math.atan2(this.owner.y - this.y, this.owner.x - this.x);
        }
        return;
      }
      if (!this.targetBall || this.targetBall.hp <= 0) {
        this.isAttacking = false; this.vx = 0; this.vy = 0;
        if (gameState === "PLAYING") setTimeout(() => { if (gameState === "PLAYING") advanceTurn(); }, 400);
        return;
      }
      const dx = this.targetBall.x - this.x;
      const dy = this.targetBall.y - this.y;
      const dist = Math.hypot(dx, dy);
      this.facing = Math.atan2(dy, dx);
      if (dist <= this.radius + this.targetBall.radius + 4) {
        this.isAttacking = false; this.vx = 0; this.vy = 0;
        wolfDealDamage(this, this.targetBall);
        return;
      }
      const bath = getBathymetry(this.x, this.y);
      const spd = bath.depthCm > 2 ? 155 : 235;
      this.vx = (dx / dist) * spd;
      this.vy = (dy / dist) * spd;
      this.x += this.vx * stepDt;
      this.y += this.vy * stepDt;
      this.gaitPhase += stepDt * 14;
      if (bath.depthCm > 1 && Math.random() < stepDt * 8) {
        spawnCoveRipple(this.x, this.y + 3, 36, 0.65);
      }
      resolveCoveSolidCollisions(this);
    }
    draw() {
      if (this.hp <= 0) return;
      const bath = getBathymetry(this.x, this.y);
      const inWater = bath.depthCm > 6;
      const dirX = Math.cos(this.facing) >= 0 ? 1 : -1;
      const runAmp = this.isAttacking ? Math.sin(this.gaitPhase) * 4.5 : 0;
      const bounceY = this.isAttacking ? -Math.abs(Math.sin(this.gaitPhase)) * 2.5 : Math.sin(this.gaitPhase) * 0.5;
      const tailWag = Math.sin(coveEnv.simTime * 7 + this.gaitPhase) * 0.32;

      ctx.save();
      ctx.translate(this.x, this.y + bounceY);

      // Soft ground shadow
      if (!inWater) {
        ctx.fillStyle = "rgba(12, 22, 26, 0.28)";
        ctx.beginPath();
        ctx.ellipse(0, 3 - bounceY, 15, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.scale(dirX, 1);

      // Bushy Sumi-e Ink Tail
      ctx.save();
      ctx.translate(-11, -10);
      ctx.rotate(-0.45 + tailWag);
      ctx.fillStyle = "#3b3355";
      ctx.strokeStyle = "#14181d";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-8, -6, -13, -1);
      ctx.quadraticCurveTo(-7, 4, 0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Four Ink-Brush Legs (hidden beneath waterline when swimming)
      if (!inWater) {
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 3.0;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-7, -7); ctx.lineTo(-9 - runAmp, 0);
        ctx.moveTo(-4, -7); ctx.lineTo(-4 + runAmp * 0.7, 0);
        ctx.moveTo(6, -7);  ctx.lineTo(8 + runAmp, 0);
        ctx.moveTo(9, -7);  ctx.lineTo(7 - runAmp * 0.7, 0);
        ctx.stroke();
      }

      // Wolf Torso (charcoal-indigo fur with pale chest ruff)
      ctx.fillStyle = "#474066";
      ctx.strokeStyle = "#14181d";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, -10, 12.5, 6.8, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pale Silver-Lavender Chest Ruff & Spirit Collar
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.ellipse(7.5, -10.5, 5.5, 5.4, 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#a855f7";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(6, -15.5);
      ctx.lineTo(9.5, -6.5);
      ctx.stroke();

      // Wolf Head, Pointed Ears & Snout
      const hx = 11.5;
      const hy = -16.5;
      ctx.fillStyle = "#474066";
      ctx.strokeStyle = "#14181d";
      ctx.lineWidth = 2.1;

      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - 4);
      ctx.lineTo(hx - 6, hy - 12);
      ctx.lineTo(hx, hy - 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(hx - 1, hy - 4);
      ctx.lineTo(hx + 1, hy - 12.5);
      ctx.lineTo(hx + 4, hy - 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hx, hy, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.moveTo(hx + 4, hy - 2.2);
      ctx.lineTo(hx + 11.5, hy - 0.5);
      ctx.lineTo(hx + 11.0, hy + 2.5);
      ctx.lineTo(hx + 3.5, hy + 3.0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#14181d";
      ctx.beginPath();
      ctx.arc(hx + 11.2, hy - 0.2, 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(hx + 2.4, hy - 1.2, 1.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Water ripple ring when swimming
      if (inWater) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, -4, 15, 5.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  // ============================================================
  // SUMI-E INK-BRUSH FIGHTER BALL CLASS (Waypoint Walking & Swimming)
  // ============================================================
  class Ball {
    constructor(x, y, radius, color, name, team, slotKey, isCpu = false) {
      this.startX = x; this.startY = y; this.x = x; this.y = y;
      this.vx = 0; this.vy = 0;
      this.radius = radius; this.color = color; this.name = name;
      this.team = team; this.slotKey = slotKey; this.isCpu = isCpu;
      this.character = null; this.items = [];
      this.maxHp = 10; this.hp = 10; this.shieldPoints = 5; this.maxShieldPoints = 5;
      this.atkMultiplier = 1.0; this.flatAtkBonus = 0;
      this.chargingMove = null; this.poisonStacks = [];
      this.hitEffect = 0; this.floralBlessings = 0;
      this.ultCharge = 0; this.maxUltCharge = 3; this.blossomFieldTurns = 0;
      this.shield = false; this.defUpTurns = 0; this.defBroken = false; this.defDownTurns = 0;
      this.healBonusMultiplier = 1.0; this.hasBatteryReflect = false; this.batteryReflectPct = 0.5;
      this.extraDotTurns = 0; this.chargeThresholdReduction = 0;
      this.gadgets = [];
      this.hasUsedGadget = false;
      this.hasBandageMark = false;
      this.behaviorId = null;
      this.lastAttacker = null;
      this.lastHitTurn = 0;
      this.diamonds = 0;
      this.maxDiamonds = 0;
      this.abilityState = {};
      this.chargeShield = 0;
      this.wolf = null;
      this.critChance = 1 / 6;
      this.critThisTurn = false;
      this.customWheel = null;
      this.moonStacks = 0;
      this.bullStacks = 0;
      this.overflowTally = 0;
      this.durationProgress = {};
      this.tauntedBy = null;
      this.hasBandageMark = false;
      this.lockedTargetSlotKey = null;
      this.edictTurns = 0;
      this.sparkBonusDmg = 0;
      this.abilityState.ridingDragon = null;

      // Sumi-e gait & pull-to-target waypoint properties
      this.waypoints = [];
      this.facing = 0;
      this.gaitPhase = 0;
      this.swimPhase = 0;
      this.swimBlend = 0;
      this.submersionRatio = 0;
      this.lastStepHalfCycle = -1;
      this.footprintSide = 1;
      this.swimWakeTimer = 0;
      this.pendingAimEnd = null;
      this.passThroughSlotKey = null;
      this.hittingAnim = { timer: 0, dur: 0.42, angle: 0, style: "SLASH", tx: 0, ty: 0 };
      this.hitAnim = { timer: 0, dur: 0.38, angle: 0, style: "IMPACT" };
      this.chargeAnim = { timer: 0, dur: 0.65, color: "#a855f7", isCoin: false };
    }

    applyCharacter(c) {
      this.character = c;
      this.color = c.color;
      this.name = c.name;
      this.atkMultiplier = 1.0; this.flatAtkBonus = 0;
      this.chargingMove = null; this.poisonStacks = [];
      this.floralBlessings = (c.id === "mieyun") ? 1 : 0;
      this.ultCharge = 0; this.blossomFieldTurns = 0;
      this.shield = false; this.defUpTurns = 0; this.defBroken = false; this.defDownTurns = 0;
      this.lastAttacker = null; this.lastHitTurn = 0;
      this.diamonds = 0;
      this.abilityState = {};
      this.chargeShield = 0;
      this.wolf = null;
      this.maxDiamonds = c.maxDiamonds || 0;
      const loadoutIds = getLoadout(c.id);
      const itemObjs = loadoutIds.filter(id => id).map(id => ITEMS.find(it => it.id === id)).filter(Boolean);
      this.equipItems(itemObjs);
      this.critThisTurn = false;
      this.customWheel = null;
      this.moonStacks = 0;
      this.bullStacks = 0;
      this.overflowTally = 0;
      this.durationProgress = {};
      this.tauntedBy = null;
      this.edictTurns = 0;
      this.hp = this.maxHp;
    }

    reset() {
      this.x = this.startX; this.y = this.startY;
      this.vx = 0; this.vy = 0;
      this.waypoints = [];
      this.pendingAimEnd = null;
      this.passThroughSlotKey = null;
      this.hittingAnim = { timer: 0, dur: 0.42, angle: 0, style: "SLASH", tx: 0, ty: 0 };
      this.hitAnim = { timer: 0, dur: 0.38, angle: 0, style: "IMPACT" };
      this.chargeAnim = { timer: 0, dur: 0.65, color: "#a855f7", isCoin: false };
      this.swimBlend = 0;
      this.submersionRatio = 0;
      this.atkMultiplier = 1.0; this.flatAtkBonus = 0;
      this.chargingMove = null; this.poisonStacks = [];
      this.hitEffect = 0;
      this.floralBlessings = (this.character && this.character.id === "mieyun") ? 1 : 0;
      this.ultCharge = 0; this.blossomFieldTurns = 0;
      this.shield = false; this.defUpTurns = 0; this.defBroken = false; this.defDownTurns = 0;
      this.gadgets = ["medickit", "bonfire"];
      this.hasUsedGadget = false;
      this.diamonds = 0;
      this.abilityState = {};
      this.chargeShield = 0;
      this.wolf = null;
      this.critThisTurn = false;
      this.customWheel = null;
      this.moonStacks = 0;
      this.bullStacks = 0;
      this.overflowTally = 0;
      this.durationProgress = {};
      this.tauntedBy = null;
      this.edictTurns = 0;
      this.equipItems(this.items || []);
      this.hp = this.maxHp; this.shieldPoints = 5; this.maxShieldPoints = 5;
      const b = getBathymetry(this.x, this.y);
      if (b.depthCm > 0.5) {
        const nd = Math.min(1, b.depthCm / 62);
        this.swimBlend = nd * nd * (3 - 2 * nd);
        this.submersionRatio = Math.min(0.68, (b.depthCm / 70) * 0.56);
      }
    }

    equipItems(itemsList) {
      this.items = (itemsList || []).slice(0, 3);
      const baseHp = this.character ? this.character.baseHp : 10;
      this.maxHp = baseHp;
      this.healBonusMultiplier = 1.0;
      this.hasBatteryReflect = false; this.batteryReflectPct = 0.5;
      this.extraDotTurns = 0; this.chargeThresholdReduction = 0;
      this.atkMultiplier = 1.0; this.flatAtkBonus = 0;
      this.abilityState = this.abilityState || {};
      this.items.forEach(item => applyItemEffect(item, this));
    }

    setTargetWaypoints(pts) {
      this.waypoints = Array.isArray(pts) ? pts.map(p => ({ x: p.x, y: p.y })) : [];
      if (this.waypoints.length > 0) {
        const first = this.waypoints[0];
        this.facing = Math.atan2(first.y - this.y, first.x - this.x);
      }
    }

    update(dt) {
      if (this.hp <= 0 || gameState !== "PLAYING") return;
      const stepDt = Math.min(dt || 0.016, 0.05);
      if (this.extraTurnMoonsTimer && this.extraTurnMoonsTimer > 0) this.extraTurnMoonsTimer = Math.max(0, this.extraTurnMoonsTimer - stepDt);
      if (this.hittingAnim && this.hittingAnim.timer > 0) this.hittingAnim.timer = Math.max(0, this.hittingAnim.timer - stepDt);
      if (this.hitAnim && this.hitAnim.timer > 0) this.hitAnim.timer = Math.max(0, this.hitAnim.timer - stepDt);
      if (this.chargeAnim && this.chargeAnim.timer > 0) this.chargeAnim.timer = Math.max(0, this.chargeAnim.timer - stepDt);
      const prevBath = getBathymetry(this.x, this.y);

      // Smooth Run-to-Swim depth transition
      let targetSwimBlend = 0;
      if (prevBath.depthCm > 0.5) {
        const normDepth = Math.min(1, prevBath.depthCm / 62);
        targetSwimBlend = normDepth * normDepth * (3 - 2 * normDepth);
      }
      this.swimBlend += (targetSwimBlend - this.swimBlend) * Math.min(1, stepDt * 5.0);

      const targetSub = prevBath.depthCm <= 0 ? 0 : Math.min(0.68, (prevBath.depthCm / 70) * 0.56);
      this.submersionRatio += (targetSub - this.submersionRatio) * Math.min(1, stepDt * 8.5);

      if (this.waypoints.length > 0) {
        const wp = this.waypoints[0];
        const dx = wp.x - this.x;
        const dy = wp.y - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= 6) {
          this.x = wp.x;
          this.y = wp.y;
          this.waypoints.shift();
          if (this.waypoints.length === 0) {
            this.vx = 0;
            this.vy = 0;
          }
        } else {
          const targetAngle = Math.atan2(dy, dx);
          let angleDiff = targetAngle - this.facing;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          this.facing += angleDiff * Math.min(1, stepDt * 16);

          // Water slows down movement while character plays swim/wade animation
          const mat = getGroundMaterial(this.x, this.y);
          const pathBoost = mat === "path" ? 1.08 : 1.0;
          const speedMult = prevBath.depthCm <= 0 ? pathBoost : (1.0 - this.swimBlend * PHYSICS.waterSlowFactor);
          const isRidingDragon = Boolean(this.character && this.character.id === "ignius" && this.abilityState && this.abilityState.ridingDragon && this.abilityState.ridingDragon.hp > 0);
          if (isRidingDragon) { this.swimBlend = 0; this.submersionRatio = 0; }
          const moveSpeed = PHYSICS.walkBaseSpeed * (isRidingDragon ? 1.33 : speedMult);

          this.vx = (dx / dist) * moveSpeed;
          this.vy = (dy / dist) * moveSpeed;
          this.x += this.vx * stepDt;
          this.y += this.vy * stepDt;

          const hitSolid = resolveCoveSolidCollisions(this);
          if (hitSolid) {
            this.waypoints.shift();
            if (this.waypoints.length === 0) {
              this.vx = 0;
              this.vy = 0;
            }
          }

          const newBath = getBathymetry(this.x, this.y);
          if (prevBath.depthCm <= 0.5 && newBath.depthCm > 0.5) {
            this.footprintSide *= -1;
            spawnCoveWaterFootprint(this.x, this.y, this.facing, this.footprintSide, newBath.depthCm);
            spawnCoveRipple(this.x, this.y + 3, 58, 1.1);
            AudioEngine.playCoveStep("water");
          }

          // Gait & Swim Animation Cycles
          const curSpeed = Math.hypot(this.vx, this.vy);
          const strideFreq = (curSpeed / 160) * 8.6 * (1 - this.swimBlend * 0.35);
          this.gaitPhase += stepDt * strideFreq;
          this.swimPhase += stepDt * 4.8;

          if (this.swimBlend < 0.78) {
            const halfCycle = Math.floor(this.gaitPhase / Math.PI);
            if (halfCycle !== this.lastStepHalfCycle) {
              this.lastStepHalfCycle = halfCycle;
              const matNow = getGroundMaterial(this.x, this.y);
              this.footprintSide *= -1;
              if (matNow === "water") {
                spawnCoveWaterFootprint(this.x, this.y, this.facing, this.footprintSide, newBath.depthCm);
                spawnCoveRipple(this.x, this.y + 4, 56, 0.9);
                AudioEngine.playCoveStep("water");
              } else {
                spawnCoveGroundFootprint(this.x, this.y, this.facing, this.footprintSide, matNow);
                spawnCoveLandDust(this.x, this.y + 2, matNow);
                AudioEngine.playCoveStep(matNow);
              }
            }
          }

          if (this.swimBlend > 0.35) {
            this.swimWakeTimer -= stepDt * (curSpeed / 95) * this.swimBlend;
            if (this.swimWakeTimer <= 0) {
              this.swimWakeTimer = 0.14;
              const backX = this.x - Math.cos(this.facing) * 14;
              const backY = this.y - Math.sin(this.facing) * 14;
              const perpX = -Math.sin(this.facing);
              const perpY = Math.cos(this.facing);
              spawnCoveSwimFoam(backX + perpX * 8, backY + perpY * 8, perpX * 12 - this.vx * 0.12, perpY * 12 - this.vy * 0.12, 4.8 * this.swimBlend, 0.68 * this.swimBlend);
              spawnCoveSwimFoam(backX - perpX * 8, backY - perpY * 8, -perpX * 12 - this.vx * 0.12, -perpY * 12 - this.vy * 0.12, 4.8 * this.swimBlend, 0.68 * this.swimBlend);
              spawnCoveRipple(this.x, this.y + 2, 62, 0.85 * this.swimBlend);
            }
          }
        }
      } else {
        this.vx *= 0.72;
        this.vy *= 0.72;
        if (Math.hypot(this.vx, this.vy) < PHYSICS.stopThreshold) {
          this.vx = 0;
          this.vy = 0;
        }
        this.gaitPhase += stepDt * 1.4;
        this.swimPhase += stepDt * 2.2;
        if (prevBath.depthCm > 2 && Math.sin(coveEnv.simTime * 2.2 + this.radius) > 0.96 && coveRipples.length < 34) {
          spawnCoveRipple(this.x, this.y + 4, 44, 0.5);
        }
      }
    }

    isMoving() {
      return this.waypoints.length > 0 || Math.hypot(this.vx, this.vy) > PHYSICS.stopThreshold;
    }

    draw() {
      if (this.hp <= 0) return;
      const isStriker = (balls[activeTurnIndex] === this);
      const tCol = teamColor(this.team);

      // Active Striker Tactical Ring
      if (isStriker && gameState === "PLAYING") {
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 7, 0, Math.PI * 2);
        ctx.strokeStyle = tCol;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.restore();
      }

      // Teammate Ring in 2v2
      const _strikerRef = balls[activeTurnIndex];
      if (gameFormat === "2v2" && _strikerRef && this.team === _strikerRef.team && this !== _strikerRef) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 4, 0, Math.PI * 2);
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // Charge Progress Arc (Purple / Coin / Green Charge)
      const _greenChg = !this.chargingMove ? getActiveGreenCharge(this) : null;
      if ((this.chargingMove || _greenChg) && this.hp > 0) {
        ctx.save();
        const isGreen = Boolean(_greenChg) || (this.chargingMove && this.chargingMove.type === "MEDICKIT");
        const isPurple = Boolean(this.chargingMove && this.chargingMove.type === "PURPLE_CHARGE");
        const curVal = this.chargingMove ? (this.chargingMove.current || 0) : _greenChg.current;
        const thrVal = this.chargingMove ? Math.max(1, this.chargingMove.threshold || 1) : _greenChg.threshold;
        const arcR = this.radius + 7;
        const ratio = Math.max(0, Math.min(1, curVal / thrVal));
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(this.x, this.y, arcR, Math.PI * 0.15, Math.PI * 0.85);
        ctx.strokeStyle = "rgba(15, 23, 42, 0.75)";
        ctx.lineWidth = 3.5;
        ctx.stroke();
        if (ratio > 0) {
          ctx.beginPath();
          ctx.arc(this.x, this.y, arcR, Math.PI * 0.15, Math.PI * 0.15 + Math.PI * 0.70 * ratio);
          ctx.strokeStyle = isGreen ? "#22c55e" : (isPurple ? "#a855f7" : "#eab308");
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Mieyun Blossom Aura
      if (this.blossomFieldTurns > 0) {
        ctx.save();
        const t = performance.now() * 0.003;
        const ar = 7 * 48 + Math.sin(t * 1.5) * 4;
        const grad = ctx.createRadialGradient(this.x, this.y, this.radius, this.x, this.y, ar);
        grad.addColorStop(0, "rgba(236,72,153,0.22)");
        grad.addColorStop(0.75, "rgba(236,72,153,0.10)");
        grad.addColorStop(1, "rgba(236,72,153,0.02)");
        ctx.beginPath(); ctx.arc(this.x, this.y, ar, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
        ctx.strokeStyle = "rgba(236,72,153,0.65)"; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.stroke();
        ctx.restore();
      }

      // Sumi-e Ink-Brush Character Body & Animations
      const ch = this.character || CHARACTERS[0];
      const prof = SUMI_PROFILES[ch.id] || { tunic: this.color, sash: "#ffd166", skin: "#f7d6bf", hair: "#1f2421", hat: "none", accent: "#ffd166" };
      const swimBlend = (this.character && this.character.id === "ignius" && this.abilityState && this.abilityState.ridingDragon && this.abilityState.ridingDragon.hp > 0) ? 0 : this.swimBlend;
      const speed = Math.hypot(this.vx, this.vy);
      const speedNorm = Math.min(1, speed / 220);
      const isMoving = speedNorm > 0.08;
      const waterLevelY = -this.submersionRatio * 34;

      // Hitting, Charging & Hit animation transforms
      const hasHitting = this.hittingAnim && this.hittingAnim.timer > 0;
      const hasHit = this.hitAnim && this.hitAnim.timer > 0;
      const hasCharge = this.chargeAnim && this.chargeAnim.timer > 0;
      const hittingP = hasHitting ? (1 - this.hittingAnim.timer / this.hittingAnim.dur) : 0;
      const hitP = hasHit ? (1 - this.hitAnim.timer / this.hitAnim.dur) : 0;
      const chargeP = hasCharge ? (1 - this.chargeAnim.timer / this.chargeAnim.dur) : 0;
      const hStyle = hasHitting ? (this.hittingAnim.style || "SLASH") : "SLASH";
      const dStyle = hasHit ? (this.hitAnim.style || "IMPACT") : "IMPACT";

      let animOffX = 0, animOffY = 0, animTilt = 0, animScaleX = 1, animScaleY = 1;
      if (hasHitting) {
        const lunge = Math.sin(hittingP * Math.PI);
        if (hStyle === "HEAL_PULSE") {
          animOffY -= lunge * 6;
          animScaleX = 1 - lunge * 0.06;
          animScaleY = 1 + lunge * 0.08;
        } else if (hStyle === "WHIFF") {
          animOffX += Math.cos(this.hittingAnim.angle) * lunge * 5;
          animTilt += Math.sin(hittingP * Math.PI * 2) * 0.22;
        } else if (hStyle === "VENOM_CAST" || hStyle === "LUNAR_BEAM") {
          animOffX += Math.cos(this.hittingAnim.angle) * lunge * 6;
          animOffY += Math.sin(this.hittingAnim.angle) * lunge * 4;
          animTilt += Math.cos(this.hittingAnim.angle) * lunge * 0.16;
        } else {
          const distMult = hStyle === "BLAST_UNLEASH" ? 15 : 11;
          animOffX += Math.cos(this.hittingAnim.angle) * lunge * distMult;
          animOffY += Math.sin(this.hittingAnim.angle) * lunge * (distMult * 0.65);
          animTilt += Math.cos(this.hittingAnim.angle) * lunge * 0.30;
        }
      }
      if (hasHit) {
        const recoil = Math.sin(hitP * Math.PI);
        if (dStyle === "POISON_SEEP") {
          animOffX += Math.sin(hitP * Math.PI * 4) * 2.5;
        } else {
          const knock = dStyle === "HEAVY_BLAST" ? 14 : (dStyle === "MULTI_HIT" ? 7 : 9);
          animOffX += Math.cos(this.hitAnim.angle) * recoil * knock;
          animOffY += Math.sin(this.hitAnim.angle) * recoil * (knock * 0.65);
          animTilt += Math.cos(this.hitAnim.angle) * recoil * (dStyle === "HEAVY_BLAST" ? 0.42 : 0.30);
          animScaleX = 1 + recoil * (dStyle === "HEAVY_BLAST" ? 0.22 : 0.15);
          animScaleY = 1 - recoil * (dStyle === "HEAVY_BLAST" ? 0.18 : 0.13);
        }
      }

      const isRidingDragonNow = Boolean(this.character && this.character.id === "ignius" && this.abilityState && this.abilityState.ridingDragon && this.abilityState.ridingDragon.hp > 0);
      if (isRidingDragonNow) {
        const rd = this.abilityState.ridingDragon;
        const diveProgress = dragonDiveAnims.find(dv => dv.rider === this);
        ctx.save();
        if (diveProgress) ctx.globalAlpha = Math.max(0.15, diveProgress.timer / diveProgress.dur);
        ctx.translate(this.x + animOffX, this.y + animOffY);
        drawSumiFireDragon(ctx, {
          design: rd.design,
          simTime: coveEnv.simTime,
          mode: "RIDE",
          facing: this.facing,
          isMoving,
          hp: rd.hp,
          maxHp: rd.maxHp,
          scale: 1.12,
          showHpBadge: true
        });
        ctx.restore();
        // Elevate Ignius rider onto the dragon's back (replacing swim animation even over water)
        animOffY += Math.sin(coveEnv.simTime * 5.2) * 5 - 19;
      }
      ctx.save();
      ctx.globalAlpha = 1.0;
      ctx.translate(this.x + animOffX, this.y + animOffY);

      // Distinct Move Cast / Hitting Visuals
      if (hasHitting) {
        ctx.save();
        ctx.translate(0, -18);
        const arcAlpha = Math.sin(hittingP * Math.PI) * 0.92;
        ctx.globalAlpha = arcAlpha;
        ctx.lineCap = "round";

        if (hStyle === "MULTI_SLASH") {
          // Criss-cross twin flurry arcs
          ctx.rotate(this.hittingAnim.angle);
          ctx.strokeStyle = "#f97316";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(10, -4, 21 + hittingP * 7, -0.85, 0.75);
          ctx.stroke();
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(13, 4, 23 + hittingP * 9, -0.75, 0.95);
          ctx.stroke();
        } else if (hStyle === "BLAST_UNLEASH") {
          // Heavy unleashed Purple/Coin energy detonation wave
          ctx.rotate(this.hittingAnim.angle);
          const blastCol = (this.chargingMove && this.chargingMove.type === "COIN_CHARGE") ? "#eab308" : "#a855f7";
          ctx.strokeStyle = blastCol;
          ctx.lineWidth = 6 * (1 - hittingP * 0.35);
          ctx.beginPath();
          ctx.arc(8, 0, 20 + hittingP * 24, -1.2, 1.2);
          ctx.stroke();
          ctx.strokeStyle = "#ffd700";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(12, 0, 15 + hittingP * 20, -0.9, 0.9);
          ctx.stroke();
        } else if (hStyle === "PETAL_BURST") {
          // Floral shockwave ring + orbiting pink petals
          const r = 14 + hittingP * 26;
          ctx.strokeStyle = "#f43f5e";
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#ff85a1";
          for (let pt = 0; pt < 6; pt++) {
            const pa = hittingP * 4 + (pt * Math.PI) / 3;
            ctx.beginPath();
            ctx.ellipse(Math.cos(pa) * r, Math.sin(pa) * r * 0.75, 4.5, 2.2, pa, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (hStyle === "LUNAR_BEAM") {
          // Crescent Moon wave toward target
          ctx.rotate(this.hittingAnim.angle);
          ctx.strokeStyle = "#c4b5fd";
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.arc(10 + hittingP * 18, 0, 18, -0.95, 0.95);
          ctx.stroke();
        } else if (hStyle === "VENOM_CAST") {
          // Bubbling toxic wave arc
          ctx.rotate(this.hittingAnim.angle);
          ctx.strokeStyle = "#3b82f6";
          ctx.lineWidth = 3.5;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(10 + hittingP * 14, 0, 19, -0.8, 0.8);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (hStyle === "HEAL_PULSE") {
          // Ascending emerald restorative rings
          ctx.strokeStyle = "#22c55e";
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.ellipse(0, 12 - hittingP * 26, 16 + hittingP * 8, 7, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (hStyle === "WHIFF") {
          // Subtle gray wind swoosh
          ctx.rotate(this.hittingAnim.angle);
          ctx.strokeStyle = "rgba(203, 213, 225, 0.7)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(8, 0, 16 + hittingP * 6, -0.5, 0.5);
          ctx.stroke();
        } else {
          // Standard SLASH arc
          ctx.rotate(this.hittingAnim.angle);
          ctx.strokeStyle = "#ffd700";
          ctx.lineWidth = 4.5 * (1 - hittingP * 0.4);
          ctx.beginPath();
          ctx.arc(10, 0, 22 + hittingP * 8, -0.95, 0.95);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(12, 0, 18 + hittingP * 8, -0.7, 0.7);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Charging Buildup Aura (for Purple Charge / Coin Charge before unleashing!)
      if (hasCharge) {
        ctx.save();
        ctx.translate(0, -14);
        const cFade = Math.sin(chargeP * Math.PI) * 0.9;
        ctx.globalAlpha = cFade;
        ctx.strokeStyle = this.chargeAnim.color;
        ctx.lineWidth = 3;
        const shrinkR = 30 * (1 - chargeP * 0.55);
        ctx.beginPath();
        ctx.arc(0, 0, shrinkR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = this.chargeAnim.color;
        for (let m = 0; m < 5; m++) {
          const ma = chargeP * 6 + (m * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.arc(Math.cos(ma) * shrinkR, Math.sin(ma) * shrinkR * 0.7, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Hit Shockwave Ring & Flash
      if (hasHit) {
        ctx.save();
        ctx.translate(0, -16);
        ctx.globalAlpha = (1 - hitP) * 0.85;
        if (dStyle === "POISON_SEEP") {
          ctx.strokeStyle = "#3b82f6";
          ctx.lineWidth = 2.4;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(0, 0, 14 + hitP * 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          const maxShock = dStyle === "HEAVY_BLAST" ? 36 : 24;
          ctx.strokeStyle = hitP < 0.35 ? "#ffffff" : (dStyle === "HEAVY_BLAST" ? "#a855f7" : "#f43f5e");
          ctx.lineWidth = (dStyle === "HEAVY_BLAST" ? 4.5 : 3) * (1 - hitP);
          ctx.beginPath();
          ctx.arc(0, 0, 12 + hitP * maxShock, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.rotate(animTilt);
      ctx.scale(animScaleX, animScaleY);

      if (swimBlend < 0.92) {
        ctx.fillStyle = `rgba(12, 22, 26, ${(0.25 * (1 - swimBlend)).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(0, 2, 13 * (1 - speedNorm * 0.14) * (1 - swimBlend * 0.4), 6.2 * (1 - swimBlend * 0.4), 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (swimBlend >= 0.5) {
        // Breaststroke Swimming Animation in Waist-Deep Cove Water
        const bobY = Math.sin(this.swimPhase * 2.0) * 1.9 + (isMoving ? -1.2 : 0);
        const bodyRoll = Math.sin(this.swimPhase * 2.0) * 0.06;
        ctx.rotate(this.facing + bodyRoll);
        ctx.translate(0, bobY);

        // Underwater refracted breaststroke frog kicks
        ctx.save();
        ctx.globalAlpha = 0.44;
        const kickCycle = this.swimPhase;
        const spread = Math.max(0, Math.sin(kickCycle)) * 9.5;
        const ext = Math.cos(kickCycle) * 5.5;
        ctx.strokeStyle = "#143642";
        ctx.lineWidth = 4.0;
        ctx.lineCap = "round";
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(-6, side * 3.5);
          ctx.quadraticCurveTo(-13 + ext * 0.4, side * (4.5 + spread), -21 + ext, side * (2.5 + spread * 0.45));
          ctx.stroke();
        }
        ctx.fillStyle = prof.tunic;
        ctx.beginPath();
        ctx.ellipse(-2, 0, 11, 6.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Frothy surface waterline ring
        ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(1, 0, 14.5 + Math.sin(this.swimPhase * 2) * 1.4, 9.2, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Upper shoulders
        ctx.fillStyle = prof.tunic;
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(2, 0, 7.2, 6.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Breaststroke heart-shaped arm sweeps
        const sp = this.swimPhase;
        const reachX = 5 + Math.cos(sp) * 10.5;
        const sweepY = 6.5 + Math.max(0, Math.sin(sp)) * 10.5;
        for (const side of [-1, 1]) {
          ctx.strokeStyle = "#14181d";
          ctx.lineWidth = 3.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(3, side * 5.8);
          ctx.quadraticCurveTo(6 + Math.max(0, Math.sin(sp)) * 5, side * sweepY, reachX, side * (4.2 + Math.max(0, Math.sin(sp)) * 4.5));
          ctx.stroke();
        }

        // Held Pickaxe carried above water while swimming
        if (this.abilityState && this.abilityState.hasPickaxe && !this.abilityState.pickaxeUsed) {
          ctx.save();
          ctx.translate(4, -7);
          ctx.rotate(0.35);
          ctx.strokeStyle = "#14181d"; ctx.lineWidth = 3.0;
          ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(10, 0); ctx.stroke();
          ctx.strokeStyle = "#9c6644"; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(10, 0); ctx.stroke();
          ctx.fillStyle = "#cbd5e1"; ctx.strokeStyle = "#14181d"; ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(8, -9); ctx.quadraticCurveTo(13, 0, 8, 9); ctx.quadraticCurveTo(10.5, 0, 8, -9);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
        }

        // Head & Hair
        ctx.fillStyle = prof.skin;
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(8.5, 0, 7.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = prof.hair;
        ctx.beginPath();
        ctx.arc(7.2, 0, 7.6, Math.PI * 0.58, Math.PI * 1.42);
        ctx.fill();
        ctx.stroke();
      } else {
        // Upright Sumi-e Running & Wading Animation with Submersion Masking
        ctx.save();
        if (this.submersionRatio > 0.01) {
          ctx.beginPath();
          ctx.rect(-34, -68, 68, 68 + waterLevelY);
          ctx.clip();
        }

        const dirX = Math.cos(this.facing);
        const dirY = Math.sin(this.facing);
        const isBackView = dirY < -0.25;
        const phase = this.gaitPhase;

        const isMountedRider = Boolean(this.character && this.character.id === "ignius" && this.abilityState && this.abilityState.ridingDragon && this.abilityState.ridingDragon.hp > 0);
        const wadeHighStep = isMountedRider ? 0 : Math.sin(Math.min(1, swimBlend * 2.0) * Math.PI) * 2.4;
        const strideAmp = (!isMountedRider && isMoving) ? (3.6 + speedNorm * 4.2) * (1 - swimBlend * 0.35) : 0;
        const liftAmp = (!isMountedRider && isMoving) ? 2.2 + speedNorm * 2.8 + wadeHighStep : 0;
        const bounceY = isMountedRider
          ? 0
          : (isMoving ? -Math.abs(Math.sin(phase)) * (1.8 + speedNorm * 2.2) * (1 - swimBlend * 0.5) : Math.sin(coveEnv.simTime * 2.6) * 0.6);
        const buoyancyRise = isMountedRider ? 0 : -swimBlend * 6.5;
        const forwardLean = dirX * (isMountedRider ? (isMoving ? 0.22 : 0.12) : ((isMoving ? 0.06 + speedNorm * 0.13 : 0) + swimBlend * 0.36));

        const swingL = Math.sin(phase) * strideAmp;
        const swingR = Math.sin(phase + Math.PI) * strideAmp;
        const liftL = Math.max(0, Math.cos(phase)) * liftAmp;
        const liftR = Math.max(0, Math.cos(phase + Math.PI)) * liftAmp;

        const footLX = -3.8 + dirX * swingL * 0.85;
        const footLY = -2 + dirY * swingL * 0.45 - liftL;
        const footRX = 3.8 + dirX * swingR * 0.85;
        const footRY = -2 + dirY * swingR * 0.45 - liftR;

        ctx.translate(0, bounceY + buoyancyRise);
        ctx.rotate(forwardLean);

        // Legs & Feet (seated astride dragon saddle when mounted, no walking/running leg swing)
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 3.8;
        ctx.lineCap = "round";
        if (isMountedRider) {
          const faceSign = dirX >= 0 ? 1 : -1;
          // Seated bent rider legs gripping dragon flanks
          ctx.beginPath();
          ctx.moveTo(-4.2, -14);
          ctx.quadraticCurveTo(-7.5 + faceSign * 4.5, -10.5, -5.5 + faceSign * 6.5, -5.5);
          ctx.moveTo(4.2, -14);
          ctx.quadraticCurveTo(7.5 + faceSign * 4.5, -10.5, 5.5 + faceSign * 6.5, -5.5);
          ctx.stroke();

          ctx.fillStyle = "#14181d";
          ctx.beginPath();
          ctx.ellipse(-5.5 + faceSign * 7.5, -5.0, 3.1, 1.8, 0, 0, Math.PI * 2);
          ctx.ellipse(5.5 + faceSign * 7.5, -5.0, 3.1, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(-3.4, -14);
          ctx.lineTo(footLX, footLY);
          ctx.moveTo(3.4, -14);
          ctx.lineTo(footRX, footRY);
          ctx.stroke();

          ctx.fillStyle = "#14181d";
          ctx.beginPath();
          ctx.ellipse(footLX + dirX * 1.4, footLY, 3.2, 1.9, 0, 0, Math.PI * 2);
          ctx.ellipse(footRX + dirX * 1.4, footRY, 3.2, 1.9, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tunic & Sash
        ctx.fillStyle = prof.tunic;
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-7.5, -28);
        ctx.quadraticCurveTo(-9.5, -18, -8.5, -13);
        ctx.lineTo(8.5, -13);
        ctx.quadraticCurveTo(9.5, -18, 7.5, -28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = prof.sash;
        ctx.fillRect(-7.6, -19.5, 15.2, 3.2);

        // Arms (riding reins + raised flame katana when mounted; counter-swinging when on foot)
        const drawArm = (side, armSwing) => {
          const shoulderX = side * 7.8;
          const shoulderY = -27;
          const faceSign = dirX >= 0 ? 1 : -1;
          let handX, handY;
          if (isMountedRider) {
            if (side === -1) {
              // Lead hand holding dragon's fiery reins forward
              handX = faceSign * 9.5;
              handY = -17.5;
            } else {
              // Sword hand poised upward/back with blazing flame katana
              handX = -faceSign * 7.5;
              handY = -23.5;
            }
          } else {
            handX = side * (8.8 + Math.abs(dirX) * 1.2) + dirX * armSwing * 0.85;
            handY = -17.5 - Math.abs(armSwing) * 0.35 + dirY * armSwing * 0.3;
          }
          ctx.strokeStyle = "#14181d";
          ctx.lineWidth = 3.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(shoulderX, shoulderY);
          ctx.quadraticCurveTo(shoulderX + side * 1.4 + (isMountedRider ? 0 : dirX * armSwing * 0.4), -22, handX, handY);
          ctx.stroke();

          ctx.fillStyle = prof.skin;
          ctx.beginPath();
          ctx.arc(handX, handY, 2.1, 0, Math.PI * 2);
          ctx.fill();

          // Fiery energy reins from lead hand to dragon neck when riding
          if (isMountedRider && side === -1) {
            ctx.strokeStyle = "#fbbf24";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(handX, handY);
            ctx.quadraticCurveTo(faceSign * 12, -13, faceSign * 15, -14);
            ctx.stroke();
          }

          // Blazing Japanese katana in Ignius's sword hand when riding
          if (isMountedRider && side === 1 && !(this.abilityState && this.abilityState.hasPickaxe && !this.abilityState.pickaxeUsed)) {
            ctx.save();
            ctx.translate(handX, handY);
            ctx.rotate(faceSign * -0.55);
            ctx.strokeStyle = "#14181d";
            ctx.lineWidth = 2.8;
            ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -18); ctx.stroke();
            ctx.strokeStyle = "#f97316";
            ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(0, -18); ctx.stroke();
            ctx.restore();
          }

          // Held Sumi-e Pickaxe in dominant hand until broken on first hit
          if (side === 1 && this.abilityState && this.abilityState.hasPickaxe && !this.abilityState.pickaxeUsed) {
            ctx.save();
            ctx.translate(handX, handY);
            const swingRot = hasHitting ? (-0.5 + hittingP * 1.9) : (-0.45 + (isMountedRider ? 0 : Math.sin(phase) * 0.14));
            ctx.rotate(swingRot);
            ctx.strokeStyle = "#14181d";
            ctx.lineWidth = 3.4;
            ctx.beginPath();
            ctx.moveTo(0, 3);
            ctx.lineTo(0, -17);
            ctx.stroke();
            ctx.strokeStyle = "#9c6644";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(0, 3);
            ctx.lineTo(0, -17);
            ctx.stroke();
            ctx.fillStyle = "#cbd5e1";
            ctx.strokeStyle = "#14181d";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-11, -13);
            ctx.quadraticCurveTo(0, -19, 11, -13);
            ctx.quadraticCurveTo(0, -15.5, -11, -13);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        };
        drawArm(-1, -swingL * 0.95);
        drawArm(1, -swingR * 0.95);

        // Head, Face & Signature Headgear
        const headY = -36.5;
        ctx.fillStyle = prof.skin;
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(dirX * 1.2, headY, 8.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = prof.hair;
        if (isBackView) {
          ctx.beginPath();
          ctx.arc(dirX * 1.2, headY, 9.0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(dirX * 1.2, headY - 1.5, 9.0, Math.PI * 1.05, Math.PI * 1.95);
          ctx.fill();
          ctx.stroke();

          const lookX = dirX * 2.8;
          ctx.fillStyle = "#14181d";
          ctx.beginPath();
          ctx.arc(lookX - 2.6, headY + 0.8, 1.25, 0, Math.PI * 2);
          ctx.arc(lookX + 2.6, headY + 0.8, 1.25, 0, Math.PI * 2);
          ctx.fill();
        }

        // Character-specific Headgear
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 2.0;
        if (prof.hat === "sakura") {
          ctx.fillStyle = "#ff85a1";
          for (let p = 0; p < 5; p++) {
            const a = (p / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(6.5 + Math.cos(a) * 2.4, headY - 6 + Math.sin(a) * 2.4, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (prof.hat === "circlet") {
          ctx.strokeStyle = "#ffd166";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(-7.5, headY - 4.5);
          ctx.lineTo(7.5, headY - 4.5);
          ctx.stroke();
        } else if (prof.hat === "headband") {
          ctx.strokeStyle = "#ffbe0b";
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.moveTo(-8, headY - 4.2);
          ctx.lineTo(8, headY - 4.2);
          ctx.stroke();
        } else if (prof.hat === "ribbons") {
          ctx.fillStyle = "#48cae4";
          ctx.beginPath();
          ctx.ellipse(-8.5, headY - 6.5, 4.2, 2.2, -0.4, 0, Math.PI * 2);
          ctx.ellipse(8.5, headY - 6.5, 4.2, 2.2, 0.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (prof.hat === "witchhat") {
          ctx.fillStyle = "#3c096c";
          ctx.beginPath();
          ctx.ellipse(0, headY - 5.5, 14, 3.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-7.5, headY - 6);
          ctx.quadraticCurveTo(0, headY - 21, 5.5, headY - 19);
          ctx.lineTo(7.5, headY - 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (prof.hat === "tricorne") {
          ctx.fillStyle = "#2b2118";
          ctx.beginPath();
          ctx.moveTo(-13, headY - 5);
          ctx.quadraticCurveTo(0, headY - 15, 13, headY - 5);
          ctx.quadraticCurveTo(0, headY - 2, -13, headY - 5);
          ctx.fill();
          ctx.strokeStyle = "#ffd166";
          ctx.stroke();
        } else if (prof.hat === "laurel") {
          ctx.strokeStyle = "#ffd700";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, headY - 3.5, 9.5, Math.PI * 1.05, Math.PI * 1.95);
          ctx.stroke();
        } else if (prof.hat === "veil") {
          ctx.fillStyle = "rgba(255, 117, 143, 0.55)";
          ctx.beginPath();
          ctx.arc(0, headY - 1, 10.4, Math.PI * 0.75, Math.PI * 2.25);
          ctx.fill();
        }

        ctx.restore();
      }

      // Waterline Rippling Collar when Wading
      if (this.submersionRatio > 0.02 && swimBlend < 0.5) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, waterLevelY, 11.5, 4.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Overhead Crisp Fighter Name Pill (HP shown strictly in top HUD)
      const badgeY = swimBlend >= 0.5 ? -24 : -53;
      ctx.font = "bold 9px sans-serif";
      const pillW = Math.max(38, Math.min(68, Math.ceil(ctx.measureText(this.name).width + 14)));
      ctx.fillStyle = "rgba(8, 20, 28, 0.82)";
      drawRoundedRectPath(ctx, -pillW * 0.5, badgeY - 7, pillW, 13, 6.5);
      ctx.fill();
      ctx.strokeStyle = tCol;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${this.name}`, 0, badgeY - 0.5);

      if (this.hasBandageMark) {
        const bx = this.radius + 7;
        const by = -14;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.35);
        ctx.fillStyle = "#f5ecd8";
        ctx.strokeStyle = "#14181d";
        ctx.lineWidth = 1.6;
        drawRoundedRectPath(ctx, -6.5, -3.2, 13, 6.4, 2.5);
        ctx.fill();
        ctx.stroke();
        // Bandage center pad & tiny dots
        ctx.fillStyle = "#e6ccb2";
        ctx.fillRect(-2.4, -2.5, 4.8, 5);
        ctx.fillStyle = "#c93b5b";
        ctx.beginPath();
        ctx.arc(-4.2, 0, 0.9, 0, Math.PI * 2);
        ctx.arc(4.2, 0, 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (this.extraTurnMoonsTimer && this.extraTurnMoonsTimer > 0) {
        ctx.save();
        ctx.translate(0, -20);
        const moonOrbitR = this.radius + 14;
        const rotPhase = coveEnv.simTime * 2.6;
        for (let m = 0; m < 3; m++) {
          const ma = rotPhase + (m * Math.PI * 2) / 3;
          const mx = Math.cos(ma) * moonOrbitR;
          const my = Math.sin(ma) * (moonOrbitR * 0.65);
          ctx.font = "13px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(m % 2 === 0 ? "🌗" : "🌙", mx, my);
        }
        ctx.restore();
      }

      if ((this.chargeShield || 0) > 0) {
        ctx.save();
        ctx.translate(0, -18);
        const shR = this.radius + 13;
        const shAng = coveEnv.simTime * 3.0;
        ctx.font = "13px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("🛡️", Math.cos(shAng) * shR, Math.sin(shAng) * shR * 0.72);
        ctx.font = "bold 8px sans-serif";
        ctx.fillStyle = "#38bdf8";
        ctx.fillText(`${this.chargeShield}`, Math.cos(shAng) * shR, Math.sin(shAng) * shR * 0.72 + 9);
        ctx.restore();
      }
      if (this.tauntedBy) {
        ctx.font = "12px sans-serif";
        ctx.fillText("🎯", 0, badgeY - 16);
      }

      ctx.restore();
    }
  }

  // 6 Fighter Slots Positioned Across the Coastal Cove Meadow & Beach
  const balls = [
    new Ball(360, 960, 18, "#10b981", "1A", "A", "t1a", false),
    new Ball(360, 480, 18, "#ec4899", "2A", "B", "t2a", false),
    new Ball(740, 960, 18, "#f97316", "1B", "A", "t1b", false),
    new Ball(740, 480, 18, "#06b6d4", "2B", "B", "t2b", false),
    new Ball(540, 1140, 18, "#22d3ee", "P5", "E", "t3a", false),
    new Ball(540, 320, 18, "#f472b6", "P6", "F", "t3b", false)
  ];
  balls[4].hp = 0;
  balls[5].hp = 0;

  let team1AChar = CHARACTERS[0];
  let team1BChar = CHARACTERS[2];
  let team2AChar = CHARACTERS[1];
  let team2BChar = CHARACTERS[3];

