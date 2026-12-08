import { Router, Response } from 'express';
import * as XLSX from 'xlsx';
import { TruckType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { authenticate, AuthRequest, requireAdmin } from '../middleware/auth';
import { logAudit } from '../lib/audit';

const router = Router();

// GET /api/archive — Searchable & filterable archive list
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { search, truckType, fromDate, toDate, onlyMine } = req.query as {
      search?: string;
      truckType?: string;
      fromDate?: string;
      toDate?: string;
      onlyMine?: string;
    };

    const where: Record<string, unknown> = {};

    if (onlyMine === 'true') {
      where.ownerId = req.user!.id;
    }

    if (truckType && Object.values(TruckType).includes(truckType as TruckType)) {
      where.truckType = truckType as TruckType;
    }

    if (fromDate || toDate) {
      const closedAt: Record<string, Date> = {};
      if (fromDate) closedAt.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        closedAt.lte = end;
      }
      where.closedAt = closedAt;
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { cargoCode: { contains: q, mode: 'insensitive' } },
        { origin: { contains: q, mode: 'insensitive' } },
        { destination: { contains: q, mode: 'insensitive' } },
        { cargoType: { contains: q, mode: 'insensitive' } },
        { ownerName: { contains: q, mode: 'insensitive' } },
        { closedByName: { contains: q, mode: 'insensitive' } },
      ];
    }

    const items = await prisma.cargoArchive.findMany({
      where,
      orderBy: { closedAt: 'desc' },
      take: 500,
    });

    res.json({ items, total: items.length });
  } catch (err) {
    console.error('[Archive] List error:', err);
    res.status(500).json({ error: 'Arxivni yuklashda xatolik' });
  }
});

// GET /api/archive/export — Excel (.xlsx) Export (Admin only)
router.get('/export', authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { search, truckType, fromDate, toDate } = req.query as {
      search?: string;
      truckType?: string;
      fromDate?: string;
      toDate?: string;
    };

    const where: Record<string, unknown> = {};
    if (truckType && Object.values(TruckType).includes(truckType as TruckType)) {
      where.truckType = truckType as TruckType;
    }
    if (fromDate || toDate) {
      const closedAt: Record<string, Date> = {};
      if (fromDate) closedAt.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        closedAt.lte = end;
      }
      where.closedAt = closedAt;
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { cargoCode: { contains: q, mode: 'insensitive' } },
        { origin: { contains: q, mode: 'insensitive' } },
        { destination: { contains: q, mode: 'insensitive' } },
        { cargoType: { contains: q, mode: 'insensitive' } },
        { ownerName: { contains: q, mode: 'insensitive' } },
      ];
    }

    const items = await prisma.cargoArchive.findMany({
      where,
      orderBy: { closedAt: 'desc' },
    });

    const rows = items.map((item) => ({
      'Yuk ID': item.cargoCode,
      'Qayerdan': item.origin,
      'Qayerga': item.destination,
      'Yuk turi': item.cargoType,
      'Mashina turi': item.truckType,
      'Og‘irligi': item.weight,
      'Hajmi': item.volume,
      'Telefon': item.phone,
      'Joylashtirgan': item.ownerName,
      'Yopgan': item.closedByName,
      'Joylashtirilgan vaqt': new Date(item.postedAt).toLocaleString('uz-UZ'),
      'Yopilgan vaqt': new Date(item.closedAt).toLocaleString('uz-UZ'),
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'MMSH Arxiv');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    await logAudit({
      actorId: req.user!.id,
      actorName: `${req.user!.firstName} ${req.user!.lastName ?? ''}`.trim(),
      action: 'ARCHIVE_EXPORTED',
      entityType: 'CargoArchive',
      details: { count: items.length },
      ipAddress: req.ip,
    });

    const filename = `mmsh-arxiv-${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    console.error('[Archive] Export error:', err);
    res.status(500).json({ error: 'Excel eksport qilishda xatolik' });
  }
});

export default router;
