/**
 * Custom audio notification & Spotlight funny-voice engine for MMSH BOARD.
 * Uses Web Audio API (AudioContext + decodeAudioData + GainNode) for Spotlight
 * MP3s so once unlocked on a single click, any voice-01..10.mp3 plays reliably
 * at exact 0-100% volume with zero autoplay blocks or load() race errors.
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
const decodedBufferCache = new Map<string, AudioBuffer>();
let audioCtx: AudioContext | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeFallbackEl: HTMLAudioElement | null = null;
let unlocked = false;
let playChain: Promise<void> = Promise.resolve();
let lastClientRandomFile = '';

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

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
 * Unlocks Web AudioContext & HTMLAudioElements on first user gesture.
 */
export async function unlockAudio(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  let anyOk = false;

  // 1. Resume Web AudioContext (guarantees all future Spotlight MP3s play without autoplay block)
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        anyOk = true;
      }
    } catch {
      // ignore
    }
  }

  // 2. Unlock reminder/ringtone HTMLAudio elements
  for (const key of Object.keys(SOUNDS) as SoundKey[]) {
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
      // ignore
    }
  }

  if (anyOk) unlocked = true;
  return anyOk;
}

export function isAudioUnlocked(): boolean {
  return unlocked || audioCtx?.state === 'running';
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
  if (activeBufferSource) {
    try {
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // ignore if already stopped
    }
    activeBufferSource = null;
  }
  if (activeFallbackEl) {
    try {
      activeFallbackEl.pause();
      activeFallbackEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeFallbackEl = null;
  }
}

async function fetchAndDecodeBuffer(file: string, ctx: AudioContext): Promise<AudioBuffer | null> {
  const cached = decodedBufferCache.get(file);
  if (cached) return cached;

  try {
    const res = await fetch(`/sounds/spotlight/${file}`);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    // Guard against SPA fallback returning index.html for missing voice-09/10
    if (contentType.includes('text/html')) return null;

    const arrayBuf = await res.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
    decodedBufferCache.set(file, audioBuf);
    return audioBuf;
  } catch {
    return null;
  }
}

async function tryPlaySpotlightViaWebAudio(file: string, volume: number): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return false;

    const buffer = await fetchAndDecodeBuffer(file, ctx);
    if (!buffer) return false;

    stopSpotlightVoice();

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), ctx.currentTime);

    source.connect(gainNode);
    gainNode.connect(ctx.destination);

    source.onended = () => {
      if (activeBufferSource === source) activeBufferSource = null;
    };

    activeBufferSource = source;
    source.start(0);
    unlocked = true;
    return true;
  } catch {
    return false;
  }
}

async function tryPlaySpotlightViaHtmlAudio(file: string, volume: number): Promise<boolean> {
  try {
    stopSpotlightVoice();
    const el = new Audio(`/sounds/spotlight/${file}`);
    el.volume = Math.max(0, Math.min(1, volume));
    activeFallbackEl = el;
    el.onended = () => {
      if (activeFallbackEl === el) activeFallbackEl = null;
    };
    await el.play();
    unlocked = true;
    return true;
  } catch {
    activeFallbackEl = null;
    return false;
  }
}

async function playSpotlightFile(file: string, volume: number): Promise<boolean> {
  const webOk = await tryPlaySpotlightViaWebAudio(file, volume);
  if (webOk) return true;
  return tryPlaySpotlightViaHtmlAudio(file, volume);
}

/**
 * Plays a specific spotlight MP3 file at the configured 0-100 volume.
 * Falls back cleanly to an available voice (01..08) if a file is missing.
 */
export async function playSpotlightVoice(
  voiceFile?: string,
  volumePercent = 85
): Promise<boolean> {
  stopSpotlightVoice();
  const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
  if (vol <= 0) return false;

  const target = voiceFile || 'voice-01.mp3';
  const ok = await playSpotlightFile(target, vol);
  if (ok) {
    lastClientRandomFile = target;
    return true;
  }

  // Fallback to an available voice (01..08)
  const fallbacks = SPOTLIGHT_VOICES.slice(0, 8)
    .map((v) => v.file)
    .filter((f) => f !== target && f !== lastClientRandomFile);

  const fallback = fallbacks[Math.floor(Math.random() * fallbacks.length)] || 'voice-01.mp3';
  const fallbackOk = await playSpotlightFile(fallback, vol);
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
  const candidates = SPOTLIGHT_VOICES.slice(0, 8)
    .map((v) => v.file)
    .filter((f) => f !== lastClientRandomFile);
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

export async function playNewCargoSound(): Promise<boolean> {
  return enqueueSequence(['ringtone', 'cargoCreated']);
}

export async function playCargoClosedSound(): Promise<boolean> {
  return enqueueSequence(['ringtone', 'cargoClosed']);
}

export async function playSpotlightSound(): Promise<boolean> {
  return playSpotlightVoice(undefined, 85);
}
