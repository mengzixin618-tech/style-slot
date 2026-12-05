window.createPackAudio = function createPackAudio(toggle) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const muteKey = 'style-slot.pack-muted';
  let muted = false, context, master, noise, friction;
  try { muted = localStorage.getItem(muteKey) === 'true'; } catch { /* Local files can block storage. */ }
  toggle.hidden = !Audio;
  toggle.setAttribute('aria-pressed', String(muted));

  function unlock() {
    if (!Audio || muted) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = .54;
        master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const channel = noise.getChannelData(0);
        for (let i = 0; i < channel.length; i++) channel[i] = 2 * Math.random() - 1;
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch { /* Playback may be unavailable in this browser. */ }
  }

  function voice(buffer, type, frequency, volume, duration, endFrequency = frequency) {
    const now = context.currentTime;
    const source = buffer ? context.createBufferSource() : context.createOscillator();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    let pitch;
    if (buffer) {
      source.buffer = noise;
      source.loop = !duration;
      filter.type = type;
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

  function release() {
    if (!friction) return;
    const now = context.currentTime;
    friction.gain.setTargetAtTime(.0001, now, .016);
    friction.source.stop(now + .08);
    friction = null;
  }

  toggle.addEventListener('click', () => {
    muted = !muted;
    toggle.setAttribute('aria-pressed', String(muted));
    try { localStorage.setItem(muteKey, String(muted)); } catch { /* Optional persistence. */ }
    if (muted) release();
    else unlock();
    master?.gain.setTargetAtTime(muted ? 0 : .54, context.currentTime, .015);
  });
  window.addEventListener('pagehide', event => {
    release();
    if (!event.persisted && context && context.state !== 'closed') context.close().catch(() => {});
  });

  function ready() { return !muted && context?.state === 'running'; }
  return {
    unlock, release,
    pull(progress) {
      if (!ready()) return;
      if (!friction) friction = voice(true, 'bandpass', 430, .019, 0);
      friction.pitch.setTargetAtTime(430 + progress ** 1.7 * 1740, context.currentTime, .035);
      friction.gain.setTargetAtTime(.017 + progress * .055, context.currentTime, .035);
    },
    pop() {
      if (!ready()) return;
      voice(false, 'sine', 138, .28, .15, 46);
      voice(true, 'lowpass', 1770, .18, .18, 510);
    },
    flick(hero) {
      if (!ready()) return;
      voice(true, 'bandpass', hero ? 3900 : 2700, .11, .075, 880);
      if (hero) voice(false, 'sine', 980, .04, .16, 720);
    },
    fit() {
      if (!ready()) return;
      voice(false, 'sine', 1046, .075, .24);
      voice(false, 'sine', 1568, .033, .14);
    },
    impact() {
      if (!ready()) return;
      voice(false, 'sine', 110, .25, .26, 45);
      voice(true, 'bandpass', 2900, .13, .21, 570);
    },
  };
};
