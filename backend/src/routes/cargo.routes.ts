import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { CargoStatus, TruckType, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { authenticate, AuthRequest, requireAdmin } from '../middleware/auth';
import { emitEvent, SOCKET_EVENTS } from '../services/socket';
import { ensureSystemSettings } from '../services/reminderScheduler';
import {
  cancelSpotlightForCargo,
  checkUserSpotlightCooldown,
  getActiveSpotlight,
  markUserSpotlightUsed,
  requestCargoSpotlight,
} from '../services/spotlightService';
import {
  markCargoClosedInGroups,
  postCargoToActiveGroups,
} from '../services/telegramGroupService';
import { stopCampaignsForClosedCargo } from '../services/broadcasterService';
import { logAudit } from '../lib/audit';

const router = Router();

const cargoCreateSchema = z.object({
  origin: z.string().min(2, 'Qayerdan kiritilishi shart'),
  destination: z.string().min(2, 'Qayerga kiritilishi shart'),
  cargoType: z.string().min(2, 'Yuk turi kiritilishi shart'),
  description: z.string().min(2, 'Yuk haqida ma‘lumot kiritilishi shart'),
  truckType: z.nativeEnum(TruckType).optional(),
  truckTypes: z.array(z.nativeEnum(TruckType)).min(1, 'Kamida bitta mashina turi tanlang').optional(),
  weight: z.string().min(1, 'Og‘irligi kiritilishi shart'),
  volume: z.string().min(1, 'Hajmi kiritilishi shart'),
  price: z.string().optional().nullable(),
  loadingDate: z.string().min(1, 'Yuklash sanasi kiritilishi shart'),
  phone: z.string().min(5, 'Telefon raqami kiritilishi shart'),
  notes: z.string().optional().nullable(),
});

const cargoUpdateSchema = cargoCreateSchema.partial();

const ownerSelect = {
  id: true,
  firstName: true,
  lastName: true,
  username: true,
  telegramId: true,
  phone: true,
  role: true,
};

async function generateCargoCode(): Promise<string> {
  const last = await prisma.cargo.findFirst({
    orderBy: { seqNumber: 'desc' },
    select: { seqNumber: true },
  });
  const nextNum = (last?.seqNumber ?? 1000) + 1;
  return `MM-${nextNum}`;
}

// GET /api/cargos/board — Public LAN Desktop Board payload
router.get('/board', async (_req: Request, res: Response) => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [activeCargos, todayCount, archiveCount, settings, recentReminders, onlineUsersCount] =
      await Promise.all([
        prisma.cargo.findMany({
          where: { status: CargoStatus.ACTIVE },
          include: { owner: { select: ownerSelect } },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.cargo.count({
          where: { createdAt: { gte: startOfDay } },
        }),
        prisma.cargoArchive.count(),
        ensureSystemSettings(),
        prisma.reminderLog.findMany({
          orderBy: { triggeredAt: 'desc' },
          take: 25,
        }),
        prisma.user.count({ where: { isOnline: true } }),
      ]);

    res.json({
      cargos: activeCargos,
      stats: {
        activeCount: activeCargos.length,
        todayCount,
        remindedCount: activeCargos.filter((c) => c.reminderCount > 0 || settings.remindersActive)
          .length,
        archiveCount,
        onlineUsersCount,
      },
      settings,
      recentReminders,
      activeSpotlight: getActiveSpotlight(),
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[Cargos] Board fetch error:', err);
    res.status(500).json({ error: 'Doska ma‘lumotlarini yuklashda xatolik' });
  }
});

// GET /api/cargos/mine — Current user's cargos (Mini App)
router.get('/mine', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const statusParam = req.query.status as string | undefined;
    const where: Record<string, unknown> = { ownerId: req.user!.id };
    if (statusParam === 'ACTIVE' || statusParam === 'CLOSED') {
      where.status = statusParam;
    }

    const cargos = await prisma.cargo.findMany({
      where,
      include: { owner: { select: ownerSelect } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ cargos });
  } catch (err) {
    console.error('[Cargos] Mine fetch error:', err);
    res.status(500).json({ error: 'Yuklarni yuklashda xatolik' });
  }
});

// GET /api/cargos — All active cargos (with optional filters)
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { search, truckType, status } = req.query as {
      search?: string;
      truckType?: string;
      status?: string;
    };

    const where: Record<string, unknown> = {
      status: status === 'CLOSED' ? CargoStatus.CLOSED : CargoStatus.ACTIVE,
    };

    const andFilters: Record<string, unknown>[] = [];

    if (truckType && Object.values(TruckType).includes(truckType as TruckType)) {
      const tt = truckType as TruckType;
      andFilters.push({
        OR: [{ truckType: tt }, { truckTypes: { has: tt } }],
      });
    }

    if (search && search.trim()) {
      const q = search.trim();
      andFilters.push({
        OR: [
          { code: { contains: q, mode: 'insensitive' } },
          { origin: { contains: q, mode: 'insensitive' } },
          { destination: { contains: q, mode: 'insensitive' } },
          { cargoType: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    if (andFilters.length > 0) {
      where.AND = andFilters;
    }

    const cargos = await prisma.cargo.findMany({
      where,
      include: { owner: { select: ownerSelect } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ cargos });
  } catch (err) {
    console.error('[Cargos] List error:', err);
    res.status(500).json({ error: 'Yuklar ro‘yxatini olishda xatolik' });
  }
});

// POST /api/cargos — Create a new cargo
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    if (req.user!.role !== UserRole.ADMIN && !req.user!.canPostCargo) {
      res.status(403).json({
        error: 'Sizda yuk joylashtirish ruxsati yo‘q. Administratorga murojaat qiling.',
      });
      return;
    }

    const parsed = cargoCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Ma‘lumotlar to‘liq emas',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = parsed.data;
    const finalTruckTypes: TruckType[] = data.truckTypes?.length
      ? Array.from(new Set(data.truckTypes))
      : data.truckType
        ? [data.truckType]
        : [];
    if (finalTruckTypes.length === 0) {
      res.status(400).json({ error: 'Kamida bitta mashina turini tanlang' });
      return;
    }

    const code = await generateCargoCode();
    const loadingDate = new Date(data.loadingDate);
    if (Number.isNaN(loadingDate.getTime())) {
      res.status(400).json({ error: 'Yuklash sanasi noto‘g‘ri formatda' });
      return;
    }

    const cargo = await prisma.cargo.create({
      data: {
        code,
        origin: data.origin.trim(),
        destination: data.destination.trim(),
        cargoType: data.cargoType.trim(),
        description: data.description.trim(),
        truckType: finalTruckTypes[0],
        truckTypes: finalTruckTypes,
        weight: data.weight.trim(),
        volume: data.volume.trim(),
        price: data.price?.trim() || null,
        loadingDate,
        phone: data.phone.trim(),
        notes: data.notes?.trim() || null,
        status: CargoStatus.ACTIVE,
        ownerId: req.user!.id,
      },
      include: { owner: { select: ownerSelect } },
    });

    emitEvent(SOCKET_EVENTS.CARGO_CREATED, cargo);
    // Auto-post to active admin-selected Telegram groups (non-blocking, deduplicated)
    void postCargoToActiveGroups(cargo);

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'CARGO_CREATED',
      entityType: 'Cargo',
      entityId: cargo.id,
      details: {
        code: cargo.code,
        route: `${cargo.origin} → ${cargo.destination}`,
        truckType: cargo.truckType,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({ cargo });
  } catch (err) {
    console.error('[Cargos] Create error:', err);
    res.status(500).json({ error: 'Yukni saqlashda xatolik yuz berdi' });
  }
});

// PATCH /api/cargos/:id — Edit cargo (Owner or Admin)
router.patch('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.cargo.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Yuk topilmadi' });
      return;
    }

    const isAdmin = req.user!.role === UserRole.ADMIN;
    if (!isAdmin && existing.ownerId !== req.user!.id) {
      res.status(403).json({ error: 'Siz faqat o‘zingiz joylashtirgan yukni tahrirlay olasiz' });
      return;
    }

    if (existing.status === CargoStatus.CLOSED && !isAdmin) {
      res.status(400).json({ error: 'Yopilgan yukni tahrirlab bo‘lmaydi' });
      return;
    }

    const parsed = cargoUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Tahrirlash ma‘lumotlari noto‘g‘ri' });
      return;
    }

    const updateData: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.truckTypes && parsed.data.truckTypes.length > 0) {
      const deduped = Array.from(new Set(parsed.data.truckTypes));
      updateData.truckTypes = deduped;
      updateData.truckType = deduped[0];
    } else if (parsed.data.truckType) {
      updateData.truckType = parsed.data.truckType;
      updateData.truckTypes = [parsed.data.truckType];
    }
    if (parsed.data.loadingDate) {
      const dt = new Date(parsed.data.loadingDate);
      if (Number.isNaN(dt.getTime())) {
        res.status(400).json({ error: 'Yuklash sanasi noto‘g‘ri' });
        return;
      }
      updateData.loadingDate = dt;
    }

    const updated = await prisma.cargo.update({
      where: { id },
      data: updateData,
      include: { owner: { select: ownerSelect } },
    });

    emitEvent(SOCKET_EVENTS.CARGO_UPDATED, updated);

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'CARGO_UPDATED',
      entityType: 'Cargo',
      entityId: updated.id,
      details: { code: updated.code, fields: Object.keys(parsed.data) },
      ipAddress: req.ip,
    });

    res.json({ cargo: updated });
  } catch (err) {
    console.error('[Cargos] Update error:', err);
    res.status(500).json({ error: 'Yukni yangilashda xatolik' });
  }
});

// POST /api/cargos/:id/close — Close cargo & move to Archive (Owner or Admin ONLY)
router.post('/:id/close', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.cargo.findUnique({
      where: { id },
      include: { owner: { select: ownerSelect } },
    });

    if (!existing) {
      res.status(404).json({ error: 'Yuk topilmadi' });
      return;
    }

    const isAdmin = req.user!.role === UserRole.ADMIN;
    if (!isAdmin && existing.ownerId !== req.user!.id) {
      res.status(403).json({
        error: 'Boshqa foydalanuvchining yukini yopish taqiqlangan',
      });
      return;
    }

    if (existing.status === CargoStatus.CLOSED) {
      res.status(400).json({ error: 'Ushbu yuk allaqachon yopilgan' });
      return;
    }

    const closedAt = new Date();
    const ownerName = `${existing.owner.firstName} ${existing.owner.lastName ?? ''}`.trim();
    const closedByName = `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim();

    const [closedCargo, archiveRecord] = await prisma.$transaction([
      prisma.cargo.update({
        where: { id },
        data: {
          status: CargoStatus.CLOSED,
          closedById: req.user!.id,
          closedAt,
        },
        include: { owner: { select: ownerSelect } },
      }),
      prisma.cargoArchive.create({
        data: {
          cargoId: existing.id,
          cargoCode: existing.code,
          origin: existing.origin,
          destination: existing.destination,
          cargoType: existing.cargoType,
          description: existing.description,
          truckType: existing.truckType,
          truckTypes: existing.truckTypes.length > 0 ? existing.truckTypes : [existing.truckType],
          weight: existing.weight,
          volume: existing.volume,
          price: existing.price,
          loadingDate: existing.loadingDate,
          phone: existing.phone,
          notes: existing.notes,
          ownerId: existing.ownerId,
          ownerName,
          closedById: req.user!.id,
          closedByName,
          postedAt: existing.createdAt,
          closedAt,
        },
      }),
    ]);

    cancelSpotlightForCargo(closedCargo.id);
    // Edit previously sent Telegram group posts with strikethrough & "❌ YUK YOPILDI"
    void markCargoClosedInGroups(closedCargo);
    // Automatically stop any personal-account broadcast campaigns for this closed cargo
    void stopCampaignsForClosedCargo(closedCargo.id);

    emitEvent(SOCKET_EVENTS.CARGO_CLOSED, {
      id: closedCargo.id,
      code: closedCargo.code,
      closedAt: closedAt.toISOString(),
      closedByName,
      archive: archiveRecord,
    });

    await logAudit({
      actorId: req.user!.id,
      actorName: closedByName,
      action: 'CARGO_CLOSED',
      entityType: 'Cargo',
      entityId: closedCargo.id,
      details: {
        code: closedCargo.code,
        route: `${closedCargo.origin} → ${closedCargo.destination}`,
        ownerName,
      },
      ipAddress: req.ip,
    });

    res.json({ cargo: closedCargo, archive: archiveRecord });
  } catch (err) {
    console.error('[Cargos] Close error:', err);
    res.status(500).json({ error: 'Yukni yopishda xatolik yuz berdi' });
  }
});

// DELETE /api/cargos/:id — Permanently delete cargo (Admin ONLY)
router.delete('/:id', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.cargo.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Yuk topilmadi' });
      return;
    }

    await prisma.$transaction([
      prisma.cargoArchive.deleteMany({ where: { cargoId: id } }),
      prisma.cargo.delete({ where: { id } }),
    ]);

    cancelSpotlightForCargo(existing.id);

    emitEvent(SOCKET_EVENTS.CARGO_CLOSED, {
      id: existing.id,
      code: existing.code,
      deleted: true,
    });

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'CARGO_DELETED',
      entityType: 'Cargo',
      entityId: existing.id,
      details: {
        code: existing.code,
        route: `${existing.origin} → ${existing.destination}`,
      },
      ipAddress: req.ip,
    });

    res.json({ deleted: true, id: existing.id });
  } catch (err) {
    console.error('[Cargos] Delete error:', err);
    res.status(500).json({ error: 'Yukni o‘chirishda xatolik yuz berdi' });
  }
});

// POST /api/cargos/:id/spotlight — Highlight an ACTIVE cargo on Desktop Dashboard for 10s
router.post('/:id/spotlight', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.cargo.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ error: 'Yuk topilmadi' });
      return;
    }

    const isAdmin = req.user!.role === UserRole.ADMIN;
    if (!isAdmin && existing.ownerId !== req.user!.id) {
      res.status(403).json({
        error: 'Siz faqat o‘zingiz joylashtirgan yukni doskada eslata olasiz',
      });
      return;
    }

    if (existing.status !== CargoStatus.ACTIVE) {
      res.status(400).json({
        error: 'Faqat ACTIVE holatdagi yuklarni doskada eslatish mumkin',
      });
      return;
    }

    // 60-second anti-spam rate limit per user
    const cooldown = checkUserSpotlightCooldown(req.user!.id);
    if (!cooldown.allowed) {
      res.status(429).json({
        error: `Iltimos, yana ${cooldown.retryAfterSeconds} soniyadan so‘ng qayta urinib ko‘ring`,
        retryAfterSeconds: cooldown.retryAfterSeconds,
      });
      return;
    }

    const actorName = `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim();
    const result = await requestCargoSpotlight({
      cargoId: existing.id,
      requestedBy: actorName,
    });

    if (result.status === 'started' || result.status === 'queued') {
      markUserSpotlightUsed(req.user!.id);

      await logAudit({
        actorId: req.user!.id,
        actorName,
        action: 'CARGO_SPOTLIGHT_REQUESTED',
        entityType: 'Cargo',
        entityId: existing.id,
        details: {
          code: existing.code,
          route: `${existing.origin} → ${existing.destination}`,
          status: result.status,
          position: result.position,
        },
        ipAddress: req.ip,
      });
    }

    res.json({
      ok: true,
      ...result,
      message:
        result.status === 'started'
          ? 'Yukingiz doskada 20 soniya davomida ko‘rsatilmoqda!'
          : result.status === 'queued'
            ? `So‘rovingiz navbatga qo‘yildi (#${result.position}). Tez orada doskada ko‘rsatiladi!`
            : 'Ushbu yuk allaqachon doskada ko‘rsatilmoqda yoki navbatda turibdi.',
    });
  } catch (err) {
    console.error('[Cargos] Spotlight error:', err);
    res.status(500).json({ error: 'Doskada eslatishda xatolik yuz berdi' });
  }
});

export default router;
