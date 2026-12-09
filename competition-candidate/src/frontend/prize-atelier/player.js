/* Time-addressable OhMyGame stage for tuning the final winning tag & voucher pop-out.
   Shares PackWinEffects.renderBurstAt with the live player so tuned parameters match 1:1. */
(() => {
  'use strict';

  const duration = Number(document.querySelector("#seek").max)/1000;
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const playBtn = document.querySelector('#play');
  const seek = document.querySelector('#seek');
  const timeOut = document.querySelector('#time');
  const speedBtn = document.querySelector('#speed');
  const soundBtn = document.querySelector('#sound');
  const tierBtns = [...document.querySelectorAll('[data-prize]')];
  const vfx = window.PackWinEffects;
  const burstTable = vfx.createBurstTable(20261206);
  const effectCanvas = document.createElement('canvas');
  const effectCtx = effectCanvas.getContext('2d');

  const artSprites = new Map();
  const tintedCache = new Map();
  let silkCardSprite = null, silkSealSprite = null;
  {
    const silk = new Image();
    silk.src = '../assets/prizes/grand-prize-silk-card.webp?v=sheen1';
    silk.onload = () => { silkCardSprite = silk; tintedCache.clear(); if (!running) show(); };
    const seal = new Image();
    seal.src = '../assets/prizes/grand-prize-seal-silk.webp';
    seal.onload = () => { silkSealSprite = seal; tintedCache.clear(); if (!running) show(); };
  }
  function tintedSilk(baseImg, key, tintColor) {
    if (!baseImg || !tintColor) return baseImg;
    const id = key + ':' + tintColor;
    if (tintedCache.has(id)) return tintedCache.get(id);
    const cv = Object.assign(document.createElement('canvas'), { width: baseImg.width, height: baseImg.height });
    const c = cv.getContext('2d');
    c.drawImage(baseImg, 0, 0);
    c.globalCompositeOperation = 'color';
    c.fillStyle = tintColor;
    c.fillRect(0, 0, cv.width, cv.height);
    tintedCache.set(id, cv);
    return cv;
  }
  for (const [id, file] of [['T1_PRODUCT', 'product-offer.jpg'], ['T2_GOLD', 'gold-blank.webp'], ['T3_SILVER', 'silver-blank.webp']]) {
    const img = new Image();
    img.src = '../assets/prizes/' + file;
    img.onload = async () => {
      let sprite=img;
      if(id==='T2_GOLD'){
        const matte=new Image();
        matte.src='../assets/prizes/gold-silhouette.png?v=clean-edge';
        await matte.decode();
        sprite=Object.assign(document.createElement('canvas'),{width:img.width,height:img.height});
        const face=sprite.getContext('2d');
        face.drawImage(img,0,0);
        face.globalCompositeOperation='destination-in';
        face.drawImage(matte,0,0,img.width,img.height);
      }
      artSprites.set(id,sprite);
      if(!running)show();
    };
  }

  let prizeId = 'T1_PRODUCT';
  let current = 0, rate = 1, running = false, frameId = 0, previous = 0;
  let audio, bus, source = null, quiet = false;
  const params = new URLSearchParams(location.search);
  if (params.get('tier') && vfx.profileFor(params.get('tier'))) prizeId = params.get('tier');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  function drawStageBackdrop(w, h) {
    const wash = ctx.createRadialGradient(w * 0.5, h * 0.16, 12, w * 0.5, h * 0.52, Math.max(w, h) * 0.72);
    wash.addColorStop(0, '#302f33');
    wash.addColorStop(0.46, '#1a1a1d');
    wash.addColorStop(1, '#070709');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    const floor = ctx.createRadialGradient(w * 0.5, h * 0.87, 8, w * 0.5, h * 0.87, w * 0.42);
    floor.addColorStop(0, 'rgba(234,213,177,0.16)');
    floor.addColorStop(0.6, 'rgba(163,155,142,0.07)');
    floor.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 0, w, h);
  }

  function drawHangingTag(cx, cy, tw, th, index, state) {
    const { dim = 0, scale = 1, scaleX = 1, liftY = 0, tilt = 0, faceUp = true, rim = 0, profile } = state;
    const dark = index === 3, sealed=state.sealed;
    ctx.save();
    ctx.translate(cx, cy + liftY);
    ctx.rotate(tilt);
    ctx.scale(scale, scale);

    ctx.strokeStyle = 'rgba(130,122,110,0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-5, -th * 0.45 - th * 0.32);
    ctx.lineTo(0, -th * 0.42);
    ctx.lineTo(5, -th * 0.45 - th * 0.32);
    ctx.stroke();

    if (rim > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const glow = ctx.createRadialGradient(0, 0, tw * 0.18, 0, 0, th * 0.76);
      glow.addColorStop(0, profile.rimHex);
      glow.addColorStop(0.5, profile.auraHex);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = clamp(rim * 0.65);
      ctx.fillStyle = glow;
      ctx.fillRect(-th, -th, th * 2, th * 2);
      ctx.restore();
    }

    const sx = Math.max(0.03, Math.abs(scaleX));
    ctx.scale(sx, 1);

    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.beginPath();
    ctx.roundRect(-tw / 2 + 2, -th / 2 + 6, tw, th, 4);
    ctx.fill();

    const grad = ctx.createLinearGradient(-tw / 2, -th / 2, tw / 2, th / 2);
    if (dark && (!faceUp || sealed)) {
      if (profile.prismatic && sealed) {
        grad.addColorStop(0, '#1c1e26');
        grad.addColorStop(0.55, '#0d0e13');
        grad.addColorStop(1, '#08090d');
      } else {
        grad.addColorStop(0, '#363638');
        grad.addColorStop(0.6, '#232224');
        grad.addColorStop(1, '#18181b');
      }
    } else if (faceUp) {
      grad.addColorStop(0, '#fbfaf3');
      grad.addColorStop(1, '#deddd5');
    } else {
      grad.addColorStop(0, '#f3eddf');
      grad.addColorStop(1, '#daceb5');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -th / 2, tw, th, 4);
    ctx.fill();

    // Unified 5-tier 2B-2 liquid black-silk vertical card face + dynamic sheen sweep
    const cardTheme = SEAL_THEMES[prizeId] || SEAL_THEMES.T2_GOLD;
    if (dark && sealed && silkCardSprite) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -th / 2, tw, th, 4);
      ctx.clip();
      const cardImg = tintedSilk(silkCardSprite, 'card-' + prizeId, cardTheme.silkTint);
      ctx.drawImage(cardImg, -tw / 2, -th / 2, tw, th);
      const bAge = state.burstAge ?? -1;
      if (bAge >= 0.04 && bAge <= 1.05) {
        const u = clamp((bAge - 0.04) / 0.86);
        const sx = mix(-tw * 1.15, tw * 1.15, u);
        const sa = Math.sin(u * Math.PI) * 0.44;
        ctx.globalCompositeOperation = 'screen';
        ctx.rotate(0.45);
        const sg = ctx.createLinearGradient(sx - tw * 0.34, 0, sx + tw * 0.34, 0);
        sg.addColorStop(0, 'transparent');
        sg.addColorStop(0.32, cardTheme.sheenA.replace('ALPHA', (sa * 0.52).toFixed(3)));
        sg.addColorStop(0.50, `rgba(244,250,255,${sa.toFixed(3)})`);
        sg.addColorStop(0.68, cardTheme.sheenB.replace('ALPHA', (sa * 0.58).toFixed(3)));
        sg.addColorStop(1, 'transparent');
        ctx.fillStyle = sg;
        ctx.fillRect(-tw, -th, tw * 2, th * 2);
      }
      ctx.restore();
    }

    ctx.strokeStyle = dark && sealed
      ? cardTheme.edge
      : (rim > 0.06 ? profile.rimHex : (dark && !faceUp ? '#8d7759' : '#e2d7c3'));
    ctx.lineWidth = dark && sealed ? 1 : (rim > 0.06 ? 1.5 : 1);
    ctx.stroke();

    if (sx > 0.12) {
      if (!faceUp) {
        ctx.strokeStyle = 'rgba(162,140,112,0.36)';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(-tw * 0.42, -th * 0.36, tw * 0.84, th * 0.78);
        ctx.fillStyle = '#a28c70';
        ctx.font = `700 ${Math.round(tw * 0.18)}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SHEEN', 0, 4);
      } else if(!sealed) {
        const names = ['上衣', '下装', '鞋履', '随机配件'];
        ctx.fillStyle = '#f2f0e8';
        ctx.fillRect(-tw * 0.39, -th * 0.30, tw * 0.78, th * 0.54);
        ctx.fillStyle = '#544f46';
        ctx.font = `700 ${Math.round(tw * 0.11)}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('SHEEN STYLE', 0, th * 0.31);
        ctx.fillStyle = '#1c1b19';
        ctx.font = `700 ${Math.round(tw * 0.13)}px "Microsoft YaHei", sans-serif`;
        ctx.fillText(names[index], 0, th * 0.41);
      }
      ctx.beginPath();
      ctx.arc(0, -th * 0.41, Math.max(2.6, tw * 0.042), 0, Math.PI * 2);
      ctx.fillStyle = '#181613';
      ctx.fill();
      ctx.strokeStyle = '#746752';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    if (dim > 0.01) {
      ctx.fillStyle = `rgba(4,5,9,${dim * 0.72})`;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -th / 2, tw, th, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  const SEAL_THEMES = {
    T1_PRODUCT: { silkTint: null, edge: 'rgba(202,232,255,0.28)', sheenA: 'rgba(196,132,255,ALPHA)', sheenB: 'rgba(136,220,255,ALPHA)', washA: 'rgba(146,224,255,0.16)', washB: 'rgba(202,134,255,0.18)', a: '#0a0c14', b: '#181e30', c: '#070910', border: 'rgba(232,246,255,0.44)', inner: 'rgba(154,218,255,0.20)', medalTop: '#2a3148', medalMid: '#10131e', medalBot: '#07080d', text: '#f6fbff', glow: 'rgba(148,222,255,0.92)' },
    T2_GOLD:    { silkTint: 'rgba(196,148,86,0.66)', edge: 'rgba(236,198,128,0.24)', sheenA: 'rgba(224,168,78,ALPHA)', sheenB: 'rgba(250,224,162,ALPHA)', washA: 'rgba(232,188,112,0.11)', washB: 'rgba(186,128,52,0.11)', a: '#1d140c', b: '#3d2a16', c: '#140e09', border: 'rgba(240,208,144,0.38)', inner: 'rgba(212,162,86,0.16)', medalTop: '#42301a', medalMid: '#1f160c', medalBot: '#0f0a05', text: '#f6e4b8', glow: 'rgba(228,176,88,0.72)' },
    T3_SILVER:  { silkTint: 'rgba(168,116,240,0.80)', edge: 'rgba(218,180,255,0.26)', sheenA: 'rgba(176,112,248,ALPHA)', sheenB: 'rgba(228,196,255,ALPHA)', washA: 'rgba(214,168,255,0.14)', washB: 'rgba(146,88,238,0.14)', a: '#161124', b: '#2e2248', c: '#100c1b', border: 'rgba(226,190,255,0.44)', inner: 'rgba(168,112,235,0.18)', medalTop: '#3e2d5e', medalMid: '#1b142b', medalBot: '#0e0a18', text: '#f3e6ff', glow: 'rgba(202,148,255,0.82)' },
    T4_FREESHIP:{ silkTint: 'rgba(82,172,244,0.78)', edge: 'rgba(164,218,255,0.26)', sheenA: 'rgba(82,166,242,ALPHA)', sheenB: 'rgba(182,232,255,ALPHA)', washA: 'rgba(154,220,255,0.14)', washB: 'rgba(70,142,236,0.14)', a: '#0f1c29', b: '#1e3954', c: '#0b141f', border: 'rgba(178,226,255,0.42)', inner: 'rgba(92,164,230,0.18)', medalTop: '#294c6e', medalMid: '#132436', medalBot: '#09121c', text: '#e6f6ff', glow: 'rgba(132,204,255,0.80)' },
    T5_POINTS:  { silkTint: 'rgba(74,192,140,0.78)', edge: 'rgba(160,236,194,0.26)', sheenA: 'rgba(74,194,142,ALPHA)', sheenB: 'rgba(186,246,210,ALPHA)', washA: 'rgba(154,238,194,0.14)', washB: 'rgba(62,174,126,0.14)', a: '#0d1e19', b: '#1b3e33', c: '#091511', border: 'rgba(174,240,202,0.42)', inner: 'rgba(92,188,144,0.18)', medalTop: '#275243', medalMid: '#112921', medalBot: '#081410', text: '#e6fff0', glow: 'rgba(128,228,176,0.80)' },
  };

  function drawSealBody(w, h, profile, flightU, unsealed) {
    const theme = SEAL_THEMES[prizeId] || SEAL_THEMES.T2_GOLD;
    const rankNum = ['I', 'II', 'III', 'IV', 'V'][Number(prizeId[1]) - 1] || 'I';

    // Unified 5-tier liquid black-silk horizontal seal surface
    if (silkSealSprite) {
      const sealImg = tintedSilk(silkSealSprite, 'seal-' + prizeId, theme.silkTint);
      ctx.drawImage(sealImg, -w / 2, -h / 2, w, h);
      const wash = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
      wash.addColorStop(0.00, theme.washA);
      wash.addColorStop(0.40, 'rgba(0,0,0,0)');
      wash.addColorStop(0.78, theme.washB);
      wash.addColorStop(1.00, 'rgba(255,255,255,0.06)');
      ctx.fillStyle = wash;
      ctx.fillRect(-w / 2, -h / 2, w, h);
    } else {
      const bg = ctx.createLinearGradient(-w * 0.5, -h * 0.45, w * 0.5, h * 0.45);
      bg.addColorStop(0.00, theme.a);
      bg.addColorStop(0.46, theme.b);
      bg.addColorStop(0.74, theme.a);
      bg.addColorStop(1.00, theme.c);
      ctx.fillStyle = bg;
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }

    // Recessed architectural hairline double border
    const bx = -w * 0.458, by = -h * 0.425, bw = w * 0.916, bh = h * 0.85;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.stroke();
    ctx.strokeStyle = theme.inner;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.roundRect(bx + 3.5, by + 3.5, bw - 7, bh - 7, 3);
    ctx.stroke();

    // Tapering horizontal couture ribbon hairline
    const lineHalf = w * 0.42;
    const hLine = ctx.createLinearGradient(-lineHalf, 0, lineHalf, 0);
    hLine.addColorStop(0.00, 'transparent');
    hLine.addColorStop(0.28, profile.prismatic ? 'rgba(164,222,255,0.58)' : theme.border);
    hLine.addColorStop(0.50, 'rgba(255,255,255,0.92)');
    hLine.addColorStop(0.72, profile.prismatic ? 'rgba(206,158,255,0.58)' : theme.border);
    hLine.addColorStop(1.00, 'transparent');
    ctx.fillStyle = hLine;
    ctx.fillRect(-lineHalf, -0.6, lineHalf * 2, 1.2);

    // Whisper-thin vertical center French-door seam line (T1 only)
    if (profile.prismatic) {
      const seamBoost = 0.65 + 0.35 * smooth(0.75, 1, flightU);
      const vSeam = ctx.createLinearGradient(0, -h * 0.41, 0, h * 0.41);
      vSeam.addColorStop(0.00, 'transparent');
      vSeam.addColorStop(0.32, `rgba(216,242,255,${0.48 * seamBoost})`);
      vSeam.addColorStop(0.50, `rgba(255,255,255,${0.86 * seamBoost})`);
      vSeam.addColorStop(0.68, `rgba(202,158,255,${0.46 * seamBoost})`);
      vSeam.addColorStop(1.00, 'transparent');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = vSeam;
      ctx.fillRect(-0.85, -h * 0.41, 1.7, h * 0.82);
      ctx.restore();
    }

    // Dual-stage iridescent diagonal sheen sweep across the seal during flight & landing
    if (flightU > 0.28 && unsealed <= 0.05) {
      const u1 = clamp((flightU - 0.34) / 0.42);
      const u2 = clamp((flightU - 0.68) / 0.34);
      for (const [u, peak] of [[u1, 0.48], [u2, 0.34]]) {
        if (u > 0.01 && u < 0.99) {
          const sx = mix(-w * 0.9, w * 0.9, u);
          const sa = Math.sin(u * Math.PI) * peak;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.rotate(0.38);
          const sg = ctx.createLinearGradient(sx - w * 0.24, 0, sx + w * 0.24, 0);
          sg.addColorStop(0.00, 'transparent');
          sg.addColorStop(0.34, profile.prismatic ? `rgba(196,136,255,${sa * 0.55})` : `rgba(255,226,160,${sa * 0.48})`);
          sg.addColorStop(0.50, `rgba(255,255,255,${sa})`);
          sg.addColorStop(0.66, profile.prismatic ? `rgba(148,220,255,${sa * 0.62})` : `rgba(255,244,210,${sa * 0.52})`);
          sg.addColorStop(1.00, 'transparent');
          ctx.fillStyle = sg;
          ctx.fillRect(-w, -h, w * 2, h * 2);
          ctx.restore();
        }
      }
    }

    // Sculpted center couture jewelry medallion
    const mr = h * 0.195;
    ctx.save();
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 16;
    const medGrad = ctx.createRadialGradient(-mr * 0.25, -mr * 0.35, 1, 0, 0, mr);
    medGrad.addColorStop(0.00, theme.medalTop);
    medGrad.addColorStop(0.62, theme.medalMid);
    medGrad.addColorStop(1.00, theme.medalBot);
    ctx.fillStyle = medGrad;
    ctx.beginPath();
    ctx.arc(0, 0, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Fine concentric metallic ring + outer hairline halo
    ctx.strokeStyle = theme.text;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(0, 0, mr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, mr + 3.4, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp luminous Roman numeral
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 10;
    ctx.fillStyle = theme.text;
    ctx.font = `400 ${Math.round(h * 0.19)}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rankNum, 0, 1);
    ctx.restore();

    // Top specular bevel edge + refined outer rim
    const topEdge = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, -h / 2);
    topEdge.addColorStop(0, 'transparent');
    topEdge.addColorStop(0.5, 'rgba(255,255,255,0.36)');
    topEdge.addColorStop(1, 'transparent');
    ctx.fillStyle = topEdge;
    ctx.fillRect(-w / 2 + 6, -h / 2, w - 12, 1.3);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 10);
    ctx.stroke();
  }

  function drawRevealedTicketArt(w, h, profile) {
    const img = artSprites.get(prizeId);
    if (img) {
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      ctx.fillStyle = prizeId === 'T4_FREESHIP' ? '#eaf2f8' : '#e9f4ec';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 10);
      ctx.fill();
      ctx.strokeStyle = profile.auraHex;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = prizeId === 'T4_FREESHIP' ? '#224969' : '#25523e';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(h * 0.16)}px "Microsoft YaHei", sans-serif`;
      ctx.fillText(prizeId === 'T4_FREESHIP' ? '标准配送免邮券' : '平台积分', 0, -h * 0.12);
      ctx.font = `800 ${Math.round(h * 0.30)}px system-ui, sans-serif`;
      ctx.fillText(prizeId === 'T4_FREESHIP' ? '免邮' : '100', 0, h * 0.22);
    }
  }

  function drawTicket(x, y, w, h, tiltDeg, turnDeg, pitchScaleY, scale, opacity, flightU, unsealed, profile) {
    if (opacity <= 0.01) return;
    const turnRad = (turnDeg * Math.PI) / 180;
    const cosY = Math.max(0.08, Math.abs(Math.cos(turnRad)));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((tiltDeg * Math.PI) / 180);
    ctx.scale(scale * cosY, scale * pitchScaleY);
    ctx.globalAlpha = opacity;

    // Deep studio elevation shadow + tier imperial-gold / aurora rim shadow
    ctx.save();
    ctx.shadowColor = profile.prismatic ? 'rgba(255,198,88,0.68)' : profile.auraHex;
    ctx.shadowBlur = profile.prismatic ? 32 : 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = 'rgba(6,8,14,0.85)';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 10);
    ctx.fill();
    ctx.restore();

    // 1. Revealed prize face underneath (when unsealing begins)
    if (unsealed > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 10);
      ctx.clip();
      if (!profile.prismatic) {
        // Diagonal luxury unveil wipe for T2-T5
        const wipeX = mix(-w * 0.65, w * 0.72, unsealed);
        ctx.beginPath();
        ctx.moveTo(-w * 0.6, -h * 0.6);
        ctx.lineTo(wipeX + h * 0.3, -h * 0.6);
        ctx.lineTo(wipeX - h * 0.3, h * 0.6);
        ctx.lineTo(-w * 0.6, h * 0.6);
        ctx.closePath();
        ctx.clip();
      }
      drawRevealedTicketArt(w, h, profile);
      ctx.restore();
    }

    // 2. Luxury sealed horizontal plate(s)
    if (unsealed < 0.99) {
      if (profile.prismatic && unsealed > 0) {
        // T1 French-door double-swing unseal (matches revealPrize() in prize-tickets.js 1:1!)
        const swingU = smooth(0.06, 0.96, unsealed);
        const doorAngle = swingU * (Math.PI * 0.48);
        const doorCos = Math.max(0.02, Math.cos(doorAngle));
        const doorAlpha = 1 - smooth(0.62, 0.96, unsealed);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.globalAlpha = opacity * doorAlpha;
          // Hinge at left (-w/2) or right (+w/2) edge
          ctx.translate(side * w * 0.5, 0);
          ctx.scale(doorCos, 1);
          ctx.translate(-side * w * 0.5, 0);
          ctx.beginPath();
          ctx.rect(side < 0 ? -w * 0.5 : 0, -h * 0.5, w * 0.5, h);
          ctx.clip();
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, 10);
          ctx.clip();
          drawSealBody(w, h, profile, flightU, unsealed);
          // Specular gleam catching the swinging silk door face
          ctx.fillStyle = `rgba(220,244,255,${Math.sin(doorAngle) * 0.28})`;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.restore();
        }
        // Blazing vertical diamond seam flash right as the French doors break open!
        if (unsealed < 0.38) {
          const seamA = smooth(0, 0.08, unsealed) * (1 - smooth(0.12, 0.38, unsealed));
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const sf = ctx.createRadialGradient(0, 0, 0, 0, 0, h * 0.72);
          sf.addColorStop(0.00, `rgba(255,255,255,${seamA})`);
          sf.addColorStop(0.32, `rgba(154,224,255,${seamA * 0.65})`);
          sf.addColorStop(1.00, 'transparent');
          ctx.fillStyle = sf;
          ctx.fillRect(-w * 0.22, -h * 0.62, w * 0.44, h * 1.24);
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, 10);
        ctx.clip();
        if (!profile.prismatic && unsealed > 0) {
          const wipeX = mix(-w * 0.65, w * 0.72, unsealed);
          ctx.beginPath();
          ctx.moveTo(wipeX + h * 0.3, -h * 0.6);
          ctx.lineTo(w * 0.7, -h * 0.6);
          ctx.lineTo(w * 0.7, h * 0.6);
          ctx.lineTo(wipeX - h * 0.3, h * 0.6);
          ctx.closePath();
          ctx.clip();
        }
        drawSealBody(w, h, profile, flightU, unsealed);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function splitAtFor(id) {
    return 0.08 + (vfx.windupSeconds?.(id) ?? 0.36) + vfx.hitstopSeconds(id);
  }

  function drawScene(t) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = canvas.width / dpr, h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStageBackdrop(w, h);

    const profile = vfx.profileFor(prizeId);
    const tune = vfx.getTuning();
    const windup = vfx.windupSeconds?.(prizeId) ?? 0.36;
    const hs = vfx.hitstopSeconds(prizeId);
    const chargeStart = 0.08;
    const splitTime = chargeStart + windup + hs;
    const burstAge = t - splitTime;

    // Phase-locked camera micro-shake & subtle zoom-punch right at eruption & horizontal seal landing
    const sh = burstAge >= 0 && vfx.shakeOffset ? vfx.shakeOffset(burstAge, prizeId) : { x: 0, y: 0, zoom: 1 };
    ctx.save();
    if (sh.x || sh.y || sh.zoom !== 1) {
      ctx.translate(w * 0.5 + sh.x, h * 0.5 + sh.y);
      ctx.scale(sh.zoom, sh.zoom);
      ctx.translate(-w * 0.5, -h * 0.5);
    }

    const tw = Math.min(152, w * 0.145, h * 0.29);
    const th = tw / 0.56;
    const gap = Math.min(36, w * 0.036);
    const rowW = tw * 4 + gap * 3;
    const left0 = (w - rowW) / 2 + tw / 2;
    const rowY = h * 0.49;
    const cards = [0, 1, 2, 3].map(i => ({ x: left0 + i * (tw + gap), y: rowY }));
    const c4 = cards[3];

    if (effectCanvas.width !== canvas.width || effectCanvas.height !== canvas.height) {
      effectCanvas.width = canvas.width;
      effectCanvas.height = canvas.height;
    }
    effectCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let ticketPose, flightVfxOpts;
    // Behind-tags layer: either slow-mo anticipation charge or explosive burst
    if (t >= chargeStart && burstAge < 0) {
      effectCtx.clearRect(0, 0, w, h);
      const chargeProgress = clamp((t - chargeStart) / Math.max(0.18, splitTime - chargeStart));
      vfx.drawChargeAt?.(effectCtx, {
        width: w,
        height: h,
        originX: c4.x,
        originY: c4.y,
        cardHeight: th,
        prizeId,
        progress: chargeProgress,
        elapsed: t,
      });
      ctx.drawImage(effectCanvas, 0, 0, w, h);
    } else if (burstAge >= 0) {
      const ticketW = Math.min(w * 0.44, 340);
      const ticketH = ticketW / 1.96;
      const bounceMul = tune['win.bounce'];
      const peakScale = 1 + 0.085 * bounceMul;
      const halfExtentY = 0.5 * peakScale * (ticketH * 0.99 + ticketW * 0.12);
      const safeMinY = halfExtentY + 14;
      const targetX = w * 0.5, targetY = Math.max(safeMinY + 18, h * 0.46);
      const apexLift = Math.min(h * 0.07 * bounceMul, Math.max(0, targetY - safeMinY));

      const flightU = clamp((burstAge - profile.hold) / profile.duration);
      const flightProgress = clamp((flightU - 0.22) / 0.62);
      vfx.renderBurstAt(effectCtx, {
        width: w,
        height: h,
        originX: c4.x,
        originY: c4.y,
        cardHeight: th,
        age: burstAge,
        prizeId,
        table: burstTable,
        flightProgress,
        ticketX: targetX,
        ticketY: targetY - Math.sin(flightProgress * Math.PI) * apexLift,
      });
      ctx.drawImage(effectCanvas, 0, 0, w, h);

      flightVfxOpts = {
        width: w,
        height: h,
        originX: c4.x,
        originY: c4.y,
        targetX,
        targetY,
        apexLift,
        ticketWidth: ticketW,
        ticketHeight: ticketH,
        cardHeight: th,
        profile,
        age: burstAge,
        flightProgress,
      };

      if (flightU > 0.22) {
        const u = flightProgress;
        // Snappy spring pop-out -> graceful slow-mo apex float -> weighted center settle
        const ease = 1 - (1 - u) ** 3;
        const arc = Math.sin(u * Math.PI);
        const tx = mix(c4.x, targetX, ease);
        const ty = mix(c4.y, targetY, ease) - arc * apexLift + (u > 0.78 ? Math.sin(((u - 0.78) / 0.22) * Math.PI) * 2.5 : 0);
        const sc = u < 0.66
          ? mix(0.14, peakScale, 1 - (1 - u / 0.66) ** 2.8)
          : mix(peakScale, 1, smooth(0.66, 0.94, u));
        const turn = mix(82, 0, 1 - (1 - clamp(u * 1.28)) ** 3.2);
        const tilt = Math.sin(u * Math.PI * 1.25) * -10 * (1 - smooth(0.55, 0.94, u));
        const pitchScaleY = 1 - 0.08 * Math.sin(u * Math.PI) * (1 - u * 0.5);
        const unsealed = smooth(profile.land, profile.land + 0.44, burstAge);
        ticketPose = [tx, ty, ticketW, ticketH, tilt, turn, pitchScaleY, sc, smooth(0.22, 0.34, flightU), flightU, unsealed, profile];
      }
    }

    const charge = smooth(chargeStart, chargeStart + windup * 0.78, t);
    const dim = smooth(chargeStart, chargeStart + Math.min(0.42, windup * 0.85), t);
    for (let i = 0; i < 3; i++) {
      drawHangingTag(cards[i].x, cards[i].y, tw, th, i, { dim, scale: 1, faceUp: true, profile });
    }

    // Slow-motion decelerating flip into 85deg, breathless hitstop crawl 85->90deg, explosive snap 90->180deg!
    let angle4 = 0;
    const flipStart = chargeStart + 0.04;
    const apexStart = chargeStart + windup;
    if (t >= flipStart) {
      if (t < apexStart) {
        const u = clamp((t - flipStart) / Math.max(0.14, apexStart - flipStart));
        angle4 = ((85 * Math.PI) / 180) * (1 - (1 - u) ** 2.2);
      } else if (t < splitTime) {
        const u = hs > 0.005 ? clamp((t - apexStart) / hs) : 1;
        angle4 = ((85 + 5 * u) * Math.PI) / 180;
      } else {
        const u = clamp((t - splitTime) / (profile.prismatic ? 0.24 : 0.26));
        angle4 = Math.PI * 0.5 + Math.PI * 0.5 * (1 - (1 - u) ** 4);
      }
    }
    const tiltDeg = profile.prismatic ? 11.5 : 8;
    const settleBack = smooth(splitTime + 0.36 + profile.hold, splitTime + 0.70 + profile.hold, t);
    const rim4 = charge * (1 - smooth(splitTime + 0.35 + profile.hold * 0.5, splitTime + 0.85 + profile.hold, t));
    // Escalating anticipation micro-tremor right before eruption (T1 strongest, T2 subtle)
    let tremDeg = 0, tremY = 0;
    const tremStart = chargeStart + windup * 0.58;
    if (t >= tremStart && t < splitTime && (profile.prismatic || prizeId === 'T2_GOLD')) {
      const u = clamp((t - tremStart) / Math.max(0.08, splitTime - tremStart));
      const env = u * u;
      tremDeg = Math.sin((t - tremStart) * 125) * (profile.prismatic ? 1.55 : 0.65) * env;
      tremY = Math.cos((t - tremStart) * 98) * (profile.prismatic ? 1.35 : 0.55) * env;
    }
    const lift4 = -charge * 7 * (1 - settleBack) + tremY;
    drawHangingTag(c4.x, c4.y, tw, th, 3, {
      dim: smooth(splitTime + 0.24 + profile.hold, splitTime + 0.65 + profile.hold, t) * 0.35,
      scale: 1 + charge * 0.055 * (1 - settleBack),
      scaleX: Math.cos(angle4),
      liftY: lift4,
      tilt: (((tiltDeg * charge * (1 - settleBack)) + tremDeg) * Math.PI) / 180,
      sealed: burstAge >= 0,
      burstAge,
      faceUp: angle4 >= Math.PI * 0.5,
      rim: rim4,
      profile,
    });

    if (burstAge >= 0) {
      vfx.drawFlareAt(ctx, {
        width: w,
        height: h,
        x: c4.x,
        y: c4.y + lift4,
        cardWidth: tw,
        cardHeight: th,
        cardTiltDeg: tiltDeg,
        profile,
        age: burstAge,
      });
      if (flightVfxOpts) vfx.drawTicketFlightVfx?.(ctx, flightVfxOpts);
    }
    if (ticketPose) drawTicket(...ticketPose);
    ctx.restore();
  }

  function show() {
    drawScene(current);
    seek.value = Math.round(current * 1000);
    timeOut.value = current.toFixed(2) + ' / ' + duration.toFixed(2);
    playBtn.textContent = running ? '暂停' : current >= duration ? '重新播放' : current > 0 ? '继续播放' : '播放中奖';
  }

  function setSize() {
    const b = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(b.width * d));
    canvas.height = Math.max(1, Math.round(b.height * d));
    show();
  }
  new ResizeObserver(setSize).observe(canvas);
  setSize();

  const baseTuning = window.__OHMYGAME_TUNING__;
  window.__OHMYGAME_TUNING__ = {
    set(id, v) {
      baseTuning?.set?.(id, v);
      if (!running) show();
    },
  };
  if (location.protocol !== 'file:') {
    fetch('./tuning.json').then(r => (r.ok ? r.json() : null)).then(file => {
      for (const item of file?.values ?? []) window.__OHMYGAME_TUNING__.set(item.id, item.value);
    }).catch(() => {});
  }

  function buildSoundBuffer(actx) {
    const hz = 32000, buf = actx.createBuffer(2, Math.ceil(duration * hz), hz);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    const splitTime = splitAtFor(prizeId);
    let seed = 77419;
    function place(start, len, pan, fn) {
      const at = Math.round(start * hz), n = Math.min(L.length - at, Math.ceil(len * hz));
      for (let i = 0; i < n; i++) {
        const v = fn(i / hz, i / n);
        L[at + i] += v * Math.sqrt((1 - pan) * 0.5);
        R[at + i] += v * Math.sqrt((1 + pan) * 0.5);
      }
    }
    // Slow-motion rising inhale crescendo leading right into splitTime (T1 gets accelerating crystal pings + vacuum gasp)
    const riseEnd = prizeId === 'T1_PRODUCT' ? Math.max(0.24, splitTime - 0.048) : splitTime;
    const riseLen = Math.max(0.20, riseEnd - 0.08);
    let airLp1 = 0, airLp2 = 0;
    place(0.08, riseLen, 0.22, (t, u) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const n = (seed / 2147483648) - 1;
      airLp1 += (0.14 + 0.56 * u) * (n - airLp1);
      airLp2 += 0.05 * (n - airLp2);
      const env = Math.pow(u, 1.45) * (1 - smooth(0.88, 1.0, u));
      const sub = Math.sin(2 * Math.PI * (76 + 144 * u * u) * t) * (prizeId === 'T1_PRODUCT' ? 0.13 : 0.065);
      const shimmer = Math.sin(2 * Math.PI * (294 + 586 * u) * t) * (prizeId === 'T1_PRODUCT' ? 0.065 : 0.032);
      const air = (airLp1 - airLp2) * (prizeId === 'T1_PRODUCT' ? 0.16 : 0.07);
      return (sub + shimmer + air) * env;
    });
    if (prizeId === 'T1_PRODUCT') {
      const span = Math.max(0.22, splitTime - 0.08);
      for (const [frac, f, v, pan] of [[0.08, 587.33, 0.078, -0.22], [0.29, 739.99, 0.095, 0.24], [0.48, 880, 0.112, -0.28], [0.65, 1108.73, 0.132, 0.30]]) {
        place(0.08 + span * frac, 0.22, pan, t => {
          const p = 2 * Math.PI * f * t;
          return v * (1 - Math.exp(-320 * t)) * Math.exp(-12 * t) * (Math.sin(p) + 0.34 * Math.sin(2.003 * p));
        });
      }
    } else if (prizeId === 'T2_GOLD') {
      const span = Math.max(0.18, splitTime - 0.08);
      for (const [frac, f, v, pan] of [[0.26, 587.33, 0.052, -0.20], [0.60, 783.99, 0.068, 0.22]]) {
        place(0.08 + span * frac, 0.16, pan, t => {
          const p = 2 * Math.PI * f * t;
          return v * (1 - Math.exp(-320 * t)) * Math.exp(-14 * t) * (Math.sin(p) + 0.28 * Math.sin(2.003 * p));
        });
      }
    } else if (prizeId === 'T3_SILVER') {
      const span = Math.max(0.16, splitTime - 0.08);
      place(0.08 + span * 0.52, 0.14, 0.18, t => {
        const p = 2 * Math.PI * 987.77 * t;
        return 0.048 * (1 - Math.exp(-320 * t)) * Math.exp(-15 * t) * (Math.sin(p) + 0.28 * Math.sin(2.003 * p));
      });
    }
    // Crisp card snap right at splitTime
    place(Math.max(0, splitTime - 0.01), 0.12, 0.24, (t, u) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return ((seed / 2147483648) - 1) * 0.16 * Math.exp(-26 * t) * Math.sin(Math.PI * u);
    });
    if (prizeId === 'T1_PRODUCT') {
      const cue = window.grandPrizeCue(actx, vfx.profileFor(prizeId).depart);
      for (let ch = 0; ch < 2; ch++) {
        const channel = buf.getChannelData(ch), samples = cue.getChannelData(ch), offset = Math.round(splitTime * hz);
        for (let i = 0; i < Math.min(samples.length, channel.length - offset); i++) channel[offset + i] += samples[i] * 0.88;
      }
      // Subtle celebratory rolled diamond-chord flourish right as French-doors unseal
      const unsealAt = splitTime + vfx.profileFor(prizeId).land;
      [[0, 587.33, 0.08, -0.24], [0.028, 739.99, 0.08, 0.24], [0.056, 880, 0.09, -0.28], [0.084, 1174.66, 0.13, 0.10], [0.114, 1760, 0.09, 0.32]].forEach(([d, f, v, pan]) => {
        place(unsealAt + d, 0.45, pan, t => v * (1 - Math.exp(-360 * t)) * Math.exp(-7.5 * t) * (Math.sin(2 * Math.PI * f * t) + 0.32 * Math.sin(4.006 * Math.PI * f * t)));
      });
      return buf;
    }
    if ((prizeId === 'T2_GOLD' || prizeId === 'T3_SILVER') && window.tierPrizeCue) {
      const prof = vfx.profileFor(prizeId);
      const cue = window.tierPrizeCue(actx, prizeId, prof.depart);
      for (let ch = 0; ch < 2; ch++) {
        const channel = buf.getChannelData(ch), samples = cue.getChannelData(ch), offset = Math.round(splitTime * hz);
        for (let i = 0; i < Math.min(samples.length, channel.length - offset); i++) channel[offset + i] += samples[i] * 0.86;
      }
      const unsealAt = splitTime + prof.land;
      const notes = prizeId === 'T2_GOLD'
        ? [[0, 783.99, 0.068, -0.20], [0.032, 987.77, 0.072, 0.22], [0.064, 1174.66, 0.088, 0.06]]
        : [[0, 987.77, 0.060, -0.18], [0.034, 1318.51, 0.074, 0.18]];
      notes.forEach(([d, f, v, pan]) => {
        place(unsealAt + d, 0.38, pan, t => v * (1 - Math.exp(-360 * t)) * Math.exp(-8.5 * t) * (Math.sin(2 * Math.PI * f * t) + 0.28 * Math.sin(4.006 * Math.PI * f * t)));
      });
      return buf;
    }
    const freqs = prizeId === 'T4_FREESHIP' ? [587.33, 880] : [523.25, 783.99];
    freqs.forEach((f, idx) => {
      place(splitTime + idx * 0.048, 0.42, (idx - 0.5) * 0.22, t =>
        (0.072 / (1 + idx * 0.25)) * (1 - Math.exp(-120 * t)) * Math.exp(-6.2 * t) * (Math.sin(2 * Math.PI * f * t) + 0.22 * Math.sin(4.004 * Math.PI * f * t)));
    });
    return buf;
  }

  function enableAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audio) {
      audio = new AudioCtx();
      bus = audio.createGain();
      bus.connect(audio.destination);
    }
    bus.gain.value = quiet ? 0 : 0.78;
    audio.resume().catch(() => {});
  }
  function stopAudio() {
    if (source) { source.stop(); source.disconnect(); source = null; }
  }
  function syncAudio() {
    stopAudio();
    if (!audio || !running || current >= duration) return;
    source = audio.createBufferSource();
    source.buffer = buildSoundBuffer(audio);
    source.playbackRate.value = rate;
    source.connect(bus);
    source.start(0, current);
  }
  function pause() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(frameId);
    stopAudio();
    show();
  }
  function tick(now) {
    current = Math.min(duration, current + ((now - previous) / 1000) * rate);
    previous = now;
    if (current >= duration) { running = false; stopAudio(); }
    show();
    if (running) frameId = requestAnimationFrame(tick);
  }
  function start() {
    if (running) return;
    if (current >= duration) current = 0;
    running = true;
    previous = performance.now();
    syncAudio();
    show();
    frameId = requestAnimationFrame(tick);
  }

  playBtn.addEventListener('click', () => { enableAudio(); if (running) pause(); else start(); });
  canvas.addEventListener('click', () => { enableAudio(); current = 0; pause(); start(); });
  speedBtn.addEventListener('click', () => {
    rate = rate === 1 ? 0.5 : 1;
    speedBtn.textContent = rate + '×';
    previous = performance.now();
    syncAudio();
  });
  soundBtn.addEventListener('click', () => {
    quiet = !quiet;
    enableAudio();
    soundBtn.textContent = quiet ? '开启声音' : '静音';
    soundBtn.setAttribute('aria-pressed', String(quiet));
    if (running) syncAudio();
  });
  seek.addEventListener('input', () => { pause(); current = Number(seek.value) / 1000; show(); });
  tierBtns.forEach(btn => {
    btn.toggleAttribute('aria-pressed', btn.dataset.prize === prizeId);
    btn.setAttribute('aria-pressed', String(btn.dataset.prize === prizeId));
    btn.addEventListener('click', () => {
      prizeId = btn.dataset.prize;
      tierBtns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      enableAudio();
      pause();
      current = 0;
      start();
    });
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  if (params.has('autoplay') && !reduced) start();
})();
