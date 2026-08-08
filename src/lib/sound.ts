/**
 * Sounds and vibration — specification 9.2.
 *
 * Everything is generated with oscillators through the Web Audio API. No audio
 * files: nothing to download, nothing to cache, guaranteed to work offline.
 *
 * The rest alarm has to be heard over gym music, so it is three short square
 * beeps at 880 Hz rather than one polite tone, with the vibration fired at the
 * same instant as the first beep so the pulses line up with the sound.
 */

const BEEP_HZ = 880;
const BEEP_SECONDS = 0.12;
const GAP_SECONDS = 0.09;
const CHECK_HZ = 660;
const CHECK_SECONDS = 0.06;

/** `navigator.vibrate` pattern from 9.2, in milliseconds. */
export const REST_VIBRATION = [120, 90, 120, 90, 120];

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (context) return context;

  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  context = new Ctor();
  return context;
}

/**
 * Specification 9.3, point 2: browsers only allow audio that a user gesture
 * started. Called when a workout begins, this opens the audio context and plays
 * a silent blip so the rest alarm is allowed to sound later, when no gesture is
 * involved.
 */
export function unlockAudio(): void {
  const ctx = getContext();
  if (!ctx) return;

  void ctx.resume();

  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);

  const oscillator = ctx.createOscillator();
  oscillator.connect(gain);
  oscillator.start();
  oscillator.stop(ctx.currentTime + 0.01);
}

interface Beep {
  at: number;
  frequency: number;
  seconds: number;
  type: OscillatorType;
  volume: number;
}

function schedule({ at, frequency, seconds, type, volume }: Beep): void {
  const ctx = getContext();
  if (!ctx) return;

  const start = ctx.currentTime + at;
  const oscillator = ctx.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = frequency;

  // A ramp instead of a hard start/stop: a square wave switched on abruptly
  // clicks, and the click is what you hear instead of the note.
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.008);
  gain.gain.setValueAtTime(volume, start + seconds - 0.02);
  gain.gain.linearRampToValueAtTime(0, start + seconds);

  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + seconds + 0.02);
}

function vibrate(pattern: number[]): void {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
}

/**
 * End of rest: three loud beeps plus the vibration, fired together (9.2).
 * Each switch is honoured on its own, so sound without vibration and vibration
 * without sound both work.
 */
export function playRestEndAlert(options: { sound: boolean; vibration: boolean }): void {
  if (options.vibration) vibrate(REST_VIBRATION);

  if (!options.sound) return;
  for (let index = 0; index < 3; index += 1) {
    schedule({
      at: index * (BEEP_SECONDS + GAP_SECONDS),
      frequency: BEEP_HZ,
      seconds: BEEP_SECONDS,
      type: 'square',
      volume: 0.5,
    });
  }
}

/**
 * Set completed: one short, soft tone (9.2). It fires dozens of times a session,
 * so it is deliberately quiet — a confirmation, not an alarm.
 */
export function playCheckTone(enabled: boolean): void {
  if (!enabled) return;
  schedule({
    at: 0,
    frequency: CHECK_HZ,
    seconds: CHECK_SECONDS,
    type: 'sine',
    volume: 0.12,
  });
}

/** True when the phone can vibrate at all — used to explain the switch in Ajustes. */
export function canVibrate(): boolean {
  return typeof navigator.vibrate === 'function';
}
