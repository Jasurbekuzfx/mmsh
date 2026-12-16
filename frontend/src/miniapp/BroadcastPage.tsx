import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LogOut,
  Megaphone,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  StopCircle,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatTime } from '../lib/format';
import { Cargo } from '../types';

interface DispatcherAccount {
  id: string;
  phone: string;
  telegramUserId?: string | null;
  username?: string | null;
  firstName?: string | null;
  status: 'DISCONNECTED' | 'CONNECTED' | 'FLOOD_WAIT' | 'EXPIRED';
  floodWaitUntil?: string | null;
  lastError?: string | null;
}

interface DispatcherGroup {
  id: string;
  chatId: string;
  title: string;
  username?: string | null;
  chatType: string;
  canSend: boolean;
  isEnabled: boolean;
  autoDeleteOld: boolean;
  lastStatus?: string | null;
  lastError?: string | null;
  lastSentAt?: string | null;
}

interface BroadcastCampaign {
  id: string;
  cargoId?: string | null;
  text: string;
  status: 'ACTIVE' | 'STOPPED' | 'COMPLETED' | 'CANCELLED';
  autoRepeat: boolean;
  repeatIntervalMinutes: number;
  autoDeleteOld: boolean;
  sendDelaySeconds: number;
  roundNumber: number;
  totalSent: number;
  totalFailed: number;
  lastError?: string | null;
  nextRoundAt?: string | null;
  createdAt: string;
  cargo?: {
    id: string;
    code: string;
    origin: string;
    destination: string;
    status: string;
  } | null;
}

interface BroadcastStatusResponse {
  apiConfigured: boolean;
  account: DispatcherAccount | null;
  groupStats: {
    totalGroups: number;
    enabledGroups: number;
    writableGroups: number;
  };
  activeCampaign: BroadcastCampaign | null;
  campaigns: BroadcastCampaign[];
}

type SubTab = 'broadcast' | 'groups' | 'account';

export const BroadcastPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const initialCargoId = searchParams.get('cargoId') || '';

  const [tab, setTab] = useState<SubTab>('broadcast');
  const [tabInitialized, setTabInitialized] = useState(false);

  // Account login state
  const [phone, setPhone] = useState('+998');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [authStep, setAuthStep] = useState<'phone' | 'code' | 'password'>('phone');
  const [authBusy, setAuthBusy] = useState(false);

  // Groups state
  const [groupSearch, setGroupSearch] = useState('');
  const [syncingGroups, setSyncingGroups] = useState(false);

  // Campaign form state
  const [selectedCargoId, setSelectedCargoId] = useState<string>(initialCargoId);
  const [messageText, setMessageText] = useState('');
  const [autoRepeat, setAutoRepeat] = useState(true);
  const [repeatIntervalMinutes, setRepeatIntervalMinutes] = useState(15);
  const [autoDeleteOld, setAutoDeleteOld] = useState(true);
  const [sendDelaySeconds, setSendDelaySeconds] = useState(4);
  const [campaignBusy, setCampaignBusy] = useState(false);

  // Feedback
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: statusData, isLoading: statusLoading } = useQuery({
    queryKey: ['broadcast-status'],
    queryFn: () =>
      apiRequest<BroadcastStatusResponse>('/api/broadcast/status', { scope: 'miniapp' }),
    refetchInterval: (query) => {
      const active = query.state.data?.activeCampaign;
      return active ? 3000 : 15000;
    },
  });

  const { data: groupsData } = useQuery({
    queryKey: ['broadcast-groups'],
    queryFn: () =>
      apiRequest<{ groups: DispatcherGroup[] }>('/api/broadcast/groups', { scope: 'miniapp' }),
    enabled: Boolean(statusData?.account),
  });

  const { data: myCargosData } = useQuery({
    queryKey: ['miniapp-my-active-cargos-for-broadcast'],
    queryFn: () =>
      apiRequest<{ cargos: Cargo[] }>('/api/cargos/my?status=ACTIVE', { scope: 'miniapp' }),
  });

  const account = statusData?.account || null;
  const groupStats = statusData?.groupStats || {
    totalGroups: 0,
    enabledGroups: 0,
    writableGroups: 0,
  };
  const activeCampaign = statusData?.activeCampaign || null;
  const campaigns = statusData?.campaigns || [];
  const groups = groupsData?.groups || [];
  const activeCargos = myCargosData?.cargos || [];

  // Auto-select initial tab based on setup progress
  useEffect(() => {
    if (tabInitialized || !statusData) return;
    if (!statusData.account || statusData.account.status === 'EXPIRED') {
      setTab('account');
    } else if (statusData.groupStats.enabledGroups === 0 && !initialCargoId) {
      setTab('groups');
    } else {
      setTab('broadcast');
    }
    setTabInitialized(true);
  }, [statusData, tabInitialized, initialCargoId]);

  // Load formatted cargo preview when selectedCargoId changes
  useEffect(() => {
    if (!selectedCargoId) return;
    let cancelled = false;
    apiRequest<{ text: string }>(`/api/broadcast/preview/${selectedCargoId}`, { scope: 'miniapp' })
      .then((res) => {
        if (!cancelled) setMessageText(res.text);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedCargoId]);

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        (g.username && g.username.toLowerCase().includes(q))
    );
  }, [groups, groupSearch]);

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['broadcast-status'] }),
      queryClient.invalidateQueries({ queryKey: ['broadcast-groups'] }),
    ]);
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setAuthBusy(true);
    try {
      await apiRequest('/api/broadcast/auth/send-code', {
        method: 'POST',
        scope: 'miniapp',
        body: JSON.stringify({ phone }),
      });
      setAuthStep('code');
      setNotice('Telegram ilovangizga 5 xonali tasdiqlash kodi yuborildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kod yuborishda xatolik');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setAuthBusy(true);
    try {
      const res = await apiRequest<{ needsPassword?: boolean }>('/api/broadcast/auth/verify', {
        method: 'POST',
        scope: 'miniapp',
        body: JSON.stringify(authStep === 'password' ? { password } : { code }),
      });
      if (res.needsPassword) {
        setAuthStep('password');
        setNotice('Akkauntingizda 2FA (bulutli) parol yoqilgan. Parolni kiriting.');
      } else {
        setAuthStep('phone');
        setCode('');
        setPassword('');
        setNotice('Telegram akkaunt muvaffaqiyatli ulandi! Endi guruhlarni sinxronlang.');
        await refreshAll();
        setTab('groups');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tasdiqlashda xatolik');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    setNotice(null);
    setAuthBusy(true);
    try {
      await apiRequest('/api/broadcast/auth/disconnect', {
        method: 'POST',
        scope: 'miniapp',
      });
      setNotice('Telegram akkaunt uzildi.');
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uzishda xatolik');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncGroups = async () => {
    setError(null);
    setNotice(null);
    setSyncingGroups(true);
    try {
      const res = await apiRequest<{ total: number; writable: number }>(
        '/api/broadcast/groups/sync',
        { method: 'POST', scope: 'miniapp' }
      );
      setNotice(
        `Faqat tarqatish mumkin bo‘lgan ${res.writable} ta guruh ajratib olindi (jami ${res.total} ta guruh tekshirildi).`
      );
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guruhlarni yuklashda xatolik');
    } finally {
      setSyncingGroups(false);
    }
  };

  const handleToggleGroup = async (group: DispatcherGroup) => {
    try {
      await apiRequest(`/api/broadcast/groups/${group.id}`, {
        method: 'PATCH',
        scope: 'miniapp',
        body: JSON.stringify({ isEnabled: !group.isEnabled }),
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guruh holatini o‘zgartirishda xatolik');
    }
  };

  const handleBulkToggle = async (isEnabled: boolean) => {
    try {
      await apiRequest('/api/broadcast/groups/bulk-toggle', {
        method: 'POST',
        scope: 'miniapp',
        body: JSON.stringify({ isEnabled }),
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi');
    }
  };

  const handleStartCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCampaignBusy(true);
    try {
      await apiRequest('/api/broadcast/campaigns/start', {
        method: 'POST',
        scope: 'miniapp',
        body: JSON.stringify({
          cargoId: selectedCargoId || null,
          text: messageText,
          autoRepeat,
          repeatIntervalMinutes,
          autoDeleteOld,
          sendDelaySeconds,
        }),
      });
      setNotice('Tarqatish boshlandi! Har bosqich hisoboti Telegram bot orqali keladi.');
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tarqatishni boshlashda xatolik');
    } finally {
      setCampaignBusy(false);
    }
  };

  const handleCampaignAction = async (
    id: string,
    action: 'stop' | 'continue' | 'cancel'
  ) => {
    setError(null);
    setNotice(null);
    setCampaignBusy(true);
    try {
      await apiRequest(`/api/broadcast/campaigns/${id}/${action}`, {
        method: 'POST',
        scope: 'miniapp',
      });
      const labels = {
        stop: 'Tarqatish to‘xtatildi (STOP).',
        continue: 'Tarqatish davom ettirildi.',
        cancel: 'Kampaniya bekor qilindi.',
      };
      setNotice(labels[action]);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Amalni bajarishda xatolik');
    } finally {
      setCampaignBusy(false);
    }
  };

  if (statusLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-sm text-[#77749A]">
        <Loader2 className="h-7 w-7 animate-spin text-[#6335F5]" />
        <p className="mt-2">Yuklanmoqda...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-[#17143D]">Telegram Tarqatish</h1>
          <p className="text-xs text-[#77749A]">Shaxsiy Telegram akkaunt orqali guruhlarga</p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            account?.status === 'CONNECTED'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : account?.status === 'FLOOD_WAIT'
                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                : 'bg-slate-100 text-slate-600'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              account?.status === 'CONNECTED'
                ? 'bg-emerald-500'
                : account?.status === 'FLOOD_WAIT'
                  ? 'bg-amber-500'
                  : 'bg-slate-400'
            }`}
          />
          {account?.status === 'CONNECTED'
            ? 'Ulangan'
            : account?.status === 'FLOOD_WAIT'
              ? 'Pauza (Limit)'
              : 'Ulanmagan'}
        </span>
      </div>

      {/* Missing API keys notice */}
      {statusData && !statusData.apiConfigured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Serverda Telegram API sozlanmagan</p>
              <p className="mt-0.5 text-[11px]">
                Admin Render sozlamalariga <code>TELEGRAM_API_ID</code> va{' '}
                <code>TELEGRAM_API_HASH</code> (my.telegram.org) qo‘shishi kerak.
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
          {notice}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white p-1.5 shadow-venus border border-[#6335F5]/10">
        <button
          type="button"
          onClick={() => setTab('broadcast')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
            tab === 'broadcast'
              ? 'bg-[#6335F5] text-white shadow-sm'
              : 'text-[#77749A] hover:text-[#17143D]'
          }`}
        >
          <Megaphone className="h-3.5 w-3.5" />
          <span>Tarqatish</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('groups')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
            tab === 'groups'
              ? 'bg-[#6335F5] text-white shadow-sm'
              : 'text-[#77749A] hover:text-[#17143D]'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Guruh ({groupStats.enabledGroups})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('account')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
            tab === 'account'
              ? 'bg-[#6335F5] text-white shadow-sm'
              : 'text-[#77749A] hover:text-[#17143D]'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span>Akkaunt</span>
        </button>
      </div>

      {/* TAB 1: BROADCAST */}
      {tab === 'broadcast' && (
        <div className="space-y-4">
          {/* Active Campaign Monitor */}
          {activeCampaign && (
            <div className="venus-card border-[#6335F5]/30 bg-gradient-to-br from-[#F2EFFF] to-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#6335F5] px-2.5 py-1 text-[11px] font-extrabold text-white">
                  <span className="h-2 w-2 animate-ping rounded-full bg-[#20D997]" />
                  FAOL • Bosqich #{activeCampaign.roundNumber}
                </span>
                {activeCampaign.cargo && (
                  <span className="text-xs font-bold text-[#6335F5]">
                    {activeCampaign.cargo.code}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-white p-2.5 border border-emerald-100">
                  <p className="text-[10px] font-bold uppercase text-[#77749A]">Yuborildi</p>
                  <p className="text-lg font-extrabold text-emerald-600">
                    {activeCampaign.totalSent}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-2.5 border border-rose-100">
                  <p className="text-[10px] font-bold uppercase text-[#77749A]">Xato</p>
                  <p className="text-lg font-extrabold text-rose-600">
                    {activeCampaign.totalFailed}
                  </p>
                </div>
              </div>

              {activeCampaign.nextRoundAt && (
                <p className="text-center text-xs font-semibold text-[#77749A]">
                  Keyingi bosqich: {formatTime(activeCampaign.nextRoundAt)}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={campaignBusy}
                  onClick={() => handleCampaignAction(activeCampaign.id, 'stop')}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-white shadow-sm"
                >
                  <Pause className="h-4 w-4" />
                  <span>STOP</span>
                </button>
                <button
                  type="button"
                  disabled={campaignBusy}
                  onClick={() => handleCampaignAction(activeCampaign.id, 'cancel')}
                  className="flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-600"
                >
                  <StopCircle className="h-4 w-4" />
                  <span>Bekor</span>
                </button>
              </div>
            </div>
          )}

          {/* New Campaign Form */}
          <form onSubmit={handleStartCampaign} className="venus-card space-y-3.5 p-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17143D]">
                1. Faol yukni tanlang (yoki matn yozing)
              </label>
              <select
                value={selectedCargoId}
                onChange={(e) => setSelectedCargoId(e.target.value)}
                className="venus-input text-xs"
              >
                <option value="">— O‘zim matn yozaman —</option>
                {activeCargos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}: {c.origin} → {c.destination} ({c.cargoType})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#17143D]">
                2. Guruhlarga yuboriladigan matn *
              </label>
              <textarea
                required
                rows={7}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="Yuqoridan yuk tanlang yoki e‘lon matnini kiriting..."
                className="venus-input font-mono text-xs leading-relaxed"
              />
            </div>

            {/* Settings */}
            <div className="space-y-2.5 rounded-2xl bg-[#F8F8FF] p-3 border border-[#6335F5]/10">
              <label className="flex items-center justify-between text-xs font-semibold text-[#17143D]">
                <span>Qayta tarqatib turish</span>
                <input
                  type="checkbox"
                  checked={autoRepeat}
                  onChange={(e) => setAutoRepeat(e.target.checked)}
                  className="h-4 w-4 accent-[#6335F5]"
                />
              </label>

              {autoRepeat && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#77749A]">Qayta yuborish oralig‘i:</span>
                  <select
                    value={repeatIntervalMinutes}
                    onChange={(e) => setRepeatIntervalMinutes(Number(e.target.value))}
                    className="rounded-lg border border-[#6335F5]/20 bg-white px-2.5 py-1 text-xs font-bold text-[#17143D]"
                  >
                    <option value={10}>Har 10 daqiqa</option>
                    <option value={15}>Har 15 daqiqa</option>
                    <option value={30}>Har 30 daqiqa</option>
                    <option value={60}>Har 60 daqiqa</option>
                  </select>
                </div>
              )}

              <label className="flex items-center justify-between text-xs font-semibold text-[#17143D]">
                <span>Eski xabarni o‘chirib yangilash</span>
                <input
                  type="checkbox"
                  checked={autoDeleteOld}
                  onChange={(e) => setAutoDeleteOld(e.target.checked)}
                  className="h-4 w-4 accent-[#6335F5]"
                />
              </label>

              <div className="flex items-center justify-between text-xs">
                <span className="text-[#77749A]">Guruhlar orasidagi pauza:</span>
                <select
                  value={sendDelaySeconds}
                  onChange={(e) => setSendDelaySeconds(Number(e.target.value))}
                  className="rounded-lg border border-[#6335F5]/20 bg-white px-2.5 py-1 text-xs font-bold text-[#17143D]"
                >
                  <option value={3}>3 soniya</option>
                  <option value={4}>4 soniya (tavsiya)</option>
                  <option value={6}>6 soniya</option>
                  <option value={10}>10 soniya (xavfsiz)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={campaignBusy || !account || groupStats.enabledGroups === 0}
              className="btn-purple flex w-full items-center justify-center gap-2 py-3 text-sm disabled:opacity-50"
            >
              {campaignBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>
                {groupStats.enabledGroups > 0
                  ? `${groupStats.enabledGroups} ta guruhga tarqatishni boshlash`
                  : 'Avval guruhlarni tanlang'}
              </span>
            </button>
          </form>

          {/* Recent Campaigns */}
          {campaigns.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#77749A]">
                So‘nggi tarqatishlar
              </h3>
              {campaigns.slice(0, 5).map((c) => (
                <div key={c.id} className="venus-card p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#17143D]">
                      {c.cargo
                        ? `${c.cargo.code} • ${c.cargo.origin} → ${c.cargo.destination}`
                        : c.text.slice(0, 42)}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        c.status === 'ACTIVE'
                          ? 'bg-emerald-50 text-emerald-700'
                          : c.status === 'STOPPED'
                            ? 'bg-amber-50 text-amber-700'
                            : c.status === 'COMPLETED'
                              ? 'bg-[#F2EFFF] text-[#6335F5]'
                              : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#77749A]">
                    <span>
                      Bosqich #{c.roundNumber} • ✅ {c.totalSent} • ❌ {c.totalFailed}
                    </span>
                    {c.status === 'STOPPED' && (
                      <button
                        type="button"
                        disabled={campaignBusy}
                        onClick={() => handleCampaignAction(c.id, 'continue')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F2EFFF] px-2.5 py-1 font-bold text-[#6335F5]"
                      >
                        <Play className="h-3 w-3" />
                        Davom ettirish
                      </button>
                    )}
                  </div>
                  {c.lastError && (
                    <p className="text-[11px] font-medium text-rose-600">{c.lastError}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GROUPS */}
      {tab === 'groups' && (
        <div className="space-y-3">
          <div className="venus-card p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs">
                <p className="font-bold text-[#17143D]">
                  Tarqatish mumkin: {groupStats.writableGroups} ta guruh
                </p>
                <p className="text-[11px] text-[#77749A]">
                  Tanlangan: {groupStats.enabledGroups} ta (kanallar va yopiq guruhlar chiqarilgan)
                </p>
              </div>
              <button
                type="button"
                disabled={syncingGroups || !account}
                onClick={handleSyncGroups}
                className="btn-purple flex items-center gap-1.5 px-3 py-2 text-xs disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingGroups ? 'animate-spin' : ''}`} />
                <span>{syncingGroups ? 'Yuklanmoqda...' : 'Sinxronlash'}</span>
              </button>
            </div>

            {groups.length > 0 && (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77749A]" />
                  <input
                    value={groupSearch}
                    onChange={(e) => setGroupSearch(e.target.value)}
                    placeholder="Guruh nomidan qidirish..."
                    className="venus-input pl-9 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleBulkToggle(true)}
                    className="btn-lavender flex-1 py-1.5 text-[11px]"
                  >
                    Hammasini yoqish
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkToggle(false)}
                    className="flex-1 rounded-xl border border-[#6335F5]/15 bg-white py-1.5 text-[11px] font-bold text-[#77749A]"
                  >
                    Hammasini o‘chirish
                  </button>
                </div>
              </>
            )}
          </div>

          {!account ? (
            <div className="venus-card p-6 text-center text-xs text-[#77749A]">
              Avval «Akkaunt» bo‘limidan Telegram akkauntingizni ulang.
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="venus-card p-6 text-center text-xs text-[#77749A]">
              Guruhlar topilmadi. Yuqoridagi <b>Sinxronlash</b> tugmasini bosing.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredGroups.map((g) => (
                <div
                  key={g.id}
                  className="venus-card flex items-center justify-between gap-3 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#17143D]">{g.title}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      {g.username && <span className="text-[#6335F5]">@{g.username}</span>}
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-bold ${
                          g.canSend
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-600'
                        }`}
                      >
                        {g.canSend ? 'Yozish mumkin' : 'Ruxsat yo‘q'}
                      </span>
                      {g.lastStatus && (
                        <span className="text-[#77749A]">Oxirgi: {g.lastStatus}</span>
                      )}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!g.canSend}
                    checked={g.isEnabled}
                    onChange={() => handleToggleGroup(g)}
                    className="h-5 w-5 shrink-0 accent-[#6335F5] disabled:opacity-30"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ACCOUNT */}
      {tab === 'account' && (
        <div className="venus-card space-y-4 p-4">
          {account && account.status !== 'EXPIRED' ? (
            <>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-[#17143D]">
                    {account.firstName || 'Telegram Akkaunt'}
                  </p>
                  <p className="text-xs text-[#77749A]">
                    {account.phone} {account.username ? `• @${account.username}` : ''}
                  </p>
                </div>
              </div>

              {account.lastError && (
                <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                  {account.lastError}
                </div>
              )}

              <div className="rounded-xl bg-[#F8F8FF] p-3 text-[11px] text-[#77749A] flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#6335F5]" />
                <span>
                  Sessiyangiz AES-256-GCM shifrlash bilan xavfsiz saqlanadi. FloodWait bo‘lsa
                  tarqatish avtomatik to‘xtaydi.
                </span>
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={handleDisconnect}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-600"
              >
                <LogOut className="h-4 w-4" />
                <span>Akkauntni uzish</span>
              </button>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-sm font-extrabold text-[#17143D]">
                  Shaxsiy Telegram akkauntni ulash
                </h2>
                <p className="mt-0.5 text-xs text-[#77749A]">
                  Akkauntingiz a‘zo bo‘lgan barcha logistika guruhlariga yuk tarqatish uchun
                  telefon raqamingizni tasdiqlang.
                </p>
              </div>

              {authStep === 'phone' && (
                <form onSubmit={handleSendCode} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#17143D]">
                      Telefon raqami
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+998901234567"
                      className="venus-input"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="btn-purple flex w-full items-center justify-center gap-2 py-2.5 text-xs"
                  >
                    {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Tasdiqlash kodini yuborish</span>
                  </button>
                </form>
              )}

              {authStep === 'code' && (
                <form onSubmit={handleVerify} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#17143D]">
                      Telegramdan kelgan kod
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="12345"
                      className="venus-input text-center font-mono text-lg tracking-widest"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setAuthStep('phone')}
                      className="btn-lavender flex-1 py-2.5 text-xs"
                    >
                      Orqaga
                    </button>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="btn-purple flex-1 py-2.5 text-xs"
                    >
                      {authBusy ? 'Tekshirilmoqda...' : 'Tasdiqlash'}
                    </button>
                  </div>
                </form>
              )}

              {authStep === 'password' && (
                <form onSubmit={handleVerify} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#17143D]">
                      2FA (Bulutli) parol
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Telegram 2FA parolingiz"
                      className="venus-input"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="btn-purple w-full py-2.5 text-xs"
                  >
                    {authBusy ? 'Kirilmoqda...' : 'Kirish'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
