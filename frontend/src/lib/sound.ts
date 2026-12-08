/**
 * Custom audio notification engine for MMSH BOARD.
 * Plays /sounds/notification.mp3 with browser autoplay unlock support.
 */

const SOUND_URL = '/sounds/notification.mp3';

let audioEl: HTMLAudioElement | null = null;
let unlocked = false;

function getAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!audioEl) {
    audioEl = new Audio(SOUND_URL);
    audioEl.preload = 'auto';
    audioEl.volume = 1.0;
  }
  return audioEl;
}

export async function unlockAudio(): Promise<boolean> {
  const el = getAudioElement();
  if (!el) return false;
  try {
    // Briefly play muted and pause to satisfy browser autoplay gesture policy
    const prevMuted = el.muted;
    el.muted = true;
    el.currentTime = 0;
    await el.play();
    el.pause();
    el.currentTime = 0;
    el.muted = prevMuted;
    unlocked = true;
    return true;
  } catch {
    return false;
  }
}

export function isAudioUnlocked(): boolean {
  return unlocked;
}

async function playNotificationFile(): Promise<boolean> {
  const el = getAudioElement();
  if (!el) return false;
  try {
    el.muted = false;
    el.volume = 1.0;
    el.currentTime = 0;
    await el.play();
    unlocked = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays the custom MMSH notification sound for reminders.
 */
export async function playReminderSound(): Promise<boolean> {
  return playNotificationFile();
}

/**
 * Plays the custom MMSH notification sound when a new cargo arrives on the board.
 */
export async function playNewCargoSound(): Promise<boolean> {
  return playNotificationFile();
}
