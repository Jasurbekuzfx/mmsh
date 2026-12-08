import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { verifyTelegramInitData } from '../lib/telegramAuth';

export interface AuthRequest extends Request {
  user?: User;
}

interface JwtPayload {
  userId: string;
  role: UserRole;
}

export function signToken(user: Pick<User, 'id' | 'role'>): string {
  return jwt.sign(
    { userId: user.id, role: user.role } as JwtPayload,
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

/**
 * Authenticates either a Bearer JWT (Admin or Telegram session token)
 * or a Telegram WebApp initData header (`x-telegram-init-data`).
 */
export async function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
      const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
      if (!user) {
        res.status(401).json({ error: 'Foydalanuvchi topilmadi' });
        return;
      }
      if (user.isBlocked) {
        res.status(403).json({ error: 'Hisobingiz bloklangan. Administratorga murojaat qiling.' });
        return;
      }
      req.user = user;
      next();
      return;
    }

    const initData = req.headers['x-telegram-init-data'] as string | undefined;
    if (initData) {
      const tgUser = verifyTelegramInitData(initData, env.telegramBotToken);
      if (!tgUser) {
        res.status(401).json({ error: 'Telegram initData tasdiqlanmadi' });
        return;
      }
      const user = await prisma.user.upsert({
        where: { telegramId: String(tgUser.id) },
        update: {
          firstName: tgUser.first_name,
          lastName: tgUser.last_name ?? null,
          username: tgUser.username ?? undefined,
          lastSeenAt: new Date(),
        },
        create: {
          telegramId: String(tgUser.id),
          firstName: tgUser.first_name,
          lastName: tgUser.last_name ?? null,
          username: tgUser.username ?? null,
          role: UserRole.USER,
          lastSeenAt: new Date(),
        },
      });
      if (user.isBlocked) {
        res.status(403).json({ error: 'Hisobingiz bloklangan.' });
        return;
      }
      req.user = user;
      next();
      return;
    }

    res.status(401).json({ error: 'Avtorizatsiya talab qilinadi' });
  } catch {
    res.status(401).json({ error: 'Sessiya yaroqsiz yoki muddati tugagan' });
  }
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Avtorizatsiya talab qilinadi' });
    return;
  }
  if (req.user.role !== UserRole.ADMIN) {
    res.status(403).json({ error: 'Faqat administratorlar uchun ruxsat etilgan' });
    return;
  }
  next();
}
