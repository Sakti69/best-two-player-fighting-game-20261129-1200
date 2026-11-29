// All sound is synthesized with WebAudio: no audio files, no network. The
// context is created on the first user gesture; muted state lives here.

export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context !== null) return context;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    context = new AC();
    const length = Math.floor(context.sampleRate * 0.3);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function noise(dur, gain, filterFreq) {
    const ctx = ensure();
    if (ctx === null || muted || noiseBuffer === null) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start();
    src.stop(ctx.currentTime + dur);
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') void ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    hit() {
      noise(0.12, 0.5, 900);
      tone(140, 0.12, 'sine', 0.5, 60);
    },
    block() {
      noise(0.06, 0.25, 2400);
      tone(320, 0.06, 'square', 0.12, 240);
    },
    whoosh() {
      noise(0.16, 0.22, 1600);
    },
    special() {
      tone(520, 0.25, 'sawtooth', 0.16, 980);
      noise(0.2, 0.18, 3200);
    },
    jump() {
      tone(260, 0.12, 'sine', 0.18, 520);
    },
    bell() {
      tone(880, 0.5, 'sine', 0.3);
      tone(1320, 0.4, 'sine', 0.18);
    },
    ko() {
      tone(220, 0.7, 'sawtooth', 0.25, 55);
      noise(0.4, 0.3, 500);
    },
  };
}
