/**
 * Custom audio notification & Spotlight funny-voice engine for MMSH BOARD.
 * - New cargo:   ringtone.m4a -> cargo-created.wav
 * - Cargo closed: ringtone.m4a -> cargo-closed.wav
 * - Reminder:    ringtone.m4a -> reminder-voice.mp3
 * - Spotlight:   random voice-01.mp3 .. voice-10.mp3 (never overlaps, auto-fallback if missing)
 */

const SOUNDS = {
  notification: '/sounds/notification.mp3',
  ringtone: '/sounds/ringtone.m4a',
  cargoCreated: '/sounds/cargo-created.wav',
  cargoClosed: '/sounds/cargo-closed.wav',
  reminderVoice: '/sounds/reminder-voice.mp3',
} as const;

export const SPOTLIGHT_VOICES = [
  { file: 'voice-01.mp3', label: 'Ovoz #1 — Haydovchilik guvohnomasi' },
  { file: 'voice-02.mp3', label: 'Ovoz #2 — Yuklar gapirishni boshladi' },
  { file: 'voice-03.mp3', label: 'Ovoz #3 — Bo‘ydoqlik joniga tegdi' },
  { file: 'voice-04.mp3', label: 'Ovoz #4 — Pensiyaga chiqmagan' },
  { file: 'voice-05.mp3', label: 'Ovoz #5 — Instagramga emas' },
  { file: 'voice-06.mp3', label: 'Ovoz #6 — Raqamingizni yodlab oldi' },
  { file: 'voice-07.mp3', label: 'Ovoz #7 — Choyni qo‘yinglar' },
  { file: 'voice-08.mp3', label: 'Ovoz #8 — Chang bosib ketdi' },
  { file: 'voice-09.mp3', label: 'Ovoz #9 — Qo‘shimcha e‘lon 9' },
  { file: 'voice-10.mp3', label: 'Ovoz #10 — Qo‘shimcha e‘lon 10' },
] as const;

type SoundKey = keyof typeof SOUNDS;

const audioPool: Partial<Record<SoundKey, HTMLAudioElement>> = {};
const spotlightPool = new Map<string, HTMLAudioElement>();
let activeSpotlightAudio: HTMLAudioElement | null = null;
let unlocked = false;
let playChain: Promise<void> = Promise.resolve();
let lastClientRandomFile = '';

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

function getSpotlightAudio(file: string): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  let el = spotlightPool.get(file);
  if (!el) {
    el = new Audio(`/sounds/spotlight/${file}`);
    el.preload = 'auto';
    spotlightPool.set(file, el);
  }
  return el;
}

/**
 * Preloads spotlight voices & unlocks HTML5 Audio elements on first user gesture.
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
      // ignore until user interacts
    }
  }

  // Preload spotlight audio objects without failing if voice-09/10 not yet uploaded
  for (const v of SPOTLIGHT_VOICES) {
    getSpotlightAudio(v.file);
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
 * Stops any currently playing spotlight voice cleanly before starting a new one.
 */
export function stopSpotlightVoice(): void {
  if (activeSpotlightAudio) {
    try {
      activeSpotlightAudio.pause();
      activeSpotlightAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeSpotlightAudio = null;
  }
}

function tryPlaySpotlightFile(file: string, volume: number): Promise<boolean> {
  return new Promise((resolve) => {
    const el = getSpotlightAudio(file);
    if (!el) {
      resolve(false);
      return;
    }

    const cleanup = () => {
      el.removeEventListener('error', onError);
    };

    const onError = () => {
      cleanup();
      if (activeSpotlightAudio === el) activeSpotlightAudio = null;
      resolve(false);
    };

    el.addEventListener('error', onError, { once: true });
    el.muted = false;
    el.volume = Math.max(0, Math.min(1, volume));
    el.currentTime = 0;
    activeSpotlightAudio = el;

    el.play()
      .then(() => {
        unlocked = true;
        cleanup();
        resolve(true);
      })
      .catch(() => {
        cleanup();
        if (activeSpotlightAudio === el) activeSpotlightAudio = null;
        resolve(false);
      });
  });
}

/**
 * Plays a specific spotlight MP3 file at the configured 0-100 volume.
 * If the requested file does not exist (e.g. voice-09/10 not yet uploaded),
 * automatically falls back to an available voice without throwing an error.
 */
export async function playSpotlightVoice(
  voiceFile?: string,
  volumePercent = 85
): Promise<boolean> {
  stopSpotlightVoice();
  const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
  if (vol <= 0) return false;

  const target = voiceFile || 'voice-01.mp3';
  const ok = await tryPlaySpotlightFile(target, vol);
  if (ok) {
    lastClientRandomFile = target;
    return true;
  }

  // Fallback to an available voice (01..08) if requested file was missing
  const fallbacks = SPOTLIGHT_VOICES.slice(0, 8)
    .map((v) => v.file)
    .filter((f) => f !== target && f !== lastClientRandomFile);

  const fallback = fallbacks[Math.floor(Math.random() * fallbacks.length)] || 'voice-01.mp3';
  const fallbackOk = await tryPlaySpotlightFile(fallback, vol);
  if (fallbackOk) {
    lastClientRandomFile = fallback;
  }
  return fallbackOk;
}

/**
 * Picks a random spotlight voice (never repeating the last one) and plays it.
 */
export async function playRandomSpotlightVoice(volumePercent = 85): Promise<{
  played: boolean;
  file: string;
}> {
  const candidates = SPOTLIGHT_VOICES.map((v) => v.file).filter(
    (f) => f !== lastClientRandomFile
  );
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] || 'voice-01.mp3';
  const played = await playSpotlightVoice(chosen, volumePercent);
  return { played, file: lastClientRandomFile || chosen };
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

/**
 * Legacy helper kept for compatibility.
 */
export async function playSpotlightSound(): Promise<boolean> {
  return playSpotlightVoice(undefined, 85);
}
