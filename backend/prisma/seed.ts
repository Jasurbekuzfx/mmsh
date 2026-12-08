import 'dotenv/config';
import { PrismaClient, TruckType, UserRole, CargoStatus, ReminderMode } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding MMSH BOARD database...');

  // 1. Default Admin
  const adminPasswordHash = await bcrypt.hash('20040305', 10);
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {
      passwordHash: adminPasswordHash,
    },
    create: {
      username: 'admin',
      firstName: 'MMSH',
      lastName: 'Administrator',
      phone: '+998901234567',
      role: UserRole.ADMIN,
      passwordHash: adminPasswordHash,
    },
  });

  // 2. Sample Dispatchers (Telegram users)
  const dispatcher1 = await prisma.user.upsert({
    where: { telegramId: '100001' },
    update: {},
    create: {
      telegramId: '100001',
      username: 'aziz_dispatch',
      firstName: 'Azizbek',
      lastName: 'Karimov',
      phone: '+998909876543',
      role: UserRole.USER,
    },
  });

  const dispatcher2 = await prisma.user.upsert({
    where: { telegramId: '100002' },
    update: {},
    create: {
      telegramId: '100002',
      username: 'dilshod_log',
      firstName: 'Dilshod',
      lastName: 'Tursunov',
      phone: '+998935551122',
      role: UserRole.USER,
    },
  });

  const dispatcher3 = await prisma.user.upsert({
    where: { telegramId: '100003' },
    update: {},
    create: {
      telegramId: '100003',
      username: 'madina_mmsh',
      firstName: 'Madina',
      lastName: 'Raximova',
      phone: '+998977778899',
      role: UserRole.USER,
    },
  });

  // 3. System Settings (singleton id=1)
  const nextReminderAt = new Date(Date.now() + 5 * 60 * 1000);
  await prisma.systemSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      companyName: 'MMSh Logistika',
      reminderIntervalMinutes: 5,
      soundEnabled: true,
      visualEnabled: true,
      reminderStartTime: '08:00',
      reminderEndTime: '22:00',
      reminderMode: ReminderMode.ALL_ACTIVE,
      remindersActive: true,
      nextReminderAt,
    },
  });

  // 4. Sample Active Cargos (only if empty)
  const existingCount = await prisma.cargo.count();
  if (existingCount === 0) {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const twoDays = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    await prisma.cargo.createMany({
      data: [
        {
          code: 'MM-1001',
          origin: 'Toshkent',
          destination: 'Moskva',
          cargoType: 'Meva-sabzavot',
          description: 'Yangi uzilgan qovun va uzum, +4°C harorat talab etiladi',
          truckType: TruckType.REF,
          weight: '20 t',
          volume: '86 m³',
          price: '$3 400',
          loadingDate: now,
          phone: '+998909876543',
          notes: 'Bojxona hujjatlari tayyor, tez yuklash',
          status: CargoStatus.ACTIVE,
          ownerId: dispatcher1.id,
        },
        {
          code: 'MM-1002',
          origin: 'Samarqand',
          destination: 'Almati',
          cargoType: 'Tekstil',
          description: 'Paxta matolari va tayyor kiyim-kechak qutilarda',
          truckType: TruckType.TENT,
          weight: '18 t',
          volume: '92 m³',
          price: '$1 850',
          loadingDate: tomorrow,
          phone: '+998935551122',
          notes: 'Yon tomondan yuklash kerak',
          status: CargoStatus.ACTIVE,
          ownerId: dispatcher2.id,
        },
        {
          code: 'MM-1003',
          origin: 'Buxoro',
          destination: 'Istanbul',
          cargoType: 'Qurilish mollari',
          description: 'Granit plitalar va keramik buyumlar palletlarda',
          truckType: TruckType.MEGA,
          weight: '22 t',
          volume: '100 m³',
          price: '$4 200',
          loadingDate: tomorrow,
          phone: '+998977778899',
          notes: 'Kamarlar (remen) bo‘lishi shart',
          status: CargoStatus.ACTIVE,
          ownerId: dispatcher3.id,
        },
        {
          code: 'MM-1004',
          origin: 'Andijon',
          destination: 'Astana',
          cargoType: 'Avto ehtiyot qismlar',
          description: 'Yengil avtomobil detallari, 40ft konteyner',
          truckType: TruckType.CONTAINER,
          weight: '21 t',
          volume: '68 m³',
          price: '$2 300',
          loadingDate: twoDays,
          phone: '+998909876543',
          notes: 'Plombalash zavod hududida amalga oshiriladi',
          status: CargoStatus.ACTIVE,
          ownerId: dispatcher1.id,
        },
      ],
    });

    // 5. Sample Closed Cargo + Archive
    const closedCargo = await prisma.cargo.create({
      data: {
        code: 'MM-1000',
        origin: 'Farg‘ona',
        destination: 'Toshkent',
        cargoType: 'Oziq-ovqat',
        description: 'Qadoqlangan ichimliklar va qandolat mahsulotlari',
        truckType: TruckType.TENT,
        weight: '15 t',
        volume: '82 m³',
        loadingDate: new Date(now.getTime() - 24 * 60 * 60 * 1000),
        phone: '+998935551122',
        notes: 'Muvaffaqiyatli yetkazildi',
        status: CargoStatus.CLOSED,
        ownerId: dispatcher2.id,
        closedById: dispatcher2.id,
        closedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      },
    });

    await prisma.cargoArchive.create({
      data: {
        cargoId: closedCargo.id,
        cargoCode: closedCargo.code,
        origin: closedCargo.origin,
        destination: closedCargo.destination,
        cargoType: closedCargo.cargoType,
        description: closedCargo.description,
        truckType: closedCargo.truckType,
        weight: closedCargo.weight,
        volume: closedCargo.volume,
        loadingDate: closedCargo.loadingDate,
        phone: closedCargo.phone,
        notes: closedCargo.notes,
        ownerId: dispatcher2.id,
        ownerName: `${dispatcher2.firstName} ${dispatcher2.lastName ?? ''}`.trim(),
        closedById: dispatcher2.id,
        closedByName: `${dispatcher2.firstName} ${dispatcher2.lastName ?? ''}`.trim(),
        postedAt: closedCargo.createdAt,
        closedAt: closedCargo.closedAt!,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorName: 'MMSH Administrator',
        action: 'SYSTEM_SEEDED',
        entityType: 'System',
        details: { message: 'Boshlang‘ich ma‘lumotlar yaratildi' },
      },
    });
  }

  console.log('Seed completed successfully!');
  console.log('Default Admin credentials -> username: admin');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
