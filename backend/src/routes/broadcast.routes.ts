import { Router, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import {
  disconnectUserbotAccount,
  sendTelegramLoginCode,
  syncDispatcherGroups,
  verifyTelegramLoginCode,
} from '../services/userbotManager';
import {
  cancelBroadcastCampaign,
  continueBroadcastCampaign,
  formatCargoBroadcastText,
  startBroadcastCampaign,
  stopBroadcastCampaign,
} from '../services/broadcasterService';

const router = Router();
router.use(authenticate);

const sendCodeSchema = z.object({
  phone: z.string().min(9, 'Telefon raqamini to‘liq kiriting'),
});

const verifySchema = z.object({
  code: z.string().optional(),
  password: z.string().optional(),
});

const startCampaignSchema = z.object({
  cargoId: z.string().optional().nullable(),
  text: z.string().optional(),
  autoRepeat: z.boolean().optional(),
  repeatIntervalMinutes: z.number().int().min(5).max(240).optional(),
  autoDeleteOld: z.boolean().optional(),
  sendDelaySeconds: z.number().int().min(2).max(30).optional(),
});

const groupUpdateSchema = z.object({
  isEnabled: z.boolean().optional(),
  autoDeleteOld: z.boolean().optional(),
});

// GET /api/broadcast/status — Dispatcher's Telegram account, group counts & latest campaigns
router.get('/status', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const apiConfigured = Boolean(env.telegramApiId && env.telegramApiHash);

    const account = await prisma.dispatcherTelegramAccount.findUnique({
      where: { userId },
      select: {
        id: true,
        phone: true,
        telegramUserId: true,
        username: true,
        firstName: true,
        status: true,
        floodWaitUntil: true,
        lastError: true,
        createdAt: true,
      },
    });

    const [totalGroups, enabledGroups, writableGroups, campaigns] = account
      ? await Promise.all([
          prisma.dispatcherGroup.count({
            where: { accountId: account.id, canSend: true, chatType: { not: 'channel' } },
          }),
          prisma.dispatcherGroup.count({
            where: {
              accountId: account.id,
              isEnabled: true,
              canSend: true,
              chatType: { not: 'channel' },
            },
          }),
          prisma.dispatcherGroup.count({
            where: { accountId: account.id, canSend: true, chatType: { not: 'channel' } },
          }),
          prisma.broadcastCampaign.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 10,
            include: {
              cargo: {
                select: { id: true, code: true, origin: true, destination: true, status: true },
              },
            },
          }),
        ])
      : [0, 0, 0, []];

    const activeCampaign = campaigns.find((c) => c.status === 'ACTIVE') || null;

    res.json({
      apiConfigured,
      account,
      groupStats: { totalGroups, enabledGroups, writableGroups },
      activeCampaign,
      campaigns,
    });
  } catch (err) {
    console.error('[Broadcast] Status error:', err);
    res.status(500).json({ error: 'Tarqatish holatini olishda xatolik' });
  }
});

// POST /api/broadcast/auth/send-code
router.post('/auth/send-code', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = sendCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Telefon raqami noto‘g‘ri' });
      return;
    }
    const result = await sendTelegramLoginCode(req.user!.id, parsed.data.phone);
    res.json({ ok: true, phone: result.phone });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Kod yuborishda xatolik' });
  }
});

// POST /api/broadcast/auth/verify
router.post('/auth/verify', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Tasdiqlash ma‘lumotlari noto‘g‘ri' });
      return;
    }
    const result = await verifyTelegramLoginCode(
      req.user!.id,
      parsed.data.code,
      parsed.data.password
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Tasdiqlashda xatolik' });
  }
});

// POST /api/broadcast/auth/disconnect
router.post('/auth/disconnect', async (req: AuthRequest, res: Response) => {
  try {
    await stopBroadcastCampaign(req.user!.id);
    await disconnectUserbotAccount(req.user!.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Uzishda xatolik' });
  }
});

// GET /api/broadcast/groups
router.get('/groups', async (req: AuthRequest, res: Response) => {
  try {
    const account = await prisma.dispatcherTelegramAccount.findUnique({
      where: { userId: req.user!.id },
      select: { id: true },
    });
    if (!account) {
      res.json({ groups: [] });
      return;
    }

    const groups = await prisma.dispatcherGroup.findMany({
      where: { accountId: account.id, canSend: true, chatType: { not: 'channel' } },
      orderBy: [{ isEnabled: 'desc' }, { title: 'asc' }],
    });
    res.json({ groups });
  } catch (err) {
    res.status(500).json({ error: 'Guruhlarni yuklashda xatolik' });
  }
});

// POST /api/broadcast/groups/sync
router.post('/groups/sync', async (req: AuthRequest, res: Response) => {
  try {
    const result = await syncDispatcherGroups(req.user!.id);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Guruhlarni sinxronlashda xatolik' });
  }
});

// PATCH /api/broadcast/groups/:id
router.patch('/groups/:id', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = groupUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Noto‘g‘ri ma‘lumot' });
      return;
    }

    const account = await prisma.dispatcherTelegramAccount.findUnique({
      where: { userId: req.user!.id },
      select: { id: true },
    });
    if (!account) {
      res.status(404).json({ error: 'Akkaunt topilmadi' });
      return;
    }

    const group = await prisma.dispatcherGroup.findFirst({
      where: { id: String(req.params.id), accountId: account.id },
    });
    if (!group) {
      res.status(404).json({ error: 'Guruh topilmadi' });
      return;
    }

    const updated = await prisma.dispatcherGroup.update({
      where: { id: group.id },
      data: parsed.data,
    });
    res.json({ group: updated });
  } catch (err) {
    res.status(500).json({ error: 'Guruhni yangilashda xatolik' });
  }
});

// POST /api/broadcast/groups/bulk-toggle
router.post('/groups/bulk-toggle', async (req: AuthRequest, res: Response) => {
  try {
    const enabled = Boolean(req.body?.isEnabled);
    const account = await prisma.dispatcherTelegramAccount.findUnique({
      where: { userId: req.user!.id },
      select: { id: true },
    });
    if (!account) {
      res.status(404).json({ error: 'Akkaunt topilmadi' });
      return;
    }

    await prisma.dispatcherGroup.updateMany({
      where: { accountId: account.id, ...(enabled ? { canSend: true } : {}) },
      data: { isEnabled: enabled },
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Guruhlarni o‘zgartirishda xatolik' });
  }
});

// GET /api/broadcast/preview/:cargoId — Generate ready-to-send formatted cargo text
router.get('/preview/:cargoId', async (req: AuthRequest, res: Response) => {
  try {
    const cargo = await prisma.cargo.findUnique({
      where: { id: String(req.params.cargoId) },
    });
    if (!cargo) {
      res.status(404).json({ error: 'Yuk topilmadi' });
      return;
    }
    res.json({ text: formatCargoBroadcastText(cargo) });
  } catch {
    res.status(500).json({ error: 'Matnni shakllantirishda xatolik' });
  }
});

// POST /api/broadcast/campaigns/start
router.post('/campaigns/start', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = startCampaignSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ma‘lumotlar noto‘g‘ri' });
      return;
    }
    const campaign = await startBroadcastCampaign(req.user!.id, parsed.data);
    res.status(201).json({ campaign });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Tarqatishni boshlashda xatolik' });
  }
});

// POST /api/broadcast/campaigns/:id/stop
router.post('/campaigns/:id/stop', async (req: AuthRequest, res: Response) => {
  try {
    await stopBroadcastCampaign(req.user!.id, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'To‘xtatishda xatolik' });
  }
});

// POST /api/broadcast/campaigns/:id/continue
router.post('/campaigns/:id/continue', async (req: AuthRequest, res: Response) => {
  try {
    const campaign = await continueBroadcastCampaign(req.user!.id, String(req.params.id));
    res.json({ campaign });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Davom ettirishda xatolik' });
  }
});

// POST /api/broadcast/campaigns/:id/cancel
router.post('/campaigns/:id/cancel', async (req: AuthRequest, res: Response) => {
  try {
    const campaign = await cancelBroadcastCampaign(req.user!.id, String(req.params.id));
    res.json({ campaign });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Bekor qilishda xatolik' });
  }
});

// GET /api/broadcast/campaigns/:id/deliveries
router.get('/campaigns/:id/deliveries', async (req: AuthRequest, res: Response) => {
  try {
    const campaign = await prisma.broadcastCampaign.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
      select: { id: true },
    });
    if (!campaign) {
      res.status(404).json({ error: 'Kampaniya topilmadi' });
      return;
    }
    const deliveries = await prisma.broadcastDelivery.findMany({
      where: { campaignId: campaign.id },
      orderBy: { sentAt: 'desc' },
      take: 100,
    });
    res.json({ deliveries });
  } catch {
    res.status(500).json({ error: 'Yuborish tarixini olishda xatolik' });
  }
});

export default router;
