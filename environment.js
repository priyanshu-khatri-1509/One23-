  // ============================================================
  // 2.5D COASTAL COVE WORLD ENGINE (Merged from coastal_cove_sim.html)
  // ============================================================
  const COVE_MAPS = {
    PIRATE_COVE: {
      id: "PIRATE_COVE",
      name: "Pirate Cove",
      width: 1200,
      height: 1500,
      cushionPadding: 44,
      coastBaseX: 660,
      p1Spawn: { x: 480, y: 980 },
      p2Spawn: { x: 480, y: 520 },
      cameraFocus: { x: 540, y: 750 }
    },
    DUEL_1V1: {
      id: "DUEL_1V1",
      name: "Cove Channel Duel",
      width: 840,
      height: 1040,
      cushionPadding: 38,
      coastBaseX: 465,
      p1Spawn: { x: 240, y: 740 },
      p2Spawn: { x: 580, y: 300 },
      cameraFocus: { x: 410, y: 520 }
    }
  };

  let activeCoveMapId = "PIRATE_COVE";
  function getActiveCoveMap() {
    if (gameFormat === "1v1" && activeCoveMapId === "DUEL_1V1") {
      return COVE_MAPS.DUEL_1V1;
    }
    return COVE_MAPS.PIRATE_COVE;
  }

  const WORLD = {
    cushionPadding: 44,
    width: 1200,
    height: 1500
  };

  function syncWorldDimensionsForFormat() {
    const m = getActiveCoveMap();
    WORLD.width = m.width;
    WORLD.height = m.height;
    WORLD.cushionPadding = m.cushionPadding;
  }

  const coveEnv = {
    timeOfDay: "day",
    simTime: 0
  };

  function setCoveTimeOfDay(val) {
    coveEnv.timeOfDay = val || "day";
    const sel = document.getElementById("coveTimeSelect");
    if (sel) sel.value = coveEnv.timeOfDay;
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function valueNoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function periodicNoise(x, y, period) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % period) + period) % period;
    const y0 = ((iy % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = hash2(x0, y0);
    const b = hash2(x1, y0);
    const c = hash2(x0, y1);
    const d = hash2(x1, y1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbmNoise(x, y, octaves) {
    let val = 0;
    let amp = 0.5;
    let freq = 1.0;
    const n = octaves || 2;
    for (let i = 0; i < n; i++) {
      val += amp * valueNoise(x * freq, y * freq);
      freq *= 2.04;
      amp *= 0.5;
    }
    return val;
  }

  // Organic meandering coastline across the Coastal Cove battlefield
  function getCoastlineX(y) {
    const m = getActiveCoveMap();
    const scaleX = m.width / 1200;
    if (m.id === "DUEL_1V1") {
      // S-curve cove shoreline generated with sinusoidal & procedural valueNoise harmonics
      return (
        m.coastBaseX +
        Math.sin(y * 0.0072 - 0.6) * 145 +
        Math.cos(y * 0.015 + 0.8) * 38 +
        (valueNoise(4.3, y * 0.011) - 0.5) * 44
      );
    }
    return (
      m.coastBaseX +
      Math.sin(y * 0.0055) * 78 * scaleX +
      Math.cos(y * 0.013 + 1.1) * 28 * scaleX +
      (valueNoise(1.7, y * 0.0085) - 0.5) * 32 * scaleX
    );
  }

  function getBathymetry(x, y) {
    const shoreX = getCoastlineX(y);
    const signedDist = x - shoreX; // < 0 land, > 0 water
    if (signedDist <= 0) {
      return { shoreX, signedDist, depthCm: signedDist / 3.2, zone: "land" };
    }
    let depthCm = 0;
    if (signedDist < 120) {
      depthCm = (signedDist / 120) * 28;
    } else if (signedDist < 310) {
      depthCm = 28 + ((signedDist - 120) / 190) * 44;
    } else {
      depthCm = 72 + ((signedDist - 310) / 280) * 68;
    }
    const zone = depthCm < 32 ? "knee" : depthCm < 75 ? "waist" : "deep";
    return { shoreX, signedDist, depthCm, zone };
  }

  // Winding Packed-Earth Footpaths
  const COVE_PATH_SEGMENTS = [
    { ax: 245, ay: 680, bx: 285, by: 780, w: 32 },
    { ax: 285, ay: 780, bx: 470, by: 800, w: 30 },
    { ax: 470, ay: 800, bx: 615, by: 775, w: 28 },
    { ax: 285, ay: 780, bx: 335, by: 580, w: 26 },
    { ax: 335, ay: 580, bx: 445, by: 420, w: 26 },
    { ax: 470, ay: 800, bx: 440, by: 1020, w: 26 },
    { ax: 440, ay: 1020, bx: 575, by: 1180, w: 26 }
  ];

  function distToCovePath(x, y) {
    const wx = (fbmNoise(x * 0.012, y * 0.012, 2) - 0.5) * 22;
    const wy = (fbmNoise(x * 0.012 + 31.7, y * 0.012 + 17.3, 2) - 0.5) * 22;
    const px = x + wx;
    const py = y + wy;
    let minRatio = Infinity;
    for (let i = 0; i < COVE_PATH_SEGMENTS.length; i++) {
      const s = COVE_PATH_SEGMENTS[i];
      const vx = s.bx - s.ax;
      const vy = s.by - s.ay;
      const lenSq = vx * vx + vy * vy;
      let t = lenSq > 0 ? ((px - s.ax) * vx + (py - s.ay) * vy) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (s.ax + t * vx), py - (s.ay + t * vy));
      const ratio = d / (s.w * 0.5);
      if (ratio < minRatio) minRatio = ratio;
    }
    return minRatio;
  }

  function getGroundMaterial(x, y) {
    const bath = getBathymetry(x, y);
    if (bath.depthCm > 0.5) return "water";
    const grassEdge = -135 + (fbmNoise(x * 0.01, y * 0.01, 2) - 0.5) * 28;
    if (bath.signedDist > grassEdge) return "sand";
    if (distToCovePath(x, y) <= 1.05) return "path";
    return "grass";
  }

  // Tileable 128x128 Ground Noise Textures
  const coveMeadowPatterns = {};
  const coveSandPatterns = {};
  const coveTerrainMotifs = [];

  function buildCoveTerrainPatterns() {
    const meadowThemes = {
      day: { r: 91, g: 140, b: 66 },
      dusk: { r: 68, g: 102, b: 56 },
      night: { r: 27, g: 54, b: 43 }
    };
    const sandThemes = {
      day: { r: 226, g: 199, b: 146 },
      dusk: { r: 196, g: 162, b: 118 },
      night: { r: 102, g: 98, b: 88 }
    };

    ["day", "dusk", "night"].forEach((key) => {
      try {
        const mTile = document.createElement("canvas");
        mTile.width = 128;
        mTile.height = 128;
        const mCtx = mTile.getContext("2d");
        const mImg = mCtx.createImageData(128, 128);
        const mData = mImg.data;
        const mc = meadowThemes[key];

        for (let y = 0; y < 128; y++) {
          for (let x = 0; x < 128; x++) {
            const macro = periodicNoise(x / 16, y / 16, 8) - 0.5;
            const mid = periodicNoise(x / 8 + 11.3, y / 8 + 5.7, 16) - 0.5;
            const micro = hash2(x * 1.13 + 7.1, y * 1.37 + 3.9) - 0.5;
            const shift = macro * 18 + mid * 11 + micro * 10;
            const idx = (y * 128 + x) * 4;
            mData[idx] = Math.max(0, Math.min(255, mc.r + shift * 0.85));
            mData[idx + 1] = Math.max(0, Math.min(255, mc.g + shift * 1.05));
            mData[idx + 2] = Math.max(0, Math.min(255, mc.b + shift * 0.72));
            mData[idx + 3] = 255;
          }
        }
        mCtx.putImageData(mImg, 0, 0);
        coveMeadowPatterns[key] = ctx.createPattern(mTile, "repeat");

        const sTile = document.createElement("canvas");
        sTile.width = 128;
        sTile.height = 128;
        const sCtx = sTile.getContext("2d");
        const sImg = sCtx.createImageData(128, 128);
        const sData = sImg.data;
        const sc = sandThemes[key];

        for (let y = 0; y < 128; y++) {
          for (let x = 0; x < 128; x++) {
            const macro = periodicNoise(x / 16 + 3.2, y / 16 + 9.4, 8) - 0.5;
            const micro = hash2(x * 1.71 + 19.3, y * 1.93 + 23.7) - 0.5;
            const quartz = hash2(x * 3.1, y * 2.9) > 0.94 ? 9 : 0;
            const shell = hash2(x * 2.3 + 41, y * 2.7 + 17) < 0.04 ? -11 : 0;
            const shift = macro * 13 + micro * 12 + quartz + shell;
            const idx = (y * 128 + x) * 4;
            sData[idx] = Math.max(0, Math.min(255, sc.r + shift * 1.02));
            sData[idx + 1] = Math.max(0, Math.min(255, sc.g + shift * 0.96));
            sData[idx + 2] = Math.max(0, Math.min(255, sc.b + shift * 0.82));
            sData[idx + 3] = 255;
          }
        }
        sCtx.putImageData(sImg, 0, 0);
        coveSandPatterns[key] = ctx.createPattern(sTile, "repeat");
      } catch (e) {
        coveMeadowPatterns[key] = null;
        coveSandPatterns[key] = null;
      }
    });
  }

  // Coastal Cove Solid Objects, Flora, Water Wildlife & Particles
  const coveHut = { x: 165, y: 540, w: 165, h: 140, doorX: 247, doorY: 680, roofAlpha: 1.0 };
  const coveBoulders = [
    { x: 430, y: 635, rx: 28, ry: 20, h: 24 },
    { x: 545, y: 925, rx: 32, ry: 22, h: 26 },
    { x: 790, y: 510, rx: 26, ry: 18, h: 20 },
    { x: 825, y: 1030, rx: 30, ry: 20, h: 22 }
  ];

  const coveSeabedStones = [];
  const coveKelp = [];
  const coveKoi = [];
  const coveGrass = [];
  const coveWildflowers = [];
  const covePathStones = [];
  const coveTrees = [];
  const coveLilyPads = [];
  const coveFrogs = [];
  const coveFireflies = [];
  const coveSunGlints = [];
  const coveRipples = [];
  const coveWaterFootprints = [];
  const coveGroundFootprints = [];
  const coveSwimFoams = [];
  const coveLandDusts = [];

  function spawnCoveRipple(x, y, maxRadius, strength) {
    coveRipples.push({ x, y, radius: 5, maxRadius: maxRadius || 52, alpha: Math.min(0.92, 0.62 * (strength || 1)), speed: 32 + (strength || 1) * 14 });
    if (coveRipples.length > 54) coveRipples.shift();
  }

  function spawnCoveWaterFootprint(x, y, angle, side, depthCm) {
    coveWaterFootprints.push({
      x: x - Math.sin(angle) * 5.6 * side,
      y: y + Math.cos(angle) * 5.6 * side + 2,
      angle,
      alpha: depthCm < 35 ? 0.85 : 0.65,
      scale: 0.88,
      life: 1.0
    });
    if (coveWaterFootprints.length > 48) coveWaterFootprints.shift();
  }

  function spawnCoveGroundFootprint(x, y, angle, side, surface) {
    if (surface === "grass") return;
    coveGroundFootprints.push({
      x: x - Math.sin(angle) * 4.8 * side,
      y: y + Math.cos(angle) * 4.8 * side + 1,
      angle,
      surface,
      alpha: surface === "sand" ? 0.44 : 0.28,
      life: 1.0
    });
    if (coveGroundFootprints.length > 84) coveGroundFootprints.shift();
  }

  function spawnCoveSwimFoam(x, y, vx, vy, radius, alpha) {
    coveSwimFoams.push({ x, y, vx, vy, r: radius || 4.5, alpha: alpha || 0.7, life: 1.0 });
    if (coveSwimFoams.length > 72) coveSwimFoams.shift();
  }

  function spawnCoveLandDust(x, y, surface) {
    const pal = surface === "sand" ? "rgba(235, 212, 168, " : surface === "path" ? "rgba(156, 124, 88, " : "rgba(154, 208, 128, ";
    for (let i = 0; i < 2; i++) {
      coveLandDusts.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 20,
        vy: -6 - Math.random() * 10,
        r: 2.0 + Math.random() * 1.8,
        alpha: 0.42,
        color: pal
      });
    }
    if (coveLandDusts.length > 60) coveLandDusts.shift();
  }

  function isFarEnoughCove(list, x, y, minDist) {
    const minSq = minDist * minDist;
    for (let i = 0; i < list.length; i++) {
      const dx = list[i].x - x;
      const dy = list[i].y - y;
      if (dx * dx + dy * dy < minSq) return false;
    }
    return true;
  }

  function isClearOfCoveStructures(x, y, pad) {
    if (x > coveHut.x - pad && x < coveHut.x + coveHut.w + pad && y > coveHut.y - pad && y < coveHut.y + coveHut.h + pad + 18) return false;
    for (let i = 0; i < coveBoulders.length; i++) {
      if (Math.hypot(x - coveBoulders[i].x, y - coveBoulders[i].y) < coveBoulders[i].rx + pad) return false;
    }
    return true;
  }

  function populateCoveWorld() {
    const isDuel = getActiveCoveMap().id === "DUEL_1V1";
    if (isDuel) {
      // Procedurally place hut & cove boulders relative to the S-curve shoreline
      const hutY = 215;
      const shoreAtHut = getCoastlineX(hutY + 48);
      coveHut.x = Math.max(72, Math.min(240, shoreAtHut - 285));
      coveHut.y = hutY;
      coveHut.w = 118;
      coveHut.h = 96;
      coveHut.doorX = coveHut.x + 59;
      coveHut.doorY = coveHut.y + coveHut.h;

      const bY0 = 370, bY1 = 620, bY2 = 430, bY3 = 730;
      coveBoulders[0] = { x: getCoastlineX(bY0) - 95, y: bY0, rx: 22, ry: 16, h: 20 };
      coveBoulders[1] = { x: getCoastlineX(bY1) - 105, y: bY1, rx: 24, ry: 17, h: 22 };
      coveBoulders[2] = { x: getCoastlineX(bY2) + 82, y: bY2, rx: 21, ry: 15, h: 18 };
      coveBoulders[3] = { x: getCoastlineX(bY3) + 65, y: bY3, rx: 22, ry: 16, h: 20 };
    } else {
      coveHut.x = 165; coveHut.y = 540; coveHut.w = 165; coveHut.h = 140; coveHut.doorX = 247; coveHut.doorY = 680;
      coveBoulders[0] = { x: 430, y: 635, rx: 28, ry: 20, h: 24 };
      coveBoulders[1] = { x: 545, y: 925, rx: 32, ry: 22, h: 26 };
      coveBoulders[2] = { x: 790, y: 510, rx: 26, ry: 18, h: 20 };
      coveBoulders[3] = { x: 825, y: 1030, rx: 30, ry: 20, h: 22 };
    }
    coveSeabedStones.length = 0;
    coveKelp.length = 0;
    coveKoi.length = 0;
    coveGrass.length = 0;
    coveWildflowers.length = 0;
    covePathStones.length = 0;
    coveTrees.length = 0;
    coveLilyPads.length = 0;
    coveFrogs.length = 0;
    coveFireflies.length = 0;
    coveSunGlints.length = 0;
    coveTerrainMotifs.length = 0;

    // Seabed Stones & Kelp
    for (let i = 0; i < 160 && coveSeabedStones.length < 46; i++) {
      const y = 90 + hash2(i, 1.3) * 1320;
      const sx = getCoastlineX(y) + 26 + hash2(i, 2.7) * 260;
      if (!isFarEnoughCove(coveSeabedStones, sx, y, 48)) continue;
      if (!isClearOfCoveStructures(sx, y, 22)) continue;
      coveSeabedStones.push({ x: sx, y, rx: 5 + hash2(i, 3.9) * 8, ry: 3.5 + hash2(i, 4.1) * 5.5, rot: hash2(i, 5.5) * Math.PI, tone: hash2(i, 6.2) });
    }

    for (let i = 0; i < 140 && coveKelp.length < 30; i++) {
      const y = 110 + hash2(i, 11.4) * 1280;
      const kx = getCoastlineX(y) + 46 + hash2(i, 12.8) * 230;
      if (!isFarEnoughCove(coveKelp, kx, y, 56)) continue;
      coveKelp.push({ x: kx, y, h: 20 + hash2(i, 13.1) * 18, phase: hash2(i, 14.9) * 6.28 });
    }

    // Water-Only Calico Koi Fish
    const koiPalettes = [
      { base: "#ffffff", spot: "#ff5e3a", fin: "rgba(255, 255, 255, 0.78)" },
      { base: "#ff6b35", spot: "#1f2421", fin: "rgba(255, 190, 150, 0.78)" },
      { base: "#ffd166", spot: "#e63946", fin: "rgba(255, 236, 170, 0.78)" },
      { base: "#f8f9fa", spot: "#f77f00", fin: "rgba(255, 255, 255, 0.78)" }
    ];
    for (let i = 0; i < 45 && coveKoi.length < 12; i++) {
      const y = 160 + hash2(i, 21.1) * 1180;
      const fx = getCoastlineX(y) + 66 + hash2(i, 22.3) * 195;
      if (!isFarEnoughCove(coveKoi, fx, y, 74)) continue;
      coveKoi.push({
        x: fx,
        y,
        angle: hash2(i, 23.7) * Math.PI * 2,
        speed: 17 + hash2(i, 24.5) * 14,
        size: 9.2 + hash2(i, 25.9) * 3.8,
        pal: koiPalettes[coveKoi.length % koiPalettes.length],
        phase: hash2(i, 26.2) * 6.28
      });
    }

    // Asymmetrical Sun Glint Clusters with Gaps
    for (let c = 0; c < 14; c++) {
      const cy = 120 + hash2(c, 31.1) * 1260;
      const cx = getCoastlineX(cy) + 145 + hash2(c, 32.4) * 320;
      const sparks = [];
      const count = 4 + Math.floor(hash2(c, 33.7) * 5);
      for (let s = 0; s < count; s++) {
        sparks.push({
          ox: (hash2(c * 13 + s, 34.2) - 0.5) * 72,
          oy: (hash2(c * 13 + s, 35.8) - 0.5) * 30,
          r: 2.2 + hash2(c * 13 + s, 36.1) * 3.2,
          phase: hash2(c * 13 + s, 37.9) * 6.28
        });
      }
      coveSunGlints.push({ cx, cy, sparks });
    }

    // Beach Coconut Palm Trees along Sandy Berm (depthCm -44 to -12)
    for (let i = 0; i < 240 && coveTrees.length < 10; i++) {
      const y = 110 + hash2(i, 101.3) * 1280;
      const shoreX = getCoastlineX(y);
      const signedDist = -134 + hash2(i, 102.7) * 88;
      const x = shoreX + signedDist;
      if (!isClearOfCoveStructures(x, y, 54)) continue;
      if (distToCovePath(x, y) < 1.35) continue;
      if (!isFarEnoughCove(coveTrees, x, y, 138)) continue;
      coveTrees.push({ x, y, type: "palm", scale: 0.78 + hash2(i, 103.5) * 0.52, lean: 0.85 + hash2(i, 104.9) * 0.4, phase: hash2(i, 105.2) * 6.28 });
    }

    // Inland Meadow Trees (Oak, Pine, Willow, Sakura, Maple, Cypress, Birch, Baobab)
    const meadowTreeTypes = ["oak", "pine", "willow", "sakura", "maple", "cypress", "birch", "baobab"];
    for (let i = 0; i < 360 && coveTrees.length < 30; i++) {
      const x = 95 + hash2(i, 61.2) * 445;
      const y = 110 + hash2(i, 62.8) * 1280;
      const b = getBathymetry(x, y);
      if (b.depthCm >= -50) continue;
      if (!isClearOfCoveStructures(x, y, 64)) continue;
      if (distToCovePath(x, y) < 1.45) continue;
      if (!isFarEnoughCove(coveTrees, x, y, 132)) continue;
      coveTrees.push({ x, y, type: meadowTreeTypes[coveTrees.length % meadowTreeTypes.length], scale: 0.76 + hash2(i, 63.4) * 0.56, lean: 0, phase: hash2(i, 64.1) * 6.28 });
    }

    // 4 Grass Varieties
    const grassTypes = ["meadow", "reed", "fescue", "fern", "berry", "holly", "azalea", "bamboo_bush"];
    for (let i = 0; i < 850 && coveGrass.length < 240; i++) {
      const x = 75 + hash2(i, 41.1) * 490;
      const y = 95 + hash2(i, 42.7) * 1310;
      if (!isClearOfCoveStructures(x, y, 24)) continue;
      if (distToCovePath(x, y) < 1.25) continue;
      const b = getBathymetry(x, y);
      if (b.signedDist >= -132) continue;
      if (!isFarEnoughCove(coveGrass, x, y, 36)) continue;
      if (!isFarEnoughCove(coveTrees, x, y, 28)) continue;
      let gType = grassTypes[coveGrass.length % grassTypes.length];
      if (b.signedDist > -175 && hash2(i, 47.2) > 0.35) gType = "reed";
      coveGrass.push({ x, y, type: gType, height: 13 + hash2(i, 44.8) * 9, bendAngle: 0, bendVel: 0, phase: hash2(i, 45.2) * 6.28, tint: hash2(i, 46.9) });
    }

    // 5 Wildflower Varieties
    const flowerColors = ["#ffd166", "#ff8fa3", "#a0c4ff", "#ffffff", "#cdb4db", "#ff9f1c", "#72efdd"];
    const flowerTypes = ["daisy", "bluebell", "tulip", "clover", "sunburst"];
    for (let i = 0; i < 550 && coveWildflowers.length < 95; i++) {
      const x = 85 + hash2(i, 51.3) * 470;
      const y = 105 + hash2(i, 52.9) * 1290;
      if (!isClearOfCoveStructures(x, y, 22)) continue;
      if (distToCovePath(x, y) < 1.25) continue;
      const b = getBathymetry(x, y);
      if (b.signedDist >= -140) continue;
      if (!isFarEnoughCove(coveWildflowers, x, y, 40)) continue;
      if (!isFarEnoughCove(coveTrees, x, y, 26)) continue;
      coveWildflowers.push({ x, y, type: flowerTypes[coveWildflowers.length % flowerTypes.length], color: flowerColors[coveWildflowers.length % flowerColors.length], size: 3.4 + hash2(i, 53.7) * 2.0, phase: hash2(i, 54.4) * 6.28 });
    }

    // Path Cobblestones
    for (let i = 0; i < 420 && covePathStones.length < 95; i++) {
      const x = 90 + hash2(i, 91.2) * 540;
      const y = 120 + hash2(i, 92.7) * 1260;
      const b = getBathymetry(x, y);
      if (b.signedDist >= -130) continue;
      const pDist = distToCovePath(x, y);
      if (pDist > 1.02) continue;
      if (!isFarEnoughCove(covePathStones, x, y, 28)) continue;
      covePathStones.push({ x, y, rx: 2.5 + hash2(i, 93.4) * 3.5, ry: 1.7 + hash2(i, 94.1) * 2.2, rot: hash2(i, 95.3) * Math.PI, edge: pDist > 0.72 });
    }

    // Spaced Lily Pads & Water-Only Frogs
    const pondCenters = [
      { x: getCoastlineX(360) + 140, y: 360 },
      { x: getCoastlineX(1120) + 145, y: 1120 }
    ];
    for (let cIdx = 0; cIdx < pondCenters.length; cIdx++) {
      const pc = pondCenters[cIdx];
      for (let attempt = 0; attempt < 220 && coveLilyPads.length < (cIdx + 1) * 6; attempt++) {
        const ang = hash2(attempt + cIdx * 300, 71.1) * Math.PI * 2;
        const rad = 24 + hash2(attempt + cIdx * 300, 72.4) * 175;
        const lx = pc.x + Math.cos(ang) * rad * 0.72;
        const ly = pc.y + Math.sin(ang) * rad * 1.15;
        const lBath = getBathymetry(lx, ly);
        if (lBath.depthCm < 22 || lBath.depthCm > 62) continue;
        if (!isFarEnoughCove(coveLilyPads, lx, ly, 86)) continue;
        if (!isFarEnoughCove(coveSeabedStones, lx, ly, 36)) continue;
        coveLilyPads.push({ x: lx, y: ly, r: 12.5 + hash2(attempt, 73.8) * 4.5, hasLotus: coveLilyPads.length % 3 === 0, lotusWhite: coveLilyPads.length % 6 === 0, rot: hash2(attempt, 74.2) * Math.PI * 2, phase: hash2(attempt, 75.5) * 6.28 });
      }
    }

    for (let i = 0; i < Math.min(4, coveLilyPads.length); i++) {
      const padIdx = (i * 2) % coveLilyPads.length;
      coveFrogs.push({
        padIdx,
        x: coveLilyPads[padIdx].x,
        y: coveLilyPads[padIdx].y,
        hopTimer: 1.8 + i * 1.2,
        hopProgress: 0,
        swimKickPhase: i * 1.3,
        fromX: coveLilyPads[padIdx].x,
        fromY: coveLilyPads[padIdx].y,
        toX: coveLilyPads[padIdx].x,
        toY: coveLilyPads[padIdx].y,
        facing: 0
      });
    }

    // Fireflies & Soft Tonal Motifs
    for (let i = 0; i < 28; i++) {
      coveFireflies.push({ x: 110 + hash2(i, 81.2) * 460, y: 120 + hash2(i, 82.9) * 1260, phase: hash2(i, 83.4) * 6.28, radius: 16 + hash2(i, 84.7) * 24 });
    }
    for (let i = 0; i < 80; i++) {
      const mx = 70 + hash2(i, 121.3) * 540;
      const my = 80 + hash2(i, 122.7) * 1340;
      const mb = getBathymetry(mx, my);
      if (mb.depthCm > -2) continue;
      coveTerrainMotifs.push({ x: mx, y: my, rx: 26 + hash2(i, 123.4) * 38, ry: 15 + hash2(i, 124.8) * 20, rot: (hash2(i, 125.1) - 0.5) * 0.6, warm: hash2(i, 126.9) > 0.5, isSand: mb.signedDist > -135 });
    }
  }

  function updateCoveEnvironment(dt) {
    coveEnv.simTime += dt;

    for (let i = coveRipples.length - 1; i >= 0; i--) {
      const r = coveRipples[i];
      r.radius += r.speed * dt;
      r.alpha -= dt * 0.48;
      if (r.radius >= r.maxRadius || r.alpha <= 0) coveRipples.splice(i, 1);
    }

    for (let i = coveWaterFootprints.length - 1; i >= 0; i--) {
      const fp = coveWaterFootprints[i];
      fp.life -= dt * 0.42;
      fp.scale += dt * 0.28;
      fp.alpha -= dt * 0.34;
      if (fp.life <= 0 || fp.alpha <= 0) coveWaterFootprints.splice(i, 1);
    }

    for (let i = coveGroundFootprints.length - 1; i >= 0; i--) {
      coveGroundFootprints[i].life -= dt * 0.085;
      if (coveGroundFootprints[i].life <= 0) coveGroundFootprints.splice(i, 1);
    }

    for (let i = coveSwimFoams.length - 1; i >= 0; i--) {
      const sf = coveSwimFoams[i];
      sf.x += sf.vx * dt;
      sf.y += sf.vy * dt;
      sf.r += dt * 4.2;
      sf.alpha -= dt * 0.55;
      if (sf.alpha <= 0) coveSwimFoams.splice(i, 1);
    }

    for (let i = coveLandDusts.length - 1; i >= 0; i--) {
      const ld = coveLandDusts[i];
      ld.x += ld.vx * dt;
      ld.y += ld.vy * dt;
      ld.alpha -= dt * 0.9;
      if (ld.alpha <= 0) coveLandDusts.splice(i, 1);
    }

    // Wind & Fighter Grass Brush Deflection
    for (let i = 0; i < coveGrass.length; i++) {
      const g = coveGrass[i];
      for (let j = 0; j < balls.length; j++) {
        const b = balls[j];
        if (!b || b.hp <= 0) continue;
        const dx = g.x - b.x;
        const dy = g.y - b.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < 625 && dSq > 0.01) {
          const push = ((25 - Math.sqrt(dSq)) / 25) * 0.55 * (dx >= 0 ? 1 : -1);
          g.bendVel += (push - g.bendAngle) * 18 * dt;
        }
      }
      g.bendVel += -g.bendAngle * 14 * dt;
      g.bendVel *= Math.pow(0.12, dt);
      g.bendAngle = Math.max(-0.55, Math.min(0.55, g.bendAngle + g.bendVel * dt));
    }

    // Water-Only Koi Fish
    for (let i = 0; i < coveKoi.length; i++) {
      const f = coveKoi[i];
      f.angle += Math.sin(coveEnv.simTime * 0.95 + f.phase) * 0.72 * dt;
      let nx = f.x + Math.cos(f.angle) * f.speed * dt;
      let ny = f.y + Math.sin(f.angle) * f.speed * dt;
      const b = getBathymetry(nx, ny);
      if (b.depthCm <= 12 || b.signedDist > 290) {
        const inwardAngle = b.depthCm <= 12 ? 0 : Math.PI;
        f.angle = inwardAngle + (hash2(i, coveEnv.simTime) - 0.5) * 1.1;
        nx = Math.max(b.shoreX + 46, Math.min(b.shoreX + 285, f.x + Math.cos(f.angle) * f.speed * dt));
        ny = f.y + Math.sin(f.angle) * f.speed * dt;
      }
      f.x = nx;
      f.y = ny;
      if (f.y < 100) f.y = WORLD.height - 120;
      if (f.y > WORLD.height - 100) f.y = 120;
    }

    // Water-Only Lily Pad Frogs
    for (let i = 0; i < coveFrogs.length; i++) {
      const fr = coveFrogs[i];
      fr.swimKickPhase += dt * 9.5;
      if (fr.hopProgress > 0) {
        fr.hopProgress += dt * 1.85;
        const t = Math.min(1, fr.hopProgress);
        let nx = fr.fromX + (fr.toX - fr.fromX) * t;
        const ny = fr.fromY + (fr.toY - fr.fromY) * t - Math.sin(t * Math.PI) * 10;
        const fBath = getBathymetry(nx, ny);
        if (fBath.depthCm <= 12) nx = fBath.shoreX + 52;
        fr.x = nx;
        fr.y = ny;
        if (Math.random() < dt * 7) spawnCoveRipple(fr.x, fr.y + 2, 24, 0.42);
        if (t >= 1) {
          fr.hopProgress = 0;
          fr.x = fr.toX;
          fr.y = fr.toY;
          spawnCoveRipple(fr.x, fr.y, 34, 0.65);
        }
      } else {
        fr.hopTimer -= dt;
        if (fr.hopTimer <= 0 && coveLilyPads.length > 1) {
          fr.hopTimer = 2.6 + (i % 3) * 1.3;
          let bestIdx = (fr.padIdx + 1) % coveLilyPads.length;
          let bestDist = Infinity;
          for (let p = 0; p < coveLilyPads.length; p++) {
            if (p === fr.padIdx) continue;
            const d = Math.hypot(coveLilyPads[p].x - fr.x, coveLilyPads[p].y - fr.y);
            if (d < 240 && d < bestDist) {
              bestDist = d;
              bestIdx = p;
            }
          }
          fr.padIdx = bestIdx;
          fr.fromX = fr.x;
          fr.fromY = fr.y;
          fr.toX = coveLilyPads[bestIdx].x;
          fr.toY = coveLilyPads[bestIdx].y;
          fr.facing = Math.atan2(fr.toY - fr.fromY, fr.toX - fr.fromX);
          fr.hopProgress = 0.01;
        }
      }
    }

    // Hut roof transparency when any living fighter steps inside
    let anyInside = false;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b && b.hp > 0 && b.x > coveHut.x + 6 && b.x < coveHut.x + coveHut.w - 6 && b.y > coveHut.y + 6 && b.y < coveHut.y + coveHut.h - 4) {
        anyInside = true;
        break;
      }
    }
    const targetRoofAlpha = anyInside ? 0.16 : 1.0;
    coveHut.roofAlpha += (targetRoofAlpha - coveHut.roofAlpha) * Math.min(1, dt * 8);

    // Update live Cove Depth HUD badge for active striker
    const st = balls[activeTurnIndex];
    const dot = document.getElementById("coveDepthDot");
    const txt = document.getElementById("coveDepthText");
    if (st && st.hp > 0 && dot && txt) {
      const bath = getBathymetry(st.x, st.y);
      if (bath.depthCm <= 0.5) {
        const mat = getGroundMaterial(st.x, st.y);
        const label = mat === "path" ? "Trail" : mat === "sand" ? "Beach" : "Meadow";
        dot.style.background = "#7ae582";
        dot.style.boxShadow = "0 0 6px #7ae582";
        txt.textContent = `${label} · 0cm`;
      } else if (bath.zone === "knee") {
        dot.style.background = "#48cae4";
        dot.style.boxShadow = "0 0 6px #48cae4";
        txt.textContent = `Knee-Deep · ${Math.round(bath.depthCm)}cm`;
      } else if (bath.zone === "waist") {
        dot.style.background = "#0096c7";
        dot.style.boxShadow = "0 0 6px #0096c7";
        txt.textContent = `Waist-Deep · ${Math.round(bath.depthCm)}cm`;
      } else {
        dot.style.background = "#3a86ff";
        dot.style.boxShadow = "0 0 6px #3a86ff";
        txt.textContent = `Deep Cove · ${Math.round(bath.depthCm)}cm`;
      }
    }
  }

  function getCovePalette() {
    if (coveEnv.timeOfDay === "dusk") {
      return {
        meadow: "#446638",
        sand: "#c4a276",
        dampSand: "#ab875a",
        shallow: "rgba(64, 168, 174, 0.56)",
        knee: "rgba(34, 126, 152, 0.72)",
        waist: "rgba(20, 82, 118, 0.86)",
        deepTop: "#165278",
        deepMid: "#0e3554",
        deepFar: "#081f36",
        glint: "rgba(255, 206, 132, 0.88)",
        shadowAlpha: 0.24,
        ambientOverlay: "rgba(255, 132, 72, 0.14)"
      };
    }
    if (coveEnv.timeOfDay === "night") {
      return {
        meadow: "#1b362b",
        sand: "#666258",
        dampSand: "#524e45",
        shallow: "rgba(26, 78, 96, 0.62)",
        knee: "rgba(16, 54, 78, 0.78)",
        waist: "rgba(10, 34, 58, 0.90)",
        deepTop: "#0d2e4a",
        deepMid: "#071b30",
        deepFar: "#040f1c",
        glint: "rgba(196, 232, 255, 0.78)",
        shadowAlpha: 0.34,
        ambientOverlay: "rgba(8, 18, 38, 0.42)"
      };
    }
    return {
      meadow: "#5b8c42",
      sand: "#e2c792",
      dampSand: "#c9a96e",
      shallow: "rgba(86, 214, 204, 0.50)",
      knee: "rgba(38, 168, 186, 0.68)",
      waist: "rgba(18, 114, 154, 0.84)",
      deepTop: "#1878a6",
      deepMid: "#10547d",
      deepFar: "#0a3656",
      glint: "rgba(255, 252, 224, 0.92)",
      shadowAlpha: 0.22,
      ambientOverlay: null
    };
  }

  function drawRoundedRectPath(c, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function renderCoveBaseTerrain(pal) {
    const pad = WORLD.cushionPadding;
    const mPat = coveMeadowPatterns[coveEnv.timeOfDay];
    ctx.fillStyle = mPat || pal.meadow;
    ctx.fillRect(-pad, -pad, WORLD.width + pad * 2, WORLD.height + pad * 2);

    // Subtle world-space fBM tonal patches
    for (let i = 0; i < coveTerrainMotifs.length; i++) {
      const tm = coveTerrainMotifs[i];
      if (tm.isSand) continue;
      ctx.save();
      ctx.translate(tm.x, tm.y);
      ctx.rotate(tm.rot);
      ctx.fillStyle = tm.warm ? "rgba(132, 168, 76, 0.08)" : "rgba(42, 78, 34, 0.08)";
      ctx.beginPath();
      ctx.ellipse(0, 0, tm.rx, tm.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Winding Footpath Network
    const pathOuter = coveEnv.timeOfDay === "night" ? "rgba(34, 30, 24, 0.35)" : coveEnv.timeOfDay === "dusk" ? "rgba(112, 86, 56, 0.32)" : "rgba(138, 108, 72, 0.28)";
    const pathBorder = coveEnv.timeOfDay === "night" ? "rgba(34, 30, 24, 0.72)" : coveEnv.timeOfDay === "dusk" ? "rgba(112, 86, 56, 0.65)" : "rgba(138, 108, 72, 0.60)";
    const pathCore = coveEnv.timeOfDay === "night" ? "#363027" : coveEnv.timeOfDay === "dusk" ? "#a6865e" : "#caa878";

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of COVE_PATH_SEGMENTS) {
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const bx = s.ax + (s.bx - s.ax) * t;
        const by = s.ay + (s.by - s.ay) * t;
        const wx = (fbmNoise(bx * 0.012, by * 0.012, 2) - 0.5) * 22;
        const wy = (fbmNoise(bx * 0.012 + 31.7, by * 0.012 + 17.3, 2) - 0.5) * 22;
        pts.push({ x: bx - wx, y: by - wy });
      }
      ctx.strokeStyle = pathOuter;
      ctx.lineWidth = s.w + 14;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.stroke();

      ctx.strokeStyle = pathBorder;
      ctx.lineWidth = s.w + 5;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.stroke();

      ctx.strokeStyle = pathCore;
      ctx.lineWidth = s.w;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.stroke();
    }
    ctx.restore();

    for (const st of covePathStones) {
      ctx.fillStyle = st.edge ? "rgba(110, 98, 82, 0.42)" : "rgba(142, 134, 122, 0.35)";
      ctx.beginPath();
      ctx.ellipse(st.x, st.y, st.rx, st.ry, st.rot, 0, Math.PI * 2);
      ctx.fill();
    }

    // Golden Beach Sand & Damp Shoreline Strip
    const sPat = coveSandPatterns[coveEnv.timeOfDay];
    ctx.fillStyle = sPat || pal.sand;
    ctx.beginPath();
    ctx.moveTo(WORLD.width + pad, -pad);
    for (let y = -pad; y <= WORLD.height + pad; y += 20) {
      const shoreX = getCoastlineX(y);
      ctx.lineTo(shoreX - 138 + Math.sin(y * 0.019) * 20, y);
    }
    ctx.lineTo(WORLD.width + pad, WORLD.height + pad);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.dampSand;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(WORLD.width + pad, -pad);
    for (let y = -pad; y <= WORLD.height + pad; y += 20) {
      const shoreX = getCoastlineX(y);
      ctx.lineTo(shoreX - 36 + Math.sin(y * 0.025) * 8, y);
    }
    ctx.lineTo(WORLD.width + pad, WORLD.height + pad);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1.0;

    // Persistent Ground Footprints
    for (const gf of coveGroundFootprints) {
      const a = Math.max(0, gf.alpha * gf.life);
      ctx.save();
      ctx.translate(gf.x, gf.y);
      ctx.rotate(gf.angle);
      ctx.fillStyle = gf.surface === "sand" ? `rgba(138, 112, 72, ${a.toFixed(3)})` : `rgba(76, 54, 34, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Seabed Sand Ripples, Stones & Swaying Kelp
    ctx.strokeStyle = "rgba(166, 138, 92, 0.24)";
    ctx.lineWidth = 2;
    for (let y = 0; y <= WORLD.height; y += 48) {
      const shoreX = getCoastlineX(y);
      for (let ox = 25; ox < 280; ox += 48) {
        const rx = shoreX + ox + Math.sin(y * 0.04 + ox) * 8;
        ctx.beginPath();
        ctx.arc(rx, y, 16, -0.7, 0.7);
        ctx.stroke();
      }
    }

    for (const st of coveSeabedStones) {
      ctx.fillStyle = st.tone > 0.5 ? "rgba(98, 114, 118, 0.56)" : "rgba(134, 126, 112, 0.52)";
      ctx.beginPath();
      ctx.ellipse(st.x, st.y, st.rx, st.ry, st.rot, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = "rgba(38, 116, 82, 0.66)";
    ctx.fillStyle = "rgba(52, 146, 102, 0.52)";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    for (const k of coveKelp) {
      const sway = Math.sin(coveEnv.simTime * 2.1 + k.phase) * 8;
      ctx.beginPath();
      ctx.moveTo(k.x, k.y);
      ctx.quadraticCurveTo(k.x + sway, k.y - k.h * 0.5, k.x + sway * 1.3, k.y - k.h);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(k.x + sway * 0.65 - 3, k.y - k.h * 0.52, 4.5, 1.8, -0.4, 0, Math.PI * 2);
      ctx.ellipse(k.x + sway * 0.95 + 3, k.y - k.h * 0.78, 4.2, 1.7, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Calico Koi Fish in Shallows
    for (const f of coveKoi) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      const wag = Math.sin(coveEnv.simTime * 7.8 + f.phase) * 0.45;
      const bodyCurve = Math.sin(coveEnv.simTime * 7.8 + f.phase - 0.6) * 1.4;

      ctx.fillStyle = "rgba(10, 32, 44, 0.22)";
      ctx.beginPath();
      ctx.ellipse(1, 3.5, f.size * 1.05, f.size * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = f.pal.fin;
      ctx.beginPath();
      ctx.ellipse(f.size * 0.16, -f.size * 0.54, f.size * 0.38, f.size * 0.17, -0.5 + wag * 0.15, 0, Math.PI * 2);
      ctx.ellipse(f.size * 0.16, f.size * 0.54, f.size * 0.38, f.size * 0.17, 0.5 - wag * 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = f.pal.base;
      ctx.beginPath();
      ctx.moveTo(-f.size * 0.85, bodyCurve * 0.6);
      ctx.quadraticCurveTo(-f.size * 1.28, Math.sin(wag) * 4.5 - 5.0, -f.size * 1.72, Math.sin(wag) * 5.5 - 3.8);
      ctx.lineTo(-f.size * 1.4, Math.sin(wag) * 3.5);
      ctx.lineTo(-f.size * 1.72, Math.sin(wag) * 5.5 + 3.8);
      ctx.quadraticCurveTo(-f.size * 1.28, Math.sin(wag) * 4.5 + 5.0, -f.size * 0.85, bodyCurve * 0.6);
      ctx.fill();

      ctx.fillStyle = f.pal.base;
      ctx.beginPath();
      ctx.moveTo(f.size * 1.05, 0);
      ctx.quadraticCurveTo(f.size * 0.2, -f.size * 0.46 + bodyCurve * 0.4, -f.size * 0.9, bodyCurve * 0.6);
      ctx.quadraticCurveTo(f.size * 0.2, f.size * 0.46 + bodyCurve * 0.4, f.size * 1.05, 0);
      ctx.fill();

      ctx.fillStyle = f.pal.spot;
      ctx.beginPath();
      ctx.ellipse(f.size * 0.26, -f.size * 0.06 + bodyCurve * 0.2, f.size * 0.28, f.size * 0.18, 0.2, 0, Math.PI * 2);
      ctx.ellipse(-f.size * 0.28, f.size * 0.08 + bodyCurve * 0.4, f.size * 0.22, f.size * 0.15, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderMapWaterOnTarget(targetC, pal, vx, vy, vw, vh) {
    const y0 = vy - 24;
    const y1 = vy + vh + 24;
    const xRight = vx + vw + 40;

    targetC.save();
    targetC.beginPath();
    targetC.moveTo(xRight, y0);
    for (let y = y0; y <= y1; y += 16) targetC.lineTo(getCoastlineX(y), y);
    targetC.lineTo(xRight, y1);
    targetC.closePath();
    targetC.clip();

    targetC.fillStyle = pal.shallow;
    targetC.fillRect(vx - 24, y0, vw + 64, y1 - y0);

    targetC.fillStyle = pal.knee;
    targetC.beginPath();
    targetC.moveTo(xRight, y0);
    for (let y = y0; y <= y1; y += 20) targetC.lineTo(getCoastlineX(y) + 115, y);
    targetC.lineTo(xRight, y1);
    targetC.closePath();
    targetC.fill();

    const grad = targetC.createLinearGradient(780, 0, 1220, 0);
    grad.addColorStop(0, pal.waist);
    grad.addColorStop(0.4, pal.deepTop);
    grad.addColorStop(0.75, pal.deepMid);
    grad.addColorStop(1, pal.deepFar);
    targetC.fillStyle = grad;
    targetC.beginPath();
    targetC.moveTo(xRight, y0);
    for (let y = y0; y <= y1; y += 20) targetC.lineTo(getCoastlineX(y) + 295, y);
    targetC.lineTo(xRight, y1);
    targetC.closePath();
    targetC.fill();

    for (let s = 0; s < 5; s++) {
      const offset = 320 + s * 80 + Math.sin(coveEnv.simTime * 1.1 + s) * 12;
      targetC.strokeStyle = s % 2 === 0 ? "rgba(170, 236, 255, 0.14)" : "rgba(6, 24, 42, 0.22)";
      targetC.lineWidth = 5.5;
      targetC.beginPath();
      for (let y = y0; y <= y1; y += 24) {
        const wx = getCoastlineX(y) + offset + Math.sin(y * 0.014 + coveEnv.simTime * 1.4 + s) * 14;
        if (y === y0) targetC.moveTo(wx, y); else targetC.lineTo(wx, y);
      }
      targetC.stroke();
    }

    const waveCycle = (coveEnv.simTime * 0.36) % 1;
    const waveOffset = (1 - waveCycle) * 145;
    const waveAlpha = Math.sin(waveCycle * Math.PI) * 0.65;
    targetC.strokeStyle = `rgba(255, 255, 255, ${waveAlpha.toFixed(3)})`;
    targetC.lineWidth = 4.2;
    targetC.beginPath();
    for (let y = y0; y <= y1; y += 20) {
      const wx = getCoastlineX(y) + waveOffset + Math.sin(y * 0.02 + coveEnv.simTime) * 9;
      if (y === y0) targetC.moveTo(wx, y); else targetC.lineTo(wx, y);
    }
    targetC.stroke();

    targetC.fillStyle = pal.glint;
    for (const cl of coveSunGlints) {
      for (const sp of cl.sparks) {
        const twinkle = Math.sin(coveEnv.simTime * 3.8 + sp.phase);
        if (twinkle < 0.15) continue;
        const r = sp.r * twinkle;
        targetC.beginPath();
        targetC.ellipse(cl.cx + sp.ox, cl.cy + sp.oy, r * 1.9, r * 0.65, 0, 0, Math.PI * 2);
        targetC.fill();
      }
    }

    targetC.restore();

    const swash = Math.sin(coveEnv.simTime * 2.2) * 6;
    targetC.strokeStyle = "rgba(255, 255, 255, 0.82)";
    targetC.lineWidth = 6.2;
    targetC.lineCap = "round";
    targetC.beginPath();
    for (let y = y0; y <= y1; y += 16) {
      const fx = getCoastlineX(y) + swash + Math.sin(y * 0.05) * 3;
      if (y === y0) targetC.moveTo(fx, y); else targetC.lineTo(fx, y);
    }
    targetC.stroke();
  }

  function renderCoveWaterLayers(pal) {
    const pad = WORLD.cushionPadding;
    const y0 = -pad;
    const y1 = WORLD.height + pad;
    const xRight = WORLD.width + pad;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xRight, y0);
    for (let y = y0; y <= y1; y += 16) ctx.lineTo(getCoastlineX(y), y);
    ctx.lineTo(xRight, y1);
    ctx.closePath();
    ctx.clip();

    // 1. Translucent Shallows & Knee-Deep Zone (~27cm)
    ctx.fillStyle = pal.shallow;
    ctx.fillRect(-pad, y0, WORLD.width + pad * 2, y1 - y0);

    ctx.fillStyle = pal.knee;
    ctx.beginPath();
    ctx.moveTo(xRight, y0);
    for (let y = y0; y <= y1; y += 20) ctx.lineTo(getCoastlineX(y) + 115, y);
    ctx.lineTo(xRight, y1);
    ctx.closePath();
    ctx.fill();

    // 2. Waist-Deep Shelf (~70cm) & Deep Ocean Gradient
    const grad = ctx.createLinearGradient(780, 0, 1220, 0);
    grad.addColorStop(0, pal.waist);
    grad.addColorStop(0.4, pal.deepTop);
    grad.addColorStop(0.75, pal.deepMid);
    grad.addColorStop(1, pal.deepFar);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(xRight, y0);
    for (let y = y0; y <= y1; y += 20) ctx.lineTo(getCoastlineX(y) + 295, y);
    ctx.lineTo(xRight, y1);
    ctx.closePath();
    ctx.fill();

    // 3. Rolling Deep Ocean Swells
    for (let s = 0; s < 5; s++) {
      const offset = 320 + s * 80 + Math.sin(coveEnv.simTime * 1.1 + s) * 12;
      ctx.strokeStyle = s % 2 === 0 ? "rgba(170, 236, 255, 0.14)" : "rgba(6, 24, 42, 0.22)";
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      for (let y = y0; y <= y1; y += 24) {
        const wx = getCoastlineX(y) + offset + Math.sin(y * 0.014 + coveEnv.simTime * 1.4 + s) * 14;
        if (y === y0) ctx.moveTo(wx, y);
        else ctx.lineTo(wx, y);
      }
      ctx.stroke();
    }

    // 4. Masked Breaking Waves
    const waveCycle = (coveEnv.simTime * 0.36) % 1;
    const waveOffset = (1 - waveCycle) * 145;
    const waveAlpha = Math.sin(waveCycle * Math.PI) * 0.65;
    ctx.strokeStyle = `rgba(255, 255, 255, ${waveAlpha.toFixed(3)})`;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    for (let y = y0; y <= y1; y += 20) {
      const wx = getCoastlineX(y) + waveOffset + Math.sin(y * 0.02 + coveEnv.simTime) * 9;
      if (y === y0) ctx.moveTo(wx, y);
      else ctx.lineTo(wx, y);
    }
    ctx.stroke();

    // 5. Asymmetrical Sun Glint Clusters with Gaps
    ctx.fillStyle = pal.glint;
    for (const cl of coveSunGlints) {
      for (const sp of cl.sparks) {
        const twinkle = Math.sin(coveEnv.simTime * 3.8 + sp.phase);
        if (twinkle < 0.15) continue;
        const r = sp.r * twinkle;
        ctx.beginPath();
        ctx.ellipse(cl.cx + sp.ox, cl.cy + sp.oy, r * 1.9, r * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Water Footprints, Swim Foam Wakes & Concentric Ripples
    for (const fp of coveWaterFootprints) {
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.angle);
      ctx.scale(fp.scale, fp.scale);
      ctx.strokeStyle = `rgba(255, 255, 255, ${Math.max(0, fp.alpha).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 2.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const sf of coveSwimFoams) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, sf.alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const r of coveRipples) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${Math.max(0, r.alpha).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Frothy Shoreline Swash Foam Ribbon
    const swash = Math.sin(coveEnv.simTime * 2.2) * 6;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
    ctx.lineWidth = 6.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let y = y0; y <= y1; y += 16) {
      const fx = getCoastlineX(y) + swash + Math.sin(y * 0.05) * 3;
      if (y === y0) ctx.moveTo(fx, y);
      else ctx.lineTo(fx, y);
    }
    ctx.stroke();
  }

  function renderCoveLilyPond() {
    for (const lp of coveLilyPads) {
      const bob = Math.sin(coveEnv.simTime * 1.8 + lp.phase) * 1.5;
      ctx.save();
      ctx.translate(lp.x, lp.y + bob);
      ctx.rotate(lp.rot);
      ctx.fillStyle = "#3b8c52";
      ctx.strokeStyle = "#245c34";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, lp.r, 0.25, Math.PI * 2 - 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (lp.hasLotus) {
        ctx.fillStyle = lp.lotusWhite ? "#fff5f7" : "#ff9ebb";
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(2 + Math.cos(pa) * 2.6, -1 + Math.sin(pa) * 2.6, 3.8, 2.1, pa, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#ffd166";
        ctx.beginPath();
        ctx.arc(2, -1, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const fr of coveFrogs) {
      ctx.save();
      ctx.translate(fr.x, fr.y);
      ctx.rotate(fr.facing);
      const isSwimming = fr.hopProgress > 0;
      const kick = isSwimming ? Math.sin(fr.swimKickPhase) : 0;
      const stretch = isSwimming ? 1.18 + kick * 0.08 : 1.0;
      ctx.scale(stretch, 1 / Math.sqrt(stretch));

      if (isSwimming) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7.5, 5.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = "#387654";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      const legExtend = isSwimming ? 3.2 + kick * 2.6 : 0;
      ctx.beginPath();
      ctx.moveTo(-2, -2.5);
      ctx.lineTo(-4.8 - legExtend, -4.5 + kick * 1.4);
      ctx.moveTo(-2, 2.5);
      ctx.lineTo(-4.8 - legExtend, 4.5 - kick * 1.4);
      ctx.stroke();

      ctx.fillStyle = "#4c956c";
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.8, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(2.7, -2.0, 1.25, 0, Math.PI * 2);
      ctx.arc(2.7, 2.0, 1.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderCoveFlora() {
    const wind = Math.sin(coveEnv.simTime * 2.2) * 0.14;
    ctx.lineCap = "round";

    for (let i = 0; i < coveGrass.length; i++) {
      const g = coveGrass[i];
      const sway = wind + Math.sin(coveEnv.simTime * 3.1 + g.phase) * 0.08 + g.bendAngle;
      if (g.type === "reed") {
        ctx.strokeStyle = "#4a8c4a";
        ctx.lineWidth = 2.0;
        for (let b = -1; b <= 1; b++) {
          const tx = g.x + b * 3 + Math.sin(sway) * (g.height + 5);
          const ty = g.y - Math.cos(sway) * (g.height + 5);
          ctx.beginPath();
          ctx.moveTo(g.x + b * 3, g.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          if (b === 0) {
            ctx.fillStyle = "#8d6e4e";
            ctx.beginPath();
            ctx.ellipse(tx, ty + 2, 1.8, 4.2, sway, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (g.type === "fern") {
        ctx.strokeStyle = "#2d7a47";
        ctx.lineWidth = 1.8;
        for (const side of [-1, 1]) {
          const ang = sway + side * 0.55;
          ctx.beginPath();
          ctx.moveTo(g.x, g.y);
          ctx.quadraticCurveTo(g.x + Math.sin(ang) * 8, g.y - 8, g.x + Math.sin(ang) * 14, g.y - 4);
          ctx.stroke();
        }
      } else if (g.type === "fescue") {
        ctx.strokeStyle = "#74b85c";
        ctx.lineWidth = 1.5;
        for (let b = -2; b <= 2; b++) {
          const ang = sway + b * 0.24;
          ctx.beginPath();
          ctx.moveTo(g.x, g.y);
          ctx.lineTo(g.x + Math.sin(ang) * g.height * 0.85, g.y - Math.cos(ang) * g.height * 0.85);
          ctx.stroke();
        }
      } else if (g.type === "berry") {
        ctx.fillStyle = "#2f6f44";
        ctx.beginPath(); ctx.arc(g.x, g.y - 4, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f43f5e";
        ctx.beginPath(); ctx.arc(g.x - 3, g.y - 5, 2.0, 0, Math.PI * 2); ctx.arc(g.x + 3.2, g.y - 3, 2.0, 0, Math.PI * 2); ctx.fill();
      } else if (g.type === "holly") {
        ctx.fillStyle = "#1f5c38";
        ctx.beginPath(); ctx.ellipse(g.x, g.y - 4, 8.5, 5.5, sway * 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ef4444";
        ctx.beginPath(); ctx.arc(g.x + 1, g.y - 5, 1.8, 0, Math.PI * 2); ctx.fill();
      } else if (g.type === "azalea") {
        ctx.fillStyle = "#357a4b";
        ctx.beginPath(); ctx.arc(g.x, g.y - 4, 8.0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f472b6";
        ctx.beginPath(); ctx.arc(g.x - 2.5, g.y - 6, 2.2, 0, Math.PI * 2); ctx.arc(g.x + 2.5, g.y - 4, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (g.type === "bamboo_bush") {
        ctx.strokeStyle = "#4d7c0f";
        ctx.lineWidth = 2.4;
        for (let b = -1; b <= 1; b++) {
          const bx = g.x + b * 3.5;
          ctx.beginPath(); ctx.moveTo(bx, g.y); ctx.lineTo(bx + Math.sin(sway) * 14, g.y - 14); ctx.stroke();
        }
      } else {
        ctx.strokeStyle = g.tint > 0.5 ? "#3e8e41" : "#55a648";
        ctx.lineWidth = 1.8;
        for (let b = -1; b <= 1; b++) {
          const ang = sway + b * 0.16;
          ctx.beginPath();
          ctx.moveTo(g.x + b * 2.5, g.y);
          ctx.lineTo(g.x + b * 2.5 + Math.sin(ang) * g.height, g.y - Math.cos(ang) * g.height);
          ctx.stroke();
        }
      }
    }

    for (let i = 0; i < coveWildflowers.length; i++) {
      const f = coveWildflowers[i];
      const swayX = Math.sin(coveEnv.simTime * 2.8 + f.phase) * 1.8;
      ctx.strokeStyle = "#3a7d44";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + swayX, f.y - 7);
      ctx.stroke();

      const fx = f.x + swayX;
      const fy = f.y - 7;
      ctx.fillStyle = f.color;
      if (f.type === "tulip") {
        ctx.beginPath();
        ctx.arc(fx, fy, f.size * 0.85, 0, Math.PI);
        ctx.fill();
      } else if (f.type === "bluebell") {
        ctx.beginPath();
        ctx.arc(fx + 1.5, fy + 1, f.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.type === "clover") {
        for (let c = 0; c < 3; c++) {
          const ca = (c / 3) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(ca) * 1.8, fy + Math.sin(ca) * 1.8, f.size * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (f.type === "sunburst") {
        for (let p = 0; p < 6; p++) {
          const pa = (p / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(fx + Math.cos(pa) * 2.2, fy + Math.sin(pa) * 2.2, f.size * 0.65, f.size * 0.3, pa, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#8d5524";
        ctx.beginPath();
        ctx.arc(fx, fy, f.size * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(fx, fy, f.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff3b0";
        ctx.beginPath();
        ctx.arc(fx, fy, f.size * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawScallopedCloud(c, cx, cy, rx, ry, lobes, fillStyle) {
    c.fillStyle = fillStyle;
    c.beginPath();
    const steps = lobes * 8;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wave = 1 + 0.14 * Math.sin(a * lobes);
      const px = cx + Math.cos(a) * rx * wave;
      const py = cy + Math.sin(a) * ry * wave;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
  }

  function drawCoveTree(t, pal, c = ctx) {
    c.save();
    c.translate(t.x, t.y);
    const sizeScale = (t.scale || 1.0) * 1.24;
    c.scale(sizeScale, sizeScale);
    const sway = Math.sin(coveEnv.simTime * 1.55 + t.phase) * 3.0;

    // Ground shadow
    c.fillStyle = `rgba(10, 22, 26, ${pal.shadowAlpha})`;
    c.beginPath();
    c.ellipse(7, 3.5, 31, 12, 0, 0, Math.PI * 2);
    c.fill();

    if (t.type === "palm") {
      const leanX = (t.lean || 1.0) * 20 + sway;
      const topY = -82;
      c.fillStyle = "#6f4518";
      c.beginPath();
      c.moveTo(-8, 2);
      c.quadraticCurveTo(-3.5, -7, -4, -16);
      c.lineTo(4, -16);
      c.quadraticCurveTo(4.5, -7, 9, 2);
      c.closePath();
      c.fill();

      // Segmented curved palm trunk with ring texture
      c.strokeStyle = "#7f5539";
      c.lineWidth = 7.4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(leanX * 0.45, -41, leanX, topY);
      c.stroke();

      c.strokeStyle = "rgba(58, 32, 12, 0.42)";
      c.lineWidth = 1.4;
      for (let seg = 1; seg <= 6; seg++) {
        const st = seg / 7;
        const sx = (1 - st) * (1 - st) * 0 + 2 * (1 - st) * st * (leanX * 0.45) + st * st * leanX;
        const sy = st * topY;
        c.beginPath();
        c.moveTo(sx - 3.2, sy);
        c.lineTo(sx + 3.2, sy);
        c.stroke();
      }

      // Coconuts cluster
      c.fillStyle = "#4f2d14";
      c.beginPath();
      c.arc(leanX - 3.8, topY + 3.5, 3.4, 0, Math.PI * 2);
      c.arc(leanX + 3.8, topY + 3.5, 3.4, 0, Math.PI * 2);
      c.arc(leanX, topY + 5.8, 3.2, 0, Math.PI * 2);
      c.fill();

      for (let f = 0; f < 9; f++) {
        const ang = (f / 9) * Math.PI * 2 + sway * 0.025;
        const frondLen = f % 2 === 0 ? 36 : 30;
        c.save();
        c.translate(leanX, topY);
        c.rotate(ang);
        c.strokeStyle = f % 2 === 0 ? "#2b7a38" : "#3d9948";
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(frondLen * 0.55, -4.0, frondLen, 5.0);
        c.stroke();

        c.fillStyle = f % 2 === 0 ? "#2e7d32" : "#4caf50";
        for (let lf = 5; lf < frondLen - 2; lf += 3.8) {
          const tLf = lf / frondLen;
          const ribY = -4.0 * Math.sin(tLf * Math.PI) + 5.0 * tLf * tLf;
          const leafLen = (1 - Math.abs(tLf - 0.45)) * 8.2;
          c.beginPath();
          c.ellipse(lf, ribY - leafLen * 0.45, 1.5, leafLen * 0.58, -0.35, 0, Math.PI * 2);
          c.ellipse(lf, ribY + leafLen * 0.45, 1.5, leafLen * 0.58, 0.35, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    } else if (t.type === "pine") {
      c.fillStyle = "#5c3a21";
      c.beginPath();
      c.moveTo(-6.5, 1);
      c.lineTo(-4.2, -26);
      c.lineTo(4.2, -26);
      c.lineTo(6.5, 1);
      c.closePath();
      c.fill();

      const tiers = [
        { y: -16, w: 32, h: 25, col: "#1f543d", hi: "#3a8462" },
        { y: -33, w: 26, h: 23, col: "#27684b", hi: "#489b74" },
        { y: -49, w: 20, h: 21, col: "#317c5b", hi: "#58b388" },
        { y: -64, w: 14, h: 19, col: "#3d916b", hi: "#6ec99e" }
      ];
      for (let i = 0; i < tiers.length; i++) {
        const tr = tiers[i];
        const tipX = sway * (0.28 + i * 0.14);
        c.fillStyle = tr.col;
        c.beginPath();
        c.moveTo(-tr.w, tr.y);
        c.quadraticCurveTo(-tr.w * 0.45, tr.y - tr.h * 0.35, tipX, tr.y - tr.h);
        c.quadraticCurveTo(tr.w * 0.45, tr.y - tr.h * 0.35, tr.w, tr.y);
        c.quadraticCurveTo(0, tr.y + 4.5, -tr.w, tr.y);
        c.closePath();
        c.fill();
        c.fillStyle = tr.hi;
        c.beginPath();
        c.moveTo(-tr.w * 0.55, tr.y - 2);
        c.quadraticCurveTo(-tr.w * 0.2, tr.y - tr.h * 0.4, tipX, tr.y - tr.h + 2);
        c.lineTo(tipX + 2, tr.y - 2);
        c.closePath();
        c.fill();
      }
    } else if (t.type === "willow") {
      c.fillStyle = "#5c4033";
      c.beginPath();
      c.moveTo(-9, 1);
      c.quadraticCurveTo(-4.5, -18, -5, -36);
      c.lineTo(5, -36);
      c.quadraticCurveTo(4.5, -18, 9, 1);
      c.closePath();
      c.fill();

      drawScallopedCloud(c, sway * 0.5, -48, 31, 20, 8, "#3f6b2c");
      drawScallopedCloud(c, -4 + sway * 0.6, -55, 22, 14, 6, "#5c8d3e");

      const strandCols = ["#6a994e", "#80b918", "#529434"];
      for (let s = -6; s <= 6; s++) {
        const sx = s * 4.5 + sway * 0.65;
        const topY = -46 + Math.abs(s) * 1.2;
        const len = 36 - Math.abs(s) * 1.8;
        const wave = Math.sin(coveEnv.simTime * 2.1 + t.phase + s * 0.6) * 2.8;
        c.strokeStyle = strandCols[Math.abs(s) % strandCols.length];
        c.lineWidth = 2.5;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(sx, topY);
        c.quadraticCurveTo(sx + sway * 0.75 + wave, topY + len * 0.55, sx + sway * 1.2 - wave * 0.5, topY + len);
        c.stroke();
      }
    } else if (t.type === "sakura") {
      c.strokeStyle = "#3b231e";
      c.lineWidth = 6.5;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, 1);
      c.lineTo(0, -30);
      c.moveTo(0, -20);
      c.lineTo(-15 + sway * 0.35, -39);
      c.moveTo(0, -22);
      c.lineTo(15 + sway * 0.35, -37);
      c.stroke();

      drawScallopedCloud(c, sway * 0.85, -45, 32, 21, 8, "#f2789f");
      drawScallopedCloud(c, -11 + sway, -50, 20, 14, 6, "#ff9ebb");
      drawScallopedCloud(c, 11 + sway, -48, 19, 13, 6, "#ffb3c6");
      drawScallopedCloud(c, -2 + sway * 1.1, -57, 16, 11, 5, "#ffe5ec");
    } else if (t.type === "maple") {
      c.fillStyle = "#5c2c1d";
      c.fillRect(-5.5, -30, 11, 31);
      c.strokeStyle = "#5c2c1d";
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(0, -22); c.lineTo(-12, -35);
      c.moveTo(0, -24); c.lineTo(12, -34);
      c.stroke();
      drawScallopedCloud(c, sway * 0.85, -44, 31, 21, 8, "#991b1b");
      drawScallopedCloud(c, -9 + sway, -49, 20, 14, 6, "#dc2626");
      drawScallopedCloud(c, 9 + sway, -47, 19, 13, 6, "#f97316");
      drawScallopedCloud(c, 0 + sway, -55, 14, 10, 5, "#facc15");
    } else if (t.type === "cypress") {
      c.fillStyle = "#4a2c18";
      c.fillRect(-4.5, -24, 9, 25);
      c.fillStyle = "#1b4332";
      c.beginPath();
      c.ellipse(sway * 0.6, -45, 14, 32, sway * 0.02, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#2d6a4f";
      c.beginPath();
      c.ellipse(-2 + sway * 0.7, -48, 10, 24, sway * 0.02, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#40916c";
      c.beginPath();
      c.ellipse(-4 + sway * 0.75, -52, 6, 15, sway * 0.02, 0, Math.PI * 2);
      c.fill();
    } else if (t.type === "birch") {
      c.fillStyle = "#f1f5f9";
      c.strokeStyle = "#1e293b";
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(-5.5, 1); c.lineTo(-4, -36); c.lineTo(4, -36); c.lineTo(5.5, 1); c.closePath();
      c.fill(); c.stroke();
      c.fillStyle = "#1e293b";
      c.fillRect(-4, -11, 8, 2.4);
      c.fillRect(-3.8, -21, 7.6, 2.4);
      c.fillRect(-3.6, -30, 7.2, 2.2);
      drawScallopedCloud(c, sway * 0.85, -47, 28, 19, 8, "#4d7c0f");
      drawScallopedCloud(c, -8 + sway, -52, 16, 12, 6, "#65a30d");
      drawScallopedCloud(c, 6 + sway, -54, 15, 11, 5, "#a3e635");
    } else if (t.type === "baobab") {
      c.fillStyle = "#7c5838";
      c.strokeStyle = "#3f2715";
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(-15, 1);
      c.quadraticCurveTo(-18, -20, -9, -35);
      c.lineTo(9, -35);
      c.quadraticCurveTo(18, -20, 15, 1);
      c.closePath();
      c.fill(); c.stroke();
      drawScallopedCloud(c, sway * 0.7, -43, 35, 17, 8, "#3f6212");
      drawScallopedCloud(c, -13 + sway * 0.8, -41, 17, 12, 6, "#4d7c0f");
      drawScallopedCloud(c, 13 + sway * 0.8, -41, 17, 12, 6, "#65a30d");
      drawScallopedCloud(c, 0 + sway * 0.9, -48, 18, 11, 6, "#84cc16");
    } else {
      c.fillStyle = "#6b4226";
      c.beginPath();
      c.moveTo(-10, 1);
      c.quadraticCurveTo(-5.5, -15, -5.5, -32);
      c.lineTo(5.5, -32);
      c.quadraticCurveTo(5.5, -15, 10, 1);
      c.closePath();
      c.fill();

      drawScallopedCloud(c, sway * 0.8, -44, 32, 22, 8, "#2d5a36");
      drawScallopedCloud(c, -11 + sway * 0.95, -50, 21, 15, 6, "#4c8544");
      drawScallopedCloud(c, 12 + sway * 0.95, -48, 20, 14, 6, "#5c9a4d");
      drawScallopedCloud(c, -3 + sway * 1.1, -58, 17, 12, 5, "#8ab858");
    }
    c.restore();
  }

  function drawCoveBoulder(b, pal, idx = 0, c = ctx) {
    const variants = [
      { base: "#52616b", mid: "#7b8a94", hi: "#a3b1ba", moss: false },
      { base: "#475569", mid: "#64748b", hi: "#94a3b8", moss: true },
      { base: "#9a6b43", mid: "#bf8b5e", hi: "#dbb086", moss: false },
      { base: "#27272a", mid: "#3f3f46", hi: "#71717a", moss: true }
    ];
    const v = variants[Math.abs(idx) % variants.length];
    c.save();
    c.translate(b.x, b.y);
    c.fillStyle = `rgba(10, 22, 26, ${pal.shadowAlpha})`;
    c.beginPath();
    c.ellipse(5, 6, b.rx * 1.05, b.ry * 0.85, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = v.base;
    c.beginPath();
    c.ellipse(0, 0, b.rx, b.ry, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = v.mid;
    c.beginPath();
    c.ellipse(-2, -b.h * 0.42, b.rx * 0.86, b.ry * 0.78, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = v.hi;
    c.beginPath();
    c.ellipse(-5, -b.h * 0.56, b.rx * 0.46, b.ry * 0.38, -0.2, 0, Math.PI * 2);
    c.fill();

    if (v.moss) {
      c.fillStyle = "rgba(74, 222, 128, 0.55)";
      c.beginPath();
      c.ellipse(b.rx * 0.25, -b.h * 0.35, b.rx * 0.42, b.ry * 0.28, 0.2, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function drawCoveHutBase(pal) {
    ctx.fillStyle = `rgba(12, 22, 26, ${pal.shadowAlpha})`;
    drawRoundedRectPath(ctx, coveHut.x + 8, coveHut.y + 10, coveHut.w, coveHut.h, 12);
    ctx.fill();

    ctx.fillStyle = "#c89d6c";
    drawRoundedRectPath(ctx, coveHut.x, coveHut.y, coveHut.w, coveHut.h, 10);
    ctx.fill();

    ctx.strokeStyle = "rgba(110, 72, 38, 0.35)";
    ctx.lineWidth = 1.5;
    for (let py = coveHut.y + 22; py < coveHut.y + coveHut.h - 10; py += 22) {
      ctx.beginPath();
      ctx.moveTo(coveHut.x + 8, py);
      ctx.lineTo(coveHut.x + coveHut.w - 8, py);
      ctx.stroke();
    }

    ctx.fillStyle = "#52796f";
    ctx.beginPath();
    ctx.ellipse(coveHut.x + coveHut.w * 0.5, coveHut.y + coveHut.h * 0.54, 34, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#582f0e";
    ctx.lineWidth = 7.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(coveHut.doorX - 22, coveHut.y + coveHut.h);
    ctx.lineTo(coveHut.x, coveHut.y + coveHut.h);
    ctx.lineTo(coveHut.x, coveHut.y);
    ctx.lineTo(coveHut.x + coveHut.w, coveHut.y);
    ctx.lineTo(coveHut.x + coveHut.w, coveHut.y + coveHut.h);
    ctx.lineTo(coveHut.doorX + 22, coveHut.y + coveHut.h);
    ctx.stroke();
  }

  function drawCoveHutRoof() {
    ctx.save();
    ctx.globalAlpha = coveHut.roofAlpha;
    ctx.fillStyle = "#b07d4f";
    ctx.strokeStyle = "#582f0e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(coveHut.x - 10, coveHut.y + 8);
    ctx.lineTo(coveHut.x + coveHut.w * 0.5, coveHut.y - 34);
    ctx.lineTo(coveHut.x + coveHut.w + 10, coveHut.y + 8);
    ctx.lineTo(coveHut.x + coveHut.w + 10, coveHut.y + coveHut.h + 6);
    ctx.lineTo(coveHut.x - 10, coveHut.y + coveHut.h + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#7f4f24";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(coveHut.x - 10, coveHut.y + 8);
    ctx.lineTo(coveHut.x + coveHut.w + 10, coveHut.y + 8);
    ctx.stroke();
    ctx.restore();
  }

  function renderCoveFlowerFields() {
    activeFlowerFields.forEach(ff => {
      if (ff.turnsRemaining <= 0) return;
      ctx.save();
      const t = coveEnv.simTime;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + ff.x * 0.02);

      // Soft radial floral meadow aura
      const ffGrad = ctx.createRadialGradient(ff.x, ff.y, 12, ff.x, ff.y, ff.radius);
      ffGrad.addColorStop(0, "rgba(251, 113, 133, 0.24)");
      ffGrad.addColorStop(0.65, "rgba(244, 63, 94, 0.13)");
      ffGrad.addColorStop(1, "rgba(244, 114, 182, 0.02)");
      ctx.beginPath();
      ctx.arc(ff.x, ff.y, ff.radius, 0, Math.PI * 2);
      ctx.fillStyle = ffGrad;
      ctx.fill();

      // Rotating dashed petal-vine border
      ctx.save();
      ctx.translate(ff.x, ff.y);
      ctx.rotate(t * 0.18);
      ctx.strokeStyle = `rgba(253, 164, 175, ${(0.55 + pulse * 0.25).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, ff.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 60 🌷 Flowers covering the entire radius, scaled proportionally by healTriggersLeft / 3
      const ratioScale = Math.max(0.25, (ff.healTriggersLeft || 0) / 3);
      ff.flowers.forEach((fl, idx) => {
        if (!fl.visible) return;
        const swayX = Math.sin(t * 2.4 + fl.phase) * 2.4;
        const swayY = Math.cos(t * 2.0 + fl.phase) * 1.4;
        const fx = ff.x + fl.rx + swayX;
        const fy = ff.y + fl.ry + swayY;
        const fScale = (0.78 + Math.sin(t * 3.0 + idx) * 0.1) * (0.65 + 0.35 * ratioScale);

        ctx.save();
        ctx.translate(fx, fy);
        ctx.scale(fScale, fScale);
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("🌷", 0, 0);
        ctx.restore();
      });

      // Sword Emoji at the Centre of the Flower Field
      ctx.save();
      ctx.translate(ff.x, ff.y - 2);
      ctx.rotate(Math.sin(t * 2.2) * 0.08);
      ctx.font = "22px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🗡️", 0, 0);
      ctx.restore();

      // Field Status Pill
      ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
      drawRoundedRectPath(ctx, ff.x - 24, ff.y + ff.radius - 10, 48, 13, 6.5);
      ctx.fill();
      ctx.fillStyle = "#fda4af";
      ctx.font = "bold 8px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`🌷 ${ff.turnsRemaining}t · ${ff.healTriggersLeft}×`, ff.x, ff.y + ff.radius - 3.5);

      ctx.restore();
    });

    if (typeof getAmyHealingAuras === "function") {
      getAmyHealingAuras().forEach(au => {
        ctx.save();
        const grad = ctx.createRadialGradient(au.x, au.y, 8, au.x, au.y, au.radius);
        grad.addColorStop(0, "rgba(244, 114, 182, 0.24)");
        grad.addColorStop(0.7, "rgba(74, 222, 128, 0.14)");
        grad.addColorStop(1, "rgba(74, 222, 128, 0.0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(au.x, au.y, au.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(244, 114, 182, 0.65)";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      });
    }
  }

  function renderCoveAtmosphereOverlay(pal) {
    if (coveEnv.timeOfDay !== "day") {
      for (const ff of coveFireflies) {
        const fx = ff.x + Math.cos(coveEnv.simTime * 0.9 + ff.phase) * ff.radius;
        const fy = ff.y + Math.sin(coveEnv.simTime * 1.2 + ff.phase) * ff.radius * 0.7;
        const pulse = 0.4 + 0.6 * Math.sin(coveEnv.simTime * 4 + ff.phase);
        ctx.fillStyle = `rgba(218, 255, 125, ${(0.85 * pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (pal.ambientOverlay) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = pal.ambientOverlay;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
  }


  // ============================================================
  // SUMI-E INK-BRUSH CHARACTER PROFILES & PORTRAIT RENDERER
  // ============================================================
  const SUMI_PROFILES = {
    mieyun:  { tunic: "#2d8a68", sash: "#ff9ebb", skin: "#fae1d4", hair: "#232533", hat: "sakura",   accent: "#ff85a1" },
    amy:     { tunic: "#e05780", sash: "#ffc2d1", skin: "#fbe4d8", hair: "#2b213a", hat: "circlet",  accent: "#ffd166" },
    brock:   { tunic: "#e85d26", sash: "#f4a261", skin: "#e6b89c", hair: "#3d2314", hat: "headband", accent: "#ffbe0b" },
    hilda:   { tunic: "#1b9aaa", sash: "#90e0ef", skin: "#f7d9c4", hair: "#1d3557", hat: "ribbons",  accent: "#48cae4" },
    roxina:  { tunic: "#6930c3", sash: "#b892ff", skin: "#f2d5e8", hair: "#1f1630", hat: "witchhat", accent: "#80ffdb" },
    galbert: { tunic: "#d99b26", sash: "#fff3b0", skin: "#f0c9a6", hair: "#3b2c1e", hat: "tricorne", accent: "#ffd166" },
    lucius:  { tunic: "#5e2ca5", sash: "#ffd166", skin: "#eed0b8", hair: "#261c2c", hat: "laurel",   accent: "#ffd700" },
    ophelia: { tunic: "#c9184a", sash: "#ffb3c1", skin: "#fce6df", hair: "#2c1824", hat: "veil",     accent: "#ff758f" },
    ignius:  { tunic: "#b91c1c", sash: "#fbbf24", skin: "#f5cba7", hair: "#18181b", hat: "headband", accent: "#f97316" }
  };

  function drawSumiCharacterPortrait(canvasEl, charId, size = 56) {
    if (!canvasEl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvasEl.width = Math.round(size * dpr);
    canvasEl.height = Math.round(size * dpr);
    canvasEl.style.width = size + "px";
    canvasEl.style.height = size + "px";
    const pctx = canvasEl.getContext("2d");
    if (!pctx) return;

    const ch = CHARACTERS.find(c => c.id === charId) || CHARACTERS[0];
    const prof = SUMI_PROFILES[ch.id] || {
      tunic: ch.color || "#2ec4b6",
      sash: "#ffd166",
      skin: "#f7d6bf",
      hair: "#1f2421",
      hat: "none",
      accent: "#ffd166"
    };

    pctx.save();
    pctx.scale(dpr, dpr);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = size * 0.46;

    const bgGrad = pctx.createRadialGradient(cx, cy - r * 0.25, 2, cx, cy, r);
    bgGrad.addColorStop(0, "rgba(255, 255, 255, 0.22)");
    bgGrad.addColorStop(0.65, prof.tunic + "55");
    bgGrad.addColorStop(1, "rgba(10, 24, 32, 0.95)");
    pctx.beginPath();
    pctx.arc(cx, cy, r, 0, Math.PI * 2);
    pctx.fillStyle = bgGrad;
    pctx.fill();

    pctx.save();
    pctx.beginPath();
    pctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
    pctx.clip();

    const sc = size / 56;
    pctx.translate(cx, cy + size * 0.36);
    pctx.scale(sc, sc);

    pctx.fillStyle = "rgba(0, 0, 0, 0.34)";
    pctx.beginPath();
    pctx.ellipse(0, 1, 13, 4.5, 0, 0, Math.PI * 2);
    pctx.fill();

    pctx.strokeStyle = "#14181d";
    pctx.lineWidth = 3.8;
    pctx.lineCap = "round";
    pctx.beginPath();
    pctx.moveTo(-3.8, -14);
    pctx.lineTo(-4.4, -2);
    pctx.moveTo(3.8, -14);
    pctx.lineTo(4.4, -2);
    pctx.stroke();

    pctx.fillStyle = "#14181d";
    pctx.beginPath();
    pctx.ellipse(-4.4, -1.5, 3.3, 1.9, 0, 0, Math.PI * 2);
    pctx.ellipse(4.4, -1.5, 3.3, 1.9, 0, 0, Math.PI * 2);
    pctx.fill();

    pctx.fillStyle = prof.tunic;
    pctx.strokeStyle = "#14181d";
    pctx.lineWidth = 2.4;
    pctx.beginPath();
    pctx.moveTo(-8.2, -28);
    pctx.quadraticCurveTo(-10.2, -18, -9.0, -13);
    pctx.lineTo(9.0, -13);
    pctx.quadraticCurveTo(10.2, -18, 8.2, -28);
    pctx.closePath();
    pctx.fill();
    pctx.stroke();

    pctx.fillStyle = prof.sash;
    pctx.fillRect(-8.0, -19.5, 16.0, 3.2);

    pctx.strokeStyle = "#14181d";
    pctx.lineWidth = 3.6;
    pctx.beginPath();
    pctx.moveTo(-8.2, -27);
    pctx.quadraticCurveTo(-12.2, -21, -10.5, -15.5);
    pctx.moveTo(8.2, -27);
    pctx.quadraticCurveTo(12.2, -21, 10.5, -15.5);
    pctx.stroke();

    pctx.fillStyle = prof.skin;
    pctx.beginPath();
    pctx.arc(-10.5, -15.5, 2.2, 0, Math.PI * 2);
    pctx.arc(10.5, -15.5, 2.2, 0, Math.PI * 2);
    pctx.fill();

    const headY = -36.5;
    pctx.fillStyle = prof.skin;
    pctx.strokeStyle = "#14181d";
    pctx.lineWidth = 2.4;
    pctx.beginPath();
    pctx.arc(0, headY, 9.2, 0, Math.PI * 2);
    pctx.fill();
    pctx.stroke();

    pctx.fillStyle = prof.hair;
    pctx.beginPath();
    pctx.arc(0, headY - 1.5, 9.4, Math.PI * 1.05, Math.PI * 1.95);
    pctx.fill();
    pctx.stroke();

    pctx.fillStyle = "#14181d";
    pctx.beginPath();
    pctx.arc(-2.8, headY + 0.8, 1.3, 0, Math.PI * 2);
    pctx.arc(2.8, headY + 0.8, 1.3, 0, Math.PI * 2);
    pctx.fill();

    pctx.strokeStyle = "#14181d";
    pctx.lineWidth = 2.0;
    if (prof.hat === "sakura") {
      pctx.fillStyle = "#ff85a1";
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        pctx.beginPath();
        pctx.arc(7 + Math.cos(a) * 2.5, headY - 6 + Math.sin(a) * 2.5, 2.3, 0, Math.PI * 2);
        pctx.fill();
      }
      pctx.fillStyle = "#ffd166";
      pctx.beginPath();
      pctx.arc(7, headY - 6, 1.6, 0, Math.PI * 2);
      pctx.fill();
    } else if (prof.hat === "circlet") {
      pctx.strokeStyle = "#ffd166";
      pctx.lineWidth = 2.4;
      pctx.beginPath();
      pctx.moveTo(-8, headY - 4.5);
      pctx.lineTo(8, headY - 4.5);
      pctx.stroke();
      pctx.fillStyle = "#ff70a6";
      pctx.beginPath();
      pctx.moveTo(0, headY - 10);
      pctx.lineTo(3.2, headY - 5.5);
      pctx.lineTo(0, headY - 2.2);
      pctx.lineTo(-3.2, headY - 5.5);
      pctx.closePath();
      pctx.fill();
    } else if (prof.hat === "headband") {
      pctx.strokeStyle = "#ffbe0b";
      pctx.lineWidth = 3.2;
      pctx.beginPath();
      pctx.moveTo(-8.5, headY - 4.2);
      pctx.lineTo(8.5, headY - 4.2);
      pctx.moveTo(-8.5, headY - 4.2);
      pctx.lineTo(-14, headY - 1.2);
      pctx.moveTo(-8.5, headY - 4.2);
      pctx.lineTo(-13.5, headY + 2.2);
      pctx.stroke();
    } else if (prof.hat === "ribbons") {
      pctx.fillStyle = "#48cae4";
      pctx.beginPath();
      pctx.ellipse(-8.8, headY - 6.5, 4.4, 2.3, -0.4, 0, Math.PI * 2);
      pctx.ellipse(8.8, headY - 6.5, 4.4, 2.3, 0.4, 0, Math.PI * 2);
      pctx.fill();
      pctx.stroke();
    } else if (prof.hat === "witchhat") {
      pctx.fillStyle = "#3c096c";
      pctx.beginPath();
      pctx.ellipse(0, headY - 5.5, 14.5, 4.0, 0, 0, Math.PI * 2);
      pctx.fill();
      pctx.stroke();
      pctx.beginPath();
      pctx.moveTo(-8, headY - 6);
      pctx.quadraticCurveTo(0, headY - 22, 6, headY - 20);
      pctx.lineTo(8, headY - 6);
      pctx.closePath();
      pctx.fill();
      pctx.stroke();
    } else if (prof.hat === "tricorne") {
      pctx.fillStyle = "#2b2118";
      pctx.beginPath();
      pctx.moveTo(-13.5, headY - 5);
      pctx.quadraticCurveTo(0, headY - 16, 13.5, headY - 5);
      pctx.quadraticCurveTo(0, headY - 2, -13.5, headY - 5);
      pctx.fill();
      pctx.strokeStyle = "#ffd166";
      pctx.stroke();
    } else if (prof.hat === "laurel") {
      pctx.strokeStyle = "#ffd700";
      pctx.lineWidth = 2.6;
      pctx.beginPath();
      pctx.arc(0, headY - 3.5, 9.8, Math.PI * 1.05, Math.PI * 1.95);
      pctx.stroke();
      pctx.fillStyle = "#ffd700";
      pctx.beginPath();
      pctx.arc(-8.8, headY - 6, 2.2, 0, Math.PI * 2);
      pctx.arc(8.8, headY - 6, 2.2, 0, Math.PI * 2);
      pctx.fill();
    } else if (prof.hat === "veil") {
      pctx.fillStyle = "rgba(255, 117, 143, 0.55)";
      pctx.beginPath();
      pctx.arc(0, headY - 1, 10.8, Math.PI * 0.75, Math.PI * 2.25);
      pctx.fill();
      pctx.fillStyle = "#ff4d6d";
      pctx.beginPath();
      pctx.arc(-6.8, headY - 7.5, 3.6, 0, Math.PI * 2);
      pctx.fill();
      pctx.stroke();
    }

    pctx.restore();
    pctx.beginPath();
    pctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
    pctx.lineWidth = 2.2;
    pctx.strokeStyle = ch.color || "#2ec4b6";
    pctx.stroke();
    pctx.restore();
  }

  function hydrateSumiPortraits(rootEl) {
    const scope = rootEl || document;
    scope.querySelectorAll("canvas[data-sumi-char]").forEach(cv => {
      const charId = cv.getAttribute("data-sumi-char");
      const sz = parseInt(cv.getAttribute("data-sumi-size") || "56", 10);
      drawSumiCharacterPortrait(cv, charId, sz);
    });
  }

