import { TelegramMessageStatus, TruckType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { getTelegramBot } from '../bot/telegramBot';

export interface PostableCargo {
  id: string;
  code: string;
  origin: string;
  destination: string;
  cargoType: string;
  description?: string | null;
  truckType: TruckType | string;
  truckTypes?: Array<TruckType | string> | null;
  weight: string;
  volume?: string | null;
  price?: string | null;
  loadingDate: Date | string;
  phone: string;
  owner?: {
    username?: string | null;
    telegramId?: string | null;
  } | null;
}

const CITY_FLAGS: Array<[RegExp, string]> = [
  [/toshkent|ташкент|samarqand|самарканд|buxoro|бухара|andijon|андижан|farg|ферган|qo.?qon|коканд|namangan|наманган|navoi|навои|xorazm|хорезм|urganch|ургенч|jizzax|джизак|qarshi|карши|termiz|термез|nukus|нукус|o.?zbek|узбекист/i, '🇺🇿'],
  [/moskva|москва|kazan|казань|novosibirsk|новосибирск|piter|петербург|ekaterin|екатерин|samara|самара|krasnodar|краснодар|chelyab|челяб|ufa|уфа|rostov|ростов|rossiya|россия/i, '🇷🇺'],
  [/almat|алмат|astana|астана|shymkent|шымкент|chimkent|чимкент|qozog|казахст|aktau|актау|atyrau|атырау|karagand|караганд/i, '🇰🇿'],
  [/istanbul|istambul|стамбул|anqara|анкара|izmir|измир|turkiya|турция|bursa|бурса/i, '🇹🇷'],
  [/bishkek|бишкек|osh|ош|qirg|киргиз|кыргыз/i, '🇰🇬'],
  [/dushanbe|душанбе|xujand|худжанд|tojik|таджик/i, '🇹🇯'],
  [/ashxobod|ашхабад|turkman|туркмен/i, '🇹🇲'],
  [/baku|баку|ozarbayj|азербайдж/i, '🇦🇿'],
  [/minsk|минск|belarus|беларус/i, '🇧🇾'],
  [/xitoy|китай|urumchi|урумчи|pekin|пекин|shanhai|шанхай|guangzhou/i, '🇨🇳'],
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function withFlag(city: string): string {
  const clean = city.trim();
  for (const [regex, flag] of CITY_FLAGS) {
    if (regex.test(clean)) {
      return `${escapeHtml(clean)} ${flag}`;
    }
  }
  return escapeHtml(clean);
}

function formatDateDDMMYYYY(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

function formatTruckLabel(truckType: string): string {
  switch (truckType) {
    case 'TENT':
      return 'TENT';
    case 'REF':
      return 'REF';
    case 'MEGA':
      return 'MEGA';
    case 'CONTAINER':
      return 'CONTAINER';
    default:
      return truckType;
  }
}

function formatCargoTrucks(cargo: PostableCargo): string {
  const list =
    cargo.truckTypes && cargo.truckTypes.length > 0
      ? cargo.truckTypes
      : cargo.truckType
        ? [cargo.truckType]
        : [];
  return list.map((t) => formatTruckLabel(String(t))).join(' / ');
}

function buildContactButtonUrl(cargo: PostableCargo): string | null {
  const digits = (cargo.phone || '').replace(/[^\d+]/g, '');
  if (digits.length >= 9) {
    const normalized = digits.startsWith('+') ? digits : `+${digits}`;
    // Telegram accepts https://t.me/+998... as a valid inline URL button (unlike tel:, which Telegram API rejects)
    return `https://t.me/${normalized}`;
  }
  if (cargo.owner?.username) {
    return `https://t.me/${cargo.owner.username.replace(/^@/, '')}`;
  }
  return null;
}

/**
 * Formats the active cargo announcement in Telegram HTML.
 * Only non-empty fields are included.
 */
export function formatActiveCargoHtml(cargo: PostableCargo): string {
  const lines: string[] = [
    '🚛 <b>YANGI YUK BOR!</b>',
    '',
    '━━━━━━━━━━━━━━━━',
    `📍 <b>Yo‘nalish:</b> ${withFlag(cargo.origin)} ➜ ${withFlag(cargo.destination)}`,
  ];

  if (cargo.cargoType?.trim()) {
    lines.push(`📦 <b>Yuk turi:</b> ${escapeHtml(cargo.cargoType.trim())}`);
  }
  if (cargo.weight?.trim()) {
    lines.push(`⚖️ <b>Og‘irligi:</b> ${escapeHtml(cargo.weight.trim())}`);
  }
  if (cargo.price?.trim()) {
    lines.push(`💰 <b>Narxi:</b> ${escapeHtml(cargo.price.trim())}`);
  }
  const truckLabel = formatCargoTrucks(cargo);
  if (truckLabel) {
    lines.push(`🚚 <b>Mashina turi:</b> ${escapeHtml(truckLabel)}`);
  }
  const dateStr = formatDateDDMMYYYY(cargo.loadingDate);
  if (dateStr) {
    lines.push(`📅 <b>Yuklash sanasi:</b> ${dateStr}`);
  }
  if (cargo.phone?.trim()) {
    lines.push(`📞 <b>Aloqa:</b> ${escapeHtml(cargo.phone.trim())}`);
  }
  if (cargo.code?.trim()) {
    lines.push(`🆔 <b>Yuk ID:</b> #${escapeHtml(cargo.code.trim())}`);
  }

  lines.push('━━━━━━━━━━━━━━━━', '', '📲 MMSH BOARD orqali joylashtirildi.');
  return lines.join('\n');
}

/**
 * Formats the closed cargo announcement in Telegram HTML with strikethrough (<s>...</s>).
 */
export function formatClosedCargoHtml(cargo: PostableCargo): string {
  const lines: string[] = [
    '❌ <b>YUK YOPILDI</b>',
    '',
    '<s>🚛 YANGI YUK BOR!</s>',
    `<s>📍 ${withFlag(cargo.origin)} ➜ ${withFlag(cargo.destination)}</s>`,
  ];

  if (cargo.cargoType?.trim()) {
    lines.push(`<s>📦 Yuk turi: ${escapeHtml(cargo.cargoType.trim())}</s>`);
  }
  if (cargo.weight?.trim()) {
    lines.push(`<s>⚖️ Og‘irligi: ${escapeHtml(cargo.weight.trim())}</s>`);
  }
  if (cargo.price?.trim()) {
    lines.push(`<s>💰 Narxi: ${escapeHtml(cargo.price.trim())}</s>`);
  }
  const truckLabel = formatCargoTrucks(cargo);
  if (truckLabel) {
    lines.push(`<s>🚚 Mashina turi: ${escapeHtml(truckLabel)}</s>`);
  }
  if (cargo.phone?.trim()) {
    lines.push(`<s>📞 Aloqa: ${escapeHtml(cargo.phone.trim())}</s>`);
  }
  if (cargo.code?.trim()) {
    lines.push(`<s>🆔 Yuk ID: #${escapeHtml(cargo.code.trim())}</s>`);
  }

  return lines.join('\n');
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      // Do not retry permanent Telegram 4xx permission/bad-request errors (except 429 rate-limit)
      const errCode = (err as { response?: { error_code?: number } })?.response?.error_code;
      if (errCode && errCode >= 400 && errCode < 500 && errCode !== 429) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

function extractTelegramError(err: unknown): string {
  const tgDesc = (err as { response?: { description?: string } })?.response?.description;
  if (tgDesc) return tgDesc;
  if (err instanceof Error) return err.message;
  return 'Noma‘lum Telegram xatoligi';
}

/**
 * Automatically posts a newly created cargo to all ADMIN-selected active Telegram groups.
 * Strictly deduplicated per (cargoId, chatId) via unique DB constraint.
 * Per-group fault isolated: one group's error never stops posting to other groups.
 */
export async function postCargoToActiveGroups(cargo: PostableCargo): Promise<void> {
  const bot = getTelegramBot();
  if (!bot) {
    return;
  }

  const groups = await prisma.telegramGroup.findMany({
    where: { isActive: true, autoPostEnabled: true },
  });

  if (groups.length === 0) return;

  const htmlText = formatActiveCargoHtml(cargo);
  const contactUrl = buildContactButtonUrl(cargo);
  const replyMarkup = contactUrl
    ? { inline_keyboard: [[{ text: '📞 Bog‘lanish', url: contactUrl }]] }
    : undefined;

  await Promise.allSettled(
    groups.map(async (group) => {
      // Deduplication check: create PENDING record first; if (cargoId, chatId) already exists, skip!
      let recordId: string;
      try {
        const created = await prisma.cargoTelegramMessage.create({
          data: {
            cargoId: cargo.id,
            groupId: group.id,
            chatId: group.chatId,
            status: TelegramMessageStatus.PENDING,
          },
          select: { id: true },
        });
        recordId = created.id;
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'P2002') {
          // Already posted or in progress for this group — do not duplicate
          return;
        }
        throw err;
      }

      try {
        const sentMsg = await withRetry(() =>
          bot.telegram.sendMessage(group.chatId, htmlText, {
            parse_mode: 'HTML',
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          })
        );

        await prisma.cargoTelegramMessage.update({
          where: { id: recordId },
          data: {
            messageId: sentMsg.message_id,
            status: TelegramMessageStatus.SENT,
            sentAt: new Date(),
            lastError: null,
          },
        });
      } catch (err) {
        const errorMsg = extractTelegramError(err);
        console.error(
          `[TelegramGroup] Failed to post cargo ${cargo.code} to ${group.name} (${group.chatId}):`,
          errorMsg
        );
        await prisma.cargoTelegramMessage.update({
          where: { id: recordId },
          data: {
            status: TelegramMessageStatus.FAILED,
            lastError: errorMsg,
          },
        });
      }
    })
  );
}

/**
 * Edits all previously sent Telegram group messages for a closed cargo:
 * adds "❌ YUK YOPILDI", strikes through the original text, and removes the inline contact button.
 * Never sends a new message and never deletes the old message.
 */
export async function markCargoClosedInGroups(cargo: PostableCargo): Promise<void> {
  const bot = getTelegramBot();
  if (!bot) return;

  // Only edit messages that were successfully SENT and are NOT already CLOSED
  const sentMessages = await prisma.cargoTelegramMessage.findMany({
    where: {
      cargoId: cargo.id,
      status: TelegramMessageStatus.SENT,
      messageId: { not: null },
    },
  });

  if (sentMessages.length === 0) return;

  const closedHtml = formatClosedCargoHtml(cargo);

  await Promise.allSettled(
    sentMessages.map(async (record) => {
      if (!record.messageId) return;

      try {
        await withRetry(() =>
          bot.telegram.editMessageText(
            record.chatId,
            record.messageId!,
            undefined,
            closedHtml,
            {
              parse_mode: 'HTML',
              reply_markup: { inline_keyboard: [] },
            }
          )
        );

        await prisma.cargoTelegramMessage.update({
          where: { id: record.id },
          data: {
            status: TelegramMessageStatus.CLOSED,
            closedAt: new Date(),
            lastError: null,
          },
        });
      } catch (err) {
        const errorMsg = extractTelegramError(err);
        // If Telegram says "message is not modified", treat as already closed
        if (errorMsg.toLowerCase().includes('message is not modified')) {
          await prisma.cargoTelegramMessage.update({
            where: { id: record.id },
            data: {
              status: TelegramMessageStatus.CLOSED,
              closedAt: new Date(),
              lastError: null,
            },
          });
          return;
        }
        console.error(
          `[TelegramGroup] Failed to edit closed cargo ${cargo.code} in ${record.chatId} (msg ${record.messageId}):`,
          errorMsg
        );
        await prisma.cargoTelegramMessage.update({
          where: { id: record.id },
          data: {
            lastError: `Tahrirlash xatosi: ${errorMsg}`,
          },
        });
      }
    })
  );
}

/**
 * Sends a test message to verify the existing bot can post & edit in a configured group.
 */
export async function testTelegramGroup(groupId: string): Promise<{
  ok: boolean;
  messageId?: number;
  error?: string;
}> {
  const bot = getTelegramBot();
  if (!bot) {
    return { ok: false, error: 'Telegram bot ishga tushmagan (TELEGRAM_BOT_TOKEN tekshiring)' };
  }

  const group = await prisma.telegramGroup.findUnique({ where: { id: groupId } });
  if (!group) {
    return { ok: false, error: 'Guruh topilmadi' };
  }

  try {
    const sent = await bot.telegram.sendMessage(
      group.chatId,
      '✅ <b>MMSH BOARD — Test xabar</b>\n\nBot ushbu guruhga avtomatik yuk e‘lonlarini yuborish va tahrirlash uchun tayyor!',
      { parse_mode: 'HTML' }
    );

    await prisma.telegramGroup.update({
      where: { id: group.id },
      data: {
        lastTestAt: new Date(),
        lastTestStatus: 'OK',
        lastError: null,
      },
    });

    return { ok: true, messageId: sent.message_id };
  } catch (err) {
    const errorMsg = extractTelegramError(err);
    await prisma.telegramGroup.update({
      where: { id: group.id },
      data: {
        lastTestAt: new Date(),
        lastTestStatus: 'FAILED',
        lastError: errorMsg,
      },
    });
    return { ok: false, error: errorMsg };
  }
}
