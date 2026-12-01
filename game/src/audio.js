// Ember Range — all sound is synthesised in the browser with WebAudio: no audio
// files, nothing to download. Short envelopes and filtered noise make the
// hatchet, the bow, the coyotes and the fire.

export function unlockAudio() {
  try {
    const ctx = audioContext();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  } catch {
    // Sound is garnish: a browser that refuses it still plays.
  }
}

let sharedCtx = null;
function audioContext() {
  if (sharedCtx) return sharedCtx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  sharedCtx = new Ctor();
  return sharedCtx;
}

function tone(freq, dur, type, gain, slideTo) {
  const ctx = audioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.02);
}

function noise(dur, gain, filterFreq) {
  const ctx = audioContext();
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start();
}

export const sfx = {
  chop() { noise(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.12, 70); },
  shoot() { tone(420, 0.16, 'sawtooth', 0.1, 120); noise(0.05, 0.12, 2400); },
  hit() { tone(90, 0.12, 'square', 0.16, 50); },
  pickup() { tone(660, 0.09, 'sine', 0.14, 990); },
  cook() { noise(0.25, 0.1, 3200); },
  build() { tone(220, 0.1, 'triangle', 0.14, 330); tone(330, 0.12, 'triangle', 0.1, 440); },
  howl() { tone(520, 0.9, 'sine', 0.08, 780); tone(780, 0.7, 'sine', 0.05, 520); },
  hurt() { tone(180, 0.2, 'sawtooth', 0.16, 90); },
  crackle() { noise(0.06, 0.05, 1800); },
};
