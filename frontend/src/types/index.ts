export type UserRole = 'ADMIN' | 'USER';
export type CargoStatus = 'ACTIVE' | 'CLOSED';
export type TruckType = 'TENT' | 'REF' | 'MEGA' | 'CONTAINER';
export type ReminderMode = 'ALL_ACTIVE' | 'PER_CARGO' | 'URGENT_ONLY';

export interface User {
  id: string;
  telegramId?: string | null;
  username?: string | null;
  firstName: string;
  lastName?: string | null;
  phone?: string | null;
  role: UserRole;
  isBlocked?: boolean;
  canPostCargo?: boolean;
  isOnline?: boolean;
  lastSeenAt?: string | null;
  createdAt?: string;
  _count?: {
    cargos: number;
  };
}

export interface Cargo {
  id: string;
  seqNumber: number;
  code: string;
  origin: string;
  destination: string;
  cargoType: string;
  description: string;
  truckType: TruckType;
  truckTypes?: TruckType[];
  weight: string;
  volume: string;
  price?: string | null;
  loadingDate: string;
  phone: string;
  notes?: string | null;
  status: CargoStatus;
  ownerId: string;
  owner: {
    id: string;
    firstName: string;
    lastName?: string | null;
    username?: string | null;
    telegramId?: string | null;
    phone?: string | null;
    role: UserRole;
  };
  closedById?: string | null;
  closedAt?: string | null;
  lastRemindedAt?: string | null;
  reminderCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CargoArchiveItem {
  id: string;
  cargoId: string;
  cargoCode: string;
  origin: string;
  destination: string;
  cargoType: string;
  description: string;
  truckType: TruckType;
  truckTypes?: TruckType[];
  weight: string;
  volume: string;
  price?: string | null;
  loadingDate: string;
  phone: string;
  notes?: string | null;
  ownerId: string;
  ownerName: string;
  closedById: string;
  closedByName: string;
  postedAt: string;
  closedAt: string;
}

export interface SystemSettings {
  id: number;
  companyName: string;
  reminderIntervalMinutes: number;
  soundEnabled: boolean;
  visualEnabled: boolean;
  reminderStartTime: string;
  reminderEndTime: string;
  reminderMode: ReminderMode;
  remindersActive: boolean;
  nextReminderAt?: string | null;
  spotlightSoundEnabled?: boolean;
  spotlightVolume?: number;
  updatedAt: string;
}

export interface ReminderLogItem {
  id: string;
  triggerKey?: string;
  cargoId?: string | null;
  cargoCount: number;
  intervalMinutes: number;
  mode: ReminderMode;
  message: string;
  soundPlayed?: boolean;
  visualShown?: boolean;
  triggeredAt: string;
}

export interface ReminderEventPayload {
  id: string;
  message: string;
  cargoCount: number;
  intervalMinutes: number;
  mode: ReminderMode;
  soundEnabled: boolean;
  visualEnabled: boolean;
  triggeredAt: string;
  nextReminderAt: string;
  cargos: Array<{
    id: string;
    code: string;
    origin: string;
    destination: string;
    truckType: TruckType;
  truckTypes?: TruckType[];
  }>;
}

export interface SpotlightPayload {
  cargo: Cargo;
  startedAt: string;
  endsAt: string;
  durationSeconds: number;
  requestedBy: string;
  queueLength: number;
  voiceIndex?: number;
  voiceFile?: string;
  audioHostSocketId?: string | null;
}

export interface BoardPayload {
  cargos: Cargo[];
  stats: {
    activeCount: number;
    todayCount: number;
    remindedCount: number;
    archiveCount: number;
    onlineUsersCount: number;
  };
  settings: SystemSettings;
  recentReminders: ReminderLogItem[];
  activeSpotlight?: SpotlightPayload | null;
  serverTime: string;
}

export interface AuditLogItem {
  id: string;
  actorId?: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface StatisticsPayload {
  overview: {
    activeCargos: number;
    closedCargos: number;
    totalCargos: number;
    todayCargos: number;
    totalUsers: number;
    onlineUsers: number;
    blockedUsers: number;
    totalReminders: number;
  };
  byTruckType: Array<{ truckType: TruckType; count: number }>;
  dailyTrend: Array<{ date: string; created: number; closed: number }>;
  topRoutes: Array<{ route: string; count: number }>;
  topDispatchers: Array<{
    id: string;
    name: string;
    username?: string | null;
    cargoCount: number;
  }>;
}

export interface TelegramGroupItem {
  id: string;
  name: string;
  chatId: string;
  isActive: boolean;
  autoPostEnabled: boolean;
  lastTestAt?: string | null;
  lastTestStatus?: string | null;
  lastError?: string | null;
  createdAt: string;
  _count?: {
    messages: number;
  };
}

export interface CargoTelegramMessageItem {
  id: string;
  cargoId: string;
  chatId: string;
  messageId?: number | null;
  status: 'PENDING' | 'SENT' | 'FAILED' | 'CLOSED';
  sentAt?: string | null;
  closedAt?: string | null;
  lastError?: string | null;
  createdAt: string;
  cargo?: {
    code: string;
    origin: string;
    destination: string;
    status: CargoStatus;
  };
  group?: {
    name: string;
  } | null;
}
