import {
  BroadcastCampaignStatus,
  BroadcastDeliveryStatus,
  DispatcherAccountStatus,
  TruckType,
} from '@prisma/client';
import { prisma } from '../lib/prisma';
import { getTelegramBot } from '../bot/telegramBot';
import { extractGramError, getConnectedUserbotClient } from './userbotManager';

interface WorkerState {
  campaignId: string;
  stopRequested: boolean;
  running: boolean;
}

const activeWorkers = new Map<string, WorkerState>();

const CITY_FLAGS: Array<[RegExp, string]> = [
  [/toshkent|ташкент|samarqand|самарканд|buxoro|бухара|andijon|андижан|farg|ферган|qo.?qon|коканд|namangan|наманган|navoi|навои|xorazm|хорезм|urganch|ургенч|jizzax|джизак|qarshi|карши|termiz|термез|nukus|нукус|o.?zbek|узбекист/i, '🇺🇿'],
  [/moskva|москва|kazan|казань|novosibirsk|новосибирск|piter|петербург|ekaterin|екатерин|samara|самара|krasnodar|краснодар|chelyab|челяб|ufa|уфа|rostov|ростов|rossiya|россия/i, '🇷🇺'],
  [/almat|алмат|astana|астана|shymkent|шымкент|chimkent|чимkent|qozog|казахст|aktau|актау|atyrau|атырау|karagand|караганд/i, '🇰🇿'],
  [/istanbul|istambul|стамбул|anqara|анкара|izmir|измир|turkiya|турция|bursa|бурса/i, '🇹🇷'],
  [/bishkek|бишкек|osh|ош|qirg|киргиз|кыргыз/i, '🇰🇬'],
  [/dushanbe|душанбе|xujand|худжанд|tojik|таджик/i, '🇹🇯'],
  [/ashxobod|ашхабад|turkman|туркмен/i, '🇹🇲'],
  [/minsk|минск|belarus|беларус/i, '🇧🇾'],
  [/xitoy|китай|urumchi|урумчи|pekin|пекин|shanhai|шанхай|guangzhou/i, '🇨🇳'],
];

function withFlag(city: string): string {
  const clean = city.trim();
  for (const [regex, flag] of CITY_FLAGS) {
    if (regex.test(clean)) return `${clean} ${flag}`;
  }
  return clean;
}

function formatDateDDMMYYYY(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

export function formatCargoBroadcastText(cargo: {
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
  loadingDate: Date;
  phone: string;
}): string {
  const trucks =
    cargo.truckTypes && cargo.truckTypes.length > 0
      ? cargo.truckTypes.join(' / ')
      : String(cargo.truckType);

  const lines: string[] = [
    '🚛 YANGI YUK BOR!',
    '',
    `📍 ${withFlag(cargo.origin)} ➜ ${withFlag(cargo.destination)}`,
    `📦 Yuk: ${cargo.cargoType}`,
  ];
  if (cargo.description?.trim()) {
    lines.push(`📝 ${cargo.description.trim()}`);
  }
  lines.push(`🚚 Mashina: ${trucks}`);
  lines.push(`⚖️ Og‘irligi: ${cargo.weight}${cargo.volume ? ` | ${cargo.volume}` : ''}`);
  if (cargo.price?.trim()) {
    lines.push(`💰 Narxi: ${cargo.price.trim()}`);
  }
  lines.push(`📅 Yuklash: ${formatDateDDMMYYYY(cargo.loadingDate)}`);
  lines.push(`📞 Aloqa: ${cargo.phone}`);
  lines.push(`🆔 #${cargo.code}`);
  return lines.join('\n');
}

async function notifyDispatcherViaBot(userId: string, text: string): Promise<void> {
  const bot = getTelegramBot();
  if (!bot) return;
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { telegramId: true },
    });
    if (!user?.telegramId) return;
    await bot.telegram.sendMessage(user.telegramId, text);
  } catch {
    // Non-blocking notification
  }
}

function parseFloodWaitSeconds(errorMsg: string): number | null {
  const match = errorMsg.match(/FLOOD_WAIT[_\s]*(\d+)/i) || errorMsg.match(/wait of (\d+) seconds/i);
  if (match) return Math.max(60, parseInt(match[1], 10));
  if (/FLOOD|SPAM|PEER_FLOOD|RESTRICTED/i.test(errorMsg)) return 300;
  return null;
}

function isForbiddenError(errorMsg: string): boolean {
  return /FORBIDDEN|CHAT_WRITE_FORBIDDEN|CHANNEL_PRIVATE|USER_BANNED_IN_CHANNEL|CHAT_RESTRICTED|RIGHTS|SLOWMODE_WAIT/i.test(
    errorMsg
  );
}

async function sleepInterruptible(
  ms: number,
  shouldStop: () => Promise<boolean>
): Promise<boolean> {
  const step = 300;
  let elapsed = 0;
  while (elapsed < ms) {
    if (await shouldStop()) return true;
    const wait = Math.min(step, ms - elapsed);
    await new Promise((r) => setTimeout(r, wait));
    elapsed += wait;
  }
  return await shouldStop();
}

export async function startBroadcastCampaign(
  userId: string,
  input: {
    cargoId?: string | null;
    text?: string;
    autoRepeat?: boolean;
    repeatIntervalMinutes?: number;
    autoDeleteOld?: boolean;
    sendDelaySeconds?: number;
  }
) {
  const account = await prisma.dispatcherTelegramAccount.findUnique({
    where: { userId },
  });
  if (!account || account.status === DispatcherAccountStatus.DISCONNECTED) {
    throw new Error('Avval Telegram akkauntingizni ulang');
  }
  if (account.status === DispatcherAccountStatus.EXPIRED) {
    throw new Error('Telegram sessiyasi tugagan. Qayta ulaning.');
  }
  if (account.floodWaitUntil && account.floodWaitUntil.getTime() > Date.now()) {
    const mins = Math.ceil((account.floodWaitUntil.getTime() - Date.now()) / 60_000);
    throw new Error(`Telegram vaqtincha cheklovi faol (~${mins} daqiqa qoldi).`);
  }

  const enabledGroupsCount = await prisma.dispatcherGroup.count({
    where: { accountId: account.id, isEnabled: true, canSend: true },
  });
  if (enabledGroupsCount === 0) {
    throw new Error('Kamida bitta guruhni tanlang (Guruhlar bo‘limidan)');
  }

  let finalText = (input.text || '').trim();
  let cargoId: string | null = input.cargoId || null;

  if (cargoId) {
    const cargo = await prisma.cargo.findUnique({ where: { id: cargoId } });
    if (!cargo) {
      throw new Error('Tanlangan yuk topilmadi');
    }
    if (!finalText) {
      finalText = formatCargoBroadcastText(cargo);
    }
  }

  if (finalText.length < 5) {
    throw new Error('Tarqatiladigan matn juda qisqa');
  }

  // Stop any previously running campaign for this dispatcher (mmsh loads single-worker rule)
  await stopBroadcastCampaign(userId);

  const campaign = await prisma.broadcastCampaign.create({
    data: {
      userId,
      accountId: account.id,
      cargoId,
      text: finalText,
      status: BroadcastCampaignStatus.ACTIVE,
      autoRepeat: input.autoRepeat ?? true,
      repeatIntervalMinutes: Math.max(5, Math.min(240, input.repeatIntervalMinutes ?? 15)),
      autoDeleteOld: input.autoDeleteOld ?? true,
      sendDelaySeconds: Math.max(2, Math.min(30, input.sendDelaySeconds ?? 4)),
      roundNumber: 1,
    },
  });

  launchWorker(userId, campaign.id);
  return campaign;
}

export async function stopBroadcastCampaign(userId: string, campaignId?: string): Promise<void> {
  const worker = activeWorkers.get(userId);
  if (worker && (!campaignId || worker.campaignId === campaignId)) {
    worker.stopRequested = true;
  }

  await prisma.broadcastCampaign.updateMany({
    where: {
      userId,
      ...(campaignId ? { id: campaignId } : {}),
      status: BroadcastCampaignStatus.ACTIVE,
    },
    data: {
      status: BroadcastCampaignStatus.STOPPED,
      stoppedAt: new Date(),
      nextRoundAt: null,
    },
  });
}

export async function continueBroadcastCampaign(userId: string, campaignId: string) {
  const campaign = await prisma.broadcastCampaign.findFirst({
    where: { id: campaignId, userId },
  });
  if (!campaign) {
    throw new Error('Kampaniya topilmadi');
  }
  if (campaign.status === BroadcastCampaignStatus.CANCELLED) {
    throw new Error('Bekor qilingan kampaniyani davom ettirib bo‘lmaydi');
  }
  if (campaign.status === BroadcastCampaignStatus.COMPLETED) {
    throw new Error('Bu kampaniya allaqachon tugallangan');
  }

  await stopBroadcastCampaign(userId);

  const updated = await prisma.broadcastCampaign.update({
    where: { id: campaign.id },
    data: {
      status: BroadcastCampaignStatus.ACTIVE,
      stoppedAt: null,
      lastError: null,
    },
  });

  launchWorker(userId, updated.id);
  return updated;
}

export async function cancelBroadcastCampaign(userId: string, campaignId: string) {
  const worker = activeWorkers.get(userId);
  if (worker && worker.campaignId === campaignId) {
    worker.stopRequested = true;
  }

  const campaign = await prisma.broadcastCampaign.findFirst({
    where: { id: campaignId, userId },
  });
  if (!campaign) {
    throw new Error('Kampaniya topilmadi');
  }

  return prisma.broadcastCampaign.update({
    where: { id: campaign.id },
    data: {
      status: BroadcastCampaignStatus.CANCELLED,
      stoppedAt: new Date(),
      nextRoundAt: null,
    },
  });
}

export async function stopCampaignsForClosedCargo(cargoId: string): Promise<void> {
  const active = await prisma.broadcastCampaign.findMany({
    where: { cargoId, status: BroadcastCampaignStatus.ACTIVE },
    select: { id: true, userId: true },
  });
  for (const c of active) {
    const worker = activeWorkers.get(c.userId);
    if (worker && worker.campaignId === c.id) {
      worker.stopRequested = true;
    }
    await prisma.broadcastCampaign.update({
      where: { id: c.id },
      data: {
        status: BroadcastCampaignStatus.COMPLETED,
        stoppedAt: new Date(),
        nextRoundAt: null,
      },
    });
  }
}

export function stopAllBroadcastWorkers(): void {
  for (const [, worker] of activeWorkers) {
    worker.stopRequested = true;
  }
  activeWorkers.clear();
}

function launchWorker(userId: string, campaignId: string): void {
  const state: WorkerState = {
    campaignId,
    stopRequested: false,
    running: true,
  };
  activeWorkers.set(userId, state);

  void runCampaignLoop(userId, campaignId, state).finally(() => {
    const curr = activeWorkers.get(userId);
    if (curr === state) {
      activeWorkers.delete(userId);
    }
  });
}

async function runCampaignLoop(
  userId: string,
  campaignId: string,
  state: WorkerState
): Promise<void> {
  const shouldHalt = async (): Promise<boolean> => {
    if (state.stopRequested) return true;
    const row = await prisma.broadcastCampaign.findUnique({
      where: { id: campaignId },
      select: { status: true },
    });
    return !row || row.status !== BroadcastCampaignStatus.ACTIVE;
  };

  try {
    const client = await getConnectedUserbotClient(userId);

    while (true) {
      if (await shouldHalt()) break;

      const campaign = await prisma.broadcastCampaign.findUnique({
        where: { id: campaignId },
      });
      if (!campaign || campaign.status !== BroadcastCampaignStatus.ACTIVE) break;

      const groups = await prisma.dispatcherGroup.findMany({
        where: { accountId: campaign.accountId, isEnabled: true, canSend: true },
        orderBy: { title: 'asc' },
      });

      if (groups.length === 0) {
        await prisma.broadcastCampaign.update({
          where: { id: campaignId },
          data: {
            status: BroadcastCampaignStatus.STOPPED,
            stoppedAt: new Date(),
            lastError: 'Yuborish uchun faol guruh qolmadi',
          },
        });
        break;
      }

      let roundSent = 0;
      let roundFailed = 0;
      let haltedByFlood = false;

      for (let i = 0; i < groups.length; i++) {
        if (await shouldHalt()) break;

        const group = groups[i];
        let deletedOldId: number | null = null;

        // 1. Delete own previous message if enabled (mmsh loads logic)
        if (campaign.autoDeleteOld && group.autoDeleteOld && group.lastMessageId) {
          try {
            await client.deleteMessages(group.chatId, [group.lastMessageId], { revoke: true });
            deletedOldId = group.lastMessageId;
          } catch {
            // Ignore if old message already deleted or delete not permitted
          }
        }

        if (await shouldHalt()) break;

        // 2. Send message to group
        try {
          const sent = await client.sendMessage(group.chatId, { message: campaign.text });
          const messageId = typeof sent?.id === 'number' ? sent.id : null;

          await prisma.$transaction([
            prisma.broadcastDelivery.create({
              data: {
                campaignId,
                groupId: group.id,
                chatId: group.chatId,
                chatTitle: group.title,
                status: BroadcastDeliveryStatus.SENT,
                messageId,
                deletedOldMessageId: deletedOldId,
                roundNumber: campaign.roundNumber,
              },
            }),
            prisma.dispatcherGroup.update({
              where: { id: group.id },
              data: {
                lastMessageId: messageId,
                lastStatus: 'SENT',
                lastError: null,
                lastSentAt: new Date(),
              },
            }),
            prisma.broadcastCampaign.update({
              where: { id: campaignId },
              data: { totalSent: { increment: 1 } },
            }),
          ]);

          roundSent += 1;
        } catch (err) {
          const errMsg = extractGramError(err);
          const floodSec = parseFloodWaitSeconds(errMsg);
          const forbidden = isForbiddenError(errMsg);

          const status = floodSec
            ? BroadcastDeliveryStatus.FLOOD_WAIT
            : forbidden
              ? BroadcastDeliveryStatus.FORBIDDEN
              : BroadcastDeliveryStatus.FAILED;

          await prisma.$transaction([
            prisma.broadcastDelivery.create({
              data: {
                campaignId,
                groupId: group.id,
                chatId: group.chatId,
                chatTitle: group.title,
                status,
                error: errMsg,
                roundNumber: campaign.roundNumber,
              },
            }),
            prisma.dispatcherGroup.update({
              where: { id: group.id },
              data: {
                canSend: forbidden ? false : group.canSend,
                lastStatus: status,
                lastError: errMsg,
              },
            }),
            prisma.broadcastCampaign.update({
              where: { id: campaignId },
              data: { totalFailed: { increment: 1 } },
            }),
          ]);

          roundFailed += 1;

          // Immediate FloodWait / Spam halt (exact mmsh loads safety rule)
          if (floodSec) {
            haltedByFlood = true;
            const waitUntil = new Date(Date.now() + floodSec * 1000);
            await prisma.$transaction([
              prisma.dispatcherTelegramAccount.update({
                where: { id: campaign.accountId },
                data: {
                  status: DispatcherAccountStatus.FLOOD_WAIT,
                  floodWaitUntil: waitUntil,
                  lastError: errMsg,
                },
              }),
              prisma.broadcastCampaign.update({
                where: { id: campaignId },
                data: {
                  status: BroadcastCampaignStatus.STOPPED,
                  stoppedAt: new Date(),
                  nextRoundAt: null,
                  lastError: `Telegram cheklovi (FloodWait): ${errMsg}`,
                },
              }),
            ]);

            await notifyDispatcherViaBot(
              userId,
              `🚨 YUK TARQATISH TO‘XTATILDI!\n\nSabab: ${errMsg}\nHisobingiz xavfsizligi uchun tarqatish pauzaga qo‘yildi.`
            );
            break;
          }
        }

        // 3. Anti-spam delay between groups
        if (i < groups.length - 1 && campaign.sendDelaySeconds > 0) {
          const halted = await sleepInterruptible(campaign.sendDelaySeconds * 1000, shouldHalt);
          if (halted) break;
        }
      }

      if (haltedByFlood || (await shouldHalt())) break;

      // 4. Round summary notification via MMSH Bot
      if (roundSent > 0 || roundFailed > 0) {
        const nextLine = campaign.autoRepeat
          ? `\n⏰ Keyingi bosqich: ${campaign.repeatIntervalMinutes} daqiqadan so‘ng`
          : '\n✅ Tarqatish yakunlandi.';
        await notifyDispatcherViaBot(
          userId,
          `📢 TARQATISH HISOBOTI (Bosqich #${campaign.roundNumber})\n\n` +
            `✅ Yuborildi: ${roundSent} ta guruhga\n` +
            `❌ Yuborib bo‘lmadi: ${roundFailed} ta guruhga${nextLine}`
        );
      }

      if (!campaign.autoRepeat) {
        await prisma.broadcastCampaign.update({
          where: { id: campaignId },
          data: {
            status: BroadcastCampaignStatus.COMPLETED,
            stoppedAt: new Date(),
            nextRoundAt: null,
          },
        });
        break;
      }

      // 5. Wait for next repeat round
      const nextRoundAt = new Date(Date.now() + campaign.repeatIntervalMinutes * 60_000);
      await prisma.broadcastCampaign.update({
        where: { id: campaignId },
        data: { nextRoundAt },
      });

      const haltedDuringSleep = await sleepInterruptible(
        campaign.repeatIntervalMinutes * 60_000,
        shouldHalt
      );
      if (haltedDuringSleep) break;

      await prisma.broadcastCampaign.update({
        where: { id: campaignId },
        data: {
          roundNumber: { increment: 1 },
          nextRoundAt: null,
        },
      });
    }
  } catch (err) {
    const msg = extractGramError(err);
    console.error(`[Broadcaster] Campaign ${campaignId} error:`, msg);
    await prisma.broadcastCampaign
      .update({
        where: { id: campaignId },
        data: {
          status: BroadcastCampaignStatus.STOPPED,
          stoppedAt: new Date(),
          nextRoundAt: null,
          lastError: msg,
        },
      })
      .catch(() => {});
  }
}
