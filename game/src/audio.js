// Tidehollow — synthesized sound. WebAudio only, no audio files.
// Every call is guarded: in headless captures there may be no audio device.
let ctx = null;
let muted = false;

function ac() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ac();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), c.currentTime + dur);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  } catch { /* silent */ }
}

function noiseBurst(dur, vol = 0.1, lowpass = 1200) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  try {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  } catch { /* silent */ }
}

export const sfx = (name) => {
  switch (name) {
    case 'pickup': tone(660, 0.12, 'sine', 0.1, 880); break;
    case 'chop': noiseBurst(0.08, 0.16, 900); tone(140, 0.08, 'triangle', 0.12, 90); break;
    case 'splash': noiseBurst(0.25, 0.1, 1800); break;
    case 'craft': tone(440, 0.1, 'triangle', 0.1); setTimeout(() => tone(587, 0.14, 'triangle', 0.1), 90); break;
    case 'eat': tone(300, 0.09, 'sine', 0.09, 420); break;
    case 'heal': tone(523, 0.18, 'sine', 0.09, 784); break;
    case 'swing': noiseBurst(0.12, 0.08, 2400); break;
    case 'hit': tone(180, 0.1, 'square', 0.08, 90); break;
    case 'bite': tone(220, 0.16, 'sawtooth', 0.12, 70); noiseBurst(0.1, 0.1, 700); break;
    case 'deny': tone(160, 0.14, 'square', 0.07, 120); break;
    case 'roll': noiseBurst(0.16, 0.06, 1200); break;
    case 'howl': tone(520, 0.9, 'sine', 0.05, 760); setTimeout(() => tone(660, 0.7, 'sine', 0.04, 480), 500); break;
    case 'gameover': tone(330, 0.5, 'triangle', 0.1, 110); setTimeout(() => tone(220, 0.8, 'triangle', 0.1, 82), 400); break;
    case 'dawn': tone(392, 0.4, 'sine', 0.07, 523); break;
    default: break;
  }
};

export function setMuted(m) { muted = m; }
