// Synthesised sound, no audio files: an engine hum that follows the player's speed,
// a beep for each countdown light, a chime for a lap and a little fanfare at the finish.
// Nothing starts until a user gesture creates the audio context (browsers require it);
// screenshot runs never gesture, so they stay silent.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  /** Engine pitch and volume from the speed fraction 0..1; silent on the grid. */
  function setSpeed(frac, racing) {
    if (!ctx || !engineGain || !engineOsc) return;
    const target = muted || !racing ? 0 : 0.05 + frac * 0.05;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    engineOsc.frequency.setTargetAtTime(55 + frac * 165, ctx.currentTime, 0.08);
  }

  function tone(freq, seconds, when, type, volume) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(volume || 0.16, ctx.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + seconds + 0.05);
  }

  return {
    ensure,
    setSpeed,
    setMuted(value) {
      muted = value;
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    isMuted() {
      return muted;
    },
    beep() {
      tone(880, 0.16, 0, 'square', 0.12);
    },
    go() {
      tone(1320, 0.4, 0, 'square', 0.14);
    },
    lap() {
      tone(660, 0.12, 0, 'sine', 0.16);
      tone(990, 0.2, 0.1, 'sine', 0.16);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, 0.35, i * 0.13, 'triangle', 0.18));
    },
  };
}
