// Saltmere Vale: every sound is made on the spot with WebAudio. No audio files,
// no network. Birds by day, a soft chime for discoveries and quest beats, quiet
// footsteps, and a low engine hum that follows the cart. U mutes.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      startWind();
    } catch {
      ctx = null; // no audio device: the vale is quiet, the game still plays
    }
  }

  // A looping breath of filtered noise, very low, so fields feel open.
  function startWind() {
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(master);
    src.start();
    lfo.start();
  }

  function tone(freq, dur, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    chime() { tone(880, 0.5, 'sine', 0.14); tone(1318, 0.7, 'sine', 0.1, null, 0.09); },
    pop() { tone(420, 0.12, 'triangle', 0.12, 640); },
    thud() { tone(110, 0.25, 'sine', 0.3, 55); },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 'triangle', 0.15, null, i * 0.11));
    },
    chirp() {
      const base = 2100 + Math.random() * 900;
      tone(base, 0.14, 'sine', 0.035, base * 1.35);
      tone(base * 1.12, 0.12, 'sine', 0.028, base * 0.9, 0.16);
    },
    step(wet) {
      if (!ctx || muted) return;
      tone(wet ? 300 : 130 + Math.random() * 40, 0.07, 'triangle', wet ? 0.05 : 0.035, 70);
    },
    // The cart's little engine: one sawtooth kept quiet under a lowpass, pitch
    // and volume following speed. Called every frame while driving.
    engine(speed01, on) {
      if (!ctx) return;
      if (on && !engineOsc) {
        engineOsc = ctx.createOscillator();
        engineOsc.type = 'sawtooth';
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        engineGain = ctx.createGain();
        engineGain.gain.value = 0;
        engineOsc.connect(filter).connect(engineGain).connect(master);
        engineOsc.start();
      }
      if (engineOsc) {
        const target = on && !muted ? 0.028 + speed01 * 0.05 : 0;
        engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        engineOsc.frequency.setTargetAtTime(52 + speed01 * 96, ctx.currentTime, 0.08);
      }
    },
  };
}
