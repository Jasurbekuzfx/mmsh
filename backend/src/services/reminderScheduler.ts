import { CargoStatus, ReminderMode, SystemSettings } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emitEvent, SOCKET_EVENTS } from './socket';

export const ALLOWED_INTERVALS = [1, 3, 5, 10, 15, 30] as const;

let schedulerTimer: NodeJS.Timeout | null = null;
let isTickRunning = false;

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function isWithinReminderWindow(now: Date, startTime: string, endTime: string): boolean {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (start <= end) {
    return currentMinutes >= start && currentMinutes <= end;
  }
  // Overnight window (e.g. 22:00 to 06:00)
  return currentMinutes >= start || currentMinutes <= end;
}

export async function ensureSystemSettings(): Promise<SystemSettings> {
  const existing = await prisma.systemSettings.findUnique({ where: { id: 1 } });
  if (existing) {
    if (!existing.nextReminderAt) {
      return prisma.systemSettings.update({
        where: { id: 1 },
        data: {
          nextReminderAt: new Date(Date.now() + existing.reminderIntervalMinutes * 60 * 1000),
        },
      });
    }
    return existing;
  }
  return prisma.systemSettings.create({
    data: {
      id: 1,
      companyName: 'MMSh Logistika',
      reminderIntervalMinutes: 5,
      soundEnabled: true,
      visualEnabled: true,
      reminderStartTime: '08:00',
      reminderEndTime: '22:00',
      reminderMode: ReminderMode.ALL_ACTIVE,
      remindersActive: true,
      nextReminderAt: new Date(Date.now() + 5 * 60 * 1000),
    },
  });
}

export async function triggerReminderNow(manual = false): Promise<{
  triggered: boolean;
  reason?: string;
  log?: unknown;
}> {
  const settings = await ensureSystemSettings();
  const now = new Date();

  const activeCargos = await prisma.cargo.findMany({
    where: { status: CargoStatus.ACTIVE },
    include: {
      owner: {
        select: { id: true, firstName: true, lastName: true, username: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const nextAt = new Date(now.getTime() + settings.reminderIntervalMinutes * 60 * 1000);

  if (activeCargos.length === 0) {
    await prisma.systemSettings.update({
      where: { id: 1 },
      data: { nextReminderAt: nextAt },
    });
    emitEvent(SOCKET_EVENTS.SETTINGS_UPDATED, { ...settings, nextReminderAt: nextAt });
    return { triggered: false, reason: 'Aktual yuklar mavjud emas' };
  }

  // Deduplication slot key rounded to 15-second buckets (unless manual)
  const slot = Math.floor(now.getTime() / 15000);
  const triggerKey = manual
    ? `manual_${now.getTime()}`
    : `auto_${settings.reminderIntervalMinutes}m_${slot}`;

  const existingLog = await prisma.reminderLog.findUnique({
    where: { triggerKey },
  });
  if (existingLog) {
    return { triggered: false, reason: 'Ushbu vaqt oralig‘i uchun eslatma allaqachon yuborilgan' };
  }

  const targetCargos =
    settings.reminderMode === ReminderMode.URGENT_ONLY
      ? activeCargos.filter((c) => {
          const loading = new Date(c.loadingDate);
          return loading.getTime() - now.getTime() <= 24 * 60 * 60 * 1000;
        })
      : activeCargos;

  const finalCargos = targetCargos.length > 0 ? targetCargos : activeCargos;

  const message = `${finalCargos.length} ta aktual yuk nazoratda (${settings.reminderIntervalMinutes} daqiqalik eslatma)`;

  const reminderLog = await prisma.reminderLog.create({
    data: {
      triggerKey,
      cargoId: finalCargos.length === 1 ? finalCargos[0].id : null,
      cargoCount: finalCargos.length,
      intervalMinutes: settings.reminderIntervalMinutes,
      mode: settings.reminderMode,
      message,
      soundPlayed: settings.soundEnabled,
      visualShown: settings.visualEnabled,
      triggeredAt: now,
    },
  });

  // Update active cargos lastRemindedAt & reminderCount
  await prisma.cargo.updateMany({
    where: { id: { in: finalCargos.map((c) => c.id) }, status: CargoStatus.ACTIVE },
    data: {
      lastRemindedAt: now,
      reminderCount: { increment: 1 },
    },
  });

  // Advance nextReminderAt on server so reloads never break countdown
  const updatedSettings = await prisma.systemSettings.update({
    where: { id: 1 },
    data: { nextReminderAt: nextAt },
  });

  const payload = {
    id: reminderLog.id,
    message,
    cargoCount: finalCargos.length,
    intervalMinutes: settings.reminderIntervalMinutes,
    mode: settings.reminderMode,
    soundEnabled: settings.soundEnabled,
    visualEnabled: settings.visualEnabled,
    triggeredAt: now.toISOString(),
    nextReminderAt: updatedSettings.nextReminderAt?.toISOString() ?? nextAt.toISOString(),
    cargos: finalCargos.slice(0, 5).map((c) => ({
      id: c.id,
      code: c.code,
      origin: c.origin,
      destination: c.destination,
      truckType: c.truckType,
    })),
  };

  emitEvent(SOCKET_EVENTS.REMINDER_TRIGGERED, payload);
  emitEvent(SOCKET_EVENTS.SETTINGS_UPDATED, updatedSettings);

  return { triggered: true, log: payload };
}

async function schedulerTick(): Promise<void> {
  if (isTickRunning) return;
  isTickRunning = true;
  try {
    const settings = await ensureSystemSettings();
    if (!settings.remindersActive) return;

    const now = new Date();
    if (!isWithinReminderWindow(now, settings.reminderStartTime, settings.reminderEndTime)) {
      return;
    }

    const nextAt = settings.nextReminderAt ? new Date(settings.nextReminderAt) : null;
    if (!nextAt || now.getTime() >= nextAt.getTime()) {
      await triggerReminderNow(false);
    }
  } catch (err) {
    console.error('[ReminderScheduler] Tick error:', err);
  } finally {
    isTickRunning = false;
  }
}

export function startReminderScheduler(): void {
  if (schedulerTimer) return;
  ensureSystemSettings()
    .then(() => {
      console.log('[ReminderScheduler] Server-side reminder scheduler started.');
      schedulerTimer = setInterval(schedulerTick, 5000);
    })
    .catch((err) => {
      console.error('[ReminderScheduler] Failed to initialize:', err);
    });
}

export function stopReminderScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
