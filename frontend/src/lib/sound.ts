/**
 * Custom sequential audio notification engine for MMSH BOARD.
 * - New cargo:   ringtone.m4a -> immediately followed by cargo-created.wav
 * - Cargo closed: ringtone.m4a -> immediately followed by cargo-closed.wav
 * - Reminder:    notification.mp3
 */

const SOUNDS = {
  notification: '/sounds/notification.mp3',
  ringtone: '/sounds/ringtone.m4a',
  cargoCreated: '/sounds/cargo-created.wav',
  cargoClosed: '/sounds/cargo-closed.wav',
  reminderVoice: '/sounds/reminder-voice.mp3',
} as const;

type SoundKey = keyof typeof SOUNDS;

const audioPool: Partial<Record<SoundKey, HTMLAudioElement>> = {};
let unlocked = false;
let playChain: Promise<void> = Promise.resolve();

function getAudio(key: SoundKey): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!audioPool[key]) {
    const el = new Audio(SOUNDS[key]);
    el.preload = 'auto';
    el.volume = 1.0;
    audioPool[key] = el;
  }
  return audioPool[key]!;
}

/**
 * Unlocks all audio elements on first user gesture so chained playback
 * (ringtone -> voice) is never blocked by browser autoplay policies.
 */
export async function unlockAudio(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const keys = Object.keys(SOUNDS) as SoundKey[];
  let anyOk = false;

  for (const key of keys) {
    const el = getAudio(key);
    if (!el) continue;
    try {
      const prevMuted = el.muted;
      el.muted = true;
      el.currentTime = 0;
      await el.play();
      el.pause();
      el.currentTime = 0;
      el.muted = prevMuted;
      anyOk = true;
    } catch {
      // ignore if autoplay gesture not yet present
    }
  }

  if (anyOk) unlocked = true;
  return anyOk;
}

export function isAudioUnlocked(): boolean {
  return unlocked;
}

function playSingle(key: SoundKey): Promise<void> {
  return new Promise((resolve) => {
    const el = getAudio(key);
    if (!el) {
      resolve();
      return;
    }

    const done = () => {
      el.removeEventListener('ended', done);
      el.removeEventListener('error', done);
      resolve();
    };

    el.addEventListener('ended', done, { once: true });
    el.addEventListener('error', done, { once: true });

    el.muted = false;
    el.volume = 1.0;
    el.currentTime = 0;

    el.play()
      .then(() => {
        unlocked = true;
      })
      .catch(() => {
        done();
      });
  });
}

function enqueueSequence(keys: SoundKey[]): Promise<boolean> {
  playChain = playChain.then(async () => {
    for (const key of keys) {
      await playSingle(key);
    }
  });
  return playChain.then(() => true).catch(() => false);
}

/**
 * Reminder alert sound: ringtone immediately followed by "Bir qarab qo'y yuklarga..." voice.
 */
export async function playReminderSound(): Promise<boolean> {
  return enqueueSequence(['ringtone', 'reminderVoice']);
}

/**
 * New cargo sound: ringtone immediately followed by "yangi yuk aniqlandi" voice.
 */
export async function playNewCargoSound(): Promise<boolean> {
  return enqueueSequence(['ringtone', 'cargoCreated']);
}

/**
 * Cargo closed sound: ringtone immediately followed by "yuk yopildi" voice.
 */
export async function playCargoClosedSound(): Promise<boolean> {
  return enqueueSequence(['ringtone', 'cargoClosed']);
}
