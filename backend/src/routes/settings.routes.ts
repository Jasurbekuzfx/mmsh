import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { ReminderMode } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { authenticate, AuthRequest, requireAdmin } from '../middleware/auth';
import {
  ALLOWED_INTERVALS,
  ensureSystemSettings,
  triggerReminderNow,
} from '../services/reminderScheduler';
import { emitEvent, SOCKET_EVENTS } from '../services/socket';
import { logAudit } from '../lib/audit';

const router = Router();

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const updateSettingsSchema = z.object({
  companyName: z.string().min(2).max(100).optional(),
  reminderIntervalMinutes: z
    .number()
    .int()
    .refine((v) => (ALLOWED_INTERVALS as readonly number[]).includes(v), {
      message: 'Interval 1, 3, 5, 10, 15 yoki 30 daqiqa bo‘lishi kerak',
    })
    .optional(),
  soundEnabled: z.boolean().optional(),
  visualEnabled: z.boolean().optional(),
  reminderStartTime: z.string().regex(timeRegex, 'Vaqt HH:MM formatida bo‘lishi kerak').optional(),
  reminderEndTime: z.string().regex(timeRegex, 'Vaqt HH:MM formatida bo‘lishi kerak').optional(),
  reminderMode: z.nativeEnum(ReminderMode).optional(),
  remindersActive: z.boolean().optional(),
  spotlightSoundEnabled: z.boolean().optional(),
  spotlightVolume: z.number().int().min(0).max(100).optional(),
});

// GET /api/settings
router.get('/', async (_req: Request, res: Response) => {
  try {
    const settings = await ensureSystemSettings();
    res.json({ settings, serverTime: new Date().toISOString() });
  } catch (err) {
    console.error('[Settings] Get error:', err);
    res.status(500).json({ error: 'Sozlamalarni olishda xatolik' });
  }
});

// PATCH /api/settings — Admin only
router.patch('/', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Sozlamalar noto‘g‘ri',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const current = await ensureSystemSettings();
    const interval = parsed.data.reminderIntervalMinutes ?? current.reminderIntervalMinutes;
    const intervalChanged = parsed.data.reminderIntervalMinutes !== undefined;

    const updated = await prisma.systemSettings.update({
      where: { id: 1 },
      data: {
        ...parsed.data,
        ...(intervalChanged
          ? { nextReminderAt: new Date(Date.now() + interval * 60 * 1000) }
          : {}),
      },
    });

    emitEvent(SOCKET_EVENTS.SETTINGS_UPDATED, updated);

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'SETTINGS_UPDATED',
      entityType: 'SystemSettings',
      entityId: '1',
      details: parsed.data,
      ipAddress: req.ip,
    });

    res.json({ settings: updated });
  } catch (err) {
    console.error('[Settings] Update error:', err);
    res.status(500).json({ error: 'Sozlamalarni saqlashda xatolik' });
  }
});

// POST /api/settings/reminders/test — Manual reminder test (Admin only)
router.post('/reminders/test', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const result = await triggerReminderNow(true);
    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'REMINDER_MANUAL_TRIGGER',
      entityType: 'ReminderLog',
      details: { triggered: result.triggered, reason: result.reason },
      ipAddress: req.ip,
    });
    res.json(result);
  } catch (err) {
    console.error('[Settings] Test reminder error:', err);
    res.status(500).json({ error: 'Eslatma yuborishda xatolik' });
  }
});

// GET /api/settings/reminders/logs
router.get('/reminders/logs', async (_req: Request, res: Response) => {
  try {
    const logs = await prisma.reminderLog.findMany({
      orderBy: { triggeredAt: 'desc' },
      take: 50,
    });
    res.json({ logs });
  } catch (err) {
    console.error('[Settings] Reminder logs error:', err);
    res.status(500).json({ error: 'Eslatma tarixini olishda xatolik' });
  }
});

export default router;
