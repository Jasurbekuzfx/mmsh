import { Telegraf, Markup } from 'telegraf';
import { CargoStatus, UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';

let botInstance: Telegraf | null = null;

function buildAppUrl(path: string): string {
  const base = env.miniAppUrl.replace(/\/+$/, '');
  return `${base}${path}`;
}

async function ensureTelegramUser(ctx: {
  from?: {
    id: number;
    first_name: string;
    last_name?: string;
    username?: string;
  };
}) {
  if (!ctx.from) return null;
  const user = await prisma.user.upsert({
    where: { telegramId: String(ctx.from.id) },
    update: {
      firstName: ctx.from.first_name,
      lastName: ctx.from.last_name ?? null,
      username: ctx.from.username ?? undefined,
      lastSeenAt: new Date(),
    },
    create: {
      telegramId: String(ctx.from.id),
      firstName: ctx.from.first_name,
      lastName: ctx.from.last_name ?? null,
      username: ctx.from.username ?? null,
      role: UserRole.USER,
      lastSeenAt: new Date(),
    },
  });
  return user;
}

export function startTelegramBot(): void {
  if (!env.telegramBotToken || env.telegramBotToken.trim().length < 10) {
    console.log(
      '[MMSH BOT] TELEGRAM_BOT_TOKEN sozlanmagan. Bot ishga tushirilmadi (API va Dashboard ishlashda davom etmoqda).'
    );
    return;
  }

  const bot = new Telegraf(env.telegramBotToken);
  botInstance = bot;

  const mainKeyboard = () =>
    Markup.keyboard([
      ['📱 MMSH APP — Web App ochish'],
      ['➕ Yangi yuk joylashtirish', '📦 Mening yuklarim'],
      ['📊 Aktual yuklar soni', '🗂 Arxivni ko‘rish'],
      ['📈 Statistika', '👤 Profil'],
    ]).resize();

  const webAppInlineMenu = () =>
    Markup.inlineKeyboard([
      [Markup.button.webApp('📱 MMSH APP — Bosh sahifa', buildAppUrl('/app'))],
      [
        Markup.button.webApp('➕ Yangi yuk qo‘shish', buildAppUrl('/app/add-cargo')),
        Markup.button.webApp('📦 Mening yuklarim', buildAppUrl('/app/my-cargos')),
      ],
    ]);

  bot.start(async (ctx) => {
    const user = await ensureTelegramUser(ctx);
    if (user?.isBlocked) {
      await ctx.reply('⛔ Hisobingiz administrator tomonidan bloklangan.');
      return;
    }

    const activeCount = await prisma.cargo.count({ where: { status: CargoStatus.ACTIVE } });

    await ctx.reply(
      `🚛 *MMSH BOARD BOT* ga xush kelibsiz, *${ctx.from.first_name}*!\n\n` +
        `_Smart Logistics. Real-Time Control._\n\n` +
        `📌 Hozirgi aktual yuklar: *${activeCount} ta*`,
      {
        parse_mode: 'Markdown',
        ...mainKeyboard(),
      }
    );

    await ctx.reply('📲 *MMSH APP* ni ochish uchun quyidagi tugmalardan birini bosing:', {
      parse_mode: 'Markdown',
      ...webAppInlineMenu(),
    });
  });

  bot.hears('📱 MMSH APP — Web App ochish', async (ctx) => {
    const user = await ensureTelegramUser(ctx);
    if (user?.isBlocked) {
      await ctx.reply('⛔ Hisobingiz bloklangan.');
      return;
    }
    await ctx.reply('📱 *MMSH APP* — ilovani ochish:', {
      parse_mode: 'Markdown',
      ...webAppInlineMenu(),
    });
  });

  bot.hears('➕ Yangi yuk joylashtirish', async (ctx) => {
    const user = await ensureTelegramUser(ctx);
    if (user?.isBlocked) {
      await ctx.reply('⛔ Hisobingiz bloklangan.');
      return;
    }
    await ctx.reply('➕ Yangi yuk joylashtirish formasini oching:', {
      ...Markup.inlineKeyboard([
        [Markup.button.webApp('➕ Yangi yuk qo‘shish', buildAppUrl('/app/add-cargo'))],
      ]),
    });
  });

  bot.hears('📦 Mening yuklarim', async (ctx) => {
    const user = await ensureTelegramUser(ctx);
    if (!user || user.isBlocked) {
      await ctx.reply('⛔ Ruxsat etilmagan.');
      return;
    }
    const myActive = await prisma.cargo.count({
      where: { ownerId: user.id, status: CargoStatus.ACTIVE },
    });
    await ctx.reply(`📦 Sizda hozir *${myActive} ta* faol yuk mavjud:`, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.webApp('📦 Mening yuklarimni ochish', buildAppUrl('/app/my-cargos'))],
      ]),
    });
  });

  bot.hears('📊 Aktual yuklar soni', async (ctx) => {
    const user = await ensureTelegramUser(ctx);
    if (user?.isBlocked) {
      await ctx.reply('⛔ Hisobingiz bloklangan.');
      return;
    }

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [activeCount, todayCount] = await Promise.all([
      prisma.cargo.count({ where: { status: CargoStatus.ACTIVE } }),
      prisma.cargo.count({ where: { createdAt: { gte: startOfDay } } }),
    ]);

    await ctx.reply(
      `📊 *Aktual yuklar holati*\n\n` +
        `🟢 Faol yuklar: *${activeCount} ta*\n` +
        `📅 Bugun qo‘shilgan: *${todayCount} ta*`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.webApp('➕ Yangi yuk qo‘shish', buildAppUrl('/app/add-cargo'))],
        ]),
      }
    );
  });

  bot.hears('🗂 Arxivni ko‘rish', async (ctx) => {
    const user = await ensureTelegramUser(ctx);
    if (!user || user.isBlocked) {
      await ctx.reply('⛔ Ruxsat etilmagan.');
      return;
    }

    const recentArchive = await prisma.cargoArchive.findMany({
      orderBy: { closedAt: 'desc' },
      take: 5,
    });

    if (recentArchive.length === 0) {
      await ctx.reply('🗂 Arxivda hozircha yopilgan yuklar yo‘q.');
      return;
    }

    const lines = recentArchive.map(
      (item, idx) =>
        `${idx + 1}. *${item.cargoCode}* | ${item.origin} → ${item.destination} (${item.truckType}, ${item.weight}${item.price ? `, 💰 ${item.price}` : ''})`
    );

    await ctx.reply(
      `🗂 *So‘nggi yopilgan yuklar (Arxiv):*\n\n${lines.join('\n')}`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.webApp('📂 To‘liq arxivni ochish', buildAppUrl('/app/archive'))],
        ]),
      }
    );
  });

  bot.hears('📈 Statistika', async (ctx) => {
    const user = await ensureTelegramUser(ctx);
    if (!user || user.isBlocked) {
      await ctx.reply('⛔ Ruxsat etilmagan.');
      return;
    }

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [totalActive, totalArchive, todayCount, myActive, myClosed] = await Promise.all([
      prisma.cargo.count({ where: { status: CargoStatus.ACTIVE } }),
      prisma.cargoArchive.count(),
      prisma.cargo.count({ where: { createdAt: { gte: startOfDay } } }),
      prisma.cargo.count({ where: { ownerId: user.id, status: CargoStatus.ACTIVE } }),
      prisma.cargo.count({ where: { ownerId: user.id, status: CargoStatus.CLOSED } }),
    ]);

    await ctx.reply(
      `📈 *MMSH BOARD — Statistika*\n\n` +
        `🌐 *Umumiy tizim:*\n` +
        `• Aktual yuklar: *${totalActive}*\n` +
        `• Bugun qo‘shilgan: *${todayCount}*\n` +
        `• Arxivdagi yuklar: *${totalArchive}*\n\n` +
        `👤 *Sizning natijalaringiz:*\n` +
        `• Faol yuklaringiz: *${myActive}*\n` +
        `• Yopilgan yuklaringiz: *${myClosed}*`,
      { parse_mode: 'Markdown' }
    );
  });

  bot.hears('👤 Profil', async (ctx) => {
    const user = await ensureTelegramUser(ctx);
    if (!user) return;

    await ctx.reply(
      `👤 *Foydalanuvchi profili*\n\n` +
        `• Ism: *${user.firstName} ${user.lastName ?? ''}*\n` +
        `• Username: ${user.username ? '@' + user.username : '—'}\n` +
        `• Telegram ID: \`${user.telegramId}\`\n` +
        `• Rol: *${user.role}*\n` +
        `• Holat: ${user.isBlocked ? '🔴 Bloklangan' : '🟢 Faol'}`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.webApp('👤 Mini App profili', buildAppUrl('/app/profile'))],
        ]),
      }
    );
  });

  bot
    .launch()
    .then(async () => {
      console.log('[MMSH BOT] Telegram bot muvaffaqiyatli ishga tushdi!');
      try {
        await bot.telegram.setChatMenuButton({
          menuButton: {
            type: 'web_app',
            text: 'MMSH APP',
            web_app: { url: buildAppUrl('/app') },
          },
        });
      } catch (e) {
        console.warn('[MMSH BOT] Menu button o‘rnatishda ogohlantirish:', e);
      }
    })
    .catch((err) => {
      console.error('[MMSH BOT] Botni ishga tushirishda xatolik:', err.message);
    });
}

export function getTelegramBot(): Telegraf | null {
  return botInstance;
}

export function stopTelegramBot(): void {
  if (botInstance) {
    botInstance.stop('SIGTERM');
    botInstance = null;
  }
}
