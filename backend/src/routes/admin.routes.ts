import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { CargoStatus, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { authenticate, AuthRequest, requireAdmin } from '../middleware/auth';
import { logAudit } from '../lib/audit';
import { testTelegramGroup } from '../services/telegramGroupService';

const router = Router();

// All admin routes require authenticated ADMIN
router.use(authenticate, requireAdmin);

const createUserSchema = z.object({
  firstName: z.string().min(2),
  lastName: z.string().optional().nullable(),
  username: z.string().min(2).optional().nullable(),
  telegramId: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  role: z.nativeEnum(UserRole).default(UserRole.USER),
  canPostCargo: z.boolean().optional(),
  password: z.string().min(4).optional(),
});

const updateUserSchema = z.object({
  firstName: z.string().min(2).optional(),
  lastName: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  role: z.nativeEnum(UserRole).optional(),
  isBlocked: z.boolean().optional(),
  canPostCargo: z.boolean().optional(),
  password: z.string().min(4).optional(),
});

// GET /api/admin/users
router.get('/users', async (_req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        telegramId: true,
        username: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        isBlocked: true,
        canPostCargo: true,
        isOnline: true,
        lastSeenAt: true,
        createdAt: true,
        _count: {
          select: { cargos: true },
        },
      },
    });
    res.json({ users });
  } catch (err) {
    console.error('[Admin] Users list error:', err);
    res.status(500).json({ error: 'Foydalanuvchilar ro‘yxatini olishda xatolik' });
  }
});

// POST /api/admin/users
router.post('/users', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Foydalanuvchi ma‘lumotlari noto‘g‘ri',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { password, ...rest } = parsed.data;
    const passwordHash = password ? await bcrypt.hash(password, 10) : null;

    const user = await prisma.user.create({
      data: {
        firstName: rest.firstName.trim(),
        lastName: rest.lastName?.trim() || null,
        username: rest.username?.trim() || null,
        telegramId: rest.telegramId?.trim() || null,
        phone: rest.phone?.trim() || null,
        role: rest.role,
        canPostCargo: rest.canPostCargo ?? true,
        passwordHash,
      },
      select: {
        id: true,
        telegramId: true,
        username: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        isBlocked: true,
        canPostCargo: true,
        isOnline: true,
        createdAt: true,
      },
    });

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user.id,
      details: { name: `${user.firstName} ${user.lastName ?? ''}`.trim(), role: user.role },
      ipAddress: req.ip,
    });

    res.status(201).json({ user });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'P2002') {
      res.status(409).json({ error: 'Bu username yoki Telegram ID allaqachon mavjud' });
      return;
    }
    console.error('[Admin] Create user error:', err);
    res.status(500).json({ error: 'Foydalanuvchi yaratishda xatolik' });
  }
});

// PATCH /api/admin/users/:id
router.patch('/users/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Ma‘lumotlar noto‘g‘ri' });
      return;
    }

    if (id === req.user!.id && parsed.data.isBlocked === true) {
      res.status(400).json({ error: 'O‘zingizni bloklay olmaysiz' });
      return;
    }

    const { password, ...rest } = parsed.data;
    const updateData: Record<string, unknown> = { ...rest };
    if (password) {
      updateData.passwordHash = await bcrypt.hash(password, 10);
    }

    const user = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        telegramId: true,
        username: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        isBlocked: true,
        canPostCargo: true,
        isOnline: true,
        lastSeenAt: true,
      },
    });

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action:
        parsed.data.isBlocked !== undefined
          ? parsed.data.isBlocked
            ? 'USER_BLOCKED'
            : 'USER_UNBLOCKED'
          : 'USER_UPDATED',
      entityType: 'User',
      entityId: user.id,
      details: rest,
      ipAddress: req.ip,
    });

    res.json({ user });
  } catch (err) {
    console.error('[Admin] Update user error:', err);
    res.status(500).json({ error: 'Foydalanuvchini yangilashda xatolik' });
  }
});

// GET /api/admin/statistics
router.get('/statistics', async (_req: AuthRequest, res: Response) => {
  try {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      activeCargos,
      closedCargos,
      todayCargos,
      totalUsers,
      onlineUsers,
      blockedUsers,
      totalReminders,
      byTruckType,
      recentCargos,
      topDispatchersRaw,
    ] = await Promise.all([
      prisma.cargo.count({ where: { status: CargoStatus.ACTIVE } }),
      prisma.cargo.count({ where: { status: CargoStatus.CLOSED } }),
      prisma.cargo.count({ where: { createdAt: { gte: startOfToday } } }),
      prisma.user.count(),
      prisma.user.count({ where: { isOnline: true } }),
      prisma.user.count({ where: { isBlocked: true } }),
      prisma.reminderLog.count(),
      prisma.cargo.groupBy({
        by: ['truckType'],
        _count: { id: true },
      }),
      prisma.cargo.findMany({
        where: { createdAt: { gte: sevenDaysAgo } },
        select: { createdAt: true, status: true, origin: true, destination: true },
      }),
      prisma.user.findMany({
        select: {
          id: true,
          firstName: true,
          lastName: true,
          username: true,
          _count: { select: { cargos: true } },
        },
        orderBy: { cargos: { _count: 'desc' } },
        take: 10,
      }),
    ]);

    // Build 7-day trend
    const dailyMap = new Map<string, { date: string; created: number; closed: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, created: 0, closed: 0 });
    }
    const routeCounts = new Map<string, number>();

    for (const c of recentCargos) {
      const key = c.createdAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(key);
      if (entry) {
        entry.created += 1;
        if (c.status === CargoStatus.CLOSED) entry.closed += 1;
      }
      const routeKey = `${c.origin} → ${c.destination}`;
      routeCounts.set(routeKey, (routeCounts.get(routeKey) ?? 0) + 1);
    }

    const topRoutes = Array.from(routeCounts.entries())
      .map(([route, count]) => ({ route, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    res.json({
      overview: {
        activeCargos,
        closedCargos,
        totalCargos: activeCargos + closedCargos,
        todayCargos,
        totalUsers,
        onlineUsers,
        blockedUsers,
        totalReminders,
      },
      byTruckType: byTruckType.map((item) => ({
        truckType: item.truckType,
        count: item._count.id,
      })),
      dailyTrend: Array.from(dailyMap.values()),
      topRoutes,
      topDispatchers: topDispatchersRaw.map((u) => ({
        id: u.id,
        name: `${u.firstName} ${u.lastName ?? ''}`.trim(),
        username: u.username,
        cargoCount: u._count.cargos,
      })),
    });
  } catch (err) {
    console.error('[Admin] Statistics error:', err);
    res.status(500).json({ error: 'Statistikani yuklashda xatolik' });
  }
});

// GET /api/admin/audit-logs
router.get('/audit-logs', async (req: AuthRequest, res: Response) => {
  try {
    const { action, search } = req.query as { action?: string; search?: string };
    const where: Record<string, unknown> = {};
    if (action && action !== 'ALL') {
      where.action = action;
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { actorName: { contains: q, mode: 'insensitive' } },
        { action: { contains: q, mode: 'insensitive' } },
        { entityType: { contains: q, mode: 'insensitive' } },
      ];
    }

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    res.json({ logs });
  } catch (err) {
    console.error('[Admin] Audit logs error:', err);
    res.status(500).json({ error: 'Audit jurnallarini olishda xatolik' });
  }
});

// ── Telegram Groups Auto-Posting Management ──────────────────────────────

const createTelegramGroupSchema = z.object({
  name: z.string().min(2, 'Guruh nomi kamida 2 belgi bo‘lishi kerak'),
  chatId: z.string().min(3, 'Chat ID kiritilishi shart'),
  isActive: z.boolean().optional().default(true),
  autoPostEnabled: z.boolean().optional().default(true),
});

const updateTelegramGroupSchema = z.object({
  name: z.string().min(2).optional(),
  chatId: z.string().min(3).optional(),
  isActive: z.boolean().optional(),
  autoPostEnabled: z.boolean().optional(),
});

// GET /api/admin/telegram-groups
router.get('/telegram-groups', async (_req: AuthRequest, res: Response) => {
  try {
    const groups = await prisma.telegramGroup.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
      },
    });
    res.json({ groups });
  } catch (err) {
    console.error('[Admin] List telegram groups error:', err);
    res.status(500).json({ error: 'Telegram guruhlarni olishda xatolik' });
  }
});

// POST /api/admin/telegram-groups
router.post('/telegram-groups', async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createTelegramGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Guruh ma‘lumotlari noto‘g‘ri',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const group = await prisma.telegramGroup.create({
      data: {
        name: parsed.data.name.trim(),
        chatId: parsed.data.chatId.trim(),
        isActive: parsed.data.isActive,
        autoPostEnabled: parsed.data.autoPostEnabled,
      },
    });

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'TELEGRAM_GROUP_CREATED',
      entityType: 'TelegramGroup',
      entityId: group.id,
      details: { name: group.name, chatId: group.chatId },
      ipAddress: req.ip,
    });

    res.status(201).json({ group });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'P2002') {
      res.status(409).json({ error: 'Ushbu Chat ID allaqachon ro‘yxatga qo‘shilgan' });
      return;
    }
    console.error('[Admin] Create telegram group error:', err);
    res.status(500).json({ error: 'Telegram guruh qo‘shishda xatolik' });
  }
});

// PATCH /api/admin/telegram-groups/:id
router.patch('/telegram-groups/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const parsed = updateTelegramGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Ma‘lumotlar noto‘g‘ri' });
      return;
    }

    const updateData: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.name) updateData.name = parsed.data.name.trim();
    if (parsed.data.chatId) updateData.chatId = parsed.data.chatId.trim();

    const group = await prisma.telegramGroup.update({
      where: { id },
      data: updateData,
    });

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'TELEGRAM_GROUP_UPDATED',
      entityType: 'TelegramGroup',
      entityId: group.id,
      details: parsed.data,
      ipAddress: req.ip,
    });

    res.json({ group });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'P2002') {
      res.status(409).json({ error: 'Bu Chat ID boshqa guruhda ishlatilmoqda' });
      return;
    }
    console.error('[Admin] Update telegram group error:', err);
    res.status(500).json({ error: 'Guruhni yangilashda xatolik' });
  }
});

// DELETE /api/admin/telegram-groups/:id
router.delete('/telegram-groups/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const deleted = await prisma.telegramGroup.delete({ where: { id } });

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'TELEGRAM_GROUP_DELETED',
      entityType: 'TelegramGroup',
      entityId: deleted.id,
      details: { name: deleted.name, chatId: deleted.chatId },
      ipAddress: req.ip,
    });

    res.json({ deleted: true, id: deleted.id });
  } catch (err) {
    console.error('[Admin] Delete telegram group error:', err);
    res.status(500).json({ error: 'Guruhni o‘chirishda xatolik' });
  }
});

// POST /api/admin/telegram-groups/:id/test
router.post('/telegram-groups/:id/test', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const result = await testTelegramGroup(id);
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    console.error('[Admin] Test telegram group error:', err);
    res.status(500).json({ ok: false, error: 'Test xabar yuborishda xatolik' });
  }
});

// GET /api/admin/telegram-messages — Recent group post & close-edit logs (including any Telegram errors)
router.get('/telegram-messages', async (_req: AuthRequest, res: Response) => {
  try {
    const messages = await prisma.cargoTelegramMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        cargo: { select: { code: true, origin: true, destination: true, status: true } },
        group: { select: { name: true } },
      },
    });
    res.json({ messages });
  } catch (err) {
    console.error('[Admin] List telegram messages error:', err);
    res.status(500).json({ error: 'Telegram xabarlar tarixini olishda xatolik' });
  }
});

export default router;
