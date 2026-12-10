/** Tasteful, synthesised cues for the TV (no audio files). Only played when the admin triggers a cue. */
let ctx: AudioContext | null = null;
export function armAudio() {
  ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
  if (ctx.state === 'suspended') void ctx.resume();
}
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.18) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.05);
}
export function playCue(kind: 'chime' | 'alert' | 'reveal') {
  if (!ctx) return;
  if (kind === 'chime') {
    tone(880, 0, 0.9, 'sine', 0.12);
    tone(1318.5, 0.12, 1.1, 'sine', 0.08);
  } else if (kind === 'alert') {
    tone(110, 0, 1.4, 'triangle', 0.25);
    tone(440, 0.05, 0.25, 'square', 0.04);
    tone(440, 0.35, 0.25, 'square', 0.04);
  } else {
    tone(55, 0, 2.6, 'sawtooth', 0.12);
    tone(110, 0, 2.6, 'sine', 0.2);
    tone(659.3, 0.6, 2.0, 'sine', 0.08);
    tone(987.8, 0.9, 2.0, 'sine', 0.05);
  }
}

/** Text-to-speech for the witness statement when no recording is configured. */
export function speak(text: string, rate = 0.95, onEnd?: () => void) {
  if (!('speechSynthesis' in window)) {
    onEnd?.();
    return () => undefined;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate;
  u.pitch = 0.95;
  const voices = speechSynthesis.getVoices();
  const v = voices.find((x) => /en-GB/i.test(x.lang)) ?? voices.find((x) => /^en/i.test(x.lang));
  if (v) u.voice = v;
  u.onend = () => onEnd?.();
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return () => speechSynthesis.cancel();
}
