import { CargoStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emitEvent, getPrimaryBoardSocketId, SOCKET_EVENTS } from './socket';

export const SPOTLIGHT_DURATION_MS = 10_000;
export const SPOTLIGHT_COOLDOWN_MS = 60_000;
const QUEUE_ENTRY_TTL_MS = 3 * 60_000; // Expire queued requests older than 3 minutes
const TOTAL_SPOTLIGHT_VOICES = 8; // voice-01.mp3 .. voice-08.mp3 (bump to 10 when 09 & 10 are uploaded)

let lastVoiceIndex = -1;

function pickNextRandomVoice(): { voiceIndex: number; voiceFile: string } {
  const candidates: number[] = [];
  for (let i = 1; i <= TOTAL_SPOTLIGHT_VOICES; i++) {
    if (i !== lastVoiceIndex) candidates.push(i);
  }
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? 1;
  lastVoiceIndex = chosen;
  const num = String(chosen).padStart(2, '0');
  return { voiceIndex: chosen, voiceFile: `voice-${num}.mp3` };
}

const ownerSelect = {
  id: true,
  firstName: true,
  lastName: true,
  username: true,
  telegramId: true,
  phone: true,
  role: true,
};

export interface SpotlightPayload {
  cargo: {
    id: string;
    code: string;
    origin: string;
    destination: string;
    cargoType: string;
    description: string;
    truckType: string;
    weight: string;
    volume: string;
    price?: string | null;
    loadingDate: Date | string;
    phone: string;
    notes?: string | null;
    status: string;
    createdAt: Date | string;
    owner: {
      id: string;
      firstName: string;
      lastName: string | null;
      username: string | null;
      telegramId: string | null;
      phone: string | null;
      role: string;
    };
  };
  startedAt: string;
  endsAt: string;
  durationSeconds: number;
  requestedBy: string;
  queueLength: number;
  voiceIndex: number;
  voiceFile: string;
  audioHostSocketId: string | null;
}

interface QueuedSpotlight {
  cargoId: string;
  requestedBy: string;
  enqueuedAt: number;
}

let activeSpotlight: SpotlightPayload | null = null;
let activeTimer: NodeJS.Timeout | null = null;
const spotlightQueue: QueuedSpotlight[] = [];
const userCooldowns = new Map<string, number>(); // userId -> last request timestamp ms

export function getActiveSpotlight(): SpotlightPayload | null {
  if (!activeSpotlight) return null;
  if (Date.now() >= new Date(activeSpotlight.endsAt).getTime()) {
    activeSpotlight = null;
    return null;
  }
  return {
    ...activeSpotlight,
    queueLength: spotlightQueue.length,
  };
}

export function checkUserSpotlightCooldown(userId: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const last = userCooldowns.get(userId);
  if (!last) return { allowed: true, retryAfterSeconds: 0 };
  const elapsed = Date.now() - last;
  if (elapsed >= SPOTLIGHT_COOLDOWN_MS) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  return {
    allowed: false,
    retryAfterSeconds: Math.ceil((SPOTLIGHT_COOLDOWN_MS - elapsed) / 1000),
  };
}

export function markUserSpotlightUsed(userId: string): void {
  userCooldowns.set(userId, Date.now());
}

/**
 * Removes a cargo from the spotlight queue or ends its active spotlight
 * if the cargo was closed/deleted while spotlighted or queued.
 */
export function cancelSpotlightForCargo(cargoId: string): void {
  for (let i = spotlightQueue.length - 1; i >= 0; i--) {
    if (spotlightQueue[i].cargoId === cargoId) {
      spotlightQueue.splice(i, 1);
    }
  }
  if (activeSpotlight?.cargo.id === cargoId) {
    finishActiveSpotlight();
  }
}

function finishActiveSpotlight(): void {
  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }

  const finished = activeSpotlight;
  activeSpotlight = null;

  if (finished) {
    emitEvent(SOCKET_EVENTS.CARGO_SPOTLIGHT_ENDED, {
      cargoId: finished.cargo.id,
      code: finished.cargo.code,
      endedAt: new Date().toISOString(),
      queueLength: spotlightQueue.length,
    });
  }

  // Start next valid item in queue
  void processNextInQueue();
}

async function processNextInQueue(): Promise<void> {
  if (activeSpotlight) return;

  while (spotlightQueue.length > 0) {
    const next = spotlightQueue.shift()!;
    // Skip expired queue entries
    if (Date.now() - next.enqueuedAt > QUEUE_ENTRY_TTL_MS) {
      continue;
    }

    // Fetch fresh cargo from DB to ensure it is still ACTIVE (never mutates DB!)
    const cargo = await prisma.cargo.findUnique({
      where: { id: next.cargoId },
      include: { owner: { select: ownerSelect } },
    });

    if (!cargo || cargo.status !== CargoStatus.ACTIVE) {
      continue;
    }

    const now = Date.now();
    const endsAtMs = now + SPOTLIGHT_DURATION_MS;
    const { voiceIndex, voiceFile } = pickNextRandomVoice();

    activeSpotlight = {
      cargo,
      startedAt: new Date(now).toISOString(),
      endsAt: new Date(endsAtMs).toISOString(),
      durationSeconds: Math.round(SPOTLIGHT_DURATION_MS / 1000),
      requestedBy: next.requestedBy,
      queueLength: spotlightQueue.length,
      voiceIndex,
      voiceFile,
      audioHostSocketId: getPrimaryBoardSocketId(),
    };

    emitEvent(SOCKET_EVENTS.CARGO_SPOTLIGHT_STARTED, activeSpotlight);

    activeTimer = setTimeout(() => {
      finishActiveSpotlight();
    }, SPOTLIGHT_DURATION_MS);

    return;
  }
}

export async function requestCargoSpotlight(params: {
  cargoId: string;
  requestedBy: string;
}): Promise<{
  status: 'started' | 'queued' | 'already_active' | 'already_queued';
  position: number;
  endsAt?: string;
}> {
  emitEvent(SOCKET_EVENTS.CARGO_SPOTLIGHT_REQUEST, {
    cargoId: params.cargoId,
    requestedBy: params.requestedBy,
    requestedAt: new Date().toISOString(),
  });

  // Deduplicate if this exact cargo is already in spotlight
  if (activeSpotlight?.cargo.id === params.cargoId) {
    return {
      status: 'already_active',
      position: 0,
      endsAt: activeSpotlight.endsAt,
    };
  }

  // Deduplicate if this exact cargo is already waiting in queue
  const existingIdx = spotlightQueue.findIndex((q) => q.cargoId === params.cargoId);
  if (existingIdx !== -1) {
    return {
      status: 'already_queued',
      position: existingIdx + 1,
    };
  }

  spotlightQueue.push({
    cargoId: params.cargoId,
    requestedBy: params.requestedBy,
    enqueuedAt: Date.now(),
  });

  if (!activeSpotlight) {
    await processNextInQueue();
    return {
      status: 'started',
      position: 0,
      endsAt: activeSpotlight ? (activeSpotlight as SpotlightPayload).endsAt : undefined,
    };
  }

  return {
    status: 'queued',
    position: spotlightQueue.length,
  };
}
