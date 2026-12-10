import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  Bell,
  BellRing,
  CalendarPlus,
  Clock,
  Maximize2,
  Minimize2,
  Package,
  Search,
  Settings,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
  ArrowUpDown,
  Phone,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { createSocket, SOCKET_EVENTS } from '../lib/socket';
import {
  playReminderSound,
  playSpotlightVoice,
  stopSpotlightVoice,
  unlockAudio,
} from '../lib/sound';
import {
  formatCountdown,
  formatDate,
  formatDateTime,
  formatTime,
  getCargoTruckTypes,
  getTruckMeta,
  TRUCK_TYPES,
} from '../lib/format';
import {
  BoardPayload,
  Cargo,
  ReminderEventPayload,
  ReminderLogItem,
  SpotlightPayload,
  SystemSettings,
} from '../types';
import { BrandLogo } from '../components/BrandLogo';
import { FullscreenCargoGrid } from './FullscreenCargoGrid';
import { CargoSpotlightOverlay } from './CargoSpotlightOverlay';
import { CargoCelebrationOverlay, CelebrationEvent } from './CargoCelebrationOverlay';

type SortField = 'createdAt' | 'loadingDate' | 'truckType' | 'route';

export const BoardPage: React.FC = () => {
  const queryClient = useQueryClient();

  const [now, setNow] = useState(() => new Date());
  const [connected, setConnected] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localSoundOn, setLocalSoundOn] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [showReminderDrawer, setShowReminderDrawer] = useState(false);
  const [activeAlert, setActiveAlert] = useState<ReminderEventPayload | null>(null);
  const [activeSpotlight, setActiveSpotlight] = useState<SpotlightPayload | null>(null);
  const [activeCelebration, setActiveCelebration] = useState<CelebrationEvent | null>(null);
  const [celebrationQueue, setCelebrationQueue] = useState<CelebrationEvent[]>([]);
  const [recentNewIds, setRecentNewIds] = useState<Set<string>>(new Set());
  const [isPrimaryAudioHost, setIsPrimaryAudioHost] = useState(true);
  const playedSpotlightKeysRef = useRef<Set<string>>(new Set());
  const seenCelebrationIdsRef = useRef<Set<string>>(new Set());
  const socketRef = useRef<ReturnType<typeof createSocket> | null>(null);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [truckFilter, setTruckFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortField>('createdAt');
  const [sortAsc, setSortAsc] = useState(false);

  // Fetch initial board state
  const { data, isLoading } = useQuery({
    queryKey: ['board-data'],
    queryFn: () => apiRequest<BoardPayload>('/api/cargos/board'),
    refetchInterval: 30000, // background safety sync every 30s
  });

  // Live clock tick every 1 second
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Sync in-progress spotlight from server on initial load / reconnect (never replays expired ones)
  useEffect(() => {
    const sp = data?.activeSpotlight;
    if (sp && new Date(sp.endsAt).getTime() > Date.now()) {
      setActiveSpotlight(sp);
    } else if (sp === null) {
      setActiveSpotlight(null);
    }
  }, [data?.activeSpotlight]);

  // Celebration queue processor: dequeues next celebration when none is active
  useEffect(() => {
    if (activeCelebration || celebrationQueue.length === 0) return;

    const [next, ...rest] = celebrationQueue;
    setActiveCelebration({
      ...next,
      startedAt: Date.now(),
    });
    setCelebrationQueue(rest);
  }, [activeCelebration, celebrationQueue]);

  // Auto-close active celebration once its duration expires
  useEffect(() => {
    if (!activeCelebration) return;

    const remainingMs = Math.max(
      0,
      activeCelebration.startedAt + activeCelebration.durationMs - Date.now()
    );
    const eventId = activeCelebration.eventId;

    const timer = window.setTimeout(() => {
      setActiveCelebration((curr) => (curr?.eventId === eventId ? null : curr));
    }, remainingMs);

    return () => window.clearTimeout(timer);
  }, [activeCelebration]);

  // Fullscreen listener (syncs native browser Fullscreen API + ESC key)
  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Auto-unlock browser Web Audio on first click/tap anywhere on the page
  useEffect(() => {
    const handleUnlock = async () => {
      const ok = await unlockAudio();
      if (ok) {
        setAudioReady(true);
        socketRef.current?.emit('board:claim-audio-host');
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  // Socket.IO Real-time Sync
  useEffect(() => {
    const socket = createSocket('board');
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      if (audioReady) {
        socket.emit('board:claim-audio-host');
      }
    });
    socket.on('disconnect', () => setConnected(false));

    socket.on('board:audio-host', (payload: { primaryBoardSocketId: string | null }) => {
      setIsPrimaryAudioHost(
        !payload.primaryBoardSocketId || payload.primaryBoardSocketId === socket.id
      );
    });

    socket.on(SOCKET_EVENTS.CARGO_CREATED, (cargo: Cargo) => {
      queryClient.setQueryData<BoardPayload>(['board-data'], (prev) => {
        if (!prev) return prev;
        if (prev.cargos.some((c) => c.id === cargo.id)) return prev;
        return {
          ...prev,
          cargos: [cargo, ...prev.cargos],
          stats: {
            ...prev.stats,
            activeCount: prev.stats.activeCount + 1,
            todayCount: prev.stats.todayCount + 1,
            remindedCount: prev.stats.remindedCount + 1,
          },
        };
      });

      setRecentNewIds((prev) => new Set(prev).add(cargo.id));
      // 100% silent visual celebration for new cargo (deduplicated by unique eventId)
      const createdEventId = `created:${cargo.id}`;
      if (!seenCelebrationIdsRef.current.has(createdEventId)) {
        seenCelebrationIdsRef.current.add(createdEventId);
        setCelebrationQueue((prev) => [
          ...prev,
          {
            eventId: createdEventId,
            type: 'created',
            code: cargo.code,
            origin: cargo.origin,
            destination: cargo.destination,
            cargoType: cargo.cargoType,
            truckType: cargo.truckType,
            weight: cargo.weight,
            price: cargo.price,
            startedAt: Date.now(),
            durationMs: 20_000,
          },
        ]);
      }
      setTimeout(() => {
        setRecentNewIds((prev) => {
          const next = new Set(prev);
          next.delete(cargo.id);
          return next;
        });
      }, 12000);
    });

    socket.on(SOCKET_EVENTS.CARGO_UPDATED, (cargo: Cargo) => {
      queryClient.setQueryData<BoardPayload>(['board-data'], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          cargos: prev.cargos.map((c) => (c.id === cargo.id ? cargo : c)),
        };
      });
    });

    socket.on(
      SOCKET_EVENTS.CARGO_CLOSED,
      (payload: {
        id: string;
        code?: string;
        deleted?: boolean;
        autoArchived?: boolean;
        archive?: {
          cargoCode?: string;
          origin?: string;
          destination?: string;
        };
      }) => {
        // Capture cargo details before removing from board cache (100% silent visual celebration)
        const currentBoard = queryClient.getQueryData<BoardPayload>(['board-data']);
        const closingCargo = currentBoard?.cargos.find((c) => c.id === payload.id);

        if (!payload.deleted && !payload.autoArchived) {
          const closedEventId = `closed:${payload.id}`;
          if (!seenCelebrationIdsRef.current.has(closedEventId)) {
            seenCelebrationIdsRef.current.add(closedEventId);
            const code = payload.archive?.cargoCode || payload.code || closingCargo?.code || '';
            const origin = payload.archive?.origin || closingCargo?.origin || '';
            const destination = payload.archive?.destination || closingCargo?.destination || '';
            if (code && origin && destination) {
              setCelebrationQueue((prev) => [
                ...prev,
                {
                  eventId: closedEventId,
                  type: 'closed',
                  code,
                  origin,
                  destination,
                  startedAt: Date.now(),
                  durationMs: 20_000,
                },
              ]);
            }
          }
        }

      queryClient.setQueryData<BoardPayload>(['board-data'], (prev) => {
        if (!prev) return prev;
        const exists = prev.cargos.some((c) => c.id === payload.id);
        return {
          ...prev,
          cargos: prev.cargos.filter((c) => c.id !== payload.id),
          stats: {
            ...prev.stats,
            activeCount: exists ? Math.max(0, prev.stats.activeCount - 1) : prev.stats.activeCount,
            archiveCount:
              !payload.deleted && exists ? prev.stats.archiveCount + 1 : prev.stats.archiveCount,
          },
        };
      });
    });

    socket.on(SOCKET_EVENTS.SETTINGS_UPDATED, (settings: SystemSettings) => {
      queryClient.setQueryData<BoardPayload>(['board-data'], (prev) => {
        if (!prev) return prev;
        return { ...prev, settings };
      });
    });

    socket.on(SOCKET_EVENTS.REMINDER_TRIGGERED, (payload: ReminderEventPayload) => {
      if (payload.soundEnabled && localSoundOn) {
        playReminderSound();
      }
      if (payload.visualEnabled) {
        setActiveAlert(payload);
        setTimeout(() => {
          setActiveAlert((curr) => (curr?.id === payload.id ? null : curr));
        }, 12000);
      }

      const logItem: ReminderLogItem = {
        id: payload.id,
        cargoCount: payload.cargoCount,
        intervalMinutes: payload.intervalMinutes,
        mode: payload.mode,
        message: payload.message,
        soundPlayed: payload.soundEnabled,
        visualShown: payload.visualEnabled,
        triggeredAt: payload.triggeredAt,
      };

      queryClient.setQueryData<BoardPayload>(['board-data'], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          settings: { ...prev.settings, nextReminderAt: payload.nextReminderAt },
          recentReminders: [logItem, ...prev.recentReminders].slice(0, 30),
        };
      });
    });

    socket.on(SOCKET_EVENTS.CARGO_SPOTLIGHT_STARTED, (payload: SpotlightPayload) => {
      if (new Date(payload.endsAt).getTime() > Date.now()) {
        setActiveSpotlight(payload);

        // Deduplicate: play spotlight voice at most once per spotlight event
        const spotlightKey = `${payload.cargo.id}_${payload.startedAt}`;
        if (!playedSpotlightKeysRef.current.has(spotlightKey)) {
          playedSpotlightKeysRef.current.add(spotlightKey);
          if (playedSpotlightKeysRef.current.size > 50) {
            const first = playedSpotlightKeysRef.current.values().next().value;
            if (first) playedSpotlightKeysRef.current.delete(first);
          }

          const boardData = queryClient.getQueryData<BoardPayload>(['board-data']);
          const spotlightEnabled = boardData?.settings?.spotlightSoundEnabled !== false;
          const spotlightVol = boardData?.settings?.spotlightVolume ?? 85;
          const isHost =
            !payload.audioHostSocketId || payload.audioHostSocketId === socket.id;

          if (localSoundOn && spotlightEnabled && isHost) {
            void playSpotlightVoice(payload.voiceFile, spotlightVol);
          }
        }
      }
    });

    socket.on(SOCKET_EVENTS.CARGO_SPOTLIGHT_ENDED, (payload: { cargoId: string }) => {
      setActiveSpotlight((curr) => {
        if (curr?.cargo.id === payload.cargoId) {
          stopSpotlightVoice();
          return null;
        }
        return curr;
      });
    });

    return () => {
      socketRef.current = null;
      socket.disconnect();
    };
  }, [queryClient, localSoundOn]);

  const toggleFullscreen = async () => {
    try {
      if (!isFullscreen) {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
        setIsFullscreen(true);
      } else {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
        setIsFullscreen(false);
      }
    } catch {
      // Fallback: still toggle fullscreen display mode cleanly if browser blocks native API
      setIsFullscreen((prev) => !prev);
    }
  };

  const filteredCargos = useMemo(() => {
    const list = data?.cargos || [];
    const q = search.trim().toLowerCase();

    const filtered = list.filter((c) => {
      if (truckFilter !== 'ALL' && !getCargoTruckTypes(c).some((t) => t === truckFilter)) return false;
      if (!q) return true;
      const ownerName = `${c.owner.firstName} ${c.owner.lastName ?? ''}`.toLowerCase();
      return (
        c.code.toLowerCase().includes(q) ||
        c.origin.toLowerCase().includes(q) ||
        c.destination.toLowerCase().includes(q) ||
        c.cargoType.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.price || '').toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        ownerName.includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'createdAt') {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else if (sortBy === 'loadingDate') {
        cmp = new Date(a.loadingDate).getTime() - new Date(b.loadingDate).getTime();
      } else if (sortBy === 'truckType') {
        cmp = a.truckType.localeCompare(b.truckType);
      } else if (sortBy === 'route') {
        cmp = `${a.origin}-${a.destination}`.localeCompare(`${b.origin}-${b.destination}`);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [data?.cargos, search, truckFilter, sortBy, sortAsc]);

  const settings = data?.settings;
  const stats = data?.stats;
  const countdown = formatCountdown(settings?.nextReminderAt, now.getTime());

  const dateLabel = now.toLocaleDateString('uz-UZ', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString('uz-UZ', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="min-h-screen bg-[#F8F8FF] text-[#17143D]">
      {/* 100% Silent Visual Celebration Overlay (New Cargo & Closed Cargo) */}
      <CargoCelebrationOverlay
        event={activeCelebration}
        onClose={() => setActiveCelebration(null)}
      />

      {/* Cargo Spotlight 10-second Center Highlight Overlay */}
      <CargoSpotlightOverlay spotlight={activeSpotlight} />

      {/* Visual Reminder Alert Toast Banner */}
      <AnimatePresence>
        {activeAlert && (
          <motion.div
            initial={{ opacity: 0, y: -40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -40 }}
            className="fixed left-1/2 top-4 z-50 w-full max-w-2xl -translate-x-1/2 px-4"
          >
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#6335F5] to-[#4820D8] p-4 text-white shadow-venus-lg border border-white/20">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 animate-bounce items-center justify-center rounded-xl bg-white/20">
                  <BellRing className="h-6 w-6 text-[#20D997]" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#20D997]">
                    Avtomatik Eslatma Signali
                  </p>
                  <p className="text-base font-extrabold">{activeAlert.message}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveAlert(null)}
                className="rounded-xl p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen Cargo Display Mode — ONLY active cargo cards, all chrome hidden */}
      {isFullscreen ? (
        <FullscreenCargoGrid
          cargos={data?.cargos || []}
          recentNewIds={recentNewIds}
          isLoading={isLoading}
          onExitFullscreen={toggleFullscreen}
        />
      ) : (
        <>
          {/* Top Glass Header */}
      <header className="sticky top-0 z-30 border-b border-[#6335F5]/10 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-4">
            <BrandLogo moduleName="BOARD" showSlogan />
            <div className="hidden h-8 w-px bg-[#6335F5]/15 md:block" />
            <div className="hidden items-center gap-2 md:flex">
              <span className="text-base font-extrabold text-[#17143D]">Yuklar doskasi</span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  connected
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                <span>{connected ? 'Jonli' : 'Ulanmoqda...'}</span>
              </span>
            </div>
          </div>

          {/* Center Clock & Date */}
          <div className="flex items-center gap-3 rounded-2xl bg-[#F2EFFF]/80 px-4 py-2">
            <Clock className="h-5 w-5 text-[#6335F5]" />
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xl font-extrabold tracking-tight text-[#17143D]">
                {timeLabel}
              </span>
              <span className="hidden text-xs font-semibold capitalize text-[#77749A] lg:inline">
                {dateLabel}
              </span>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {!isPrimaryAudioHost && (
              <button
                onClick={() => {
                  socketRef.current?.emit('board:claim-audio-host');
                  void unlockAudio().then((ok) => ok && setAudioReady(true));
                }}
                title="Ushbu monitorni asosiy ovoz ekrani qilish"
                className="hidden items-center gap-1.5 rounded-xl bg-[#F2EFFF] px-3 py-2 text-xs font-bold text-[#6335F5] hover:bg-[#E7E1FF] transition-colors lg:inline-flex"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Asosiy ovoz qilish</span>
              </button>
            )}

            {localSoundOn && !audioReady && (
              <button
                onClick={async () => {
                  const ok = await unlockAudio();
                  setAudioReady(ok);
                  socketRef.current?.emit('board:claim-audio-host');
                  if (ok) playReminderSound();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-extrabold text-amber-700 hover:bg-amber-100 transition-colors animate-pulse"
              >
                <Volume2 className="h-4 w-4" />
                <span>Ovozni yoqish</span>
              </button>
            )}

            <button
              onClick={async () => {
                const next = !localSoundOn;
                setLocalSoundOn(next);
                if (next) {
                  const ok = await unlockAudio();
                  setAudioReady(ok);
                  if (ok) playReminderSound();
                }
              }}
              title={localSoundOn ? 'Ovozni o‘chirish (yoki sinash)' : 'Ovozni yoqish'}
              className={`rounded-xl p-2.5 transition-colors ${
                localSoundOn
                  ? 'bg-[#F2EFFF] text-[#6335F5] hover:bg-[#E7E1FF]'
                  : 'bg-slate-100 text-[#77749A]'
              }`}
            >
              {localSoundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>

            <button
              onClick={() => setShowReminderDrawer(true)}
              title="Bildirishnomalar va eslatma tarixi"
              className="relative rounded-xl bg-[#F2EFFF] p-2.5 text-[#6335F5] hover:bg-[#E7E1FF] transition-colors"
            >
              <Bell className="h-5 w-5" />
              {(data?.recentReminders?.length ?? 0) > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#20D997] px-1 text-[10px] font-extrabold text-white">
                  {data?.recentReminders.length}
                </span>
              )}
            </button>

            <button
              onClick={toggleFullscreen}
              title="Fullscreen rejimi"
              className="rounded-xl bg-[#F2EFFF] p-2.5 text-[#6335F5] hover:bg-[#E7E1FF] transition-colors"
            >
              {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
            </button>

            <Link
              to="/admin"
              className="btn-purple hidden px-4 py-2 text-xs sm:inline-flex"
            >
              <Settings className="h-4 w-4" />
              <span>Admin Panel</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1800px] space-y-5 px-5 py-5">
        {/* 4 Stat Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* 1. Aktual yuklar */}
          <div className="venus-card flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#77749A]">
                Aktual yuklar
              </p>
              <p className="mt-2 text-4xl font-extrabold text-[#17143D]">
                {stats?.activeCount ?? 0}
              </p>
              <p className="mt-1 text-xs font-medium text-[#20D997]">Hozir doskada faol</p>
            </div>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6335F5] to-[#4820D8] text-white shadow-purple-glow">
              <Package className="h-7 w-7" />
            </div>
          </div>

          {/* 2. Bugun qo'shilgan yuklar */}
          <div className="venus-card flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#77749A]">
                Bugun qo‘shilgan yuklar
              </p>
              <p className="mt-2 text-4xl font-extrabold text-[#17143D]">
                {stats?.todayCount ?? 0}
              </p>
              <p className="mt-1 text-xs font-medium text-[#77749A]">Bugungi kun davomida</p>
            </div>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F2EFFF] text-[#6335F5]">
              <CalendarPlus className="h-7 w-7" />
            </div>
          </div>

          {/* 3. Eslatmadagi yuklar + Countdown */}
          <div className="venus-card relative overflow-hidden p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#77749A]">
                  Eslatmadagi yuklar
                </p>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="text-4xl font-extrabold text-[#17143D]">
                    {stats?.remindedCount ?? 0}
                  </span>
                  <span className="rounded-xl bg-[#F2EFFF] px-2.5 py-1 font-mono text-sm font-extrabold text-[#6335F5]">
                    ⏱ {settings?.remindersActive ? countdown : 'O‘chiq'}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-[#77749A]">
                  Har {settings?.reminderIntervalMinutes ?? 5} daqiqada ({settings?.reminderStartTime}–
                  {settings?.reminderEndTime})
                </p>
              </div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
                <BellRing className="h-7 w-7" />
              </div>
            </div>
          </div>

          {/* 4. Arxivdagi yuklar */}
          <div className="venus-card flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#77749A]">
                Arxivdagi yuklar
              </p>
              <p className="mt-2 text-4xl font-extrabold text-[#17143D]">
                {stats?.archiveCount ?? 0}
              </p>
              <p className="mt-1 text-xs font-medium text-[#77749A]">Yopilgan va saqlangan</p>
            </div>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#20D997]">
              <Archive className="h-7 w-7" />
            </div>
          </div>
        </section>

        {/* Toolbar: Search, Truck Filter, Sorting */}
        <section className="venus-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77749A]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ID, yo‘nalish, yuk turi, dispetcher yoki telefon bo‘yicha qidirish..."
              className="venus-input pl-10"
            />
          </div>

          {/* Truck Type Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setTruckFilter('ALL')}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                truckFilter === 'ALL'
                  ? 'bg-[#6335F5] text-white shadow-purple-glow'
                  : 'bg-[#F2EFFF] text-[#77749A] hover:text-[#6335F5]'
              }`}
            >
              Barchasi ({data?.cargos.length ?? 0})
            </button>
            {TRUCK_TYPES.map((t) => (
              <button
                key={t.value}
                onClick={() => setTruckFilter(t.value)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  truckFilter === t.value
                    ? 'bg-[#6335F5] text-white shadow-purple-glow'
                    : 'bg-[#F2EFFF] text-[#77749A] hover:text-[#6335F5]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Sort Dropdown */}
          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortField)}
              className="venus-input w-44 py-2 text-xs font-semibold"
            >
              <option value="createdAt">Saralash: Qo‘shilgan vaqt</option>
              <option value="loadingDate">Saralash: Yuklash sanasi</option>
              <option value="truckType">Saralash: Mashina turi</option>
              <option value="route">Saralash: Yo‘nalish</option>
            </select>
            <button
              onClick={() => setSortAsc((v) => !v)}
              title="Saralash tartibini o‘zgartirish"
              className="rounded-xl bg-[#F2EFFF] p-2.5 text-[#6335F5] hover:bg-[#E7E1FF]"
            >
              <ArrowUpDown className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Active Cargos Table */}
        <section className="venus-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#6335F5]/10 bg-[#F2EFFF]/60 text-[11px] font-extrabold uppercase tracking-wider text-[#77749A]">
                  <th className="px-4 py-3.5">ID</th>
                  <th className="px-4 py-3.5">Yo‘nalish</th>
                  <th className="px-4 py-3.5">Yuk turi</th>
                  <th className="px-4 py-3.5">Mashina turi</th>
                  <th className="px-4 py-3.5">Og‘irligi / Hajmi</th>
                  <th className="px-4 py-3.5">Narxi</th>
                  <th className="px-4 py-3.5">Yuklash sanasi</th>
                  <th className="px-4 py-3.5">Joylashtirgan</th>
                  <th className="px-4 py-3.5">Joylashtirilgan vaqt</th>
                  <th className="px-4 py-3.5">Eslatma vaqti</th>
                  <th className="px-4 py-3.5 text-right">Holati</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#6335F5]/8 text-sm">
                {isLoading ? (
                  <tr>
                    <td colSpan={11} className="px-6 py-16 text-center text-[#77749A]">
                      Yuklar doskasi yuklanmoqda...
                    </td>
                  </tr>
                ) : filteredCargos.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-6 py-16 text-center">
                      <Package className="mx-auto h-10 w-10 text-[#77749A]/40" />
                      <p className="mt-2 font-bold text-[#17143D]">Aktual yuklar topilmadi</p>
                      <p className="text-xs text-[#77749A]">
                        Telegram Mini App orqali yangi yuk qo‘shilganda bu yerda avtomatik ko‘rinadi.
                      </p>
                    </td>
                  </tr>
                ) : (
                  <AnimatePresence initial={false}>
                    {filteredCargos.map((cargo) => {
                      const trucks = getCargoTruckTypes(cargo).map(getTruckMeta);
                      const isNew = recentNewIds.has(cargo.id);
                      const ownerName = `${cargo.owner.firstName} ${cargo.owner.lastName ?? ''}`.trim();

                      return (
                        <motion.tr
                          key={cargo.id}
                          layout
                          initial={{ opacity: 0, y: -14, backgroundColor: 'rgba(99, 53, 245, 0.14)' }}
                          animate={{
                            opacity: 1,
                            y: 0,
                            backgroundColor: isNew
                              ? 'rgba(99, 53, 245, 0.08)'
                              : 'rgba(255, 255, 255, 0)',
                          }}
                          exit={{ opacity: 0, x: 40, transition: { duration: 0.25 } }}
                          className="group hover:bg-[#F8F8FF] transition-colors"
                        >
                          <td className="whitespace-nowrap px-4 py-4">
                            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2EFFF] px-2.5 py-1 text-xs font-extrabold text-[#6335F5]">
                              {isNew && (
                                <span className="h-2 w-2 animate-ping rounded-full bg-[#20D997]" />
                              )}
                              {cargo.code}
                            </span>
                          </td>

                          <td className="px-4 py-4">
                            <div className="font-extrabold text-[#17143D]">
                              {cargo.origin}{' '}
                              <span className="text-[#6335F5]">→</span>{' '}
                              {cargo.destination}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#77749A]">
                              <Phone className="h-3 w-3 text-[#6335F5]" />
                              <span>{cargo.phone}</span>
                            </div>
                          </td>

                          <td className="max-w-[240px] px-4 py-4">
                            <p className="font-bold text-[#17143D]">{cargo.cargoType}</p>
                            <p className="truncate text-xs text-[#77749A]" title={cargo.description}>
                              {cargo.description}
                            </p>
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex flex-wrap gap-1">
                              {trucks.map((truck) => (
                                <span
                                  key={truck.value}
                                  className={`inline-flex rounded-xl border px-2.5 py-1 text-xs font-extrabold ${truck.badgeClass}`}
                                >
                                  {truck.label}
                                </span>
                              ))}
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <p className="font-bold text-[#17143D]">{cargo.weight}</p>
                            <p className="text-xs text-[#77749A]">{cargo.volume}</p>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            {cargo.price ? (
                              <span className="inline-flex rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700">
                                {cargo.price}
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-[#77749A]">Kelishiladi</span>
                            )}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4 font-semibold text-[#17143D]">
                            {formatDate(cargo.loadingDate)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <p className="font-bold text-[#17143D]">{ownerName}</p>
                            {cargo.owner.username && (
                              <p className="text-xs text-[#77749A]">@{cargo.owner.username}</p>
                            )}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4 text-xs font-semibold text-[#77749A]">
                            <div>{formatTime(cargo.createdAt)}</div>
                            <div className="text-[11px]">{formatDate(cargo.createdAt)}</div>
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8F8FF] px-2.5 py-1 font-mono text-xs font-bold text-[#6335F5] border border-[#6335F5]/10">
                              <Clock className="h-3.5 w-3.5" />
                              <span>{settings?.remindersActive ? countdown : '—'}</span>
                            </div>
                            {cargo.lastRemindedAt && (
                              <p className="mt-0.5 text-[10px] text-[#77749A]">
                                Oxirgi: {formatTime(cargo.lastRemindedAt)} ({cargo.reminderCount}x)
                              </p>
                            )}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4 text-right">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 border border-emerald-200">
                              <span className="h-2 w-2 rounded-full bg-[#20D997]" />
                              ACTIVE
                            </span>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Reminder History Drawer */}
      <AnimatePresence>
        {showReminderDrawer && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowReminderDrawer(false)}
              className="absolute inset-0 bg-[#17143D]/35 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-venus-lg"
            >
              <div className="flex items-center justify-between border-b border-[#6335F5]/10 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFFF] text-[#6335F5]">
                    <BellRing className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-[#17143D]">Eslatmalar tarixi</h2>
                    <p className="text-xs text-[#77749A]">
                      Keyingi eslatma: <span className="font-mono font-bold text-[#6335F5]">{countdown}</span>
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowReminderDrawer(false)}
                  className="rounded-xl p-1.5 text-[#77749A] hover:bg-[#F2EFFF]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {!data?.recentReminders?.length ? (
                  <p className="py-12 text-center text-sm text-[#77749A]">
                    Hozircha eslatma signallari yuborilmagan.
                  </p>
                ) : (
                  data.recentReminders.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-2xl border border-[#6335F5]/10 bg-[#F8F8FF] p-3.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="rounded-lg bg-[#F2EFFF] px-2 py-0.5 font-bold text-[#6335F5]">
                          {log.intervalMinutes} daqiqa
                        </span>
                        <span className="text-[#77749A]">{formatDateTime(log.triggeredAt)}</span>
                      </div>
                      <p className="mt-2 text-sm font-bold text-[#17143D]">{log.message}</p>
                    </div>
                  ))
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
        </>
      )}
    </div>
  );
};
