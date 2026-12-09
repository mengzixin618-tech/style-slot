/* Studio-matched winning tag anticipation, luxury aurora-diamond eclipse halo,
   explosive radial burst & voucher launch. Decoupled from prize-tickets.js. */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  const DEFAULT_TUNING = {
    'win.beam': 1,
    'win.prism': 1,
    'win.foil': 1,
    'win.spark': 1,
    'win.dust': 1,
    'win.bounce': 1,
    'win.hitstop': 1,
  };
  const LIMITS = {
    'win.beam': [0.35, 1.65],
    'win.prism': [0, 1.65],
    'win.foil': [0.3, 1.65],
    'win.spark': [0.3, 1.65],
    'win.dust': [0.3, 1.65],
    'win.bounce': [0.45, 1.45],
    'win.hitstop': [0, 1.65],
  };
  const tuning = { ...DEFAULT_TUNING };

  function setTuning(id, value) {
    if (!Object.hasOwn(LIMITS, id) || !Number.isFinite(value)) return false;
    const [lo, hi] = LIMITS[id];
    tuning[id] = clamp(value, lo, hi);
    return true;
  }

  // Tier profiles: T1 Grand Prize = Pure Black-Silk Platinum Card bathed in Imperial 24K Champagne-Gold
  // × Diamond-White × Aurora-Violet Sovereign Light ("黑丝铂金卡 × 彩金极光皇冠"),
  // T2 = Classic Antique Champagne Gold (visibly calmer tier below T1), T3-T5 step down cleanly.
  const PROFILES = {
    T1_PRODUCT: {
      id: 'T1_PRODUCT',
      prismatic: true,
      windup: 0.56,
      hitstop: 0.14,
      hold: 0.78,
      duration: 1.44,
      beamPower: 1.44,
      shake: 4.6,
      foilCount: 84,
      sparkCount: 54,
      dustCount: 78,
      coreRgb: [255, 253, 244],   // incandescent diamond-ivory core
      goldRgb: [255, 214, 118],   // radiant liquid 24K champagne-gold halo
      warmRgb: [238, 158, 48],    // royal warm amber-gold atmospheric bloom
      coolRgb: [206, 130, 255],   // velvet aurora-violet crescent contrast
      foilBase: [
        [255, 226, 144],          // 24K champagne gold leaf
        [238, 184, 82],           // burnished imperial gold
        [252, 253, 255],          // diamond platinum
        [172, 228, 255],          // glacier ice-cyan
        [222, 162, 255],          // aurora orchid
        [255, 210, 178],          // champagne rose-gold gleam
      ],
      sparkTail: [255, 198, 92],
      sparkHead: [255, 253, 242],
      dustRgb: [255, 232, 174],
      rimHex: '#fff0c4',
      auraHex: '#f5b84c',
    },
    T2_GOLD: {
      id: 'T2_GOLD',
      prismatic: false,
      windup: 0.34,
      hitstop: 0.06,
      hold: 0.28,
      duration: 1.16,
      beamPower: 0.88,
      shake: 1.8,
      foilCount: 36,
      sparkCount: 22,
      dustCount: 38,
      coreRgb: [255, 248, 228],
      goldRgb: [232, 192, 122],
      warmRgb: [194, 136, 62],
      coolRgb: [200, 188, 166],
      foilBase: [
        [246, 236, 212],
        [218, 182, 126],
        [234, 202, 146],
        [198, 162, 108],
      ],
      sparkTail: [232, 162, 76],
      sparkHead: [255, 246, 220],
      dustRgb: [240, 208, 146],
      rimHex: '#f0cf8c',
      auraHex: '#c88c42',
    },
    T3_SILVER: {
      id: 'T3_SILVER',
      prismatic: false,
      windup: 0.28,
      hitstop: 0.05,
      hold: 0.22,
      duration: 1.10,
      beamPower: 0.82,
      shake: 0.9,
      foilCount: 32,
      sparkCount: 20,
      dustCount: 34,
      coreRgb: [253, 246, 255],
      goldRgb: [204, 152, 255],
      warmRgb: [139, 82, 238],
      coolRgb: [225, 180, 255],
      foilBase: [[234, 212, 252], [178, 134, 232], [216, 198, 244], [142, 108, 200]],
      sparkTail: [164, 98, 242],
      sparkHead: [252, 240, 255],
      dustRgb: [218, 184, 255],
      rimHex: '#ddb2ff',
      auraHex: '#a76ae8',
    },
    T4_FREESHIP: {
      id: 'T4_FREESHIP',
      prismatic: false,
      windup: 0.23,
      hitstop: 0.036,
      hold: 0.16,
      duration: 0.98,
      beamPower: 0.72,
      shake: 0.65,
      foilCount: 24,
      sparkCount: 14,
      dustCount: 26,
      coreRgb: [240, 251, 255],
      goldRgb: [120, 200, 255],
      warmRgb: [64, 126, 235],
      coolRgb: [172, 228, 255],
      foilBase: [[214, 242, 254], [148, 192, 230], [198, 220, 248], [108, 166, 212]],
      sparkTail: [88, 158, 248],
      sparkHead: [232, 249, 255],
      dustRgb: [160, 214, 255],
      rimHex: '#a6dcff',
      auraHex: '#518fcd',
    },
    T5_POINTS: {
      id: 'T5_POINTS',
      prismatic: false,
      windup: 0.21,
      hitstop: 0.03,
      hold: 0.14,
      duration: 0.96,
      beamPower: 0.66,
      shake: 0.5,
      foilCount: 22,
      sparkCount: 12,
      dustCount: 24,
      coreRgb: [244, 255, 240],
      goldRgb: [122, 224, 164],
      warmRgb: [57, 170, 125],
      coolRgb: [192, 250, 174],
      foilBase: [[204, 244, 218], [128, 202, 164], [198, 226, 178], [108, 178, 152]],
      sparkTail: [85, 190, 146],
      sparkHead: [236, 255, 236],
      dustRgb: [166, 242, 188],
      rimHex: '#a1ebbb',
      auraHex: '#56b78c',
    },
  };

  for (const profile of Object.values(PROFILES)) {
    profile.depart = profile.hold + 0.24 * profile.duration;
    profile.land = profile.hold + profile.duration;
  }

  function profileFor(prizeId) {
    return PROFILES[prizeId] || PROFILES.T2_GOLD;
  }

  function makeRng(seed = 20261206) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Imperial Prismatic Gold dispersion ("彩金极光": warm 24K champagne gold × velvet aurora-violet × glacier ice-cyan × diamond-white)
  const AURORA_STOPS = [
    [0.00, [255, 214, 116]], // right: radiant 24K champagne gold
    [0.14, [246, 168, 66]],  // lower-right: royal liquid amber gold
    [0.25, [206, 128, 255]], // bottom-right transition: velvet aurora-violet
    [0.36, [248, 164, 240]], // bottom-left crescent peak: iridescent rose-orchid
    [0.48, [142, 222, 255]], // left: glacier ice-cyan prism
    [0.64, [255, 232, 164]], // upper-left: spun champagne diamond
    [0.82, [255, 252, 240]], // top-right corner star zone: incandescent diamond-ivory
    [1.00, [255, 214, 116]], // wrap back to right
  ];

  function prismaticTint(angle, strength = 1) {
    const u = ((angle / TAU) % 1 + 1) % 1;
    let lo = AURORA_STOPS[0], hi = AURORA_STOPS[AURORA_STOPS.length - 1];
    for (let i = 0; i < AURORA_STOPS.length - 1; i++) {
      if (u >= AURORA_STOPS[i][0] && u <= AURORA_STOPS[i + 1][0]) {
        lo = AURORA_STOPS[i];
        hi = AURORA_STOPS[i + 1];
        break;
      }
    }
    const f = (u - lo[0]) / Math.max(1e-4, hi[0] - lo[0]);
    const s = clamp(strength, 0, 1.35);
    return [0, 1, 2].map(ch => {
      const target = mix(lo[1][ch], hi[1][ch], f);
      return clamp(Math.round(mix(222, target, clamp(s))), 0, 255);
    });
  }

  const rgba = (rgb, alpha) => 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + clamp(alpha, 0, 1).toFixed(4) + ')';
  const sprite = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
  const coronas = new Map();

  // High-resolution baked Eclipse Halo Ring: razor-sharp diamond-white double filament,
  // cool glacier-cyan aura, and sculpted bottom-left aurora-violet crescent (for T1).
  function coronaTexture(profile, prism) {
    const key = profile.id + ':' + (profile.prismatic ? prism.toFixed(2) : '');
    if (coronas.has(key)) return coronas.get(key);
    const size = 640, r = 188, canvas = sprite(size, size), c = canvas.getContext('2d');
    c.translate(size / 2, size / 2);

    const radial = (extent, stops) => {
      const grad = c.createRadialGradient(0, 0, 0, 0, 0, extent * r);
      for (const [at, color] of stops) grad.addColorStop(at, color);
      c.fillStyle = grad;
      c.fillRect(-size / 2, -size / 2, size, size);
    };

    // Subtle dark eclipse interior right behind the tilted card (soft fade before rim so it never clips spotlight/floor)
    radial(1.04, [
      [0.00, 'rgba(3,5,11,0.88)'],
      [0.64, 'rgba(4,6,14,0.82)'],
      [0.86, 'rgba(6,10,20,0.44)'],
      [1.00, 'rgba(6,10,20,0)'],
    ]);

    c.globalCompositeOperation = 'screen';

    // Wide atmospheric optical halo peaking sharply along r
    radial(1.66, [
      [0.00, 'transparent'],
      [0.44, 'transparent'],
      [0.54, rgba(profile.warmRgb, 0.14)],
      [0.585, rgba(profile.goldRgb, 0.44)],
      [0.602, rgba(profile.coreRgb, 0.90)],
      [0.625, rgba(profile.goldRgb, 0.50)],
      [0.695, rgba(profile.warmRgb, 0.22)],
      [0.83, rgba(profile.warmRgb, 0.06)],
      [1.00, 'transparent'],
    ]);

    if (profile.prismatic && prism > 0.02) {
      const pStr = clamp(prism);
      // Smooth angular diamond-aurora dispersion ring hugging the outer perimeter
      const aura = c.createConicGradient(0, 0, 0);
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * TAU;
        const violetBoost = Math.pow(Math.max(0, Math.cos(a - 2.02)), 2.2);
        const alpha = (0.28 + 0.56 * violetBoost) * pStr;
        aura.addColorStop(i / 48, rgba(prismaticTint(a, prism), alpha));
      }
      c.strokeStyle = aura;
      for (let i = 0; i < 18; i++) {
        const t = (i + 0.5) / 18;
        c.globalAlpha = 0.54 * Math.pow(Math.sin(t * Math.PI), 1.7);
        c.lineWidth = r * 0.015;
        c.beginPath();
        c.arc(0, 0, r * (0.955 + 0.165 * t), 0, TAU);
        c.stroke();
      }
      c.globalAlpha = 1;

      // Sculpted velvet aurora-violet / pearl-orchid crescent glowing under the tilted card's bottom-left edge
      c.save();
      const vx = -r * 0.24, vy = r * 0.90;
      const vGlow = c.createRadialGradient(vx, vy, r * 0.03, vx, vy, r * 0.72);
      vGlow.addColorStop(0.00, rgba([246, 192, 255], 0.68 * pStr));
      vGlow.addColorStop(0.30, rgba([198, 114, 255], 0.50 * pStr));
      vGlow.addColorStop(0.65, rgba([126, 76, 246], 0.20 * pStr));
      vGlow.addColorStop(1.00, 'transparent');
      c.fillStyle = vGlow;
      c.beginPath();
      c.arc(vx, vy, r * 0.72, 0, TAU);
      c.fill();

      // Sculpted warm 24K liquid-gold solar crest kissing the upper-right rim (balances the bottom-left aurora crescent)
      const gx = r * 0.52, gy = -r * 0.78;
      const gGlow = c.createRadialGradient(gx, gy, r * 0.03, gx, gy, r * 0.74);
      gGlow.addColorStop(0.00, rgba([255, 244, 198], 0.72 * pStr));
      gGlow.addColorStop(0.32, rgba([255, 204, 96], 0.52 * pStr));
      gGlow.addColorStop(0.66, rgba([232, 146, 42], 0.22 * pStr));
      gGlow.addColorStop(1.00, 'transparent');
      c.fillStyle = gGlow;
      c.beginPath();
      c.arc(gx, gy, r * 0.74, 0, TAU);
      c.fill();

      // Razor-crisp orchid-violet inner rim kiss along the lower-left arc
      const arcGrad = c.createConicGradient(0, 0, 0);
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * TAU;
        const w = Math.pow(Math.max(0, Math.cos(a - 1.98)), 2.8);
        arcGrad.addColorStop(i / 32, rgba([238, 174, 255], 0.92 * w * pStr));
      }
      c.strokeStyle = arcGrad;
      c.lineWidth = 6.2;
      c.beginPath();
      c.arc(0, 0, r * 1.012, 0.72, 3.18);
      c.stroke();
      c.restore();
    }

    // Whisper-thin double refractive crystalline rings
    c.strokeStyle = rgba(profile.goldRgb, 0.46);
    c.lineWidth = 1.4;
    c.beginPath();
    c.ellipse(0, 0, r * 0.968, r * 0.964, -0.18, 0, TAU);
    c.stroke();

    c.strokeStyle = rgba(profile.goldRgb, 0.34);
    c.lineWidth = 1.1;
    c.beginPath();
    c.ellipse(0, 0, r * 1.042, r * 1.036, 0.16, 0, TAU);
    c.stroke();

    // Soft white-hot ring bloom
    c.strokeStyle = rgba(profile.coreRgb, 0.48);
    c.lineWidth = 7.2;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();

    // Primary razor-sharp incandescent diamond-white core ring (hottest near upper-right corner star & lower-left arc)
    const hotRing = c.createConicGradient(0, 0, 0);
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * TAU;
      const cornerHot = Math.pow(Math.max(0, Math.cos(a + 0.62)), 3) * 0.24;
      const lowerHot = Math.pow(Math.max(0, Math.cos(a - 2.02)), 2.5) * 0.18;
      const intensity = clamp(0.76 + cornerHot + lowerHot);
      hotRing.addColorStop(i / 48, rgba(profile.coreRgb, intensity));
    }
    c.strokeStyle = hotRing;
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();

    // Delicate eccentric fine hair-filaments hugging the halo edge
    const rand = makeRng(8249);
    c.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const outer = i < 14;
      const rad = r * (outer ? 1.018 + rand() * 0.048 : 0.91 + rand() * 0.08);
      const angle = rand() * TAU;
      const span = 0.28 + rand() * 1.15;
      const rgb = profile.prismatic && outer ? prismaticTint(angle + span * 0.5, prism) : profile.goldRgb;
      const paint = c.createConicGradient(angle, 0, 0);
      const end = span / TAU;
      paint.addColorStop(0, rgba(rgb, 0));
      paint.addColorStop(end * 0.5, rgba(rgb, outer ? 0.64 : 0.34));
      paint.addColorStop(end, rgba(rgb, 0));
      paint.addColorStop(1, rgba(rgb, 0));
      c.strokeStyle = paint;
      c.lineWidth = outer ? 0.7 + rand() * 1.2 : 0.45 + rand() * 0.85;
      c.beginPath();
      c.arc(0, 0, rad, angle, angle + span);
      c.stroke();
    }

    if (coronas.size >= 12) coronas.clear();
    coronas.set(key, canvas);
    return canvas;
  }

  const highlights = new Map();
  function highlightSprites(profile) {
    if (highlights.has(profile.id)) return highlights.get(profile.id);

    // Crisp micro-diamond pinpoint stardust mote (razor white pinhead + delicate translucent tier halo)
    const grain = sprite(32, 32), c = grain.getContext('2d');
    const bead = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    bead.addColorStop(0.00, '#ffffff');
    bead.addColorStop(0.16, rgba(profile.coreRgb, 0.96));
    bead.addColorStop(0.32, rgba(profile.goldRgb, 0.68));
    bead.addColorStop(0.54, rgba(profile.warmRgb, 0.16));
    bead.addColorStop(1.00, rgba(profile.warmRgb, 0));
    c.fillStyle = bead;
    c.fillRect(0, 0, 32, 32);

    // Ultra-sharp luxury 8-point diamond star glint (slender needle spikes + crisp lens-flare core)
    const star = sprite(160, 160), g = star.getContext('2d');
    const cx = 80, cy = 80;
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, 46);
    glow.addColorStop(0.00, '#ffffff');
    glow.addColorStop(0.14, rgba(profile.coreRgb, 0.95));
    glow.addColorStop(0.34, rgba(profile.goldRgb, 0.44));
    glow.addColorStop(0.68, rgba(profile.warmRgb, 0.10));
    glow.addColorStop(1.00, 'transparent');
    g.fillStyle = glow;
    g.fillRect(0, 0, 160, 160);

    // Delicate micro concentric lens-flare halo ring
    g.strokeStyle = rgba(profile.goldRgb, 0.28);
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cy, 18, 0, TAU);
    g.stroke();

    g.save();
    g.translate(cx, cy);
    for (let i = 0; i < 8; i++) {
      const primary = i % 2 === 0;
      const len = primary ? 74 : 36;
      const w = primary ? 2.6 : 1.3;
      const grad = g.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0.00, '#ffffff');
      grad.addColorStop(0.35, rgba(profile.coreRgb, primary ? 0.92 : 0.72));
      grad.addColorStop(0.72, rgba(profile.goldRgb, primary ? 0.42 : 0.22));
      grad.addColorStop(1.00, 'transparent');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, -w);
      g.quadraticCurveTo(len * 0.14, -w * 0.25, len, 0);
      g.quadraticCurveTo(len * 0.14, w * 0.25, 0, w);
      g.closePath();
      g.fill();
      g.rotate(TAU / 8);
    }
    g.restore();

    const assets = { grain, star };
    highlights.set(profile.id, assets);
    return assets;
  }

  // Deterministic pinpoint stardust orbits around the Eclipse Halo Ring
  const grainRandom = makeRng(46121);
  const orbitGrains = Array.from({ length: 380 }, (_, i) => {
    const angle = grainRandom() * TAU;
    const band = i % 6;
    const lane = band < 4
      ? 0.96 + (grainRandom() - 0.45) * 0.32
      : 0.72 + grainRandom() * 0.76;
    return {
      angle,
      radius: lane,
      spin: 0.08 + grainRandom() * 0.30,
      drift: 0.06 + grainRandom() * 0.26,
      phase: grainRandom() * TAU,
      speed: 3.5 + grainRandom() * 8.5,
      size: Math.pow(grainRandom(), 3.2),
      star: i % 34 === 0,
    };
  });

  // Deterministic ultra-fine radial starburst hairlines radiating from behind the card
  const rayRandom = makeRng(19427);
  const starburstRays = Array.from({ length: 120 }, (_, i) => {
    const angle = (i / 120) * TAU + (rayRandom() - 0.5) * 0.045;
    const longRay = i % 5 === 0;
    return {
      angle,
      inner: 0.46 + rayRandom() * 0.24,
      outer: longRay ? 1.24 + rayRandom() * 0.32 : 1.02 + rayRandom() * 0.24,
      width: longRay ? 0.85 + rayRandom() * 0.55 : 0.42 + rayRandom() * 0.45,
      alpha: longRay ? 0.48 + rayRandom() * 0.36 : 0.24 + rayRandom() * 0.34,
      phase: rayRandom() * TAU,
      speed: 2.2 + rayRandom() * 4.5,
    };
  });

  // Baked photographic Gaussian-feathered volumetric spotlight sprite (zero hard cone edges!)
  const spotlights = new Map();
  function spotlightSprite(profile) {
    if (spotlights.has(profile.id)) return spotlights.get(profile.id);
    const W = 256, H = 256;
    const canvas = sprite(W, H), c = canvas.getContext('2d');
    const img = c.createImageData(W, H);
    const data = img.data;
    for (let py = 0; py < H; py++) {
      const y = (py + 0.5) / H;
      const halfW = mix(0.16, 0.98, Math.pow(y, 0.80));
      const vert = Math.pow(1 - y, 1.25) * (1 - smooth(0.84, 1.0, y));
      const lampY = Math.exp(-135 * y * y);
      for (let px = 0; px < W; px++) {
        const x = (2 * (px + 0.5) / W) - 1;
        const u = x / halfW;
        const edgeX = 1 - smooth(0.82, 1.0, Math.abs(x));
        // Wide silky theatrical Gaussian cone with subtle volumetric god-rays from top aperture
        const cone = Math.exp(-2.35 * u * u);
        const rayAng = Math.atan2(x, y + 0.20);
        const shafts = 0.62
          + 0.22 * Math.sin(rayAng * 16 + 0.35)
          + 0.14 * Math.sin(rayAng * 29 - 1.15)
          + 0.09 * Math.cos(rayAng * 43 + 1.9);
        const beam = cone * (0.52 + 0.60 * Math.max(0, shafts) * Math.exp(-1.15 * u * u)) * vert;
        const lamp = lampY * Math.exp(-9.5 * x * x);
        const coreMix = clamp(lamp * 0.96 + Math.pow(beam, 1.45) * 0.72);
        const alpha = clamp((beam * 0.72 + lamp * 0.96) * edgeX);
        const idx = 4 * (py * W + px);
        for (let ch = 0; ch < 3; ch++) {
          const mid = mix(profile.warmRgb[ch], profile.goldRgb[ch], clamp(cone * 1.1));
          const col = mix(mid, profile.coreRgb[ch], coreMix);
          data[idx + ch] = Math.min(255, Math.round(col));
        }
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    c.putImageData(img, 0, 0);
    spotlights.set(profile.id, canvas);
    return canvas;
  }

  // Baked luxury Diamond-Aurora Shockwave texture (replaces saturated arcade rainbow!)
  const eruptionWaves = new Map();
  function eruptionWaveTexture(profile, prism) {
    const key = profile.id + ':' + (profile.prismatic ? prism.toFixed(2) : '');
    if (eruptionWaves.has(key)) return eruptionWaves.get(key);
    const size = 560, half = size / 2;
    const wave = sprite(size, size), c = wave.getContext('2d');
    c.translate(half, half);

    const color = c.createConicGradient(0, 0, 0);
    if (profile.prismatic) {
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * TAU;
        color.addColorStop(i / 36, rgba(prismaticTint(a, prism), 1));
      }
    } else {
      color.addColorStop(0, rgba(profile.goldRgb, 1));
      color.addColorStop(0.5, rgba(profile.coreRgb, 1));
      color.addColorStop(1, rgba(profile.goldRgb, 1));
    }

    c.fillStyle = color;
    c.fillRect(-half, -half, size, size);

    const mask = c.createRadialGradient(0, 0, 0, 0, 0, half);
    for (const [at, alpha] of [
      [0.00, 0], [0.58, 0], [0.70, 0.10], [0.78, 0.38],
      [0.835, 0.92], [0.858, 1.00], [0.882, 0.44], [0.925, 0.14], [1.00, 0],
    ]) {
      mask.addColorStop(at, 'rgba(255,255,255,' + alpha + ')');
    }
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = mask;
    c.fillRect(-half, -half, size, size);

    c.globalCompositeOperation = 'screen';
    // Razor-sharp incandescent diamond-white leading edge
    c.strokeStyle = rgba(profile.coreRgb, 0.94);
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(0, 0, half * 0.858, 0, TAU);
    c.stroke();

    // Fine outward radial refractive needles along the wavefront
    const rand = makeRng(33017);
    c.lineCap = 'round';
    for (let i = 0; i < 76; i++) {
      const a = (i / 76) * TAU + (rand() - 0.5) * 0.05;
      const start = half * (0.74 + rand() * 0.08);
      const end = half * (0.87 + rand() * 0.115);
      const rgb = profile.prismatic ? prismaticTint(a, prism) : profile.coreRgb;
      c.strokeStyle = rgba(rgb, 0.28 + rand() * 0.42);
      c.lineWidth = i % 4 === 0 ? 1.5 : 0.75;
      c.beginPath();
      c.moveTo(Math.cos(a) * start, Math.sin(a) * start);
      c.lineTo(Math.cos(a) * end, Math.sin(a) * end);
      c.stroke();
    }

    if (eruptionWaves.size >= 10) eruptionWaves.clear();
    eruptionWaves.set(key, wave);
    return wave;
  }

  function ringRadius(w, h, x, y, tagHeight) {
    return Math.max(4, Math.min(tagHeight * 0.62, w * 0.24, h * 0.36, x * 0.84, (w - x) * 0.84, y * 0.80, (h - y) * 0.76));
  }

  function floorPositionY(h, y, radius) {
    return Math.min(h - 7, Math.max(y + radius * 1.24, h * 0.925));
  }

  // Deep theatrical obsidian stage veil (darkens surrounding tags & floor wash into high-fashion contrast)
  function drawStageVeil(ctx, w, h, x, y, radius, alpha, profile) {
    if (alpha <= 0.005) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    const veil = ctx.createRadialGradient(x, y, radius * 0.35, x, y, Math.max(w, h) * 0.92);
    const tint = profile.prismatic ? [4, 7, 15] : [7, 6, 9];
    veil.addColorStop(0.00, rgba(tint, alpha * 0.54));
    veil.addColorStop(0.45, rgba(tint, alpha * 0.84));
    veil.addColorStop(1.00, rgba([2, 3, 7], clamp(alpha * 1.06)));
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Overhead theatrical volumetric spotlight cone (silky Gaussian-feathered rays, zero hard edges)
  function drawOverheadSpotlight(ctx, w, h, x, y, radius, cardHeight, power, time, profile, frontPass = false) {
    if (power <= 0.004) return;
    const tierGain = profile.prismatic ? 1.0 : profile.id === 'T2_GOLD' ? 0.62 : profile.id === 'T3_SILVER' ? 0.56 : 0.48;
    const beamPower = clamp(power * tierGain * (frontPass ? 0.22 : 1.0), 0, 1.45);
    const coneH = frontPass ? Math.min(h * 0.52, Math.max(y - cardHeight * 0.12, radius * 0.95)) : Math.min(h, y + radius * 1.48);
    const coneW = Math.max(radius * 3.1, cardHeight * 2.35);
    const breath = 0.94 + 0.06 * Math.sin(time * 2.6);
    const tex = spotlightSprite(profile);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = clamp(beamPower * breath);
    ctx.drawImage(tex, x - coneW * 0.5, -2, coneW, Math.max(24, coneH));
    if (!frontPass && beamPower > 0.72) {
      // Extra radiant lamp sheen at top aperture
      ctx.globalAlpha = clamp((beamPower - 0.35) * 0.45 * breath);
      ctx.drawImage(tex, x - coneW * 0.34, -2, coneW * 0.68, Math.max(24, coneH * 0.72));
    }
    ctx.restore();
  }

  // Glossy dark runway floor caustic reflection pool beneath the winning tag
  function drawFloorReflection(ctx, w, h, x, y, radius, power, time, profile) {
    if (power <= 0.005) return;
    const tierGain = profile.prismatic ? 1.0 : profile.id === 'T2_GOLD' ? 0.60 : profile.id === 'T3_SILVER' ? 0.54 : 0.46;
    const p = clamp(power * tierGain, 0, 1.45);
    const fy = floorPositionY(h, y, radius);
    const shimmer = 0.92 + 0.08 * Math.sin(time * 5.2);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Wide ambient sapphire/tier reflection wash stretching gently across the glossy floor
    ctx.save();
    ctx.translate(x, fy);
    ctx.scale(1, 0.115);
    const wideR = Math.max(radius * 2.15, w * 0.28);
    const wide = ctx.createRadialGradient(0, 0, 0, 0, 0, wideR);
    wide.addColorStop(0.00, rgba(profile.goldRgb, 0.42 * p * shimmer));
    wide.addColorStop(0.36, rgba(profile.warmRgb, 0.24 * p));
    if (profile.prismatic) wide.addColorStop(0.66, rgba(profile.coolRgb, 0.09 * p));
    wide.addColorStop(1.00, 'transparent');
    ctx.fillStyle = wide;
    ctx.beginPath();
    ctx.arc(0, 0, wideR, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Tight luminous caustic ellipse directly below the halo
    ctx.save();
    ctx.translate(x, fy);
    ctx.scale(1, 0.095);
    const midR = radius * 1.06;
    const mid = ctx.createRadialGradient(0, 0, 0, 0, 0, midR);
    mid.addColorStop(0.00, rgba(profile.coreRgb, 0.88 * p * shimmer));
    mid.addColorStop(0.32, rgba(profile.goldRgb, 0.62 * p));
    mid.addColorStop(0.72, rgba(profile.warmRgb, 0.16 * p));
    mid.addColorStop(1.00, 'transparent');
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.arc(0, 0, midR, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Razor-thin incandescent floor reflection slit + delicate water-like caustic ripples
    const slitHalf = radius * 0.68;
    const slitGrad = ctx.createLinearGradient(x - slitHalf, fy, x + slitHalf, fy);
    slitGrad.addColorStop(0.00, 'transparent');
    slitGrad.addColorStop(0.28, rgba(profile.goldRgb, 0.42 * p));
    slitGrad.addColorStop(0.50, rgba([255, 255, 255], 0.92 * p * shimmer));
    slitGrad.addColorStop(0.72, rgba(profile.goldRgb, 0.42 * p));
    slitGrad.addColorStop(1.00, 'transparent');
    ctx.fillStyle = slitGrad;
    ctx.fillRect(x - slitHalf, fy - 1.2, slitHalf * 2, 2.4);

    for (const [dy, spanMul, aMul] of [[-4.2, 0.95, 0.30], [3.8, 0.82, 0.24], [7.2, 0.56, 0.16]]) {
      const hw = radius * spanMul;
      const rg = ctx.createLinearGradient(x - hw, fy + dy, x + hw, fy + dy);
      rg.addColorStop(0, 'transparent');
      rg.addColorStop(0.5, rgba(profile.goldRgb, aMul * p * shimmer));
      rg.addColorStop(1, 'transparent');
      ctx.fillStyle = rg;
      ctx.fillRect(x - hw, fy + dy, hw * 2, 1.1);
    }

    ctx.restore();
  }

  // Ultra-fine radial starburst hairlines radiating from behind the tilted card
  function drawStarburstRays(ctx, profile, x, y, radius, stretch, power, time) {
    if (power <= 0.004 || stretch <= 0.05) return;
    const prism = tuning['win.prism'];
    const count = profile.prismatic ? starburstRays.length : Math.round(starburstRays.length * 0.62);

    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';

    for (let i = 0; i < count; i++) {
      const ray = starburstRays[i];
      const twinkle = 0.66 + 0.34 * Math.sin(time * ray.speed + ray.phase);
      const r0 = radius * ray.inner;
      const r1 = radius * mix(ray.inner + 0.14, ray.outer, stretch);
      if (r1 <= r0 + 2) continue;

      const cos = Math.cos(ray.angle), sin = Math.sin(ray.angle);
      const x0 = cos * r0, y0 = sin * r0;
      const x1 = cos * r1, y1 = sin * r1;
      const tint = profile.prismatic ? prismaticTint(ray.angle, prism) : profile.goldRgb;
      const alpha = clamp(ray.alpha * twinkle * power);

      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0.00, rgba(profile.coreRgb, 0));
      grad.addColorStop(0.28, rgba(profile.coreRgb, alpha * 0.94));
      grad.addColorStop(0.62, rgba(tint, alpha * 0.62));
      grad.addColorStop(1.00, rgba(tint, 0));

      ctx.strokeStyle = grad;
      ctx.lineWidth = ray.width;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Eclipse Halo Ring + airy pinpoint diamond stardust constellation
  function drawCorona(ctx, profile, x, y, radius, power, age) {
    if (power <= 0.002) return;
    const extent = radius * (320 / 188);
    const light = highlightSprites(profile);
    ctx.save();
    ctx.translate(x, y);

    ctx.globalAlpha = clamp(power);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(coronaTexture(profile, tuning['win.prism']), -extent, -extent, extent * 2, extent * 2);

    ctx.globalCompositeOperation = 'screen';

    // T1-EXCLUSIVE Sovereign Outer Orbital Crown Ring (double-tier celestial halo, rotating arcs & cardinal diamond nodes)
    if (profile.prismatic && power > 0.02) {
      const rOut = radius * 1.225;
      const crownAlpha = clamp(power * smooth(-0.18, 0.14, age));
      if (crownAlpha > 0.008) {
        ctx.save();
        // Whisper-fine champagne-gold outer celestial orbit ring
        ctx.strokeStyle = rgba([255, 224, 144], 0.34 * crownAlpha);
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(0, 0, rOut, 0, TAU);
        ctx.stroke();

        // Two counter-rotating radiant golden-aurora crescent arcs hugging the outer sovereign ring
        const rotA = -0.62 + age * 0.42;
        const rotB = 2.52 - age * 0.34;
        ctx.lineCap = 'round';
        for (const [startA, span, rgb, lw] of [
          [rotA, 1.38, [255, 218, 122], 3.2],
          [rotA + 0.18, 0.92, [255, 253, 242], 1.35],
          [rotB, 1.24, [196, 134, 255], 2.8],
          [rotB + 0.22, 0.78, [156, 228, 255], 1.25],
        ]) {
          const arcPaint = ctx.createConicGradient(startA, 0, 0);
          const endStop = span / TAU;
          arcPaint.addColorStop(0, rgba(rgb, 0));
          arcPaint.addColorStop(endStop * 0.5, rgba(rgb, 0.76 * crownAlpha));
          arcPaint.addColorStop(endStop, rgba(rgb, 0));
          arcPaint.addColorStop(1, rgba(rgb, 0));
          ctx.strokeStyle = arcPaint;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.arc(0, 0, rOut, startA, startA + span);
          ctx.stroke();
        }

        // 8 orbiting micro-diamond celestial crown nodes along the outer sovereign ring
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + age * 0.26 - 0.35;
          const nx = Math.cos(a) * rOut, ny = Math.sin(a) * rOut;
          const cardinal = i % 2 === 0;
          const twk = 0.62 + 0.38 * Math.sin(age * 6.5 + i * 1.4);
          ctx.globalAlpha = clamp(crownAlpha * (cardinal ? 0.92 : 0.68) * twk);
          if (cardinal) {
            const sp = Math.max(14, radius * 0.24) * (0.78 + 0.28 * twk);
            ctx.drawImage(light.star, nx - sp / 2, ny - sp / 2, sp, sp);
          } else {
            const gp = Math.max(4, radius * 0.065) * (0.85 + 0.25 * twk);
            ctx.drawImage(light.grain, nx - gp / 2, ny - gp / 2, gp, gp);
          }
        }
        ctx.restore();
      }
    }

    const scatter = smooth(0.01, 0.70, age);
    const count = Math.min(orbitGrains.length, Math.round((profile.prismatic ? 340 : profile.dustCount * 5.2) * tuning['win.dust']));
    for (let i = 0; i < count; i++) {
      const p = orbitGrains[i];
      const r = radius * (p.radius + scatter * p.drift);
      const a = p.angle + age * p.spin / Math.max(0.55, p.radius * p.radius);
      const px = r * Math.cos(a), py = r * Math.sin(a);
      const flicker = 0.5 + 0.5 * Math.sin(p.phase + age * p.speed);
      ctx.globalAlpha = clamp(power * (0.24 + 0.76 * flicker) * (0.62 + 0.38 * p.size));
      if (p.star) {
        const size = Math.max(8, radius * 0.21) * (0.34 + 0.84 * Math.pow(flicker, 3));
        ctx.drawImage(light.star, px - size / 2, py - size / 2, size, size);
      } else {
        // Fine pinpoint diamond motes (crisp and delicate)
        const size = Math.max(1.25, radius * (0.015 + 0.044 * p.size)) * (0.82 + 0.34 * flicker);
        ctx.drawImage(light.grain, px - size / 2, py - size / 2, size, size);
      }
    }
    ctx.restore();
  }

  // Explosive eruption flash + twin Diamond-Aurora shockwave rings + fast radial burst needles
  function drawEruptionWave(ctx, width, height, x, y, radius, profile, age) {
    if (age < 0 || age >= 0.78) return;
    const beamMul = tuning['win.beam'];
    const prismMul = tuning['win.prism'];

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Beat 0 (0.00s -> 0.18s): Crisp incandescent diamond core bloom flash ("光效迸发" impact!)
    if (age < 0.22) {
      const flashAttack = smooth(0, 0.022, age);
      const flashDecay = Math.exp(-age * 14.5);
      const flashPower = flashAttack * flashDecay * (profile.prismatic ? 0.96 : 0.68) * clamp(beamMul, 0.5, 1.4);
      if (flashPower > 0.01) {
        const flashR = radius * (0.88 + 0.92 * (1 - Math.exp(-age * 22)));
        const fg = ctx.createRadialGradient(x, y, 0, x, y, flashR);
        fg.addColorStop(0.00, rgba([255, 255, 255], flashPower));
        fg.addColorStop(0.28, rgba(profile.coreRgb, flashPower * 0.74));
        fg.addColorStop(0.58, rgba(profile.goldRgb, flashPower * 0.32));
        fg.addColorStop(1.00, 'transparent');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(x, y, flashR, 0, TAU);
        ctx.fill();
      }
    }

    // T1-EXCLUSIVE Cinema Anamorphic Golden-Diamond Lens Flare Slash right on eruption (0.00s -> 0.62s)
    if (profile.prismatic && age < 0.64) {
      const slashIn = smooth(0, 0.025, age);
      const slashOut = 1 - smooth(0.14, 0.62, age);
      const slashP = slashIn * slashOut * clamp(beamMul, 0.6, 1.35);
      if (slashP > 0.008) {
        const span = Math.max(radius * 3.8, width * 0.64) * (0.52 + 0.48 * (1 - Math.exp(-age * 16)));
        const hRibbon = Math.max(8, radius * 0.14) * (1 - 0.35 * smooth(0.1, 0.6, age));

        // Wide warm champagne-gold horizontal anamorphic wash
        ctx.save();
        ctx.translate(x, y);
        const outerG = ctx.createLinearGradient(-span * 0.5, 0, span * 0.5, 0);
        outerG.addColorStop(0.00, 'transparent');
        outerG.addColorStop(0.24, rgba([206, 134, 255], 0.28 * slashP));
        outerG.addColorStop(0.40, rgba([255, 206, 98], 0.64 * slashP));
        outerG.addColorStop(0.50, rgba([255, 254, 246], 0.96 * slashP));
        outerG.addColorStop(0.60, rgba([255, 206, 98], 0.64 * slashP));
        outerG.addColorStop(0.76, rgba([142, 222, 255], 0.28 * slashP));
        outerG.addColorStop(1.00, 'transparent');
        ctx.fillStyle = outerG;
        ctx.beginPath();
        ctx.moveTo(-span * 0.5, 0);
        ctx.quadraticCurveTo(0, -hRibbon, span * 0.5, 0);
        ctx.quadraticCurveTo(0, hRibbon, -span * 0.5, 0);
        ctx.closePath();
        ctx.fill();

        // Razor-sharp incandescent white-gold horizontal core needle
        const coreSpan = span * 0.78;
        const coreG = ctx.createLinearGradient(-coreSpan * 0.5, 0, coreSpan * 0.5, 0);
        coreG.addColorStop(0.00, 'transparent');
        coreG.addColorStop(0.32, rgba([255, 232, 166], 0.68 * slashP));
        coreG.addColorStop(0.50, rgba([255, 255, 255], 1.0 * slashP));
        coreG.addColorStop(0.68, rgba([255, 232, 166], 0.68 * slashP));
        coreG.addColorStop(1.00, 'transparent');
        ctx.fillStyle = coreG;
        ctx.fillRect(-coreSpan * 0.5, -1.2, coreSpan, 2.4);
        ctx.restore();
      }
    }

    // Twin high-impulse fleeting shockwave rings (explosive snap 0 -> 0.36s, settling cleanly into the single iconic Eclipse Halo!)
    if (profile.prismatic ? prismMul > 0.01 : true) {
      const tex = eruptionWaveTexture(profile, prismMul);
      const room = Math.min(x, width - x, y, height - y);
      const maxExtent = Math.min(radius * 2.02, Math.max(radius * 1.48, room * 1.32));
      const strength = profile.prismatic ? clamp(prismMul) : 0.62;

      // Wave 1: Crisp leading diamond wavefront (0.00s -> 0.34s)
      if (age < 0.35) {
        const u1 = clamp(age / 0.34);
        const ease1 = 1 - Math.pow(1 - u1, 4);
        const ext1 = mix(radius * 0.80, maxExtent, ease1);
        const a1 = smooth(0, 0.02, age) * (1 - smooth(0.10, 0.34, age)) * strength * 0.92;
        if (a1 > 0.005) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-0.14 + age * 0.22);
          ctx.globalAlpha = clamp(a1);
          ctx.drawImage(tex, -ext1, -ext1, ext1 * 2, ext1 * 2);
          ctx.restore();
        }
      }

      // Wave 2: Delicate trailing aurora dispersion ring (0.03s -> 0.40s)
      const age2 = age - 0.035;
      if (age2 > 0 && age2 < 0.38) {
        const u2 = clamp(age2 / 0.36);
        const ease2 = 1 - Math.pow(1 - u2, 3.2);
        const ext2 = mix(radius * 0.74, maxExtent * 0.86, ease2);
        const a2 = smooth(0, 0.03, age2) * (1 - smooth(0.12, 0.36, age2)) * strength * 0.44;
        if (a2 > 0.005) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(0.10 - age2 * 0.16);
          ctx.globalAlpha = clamp(a2);
          ctx.drawImage(tex, -ext2, -ext2, ext2 * 2, ext2 * 2);
          ctx.restore();
        }
      }
    }

    // Fast radial light-needle burst streaks shooting across the ring right on eruption (0.00s -> 0.34s)
    if (age < 0.35) {
      const u = clamp(age / 0.34);
      const streakFade = smooth(0, 0.018, age) * (1 - smooth(0.11, 0.34, age));
      const count = profile.prismatic ? 28 : 14;
      ctx.lineCap = 'round';
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + Math.sin(i * 3.7) * 0.09;
        const speed = 0.88 + (i % 5) * 0.17;
        const headR = radius * (0.76 + (1 - Math.pow(1 - u, 3.6)) * 1.24 * speed);
        const tailR = Math.max(radius * 0.56, headR - radius * (0.36 + 0.18 * (1 - u)));
        const tint = profile.prismatic ? prismaticTint(a, prismMul) : profile.goldRgb;
        const cos = Math.cos(a), sin = Math.sin(a);
        const sg = ctx.createLinearGradient(x + cos * tailR, y + sin * tailR, x + cos * headR, y + sin * headR);
        sg.addColorStop(0, 'transparent');
        sg.addColorStop(0.65, rgba(tint, 0.72 * streakFade));
        sg.addColorStop(1, rgba([255, 255, 255], 0.98 * streakFade));
        ctx.strokeStyle = sg;
        ctx.lineWidth = i % 3 === 0 ? 1.85 : 1.05;
        ctx.beginPath();
        ctx.moveTo(x + cos * tailR, y + sin * tailR);
        ctx.lineTo(x + cos * headR, y + sin * headR);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // Razor-sharp Corner Diamond Star pinned to the tilted card's upper-right corner (and tiny lower-left accent)
  function drawCornerGlints(ctx, x, y, cardWidth, cardHeight, tiltDeg, profile, power, age) {
    if (power <= 0.005) return;
    const light = highlightSprites(profile);
    const openSpread = 0.25 + 0.75 * (1 - Math.pow(1 - clamp(age / 0.24), 4));
    const settleBack = smooth(0.36 + profile.hold, 0.70 + profile.hold, age);
    const rad = ((tiltDeg * (1 - settleBack)) * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const hw = cardWidth * 0.49 * openSpread;
    const hh = cardHeight * 0.47;

    // Upper-right corner of the tilted dark card
    const urX = x + hw * cos - (-hh) * sin;
    const urY = y + hw * sin + (-hh) * cos;
    // Lower-left corner catching the aurora-violet crescent
    const llX = x + (-hw) * cos - hh * sin;
    const llY = y + (-hw) * sin + hh * cos;

    const pop = 1 + 0.46 * Math.exp(-age * 9.5) * smooth(0, 0.03, age);
    const twinkle = 0.86 + 0.14 * Math.sin(age * 7.5);
    const mainSpan = Math.max(46, cardHeight * (profile.prismatic ? 0.52 : 0.38)) * pop * twinkle;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.translate(urX, urY);
    ctx.rotate(age * 0.14);
    ctx.globalAlpha = clamp(power * 0.98);
    ctx.drawImage(light.star, -mainSpan / 2, -mainSpan / 2, mainSpan, mainSpan);
    ctx.restore();

    // Subtle secondary diamond pinpoint on lower-left corner + golden anamorphic kiss on upper-right (T1 only)
    if (profile.prismatic) {
      const flareW = mainSpan * 1.45;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(urX, urY);
      const fg = ctx.createLinearGradient(-flareW * 0.5, 0, flareW * 0.5, 0);
      fg.addColorStop(0.00, 'transparent');
      fg.addColorStop(0.34, rgba([255, 214, 118], 0.42 * power));
      fg.addColorStop(0.50, rgba([255, 254, 246], 0.88 * power));
      fg.addColorStop(0.66, rgba([255, 214, 118], 0.42 * power));
      fg.addColorStop(1.00, 'transparent');
      ctx.fillStyle = fg;
      ctx.fillRect(-flareW * 0.5, -1.1, flareW, 2.2);
      ctx.restore();

      const subSpan = mainSpan * 0.44 * (0.8 + 0.2 * Math.cos(age * 9.2 + 1.1));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(llX, llY);
      ctx.rotate(-age * 0.18 + 0.4);
      ctx.globalAlpha = clamp(power * 0.68);
      ctx.drawImage(light.star, -subSpan / 2, -subSpan / 2, subSpan, subSpan);
      ctx.restore();
    }
  }

  // Editorial tracked-out serif "✦  GRAND PRIZE  ✦" luxury crown caption beneath the halo ring (T1 only)
  function drawGrandPrizeLabel(ctx, width, height, x, y, radius, power, age) {
    if (power <= 0.005) return;
    const text = ctx.canvas.closest('#pack-view')?.dataset.grandPrizeLabel || 'GRAND PRIZE';
    const trackLetters = text === 'GRAND PRIZE';
    const fontSize = clamp(Math.round(radius * 0.138), 9.5, 16.5);
    const fy = floorPositionY(height, y, radius);
    const ringBottom = y + radius * 1.12;
    const idealY = mix(ringBottom, fy - Math.max(14, fontSize * 1.1), 0.44);
    const labelY = clamp(idealY, ringBottom, Math.max(ringBottom, height - Math.max(16, fontSize * 1.15)));
    const reveal = smooth(0.02, 0.22, age);
    const slideY = (1 - reveal) * 4.5;
    const tracking = fontSize * (0.35 + 0.07 * (1 - reveal));

    ctx.save();
    ctx.font = `500 ${fontSize}px "Times New Roman", Georgia, "Songti SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const maxLabelWidth = Math.max(1, width - 36);
    let totalW = trackLetters ? 0 : Math.min(ctx.measureText(text).width, maxLabelWidth);
    const widths = [];
    for (let i = 0; trackLetters && i < text.length; i++) {
      const ch = text[i];
      const cw = ch === ' ' ? fontSize * 0.44 : ctx.measureText(ch).width;
      widths.push(cw);
      totalW += cw + (i < text.length - 1 ? tracking : 0);
    }

    const cx = clamp(x, totalW * 0.5 + 18, width - totalW * 0.5 - 18);
    let cursor = cx - totalW * 0.5;
    const alpha = clamp(power * reveal);
    const py = labelY + slideY;

    // Delicate tapering champagne-gold hairline wings + tiny diamond stars flanking GRAND PRIZE
    const wingGap = Math.max(10, fontSize * 0.95);
    const wingLen = Math.max(18, Math.min(46, radius * 0.34)) * reveal;
    const leftEnd = cx - totalW * 0.5 - wingGap;
    const rightStart = cx + totalW * 0.5 + wingGap;
    ctx.globalCompositeOperation = 'screen';
    if (leftEnd - wingLen > 4) {
      const lg = ctx.createLinearGradient(leftEnd - wingLen, py, leftEnd, py);
      lg.addColorStop(0, 'transparent');
      lg.addColorStop(1, rgba([255, 224, 144], 0.84 * alpha));
      ctx.fillStyle = lg;
      ctx.fillRect(leftEnd - wingLen, py - 0.55, wingLen, 1.1);
    }
    if (rightStart + wingLen < width - 4) {
      const rg = ctx.createLinearGradient(rightStart, py, rightStart + wingLen, py);
      rg.addColorStop(0, rgba([255, 224, 144], 0.84 * alpha));
      rg.addColorStop(1, 'transparent');
      ctx.fillStyle = rg;
      ctx.fillRect(rightStart, py - 0.55, wingLen, 1.1);
    }
    for (const sx of [leftEnd + 2.5, rightStart - 2.5]) {
      const rStar = Math.max(2.6, fontSize * 0.24);
      ctx.fillStyle = rgba([255, 248, 220], 0.94 * alpha);
      ctx.beginPath();
      ctx.moveTo(sx, py - rStar);
      ctx.lineTo(sx + rStar * 0.28, py - rStar * 0.28);
      ctx.lineTo(sx + rStar, py);
      ctx.lineTo(sx + rStar * 0.28, py + rStar * 0.28);
      ctx.lineTo(sx, py + rStar);
      ctx.lineTo(sx - rStar * 0.28, py + rStar * 0.28);
      ctx.lineTo(sx - rStar, py);
      ctx.lineTo(sx - rStar * 0.28, py - rStar * 0.28);
      ctx.closePath();
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(255, 206, 102, 0.96)';
    ctx.shadowBlur = 13;
    ctx.fillStyle = '#fff9e8';

    if (!trackLetters) {
      ctx.direction = document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr';
      ctx.fillText(text, cx, py, maxLabelWidth);
    }
    for (let i = 0; trackLetters && i < text.length; i++) {
      const ch = text[i];
      const cw = widths[i];
      if (ch !== ' ') {
        ctx.fillText(ch, cursor + cw * 0.5, py);
      }
      cursor += cw + tracking;
    }
    ctx.restore();
  }

  // Foreground flare layer (drawn on z-index 4 over the tags, mix-blend-mode: screen)
  function drawFlareAt(ctx, {
    width,
    height,
    x,
    y,
    cardWidth,
    cardHeight,
    cardTiltDeg,
    profile,
    age,
  }) {
    const radius = ringRadius(width, height, x, y, cardHeight);
    const cw = cardWidth || cardHeight * 0.56;
    const tilt = cardTiltDeg ?? (profile.prismatic ? 11.5 : 8);
    const beamMul = tuning['win.beam'];

    // 1. Subtle front atmospheric spotlight haze grazing the top cord & card edge
    const holdFade = 1 - smooth(0.32 + profile.hold, 0.86 + profile.hold, age);
    const flashBoost = 1 + 0.48 * Math.exp(-age * 9.5);
    if (holdFade > 0.005) {
      drawOverheadSpotlight(ctx, width, height, x, y, radius, cardHeight, holdFade * beamMul * flashBoost, age, profile, true);
    }

    // 2. Instant incandescent core flash + twin Diamond-Aurora shockwave rings + radial burst needles
    drawEruptionWave(ctx, width, height, x, y, radius, profile, age);

    // 3. Corner Diamond Star Glint + near-field twinkling diamond stardust
    const attack = smooth(0, 0.08, age);
    const sparkle = attack * holdFade;
    if (sparkle > 0.005) {
      drawCornerGlints(ctx, x, y, cw, cardHeight, tilt, profile, sparkle * clamp(beamMul, 0.5, 1.35), age);

      const light = highlightSprites(profile);
      const orbitR = radius * (1.00 + 0.08 * Math.exp(-age * 7));
      const density = Math.min(orbitGrains.length, Math.round(profile.dustCount * 1.65 * tuning['win.dust']));
      ctx.save();
      ctx.translate(x, y);
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < density; i++) {
        const p = orbitGrains[i];
        const theta = p.angle + 1.48 + age * (0.28 + 0.18 * p.size);
        const distance = orbitR * (0.94 + 0.18 * Math.sin(theta * 2 + 0.4) ** 2 + 0.34 * (p.radius - 0.82) + p.drift * 0.45 * age);
        const px = Math.cos(theta) * distance, py = Math.sin(theta) * distance;
        const flicker = Math.pow(0.5 + 0.5 * Math.sin(p.phase + age * p.speed * 1.4), 2);
        const size = Math.max(1.3, radius * (0.014 + 0.040 * p.size)) * (0.8 + 0.42 * flicker);
        ctx.globalAlpha = clamp(sparkle * (0.28 + 0.72 * flicker));
        ctx.drawImage(light.grain, px - size / 2, py - size / 2, size, size);
      }
      ctx.restore();
    }

    // 4. Editorial "GRAND PRIZE" serif caption below the halo ring (T1 only)
    if (profile.prismatic) {
      const labelFade = 1 - smooth(profile.hold + 0.12, profile.hold + 0.56, age);
      drawGrandPrizeLabel(ctx, width, height, x, y, radius, labelFade * clamp(beamMul, 0.6, 1.25), age);
    }
  }

  // Portal pop-out burst, luminous comet-silk ribbon trail & center-stage landing halo for the horizontal seal
  function drawTicketFlightVfx(ctx, {
    width,
    height,
    originX,
    originY,
    targetX,
    targetY,
    apexLift = height * 0.065,
    ticketWidth = Math.min(width * 0.44, 285),
    ticketHeight = ticketWidth / 1.96,
    cardHeight = height * 0.42,
    profile,
    age,
    flightProgress = 0,
  }) {
    const departAge = age - (profile.hold + 0.22 * profile.duration);
    if (departAge < -0.02) return;
    const beamMul = tuning['win.beam'];
    const prismMul = tuning['win.prism'];
    const light = highlightSprites(profile);
    const radius = ringRadius(width, height, originX, originY, cardHeight);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // 1. Portal Ignition Pop-Out Burst right at the 4th card's star center when the horizontal seal launches!
    if (departAge >= 0 && departAge < 0.46) {
      const pFlash = smooth(0, 0.025, departAge) * Math.exp(-departAge * 12.5) * (profile.prismatic ? 1.0 : 0.72) * clamp(beamMul, 0.5, 1.4);
      if (pFlash > 0.008) {
        const pr = radius * (0.45 + 0.72 * (1 - Math.exp(-departAge * 18)));
        const pg = ctx.createRadialGradient(originX, originY, 0, originX, originY, pr);
        pg.addColorStop(0.00, rgba([255, 255, 255], pFlash));
        pg.addColorStop(0.30, rgba(profile.coreRgb, pFlash * 0.78));
        pg.addColorStop(0.62, rgba(profile.goldRgb, pFlash * 0.34));
        pg.addColorStop(1.00, 'transparent');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(originX, originY, pr, 0, TAU);
        ctx.fill();

        const starSz = Math.max(54, radius * 1.15) * (0.55 + 0.75 * (1 - Math.exp(-departAge * 20)));
        ctx.save();
        ctx.translate(originX, originY);
        ctx.rotate(departAge * 0.8);
        ctx.globalAlpha = clamp(pFlash * 1.05);
        ctx.drawImage(light.star, -starSz / 2, -starSz / 2, starSz, starSz);
        ctx.restore();
      }

      // Crisp micro portal shockwave ring expanding out from the star center
      const ru = clamp(departAge / 0.38);
      const rEase = 1 - Math.pow(1 - ru, 4);
      const ringR = mix(radius * 0.14, radius * 0.92, rEase);
      const rAlpha = smooth(0, 0.025, departAge) * (1 - smooth(0.10, 0.38, departAge)) * (profile.prismatic ? 0.88 : 0.62);
      if (rAlpha > 0.008) {
        ctx.strokeStyle = rgba(profile.coreRgb, rAlpha);
        ctx.lineWidth = mix(2.6, 0.8, rEase);
        ctx.beginPath();
        ctx.arc(originX, originY, ringR, 0, TAU);
        ctx.stroke();

        // 14 crisp micro portal sparks darting radially around the emerging card
        const sc = profile.prismatic ? 16 : 10;
        ctx.lineCap = 'round';
        for (let i = 0; i < sc; i++) {
          const a = (i / sc) * TAU + 0.28;
          const sp = 0.78 + (i % 4) * 0.18;
          const head = radius * (0.18 + rEase * 0.92 * sp);
          const tail = Math.max(radius * 0.10, head - radius * 0.24 * (1 - ru * 0.65));
          const col = profile.prismatic ? prismaticTint(a, prismMul) : profile.goldRgb;
          const cos = Math.cos(a), sin = Math.sin(a);
          const sg = ctx.createLinearGradient(originX + cos * tail, originY + sin * tail, originX + cos * head, originY + sin * head);
          sg.addColorStop(0, 'transparent');
          sg.addColorStop(0.65, rgba(col, rAlpha * 0.8));
          sg.addColorStop(1, rgba([255, 255, 255], rAlpha));
          ctx.strokeStyle = sg;
          ctx.lineWidth = i % 3 === 0 ? 1.8 : 1.0;
          ctx.beginPath();
          ctx.moveTo(originX + cos * tail, originY + sin * tail);
          ctx.lineTo(originX + cos * head, originY + sin * head);
          ctx.stroke();
        }
      }
    }

    // Helper matching the horizontal card's curved parabolic arc from origin -> target
    const arcPoint = (u) => {
      const e = 1 - Math.pow(1 - clamp(u), 3);
      return [
        mix(originX, targetX, e),
        mix(originY, targetY, e) - Math.sin(clamp(u) * Math.PI) * apexLift,
      ];
    };

    // 2. Silky tapered comet-ribbon light trail tracing the parabolic flight path
    if (flightProgress > 0.02 && flightProgress < 0.98) {
      const trailFade = smooth(0.02, 0.12, flightProgress) * (1 - smooth(0.68, 0.98, flightProgress));
      if (trailFade > 0.008) {
        const steps = 20;
        const tailStart = Math.max(0, flightProgress - 0.46);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < steps; i++) {
          const t0 = mix(tailStart, flightProgress, i / steps);
          const t1 = mix(tailStart, flightProgress, (i + 1) / steps);
          const [x0, y0] = arcPoint(t0);
          const [x1, y1] = arcPoint(t1);
          const wFrac = (i + 1) / steps;
          const segAlpha = Math.pow(wFrac, 1.8) * trailFade;
          const tint = profile.prismatic
            ? (i % 2 === 0 ? profile.goldRgb : profile.coolRgb)
            : profile.goldRgb;

          // Wide feathered aurora aura stroke
          ctx.strokeStyle = rgba(tint, segAlpha * 0.34);
          ctx.lineWidth = Math.max(1.5, ticketHeight * 0.22 * wFrac);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          // Razor incandescent pearl-white filament core
          ctx.strokeStyle = rgba(profile.coreRgb, segAlpha * 0.78);
          ctx.lineWidth = Math.max(0.8, 3.2 * wFrac);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }

        // Pinpoint diamond stardust swirling in the ribbon slipstream
        for (let k = 0; k < 16; k++) {
          const frac = k / 16;
          const u = clamp(flightProgress - frac * 0.44);
          const [px, py] = arcPoint(u);
          const swirl = (1 - frac) * 16 + 5;
          const mx = px + Math.sin(k * 2.9 + age * 7) * swirl;
          const my = py + Math.cos(k * 3.7 + age * 6) * swirl * 0.65;
          const twk = 0.5 + 0.5 * Math.sin(age * 12 + k * 1.7);
          const sz = Math.max(2.2, (1 - frac) * 7.5) * (0.75 + 0.35 * twk);
          ctx.globalAlpha = clamp((1 - frac) * trailFade * (0.45 + 0.55 * twk));
          ctx.drawImage(light.grain, mx - sz / 2, my - sz / 2, sz, sz);
        }
        ctx.globalAlpha = 1;
      }
    }

    // 3. Center-stage elliptical luxury landing aura + crystal ripple ring + corner diamond glints!
    const landIn = smooth(0.58, 0.92, flightProgress);
    const endFade = 1 - smooth(profile.land + 0.28, profile.land + 0.62, age);
    const landPower = landIn * endFade * clamp(beamMul, 0.6, 1.3);
    if (landPower > 0.008) {
      const breath = 0.94 + 0.06 * Math.sin(age * 4.8);

      // Soft horizontal elliptical luxury backdrop glow framing the centered horizontal seal
      ctx.save();
      ctx.translate(targetX, targetY);
      ctx.scale(1, 0.56);
      const auraR = ticketWidth * (profile.prismatic ? 0.88 : 0.80);
      const ag = ctx.createRadialGradient(0, 0, ticketWidth * 0.16, 0, 0, auraR);
      ag.addColorStop(0.00, rgba(profile.coreRgb, (profile.prismatic ? 0.44 : 0.30) * landPower * breath));
      ag.addColorStop(0.38, rgba(profile.goldRgb, (profile.prismatic ? 0.42 : 0.26) * landPower * breath));
      if (profile.prismatic) {
        ag.addColorStop(0.64, rgba(profile.warmRgb, 0.22 * landPower));
        ag.addColorStop(0.84, rgba(profile.coolRgb, 0.18 * landPower));
      } else {
        ag.addColorStop(0.72, rgba(profile.warmRgb, 0.14 * landPower));
      }
      ag.addColorStop(1.00, 'transparent');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, TAU);
      ctx.fill();
      ctx.restore();

      // T1-EXCLUSIVE delicate golden-diamond stardust constellation floating around the horizontal seal border
      if (profile.prismatic) {
        ctx.save();
        for (let k = 0; k < 18; k++) {
          const ang = (k / 18) * TAU + age * 0.22;
          const rx = ticketWidth * (0.56 + (k % 3) * 0.08);
          const ry = ticketHeight * (0.64 + ((k + 1) % 3) * 0.12);
          const sx = targetX + Math.cos(ang) * rx;
          const sy = targetY + Math.sin(ang) * ry;
          const twk = 0.42 + 0.58 * Math.sin(age * 9.5 + k * 2.1);
          const sz = Math.max(2.6, ticketHeight * (0.025 + (k % 3) * 0.015)) * (0.7 + 0.45 * twk);
          ctx.globalAlpha = clamp(landPower * twk * 0.85);
          ctx.drawImage(light.grain, sx - sz / 2, sy - sz / 2, sz, sz);
        }
        ctx.restore();
      }

      // Subtle expanding crystal ripple right as the card locks into center stage (flightProgress 0.72 -> 1.0)
      const rippleU = clamp((flightProgress - 0.70) / 0.30);
      if (rippleU > 0.001 && rippleU < 1) {
        const re = 1 - Math.pow(1 - rippleU, 3.2);
        const rx = ticketWidth * (0.50 + 0.24 * re);
        const ry = ticketHeight * (0.50 + 0.30 * re);
        const ra = smooth(0, 0.16, rippleU) * (1 - smooth(0.42, 1.0, rippleU)) * 0.72 * endFade;
        ctx.strokeStyle = rgba(profile.coreRgb, ra);
        ctx.lineWidth = mix(2.0, 0.6, re);
        ctx.beginPath();
        ctx.roundRect(targetX - rx, targetY - ry, rx * 2, ry * 2, 12 + re * 10);
        ctx.stroke();
      }

      // Twin razor-sharp diamond star glints kissing the landed horizontal card's upper-right & lower-left corners!
      const glintPop = 1 + 0.35 * Math.exp(-Math.max(0, age - profile.land * 0.86) * 8);
      const mainSp = Math.max(40, ticketHeight * (profile.prismatic ? 0.56 : 0.42)) * glintPop * breath;
      const urX = targetX + ticketWidth * 0.485;
      const urY = targetY - ticketHeight * 0.475;
      const llX = targetX - ticketWidth * 0.485;
      const llY = targetY + ticketHeight * 0.475;

      ctx.save();
      ctx.translate(urX, urY);
      ctx.rotate(age * 0.16);
      ctx.globalAlpha = clamp(landPower * 0.94);
      ctx.drawImage(light.star, -mainSp / 2, -mainSp / 2, mainSp, mainSp);
      ctx.restore();

      ctx.save();
      ctx.translate(llX, llY);
      ctx.rotate(-age * 0.18 + 0.5);
      ctx.globalAlpha = clamp(landPower * 0.64);
      const subSp = mainSp * 0.56;
      ctx.drawImage(light.star, -subSp / 2, -subSp / 2, subSp, subSp);
      ctx.restore();
    }

    ctx.restore();
  }

  // Deterministic particle table with high-impulse explosive burst distribution
  function createBurstTable(seed = 20261206) {
    const rand = makeRng(seed);
    const maxFoil = 96, maxSpark = 56, maxDust = 96;
    const foils = Array.from({ length: maxFoil }, (_, i) => {
      const angle = i * 2.39996 + (rand() - 0.5) * 0.24;
      const spread = 0.62 + rand() * 1.65;
      return {
        vx: Math.cos(angle) * spread,
        vy: Math.sin(angle) * spread,
        size: 0.0026 + rand() * 0.0056,
        spin: (rand() - 0.5) * 16,
        roll: 5.0 + rand() * 11.5,
        turn: rand() * TAU,
        offset: (rand() - 0.5) * 0.20,
        huePhase: rand() * TAU,
        dichroic: i % 2 === 0,
        colorIndex: i,
      };
    });
    const sparks = Array.from({ length: maxSpark }, (_, i) => {
      const angle = i * 2.39996 + (rand() - 0.5) * 0.26;
      const speed = 1.05 + rand() * 1.95;
      return {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        len: 0.048 + rand() * 0.082,
        thick: 0.85 + rand() * 1.15,
        life: 0.34 + rand() * 0.34,
        huePhase: rand() * TAU,
      };
    });
    const dust = Array.from({ length: maxDust }, (_, i) => {
      const angle = i * 2.39996;
      const reach = 0.22 + rand() * 1.04;
      return {
        vx: Math.cos(angle) * reach,
        vy: Math.sin(angle) * reach,
        r: 0.75 + rand() * 1.75,
        phase: rand() * TAU,
        curl: 2.2 + rand() * 3.0,
      };
    });
    return { foils, sparks, dust };
  }

  const SHARED_TABLE = createBurstTable(20261206);

  // Shared slow-motion charge renderer (used by both watchLastCard in live game & prize-atelier!)
  function drawChargeAt(ctx, {
    width,
    height,
    originX,
    originY,
    cardHeight = height * 0.42,
    prizeId = 'T1_PRODUCT',
    progress = 0,
    elapsed = 0,
  }) {
    const profile = profileFor(prizeId);
    const u = clamp(progress);
    if (u <= 0.001) return;

    const beamMul = tuning['win.beam'] * profile.beamPower;
    const radius = ringRadius(width, height, originX, originY, cardHeight);
    const build = smooth(0, 0.82, u);
    const apexTension = smooth(0.68, 1.0, u);

    // 1. Deep obsidian theatrical stage darkening
    drawStageVeil(ctx, width, height, originX, originY, radius, build * (profile.prismatic ? 0.72 : 0.48), profile);

    // 2. Overhead volumetric spotlight locks on & intensifies into apex
    drawOverheadSpotlight(ctx, width, height, originX, originY, radius, cardHeight, build * (0.86 + 0.24 * apexTension) * beamMul, elapsed, profile, false);

    // 3. Glossy studio floor caustic reflection illuminates smoothly
    drawFloorReflection(ctx, width, height, originX, originY, radius, build * (0.80 + 0.22 * apexTension) * beamMul, elapsed, profile);

    // 4. Eclipse Halo Ring fades in and INHALES tighter (1.06 -> 0.88) building compressed explosive tension!
    const inhaleScale = mix(1.06, 0.88, Math.pow(u, 1.15));
    drawCorona(ctx, profile, originX, originY, radius * inhaleScale, build * (0.82 + 0.28 * apexTension) * beamMul, -0.35 * (1 - u));

    // 5. Tucked radial starburst needles tremble tightly behind the card, poised to erupt!
    drawStarburstRays(ctx, profile, originX, originY, radius * inhaleScale, mix(0.24, 0.56, u), build * (0.58 + 0.34 * apexTension) * beamMul, elapsed);

    // 6. Converging pinpoint diamond stardust spiraling inward into the glowing card spine
    const dustMul = tuning['win.dust'];
    const moteCount = Math.round((profile.prismatic ? 34 : 22) * dustMul);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < moteCount; i++) {
      const cycle = (elapsed * (1.35 + 0.85 * u) + (i * 0.618034) % 1) % 1;
      const pullIn = 1 - Math.pow(cycle, 1.25) * 0.82;
      const ang = i * 2.39996 + elapsed * (1.2 + 0.9 * u);
      const dist = radius * (0.76 + (i % 4) * 0.22) * pullIn;
      const mx = originX + Math.cos(ang) * dist;
      const my = originY + Math.sin(ang) * dist;
      const twinkle = Math.sin(cycle * Math.PI) * (0.55 + 0.45 * Math.sin(elapsed * 10 + i));
      const rgb = profile.prismatic && i % 3 === 0 ? prismaticTint(ang, tuning['win.prism']) : profile.coreRgb;
      ctx.fillStyle = rgba(rgb, build * twinkle * 0.90);
      ctx.beginPath();
      ctx.arc(mx, my, 0.9 + (i % 3) * 0.55, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Pure time-addressable backdrop burst renderer (z-index 1 behind tags in live game & OhMyGame scrubbing)
  function renderBurstAt(ctx, {
    width,
    height,
    originX,
    originY,
    cardHeight = height * 0.42,
    age,
    prizeId = 'T2_GOLD',
    table = SHARED_TABLE,
    flightProgress = 0,
    ticketX = originX,
    ticketY = originY,
  }) {
    const profile = profileFor(prizeId);
    ctx.clearRect(0, 0, width, height);
    if (age < 0 || age > profile.land + 0.35) return;

    const beamMul = tuning['win.beam'] * profile.beamPower;
    const prismMul = tuning['win.prism'];
    const foilMul = tuning['win.foil'];
    const sparkMul = tuning['win.spark'];
    const dustMul = tuning['win.dust'];
    const unit = Math.min(width, height * 1.35);
    const radius = ringRadius(width, height, originX, originY, cardHeight);

    ctx.save();

    // Seamless continuation from charge veil -> sustained luxury dark studio contrast
    const stageFade = 1 - smooth(profile.land * 0.78, profile.land + 0.25, age);
    drawStageVeil(ctx, width, height, originX, originY, radius, (profile.prismatic ? 0.74 : 0.52) * stageFade, profile);

    // Explosive bloom pulse on spotlight & floor right at age = 0, settling into steady theatrical glow
    const eruptFlare = 1 + 0.44 * Math.exp(-age * 8.5);
    const haloFade = 1 - smooth(profile.hold + profile.duration * 0.40, profile.land, age);

    // 1. Overhead volumetric spotlight cone
    drawOverheadSpotlight(ctx, width, height, originX, originY, radius, cardHeight, beamMul * haloFade * eruptFlare, age, profile, false);

    // 2. Glossy studio floor caustic reflection pool
    drawFloorReflection(ctx, width, height, originX, originY, radius, beamMul * haloFade * eruptFlare, age, profile);

    // 3. Eclipse Halo Ring snaps outward from compressed 0.88x -> 1.07x overshoot -> 1.00x poised halo!
    const snapOut = 1 - Math.exp(-age * 19);
    const overshoot = 0.08 * Math.exp(-age * 6.5) * smooth(0, 0.04, age);
    const ringScale = 0.88 + 0.12 * snapOut + overshoot;
    drawCorona(ctx, profile, originX, originY, radius * ringScale, beamMul * haloFade * (1 + 0.22 * Math.exp(-age * 10)), age);

    // 4. 120 Ultra-fine radial starburst hairlines BLAST OUTWARD (0.56 -> 1.34 overshoot -> 1.00)!
    const rayStretch = 0.56 + 0.44 * (1 - Math.exp(-age * 24)) + 0.34 * Math.exp(-age * 7.2) * smooth(0, 0.035, age);
    drawStarburstRays(ctx, profile, originX, originY, radius * ringScale, rayStretch, beamMul * haloFade * (1 + 0.32 * Math.exp(-age * 9)), age);

    // 5. Shimmering micro stardust plume & wake dust trailing the emerging voucher
    const dustCount = Math.min(table.dust.length, Math.round(profile.dustCount * dustMul));
    const dustPlume = (1 - Math.exp(-1.85 * age)) / 1.85;
    const dustFade = (1 - smooth(profile.hold + 0.45, profile.land + 0.14, age)) * 0.84;
    if (dustFade > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < dustCount; i++) {
        const d = table.dust[i];
        const dx = originX + d.vx * unit * 0.40 * dustPlume + Math.sin(i + age * d.curl) * 3.8;
        const dy = originY + d.vy * height * 0.44 * dustPlume + 18 * age * age;
        const shimmer = 0.48 + 0.52 * Math.sin(d.phase + age * 11);
        const rgb = profile.prismatic && i % 3 === 0
          ? prismaticTint(Math.atan2(d.vy, d.vx), prismMul)
          : profile.dustRgb;
        ctx.fillStyle = rgba(rgb, dustFade * shimmer);
        ctx.beginPath();
        ctx.arc(dx, dy, d.r * (0.72 + 0.34 * shimmer), 0, TAU);
        ctx.fill();
      }
      if (flightProgress > 0.05 && flightProgress < 0.96) {
        for (let k = 0; k < 12; k++) {
          const lag = k / 12;
          const u = clamp(flightProgress - lag * 0.28);
          const wx = mix(originX, ticketX, u) + Math.sin(k * 2.7 + age * 8) * 9 * (1 - u);
          const wy = mix(originY, ticketY, u) - Math.sin(u * Math.PI) * height * 0.06 + Math.cos(k * 3.1) * 6;
          const rgb = profile.prismatic && k % 2 === 0 ? prismaticTint(k * 0.7 + age * 2, prismMul) : profile.coreRgb;
          ctx.fillStyle = rgba(rgb, (1 - lag) * (1 - flightProgress * 0.5) * 0.70);
          ctx.beginPath();
          ctx.arc(wx, wy, 1.1 + (1 - lag) * 1.4, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 6. High-impulse velocity-stretched diamond sparks (fast snap burst -> dramatic air brake!)
    const sparkCount = Math.min(table.sparks.length, Math.round(profile.sparkCount * sparkMul));
    const sparkDrag = Math.exp(-2.45 * age);
    const sparkDrift = (1 - sparkDrag) / 2.45;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < sparkCount; i++) {
      const s = table.sparks[i];
      if (age >= s.life) continue;
      const u = age / s.life;
      const sx = originX + s.vx * unit * 0.42 * sparkDrift * sparkMul;
      const sy = originY + (s.vy * unit * 0.40 * sparkDrift * sparkMul) + 78 * age * age;
      const vxNow = s.vx * sparkDrag;
      const vyNow = s.vy * sparkDrag + 0.65 * age;
      const heading = Math.atan2(vyNow, vxNow);
      const len = s.len * unit * (1 - u * 0.62) * Math.sqrt(sparkMul);
      const tailRgb = profile.prismatic
        ? prismaticTint(Math.atan2(s.vy, s.vx), prismMul)
        : profile.sparkTail;
      const fade = (1 - smooth(0.32, 1.0, u)) * 0.96;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(heading);
      const grad = ctx.createLinearGradient(-len, 0, 2, 0);
      grad.addColorStop(0.00, rgba(tailRgb, 0));
      grad.addColorStop(0.56, rgba(tailRgb, 0.72 * fade));
      grad.addColorStop(1.00, rgba(profile.sparkHead, fade));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.quadraticCurveTo(-len * 0.26, -s.thick, 2.2, 0);
      ctx.quadraticCurveTo(-len * 0.26, s.thick, -len, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 7. 3D-tumbling specular metallic foil slivers (explosive outward launch -> weightless float)
    const foilCount = Math.min(table.foils.length, Math.round(profile.foilCount * foilMul));
    const foilFade = 1 - smooth(profile.hold + profile.duration * 0.52, profile.land + 0.14, age);
    const foilDrag = Math.exp(-2.15 * age);
    const foilDrift = (1 - foilDrag) / 2.15;
    if (foilFade > 0.01) {
      for (let i = 0; i < foilCount; i++) {
        const f = table.foils[i];
        const fx = originX + f.offset * cardHeight * 0.28 + f.vx * unit * 0.58 * foilDrift;
        const fy = originY + f.vy * height * 0.64 * foilDrift + 122 * age * age;
        const rollPhase = f.turn + age * f.roll;
        const gleam = 0.5 + 0.5 * Math.cos(rollPhase);
        const specFlash = Math.pow(gleam, 4);
        const size = f.size * unit * foilFade;

        let [br, bg, bb] = profile.foilBase[f.colorIndex % profile.foilBase.length];
        if (profile.prismatic && f.dichroic && prismMul > 0.04) {
          const [pr, pg, pb] = prismaticTint(Math.atan2(f.vy, f.vx) + rollPhase * 0.35, prismMul);
          const shift = 0.28 + 0.36 * gleam;
          br = mix(br, pr, shift);
          bg = mix(bg, pg, shift);
          bb = mix(bb, pb, shift);
        }
        const shade = 0.42 + 0.58 * gleam;
        const r = Math.min(255, Math.round(br * shade + 118 * specFlash));
        const g = Math.min(255, Math.round(bg * shade + 120 * specFlash));
        const b = Math.min(255, Math.round(bb * shade + 126 * specFlash));

        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(f.turn + age * f.spin * 0.42);
        ctx.scale(0.16 + 0.84 * Math.abs(Math.sin(rollPhase)), 1);
        ctx.globalAlpha = clamp(foilFade * (0.76 + 0.24 * gleam));
        ctx.fillStyle = `rgb(${r} ${g} ${b})`;
        ctx.beginPath();
        ctx.moveTo(-size, -size * 0.48);
        ctx.lineTo(size * 0.88, -size * 0.34);
        ctx.lineTo(size * 0.62, size * 0.56);
        ctx.lineTo(-size * 0.92, size * 0.36);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  let silkCardPreload;
  function preloadSilkCard() {
    if (silkCardPreload || typeof Image === 'undefined') return;
    silkCardPreload = ['./assets/prizes/grand-prize-silk-card.webp?v=sheen1', './assets/prizes/grand-prize-seal-silk.webp'].map(src => {
      const img = new Image();
      img.src = src;
      return img;
    });
  }

  // Phase 1: Idle shimmer before click + full luxury slow-mo anticipation during winning charge
  function watchLastCard(stage, card, prizeId) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (!stage || !card || motion.matches) return { stop() {} };
    const profile = profileFor(prizeId);
    card.style.setProperty('--win-rim-color', profile.rimHex);
    card.style.setProperty('--win-aura-color', profile.auraHex);
    card.dataset.winningReady = profile.prismatic ? 'prismatic' : 'metallic';

    // Warm offscreen sprite caches & silk card textures so frame 0 of eruption has zero hitch
    coronaTexture(profile, tuning['win.prism']);
    highlightSprites(profile);
    spotlightSprite(profile);
    eruptionWaveTexture(profile, tuning['win.prism']);
    preloadSilkCard();

    const canvas = document.createElement('canvas');
    canvas.className = 'pack-anticipation-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    stage.append(canvas);
    const ctx = canvas.getContext('2d');
    const rand = makeRng(9187);
    const motes = Array.from({ length: 24 }, (_, i) => ({
      angle: (i / 24) * TAU + rand() * 0.3,
      radius: 0.56 + rand() * 0.62,
      speed: 0.65 + rand() * 0.55,
      size: 0.85 + rand() * 1.4,
      phase: rand() * TAU,
    }));

    let raf = 0, stopped = false, chargeStart;
    const start = performance.now();

    function draw(now) {
      if (stopped || !card.isConnected) return;
      const sBounds = stage.getBoundingClientRect();
      const cBounds = card.getBoundingClientRect();
      const ratio = Math.min(2, devicePixelRatio || 1);
      const w = Math.max(1, sBounds.width), h = Math.max(1, sBounds.height);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cx = cBounds.left + cBounds.width / 2 - sBounds.left;
      const cy = cBounds.top + cBounds.height * 0.5 - sBounds.top;
      const cardH = card.offsetHeight || cBounds.height;
      const elapsed = (now - start) / 1000;
      const charging = card.dataset.winningCharge === 'true';

      if (charging) {
        chargeStart ??= now;
        const windupSec = Math.max(0.18, Number(card.dataset.winningWindup) || (profile.windup + hitstopSeconds(prizeId)));
        const chargeProgress = clamp(((now - chargeStart) / 1000) / windupSec);
        drawChargeAt(ctx, {
          width: w,
          height: h,
          originX: cx,
          originY: cy,
          cardHeight: cardH,
          prizeId,
          progress: chargeProgress,
          elapsed,
        });
      } else {
        // Quiet pre-click pinpoint stardust invitation around the final card
        const fadeIn = smooth(0, 0.28, elapsed);
        const dustMul = tuning['win.dust'];
        const count = Math.min(motes.length, Math.round(16 * dustMul));
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < count; i++) {
          const m = motes[i];
          const cycle = (elapsed * m.speed * 0.7 + m.phase / TAU) % 1;
          const pullIn = 1 - cycle * 0.34;
          const rx = cBounds.width * m.radius * pullIn;
          const ry = cardH * (0.46 + 0.22 * m.radius) * pullIn;
          const ang = m.angle + elapsed * 0.42;
          const mx = cx + Math.cos(ang) * rx;
          const my = cy + Math.sin(ang) * ry - cycle * 10;
          const twinkle = Math.sin(cycle * Math.PI) * (0.55 + 0.45 * Math.sin(elapsed * 8.5 + m.phase));
          const rgb = profile.prismatic && i % 2 === 0
            ? prismaticTint(ang, tuning['win.prism'])
            : profile.dustRgb;
          ctx.fillStyle = rgba(rgb, fadeIn * twinkle * 0.62);
          ctx.beginPath();
          ctx.arc(mx, my, m.size, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);

    function stop() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      delete card.dataset.winningReady;
      delete card.dataset.winningCharge;
      delete card.dataset.winningWindup;
      canvas.remove();
    }
    return { stop };
  }

  // Phase 2-4: Studio burst + unclipped parabolic 3D voucher pop-out
  function launchWinningPrize(card, ticket, id) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (!ticket || motion.matches) return undefined;

    const profile = profileFor(id);
    const stage = card.closest('#pack-view');
    const bounds = stage.getBoundingClientRect();
    const tag = card.getBoundingClientRect();
    const x = tag.left + tag.width / 2 - bounds.left;
    const y = tag.top + tag.height * 0.49 - bounds.top;
    const cardW = card.offsetWidth || tag.height * 0.56;
    const cardH = card.offsetHeight || tag.height;
    const cardTiltDeg = profile.prismatic ? 11.5 : 8;

    // Compute unclipped safe center & parabolic apex inside #pack-view
    const ticketW = Math.min(bounds.width * 0.55, 285);
    const ticketH = ticketW / 1.96;
    const bounceMul = tuning['win.bounce'];
    const peakScale = 1 + 0.085 * bounceMul;
    const tiltRad = (7 * Math.PI) / 180;
    const halfExtentY = 0.5 * peakScale * (ticketH * Math.cos(tiltRad) + ticketW * Math.sin(tiltRad));
    const safeMinY = halfExtentY + 12;
    const safeMaxY = Math.max(safeMinY, bounds.height - halfExtentY - 10);
    const targetX = bounds.width * 0.50;
    const targetY = clamp(bounds.height * 0.46, Math.min(safeMaxY, safeMinY + 16), safeMaxY);
    const apexLift = Math.min(bounds.height * 0.065 * bounceMul, Math.max(0, targetY - safeMinY));
    const direction = x < targetX ? 1 : -1;

    const fx = document.createElement('div');
    fx.className = 'prize-emission';
    fx.dataset.prize = id || '';
    fx.dataset.studioVfx = profile.prismatic ? 'prismatic' : 'metallic';
    fx.setAttribute('aria-hidden', 'true');

    // Keep .prize-light anchored at card center for layout semantics & test compatibility
    const light = document.createElement('div');
    light.className = 'prize-light';
    Object.assign(light.style, { left: x + 'px', top: y + 'px', height: cardH + 'px' });

    const canvas = document.createElement('canvas');
    canvas.className = 'pack-win-canvas';
    const ctx = canvas.getContext('2d');

    const flare = document.createElement('canvas');
    flare.className = 'pack-flare-canvas';
    const flareCtx = flare.getContext('2d');

    ticket.classList.add('launched-ticket');
    ticket.style.setProperty('--prize-hold', profile.hold + 's');
    const prismSheen = document.createElement('span');
    prismSheen.className = 'launched-prismatic-sheen';
    prismSheen.setAttribute('aria-hidden', 'true');
    ticket.append(prismSheen);
    Object.assign(ticket.style, { left: targetX + 'px', top: targetY + 'px' });

    fx.append(canvas, light, flare, ticket);
    stage.append(fx);

    const dx = x - targetX, dy = y - targetY;
    const pose = (px, py, tilt, turn, pitch, sc) =>
      `translate(-50%,-50%) translate(${px}px,${py}px) perspective(720px) rotate(${tilt}deg) rotateX(${pitch}deg) rotateY(${turn}deg) scale(${sc})`;

    const durationMs = Math.round(profile.duration * 1000);
    // Snappy spring pop-out from the star -> graceful slow-mo parabolic apex float -> crisp weighted center landing
    const travel = ticket.animate([
      { transform: pose(dx, dy, -12 * direction, -84 * direction, 16, 0.12), opacity: 0, offset: 0 },
      { transform: pose(dx, dy, -10 * direction, -78 * direction, 14, 0.16), opacity: 0, offset: 0.22, easing: 'cubic-bezier(.16,.88,.28,1)' },
      { transform: pose(dx * 0.64, dy * 0.34 - apexLift * 0.72, -14 * direction, -32 * direction, 11, 0.76), opacity: 1, offset: 0.42, easing: 'cubic-bezier(.22,.64,.30,1)' },
      { transform: pose(dx * 0.10, -apexLift, 4.5 * direction, 9 * direction, -3, peakScale), opacity: 1, offset: 0.68, easing: 'cubic-bezier(.24,.72,.32,1)' },
      { transform: pose(0, 3, -1.2 * direction, -2.5 * direction, 1, 0.985), opacity: 1, offset: 0.84, easing: 'ease-out' },
      { transform: pose(0, 0, 0, 0, 0, 1), opacity: 1, offset: 1 },
    ], { delay: profile.hold * 1000, duration: durationMs, fill: 'both' });

    const table = createBurstTable((Date.now() ^ 0x5f3759df) >>> 0);
    const start = performance.now();
    let raf = 0, active = true;

    function frame(now) {
      if (!active || !fx.isConnected) return;
      const b = stage.getBoundingClientRect();
      const ratio = Math.min(2, devicePixelRatio || 1);
      const w = Math.max(1, b.width), h = Math.max(1, b.height);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const age = (now - start) / 1000;
      const flightProgress = clamp((age - (profile.hold + 0.22 * profile.duration)) / (0.62 * profile.duration));
      const sh = shakeOffset(age, id);

      if (age < profile.land + 0.28) {
        if (flare.width !== canvas.width || flare.height !== canvas.height) {
          flare.width = canvas.width;
          flare.height = canvas.height;
        }
        flareCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
        flareCtx.clearRect(0, 0, w, h);
        flareCtx.save();
        if (sh.x || sh.y || sh.zoom !== 1) {
          flareCtx.translate(w * 0.5 + sh.x, h * 0.5 + sh.y);
          flareCtx.scale(sh.zoom, sh.zoom);
          flareCtx.translate(-w * 0.5, -h * 0.5);
        }
        if (age < 0.88 + profile.hold) {
          drawFlareAt(flareCtx, {
            width: w,
            height: h,
            x,
            y,
            cardWidth: cardW,
            cardHeight: cardH,
            cardTiltDeg,
            profile,
            age,
          });
        }
        drawTicketFlightVfx(flareCtx, {
          width: w,
          height: h,
          originX: x,
          originY: y,
          targetX,
          targetY,
          apexLift,
          ticketWidth: ticketW,
          ticketHeight: ticketH,
          cardHeight: cardH,
          profile,
          age,
          flightProgress,
        });
        flareCtx.restore();
      } else if (flare.isConnected) {
        flare.remove();
      }

      ctx.save();
      if (sh.x || sh.y || sh.zoom !== 1) {
        ctx.translate(w * 0.5 + sh.x, h * 0.5 + sh.y);
        ctx.scale(sh.zoom, sh.zoom);
        ctx.translate(-w * 0.5, -h * 0.5);
      }
      renderBurstAt(ctx, {
        width: w,
        height: h,
        originX: x,
        originY: y,
        cardHeight: cardH,
        age,
        prizeId: id,
        table,
        flightProgress,
        ticketX: targetX,
        ticketY: targetY - Math.sin(flightProgress * Math.PI) * apexLift,
      });
      ctx.restore();
      if (age < profile.land + 0.25) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    function remove() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(raf);
      motion.removeEventListener('change', remove);
      window.removeEventListener('resize', remove);
      travel.cancel();
      fx.remove();
    }
    motion.addEventListener('change', remove, { once: true });
    window.addEventListener('resize', remove, { once: true });

    return {
      ready: travel.finished.catch(() => {}),
      rect: () => (fx.isConnected ? ticket.getBoundingClientRect() : null),
      remove,
    };
  }

  function hitstopSeconds(prizeId) {
    return profileFor(prizeId).hitstop * tuning['win.hitstop'];
  }

  function windupSeconds(prizeId) {
    return profileFor(prizeId).windup;
  }

  // Phase-locked damped camera micro-shake & zoom-punch shared by live game and atelier
  function shakeOffset(age, prizeId) {
    const profile = profileFor(prizeId);
    const amp = profile.shake || 0;
    let sx = 0, sy = 0, zoom = 1;
    if (amp > 0 && age >= 0 && age < 0.36) {
      const decay = Math.exp(-age * 14.5);
      sx += Math.sin(age * 66) * decay * amp * 0.72;
      sy += Math.cos(age * 52) * decay * amp;
      if (profile.prismatic) zoom += Math.exp(-age * 11) * 0.018;
      else if (profile.id === 'T2_GOLD') zoom += Math.exp(-age * 14) * 0.006;
    }
    const landAt = profile.hold + 0.84 * profile.duration;
    const landAge = age - landAt;
    if (landAge >= 0 && landAge < 0.24 && (profile.prismatic || profile.id === 'T2_GOLD')) {
      const thudAmp = profile.prismatic ? 1.85 : 0.95;
      sy += Math.sin(landAge * 46) * Math.exp(-landAge * 18) * thudAmp;
    }
    return { x: sx, y: sy, zoom };
  }

  const previousOhMyGame = window.__OHMYGAME_TUNING__;
  window.__OHMYGAME_TUNING__ = {
    set(id, value) {
      setTuning(id, value);
      previousOhMyGame?.set?.(id, value);
    },
  };

  window.PackWinEffects = {
    launchWinningPrize,
    watchLastCard,
    drawChargeAt,
    renderBurstAt,
    drawFlareAt,
    drawTicketFlightVfx,
    createBurstTable,
    profileFor,
    hitstopSeconds,
    windupSeconds,
    shakeOffset,
    setTuning,
    getTuning: () => ({ ...tuning }),
  };
})();
