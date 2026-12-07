// Original stereo Grand Prize orchestral-crystal fanfare. The impact, held breath,
// comet launch and center-stage lock-in use the same departure time as the voucher.
// The atelier can also seek this exact recording 1:1.
window.grandPrizeCue = (() => {
  const cache = new WeakMap();
  return function grandPrizeCue(ctx, depart = .24) {
    const cached=cache.get(ctx);
    if(cached?.depart===depart)return cached.buffer;
    const hz=32000, tau=Math.PI*2;
    const totalSec=depart+1.65;
    const buffer=ctx.createBuffer(2,Math.ceil(totalSec*hz),hz);
    const left=buffer.getChannelData(0), right=buffer.getChannelData(1);
    let seed=37019;
    const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};

    function place(start,length,pan,sample) {
      const from=Math.round(start*hz);
      if(from>=left.length || length<=0)return;
      const startOffset=from<0?-from:0;
      const samples=Math.min(Math.ceil(length*hz),left.length-from);
      const l=Math.sqrt((1-pan)/2), r=Math.sqrt((1+pan)/2);
      for(let i=startOffset;i<samples;i++){
        const fadeOut=Math.min(1,(samples-i)/200);
        const v=sample(i/hz)*fadeOut;
        left[from+i]+=l*v;right[from+i]+=r*v;
      }
    }

    // Sparkling diamond-celesta / crystal harp bell (multiplicative envelopes + Chebyshev harmonics = 20x faster, identical tone)
    function crystalBell(start,hzNote,level,pan,decay) {
      const len=decay*4.6;
      const from=Math.round(start*hz);
      if(from>=left.length || len<=0)return;
      const i0=from<0?-from:0;
      const samples=Math.min(Math.ceil(len*hz),left.length-from);
      const l=Math.sqrt((1-pan)/2)*level, r=Math.sqrt((1+pan)/2)*level;
      const invHz=1/hz, w=tau*hzNote*invHz, w2=w*2.004, w3=w*3.008, w5=w*5.40;
      const kAtk=Math.exp(-420*invHz), kDec=Math.exp(-invHz/decay);
      const kFm=Math.exp(-25*invHz), kH2=Math.exp(-4.5*invHz), kH3=Math.exp(-10*invHz), kH5=Math.exp(-18*invHz);
      let eAtk=i0?Math.pow(kAtk,i0):1, eDec=i0?Math.pow(kDec,i0):1;
      let eFm=i0?Math.pow(kFm,i0):1, eH2=i0?Math.pow(kH2,i0):1, eH3=i0?Math.pow(kH3,i0):1, eH5=i0?Math.pow(kH5,i0):1;
      let p=i0*w, p2=i0*w2, p3=i0*w3, p5=i0*w5;
      for(let i=i0;i<samples;i++){
        const fm=Math.sin(p+1.42*eFm*Math.sin(p3));
        const body=fm+.48*eH2*Math.sin(p2)+.24*eH3*Math.sin(p3)+.14*eH5*Math.sin(p5);
        const fadeOut=samples-i<200?(samples-i)/200:1;
        const v=(1-eAtk)*eDec*body*fadeOut;
        left[from+i]+=l*v; right[from+i]+=r*v;
        p+=w; p2+=w2; p3+=w3; p5+=w5;
        eAtk*=kAtk; eDec*=kDec; eFm*=kFm; eH2*=kH2; eH3*=kH3; eH5*=kH5;
      }
    }

    // Lush unison orchestral brass / warm luxury synth-horn swell (Chebyshev harmonics + recursive envelopes)
    function brass(start,hzNote,level,pan,length,bright=1) {
      const from=Math.round(start*hz);
      if(from>=left.length || length<=0)return;
      const i0=from<0?-from:0;
      const samples=Math.min(Math.ceil(length*hz),left.length-from);
      const l=Math.sqrt((1-pan)/2)*level*.48, r=Math.sqrt((1+pan)/2)*level*.48;
      const invHz=1/hz, invLen=invHz/length;
      const w1=tau*hzNote*.9974*invHz, w2=tau*hzNote*1.0026*invHz, wVib=34*invHz;
      const kAtk=Math.exp(-32*invHz), kB1=Math.exp(-18*invHz), kB2=Math.exp(-1.35*invHz);
      let eAtk=i0?Math.pow(kAtk,i0):1, eB1=i0?Math.pow(kB1,i0):1, eB2=i0?Math.pow(kB2,i0):1;
      let p1=i0*w1, p2=i0*w2, pv=i0*wVib;
      for(let i=i0;i<samples;i++){
        const u=i*invLen;
        const rel=u>.62?Math.pow(Math.cos(((u-.62)/.38)*1.5707963),1.5):1;
        const vib=.010*Math.sin(pv);
        const a1=p1+vib, a2=p2-vib;
        const s1a=Math.sin(a1), c1a=Math.cos(a1);
        const s2a=2*s1a*c1a, c2a=2*c1a*c1a-1;
        const s3a=s2a*c1a+c2a*s1a, s4a=2*s2a*c2a, s5a=s4a*c1a+(2*c2a*c2a-1)*s1a;
        const s1b=Math.sin(a2), c1b=Math.cos(a2);
        const s2b=2*s1b*c1b, c2b=2*c1b*c1b-1;
        const s3b=s2b*c1b+c2b*s1b, s4b=2*s2b*c2b, s5b=s4b*c1b+(2*c2b*c2b-1)*s1b;
        const b=bright*(.32+.68*(1-eB1)*eB2), bb=b*b;
        const sum=(s1a+s1b)+.54*b*(s2a+s2b)+.32*b*(s3a+s3b)+.17*bb*(s4a+s4b)+.09*bb*(s5a+s5b);
        const fadeOut=samples-i<200?(samples-i)/200:1;
        const v=(1-eAtk)*rel*sum*fadeOut;
        left[from+i]+=l*v; right[from+i]+=r*v;
        p1+=w1; p2+=w2; pv+=wVib;
        eAtk*=kAtk; eB1*=kB1; eB2*=kB2;
      }
    }

    // Sparkling stereo high-register champagne/diamond air shimmer
    function shimmer(start,length,pan,level,envFn) {
      let lp1=0, lp2=0;
      place(start,length,pan,t=>{
        const n=noise();
        lp1+=.56*(n-lp1);
        lp2+=.16*(n-lp2);
        return (lp1-lp2)*level*envFn(t,t/length);
      });
    }

    // === ACT I: EXPLOSIVE GRAND PRIZE ERUPTION (t = 0.00s) ===
    // 1. Deep chest-thumping cinema sub-drop + warm harmonic punch
    place(0,.62,0,t=>{
      const p=tau*(45*t+3.3*(1-Math.exp(-t*28)));
      return .64*(1-Math.exp(-t*420))*Math.exp(-t*5.4)*(Math.sin(p)+.34*Math.sin(2*p)+.14*Math.sin(3*p));
    });
    // 2. Wide stereo champagne-diamond sparkle crash bloom
    shimmer(0,1.12,-.52,.30,t=>(1-Math.exp(-t*220))*Math.exp(-t*3.2));
    shimmer(.006,1.18,.52,.30,t=>(1-Math.exp(-t*210))*Math.exp(-t*3.0));

    // 3. Triumphant D-Major-9th orchestral brass/choir chord swell
    for(const [note,lvl,pan,len,br] of [
      [73.42,.20,0,1.08,.75],     // D2 deep foundation
      [146.83,.22,-.32,1.06,1.0], // D3
      [220.00,.18,.34,1.04,1.05], // A3
      [293.66,.17,-.16,1.02,1.1], // D4
      [369.99,.16,.44,1.00,1.15], // F#4
      [440.00,.15,-.48,.98,1.15], // A4
      [659.25,.10,.26,.94,1.0],   // E5 luminous 9th
    ]){
      brass(.004,note,lvl,pan,len,br);
    }

    // 4. Unmistakable heroic 4-note Grand Prize victory fanfare motif (A4 -> D5 -> F#5 -> soaring D6!)
    brass(0,440,.14,-.18,.22,1.25);
    crystalBell(.004,587.33,.28,-.14,.28);   // D5 opening strike
    brass(.105,587.33,.16,.24,.24,1.28);
    crystalBell(.108,739.99,.25,.28,.30);    // F#5 bold step up
    brass(.215,739.99,.16,-.28,.26,1.30);
    crystalBell(.218,880.00,.26,-.30,.34);   // A5 rising thrill
    brass(.33,880.00,.18,.22,.78,1.22);
    brass(.33,1174.66,.13,-.22,.78,1.10);
    crystalBell(.33,1174.66,.31,.08,.56);    // D6 SOARING CLIMAX!
    crystalBell(.355,1479.98,.20,-.36,.52);  // F#6 shimmering upper harmony

    // 5. Euphoric 12-note ascending diamond-harp glissando cascade panning wide L <-> R
    const arp=[587.33,659.25,739.99,880,987.77,1174.66,1318.51,1479.98,1760,1975.53,2349.32,2959.96];
    arp.forEach((f,idx)=>{
      const pan=(idx%2===0?-1:1)*(.18+.64*(idx/arp.length));
      crystalBell(.016+idx*.042,f,.155-.0055*idx,pan,.24+.022*idx);
    });

    // === ACT II: HORIZONTAL SEAL LAUNCH & CENTER-STAGE GRAND FINALE ===
    // 1. Silky rising comet whoosh + 3-note crystal pickup right into card departure
    shimmer(depart-.18,.38,-.12,.34,(t,u)=>Math.sin(Math.PI*u)**1.6);
    shimmer(depart-.15,.36,.16,.26,(t,u)=>Math.sin(Math.PI*u)**1.8);
    crystalBell(depart-.13,880,.13,-.42,.14);
    crystalBell(depart-.065,987.77,.15,.40,.14);

    // 2. Celebratory launch pulse + radiant soaring major-9th resolution chord
    place(depart,.42,0,t=>{
      const p=tau*(48*t+2.4*(1-Math.exp(-t*26)));
      return .42*(1-Math.exp(-t*380))*Math.exp(-t*7.5)*(Math.sin(p)+.30*Math.sin(2*p));
    });
    shimmer(depart,.95,.36,.24,t=>(1-Math.exp(-t*180))*Math.exp(-t*3.1));
    shimmer(depart+.01,.95,-.36,.24,t=>(1-Math.exp(-t*180))*Math.exp(-t*3.1));

    for(const [note,lvl,pan,len,br] of [
      [146.83,.21,-.24,1.22,.95],
      [220.00,.17,.28,1.20,1.0],
      [369.99,.15,-.36,1.16,1.08],
      [440.00,.14,.42,1.14,1.10],
      [659.25,.11,-.48,1.08,1.05],
      [880.00,.11,.32,1.04,1.0],
      [1174.66,.085,-.14,1.00,.95],
    ]){
      brass(depart,note,lvl,pan,len,br);
    }
    crystalBell(depart,1174.66,.28,.12,.48);
    crystalBell(depart+.04,1479.98,.20,-.42,.46);
    crystalBell(depart+.085,1760.00,.17,.48,.48);

    // 3. High-register glittering diamond fairy-dust twinkles trailing the gliding card
    const sparkles=[1318.51,1479.98,1760,1975.53,2349.32,2637.02,2959.96,3520,2349.32,2959.96,3520,4186];
    sparkles.forEach((f,idx)=>{
      const pan=(idx%2===0?1:-1)*(.26+.58*((idx%4)/3));
      crystalBell(depart+.12+idx*.068,f,.098-.0038*idx,pan,.26+.018*idx);
    });

    // 4. Center-stage weighted landing chime (syncs with horizontal seal lock-in!)
    const lockAt=depart+.84;
    if(lockAt+.55<totalSec){
      place(lockAt,.28,0,t=>{
        const p=tau*(42*t+1.8*(1-Math.exp(-t*32)));
        return .28*(1-Math.exp(-t*360))*Math.exp(-t*10)*Math.sin(p);
      });
      crystalBell(lockAt,1174.66,.22,0,.52);
      crystalBell(lockAt+.022,1760,.15,-.34,.48);
      crystalBell(lockAt+.045,2349.32,.12,.34,.46);
    }

    // === CONCERT-HALL STEREO SHIMMER REVERB & STUDIO MASTER LIMITING ===
    const dryL=left.slice(), dryR=right.slice();
    const taps=[[.039,.20],[.071,.16],[.119,.125],[.173,.095],[.241,.070],[.319,.050],[.409,.034]];
    for(const [seconds,gain] of taps){
      const d=Math.round(seconds*hz);
      let sL=0, sR=0;
      for(let i=d;i<left.length;i++){
        sL+=.62*(dryR[i-d]-sL);
        sR+=.62*(dryL[i-d]-sR);
        left[i]+=sL*gain;
        right[i]+=sR*gain;
      }
    }
    for(let i=0;i<left.length;i++){
      left[i]=.92*Math.tanh(left[i]*1.12);
      right[i]=.92*Math.tanh(right[i]*1.12);
    }
    cache.set(ctx,{depart,buffer});
    return buffer;
  };
})();

// Refined stereo winning chimes for T2 Gold & T3 Silver/Amethyst.
// Expressive and upscale while cleanly seated below T1's orchestral brass fanfare.
window.tierPrizeCue = (() => {
  const cache = new WeakMap();
  return function tierPrizeCue(ctx, prizeId, depart = .48) {
    let map = cache.get(ctx);
    if (!map) { map = new Map(); cache.set(ctx, map); }
    const key = prizeId + ':' + depart.toFixed(3);
    if (map.has(key)) return map.get(key);

    const isGold = prizeId === 'T2_GOLD';
    const hz = 32000, tau = Math.PI * 2;
    const totalSec = depart + (isGold ? 1.28 : 1.06);
    const buffer = ctx.createBuffer(2, Math.ceil(totalSec * hz), hz);
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    let seed = isGold ? 51923 : 88241;
    const noise = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };

    function chime(start, hzNote, level, pan, decay, bright = 1) {
      const len = decay * 4.4;
      const from = Math.round(start * hz);
      if (from >= left.length || len <= 0) return;
      const i0 = from < 0 ? -from : 0;
      const samples = Math.min(Math.ceil(len * hz), left.length - from);
      const l = Math.sqrt((1 - pan) / 2) * level, r = Math.sqrt((1 + pan) / 2) * level;
      const invHz = 1 / hz, w = tau * hzNote * invHz, w2 = w * 2.003, w3 = w * 3.007, w5 = w * 5.04;
      const kAtk = Math.exp(-380 * invHz), kDec = Math.exp(-invHz / decay);
      const kFm = Math.exp(-24 * invHz), kH2 = Math.exp(-5.5 * invHz), kH3 = Math.exp(-12 * invHz);
      let eAtk = i0 ? Math.pow(kAtk, i0) : 1, eDec = i0 ? Math.pow(kDec, i0) : 1;
      let eFm = i0 ? Math.pow(kFm, i0) : 1, eH2 = i0 ? Math.pow(kH2, i0) : 1, eH3 = i0 ? Math.pow(kH3, i0) : 1;
      let p = i0 * w, p2 = i0 * w2, p3 = i0 * w3, p5 = i0 * w5;
      for (let i = i0; i < samples; i++) {
        const fm = Math.sin(p + .95 * bright * eFm * Math.sin(p3));
        const body = fm + .42 * bright * eH2 * Math.sin(p2) + .18 * bright * eH3 * Math.sin(p3) + .08 * bright * eFm * Math.sin(p5);
        const fadeOut = samples - i < 180 ? (samples - i) / 180 : 1;
        const v = (1 - eAtk) * eDec * body * fadeOut;
        left[from + i] += l * v; right[from + i] += r * v;
        p += w; p2 += w2; p3 += w3; p5 += w5;
        eAtk *= kAtk; eDec *= kDec; eFm *= kFm; eH2 *= kH2; eH3 *= kH3;
      }
    }

    function velvetPad(start, hzNote, level, pan, length) {
      const from = Math.round(start * hz);
      if (from >= left.length || length <= 0) return;
      const i0 = from < 0 ? -from : 0;
      const samples = Math.min(Math.ceil(length * hz), left.length - from);
      const l = Math.sqrt((1 - pan) / 2) * level, r = Math.sqrt((1 + pan) / 2) * level;
      const invHz = 1 / hz, invLen = invHz / length, w = tau * hzNote * invHz, wv = 26 * invHz;
      let p = i0 * w, pv = i0 * wv;
      for (let i = i0; i < samples; i++) {
        const u = i * invLen;
        const env = Math.pow(Math.sin(Math.PI * u), 1.35);
        const a = p + .008 * Math.sin(pv);
        const s1 = Math.sin(a), c1 = Math.cos(a), s2 = 2 * s1 * c1;
        const v = env * (s1 + .24 * s2 + .07 * (s2 * c1 + (2 * c1 * c1 - 1) * s1));
        left[from + i] += l * v; right[from + i] += r * v;
        p += w; pv += wv;
      }
    }

    function silkAir(start, length, pan, level, envFn) {
      const from = Math.round(start * hz);
      if (from >= left.length || length <= 0) return;
      const i0 = from < 0 ? -from : 0;
      const samples = Math.min(Math.ceil(length * hz), left.length - from);
      const l = Math.sqrt((1 - pan) / 2) * level, r = Math.sqrt((1 + pan) / 2) * level;
      let lp1 = 0, lp2 = 0;
      for (let i = i0; i < samples; i++) {
        const n = noise();
        lp1 += .48 * (n - lp1); lp2 += .12 * (n - lp2);
        const v = (lp1 - lp2) * envFn(i / hz, i / samples);
        left[from + i] += l * v; right[from + i] += r * v;
      }
    }

    if (isGold) {
      // === T2 GOLD: Warm Champagne-Gold Celesta & Velvet G-Major-9th ===
      // Soft warm velvet pulse (richer than T3, calmer than T1's cinema sub-drop)
      const nSub = Math.min(Math.ceil(.38 * hz), left.length);
      for (let i = 0; i < nSub; i++) {
        const t = i / hz;
        const p = tau * (54 * t + 1.8 * (1 - Math.exp(-t * 28)));
        const v = .30 * (1 - Math.exp(-t * 360)) * Math.exp(-t * 7.8) * (Math.sin(p) + .22 * Math.sin(2 * p));
        left[i] += v * .707; right[i] += v * .707;
      }
      silkAir(0, .68, -.40, .15, t => (1 - Math.exp(-t * 180)) * Math.exp(-t * 4.4));
      silkAir(.008, .70, .40, .15, t => (1 - Math.exp(-t * 180)) * Math.exp(-t * 4.2));

      // Warm satin-velvet Gmaj9 cushion pad (NO orchestral brass so T1 remains king)
      for (const [f, v, pan, len] of [[196.00, .11, -.24, .78], [293.66, .095, .28, .76], [369.99, .078, -.38, .72], [440.00, .068, .42, .68], [493.88, .060, -.16, .66]]) {
        velvetPad(.01, f, v, pan, len);
      }
      // Radiant 4-note rising champagne-gold celesta figure (D5 -> G5 -> B5 -> D6 + F#6 shimmer)
      chime(.004, 587.33, .21, -.22, .28, 1.0);
      chime(.068, 783.99, .22, .26, .32, 1.05);
      chime(.138, 987.77, .21, -.32, .36, 1.1);
      chime(.215, 1174.66, .24, .16, .46, 1.15);
      chime(.262, 1479.98, .13, -.44, .42, 1.2);

      // Gentle champagne launch sweep + confirming golden chord + lock ping
      silkAir(depart - .13, .28, -.10, .17, (t, u) => Math.sin(Math.PI * u) ** 1.7);
      chime(depart, 783.99, .15, -.28, .36, 1.0);
      chime(depart + .035, 987.77, .16, .30, .38, 1.05);
      chime(depart + .075, 1174.66, .19, .06, .44, 1.12);
      velvetPad(depart, 196.00, .09, -.22, .72);
      velvetPad(depart, 293.66, .08, .26, .68);
      velvetPad(depart, 493.88, .065, -.34, .64);
      const lockAt = depart + .62;
      if (lockAt + .35 < totalSec) {
        chime(lockAt, 1174.66, .13, -.14, .34, 1.0);
        chime(lockAt + .024, 1567.98, .09, .24, .32, 1.1);
      }
    } else {
      // === T3 SILVER / AMETHYST: Cool Ethereal Glass-Harp & Crystalline Music-Box ===
      const nTap = Math.min(Math.ceil(.24 * hz), left.length);
      for (let i = 0; i < nTap; i++) {
        const t = i / hz;
        const p = tau * (78 * t + 1.4 * (1 - Math.exp(-t * 36)));
        const v = .16 * (1 - Math.exp(-t * 380)) * Math.exp(-t * 11) * Math.sin(p);
        left[i] += v * .707; right[i] += v * .707;
      }
      silkAir(0, .54, -.44, .12, t => (1 - Math.exp(-t * 200)) * Math.exp(-t * 5.2));
      silkAir(.006, .54, .44, .12, t => (1 - Math.exp(-t * 200)) * Math.exp(-t * 5.2));

      // Airy crystalline E-major-9th/add9 shimmer pad (light, cool, silver-violet)
      for (const [f, v, pan, len] of [[329.63, .085, -.28, .64], [493.88, .072, .32, .60], [739.99, .052, -.40, .56]]) {
        velvetPad(.01, f, v, pan, len);
      }
      // Crisp 3-note sparkling amethyst chime (E5 -> B5 -> E6 + delicate F#6 sparkle)
      chime(.004, 659.25, .17, -.24, .26, 1.15);
      chime(.066, 987.77, .18, .28, .30, 1.2);
      chime(.142, 1318.51, .20, -.12, .42, 1.25);
      chime(.205, 1479.98, .10, .42, .36, 1.3);

      // Light airy launch breeze + crystalline silver confirmation ping
      silkAir(depart - .11, .24, .08, .13, (t, u) => Math.sin(Math.PI * u) ** 1.8);
      chime(depart, 987.77, .12, -.26, .30, 1.15);
      chime(depart + .042, 1318.51, .15, .22, .38, 1.22);
      chime(depart + .085, 1975.53, .08, -.32, .32, 1.25);
    }

    // Light concert-hall shimmer reflections (cleaner & tighter than T1's huge hall)
    const dryL = left.slice(), dryR = right.slice();
    for (const [seconds, gain] of [[.042, .16], [.083, .11], [.147, .072], [.229, .042]]) {
      const d = Math.round(seconds * hz);
      let sL = 0, sR = 0;
      for (let i = d; i < left.length; i++) {
        sL += .68 * (dryR[i - d] - sL);
        sR += .68 * (dryL[i - d] - sR);
        left[i] += sL * gain;
        right[i] += sR * gain;
      }
    }
    const ceiling = isGold ? .84 : .78;
    const drive = isGold ? 1.38 : 1.44;
    for (let i = 0; i < left.length; i++) {
      left[i] = ceiling * Math.tanh(left[i] * drive);
      right[i] = ceiling * Math.tanh(right[i] * drive);
    }
    map.set(key, buffer);
    return buffer;
  };
})();

// Approved stereo studio unboxing cues: Scheme A silk-weave pull/untie,
// Scheme 1 thick paper-bag BOOM & single unified velvet card-fan swoosh,
// and Option B single unified light matte paper + warm D5/A5 velvet ready settle.
window.unboxingCues = (() => {
  const cache = new WeakMap();
  return function unboxingCues(ctx) {
    if (cache.has(ctx)) return cache.get(ctx);
    const sr = ctx.sampleRate || 32000;
    const rng = seed => {
      let s = seed >>> 0;
      return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
    };
    const panGains = pan => [Math.sqrt((1 - pan) * .5), Math.sqrt((1 + pan) * .5)];
    const makeBiquad = (type, fc, Q) => {
      const w0 = 2 * Math.PI * Math.min(fc, sr * .44) / sr;
      const cosw = Math.cos(w0), sinw = Math.sin(w0);
      const alpha = sinw / (2 * Math.max(.45, Math.min(Q, 1.1)));
      let b0, b1, b2, a0, a1, a2;
      if (type === 'bandpass') {
        b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cosw; a2 = 1 - alpha;
      } else if (type === 'highpass') {
        b0 = (1 + cosw) / 2; b1 = -(1 + cosw); b2 = (1 + cosw) / 2; a0 = 1 + alpha; a1 = -2 * cosw; a2 = 1 - alpha;
      } else {
        b0 = (1 - cosw) / 2; b1 = 1 - cosw; b2 = (1 - cosw) / 2; a0 = 1 + alpha; a1 = -2 * cosw; a2 = 1 - alpha;
      }
      b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      return x => {
        const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        return y;
      };
    };
    const makeStereo = (sec, fill) => {
      const len = Math.max(1, Math.ceil(sec * sr));
      const buf = ctx.createBuffer(2, len, sr);
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      fill(L, R, len);
      for (let i = 0; i < len; i++) {
        L[i] = .94 * Math.tanh(L[i]);
        R[i] = .94 * Math.tanh(R[i]);
      }
      return buf;
    };
    const addSilkWeave = (L, R, startSec, durSec, { hpCut, weaveHz, level, pan0, pan1, seed }) => {
      const rand = rng(seed);
      const i0 = Math.round(startSec * sr), n = Math.min(L.length - i0, Math.ceil(durSec * sr));
      if (n <= 0) return;
      const rc = 1 / (2 * Math.PI * hpCut), dt = 1 / sr, a = rc / (rc + dt);
      let x1 = 0, y1 = 0, x2 = 0, y2 = 0, lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, u = i / n, raw = rand();
        y1 = a * (y1 + raw - x1); x1 = raw;
        y2 = a * (y2 + y1 - x2); x2 = y1;
        lp += .72 * (y2 - lp);
        const ripple = .42 + .58 * Math.abs(Math.sin(2 * Math.PI * (weaveHz * (.7 + .8 * u)) * t + 1.4 * Math.sin(2 * Math.PI * 11 * t)));
        const fiber = Math.abs(rand()) < .0022 ? 1.85 : 1.0;
        const env = Math.sin(Math.PI * Math.pow(u, .85)) ** 1.15 * (.45 + .55 * u);
        const v = lp * ripple * fiber * env * level;
        const [gl, gr] = panGains(pan0 + (pan1 - pan0) * u);
        L[i0 + i] += v * gl; R[i0 + i] += v * gr;
      }
    };

    const silkPull = makeStereo(.54, (L, R) => {
      addSilkWeave(L, R, .01, .50, { hpCut: 5200, weaveHz: 38, level: .34, pan0: -.15, pan1: .28, seed: 11 });
    });

    const silkUntie = makeStereo(.22, (L, R) => {
      addSilkWeave(L, R, .005, .18, { hpCut: 6200, weaveHz: 52, level: .30, pan0: .10, pan1: .45, seed: 12 });
    });

    const bagBoom = makeStereo(.38, (L, R) => {
      const rand = rng(211), dt = 1 / sr;
      const paperLP = makeBiquad('lowpass', 1450, .71);
      const paperHP = makeBiquad('highpass', 320, .71);
      const puffBP = makeBiquad('bandpass', 340, .65);
      let phaseBoom = 0, phaseCav = 0;
      const i0 = Math.round(.005 * sr), n = L.length - i0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, raw = rand();
        const fold = paperLP(paperHP(raw)) * (Math.exp(-t * 85) + .45 * Math.exp(-Math.pow((t - .018) / .011, 2))) * .28;
        const tb = t - .004;
        let boom = 0;
        if (tb >= 0) {
          const fNow = 42 + 66 * Math.exp(-tb * 24);
          phaseBoom += 2 * Math.PI * fNow * dt;
          const fCav = 172 * (.64 + .36 * Math.exp(-tb * 26));
          phaseCav += 2 * Math.PI * fCav * dt;
          const atk = 1 - Math.exp(-tb * 420);
          const body = Math.sin(phaseBoom) + .22 * Math.sin(phaseBoom * 1.98) * Math.exp(-tb * 20);
          const cav = Math.sin(phaseCav) * Math.exp(-tb * 24) * .30;
          boom = atk * (body * Math.exp(-tb * 10.5) * .80 + cav);
        }
        const puff = puffBP(raw) * (1 - Math.exp(-t * 220)) * Math.exp(-t * 18) * .32;
        const v = (boom + puff + fold) * .707;
        L[i0 + i] += v; R[i0 + i] += v;
      }
    });

    // Single unified warm velvet card-fan swoosh (< 1350Hz lowpass, ONE smooth sound — never 4 beats!)
    const cardLaunch = makeStereo(.24, (L, R) => {
      const randL = rng(301), randR = rng(302), dt = 1 / sr;
      const n = Math.min(L.length, Math.ceil(.185 * sr));
      const ceilL = makeBiquad('lowpass', 1320, .71);
      const ceilR = makeBiquad('lowpass', 1360, .71);
      let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const fc = 290 + 640 * Math.pow(u, .84);
        const a1 = Math.min(.6, (2 * Math.PI * fc * dt) / (1 + 2 * Math.PI * fc * dt));
        const a2 = a1 * .28;
        const xL = randL(), xR = randR();
        l1 += a1 * (xL - l1); l2 += a2 * (xL - l2);
        r1 += a1 * (xR - r1); r2 += a2 * (xR - r2);
        const env = Math.sin(Math.PI * Math.pow(u, .76)) ** 1.42;
        L[i] += ceilL(l1 - l2) * env * .74;
        R[i] += ceilR(r1 - r2) * env * .74;
      }
    });

    // Single unified Option B settle: gentle matte paper breath + warm velvet D5/A5 ready fifth
    const cardSettle = makeStereo(.68, (L, R) => {
      const addPaper = (startSec, fLo, fHi, ms, level, pan, seed) => {
        const rand = rng(seed), i0 = Math.round(startSec * sr), n = Math.min(L.length - i0, Math.ceil((ms / 1000) * sr));
        if (n <= 0) return;
        const [gl, gr] = panGains(pan);
        const hp = makeBiquad('highpass', fLo, .71), lp = makeBiquad('lowpass', fHi, .71);
        for (let i = 0; i < n; i++) {
          const t = i / sr, u = i / n;
          const env = (1 - Math.exp(-t * 360)) * Math.pow(1 - u, 2.2);
          const v = lp(hp(rand())) * env * level;
          L[i0 + i] += v * gl; R[i0 + i] += v * gr;
        }
      };
      const addChime = (startSec, freq, level, decay, pan) => {
        const i0 = Math.round(startSec * sr), n = Math.min(L.length - i0, Math.ceil(decay * 5.2 * sr));
        if (n <= 0) return;
        const [gl, gr] = panGains(pan);
        for (let i = 0; i < n; i++) {
          const t = i / sr, p = 2 * Math.PI * freq * t;
          const env = (1 - Math.exp(-t * 280)) * Math.exp(-t / decay);
          const v = env * (Math.sin(p) + .18 * Math.exp(-t * 14) * Math.sin(2.001 * p)) * level;
          L[i0 + i] += v * gl; R[i0 + i] += v * gr;
        }
      };
      addPaper(0, 320, 1280, 58, .38, -.15, 821);
      addPaper(.008, 360, 1320, 52, .34, .15, 822);
      addChime(.004, 587.33, .16, .24, -.22);
      addChime(.016, 880.00, .125, .26, .24);
    });

    const pack = { silkPull, silkUntie, bagBoom, cardLaunch, cardSettle };
    cache.set(ctx, pack);
    return pack;
  };
})();

window.createPackAudio = function createPackAudio(toggle) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const muteKey = 'style-slot.pack-muted';
  let muted = false, context, master, noise, friction, fanfare;
  const openingNodes = new Set();
  try { muted = localStorage.getItem(muteKey) === 'true'; } catch { /* Local files can block storage. */ }
  toggle.hidden = !Audio;
  toggle.setAttribute('aria-pressed', String(muted));

  function unlock() {
    if (!Audio || muted) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = .72;
        master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const channel = noise.getChannelData(0);
        for (let i = 0; i < channel.length; i++) channel[i] = 2 * Math.random() - 1;
        window.unboxingCues?.(context);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch { /* Playback may be unavailable in this browser. */ }
  }

  function trackOpening(source, env) {
    const entry = { source, env };
    openingNodes.add(entry);
    source.addEventListener('ended', () => openingNodes.delete(entry), { once: true });
    return entry;
  }

  function stopOpening() {
    if (!openingNodes.size || !context) return;
    const now = context.currentTime;
    for (const entry of openingNodes) {
      try {
        entry.env.gain.cancelScheduledValues(now);
        entry.env.gain.setTargetAtTime(.0001, now, .012);
        entry.source.stop(now + .05);
      } catch { /* Already stopped. */ }
    }
    openingNodes.clear();
  }

  function voice(buffer, type, frequency, volume, duration, endFrequency = frequency, q = 1, track = false) {
    const now = context.currentTime;
    const source = buffer ? context.createBufferSource() : context.createOscillator();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    let pitch;
    if (buffer) {
      source.buffer = noise;
      source.loop = !duration;
      filter.type = type;
      filter.Q.value = q;
      pitch = filter.frequency;
      source.connect(filter).connect(envelope);
    } else {
      source.type = type;
      pitch = source.frequency;
      source.connect(envelope);
    }
    pitch.setValueAtTime(frequency, now);
    envelope.gain.setValueAtTime(.0001, now);
    envelope.gain.linearRampToValueAtTime(volume, now + .012);
    envelope.connect(master);
    if (track) trackOpening(source, envelope);
    source.addEventListener('ended', () => {
      source.disconnect(); filter.disconnect(); envelope.disconnect();
    }, { once: true });
    source.start();
    if (duration) {
      pitch.exponentialRampToValueAtTime(endFrequency, now + duration);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + duration);
      source.stop(now + duration);
    }
    return { source, pitch, gain: envelope.gain };
  }

  function riser(buffer, type, f0, f1, peakVolume, duration, q = 1.6, track = false) {
    const now = context.currentTime;
    const source = buffer ? context.createBufferSource() : context.createOscillator();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    let pitch;
    if (buffer) {
      source.buffer = noise;
      source.loop = true;
      filter.type = type;
      filter.Q.value = q;
      pitch = filter.frequency;
      source.connect(filter).connect(envelope);
    } else {
      source.type = type;
      pitch = source.frequency;
      source.connect(envelope);
    }
    pitch.setValueAtTime(f0, now);
    pitch.exponentialRampToValueAtTime(f1, now + duration);
    envelope.gain.setValueAtTime(.0001, now);
    envelope.gain.exponentialRampToValueAtTime(peakVolume, now + duration * .86);
    envelope.gain.exponentialRampToValueAtTime(.0001, now + duration);
    envelope.connect(master);
    if (track) trackOpening(source, envelope);
    source.addEventListener('ended', () => {
      source.disconnect(); filter.disconnect(); envelope.disconnect();
    }, { once: true });
    source.start(now);
    source.stop(now + duration + .015);
  }

  function release() {
    if (!friction) return;
    const now = context.currentTime;
    for (const layer of friction) {
      layer.gain.setTargetAtTime(.0001, now, .016);
      layer.source.stop(now + .08);
    }
    friction = null;
  }

  function stopFanfare(){
    if(!fanfare)return;
    try{fanfare.stop();}catch{}
    fanfare=null;
  }
  function playBufferCue(buffer){
    stopFanfare();
    const cue=context.createBufferSource();
    cue.buffer=buffer;
    cue.connect(master);
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    cue.addEventListener('ended',()=>{
      cue.disconnect();
      motion.removeEventListener('change',stopFanfare);
      window.removeEventListener('resize',stopFanfare);
      if(fanfare===cue)fanfare=null;
    },{once:true});
    motion.addEventListener('change',stopFanfare,{once:true});
    window.addEventListener('resize',stopFanfare,{once:true});
    fanfare=cue;cue.start();
  }
  toggle.addEventListener('click', () => {
    muted = !muted;
    toggle.setAttribute('aria-pressed', String(muted));
    try { localStorage.setItem(muteKey, String(muted)); } catch { /* Optional persistence. */ }
    if (muted) {release();stopOpening();stopFanfare();}
    else unlock();
    master?.gain.setTargetAtTime(muted ? 0 : .72, context.currentTime, .015);
  });
  window.addEventListener('pagehide', event => {
    release();stopOpening();stopFanfare();
    if (!event.persisted && context && context.state !== 'closed') context.close().catch(() => {});
  });

  function ping(delaySec, frequency, volume, duration, track = false) {
    const t0 = context.currentTime + delaySec;
    const osc = context.createOscillator();
    const harm = context.createOscillator();
    const env = context.createGain();
    osc.type = 'sine';
    harm.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, t0);
    harm.frequency.setValueAtTime(frequency * 2.003, t0);
    const harmGain = context.createGain();
    harmGain.gain.value = .28;
    env.gain.setValueAtTime(.0001, t0);
    env.gain.linearRampToValueAtTime(volume, t0 + .008);
    env.gain.exponentialRampToValueAtTime(.0001, t0 + duration);
    osc.connect(env);
    harm.connect(harmGain).connect(env);
    env.connect(master);
    if (track) trackOpening(osc, env);
    osc.addEventListener('ended', () => {
      osc.disconnect(); harm.disconnect(); harmGain.disconnect(); env.disconnect();
    }, { once: true });
    osc.start(t0); harm.start(t0);
    osc.stop(t0 + duration + .02); harm.stop(t0 + duration + .02);
  }

  function playOpeningBuf(buffer, gain = 1) {
    const src = context.createBufferSource();
    src.buffer = buffer;
    const env = context.createGain();
    env.gain.value = gain;
    src.connect(env).connect(master);
    trackOpening(src, env);
    src.addEventListener('ended', () => {
      src.disconnect(); env.disconnect();
    }, { once: true });
    src.start();
  }

  function ready() {
    if (muted || !context || context.state === 'closed') return false;
    if (context.state === 'suspended') context.resume().catch(() => {});
    return true;
  }
  return {
    unlock, release, stopOpening,
    // Pure high-pass silk-weave ribbon drag friction (> 5.2kHz, zero hairdryer mid-band rumble!)
    pull(progress) {
      if (!ready()) return;
      const p = Math.max(0, Math.min(1.2, progress));
      if (!friction) {
        const src = context.createBufferSource();
        src.buffer = noise;
        src.loop = true;
        const hp1 = context.createBiquadFilter();
        hp1.type = 'highpass'; hp1.frequency.value = 5000; hp1.Q.value = .7;
        const hp2 = context.createBiquadFilter();
        hp2.type = 'highpass'; hp2.frequency.value = 5400; hp2.Q.value = .7;
        const lp = context.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 11200; lp.Q.value = .7;
        const env = context.createGain();
        env.gain.setValueAtTime(.0001, context.currentTime);
        src.connect(hp1).connect(hp2).connect(lp).connect(env).connect(master);
        src.addEventListener('ended', () => {
          src.disconnect(); hp1.disconnect(); hp2.disconnect(); lp.disconnect(); env.disconnect();
        }, { once: true });
        src.start();
        friction = [{ source: src, pitch: hp2.frequency, gain: env.gain }];
      }
      const now = context.currentTime;
      friction[0].pitch.setTargetAtTime(5200 + p * 1800, now, .03);
      friction[0].gain.setTargetAtTime(.022 + p * .085, now, .03);
    },
    // Approved Scheme A auto silk-weave pull
    autoPull() {
      if (!ready()) return;
      playOpeningBuf(window.unboxingCues(context).silkPull, 1.0);
    },
    // Approved Scheme A silk knot release slip
    untie() {
      if (!ready()) return;
      playOpeningBuf(window.unboxingCues(context).silkUntie, 1.0);
    },
    // Keep bag unseal silent so the thick paper-bag BOOM hits cleanly at launch
    unseal() {},
    // Approved Scheme 1 thick luxury paper-bag opening BOOM
    pop() {
      if (!ready()) return;
      playOpeningBuf(window.unboxingCues(context).bagBoom, 1.0);
    },
    // Single unified warm velvet card-fan swoosh (one smooth sweep, zero 4-beat stutter)
    cardLaunch() {
      if (!ready()) return;
      playOpeningBuf(window.unboxingCues(context).cardLaunch, 1.0);
    },
    // Approved Option B single unified light matte paper + warm D5/A5 velvet ready settle
    cardSettle() {
      if (!ready()) return;
      playOpeningBuf(window.unboxingCues(context).cardSettle, 1.0);
    },
    flick(hero) {
      if (!ready()) return;
      voice(true, 'bandpass', hero ? 3900 : 2700, .11, .075, 880);
      if (hero) voice(false, 'sine', 980, .04, .16, 720);
    },
    preparePrize(prizeId, depart) {
      if (!ready()) return;
      if (prizeId === 'T1_PRODUCT') window.grandPrizeCue(context, depart);
      else if (prizeId === 'T2_GOLD' || prizeId === 'T3_SILVER') window.tierPrizeCue(context, prizeId, depart);
    },
    prepareGrandPrize(depart) {
      if(ready())window.grandPrizeCue(context,depart);
    },
    charge(prizeId, durationSec) {
      if (!ready()) return;
      if(prizeId==='T1_PRODUCT'){
        const dur=Math.max(.26,Math.min(.92,durationSec||.70));
        // Breathless Grand Prize build-up: sweeping velvet sub + silky air riser + 4 accelerating crystal pings
        // cutting cleanly ~45ms before eruption so the jackpot boom hits with maximum impact!
        const riseDur=Math.max(.20,dur-.048);
        riser(true,'bandpass',360,6800,.135,riseDur);
        riser(false,'sine',76,220,.145,riseDur);
        riser(false,'triangle',293.66,587.33,.076,riseDur);
        riser(false,'triangle',440,880,.054,riseDur);
        [[.08,587.33,.068,.16],[.29,739.99,.082,.15],[.48,880,.098,.14],[.65,1108.73,.118,.13]].forEach(([f,hzN,v,d])=>{
          ping(dur*f,hzN,v,d);
        });
        return;
      }
      if(prizeId==='T2_GOLD'){
        const dur=Math.max(.22,Math.min(.55,durationSec||.40));
        riser(true,'bandpass',460,3600,.072,dur);
        riser(false,'sine',293.66,440,.062,dur);
        riser(false,'triangle',392,587.33,.038,dur);
        ping(dur*.26,587.33,.046,.13);
        ping(dur*.60,783.99,.060,.12);
        return;
      }
      if(prizeId==='T3_SILVER'){
        const dur=Math.max(.20,Math.min(.50,durationSec||.33));
        riser(true,'bandpass',620,4200,.058,dur);
        riser(false,'sine',440,659.25,.048,dur);
        ping(dur*.52,987.77,.044,.12);
        return;
      }
      const dur=Math.max(.18,Math.min(.45,durationSec||.26));
      riser(true, 'bandpass', 580, 2600, .042, dur);
      riser(false, 'sine', 528, 792, .036, dur);
    },
    flare(prizeId,depart) {
      if (!ready()) return;
      if (prizeId === 'T1_PRODUCT') {
        playBufferCue(window.grandPrizeCue(context, depart));
      } else if (prizeId === 'T2_GOLD' || prizeId === 'T3_SILVER') {
        playBufferCue(window.tierPrizeCue(context, prizeId, depart));
      } else if (prizeId === 'T4_FREESHIP' || prizeId === 'T5_POINTS') {
        voice(true, 'bandpass', 1040, .062, .22, 3100);
        ping(0, prizeId === 'T4_FREESHIP' ? 587.33 : 523.25, .072, .26);
        ping(.055, prizeId === 'T4_FREESHIP' ? 880 : 783.99, .068, .32);
      } else {
        playBufferCue(window.tierPrizeCue(context, 'T2_GOLD', depart));
      }
    },
    stamp(rank) {
      if (!ready()) return;
      if(rank===1){
        // Celebratory Grand Prize diamond-chord unseal flourish
        voice(false,'sine',110,.26,.34,52);
        voice(true,'bandpass',3800,.13,.16,1200);
        [[0,587.33,.10,.42],[.028,739.99,.10,.42],[.056,880,.11,.46],[.084,1174.66,.15,.58],[.116,1760,.10,.52]].forEach(([d,f,v,len])=>{
          ping(d,f,v,len);
        });
        return;
      }
      if(rank===2){
        // Warm champagne-gold rolled stamp chime
        voice(true,'bandpass',2850,.09,.10,850);
        [[0,783.99,.082,.34],[.032,987.77,.086,.36],[.064,1174.66,.105,.44]].forEach(([d,f,v,len])=>ping(d,f,v,len));
        return;
      }
      if(rank===3){
        // Crisp amethyst-silver double crystal chime
        voice(true,'bandpass',3200,.075,.09,980);
        [[0,987.77,.074,.30],[.034,1318.51,.092,.38]].forEach(([d,f,v,len])=>ping(d,f,v,len));
        return;
      }
      voice(true,'bandpass',1780,.07,.08,650);
      const pitch=[0,698,880,1175,587,784][rank]||784;
      ping(0,pitch,.072,.20);
    },
    impact() {
      if (!ready()) return;
      voice(false, 'sine', 110, .25, .26, 45);
      voice(true, 'bandpass', 2900, .13, .21, 570);
    },
  };
};
