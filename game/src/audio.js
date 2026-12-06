// Pure WebAudio sci-fi synthesizer: engine hum, sonar pulse chord, discovery arpeggio, drone laser & stargate warp.
// Strictly lazy-initialized ONLY on real user input — zero AudioContext created in ?shot= screenshot mode.

export function createSciFiAudioEngine(isShotMode = false) {
  let ctx = null;
  let humOsc = null;
  let humGain = null;
  let humFilter = null;

  function ensureContext() {
    if (isShotMode) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      humOsc = ctx.createOscillator();
      humFilter = ctx.createBiquadFilter();
      humGain = ctx.createGain();
      humOsc.type = 'sawtooth';
      humOsc.frequency.value = 54;
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 160;
      humGain.gain.value = 0.0;
      humOsc.connect(humFilter).connect(humGain).connect(ctx.destination);
      humOsc.start();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freqStart, freqEnd, dur, type = 'sine', peak = 0.07, delay = 0) {
    const ac = ensureContext();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlockOnGesture() {
      ensureContext();
    },
    playScanPulse() {
      playTone(210, 840, 0.58, 'sine', 0.085, 0);
      playTone(315, 1260, 0.52, 'triangle', 0.045, 0.04);
    },
    playDiscoveryChime() {
      const notes = [523.25, 659.25, 739.99, 987.77];
      notes.forEach((f, idx) => playTone(f, f * 1.005, 0.34, 'triangle', 0.055, idx * 0.065));
    },
    playStargateJump() {
      playTone(72, 340, 1.15, 'sawtooth', 0.075, 0);
      playTone(280, 1120, 1.1, 'sine', 0.065, 0.08);
    },
    playDroneToggle() {
      playTone(420, 680, 0.16, 'triangle', 0.05, 0);
    },
    playCapsuleCollect() {
      playTone(660, 990, 0.14, 'sine', 0.04, 0);
    },
    updateEngineHum(throttle, speed, slingshotMult) {
      if (!ctx || !humGain || !humOsc || !humFilter) return;
      const now = ctx.currentTime;
      const load = Math.min(1.4, throttle * 0.75 + (speed / 150) * 0.45);
      humOsc.frequency.setTargetAtTime(48 + load * 42 * slingshotMult, now, 0.08);
      humFilter.frequency.setTargetAtTime(140 + load * 260, now, 0.08);
      humGain.gain.setTargetAtTime(0.012 + load * 0.032, now, 0.08);
    },
  };
}
