import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { verifyTelegramInitData } from '../lib/telegramAuth';
import { authenticate, AuthRequest, signToken } from '../middleware/auth';
import { logAudit } from '../lib/audit';

const router = Router();

const adminLoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

// POST /api/auth/admin/login — Desktop Admin Panel Login
router.post('/admin/login', async (req: Request, res: Response) => {
  try {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Login va parol kiritilishi shart' });
      return;
    }

    const { username, password } = parsed.data;
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || user.role !== UserRole.ADMIN || !user.passwordHash) {
      res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
      return;
    }

    if (user.isBlocked) {
      res.status(403).json({ error: 'Ushbu hisob bloklangan' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastSeenAt: new Date() },
    });

    const token = signToken(user);

    await logAudit({
      actorId: user.id,
      actorName: `${user.firstName} ${user.lastName ?? ''}`.trim(),
      action: 'ADMIN_LOGIN',
      entityType: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        role: user.role,
        canPostCargo: user.role === UserRole.ADMIN ? true : user.canPostCargo,
      },
    });
  } catch (err) {
    console.error('[Auth] Admin login error:', err);
    res.status(500).json({ error: 'Server xatoligi' });
  }
});

// POST /api/auth/telegram — Telegram Mini App Authentication
router.post('/telegram', async (req: Request, res: Response) => {
  try {
    const { initData, devTelegramId } = req.body as {
      initData?: string;
      devTelegramId?: string;
    };

    let telegramId: string;
    let firstName: string;
    let lastName: string | null = null;
    let username: string | null = null;

    if (initData) {
      const verified = verifyTelegramInitData(initData, env.telegramBotToken);
      if (!verified) {
        res.status(401).json({ error: 'Telegram initData tekshiruvdan o‘tmadi' });
        return;
      }
      telegramId = String(verified.id);
      firstName = verified.first_name;
      lastName = verified.last_name ?? null;
      username = verified.username ?? null;
    } else if (env.allowDevTelegramAuth) {
      // Development fallback when opening /app outside Telegram
      const targetTgId = devTelegramId || '100001';
      const existing = await prisma.user.findUnique({ where: { telegramId: targetTgId } });
      if (existing) {
        if (existing.isBlocked) {
          res.status(403).json({ error: 'Hisobingiz bloklangan' });
          return;
        }
        const token = signToken(existing);
        res.json({
          token,
          devMode: true,
          user: {
            id: existing.id,
            telegramId: existing.telegramId,
            username: existing.username,
            firstName: existing.firstName,
            lastName: existing.lastName,
            phone: existing.phone,
            role: existing.role,
            canPostCargo: existing.role === UserRole.ADMIN ? true : existing.canPostCargo,
          },
        });
        return;
      }
      telegramId = targetTgId;
      firstName = 'Dispetcher';
      lastName = 'Demo';
      username = `demo_${targetTgId}`;
    } else {
      res.status(401).json({ error: 'Telegram orqali kirish talab qilinadi' });
      return;
    }

    const user = await prisma.user.upsert({
      where: { telegramId },
      update: {
        firstName,
        lastName,
        username: username ?? undefined,
        lastSeenAt: new Date(),
      },
      create: {
        telegramId,
        firstName,
        lastName,
        username,
        role: UserRole.USER,
        lastSeenAt: new Date(),
      },
    });

    if (user.isBlocked) {
      res.status(403).json({ error: 'Hisobingiz bloklangan. Administratorga murojaat qiling.' });
      return;
    }

    const token = signToken(user);

    res.json({
      token,
      user: {
        id: user.id,
        telegramId: user.telegramId,
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        role: user.role,
        canPostCargo: user.role === UserRole.ADMIN ? true : user.canPostCargo,
      },
    });
  } catch (err) {
    console.error('[Auth] Telegram auth error:', err);
    res.status(500).json({ error: 'Telegram autentifikatsiya xatoligi' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req: AuthRequest, res: Response) => {
  const user = req.user!;
  const [myActive, myClosed, totalActive, todayCount] = await Promise.all([
    prisma.cargo.count({ where: { ownerId: user.id, status: 'ACTIVE' } }),
    prisma.cargo.count({ where: { ownerId: user.id, status: 'CLOSED' } }),
    prisma.cargo.count({ where: { status: 'ACTIVE' } }),
    prisma.cargo.count({
      where: {
        createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      },
    }),
  ]);

  res.json({
    user: {
      id: user.id,
      telegramId: user.telegramId,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      role: user.role,
      canPostCargo: user.role === UserRole.ADMIN ? true : user.canPostCargo,
      createdAt: user.createdAt,
    },
    stats: {
      myActive,
      myClosed,
      totalActive,
      todayCount,
    },
  });
});

export default router;
