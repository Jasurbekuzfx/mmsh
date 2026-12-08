/**
 * Web Audio API sound engine for MMSH BOARD.
 * Maintains a shared AudioContext unlocked on first user interaction,
 * working completely offline on local networks.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new AudioCtx();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export async function unlockAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === 'running';
}

export function isAudioUnlocked(): boolean {
  return sharedCtx?.state === 'running';
}

/**
 * Crisp, unmistakable office-audible logistics reminder chime (2x bell sequence).
 */
export async function playReminderSound(): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') return false;

    const now = ctx.currentTime;

    // Two clear chime cycles so dispatchers hear it across the room
    const notes = [
      { freq: 659.25, start: 0.0, dur: 0.22 },   // E5
      { freq: 880.0, start: 0.16, dur: 0.28 },   // A5
      { freq: 1318.5, start: 0.34, dur: 0.45 },  // E6
      { freq: 659.25, start: 0.9, dur: 0.22 },   // E5 (repeat)
      { freq: 880.0, start: 1.06, dur: 0.28 },   // A5
      { freq: 1318.5, start: 1.24, dur: 0.55 },  // E6
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      harmonic.type = 'sine';
      harmonic.frequency.setValueAtTime(note.freq * 2, now + note.start);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.18, now + note.start);

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.55, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      osc.connect(gain);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.start);
      harmonic.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.05);
      harmonic.stop(now + note.start + note.dur + 0.05);
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Short pleasant chime when a new cargo arrives on the board.
 */
export async function playNewCargoSound(): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') return false;

    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0.0, dur: 0.16 },  // C5
      { freq: 783.99, start: 0.12, dur: 0.3 },  // G5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.45, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.04);
    }

    return true;
  } catch {
    return false;
  }
}
