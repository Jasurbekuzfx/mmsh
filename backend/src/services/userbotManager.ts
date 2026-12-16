import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { computeCheck } from 'telegram/Password';
import { Logger, LogLevel } from 'telegram/extensions/Logger';
import { DispatcherAccountStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { decryptString, encryptString } from '../lib/crypto';

interface PendingLogin {
  client: TelegramClient;
  phone: string;
  phoneCodeHash: string;
  expiresAt: number;
}

const pendingLogins = new Map<string, PendingLogin>();
const activeClients = new Map<string, TelegramClient>();

function assertApiCredentials(): { apiId: number; apiHash: string } {
  if (!env.telegramApiId || !env.telegramApiHash) {
    throw new Error(
      'Serverda TELEGRAM_API_ID va TELEGRAM_API_HASH sozlanmagan (my.telegram.org dan olib Render env ga qo‘shing).'
    );
  }
  return { apiId: env.telegramApiId, apiHash: env.telegramApiHash };
}

function createSilentClient(sessionString = ''): TelegramClient {
  const { apiId, apiHash } = assertApiCredentials();
  const baseLogger = new Logger(LogLevel.NONE);
  return new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
    connectionRetries: 3,
    autoReconnect: true,
    baseLogger,
  });
}

function normalizePhone(raw: string): string {
  const cleaned = raw.replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

export function extractGramError(err: unknown): string {
  const e = err as { errorMessage?: string; message?: string };
  if (e?.errorMessage) return e.errorMessage;
  if (e?.message) return e.message;
  return String(err || 'Noma‘lum Telegram xatoligi');
}

async function cleanupPendingLogin(userId: string): Promise<void> {
  const existing = pendingLogins.get(userId);
  if (existing) {
    pendingLogins.delete(userId);
    try {
      await existing.client.disconnect();
    } catch {
      // ignore
    }
  }
}

export async function sendTelegramLoginCode(
  userId: string,
  rawPhone: string
): Promise<{ phone: string }> {
  const { apiId, apiHash } = assertApiCredentials();
  const phone = normalizePhone(rawPhone);
  if (phone.length < 10) {
    throw new Error('Telefon raqamini to‘liq kiriting (masalan: +998901234567)');
  }

  await cleanupPendingLogin(userId);

  const client = createSilentClient('');
  try {
    await client.connect();
    const res = await client.sendCode({ apiId, apiHash }, phone);
    pendingLogins.set(userId, {
      client,
      phone,
      phoneCodeHash: res.phoneCodeHash,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    return { phone };
  } catch (err) {
    try {
      await client.disconnect();
    } catch {
      // ignore
    }
    const msg = extractGramError(err);
    if (msg.includes('PHONE_NUMBER_INVALID')) {
      throw new Error('Telefon raqami noto‘g‘ri kiritilgan');
    }
    if (msg.includes('FLOOD_WAIT')) {
      throw new Error(`Telegram vaqtincha cheklov qo‘ydi: ${msg}`);
    }
    throw new Error(`Kod yuborishda xatolik: ${msg}`);
  }
}

export async function verifyTelegramLoginCode(
  userId: string,
  code?: string,
  password?: string
): Promise<
  | { needsPassword: true }
  | {
      needsPassword: false;
      account: {
        id: string;
        phone: string;
        username: string | null;
        firstName: string | null;
        status: DispatcherAccountStatus;
      };
    }
> {
  const pending = pendingLogins.get(userId);
  if (!pending || Date.now() > pending.expiresAt) {
    await cleanupPendingLogin(userId);
    throw new Error('Kirish sessiyasi eskirgan. Telefon raqamini qayta yuboring.');
  }

  const { client, phone, phoneCodeHash } = pending;

  try {
    if (password && password.trim()) {
      const passwordInfo = await client.invoke(new Api.account.GetPassword());
      const passwordCheck = await computeCheck(passwordInfo, password.trim());
      await client.invoke(new Api.auth.CheckPassword({ password: passwordCheck }));
    } else {
      const cleanCode = (code || '').replace(/\s+/g, '');
      if (!cleanCode) {
        throw new Error('Telegramdan kelgan tasdiqlash kodini kiriting');
      }
      try {
        await client.invoke(
          new Api.auth.SignIn({
            phoneNumber: phone,
            phoneCodeHash,
            phoneCode: cleanCode,
          })
        );
      } catch (signInErr) {
        const errMsg = extractGramError(signInErr);
        if (errMsg.includes('SESSION_PASSWORD_NEEDED')) {
          return { needsPassword: true };
        }
        throw signInErr;
      }
    }

    const me = (await client.getMe()) as Api.User;
    const sessionStr = (client.session as StringSession).save() || '';
    if (!sessionStr) {
      throw new Error('Telegram sessiyasini saqlab bo‘lmadi');
    }

    const encryptedSession = encryptString(sessionStr);
    const saved = await prisma.dispatcherTelegramAccount.upsert({
      where: { userId },
      update: {
        phone,
        telegramUserId: me?.id ? String(me.id) : null,
        username: me?.username || null,
        firstName: [me?.firstName, me?.lastName].filter(Boolean).join(' ').trim() || null,
        encryptedSession,
        status: DispatcherAccountStatus.CONNECTED,
        floodWaitUntil: null,
        lastError: null,
      },
      create: {
        userId,
        phone,
        telegramUserId: me?.id ? String(me.id) : null,
        username: me?.username || null,
        firstName: [me?.firstName, me?.lastName].filter(Boolean).join(' ').trim() || null,
        encryptedSession,
        status: DispatcherAccountStatus.CONNECTED,
      },
    });

    pendingLogins.delete(userId);
    const prevActive = activeClients.get(userId);
    if (prevActive && prevActive !== client) {
      try {
        await prevActive.disconnect();
      } catch {
        // ignore
      }
    }
    activeClients.set(userId, client);

    return {
      needsPassword: false,
      account: {
        id: saved.id,
        phone: saved.phone,
        username: saved.username,
        firstName: saved.firstName,
        status: saved.status,
      },
    };
  } catch (err) {
    const msg = extractGramError(err);
    if (msg.includes('PHONE_CODE_INVALID')) {
      throw new Error('Tasdiqlash kodi noto‘g‘ri');
    }
    if (msg.includes('PHONE_CODE_EXPIRED')) {
      await cleanupPendingLogin(userId);
      throw new Error('Kod muddati tugagan. Yangi kod so‘rang.');
    }
    if (msg.includes('PASSWORD_HASH_INVALID')) {
      throw new Error('2FA (bulutli) parol noto‘g‘ri');
    }
    throw new Error(`Tasdiqlashda xatolik: ${msg}`);
  }
}

export async function getConnectedUserbotClient(userId: string): Promise<TelegramClient> {
  const existing = activeClients.get(userId);
  if (existing && existing.connected) {
    return existing;
  }

  const account = await prisma.dispatcherTelegramAccount.findUnique({ where: { userId } });
  if (!account || account.status === DispatcherAccountStatus.DISCONNECTED || !account.encryptedSession) {
    throw new Error('Telegram akkauntingiz ulanmagan');
  }

  const sessionStr = decryptString(account.encryptedSession);
  const client = createSilentClient(sessionStr);

  try {
    await client.connect();
    const authorized = await client.checkAuthorization();
    if (!authorized) {
      await prisma.dispatcherTelegramAccount.update({
        where: { id: account.id },
        data: {
          status: DispatcherAccountStatus.EXPIRED,
          lastError: 'Telegram sessiyasi bekor qilingan. Qayta ulaning.',
        },
      });
      await client.disconnect();
      throw new Error('Telegram sessiyasi tugagan. Qayta ulaning.');
    }
    activeClients.set(userId, client);
    return client;
  } catch (err) {
    const msg = extractGramError(err);
    if (msg.includes('AUTH_KEY_UNREGISTERED') || msg.includes('SESSION_REVOKED')) {
      await prisma.dispatcherTelegramAccount.update({
        where: { id: account.id },
        data: {
          status: DispatcherAccountStatus.EXPIRED,
          lastError: 'Telegram sessiyasi bekor qilingan. Qayta ulaning.',
        },
      });
    }
    throw err;
  }
}

export async function disconnectUserbotAccount(userId: string): Promise<void> {
  await cleanupPendingLogin(userId);

  const active = activeClients.get(userId);
  if (active) {
    activeClients.delete(userId);
    try {
      await active.disconnect();
    } catch {
      // ignore
    }
  }

  const account = await prisma.dispatcherTelegramAccount.findUnique({ where: { userId } });
  if (account) {
    await prisma.dispatcherTelegramAccount.delete({ where: { id: account.id } });
  }
}

export async function syncDispatcherGroups(userId: string): Promise<{
  total: number;
  writable: number;
}> {
  const account = await prisma.dispatcherTelegramAccount.findUnique({ where: { userId } });
  if (!account) {
    throw new Error('Avval Telegram akkauntingizni ulang');
  }

  const client = await getConnectedUserbotClient(userId);
  const dialogs = await client.getDialogs({ limit: 300 });

  const writableChatIds: string[] = [];
  let totalGroupsScanned = 0;

  for (const dialog of dialogs) {
    if (!dialog.isGroup && !dialog.isChannel) continue;

    const entity = dialog.entity as
      | (Api.Chat & {
          defaultBannedRights?: Api.ChatBannedRights;
          left?: boolean;
          kicked?: boolean;
          deactivated?: boolean;
        })
      | (Api.Channel & {
          broadcast?: boolean;
          megagroup?: boolean;
          username?: string;
          accessHash?: { toString(): string };
          defaultBannedRights?: Api.ChatBannedRights;
          bannedRights?: Api.ChatBannedRights;
          adminRights?: Api.ChatAdminRights;
          left?: boolean;
          restricted?: boolean;
        })
      | undefined;

    if (!entity) continue;

    const isChannelObj = entity instanceof Api.Channel;
    const isBroadcast = isChannelObj && Boolean(entity.broadcast);

    // Kanallarni chiqarib tashlash — faqat haqiqiy guruhlar va superguruhlar qoladi
    if (isBroadcast) continue;
    if (isChannelObj && !entity.megagroup) continue;

    totalGroupsScanned += 1;

    // Faqat xabar yuborish (tarqatish) mumkin bo'lgan guruhlarni ajratish
    let canSend = true;
    const hasAdminPost = isChannelObj && Boolean(entity.adminRights?.postMessages || entity.adminRights);
    if (entity.defaultBannedRights?.sendMessages && !hasAdminPost) {
      canSend = false;
    }
    if (isChannelObj && entity.bannedRights?.sendMessages) {
      canSend = false;
    }
    if ('left' in entity && entity.left) canSend = false;
    if ('kicked' in entity && entity.kicked) canSend = false;
    if ('deactivated' in entity && entity.deactivated) canSend = false;
    if ('restricted' in entity && entity.restricted) canSend = false;

    if (!canSend) continue;

    const chatId = String(dialog.id);
    const title = (dialog.title || dialog.name || chatId).trim();
    const chatType = isChannelObj ? 'supergroup' : 'group';
    const username = isChannelObj && entity.username ? entity.username : null;
    const accessHash =
      isChannelObj && entity.accessHash ? entity.accessHash.toString() : null;

    writableChatIds.push(chatId);

    await prisma.dispatcherGroup.upsert({
      where: { accountId_chatId: { accountId: account.id, chatId } },
      update: {
        title,
        username,
        accessHash,
        chatType,
        canSend: true,
      },
      create: {
        accountId: account.id,
        chatId,
        title,
        username,
        accessHash,
        chatType,
        canSend: true,
        isEnabled: false,
        autoDeleteOld: true,
      },
    });
  }

  // Eski kanallar, chiqib ketilgan yoki yozib bo'lmaydigan guruhlarni bazadan tozalash
  await prisma.dispatcherGroup.deleteMany({
    where: {
      accountId: account.id,
      chatId: { notIn: writableChatIds },
    },
  });

  return { total: totalGroupsScanned, writable: writableChatIds.length };
}

export async function disconnectAllUserbots(): Promise<void> {
  for (const [, pending] of pendingLogins) {
    try {
      await pending.client.disconnect();
    } catch {
      // ignore
    }
  }
  pendingLogins.clear();

  for (const [, client] of activeClients) {
    try {
      await client.disconnect();
    } catch {
      // ignore
    }
  }
  activeClients.clear();
}
