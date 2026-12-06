// Deep-space plasma pressure & pure harmonic turbine WebAudio engine (zero sawtooth buzz, zero AudioContext in ?shot= mode).
export function createSciFiAudioEngine(isShotMode = false) {
  let ctx = null;
  let noiseFilter = null, noiseGain = null;
  let subOsc = null, subGain = null, harmOsc = null, harmGain = null;
  let noiseBuffer = null;

  function ensureContext() {
    if (isShotMode) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      // Seamless brown-noise buffer for deep-space magnetic nozzle plasma whoosh
      const len = ctx.sampleRate * 2;
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < len; i++) {
        const white = (((i * 16807) % 2147483647) / 1073741823.5) - 1.0;
        lastOut = (lastOut + 0.025 * white) / 1.025;
        data[i] = lastOut * 2.6;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.value = 85;
      noiseFilter.Q.value = 0.85;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.0;
      noiseSrc.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
      noiseSrc.start();

      // Pure deep sub-bass plasma resonance + soft harmonic turbine overtone (zero sawtooth buzz!)
      subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.value = 46;
      subGain = ctx.createGain();
      subGain.gain.value = 0.0;
      subOsc.connect(subGain).connect(ctx.destination);
      subOsc.start();

      harmOsc = ctx.createOscillator();
      harmOsc.type = 'sine';
      harmOsc.frequency.value = 138;
      harmGain = ctx.createGain();
      harmGain.gain.value = 0.0;
      harmOsc.connect(harmGain).connect(ctx.destination);
      harmOsc.start();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function playTone(freqStart, freqEnd, dur, type = 'sine', peak = 0.06, delay = 0) {
    const ac = ensureContext();
    if (!ac) return;
    const t0 = ac.currentTime + delay, osc = ac.createOscillator(), g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(22, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playNoiseBurst(dur = 0.28, filterFreq = 320, peak = 0.08) {
    const ac = ensureContext();
    if (!ac || !noiseBuffer) return;
    const t0 = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    const flt = ac.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(filterFreq, t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(45, filterFreq * 0.28), t0 + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(peak, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(flt).connect(g).connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  return {
    unlockOnGesture() { ensureContext(); },
    playScanPulse() { playTone(210, 840, 0.58, 'sine', 0.075, 0); playTone(315, 1260, 0.52, 'triangle', 0.04, 0.04); },
    playDiscoveryChime() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, f * 1.004, 0.34, 'triangle', 0.05, i * 0.065)); },
    playStargateJump() { playNoiseBurst(0.85, 240, 0.09); playTone(68, 320, 1.1, 'sine', 0.07, 0); playTone(260, 1080, 1.05, 'triangle', 0.055, 0.08); },
    playDroneToggle() { playTone(440, 720, 0.15, 'triangle', 0.045, 0); },
    playOverdriveIgnite() { playNoiseBurst(0.42, 420, 0.085); playTone(95, 580, 0.42, 'sine', 0.07, 0); playTone(420, 1420, 0.36, 'triangle', 0.045, 0.03); },
    playCapsuleCollect() { playTone(680, 1040, 0.14, 'sine', 0.04, 0); },
    playPulseCannon() { playTone(880, 220, 0.11, 'triangle', 0.042, 0); playTone(1320, 340, 0.08, 'sine', 0.025, 0.01); },
    playMissileLaunch() { playNoiseBurst(0.24, 620, 0.055); playTone(520, 1180, 0.18, 'sine', 0.035, 0); },
    playMiningTick() { playTone(740, 1120, 0.09, 'sine', 0.028, 0); },
    playShieldHit() { playTone(620, 290, 0.16, 'triangle', 0.048, 0); playTone(1240, 880, 0.10, 'sine', 0.025, 0.01); },
    playArmorHit() { playNoiseBurst(0.16, 160, 0.065); playTone(120, 48, 0.15, 'sine', 0.055, 0); },
    playExplosion() { playNoiseBurst(0.58, 190, 0.12); playTone(92, 30, 0.52, 'sine', 0.085, 0); },
    playDockingChime() { [440, 554.37, 659.25].forEach((f, i) => playTone(f, f, 0.32, 'sine', 0.045, i * 0.09)); },
    updateEngineHum(throttle, speed, slingshotMult) {
      if (!ctx || !noiseGain || !subGain || !harmGain) return;
      const now = ctx.currentTime;
      const active = throttle > 0.05 || speed > 4.0;
      const load = active ? Math.min(1.5, throttle * 0.72 + (speed / 165) * 0.48) : 0.0;
      noiseFilter.frequency.setTargetAtTime(72 + load * 185 * slingshotMult, now, 0.10);
      noiseGain.gain.setTargetAtTime(load * 0.036, now, 0.10);
      subOsc.frequency.setTargetAtTime(42 + load * 26 * slingshotMult, now, 0.10);
      subGain.gain.setTargetAtTime(0.004 + load * 0.026, now, 0.10);
      harmOsc.frequency.setTargetAtTime(126 + load * 96 * slingshotMult, now, 0.10);
      harmGain.gain.setTargetAtTime(load * 0.011, now, 0.10);
    },
  };
}
